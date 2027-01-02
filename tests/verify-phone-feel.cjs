'use strict';
// 12-26 手機手感試玩版（src/gym/game/11-y-phone-feel.js）：不開瀏覽器，把真的原始碼抽出來跑
//   最重要的一條：關掉（舊手感）時，走路、方向、速度、跳、撲跟沒有這個檔一模一樣，每一格每個數字都要相等
//   用到的函式自動從 src/gym/game 找（link），畫面、聲音、連線換成空的
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), dir = path.join(root, 'src/gym/game');
const files = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('\r\n', '\n')]));
const PF_SRC = files['11-y-phone-feel.js'], PF_FILE = '11-y-phone-feel.js', D2 = 180 / Math.PI;
const GUARD = "typeof pfCam === 'function' && pfCam()";
let n = 0; let t0 = Date.now(); const pass = (m) => { n++; console.log('PASS ' + m + (process.env.SHOW ? `（${Date.now() - t0} ms）` : '')); t0 = Date.now(); };

// ---- 把掛點拿掉＝還沒有手感試玩版時的原始碼（一個一個對，少一個或多一個都會錯）
const HOOKS = [
  ['11-volley-control.js', ' && !(VM.six && pfOther(s)); }', '; }'],   // 12-28 6 對 6 黃圈只給要打的人：別的隊友站得近就不是給我（vbForMe）
  ['13-z-spike-teach.js', `${GUARD} ? PF.yaw : walk.yaw; return ((`, 'walk.yaw; return (('],   // 12-27 助跑扣球教學：停住時「往前推」照畫面的方向算（跟 05-walk.js 一樣）
  ['15-boot.js', `py: ${GUARD} ? PF.yaw : walk.yaw`, 'py: walk.yaw'],
  ['13-z-teach-stuck.js', `${GUARD} ? PF.yaw : walk.yaw, X = `, 'walk.yaw, X = '],   // 12-30 停太久示範搖桿往哪推：方向照畫面算
  ['13-z-set-teach.js', `${GUARD} ? PF.yaw : walk.yaw, dx = at[0]`, 'walk.yaw, dx = at[0]'],   // 12-28 舉球教學：跑向黃圈的方向照畫面算
  ['11-volley-control.js', ` || !(${GUARD})) { o.b4 = null;`, ') { o.b4 = null;'],   // 12-28 自動跑過去的路上，4 號位的方向跟著人更新：只有新版第三人稱
  ['05-walk.js', "  if (typeof pfStep === 'function') pfStep(dt);   /* 手感試玩版（11-y-phone-feel.js） */\n", ''],
  ['05-walk.js', `${GUARD} ? PF.yaw : okCam()`, 'okCam()'],
  ['05-walk.js', ", pr = (typeof pfRun === 'function' ? pfRun(vx, vz, dt, as) : null) || (typeof pcRun === 'function' ? pcRun(vx, vz, dt) : null); if (pr) { vx = pr[0]; vz = pr[1]; } if (as)", '; if (as)'],
  ['05-walk.js', `[qx, qz] = ${GUARD} ? pfRaw(vx, vz) : (typeof pcRaw === 'function' && pcRaw(vx, vz)) || [vx, vz], pv`, 'pv'],
  ['05-walk.js', 'Math.hypot(qx, qz)', 'Math.hypot(vx, vz)'], ['05-walk.js', 'pv[0] * qx + pv[1] * qz', 'pv[0] * vx + pv[1] * vz'], ['05-walk.js', 'walk.pv = [qx, qz]', 'walk.pv = [vx, vz]'],
  ['05-walk.js', `const fv = ${GUARD} ? pfIce(vx, vz, dt) : funWalkVel(vx, vz, dt);`, 'const fv = funWalkVel(vx, vz, dt);'],
  ['05-walk.js', `  if (${GUARD}) PF.cmd = [vx, vz];\n`, ''],
  ['11-volley-control.js', `  if (${GUARD}) return pfBody(dt);\n`, ''],
  ['11-volley-control.js', "  if (typeof pfSetStart === 'function') pfSetStart();\n", ''],
  ['11-volley-control.js', `  if (${GUARD}) { pfPlace(dt, inX, inZ); pfBlend(dt); camera.updateMatrixWorld(true); return true; }\n`, ''],
  ['11-volley-control.js', " if (typeof pfBlend === 'function' && PF.bl) pfBlend(dt);", ''],
  ['09-replay.js', `if (${GUARD}) return pfFov(); `, ''],
  ['09-replay.js', `  if (${GUARD} && !walk.hold && !walk.setAim && !walk.air) { pfLook(dx * sens); return; }   /* 手感試玩版：拖＝畫面左右看；瞄準、空中照舊 */\n`, ''],
  ['17-touch.js', `    if (${GUARD}) { pfGyro(y * k, pt * k, Math.abs(y) + Math.abs(pt) > 6); return; }   /* 手感試玩版：平常＝轉畫面，要扣、舉、發＝瞄準 */\n`, ''],
  ['17-touch.js', `        p.pf = ${GUARD};   /* 新手感：轉手機直接瞄。12-26 使用者「扣球的部分是不是只要陀螺儀…我覺得陀螺儀那個就好」：有陀螺儀就只用轉的，拉按鈕不算；沒有陀螺儀、或在設定關掉的才用拉的 */\n`, ''], ['17-touch.js', 'p.gyro || p.pf ? { view: true }', 'p.gyro ? { view: true }'],
  ['17-touch.js', files['17-touch.js'].match(/    const y0 = walk\.yaw, y1 = typeof pfAimYaw [^\n]*\n/)[0], '    const H = vbHand();\n'],   // 1-2 判斷矮球：用身體轉完以後的手
  ['17-touch.js', files['17-touch.js'].match(/        if \(p\.pf && [^\n]*\n/)[0], ''], ['17-touch.js', "      move(p, dx, dy, e) {\n        // 發球（12-16", "      move(p, dx, dy) {\n        // 發球（12-16"],
  ['11-y-z-run-help.js', "((typeof pfVel === 'function' && pfVel()) || (push ? [vx, vz] : [0, 0]))", '(push ? [vx, vz] : [0, 0])'],   // 12-30 自動跑從現在的速度接著跑
  ['11-z-spike-aim.js', files['11-z-spike-aim.js'].match(/  const gd = [^\n]*\n/)[0], ''], ['11-z-spike-aim.js', 'if ((!walk.air && !gd) || (walk.air && walk.air.block) ||', 'if (!walk.air || walk.air.block ||'], ['11-z-spike-aim.js', 'if (!gd && !balls.some(', 'if (!balls.some('],
  ['17-touch.js', `, kf = ${GUARD}, kx = kf ? k * 2 : k, ky = kf ? k * 1.25 : k`, ''], ['17-touch.js', '(e.clientY - p.my) * ky * 0.85', '(e.clientY - p.my) * k * 0.85'], ['17-touch.js', '(e.clientX - p.mx) * kx', '(e.clientX - p.mx) * k'],
  ['17-touch.js', " const fb = $('tfeel'); if (fb) { fb.hidden = !on || !pfShow(); const t = pfLabel(); if (fb.dataset.k !== t) fb.textContent = fb.dataset.k = t; }", ''],
  ['11-volley-control.js', `const a = ${GUARD} ? PF.yaw : typeof okCam`, 'const a = typeof okCam'],   // 12-26 撲救鍵的方向＝搖桿，照畫面（跟走路同一個）
  ['06-z-serve-turn.js', " || !(typeof pfCam === 'function' && pfCam())", ''],   // 發球力道條讓開對面場地：這個鏡頭本來就看得到對面場地
  ['07-z-bonk.js', `yw = ${GUARD} ? PF.yaw : walk.yaw, fx = -Math.sin(yw), fz = -Math.cos(yw), tp`, 'fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), tp'],
  ['07-z-bonk.js', `  if (${GUARD}) pfFace();   /* 手感試玩版：身體平常看球、看網子，揮拳那一下轉向畫面 */\n`, ''],
  ['07-z-spray.js', `${GUARD} ? pfDir(PF_C.spray) : camera`, 'camera'], ['07-z-fun-items3.js', `${GUARD} ? pfDir(0) : camera`, 'camera'],
  ['11-volley-control.js', " || (typeof pfPracT === 'function' && pfPracT())", ''],
  ['14-loop.js', "  TUT_COACH.pv ||= { third: () => pfPracT() && pfThird(), noArrow: () => false, end() {} };   // 電腦：練習也先給第三人稱（12-29）→ 餵球的人站旁邊；手機的在 17-touch.js 換掉\n", ''],
  ['11-volley-control.js', ` if (vbSetPhone() && !manual.hold && !a.back && manual.seconds < 0.22 && ${GUARD}) manual.tap = true;`, ''],   // 12-27 點一下「舉」＝給跳快攻的中間手
  ['11-volley-control.js', `  if (!back && kind !== 'recv' && ${GUARD}) { const s = vbManualSetSpots(false).find((k) => k.name === '4 號位'), y = s && Math.hypot(s.x - p.x, s.z - p.z) >= 0.5 ? Math.atan2(-(s.x - p.x), -(s.z - p.z)) - walk.yaw : null; if (y != null) return Math.atan2(Math.sin(y), Math.cos(y)); }`, ''],   // 12-27 按「舉」先面向 4 號位
  ['15-boot.js', "get PF() { return typeof PF === 'undefined' ? null : PF; }, pfCam: () => typeof pfCam === 'function' && pfCam(), ", ''],
  ['13-match-6v6.js', "typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw /* 新視角：看的是畫面，不是身體 */", 'walk.yaw'],
  ['06-interact.js', "(typeof pfGate === 'function' && pfGate(location.hostname, location.search, true, null) != null ? 1.4 : 1.54)", '1.54'],   // 有新手感的手機：12-26 球不放大（鏡頭會推近）；12-28「球看不清楚」→ 1.4
  ['13-z-self-rally.js', files['13-z-self-rally.js'].match(/  if \(typeof pfCam === 'function' && pfCam\(\)\) \{ pfCut\(\);[^\n]*\n/)[0], ''],   // 12-29 自己發自己接：換位置後畫面跟著面向出手的自己
  ['07-z-bonk.js', `((typeof okCam === 'function' && okCam()) || (${GUARD}))`, "typeof okCam === 'function' && okCam()"],
];
// 12-26 使用者「後續新手機玩家都給它們用新的」：第一次打開的手機直接新版、不問；以前開過的照舊先試再問
{
  const st = fs.readFileSync(path.join(__dirname, '../js/settings.js'), 'utf8'), a = st.indexOf('  const oldHere='), z = st.indexOf('\n', st.indexOf("if(values.feel===null && feelGate())")); assert(a > 0 && z > a);
  const open = (have, { feel = null, gate = true, search = '' } = {}) => { const S = { ...have }; Object.defineProperty(S, 'setItem', { value: (k, v) => { S[k] = String(v); }, enumerable: false }); const values = { feel };
    new Function('values', 'feelGate', 'read', 'localStorage', 'location', st.slice(a, z))(values, () => gate, (k) => S[k] ?? null, S, { search }); return [values.feel, S]; };
  let [v, S] = open({ 'vb.lang': 'zh', 'vb.eid': 'x' }); assert.equal(v, true, '全新的手機直接用新版'); S['vb.unmute'] = '1'; assert.equal(open(S)[0], true, '新玩家第二次來還是新版'); assert.equal(open(S, { feel: false })[0], false, '自己換回舊版就是舊版');
  for (const k of ['vb.unmute', 'vb.settings', 'vb.mp.name', 'vb.account.owner', 'vb.tutorial', 'sb-abc-auth-token']) assert.equal(open({ [k]: '1' })[0], null, `以前開過（${k}）：照舊先試再問`);
  assert.equal(open({ 'vb.trial.done': '1' })[0], null); assert.equal(open({ 'vb.trial.done': '1' }, { search: '?played=1' })[0], true, 'iPhone 體驗完加到主畫面，那份也算新的');
  [v, S] = open({}, { gate: false }); assert.equal(v, null, '還沒開放：不給'); assert.equal(S['vb.feelNew'], undefined, '還沒開放：也不先記');
  assert(st.includes("el.dataset.pref==='feel'?val!==false:val") && !/data-pref="feel"\]'\); if\(b\) b\.closest/.test(st), '還沒選過＝正在用新版：設定裡要顯示成開（12-27 公告請大家到設定關）');
  pass('新手機玩家直接用新版、不問；以前開過的照舊先試再問');
}
const plain = { ...files }; delete plain[PF_FILE]; delete plain['11-y-z-pc-focus.js']; delete plain['11-y-z-set-hold.js']; delete plain['11-y-z-set-raw.js']; delete plain['11-y-z-home-walk.js'];   // 12-27 電腦的推近鏡頭借用 pfBall、pfPh 這幾個（只讀現在的球和階段），自己的檢查在 verify-pc-focus.cjs
for (const [f, a, b] of HOOKS) { assert.equal(plain[f].split(a).length, 2, `${f} 的掛點找不到或不只一個：${a.slice(0, 90)}`); plain[f] = plain[f].replace(a, () => b); }
{ const s = plain['17-touch.js'], i = s.indexOf('  // 手感試玩版（11-y-phone-feel.js）'), j = s.indexOf('  // 噴漆（12-07）', i); assert(i > 0 && j > i); plain['17-touch.js'] = s.slice(0, i) + s.slice(j); }
for (const [f, s] of Object.entries(plain)) assert(!/\bpf[A-Z]\w*\(|\bPF(_C)?\b[.\s]/.test(s), f + ' 還有沒列進來的手感掛點');
pass('掛點全部有列到，拿掉就是原本的程式');

// ---- 假的遊戲世界：沒給的名字先從原始碼找頂層函式／常數，再沒有就是空的
const BUILTIN = new Set(['Math', 'Object', 'Array', 'Number', 'String', 'Boolean', 'JSON', 'Set', 'Map', 'WeakMap', 'Symbol', 'Error', 'Infinity', 'NaN', 'undefined', 'isFinite', 'parseInt', 'parseFloat', 'Promise', 'Date', 'RegExp', 'arguments', 'eval']);
const nil = () => { const f = function () { return undefined; }; return f; };
let THREE;
const seedOf = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
function world(src, over = {}) {
  const T = { t: 1e5 }, log = [], rnd = seedOf(12345), blank = new Set(), c = { id: 'c', x: 0, z: 0, rot: 0 };
  const E = {
    THREE, console, performance: { now: () => T.t }, window: {}, globalThis: {}, document: { body: { classList: { contains: () => false } }, pointerLockElement: null },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), EYE: 1.62, frameNo: 1, fxRandom: rnd, gameRandom: rnd, rkGauss: () => rnd() - 0.5,
    walk: { on: true, x: 6, z: 1, yaw: 1.4, pitch: -0.05, joy: { x: 0, y: 0 }, vel: [0, 0], keys: new Set(), lastF: 0, lastZ: 0, crouch: false, off: new Set() },
    VM: { on: true, c, ball: null, phase: 'rally', team: [['me'], ['ai']], ai: new Map(), host: true, touch: null, poss: [null, null], sg: 1 },
    VB: { shake: 0, ts: 0.8, dt: 1 / 60, assist: true, assistM: 5, setSpot: null, target: null, npc: null }, VBSettings: { values: { cameraAssist: true, gyroLook: true, sensitivity: 1, third: true, lens: true } },
    TP: { manual: true, av: null }, TUT_COACH: {}, RP: { on: false }, SETM: {}, CW: { on: false }, CLS: { on: false }, NET: { on: false, peers: new Map() }, RH: { on: false }, RoomChat: { isOpen: false }, LENS: { base: 95, k: 0 }, FP_HIT: { pitch: 0, roll: 0 }, FPBODY: { act: false },
    TOUCH: { aim: null }, GYRO: { on: false }, EMO: {}, ROOM_VIEW: { rule: 'free' }, STA: { v: 1 }, STATS: {}, MREC: { local: {} }, BALL_OPEN: {}, MAPX: {}, ROLE: {}, SFX: { on: false }, NETS: { m: { h: 2.43 } },
    JS_REL: 0.42, practiceRoom: false, LOBBY_MODE: false, TRIAL: false, TEACH: null, PHONE_VIEW: true, PHONE_DIRECT: true, draggedCart: null, reachState: null, balls: [], pose: 'hold', targetMark: { visible: false }, hands: { visible: false, position: new THREE.Vector3() }, skill: {},
    camera: new THREE.PerspectiveCamera(75, 2.16, 0.05, 500), VIEW_SNAP: { inv: new THREE.Matrix4(), pm: new THREE.Matrix4(), pos: new THREE.Vector3(), f: -1 }, state: { building: { H: 9 }, net: 'm', items: [] },
    sfx: (...a) => log.push(['sfx', a[0], a[1]]), toast: (t) => log.push(['toast', t]), $: () => null,
    staGame: () => true, staUse: () => true, staCost: () => 0.1, staPay: () => 1, staSprint: (w) => w, collide: (x, z) => [Math.max(0.3, Math.min(14, x)), Math.max(-8, Math.min(8, z))],
    vmMe: () => 'me', vmTeamOf: (id) => (id === 'me' ? 0 : id === 'ai' ? 1 : -1), vmSide: (t) => (t === 0 ? E.VM.sg : -E.VM.sg), vmMyRole: () => null, vbMyRole: () => null, vbIsSetter: () => false, vbCourt: () => { const [lx, lz] = P.toLocalOf(c, E.walk.x, E.walk.z); return { c, lx, lz }; }, vbPep: () => null, fpBumpBall: () => null, vbManualSetBall: () => null, vbManualSetLanding: () => null, rkSpecStep: nil(),
    vbUpdate: (dt) => { E.VB.dt = dt; P.vbCamAssist(dt); }, walkUpY: () => 0, vbTightUp: () => 0, mapCamBox: () => null, outlinePoly: () => [[-17, -13.5], [17, -13.5], [17, 13.5], [-17, 13.5]], mapCamLow: () => 0.5, lensNdc: nil(), hideOccluders: nil(), xhairTick: nil(), updateFocus: nil(), updateZoneCard: nil(), updateSkill: nil(), applyPose: nil(), placeHeld: nil(), vbBodyPush: nil(), vbServeZone: nil(), emoKeyWalk: () => false, rhStep: nil(), okStep: nil(), okOn: () => false, okCam: () => false, okAiming: () => false, ballArrowStep: nil(), vbBackLook: () => null, tutEv: nil(), funWalkVel: undefined, vbChgHud: nil(), setMenuClose: nil(), vbManualSetHud: nil(), vbShake: nil(), updateJumpServe: nil(),
    vbLaunch: (b, p, v, k, q) => log.push(['launch', k, p.x, p.y, p.z, v.x, v.y, v.z, q]), vmOnTouch: nil(), vbFx: nil(), recHit: nil(), vbHitStop: nil(), vbSpikeShow: nil(), itSmallSpike: undefined, vmPoint: (t, w) => log.push(['point', t, w]), vbRecvPop: nil(), vbRecvPraise: nil(), ...over,
  };
  const names = Object.values(src).join('\n');
  const P = new Proxy(E, {
    has: (t, k) => typeof k === 'string' && !BUILTIN.has(k),
    get: (t, k) => { if (k === Symbol.unscopables) return undefined; if (k in t) return t[k]; return (t[k] = link(k)); },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const run = (code) => new Function('E', `with (E) { ${code} }`)(P);
  function link(k) {
    let m = new RegExp(`^function ${k.replace('$', '\\$')}\\(`, 'm').exec(names);
    if (m) { const L = names.slice(m.index).split('\n'); let s = L[0]; if (!ok(s)) s = L.slice(0, L.findIndex((q) => /^\}/.test(q)) + 1).join('\n'); return run(`return (${s}\n);`); }
    m = new RegExp(`^(?:const|let|var) (?:.*[;,] (?:const |let )?)?${k.replace('$', '\\$')} = `, 'm').exec(names);
    if (m) { const s = names.slice(m.index, names.indexOf('\n', m.index)); try { return run(`${s}\nreturn ${k};`); } catch { /* 抓不到整句就當空的 */ } }
    if (/^(pf|PF)/.test(k)) return undefined;   // 沒有手感檔時 typeof pfCam 要是 undefined
    blank.add(k); return nil();
  }
  function ok(s) { try { new Function(s); return true; } catch { return false; } }
  if (src[PF_FILE]) { const L = run(`${PF_SRC}\nreturn { PF, PF_C, pfGate, pfMatch, pfThird, pfCam, pfShow, pfLabel, pfTap, pfDir, pfAiming, pfGyro, pfMine, pfVel, pfFace, pfKeep, pfBusy, pfSnap, pfCut, pfStep, pfLook, pfSetStart, pfBody, pfTurn, pfRun, pfRaw, pfIce, pfOther, pfSpike, pfFocus, pfFov, pfFovBase, pfWide, pfFall, pfPlace, pfBlend };`); Object.assign(E, L); }
  E.camera.rotation.order = 'YXZ';
  return { E: P, raw: E, T, log, blank, run };
}
const newOn = (over) => { const w = world(files, over); w.E.PF.test = w.E.PF.want = w.E.PF.on = w.E.PF.ask = true; w.E.PF.tt = 60; return w; };
const id = (v) => v, near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}：${a} ≠ ${b}`);
const ballAt = (E, p, v = [0, 0, 0], more = {}) => { const b = { rest: 0, mine: false, m: { position: new THREE.Vector3(...p) }, v: new THREE.Vector3(...v), ...more }; E.balls.push(b); E.VM.ball = b; return b; };

// ---- 一場亂按：同一組亂數，搖桿、跑、跳、攔、撲、被撞、舉、接、扣、轉視角、聊天、死球
function play(w, frames, seed) {
  const { E, T, log } = w, R = seedOf(seed), W = E.walk, out = [], did = w.did = { 走: 0, 跳: 0, 攔: 0, 撲: 0, 倒地: 0, 被撞: 0, 舉: 0, 接: 0 }, b = ballAt(E, [3, 5, 0]);
  for (let i = 0; i < frames; i++) {
    const dt = [1 / 60, 1 / 60, 1 / 30, 1 / 20, 0.0131, 0][Math.floor(R() * 6)]; T.t += dt * 1000; E.frameNo++;
    b.m.position.set(6 * Math.sin(i / 37), 1 + 3 * Math.abs(Math.sin(i / 23)), 4 * Math.cos(i / 29)); b.v.set(4 * R() - 2, 4 * R() - 2, 4 * R() - 2);
    const q = R(), g = [R(), R(), R()];
    if (R() < 0.08) { const a = g[0] * 6.283, m = g[1] < 0.25 ? 0 : g[1]; W.joy = { x: Math.cos(a) * m, y: Math.sin(a) * m }; W.joyRun = g[2] < 0.4; }
    if (q < 0.02) E.vbJump('attack'); else if (q < 0.03) E.vbJump('block'); else if (q < 0.04) E.vbDive(); else if (q < 0.05) W.knock = { t: 0.3, vx: g[0] * 6 - 3, vz: g[1] * 6 - 3 };
    else if (q < 0.06) { W.recv = W.recv ? null : { hold: true, t0: T.t }; } else if (q < 0.07) { E.vbManualSetPrepare(false); } else if (q < 0.08) W.setAim = null;
    else if (q < 0.09) W.swing = W.swing ? null : { t: 0 }; else if (q < 0.1) W.charge = W.charge ? null : { t: 0 }; else if (q < 0.13) { W.yaw += g[0] - 0.5; W.pitch = g[1] - 0.6; W.lookT = T.t; }
    else if (q < 0.14) E.VM.phase = ['rally', 'dead', 'serve'][Math.floor(g[0] * 3)]; else if (q < 0.15) E.RoomChat.isOpen = !E.RoomChat.isOpen; else if (q < 0.16) E.SETM.m = E.SETM.m ? null : { all: g[0] < 0.5 };
    else if (q < 0.18) E.VB.setSpot = { x: g[0] * 6, z: g[1] * 6 - 3, until: T.t + 1500, b }; else if (q < 0.2) E.VB.target = E.VB.target ? null : { b, x: g[0] * 8, z: 0, t: 1 }; else if (q < 0.21) W.jserve = W.jserve ? null : { t: 0, hit: g[0] < 0.5 };
    if (E.RoomChat.isOpen && R() < 0.1) E.RoomChat.isOpen = false; if (W.recv && W.recv.dive && !W.dive) W.recv = null;
    E.updateWalk(dt); for (const [k, v] of [['走', Math.hypot(...W.vel) > 1], ['跳', W.air && !W.air.block], ['攔', W.air && W.air.block], ['撲', W.dive], ['倒地', W.down > 0], ['被撞', W.knock], ['舉', W.setAim], ['接', W.recv]]) if (v) did[k]++;
    out.push([W.x, W.z, W.yaw, W.pitch, ...W.vel, ...(W.pv || []), W.bodyYaw, W.low, W.down, W.air && [W.air.vx, W.air.vz, W.air.y, W.air.vy, W.air.camK, W.air.camOff], W.dive && [W.dive.t, W.dive.vx], W.lookT, E.camera.position.x, E.camera.position.y, E.camera.position.z, E.camera.rotation.x, E.camera.rotation.y, E.camera.fov, E.phoneWide, log.length].flat());
  }
  return { out, log, did };
}
function same(a, b, name) {
  for (let i = 0; i < a.out.length; i++) for (let j = 0; j < Math.max(a.out[i].length, b.out[i].length); j++) assert(Object.is(a.out[i][j], b.out[i][j]), `${name}：第 ${i} 格第 ${j} 個數字不一樣 ${a.out[i][j]} ／ ${b.out[i][j]}`);
  assert.deepEqual(a.log, b.log, name + '：聲音、提示要一樣');
}

(async () => {
  THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href);

  { // 關掉＝一模一樣
    let frames = 0, seen = {}, blank;
    for (const seed of [11, 222, 3333, 44444]) {
      const N = 2000, setups = {
        '沒有這個檔（掛點還在）': [Object.fromEntries(Object.entries(files).filter(([f]) => f !== PF_FILE))],
        '有檔、關著': [files],
        '有按鈕、選舊': [files, (E) => { E.PF.test = true; }],
        '開著，但在第一人稱': [files, (E) => { E.PF.test = E.PF.want = E.PF.on = true; }, { TP: { manual: false } }, { TP: { manual: false } }],
        '開著，但在練習（不是比賽）': [files, (E) => { E.PF.test = E.PF.want = E.PF.on = true; E.TUT_COACH.drill = { mode: 'x' }; }, {}, {}, (E) => { E.TUT_COACH.drill = { mode: 'x' }; }],
      };
      const base = play(world(plain), N, seed); frames += N;
      for (const [k, v] of Object.entries(base.did)) seen[k] = (seen[k] || 0) + v;
      for (const [name, [src, prep, over, baseOver, basePrep]] of Object.entries(setups)) {
        let ref = base; if (baseOver) { const w0 = world(plain, structuredClone(baseOver)); if (basePrep) basePrep(w0.E); ref = play(w0, N, seed); }
        const w = world(src, structuredClone(over || {})); if (prep) prep(w.E); same(ref, play(w, N, seed), name); blank = w.blank;
      }
      const w = world(files); w.E.PF.want = w.E.PF.on = true; const on = play(w, N, seed); assert.notDeepEqual(on.out.at(-1), base.out.at(-1), '開著要真的不一樣（不然這條檢查沒有意義）');
      assert(on.out.every((r) => r.every((v) => v == null || typeof v === 'object' || !Number.isNaN(v))), '開著亂按也不能算出 NaN');
      assert(base.out.every((r) => r.every((v) => v == null || !Number.isNaN(v))), '舊的也不能是 NaN');
    }
    for (const [k, v] of Object.entries(seen)) assert(v > 100, `真的有${k}：${v}`); if (process.env.SHOW) console.log(JSON.stringify(seen), '換成空的：', [...blank].join(' '));
    pass(`關掉＝一模一樣：${frames} 格亂按搖桿、跳、攔、撲、被撞、接、舉、扣，位置、方向、速度、鏡頭、聲音每個數字都相等（沒有這個檔／選舊／第一人稱／練習）`);
  }

  { // 只有測試站的手機
    const { E } = world(files), T0 = 'private-test.volleycourt-static.pages.dev', G = (h, s = '', ph = true, sv = null) => E.pfGate(h, s, ph, sv);
    assert.equal(G(T0), true); assert.equal(G(T0, '', true, '0'), false); assert.equal(G(T0, '', true, '1'), true); assert.equal(G(T0, '?feel=0'), false);
    for (const h of ['playone.fyi', 'www.playone.fyi', 'volleycourt-static.pages.dev', 'a1b2c3d4.volleycourt-static.pages.dev', 'x.private-test.volleycourt-static.pages.dev', 'private-test.volleycourt-static.pages.dev.evil.com', 'private-testXvolleycourt-static.pages.dev', '', '192.168.1.5']) for (const s of ['', '?feel=1', '?feel=0']) assert.equal(G(h, s, true, '1'), null, h + s);
    for (const h of [T0, 'localhost', '127.0.0.1']) assert.equal(G(h, '?feel=1', false, '1'), null, '電腦沒有');
    for (const h of ['localhost', '127.0.0.1']) { assert.equal(G(h, '', true, '1'), null); assert.equal(G(h, '?feel=2'), null); assert.equal(G(h, '?feel=10'), null); assert.equal(G(h, '?a=1&feel=1'), true); assert.equal(G(h, '?feel=0', true, '1'), false); }
    assert(!/feelGate = .*(<700|screen\.width)/.test(fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8')), '平板也要有新版（12-26 使用者「為什麼平板無法看到」）'); assert.match(files['17-touch.js'], /pfGate\(location\.hostname, location\.search, PHONE_VIEW, fv === false \? '0' : '1'\)/); assert.match(fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8'), /const FEEL_LIVE = true;/, '12-26 使用者說可以上正式站');
    assert.match(files['11-y-one-key.js'], /var OK_OPEN = false;/); assert.match(fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8'), /OK_OPEN = false/);
    pass('手機、平板才有；電腦、本機沒加 ?feel= 都沒有；四顆鍵玩法還是關著');
  }

  { // 推著跑也按得到：另一根手指按著搖桿時瀏覽器不送 click（12-26 真的開比賽量到），所以手指放開就換
    const s = files['17-touch.js'], i = s.indexOf('  // 手感試玩版（11-y-phone-feel.js）'), body = s.slice(i, s.indexOf('  // 噴漆（12-07）', i)), on = {}, T = { t: 1000 }, VS = { values: { feel: null } }, PF = {}, TC = {}, TP = { manual: null }, W = {}; let n = 0, chg = null;
    const fb = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 650, right: 714, top: 8, bottom: 52 }) };
    new Function('VBSettings', 'addEventListener', 'location', 'PHONE_VIEW', 'pfGate', 'PF', 'document', '$', 'pfTap', 'toast', 'performance', 'TUT_COACH', 'TP', 'walk', 'pfPracT', 'pfCam', 'setHoldDid', 'setHoldOn', 'setHoldOld', 'setRawOn', body)(VS, (k, f) => { assert.equal(k, 'vb-settings-change'); chg = f; }, { hostname: 'x', search: '' }, true, (h, q, p, sv) => sv !== '0', PF, { createElement: () => fb }, () => ({ after() {} }), () => { n++; return false; }, () => {}, { now: () => T.t }, TC, TP, W, () => true, () => true, () => null, () => true, () => false, () => false);
    // 練習教練掛上來的三件事：走位課教完換回第三人稱（別的課、別的步驟照玩家選的）；沒按住「舉」不畫瞄準箭頭
    TP.manual = false; TC.pv.end({ id: 'recv', index: 6 }); TC.pv.end({ id: 'move', index: 5 }); assert.equal(TP.manual, false); TC.pv.end({ id: 'move', index: 6 }); assert.equal(TP.manual, null, '走位課最後按了視角：下一課換回第三人稱'); assert(TC.pv.noArrow()); W.setAim = {}; assert(!TC.pv.noArrow()); assert(TC.pv.third());
    const e = (id, x = 680, y = 30) => ({ pointerId: id, clientX: x, clientY: y, stopPropagation() {} });
    on.pointerdown(e(7)); on.pointerup(e(3)); assert.equal(n, 0, '別根手指放開不算'); on.pointerup(e(7)); assert.equal(n, 1, '沒有 click 也換');
    T.t += 20; on.click(e(7)); assert.equal(n, 1, '後面跟著的 click 不會又換回來'); T.t += 1000; on.click(e(1)); assert.equal(n, 2, '只有 click（鍵盤）照樣換');
    T.t += 1000; on.pointerdown(e(8)); on.pointerup(e(8, 400, 200)); on.pointerdown(e(9)); on.pointercancel(e(9)); on.pointerup(e(9)); assert.equal(n, 2, '滑出去才放開、被系統取消：不換');
    assert(PF.ask && PF.want, '還沒選過：先試用新版'); PF.want = false; chg(); assert.equal(PF.want, false, '改別的設定不會動到試用中按的'); VS.values.feel = true; chg(); assert(PF.want && !PF.ask); VS.values.feel = false; chg(); assert(!PF.want && !PF.ask, '設定裡換馬上換');
    pass('手感鈕：一手推著搖桿也按得到，按一次只換一次；設定裡換新舊也有效');
  }

  { // 12-26 第一場試用：打滿一分鐘才記，回大廳問；選過就不再記、鈕收起來
    const st = {}, w = newOn(), { E } = w; E.localStorage = { setItem: (k, v) => { st[k] = v; } }; E.PF.tt = 0; E.PF.ask = true;
    for (let i = 0; i < 59; i++) E.pfTry(1); assert(!st['vb.feelTried']); E.walk.paused = true; E.pfTry(5); E.walk.paused = false; E.TP.manual = false; E.pfTry(5); assert(!st['vb.feelTried'], '暫停、第一人稱不算'); E.TP.manual = true; E.pfTry(1); assert.equal(st['vb.feelTried'], '1');
    E.PF.ask = false; assert(!E.pfShow(), '選過了：右上角的鈕收起來'); assert(E.pfCam());
    pass('試用：第一場自動用新版、打滿一分鐘才會問、選過鈕就收起來');
  }

  { // 按鈕
    const w = newOn(), { E } = w; E.TP.manual = null; E.VBSettings.values.third = false;   // 手機開賽＝第一人稱
    assert(E.pfShow(), '第一人稱也看得到按鈕'); assert.equal(E.pfLabel(), '手感 舊'); assert(!E.pfCam());
    assert.equal(E.pfTap(), true); assert.equal(E.TP.manual, true); assert(E.pfCam()); assert.equal(E.pfLabel(), '手感 新');
    E.pfTap(); assert.equal(E.TP.manual, true, '第三人稱按＝只換手感'); assert.equal(E.pfLabel(), '手感 舊'); E.pfStep(1 / 60); assert(!E.pfCam()); E.pfTap(); E.pfStep(1 / 60); assert(E.pfCam());
    E.TP.manual = false; assert.equal(E.pfLabel(), '手感 舊', '按「視角」回第一人稱：沒在用，字要是舊'); assert(!E.pfCam()); assert(E.pfShow());
    E.TP.manual = true; for (const k of ['paused']) { E.walk[k] = true; assert.equal(E.pfLabel(), '手感 新', '暫停時字不跳'); E.walk[k] = false; } E.RP.on = true; assert.equal(E.pfLabel(), '手感 新', '重播時字不跳'); E.RP.on = false;
    E.ROOM_VIEW.rule = 'first'; assert(!E.pfShow(), '房主規定第一人稱：收起來'); assert(!E.pfCam()); E.ROOM_VIEW.rule = 'third'; E.TP.manual = false; assert(E.pfShow() && E.pfCam()); E.pfTap(); assert.equal(E.PF.want, false, '規定第三人稱：照樣換新舊'); E.ROOM_VIEW.rule = 'free'; E.TP.manual = true;
    for (const [m, f, g] of [['觀戰', (e) => { e.vmTeamOf = () => -1; }], ['不在比賽', (e) => { e.VM.on = false; }], ['大廳', (e) => { e.LOBBY_MODE = true; }], ['教學', (e) => { e.TUT_COACH.id = 'recv'; }], ['練習', (e) => { e.TUT_COACH.drill = {}; }]]) { const q = newOn().E; assert(q.pfShow() && q.pfCam()); f(q); assert(!q.pfShow() && !q.pfCam(), m + '：沒有按鈕、不能開著'); }
    { const q = world(files).E; assert(!q.pfShow(), '不是測試站：沒有按鈕'); }
    pass('按鈕：第一人稱也看得到、按了換第三人稱＋新手感；字跟真的在用的一樣；規定第一人稱、觀戰、練習、大廳都收起來');
  }

  { // 方向不動：推著搖桿 600 格、球繞著人飛
    for (const rot of [0, 37, 90]) for (const sg of [1, -1]) {
      const { E, T } = newOn(); E.VM.c.rot = rot; E.VM.sg = sg; const [x, z] = E.toWorldOf(E.VM.c, sg * 6, 1); E.walk.x = x; E.walk.z = z; E.pfStep(1 / 60);
      const [ax] = E.toLocalOf(E.VM.c, -Math.sin(E.PF.yaw), -Math.cos(E.PF.yaw)); near(ax, -sg, 1e-9, '畫面朝網子'); E.walk.joy = { x: 0, y: -1 };
      const b = ballAt(E, [0, 0, 0], [3, 1, 2]), y0 = E.PF.yaw, f = new THREE.Vector3();
      for (let i = 0; i < 600; i++) { T.t += 16; b.m.position.set(x + Math.sin(i / 20) * 6, 3 + 2 * Math.sin(i / 9), z + Math.cos(i / 15) * 4); E.pfStep(1 / 60); E.pfBody(1 / 60); E.pfPlace(1 / 60, id, id); E.camera.updateMatrixWorld(true); E.camera.getWorldDirection(f);
        assert.equal(E.PF.yaw, y0); assert(Math.abs(E.okAng(Math.atan2(-f.x, -f.z) - y0)) < 1e-6); if (i > 120) assert(Math.abs(E.okAng(E.walk.yaw - E.PF.net)) < 1.4, '身體不會背對網子'); }
    }
    { const { E, T } = newOn(), go = (k, j) => { E.walk.joy = j; for (let i = 0; i < k; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); E.pfBody(1 / 60); E.pfPlace(1 / 60, id, id); } };   // 視角不會自己轉：拖到哪就停在哪（手指還按著、放開、推著、站著都一樣）
      ballAt(E, [2, 3, 5]); go(1, { x: 0, y: 0 }); E.pfLook(0.8); const y = E.PF.yaw - 0.8; for (const [look, joy] of [[{ id: 1 }, { x: 0, y: 0 }], [null, { x: 0, y: 0 }], [null, { x: 0, y: -1 }]]) for (const ph of ['rally', 'dead', 'serve']) { E.walk.look = look; E.VM.phase = ph; go(400, joy); assert.equal(E.PF.off, -0.8, '不自己轉'); assert.equal(E.PF.yaw, y); } }
    pass('方向：推著搖桿 600 格、球繞著人飛，搖桿和畫面的方向完全不動；球場轉 0／37／90 度、兩邊都朝網子；拖過以後停在那裡，不會自己轉回');
  }

  { // 起步、煞車：真的 updateWalk
    for (const fps of [60, 30, 20]) {
      const go = (steps) => { const w = newOn(), { E, T } = w, dt = 1 / fps, r = []; E.VM.phase = 'rally'; E.VM.sg = 1; E.walk.x = 8; E.walk.z = 0; E.updateWalk(dt);
        for (const [t, x, y, run, recv] of steps) { E.walk.joy = { x, y }; E.walk.joyRun = run; if (recv) E.walk.recv = { hold: true }; for (let i = 0; i * dt < t - 1e-9; i++) { const x0 = E.walk.x, z0 = E.walk.z; T.t += dt * 1000; E.updateWalk(dt); r.push({ t: (i + 1) * dt, v: [(E.walk.x - x0) / dt, (E.walk.z - z0) / dt], vel: [...E.walk.vel], step: r.step }); } r.push(null); }
        return r; };
      const seg = (r, k) => { const o = [[]]; for (const q of r) q ? o.at(-1).push(q) : o.push([]); return o[k]; }, sp = (q) => Math.hypot(...q.v);
      const r = go([[1, 0, -1, false], [1, 0, 0, false], [0.6, 0, -1, true]]), a = seg(r, 0), b = seg(r, 1);
      assert(sp(a[0]) >= 1 - 1e-9, `${fps} 格：第一格就動（${sp(a[0])}）`); const t1 = a.find((q) => sp(q) >= 2.6 - 1e-6).t, t2 = b.find((q) => sp(q) < 1e-6).t - 1 / fps; assert(t1 <= 0.11, `${fps} 格：起步 ${t1}`); assert(t2 <= 0.11, `${fps} 格：停 ${t2}`);
      for (const q of a) { assert(sp(q) <= 2.6 + 1e-9, '不超過'); near(Math.hypot(...q.vel), 2.6, 1e-9, 'walk.vel 照搖桿（跳多高、助跑照舊）'); } for (const q of b) assert.deepEqual(q.vel.map((v) => v + 0), [0, 0]);
      const p = seg(go([[1, 0, -1, false], [1, 0, 0, false, true]]), 1), t3 = p.find((q) => sp(q) < 1e-6).t - 1 / fps; assert(t3 <= Math.max(0.05, 1 / fps) + 1e-9, '接球時停更快：' + t3);
      const rv = seg(go([[1, 0, -1, false], [1, 0, 1, false]]), 1), back = rv.find((q) => q.v[0] > 1).t; assert(back <= 0.17, '回頭：' + back);
    }
    { // 頂著網子（這裡是 x=0.3 的牆）再回頭：不黏
      const { E, T } = newOn(); E.walk.x = 1; E.walk.z = 0; const go = (k, y) => { E.walk.joy = { x: 0, y }; for (let i = 0; i < k; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } }; go(90, -1); near(E.walk.x, 0.3, 1e-9, '頂到牆'); go(1, 1); assert(E.walk.x > 0.31, '下一格就離開：' + E.walk.x); }
    { // 斜斜頂著網子：沿著網子滑跟舊手感一樣快（攔網、舉球要跟著對面攻擊手移動）；頂著時聊天打開再關掉不會衝
      const slide = (nu, fps, deg, run, dt = 1 / fps) => { const w = nu ? newOn() : world(files), { E, T } = w, a = deg / 180 * Math.PI; E.VBSettings.values.cameraAssist = false; E.walk.x = 0.3; E.walk.z = -6; if (!nu) E.walk.yaw = E.okNetYaw(E.okCourt()); E.walk.joy = { x: -Math.cos(a), y: -Math.sin(a) }; E.walk.joyRun = run; let z0 = 0; const N = Math.round(1.1 * fps); for (let i = 0; i < N; i++) { if (i === N - Math.round(0.3 * fps)) z0 = E.walk.z; T.t += dt * 1000; E.updateWalk(dt); } near(E.walk.x, 0.3, 1e-9, '貼著網子'); return Math.abs(E.walk.z - z0) / (Math.round(0.3 * fps) * dt); };
      for (const fps of [60, 30, 20]) for (const run of [false, true]) for (const deg of [20, 40, 45, 50, 60, 70, 80, 85]) { const o = slide(false, fps, deg, run), v = slide(true, fps, deg, run); assert(o > 0.2); assert(Math.abs(v - o) < o * 0.05 + 0.02, `${fps} 格、${deg} 度、${run ? '衝' : '走'}：沿網子 ${v.toFixed(2)}，舊 ${o.toFixed(2)}`); }
      const { E, T } = newOn(); E.walk.x = 0.3; E.walk.joyRun = true; const st = (j) => { E.walk.joy = j; const z = E.walk.z, x = E.walk.x; T.t += 1000 / 60; E.updateWalk(1 / 60); return Math.hypot(E.walk.x - x, E.walk.z - z) * 60; }; for (let i = 0; i < 40; i++) st({ x: -0.7, y: -0.7 }); E.RoomChat.isOpen = true; for (let i = 0; i < 5; i++) near(st({ x: -0.7, y: -0.7 }), 0, 1e-9, '聊天時不動'); E.RoomChat.isOpen = false; assert(st({ x: 0, y: 0 }) < 0.6, '關掉聊天不會自己衝'); }
    { // 道具模式的冰：滑法跟舊手感完全一樣（站在冰上起步、走進去再回頭）；放開搖桿滑進去接著真的速度
      const ice = (nu, r = 1.8) => { const w = nu ? newOn() : world(files); delete w.raw.funWalkVel; const { E } = w; Object.assign(E, { FUN: { mode: 'items' }, itOn: () => true, IT2: { ice: new Map([['a', { x: 8, z: 0, k: r / 1.8 }]]), iceV: null } }); E.VBSettings.values.cameraAssist = false; E.walk.x = 8; E.walk.z = 0; if (!nu) E.walk.yaw = E.okNetYaw(E.okCourt()); return w; };
      const run = (w, s) => { const { E, T } = w, out = []; for (const [k, y, run] of s) { E.walk.joy = { x: 0, y }; E.walk.joyRun = run; for (let i = 0; i < k; i++) { const x = E.walk.x; T.t += 1000 / 60; E.updateWalk(1 / 60); out.push([(E.walk.x - x) * 60, E.walk.x]); } } return out; };
      for (const s of [[[90, -1, false]], [[90, -1, true]], [[40, -1, true], [50, 1, true]]]) { const a = run(ice(false, 6), s), b = run(ice(true, 6), s); for (let i = 0; i < a.length; i++) near(b[i][1], a[i][1], 1e-9, `冰上第 ${i} 格位置`); }
      const w = ice(true), { E } = w; E.walk.x = 12; let q = []; const step = (y) => q.push(...run(w, [[1, y, true]])); while (E.walk.x > 9.95) step(-1); const n0 = q.length; while (E.walk.x > 9.81) step(0); for (let i = 0; i < 5; i++) step(0); let jump = 0; for (let i = n0; i < q.length; i++) jump = Math.max(jump, Math.abs(q[i][0] - q[i - 1][0])); assert(E.IT2.iceV && q.at(-1)[0] < -2, '滑進去還在滑：' + q.at(-1)[0]); assert(jump < 0.6, '踏上冰不會突然停：' + jump);
      while (E.IT2.iceV) step(-1); jump = 0; for (let i = 0; i < 10; i++) { step(-1); jump = Math.max(jump, Math.abs(q.at(-1)[0] - q.at(-2)[0])); } assert(jump < 0.6, '滑出來接得上：' + jump); }
    { // 落地、撲救起來不往前衝
      const { E, T } = newOn(); E.walk.x = 9; const st = () => { const x = E.walk.x, z = E.walk.z; T.t += 1000 / 60; E.updateWalk(1 / 60); return Math.hypot(E.walk.x - x, E.walk.z - z) * 60; };
      E.walk.joy = { x: 0, y: -1 }; E.walk.joyRun = true; for (let i = 0; i < 40; i++) st(); E.vbJump('attack'); for (let i = 0; i < 8; i++) st(); assert(E.walk.air); const va = Math.hypot(E.walk.air.vx, E.walk.air.vz); E.walk.joy = { x: 0, y: 0 }; while (E.walk.air) st(); for (let i = 0; i < 10; i++) assert(st() <= va + 0.05, '落地不衝');
      E.walk.dive = { t: 0, vx: -4, vz: 0 }; E.walk.diveFish = false; while (E.walk.dive || E.walk.down > 0) st(); for (let i = 0; i < 10; i++) assert(st() < 0.05, '起來不衝'); }
    { // 放開搖桿：自動跑去舉、接還是會跑（輔助拿到的是搖桿原本的速度）
      const { E } = newOn(); let got = null; E.vbManualSetMove = (x, z) => { got = [x, z]; return [1.5, 0]; }; E.PF.v = [2.6, 0]; E.updateWalk(1 / 60); E.PF.v = [2, 0]; const x0 = E.walk.x; E.updateWalk(1 / 60); assert.deepEqual(got.map((v) => v + 0), [0, 0]); assert(E.walk.x > x0 + 1.5 / 60 - 1e-9, '輔助的速度另外加'); }
    pass('起步、煞車：60／30／20 格第一格就 1 m/s、0.11 秒內到走路速度、0.11 秒內停、不超速；walk.vel 照舊；頂牆回頭不黏、斜著頂網子照樣滑得快、冰上跟以前一樣、落地和撲救起來不衝、自動跑位照舊');
  }

  { // 同一個姿勢打出去一樣
    const shot = (w, k) => { const { E, log } = w, R = seedOf(77 + k), W = E.walk; log.length = 0; W.x = 1.2 + R() * 5; W.z = R() * 6 - 3; W.yaw = Math.PI / 2 + R() * 1.6 - 0.8; W.pitch = R() * 1.2 - 0.7; W.vel = [R() * 4 - 2, R() * 4 - 2]; W.recvTilt = R() - 0.5; W.contactUntil = 0; W.recv = null; W.air = k % 2 ? { y: 0.6, vx: 0, vz: 0, t: 0.4, hs: 3 } : null; E.camera.position.set(W.x, 1.62 + (W.air ? 0.6 : 0), W.z); E.balls.length = 0;
      const H = E.vbHand(), b = ballAt(E, [H.x + R() * 0.3, H.y + R() * 0.3, H.z], [R() * 6, -4, R() * 4]); const rs = seedOf(500 + k), mr = Math.random; Math.random = rs; E.rkGauss = () => rs() - 0.5; E.gameRandom = rs;
      try { E.vbHitAttack(b, 0.2 + R() * 0.3, k % 5 === 0, k % 2 ? 0.8 : null); const [fx, fz] = E.vbFwd(); const c = ballAt(E, [W.x + fx * 0.5, 0.95, W.z + fz * 0.5], [R() * 14, -5, R() * 6]); E.vbDoReceive({ b: c, dx: fx * 0.5, dz: fz * 0.5, pcx: W.x + fx * 0.5, pcz: W.z + fz * 0.5 }, k % 3 === 0, 20 + R() * 20); } finally { Math.random = mr; }
      const S = E.vbManualSetShot(k % 4 === 0, R() * 0.7), A = E.vbManualSetAssist(E.vbManualSetHand(), S); return { log: [...log], S, A: JSON.stringify(A) }; };
    let launches = 0; for (let k = 0; k < 80; k++) { const a = shot(world(plain), k), w = newOn(); w.E.pfStep(1 / 60); const b = shot(w, k); assert(w.E.pfCam()); assert.deepEqual(b, a, '第 ' + k + ' 球'); launches += a.log.filter((q) => q[0] === 'launch').length; assert(a.log.every((q) => q.every((v) => typeof v !== 'number' || Number.isFinite(v)))); }
    assert.equal(launches, 160); pass('同一球：站的位置、方向、高低一樣時，扣、吊、接、撲、舉打出去的球新舊完全一樣（各 80 球）');
  }

  { // 12-27 使用者「手機在各項練習模式下沒有套用新的第三人稱」：同一球、同樣的動作，練習的鏡頭和身體跟比賽每個數字一樣；自己練球、走位課、示範照各自的規則
    const mk = (kind, sg = 1) => { const w = newOn(), { E } = w; E.VM.sg = sg; E.collide = (x, z) => [sg * Math.max(0.3, Math.min(14, x * sg)), Math.max(-8, Math.min(8, z))]; if (kind !== '比賽') { E.VM.on = false; E.VM.phase = 'idle'; E.VM.c = null; E.VM.ball = null; const c = { id: 'c', x: 0, z: 0, rot: 0 }; if (kind === '自己練') { E.practiceRoom = true; } else Object.assign(E.TUT_COACH, { id: kind === '課' ? 'atk' : 'drill', court: c, sg, drill: kind === '課' ? null : { mode: 'atk' }, ball: null }); } return w; };
    const go = (kind, act, sg) => { const { E, T } = mk(kind, sg), b = ballAt(E, [5 * sg, 3, -1], [-1 * sg, 5, 0.5]), out = []; if (kind !== '比賽') { E.VM.ball = null; if (kind !== '自己練') E.TUT_COACH.ball = b; } Object.assign(E.walk, { x: 2.5 * sg, z: 0, yaw: sg * Math.PI / 2 });
      for (let i = 0; i < 100; i++) { T.t += 1000 / 60; b.v.y -= 9.8 * 0.8 / 60; b.m.position.addScaledVector(b.v, 0.8 / 60); if (i === 30) act(E, T, b); if (i > 30 && E.walk.air) E.walk.air.y = Math.max(0, 0.8 - ((i - 48) / 20) ** 2 * 0.8); E.updateWalk(1 / 60); E.pfPlace(1 / 60, id, id); const c = E.camera; out.push([c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.w, c.fov, E.walk.yaw, E.walk.pitch, E.walk.x, E.walk.z]); assert(out.at(-1).every(Number.isFinite), kind); }
      return out; };
    const acts = { 跑: (E) => { E.walk.joy = { x: 0.7, y: -0.5 }; }, 接: (E, T, b) => { E.walk.recv = { hold: true, t0: T.t }; E.VB.target = { b, x: 4, z: 0, t: 1, d: 2 }; }, 攔: (E) => { E.walk.air = { block: true, y: 0, vx: 0, vz: 0, vy: 0 }; }, 等著打: (E, T, b) => { b.lk = 'set'; E.VB.setSpot = { x: 2 * Math.sign(E.walk.x), z: 1, y: 3, until: T.t + 1500, b }; }, 舉: (E) => { E.walk.setAim = { shot: false }; } };
    for (const [m, act] of Object.entries(acts)) for (const sg of [1, -1]) { const ref = go('比賽', act, sg); for (const kind of ['專項', '課', '自己練']) { const r = go(kind, act, sg); r.forEach((v, i) => v.forEach((q, j) => near(q, ref[i][j], 1e-9, `${kind}／${m}／第 ${i} 格第 ${j} 個`))); } }
    { const { E } = mk('專項'); E.TP.manual = null; assert(E.tpActive() && E.pfCam(), '練習也先給第三人稱'); E.TUT_COACH.demoS = {}; assert(!E.tpActive(), '看示範：第一人稱'); E.TUT_COACH.demoS = null; E.TP.manual = false; assert(!E.tpActive(), '自己按「視角」換第一人稱照玩家的'); E.TP.manual = null; E.PF.on = false; assert(E.tpActive() && !E.pfCam(), '電腦、選舊手感：練習也先給第三人稱（12-29）'); E.VBSettings.values.third = false; assert(!E.tpActive(), '設定關掉「預設第三人稱」就是第一人稱'); E.VBSettings.values.third = true; }
    { const { E } = mk('專項'); assert(E.pfCam() && E.pfShow()); E.TUT_COACH.demoS = {}; assert(!E.pfCam(), '教練示範：人站在旁邊看，照舊鏡頭'); }
    { const { E, T } = mk('自己練'); E.pfStep(1 / 60); for (let i = 0; i < 60; i++) E.pfLook(0.1); near(Math.abs(E.okAng(E.PF.off + 6)), 0, 1e-9, '自己練：可以轉一整圈'); E.pfLook(-6); const y = E.PF.yaw; assert(E.pfCam()); E.walk.x = -5; E.PF.px = -5; T.t += 16; E.pfStep(1 / 60); near(E.okAng(E.PF.yaw - y), E.okAng(E.PF.net + E.PF.off - y), 1e-9, ''); near(E.okAng(E.PF.yaw - E.PF.net - Math.PI), E.okAng(E.PF.off - Math.PI), 1e-9, ''); assert(Math.abs(E.okAng(E.PF.yaw - y)) < 1e-6, '繞到對面：畫面不轉');
      E.vbCourt = () => null; assert(!E.pfCam(), '走出球場：照舊鏡頭'); E.pfStep(1 / 60); near(E.okAng(E.walk.yaw - y), 0, 1e-6, '走出球場：看同一邊'); }
    { const { E } = mk('課'); E.pfStep(1 / 60); for (let i = 0; i < 60; i++) E.pfLook(0.1); assert(Math.abs(E.PF.off) <= 1.2, '一般課：跟比賽一樣最多轉 1.2'); E.TUT_COACH.id = 'move'; for (let i = 0; i < 60; i++) E.pfLook(0.1); assert(Math.abs(E.PF.off) <= Math.PI && E.PF.off !== -1.2, '走位課要轉一圈 360 度'); }
    // 複查抓到的：背對網子撿球、開關設定、連線等候室、陪練對碰
    { const { E, T } = mk('自己練'), st = (n) => { for (let i = 0; i < n; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } }; st(1); for (let i = 0; i < 30; i++) E.pfLook(0.1); st(1); const y = E.PF.yaw; E.walk.paused = true; st(20); E.walk.paused = false; st(2); near(E.okAng(E.PF.yaw - y), 0, 1e-6, '開設定再關：看同一邊');
      E.walk.hold = {}; E.walk.yaw = E.PF.net; st(60); assert(Math.abs(E.okAng(E.PF.yaw - E.PF.net)) < 1.05, '背對網子撿球再轉身：畫面跟過來'); }
    { const { E } = mk('自己練'); E.NET.on = true; E.practiceRoom = false; E.pfStep(1 / 60); assert(!E.PF.fp, '連線等候室：開賽照樣面向網子'); }
    { const { E, T } = mk('自己練'); E.VB.npc = {}; E.vbPep = () => ({}); E.pfStep(1 / 60); for (let i = 0; i < 20; i++) E.pfLook(0.1); E.walk.jumpPrep = { t: 0, kind: 'attack' }; for (let i = 0; i < 7; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); E.walk.jumpPrep.t += 1 / 60; } near(E.okAng(E.walk.yaw - E.PF.yaw), 0, 0.05, '陪練對碰：扣球朝畫面，不會被轉去網子'); }
    pass('練習也用新的第三人稱：專項、課程、自己練，鏡頭和身體跟比賽一模一樣；示範、走出球場照舊');
  }
  { // 12-27 使用者「而且視角會偏掉要對好 不然會很難看有沒有攔好」：看著旁邊、往旁邊飄著跳起來攔，畫面都要轉正，手在正中間
    for (const off of [-1.1, -0.4, 0.4, 1.1]) for (const vz of [-2, 0, 2]) { const { E, T } = newOn(), b = ballAt(E, [-1, 3.3, 0]); Object.assign(E.walk, { x: 0.8, z: 0 }); E.pfStep(1 / 60); E.PF.off = -off; for (let i = 0; i < 30; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); E.pfPlace(1 / 60, id, id); }
      E.walk.jumpPrep = { t: 0, kind: 'block' }; for (let i = 0; i < 34; i++) { T.t += 1000 / 60; if (i === 6) { E.walk.jumpPrep = null; E.walk.air = { block: true, y: 0, vx: 0, vz, vy: 0 }; } if (E.walk.air) { E.walk.air.y = 0.75 * Math.sin(Math.min(1, (i - 5) / 38) * Math.PI); E.walk.z += vz / 60; } b.m.position.z = E.walk.z; E.pfStep(1 / 60); E.pfBody(1 / 60); E.pfPlace(1 / 60, id, id); }
      const cam = E.camera; cam.aspect = 2.16; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); const f = new THREE.Vector3(); cam.getWorldDirection(f); assert(Math.abs(E.okAng(Math.atan2(-f.x, -f.z) - E.PF.net)) < 0.03, `攔網：畫面正對網子（原本看旁邊 ${off}）`); near(E.okAng(E.walk.yaw - E.PF.net), 0, 0.05, '身體也正對網子');
      const v = new THREE.Vector3(E.walk.x, 2.3 + E.walk.air.y, E.walk.z).project(cam); assert(Math.abs(v.x) < 0.08, `手在畫面正中間（飄 ${vz}）：${v.x.toFixed(3)}`); }
    pass('攔網時畫面轉正對網子、雙手在正中間');
  }
  { // 12-27 使用者「手機版攔網的時候就要鎖著陀螺儀 跟電腦攔網起跳後就不能轉視角是一樣的概念」：真的跑收陀螺儀那一段，攔網從按下到落地都不動，落地就恢復；扣球、舉球照舊能轉
    const src = files['17-touch.js'].replaceAll('\r\n', '\n'), blk = src.match(/\nconst spkGyro = [^\n]*\n/)[0] + src.match(/  const spkNow = [^\n]*\n/)[0] + src.match(/  const spkShut = [^\n]*\n/)[0] + src.match(/  const gyroWant = [^\n]*\n/)[0] + src.match(/  const gyroBlk = [^\n]*\n/)[0], fi = src.indexOf('  const gyroFree = () =>'), free = src.slice(fi, src.indexOf(';\n', fi) + 2), k = src.indexOf("  addEventListener('devicemotion', "), body = src.slice(k + "  addEventListener('devicemotion', ".length, src.indexOf('\n  });', k) + 4);
    const { E, run, T } = newOn(); E.document = { body: { classList: { contains: () => false } }, querySelector: () => null }; E.screen = { orientation: { angle: 90 } }; Object.assign(E.GYRO, { ok: 0, on: false, t: 0, sy: 0, sp: 0, bx: 0, by: 0, still: 0, tap: -1e9 }); E.VBSettings.values.gyroSens = 1; E.okAiming = () => false;
    const on = run(`${blk}${free}return ${body};`); E.pfStep(1 / 60);
    const turn = (s, gy = false) => { Object.assign(E.walk, { recv: null, air: null, swing: null, dive: null, setAim: null, jumpPrep: null, hold: null, yaw: 1.5, pitch: 0 }, s); E.PF.off = E.PF.tilt = E.PF.gy = 0; E.GYRO.on = gy; for (let i = 0; i < 20; i++) { T.t += 1000 / 60; on({ rotationRate: { alpha: 60, beta: 40, gamma: 1 } }); } E.GYRO.on = false; return Math.abs(E.PF.off) + Math.abs(E.PF.tilt) + Math.abs(E.walk.yaw - 1.5) + Math.abs(E.walk.pitch); };
    for (const s of [{ air: { block: true } }, { jumpPrep: { t: 0, kind: 'block' } }]) for (const gy of [false, true]) assert.equal(turn(s, gy), 0, '攔網中轉手機不能動畫面');
    assert(turn({}) > 0.2, '落地就恢復'); assert(turn({ air: {} }) > 0.2, '扣球空中照舊能轉'); assert(turn({ setAim: { shot: false } }) > 0.2, '舉球照舊能轉');
    const rp = files['09-replay.js'], d = rp.indexOf("if (e.pointerType === 'touch' && walk.air && walk.air.block) { walk.blkAim"); assert(d > 0 && d < rp.indexOf('pfLook(dx * sens)') && d < rp.indexOf('walk.lookT = performance.now(); walk.yaw -= dx * sens'), '攔網中右半邊拖＝移動雙手，不轉畫面');
    // 「攔網跟打攻擊視角聚焦縮小個5%」：畫面上的大小＝1／tan(視野一半)，比 12-27 早上那版（50、44 度）小 5%
    const big = (a, b) => Math.tan(b * Math.PI / 360) / Math.tan(a * Math.PI / 360); const kb = big(E.PF_C.bFov, 52.3), ks = big(E.PF_C.sFov, 46.1); assert(ks > 0.86 && ks < 0.9, '同一天再改：扣球 51.5% → 45%'); assert(kb / ks > 0.86 && kb / ks < 0.89, '12-29 攔網拉遠兩次、每次一點點：各小 6.5%'); assert(E.PF_C.bBack >= 1.5 && E.PF_C.bBack <= 1.7, '12-29 第三次「攔網再遠一點」：鏡頭往後退');
    pass('攔網時鎖住陀螺儀、落地恢復；攔網和扣球的鏡頭小 5%');
  }

  { // 陀螺儀（12-26 使用者「新版把陀螺儀拿掉後就不太靈活」「拿掉之後我就不能打定的角度了」）：新手感跟舊的一樣整段都有
    const src = files['17-touch.js'], i = src.indexOf('  const gyroFree = () =>'), body = src.slice(i, src.indexOf(';\n', i) + 1);
    const { E, run, T } = newOn(); E.document = { body: { classList: { contains: () => false } }, querySelector: () => null }; const free = run('const gyroWant = () => VBSettings.values.gyroLook !== false;' + body.replace('const gyroFree =', 'return')); E.pfStep(1 / 60);
    for (const [m, s, aim] of [['跑', {}, false], ['接', { recv: { hold: true } }, false], ['攔', { air: { block: true } }, false], ['攔網前搖', { jumpPrep: { t: 0, kind: 'block' } }, false], ['撲', { dive: {} }, false], ['扣球前搖', { jumpPrep: { t: 0, kind: 'attack' } }, true], ['空中', { air: {} }, true], ['扣球放開以後', { air: {}, swing: { t: 0 } }, true], ['拿球', { hold: {} }, true], ['舉球瞄準', { setAim: { shot: false } }, true], ['舉出去以後', { setAim: { shot: true } }, false]]) {
      Object.assign(E.walk, { recv: null, air: null, swing: null, dive: null, setAim: null, jumpPrep: null, hold: null, yaw: 1.5, pitch: 0 }, s); E.PF.off = E.PF.tilt = E.PF.gy = 0; assert.equal(free(), true, m); assert.equal(E.pfAiming(), aim, m); E.pfGyro(0.3, 0.1, true);
      const g = m === '舉球瞄準' ? E.PF_C.setG : 1; near(aim ? E.walk.yaw - 1.5 : E.PF.off, 0.3 * g, 1e-9, m + '：往左轉'); near(aim ? E.walk.pitch : E.PF.tilt, 0.1 * g, 1e-9, m + '：往上'); near(aim ? E.PF.off : E.walk.yaw - 1.5, 0, 1e-9, m + '：另一個不動'); }
    // 畫面真的跟著轉；手抖不算在看旁邊；下一分發球前慢慢擺正，手指拖的留著
    { const { E, T } = newOn(), f = new THREE.Vector3(), go = (k) => { for (let i = 0; i < k; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); E.pfPlace(1 / 60, id, id); } E.camera.updateMatrixWorld(true); E.camera.getWorldDirection(f); return [E.okAng(Math.atan2(-f.x, -f.z) - E.PF.net), Math.asin(f.y)]; };
      E.VM.phase = 'rally'; const a = go(60); E.pfGyro(0.4, 0.2, true); const b = go(2); near(b[0] - a[0], 0.4, 1e-6, '畫面轉一樣多'); assert(b[1] - a[1] > 0.1, '抬頭看得到'); E.pfLook(0.3); const t0 = E.PF.offT; T.t += 50; E.pfGyro(0.001, 0, false); assert.equal(E.PF.offT, t0); E.VM.phase = 'serve'; go(240); near(E.PF.off, -0.3, 1e-3, '發球前擺正，只留手指拖的'); }
    // 起跳前先轉好 → 扣出去就是那個方向；空中、放開以後再轉也算；斜到 55 度也行
    const out = []; for (const sg of [1, -1]) for (const pre of [0, 25, -25, 55]) for (const air of [0, 15]) {
      const { E, T, log } = newOn(), W = E.walk; E.VM.sg = sg; const [x, z] = E.toWorldOf(E.VM.c, sg * 2, -sg * 0.5); W.x = x; W.z = z; E.collide = (a, c) => [a, c]; const b = ballAt(E, [x, 5, z], [0, 0, 0]); E.VB.setSpot = { x, z, until: T.t + 1e4, b }; E.updateWalk(1 / 60);
      E.pfGyro(pre / D2, 0, true); for (let i = 0; i < 60; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } near(E.okAng(W.yaw - E.PF.net) * D2, pre, 1, '助跑時身體已經轉過去'); assert(E.vbSpikeAimCalc(), '還在地上就看得到落點圈');
      W.chargeArm = 'jump'; W.chargeArmGround = true; E.vbJump('attack'); while (!W.air) { T.t += 1000 / 60; E.updateWalk(1 / 60); } for (let i = 0; i < 6; i++) { E.pfGyro(air / 6 / D2, -0.02, true); T.t += 1000 / 60; E.updateWalk(1 / 60); }
      E.rkGauss = () => 0; const H = E.vbHand(); b.m.position.copy(H); const A = E.vbSpikeAimCalc(); log.length = 0; E.vbHitAttack(b, 0.1, false, 0.8); const L = log.find((q) => q[0] === 'launch'), dir = E.okAng(Math.atan2(-L[5], -L[7]) - E.PF.net) * D2; near(dir, pre + air, 1.5, `先轉 ${pre} 度、空中再 ${air} 度，扣出去的方向`); if (A) assert(Math.abs(E.okAng(Math.atan2(-(A.tx - H.x), -(A.tz - H.z)) - E.PF.net) * D2 - dir) < 0.5, '落點圈跟真的一樣'); if (sg > 0) out.push(dir.toFixed(0)); }
    // 按住「扣」用手指拖也能瞄；10 點以內當手抖；滑到別顆鍵上不換鍵（verify-touch-hold 用真的觸控查）；沒開新手感照舊
    { const a = src.indexOf('      move(p, dx, dy, e) {'), k = src.indexOf('\n      },', a), mv = E; const move = run(src.match(/\nconst spkGyro = [^\n]*\n/)[0] + src.match(/\nconst spkPull = [^\n]*\n/)[0] + 'const gyroWant = () => VBSettings.values.gyroLook !== false; return function ' + src.slice(a, k).trim() + '\n}'); Object.assign(mv.walk, { air: {}, hold: null, setAim: null, yaw: 1, pitch: -0.1 }); const p = { pf: true, gyro: false, x: 0, y: 0, sx: 0, sy: 0 }, at = (x, y) => move(p, x, y, { clientX: x, clientY: y });
      at(8, 5); assert.equal(mv.walk.yaw, 1); at(15, 0); at(60, 0); near(mv.walk.yaw, 1 - 0.9, 1e-9, '往右拖＝往右'); at(0, 60); near(mv.walk.yaw, 1, 1e-9, '滑回來就回正'); near(mv.walk.pitch, -0.1 - 0.54, 1e-9, '往下拖＝往下扣'); { const G = { pf: true, gyro: true, sx: 0, sy: 0 }, far = { clientX: 90, clientY: 90 }; mv.walk.yaw = 1; mv.walk.pitch = -0.1; move(G, 90, 90, far); move(G, 150, 90, { clientX: 150, clientY: 90 }); assert.equal(mv.walk.yaw, 1, '有陀螺儀：拉按鈕不影響方向'); assert.equal(mv.walk.pitch, -0.1); mv.VBSettings.values.gyroLook = false; move(G, 90, 90, far); move(G, 150, 90, { clientX: 150, clientY: 90 }); assert(mv.walk.yaw < 1, '設定關掉陀螺儀：用拉的'); mv.VBSettings.values.gyroLook = true; } mv.walk.yaw = 1; move({ pf: false, gyro: true }, 90, 90, { clientX: 90, clientY: 90 }); assert.equal(mv.walk.yaw, 1);
      assert(!/slideTo|elementFromPoint/.test(src), '一根手指只算按下去的那顆鍵'); }
    pass('陀螺儀：跑、接、攔、撲時轉畫面，扣、舉、拿球時瞄準；起跳前轉好的角度帶進扣球（扣出去 ' + out.join('、') + ' 度）；扣球只用陀螺儀，沒有的才用手指拉；發球前擺正');
  }

  { // 接球（12-26 使用者「接球好像沒什麼幫助」）：推著搖桿按「接」也會幫你跑到剛好的位置
    const go = (nu, deg, far, turn = null, runJ = false) => { const w = nu ? newOn() : world(files), { E, T } = w, W = E.walk; delete w.raw.vbAssist; E.collide = (a, c) => [a, c]; E.VBSettings.values.cameraAssist = false; E.VB.assistM = 5; E.VB.ts = 1; W.x = 6; W.z = 0; W.yaw = E.okNetYaw(E.okCourt());
      const a0 = 2.2, tx = 6 + far * Math.cos(a0), tz = far * Math.sin(a0), tt = 1.5, h = 0.8, b = ballAt(E, [tx, h, tz], [0, 4.9 * tt, 0], { lk: 'spike' });
      const stick = (a) => { const y = nu ? E.PF.yaw : W.yaw, vx = Math.cos(a), vz = Math.sin(a); W.joy = { x: vx * Math.cos(y) - vz * Math.sin(y), y: vx * Math.sin(y) + vz * Math.cos(y) }; };
      W.recv = { hold: true, t0: T.t }; E.updateWalk(0); W.joyRun = runJ; let path = [], t = 0, own = false;
      for (; t < tt - 0.02; t += 1 / 60) { stick((turn != null && t > 0.5 ? turn : deg) / D2 + a0); b.oppT = T.t; const x0 = W.x, z0 = W.z; T.t += 1000 / 60; b.m.position.y = h + 4.9 * tt * t - 4.9 * t * t; b.v.y = 4.9 * tt - 9.8 * t; E.vbUpdate(1 / 60); E.updateWalk(1 / 60); path.push(Math.hypot(W.x - x0, W.z - z0) * 60); own ||= !!(E.VB.rcv && E.VB.rcv.own); }
      const [fx, fz] = E.vbFwd(); return { miss: Math.hypot(W.x + fx * E.RECV_PLAT.fwd - tx, W.z + fz * E.RECV_PLAT.fwd - tz), max: Math.max(...path), jump: Math.max(...path.slice(1).map((v, i) => Math.abs(v - path[i]))), own }; };
    const out = []; for (const d of [0, 30, -30, 50, -50]) for (const far of [1.2, 2, 2.8]) { const a = go(false, d, far), b = go(true, d, far); if (process.env.SHOW) console.log(d, far, JSON.stringify(a), JSON.stringify(b)); assert(!b.own); assert(b.miss < 0.12, `推偏 ${d} 度、球在 ${far} 公尺：差 ${b.miss.toFixed(2)}`); assert(b.max <= 2.6 + 0.6 / 0.1, '不會瞬間衝'); if (d === 30) out.push(`${far} 公尺：舊 ${a.miss.toFixed(2)} → 新 ${b.miss.toFixed(2)}`); }
    assert(go(true, 180, 2).own, '往反方向推＝聽你的'); assert(go(true, 110, 2).own); assert(go(true, 0, 2, 180).own, '跑到一半改往回推＝聽你的');
    pass('接球：推著搖桿（偏 50 度以內）按「接」也會跑到剛好、停住；往別的方向推照舊聽自己的（推偏 30 度，離剛好的位置 ' + out.join('、') + ' 公尺）');
  }

  { // 按著扣，搖桿的手指放開：不能提早揮
    const src = files['09-replay.js'], pick = (a) => { const i = src.indexOf(a); assert(i > 0, a); return src.slice(i, src.indexOf('\n', i)); };
    const on = {}, { E, run } = newOn(); E.addEventListener = (t, f) => { on[t] = f; }; let rel = 0, can = 0; E.vbPointerRelease = () => rel++; E.vbManualSetCancel = () => can++;
    run(pick("addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' && TOUCH.aim")); run(pick("addEventListener('pointercancel', (e) => { if (e.pointerType === 'touch' && (TOUCH.aim"));
    const up = { button: 0, pointerType: 'touch' }; E.TOUCH.aim = { view: true }; E.walk.charge = {}; on.pointerup(up); on.pointercancel(up); assert.deepEqual([rel, can], [0, 0]); assert(E.walk.charge); E.TOUCH.aim = null; E.TOUCH.setId = 3; on.pointercancel(up); assert.equal(can, 0); E.TOUCH.setId = null; on.pointerup(up); on.pointercancel(up); assert.deepEqual([rel, can], [1, 1]);
    E.PF.on = false; E.TOUCH.aim = {}; on.pointerup(up); on.pointercancel(up); assert.deepEqual([rel, can], [1, 1], '第一人稱、舊手感也不會提早揮'); pass('按著扣時別根手指放開不會提早揮（每種視角）；沒按扣照舊');
  }

  { // 起跳前搖：身體剛好在離地前轉到前方（60／30／20 格都一樣），這段時間自己瞄的（轉手機）全部留著
    const out = [];
    for (const fps of [60, 30, 20, 13]) for (const off of [0, 57, -74]) for (const aim of [0, 12, -9]) for (const drag of [0, 0.3]) {
      const { E, T } = newOn(), dt = 1 / fps, W = E.walk; ballAt(E, [30, 3, 0]); T.t += 1000; for (let i = 0; i < 3; i++) E.updateWalk(dt); E.PF.off = 0; W.yaw = E.PF.net + off / D2; E.PF.by = W.yaw; W.pitch = E.PF.bp = 0.1;
      E.GYRO.on = true; W.chargeArm = 'jump'; W.chargeArmGround = true; E.vbJump('attack'); assert(W.jumpPrep); if (drag) E.pfLook(-drag);
      const N = Math.ceil(0.1 * fps - 1e-6); let k = 0; while (!W.air) { W.yaw += aim / D2 / N; W.pitch += aim / 2 / D2 / N; E.updateWalk(dt); assert(++k <= N + 1); } if (k > N) k = N + 1;
      const got = E.okAng(W.yaw - E.PF.net) * D2; near(got, aim * k / N + drag * D2, 0.01, `${fps} 格、一開始偏 ${off} 度：離地時的方向`); if (!drag && off === 57 && aim === 12) out.push(`${fps} 格 ${got.toFixed(1)} 度`);
      near((W.pitch - (W.air.camOff || 0) - E.PF_C.hit) * D2, aim / 2 * k / N, 0.01, '高低也留著');
    }
    { const { E } = newOn(), W = E.walk; E.pfStep(1 / 60); E.pfBody(1 / 60); W.jumpPrep = { t: 0 }; W.setAim = {}; const y = W.yaw = 0.4; E.pfStep(1 / 60); assert.equal(W.yaw, y, '瞄準舉球時不轉'); }
    pass('起跳：離地時身體剛好面向畫面前方，張數多少都一樣；按下「扣」就開始轉手機，瞄的角度全部留著（瞄 12 度：' + out.join('、') + '）');
  }

  { // 揮拳、噴漆、丟道具：照畫面，不照身體
    for (const ph of ['serve', 'rally', 'dead']) for (const d of [1.2, -1.2, 0]) {
      const mk = (a) => { const { E, T } = newOn(), W = E.walk; E.VM.phase = ph; ballAt(E, [2, 3, ph === 'rally' ? 5 : 0]); E.updateWalk(1 / 60); E.pfLook(-d); for (let i = 0; i < 60; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } const y = E.PF.yaw + a, M = new THREE.Vector3(W.x - Math.sin(y) * 1.1, 2.1, W.z - Math.cos(y) * 1.1), got = [];
        Object.assign(E, { bonkCast() {}, bonkAim: () => 'f', bonkPos: (q) => (q === 'mate' ? M : null), emoPos: () => new THREE.Vector3(W.x, 2.1, W.z), emoTeam: () => 0, emoNet: () => false, emoLive: () => ph === 'rally', emoHot: () => false, emoHi5Ok: () => true, bonkStart: (me, t) => { got.push(t); E.BONK.on.set(me, {}); } }); E.VM.ai = new Map([['mate', {}]]); E.BONK.on.clear(); E.BONK.last = -1e9;
        const off = E.PF.off; E.bonkDo(); near(E.okAng(W.yaw - E.PF.yaw), 0, 1e-9, '身體轉向畫面'); near(E.camera.rotation.y, E.PF.yaw, 1e-9, '挑部位也照畫面'); for (let i = 0; i < 20; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } near(E.okAng(W.yaw - E.PF.yaw), 0, 1e-9, ph + '：揮拳時不會被轉走'); assert.equal(E.PF.off, off); return got; };
      assert.deepEqual(mk(0), ['mate'], ph + '：畫面中間的隊友打得到'); assert.deepEqual(mk(1.5), [null], ph + '：沒在看他就揮空'); }
    { // 噴漆：沒有牆的場地，死球拖到哪一邊都噴得到腳前的地上，往下拖也一樣
      const { E, T } = newOn(), W = E.walk; Object.assign(E, { SPRAY: { ray: new THREE.Raycaster(), RANGE: 9, WALL: 0.9 }, _spN: new THREE.Vector3(), hallBounds: () => ({ x0: -17, x1: 17, z0: -13, z1: 13 }), buildingGroup: { visible: false }, mapSoft: () => false, sprayWalkable: () => true }); E.VM.phase = 'dead';
      for (const d of [0, 1, -2]) { E.pfLook(d); for (let i = 0; i < 60; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } const a = E.sprayAim(); assert(a && !a.wall, '噴得到'); const dx = a.p.x - W.x, dz = a.p.z - W.z, r = Math.hypot(dx, dz); assert(r > 2.5 && r < 4, '腳前：' + r); near(E.okAng(Math.atan2(-dx, -dz) - E.PF.yaw), 0, 1e-6, '噴在畫面前方'); } }
    { // 丟道具：身體看球時，往上拖＝畫面上往前、往右拖＝往右
      const { E, T } = newOn(), W = E.walk; ballAt(E, [4, 3, -6]); for (let i = 0; i < 120; i++) { T.t += 1000 / 60; E.updateWalk(1 / 60); } assert(Math.abs(E.okAng(W.yaw - E.PF.yaw)) > 0.5, '身體真的轉開了'); E.it3AimClamp = (x, z) => [x, z]; E.IT = { hold: 'water' };
      const drag = (dx, dy) => { E.IT3.drag = { id: 1, x: 0, y: 0, lx: 0, lz: 0 }; E.it3PhoneMove({ pointerId: 1, clientX: dx, clientY: dy }); const [ax, az] = E.vmW(E.IT3.aim.lx, E.IT3.aim.lz), [bx, bz] = E.vmW(0, 0), x = ax - bx, z = az - bz, y = E.PF.yaw; return [-x * Math.sin(y) - z * Math.cos(y), x * Math.cos(y) - z * Math.sin(y)]; };
      const u = drag(0, -80), r = drag(80, 0); near(u[0], 2.4, 1e-6, '往前'); near(u[1], 0, 1e-6, '不歪'); near(r[0], 0, 1e-6, '不歪'); near(r[1], 2.4, 1e-6, '往右'); }
    pass('揮拳打畫面中間的人（等發球、回合中、死球）、噴漆噴在畫面前方腳邊、丟道具照手指的方向');
  }

  { // 換新舊：做動作中先等；接得順；dt＝0 不出錯
    const w = world(files), { E, T } = w, cam = E.camera; E.PF.test = true; E.walk.joy = { x: 0, y: 0 }; E.walk.yaw = 2.6; const snap = () => { cam.updateMatrixWorld(true); E.VIEW_SNAP.inv.copy(cam.matrixWorldInverse); E.VIEW_SNAP.pos.copy(cam.position); E.VIEW_SNAP.f = 1; };
    cam.position.set(9, 2.5, 2); cam.lookAt(0, 1, -3); snap();
    E.walk.air = { vx: 0, vz: 0, y: 1, block: false }; E.pfTap(); assert.equal(E.pfLabel(), '手感 新', '字馬上換'); for (let i = 0; i < 20; i++) { T.t += 16; E.pfStep(1 / 60); assert(!E.pfCam(), '空中先不換'); } E.walk.air = null; E.pfStep(0); assert(E.pfCam(), '落地才換'); near(E.PF.yaw, 2.6, 1e-9, '從原本看的方向開始');
    let mp = 0, ma = 0; const lp = cam.position.clone(), lq = cam.quaternion.clone(); const draw = (dt) => { E.pfPlace(dt, id, id); E.pfBlend(dt); snap(); mp = Math.max(mp, cam.position.distanceTo(lp)); ma = Math.max(ma, cam.quaternion.angleTo(lq)); lp.copy(cam.position); lq.copy(cam.quaternion); };
    draw(0); near(mp, 0, 1e-9, 'dt＝0 不動'); for (let i = 0; i < 400; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); E.pfBody(1 / 60); draw(1 / 60); } assert(mp < 0.5 && ma * D2 < 8, `接得順：每格最多 ${mp.toFixed(2)} 公尺、${(ma * D2).toFixed(1)} 度`); near(E.PF.yaw, 2.6, 1e-9, '換過來以後畫面不會自己轉');
    E.pfLook(0.5); E.pfStep(1 / 60); near(E.PF.yaw, 2.1, 1e-9, '自己拖才轉'); const y = E.PF.yaw; E.walk.setAim = { shot: false }; E.pfTap(); E.pfStep(1 / 60); assert(E.pfCam(), '舉球中先不換'); E.walk.setAim = null; E.pfStep(1 / 60); assert(!E.pfCam()); near(E.walk.yaw, y, 0.02, '換回舊的看同一邊'); assert(E.PF.bl); assert.equal(E.pfRun(1, 0, 0.016), null);
    // 從第一人稱換過來：先看同一邊；按「視角」回去也看同一邊
    const q = newOn().E; q.TP.manual = false; q.walk.yaw = 2.9; q.pfStep(1 / 60); q.pfTap(); q.walk.joy = { x: 0, y: -1 }; q.pfStep(1 / 60); near(q.okAng(q.PF.yaw - 2.9), 0, 1e-9, '第一人稱→新手感看同一邊'); assert.equal(q.PF.bl, null, '不從頭裡面滑出來'); const o = q.PF.off; q.pfLook(0.01); near(q.PF.off, o - 0.01, 1e-9, '背對時拖一下不會跳'); q.pfStep(1 / 60); const yy = q.PF.yaw; q.walk.yaw = 0; q.TP.manual = false; q.pfStep(1 / 60); near(q.walk.yaw, yy, 1e-9, '回第一人稱看同一邊');
    // 換邊、被排位置：這一格就切過去，不會先畫一格舊方向
    const r = newOn().E; r.pfStep(1 / 60); r.pfPlace(1 / 60, id, id); r.VM.sg = -1; r.walk.x = -6; r.pfPlace(1 / 60, id, id); const f = r.camera.getWorldDirection(new THREE.Vector3()); assert(f.x > 0.9, '換邊那一格就朝新的網子'); assert(r.camera.position.x < -9, '鏡頭在身後');
    pass('換新舊：空中、舉球中先等；0.35 秒接過去不跳；第一人稱來回看同一邊；換邊一次切好');
  }

  { // 身體方向
    const go = (E, k = 30) => { for (let i = 0; i < k; i++) { E.pfStep(1 / 60); E.pfBody(1 / 60); } return Math.abs(E.okAng(E.walk.yaw - E.PF.net)); };
    { const { E, T } = newOn(), b = ballAt(E, [1, 4, 0]); E.pfStep(1 / 60); E.VB.setSpot = { x: 2, z: 1, until: T.t + 3000, b }; E.walk.yaw = E.PF.net + 1.3; assert(go(E) * D2 < 5, '舉給我 0.5 秒就面向前方'); E.VB.setSpot.x = -2; b.m.position.set(6, 3, 6); E.walk.yaw = E.PF.net + 1; assert(go(E, 60) > 0.5, '對面的舉球不會讓我轉去攻擊'); }
    { const { E } = newOn(), b = ballAt(E, [12, 3, 1.05]); E.pfStep(1 / 60); for (const s of [1, -1]) { E.walk.yaw = E.PF.net + s * 0.9; for (let i = 0; i < 200; i++) { b.m.position.z = 1 + 0.2 * Math.sin(i); E.pfStep(1 / 60); E.pfBody(1 / 60); assert(Math.sign(E.okAng(E.walk.yaw - E.PF.net)) === s, '球在正後方不左右翻'); } } }
    { const { E } = newOn(), b = ballAt(E, [2, 3, 5], [2, 0, -12]); E.VB.target = { b, t: 1 }; E.vmThird = () => true; E.pfStep(1 / 60); assert(go(E, 200) <= 0.7 + 1e-9, '第三下最多偏 40 度'); E.walk.vel = [0, 0]; const over = E.vbFacingOverVel(new THREE.Vector3(E.walk.x, 1, E.walk.z), { c: E.VM.c, lx: 6, lz: 1 }, true, 0), P = E.vbPredict(new THREE.Vector3(E.walk.x, 1, E.walk.z), over, 0.1); assert(P && P.x < 0, '第三下過得了網'); }
    for (const [m, s] of [['瞄準舉球', { setAim: {} }], ['拿球', { hold: {} }], ['空中', { air: { vx: 0, vz: 0, y: 1 } }], ['撲救', { dive: {} }], ['炫技', { emote: {} }]]) { const { E } = newOn(); ballAt(E, [2, 3, 5]); E.pfStep(1 / 60); Object.assign(E.walk, s); const y = E.walk.yaw = 0.3, p = E.walk.pitch; E.pfBody(1 / 60); assert.deepEqual([E.walk.yaw, E.walk.pitch], [y, p], m + '：方向不動'); }
    { const { E } = newOn(); E.pfStep(1 / 60); E.VM.phase = 'dead'; E.walk.joy = { x: 1, y: 0 }; for (let i = 0; i < 60; i++) E.updateWalk(1 / 60); near(E.okAng(E.walk.yaw - Math.atan2(-E.PF.raw[0], -E.PF.raw[1])), 0, 0.03, '死球：往哪跑臉就朝哪'); }
    { const { E } = newOn(); E.pfStep(1 / 60); E.walk.yaw = E.PF.net + 2.5; E.vbManualSetPrepare(false); assert(E.walk.setAim); near(Math.abs(E.okAng(E.walk.yaw - E.PF.net)), 1.4, 1e-9, '按舉最多偏 80 度'); near(E.walk.pitch, E.PF_C.set, 1e-12, '從一般高球開始'); }
    pass('身體：舉給我就面向前方、對面舉球不轉、正後方不翻、第三下過得了網、瞄準／拿球／空中不動、死球照跑的方向');
  }

  { // 扣球鏡頭（12-26 使用者「視角沒有帶下去就沒有扣下去的爽感」「就是沒有把視角拉高由上往下看」）
    const run1 = (fps, sg, opt = {}) => {
      const { E, T } = newOn(), W = E.walk, cam = E.camera, f = new THREE.Vector3(), dt = 1 / fps, rows = [], V = E.VM.c; E.VM.sg = sg; E.collide = (a, c) => [a, c]; cam.aspect = opt.asp || 2.16; cam.fov = E.pfFov(); cam.updateProjectionMatrix(); if (opt.setter) { E.vbIsSetter = () => true; E.vmSecond = () => true; }
      const at = (x, z) => E.toWorldOf(V, sg * x, z), [x0, z0] = at(3.4, 0.6), [hx, hz] = at(1, 0.2), [sx, sz] = at(1.2, -3.2), K = 1.7; W.x = x0; W.z = z0; const p0 = [sx, 2.1, sz], v0 = [(hx - sx) / K, 0.9 / K + 4.9 * K, (hz - sz) / K], b = ballAt(E, p0, v0, { lk: 'set' }); if (opt.six) { E.VM.six = true; E.vmPosNow = () => opt.six([sg, 0.2]); E.VM.team = [['me', 'pal'], ['ai']]; } E.VB.setSpot = { x: hx, z: hz, until: T.t + 1e4, b };
      let hit = null, tj = K - (opt.lead ?? 0.42); const N = Math.round(4 * fps);
      for (let i = 0; i < N; i++) { const t = i * dt; T.t += dt * 1000;
        if (!hit) { b.v.set(v0[0], v0[1] - 9.8 * t, v0[2]); b.m.position.set(p0[0] + v0[0] * t, Math.max(0.1, p0[1] + v0[1] * t - 4.9 * t * t), p0[2] + v0[2] * t); }
        else { b.m.position.addScaledVector(b.v, dt); b.v.y -= 9.8 * dt; if (b.m.position.y < 0.1) { b.m.position.y = 0.1; b.rest = 1; } }
        if (!W.air && !hit && t < tj) { const q = Math.min(1, t / tj), [gx, gz] = at(3.4 - 1.9 * q, 0.6 - 0.4 * q); W.x = gx; W.z = gz; }
        if (t >= tj && !W.jumpPrep && !W.air && !W.jumped) { W.jumped = 1; if (E.VB.setSpot) E.VB.setSpot.jumped = !opt.six; if (opt.block) E.vbJump('block'); else { if (!opt.setJ) { W.chargeArm = 'jump'; W.chargeArmGround = true; } E.vbJump('attack'); if (opt.setJ) W.jumpPrep.set = true; } }
        if (opt.setJ && W.air) { if (t < K) W.setAim = { shot: false }; else if (W.setAim) { W.setAim = null; hit = { t }; b.v.set(0, 7, 0); b.mine = true; b.mineT = T.t; } }
        if (W.air && opt.turn && !hit) E.pfGyro(opt.turn[0] / D2 * dt / 0.3, opt.turn[1] / D2 * dt / 0.3, true);
        E.updateWalk(dt); if (opt.none) W.chargeArm = null;
        if (!hit && !opt.block && !opt.none && W.air && t >= K) { const A = E.vbSpikeAimCalc(); hit = { t, A }; const H = b.m.position.clone(), d = new THREE.Vector3(A.tx - H.x, 0.1 - H.y, A.tz - H.z).normalize(); b.v.copy(d.multiplyScalar(18)); W.charge = W.chargeArm = null; b.mine = true; b.mineT = T.t; if (opt.tip) b.v.set(-sg * 2.6, 3, 0); W.swing = { t: 0.1, done: true, doneT: 0.1, tip: !!opt.tip }; }
        if (hit && opt.back && t > hit.t + 0.1 && b.mine) { b.mine = false; b.v.set(sg * 3, 4, 0); b.m.position.x = at(0.3, 0)[0]; }
        if (hit && opt.run && !W.air) W.joy = { x: 0, y: -1 };
        if (hit && W.swing && t > hit.t + 0.3) { W.swing = null; if (W.air) W.air.swung = true; }
        E.pfPlace(dt, id, id); cam.updateMatrixWorld(true); cam.getWorldDirection(f);
        const see = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), s = v.clone().applyMatrix4(cam.projectionMatrix); return [v.z < -0.3 && Math.abs(s.x) < 0.98 && Math.abs(s.y) < 0.98, s.x, s.y]; }, A = !hit && W.air ? E.vbSpikeAimCalc() : null;
        rows.push({ t, fov: cam.fov, far: Math.hypot(cam.position.x - W.x, cam.position.y - 1.4 - (W.air ? W.air.y : 0), cam.position.z - W.z) * Math.tan(cam.fov * Math.PI / 360), y: cam.position.y, x: cam.position.x, z: cam.position.z, p: Math.asin(f.y) * D2, yaw: Math.atan2(-f.x, -f.z), air: !!W.air, hit: hit ? t - hit.t : -1, ball: see(b.m.position.x, b.m.position.y, b.m.position.z)[0], me: see(W.x, 1.4 + (W.air ? W.air.y : 0), W.z)[0], aim: A && A.inside ? see(A.tx, 0.03, A.tz) : null, sk: E.PF.sk, off: E.okAng(Math.atan2(-f.x, -f.z) - E.PF.yaw) * D2 }); }
      return { rows, hit, E };
    };
    const wide = (q) => q.far * Math.tan(75 * Math.PI / 360) / Math.tan(q.fov * Math.PI / 360);   // 45% 是跟那時候的平常視野（75 度）比；12-28 平常收窄後，最後多大照舊
    const out = []; for (const sg of [1, -1]) for (const turn of [[0, 0], [25, -14], [-25, -20], [0, 8]]) {
      const { rows, hit } = run1(60, sg, { turn }); assert(hit); const h = rows.find((q) => q.hit >= 0), top = Math.max(...rows.map((q) => q.y)), before = rows.find((q) => q.t > 0.1), start = rows[0]; if (process.env.SHOW) console.log('扣球', sg, turn, '推近', (1 - h.far / wide(start)).toFixed(2), '高', top.toFixed(1), '往下', h.p.toFixed(0), '落點', JSON.stringify(rows[rows.indexOf(h) - 1].aim), '看不到', rows.filter((q) => q.t < h.t + 0.5 && !(q.ball && q.me)).length);
      assert(top > 4.9 && top - before.y > 1.8, '有拉高：' + before.y + ' → ' + top); assert(h.y > 4.7 && h.p < -28, '打到時由上往下看：' + h.y + '／' + h.p); assert(h.aim === null); near(1 - h.far / wide(start), 0.45, 0.02, '扣球推近 45%（12-27 使用者指定）'); const q0 = rows[rows.indexOf(h) - 1]; assert(q0.aim && Math.abs(q0.aim[1]) < 0.25 && Math.abs(q0.aim[2]) < 0.6, '落點在畫面中間：' + JSON.stringify(q0.aim));
      const low = Math.min(...rows.filter((q) => q.hit >= 0 && q.hit < 0.2).map((q) => q.p)); assert(low < h.p - 3, '打到後再往下壓：' + h.p + ' → ' + low);
      for (const q of rows) { if (q.t < h.t + 0.5) assert(q.ball && q.me, `t=${q.t.toFixed(2)} 看得到球和自己 ${q.ball} ${q.me}`); }
      const end = rows.find((q) => q.hit > 1.5); assert(Math.abs(end.y - before.y) < 0.35, '1.5 秒內放回來：' + end.y + '／' + before.y);
      for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], c = rows[i], v = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) * 60; assert(v < 16, `鏡頭不跳：t=${c.t.toFixed(2)} 每秒 ${v.toFixed(1)} 公尺`); assert(Math.abs(c.p - a.p) * 60 < 330, `不甩：t=${c.t.toFixed(2)} 每秒 ${((c.p - a.p) * 60).toFixed(0)} 度`); }
      if (sg > 0) out.push(`${before.y.toFixed(1)}→${top.toFixed(1)} 公尺、往下 ${(-h.p).toFixed(0)}→${(-low).toFixed(0)} 度`); }
    { const a = run1(60, 1, { turn: [20, -10] }).rows, c = run1(20, 1, { turn: [20, -10] }).rows; for (const t of [0.8, 1.6, 2, 2.6]) { const g = (R) => R.reduce((m, q) => (Math.abs(q.t - t) < Math.abs(m.t - t) ? q : m)); near(g(a).y, g(c).y, 0.45, '20 格和 60 格一樣高 t=' + t); } }
    for (const [m, o] of [['攔網', { block: true, lead: 0.3 }], ['舉球員第二球（還沒按扣）', { setter: true, none: true }]]) { const { rows } = run1(60, 1, o), j = rows.filter((q) => q.air); assert(j.length > 10, m); const at = o.none ? 0.5 : rows.find((q) => q.t >= 1.7 - o.lead).sk + 0.01; /* 12-28 助跑時就先慢慢升（sPreT）：改成按下去之後不准再升，要馬上放掉 */ assert(at < 0.75 && Math.max(...j.map((q) => q.sk)) <= at && j[j.length - 1].sk < 0.12, m + '：不拉高 ' + Math.max(...j.map((q) => q.sk))); }
    { // 挑錯找到的：做完動作還在空中時不准再拉一次
      const up = (R, t0) => { let m = -1, lo = 9; for (const q of R) if (q.hit >= t0) { lo = Math.min(lo, q.sk); m = Math.max(m, q.sk - lo); } return m; };
      const s = run1(60, 1, { setJ: true }).rows, j = s.filter((q) => q.air); assert(j.length > 10 && Math.max(...j.map((q) => q.sk)) <= s.find((q) => q.t >= 1.28).sk + 0.01 && Math.max(...s.filter((q) => q.hit > 0.05).map((q) => q.sk)) < 0.12, '跳起來舉：不拉高 ' + Math.max(...s.filter((q) => q.hit > 0.05).map((q) => q.sk)));
      for (const [m, o] of [['吊球', { tip: true }], ['被攔回來', { back: true }]]) assert(up(run1(60, 1, o).rows, 0.2) < 0.03, m + '：放下以後不再拉高 ' + up(run1(60, 1, o).rows, 0.2));
      const r = run1(60, 1, { turn: [50, -8], run: true }).rows.find((q) => q.hit > 0.8); assert(Math.abs(r.off) < 12 && r.sk < 0.4, '落地推搖桿：0.8 秒內畫面轉正 ' + r.off + '／' + r.sk);
      const six = (f) => Math.max(...run1(60, 1, { six: f, none: true, lead: -9 }).rows.map((q) => q.sk)); assert(six(([x, z]) => ({ x: x + 0.5, z })) < 0.01, '6 對 6 舉給別人：不動'); assert(six(([x, z]) => ({ x: x + 6, z })) > 0.3, '6 對 6 舉給我：先升一點'); }
    { const { E, T } = newOn(); E.walk.x = 3; E.pfStep(1 / 60); E.pfPlace(1 / 60, id, id); E.walk.air = { y: 1, vy: 0, g: 9, vx: 0, vz: 0, t: 0.3 }; ballAt(E, [-5, 3, 0], [0, 0, 0]); for (let i = 0; i < 30; i++) { T.t += 16; E.pfPlace(1 / 60, id, id); } assert.equal(E.PF.sk, 0, '球在對面時跳：不拉高'); }
    pass('扣球鏡頭：起跳拉高往下看、落點在畫面中間、打到再往下壓、球和自己都看得到、1.5 秒內放回來；攔網、舉球員、球在對面時不拉（' + out.join('；') + '）');
  }
  { // 鏡頭：自己、球、網子看得到（真的 pfPlace，每種 50 球）
    const fly = (a, b, H) => { const vy = Math.sqrt(19.6 * (H - a[1])), t1 = (vy + Math.sqrt(19.6 * (H - b[1]))) / 9.8; return { T: t1, at: (t) => [a[0] + (b[0] - a[0]) * t / t1, a[1] + vy * t - 4.9 * t * t, a[2] + (b[2] - a[2]) * t / t1], v: (t) => [(b[0] - a[0]) / t1, vy - 9.8 * t, (b[2] - a[2]) / t1] }; };
    let R; const r = (a, b) => a + (b - a) * R(), cl = (m) => (v) => Math.max(-m, Math.min(m, v)), S = {
      接發球: [0.98, () => { const m = [r(5, 8), r(-3.5, 3.5)], t = [m[0] + r(-1.5, 1.5), 0.8, m[1] + r(-1.5, 1.5)]; return { m, ...fly([-11, 2.6, r(-4, 4)], t, r(3.2, 5)), go: [t[0] + 0.8, t[2]] }; }],
      隊友舉給我: [0.98, () => { const m = [r(3, 5.5), r(-3.5, 3.5)], t = [r(0.6, 1.3), 2.95, m[1] + r(-1, 1)]; return { m, ...fly([1, 2.1, -m[1] * 0.3], t, r(4.5, 6.5)), go: [t[0] + 0.6, t[2]] }; }],
      球往身後: [0.98, () => { const m = [r(2, 5), r(-3, 3)], t = [m[0] + r(2, 4.5), 1, m[1] + r(-3, 3)]; return { m, ...fly([r(-3, 1), 2.8, r(-3, 3)], t, r(3.5, 5.5)), go: [t[0] + 0.5, t[2]], sp: 4.9 }; }],
      對面組織: [0.98, () => { const m = [r(4, 8), r(-3.5, 3.5)]; return { m, ...fly([-r(5, 8), 0.8, r(-3.5, 3.5)], [-1, 2.8, r(-3.5, 3.5)], r(4, 6)) }; }],
      攔網: [0.98, () => { const m = [r(0.6, 1), r(-3, 3)]; return { m, ...fly([-1, 2.1, r(-1, 1)], [-1, 2.9, r(-3.5, 3.5)], r(4, 6)) }; }],
      網前舉後面傳來的: [0.85, () => { const m = [r(1, 3), r(-1.5, 1.5)], t = [r(1, 2.8), 2.1, r(-2, 2)]; return { m, ...fly([r(5, 8), 0.8, r(-3.5, 3.5)], t, r(4, 6)), go: [t[0], t[2]] }; }] };
    const out = [];
    for (const asp of [1.33, 1.44, 1.78, 2.16]) for (const [k, [min, mk]] of Object.entries(S)) { R = seedOf(7); let all = 0, tot = 0;
      for (let i = 0; i < 50; i++) { const q = mk(), { E, T } = newOn(), cam = E.camera; cam.aspect = asp; cam.fov = E.pfFov(); cam.updateProjectionMatrix(); E.walk.x = q.m[0]; E.walk.z = q.m[1]; const ix = cl(16.7), iz = cl(13.2); for (let j = 0; j < 30; j++) { E.pfStep(1 / 60); E.pfPlace(1 / 60, ix, iz); } const b = ballAt(E, q.at(0), q.v(0));
        const see = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), s = v.clone().applyMatrix4(cam.projectionMatrix); return v.z < -0.3 && Math.abs(s.x) < 0.98 && Math.abs(s.y) < 0.98; };
        for (let t = 0; t < q.T; t += 1 / 60) { T.t += 1000 / 60; b.m.position.set(...q.at(t)); b.v.set(...q.v(t)); if (q.go) { const dx = q.go[0] - E.walk.x, dz = q.go[1] - E.walk.z, d = Math.hypot(dx, dz), s = Math.min(q.sp || 2.6, d * 5); if (d > 0.02) { E.walk.x += dx / d * s / 60; E.walk.z += dz / d * s / 60; } }
          E.pfStep(1 / 60); E.pfPlace(1 / 60, ix, iz); cam.updateMatrixWorld(true); tot++; if (see(...b.m.position.toArray()) && see(E.walk.x, 1.7, E.walk.z) && see(E.walk.x, 0.5, E.walk.z) && see(0, 2.43, Math.max(-4.5, Math.min(4.5, E.walk.z)))) all++; } }
      assert(all / tot >= min - (asp < 1.5 ? 0.02 : 0), `${k}（${asp}）只有 ${(100 * all / tot).toFixed(1)}% 看得到球、自己、網子`); out.push(`${k} ${(100 * all / tot).toFixed(0)}%`); }
    pass('鏡頭：球、自己、網子同時看得到——' + out.join('、'));
  }

  { // 12-26 使用者「按了之後慢慢往前聚焦視角到細部 然後再放回來長鏡頭」：按住接／舉／攔＝慢慢推近，碰完停一下再放回；全程看得到球和自己
    const fly = (a, b, H) => { const vy = Math.sqrt(19.6 * (H - a[1])), t1 = (vy + Math.sqrt(19.6 * (H - b[1]))) / 9.8; return { T: t1, at: (t) => [a[0] + (b[0] - a[0]) * t / t1, a[1] + vy * t - 4.9 * t * t, a[2] + (b[2] - a[2]) * t / t1], v: (t) => [(b[0] - a[0]) / t1, vy - 9.8 * t, (b[2] - a[2]) / t1] }; }, id = (v) => v, out = [];
    const K = { 接: [6, [-11, 2.6, 1], [5.5, 0.9, 0.2], 4.2, [1.5, 2.4, 0], 6, (w) => { w.recv = { hold: true, t0: 0 }; }, 0.6], 舉: [2, [7, 0.8, 1.5], [1.7, 2.1, 0], 5, [1, 2.9, 4], 5, (w) => { w.setAim = { shot: false }; }, 0.1], 攔: [0.9, [-3, 2.4, 1], [-0.4, 2.9, 0], 4, [-6, 0.5, 0], 3.1, (w) => { w.jumpPrep = { kind: 'block', t: 0.05 }; }, 0.74] };   // 攔 0.8→0.74：12-29 使用者第三次「攔網再遠一點」，鏡頭往後退
    for (const [k, [mx, from, hit, H, to, H2, press, less]] of Object.entries(K)) for (const lead of [1, 0.6]) for (const fps of [60, 25]) {
      const { E, T } = newOn(), cam = E.camera, w = E.walk, dt = 1 / fps; cam.aspect = 2.16; cam.fov = E.pfFov(); cam.updateProjectionMatrix(); w.x = mx; w.z = 0; E.VM.phase = 'rally'; const b = ballAt(E, from), A = fly(from, hit, H), B = fly(hit, to, H2);
      const dist = () => Math.hypot(cam.position.x - w.x, cam.position.z - w.z) * Math.tan(cam.fov * Math.PI / 360) / Math.tan(E.PF_C.fovW * Math.PI / 360), see = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), q = v.clone().applyMatrix4(cam.projectionMatrix); return v.z < -0.3 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; };
      let jump = 0, last = null, bad = 0, tot = 0, d0 = 0, near = 99, tp = 0, t5 = 0; const step = () => { T.t += 1000 * dt; E.pfStep(dt); if (w.jumpPrep) w.jumpPrep.t = 0.05; E.pfPlace(dt, id, id); cam.updateMatrixWorld(true); const d = dist(); if (last != null) jump = Math.max(jump, Math.abs(d - last) / dt); last = d; tot++; if (!see(...b.m.position.toArray()) || !see(w.x, k === '攔' ? 2.3 : 1.7, w.z) || (k !== '攔' && !see(w.x, 0.5, w.z))) bad++;   /* 攔網只看手和球 */ };
      b.m.position.set(...A.at(0)); b.v.set(...A.v(0)); for (let i = 0; i < fps; i++) step(); jump = bad = tot = 0;
      for (let t = 0; t < A.T; t += dt) { b.m.position.set(...A.at(t)); b.v.set(...A.v(t)); if (t > A.T - lead && !w.recv && !w.setAim && !w.jumpPrep) { d0 = dist() * Math.tan(E.PF_C.fovW * Math.PI / 360) / Math.tan(cam.fov * Math.PI / 360); /* 跟 12-27 使用者定推近多少時的平常視野（75 度）比，最後多大才不會變 */ press(w); tp = T.t; } step(); if (d0) { near = Math.min(near, dist()); if (!t5 && dist() < d0 / 2) t5 = T.t; } }
      if (k === '攔') { const v = new THREE.Vector3(w.x, E.PF_C.bHand, w.z).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); for (const [y, z] of [[1.3, 0], [2.9, 0], [2, 1.2], [2, -1.2]]) assert(see(-1, y, z), `攔網：對面扣球的人要看得到 ${y}, ${z}`); assert(Math.abs(v.x) < 0.2 && Math.abs(v.y) < 0.35, `攔網對著手（12-27「往手那邊放大不是整個人」）：${v.x.toFixed(2)}, ${v.y.toFixed(2)}`); }
      const touch = T.t; b.mine = true; b.mineT = touch; w.setAim = w.jumpPrep = null; if (k !== '接') w.recv = null;   // 「接」手指還按著
      let back = 0; for (let t = 0; t < Math.min(B.T, 1.3); t += dt) { b.m.position.set(...B.at(t)); b.v.set(...B.v(t)); step(); if (t < 0.2) near = Math.min(near, dist()); back = E.PF.fk; }
      const pct = 1 - near / d0; if (process.env.SHOW && k === '攔') console.log('  按下後到一半', t5 ? ((t5 - tp) / 1000).toFixed(2) + ' 秒' : '沒到'); if (process.env.SHOW) console.log(k, lead, fps, '推近', pct.toFixed(2), '最後', back.toFixed(3), '最快', jump.toFixed(1), '看不到', bad, '/', tot);
      assert(pct > less * (lead < 1 ? 0.8 : 1), `${k}：提早 ${lead} 秒按只推近 ${(pct * 100).toFixed(0)}%`); if (k === '舉') assert(pct < 0.2, `舉球不要放大太多（使用者 12-27），推太近看不到隊友：${(pct * 100).toFixed(0)}%`); assert(back < 0.08, `${k}：碰完 1.3 秒內放回（還剩 ${back.toFixed(2)}）`); assert(jump < (k === '攔' ? 29 : 9), `${k}：鏡頭一下跳太快 ${jump.toFixed(1)} 公尺／秒`); assert(bad <= tot * 0.05, `${k}：${bad}/${tot} 格看不到球或自己`); if (fps === 60 && lead === 1) out.push(`${k} ${(pct * 100).toFixed(0)}%`); }
    { const { E, T } = newOn(), w = E.walk; E.VM.phase = 'rally'; w.x = 6; const b = ballAt(E, [5.4, 1.2, 0]); w.recv = { hold: true, t0: 0 }; const go = (n) => { for (let i = 0; i < n; i++) { T.t += 1000 / 60; E.pfFocus(1 / 60, 0); } return E.PF.fk; }; assert(go(60) > 0.85); w.recv = null; assert(go(60) < 0.05, '放開就放回來'); w.recv = { hold: true }; b.m.position.y = 6; assert(go(60) < 0.05, '球還很高先不推'); b.m.position.y = 1; w.dive = { t: 0 }; assert(go(60) < 0.05, '撲救不推'); w.dive = null; E.VM.phase = 'serve'; assert(go(60) < 0.05, '死球不推'); }
    for (const [k, h, dist, VY, less] of [['高拋', 4.6, 3, 4.5, 0.54], ['短高拋', 2.4, 2, 4.5, 0.54], ['矮拋', 2, 1.8, 3.6, 0.54]]) for (const asp of [1.44, 2.16]) for (const fps of [60, 25]) {   // 跳發：拋出去之後也推近（12-27「跳發 不夠大」）
      const { E, T } = newOn(), cam = E.camera, w = E.walk, dt = 1 / fps, m = { position: new THREE.Vector3() }; cam.aspect = asp; cam.fov = E.pfFov(); cam.updateProjectionMatrix(); w.x = 11; w.z = 1; w.yaw = E.PF.net; E.VM.phase = 'serve'; E.VM.ball = null; E.pfStep(dt); const G = 8.4, vy = Math.sqrt(19.6 * h), y0 = 2, H = 2.3 + VY * VY / (2 * G), tf = (vy + Math.sqrt(vy * vy - 19.6 * (H - y0))) / 9.8, up = VY / G, tu = 0.42 + tf - up, x0 = 10.7, vx = -dist / (2 * vy / 9.8), xe = x0 + vx * tf + 0.35 + 0.55 * up;
      const js = w.jserve = { t: 0, ball: m, hit: false, v0: { y: vy } }; let bad = 0, tot = 0, d0 = 0, near = 99, last = null, jump = 0;
      for (; js.t < 0.42 + tf; ) { js.t += dt; T.t += 1000 * dt; const q = Math.max(0, js.t - 0.42); m.position.set(x0 + vx * q, y0 + vy * q - 4.9 * q * q, 1); if (js.t > 0.54 && js.t < tu) w.x = 11 + (xe - 11) * (js.t - 0.54) / (tu - 0.54); if (js.t > tu) { const a = js.t - tu; w.air = { y: VY * a - G / 2 * a * a, t: a, vx: 0, vz: 0, serve: true }; w.x = xe - 0.55 * a; }
        E.pfStep(dt); E.pfPlace(dt, id, id); cam.updateMatrixWorld(true); const see = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), q2 = v.clone().applyMatrix4(cam.projectionMatrix); return v.z < -0.3 && Math.abs(q2.x) < 1 && Math.abs(q2.y) < 1; };
        const d = Math.hypot(cam.position.x - w.x, cam.position.z - w.z); if (!d0) d0 = d; if (last != null) jump = Math.max(jump, Math.abs(d - last) / dt); last = d; near = Math.min(near, d); tot++; if (!see(...m.position.toArray()) || !see(w.x, 1.7 + (w.air ? w.air.y : 0), w.z)) bad++; }
      const pct = 1 - near / d0; if (process.env.SHOW) console.log('跳發', k, asp, fps, '推近', pct.toFixed(2), '最後', (1 - last / d0).toFixed(2), '最快', jump.toFixed(1), '看不到', bad, '/', tot);
      assert(pct > less && jump < 11 && bad <= tot * 0.05, `跳發${k}：推近 ${(pct * 100).toFixed(0)}%、最快 ${jump.toFixed(1)}、${bad}/${tot} 格看不到球或自己`); if (asp > 2 && fps === 60) out.push(`跳發${k} ${(pct * 100).toFixed(0)}%`); }
    pass('按住接、舉、攔慢慢推近，碰完放回來——' + out.join('、'));
  }

  { // 發球：真的每張場地的走路範圍和鏡頭邊界，自己和手上的球都在畫面裡
    const vm = require('node:vm'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); }, F = files, c = vm.createContext({ Math, RADIUS: 0.32, MAPX: { kind: 'beach' }, BALL_OPEN: { on: true, sand: true }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
    vm.runInContext(cut(F['03-z-map-scene.js'], 'const MAP_SEA_Y', '// 地形（') + cut(F['03-z-map-arena.js'], 'const ARENA_X', 'const ARENA_HIDE') + cut(F['03-z-map-arena.js'], 'function arenaClamp(', 'const ARENA_SEGS') + F['03-z-map-snow.js'].match(/const SNOW_SOLID = [^\n]*\n/)[0] + cut(F['03-z-map-snow.js'], 'function snowWalkClamp(', '\n}\n') + '\n}\n' + cut(F['03-z-map-paddy.js'], 'function paddyWalkClamp(', '\n}\n') + '\n}\n', c);
    const out = [];
    for (const [kind, [mx, mz]] of Object.entries({ arena: [23, 18], beach: [23, 21], snow: [27, 21], paddy: [18, 13], hall: [16, 8] })) {   // 練球室查到離網 16 公尺、旁邊 8 公尺（能發球的地方是 14、4.5）；背貼著牆時鏡頭沒地方退
      c.MAPX.kind = kind; c.BALL_OPEN.on = kind !== 'hall'; c.BALL_OPEN.sand = kind !== 'arena' && kind !== 'hall'; const hall = kind === 'hall', cb = hall ? null : c.mapCamBox(), B = cb ? [-cb[0], cb[0], cb[1], cb[2]] : [-17, 17, -13.5, 13.5], ix = (x) => Math.max(B[0] + 0.3, Math.min(B[1] - 0.3, x)), iz = (z) => Math.max(B[2] + 0.3, Math.min(B[3] - 0.3, z));
      let k = 0; for (const asp of [4 / 3, 1.44, 16 / 9, 2.16]) { const { E } = newOn(); E.mapCamLow = (x, z) => c.mapCamLow(x, z); E.camera.aspect = asp; E.camera.fov = E.pfFov(); E.camera.updateProjectionMatrix(); E.walk.hold = {};
        for (const sg of [1, -1]) for (let x0 = 9.1; x0 <= mx; x0 += 0.5) for (let z0 = -mz; z0 <= mz; z0 += 0.5) { const [x, z] = hall ? [sg * x0, z0] : c.mapWalkClamp(sg * x0, z0); if (Math.abs(x) < 9.1 || (kind === 'arena' && Math.abs(x) >= 21)) continue;
          E.VM.sg = sg; Object.assign(E.walk, { x, z, yaw: Math.atan2(x, z), pitch: -0.21 }); E.PF.live = false; E.PF.fp = false; E.pfStep(1 / 60); E.pfPlace(0, ix, iz); E.camera.updateMatrixWorld(true); const y = E.walk.yaw;
          for (const p of [[x, 1.4, z], [x - Math.sin(y) * 0.36, 1.22, z - Math.cos(y) * 0.36]]) { const v = new THREE.Vector3(...p).applyMatrix4(E.camera.matrixWorldInverse), s = v.clone().applyMatrix4(E.camera.projectionMatrix); assert(v.z < -0.3 && Math.abs(s.x) < 1 && Math.abs(s.y) < 1, `${kind}：站在 ${x.toFixed(1)}, ${z.toFixed(1)} 看不到自己或手上的球`); } k++; } }
      assert(k > 300, kind + ' 真的有試'); out.push(kind + ' ' + k); }
    pass('發球：每張場地底線後面都看得到自己和手上的球（站法 ' + out.join('、') + '）');
  }
  console.log(`${n} 條都過`);
})().catch((e) => { console.error(e); process.exit(1); });
