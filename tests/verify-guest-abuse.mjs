// 12-24 效能錯誤查到：訪客（不用登入）亂送資料能讓整台伺服器當掉、吃光記憶體、灌爆流量 → 有帳號的人一起斷線
//   每一段都開一台新的伺服器，另外連一個有帳號的人，最後都要還在：
//   1 缺球的擊球請求  2 暫停中的怪位置  3 一直送 ping 不收回覆（文字、內建、二進位）  4 握手中途斷線  5 灌流量
// 用法：node tests/verify-guest-abuse.mjs [只跑第幾段]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url)), sl = ms => new Promise(r => setTimeout(r, ms)), ONLY = process.argv[2];
let WS; try { WS = createRequire(import.meta.url)(createRequire(import.meta.url).resolve('ws', { paths: [path.join(root, 'server')] })); } catch { console.log('（沒有 ws 套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const until = async (f, what, ms = 10000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await f(); if (v) return v; await sl(30); } throw new Error('等不到：' + what); };
let ipN = 0, bad = 0;
async function section(no, name, run) {
  if (ONLY && ONLY !== String(no)) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-abuse-')), port = 18600 + Math.floor(Math.random() * 600), socks = [];
  fs.writeFileSync(path.join(dir, 'lobby.json'), '{"next":101,"rooms":[],"chats":[]}'); fs.writeFileSync(path.join(dir, 'guest.json'), '{"on":true,"perIp":50,"skipBusy":true}');
  // 記憶體：在伺服器裡面每 0.3 秒寫一次到檔案
  fs.writeFileSync(path.join(dir, 'mem.mjs'), `import fs from 'node:fs'; setInterval(() => fs.writeFileSync(${JSON.stringify(path.join(dir, 'mem.txt'))}, String(Math.round(process.memoryUsage().rss / 1048576))), 300).unref();`);
  const p = spawn(process.execPath, ['--import', 'file:///' + path.join(dir, 'mem.mjs').replace(/\\/g, '/').replace(/^\//, ''), path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(port), LOBBY_FILE: path.join(dir, 'lobby.json'), GUEST_FILE: path.join(dir, 'guest.json'), MAINT_FILE: path.join(dir, 'm.json'), ALLOW_DEV_TOKEN: '1', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const S = { port, out: '', mem: () => +fs.readFileSync(path.join(dir, 'mem.txt'), 'utf8') || 0, alive: () => p.exitCode === null && p.signalCode === null }; p.stdout.on('data', b => S.out += b); p.stderr.on('data', b => S.out += b);
  S.open = (url, protos) => new Promise(ok => { const w = new WS(`ws://127.0.0.1:${port}${url}`, protos, { origin: 'http://localhost', headers: { 'x-forwarded-for': '10.2.0.' + ++ipN } }); socks.push(w); w.got = []; w.bytes = 0; w.on('message', b => { w.bytes += b.length; const s = String(b); if (s[0] === '{') { const m = JSON.parse(s); if (m.t !== 'st' && m.t !== 'emo') w.got.push(m); if (m.t === 'match-frame') { w.session = m.d.session; w.frame = m.d.frame; if (w.ack) w.tell('match-frame-ack', { session: w.session, frame: w.frame }); } } }); w.on('close', c => w.code = c); w.on('error', () => ok(0)); w.once('open', () => ok(w)); w.tell = (t, d = {}) => w.readyState === 1 && w.send(JSON.stringify({ k: 'm', t, d })); });
  S.play = async (n = 2, ack = true) => { const q = await Promise.all(Array.from({ length: n }, () => S.open('/guest?id=x', ['volleycourt', 'guest']))), F = []; for (const w of q) { F.push(await until(() => w.got.find(m => m.k === 'gq-found'), '配對')); w.close(); }
    const R = []; for (const f of F) { const w = await S.open(`/guest-room/${f.room}?id=${f.me}`, ['volleycourt', f.key]); w.ack = ack; w.send('{"k":"enter","d":{}}'); R.push(w); } await until(() => R[0].session, '開賽'); return R; };
  try {
    await until(() => /listening/.test(S.out), '伺服器開起來 ' + S.out, 20000);
    const acc = S.acc = await S.open('/room/ACCOUNT1?id=devUser01', ['volleycourt', 'dev.local.token']), said = await run(S);
    await sl(400); assert.ok(S.alive(), '整台伺服器當掉了：' + (S.out.match(/\w*Error: .*/) || [S.out.slice(-300)])[0]); assert.equal(acc.readyState, 1, '有帳號的人被斷線');
    acc.got.length = 0; assert.ok(await S.open('/room/ACCOUNT2?id=devUser02', ['volleycourt', 'dev.local.token']), '有帳號的人要連得進來'); console.log(`過 ${no}：${name}${said ? '（' + said + '）' : ''}`);
  } catch (e) { bad++; console.log(`沒過 ${no}：${name} → ${e.message}`); } finally { for (const w of socks) try { w.terminate(); } catch { /* 已關 */ } p.kill(); await sl(200); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* 還沒放開 */ } }
}

await section(1, '缺資料的擊球請求', async S => {
  const [a, b] = await S.play(); let id = 1; a.tell('st', { x: 1, z: 1, y: 0, yaw: 0, p: 0 }); await sl(200);   // 送過位置才走得到判擊球那段
  for (const d of [{}, { ball: null }, { ball: {} }, { ball: { p: null } }, { ball: { p: 5, v: 5 } }, { at: 'x', ball: { p: [1], v: [] } }]) a.tell('match-claim', { session: a.session, id: id++, ...d }); await sl(600);
  const n = b.got.length; await sl(500); assert.ok(b.got.length > n, '同一場的另一個人要還收得到比賽'); assert.equal(a.readyState, 1);
});
await section(2, '暫停中的怪位置', async S => {
  const [a, b] = await S.play(2, false); await until(() => /match paused/.test(S.out), '暫停', 9000);
  for (const v of [{}, 1, true, { length: 3 }, [1, 2], [1, null, 'x'], [1e999, 0, 0], 'abc']) { for (const w of [a, b]) w.tell('st', { x: 1, z: 1, y: 0, yaw: 0, p: 0, ts: 1, b: v }); await sl(450); assert.ok(S.alive(), '整台當掉：b＝' + JSON.stringify(v)); }
  for (const w of [a, b]) w.tell('st', { x: 'x', z: {}, y: [], yaw: null, p: {}, ts: 1, b: [0, 2, 0], tp: { length: 8 }, ch: 5, ai: 7, vm: 1 }); await sl(900);
  assert.ok(!/match error/.test(S.out), '怪位置不能讓比賽出錯：' + (S.out.match(/match error.*/) || [])[0]);
});
await section(3, '一直送 ping 不收回覆', async S => {
  const said = [];
  for (const [name, send] of [['文字', w => w.send('ping', { compress: false })], ['內建', w => w.ping('x'.repeat(100))], ['二進位', w => w.send(Buffer.alloc(200), { compress: false })]]) {
    const [a] = await S.play(); await sl(500); const m0 = S.mem(); a._socket.pause(); let n = 0;
    for (const t = Date.now(); Date.now() - t < 6000 && S.alive() && a.readyState === 1 && !a._socket.destroyed;) { for (let i = 0; i < 400 && a.bufferedAmount < 1e6; i++) { send(a); n++; } await new Promise(r => setImmediate(r)); }
    const up = S.mem() - m0; a._socket.resume(); await until(() => a.readyState === 3, name + ' ping 灌太多要被斷線', 4000); assert.ok(up < 60, `${name}：記憶體多了 ${up} MB`); said.push(`${name} +${up} MB`);
  }
  // 有帳號的人也一樣：堆太多就斷，平常的 ping 照回
  S.acc.got.length = 0; const b0 = S.acc.bytes; S.acc.send('ping'); await until(() => S.acc.bytes > b0, '有帳號的人 ping 要回');
  const x = await S.open('/room/ACCOUNT3?id=devUser03', ['volleycourt', 'dev.local.token']); const m0 = S.mem(); x._socket.pause();
  for (const t = Date.now(); Date.now() - t < 8000 && x.readyState === 1 && !x._socket.destroyed;) { for (let i = 0; i < 400 && x.bufferedAmount < 1e6; i++) x.send('ping', { compress: false }); await new Promise(r => setImmediate(r)); }
  assert.ok(S.mem() - m0 < 80, `一般房間：記憶體多了 ${S.mem() - m0} MB`); return said.join('、');
});
await section(4, '握手中途斷線', async S => {
  for (const [u, tk] of [['/guest?id=x', 'guest'], ['/guest-room/G00000000000000000000?id=x', 'zzz'], ['/room/AB12?id=devUser09', 'dev.local.token'], ['/lobby?id=devUser09', 'a.b.c'], ['/lobby?id=devUser09&token=' + 't'.repeat(30), 'dev.local.token']]) for (let r = 0; r < 8; r++) {
    for (let i = 0; i < 20; i++) { const s = net.connect(S.port, '127.0.0.1', () => { s.write(`GET ${u} HTTP/1.1\r\nHost: x\r\nOrigin: http://localhost\r\nX-Forwarded-For: 10.3.${r}.${i}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Protocol: volleycourt, ${tk}\r\n\r\n`); setTimeout(() => s.resetAndDestroy(), i % 5); }); s.on('error', () => {}); }
    await sl(60); assert.ok(S.alive(), '整台當掉：' + u);
  }
});
await section(5, '灌流量', async S => {
  const R = await S.play(4), pad = 'abcdefghij'.repeat(20), base = R.map(w => w.bytes); await sl(3000); const quiet = R.reduce((s, w, i) => s + w.bytes - base[i], 0) / 3;
  // 每秒 38 則（沒超過斷線的線）、盡量大
  const b1 = R.map(w => w.bytes), t0 = Date.now(), iv = setInterval(() => { for (const w of R) { w.tell('emo', { e: 'em', k: 'x', pad: pad.repeat(25) }); w.tell('st', { x: 1, z: 1, y: 0, yaw: Math.random(), p: 0, pad: pad.repeat(2) + Math.random() }); } }, 53);
  await sl(6000); clearInterval(iv); const flood = R.reduce((s, w, i) => s + w.bytes - b1[i], 0) / ((Date.now() - t0) / 1000);
  assert.ok(R.every(w => w.readyState === 1), '沒超過就不斷線'); assert.ok(flood - quiet < 200e3, `4 個人多灌出每秒 ${((flood - quiet) / 1000).toFixed(0)} KB`);
  for (let i = 0; i < 400; i++) R[0].tell('st', { x: 1, z: 1, y: 0, yaw: 0 }); await until(() => R[0].readyState === 3, '灌到很多要馬上斷', 3000); return `一間房平常每秒 ${(quiet / 1000).toFixed(0)} KB，灌的時候 ${(flood / 1000).toFixed(0)} KB`;
});
// 真的打球的量不能被擋：位置每秒 17 則、擊球重送、表情、聲音都要到
await section(6, '正常打球不受影響', async S => {
  const [a, b] = await S.play(); let st = 0; b.on('message', x => { if (String(x).includes('"t":"st"')) st++; }); let n = 0;
  const iv = setInterval(() => { n++; a.tell('st', { tm: 1234.567, sta: 88, x: 5.12, z: -3.21, y: 0.52, yaw: 1.234 + n / 1000, p: 3, b: [1.23, 2.34, 3.45], ts: 1, tp: [1.23, 2.34, 3.45, 1.23, 2.34, 3.45, 0.12, 1], rt: 0.12, bs: 1, ch: { v: 1, f: 'a', h: 3, s: 2, e: 4, b: 5, t: 6 }, vx: 1.234, vz: -0.52, at: 123456, n: '訪客1234', c: '#3E63DD', tj: { x: 'j'.repeat(1200) } }); if (n % 4 === 0) a.tell('match-claim', { session: 'x', id: n, ball: { p: [1, 2, 3], v: [1, 2, 3] } }); if (n % 10 === 0) { a.tell('emo', { e: 'hi5', s: 'a', id: 'a', tm: 0 }); a.tell('ball-sound', { seq: n, kind: 'spike', q: 1, p: [1, 2, 3] }); a.send('ping'); } }, 60);
  let emo = 0, snd = 0; b.on('message', x => { const s = String(x); if (s.includes('"t":"emo"')) emo++; if (s.includes('"t":"ball-sound"')) snd++; }); await sl(5000); clearInterval(iv); await sl(200);
  const w = Math.floor(n / 10); assert.ok(a.readyState === 1 && b.readyState === 1); assert.ok(st >= n * 0.98, `位置送 ${n} 收到 ${st}`); assert.ok(emo >= w && snd >= w, `表情 ${emo}/${w}、聲音 ${snd}/${w}`); return `每秒 ${(n / 5).toFixed(0)} 則位置全到`;
});
// 有登入的人送怪訊息，也不能讓整台當掉
await section(7, '一般房間和大廳的怪訊息', async S => {
  const c = await S.open('/room/ACCOUNT4?id=devUser04', ['volleycourt', 'dev.local.token']), l = await S.open('/lobby?id=devUser05&token=' + 't'.repeat(30), ['volleycourt', 'dev.local.token']);
  for (const v of ['null', '1', '"x"', '[]', '{}', '{"k":"m"}', '{"k":"enter","d":null}', '{"k":"hello","name":{"a":1}}', ...['srv-start', 'st', 'match-claim', 'room-settings', 'chat', 'vc', 'vc-ice', 'like', 'team-again', 'cup-go', 'cup-sub', 'cup-bl', 'rk-quit', 'srv-stop'].flatMap(t => ['', ',"d":null', ',"d":5', ',"d":{"seats":5,"rules":7}'].map(d => `{"k":"m","t":"${t}"${d}}`))]) {
    for (const w of [c, l]) if (w.readyState === 1) w.send(v); await sl(60); assert.ok(S.alive(), '整台當掉：' + v + ' ' + (S.out.match(/\w*Error: .*/) || [])[0]);
  }
  assert.equal(c.readyState, 1, '房間那條要還在');
  for (const url of ['/room/ACCOUNT5?id=devUser06', '/lobby?id=devUser07&token=' + 't'.repeat(30)]) { const w = await S.open(url, ['volleycourt', 'dev.local.token']); w.send('x'.repeat(60000)); await sl(300); assert.ok(S.alive(), '整台當掉：超大訊息 ' + url); }
});
if (bad) { console.log(`verify-guest-abuse：${bad} 段沒過`); process.exit(1); }
console.log('verify-guest-abuse：通過'); process.exit(0);
