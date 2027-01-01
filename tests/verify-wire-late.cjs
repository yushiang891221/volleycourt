// 1/1 使用者「網路差也不能讓球亂飄亂飛」：真的 07-net.js 程式。對時被一次卡住的上傳拉偏、自己那一下被退時球瞬移、沒消息時球停在半空、落地消息還沒到時球釘在地上
// 用法：node tests/verify-wire-late.cjs
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
(async () => {
  const root = path.resolve(__dirname, '..'), net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8').replace(/\r\n/g, '\n'), cut = (a, b) => { const i = net.indexOf(a), j = net.indexOf(b, i); assert(i >= 0 && j > i, a); return net.slice(i, j); };
  const THREE = await import(require('node:url').pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href); let now = 1000;
  const c = { Math, Number, THREE, VBMatchSync: require('../js/match-sync.js'), performance: { now: () => now }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), BALL_R: 0.105, BALL_OPEN: {}, VB: { ts: 0.7 }, VM: { on: true, c: { rot: 0 } }, NETS: [{ h: 2.43 }], state: { net: 0 }, toLocalOf: (k, x, z) => [x, z], netLat: () => 0.02 };
  vm.createContext(c); vm.runInContext(cut('const WIRE_MAX = ', '// 這條球路在自己時間') + cut('function vmWirePong(', 'function vmWireClock(') + cut('function vmWireShown(', 'function vmWireReceive(') + cut('function vmWireDropPred(', 'function vmWireRefused('), c);
  { // 對時：伺服器比網頁快 5000 毫秒
    const go = (pings) => { const w = {}; let worst = 0; pings.forEach(([up, dn], i) => { now += i < 4 ? 500 : 5000; c.vmWirePong(w, up + dn, 5000 + up - (up + dn) + (up + dn) / 2, now); if (i) worst = Math.max(worst, Math.abs(w.offset - 5000)); }); return [worst, Math.abs(w.offset - 5000)]; };
    assert(go([[800, 50], [22, 20], [20, 24], [21, 20], [20, 20]])[0] < 3, '開賽第一次上傳卡住：第二次量就要回正'); assert(go([[20, 20], [21, 20], [20, 22], [20, 20], [420, 20], [20, 20], [20, 21]])[0] < 3, '打到一半上傳卡一次：不能被拉偏');
    const [, end] = go([...Array(5).fill([20, 20]), ...Array(20).fill([120, 120])]); assert(end < 5, '網路真的變慢：對時還是準的'); console.log('對時：卡一次的那次不算'); }
  const ball = { p: [-3, 2.5, 0], v: [6, 4, 1] }, at = (b, s) => c.vmWireFlight(b, s).p;
  { let was = at(ball, 0), slow = 0; for (let s = 1 / 60; s < 0.95; s += 1 / 60) { const p = at(ball, s); if (Math.hypot(...p.map((x, i) => x - was[i])) < 0.05) slow++; was = p; } assert.equal(slow, 0, '0.95 秒沒消息，球還在空中就要繼續飛'); }
  { const low = { p: [-3, 2.2, 0], v: [6, 2, 0] }; for (let s = 0; s < 1.2; s += 0.02) { const p = at(low, s); if (s > 0.36) assert(p[0] < 0, '沒消息時不能穿過網子'); assert(p[1] >= 0.105); } }
  { const f = { p: [3, 1, 0], v: [9, -6, 0] }; let was = at(f, 0)[0], top = 0; for (let s = 1 / 60; s < 0.5; s += 1 / 60) { const p = at(f, s); if (s < 0.45) assert(p[0] - was > 0.06, '碰地之後要繼續往前，不能釘住'); if (s > 0.25) top = Math.max(top, p[1]); was = p[0]; } assert(top < 0.36, `裁判還沒說落地，只能低低彈（${top.toFixed(2)}）`); }
  { let worst = 0; for (let i = 0; i < 200; i++) { now = 5000 + i * 13; const a = i * 0.7, b = { m: { position: new THREE.Vector3() }, v: new THREE.Vector3(), wireVisualError: null, wirePrediction: { at: now - 200 }, wireFrame: { ball, t0: now - 260, round: 1, seq: 1 } }, mine = { p: at(ball, 0.1), v: [Math.cos(a) * 7, 5, Math.sin(a) * 7] }, w = { pending: { request: { id: 1 } } }; c.VM.ball = b; b.wirePath = { ball: mine, t0: now - 200, k: 'p1' };
      const was = c.vmWireAt(b, now); b.m.position.copy(was); c.vmWireDropPred(w); assert.equal(w.pending, null); assert.equal(b.wirePrediction, null); const p = b.m.position.clone().add(b.wireVisualError) /* 1/2 這一格真的畫出來的位置（vmWireRender）：以前檢查漏看，球畫到兩倍高 */; worst = Math.max(worst, p.distanceTo(was)); } assert(worst < 1e-6, '被退那一格球不能動'); console.log('被退、沒消息、落地前後：畫面上的球都不跳'); }
  console.log('PASS 網路差的時候球不亂跳');
})().catch(e => { console.error(e); process.exit(1); });
