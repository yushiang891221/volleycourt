// 12-24 使用者「還有玩家當掉然後跑出兩個」：自訂房間網路突然斷（連線沒有關）再進來，場上只能有一個他，座位、代號還給他。
//   真的開一台伺服器，用「不回應的連線」模擬網路突然斷：TCP 還開著，但不收也不回
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WS = createRequire(path.join(root, 'server/x.js'))('ws'), PORT = 18990 + process.pid % 500, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rejoin-')), wait = ms => new Promise(r => setTimeout(r, ms));
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `globalThis.fetch = async (u, o) => { if (!String(u).includes('/auth/v1/user')) throw new Error('不連外'); const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return { ok: true, json: async () => ({ id: p.sub, identities: [{ provider: 'google' }] }) }; };`);
const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), MAINT_FILE: path.join(tmp, 'none.json') }; for (const k of Object.keys(env)) if (/SUPABASE|KEY|DEV_TOKEN/i.test(k)) delete env[k];
let log = ''; const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env }); srv.stdout.on('data', b => log += b); srv.stderr.on('data', b => log += b);
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b', all = [];
function join(room, id, who, re = 1) {
  return new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}/room/${room}?id=${id}&b=1${re ? '&re=1' : ''}`, ['volleycourt', tok(who)], { origin: 'http://localhost' }), c = { ws, id, got: [], codes: [], t0: Date.now() }; all.push(ws);
    c.send = (t, d) => ws.send(JSON.stringify({ k: 'm', t, d })); c.see = a => c.got.filter(m => m.k === 'p' && m.a === a).map(m => m.id);
    c.dead = () => { ws._socket.pause(); };   // 網路突然斷：不收、不回 ping，也沒有關閉
    ws.on('close', x => { c.codes.push(x); no(new Error('closed ' + x)); }); ws.on('error', no);
    ws.on('message', m => { m = String(m); if (m === 'pong') return; m = JSON.parse(m); c.got.push(m); if (m.k === 'as') c.id = m.id; if (m.k === 'hello') { c.ms = Date.now() - c.t0; c.hello = m.members.map(x => x.id); ws.send(JSON.stringify({ k: 'enter', d: { n: '球員' } })); setTimeout(() => ok(c), 60); } }); });
}
const start = (c, a, b) => c.send('srv-start', { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, seats: [[a, null], [b, null]], names: {}, rules: { speed: .7, count: 2, lv: 2, to: 15 } });
const sess = c => c.got.filter(m => m.t === 'vm' && m.d?.e === 'start').at(-1)?.d.session, frame = c => c.got.filter(m => m.t === 'match-frame').at(-1)?.d.frame, gone = r => log.includes(r + ' tick perf');
const team = c => c.got.filter(m => m.t === 'vm' && m.d?.e === 'start').at(-1)?.d.team.flat();
try {
  for (let i = 0; i < 100 && !log.includes('listening'); i++) await wait(100); assert.ok(log.includes('listening'), log);
  const S = {
    async '比賽中斷線（沒有關閉）再進來：一個他、原本代號、原本座位'() {
      const a = await join('AAA', 'pold1', 1), b = await join('AAA', 'pbob1', 2); start(a, 'pold1', 'pbob1'); await wait(500); a.dead();
      const c = await join('AAA', 'pnew1', 1); assert.equal(c.id, 'pold1'); assert.deepEqual(c.hello, ['pbob1']); assert.ok(c.ms < 5000, '進房不能超過網頁等的 6 秒');
      assert.deepEqual(b.see('leave'), ['pold1']); assert.deepEqual(b.see('enter'), ['pold1'], '別人看到的還是同一個代號，沒有第二個');
      c.send('room-match-sync', { fresh: 1 }); await wait(300); assert.ok(team(c).includes('pold1'), '座位還在');
      const f0 = b.got.length; c.send('st', { x: 1, z: 1, y: 0, yaw: 0, p: 0 }); await wait(200); assert.ok(b.got.slice(f0).some(m => m.t === 'st' && m.f === 'pold1'), '他動得了');
    },
    async '還沒開打時斷線再進來：也只有一個'() {
      const a = await join('BBB', 'pold2', 3), b = await join('BBB', 'pbob2', 4); a.dead(); const c = await join('BBB', 'pnew2', 3);
      assert.equal(c.id, 'pold2'); assert.deepEqual(c.hello, ['pbob2']); assert.deepEqual(b.see('leave'), ['pold2']);
    },
    async '舊版網頁：拿新代號進來，但舊的要清掉'() {
      const a = await join('CCC', 'pold3', 5), b = await join('CCC', 'pbob3', 6); a.dead(); const c = await join('CCC', 'pnew3', 5, 0);
      assert.equal(c.id, 'pnew3'); assert.deepEqual(c.hello, ['pbob3']); assert.deepEqual(b.see('leave'), ['pold3']); assert.ok(b.see('enter').includes('pnew3'));
    },
    async '真的開兩個分頁：舊的在背景（不送訊息、只會自動回）不能被踢'() {
      const a = await join('DDD', 'ptab1', 7), b = await join('DDD', 'pbob4', 8); await wait(4500); const c = await join('DDD', 'ptab2', 7);
      assert.equal(c.id, 'ptab2'); assert.ok(c.ms < 1000, '有回應就不用等'); assert.deepEqual(c.hello.sort(), ['pbob4', 'ptab1']); assert.deepEqual(a.codes, []); assert.deepEqual(b.see('leave'), []);
      await assert.rejects(join('DDD', 'ptab3', 7), /4029/, '同一個帳號第三個照舊不能進');
    },
    async '兩個分頁都斷了：兩條都清掉，拿回有座位的那個'() {
      const x = await join('EEE', 'pidle', 9), a = await join('EEE', 'pseat', 9), b = await join('EEE', 'pbob5', 10); start(a, 'pseat', 'pbob5'); await wait(300); x.dead(); a.dead();
      const c = await join('EEE', 'pnew5', 9); assert.equal(c.id, 'pseat'); assert.deepEqual(c.hello, ['pbob5']); assert.deepEqual(b.see('leave').sort(), ['pidle', 'pseat']);
    },
    async '比賽中網頁正常關掉再打開：座位也還他；別的帳號拿不走'() {
      const a = await join('FFF', 'pold6', 11), b = await join('FFF', 'pbob6', 12); start(a, 'pold6', 'pbob6'); await wait(300); a.ws.close(4010, 'page gone'); await wait(200);
      const z = await join('FFF', 'pzed6', 13); assert.equal(z.id, 'pzed6'); const c = await join('FFF', 'pnew6', 11); assert.equal(c.id, 'pold6'); assert.equal(b.see('enter').filter(x => x === 'pold6').length, 1);
    },
    async '同一頁自己重連（代號一樣）：馬上換，不用等'() {
      const a = await join('GGG', 'psame', 14); a.dead(); const c = await join('GGG', 'psame', 14, 0); assert.equal(c.id, 'psame'); assert.ok(c.ms < 1000);
    },
    async '房裡只有他一個，斷線再進來：比賽還在，沒有被收掉'() {
      const a = await join('HHH', 'polo8', 15); start(a, 'polo8', null); await wait(300); a.dead(); const c = await join('HHH', 'pnew8', 15); assert.equal(c.id, 'polo8'); c.send('room-match-sync', { fresh: 1 }); await wait(400);
      assert.ok(team(c)?.includes('polo8')); const n = c.got.filter(m => m.t === 'match-frame').length; await wait(600); assert.ok(c.got.filter(m => m.t === 'match-frame').length > n, '比賽畫面還在送');
    },
    async '只有他一個真人，網路斷了（連線也斷）：比賽停住，用新代號回來是同一場、同座位，也拿得到這場的設定'() {
      const a = await join('JJJ', 'pone1', 18), rs = { e: 'state', order: ['pone1'], speed: .7, count: 2, lv: 2, to: 15, bestOf: 1, revision: 5, term: 0, flow: { phase: 'playing', ready: ['pone1'], picks: ['pone1', null, null, null], court: 'c', deadline: 0, round: 1 } };
      a.send('room-settings', rs); start(a, 'pone1', null); await wait(700); const ses = sess(a), f0 = frame(a); assert.ok(ses && f0 > 0); a.ws.terminate(); await wait(3000);
      const c = await join('JJJ', 'pone2', 18); assert.equal(c.id, 'pone1'); assert.deepEqual(c.got.find(m => m.k === 'as').rs, rs); c.send('room-match-sync', { fresh: 1 }); await wait(500);
      assert.equal(sess(c), ses, '同一場'); assert.ok(frame(c) > f0 && frame(c) - f0 < 90, '沒人的 3 秒比賽要停住：' + f0 + '→' + frame(c)); const f1 = frame(c); await wait(500); assert.ok(frame(c) > f1, '接著打');
    },
    async '斷、回、又斷：從最後一次重算 20 秒；沒回來就收乾淨'() {
      let a = await join('KKK', 'pone3', 19); start(a, 'pone3', null); await wait(300); a.ws.terminate(); await wait(9000); a = await join('KKK', 'pone3', 19, 0); await wait(300); a.ws.terminate();
      await wait(14000); assert.ok(log.includes('KKK match start') && !gone('KKK'), '第一次斷線算起 23 秒，第二次才 14 秒：還要留著'); await wait(7500); const c = await join('KKK', 'pone4', 19); assert.equal(c.id, 'pone4', '超過 20 秒：那場已經收掉');
    },
    async '自己按離開：馬上收，不留'() {
      const a = await join('LLL', 'pone5', 20); start(a, 'pone5', null); await wait(300); a.ws.close(1000, 'bye'); await wait(300); const c = await join('LLL', 'pone6', 20); assert.equal(c.id, 'pone6');
    },
    async '一個斷線、另一個接著按離開：斷線的那個還在 20 秒內，比賽要留給他'() {
      const a = await join('MMM', 'pone7', 21), b = await join('MMM', 'pbob7', 22); start(a, 'pone7', 'pbob7'); await wait(300); a.ws.terminate(); await wait(500); b.ws.close(1000, 'bye'); await wait(500); const c = await join('MMM', 'pone8', 21); assert.equal(c.id, 'pone7');
    },
    async '留著的時候別人進來：不會看到空比賽一直跑，時間到只收比賽、不踢他'() {
      const a = await join('NNN', 'pone9', 23); start(a, 'pone9', null); await wait(300); a.ws.terminate(); await wait(300); const z = await join('NNN', 'pzed9', 24); assert.equal(z.id, 'pzed9'); await wait(20500);
      assert.deepEqual(z.codes, []); assert.ok(log.includes('NNN 打球的人沒回來，收掉那場')); const c = await join('NNN', 'pone0', 23); assert.equal(c.id, 'pone0');
    },
    async '聊天：轉給別人，伺服器不出錯'() {
      const a = await join('III', 'pcha1', 16), b = await join('III', 'pcha2', 17); start(a, 'pcha1', 'pcha2'); await wait(300); a.send('chat', { text: 'hi' }); await wait(200); assert.ok(b.got.some(m => m.t === 'chat'));
    },
  };
  const bad = []; await Promise.all(Object.entries(S).map(async ([n, f]) => { try { await f(); console.log('通過', n); } catch (e) { bad.push(n); console.log('沒過', n, e && e.message); } }));
  assert.deepEqual(bad, []); assert.ok(!/RoomChat|receive error|match error|進房失敗|TypeError|ReferenceError/.test(log), log.slice(-1500));
  { // 網頁：用伺服器留的設定回到「比賽中」，自己是房主、座位還在；別的階段、已經有房主時不動
    const out = [], w = {}; vm.runInNewContext(fs.readFileSync(path.join(root, 'js/room-settings.js'), 'utf8'), { window: w, setTimeout, clearTimeout, setInterval, clearInterval, Date, JSON, Math });
    const mk = () => w.createRoomSettings({ id: 'pone1', creator: true, send: d => out.push(d), changed() {}, keepPlaying: () => true }), rs = { e: 'state', order: ['pone1'], speed: .7, count: 2, lv: 2, to: 15, bestOf: 3, map: 'beach', revision: 5, term: 1, flow: { phase: 'playing', ready: ['pone1', 'pgone'], picks: ['pone1', null, 'pgone', null], court: 'c', deadline: 0, round: 4 } };
    let R = mk(); R.start(); assert.equal(R.resume({ ...rs, flow: { ...rs.flow, phase: 'waiting' } }), false); assert.equal(R.resume(rs), true); const s = R.snapshot; assert.ok(s.isHost); assert.deepEqual([...s.order], ['pone1']); assert.equal(s.flow.phase, 'playing'); assert.equal(s.flow.round, 4); assert.deepEqual([...s.flow.picks], ['pone1', null, 'pgone', null]); assert.equal(s.to, 15); assert.equal(s.bestOf, 3); assert.equal(s.map, 'beach'); assert.equal(out.at(-1).term, 2); assert.equal(R.resume(rs), false); assert.equal(R.end(), true, '房主照樣能結束'); R.close(); console.log('通過 網頁用伺服器留的設定回到比賽中');
  }
  { // 網頁：伺服器還他代號時照著改，之後自己重連都用那個代號、不再要 re
    const src = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n'), i = src.indexOf('async function cfTransport('), j = src.indexOf('\n}\n', i) + 3, urls = [], socks = [];
    class W { constructor(u) { urls.push(u); socks.push(this); this.readyState = 1; setTimeout(() => { if (socks.length === 1) this.onmessage({ data: '{"k":"as","id":"pold9"}' }); this.onmessage({ data: '{"k":"hello","members":[]}' }); }, 5); } send() {} close() {} }
    const ctx = { WebSocket: W, GUEST_SEAT: null, DEV_LOCAL: true, CUP_WATCH: false, NET: { me: 'pnew9' }, VM: {}, NET_VIS: { pokes: new Set() }, netQuiet: () => true, netStatus() {}, netCount() {}, vmAwayMute: () => false, vmAwayFresh: () => false, renderMpList() {}, setTimeout, clearTimeout, setInterval, clearInterval, console, encodeURIComponent, Date, performance };
    vm.runInNewContext(src.slice(i, j) + ';globalThis.go = cfTransport', ctx); const tx = await ctx.go('R', 'pnew9', 'ws://x');
    assert.equal(ctx.NET.me, 'pold9'); assert.equal(tx.back, true); assert.match(urls[0], /id=pnew9&b=1&re=1$/); socks[0].onclose({ code: 1006 }); await wait(900); assert.match(urls[1], /id=pold9&b=1$/); const last = []; socks.at(-1).close = c => last.push(c); tx.close(4010); tx.close(); assert.deepEqual(last, [4010, 1000], '關掉網頁和按離開要分得出來');
    assert.match(src, /addEventListener\('pagehide', \(\) => \{ NET\.pageGone = true; netLeave\(true\)/); assert.match(src, /NET\.tx\.close\(NET\.pageGone \? 4010 : 1000\)/); console.log('通過 網頁拿回原本代號、重連照用');
  }
  for (const [name, ranked, silent, want] of [['第一次逾時：馬上再連一次就進得去', false, 1, 2], ['兩次都逾時：照舊當成連不上，不會一直試', false, 9, 2], ['積分賽逾時：照舊由外面重試，這裡不多連', true, 9, 1]]) {
    const src = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n'), i = src.indexOf('async function cfTransport('), j = src.indexOf('\n}\n', i) + 3, urls = [];
    class W { constructor(u) { urls.push(u); this.readyState = 1; if (urls.length > silent) setTimeout(() => { this.onmessage({ data: '{"k":"as","id":"pold9"}' }); this.onmessage({ data: '{"k":"hello","members":[]}' }); }, 5); } send() {} close() {} }
    const ctx = { WebSocket: W, GUEST_SEAT: null, DEV_LOCAL: true, CUP_WATCH: false, NET: { me: 'pnew9' }, VM: {}, NET_VIS: { pokes: new Set() }, netQuiet: () => true, netRanked: () => ranked, netStatus() {}, netCount() {}, vmAwayMute: () => false, vmAwayFresh: () => false, renderMpList() {}, setTimeout: (f, ms) => setTimeout(f, ms === 6000 ? 60 : ms), clearTimeout, setInterval, clearInterval, console, encodeURIComponent, Date, performance };
    vm.runInNewContext(src.slice(i, j) + ';globalThis.go = cfTransport', ctx); const tx = await ctx.go('R', 'pnew9', 'ws://x').catch(e => e.message);
    if (silent === 1) { assert.equal(ctx.NET.me, 'pold9'); tx.close(); } else assert.equal(tx, 'timeout'); assert.equal(urls.length, want, name); assert.ok(urls.every(u => /&re=1$/.test(u))); console.log('通過', name);
  }
  console.log('自訂房間斷線再進來：全部通過');
} catch (e) { console.error(e); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
