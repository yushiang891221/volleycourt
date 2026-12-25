// 12-26 比賽打完後，藏在背景的網頁每 2 秒還在問「這場在嗎」：伺服器每次都把整份結算送給整間房，還寫一行紀錄（12-25 有兩場各寫了一個多小時）
//   打完後：結算只回給問的人、問很多次就放慢、不寫紀錄；還在打的比賽照舊
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WS = createRequire(path.join(root, 'server/x.js'))('ws'), PORT = 19500 + process.pid % 400, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'after-')), wait = ms => new Promise(r => setTimeout(r, ms));
// 測試用：收到 test-over 就當作打完（送一份跟真的差不多大的結算、停住）
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `globalThis.fetch = async (u, o) => { if (!String(u).includes('/auth/v1/user')) throw new Error('不連外'); const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return { ok: true, status: 200, json: async () => ({ id: p.sub, identities: [{ provider: 'google' }] }) }; };
const { MatchHost } = await import(${JSON.stringify(pathToFileURL(path.join(root, 'server/match/host.mjs')).href)}); const old = MatchHost.prototype.receiveMsg;
MatchHost.prototype.receiveMsg = function (t, d, from) { if (t !== 'test-over') return old.call(this, t, d, from); this.g.VM.phase = 'over'; this.publish('vm', { e: 'result', id: 'r1', session: this.g.VM.wire?.session, sc: [15, 3], perf: Array.from({ length: 200 }, (_, i) => ({ i, v: Math.random() })) }); this.stop(); };`);
const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), MAINT_FILE: path.join(tmp, 'none.json') }; for (const k of Object.keys(env)) if (/SUPABASE|KEY|DEV_TOKEN/i.test(k)) delete env[k];
let log = ''; const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env }); srv.stdout.on('data', b => log += b); srv.stderr.on('data', b => log += b);
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b', all = [];
const join = (room, id, who) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}/room/${room}?id=${id}&b=1`, ['volleycourt', tok(who)], { origin: 'http://localhost' }), c = { ws, got: [] }; all.push(ws);
  c.send = (t, d) => ws.send(JSON.stringify({ k: 'm', t, d })); c.n = (t, e) => c.got.filter(m => m.t === t && (!e || m.d?.e === e)).length;
  ws.on('error', no); ws.on('message', m => { m = String(m); if (m === 'pong') return; m = JSON.parse(m); c.got.push(m); if (m.k === 'hello') { ws.send(JSON.stringify({ k: 'enter', d: { n: id } })); ok(c); } }); });
const NOTE = '收不到資料時伺服器還沒送出去的量', ask = c => c.send('room-match-sync', { stalled: true, session: 'old', frame: 5 });
try {
  for (let i = 0; i < 100 && !log.includes('listening'); i++) await wait(100); assert.ok(log.includes('listening'), log);
  const a = await join('AAA', 'pa', 1), b = await join('AAA', 'pb', 2);
  a.send('srv-start', { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, seats: [['pa', null], ['pb', null]], names: {}, rules: { speed: .7, count: 2, lv: 2, to: 15 } }); await wait(600);
  const s0 = b.n('vm', 'start'); assert.ok(s0 > 0, '開打了'); ask(b); await wait(300); assert.ok(b.n('vm', 'start') > s0, '還在打：照舊補送開賽資料');
  a.send('test-over', {}); await wait(400); assert.equal(a.n('vm', 'result'), 1); assert.equal(b.n('vm', 'result'), 1);
  const syncs = a.n('room-match-sync'), at = log.length;
  for (let i = 0; i < 20; i++) { ask(b); await wait(100); } await wait(300);
  const nb = b.n('vm', 'result') - 1, na = a.n('vm', 'result') - 1, rows = log.slice(at).split('\n').filter(l => l.includes(NOTE) || l.includes('client stalled')).length;
  console.log(JSON.stringify({ '問了': 20, '問的人又收到結算': nb, '沒問的人也收到': na, '紀錄多了幾行': rows }));
  assert.ok(nb >= 1 && nb <= 3, '頭幾次要回、之後放慢'); assert.equal(na, 0, '別人不該收到'); assert.equal(a.n('room-match-sync'), syncs, '也不轉給別人'); assert.equal(rows, 0, '打完就不寫紀錄');
  const c = await join('AAA', 'pc', 3); c.send('room-match-sync', { fresh: 1 }); await wait(300); assert.equal(c.n('vm', 'result'), 1, '剛打開網頁回來的人：馬上拿到結算');
  a.send('srv-start', { c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, count: 2, seats: [['pa', null], ['pb', null]], names: {}, rules: { speed: .7, count: 2, lv: 2, to: 15 } }); await wait(500);
  const s1 = b.n('vm', 'start'); ask(b); await wait(300); assert.ok(b.n('vm', 'start') > s1, '再打一場：馬上又照舊回');
  console.log('打完後還一直問：過了');
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { for (const w of all) try { w.terminate(); } catch (_) { /* 已關 */ } srv.kill(); await wait(200); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(); }
