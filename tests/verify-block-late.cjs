// 1/1 真人攔網：扣球的消息到的時候，球已經飛過手了 → 以前判不到（手擋在球路上，球穿過去）
//   真的 vmWireBlock、vbBlockTest、球路推算：對手在離網 0.3～1.5 公尺扣球，消息晚 15～150 毫秒；手擋得到的一定要判到，擋不到的、那一刻還沒跳起來的不能判到
// 用法：node tests/verify-block-late.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
(async () => {
  const root = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
  const THREE = await import(require('node:url').pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), sync = require('../js/match-sync.js'), net = rd('src/gym/game/07-net.js'), ctl = rd('src/gym/game/11-volley-control.js');
  let now = 0, seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), court = { rot: 0 }, hits = [];
  const c = { Math, Number, THREE, VBMatchSync: sync, performance: { now: () => now }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), BALL_R: 0.105, BALL_OPEN: {}, VB: { ts: 0.7 }, VM: { on: true, c: court, wire: { pending: null } }, NET: { on: false }, NETS: [{ h: 2.43 }], state: { net: 0 }, walk: { x: 0.45, z: 0, yaw: Math.PI / 2, blkShift: 0 }, camera: { position: new THREE.Vector3() }, toLocalOf: (k, x, z) => [x, z], funPanK: () => 1, BLK_HW: 0.55, BLK_UP: 0.1,
    vbBlockOutcome: () => 'soft', vbBlockApply(b) { b.v.set(1, 2, 0); return ''; }, vmMe: () => 'me', frameT: 0 };
  for (const n of ['tutEv', 'vbImpact', 'vbHitStop', 'vbBlockFx', 'toast', 'vmOnTouch', 'recHit']) c[n] = () => {};
  c.vbCourt = () => ({ c: court, lx: c.walk.x, lz: c.walk.z }); c.PAN_WORD = 'x'; c.BLK_FX = {}; c.vbMine = b => { hits.push({ at: now - (c.VM.wire.back || 0), y: b.m.position.y }); c.VM.wire.pending = { request: { id: hits.length } }; };
  vm.createContext(c); vm.runInContext(cut(net, 'const WIRE_MAX = ', '// 畫面上這顆球照原本') + cut(net, 'function vmWireAt(', '// 這條球路在自己時間') + cut(net, 'function vmWireShown(', 'function vmWireReceive(') + cut(net, 'function vmWireBlock(', '// 12-12 剛結束低彈') + cut(ctl, 'function vbBlockTest(', '// ---- 接球微輔助'), c);
  // 一顆扣球：離網 dist 打、消息晚 late 毫秒到。手跳到最高的時刻＝球過手那一刻＋off；side＝手離球左右多遠
  function one({ dist, late, off, side, old, fps = 60 }) {
    now = 1e5 + rnd() * 1000; c.VM.wire.pending = null; c.walk.air = null; hits.length = 0; const v = 15 + rnd() * 9, y0 = 2.95 + rnd() * 0.25, yn = 2.5 + rnd() * 0.45, T = dist / v, ball = { p: [-dist, y0, 0], v: [v, (yn - y0) / T + 4.9 * T, 0] }, t0 = now, cross = t0 + (dist + 0.12) / v / 0.7 * 1000, peak = cross + off, b = { m: { position: new THREE.Vector3() }, v: new THREE.Vector3(), rest: 0 }, VY = 4.3, UP = VY / 9.8 / 0.7 * 1000;
    const hand = t => { const u = (t - (peak - UP)) / 1000 * 0.7; return u > 0 && u < 2 * VY / 9.8 ? VY * u - 4.9 * u * u : -1; }; c.walk.z = side;
    const hY = hand(cross), yAt = sync.sample(ball, (cross - t0) / 1000 * 0.7, 0.105, 0).p[1], can = hY > 0.05 && yAt > 2.39 && side < 0.64 && yAt < 1.6 + hY + 1.05 + 0.09, cannot = hY < 0 || side > 0.67 || yAt > 1.6 + hY + 1.05 + 0.12; let last = 0;
    for (now = Math.min(t0, peak - UP) - 50; now < cross + 400 && !hits.length; now += 1000 / fps * (0.9 + rnd() * 0.2)) { const h = hand(now); if (h >= 0) { c.walk.air ||= { block: true }; } else c.walk.air = null; c.camera.position.y = 1.6 + Math.max(0, h); const dt = last ? (now - last) / 1000 : 1 / fps; last = now;
      if (now < t0 + late) { b.wirePath = { ball: { p: [-3, 4, 0], v: [0, 0.1, 0] }, t0: now - 1, k: 'set' }; b.m.position.set(-3, 4, 0); b.v.set(0, 0, 0); if (!old) c.vmWireBlock(b, b.wirePath.ball, now - 1, now, dt); continue; }
      b.wirePath = { ball, t0, k: 'spike' }; const F = c.vmWireFlight(ball, c.vmWireAge(now - t0)); b.m.position.set(...F.p); b.v.set(...F.v); b.mine = false; if (old) c.vbBlockTest(b, dt * 0.7); else c.vmWireBlock(b, ball, t0, now, dt); }
    return { can, cannot, hit: hits[0], cross };
  }
  const rows = [], rate = (late, old, far) => { let n = 0, k = 0, wrong = 0, w = 0, off = 0; for (let i = 0; i < 3000; i++) { const r = one({ dist: far ? 2 + rnd() : 0.3 + rnd() * 1.2, late, off: (rnd() - 0.5) * 300, side: rnd() * 0.9, old, fps: [30, 60, 120][i % 3] }); if (r.can) { n++; if (r.hit) { k++; off = Math.max(off, Math.abs(r.hit.at - r.cross)); } } if (r.cannot) { w++; if (r.hit) wrong++; } } return { miss: (1 - k / n) * 100, wrong: wrong / w * 100, off }; };
  for (const late of [15, 40, 80, 120, 150]) { const o = rate(late, true), q = rate(late, false); rows.push([late, o, q]); console.log(`消息晚 ${late} 毫秒：手擋得到卻穿過去 以前 ${o.miss.toFixed(1)}% → 現在 ${q.miss.toFixed(1)}%；擋不到卻算攔到 以前 ${o.wrong.toFixed(1)}% → 現在 ${q.wrong.toFixed(1)}%；算出來的碰球時刻最多差 ${q.off.toFixed(1)} 毫秒`); }
  for (const [late, , q] of rows) { assert(q.miss < 1, `消息晚 ${late} 毫秒還會穿手`); assert(q.wrong < 1, `消息晚 ${late} 毫秒：擋不到的也算攔到`); assert(q.off < 6, '碰球時刻要準'); }
  { const o = rate(60, true, true), q = rate(60, false, true); console.log(`離網 2～3 公尺扣：以前漏 ${o.miss.toFixed(1)}%、現在漏 ${q.miss.toFixed(1)}%`); assert(q.miss < 1 && q.wrong < 1); }
  console.log('PASS 攔網：球的消息晚到也不會穿過手');
})().catch(e => { console.error(e); process.exit(1); });
