// 沙灘的球落地陷進沙裡不彈（使用者 12-13「比較像落地然後插進沙灘裡」）
// 一、球的物理：沙灘不彈、很快停住、越重陷越深；撿起來再打照常飛；木地板照舊會彈
// 二、伺服器裁判：沙灘 2 對 2 全電腦打完一場，落地都停在落點附近
// 三、連線加入者的畫面：伺服器回報落地（舊版伺服器會回報彈起來的速度）→ 球留在落點、陷進沙裡，落地效果只放一次；救球被收下照常飛起來
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), url = (f) => pathToFileURL(path.join(root, f)).href;
(async () => {
  const E = await import(url('engine/ball.js')), R = 0.105;
  const drop = (sand, vx, vy, y) => {
    const b = { v: { x: vx, y: vy, z: 0 } }, p = { x: 0, y, z: 0 }, W = { R, H: 200, segs: [], nets: [], now: () => 0, toLocal: () => [0, 0], sand };
    let top = 0, x0 = null; for (let i = 0; i < 1440; i++) { E.ballSubstep(b, p, 1 / 480, W); if (b.floorHit) { x0 ??= p.x; top = Math.max(top, p.y); } } return { b, p, W, top, roll: p.x - x0 };
  };
  const hard = drop(true, 16, -8, 3), soft = drop(true, 1, 0, 1.2), wood = drop(false, 16, -8, 3);
  assert(hard.top <= R && soft.top <= R, '沙灘不彈起來'); assert(Math.abs(hard.roll) < 0.2 && Math.hypot(hard.b.v.x, hard.b.v.y) < 0.02, '沙灘很快停住：滑 ' + hard.roll.toFixed(2));
  assert(hard.b.sink > soft.b.sink && soft.b.sink > 0.02 && hard.b.sink <= 0.1, '越重陷越深');
  const lob = drop(true, 2, 0, 6.2); assert(hard.b.sink > 0.08, '重扣要釘進去（快半顆球）：' + hard.b.sink); assert(lob.b.sink > soft.b.sink && lob.b.sink < 0.055 && lob.b.v.x === 0, '高高掉下來的球只淺淺陷下去，比扣球淺：' + lob.b.sink); assert(Math.abs(hard.p.y - (R - hard.b.sink)) < 1e-6);
  assert(wood.top > 1 && !wood.b.sink, '木地板照舊會彈');
  hard.b.v.y = 5; for (let i = 0; i < 100; i++) E.ballSubstep(hard.b, hard.p, 1 / 480, hard.W); assert(hard.p.y > 0.5 && hard.b.sink === 0, '從沙裡打起來照常飛');
  console.log('PASS 球的物理：重扣陷 ' + (drop(true, 16, -8, 3).b.sink * 100).toFixed(1) + ' cm、滑 ' + hard.roll.toFixed(2) + ' m');

  let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(url('server/match/host.mjs')), out = [];
  const h = new MatchHost((t, d) => out.push([t, d]), () => {});
  h.start({ c: { id: 'c', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: 'a', p2: 'b' }, rules: { speed: 1, map: 'beach', to: 15 }, requireFrameAck: true });
  clearInterval(h.timer); let lands = 0, was = null, far = 0, high = 0, k = 0;
  for (; k < 60 * 60 * 60 && h.running; k++) {
    T += 1000 / 60; for (const p of ['p1', 'p2']) if (!h.subbed.has(p) && !h.subAi(p)) h.frameAcks?.set(p, T);
    h.tick(); const b = h.g.VM.ball, f = b && b.floorHit;
    if (f) { if (was !== f) { was = f; lands++; } if (b.sink) { far = Math.max(far, Math.hypot(b.m.position.x - f[0], b.m.position.z - f[1])); high = Math.max(high, b.m.position.y); } }
  }
  assert(!h.running || h.g.VM.phase === 'over', '沙灘比賽打得完，比分 ' + h.g.VM.sc); assert(lands >= 15, '落地次數 ' + lands); assert(high <= R + 0.003 && far < 0.3, `落地後停在落點：最遠 ${far.toFixed(2)} m、最高 ${high.toFixed(3)}`);
  console.log('PASS 伺服器裁判：沙灘打完一場 ' + h.g.VM.sc + '，落地 ' + lands + ' 次，最遠滑 ' + far.toFixed(2) + ' m');

  const THREE = await import(url('server/node_modules/three/build/three.module.js')).catch(() => import('three'));
  const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8'), ui = fs.readFileSync(path.join(root, 'src/gym/game/06-interact.js'), 'utf8'), sync = {};
  const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
  const fx = [], w = { offset: 0, latest: null, pending: null }, c = { Math, Number, performance: { now: () => T }, THREE, BALL_R: R, BALL_OPEN: { on: true, sand: true }, BALL_SPIN_STEP: 1, SPIN_AX: new THREE.Vector3(), sandSink: E.sandSink, VB: { ts: 1 }, VM: { on: true, wire: w, phase: 'rally' }, vmMe: () => 'me', vmTeamOf: () => -1, vbBlockTest() {}, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), vbFloorImpact: (b, p, v) => fx.push([p.x, p.z, v]), window: sync, globalThis: sync, module: undefined };
  vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(root, 'js/match-sync.js'), 'utf8'), c); c.VBMatchSync = sync.VBMatchSync || c.VBMatchSync; assert(c.VBMatchSync, 'match-sync 載得進來');
  vm.runInContext(cut(ui, 'function ballSandLand(', '\n') + '\n' + cut(net, 'function vmWireNow(', '\n') + '\n' + cut(net, 'const WIRE_MAX = ', '// 畫面上這顆球照原本') + cut(net, 'function vmWireRemoteStep(', 'function vmWireRender('), c);
  const b = { m: new THREE.Object3D(), v: new THREE.Vector3(), room: true }, go = (ball, n) => { w.latest = { ball, at: T }; for (let i = 0; i < n; i++) { T += 1000 / 60; c.vmWireRemoteStep(b, 1 / 60); } };
  go({ p: [0, 1, 0], v: [8, -9, 0] }, 9); const pinned = b.m.position.y; assert(pinned < R && pinned > 0, '碰到沙就陷進去，不用等回報：' + pinned);
  go({ p: [1.6, 0.9, 0], v: [7, 5.5, 0], floor: [0.8, 0] }, 20);
  assert(Math.abs(b.m.position.x - 0.8) < 1e-6 && b.m.position.y < R - 0.03, '留在落點、陷在沙裡（不照回報彈起來）：' + b.m.position.toArray()); assert.equal(fx.length, 1, '落地效果只放一次'); assert(fx[0][2] > 8, '噴沙照真的落地速度：' + fx[0][2]); assert(!b.wireLocal, '還沒判分：先等，救球可能還會收下');
  go({ p: [0.8, 0.2, 0], v: [0, 6, 0] }, 12); assert(b.m.position.y > 0.8, '救球被收下：照常飛起來 ' + b.m.position.y.toFixed(2));
  go({ p: [0.8, 0.5, 0], v: [0, -6, 0] }, 6); c.VM.phase = 'point'; go({ p: [0.8, 0.3, 0], v: [0, 3, 0], floor: [0.8, 0.1] }, 2); assert(b.wireLocal && b.floorHit && b.v.length() === 0, '判分後交給本機，停在沙裡');
  { // 1/2 網路慢：畫面上的球在 3 公尺外，消息到了才知道已經落在這裡 → 滑過去，不能一格瞬移；滑完才交給本機
    const q = { m: new THREE.Object3D(), v: new THREE.Vector3(), room: true, wireVisualError: new THREE.Vector3(3, 1.5, -1) }; w.latest = { ball: { p: [2, 0.3, 0], v: [0, 3, 0], floor: [2, 0] }, at: T }; let was = new THREE.Vector3(5, R + 1.5, -1), most = 0, n = 0, low = 9;
    for (; n < 120 && !q.wireLocal; n++) { T += 1000 / 60; c.vmWireRemoteStep(q, 1 / 60); const at = q.m.position.clone().add(q.wireVisualError || new THREE.Vector3()); most = Math.max(most, at.distanceTo(was)); low = Math.min(low, at.y); was = at; }
    assert(most < 0.35, '落點差很遠：一格最多動 ' + most.toFixed(2) + ' 公尺'); assert(q.wireLocal && n > 10 && n < 90, '滑完交給本機：' + n + ' 格'); assert(Math.hypot(was.x - 2, was.z) < 0.03 && low > R - 0.2, '最後停在真正的落點'); }
  console.log('PASS 連線加入者：球陷在落點、效果一次、救球照常');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
