'use strict';
// 12-29 使用者「我剛用手機玩測試的發球扣球頓一下還是有奧」：碰球那一下鏡頭不准衝出去又停住，球在畫面上要一直往前走、一直變小
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
(async () => {
const THREE = await import(require('node:url').pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href);
const s = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-z-move-fx2.js'), 'utf8').replace(/\r\n/g, '\n'), i = s.indexOf('function smashCam('), fn = s.slice(i, s.indexOf('\n}', i) + 2); assert(i > 0);
const fly = (lv, k, v0) => {
  const camera = new THREE.PerspectiveCamera(56, 844 / 390, 0.05, 200), v = v0.clone(), p = new THREE.Vector3(0, 3, 0.4); camera.position.set(0, 5, -4.6); camera.lookAt(0, 1.2, 5);
  const E = { camera, HSTOP: { lv }, reduceMotion: false, walk: { on: true }, RP: { on: false }, tpActive: () => true, Math, SMASH: { t: 0, k, hold: 0.05 + 0.06 * k, roll: 0.04 * k, p: new THREE.Vector3(), d: v0.clone().setY(v0.y * 0.3).normalize(), q: new THREE.Quaternion(), on: false } }; vm.createContext(E); vm.runInContext(fn, E);
  const size = [], y = [], see = () => { camera.updateMatrixWorld(); const q = p.clone().project(camera); y.push(-q.y); size.push(1 / p.distanceTo(camera.position) / Math.tan(camera.fov * Math.PI / 360)); }; see(); const c0 = camera.position.clone(), f0 = camera.fov; let moved = 0;
  for (let n = 0; n < 18; n++) { E.SMASH.t += 1 / 60; p.addScaledVector(v, 1 / 60); v.y -= 9.8 / 60; vm.runInContext('smashCam(true)', E); see(); moved = Math.max(moved, camera.position.distanceTo(c0), Math.abs(camera.fov - f0)); vm.runInContext('smashCam(false)', E); assert(camera.position.distanceTo(c0) < 1e-9 && Math.abs(camera.fov - f0) < 1e-9, '畫完鏡頭要還原'); }
  return { size, y, moved };
};
for (const [n, k, v] of [['扣球', 0.9, new THREE.Vector3(0, -5, 24)], ['輕一點的扣球', 0.35, new THREE.Vector3(0, -3, 16)], ['發球', 0.6, new THREE.Vector3(0, 4, 17)]]) {
  const r = fly(0, k, v); assert(r.moved < 1e-9, n + '：鏡頭不動'); for (let j = 1; j <= 10; j++) {   /* 0.17 秒內；更遠是自然往下掉 */ assert(r.size[j] < r.size[j - 1], `${n}：第 ${j} 格球變大了（像停住、倒退）`); assert(r.y[j] < r.y[j - 1], `${n}：第 ${j} 格球在畫面上倒退`); }
  const o = fly(2, k, v); assert(o.moved > 1, n + '：開著擊中停頓時照舊往前頂（比較用）');
}
assert(fly(0, -0.5, new THREE.Vector3(0, 0, 10)).moved > 1, '重扣砸地那一下照舊');
console.log('碰球鏡頭檢查通過：扣球、發球碰到球後，球在畫面上每一格都往前、變小');
})().catch((e) => { console.error(e); process.exit(1); });
