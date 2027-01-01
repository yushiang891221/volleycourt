'use strict';
// 12-30 總機看圖發現：兩個人進房，手機畫面中間一大片褐色＝大家都站在門口同一點，鏡頭在別人身體裡
//   一、進房不站同一點：房主在中間，其他人沿著牆左右排開；晚到的人看到同一格有人就換空的（練習、沒有房間照舊站門口）
//   二、剛好同一點也會讓開；兩個真人各算各的、看到的對方慢 0.08～0.2 秒，也不會一起滑走（比賽核心複查抓到的：亂數選邊約一半會滑走）；不會被推出牆外
// 用法：node tests/verify-room-spawn.cjs（不開瀏覽器；OLD=1 用亂數選邊的舊寫法，要沒過）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j + b.length); };
let push = cut(rd('12-match-2v2.js'), 'const BODY_PREV', '\n}\n'); const spawn = rd('07-z-room-spawn.js').replace('const SPAWN =', 'var SPAWN =');
if (process.env.OLD) { const n = push.replace('id ? NET.me < id : Math.random() < 0.5', 'Math.random() < 0.5'); assert.notEqual(n, push); push = n; }
assert(/roomSpawn\(ent\);/.test(rd('05-walk.js')) && /if \(SPAWN\.on\) roomSpawnStep\(\);\n  if \(typeof HG [^\n]+\n  else \{\n    if \(dt > 0\) vbBodyPush/.test(rd('05-walk.js')) && /SPAWN\.early = others\.map/.test(rd('07-net.js')), '有接上');
let now = 0; const WALL = 13.1, wall = (x, z) => [Math.max(-WALL, Math.min(WALL, x)), Math.max(-WALL, Math.min(WALL, z))], S = { x: -7, z: 13.5, nx: 0, nz: 1 }, E = { x: 13.5, z: 2, nx: 1, nz: 0 };
function client(me, ent, search = '?room=A') {
  const c = { walk: { x: 0, z: 0, yaw: Math.random() * 6 }, camera: { position: { x: 0, z: 0 } }, VM: { on: false, ai: new Map() }, VB: {}, NET: { me, peers: new Map() }, location: { search }, URLSearchParams, performance: { now: () => now }, vmWireNow: () => now, SHARE_CLK: null, Math, WeakMap, Map, Object, sfx() {}, THREE: { Vector3: class {} }, roomSpectator: () => false, entryInfo: () => ent, collide: wall, document: null };
  vm.runInNewContext(push + spawn, c); c.enter = () => { c.walk.x = ent.x - ent.nx * 1.6; c.walk.z = ent.z - ent.nz * 1.6; c.roomSpawn(ent); };
  c.see = (id, x, z) => { const p = c.NET.peers.get(id) || { av: { g: { position: { x, y: 0, z }, visible: true } } }; p.last = { x, z }; Object.assign(p.av.g.position, { x, z }); c.NET.peers.set(id, p); };
  c.step = () => { if (c.SPAWN.on) c.roomSpawnStep(); c.vbBodyPush(0.016); }; return c;
}
const gap = (a, b) => Math.hypot(a.walk.x - b.walk.x, a.walk.z - b.walk.z);

// 一、排開
for (const ent of [S, E]) {
  const door = [ent.x - ent.nx * 1.6, ent.z - ent.nz * 1.6];
  for (const q of ['', '?mode=practice', '?room=A&host=1']) { const c = client('a', ent, q); c.enter(); assert.deepEqual([c.walk.x, c.walk.z], door, q + ' 站門口'); }
  const seen = new Set(); for (let i = 0; i < 300; i++) { const c = client('a', ent); c.enter(); const dx = c.walk.x - door[0], dz = c.walk.z - door[1], d = Math.hypot(dx, dz); assert(Math.abs(dx * ent.nx + dz * ent.nz) < 1e-9, '沿著牆排，不站到別人前面'); assert(d > 0.8 && d < 4.6, '離房主 ' + d); seen.add(Math.round((dx + dz) * 10)); } assert.equal(seen.size, 10, '十個位置');
}
// 十二個人一個一個進來：晚到的人先不知道別人在哪，0.1～0.5 秒後位置才到 → 最後沒有兩個人在同一格
for (let r = 0; r < 200; r++) {
  const room = [], ent = r % 2 ? S : E;
  for (let i = 0; i < 12; i++) { const c = client('p' + Math.random().toString(36).slice(2, 9), ent, i ? '?room=A' : '?room=A&host=1'); c.enter(); c.SPAWN.early = room.map((o) => o.NET.me); for (const o of room) c.NET.peers.set(o.NET.me, { av: { g: { position: { x: 0, y: 0, z: 0 }, visible: false } } });
    if (i) c.roomSpawnStep(); now += 100 + Math.random() * 400; for (const o of room) { c.see(o.NET.me, o.walk.x, o.walk.z); if (c.SPAWN.on) c.roomSpawnStep(); } room.push(c); }
  for (let i = 0; i < 12; i++) for (let j = 0; j < i; j++) assert(gap(room[i], room[j]) > 0.7, '兩個人站同一格 ' + gap(room[i], room[j]));
}
{ const c = client('a', S); c.enter(); c.SPAWN.early = ['b']; c.walk.x += 1; c.see('b', c.walk.x, c.walk.z); const x = c.walk.x; c.roomSpawnStep(); assert.equal(c.walk.x, x, '自己走開了就不再搬'); }

// 二、兩邊各跑一份，跑 10 秒：看到的對方慢 0.08～0.2 秒，而且是每 1/15 秒一筆、中間用滑的補（跟遊戲一樣）
//   r % 3：0 一開始就同一點、1 差一點點、2 從旁邊跳過來（對方畫面上是「滑過來」，兩邊看到的左右相反，舊的推法會一起滑走；真的開兩個網頁抓到的）
let far = 0; const slid = [0, 0, 0];
for (let r = 0; r < 600; r++) {
  const ent = r % 2 ? S : E, a = client('p' + Math.random().toString(36).slice(2, 9), ent), b = client('p' + Math.random().toString(36).slice(2, 9), ent), kind = r % 3, x0 = 0, z0 = 0, ang = Math.random() * 6.28, off = kind === 1 ? Math.random() * 0.3 : 0;
  const put = (d) => { a.walk.x = x0 + Math.cos(ang) * d; a.walk.z = z0 + Math.sin(ang) * d; }; put(kind === 2 ? 1.8 : off); b.walk.x = x0; b.walk.z = z0;
  const lag = [80 + Math.random() * 120, 80 + Math.random() * 120], H = [[], []], at = (h, t) => { for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= t) { const p = h[i - 1], q = h[i], u = Math.min(1, (t - p[0]) / (q[0] - p[0])); return [0, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]; } return h[0]; };
  for (let k = 0; k < 625; k++) { now += 16; if (kind === 2 && k === 40) put(0); if (k % 4 === 0) { H[0].push([now, a.walk.x, a.walk.z]); H[1].push([now, b.walk.x, b.walk.z]); if (H[0].length > 12) { H[0].shift(); H[1].shift(); } } const pb = at(H[1], now - lag[0]), pa = at(H[0], now - lag[1]); a.see(b.NET.me, pb[1], pb[2]); b.see(a.NET.me, pa[1], pa[2]); a.step(); b.step(); }
  const m = Math.max(Math.hypot(a.walk.x - x0, a.walk.z - z0), Math.hypot(b.walk.x - x0, b.walk.z - z0)); far = Math.max(far, m); if (m > 1.3 || gap(a, b) < 0.55) slid[kind]++;
}
console.log(`  兩個真人疊在一起，各 200 次，滑走或沒分開：同一點 ${slid[0]}、差一點點 ${slid[1]}、從旁邊過來 ${slid[2]}；最遠 ${far.toFixed(2)} 公尺`); assert.deepEqual(slid, [0, 0, 0], '兩個真人一起滑走');
// 不出牆：在牆角疊在一起；電腦球員不會自己讓，也要讓開
for (let r = 0; r < 100; r++) { const c = client('a', r % 2 ? S : E), x = r % 3 ? WALL : -7, z = WALL; c.walk.x = x; c.walk.z = z; if (r % 5) c.see(r % 2 ? 'b' : 'A', x, z); else c.VB.npc = { av: { g: { position: { x, y: 0, z } } } }; for (let k = 0; k < 60; k++) { now += 16; c.vbBodyPush(0.016); assert(Math.abs(c.walk.x) <= WALL + 1e-9 && Math.abs(c.walk.z) <= WALL + 1e-9, '出牆'); } }
{ const c = client('a', S); c.walk.x = -7; c.walk.z = 5; c.VB.npc = { av: { g: { position: { x: -7, y: 0, z: 5 } } } }; c.vbBodyPush(0.016); assert(Math.abs(Math.hypot(c.walk.x + 7, c.walk.z - 5) - 0.6) < 1e-6, '跟電腦疊著要讓開'); assert(!c.walk.knock, '只是讓開，不是被撞飛'); }
{ const c = client('a', S); c.see('b', 5, 0); c.vbBodyPush(0.016); assert.deepEqual([c.walk.x, c.walk.z], [0, 0], '離得遠不動'); }
console.log('PASS 進房不疊在一起');
