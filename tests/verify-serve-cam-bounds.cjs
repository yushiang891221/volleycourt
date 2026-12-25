// 12-25 使用者「發球球會不見（在海灘的時候）」
//   第三人稱：每張場地，人站在走得到的每個地方、面向網子拿著球 → 自己和手上的球都要在畫面裡（真的走路範圍＋真的鏡頭程式）
//   大型體育館的鏡頭範圍要跟以前一模一樣（使用者那邊說體育館不要變）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), read = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8').replaceAll('\r\n', '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href);
  const map = read('03-z-map-scene.js'), ar = read('03-z-map-arena.js'), snow = read('03-z-map-snow.js'), paddy = read('03-z-map-paddy.js'), vc = read('11-volley-control.js'), EYE = 1.62;
  const c = vm.createContext({ Math, THREE, EYE, RADIUS: 0.32, MAPX: { kind: 'beach' }, BALL_OPEN: { on: true, sand: true }, state: { building: { H: 9 } }, outlinePoly: () => [[-17, -13.5], [17, -13.5], [17, 13.5], [-17, 13.5]], okCam: () => false, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
  vm.runInContext(cut(map, 'const MAP_SEA_Y', '// 地形（') + cut(ar, 'const ARENA_X', 'const ARENA_HIDE') + cut(ar, 'function arenaClamp(', 'const ARENA_SEGS')
    + snow.match(/const SNOW_SOLID = [^\n]*\n/)[0] + cut(snow, 'function snowWalkClamp(', '\n}\n') + '\n}\n' + cut(paddy, 'function paddyWalkClamp(', '\n}\n') + '\n}\n'
    + 'function camAt(walk, camera) { const E = new THREE.Vector3(walk.x, EYE, walk.z), dt = 0; (() => {\n' + cut(vc, '  // 鏡頭：在你右肩後上方', '\n}\nfunction tpEnd(') + '\n})(); return camera; }', c);
  const see = (cam, x, y, z) => { const p = new THREE.Vector3(x, y, z), v = p.clone().applyMatrix4(cam.matrixWorldInverse), q = p.project(cam); return v.z < -0.3 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; };
  const N = { arena: [23, 18], beach: [23, 21], snow: [27, 21], paddy: [18, 13] };
  for (const [kind, [mx, mz]] of Object.entries(N)) {
    c.MAPX.kind = kind; c.BALL_OPEN.sand = kind !== 'arena'; let n = 0, far = 0;
    for (const asp of [16 / 9, 4 / 3]) for (let x0 = -mx; x0 <= mx; x0 += 0.5) for (let z0 = -mz; z0 <= mz; z0 += 0.5) {
      const [x, z] = c.mapWalkClamp(x0, z0); if (Math.abs(x) < 9.1 || kind === 'arena' && Math.abs(x) >= 21) continue;   // 發球在底線後；體育館鏡頭照舊不改，貼著最後面牆邊（離網 21 公尺以上）本來就看不到自己
      const walk = { x, z, yaw: Math.atan2(x, z), pitch: -0.21, sit: false }, fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), cam = c.camAt(walk, new THREE.PerspectiveCamera(70, asp, 0.05, 500));
      assert(see(cam, x, 1.4, z), `${kind}：站在 ${x.toFixed(1)}, ${z.toFixed(1)} 看不到自己`); assert(see(cam, x + fx * 0.36, 1.22, z + fz * 0.36), `${kind}：站在 ${x.toFixed(1)}, ${z.toFixed(1)} 手上的球不見`);
      n++; far = Math.max(far, Math.abs(x));
    }
    assert(n > 500, kind + ' 真的有試'); console.log(`PASS ${kind}：底線後到離網 ${far.toFixed(1)} 公尺，自己和手上的球都在畫面裡`);
  }
  c.BALL_OPEN.on = true; c.MAPX.kind = 'arena'; assert.deepEqual([...c.mapCamBox()], [22, -17, 17], '體育館鏡頭範圍不能變'); assert.equal(c.mapCamLow(21, 16), 0.5, '體育館鏡頭高度下限不能變');
  c.MAPX.kind = 'hall'; c.BALL_OPEN.on = false; assert.equal(c.mapCamBox(), null); console.log('PASS 室內球館：鏡頭照舊停在牆內');
})().catch((e) => { console.error(e); process.exit(1); });
