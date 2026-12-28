// 12-25 盃賽準決賽「剛有發生換邊的時候我們人站在對面的場地」：換局換邊、決勝局 8 分換場，每個真人都要站到換過的那一邊
//   真的比賽核心打完一局、換場，把它送出來的訊息照順序交給每個人的網頁（真的 vmOnNet、站位、走路、不准過網那一關），
//   「你站這裡」和「場地換邊了」中間隔 0～5 格都要對；接球的、發球的、正在做動作的都試
// 用法：node tests/verify-swap-side.mjs（最後會把這次的修正拿掉再跑一次，確定抓得到）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), load = f => import(pathToFileURL(path.join(root, f)).href);
const acorn = createRequire(path.join(root, 'server/package.json'))('acorn'), { netGate, netCross } = await load('engine/rules.js'), { createAi } = await load('engine/ai.js'), { createGameCore } = await load('server/match/game-core.mjs');
const venue = read('server/match/venue-bs-shenjing.json');

// ---- 伺服器：12 個真人，把一局打完（或決勝局打到 8 分），記下換場那一刻送出的訊息
function serverSwap(kind, srvTeam) {
  let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = g.walk.z = 40;
  const c = g.state.items.find(i => i.type === 'vb'), seats = [0, 1].map(t => [0, 1, 2, 3, 4, 5].map(k => `p${t}${k}`)), out = [];
  g.vmApplyRoomRules({ count: 6, lv: 3, to: 25, bestOf: 3 }); g.NET.on = true; g.NET.tx = { kind: 'cf', publish: (t, d) => out.push({ t, d: JSON.parse(JSON.stringify(d)) }) };
  for (const id of seats.flat()) g.NET.peers.set(id, { id, n: id, x: 40, z: 40, buf: [], av: { g: { position: { x: 40, y: 0, z: 40, set() {} }, rotation: {}, visible: true }, body: { position: {}, rotation: {} } }, last: { x: 40, z: 40, y: 0, vx: 0, vz: 0, t: clock } });
  g.vm6Start(c, -1, {}, seats); const V = g.VM, tick = () => { clock += 1000 / 60; g.hostStep(1 / 60); };
  for (let i = 0; i < 5; i++) tick();
  const start = JSON.parse(JSON.stringify(V.startData)), sg0 = V.sg;
  if (kind === 'swap8') { V.sets = [1, 1]; V.setNo = 3; }
  V.srvTeam = 1 - srvTeam; if (kind === 'set') V.firstSrv = 1 - srvTeam;   // 這一分由 srvTeam 贏（決勝局贏的人接著發）；下一局由上一局先接發球的那隊先發
  V.sc = [0, 0]; V.sc[srvTeam] = kind === 'swap8' ? 7 : 24; V.phase = 'serve';
  const srv = V.rot[V.srvTeam][0]; g.netOnMessage('vm', { e: 'srvMiss' }, srv); assert(V.next, '這一分要算');
  let msgs = null; for (let i = 0; i < 60 * 45 && !msgs; i++) { out.length = 0; if (V.brk) for (const id of seats.flat()) if (!V.brk.r.has(id)) g.netOnMessage('vm', { e: 'brkR' }, id); tick(); if (V.sg !== sg0) msgs = [out.splice(0)]; }
  assert(msgs, kind + ' 要換場'); for (let i = 0; i < 6; i++) { out.length = 0; tick(); msgs.push(out.slice()); }
  return { c, start, sg0, sg: V.sg, msgs: msgs.map(q => q.map(({ t, d }) => t === 'vm' ? d : t === 'st' && d.vm ? { e: 'st', ...d.vm } : null).filter(Boolean)), srv: V.rot[V.srvTeam][0], team: V.team };
}

// ---- 網頁：真的程式，畫面、聲音給空殼
const files = ['05-walk', '06-interact', '07-net', '07-z-net-gate', '12-match-2v2', '13-match-6v6'].map(f => read(`src/gym/game/${f}.js`));
const want = 'sizeOf solidSegs collide updateWalk toWorldOf toLocalOf vbServeZone vbServeSide NGATE ngNets netGateMe netGateView netGateStep vmL vmW vmSide vmTeamOf vmNums2 vmPrepServe vmSideAt vm6GoHome vm6GoSpot vm6Apply vmOnNet emoLater EYE RADIUS'.split(' ');
let code = ''; const got = new Set();
for (const s of [read('src/gym/game/01-state.js'), ...files]) for (const n of acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body) {
  if (n.type === 'FunctionDeclaration' && want.includes(n.id.name)) { got.add(n.id.name); code += s.slice(n.start, n.end) + '\n'; }
  if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (want.includes(d.id.name)) { got.add(d.id.name); code += 'var ' + s.slice(d.start, d.end) + ';\n'; }
}
assert.deepEqual(want.filter(w => !got.has(w)), [], '要抽的程式都找得到');
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { Object.assign(this, { x, y, z }); return this; } copy(p) { return this.set(p.x, p.y, p.z); } clone() { return new V3(this.x, this.y, this.z); } }
function web(S, me, old) {
  let clock = 1e5; const c = S.c, team = S.team, el = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'classList' ? { add() {}, remove() {}, toggle() {}, contains: () => false } : k === 'dataset' || k === 'style' ? {} : () => undefined, set: (t, k, v) => { t[k] = v; return true; } });
  const walk = { on: true, x: 0, z: 0, yaw: 0, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, off: new Set(), lastF: 1e12, lastZ: 1e12, vel: [0, 0] };
  const W = { Math, Object, Number, Array, Set, Map, WeakMap, String, JSON, Infinity, NaN, undefined, isNaN, console, globalThis: {}, window: {}, navigator: {}, document: undefined, performance: { now: () => clock }, netGate, netCross, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), THREE: { Vector3: V3 }, $: el,
    state: { items: [c] }, CAT: { vb: { court: 'vb', w: 24, d: 15 } }, STOW: new Set(), BALL_OPEN: { on: true, sand: false }, blockers: () => [], solidBoxes: () => [], hallBounds: () => ({ x0: -99, x1: 99, z0: -99, z1: 99 }), mapWalkClamp: (x, z) => [x, z], practiceCarts: new Map(), walk, targetMark: {}, camera: { position: new V3(), rotation: { set() {} }, fov: 60, updateProjectionMatrix() {}, remove() {}, add() {} }, ballsGroup: { remove() {}, add() {} },
    VM: { on: true, host: false, hostId: 'srv', c, sg: S.sg0, phase: 'point', team, names: {}, ai: new Map(), role: { ...S.start.six.role }, rot: S.start.six.rot, six: true, sets: [0, 0], setNo: 1, rotN: [1, 1], sc: [0, 0], wire: { order: {} } }, NET: { on: true, me, peers: new Map(), hitBy: null }, VB: { shake: 0, ts: 1 }, ROOM: null, RP: { on: false }, CW: { on: false }, EMO: { dt: 1 / 60, later: null }, RH: { on: false, groups: [] }, SETM: {}, OK1: {}, STA: { v: 1 }, FP_HIT: { pitch: 0, roll: 0 }, LAND_EASE_ON: false, TRIAL: false, TEACH: null, RoomChat: { isOpen: false }, VBSettings: { values: {} },
    draggedCart: null, reachState: null, balls: [], hands: {}, skill: {}, JUMP_G: 9.8, SRV_ID: 'srv', pose: '', V6_NAME: {}, V6_BASE: [], walkFov: () => 60, staGame: () => true, staSprint: r => r, vmMe: () => me, vmIsPractice: () => false, funWalkVel: () => null, pcRaw: (x, z) => [x, z], okCam: () => false, okOn: () => false, vbManualSetMove: () => null, vbAssist: () => null, emoKeyWalk: () => false, vm6Idx: id => W.VM.rot.flat().indexOf(id) % 6, vmSmallCount: () => 0, vbCourt: () => null, grabBall: () => { walk.hold = {}; } };
  const G = new Proxy(W, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : k in t ? t[k] : () => undefined }); let ai; W.aiEngine = () => (ai ||= createAi(G));
  const P = new Function('S', `with (S) { ${code}; ${old ? 'vmSideAt = () => {};' : ''} return { ${want.join(', ')} }; }`)(G);
  return { W, P, frame() { clock += 1000 / 60; P.updateWalk(1 / 60); P.netGateMe(); P.netGateStep(1 / 60); } };
}
// gap：伺服器每送一個訊息，網頁先畫幾格；emote：換場那一刻正在做動作（做完才站過去）
function player(S, id, gap, emote, old) {
  const w = web(S, id, old), { W, P } = w, t = S.team[0].includes(id) ? 0 : 1, s0 = t === 0 ? S.sg0 : -S.sg0, s1 = -s0;
  [W.walk.x, W.walk.z] = P.vmW(s0 * (3 + (Number(id[2]) % 3) * 2), Number(id[2]) - 2.5); for (let i = 0; i < 3; i++) w.frame();
  let doing = emote; W.emoMineOn = () => doing;
  let want = null; for (const q of S.msgs) for (const d of q) { if (d.e === 'form' && d.spots[id]) want = d.spots[id]; if (d.e === 'serve' && d.id === id) want = [d.s * 11.5, -d.s]; P.vmOnNet(d, 'srv'); for (let i = 0; i < gap; i++) w.frame(); }
  for (let i = 0; i < 20; i++) w.frame(); doing = false; if (W.EMO.later) { const go = W.EMO.later.go; W.EMO.later = null; go(); } for (let i = 0; i < 20; i++) w.frame();
  assert(want, id + ' 要收到站位'); assert(want[0] * s1 > 0, '伺服器給的站位在換過的那一邊'); assert.equal(W.VM.sg, S.sg);
  const [x, z] = P.vmL(W.walk.x, W.walk.z); return { side: x * s1 > 0, near: Math.hypot(x - want[0], z - want[1]) < 0.05, x, z, want };
}
function all(old) {
  const bad = []; let n = 0;
  for (const kind of ['set', 'swap8']) for (const srvTeam of [0, 1]) { const S = serverSwap(kind, srvTeam); assert.equal(S.sg, -S.sg0);
    for (const id of S.team.flat()) for (const gap of [0, 1, 2, 5]) for (const emote of id === S.srv ? [false] : [false, true]) { n++; const r = player(S, id, gap, emote, old); if (!r.side || !r.near) bad.push(`${kind === 'set' ? '換局' : '8 分換場'} ${id}${id === S.srv ? '（發球）' : ''} 隔 ${gap} 格：站在 ${r.x.toFixed(1)}, ${r.z.toFixed(1)}，要在 ${r.want}${r.side ? '' : '（對面！）'}`); } }
  return { n, bad };
}
const now = all(false); assert.deepEqual(now.bad, [], '換邊後有人站錯'); console.log(`PASS 換局、8 分換場：${now.n} 次，每個人都站到換過的那一邊`);
const old = all(true), wrong = old.bad.filter(x => x.includes('對面')); assert(wrong.length > 0, '拿掉修正要抓得到'); console.log(`PASS 拿掉修正：${old.n} 次裡 ${wrong.length} 次站在對面（例：${wrong[0]}）`);
console.log('PASS swap-side');
