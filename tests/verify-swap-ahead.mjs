// 12-25 使用者「今天伺服器真的很不穩定一直發生斷線」：有些網路固定在連上約 300 秒時把連線切掉
//   → 曾經在那個時間停過的裝置，約 240 秒、死球時先接好新的連線再放掉舊的：比賽資料不能停、別人看不到他離開、場上不會有兩個他；沒停過的人不換
// 真的開 server.mjs，跑真的 cfTransport；時間用「把時鐘往前撥」模擬
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WS = createRequire(path.join(root, 'server/x.js'))('ws'), PORT = 18200 + process.pid % 500, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'swap-')), wait = ms => new Promise(r => setTimeout(r, ms));
fs.writeFileSync(path.join(tmp, 'l.json'), JSON.stringify({ next: 101, rooms: [], chats: [] }));
let log = ''; const srv = spawn(process.execPath, ['server/rt/server.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), MAINT_FILE: path.join(tmp, 'none.json'), ALLOW_DEV_TOKEN: '1', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' } }); srv.stdout.on('data', b => log += b); srv.stderr.on('data', b => log += b);
const src = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n'), i0 = src.indexOf('async function cfTransport('), code = src.slice(i0, src.indexOf('\n}\n', i0) + 3), all = [];
async function page(room, id, { cut = 0 } = {}) {
  const P = { id, skew: 0, socks: [], frames: [], ses: new Set(), pres: [], says: [], notes: [], block: false, store: cut ? { 'vb.netcut': JSON.stringify({ age: cut, t: Date.now() }) } : {} };
  class Sock { constructor(u, pr) { this.readyState = 0; P.socks.push(this); if (P.block) { setTimeout(() => { this.readyState = 3; this.onclose?.({ code: 1006 }); }, 30); return; }
      const w = this.w = new WS(u, pr, { origin: 'http://localhost' }); all.push(w); w.on('open', () => { this.readyState = 1; }); w.on('message', m => { if (this.readyState === 1 && !this.stuck) this.onmessage?.({ data: String(m) }); }); w.on('close', c => { this.readyState = 3; this.code = c; this.onclose?.({ code: c }); }); w.on('error', () => {}); }
    send(s) { this.w?.send(s); } close(c, r) { this.readyState = 2; try { this.w?.close(c, r); } catch { /* 已關 */ } } }
  const c = P.c = vm.createContext({ console, WebSocket: Sock, setTimeout, clearTimeout, setInterval, clearInterval, performance, encodeURIComponent, Math, JSON, Promise, Date: { now: () => Date.now() + P.skew }, localStorage: { getItem: k => P.store[k] ?? null, setItem: (k, v) => { P.store[k] = v; } },
    GUEST_SEAT: null, DEV_LOCAL: true, CUP_WATCH: false, SRV_ID: 'srv', NET: { me: id, on: true }, VM: { on: false, hostId: 'srv', phase: 'rally' }, NET_VIS: { pokes: new Set() }, vmServer: () => P.server, netQuiet: () => false, netRanked: () => false, netStatus: s => P.says.push(s), netCount() {}, vmStop() { P.stopped = true; }, vmAwayMute: () => false, vmAwayAck: d => d, vmAwayFresh: () => false, renderMpList() {}, errReport: { note: (k, m) => P.notes.push(m) } });
  vm.runInContext(code + ';globalThis.go = cfTransport', c); const tx = P.tx = await c.go(room, id, 'ws://127.0.0.1:' + PORT);
  tx.subscribe((t, d) => { if (t === 'vm' && d.e === 'start') { c.VM.on = true; P.ses.add(d.session); } if (t === 'match-frame') P.frames.push(performance.now()); }); tx.onPresence((a, who) => P.pres.push(a + ' ' + who)); await tx.enter({ n: id }); return P;
}
const start = (P, a, b) => P.tx.publish('srv-start', { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, seats: [[a, null], [b, null]], names: {}, rules: { speed: .7, count: 2, lv: 2, to: 15 } });
const gap = P => Math.max(...P.frames.slice(1).map((t, i) => t - P.frames[i])), rec = P => P.store['vb.netcut'] && JSON.parse(P.store['vb.netcut']).age;
const age = (P, sec) => { P.skew += sec * 1000; };   // 時鐘往前撥；下一筆資料馬上會到，不會被當成停住
try {
  for (let i = 0; i < 100 && !log.includes('listening'); i++) await wait(100); assert.ok(log.includes('listening'), log);
  const S = {
    async '曾經停過：240 秒、死球就換；資料不停、同一場、別人看不到他離開'() {
      const a = await page('AAA', 'pa', { cut: 300 }), b = await page('AAA', 'pb'); start(a, 'pa', 'pb'); await wait(1500); assert.ok(a.c.VM.on); age(a, 230); await wait(1500); a.c.VM.phase = 'dead'; await wait(1500); assert.equal(a.socks.length, 1, '還沒 240 秒不換');
      a.c.VM.phase = 'rally'; age(a, 12); await wait(2200); assert.equal(a.socks.length, 1, '球還在打不換'); a.c.VM.phase = 'serve'; a.server = 'pa'; await wait(2200); assert.equal(a.socks.length, 1, '輪到我發球不換');
      b.pres.length = 0; a.server = 'pb'; await wait(3000); assert.equal(a.socks.length, 2, '死球換一條'); assert.equal(a.socks[0].readyState, 3, '舊的關掉'); assert.equal(a.socks[1].readyState, 1); assert.ok(!b.pres.some(x => x.startsWith('leave')), '別人看不到他離開：' + b.pres); assert.ok(gap(a) < 1000, '比賽資料不能停：' + gap(a)); assert.equal(a.ses.size, 1, '同一場'); assert.deepEqual(a.says, [], '畫面不跳任何話'); assert.ok(!a.stopped); assert.ok(a.notes.some(n => /先換好/.test(n)));
      const p = (await (await fetch('http://127.0.0.1:' + PORT + '/status')).json()); assert.ok(p.ok); const n = b.pres.filter(x => x === 'enter pa').length; assert.equal(n, 1); assert.equal([...await b.tx.members()].map(m => m.id).join(), 'pa', '房間裡只有一個他');
      a.c.VM.phase = 'dead'; await wait(2500); assert.equal(a.socks.length, 2, '換完重新算時間，不會一直換'); a.tx.publish('st', { x: 1, z: 1 }); assert.equal(a.tx.line(), 2);
    },
    async '沒停過的人：不換'() { const a = await page('BBB', 'pa'); start(a, 'pa', null); await wait(1200); a.c.VM.phase = 'dead'; age(a, 280); await wait(2500); assert.equal(a.socks.length, 1); },
    async '一直沒有死球：快到時間就直接換'() { const a = await page('CCC', 'pa', { cut: 300 }); start(a, 'pa', null); await wait(1200); age(a, 270); await wait(1700); assert.equal(a.socks.length, 1); age(a, 16); await wait(2500); assert.equal(a.socks.length, 2); assert.ok(gap(a) < 1000, '' + gap(a)); assert.equal(a.ses.size, 1, '房間只有一個真人也還是同一場'); assert.ok(!log.includes('CCC tick perf'), '比賽沒被收掉'); },
    async '新的接不上：舊的繼續用，10 秒後再試'() { const a = await page('DDD', 'pa', { cut: 300 }); start(a, 'pa', null); await wait(1200); a.c.VM.phase = 'dead'; a.block = true; age(a, 245); await wait(3500); assert.equal(a.socks.length, 2, '不會一直試'); assert.equal(a.socks[0].readyState, 1); assert.ok(gap(a) < 1000); assert.deepEqual(a.says, []); a.block = false; age(a, 10); await wait(2500); assert.equal(a.socks.length, 3); assert.equal(a.socks[2].readyState, 1); assert.ok(gap(a) < 1000); },
    async '比賽中停在約 300 秒會記住，別的時間不記；停住後馬上接新的'() {
      for (const [room, sec, want] of [['EEE', 299, 1], ['FFF', 120, 0]]) { const a = await page(room, 'pa'); start(a, 'pa', null); await wait(1000); age(a, sec); await wait(600); a.socks[0].stuck = true; const t = performance.now(), f = a.frames.length; await wait(5000); while (a.frames.length === f && performance.now() - t < 9000) await wait(50); const ms = performance.now() - t; assert.ok(ms < 6500, '停住到接上 ' + ms); assert.equal(a.ses.size, 1); if (want) assert.ok(Math.abs(rec(a) - 300) < 6, '記住 ' + rec(a)); else assert.equal(rec(a), undefined); }
    },
    async '換到一半重新整理網頁：新的那條也用 4010 關，伺服器才會留 20 秒'() { const a = await page('HHH', 'pa', { cut: 300 }); start(a, 'pa', null); await wait(1200); a.c.VM.phase = 'dead'; age(a, 245); while (a.socks.length < 2) await wait(1); const codes = [], n = a.socks[1], real = n.close.bind(n); n.close = (c, r) => { codes.push(c); real(c, r); }; a.tx.close(4010); await wait(1500); assert.equal(codes.join(), '4010'); assert.ok(!log.includes('HHH tick perf'), '比賽還留著'); },
    async '換好之後真的被別的分頁頂掉：照舊停止重連'() { const a = await page('GGG', 'pa', { cut: 300 }); start(a, 'pa', null); await wait(1200); a.c.VM.phase = 'dead'; age(a, 245); await wait(2500); assert.equal(a.socks.length, 2); await page('GGG', 'pa'); await wait(1500); assert.equal(a.stopped, true); assert.ok(a.says.some(s => /其他分頁/.test(s))); assert.equal(a.socks.length, 2); },
  };
  const bad = []; await Promise.all(Object.entries(S).map(async ([n, f]) => { try { await f(); console.log('通過', n); } catch (e) { bad.push(n); console.log('沒過', n, e && e.message); } }));
  assert.deepEqual(bad, []); assert.ok(!/TypeError|ReferenceError|match error/.test(log), log.slice(-1200)); console.log('PASS swap-ahead');
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
