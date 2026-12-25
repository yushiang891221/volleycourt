'use strict';
// 電腦舉球要面向要舉的方向（12-25 使用者）。用真的比賽核心打，畫面那段直接抽網頁的函式（ailSetFace），照 vmRenderAi 一樣慢慢轉
//   量球離手那一下：身體朝向和球飛出去的方向差幾度；往身後飛的要用背舉。OLD=1＝照以前（身體對著球）
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), six = rd('13-match-6v6.js'); require(path.join(root, 'js/court-formations.js'));
  assert(/if \(sfOn\) ry = sf\.ry;/.test(six) && /ailSetFace\(a, x, z,/.test(six), '畫電腦的地方沒有用 ailSetFace');
  const src = cut(rd('07-z-ai-look.js'), 'function ailSetFace(', 'function vmMindOf(') + cut(rd('07-z-ai-look.js'), 'const AIS = {', '\n') + '\n' + cut(six, 'const ANTIC = {', '\n') + '\n' + cut(six, 'const vmTouchNow = ', '// 跳起來舉、還沒碰到球') + '\n' + cut(six, 'function vmAnticRole(', '/* 電腦在某個時間點');
  function play(n, seed, guest) {
    let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, R = { n: 0, off: [], back: 0, badBack: 0, move: 0 }, seats = [Array(n).fill(null), Array(n).fill(null)];
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' });
    const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    const X = vm.createContext({ Math, performance: { now: () => clock }, VM: V, VB: g.VB, vmSide: g.vmSide, vmL: g.vmL, vmW: g.vmW, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), vmPos: (id) => V.ai.get(id), vmTeamOf: (id) => V.team[0].includes(id) ? 0 : V.team[1].includes(id) ? 1 : -1 }); vm.runInContext(src, X);
    // guest：加入者那邊沒有 VM.poss、host，姿勢和動作時間用送來的
    const none = { team: -1, n: 0, last: null }, tcOf = () => V.phase === 'rally' && V.touch.team >= 0 && !V.touch.serve ? [V.touch.team, V.touch.n, V.touch.last, V.touch.blk ? 1 : 0] : null;   // 跟伺服器送的一樣（07-net.js match-frame）
    const view = guest ? Object.create(V, { host: { value: false }, touch: { value: none }, poss: { value: [null, null] }, tc: { get: tcOf }, srvId: { get: () => V.touch.serve ? V.touch.last : null }, remoteSetters: { get: () => Object.assign(V.poss.map((p) => p?.setter || null), { key: (tcOf() || []).slice(0, 3).join('|') }) } }) : V; if (guest) X.VM = view;
    const L = (b) => { const p = b.m.position, [x, z] = g.vmL(p.x, p.z), [x1, z1] = g.vmL(p.x + b.v.x, p.z + b.v.z); return { x, z, y: p.y, vx: x1 - x, vz: z1 - z, vy: b.v.y }; };
    const wait = [], yaw = new Map(), sf = new Map(); let last = '', ph = '';
    for (let i = 0; i < 60 * 400 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } ph = V.phase; if (V.next) V.next.at = Math.min(V.next.at, V.t + .3);
      g.step(DT); const b = V.phase === 'rally' && V.ball && g.balls.includes(V.ball) ? V.ball : null, B = b && L(b), T = V.touch, key = [V.srvSeq, T.team, T.n, T.last].join('|');
      for (const a of V.ai.values()) {
        const [x, z] = g.vmW(a.x, a.z), sd = g.vmSide(a.team); let ry = yaw.get(a) ?? 0; a.av = { g: { position: { x, z } } };
        const at = guest ? { ...a, pose: a.swingT > 0 ? a.pose : 0, get _sf() { return sf.get(a); }, set _sf(v) { sf.set(a, v); } } : a;
        if (b && Math.sign(B.x) === sd) { const dx = b.m.position.x - x, dz = b.m.position.z - z; if (Math.hypot(dx, dz) > .3) ry = Math.atan2(dx, dz); }
        const f = X.ailSetFace(at, x, z, b, guest ? null : V.poss[a.team], B, DT); if (f && f.ry != null && !process.env.OLD) ry = f.ry; if (f) R.move = Math.max(R.move, Math.hypot(f.x - x, f.z - z));
        const y = yaw.get(a) ?? ry, d = Math.atan2(Math.sin(ry - y), Math.cos(ry - y)); yaw.set(a, y + d * Math.min(1, DT * (f && f.ry != null && !process.env.OLD ? (f.hit ? 26 : 7) : 8)));
        if (key !== last && b && T.last === a.id && T.n === 2 && b.lk === 'set' && (a.pose === 2 || a.pose === 23) && Math.hypot(b.v.x, b.v.z) > .5) {
          wait.push({ a, dir: Math.atan2(b.v.x, b.v.z), bk: !process.env.OLD && !!(f && f.back), at: i + 4 });   // 球在手上停 0.07 秒（ailSetHold），離手那一格才量
        }
      }
      for (const w of wait.filter((q) => q.at === i)) { const e = w.dir - yaw.get(w.a), off = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) * 180 / Math.PI; R.n++; if (w.bk) { R.back++; if (off < 90) R.badBack++; } R.off.push(w.bk ? 180 - off : off); }
      last = key;
    }
    return R;
  }
  for (const [n, guest] of [[2, false], [4, false], [6, false], [2, true], [6, true]]) {
    const R = { n: 0, off: [], back: 0, badBack: 0, move: 0 }; for (const s of [311, 8230]) { const r = play(n, s, guest); R.n += r.n; R.back += r.back; R.badBack += r.badBack; R.off.push(...r.off); R.move = Math.max(R.move, r.move); }
    const o = R.off.sort((a, b) => a - b), good = o.filter((v) => v <= 45).length / o.length; console.log(`${n} 對 ${n}${guest ? '（加入者的畫面）' : ''}：舉 ${R.n} 球（背舉 ${R.back}），球離手時差 45 度以內 ${(good * 100).toFixed(0)}%，中間值 ${o[o.length >> 1]?.toFixed(0)} 度，最多挪 ${R.move.toFixed(2)} m`);
    if (process.env.OLD) continue; assert(R.n >= 25, '球太少'); assert(good >= 0.8, `沒面向要舉的方向 ${(good * 100).toFixed(0)}%`); assert.equal(R.badBack, 0); assert(R.move <= 0.46);
  }
  console.log('PASS 電腦舉球面向要舉的方向');
})().catch((e) => { console.error(e); process.exit(1); });
