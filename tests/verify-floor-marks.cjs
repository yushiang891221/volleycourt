// 地上的圖不能被地板蓋住（2026-12-23 使用者：「場地的地板會有把噴漆跟體力圈蓋住的問題 可能遮全部或是遮一半」）
// 一、沙灘、雪地：地面有高有低 → 噴漆切小格貼著地面、體力圈照坡度傾斜再抬高，每一點都要高過地面
// 二、室內：照舊平放（噴漆 1.2 cm、體力圈 7 cm）
// 三、練球室只有線的球場先畫，白線不會蓋在噴漆上
// 四、體育館、沙灘、雪地把舊球館藏起來 → 不能噴在看不見的牆上
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const fn = (src, name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, '找不到 ' + name); let d = 0, j = src.indexOf(') {', i) + 2; for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && !--d) break; } return src.slice(i, j + 1); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href);
  const scene = read('03-z-map-scene.js'), spray = read('07-z-spray.js'), match = read('13-match-6v6.js'), venue = read('03-venue-build.js');
  // 假地面：格子粗細不一（跟手機一樣粗）、沙堆高低 ±20 cm
  const xs = [], zs = []; for (let x = -6; x <= 6; x += x < 0 ? 0.6 : 0.35) xs.push(x); for (let z = -6; z <= 6; z += 0.6) zs.push(z);
  const pos = []; for (const z of zs) for (const x of xs) pos.push(x, 0.12 * Math.sin(x * 1.7) + 0.09 * Math.cos(z * 2.3 + x), z);
  const ctx = { THREE, Math, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), MAPX: { kind: 'beach', gnd: { xs, zs, nx: xs.length, nz: zs.length, pos } }, SPRAY: { FLOOR: +spray.match(/FLOOR: ([\d.]+)/)[1] } };
  vm.createContext(ctx);
  vm.runInContext(["const mapSoft = () => MAPX.kind === 'beach' || MAPX.kind === 'snow';", scene.match(/const _mlUp = [^\n]*/)[0], fn(scene, 'mapMeshY'), fn(scene, 'mapLayFlat'), fn(spray, 'sprayDrape'), 'Object.assign(globalThis, { mapMeshY, mapLayFlat, sprayDrape });'].join('\n'), ctx);

  // 高度跟真的三角形一致：拿 three 的射線打同一塊網格來對
  const g = new THREE.BufferGeometry(), idx = [], nx = xs.length; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  g.setIndex(idx); const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  const ground = (x, z) => { ray.set(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)); return ray.intersectObject(mesh)[0].point.y; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, spots = Array.from({ length: 60 }, () => [rnd() * 9 - 4.5, rnd() * 9 - 4.5]);
  for (const [x, z] of spots) assert(Math.abs(ctx.mapMeshY(x, z) - ground(x, z)) < 1e-4, `地面高度對得上 ${x.toFixed(2)},${z.toFixed(2)}`);

  const r = +match.match(/mapLayFlat\(r, g\.position\.x, g\.position\.z, ([\d.]+), 0\.07\)/)[1]; let ringLow = 9, sprayLow = 9;
  for (const [x, z] of spots) {
    const o = new THREE.Object3D(); ctx.mapLayFlat(o, x, z, r, 0.07); o.updateMatrixWorld();
    for (let k = 0; k < 48; k++) for (const q of [0.46, 0.64, r]) { const p = new THREE.Vector3(Math.cos(k * Math.PI / 24) * q, 0, Math.sin(k * Math.PI / 24) * q).applyMatrix4(o.matrixWorld); ringLow = Math.min(ringLow, p.y - ground(p.x, p.z)); }
    const P = ctx.sprayDrape(x, z, rnd() * 6).attributes.position; for (let i = 0; i < P.count; i++) sprayLow = Math.min(sprayLow, P.getY(i) - ground(P.getX(i), P.getZ(i)));
  }
  console.log(`體力圈最低離地 ${(ringLow * 100).toFixed(1)} cm、噴漆每個角最低離地 ${(sprayLow * 100).toFixed(1)} cm`);
  assert(ringLow > 0, '體力圈整圈高過地面'); assert(sprayLow > 0.011, '噴漆貼在地面上');
  console.log('PASS 沙灘、雪地：體力圈和噴漆不會埋進地裡');

  ctx.MAPX.kind = 'arena'; const o = new THREE.Object3D(); o.rotation.x = 1; ctx.mapLayFlat(o, 2, 3, r, 0.07);
  assert.deepEqual([o.position.x, o.position.y, o.position.z, o.quaternion.w], [2, 0.07, 3, 1]); assert.equal(ctx.mapMeshY(2, 3), 0);
  assert.match(spray, /m\.position\.set\(p\.x, 0\.012, p\.z\)/);
  console.log('PASS 室內：平放在地板上');

  assert.match(scene, /MAPX\.gnd = \{ xs, zs, nx, nz, pos \}/); assert.match(scene, /MAPX\.softKind = null; MAPX\.gnd = null/, '換場地要清掉舊地面');
  assert.match(venue, /if \(lines\) plane\.renderOrder = -3;/); assert(+spray.match(/m\.renderOrder = (-?\d+)/)[1] > -3, '噴漆在球場線之後畫');
  assert.match(fn(spray, 'sprayPlace'), /\.\.\.FLOOR_PO/); assert.match(fn(match, 'staRingMesh'), /FLOOR_PO|polygonOffsetFactor: -8/);
  assert.match(fn(spray, 'sprayAim'), /if \(buildingGroup\.visible\) for \(const h of SPRAY\.ray\.intersectObject\(buildingGroup, true\)\)/, '看不見的牆不能噴');
  console.log('PASS 練球室白線先畫、看不見的牆不能噴');
})().catch((e) => { console.error(e); process.exit(1); });
