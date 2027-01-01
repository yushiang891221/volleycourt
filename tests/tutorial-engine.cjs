const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {create}=require('../js/tutorial.js');
require('./engine-for-tests.cjs').installAi(vm);
const gym=fs.readFileSync(path.join(__dirname,'../gym.html'),'utf8').replaceAll('\r\n','\n');
const sourceMemo = new Map();   // 同一支檢查會抽很多次：找過的記起來（12-29，30 秒 → 幾秒）
function source(name) {
  if (sourceMemo.has(name)) return sourceMemo.get(name);
  const start = gym.indexOf('function ' + name + '(');
  assert(start >= 0, name);
  const lines = gym.slice(start).split('\n');
  for (let count = 1; count < lines.length; count++) {
    const body = lines.slice(0, count).join('\n');
    try { new vm.Script(body); sourceMemo.set(name, body); return body; } catch (_) { /* 函式尚未完整。 */ }
  }
  throw Error(name);
}
// 一行 const 定義（例如 const BLK_HW = 0.55, BLK_UP = 0.1;）：照遊戲原本的寫法抽出來，不要自己抄數字
const constSourceMemo = new Map();   // 同一支檢查會抽很多次：找過的記起來（12-29，30 秒 → 幾秒）
function constSource(name) {
  if (constSourceMemo.has(name)) return constSourceMemo.get(name);
  const start = gym.indexOf('\nconst ' + name + ' = ');
  assert(start >= 0, name);
  const lines = gym.slice(start + 1).split('\n');
  for (let count = 1; count < lines.length; count++) {
    const body = lines.slice(0, count).join('\n');
    try { new vm.Script(body); constSourceMemo.set(name, body); return body; } catch (_) { /* 定義尚未完整。 */ }
  }
  throw Error(name);
}
// 12-16：TAB 戰績板（src/gym/game/13-z-tab-board.js）打包後夾在教學程式和 AI_GAME 中間，整塊 { ... } 只建畫面（document.createElement）
//   → 測試沒有 document，抽程式時把這一塊拿掉，前後的遊戲程式照舊
function withoutTabBoard(code) {
  const at = code.indexOf("el.id = 'tab-board'");
  if (at < 0) return code;
  const start = code.lastIndexOf('\n{\n', at) + 1;
  assert(start > 0, 'tab-board 區塊開頭');
  const lines = code.slice(start).split('\n');
  for (let count = 1; count < lines.length; count++) {
    const body = lines.slice(0, count).join('\n');
    try { new vm.Script(body); return code.slice(0, start) + code.slice(start + body.length); } catch (_) { /* 區塊尚未完整。 */ }
  }
  throw Error('tab-board 區塊結尾');
}
// 12-16：教學程式裡的瞄準箭頭、示範字卡、按鍵發光會碰 document → 給一個什麼都不畫的假 document（只記住掛上去的元素，讓 getElementById 找得到）
function fakeDocument() {
  const byId = new Map();
  const element = (tag) => {
    const el = { tagName: String(tag).toUpperCase(), id: '', style: {}, dataset: {}, children: [], hidden: false, textContent: '', innerHTML: '',
      classList: { set: new Set(), add(...a) { a.forEach((x) => this.set.add(x)); }, remove(...a) { a.forEach((x) => this.set.delete(x)); }, contains(x) { return this.set.has(x); }, toggle(x, on) { (on ?? !this.set.has(x)) ? this.set.add(x) : this.set.delete(x); } },
      setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; }, addEventListener() {}, removeEventListener() {},
      append(...kids) { for (const k of kids) { if (typeof k !== 'object') continue; this.children.push(k); k.parentNode = this; if (k.id) byId.set(k.id, k); } },
      appendChild(k) { this.append(k); return k; },
      remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); this.parentNode = null; if (byId.get(this.id) === this) byId.delete(this.id); },
      querySelector: () => null, querySelectorAll: () => [], closest: () => null, getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) };
    return el;
  };
  const body = element('body');
  return { body, documentElement: element('html') /* 助跑扣球教學會在 html 上掛記號（13-z-spike-teach.js） */, createElement: element, getElementById: (id) => byId.get(id) || null, querySelector: () => null, querySelectorAll: () => [] };
}
class Vector {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  copy(p) { return this.set(p.x, p.y, p.z); }
  clone() { return new Vector(this.x, this.y, this.z); }
  add(p) { return this.addScaledVector(p, 1); }
  sub(p) { return this.addScaledVector(p, -1); }
  addScaledVector(p, n) { this.x += p.x * n; this.y += p.y * n; this.z += p.z * n; return this; }
  multiplyScalar(n) { this.x *= n; this.y *= n; this.z *= n; return this; }
  divideScalar(n) { return this.multiplyScalar(1 / n); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  lengthSq() { return this.length() ** 2; }
  distanceTo(p) { return Math.hypot(this.x - p.x, this.y - p.y, this.z - p.z); }
  setLength(n) { return this.multiplyScalar(n / (this.length() || 1)); }
  setY(y) { this.y = y; return this; }
  clampLength(lo, hi) { const n = this.length(); return n ? this.multiplyScalar(Math.max(lo, Math.min(hi, n)) / n) : this; }
  project() { return this.set(0, 0, 0); }   /* 投影到畫面只拿來畫教學箭頭（畫面效果）：一律當成在正中間 */
  lerp(p, n) { return this.lerpVectors(this.clone(), p, n); }
  lerpVectors(a, b, n) { return this.copy(a).multiplyScalar(1 - n).addScaledVector(b, n); }
}
class Geometry {dispose(){} setDrawRange(start,count){this.drawRange={start,count};}setFromPoints(points){this.points=points;return this;}}
class Object3D {
  constructor(geometry, material) {
    this.geometry = geometry; this.material = material; this.isMesh = !!geometry;
    this.position = new Vector(); this.rotation = new Vector(); this.scale = new Vector(1, 1, 1);
    this.userData = {}; this.children = []; this.visible = true;
  }
  add(child) { child.removeFromParent(); this.children.push(child); child.parent = this; }
  remove(child) { this.children = this.children.filter(x => x !== child); child.parent = null; }
  removeFromParent() { this.parent?.remove(this); }
  rotateOnWorldAxis() {}
  traverse(fn) { fn(this); for (const child of this.children) child.traverse(fn); }
  computeLineDistances(){}
  getWorldPosition(p) { return p.copy(this.position).add(this.parent?.position || new Vector()); }
}
function engine() {
  let time = 1000;
  const noop = () => {}, court = { id: 'court', type: 'vb', x: 12, z: -8, rot: 37 };
  const walk = { on: true, x: 100, z: 100, yaw: 0, pitch: 0, keys: new Set(), vel: [0, 0], down: 0 };
  const c = { TRIAL: false /* 不是訪客體驗場（13-z-trial.js） */, VS_AI: null /* 不是練習的「跟電腦打」（13-z-vs-ai.js） */, console, window: {}, performance: { now: () => time }, vmWireNow: () => time,
    THREE: { Vector3: Vector, Mesh: Object3D, RingGeometry: Geometry, BoxGeometry:Geometry, PlaneGeometry:Geometry, Group:Object3D, BufferGeometry:Geometry, Line:Object3D, LineDashedMaterial:class{dispose(){}}, MeshStandardMaterial:class{dispose(){}}, MeshBasicMaterial: class { dispose() {} } },
    walk, state: { items: [court], building: { H: 12 }, net: 'men' }, CAT: { vb: { court: 'vb' } },
    camera: new Object3D(), scene: new Object3D(), ballsGroup: new Object3D(), balls: [],
    VM: { on: false }, NET: { on: false }, netRanked: () => false, VB: { ts: 0.7, assist: true, dt: 1 / 60 },   /* netRanked：07-z-away.js 一載入就會問，練習不是積分賽 */
    VBSettings: { values: { cameraAssist: true } },
    EYE: 1.62, BALL_R: 0.105, JUMP_G: 8.4, JS_REL: 0.42, JS_GO: 0.5, JS_UP: 1.5, NETS: { men: { h: 2.43 } },
    VB_REACH: { atk: 1, recv: 0.95, set: 0.9 }, SETM: {}, SET_DEF: { 1: 'high', 2: 'quick', 3: 'high' },
    CHG: { sw0: 0.72, sw1: 0.88, over: 1, max: 1.2 },
    RECV_CROUCH: { crouchDy: -0.5, crouchDT: 0.15 }, BLK_FX: {},
    STUFF: { gap: .17, vn: 2.4 }, TOUCH_OUT: { outKeep: .09, outKeepPow: .08, outPast: [.15,.7], outLatMax: [2.6,1.2], topKeep: .14, topKeepPow: .14, topVy: [2,1.4], powVy: 1.6 },
    skill: {}, hands: {}, pose: 'hold', AVP: { idle: {} }, SFX: { floorT: 0 }, SPIN_AX: new Vector(), ballSpinRate: () => 0, BALL_SPIN_STEP: 0.45,
    vmIsPractice: () => true, STA: { v: 1 }, locked: () => true, tpActive: () => !!c.third,
    clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x)), rkGauss: () => 0,
    newBallMesh: () => new Object3D(), makeAvatar: () => ({ g: new Object3D() }), myChar: () => null, practiceLook: () => null,
    avDrive: noop, avBlockPose: () => ({}), setMenuClose: noop, unlockMouse: noop,
    toast: noop, recHit: noop, vbImpact: noop, vbFx: noop, vbBlockFx: noop, vbSpinFor: () => null,
    vbPep: () => null, vmSecond: () => false, vmThird: () => false, vbHardDefl: () => null,
    vmMe: () => 'me', vbMyRole: () => null, vbHangK: () => 1, vbIsSetter: () => true, ROLE_SUPER: {}, vmOnTouch: noop, vmBlockTest: noop, vbChargeStep: noop,
    RP:{on:false},staCfg:()=>({sprint:21,regStill:8,regMove:5,regDead:10}),staCost: kind => kind==='dive'?.39:.05, staEff: () => 1, staWarn: noop,
    updateTweens: noop, updateDoors: noop, updateWind: noop, netFxStep: noop, ballShadowSync: noop,
    blockers: () => [], solidSegs: () => [], vmCrossCheck: noop, sfx: noop, netFxHit: noop,
    vbNetRoll: () => 0.5, vbAntenna: noop, $: id => id==='sta'?null:({ hidden: false }),
    applyPose: noop, placeHeld: noop, vmServeOK: () => true, vbServeInside: () => false,
    vbServeZone: noop, collide: (x, z) => [x, z], ballMat: {}, ballHot: {},
    vbServeAim: () => null, serveVel: () => new Vector(-10, 8, 0),
    // 12-16 補：這幾個檢查壞掉期間遊戲新加的東西（地圖動畫、地板材質設定、手機舉球判斷）；這裡一律當電腦版、沒有地圖動畫
    mapStep: noop, FLOOR_PO: {}, vbSetPhone: () => false, BALL_OPEN: { on: false, sand: false }, vmRotSet: () => false,
    funPanK: () => 1,   // 不是道具模式：攔網寬度不放大
    document: fakeDocument(),
    CSS2DObject: class extends Object3D { constructor(element) { super(); this.element = element; this.isCSS2DObject = true; } },   // 示範員頭上的「示範」字卡
    tutGlowPath: () => new Object3D(), tutGlowDrop: (o) => o.removeFromParent(),   // 教學球路光帶：只畫面，不畫
    vbHitStop: noop,   // 擊中停頓（只有測試站能開的畫面效果）
    coarse: () => false,   // 電腦（不是觸控螢幕）
    myLeft: () => false,   // 右撇子
    vbSpikeShow: noop,   // 扣球時速字卡（只畫面）
    vbMarkSet: noop, vbFramePitch: () => 0.2, vbManualSetCancel: noop   // 舉球的標記、取消抬手（只畫面）
  };
  c.vbFwd = () => [-Math.sin(walk.yaw), -Math.cos(walk.yaw)];
  vm.createContext(c);
  vm.runInContext(gym.match(/const CAM_SPIKE_MAX = [^;]+;/)[0], c);
  vm.runInContext(gym.match(/const JSV = [^;]+;/)[0], c);
  vm.runInContext('this.AI_TOSS_T=[0.95,1.05];this.AI_TOSS_REL=0.28;', c);   // 教練發球（接球段第 2 步）：跟 verify-free-drills 同一組
  for (const name of ['BLK_HW', 'PAN_WORD', 'RUN_JUMP', 'vbPlainJump', 'SPK_KMH', 'SPKTIP', 'RECV_PLAT', 'RECV_ARM', 'DIVE_PULL', 'RECV_TOP', 'OVER_TOP', 'vbSetReach', 'SRV_H']) vm.runInContext(constSource(name), c);   /* 攔網寬度、舉球碰得到的距離：用遊戲裡的定義 */
  vm.runInContext('Math.random = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();', c);   /* 固定亂數：教練落點每次一樣，測試結果穩定 */
  for (const name of ['toWorldOf', 'toLocalOf', 'courtAt', 'vbCourt', 'solveShot', 'vbPredict', 'vbFloatStep', 'vbPredictFx', 'vbMine', 'vbLaunch',
    'vbTiltToCam', 'netFloorHit', 'netBallSound', 'vbNetCourts', 'updateBalls', 'vbJumpVy', 'vbSpikeCamOffset', 'vbClearAir', 'vbApproachFix', 'vbAirSet', 'vbHandX', 'vbJump', 'vbAirStep', 'vbHand', 'vbAttack', 'vbSwingStep', 'vbShotVel',
    'vbIsSetter', 'vbAtServeLine', 'vbChargeOf', 'vbSpikeScore', 'vbHitAttack', 'vbReceive', 'vbDive', 'vbRecvStep', 'vbRecvHy', 'vbRecvArmDeg', 'vbReceiveEnd', 'vbDoReceive', 'vbRecvTop', 'vbReceiveTarget', 'vbNetArc', 'vbNext',
    'vbSet', 'vbSetLowStep', 'vbSetStep', 'vbSetTight', 'vbTightCap', 'vbSpot', 'vbSendSet', 'vmQuickMate', 'vmQuickBall', 'vbDoSet', 'vbBlockTest', 'vbBlockOutcome', 'vbBlockApply',
    'staGame', 'staFree', 'staPay', 'staUse', 'staTick', 'staSprint', 'serveVel', 'jumpServePower', 'jumpServeVel', 'grabBall', 'emoServeGo', 'startServe', 'updateServe', 'startJumpServe', 'tossCarry', 'srvGndHigh', 'srvLow', 'srvWait', 'srvLag', 'srvHot', 'fpbSpring', 'srvTurnCam', 'srvCamAfter', 'updateJumpServe', 'jumpServeHit', 'serveFloatPath', 'serveFloatAim', 'serveLaunch']) {
    if (name === 'updateBalls') vm.runInContext(require('./engine-for-tests.cjs').engineScript(gym), c);   /* B1：球的物理在 engine/ball.js */
    vm.runInContext(source(name), c);
  }
  vm.runInContext(withoutTabBoard(gym.slice(gym.indexOf('function tutEv('), gym.indexOf('// ---------------------------------------------------------------- loop', gym.indexOf('function tutEv(')))) + '\nthis.coach = TUT_COACH;', c);
  c.spkEl = () => null; c.spkWord = noop;   // 助跑扣球教學的字卡：只畫面
  /* 12-09 起每一步先播示範員：照時間播的動畫、跟物理無關 → 播出來就馬上收掉（tests/tut-lowfps.js 也是直接 demoEnd），
     下一球也不用等示範的時間（示範會把 next 往後延） */
  const realDemo = c.coach.demo;
  c.coach.demo = function (...args) { const before = this.next, d = realDemo.apply(this, args); if (this.demoS) { this.demoEnd(true); this.next = before; } return d; };
  c.window.VBTutorial = create({ now: () => time, storage: null, coach: c.coach });
  const api = c.window.VBTutorial;
  function tick(dt = 1 / 60, input = noop) {
    const v0 = c.performance.now(); time += dt * 1000; if (c.BLKT) dt = Math.max(0, Math.min(dt, (c.performance.now() - v0) / 1000));   /* 攔網教學有慢動作：照遊戲的時間走 */
    if (c.BLKT ? c.blktTick(dt) : c.spkTick(dt)) { input(); return; }   /* 助跑扣球教學停住：這一格什麼都不更新（跟 14-loop.js 一樣） */
    c.staTick(dt);
    if (walk.serve) c.updateServe(dt);
    if (walk.jserve) c.updateJumpServe(dt);
    if (walk.dive) {
      walk.dive.t += dt;
      const e = Math.min(1, walk.dive.t / .45), factor = e < .6 ? 1 : 1 - (e - .6) / .4 * .85;
      walk.x += walk.dive.vx * factor * dt; walk.z += walk.dive.vz * factor * dt;
      if (e >= 1) { walk.dive = null; walk.down = .75; }
    } else walk.down = Math.max(0, walk.down - dt);
    const y = c.vbAirStep(dt); c.camera.position.set(walk.x, c.EYE + y, walk.z);
    input(); c.vbSwingStep(dt); c.vbRecvStep(); c.vbSetStep();
    api.frame(c.tutSnapshot()); c.updateBalls(dt);
  }
  const until = (predicate, input = noop, limit = 600) => {
    for (let i = 0; i < limit && !predicate(); i++) tick(1 / 60, input);
    assert(predicate(), JSON.stringify(api.view()));
  };
  const advance = () => { assert.equal(api.view().phase, 'success'); until(() => api.view().phase !== 'success'); };
  return { c, api, walk, tick, until, advance, setTime: n => { time = n; } };
}


module.exports={engine,Vector,source,constSource,Object3D};
