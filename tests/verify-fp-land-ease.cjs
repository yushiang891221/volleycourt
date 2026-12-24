'use strict';
// 12-24 第一人稱扣球落地鏡頭不再一格彈回：不開瀏覽器，把真的 vbAirStep／vbClearAir／walkLandEase 拿出來跑一次扣球
//   量畫面角度（walk.pitch＋walkLandEase）每格轉多少；瞄準角度 walk.pitch 落地後要馬上回到原本（判定不能變）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const dir = path.join(__dirname, '..', 'src/gym/game'), A = fs.readFileSync(path.join(dir, '05-walk.js'), 'utf8'), B = fs.readFileSync(path.join(dir, '11-volley-control.js'), 'utf8');
const fn = (s, n) => { const i = s.indexOf(`function ${n}(`); assert(i >= 0, '找不到 ' + n); const j = s.indexOf('\n}', i); return s.slice(i, j + 2); };
assert(/camera\.rotation\.set\(walk\.pitch \+ FP_HIT\.pitch \+ le \+/.test(A), '鏡頭沒有用 walkLandEase');
const D = 180 / Math.PI;
function run(fps, hitAt, ease) {
  const c = { Math, performance: { now: () => c.now }, now: 0, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), JUMP_G: 9.8, VBSettings: { values: { cameraAssist: true } }, vbCourt: () => null, vbAirSet: () => false, staGame: () => false, sfx() {}, hands: {}, pose: '',
    walk: { pitch: 0.2, contactUntil: 0, air: { t: 0, y: 0.001, vy: 5, g: 9.8, camK: 1, camT: 10 / 9.8, camOff: 0 } } };
  vm.createContext(c); vm.runInContext(B.match(/const CAM_SPIKE_MAX = [^;]+;/)[0] + A.match(/const LAND_EASE = [^;]+;/)[0] + ['vbSpikeCamOffset', 'vbClearAir', 'vbAirStep'].map((n) => fn(B, n)).join('\n') + fn(A, 'walkLandEase'), c);
  const dt = 1 / fps; let last = null, worst = 0, low = 9, end = 0, aimBack = null;
  for (let i = 0; i < fps * 2; i++) {
    c.now += dt * 1000; const t = i * dt; if (hitAt && Math.abs(t - hitAt) < dt / 2) c.walk.contactUntil = c.now + 900;   // 打到球（vbMine）
    const was = !!c.walk.air; vm.runInContext(`vbAirStep(${dt})`, c); const e = vm.runInContext(`walkLandEase(${dt})`, c), v = c.walk.pitch + (ease ? e : 0);
    if (was && !c.walk.air) aimBack = c.walk.pitch; if (last != null) worst = Math.max(worst, Math.abs(v - last) * D); last = v; low = Math.min(low, v); end = v;
  }
  return { worst, low: (0.2 - low) * D, end, aimBack };
}
for (const fps of [30, 60, 144]) {
  const old = run(fps, 0.5, false), now = run(fps, 0.5, true), miss = run(fps, 0, true), lim = 60 / fps * 1.0;
  console.log(`${fps} 張：扣到球落地，一格最多轉 以前 ${old.worst.toFixed(2)} 度 → 現在 ${now.worst.toFixed(2)} 度（低頭 ${now.low.toFixed(1)} 度）；沒打 ${miss.worst.toFixed(2)} 度`);
  assert(old.worst > 8, '重現不到以前的彈跳，檢查本身失效'); assert(now.worst < lim, `${fps} 張：一格轉 ${now.worst.toFixed(2)} 度，太跳`);
  assert(Math.abs(now.aimBack - 0.2) < 1e-6, '落地後瞄準角度沒有馬上回到原本'); assert(Math.abs(now.end - 0.2) < 1e-6, '畫面最後沒有回到瞄準的方向');
}
console.log('PASS 第一人稱扣球落地鏡頭慢慢回來，瞄準不變');
