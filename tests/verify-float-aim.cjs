'use strict';
// 12-29 使用者「飄球都在完美時機打了卻還飄去界外或掛網」：打正的飄球瞄在場內，不能因為飄而掛網、出界、從標誌桿外過網；空中照樣要飄得兇；沒打正、蓄過頭的照舊會失誤
//   用遊戲真的發球程式＋真的物理（engine/ball.js）飛；node tests/verify-float-aim.cjs 2000 可以多跑幾球看比例
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), url = require('node:url'), R = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(R, f), 'utf8').replace(/\r\n/g, '\n');
const I = rd('src/gym/game/06-interact.js'), V = rd('src/gym/game/11-volley-control.js'), cut = (s, n) => { const i = s.search(new RegExp(`^function ${n}\\(`, 'm')); assert(i >= 0, n); const L = s.slice(i).split('\n'); for (let k = 1; k < L.length; k++) { const b = L.slice(0, k).join('\n'); try { new Function(b); return b; } catch { /* 還沒完 */ } } };
(async () => {
  const THREE = await import(url.pathToFileURL(path.join(R, 'js/vendor/three-0.160.0/build/three.module.js')).href), B = await import(url.pathToFileURL(path.join(R, 'engine/ball.js')).href), OLD = process.env.OLD ? fs.readFileSync(process.env.OLD, 'utf8').replace(/\r\n/g, '\n') : null, src = OLD || I;
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, M = Object.create(Math, { random: { value: rnd } }); for (const k of Object.getOwnPropertyNames(Math)) if (k !== 'random') Object.defineProperty(M, k, { value: Math[k] });
  const H = 2.43, body = [...['serveVel', ...(OLD ? [] : ['serveFloatPath', 'serveFloatAim']), 'serveLaunch'].map((n) => cut(src, n)), cut(V, 'vbFloatStep')].join('\n');
  const mk = (rot) => { const r = rot * Math.PI / 180, court = { rot, x: 3, z: -2 }; const toWorldOf = (c, x, z) => [c.x + x * Math.cos(r) + z * Math.sin(r), c.z - x * Math.sin(r) + z * Math.cos(r)], toLocalOf = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; };
    const S = { balls: [], zone: 'sweet' }, f = new Function('S', 'THREE', 'Math', 'toWorldOf', 'toLocalOf', `const BALL_R = 0.105, NETS = { n: { h: ${H} } }, state = { net: 'n' }, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), walk = { yaw: 0, x: 0, z: 0 }, window = {}, NET = { on: false }, VM = { on: false }, balls = S.balls, ballsGroup = { remove() {} }, vbImpact = () => {}, tutEv = () => {}, recHit = () => {}, toast = () => {}, staPay = () => {}, rkGauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(6.2832 * Math.random());
      const vbChargeOf = () => ({ zone: S.zone, err: S.zone === 'over' ? 1 : S.zone === 'sweet' ? 0 : 0.2, sta: 1 }); ${body}; return serveLaunch;`)(S, THREE, M, toWorldOf, toLocalOf); return { court, S, f, toWorldOf, toLocalOf }; };
  function many(type, zone, depth, lz, N, { q = 0.95, fps = 60, side = 1, from = 0 } = {}) {
    let net = 0, out = 0, ant = 0, sum = 0, wob = 0; const off = [];
    for (let n = 0; n < N; n++) {
      const W = mk([0, 37, 90][n % 3]), { court, S, f } = W; S.zone = zone; const [px, pz] = W.toWorldOf(court, side * (type === 'float' ? 9.3 : 8.6), from), [tx, tz] = W.toWorldOf(court, -side * depth, lz), ball = { userData: {}, position: new THREE.Vector3(px, type === 'float' ? 2.4 : 3.3, pz) };
      f(ball, ball.position.clone(), type, q, { court, sg: side, tx, tz, depth, tlz: lz, inside: depth <= 9 && Math.abs(lz) <= 4.5 }, type === 'float' ? null : 0.8); const b = S.balls.at(-1), p = ball.position; let bad = 0, A = 0; const pts = [];
      const w = { R: 0.105, H: 200, segs: [], nets: [court], netTop: H, toLocal: W.toLocalOf, now: () => 0, netRoll: () => 0.9, midpoint: n % 2 === 1 }, hk = { netTouch: () => { bad = 1; }, antenna: () => { A = 1; }, cross: (_b, _c, _x, y, z) => { if (Math.abs(z) > 4.5) A = 1; } };
      for (let i = 0; i < 400 && !b.floorHit && !bad; i++) { const dt = 0.7 / fps, st = B.ballSubsteps(b.v.length(), dt, 96); for (let k = 0; k < st && !b.floorHit && !bad; k++) B.ballSubstep(b, p, dt / st, w, hk); pts.push(p.clone()); }
      if (bad) { net++; continue; } if (A) ant++; const [x, z] = W.toLocalOf(court, ...b.floorHit); if (x * -side < 0 || Math.abs(x) > 9 + 0.105 || Math.abs(z) > 4.5 + 0.105) out++; const d = Math.hypot(x + side * depth, z - lz); off.push(d); sum += d;
      const a0 = new THREE.Vector3(px, 0, pz), a1 = new THREE.Vector3(b.floorHit[0], 0, b.floorHit[1]), dir = a1.clone().sub(a0).normalize(); wob += Math.max(...pts.map((q2) => { const e = q2.clone().setY(0).sub(a0); return Math.abs(e.x * dir.z - e.z * dir.x); }));
    }
    off.sort((a, b) => a - b); const m = off.length || 1; return { net: net / N * 100, out: out / N * 100, ant: ant / N * 100, avg: sum / m, p90: off[Math.floor(m * .9)] || 0, wob: wob / m };
  }
  const N = +process.argv[2] || 400, show = (n, r) => console.log(`${n}：掛網 ${r.net.toFixed(1)}%、出界 ${r.out.toFixed(1)}%、標誌桿外 ${r.ant.toFixed(1)}%、離瞄準點平均 ${r.avg.toFixed(2)}／最偏一成 ${r.p90.toFixed(2)} 公尺、空中偏離直線 ${r.wob.toFixed(2)} 公尺`), K = [[6, 0], [7.5, 3], [7.5, -3], [8.6, 4], [3.5, 0], [4, -3.8], [9, 0]], rows = [];
  for (const [ty, z, nm] of [['jfloat', 'sweet', '跳飄完美'], ['float', '', '站飄']]) for (const [d, l] of K) { const r = many(ty, z, d, l, N, { side: d === 7.5 ? -1 : 1, from: d === 4 ? 3 : 0, fps: d === 6 ? 30 : 60 }); rows.push([nm, d, l, r]); if (process.argv[2]) show(`${nm} 離網 ${d} 左右 ${l}`, r); }
  const mid = many('jfloat', 'mid', 7.5, 3, N), over = many('jfloat', 'over', 7.5, 3, N), off = many('jfloat', 'sweet', 7.5, 3, N, { q: 0.4 }); if (process.argv[2]) { show('跳飄普通 7.5／3', mid); show('跳飄蓄過頭 7.5／3', over); show('跳飄離球太遠 7.5／3', off); }
  if (OLD) return;
  for (const [nm, d, l, r] of rows) { assert.equal(r.net, 0, `${nm} ${d}/${l} 掛網`); assert.equal(r.out, 0, `${nm} ${d}/${l} 出界`); assert(r.ant <= 0.3, `${nm} ${d}/${l} 標誌桿外 ${r.ant}`); assert(r.avg < 0.6 && r.p90 < 0.95, `${nm} ${d}/${l} 離瞄準點 ${r.avg}`); }
  const w = rows.filter((x) => x[0] === '跳飄完美').reduce((s, x) => s + x[3].wob, 0) / K.length; assert(w > 0.45, '空中還是要飄得兇：' + w); assert(over.out + over.net > 5, '蓄過頭照舊會失誤'); assert(off.out + off.net > 5, '離球太遠照舊會失誤');
  console.log(`飄球檢查通過：打正瞄場內 ${rows.length * N} 球，掛網、出界都是 0；空中平均偏離直線 ${w.toFixed(2)} 公尺；蓄過頭失誤 ${(over.out + over.net).toFixed(0)}%`);
})().catch((e) => { console.error(e); process.exit(1); });
