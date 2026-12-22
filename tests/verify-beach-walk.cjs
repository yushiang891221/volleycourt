// 沙灘上真人不會被看不見的球館牆擋住（使用者 12-14「要，拿掉」）；海、看台、救生員塔才擋。室內照舊停在牆邊
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
const map = read('03-z-map-scene.js'), walk = read('05-walk.js');
const wall = [[-17, -13.5, 17, -13.5], [17, -13.5, 17, 13.5], [17, 13.5, -17, 13.5], [-17, 13.5, -17, -13.5]];
const c = vm.createContext({ Math, MAPX: { kind: 'beach' }, RADIUS: 0.32, BALL_OPEN: { on: false, sand: false }, mapHidden: (t) => c.BALL_OPEN.on && t === 'plant', CAT: { plant: { h: 1 }, bench: { h: 0.5 } }, STOW: new Set(), practiceCarts: new Map(), walk: { off: new Set() },
  state: { items: [{ id: 'a', type: 'plant', x: 12, z: 0 }, { id: 'b', type: 'bench', x: -12, z: 0 }] }, sizeOf: () => ({ w: 1, d: 1 }), toLocalOf: (i, x, z) => [x - i.x, z - i.z], toWorldOf: (i, x, z) => [x + i.x, z + i.z],
  blockers: () => wall, solidSegs: () => [[0, -5.5, 0, 5.5]], hallBounds: () => ({ x0: -17, x1: 17, z0: -13.5, z1: 13.5 }), clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
vm.runInContext(cut(map, 'const MAP_SEA_Y', '// 地形（') + cut(walk, 'function solidBoxes(', '// 2026-12-05'), c);
const go = (x, z, dx, dz) => { for (let i = 0; i < 3000; i++) [x, z] = c.collide(x + dx * 0.05, z + dz * 0.05); return [x, z]; };
const near = (v, w, m) => assert(Math.abs(v - w) < 0.02, `${m}：${v.toFixed(2)}，應該是 ${w}`);
near(go(8, 8, 1, 0)[0], 16.68, '室內 +x 停在牆邊'); near(go(8, 8, 0, 1)[1], 13.18, '室內 +z 停在牆邊'); near(go(8, 0, 1, 0)[0], 11.244, '室內盆栽會擋');
c.BALL_OPEN.on = c.BALL_OPEN.sand = true;
near(go(8, 0, 1, 0)[0], 21.5, '沙灘 +x 走到水邊，藏起來的盆栽不擋'); near(go(8, 8, -1, 0)[0], -21.5, '沙灘 -x 也走到水邊（12-22 兩端都是海）'); near(go(5, 0, 0, -1)[1], -16, '沙灘 -z 走到水邊');
near(go(8, 0, 0, 1)[1], 15.04, '涼亭會擋（12-22 看台拆掉改涼亭）'); near(go(12.5, 0, 0, 1)[1], 20, '涼亭旁邊走得過去'); assert(go(0, 0, 0, 1)[1] < 16.1, '營火長凳會擋'); near(go(-8, 0, -1, 0)[0], -11.244, '看得到的板凳會擋'); near(go(3, 0, -1, 0)[0], 0.32, '球網會擋');
{ const [x, z] = go(10, -8, 1, -1); assert(x > 17 && z < -11, '轉角沿著海岸走'); for (let k = 0; k < 200; k++) { const [a, b] = c.collide(k * 0.12, -30); assert(vm.runInContext(`mapShoreD(${a}, ${b})`, c) > 0.49, '不會走進海裡'); } }
{ const [x, z] = go(-10, -8, -1, -1); assert(x < -17 && z < -11, '-x 轉角也沿著海岸走'); for (let k = 0; k < 200; k++) { const [a, b] = c.collide(-k * 0.12, -30); assert(vm.runInContext(`mapShoreD(${a}, ${b})`, c) > 0.49, '-x 不會走進海裡'); } }
assert(go(-21, 8, 0, 1)[1] < 13.2, '救生員塔會擋');
console.log('PASS 沙灘：真人走到兩端水邊都不會被隱形牆擋；涼亭、營火、救生員塔、板凳、球網會擋；室內照舊');
// 大型體育館（12-14）：沒有舊球館的牆，走到場邊擋板前面才停；轉角是圓的
const ar = read('03-z-map-arena.js'); vm.runInContext(cut(ar, 'const ARENA_X', 'const ARENA_HIDE') + cut(ar, 'function arenaClamp(', 'const ARENA_SEGS'), c); c.BALL_OPEN.sand = false;
near(go(8, 0, 1, 0)[0], 21.55, '大館 +x 走到擋板前'); near(go(5, 0, 0, 1)[1], 16.55, '大館 +z 走到擋板前'); near(go(5, 0, 0, -1)[1], -16.55, '大館 -z 走到擋板前');
{ const [x, z] = go(10, 8, 1, 1); assert(Math.hypot(x - 17, z - 12) < 4.9 && x > 18, '轉角不會走進看台：' + [x, z]); }
console.log('PASS 大型體育館：走到場邊擋板才停，沒有隱形牆');
