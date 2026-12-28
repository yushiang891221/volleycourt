// 12-25 使用者「常常會發生人穿過網子的問題 我覺得這個要嚴查」：不管哪個功能挪人，都不能從網子中間穿過去
//   一、共用關卡 engine/rules.js netGate（亂走很多步）；二、自己：真的跑 updateWalk、collide、vbBodyPush（從原始碼抽出來，其他用空殼），每一條會挪人的路各跑很多次；
//   三、別人和電腦在我畫面上的補間；四、電腦球員（伺服器的比賽核心）；五、柱子外側繞過去救球、換邊、站回定位照舊可以
// 用法：node tests/verify-net-gate.mjs；加 --old＝把最後那一關拿掉，看得出原本哪幾條路會過網（要抓得到）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const OLD = process.argv.includes('--old'), root = fileURLToPath(new URL('..', import.meta.url)), read = f => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n'), load = f => import(pathToFileURL(path.join(root, f)).href);
const acorn = createRequire(path.join(root, 'server/package.json'))('acorn'), { netGate, netCross } = await load('engine/rules.js');
let seed = 20251225; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), R = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];
const bad = {}, runs = {}, note = (k, n) => { runs[k] = (runs[k] || 0) + 1; if (n) bad[k] = (bad[k] || 0) + 1; };

// ---- 一、共用關卡
{
  const nets = [[0, -5.5, 0, 5.5]]; let round = 0;
  for (let k = 0; k < 400; k++) { let x = R(-3, 3) || 1, z = R(-7, 7); if (Math.abs(x) < 0.4) x = 0.4;
    for (let i = 0; i < 500; i++) { const nx = x + R(-0.9, 0.9), nz = z + R(-0.9, 0.9), q = netGate(x, z, nx, nz, nets, 0.32) || [nx, nz];
      assert(!netCross(x, z, q[0], q[1], nets), `穿過去了 ${[x, z, nx, nz, q]}`); if (Math.abs(q[1]) < 5.4) assert(Math.abs(q[0]) >= 0.319, '不能站在網子上'); if (x * q[0] < 0) { round++; assert(Math.max(Math.abs(z), Math.abs(q[1])) > 5.4, '只能從柱子外面過'); } [x, z] = q; if (Math.abs(x) > 4) x *= 0.9; if (Math.abs(z) > 8) z *= 0.9; } }
  assert(round > 50, '柱子外側要過得去'); assert.equal(netGate(2, 0, 1.5, 0.3, nets, 0.32), null, '沒碰到網子就不動'); console.log('PASS 共用關卡 20 萬步：沒有一步穿過網子，柱子外側繞過去', round, '次');
}
// ---- 抽真的程式：認得的名字用真的，其他給空殼
const src = Object.fromEntries(['01-state', '05-walk', '06-interact', '07-net', '07-z-net-gate', '07-z-result-hi5', '11-volley-control', '12-match-2v2', '13-match-6v6'].map(f => [f, read(`src/gym/game/${f}.js`)]));
const want = new Set('sizeOf solidSegs collide updateWalk toWorldOf toLocalOf vbBodyPush BODY_PREV jumpY vbServeZone emoMove emoAiTo EMO_NET emoSide emoSegs emoNet emoKeep rhXZ NGATE ngNets netGateMe netGateView netGateStep netPeerSnapshot netPeerSample netJumpAnchor netPeerPlayback NET_SM vmAiSnapshot vmAiAt vmAiPlayback vmAiJumpHeight vmL vmW vmSide vmTeamOf vmPlaceMeBack EYE RADIUS'.split(' '));
let code = '', got = new Set();
for (const s of Object.values(src)) for (const n of acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body) {
  if (n.type === 'FunctionDeclaration' && want.has(n.id.name)) { got.add(n.id.name); code += s.slice(n.start, n.end) + '\n'; }
  if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (want.has(d.id.name)) { got.add(d.id.name); code += 'var ' + s.slice(d.start, d.end) + ';\n'; }
}
assert.deepEqual([...want].filter(w => !got.has(w)), [], '要抽的程式都找得到');
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { Object.assign(this, { x, y, z }); return this; } copy(p) { return this.set(p.x, p.y, p.z); } clone() { return new V3(this.x, this.y, this.z); } add(p) { this.x += p.x; this.y += p.y; this.z += p.z; return this; } multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; } distanceTo(p) { return Math.hypot(this.x - p.x, this.y - p.y, this.z - p.z); } length() { return Math.hypot(this.x, this.y, this.z); } }
function world({ rot = 0, open = false } = {}) {
  let clock = 1e5; const court = { id: 'c', type: 'vb', x: R(-3, 3), z: R(-3, 3), rot }, av = (x, z) => ({ g: { position: new V3(x, 0, z), visible: true, rotation: {} }, body: { position: new V3() } });
  const W = { Math, Object, Number, Array, Set, Map, WeakMap, String, JSON, Infinity, NaN, undefined, isNaN, console, globalThis: {}, window: {}, navigator: {}, document: undefined, performance: { now: () => clock }, netGate, netCross,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), THREE: { Vector3: V3 }, state: { items: [court] }, CAT: { vb: { court: 'vb', w: 24, d: 15 } }, STOW: new Set(), BALL_OPEN: { on: open, sand: open }, blockers: () => [], solidBoxes: () => [], hallBounds: () => ({ x0: -14, x1: 14, z0: -14, z1: 14 }), mapWalkClamp: (x, z) => [x, z], practiceCarts: new Map(),
    walk: { on: true, x: 0, z: 0, yaw: 0, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, off: new Set(), lastF: 1e12, lastZ: 1e12, vel: [0, 0] }, camera: { position: new V3(), rotation: { set() {} }, fov: 60, updateProjectionMatrix() {} }, targetMark: {}, VM: { on: true, c: court, sg: -1, phase: 'rally', team: [['me', 'm1'], ['o1', 'o2']], ai: new Map(), wire: {} }, NET: { on: true, me: 'me', peers: new Map() }, VB: { shake: 0, ts: 1 }, RP: { on: false }, CW: { on: false }, EMO: { dt: 1 / 60 }, RH: { on: false, groups: [] }, SETM: {}, OK1: {}, STA: { v: 1 }, FP_HIT: { pitch: 0, roll: 0 }, LAND_EASE_ON: false, TRIAL: false, TEACH: null, RoomChat: { isOpen: false }, VBSettings: { values: {} },
    draggedCart: null, reachState: null, balls: [], hands: {}, skill: {}, JUMP_G: 9.8, SRV_ID: 'srv', pose: '', V6_BASE: [], CourtFormations: { home: () => [3, 0] }, walkFov: () => 60, staGame: () => true, staSprint: r => r, vmMe: () => 'me', vmIsPractice: () => false, okCam: () => false, okOn: () => false, vbManualSetMove: () => null, vbAssist: () => null, emoKeyWalk: () => false, funWalkVel: () => null, pcRaw: (x, z) => [x, z], vbCourt: () => { const [lx, lz] = P.toLocalOf(court, W.walk.x, W.walk.z); return { c: court, lx, lz }; }, fxRandom: () => 0.5, netLat: () => 0.05, netFast: () => true, netQuiet: () => false, roomSideOf: () => null, roomSpectator: () => false };
  const P = new Function('S', `with (S) { ${code}; return { ${[...want].join(', ')} }; }`)(new Proxy(W, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : k in t ? t[k] : () => undefined }));
  if (OLD) { P.netGateMe = () => {}; P.netGateStep = () => {}; }
  return { W, P, court, av, nets: [[...P.toWorldOf(court, 0, -5.5), ...P.toWorldOf(court, 0, 5.5)]], tick: ms => { clock += ms; }, now: () => clock };
}
// 一條路：me＝自己；setup 放好、each 每一格動手腳。回傳有沒有哪一格從網子中間過去（或站在網子上）
function runMe(name, setup, each, { sec = 1.6, open } = {}) {
  const w = world({ rot: pick([0, 90, 37]), open }), { W, P, court, nets } = w, u = W.walk, sd = -1;   // 自己在 x<0 那半場
  const at = (lx, lz) => P.toWorldOf(court, lx, lz), dir = (dx, dz) => { const r = court.rot * Math.PI / 180; return [dx * Math.cos(r) + dz * Math.sin(r), -dx * Math.sin(r) + dz * Math.cos(r)]; }, face = (dx, dz) => { const [a, b] = dir(dx, dz); u.yaw = Math.atan2(-a, -b); };
  const place = (lx, lz) => { [u.x, u.z] = at(lx, lz); }; place(sd * R(0.35, 1.2), R(-4, 4)); face(1, R(-0.8, 0.8)); const mate = (id, lx, lz) => { const a = { id, team: 0, av: w.av(...at(lx, lz)), y: 0 }; [a.x, a.z] = [lx, lz]; W.VM.ai.set(id, a); return a; };
  const X = { w, W, P, u, sd, at, dir, face, place, mate, i: 0, tele: false }; setup?.(X); W.camera.position.set(u.x, 1.6, u.z); P.netGateMe(); const fps = pick([20, 30, 60, 60, 144]), dt = 1 / fps; let hit = false, p = [u.x, u.z];
  for (let i = 0; i < sec * fps; i++) { X.i = i; X.t = i * dt; X.dt = dt; X.tele = false; w.tick(1000 * dt); W.EMO.dt = dt; X.pre = false; each?.(X, 'before'); P.updateWalk(dt); P.netGateMe(); if (netCross(...p, u.x, u.z, nets) && !X.tele) hit = true; const s = [u.x, u.z]; each?.(X, 'after'); P.netGateStep(dt);
    const [lx, lz] = P.toLocalOf(court, u.x, u.z); if (!X.tele && (netCross(...p, u.x, u.z, nets) || netCross(...s, u.x, u.z, nets) || Math.abs(lz) < 5.2 && Math.abs(lx) < 0.12)) hit = true; p = [u.x, u.z]; }
  note(name, hit); return X;
}
const go = X => { X.W.walk.keys = new Set(['w', ...(rnd() < 0.3 ? [pick(['a', 'd'])] : [])]); }, N = 250;
const jump = (X, sp, kind) => { const [a, b] = X.dir(sp, R(-1, 1)); X.u.air = { y: 0.05, vy: R(3.6, 5), g: 9.8, t: 0, vx: a, vz: b, block: kind === 'block' }; };
const paths = {
  '走路': [go], '衝刺': [X => { go(X); X.u.keys.add('shift'); }], '點地板走過去': [X => { X.u.target = X.at(R(0.5, 4), R(-3, 3)); }],
  '助跑扣球往前跳、落地': [X => { go(X); jump(X, R(2, 4.2)); }], '攔網跳、落地': [X => { X.place(X.sd * R(0.1, 0.5), R(-4, 4)); go(X); jump(X, R(0, 2), 'block'); }],
  '魚躍撲救＋滑行': [X => { const [a, b] = X.dir(R(4, 6.9), R(-2, 2)); X.u.dive = { t: 0, vx: a, vz: b }; X.u.diveFish = true; }, (X, k) => { if (k === 'after' && X.u.dive && X.u.dive.t > 0.45) { X.u.slideV = [X.u.dive.vx, X.u.dive.vz]; X.u.dive = null; X.u.down = X.u.down0 = 0.75; } }],
  '側撲＋滾一圈': [X => { const [a, b] = X.dir(R(3, 6), R(-3, 3)); X.u.dive = { t: 0, vx: a, vz: b }; X.u.diveFish = false; X.rv = X.dir(1, R(-0.5, 0.5)); }, (X, k) => { if (k === 'after' && X.u.dive && X.u.dive.t > 0.45) { X.u.rollV = [...X.rv, 4]; X.u.dive = null; X.u.down = X.u.down0 = 1.2; } }],
  '被撞飛': [X => { const [a, b] = X.dir(3, R(-1, 1)); X.u.knock = { vx: a, vz: b, t: 0.3 }; }],
  '站在隊友和網子中間被推開': [X => { X.place(X.sd * R(0.32, 0.55), R(-4, 4)); X.q = X.mate('m1', X.sd * R(0.6, 1.1), X.P.toLocalOf(X.w.court, X.u.x, X.u.z)[1] + R(-0.25, 0.25)); X.v = R(0.3, 5); }, (X, k) => { if (k === 'before') { X.q.x = Math.min(-0.35, X.q.x + X.v * X.dt); X.q.av.g.position.set(X.at(X.q.x, X.q.z)[0], 0, X.at(X.q.x, X.q.z)[1]); } }],
  '兩個隊友夾著往網子擠': [X => { const z = R(-3, 3); X.place(X.sd * 0.4, z); X.a = [X.mate('m1', X.sd * 0.9, z + 0.3), X.mate('m2', X.sd * 0.9, z - 0.3)]; go(X); }, (X, k) => { if (k === 'before') for (const q of X.a) { q.x = Math.min(-0.35, q.x + 1.5 * X.dt); q.av.g.position.set(X.at(q.x, q.z)[0], 0, X.at(q.x, q.z)[1]); } }],
  '接球輔助自動跑': [X => { const v = X.dir(R(2.6, 6), 0); X.W.vbAssist = () => v; }], '冰上滑、香蕉滑倒': [X => { X.W.funWalkVel = () => X.dir(5.5, 0); if (rnd() < 0.5) { const [a, b] = X.dir(4.5, 0); X.u.dive = { t: 0, vx: a, vz: b }; } }],
  '擊掌對準站位': [X => { X.g = X.at(R(0.4, 1.5), R(-2, 2)); }, (X, k) => { if (k === 'after') X.P.emoMove('me', { x: X.g[0], z: X.g[1] }, { x: 0, z: 0 }, Math.max(0, 0.5 - X.t)); }],
  '結算圍圈走過去': [X => { X.W.VM.phase = 'over'; X.W.RH = { on: true, groups: [{ to: new Map([['me', { x: X.at(1.2, 0)[0], z: X.at(1.2, 0)[1] }]]), C: { x: 0, z: 0 } }] }; }, (X, k) => { if (k === 'after') { const o = X.P.rhXZ('me', X.u.x, X.u.z, X.dt); [X.u.x, X.u.z] = o; } }],
  '結束後自由走動': [X => { X.W.VM.on = false; go(X); X.u.keys.add('shift'); }], '沙灘雪地走路和撲': [X => { go(X); if (rnd() < 0.5) { const [a, b] = X.dir(6.5, 0); X.u.dive = { t: 0, vx: a, vz: b }; X.u.diveFish = true; } }, null, { open: true }],
};
for (const [k, [a, b, o]] of Object.entries(paths)) for (let i = 0; i < N; i++) runMe(k, a, b, o);
// 比賽中被放到定位：放到自己半場可以、放到對面不行；換邊之後新的半場可以
for (let i = 0; i < N; i++) {
  runMe('斷線回來放錯邊', X => {}, (X, k) => { if (k === 'after' && X.i === 5) { [X.u.x, X.u.z] = X.at(R(1, 6), R(-4, 4)); } });
  if (OLD) continue;
  const A = runMe('站回定位', X => X.place(-1, 1), (X, k) => { if (k === 'after' && X.i === 5) [X.u.x, X.u.z] = X.at(-11.5, 1); }), la = A.P.toLocalOf(A.w.court, A.u.x, A.u.z); assert(Math.abs(la[0] + 11.5) < 0.05, '站回發球位置照舊 ' + la);
  const B = runMe('換邊', X => X.place(-6, 2), (X, k) => { X.tele = X.i === 5; if (k === 'after' && X.i === 5) { X.W.VM.sg = 1; [X.u.x, X.u.z] = X.at(6, -2); } }), lb = B.P.toLocalOf(B.w.court, B.u.x, B.u.z); assert(lb[0] > 5.9, '換邊照舊放過去 ' + lb);
}
if (!OLD) { // 柱子外側繞過去救球
  for (let i = 0; i < 60; i++) { const X = runMe('柱子外側繞過去', X => { X.place(-1.5, 6.3); X.face(1, 0); X.W.walk.keys = new Set(['w', 'shift']); }, null, { sec: 1.2 }), [lx] = X.P.toLocalOf(X.w.court, X.u.x, X.u.z); assert(lx > 1, '從柱子外側要過得去 ' + lx); }
}
// ---- 三、別人（真人、電腦）在我畫面上：真正的人一直在他自己那邊，補間、往前推算也不能過網；網路忽快忽慢、漏包、停一下
for (let i = 0; i < N * 2; i++) {
  const w = world({ rot: pick([0, 90, 37]) }), { W, P, court, nets } = w, ai = i % 2 === 1, name = ai ? '電腦在別人畫面上' : '別人在我畫面上', at = (a, b) => P.toWorldOf(court, a, b);
  let lx = -R(0.8, 2.5), lz = R(-4, 4), vx = R(2, 4.5), y = 0, vy = 0, sendAt = 0, jumped = false; const [x0, z0] = at(lx, lz), o = ai ? { id: 'a1', team: 0, av: w.av(x0, z0), y: 0 } : { id: 'p1', buf: [], x: x0, z: z0, yaw: 0, av: w.av(x0, z0), jump: null };
  if (ai) W.VM.ai.set('a1', o); else W.NET.peers.set('p1', o); W.VM.host = false; W.VM.hostId = 'srv'; W.VM.team[0] = ['a1', 'p1', 'me']; W.walk.x = at(-6, 0)[0]; W.walk.z = at(-6, 0)[1];
  const q = [], stall = rnd() < 0.4 ? R(0.3, 1) : 9; let p = [x0, z0], hit = false;
  for (let k = 0; k < 150; k++) { const dt = 1 / 60, t = k * dt; w.tick(1000 * dt); if (!jumped && lx > -1.1) { jumped = true; vy = R(3.6, 4.8); vx *= 0.8; } if (y > 0 || vy > 0) { vy -= 9.8 * dt; y = Math.max(0, y + vy * dt); if (y === 0) { vy = 0; vx = 0; } }
    lx = Math.min(-0.35, lx + vx * dt); const real = at(lx, lz), v = lx >= -0.35 ? [0, 0] : [real[0] - p[0], real[1] - p[1]];
    if (t >= sendAt) { sendAt = t + (ai ? 0.08 : 0.066); if (rnd() > 0.1) q.push({ due: w.now() + R(20, 120) + (t > stall && t < stall + 0.5 ? 400 : 0), at: w.now(), x: real[0], z: real[1], y, vx: vx * Math.cos(court.rot * Math.PI / 180), vz: -vx * Math.sin(court.rot * Math.PI / 180) }); }
    while (q.length && q[0].due <= w.now()) { const m = q.shift(); if (ai) P.vmAiSnapshot(o, ['a1', m.x, m.z, m.y, 0, 1, 0, null, m.at / 1000], w.now()); else { if (o.last) P.netPeerSnapshot(o, { tm: m.at / 1000, x: m.x, z: m.z, y: m.y, yaw: 0, vx: m.vx, vz: m.vz, p: 0 }, w.now()); else { P.netPeerSnapshot(o, { tm: m.at / 1000, x: m.x, z: m.z, y: m.y, yaw: 0, vx: m.vx, vz: m.vz, p: 0 }, w.now()); } } }
    const g = o.av.g.position; if (ai) { const r = P.vmAiPlayback(o, dt, w.now(), g.x, g.z); g.set(r[0], 0, r[1]); } else if (o.last) { const r = P.netPeerPlayback(o, dt, w.now()); o.x = r[0]; o.z = r[1]; g.set(r[0], 0, r[1]); }
    P.netGateStep(dt); assert(Number.isFinite(g.x + g.z), name + ' 位置是數字'); if (netCross(...p, g.x, g.z, nets)) hit = true; p = [g.x, g.z]; }
  note(name, hit);
  if (!OLD && !ai && i % 10 === 0) { const r = at(4, 1); o.last = { ...o.last, x: r[0], z: r[1], y: 0 }; o.jump = null; o.buf = [{ ...o.last, t: w.now() - 1000 }]; for (let k = 0; k < 60; k++) { w.tick(16); const z = P.netPeerPlayback(o, 1 / 60, w.now()); o.x = z[0]; o.z = z[1]; o.av.g.position.set(z[0], 0, z[1]); P.netGateStep(1 / 60); } assert(P.toLocalOf(court, o.x, o.z)[0] > 3.5, '換邊之後別人真的在對面：要換過去，不能卡在網子前'); }
}
// ---- 四、電腦球員：伺服器的比賽核心，2 對 2、6 對 6，真人隊友一直從後面往網子擠
{
  const core = OLD && process.env.OLD_CORE ? process.env.OLD_CORE : 'server/match/game-core.mjs', { createGameCore } = await load(core), venue = read('server/match/venue-bs-shenjing.json'), rr = Math.random;
  for (const six of [false, true]) for (let k = 0; k < (six ? 4 : 8); k++) {
    let s = 77 + k * 131, clock = 1e5; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 77 + k; const c = g.state.items.find(i => i.type === 'vb'), n = six ? 6 : 2, row = () => Array(n).fill(null), seats = [row(), row()]; seats[0][0] = 'hum';
    g.NET.on = true; g.NET.tx = { kind: 'cf', publish() {} }; g.NET.peers.set('hum', { id: 'hum', n: 'hum', x: 0, z: 0, buf: [], last: { x: 0, z: 0, y: 0, vx: 0, vz: 0, t: clock } }); if (six) g.vm6Start(c, -1, {}, seats); else g.vmStart(c, -1, null, [], seats);
    const V = g.VM, prev = new Map(), h = g.NET.peers.get('hum'); let hits = 0, close = 0;
    for (let i = 0; i < 60 * 50; i++) { clock += 1000 / 60; const sd0 = g.vmSide(0), t = [...V.ai.values()].filter(a => a.team === 0).sort((a, b) => a.x * sd0 - b.x * sd0)[0]; if (t && i % 240 > 40) { const [x, z] = g.vmW(t.x + sd0 * 0.42, t.z + 0.05); Object.assign(h, { x, z }); h.last = { ...h.last, x, z, t: clock }; }
      const sg = V.sg; g.step(1 / 60);
      for (const a of V.ai.values()) { const q = prev.get(a.id), sd = g.vmSide(a.team); if (q && sg === V.sg && netCross(q[0], q[1], a.x, a.z, [[0, -5.5, 0, 5.5]])) hits++; if (!a.ext && a.x * sd < 0.33 && Math.abs(a.z) < 5.4) close++; prev.set(a.id, [a.x, a.z]); } }
    const nm = `電腦球員 ${six ? '6 對 6' : '2 對 2'}`; note(nm + '：穿過去', hits); note(nm + '：站到網子上', close);
  }
  // 去標誌桿外側救球的電腦，在網子兩邊被隊友往網子擠：不能過網，也不能一次被搬到柱子外面（12-13 出過的瞬移）
  for (const over of [false, true]) for (let k = 0; k < 40; k++) {
    let s = 501 + k * 17, clock = 1e5; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 501 + k; const c = g.state.items.find(i => i.type === 'vb');
    g.NET.on = true; g.NET.tx = { kind: 'cf', publish() {} }; const h = { id: 'hum', n: 'hum', x: 0, z: 0, buf: [], last: { x: 0, z: 0, y: 0, vx: 0, vz: 0, t: clock } }; g.NET.peers.set('hum', h); g.vmStart(c, -1, null, [], [['hum', null], [null, null]]);
    const V = g.VM, sd = g.vmSide(0), a = [...V.ai.values()].find(q => q.team === 0), out = k % 2 ? 1 : -1, near = over ? -0.55 : 0.4; for (let i = 0; i < 30; i++) { clock += 1000 / 60; g.step(1 / 60); }
    a.x = sd * near; a.z = out * (over ? R(4.9, 5.1) : R(1, 4.6));   /* 對面的邊線裡面本來就不准進去 */ a.vx = a.vz = 0; let far = 0, hits = 0;
    for (let i = 0; i < 40; i++) { clock += 1000 / 60; a.ext = out; a.extGo = !over; a.kt = 0.2; a.vx = a.vz = 0; const [x, z] = g.vmW(a.x + (over ? -sd : sd) * 0.3, a.z); Object.assign(h, { x, z }); h.last = { ...h.last, x, z, t: clock }; const p = [a.x, a.z]; g.step(1 / 60);
      if (netCross(p[0], p[1], a.x, a.z, [[0, -5.5, 0, 5.5]])) hits++; if (Math.hypot(a.x - p[0], a.z - p[1]) > 0.45) far++; }
    note(`救標誌桿外側的電腦被擠（${over ? '在對面' : '自己這邊'}）：穿過去`, hits); note(`救標誌桿外側的電腦被擠（${over ? '在對面' : '自己這邊'}）：瞬移`, far);
  }
  Math.random = rr;
}
for (const k of Object.keys(runs)) console.log(`${bad[k] ? '會過網' : 'ok    '}  ${k}：${runs[k]} 次裡 ${bad[k] || 0} 次`);
if (OLD) { console.log('舊版會過網的路：', Object.keys(bad).join('、') || '沒有'); process.exit(Object.keys(bad).length ? 0 : 1); }
assert.deepEqual(bad, {}, '有人穿過網子');
{ const loop = read('src/gym/game/14-loop.js'); assert(/updateWalk\(dt\); netGateMe\(\); \}/.test(loop) && loop.indexOf('netGateStep(dt)') > loop.indexOf('vm2Home();') && loop.indexOf('netGateStep(dt)') < loop.indexOf('tpBegin(dt)'), '每一格最後都要過這一關'); }
console.log('PASS net-gate');
