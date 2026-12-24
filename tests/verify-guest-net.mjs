// 12-24 訪客連線和隔離（server/rt/guest-rooms.mjs、server/shared/guest-gate.mjs、server.mjs 的 /guest、/guest-room）
//   使用者 12-24「不登入也能玩，但就是只有訪客之間自己配對，不會去影響到有帳號玩家」。真的把伺服器開起來連：
//   一個訪客、兩個訪客、有帳號的人拿訪客房號、訪客拿一般房號、名額滿、關掉開關；加上改名字、亂送訊息、中途離開和回來
// 用法：node tests/verify-guest-net.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createGuestGate, ipKey, guestIp } from '../server/shared/guest-gate.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), read = f => fs.readFileSync(path.join(root, f), 'utf8'), sl = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = f(); if (v) return v; await sl(20); } throw new Error('等不到：' + (typeof what === 'function' ? what() : what)); };

// ---- 1. 名額、位址、開關（不用開伺服器）
{
  assert.equal(ipKey('::ffff:1.2.3.4'), '1.2.3.4');
  assert.equal(ipKey('2001:b011:7:8:aaaa::1'), ipKey('2001:b011:7:8:ffff:2:3:4'), '同一個家用 IPv6 換位址還是同一個'); assert.notEqual(ipKey('2001:b011:7:8::1'), ipKey('2001:b011:7:9::1'));
  assert.equal(guestIp({ headers: { 'x-forwarded-for': '9.9.9.9, 1.2.3.4' }, socket: {} }), '1.2.3.4', '自己寫的位址不算，只信 Caddy 看到的');
  let t = 1e9, file = null, L = { matches: 0, busy: false }, maint = null; const G = createGuestGate({ every: 0, now: () => t, load: () => L, locked: () => maint, read: () => { if (file === null) throw Object.assign(new Error(), { code: 'ENOENT' }); if (file === 'EACCES') throw Object.assign(new Error(), { code: 'EACCES' }); return file; } });
  assert.equal(G.closed(), null, '沒有設定檔＝開著');
  for (const f of ['{ "on": false }', '壞掉', '[]', 'EACCES', '{ "on": "false" }', '']) { file = f; G.check(); assert.equal(G.closed(), 'off', '該關掉：' + f); }
  file = '{ "on": true, "rooms": 2, "people": 9999, "perIp": -3 }'; G.check(); assert.equal(G.closed(), null); assert.deepEqual(G.limits(), { rooms: 2, total: 12, people: 300, perIp: 6, skipBusy: false }, '名額有上限、亂寫的不收');
  maint = '19:00 維修'; assert.equal(G.closed(), 'maint'); assert.equal(G.roomWhy([], ['a']), 'maint'); maint = null;
  for (let i = 0; i < 6; i++) { assert.equal(G.admit('a'), null); G.enter('a'); } assert.equal(G.admit('a'), 'ip', '同位址最多 6 條'); assert.equal(G.admit('b'), null); G.leave('a'); assert.equal(G.admit('a'), null);
  for (let i = 0; i < 30; i++) G.admit('a'); assert.equal(G.admit('a'), 'rate', '同位址一直連'); t += 61e3; assert.equal(G.admit('a'), null, '過一分鐘就好');
  file = '{ "people": 6 }'; G.check(); G.enter('b'); assert.equal(G.admit('c'), 'full', '訪客總人數'); file = null; G.check();
  const R = (...ips) => ({ ips: new Set(ips) });
  assert.equal(G.roomWhy(Array(6).fill(R('x')), ['y']), 'full'); assert.equal(G.roomWhy([R('x'), R('x')], ['x', 'z']), 'ip', '同位址同時 2 間'); assert.equal(G.roomWhy([R('x')], ['x']), null);
  L = { matches: 11, busy: false }; assert.equal(G.roomWhy([], ['x']), null); assert.equal(G.roomWhy([R('q')], ['x']), 'full', '有帳號的人已經很多場：不開訪客場');
  L = { matches: 0, busy: true }; assert.equal(G.roomWhy([], ['x']), 'busy', '伺服器忙：不開訪客場'); L = { matches: 0, busy: false };
  for (let i = 0; i < 6; i++) G.opening(['x']); assert.equal(G.roomWhy([], ['x']), 'ip', '10 分鐘最多 6 間'); t += 601e3; assert.equal(G.roomWhy([], ['x']), null);
}
// ---- 2. 跟有帳號的人完全分開、不寫資料庫（看程式）
{
  const rooms = read('server/rt/guest-rooms.mjs'), gate = read('server/shared/guest-gate.mjs'), q = read('server/shared/guest-queue.mjs'), srv = read('server/rt/server.mjs');
  for (const [n, s] of [['guest-rooms', rooms], ['guest-gate', gate], ['guest-queue', q]]) assert.ok(!/supabase|fetch\(|record_match|service_role/i.test(s.replace(/^\s*\/\/.*$/gm, '')), n + ' 不能碰資料庫');
  assert.deepEqual([...rooms.matchAll(/^import .* from '(.*)'/gm)].map(m => m[1]), ['node:crypto', '../match/host.mjs'], '訪客房只用比賽裁判');
  assert.ok(!/訪客|guest/i.test(read('server/shared/verify-player.mjs')), '登入檢查沒有放寬');
  const up = srv.slice(srv.indexOf('function guestUpgrade('), srv.indexOf("server.on('upgrade', async"));
  assert.ok(!/\b(rooms|hosts|rankedRooms|L)\b\s*[.[]/.test(up), '訪客入口沒有碰一般房間、大廳');
}

let WS; try { WS = createRequire(import.meta.url)(createRequire(import.meta.url).resolve('ws', { paths: [path.join(root, 'server')] })); } catch { console.log('（沒有 ws 套件，略過真的連線）'); process.exit(process.env.CI ? 1 : 0); }
const { createGuestRooms, GUEST_CODE, GUEST_COURT } = await import('../server/rt/guest-rooms.mjs');
{ // 球場位置跟比賽頁載的場館一樣（轉錯邊的話左右會相反）
  const c = JSON.parse(read('server/match/venue-bs-shenjing.json')).items.find(i => i.type === 'vb'); assert.deepEqual([GUEST_COURT.x, GUEST_COURT.z, GUEST_COURT.rot], [c.x, c.z, c.rot]);
  const m = read('src/gym/game/04-planner-legacy.js').match(/^const HALL_FIXED = (\{.*\});/m), h = JSON.parse(m[1]).items.find(i => i.type === 'vb'); assert.deepEqual([h.x, h.z, h.rot || 0], [c.x, c.z, c.rot], '網頁內建的球館');
}
{ // 有人沒進場：只來一個 → 請他自己跟電腦打、房間收掉；來兩個（三人房）→ 先開，沒來的電腦打
  class S extends EventEmitter { readyState = 1; out = []; send(s) { if (s !== 'pong') this.out.push(JSON.parse(s)); } close(c) { if (this.readyState === 3) return; this.readyState = 3; this.code = c; this.emit('close'); } say(o) { this.emit('message', Buffer.from(JSON.stringify(o)), false); } }
  const G = createGuestGate({ every: 0, read: () => '{}' }), R = createGuestRooms({ gate: G, waitMs: 150 });
  const go = (r, p) => { const s = r.forPlayer(p), w = new S(); assert.ok(R.seatOk(r.code, s.me, s.key)); assert.ok(!R.seatOk(r.code, s.me, s.key + 'x')); assert.ok(!R.seatOk(r.code, s.me, undefined)); R.join(w, r.code, s.me); w.say({ k: 'enter', d: {} }); return w; };
  const P = (...n) => n.map(x => ({ player: x, name: '訪客' + x, ip: x }));
  const a = R.open([P('1'), P('2')]), w = go(a, '1'); await sl(260);
  assert.ok(w.out.some(m => m.t === 'guest-solo' && m.f === 'srv')); assert.equal(w.code, 4004); assert.equal(R.size(), 0);
  const b = R.open([P('3', '5'), P('4')]), w3 = go(b, '3'), w4 = go(b, '4'); await sl(260);
  const st = w3.out.find(m => m.t === 'vm' && m.d.e === 'start'); assert.ok(st, '兩個人到就開'); assert.ok(R.get(b.code).h.subbed.has(b.forPlayer('5').me), '沒來的換電腦'); w3.close(); w4.close(); R.get(b.code).h.stop();
  assert.throws(() => R.open([P('1', '2', '3'), []])); assert.throws(() => R.open([[], []]));
}

// ---- 3. 真的伺服器
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guest-net-')), port = 19300 + Math.floor(Math.random() * 500), cfg = path.join(dir, 'guest.json');
fs.writeFileSync(path.join(dir, 'lobby.json'), JSON.stringify({ next: 101, rooms: [], chats: [] })); fs.writeFileSync(cfg, '{ "on": true, "rooms": 2, "perIp": 50, "skipBusy": true }');
const p = spawn(process.execPath, [path.join(root, 'server/rt/server.mjs')], { env: { ...process.env, PORT: String(port), LOBBY_FILE: path.join(dir, 'lobby.json'), GUEST_FILE: cfg, ALLOW_DEV_TOKEN: '1', SUPABASE_SERVICE_ROLE_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; p.stdout.on('data', b => out += b); p.stderr.on('data', b => out += b);
let ipN = 0; const all = [];
const open = (url, protos, { origin = 'http://localhost', ip = '10.0.0.' + ++ipN } = {}) => new Promise(ok => {   // 連上回 ws，被擋回狀態碼
  const ws = new WS(`ws://127.0.0.1:${port}${url}`, protos, { origin, headers: { 'x-forwarded-for': ip } }); ws.got = []; all.push(ws);
  ws.on('message', b => { const s = String(b); if (s !== 'pong') ws.got.push(JSON.parse(s)); }); ws.on('close', c => { ws.code = c; });
  ws.once('open', () => ok(ws)); ws.once('unexpected-response', (_, r) => { r.resume(); ok(r.statusCode); }); ws.on('error', () => ok(0));
});
const queue = o => open('/guest?id=gtest', ['volleycourt', 'guest'], o);
const seat = async (f, o) => { const w = await open(`/guest-room/${f.room}?id=${f.me}`, ['volleycourt', f.key], o); if (typeof w === 'number') return w;
  w.me = f.me; w.tell = (t, d = {}) => w.readyState === 1 && w.send(JSON.stringify({ k: 'm', t, d })); w.ack = true; w.x = 0;
  w.on('message', b => { const m = String(b)[0] === '{' && JSON.parse(String(b)); if (m && m.t === 'match-frame' && w.ack) w.tell('match-frame-ack', { session: m.d.session, frame: m.d.frame }); }); return w; };
const enter = w => w.send(JSON.stringify({ k: 'enter', d: { n: '管理員', c: '#000', admin: 1, dv: 'phone' } }));
const has = (w, f) => w.got.find(f), msg = (w, t, e) => has(w, m => m.t === t && (!e || m.d.e === e));
const pair = async (n = 2) => { const q = await Promise.all(Array.from({ length: n }, () => queue())); return Promise.all(q.map(async w => { const m = await until(() => has(w, m => m.k === 'gq-found' || m.k === 'gq-bots'), '配對'); w.close(); return m; })); };
const status = async () => (await fetch(`http://127.0.0.1:${port}/status`)).json();
try {
  await until(() => /listening/.test(out), () => '伺服器開起來 ' + out, 20000);
  // 一個訪客：等 15 秒沒人 → 自己跟電腦打
  const lone = await queue(), t0 = Date.now(); assert.equal((await until(() => has(lone, m => m.k === 'gq'), '倒數')).left, 15);
  const bots = await until(() => has(lone, m => m.k === 'gq-bots'), '改跟電腦打', 20000); assert.equal(bots.why, 'none'); assert.ok(Date.now() - t0 > 13500); console.log('PASS 一個訪客：15 秒沒人就跟電腦打');

  // 兩個訪客：同一間、各一邊、伺服器開賽
  const [fa, fb] = await pair(); assert.equal(fa.k, 'gq-found', JSON.stringify(fa) + out.slice(-600)); assert.equal(fa.room, fb.room); assert.match(fa.room, GUEST_CODE); assert.notEqual(fa.key, fb.key); assert.ok(!JSON.stringify(fa).includes(fb.key), '拿不到別人的票');
  // 票不對、別人的座位、沒有票、假房號、別的網站都進不來
  const G = `/guest-room/${fa.room}`;
  assert.equal(await open(`${G}?id=${fa.me}`, ['volleycourt', fb.key]), 403); assert.equal(await open(`${G}?id=nobody00`, ['volleycourt', fa.key]), 403); assert.equal(await open(`${G}?id=${fa.me}`, ['volleycourt']), 403);
  assert.equal(await open(`/guest-room/G${'0'.repeat(20)}?id=${fa.me}`, ['volleycourt', fa.key]), 403); assert.equal(await open('/guest', ['volleycourt', 'guest'], { origin: 'https://evil.example' }), 403);
  // 有帳號的人拿訪客房號 → 進不去
  for (const u of [`/room/${fa.room}?id=devUser0001`, `/room/${fa.room}?id=devUser0001&watch=1`]) assert.equal(await open(u, ['volleycourt', 'dev.local.token']), 403, u);
  // 訪客拿一般房號、大廳 → 進不去（拿訪客的票或亂寫的通行證都一樣）
  const acc = await open('/room/ABCD1234?id=devUser0002', ['volleycourt', 'dev.local.token']); assert.equal(typeof acc, 'object', '有帳號的人開一般房間照常');
  for (const u of ['/room/ABCD1234', '/lobby']) for (const tk of [fa.key, 'guest', undefined]) { const r = await open(`${u}?id=${fa.me}`, tk ? ['volleycourt', tk] : ['volleycourt']); assert.ok(r === 401 || r === 403, `${u} 訪客要被擋：${r}`); }
  assert.equal(await open(`/guest-room/ABCD1234?id=${fa.me}`, ['volleycourt', fa.key]), 403);
  console.log('PASS 訪客房和一般房間、大廳互相進不去');

  const a = await seat(fa), b = await seat(fb); enter(a); await sl(200); assert.ok(!msg(a, 'vm', 'start'), '人還沒到齊不開'); enter(b);
  const st = (await until(() => msg(a, 'vm', 'start'), () => '開賽 ' + out.slice(-800))).d; await until(() => msg(b, 'vm', 'start'), '開賽 b');
  assert.equal(st.to, 5); assert.equal(st.team.flat().length, 4); assert.ok(st.team[0].includes(fa.me) !== st.team[0].includes(fb.me), '兩個訪客各一邊'); assert.equal(st.team.flat().filter(i => /^ai/.test(i)).length, 2);
  assert.match(st.names[fa.me], /^訪客\d{4}$/); const pres = await until(() => has(a, m => m.k === 'p' && m.id === fb.me), '對方進場'); assert.equal(pres.d.n, st.names[fb.me], '自己寫的名字不算'); assert.equal(pres.d.admin, undefined);
  await until(() => msg(a, 'match-frame'), '比賽畫格'); console.log('PASS 兩個訪客：同一場、各一邊、空位電腦、5 分');

  // 亂送：聊天、語音、房間設定、假的比賽結果、假裝裁判都不轉、不理
  for (const t of ['chat', 'voice', 'rtc', 'room-settings', 'srv-start', 'srv-maint', 'like', 'match-frame', 'match-result', 'guest-solo', 'srv-fail', 'fun-item']) a.tell(t, { text: 'x', e: 'x' });
  a.tell('vm', { e: 'result', win: 0 }); a.tell('vm', { e: 'start' }); a.tell('st', { x: 1, z: 2, yaw: 0, n: '假名字', c: '#123456', tj: { a: 1 }, tt: '冠軍' }); a.send('不是 JSON'); a.send(JSON.stringify([1])); a.send(JSON.stringify({ k: 'm', t: 'st', d: null }));
  const s1 = await until(() => has(b, m => m.t === 'st' && m.f === fa.me), '對方動作'); assert.equal(s1.d.n, st.names[fa.me]); assert.notEqual(s1.d.c, '#123456'); assert.equal(s1.d.tj, undefined); assert.equal(s1.d.tt, undefined);
  await sl(300); assert.deepEqual([...new Set(b.got.filter(m => m.f === fa.me).map(m => m.t))], ['st'], '只轉比賽要用的'); assert.equal(a.readyState, 1); console.log('PASS 名字、稱號、球衣換掉；聊天語音和假訊息都丟掉');

  // 名額滿（這台設 2 間）
  const [fc] = await pair(); assert.equal(fc.k, 'gq-found'); const [fd, fe] = await pair(); assert.deepEqual([fd.k, fd.why, fe.why], ['gq-bots', 'full', 'full']);
  const S1 = await status(); assert.equal(S1.guests.rooms, 2); assert.equal(typeof (await open('/lobby?id=devUser0003&token=' + 't'.repeat(30), ['volleycourt', 'dev.local.token'])), 'object', '訪客滿了，有帳號的人照進大廳'); console.log('PASS 名額滿：訪客改跟電腦打，有帳號的人不受影響');

  // 中途離開 → 電腦接手；回來 → 換回本人；另一個人一直有畫格
  const n0 = b.got.length; a.close(); const sub = await until(() => b.got.slice(n0).find(m => m.t === 'vm' && m.d.e === 'sub' && m.d.id === fa.me), () => '電腦接手 ' + JSON.stringify([...new Set(b.got.slice(n0).map(m => m.t + ':' + (m.d?.e || '')))]), 12000); assert.ok(sub);
  const n1 = b.got.length; await sl(500); assert.ok(b.got.slice(n1).some(m => m.t === 'match-frame'), '比賽繼續');
  const a2 = await seat(fa); assert.equal(typeof a2, 'object', '同一張票可以回來'); enter(a2); a2.tell('room-match-sync', { fresh: 1 }); assert.equal((await until(() => msg(a2, 'vm', 'start'), '回來拿到開賽資料')).d.to, 5);
  const iv = setInterval(() => a2.tell('st', { x: 1, z: 2, yaw: 0 }), 100); await until(() => b.got.slice(n1).find(m => m.t === 'vm' && m.d.e === 'unsub' && m.d.id === fa.me), () => '換回本人 ' + JSON.stringify([...new Set(b.got.slice(n1).map(m => m.t + ':' + (m.d?.e || '')))]) + out.slice(-500), 15000); clearInterval(iv);
  console.log('PASS 中途離開電腦接手、回來換回本人');

  // 關掉開關：不用重開；排隊中的改跟電腦打、打到一半的繼續
  const w1 = await queue(); fs.writeFileSync(cfg, '{ "on": false }'); const off = await until(() => has(w1, m => m.k === 'gq-bots'), '關掉後改跟電腦打', 17000); console.log('  （關掉的原因：' + off.why + '）');
  await until(() => /訪客配對關掉/.test(out), '開關', 17000); assert.equal(await queue(), 503); const n2 = b.got.length; await sl(400); assert.ok(b.got.slice(n2).some(m => m.t === 'match-frame'), '打到一半的打完');
  const S2 = await status(); assert.equal(S2.guests.off, 'off'); assert.equal(typeof (await open('/room/EFGH5678?id=devUser0004', ['volleycourt', 'dev.local.token'])), 'object'); console.log('PASS 關掉開關：不用重開伺服器');
  // 全部走光：房間收掉
  for (const w of [a2, b]) w.close(); await until(() => /收訪客房 \S+ empty/.test(out), '收房', 20000);
  assert.ok(!/match error|TypeError|ReferenceError/.test(out), out); assert.equal(p.exitCode, null);
  console.log('verify-guest-net：通過');
} catch (e) { console.error(out.slice(-1500)); throw e; } finally { for (const w of all) try { w.terminate(); } catch { /* 已關 */ } p.kill(); await sl(200); fs.rmSync(dir, { recursive: true, force: true }); }
process.exit(0);
