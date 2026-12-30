'use strict';
// 12-30 總機看圖發現：兩個人進房，手機畫面中間一大片褐色＝大家都站在門口同一點，鏡頭在別人身體裡
//   一、進房不站同一點：房主在中間，其他人沿著牆左右排開（練習、沒有房間照舊站門口）
//   二、剛好同一點也會讓開（vbBodyPush 以前距離 0 會跳過）
// 用法：node tests/verify-room-spawn.cjs（不開瀏覽器）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
const spawn = cut(rd('05-walk.js'), '  walk.x = ent.x - ent.nx * 1.6;', '  walk.yaw = Math.atan2(ent.nx, ent.nz)'), push = cut(rd('12-match-2v2.js'), 'const BODY_PREV', '\n}\n') + '\n}\n';

const at = (search, ent) => { const c = { walk: {}, ent, location: { search }, URLSearchParams, Math, collide: (x, z) => [x, z] }; vm.runInNewContext(spawn, c); return [c.walk.x, c.walk.z]; };
for (const ent of [{ x: -7, z: 13.5, nx: 0, nz: 1 }, { x: 13.5, z: 2, nx: 1, nz: 0 }]) {
  const door = [ent.x - ent.nx * 1.6, ent.z - ent.nz * 1.6];
  for (const q of ['', '?mode=practice', '?room=A&host=1']) assert.deepEqual(at(q, ent), door, q + ' 站門口');
  const seen = new Set(); for (let i = 0; i < 300; i++) { const [x, z] = at('?room=A', ent), dx = x - door[0], dz = z - door[1]; assert(Math.abs(dx * ent.nx + dz * ent.nz) < 1e-9, '沿著牆排，不站到別人前面'); const d = Math.hypot(dx, dz); assert(d > 0.8 && d < 4.6, '離房主 ' + d); seen.add(Math.round((dx + dz) * 10)); } assert.equal(seen.size, 10, '十個位置');
}
let now = 0; const mk = (x, z, others) => { const c = { walk: { x, z, yaw: 0 }, VM: { on: false, ai: new Map() }, VB: {}, NET: { peers: new Map(others.map((p, i) => [i, { av: { g: { position: p, visible: true } } }])) }, performance: { now: () => now += 16 }, Math, WeakMap, Map, sfx() {}, THREE: { Vector3: class {} }, roomSpectator: () => false }; vm.runInNewContext(push, c); return c; };
for (let i = 0; i < 50; i++) { const c = mk(-7, 11.9, [{ x: -7, y: 0, z: 11.9 }]); c.vbBodyPush(0.016); assert(Math.abs(Math.hypot(c.walk.x + 7, c.walk.z - 11.9) - 0.6) < 1e-6, '同一點要讓開 0.6 公尺'); assert(Math.abs(c.walk.z - 11.9) < 1e-6, '往左右讓，不擋在前面'); assert(!c.walk.knock, '只是讓開，不是被撞飛'); }
{ const c = mk(0, 0, [{ x: 5, y: 0, z: 0 }]); c.vbBodyPush(0.016); assert.deepEqual([c.walk.x, c.walk.z], [0, 0], '離得遠不動'); }
console.log('PASS 進房不疊在一起');
