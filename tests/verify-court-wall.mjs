// 12-27 使用者「走進別人場地會一直閃閃閃 很像當掉一直卡卡卡 就設一道牆走不進去比賽中的場地就好」
//   沒上場的人走不進正在比賽的場地：碰到就停、貼著邊滑，不來回跳、鏡頭不閃；上場的人、代打中的人、坐著的人、打完以後都不擋
//   真的跑 updateWalk、collide、netGate 和這道牆（從原始碼抽出來，順序照 14-loop.js）。--old＝換成以前的寫法，要量得到閃
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const OLD = process.argv.includes('--old'), root = fileURLToPath(new URL('..', import.meta.url)), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const acorn = createRequire(path.join(root, 'server/package.json'))('acorn'), { netGate, netCross } = await import(pathToFileURL(path.join(root, 'engine/rules.js')).href);
let seed = 1227; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), R = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
const want = new Set('sizeOf solidSegs collide updateWalk toWorldOf toLocalOf vbBodyPush BODY_PREV jumpY vbServeZone vbServeSide NGATE ngNets netGateMe netGateView netGateStep vmL vmW vmSide vmTeamOf EYE RADIUS roomSpectator COURT_WALL roomKeepSpectatorOut'.split(' '));
let code = ''; const got = new Set();
for (const f of ['01-state', '05-walk', '06-interact', '07-net', '07-z-net-gate', '11-volley-control', '12-match-2v2']) { const s = read(`src/gym/game/${f}.js`);
  for (const n of acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body) {
    if (n.type === 'FunctionDeclaration' && want.has(n.id.name)) { got.add(n.id.name); code += s.slice(n.start, n.end) + '\n'; }
    if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (want.has(d.id.name)) { got.add(d.id.name); code += 'var ' + s.slice(d.start, d.end) + ';\n'; } } }
assert.deepEqual([...want].filter((w) => !got.has(w)), [], '要抽的程式都找得到');
if (OLD) code += 'roomKeepSpectatorOut = function () { if (!roomSpectator() || !VM.c) return; const [x,z] = vmL(walk.x,walk.z); if (Math.abs(x)<10.7 && Math.abs(z)<5.4) [walk.x,walk.z] = vmW(x,Math.sign(z || 1)*5.7); };';
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { Object.assign(this, { x, y, z }); return this; } add(p) { return this.set(this.x + p.x, this.y + p.y, this.z + p.z); } }
const chair = { id: 'r', type: 'referee', w: 0.8, d: 0.8, h: 2.2, rot: 0 };
function world({ rot = 0, me = 'w', items = [], fps = 60 } = {}) {
  let clock = 1e5; const court = { id: 'c', type: 'vb', x: 2, z: -1, rot }, set = [court, ...items];
  const W = { Math, Object, Number, Array, Set, Map, WeakMap, String, JSON, Infinity, NaN, undefined, console, globalThis: {}, window: {}, navigator: {}, performance: { now: () => clock }, netGate, netCross, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), THREE: { Vector3: V3 },
    state: { items: set }, CAT: { vb: { court: 'vb', w: 24, d: 15 }, referee: { w: 0.8, d: 0.8, h: 2.2 } }, STOW: new Set(), BALL_OPEN: { on: false }, blockers: () => [], solidBoxes: () => set.filter((i) => i.type !== 'vb'), hallBounds: () => ({ x0: -30, x1: 30, z0: -30, z1: 30 }), practiceCarts: new Map(),
    walk: { on: true, x: 0, z: 0, yaw: 0, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, off: new Set(), lastF: 1e12, lastZ: 1e12, vel: [0, 0] }, camera: { position: new V3(), rotation: { set() {} }, fov: 60, updateProjectionMatrix() {} }, targetMark: {}, VM: { on: true, c: court, sg: -1, phase: 'rally', team: [['a', 'b'], ['x', 'y']], ai: new Map(), wire: {} }, NET: { on: true, me, peers: new Map() }, VB: { shake: 0, ts: 1 }, RP: { on: false }, CW: { on: false }, EMO: { dt: 1 / 60 }, RH: { on: false }, SETM: {}, OK1: {}, FP_HIT: { pitch: 0, roll: 0 }, LAND_EASE_ON: false, TRIAL: false, TEACH: null, RoomChat: { isOpen: false }, VBSettings: { values: {} },
    draggedCart: null, reachState: null, balls: [], hands: {}, skill: {}, JUMP_G: 9.8, pose: '', walkFov: () => 60, staGame: () => true, staSprint: (r) => r, vmMe: () => me, vmIsPractice: () => false, okCam: () => false, okOn: () => false, vbManualSetMove: () => null, vbAssist: () => null, emoKeyWalk: () => false, funWalkVel: () => null, pcRaw: (x, z) => [x, z], fxRandom: () => 0.5 };
  const P = new Function('S', `with (S) { ${code}; return { ${[...want].join(', ')} }; }`)(new Proxy(W, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : k in t ? t[k] : () => undefined })), u = W.walk;
  const E = { W, P, u, court, set, put(lx, lz) { [u.x, u.z] = P.vmW(lx, lz); }, look(dx, dz) { const [a, b] = P.vmW(dx, dz), [c, d] = P.vmW(0, 0); u.yaw = Math.atan2(-(a - c), -(b - d)); }, at: () => P.vmL(u.x, u.z), back: 0, jumpMax: 0, camOff: 0,
    frame() { const a = [u.x, u.z], cam = [W.camera.position.x, W.camera.position.z]; clock += 1000 / fps; P.updateWalk(1 / fps); P.netGateMe(); P.roomKeepSpectatorOut(); P.netGateStep(1 / fps);
      const m = [u.x - a[0], u.z - a[1]], d = Math.hypot(...m); if (E.m && d > 1e-4 && m[0] * E.m[0] + m[1] * E.m[1] < -1e-8) E.back++; E.m = d > 1e-4 ? m : E.m; E.jumpMax = Math.max(E.jumpMax, d); E.camOff = Math.max(E.camOff, Math.hypot(W.camera.position.x - u.x, W.camera.position.z - u.z)); return d; } };
  return E;
}
const In = (E) => { const [x, z] = E.at(); return Math.abs(x) < 10.7 - 1e-5 && Math.abs(z) < 5.7 - 1e-5; };
// ---- 一、從四邊、各種角度、按住往裡走 3 秒
{ let back = 0, jump = 0, cam = 0, runs = 0, slid = 0;
  for (const rot of [0, 37]) for (const fps of [20, 60]) for (const [lx, lz] of [[-6, -7], [4, 7], [0, 7], [-12.5, 1], [12.5, -3], [12, 7]]) for (const deg of [0, 40]) for (const run of [false, true]) {
    const E = world({ rot, fps }); E.put(lx, lz); const a = Math.atan2(-lz * (Math.abs(lx) > 10.7 ? 0.2 : 1), -lx * (Math.abs(lz) > 5.7 && Math.abs(lx) < 10 ? 0.05 : 1)) + deg * Math.PI / 180; E.look(Math.cos(a), Math.sin(a)); E.u.keys = new Set(run ? ['w', 'shift'] : ['w']);
    let s0 = null; for (let i = 0; i < 3 * fps; i++) { E.frame(); if (!OLD) assert(!In(E), `走進去了 ${[rot, fps, lx, lz, deg]} ${E.at()}`); if (i === fps * 2) s0 = E.at(); } const s1 = E.at(); if (Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) > 0.5) slid++;
    back += E.back; jump = Math.max(jump, E.jumpMax - (run ? 4.9 : 2.6) / fps); cam = Math.max(cam, E.camOff); runs++; }
  console.log(`${OLD ? '以前' : '現在'}：走 ${runs} 趟，來回跳 ${back} 次，一格最多多跳 ${jump.toFixed(2)} m，鏡頭跟人差最多 ${cam.toFixed(2)} m，貼著邊滑 ${slid} 趟`);
  if (OLD) { assert(back > 300 && jump > 0.2, '以前的寫法要量得到閃'); process.exit(0); }
  assert.equal(back, 0); assert(jump < 0.02); assert(cam < 0.02); assert(slid > 30, '斜著走會貼著邊滑過去'); }
// ---- 二、裁判台貼著牆：停住、不抖，往外走就離開
for (const z of [5.8, 6.1, 6.5]) for (const dir of [[1, 0], [1, -0.4], [1, 0.3], [0.2, -1]]) { const E = world(); const [cx, cz] = E.P.vmW(0, z); E.set.push({ ...chair, x: cx, z: cz }); E.put(-2, 5.75); E.look(...dir); E.u.keys = new Set(['w']); for (let i = 0; i < 240; i++) { E.frame(); assert(!In(E), '裁判台旁邊擠進場內'); } assert.equal(E.back, 0, '裁判台旁邊不能抖 ' + [z, dir]);
  const a = E.at(); E.look(-1, 0.6); E.m = null; for (let i = 0; i < 120; i++) E.frame(); assert(E.at()[0] < a[0] - 1 && E.at()[1] > a[1] + 0.5, '往外走得開 ' + [z, dir, a, E.at()]); }
// ---- 二之二、底線後面站著發球的人：觀眾往他身上走只停住、不一直彈；上場的人互撞照舊彈開
for (const [me, knocks] of [['w', 0], ['a', 1]]) { const E = world({ me }), [ax, az] = E.P.vmW(-11.3, 1); E.W.VM.ai.set('b', { id: 'b', av: { g: { position: new V3(ax, 0, az) } } }); E.put(-13.5, 1); E.look(1, 0); E.u.keys = new Set(['w']); let hit = 0; for (let i = 0; i < 240; i++) { E.frame(); if (E.u.knock) hit = 1; } assert.equal(hit, knocks, '彈開只給上場的人：' + me); if (!knocks) { assert.equal(E.back, 0, '碰到發球的人不能抖'); assert(Math.abs(E.at()[0] + 11.9) < 0.05, '停在他旁邊'); } }
// ---- 三、開賽時就站在場內：一次移到場外，之後不動；旁邊有椅子就挑別的地方
for (let k = 0; k < 120; k++) { const E = world({ rot: pick([0, 90, 37]) }), lx = R(-10.6, 10.6), lz = R(-5.6, 5.6); for (const s of [-1, 1]) { const [cx, cz] = E.P.vmW(0, s * 6); E.set.push({ ...chair, id: 'r' + s, x: cx, z: cz, rot: E.court.rot }); } E.W.VM.on = false; E.put(lx, lz); for (let i = 0; i < 5; i++) E.frame(); E.W.VM.on = true; let moved = 0; for (let i = 0; i < 60; i++) if (E.frame() > 1e-6) moved++;
  assert.equal(moved, 1, '只移一次 ' + [lx, lz]); assert(!In(E)); assert(E.jumpMax < 7, '移到最近的邊'); }
// ---- 四、點場內的地板：走到邊上就停、不會一直頂著
{ const E = world(); E.put(3, 8); E.u.target = E.P.vmW(3, 0); for (let i = 0; i < 400; i++) E.frame(); assert.equal(E.u.target, null); assert(Math.abs(E.at()[1] - 5.7) < 0.05); assert.equal(E.back, 0); }
// ---- 五、不能擋到：上場的人（出去救球再回來、發球站後面、換邊、死球、換局）、代打中的人、打完以後、坐著、離線的練習
const goIn = (E, x = 3, z = 8) => { E.put(x, z); E.look(0, -1); E.u.keys = new Set(['w']); for (let i = 0; i < 150; i++) E.frame(); return In(E); };
for (const me of ['a', 'b', 'x', 'y']) for (const phase of ['serve', 'rally', 'dead', 'break']) for (const sg of [-1, 1]) { const E = world({ me }); E.W.VM.phase = phase; E.W.VM.sg = sg; const side = E.P.vmSide(E.P.vmTeamOf(me)); assert(goIn(E, side * 5), '上場的人要跑得回來'); E.u.keys = new Set(); E.W.VM.sg = -sg; E.put(-side * 5, 1); const p = E.at(); for (let i = 0; i < 30; i++) E.frame(); assert.deepEqual(E.at().map((q) => +q.toFixed(6)), p.map((q) => +q.toFixed(6)), '換邊不動他'); }
{ const E = world({ me: 'a' }); E.W.VM.ai.set('a', { id: 'a', av: { g: { position: new V3(50, 0, 50) } } }); assert(goIn(E), '電腦代打中，本人回來走得進去'); }
{ const E = world(); E.W.VM.phase = 'over'; assert(goIn(E), '打完走得進去'); } { const E = world(); E.W.VM.on = false; assert(goIn(E), '沒有比賽走得進去'); } { const E = world({ me: 'me' }); E.W.NET.on = false; assert(goIn(E), '沒連線不擋'); }
{ const E = world(); E.put(0, 5.5); E.u.sit = { x: E.u.x, z: E.u.z, eye: 2, it: {} }; const p = [E.u.x, E.u.z]; for (let i = 0; i < 30; i++) E.frame(); assert.deepEqual([E.u.x, E.u.z], p, '坐在裁判椅上不動他'); }
{ const E = world(); assert(!goIn(E)); E.W.VM.team[0][1] = 'w'; for (let i = 0; i < 60; i++) E.frame(); assert(In(E), '觀眾換成上場的人，馬上走得進去'); }
assert(/walk\.on && !held\) \{ roomKeepSpectatorOut\(\);/.test(read('src/gym/game/14-loop.js')), '每一格都要過這道牆，而且在送出位置之前');
console.log('PASS 沒上場的人走不進比賽中的場地：停住、貼邊滑、不閃；上場、代打、打完、坐著都不擋');
