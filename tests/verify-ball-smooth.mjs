// 12-25 使用者「球不順」「看回放球都不是順順的走」「觀眾觀賽的時候 球跟軌跡都沒有正常的畫 軌跡還超過球」「精華 球都一爭一爭」
//   連線時畫面上的球：每一格走的距離要跟球速對得上、不能倒退。球員、觀眾（伺服器不理觀眾送的東西，量不到延遲）、精華錄到的三種都量。
//   伺服器的球路自己算（真的 match-sync 球路），經過會忽快忽慢的網路，交給網頁真的程式（從原始碼抽出來）；只算數字、不開瀏覽器
// 用法：node tests/verify-ball-smooth.mjs；加 --src=資料夾 可以量別的版本（只印數字、不判過不過）
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), arg = process.argv.find(a => a.startsWith('--src=')), SRC = arg ? path.resolve(arg.slice(6)) : root, only = !!arg;
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8').replace(/\r\n/g, '\n'), require = createRequire(path.join(root, 'server/package.json')), acorn = require('acorn');
const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), SYNC = require('../js/match-sync.js');
const want = 'netLat vmWireInit vmWireSpin vmWireBall vmWireApply vmWireGetBall vmWireHit vmWireReceive vmWireRemoteStep vmWireRender vmNums2 netOnMessage vbTrailHead ballLift BALL_VIS vbTrailStart vbTrailAt vbTrailEnd vbTrailStep recFrame recTrail tossHandoff TOSS_SEEN tossSeen vmTeamOf'.split(' '), maybe = 'vmWireAt vmWireClock vmWireShown vmWireNow vmWireT0'.split(' ');
let code = ''; const got = new Set();
for (const f of ['01-state', '06-interact', '07-net', '09-replay', '11-volley-control', '12-match-2v2', '13-match-6v6']) { const s = read(`src/gym/game/${f}.js`); for (const n of acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body) {
  const ok = k => want.includes(k) || maybe.includes(k);
  if (n.type === 'FunctionDeclaration' && ok(n.id.name)) { got.add(n.id.name); code += s.slice(n.start, n.end) + '\n'; }
  if (n.type === 'VariableDeclaration') for (const d of n.declarations) if (ok(d.id.name)) { got.add(d.id.name); code += 'var ' + s.slice(d.start, d.end) + ';\n'; }
} }
assert.deepEqual(want.filter(w => !got.has(w)), [], '要抽的程式都找得到');
const names = [...got].join(', ');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), V3 = THREE.Vector3;

// ---- 伺服器的一球：發球→接→舉→扣→接…，每一下照物理算好球路，時間單位秒
function rally(n) {
  const L = [], K = ['bump', 'set', 'spike'], T = { serve: 0.95, bump: 1.25, set: 1.15, spike: 0.42 }, at = { serve: [-11, 2.6, 1], bump: [6.5, 0.7, -1], set: [1.2, 2.3, 0.5], spike: [1.6, 2.9, -3.2] };
  let side = 1, p = at.serve, t = 0.5, k = 'serve', a = 'x0';
  for (let i = 0; i < n; i++) { const next = i === 0 ? 'bump' : k === 'spike' ? 'bump' : K[K.indexOf(k) + 1]; if (k === 'serve' || k === 'spike') side = i === 0 ? 1 : -side;
    const q = at[next], to = [q[0] * side, q[1], q[2] + (rnd() - 0.5) * 2], d = T[k], v = [(to[0] - p[0]) / d, (to[1] - p[1]) / d + 4.9 * d, (to[2] - p[2]) / d]; L.push({ t, d, k, p, v, actor: 'x' + i, seq: i + 1 }); p = to; t += d; k = next; }
  return L;
}
const flightAt = (F, t) => { const s = t - F.t; return { p: [F.p[0] + F.v[0] * s, F.p[1] + F.v[1] * s - 4.9 * s * s, F.p[2] + F.v[2] * s], v: [F.v[0], F.v[1] - 9.8 * s, F.v[2]] }; };

// ---- 一台網頁看完一整球。who：player（量得到延遲）／watch（量不到）；net：[單程, 忽快忽慢]；late：開賽第一筆晚到多久；stall：中途卡住多久；fps；work：一格裡球更新前花多久（會變）
function run({ who, net, late = 0, stall = 0, fps = 60, work = [1, 6] }) {
  const R = rally(13), end = R.at(-1).t + R.at(-1).d - 0.15, skew = 5000 + rnd() * 9e5; let clock = 0; const perf = () => clock - skew;   // 伺服器時間＝clock，網頁時間差 skew
  const mesh = () => { const m = new THREE.Object3D(); return m; };
  const W = { Math, Object, Number, Array, Set, Map, String, JSON, Infinity, NaN, undefined, console, globalThis: { VBMatchSync: SYNC }, window: {}, document: undefined, performance: { now: perf }, VBMatchSync: SYNC, THREE, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), BALL_R: 0.105, BALL_OPEN: { on: true, sand: false }, SPIN_AX: new V3(), BALL_SPIN_STEP: 0.45, SRV_ID: 'srv', CUP_WATCH: who === 'watch', CW: { on: who === 'watch' }, netFast: () => true, netRanked: () => true, gameRandom: rnd, newBallMesh: mesh, balls: [], ballsGroup: new THREE.Group(), frameT: 0,
    NET: { on: true, me: 'me', name: 'me', lat: new Map(), peers: new Map(), tx: { publish() {} }, hitN: 0 }, VM: { on: true, host: false, hostId: 'srv', phase: 'serve', team: who === 'watch' ? [['a'], ['b']] : [['me'], ['b']], ai: new Map(), sc: [0, 0], ext: null, startData: { session: 's' } }, VB: { ts: 1, npc: null }, ROOM: null, RK: { on: false }, RP: { on: false }, TRAIL: { list: [], max: 160, step: 0.12 }, HSTOP: { list: [] }, walk: { x: 0, z: 0, yaw: 0 }, SET_CODE: new Set(), vbTrailDress(T) { T.halo = { visible: false, position: new V3(), scale: { setScalar() {} }, material: {} }; }, vbTrailDrop(T) { W.TRAIL.list.splice(W.TRAIL.list.indexOf(T), 1); }, camera: { position: new V3() }, TOSS_SPIN: 0, JS_REL: 0.3,
    ballSpinRate: () => 0, vmMe: () => 'me', vmNoBallWatch() {}, vmClearBalls() { W.balls.length = 0; }, walkUpY: () => 0, myPoseCode: () => 0, myChar: () => null, tjOk: () => null, vmWatchSnapshot() {} };
  const P = new Function('S', `with (S) { ${code}; return { ${names} }; }`)(new Proxy(W, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : k in t ? t[k] : () => undefined }));
  P.vmWireInit(false, { session: 's' });
  // 伺服器每 1/60 秒一格：有人碰球馬上送，不然 66 ms 送一次（跟 vmWireTick 一樣）；TCP 照順序到
  const Q = []; let sent = -1e9, last = -1, frame = 0, arr = 0;
  const send = (ms, t, d, extra = 0) => { const lat = net[0] + (rnd() < 0.15 ? rnd() * net[1] * 3 : rnd() * net[1]) + extra; arr = Math.max(arr, ms + lat); Q.push({ at: arr, t, d }); };
  const stallAt = stall ? R[4].t * 1000 + 200 : Infinity;
  for (let ms = 0; ms < end * 1000; ms += 1000 / 60) { const i = R.findLastIndex(F => F.t * 1000 <= ms); if (i < 0 && ms - sent < 200) continue; if (i === last && ms - sent < 66) continue; last = i; sent = ms;
    const F = R[i], q = F && flightAt(F, ms / 1000); const ex = frame === 0 ? late : ms >= stallAt && ms < stallAt + stall ? stallAt + stall - ms : 0;
    send(ms, 'match-frame', { session: 's', frame: ++frame, round: 1, seq: F ? F.seq : 0, at: ms + 1 + rnd() * 6, time: ms / 1000 - 3, ai: [], ball: q ? { p: q.p, v: q.v, q: [0, 0, 0, 1] } : null, event: F ? { seq: F.seq, actor: F.actor, kind: F.k, quality: 1, p: F.p } : null, sc: [0, 0], phase: F ? 'rally' : 'serve', server: 'x0', tc: null }, ex); }
  // 量延遲：球員開賽每 0.5 秒量 4 次、之後 5 秒一次；觀眾送了也沒人回
  if (who === 'player') for (let k = 0, ms = 300; ms < end * 1000; k++, ms += k < 4 ? 500 : 5000) { const up = net[0] + rnd() * net[1], dn = net[0] + rnd() * net[1]; Q.push({ at: ms + up + dn, t: 'pong', d: { to: 'me', t: ms - skew, hostTime: ms + up } }); }
  Q.sort((x, y) => x.at - y.at);
  const shown = [], recs = [], ids = new Map(), idOf = m => { if (!ids.has(m)) ids.set(m, ids.size + 1); return ids.get(m); }; let recAt = -1e9, prev = 0;
  for (let f = 1; f * 1000 / fps < end * 1000 + 60; f++) { const vs = f * 1000 / fps, begin = vs + rnd() * 4, step = begin + work[0] + rnd() * (work[1] - work[0]);
    while (Q.length && Q[0].at <= begin) { const m = Q.shift(); clock = Math.max(clock, m.at); P.netOnMessage(m.t, m.d, 'srv'); }
    clock = begin; W.frameT = vs - skew; const t0 = perf(), dt = Math.min(0.05, (begin - prev) / 1000); prev = begin; clock = step; for (const b of W.balls) P.vmWireRemoteStep(b, dt);
    P.vbTrailStep(dt);
    const b = W.VM.ball; if (b && W.balls.includes(b)) { if (t0 - recAt >= 33) { recAt = t0; const row = P.recFrame(t0 / 1000, idOf).b.find(r => r[0] === idOf(b.m)); if (row) recs.push({ ms: vs, begin, p: row.slice(1, 4) }); }
      const head = P.vbTrailHead(b).toArray(); P.vmWireRender(true); shown.push({ ms: vs, begin, p: b.m.position.toArray(), head, seq: W.VM.wire.order.seq, trail: W.TRAIL.list.filter(T => T.live).map(T => ({ kind: T.kind, to: T.pts.at(-1).p.toArray() })) }); P.vmWireRender(false); } }
  const calm = q => q.ms < stallAt || q.ms > stallAt + stall + net[0] + 300;   /* 真的沒收到資料那段球本來就會停；只看恢復之後 */
  return { R, shown: shown.filter(calm), recs: recs.filter(calm), w: W.VM.wire, lat: W.NET.lat };
}
// 每一段走的距離 ÷ 球速該走的距離；碰球前後（網路晚到＋收回來）0.3 秒不算
function measure(R, S, skip = 0.3) {
  const r = []; let back = 0;
  for (let i = 1; i < S.length; i++) { const a = S[i - 1], b = S[i], t = (a.ms + b.ms) / 2000, F = R.findLast(q => q.t <= t); if (!F || t - F.t < Math.min(skip, F.d * 0.6) || t > F.t + F.d || (b.ms - a.ms) > 80) continue;
    const v = flightAt(F, t).v, sp = Math.hypot(...v), d = b.p.map((n, k) => n - a.p[k]), along = (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) / sp; if (sp < 2) continue; r.push(along / (sp * (b.ms - a.ms) / 1000)); if (along < -0.005) back++; }
  r.sort((x, y) => x - y); const q = k => r[Math.min(r.length - 1, Math.floor(r.length * k))]; return { n: r.length, lo: q(0.02), mid: q(0.5), hi: q(0.98), off: r.filter(x => x < 0.75 || x > 1.25).length / r.length, back };
}
const CASES = { '球員・網路穩': { who: 'player', net: [15, 6] }, '球員・網路忽快忽慢': { who: 'player', net: [40, 40] }, '球員・手機 30 張': { who: 'player', net: [30, 25], fps: 30, work: [3, 12] }, '球員・中途卡 0.8 秒': { who: 'player', net: [20, 10], stall: 800 },
  '觀眾・網路穩': { who: 'watch', net: [15, 6] }, '觀眾・第一筆晚 0.35 秒': { who: 'watch', net: [15, 10], late: 350 }, '觀眾・忽快忽慢': { who: 'watch', net: [40, 40], late: 150 }, '觀眾・中途卡 0.8 秒': { who: 'watch', net: [20, 10], stall: 800 } };
// 軌跡：不管誰碰的，每一下都要有一條、只有一條；前端就在畫面上的球，不能超過
let trails = 0, tMiss = 0, tFar = 0;
const trailCheck = r => { for (const s of r.shown) { const F = r.R[s.seq - 1]; if (!F || s.p[1] < 0.2) continue;   /* 碰球的消息晚到、畫面上的球已經先到地板：軌跡照落地收掉 */ trails++; const L = s.trail; if (L.length !== 1 || L[0].kind !== F.k) { tMiss++; continue; } tFar = Math.max(tFar, Math.hypot(...L[0].to.map((n, i) => n - s.head[i]))); } };
const add = (A, B) => { for (const k in B) (A[k] ||= []).push(B[k]); }, avg = a => a.reduce((x, y) => x + y, 0) / a.length, bad = [];
for (const [name, o] of Object.entries(CASES)) {
  const A = {}, B = {}; for (let i = 0; i < 30; i++) { const r = run(o); trailCheck(r); add(A, measure(r.R, r.shown)); add(B, measure(r.R, r.recs)); }
  for (const [what, M] of [['畫面', A], ['精華', B]]) { const m = Object.fromEntries(Object.entries(M).map(([k, v]) => [k, avg(v)])); console.log(`${name.padEnd(14, '　')} ${what}：每段走該走的 ${m.lo.toFixed(2)}～${m.hi.toFixed(2)}（中間 ${m.mid.toFixed(2)}），差超過四分之一 ${(m.off * 100).toFixed(1)}%，倒退 ${(m.back).toFixed(2)} 次／球`);
    if (m.off > 0.04 || m.back > 0.05 || Math.abs(m.mid - 1) > 0.05) bad.push(`${name} ${what}`); }
}
console.log(`軌跡：${trails} 格裡少了或畫錯 ${(tMiss / trails * 100).toFixed(1)}%，前端離球最遠 ${tFar.toFixed(3)} 公尺`);
if (only) process.exit(0);
assert.equal(tMiss, 0, '每一下碰球都要有軌跡'); assert(tFar < 0.02, '軌跡前端不能離開球');
assert.deepEqual(bad, [], '球不順'); console.log('PASS ball-smooth');
