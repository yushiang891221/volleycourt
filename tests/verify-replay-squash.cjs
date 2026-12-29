'use strict';
// 12-29 使用者「被打到落地的話從回放看會變形像是很大力打下去的」：回放落地壓扁（src/gym/game/09-y-replay-squash.js），原樣抽出來跑，不開瀏覽器
//   1. 重扣明顯、輕吊幾乎沒有、沙灘雪地壓得少  2. 球底一直貼地、停一下再彈走、之後順順追回原本的球路  3. 放慢那一下真的看得到好幾格，整段長度不變  4. 開關關著跟以前一樣
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict'), { pathToFileURL } = require('url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replaceAll('\r\n', '\n'), rp = read('src/gym/game/09-replay.js'), sq = read('src/gym/game/09-y-replay-squash.js');
const source = (name) => { const i = rp.indexOf(`function ${name}(`); assert(i >= 0, `找不到 ${name}`); let d = 0, j = rp.indexOf('{', rp.indexOf(')', i)); for (; j < rp.length; j++) { if (rp[j] === '{') d++; else if (rp[j] === '}' && --d === 0) break; } return rp.slice(i, j + 1); };
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), { ballSubstep } = await import(pathToFileURL(path.join(root, 'engine/ball.js')).href), TS = 0.7, R = 0.105, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const make = (sample, sand) => {
    const c = vm.createContext({ THREE, Math, Map, Set, Array, Number, Object, console, clamp, VBSettings: { sample }, VB: { ts: TS }, BALL_R: R, BALL_VIS: 1.125, BALL_OPEN: { sand }, state: { items: [] }, CAT: {}, rkCourts: () => [], RP: { t: 0, speed: 1, playing: true, hl: null }, HL: {}, camera: new THREE.PerspectiveCamera(50, 16 / 9), hlSeg: () => c.seg, hlNearBall: () => c.ball, hlLeave: () => { c.left = true; } });
    vm.runInContext(`const _rpA = new THREE.Vector3(), _rpB = new THREE.Vector3(), _rpM1 = new THREE.Vector3(), _rpM2 = new THREE.Vector3(), RP_REST = ${rp.match(/const RP_REST = ([\d.]+)/)[1]};\n` + ['recAnalyze', 'rpLand', 'rpRoll', 'rpArc', 'rpTan', 'rpCurve', 'rpTrackIdx'].map(source).join('\n') + '\n' + sq + '\nObject.assign(globalThis, { recAnalyze, rpLand, rpCurve, rpTrackIdx, rpsList, rpsBall, rpsPace, rpsCam, rpsHit, rpsFade, rpsBlocked, rpsCut });', c); return c;
  };
  const film = (p0, v0, sec, sand, ph, pop) => {
    const b = { v: { x: v0[0], y: v0[1], z: v0[2] } }, p = { x: p0[0], y: p0[1], z: p0[2] }, W = { R, H: 99, segs: [], nets: [], toLocal: () => [0, 0], netTop: 2.43, netRoll: () => 0, now: () => 0, midpoint: true, sand }, F = []; let nx = ph, done = false;
    for (let k = 0; k <= sec * 1000; k++) { if (k / 1000 >= nx) { F.push({ t: nx - ph, b: [[1, p.x, p.y, p.z, 0, 0, 0]], p: [] }); nx += 1 / 30; } if (pop && !done && k >= pop[0] * 1000) { done = true; b.v = { x: pop[1][0], y: pop[1][1], z: pop[1][2] }; } ballSubstep(b, p, 0.001 * TS, W); } return F;
  };
  const shots = { 重扣: [[0, 3, 0], [18, -11, 2]], 平扣: [[0, 2.9, 0], [24, -3, 0]], 一般扣球: [[0, 2.9, 0], [14, -4, 0]], 輕吊: [[0, 3, 0], [3, 2, 1]] }, amt = {};
  const setup = (c, F) => { const A = c.rpLand(c.recAnalyze(F, [])), T = A.tracks.get(1), m = { position: new THREE.Vector3(), userData: {} }; const at = (t) => { c.RP.t = t; const j = c.rpTrackIdx(T, t); if (j >= T.length - 1) m.position.set(T[j].x, T[j].y, T[j].z); else c.rpCurve(T, j, clamp((t - T[j].t) / (T[j + 1].t - T[j].t), 0, 1), m.position); const raw = m.position.clone(); c.rpsBall(A, 1, m, T); return raw; }; return { A, T, m, at }; };
  for (const [n, [p0, v0]] of Object.entries(shots)) for (const sand of [false, true]) for (let ph = 0; ph < 0.033; ph += 0.008) {
    const c = make(true, sand), F = film(p0, v0, 3, sand, ph), { A, m, at } = setup(c, F), q = c.rpsList(A).get(1)[0], dur = F.at(-1).t; let low = 1, tall = 1, last = null, jump = 0, raw0 = null, jr = 0;
    for (let t = q.t - 0.1; t < Math.min(dur, q.t + 0.8); t += 0.002) {
      const raw = at(t), w = m.userData.wsq, s = t - q.t; if (w) { low = Math.min(low, w[1]); tall = Math.max(tall, w[1]); assert(s >= 0, '還沒碰地不能先扁'); }
      if (!sand) { assert(m.position.y >= R - 1e-6, `${n}：不能穿進地板`); if (s > 0.001 && s < q.c) assert(m.position.y < R + 0.004, `${n}：壓扁時球要貼著地板`); if (s > q.c + 0.31) assert(m.position.distanceTo(raw) < 1e-6, `${n}：之後要回到原本的球路`); }
      if (last) { jump = Math.max(jump, m.position.distanceTo(last)); jr = Math.max(jr, raw.distanceTo(raw0)); } last = m.position.clone(); raw0 = raw;
    }
    assert(Math.abs(1 - low - q.amt) < 0.01); assert(jump < jr * 1.25 + 1e-4, `${n}：不能跳一下（一步 ${jump.toFixed(3)}，原本 ${jr.toFixed(3)}）`); assert(tall < 1.12, '離地只能稍微拉長'); amt[n + (sand ? '（沙灘）' : '')] = q.amt;
  }
  console.log('最多壓扁幾成', Object.fromEntries(Object.entries(amt).map(([k, v]) => [k, +v.toFixed(2)])));
  assert(amt.重扣 > 0.35 && amt.重扣 < 0.5, '重扣要很明顯'); assert(amt.輕吊 < 0.08, '輕吊幾乎沒有'); assert(amt.一般扣球 > amt.輕吊 * 2 && amt.一般扣球 < amt.重扣); for (const n in shots) assert(amt[n + '（沙灘）'] < amt[n] * 0.45, '沙灘壓得少');
  {   // 放慢：60 張、30 張都看得到好幾格；整段長度不變
    const play = (sample, fps, shot, rec) => {
      const c = make(sample, false), F = film(...shots[shot], 0.95 + (shot === '輕吊' ? 1 : 0), false, 0.004), { A, m, at } = setup(c, F), dur = A.dur = F.at(-1).t; c.seg = { t0: 0, t1: dur, hit: 0 }; c.ball = m; Object.assign(c.RP, { t: 0, hl: { rec }, A }); let real = 0, seen = 0, sees = 0; const cam = c.camera;
      while (c.RP.t < dur && !c.left && real < 9) { c.RP.speed = 1; c.rpsPace(1 / fps); if (c.left) break; c.RP.t += c.RP.speed / fps; real += 1 / fps; const t = c.RP.t; at(Math.min(t, dur)); c.RP.t = t; cam.position.set(0, 1.5, 4.6); cam.lookAt(6, 0.5, 0); cam.fov = 50; c.rpsCam(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); const w = m.userData.wsq; if (w && w[1] < 0.92) { seen++; const v = m.position.clone().project(cam); if (Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.8) sees++; } }
      return { real, seen, sees, fov: cam.fov };
    };
    for (const fps of [60, 30]) { const a = play(true, fps, '重扣'), b = play(false, fps, '重扣'); console.log(`${fps} 張（放慢多花 ${(play(true, fps, "重扣", true).real - b.real).toFixed(2)} 秒）：看得到壓扁 ${a.seen} 格，整段 ${b.real.toFixed(2)} → ${a.real.toFixed(2)} 秒`); assert(a.seen >= fps / 10, '壓扁至少看得到 0.1 秒'); assert.equal(a.sees, a.seen, '壓扁時球要在畫面裡'); assert(Math.abs(a.real - b.real) < 0.06, '整段長度不變'); assert.equal(b.seen, 0, '開關關著不壓'); }
    const t = play(true, 60, '輕吊'), u = play(false, 60, '輕吊'); assert(Math.abs(t.real - u.real) < 0.02, '輕吊不放慢'); assert(play(true, 60, '重扣', true).real > play(false, 60, '重扣', true).real + 0.2, '下載的影片照放慢後的長度，不剪掉後面');
  }
  { const c = make(true, false), F = film([0, 3, 0], [9, -9, 0], 1.2, false, 0, [0.27, [2, 9, 0]]), { A } = setup(c, F); assert(!(c.rpsList(A).get(1) || []).some((q) => q.t < 0.35), '救起來的球不能壓扁'); }
  { const c = make(true, false), F = film([0, 3, 0], [6, -9, 0], 2.2, false, 0, [0.4, [0, 9, 0]]), { A, T, m, at } = setup(c, F), q = c.rpsList(A).get(1)[0]; if (q.t + 0.33 > T.lands[0].t1) { assert.equal(q.back, 0, '落地馬上又被打起來：照錄到的走'); const r = at(q.t + 0.02); assert(m.position.distanceTo(r) < 1e-9); } }
  assert.match(rp, /if \(RP\.hl\) hlPace\(\);\n  if \(!RP\.on\) return;\n  if \(RP\.hl && typeof rpsPace/); assert.match(rp, /if \(!sk && typeof rpsBall === 'function'\) rpsBall\(A, id, m, TT\)/); assert.match(rp, /hlCamera\(\); if \(typeof rpsCam/); assert.match(rp, /rpsCut\(s, L\)/, '看不到落點時要切到旁邊');
  for (const n of ['重扣', '一般扣球', '輕吊']) for (let ph = 0; ph < 0.033; ph += 0.004) {   // 連線看別人：裁判等救球那 0.6 秒，畫面上的球只彈 35% 高（07-net.js），錄下來是這樣 → 壓扁要一樣明顯
    const F = film(...shots[n], 3, false, ph), F0 = JSON.parse(JSON.stringify(F)), c0 = make(true, false), hit = c0.rpsList(setup(c0, F0).A).get(1)[0].t; for (const f of F) if (f.t > hit && f.t < hit + 0.6) f.b[0][2] = R + (f.b[0][2] - R) * 0.35;
    const c = make(true, false), q = c.rpsList(setup(c, F).A).get(1)[0]; assert(Math.abs(q.t - hit) < 0.006 && Math.abs(q.amt - amt[n]) < 0.03, `${n}：連線錄到的也要一樣扁`); if (n === '重扣') assert(q.back > 0, '連線：一樣停一下再彈走');
  }
  { const c = make(true, false), F = film(...shots.重扣, 3, false, 0), { A, T, m, at } = setup(c, F), q = c.rpsList(A).get(1)[0]; at(q.t + 0.02); const t0 = process.hrtime.bigint(); for (let i = 0; i < 20000; i++) c.rpsBall(A, 1, m, T); const us = Number(process.hrtime.bigint() - t0) / 2e7; console.log(`每格 ${us.toFixed(1)} 微秒`); assert(us < 50, '每格不能花時間'); }
  { const c = make(true, false), F = film(...shots.重扣, 2, false, 0), { A, m, at } = setup(c, F), q = c.rpsList(A).get(1)[0]; at(q.t - 0.01); assert.equal(c.rpsFade(m, 0), 1, '落地前光帶照舊'); at(q.t + 0.2); assert.equal(c.rpsFade(m, 0), 0, '落地後光帶收掉'); assert.equal(c.rpsFade(m, q.t + 0.1), 1, '又被打起來的新光帶照畫'); }
  {   // 看不看得到落點：扣球的人擋在前面、第一人稱要切；沒人擋、輕吊不切
    const look = (x, view, n = '重扣') => { const c = make(true, false), F = film(...shots[n], 3, false, 0), { A } = setup(c, F), q = c.rpsList(A).get(1)[0], L = new THREE.Vector3(q.x, 0.15, q.z), g = new THREE.Group(); g.position.set(q.x - 2 + x, 0, q.z + x); c.seg = { t0: 0, t1: 3, hit: 0, view }; Object.assign(c.RP, { A, hl: {}, actors: new Map([['me', { g }]]) }); c.camera.position.set(q.x - 5, 1.6, q.z); return c.rpsCut(c.seg, L); };
    assert.equal(look(0, 'cam'), true, '被人擋住要切'); assert.equal(look(1.5, 'cam'), false, '看得到就不切'); assert.equal(look(1.5, 'pov'), true, '第一人稱要切'); assert.equal(look(0, 'cam', '輕吊'), false, '輕吊照舊');
  }
  console.log('PASS 回放落地看得到球壓扁');
})().catch((e) => { console.error(e); process.exit(1); });
