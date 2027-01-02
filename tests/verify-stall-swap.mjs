// 27-01-02「比賽停 5 秒」六成是這條連線卡住、換一條新的就好：2.5 秒沒資料就先接新的、舊的照收，新的接上才放掉
//   真的開 server.mjs（只把「一般房間也要回報畫格」打開，才會有電腦代打）、真的 cfTransport，中間放一個會卡住的網路
//   node tests/verify-stall-swap.mjs [伺服器資料夾] [每種試幾次]
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SRV = path.resolve(process.argv[2] || root), TRY = +(process.argv[3] || 2), WS = createRequire(path.join(root, 'server/x.js'))('ws'), PORT = 18800 + process.pid % 500, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stall-')), wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now();
fs.writeFileSync(path.join(tmp, 'l.json'), JSON.stringify({ next: 101, rooms: [], chats: [] }));
fs.writeFileSync(path.join(tmp, 'h.mjs'), `export async function load(u, c, n) { const r = await n(u, c); if (!u.endsWith('/server/rt/server.mjs')) return r; const a = String(r.source), b = a.replace('requireFrameAck: !!rk && ', 'requireFrameAck: '); if (a === b) throw new Error('找不到 requireFrameAck'); return { ...r, source: b }; }`);
fs.writeFileSync(path.join(tmp, 'i.mjs'), `import { register } from 'node:module'; register('./h.mjs', import.meta.url);`);
let log = ''; const srv = spawn(process.execPath, ['--import', 'file:///' + path.join(tmp, 'i.mjs').replace(/\\/g, '/').replace(/^\//, ''), 'server/rt/server.mjs'], { cwd: SRV, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), MAINT_FILE: path.join(tmp, 'none.json'), ALLOW_DEV_TOKEN: '1', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' } }); srv.stdout.on('data', b => log += b); srv.stderr.on('data', b => log += b);
const src = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n'), i0 = src.indexOf('async function cfTransport('), code = src.slice(i0, src.indexOf('\n}\n', i0) + 3), all = [];
// 會卡住的網路：old＝只有現在這幾條的下行卡住（新的接得上）；all＝全部卡住，新的也接不上。放開後卡住的資料一次補到
async function wire() {
  const N = { conns: new Set(), all: false, bytes: 0, n: 0, at: [] };
  const s = net.createServer(c => { const u = net.connect(PORT, '127.0.0.1'), o = { hold: false, down: [], up: [] }; N.conns.add(o); N.n++; N.at.push(now());
    o.flush = () => { if (o.hold || N.all) return; for (const b of o.up.splice(0)) u.write(b); for (const b of o.down.splice(0)) c.write(b); if (o.end) c.end(); };
    c.on('data', b => { o.up.push(b); if (o.hold && !N.all) { for (const x of o.up.splice(0)) u.write(x); } else o.flush(); }); u.on('data', b => { N.bytes += b.length; o.down.push(b); o.flush(); });
    c.on('close', () => { N.conns.delete(o); u.destroy(); }); u.on('close', () => { o.end = true; o.flush(); }); c.on('error', () => {}); u.on('error', () => {}); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); all.push({ terminate: () => s.close() });
  N.port = s.address().port; N.free = () => { N.all = false; for (const o of N.conns) { o.hold = false; o.flush(); } };
  N.jam = (kind, sec) => { if (kind === 'all') N.all = true; else for (const o of N.conns) o.hold = true; if (sec) setTimeout(N.free, sec * 1000); }; return N;
}
let ips = 0;
async function page(room, who, { hidden = false } = {}) {
  const id = who + room, ip = `10.0.0.${++ips}`, W = await wire(), P = { id, W, skew: 0, socks: [], frames: [], ses: new Set(), pres: [], says: [], notes: [], serve: [], sub: 0, subN: 0, ack: 0, doc: { hidden }, last: null };
  class Sock { constructor(u, pr) { this.readyState = 0; P.socks.push(this); const w = this.w = new WS(u, pr, { origin: 'http://localhost', headers: { 'x-forwarded-for': ip } }); all.push(w); w.on('open', () => { this.readyState = 1; }); w.on('message', m => { if (this.readyState === 1) { if (P.socks.filter(x => x.onmessage && x.readyState === 1).length > 2) P.bad = '三條同時在收'; this.onmessage?.({ data: String(m) }); } }); w.on('close', c => { this.readyState = 3; this.code = c; this.onclose?.({ code: c }); }); w.on('error', () => {}); }
    send(s) { this.w.send(s); } close(c, r) { this.readyState = 2; try { this.w.close(c, r); } catch { /* 已關 */ } } }
  const c = P.c = vm.createContext({ console, WebSocket: Sock, setTimeout, clearTimeout, setInterval, clearInterval, performance, encodeURIComponent, Math, JSON, Promise, Date: { now: () => Date.now() + P.skew }, document: P.doc, localStorage: { getItem: () => null, setItem: (k) => { P.cut = k; } },
    GUEST_SEAT: null, DEV_LOCAL: true, CUP_WATCH: false, SRV_ID: 'srv', NET: { me: id, on: true }, VM: { on: false, hostId: 'srv', phase: 'rally' }, NET_VIS: { shown: 0, pokes: new Set() }, vmServer: () => '', netQuiet: () => false, netHid: () => P.doc.hidden, netRanked: () => true, netStatus: s => P.says.push(s), netCount() {}, vmStop() { P.stopped = true; }, vmAwayMute: () => false, vmAwayAck: d => d, vmAwayFresh: () => false, renderMpList() {}, cwGone(t, again) { P.gone = again; }, cwGoneOff() { P.gone = null; }, errReport: { note: (k, m, d) => P.notes.push([m, d]) } });
  vm.runInContext(code + ';globalThis.go = cfTransport', c); const tx = P.tx = await c.go(room, id, 'ws://127.0.0.1:' + W.port);
  tx.subscribe((t, d) => {
    if (t === 'vm' && d.e === 'start') { c.VM.on = true; P.ses.add(d.session); P.start = JSON.stringify(d).length; if (P.sub && !d.subs?.[id]) { P.sub = 0; clearTimeout(P.askT); P.backAt = now(); } }   /* 「換回你」那一則剛好跟舊連線一起掉了：看開賽資料裡還有沒有我（網頁 13-match-6v6.js 一樣） */
    if (t === 'vm' && d.e === 'serve') P.serve.push([now(), d.id]);
    if (t === 'vm' && d.e === 'sub' && d.id === id && !P.sub) { P.sub = now(); P.subN++; const ask = () => { if (P.sub) { tx.publish('room-match-sync', {}); P.askT = setTimeout(ask, 4000); } }; ask(); }
    if (t === 'vm' && d.e === 'unsub' && d.id === id) { P.sub = 0; clearTimeout(P.askT); P.backAt = now(); }
    if (t === 'match-frame') { if (now() - P.frames.at(-1) > 1500) P.late = now(); P.frames.push(now()); P.last = d; c.VM.phase = d.phase; /* 回報跟網頁 vmWireReceive 一樣：剛卡過的 1.5 秒回快一點 */ if (now() - P.ack >= (now() - P.late < 1500 ? 150 : 800)) { P.ack = now(); tx.publish('match-frame-ack', { session: d.session, frame: d.frame }); } }
  }); tx.onPresence((a, who) => P.pres.push(a + ' ' + who)); await tx.enter({ n: id }); return P;
}
const start = (P, B = null) => P.tx.publish('srv-start', { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, frameAck: 1, seats: [[P.id, null], [B && B.id, null]], names: {}, rules: { speed: .7, count: 2, lv: 2, to: 15 } });
const gap = (P, from = 0) => { const f = P.frames.filter(t => t >= from); return f.length < 2 ? 1e9 : Math.max(...f.slice(1).map((t, i) => t - f[i])); };
// 從卡住到「又收得到、而且是本人在打」幾秒
const ready = async (P, t0, most = 25) => { for (;;) { const f = P.frames.at(-1); if (f > t0 + 700 && !P.sub && now() - f < 600 && P.settled?.()) return Math.max(f0(P, t0), P.backAt > t0 ? P.backAt : 0) - t0; if (now() - t0 > most * 1000) return most * 1000; await wait(20); } };
const f0 = (P, t0) => { const f = P.frames.filter(t => t > t0 - 500); let worst = 0, at = t0; for (let i = 1; i < f.length; i++) if (f[i] - f[i - 1] > worst) { worst = f[i] - f[i - 1]; at = f[i]; } return at; };
const res = {}, many = (n, f) => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
try {
  for (let i = 0; i < 100 && !log.includes('listening'); i++) await wait(100); assert.ok(log.includes('listening'), log.slice(-800));
  assert.ok(/w\.rxAt - w\.ackAt >= \(w\.rxAt - w\.late < 1500 \? 150 : 800\)/.test(src), '回報畫格的規則改了：這裡也要改'); const S = {};
  for (const kind of ['old', 'all']) for (const sec of [1, 2, 3, 4, 6]) S[`${kind === 'old' ? '只有這條卡住' : '網路整個卡住'} ${sec} 秒`] = () => many(TRY, async k => {
    const a = await page(`R${kind}${sec}${k}`, 'pa'), b = await page(`R${kind}${sec}${k}`, 'pb'); start(a, b); await wait(2500 + k * 370); assert.ok(a.c.VM.on); a.pres.length = b.pres.length = 0;
    const bytes = b.W.bytes, t0 = now(); a.W.jam(kind, sec); a.settled = () => now() - t0 > sec * 1000 + 1200; const ms = await ready(a, t0); await wait(600);
    (res[`${kind} ${sec}`] ||= []).push({ ms: Math.round(ms), sub: a.subN, line: a.tx.line() - 1, socks: a.socks.length - 1, out: b.pres.filter(x => x === 'leave ' + a.id).length });
    assert.ok(!a.stopped, '不能當成被別的分頁頂掉'); assert.ok(!a.bad, a.bad); assert.equal(a.ses.size, 1, '同一場'); assert.equal(b.pres.filter(x => x === 'leave ' + a.id).length, 0, '別人看不到他離開'); assert.equal((await b.tx.members()).filter(m => m.id === a.id).length, 1, '房間裡只有一個他'); assert.equal(a.socks.filter(s => s.readyState === 1).length, 1, '只剩一條');
    if (sec <= 2) assert.equal(a.tx.line(), 1, '自己會好的不換'); if (kind === 'old' && sec >= 3) assert.ok(ms < 4200, '最慢 4.2 秒接上：' + ms); if (kind === 'old') assert.equal(a.subN, 0, '電腦還沒接手就回來了');
  });
  S['接到一半舊的自己好了：不會兩條都沒有、電腦不接手'] = () => many(3, async k => { const a = await page('KEEP' + k, 'pa'); start(a); await wait(1500 + k * 300); a.W.all = true; while (a.socks.length < 2) await wait(5); a.W.free(); await wait(1500); assert.ok(!a.stopped); assert.equal(a.socks.filter(s => s.readyState === 1).length, 1); assert.equal(a.socks.length, 2); assert.equal(a.ses.size, 1); assert.equal(a.subN, 0); assert.ok(now() - a.frames.at(-1) < 600); });
  S['還沒開始接、舊的就好了：留舊的'] = async () => { const a = await page('KEEP9', 'pa'); start(a); await wait(1500); a.c.Math = Object.assign(Object.create(Math), { random: () => 1, max: Math.max, min: Math.min, round: Math.round }); a.W.jam('old'); while (!a.c.hit) { await wait(5); if (now() - a.frames.at(-1) > 3050) break; } a.W.free(); await wait(1500); assert.ok(a.socks.length <= 2); assert.ok(!a.stopped); assert.ok(now() - a.frames.at(-1) < 600); };
  S['一直停停停：30 秒內只提早換一次，之後照舊等 5 秒'] = async () => { const a = await page('MANY', 'pa'); start(a); await wait(1500); const t0 = now(); for (let k = 0; k < 4; k++) { a.W.jam('old', 4); await wait(4600); } assert.ok(now() - t0 < 30000); assert.equal(a.tx.line(), 2, '換了 ' + (a.tx.line() - 1)); assert.ok(!a.stopped); };
  S['切到背景：不換'] = async () => { const a = await page('HIDE', 'pa'); start(a); await wait(1500); a.doc.hidden = true; a.W.jam('old', 7); await wait(8000); assert.equal(a.socks.length, 1); assert.ok(now() - a.frames.at(-1) < 600); };
  S['整頁停住 4 秒（不是網路）：先等資料補進來，不換'] = async () => { const a = await page('FREEZE', 'pa'); start(a); await wait(1500); a.skew += 4000; await wait(1500); assert.equal(a.socks.length, 1); };
  S['輪到他發球時卡住：接回來馬上再收到「你發球」'] = async () => { const a = await page('SERVE', 'pa'); start(a); while (!a.serve.length) await wait(5); assert.equal(a.serve[0][1], a.id); const t0 = now(); a.W.jam('old', 20); while (!a.serve.some(([t, id]) => t > t0 + 1000 && id === a.id)) { assert.ok(now() - t0 < 5000, '5 秒內要再收到'); await wait(20); } res.serve = [{ ms: Math.round(a.serve.at(-1)[0] - t0), sub: a.subN }]; assert.equal(a.subN, 0); };
  S['大家一起卡：換線的時間錯開'] = async () => { const A = []; for (let i = 0; i < 6; i++) A.push(await page('ALL' + i, 'pa')); for (const a of A) start(a); await wait(1800); for (const a of A) a.W.jam('old', 20); await wait(4500); const at = A.map(a => a.W.at[1]).filter(Boolean); assert.equal(at.length, 6); const sp = Math.max(...at) - Math.min(...at); res.spread = [{ ms: Math.round(sp) }]; assert.ok(sp > 120, '全部擠在 ' + sp); };
  S['一直接不回去：出現「再試一次」，按了接回來'] = async () => { const a = await page('LOST', 'pa'), b = await page('LOST', 'pb'); start(a, b); await wait(1500); const port = a.W.port; a.W.all = true; a.c.setTimeout = (f, ms) => setTimeout(f, ms / 20); while (!a.gone) await wait(50); const n = a.socks.length; await wait(1500); assert.equal(a.socks.length, n, '放棄後不再一直試'); a.c.setTimeout = setTimeout; a.W.free(); const again = a.gone; again(); await wait(2500); assert.equal(a.gone, null); assert.ok(now() - a.frames.at(-1) < 600, '又收得到'); assert.equal(a.ses.size, 1); again(); await wait(300); assert.equal(a.socks.filter(s => s.readyState === 1).length, 1, '多按不會多一條'); assert.ok(port); };
  S['放棄之後切回來、網路恢復：自己再接'] = async () => { const a = await page('LOST2', 'pa'), b = await page('LOST2', 'pb'); start(a, b); await wait(1500); a.doc.hidden = true; a.W.all = true; for (const s of a.socks) s.w.terminate(); a.c.setTimeout = (f, ms) => setTimeout(f, ms / 20); while (!a.notes.some(([m]) => /放棄連線/.test(m))) await wait(50); assert.ok(!a.gone, '人不在就先不跳'); a.c.setTimeout = setTimeout; a.W.free(); a.doc.hidden = false; for (const f of a.c.NET_VIS.pokes) f(); await wait(2500); assert.ok(now() - a.frames.at(-1) < 600); };
  const bad = []; await Promise.all(Object.entries(S).map(async ([n, f]) => { try { await f(); console.log('通過', n); } catch (e) { bad.push(n); console.log('沒過', n, e && e.message); } }));
  for (const [k, a] of Object.entries(res)) console.log(' ', k, a.map(x => Object.values(x).join('/')).join('  '));
  console.log('  （毫秒到能再打／被電腦代打幾次／換了幾條／多開幾條／別人看到離開）');
  assert.deepEqual(bad, []); assert.ok(!/TypeError|ReferenceError|match error/.test(log), log.slice(-1200)); console.log('PASS stall-swap');
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
