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
  ['05-walk.js', `BA_V.copy(best.b.m.position); if (${GUARD} && VIEW_SNAP.f >= 0) BA_V.applyMatrix4(VIEW_SNAP.inv).applyMatrix4(VIEW_SNAP.pm); else BA_V.project(camera);`, 'BA_V.copy(best.b.m.position).project(camera);'],
  ['05-walk.js', "  if (typeof pfStep === 'function') pfStep(dt);   /* 手感試玩版（11-y-phone-feel.js） */\n", ''],
  ['05-walk.js', `${GUARD} ? PF.yaw : okCam()`, 'okCam()'],
  ['05-walk.js', ", pr = typeof pfRun === 'function' ? pfRun(vx, vz, dt) : null; if (pr) { vx = pr[0]; vz = pr[1]; } if (as)", '; if (as)'],
  ['05-walk.js', `[qx, qz] = ${GUARD} && PF.raw ? [vx - PF.v[0] + PF.raw[0], vz - PF.v[1] + PF.raw[1]] : [vx, vz], pv`, 'pv'],
  ['05-walk.js', 'Math.hypot(qx, qz)', 'Math.hypot(vx, vz)'], ['05-walk.js', 'pv[0] * qx + pv[1] * qz', 'pv[0] * vx + pv[1] * vz'], ['05-walk.js', 'walk.pv = [qx, qz]', 'walk.pv = [vx, vz]'],
  ['11-volley-control.js', `  if (${GUARD}) return pfBody(dt);\n`, ''],
  ['11-volley-control.js', "  if (typeof pfSetStart === 'function') pfSetStart();\n", ''],
  ['11-volley-control.js', `  if (${GUARD}) { pfPlace(dt, inX, inZ); pfBlend(dt); camera.updateMatrixWorld(true); return true; }\n`, ''],
  ['11-volley-control.js', " if (typeof pfBlend === 'function' && PF.bl) pfBlend(dt);", ''],
  ['09-replay.js', `if (${GUARD}) return PF_C.fov; `, ''],
  ['09-replay.js', `  if (${GUARD} && !walk.hold && !walk.setAim && !walk.air) { pfLook(dx * sens); return; }   /* 手感試玩版：拖＝畫面左右看；瞄準、空中照舊 */\n`, ''],
  ['09-replay.js', `if (${GUARD} && e.pointerType === 'touch' && TOUCH.aim) return;   /* 新手感：按著「扣」時別根手指放開不算放開扣球 */ `, ''],
  ['09-replay.js', `if (${GUARD} && e.pointerType === 'touch' && (TOUCH.aim || TOUCH.setId != null)) return; `, ''],
  ['17-touch.js', ` && !(${GUARD} && !(walk.setAim && !walk.setAim.shot))`, ''],
  ['17-touch.js', `, kx = ${GUARD} ? k * 1.6 : k`, ''], ['17-touch.js', '(e.clientX - p.mx) * kx', '(e.clientX - p.mx) * k'],
  ['17-touch.js', " const fb = $('tfeel'); if (fb) { fb.hidden = !on || !pfShow(); const t = pfLabel(); if (fb.dataset.k !== t) fb.textContent = fb.dataset.k = t; }", ''],
  ['07-z-bonk.js', `((typeof okCam === 'function' && okCam()) || (${GUARD}))`, "typeof okCam === 'function' && okCam()"],
];
const plain = { ...files }; delete plain[PF_FILE];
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
    LOBBY_MODE: false, TRIAL: false, TEACH: null, PHONE_VIEW: true, PHONE_DIRECT: true, draggedCart: null, reachState: null, balls: [], pose: 'hold', targetMark: { visible: false }, hands: { visible: false, position: new THREE.Vector3() }, skill: {},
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
  if (src[PF_FILE]) { const L = run(`${PF_SRC}\nreturn { PF, PF_C, pfGate, pfMatch, pfThird, pfCam, pfShow, pfLabel, pfTap, pfBusy, pfSnap, pfCut, pfStep, pfLook, pfSetStart, pfBody, pfRun, pfPlace, pfBlend };`); Object.assign(E, L); }
  E.camera.rotation.order = 'YXZ';
  return { E: P, raw: E, T, log, blank, run };
}
const newOn = (over) => { const w = world(files, over); w.E.PF.test = w.E.PF.want = w.E.PF.on = true; return w; };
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
    for (const h of [T0, 'localhost', '127.0.0.1']) assert.equal(G(h, '?feel=1', false, '1'), null, '平板、電腦沒有');
    for (const h of ['localhost', '127.0.0.1']) { assert.equal(G(h, '', true, '1'), null); assert.equal(G(h, '?feel=2'), null); assert.equal(G(h, '?feel=10'), null); assert.equal(G(h, '?a=1&feel=1'), true); assert.equal(G(h, '?feel=0', true, '1'), false); }
    assert.match(files['17-touch.js'], /pfGate\(location\.hostname, location\.search, PHONE_DIRECT, sv\)/);
    assert.match(files['11-y-one-key.js'], /var OK_OPEN = false;/); assert.match(fs.readFileSync(path.join(root, 'js/settings.js'), 'utf8'), /OK_OPEN = false/);
    pass('只有測試站網址＋手機才有；正式站、帶編號的網址、平板、電腦、本機沒加 ?feel= 都沒有；四顆鍵玩法還是關著');
  }

  { // 按鈕
    const w = newOn(), { E } = w; E.TP.manual = null; E.VBSettings.values.third = false;   // 手機開賽＝第一人稱
    assert(E.pfShow(), '第一人稱也看得到按鈕'); assert.equal(E.pfLabel(), '手感 舊'); assert(!E.pfCam());
    assert.equal(E.pfTap(), true); assert.equal(E.TP.manual, true); assert(E.pfCam()); assert.equal(E.pfLabel(), '手感 新');
    E.pfTap(); assert.equal(E.TP.manual, true, '第三人稱按＝只換手感'); assert.equal(E.pfLabel(), '手感 舊'); E.pfStep(1 / 60); assert(!E.pfCam()); E.pfTap(); E.pfStep(1 / 60); assert(E.pfCam());
    E.TP.manual = false; assert.equal(E.pfLabel(), '手感 舊', '按「視角」回第一人稱：沒在用，字要是舊'); assert(!E.pfCam()); assert(E.pfShow());
    E.TP.manual = true; for (const k of ['paused']) { E.walk[k] = true; assert.equal(E.pfLabel(), '手感 新', '暫停時字不跳'); E.walk[k] = false; } E.RP.on = true; assert.equal(E.pfLabel(), '手感 新', '重播時字不跳'); E.RP.on = false;
    E.ROOM_VIEW.rule = 'first'; assert(!E.pfShow(), '房主規定第一人稱：收起來'); assert(!E.pfCam()); E.ROOM_VIEW.rule = 'third'; E.TP.manual = false; assert(E.pfShow() && E.pfCam()); E.pfTap(); assert.equal(E.PF.want, false, '規定第三人稱：照樣換新舊'); E.ROOM_VIEW.rule = 'free'; E.TP.manual = true;
    for (const [m, f, g] of [['觀戰', (e) => { e.vmTeamOf = () => -1; }], ['不在比賽', (e) => { e.VM.on = false; }], ['大廳', (e) => { e.LOBBY_MODE = true; }], ['體驗場', (e) => { e.TRIAL = true; }], ['教學', (e) => { e.TUT_COACH.id = 'recv'; }], ['練習', (e) => { e.TUT_COACH.drill = {}; }]]) { const q = newOn().E; assert(q.pfShow() && q.pfCam()); f(q); assert(!q.pfShow() && !q.pfCam(), m + '：沒有按鈕、不能開著'); }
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
    { const { E, T } = newOn(); const go = (k, j) => { E.walk.joy = j; for (let i = 0; i < k; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); } };   // 拖了以後：推著不轉回、放開 1.5 秒才慢慢轉回、做動作中不轉
      go(1, { x: 0, y: 0 }); E.pfLook(0.8); go(300, { x: 0, y: -1 }); near(E.PF.off, -0.8, 1e-12, '推著搖桿不轉回'); E.pfLook(0); E.walk.setAim = {}; go(200, { x: 0, y: 0 }); near(E.PF.off, -0.8, 1e-12, '瞄準中不轉回'); E.walk.setAim = null; E.pfLook(0); go(80, { x: 0, y: 0 }); near(E.PF.off, -0.8, 1e-12, '1.5 秒內不轉回');
      let mx = 0, o = E.PF.off; for (let i = 0; i < 400; i++) { go(1, { x: 0, y: 0 }); mx = Math.max(mx, Math.abs(E.PF.off - o) * 60); o = E.PF.off; } assert(mx <= 0.9 + 1e-9 && Math.abs(o) < 0.02, '慢慢轉回'); }
    pass('方向：推著搖桿 600 格、球繞著人飛，搖桿和畫面的方向完全不動；球場轉 0／37／90 度、兩邊都朝網子；拖過以後放開才慢慢轉回');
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
    { // 落地、撲救起來不往前衝
      const { E, T } = newOn(); E.walk.x = 9; const st = () => { const x = E.walk.x, z = E.walk.z; T.t += 1000 / 60; E.updateWalk(1 / 60); return Math.hypot(E.walk.x - x, E.walk.z - z) * 60; };
      E.walk.joy = { x: 0, y: -1 }; E.walk.joyRun = true; for (let i = 0; i < 40; i++) st(); E.vbJump('attack'); for (let i = 0; i < 8; i++) st(); assert(E.walk.air); const va = Math.hypot(E.walk.air.vx, E.walk.air.vz); E.walk.joy = { x: 0, y: 0 }; while (E.walk.air) st(); for (let i = 0; i < 10; i++) assert(st() <= va + 0.05, '落地不衝');
      E.walk.dive = { t: 0, vx: -4, vz: 0 }; E.walk.diveFish = false; while (E.walk.dive || E.walk.down > 0) st(); for (let i = 0; i < 10; i++) assert(st() < 0.05, '起來不衝'); }
    { // 放開搖桿：自動跑去舉、接還是會跑（輔助拿到的是搖桿原本的速度）
      const { E } = newOn(); let got = null; E.vbManualSetMove = (x, z) => { got = [x, z]; return [1.5, 0]; }; E.PF.v = [2.6, 0]; E.updateWalk(1 / 60); E.PF.v = [2, 0]; const x0 = E.walk.x; E.updateWalk(1 / 60); assert.deepEqual(got.map((v) => v + 0), [0, 0]); assert(E.walk.x > x0 + 1.5 / 60 - 1e-9, '輔助的速度另外加'); }
    pass('起步、煞車：60／30／20 格第一格就 1 m/s、0.11 秒內到走路速度、0.11 秒內停、不超速；walk.vel 照舊；頂牆回頭不黏、落地和撲救起來不衝、自動跑位照舊');
  }

  { // 同一個姿勢打出去一樣
    const shot = (w, k) => { const { E, log } = w, R = seedOf(77 + k), W = E.walk; log.length = 0; W.x = 1.2 + R() * 5; W.z = R() * 6 - 3; W.yaw = Math.PI / 2 + R() * 1.6 - 0.8; W.pitch = R() * 1.2 - 0.7; W.vel = [R() * 4 - 2, R() * 4 - 2]; W.recvTilt = R() - 0.5; W.contactUntil = 0; W.recv = null; W.air = k % 2 ? { y: 0.6, vx: 0, vz: 0, t: 0.4, hs: 3 } : null; E.camera.position.set(W.x, 1.62 + (W.air ? 0.6 : 0), W.z); E.balls.length = 0;
      const H = E.vbHand(), b = ballAt(E, [H.x + R() * 0.3, H.y + R() * 0.3, H.z], [R() * 6, -4, R() * 4]); const rs = seedOf(500 + k), mr = Math.random; Math.random = rs; E.rkGauss = () => rs() - 0.5; E.gameRandom = rs;
      try { E.vbHitAttack(b, 0.2 + R() * 0.3, k % 5 === 0, k % 2 ? 0.8 : null); const [fx, fz] = E.vbFwd(); const c = ballAt(E, [W.x + fx * 0.5, 0.95, W.z + fz * 0.5], [R() * 14, -5, R() * 6]); E.vbDoReceive({ b: c, dx: fx * 0.5, dz: fz * 0.5, pcx: W.x + fx * 0.5, pcz: W.z + fz * 0.5 }, k % 3 === 0, 20 + R() * 20); } finally { Math.random = mr; }
      const S = E.vbManualSetShot(k % 4 === 0, R() * 0.7), A = E.vbManualSetAssist(E.vbManualSetHand(), S); return { log: [...log], S, A: JSON.stringify(A) }; };
    let launches = 0; for (let k = 0; k < 80; k++) { const a = shot(world(plain), k), w = newOn(); w.E.pfStep(1 / 60); const b = shot(w, k); assert(w.E.pfCam()); assert.deepEqual(b, a, '第 ' + k + ' 球'); launches += a.log.filter((q) => q[0] === 'launch').length; assert(a.log.every((q) => q.every((v) => typeof v !== 'number' || Number.isFinite(v)))); }
    assert.equal(launches, 160); pass('同一球：站的位置、方向、高低一樣時，扣、吊、接、撲、舉打出去的球新舊完全一樣（各 80 球）');
  }

  { // 陀螺儀只在瞄準時
    const src = files['17-touch.js'], i = src.indexOf('  const gyroFree = () =>'), body = src.slice(i, src.indexOf(';\n', i) + 1);
    const { E, run } = newOn(); E.document = { body: { classList: { contains: () => false } }, querySelector: () => null }; const free = run(body.replace('const gyroFree =', 'return') + '');
    for (const [m, s, want] of [['跑', {}, false], ['接', { recv: { hold: true } }, false], ['攔', { air: { block: true } }, false], ['扣球放開以後', { air: {}, swing: { t: 0 } }, false], ['撲', { dive: {} }, false], ['舉球瞄準', { setAim: { shot: false } }, true], ['舉出去以後', { setAim: { shot: true } }, false]]) { Object.assign(E.walk, { recv: null, air: null, swing: null, dive: null, setAim: null }, s); assert.equal(free(), want, m); E.PF.on = false; assert.equal(free(), true, '舊手感照舊：' + m); E.PF.on = true; }
    assert.match(src, /if \(GYRO\.on\) \{   \/\/ 按住「扣」瞄準：照原本的\n/); pass('陀螺儀：新手感只有按住扣、按住舉時轉手機有用；舊手感照舊');
  }

  { // 按著扣，搖桿的手指放開：不能提早揮
    const src = files['09-replay.js'], pick = (a) => { const i = src.indexOf(a); assert(i > 0, a); return src.slice(i, src.indexOf('\n', i)); };
    const on = {}, { E, run } = newOn(); E.addEventListener = (t, f) => { on[t] = f; }; let rel = 0, can = 0; E.vbPointerRelease = () => rel++; E.vbManualSetCancel = () => can++;
    run(pick("addEventListener('pointerup', (e) => { if (typeof pfCam")); run(pick("addEventListener('pointercancel', (e) => { if (typeof pfCam"));
    const up = { button: 0, pointerType: 'touch' }; E.TOUCH.aim = { view: true }; E.walk.charge = {}; on.pointerup(up); on.pointercancel(up); assert.deepEqual([rel, can], [0, 0]); assert(E.walk.charge); E.TOUCH.aim = null; E.TOUCH.setId = 3; on.pointercancel(up); assert.equal(can, 0); E.TOUCH.setId = null; on.pointerup(up); on.pointercancel(up); assert.deepEqual([rel, can], [1, 1]);
    E.PF.on = false; E.TOUCH.aim = {}; on.pointerup(up); assert.equal(rel, 2, '舊手感照舊'); pass('按著扣時別根手指放開不會提早揮；沒按扣、舊手感照舊');
    console.log('NOTE 舊手感（正式站也是）：按著「扣」時搖桿的手指放開，window 的 pointerup 會呼叫 vbPointerRelease（提早揮）——要用真的手指再確認');
  }

  { // 換新舊：做動作中先等；接得順；dt＝0 不出錯
    const w = world(files), { E, T } = w, cam = E.camera; E.PF.test = true; E.walk.joy = { x: 0, y: 0 }; E.walk.yaw = 2.6; const snap = () => { cam.updateMatrixWorld(true); E.VIEW_SNAP.inv.copy(cam.matrixWorldInverse); E.VIEW_SNAP.pos.copy(cam.position); E.VIEW_SNAP.f = 1; };
    cam.position.set(9, 2.5, 2); cam.lookAt(0, 1, -3); snap();
    E.walk.air = { vx: 0, vz: 0, y: 1, block: false }; E.pfTap(); assert.equal(E.pfLabel(), '手感 新', '字馬上換'); for (let i = 0; i < 20; i++) { T.t += 16; E.pfStep(1 / 60); assert(!E.pfCam(), '空中先不換'); } E.walk.air = null; E.pfStep(0); assert(E.pfCam(), '落地才換'); near(E.PF.yaw, 2.6, 1e-9, '從原本看的方向開始');
    let mp = 0, ma = 0; const lp = cam.position.clone(), lq = cam.quaternion.clone(); const draw = (dt) => { E.pfPlace(dt, id, id); E.pfBlend(dt); snap(); mp = Math.max(mp, cam.position.distanceTo(lp)); ma = Math.max(ma, cam.quaternion.angleTo(lq)); lp.copy(cam.position); lq.copy(cam.quaternion); };
    draw(0); near(mp, 0, 1e-9, 'dt＝0 不動'); for (let i = 0; i < 400; i++) { T.t += 1000 / 60; E.pfStep(1 / 60); E.pfBody(1 / 60); draw(1 / 60); } assert(mp < 0.5 && ma * D2 < 8, `接得順：每格最多 ${mp.toFixed(2)} 公尺、${(ma * D2).toFixed(1)} 度`); assert(Math.abs(E.PF.off) < 0.1, '放開搖桿慢慢轉回網子');
    E.pfLook(0.5); E.pfStep(1 / 60); const y = E.PF.yaw; E.walk.setAim = { shot: false }; E.pfTap(); E.pfStep(1 / 60); assert(E.pfCam(), '舉球中先不換'); E.walk.setAim = null; E.pfStep(1 / 60); assert(!E.pfCam()); near(E.walk.yaw, y, 0.02, '換回舊的看同一邊'); assert(E.PF.bl); assert.equal(E.pfRun(1, 0, 0.016), null);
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
    for (const asp of [1.78, 2.16]) for (const [k, [min, mk]] of Object.entries(S)) { R = seedOf(7); let all = 0, tot = 0;
      for (let i = 0; i < 50; i++) { const q = mk(), { E, T } = newOn(), cam = E.camera; cam.fov = E.PF_C.fov; cam.aspect = asp; cam.updateProjectionMatrix(); E.walk.x = q.m[0]; E.walk.z = q.m[1]; const ix = cl(16.7), iz = cl(13.2); for (let j = 0; j < 30; j++) { E.pfStep(1 / 60); E.pfPlace(1 / 60, ix, iz); } const b = ballAt(E, q.at(0), q.v(0));
        const see = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(cam.matrixWorldInverse), s = v.clone().applyMatrix4(cam.projectionMatrix); return v.z < -0.3 && Math.abs(s.x) < 0.98 && Math.abs(s.y) < 0.98; };
        for (let t = 0; t < q.T; t += 1 / 60) { T.t += 1000 / 60; b.m.position.set(...q.at(t)); b.v.set(...q.v(t)); if (q.go) { const dx = q.go[0] - E.walk.x, dz = q.go[1] - E.walk.z, d = Math.hypot(dx, dz), s = Math.min(q.sp || 2.6, d * 5); if (d > 0.02) { E.walk.x += dx / d * s / 60; E.walk.z += dz / d * s / 60; } }
          E.pfStep(1 / 60); E.pfPlace(1 / 60, ix, iz); cam.updateMatrixWorld(true); tot++; if (see(...b.m.position.toArray()) && see(E.walk.x, 1.7, E.walk.z) && see(E.walk.x, 0.5, E.walk.z) && see(0, 2.43, Math.max(-4.5, Math.min(4.5, E.walk.z)))) all++; } }
      assert(all / tot >= min, `${k}（${asp}）只有 ${(100 * all / tot).toFixed(1)}% 看得到球、自己、網子`); out.push(`${k} ${(100 * all / tot).toFixed(0)}%`); }
    pass('鏡頭：球、自己、網子同時看得到——' + out.join('、'));
  }

  { // 發球：真的每張場地的走路範圍和鏡頭邊界，自己和手上的球都在畫面裡
    const vm = require('node:vm'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); }, F = files, c = vm.createContext({ Math, RADIUS: 0.32, MAPX: { kind: 'beach' }, BALL_OPEN: { on: true, sand: true }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) });
    vm.runInContext(cut(F['03-z-map-scene.js'], 'const MAP_SEA_Y', '// 地形（') + cut(F['03-z-map-arena.js'], 'const ARENA_X', 'const ARENA_HIDE') + cut(F['03-z-map-arena.js'], 'function arenaClamp(', 'const ARENA_SEGS') + F['03-z-map-snow.js'].match(/const SNOW_SOLID = [^\n]*\n/)[0] + cut(F['03-z-map-snow.js'], 'function snowWalkClamp(', '\n}\n') + '\n}\n' + cut(F['03-z-map-paddy.js'], 'function paddyWalkClamp(', '\n}\n') + '\n}\n', c);
    const out = [];
    for (const [kind, [mx, mz]] of Object.entries({ arena: [23, 18], beach: [23, 21], snow: [27, 21], paddy: [18, 13], hall: [16, 8] })) {   // 練球室查到離網 16 公尺、旁邊 8 公尺（能發球的地方是 14、4.5）；背貼著牆時鏡頭沒地方退
      c.MAPX.kind = kind; c.BALL_OPEN.on = kind !== 'hall'; c.BALL_OPEN.sand = kind !== 'arena' && kind !== 'hall'; const hall = kind === 'hall', cb = hall ? null : c.mapCamBox(), B = cb ? [-cb[0], cb[0], cb[1], cb[2]] : [-17, 17, -13.5, 13.5], ix = (x) => Math.max(B[0] + 0.3, Math.min(B[1] - 0.3, x)), iz = (z) => Math.max(B[2] + 0.3, Math.min(B[3] - 0.3, z));
      let k = 0; for (const asp of [16 / 9, 2.16]) { const { E } = newOn(); E.mapCamLow = (x, z) => c.mapCamLow(x, z); E.camera.fov = E.PF_C.fov; E.camera.aspect = asp; E.camera.updateProjectionMatrix(); E.walk.hold = {};
        for (const sg of [1, -1]) for (let x0 = 9.1; x0 <= mx; x0 += 0.5) for (let z0 = -mz; z0 <= mz; z0 += 0.5) { const [x, z] = hall ? [sg * x0, z0] : c.mapWalkClamp(sg * x0, z0); if (Math.abs(x) < 9.1 || (kind === 'arena' && Math.abs(x) >= 21)) continue;
          E.VM.sg = sg; Object.assign(E.walk, { x, z, yaw: Math.atan2(x, z), pitch: -0.21 }); E.PF.live = false; E.PF.fp = false; E.pfStep(1 / 60); E.pfPlace(0, ix, iz); E.camera.updateMatrixWorld(true); const y = E.walk.yaw;
          for (const p of [[x, 1.4, z], [x - Math.sin(y) * 0.36, 1.22, z - Math.cos(y) * 0.36]]) { const v = new THREE.Vector3(...p).applyMatrix4(E.camera.matrixWorldInverse), s = v.clone().applyMatrix4(E.camera.projectionMatrix); assert(v.z < -0.3 && Math.abs(s.x) < 1 && Math.abs(s.y) < 1, `${kind}：站在 ${x.toFixed(1)}, ${z.toFixed(1)} 看不到自己或手上的球`); } k++; } }
      assert(k > 300, kind + ' 真的有試'); out.push(kind + ' ' + k); }
    pass('發球：每張場地底線後面都看得到自己和手上的球（站法 ' + out.join('、') + '）');
  }
  console.log(`${n} 條都過`);
})().catch((e) => { console.error(e); process.exit(1); });
