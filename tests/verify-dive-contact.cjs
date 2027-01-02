// 12-27 使用者「為什麼魚躍碰到球的時候回放的時候感覺球都不是在手上啊 感覺都是用別的部位碰到」
//   回放：碰球的時間、位置先從錄下來的球路算好，撲救照錄影的時間走（慢動作也一起慢）；比賽當下：先算再幾秒碰到，身體配合那一刻。只動畫面、不動判定
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replaceAll('\r\n', '\n');
const rp = read('src/gym/game/09-replay.js'), net = read('src/gym/game/07-net.js'), moc = read('js/avatar-mocap.js'), ctl = read('src/gym/game/11-volley-control.js');
const cut = (s, name) => { const i = s.indexOf(`function ${name}(`); assert(i >= 0, '找不到 ' + name); let d = 0, j = s.indexOf(') {', i) + 2; for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break; } return s.slice(i, j + 1); };
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } copy(o) { return Object.assign(this, { x: o.x, y: o.y, z: o.z }); } multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; } lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } }
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), BALL_R = 0.105;

// 1. 回放找碰球點：用已知的球路（一秒 30 格）驗算，時間差 0.01 秒內、位置差 6 公分內
for (const ts of [1, 0.85]) for (const off of [0, 0.011, 0.023]) {
  const g = 9.8 * ts * ts, th = 1.4 + off, P = [2, 0.4, 1], v = [0.5, -4, 5], w = [-1, 6, -2], pos = (t) => { const u = t - th, q = u < 0 ? v : w; return [P[0] + q[0] * u, P[1] + q[1] * u - (g * u * u) / 2, P[2] + q[2] * u]; };
  const F = [], T = []; for (let i = 0; i < 75; i++) { const t = i / 30, [x, y, z] = pos(t); T.push({ t, x, y, z, held: false, cut: false }); F.push({ t, p: [['a', 2, 1.9, 0, 0, t > 1.1 && t < 1.9 ? 10 : 0], ['b', 6, 6, 0, 0, 0]] }); }
  const ctx = vm.createContext({ VB: { ts }, THREE: { Vector3: V3 }, clamp, BALL_R, Math, Map, Set, Object });
  vm.runInContext(cut(rp, 'rpDives') + '\n' + cut(rp, 'rpFrameIdx') + '\nthis.f = rpDives;', ctx);
  const A = ctx.f({ tracks: new Map([[1, T]]) }, F); assert.equal(A.dives.length, 1, '找到一次撲救');
  const h = A.dives[0].h; assert(h, '找到碰球點'); assert(Math.abs(h.t - th) < 0.01, `碰球時間差 ${h.t - th}`); assert(Math.hypot(h.P.x - P[0], h.P.y - P[1], h.P.z - P[2]) < 0.06, '碰球位置');
  assert(T.some((q) => q.fl && Math.abs(q.t - h.t) < 0.004), '球路在碰球那一刻要有一個不圓角的點（球真的到手上才轉彎）');
}
// 沒人碰的球（直直掉下去）不能硬湊一個碰球點
{ const F = [], T = []; for (let i = 0; i < 40; i++) { const t = i / 30; T.push({ t, x: 0, y: 6 - 4.9 * t * t + 3, z: 0, held: false, cut: false }); F.push({ t, p: [['a', 0, 0.5, 0, 0, t > 0.4 ? 11 : 0]] }); }
  const ctx = vm.createContext({ VB: { ts: 1 }, THREE: { Vector3: V3 }, clamp, BALL_R, Math, Map, Set, Object }); vm.runInContext(cut(rp, 'rpDives') + '\n' + cut(rp, 'rpFrameIdx') + '\nthis.f = rpDives;', ctx); assert.equal(ctx.f({ tracks: new Map([[1, T]]) }, F).dives[0].h, null); }

// 撲空、球自己落地（體育館反彈 62%、沙灘不彈）：不能算成救到；貼地真的救起來的要留著
for (const [k, want] of [[0.62, false], [0, false], [1.4, true]]) for (const off of [0, 0.006, 0.011, 0.017, 0.023, 0.03]) {
  const F = [], T = [], th = 1.4 + off, vy = -6; for (let i = 0; i < 75; i++) { const t = i / 30, u = t - th, y = u < 0 ? BALL_R + vy * u - 4.9 * u * u : Math.max(BALL_R, BALL_R - vy * k * u - 4.9 * u * u); T.push({ t, x: 2, y, z: 1 + u * 2, held: false, cut: false }); F.push({ t, p: [['a', 2, 1.9, 0, 0, t > 1.1 && t < 1.9 ? 10 : 0]] }); }
  const ctx = vm.createContext({ VB: { ts: 1 }, THREE: { Vector3: V3 }, clamp, BALL_R, Math, Map, Set, Object }); vm.runInContext(cut(rp, 'rpDives') + '\n' + cut(rp, 'rpFrameIdx') + '\nthis.f = rpDives;', ctx);
  assert.equal(!!ctx.f({ tracks: new Map([[1, T]]) }, F).dives[0].h, want, `反彈 ${k}：${want ? '救起來的要算' : '落地不能算救到'}`);
}
{ const RP = { t: 2.35 }, at = new Function('RP', rp.match(/^const rpDiveAt = .*$/m)[0] + '\nreturn rpDiveAt;')(RP), A = { dives: [{ id: 'a', t0: 1, t1: 2.2 }, { id: 'a', t0: 2.3, t1: 3.5 }] }; assert.equal(at(A, 'a').t0, 2.3, '起來馬上又撲：要拿第二次'); }
assert.match(net, /dt = Math\.max\(0\.001, Math\.min\(0\.1, \(now - \(av\._t \|\| now - 16\)\) \/ 1000\) \* rpDiveK\(av\)\)/, '精華停住（速度 0）時 avDrive 不能除以 0，不然人整場看不到');

// 2. 兩種回放都要先算碰球點；撲救用錄影的時間、慢動作跟著慢
assert.equal((rp.match(/rpLand\(rpDives\(/g) || []).length, 2, '精華和整場回放都要用 rpDives');
assert.match(cut(rp, 'updateReplay'), /RP\.t - dvR\.t0/, '撲救照錄影的時間走');
const dk = net.match(/^const rpDiveK = .*$/m)[0], K = (RP, av) => new Function('RP', 'av', `${dk}\nreturn rpDiveK(av);`)(RP, av);
assert.equal(K({ on: true, speed: 0.4 }, { fall: {} }), 0.4); assert.equal(K({ on: false, speed: 0.4 }, { fall: {} }), 1, '比賽當下不受影響'); assert.equal(K({ on: true, speed: 0.4 }, {}), 1);
assert(net.match(/\* rpDiveK\(av\)/g).length >= 2, '身體和手都要跟著慢'); assert.doesNotMatch(net, /\/ rpDiveK\(/, '重播停住時速度是 0，不能拿來除');

// 3. 比賽當下：自己的預測要跟判定（vbRecvStep）同一刻碰球
const plan = cut(net, 'avDivePlan'); assert.match(cut(ctl, 'vbRecvStep'), /best\.cn >= best\.cost - 1e-4/, '判定規則改了：avDivePlan 也要一起改');
for (const vz of [-4, -7, -10]) {
  const av = {}, dv = { t: 0.13, vx: 0, vz: -4 }, start = { x: 0, y: 0.75, z: -1.9 - vz * -0.18 }, v = new V3(0, -1.6, -vz), hand = [0, -0.55], TS = 0.9;
  const zone = (cx, cz) => ({ cx, cz, R: 0.6, low: 0.06, top: 1, hy: 0.35 });
  const f = new Function('av', 'm', 'walk', 'TP', 'VB', 'DB_B', 'DB_V', 'vbRecvZone', plan + '\nreturn avDivePlan(av, m);');
  const r = f(av, { userData: { ball: { v } } }, { on: true, dive: dv, recv: { dive: true } }, { av }, { ts: TS }, start, new V3(), () => zone(...hand));
  // 照判定一格一格走
  const h = 1 / 60, at = (u) => [start.x, start.y + v.y * TS * u - (9.8 * TS * TS * u * u) / 2, start.z + v.z * TS * u]; let cz = hand[1], real = null, prev = null;
  for (let i = 0, t = dv.t; t < 0.46; i++, t += h) { const Z = zone(0, cz), c = (q) => { const d = Math.hypot(q[0] - Z.cx, q[2] - Z.cz); return d > Z.R || q[1] < Z.low || q[1] > Z.top ? null : d + Math.abs(q[1] - Z.hy) * 0.6; }, a = c(at(i * h)), n = c(at((i + 1) * h));
    if (a != null && ((prev != null && a > prev + 1e-3) || n == null || n >= a - 1e-4)) { real = i * h; break; } prev = a; const e = Math.min(1, t / 0.45); cz += dv.vz * (e < 0.6 ? 1 : 1 - ((e - 0.6) / 0.4) * 0.85) * h; }
  assert(real != null && r, `球速 ${vz}：兩邊都要碰得到（判定 ${real}、預測 ${r}）`); assert(Math.abs(r[1] - real) <= 1 / 60 + 1e-6, `球速 ${vz}：預測 ${r[1]}、判定 ${real}`);
}
// 已經彈起來飛走的球不能追（以前別人的手會跳一公尺去追）
{ const f = new Function('av', 'm', 'walk', 'TP', 'VB', 'DB_B', 'DB_V', plan + '\nreturn avDivePlan(av, m, true);'), go = (v) => f({ g: { position: { x: 0, z: 0 } }, _dvv: [0, 0] }, { userData: { hv: new V3(...v) } }, { on: true }, { av: null }, { ts: 1 }, { x: 0.8, y: 0.7, z: 0 }, new V3());
  assert.equal(go([1, 7, 2]), null, '飛走的球不追'); assert(go([-1, -1, 0]), '掉下來的球要接'); }

// 4. 身體配合：碰球那一刻肩膀離球＝前臂的距離，補的量有上限、每格不瞬移
assert.match(moc, /DM = diveMeet\(/); assert.match(moc, /DM\.rel\.copy/);
const D = eval('(' + moc.match(/DIVE_MEET = (\{[^}]+\})/)[1] + ')'); assert(D.r > 0.45 && D.r < 0.65, '球要落在前臂到手'); assert(D.max <= 0.6 && D.speed <= 5, '補位不能太遠、太快');
assert.doesNotMatch(cut(net, 'avDiveBall') + cut(moc, 'diveMeet'), /walk\.(x|z)\s*[+\-*]?=[^=]|\.v\.(set|add|x\s*=)|ball\.v\.(set|copy)/, '只動畫面，不改位置和球速');
console.log('PASS 撲救碰球：回放和當下都碰在手上');
// 5. 12-30 使用者「看回放的時候或是看 AI 在魚躍接球的時候 球都會穿模」：電腦接重扣，判定是球最靠近身體正中央才碰到 → 畫面上的人要先退好，球才會落在手前面（07-z-dive-lead.js）
//   用伺服器的比賽核心真的扣 40 顆，一格一格跑：碰球那一刻球要在人前面夠遠（不插進頭和背）、又不能遠到手碰不到；遊戲裡的位置、球路跟沒有這段時一模一樣
(async () => {
  const { pathToFileURL } = require('node:url'), D = path.join(__dirname, '../server/match/'), { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href); require('../js/court-formations.js');
  const lead = process.env.LEAD ? fs.readFileSync(process.env.LEAD, 'utf8').replaceAll('\r\n', '\n') : read('src/gym/game/07-z-dive-lead.js'), DIVE_D = [0, -Math.PI / 2, Math.PI / 2];
  const run = (on) => {
    let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, R = [], trace = []; g.setState(JSON.parse(fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = 7;
    g.vmApplyRoomRules({ to: 99, bestOf: 1, tactics: 'roles' }); g.VB.ts = 0.7; g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
    const pos = (id) => V.ai.get(id), step = new Function('THREE', 'clamp', 'VM', 'VB', 'balls', 'vmW', 'vmL', 'vmSide', 'vmPos', 'vmTouchNow', 'DIVE_D', 'window', lead + '\nreturn dvlStep;')({ Vector3: class extends V3 { length() { return Math.sqrt(this.lengthSq()); } } }, clamp, V, g.VB, g.balls, g.vmW, g.vmL, g.vmSide, pos, () => V.touch, DIVE_D, {});
    const BX = [2.6, 6.2, 7.4, 6.2, 2.6, 7.4], BZ = [-3, -3, 0, 3, 3, 0]; let ball = null; for (let i = 0; i < 2400 && V.phase !== 'rally'; i++) { clock += 1000 / 60; g.step(1 / 60); } ball = V.ball; assert(ball, '比賽要能發出第一球');
    for (let f = 0; f < 40 * 110; f++) { clock += 1000 / 60; const m = f % 110, ci = Math.floor(f / 110), tm = ci % 2, all = [...V.ai.values()], A = all.filter((a) => a.team === tm), O = all.filter((a) => a.team !== tm); V.next = V.brk = null; V.phase = 'rally'; V.ball = ball; if (!g.balls.includes(ball)) g.balls.push(ball);
      if (m < 6) { const [x, z] = g.vmW(g.vmSide(1 - tm) * 0.9, ((ci * 37) % 60) / 10 - 3); ball.m.position.set(x, 2.95, z); ball.v.set(0, 0, 0); ball.rest = 0; ball.floorHit = null; ball.done = false; V.touch = { team: 1 - tm, n: 2, last: O[1].id }; V.poss = [null, null];
        for (const L of [A, O]) L.forEach((a, i) => { const s = g.vmSide(a.team); Object.assign(a, { x: s * BX[i], tx: s * BX[i], z: BZ[i] * s, tz: BZ[i] * s, vx: 0, vz: 0, y: 0, pose: 0, swingT: 0, down: 0, reactAt: 0, kt: 0, _dvl: null, _yaw: null }); }); }
      if (m === 6) { const h = ci >> 1, s = g.vmSide(tm), at = A[[1, 2, 3, 5][h % 4]], p = g.vmL(ball.m.position.x, ball.m.position.z), lat = [0.35, -0.35, 0.6, -0.6, 0.9, -0.9, 0.2, -0.2][(h >> 2) % 8], tx = s * Math.min(8.3, Math.abs(at.x) + [0.2, 0.7, 1.2][h % 3]), tz = at.z + lat, T = Math.hypot(tx - p[0], tz - p[1]) / [17, 20, 23][(h * 5) % 3], b0 = ball.m.position.clone(), [ex, ez] = g.vmW(tx, tz); g.GAME_RNG.s = 1000 + ci * 7919;
        g.vbLaunch(ball, b0, b0.clone().set((ex - b0.x) / T, (BALL_R - b0.y) / T + 4.9 * T, (ez - b0.z) / T), 'spike', 0.85, false, O[4].id); g.vmOnTouch(ball, O[4].id, 'spike'); }
      const k0 = `${V.touch.team}${V.touch.n}${V.touch.last}`, B0 = ball.m.position.clone(); g.step(1 / 60); const k1 = `${V.touch.team}${V.touch.n}${V.touch.last}`; if (m >= 6) for (const a of all) trace.push(a.x, a.z, a.pose);
      if (!on || m < 6) continue;
      for (const a of all) { const [x, z] = g.vmW(a.x, a.z), dv = a.pose >= 10 && a.pose <= 12 && a.swingT > 0; if (!dv || a._yaw == null) a._yaw = Math.atan2(B0.x - x, B0.z - z); const [sx, sz] = step(a, { g: { rotation: { y: a._yaw } } }, x, z, 1 / 60); assert(Number.isFinite(sx + sz) && Math.hypot(sx - x, sz - z) < 1.8, '人不能挪太遠');
        if (dv && k0 !== k1 && V.touch.last === a.id && a._dvl.t - a._dvl.d0 > 0.03) { const y = a._yaw + DIVE_D[a.pose - 10], bx = B0.x - sx, bz = B0.z - sz, gx = B0.x - x, gz = B0.z - z; R.push({ side: a.pose !== 10, ahead: bx * Math.sin(y) + bz * Math.cos(y), was: gx * Math.sin(y) + gz * Math.cos(y) }); } } }
    return { R, trace };
  };
  const A = run(true), B = run(false); assert.deepEqual(A.trace, B.trace, '只動畫面：電腦跑的位置、什麼時候撲都不能變');
  const n = A.R.length, ok = A.R.filter((r) => (r.side ? r.ahead > 0.55 && r.ahead < 1.15 : r.ahead > 0.75 && r.ahead < 1.4)).length, before = A.R.filter((r) => (r.side ? r.was > 0.55 : r.was > 0.75)).length;
  assert(n >= 15, `要有夠多次撲救可以看（${n}）`); assert(ok / n >= 0.85, `碰球那一刻球要在人前面：${ok}／${n}`); assert(before / n < 0.4, `對照：沒有退位時只有 ${before}／${n}（電腦的規則改了就要重看這一段）`);
  for (const f of ['engine/ai.js', 'server/match/game-core.mjs']) assert.doesNotMatch(read(f), /_dvl\b/, f + '：判定不能看畫面挪了多少');
  // 回放：電腦的位置錄的是畫面上的（退好的）位置，播的時候骨架和位置才對得起來
  assert.match(read('src/gym/game/13-match-6v6.js'), /dvlStep\(a, av, x, z, dt\)[\s\S]*av\.g\.position\.set\(x, 0, z\)/, '挪好的位置要真的畫上去'); assert.match(cut(rp, 'recFrame'), /npcRow\(a\.id, a\.av\.g/, '重播要錄畫面上的位置');
  assert.match(cut(net, 'vmWireReceive') + read('src/gym/game/13-match-6v6.js').match(/function vmStatePayload[\s\S]*?\n}/)[0], /vmW\(a\.x, a\.z\)/, '送出去的是遊戲位置');
  console.log(`PASS 電腦撲救：碰球時球在手前面 ${ok}／${n}（沒退位時 ${before}／${n}），遊戲位置沒變`);
  // 6. 連線看電腦：消息晚一趟網路，畫面上先撲、球貼手等一下。猜錯人會抽一下 → 真的對打 20 分鐘，先撲的要幾乎都真的撲；一定只在加入者那邊、有時限
  // 27-01-02：一場只猜 30 幾次，差一兩次就會跳 → 四場加起來算；台北換之前（畫格沒有 rp）和換之後都要準
  { const sum = { old: [0, 0], rp: [0, 0] }; let dives = 0;
  for (const seed of [11, 112, 213, 314]) { let clock = 1e6; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = seed;
    g.vmApplyRoomRules({ to: 999, bestOf: 1, tactics: 'roles' }); g.VB.ts = 0.7; g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
    // 加入者那邊的電腦：a.x、a.z 停在開場的舊位置，真的站哪只有畫面上的人知道（27-01-02）
    const seat = new Map([...V.ai.values()].map((a) => [a.id, { id: a.id, team: a.team, x: g.vmSide(a.team) * 6, z: 2, av: { g: { position: { x: 0, z: 0 } } }, _dvl: { x: 0.3, z: -0.2 } }]));
    const join = (rpv) => new Function('THREE', 'clamp', 'VM', 'VB', 'balls', 'vmW', 'vmL', 'vmSide', 'vmPos', 'vmTouchNow', 'DIVE_D', 'window', lead + '\nreturn { dvlPlan, dvlMine, dvlSure, dv0 };')({ Vector3: class extends V3 { length() { return Math.sqrt(this.lengthSq()); } } }, clamp, Object.create(V, { host: { value: false }, ai: { value: seat }, rp: { get: rpv } }), g.VB, g.balls, g.vmW, g.vmL, g.vmSide, (id) => { const p = seat.get(id).av.g.position, [x, z] = g.vmL(p.x, p.z); return { x, z }; }, () => V.touch, DIVE_D, {});
    const who = new Function('VM', cut(net, 'vmRecvWho') + '\nreturn vmRecvWho;')(V), rp = Array(8).fill(null), Ls = { old: join(() => undefined), rp: join(() => rp[0]) };   // 裁判說誰要接：跟真的一樣晚到（7 格＝0.12 秒）
    const pre = { old: [], rp: [] }, real = [], last = {}, cool = {}; for (let f = 0; f < 60 * 60 * 20; f++) { clock += 1000 / 60; const t = f / 60;
      for (const a of V.ai.values()) { const [x, z] = g.vmW(a.x, a.z), o = seat.get(a.id); o.av.g.position = { x: x + o._dvl.x, z: z + o._dvl.z }; o.pose = a.swingT > 0 ? a.pose : 0; }
      if (V.phase === 'rally' && V.ball) for (const k of ['old', 'rp']) for (const a of V.ai.values()) { const L = Ls[k], w = seat.get(a.id); if (L.dv0(w) || a.y > 0.05 || t < cool[k + a.id]) continue; const [x, z] = g.vmW(a.x, a.z), [px, pz] = g.vmW(a._px ?? a.x, a._pz ?? a.z), P = L.dvlPlan(w, x, z, (x - px) * 60, (z - pz) * 60); if (P && P[0] - P[8] <= 0.02 && L.dvlMine(w, P) && L.dvlSure(w, V.ball)) { cool[k + a.id] = t + 0.6; pre[k].push([a.id, t]); assert(k === 'old' || !(rp[0] && rp[0] !== a.id && V.team[a.team].includes(rp[0])), '裁判派給隊友接的球，旁邊的人不能先撲'); } }
      for (const a of V.ai.values()) { a._px = a.x; a._pz = a.z; } rp.push(who()); rp.shift(); g.step(1 / 60); for (const a of V.ai.values()) { const q = a.pose >= 10 && a.pose <= 12 && a.swingT > 0; /* 01-02 撲完姿勢編號還留著：不看 swingT 會把下一次撲漏掉，猜對的被算成猜錯 */ if (q && !last[a.id]) real.push([a.id, t]); last[a.id] = q; } }
    dives += real.length; for (const k of ['old', 'rp']) { sum[k][1] += pre[k].length; sum[k][0] += pre[k].filter((p) => real.some((r) => r[0] === p[0] && r[1] - p[1] > -0.1 && r[1] - p[1] < 0.2)).length; } }
    for (const [k, need, name] of [['old', 0.8, '台北還沒送「誰要接」'], ['rp', 0.9, '照裁判說的人']]) { const [ok, n] = sum[k], s = `${name}：先撲猜對 ${ok}／${n}（真的撲 ${dives} 次）`; assert(n >= 60 && ok / n >= need, `先撲要猜得準，${s}`); console.log(`PASS 連線先撲，${s}`); } }
  assert.match(lead, /if \(!VM\.host && VM\.wire && DVL\.pre\) dvlEarly/, '先撲、貼手等只有加入者做'); assert.match(lead, /ms: clamp\(netLat\('srv'\) \* 1000 \+ 70, 80, 170\)/, '貼手等最多 0.17 秒'); assert.doesNotMatch(lead, /NET\.tx|publish/, '不多送任何訊息');
  // 8. 01-02 電腦撲空：不能把人挪到手剛好碰到球（看起來摸到了球卻直接落地）。自己開的房看 a.wf、連線看伺服器送來的 a.wfNet；撲到的球一格都不能變
  { const old = lead.replace(/\n  const miss = av\._dvMiss = [^\n]*/, '\n  const miss = false;'); assert.notEqual(old, lead, '撲空那一行改了寫法，這裡要一起改');
    const go = (src, guest) => { let miss = 0, out = 0, kept = 0, fast = 0, hit = 0, flag = 0; const sig = []; for (const seed of [13, 15]) { let clock = 1e6; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = seed;
      g.vmApplyRoomRules({ to: 999, bestOf: 1, tactics: 'roles' }); g.VB.ts = 0.7; g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
      const W = guest ? Object.create(V, { host: { value: false } }) : V, step = new Function('THREE', 'clamp', 'VM', 'VB', 'balls', 'vmW', 'vmL', 'vmSide', 'vmPos', 'vmTouchNow', 'DIVE_D', 'window', src + '\nreturn dvlStep;')({ Vector3: class extends V3 { length() { return Math.sqrt(this.lengthSq()); } } }, clamp, W, g.VB, g.balls, g.vmW, g.vmL, g.vmSide, (id) => V.ai.get(id), () => V.touch, DIVE_D, {});
      for (let f = 0; f < 60 * 60 * 8; f++) { clock += 1000 / 60; const k0 = `${V.touch.team}${V.touch.n}${V.touch.last}`; g.step(1 / 60); const k1 = `${V.touch.team}${V.touch.n}${V.touch.last}`, B = V.ball && V.ball.m.position;
        for (const a of V.ai.values()) { const [x, z] = g.vmW(a.x, a.z), dv = a.pose >= 10 && a.pose <= 12 && a.swingT > 0, m = a.wf > V.t, o = a._dvl ? [a._dvl.x, a._dvl.z] : [0, 0], l0 = Math.hypot(...o), av = a._fav || (a._fav = { g: { rotation: { y: 0 } } }); a.wfNet = m;
          if (B && !dv) av.g.rotation.y = Math.atan2(B.x - x, B.z - z); if (guest) { a.av.g.position.x = x + o[0]; a.av.g.position.z = z + o[1]; }   /* 加入者看的是畫面上的人 */ step(a, av, x, z, 1 / 60); const q = a._dvl, l = Math.hypot(q.x, q.z);
          if (m) { if (!a._m) { a._m = true; miss++; a._m0 = l0; } if (l > l0 + 0.002) out++; kept = Math.max(kept, l - a._m0); fast = Math.max(fast, Math.hypot(q.x - o[0], q.z - o[1])); if (av._dvMiss !== true) flag++; } else a._m = false;
          if (!dv) a._mD = false; else if (m) a._mD = true;   // 撲空的記號比撲救姿勢早一兩格結束：同一撲的尾巴不是「撲到」，對照版還在滑回去（差幾公釐），不能拿來比
          if (dv && !a._mD) sig.push(Math.round(q.x * 1e4), Math.round(q.z * 1e4)); if (dv && k0 !== k1 && V.touch.last === a.id) { hit++; if (av._dvMiss) flag++; } } } }
      return { miss, out, kept, fast, hit, flag, sig }; };
    for (const guest of [false, true]) { const N = go(lead, guest), O = go(old, guest), who = guest ? '連線' : '自己開的房'; assert(N.miss >= 4 && N.hit >= 20, `${who}：要有夠多次可以看（撲空 ${N.miss}、撲到 ${N.hit}）`); assert.equal(N.out, 0, `${who}：撲空時人還往球那邊挪 ${N.out} 格`); assert.equal(N.flag, 0, `${who}：手要知道這次是撲空（撲到的不能被當成撲空）`); assert(N.fast < 0.12, `${who}：滑回去一格最多 12 公分（${N.fast}）`);
      assert(O.out > 20 && O.kept > 0.5, `對照：沒有這一行時會往球挪 ${O.kept.toFixed(2)} 公尺`); assert.deepEqual(N.sig, O.sig, `${who}：撲到的球畫面上一格都不能變`); console.log(`PASS ${who}撲空 ${N.miss} 次：不往球挪（以前最多多挪 ${O.kept.toFixed(2)} 公尺），撲到的 ${N.hit} 次跟以前一樣`); } }
  { const P = class extends V3 { set(x, y, z) { return Object.assign(this, { x, y, z }); } }, f = new Function('av', 'dt', 'THREE', 'RP', 'DB_C', 'DB_F', 'DB_B', 'LIVE_BALLS', 'clamp', cut(net, 'avDiveBall') + '\navDiveBall(av, dt); return av;'), run = (av) => f(Object.assign({ g: { position: { x: 0, z: 0 }, getWorldPosition: () => { throw new Error('撲空時不該再去找球'); } } }, av), 1 / 60, { Vector3: P }, { on: false }, new P(), new P(), new P(), new Set(), clamp);
    const a = run({ _dvMiss: true }); assert(!a._db && a._dbT === null, '撲空：手不對著球伸、身體不補過去'); const b = run({ _dvMiss: true, _db: new P(1, 1, 1), _dbT: 0.1, _dbw: 1, _dbL: true }); assert(b._dbT === null && b._dbL === false && b._dbw < 1 && b._dbw > 0.9, '本來對著球的手慢慢放掉，不能一格甩開'); assert.throws(() => run({ _dvMiss: false }), /不該再去找球/, '沒撲空的照舊找球');
    console.log('PASS 撲空時手和身體不貼球'); }
  // 7. 球碰到那一格推到前臂表面：兩隻手都不陷進去、最多挪 18 公分
  { const mk = (x, y, z) => ({ getWorldPosition: (o) => o.copy(new V3(x, y, z)) }), P3 = class extends V3 { clampLength(a, b) { const l = Math.sqrt(this.lengthSq()); return l > b ? this.multiplyScalar(b / l) : this; } length() { return Math.sqrt(this.lengthSq()); } divideScalar(k) { return this.multiplyScalar(1 / k); } clone() { return new P3(this.x, this.y, this.z); } sub(o) { return this.addScaledVector(o, -1); } add(o) { return this.addScaledVector(o, 1); } dot(o) { return this.x * o.x + this.y * o.y + this.z * o.z; } addScaledVector(o, k) { this.x += o.x * k; this.y += o.y * k; this.z += o.z * k; return this; } };
    const off = new Function('THREE', 'clamp', 'BALL_R', 'BALL_VIS', 'RB_P', cut(net, 'diveBallOff') + '\nreturn diveBallOff;')({ Vector3: P3 }, clamp, BALL_R, 1.125, new P3());
    const av = { real: { B: { lowerarm_l: mk(0.1, 0.7, 0), lowerarm_r: mk(-0.1, 0.7, 0), hand_l: mk(0.035, 0.6, 0.24), hand_r: mk(-0.035, 0.6, 0.24) } } }, seg = (p, s) => { const e = new P3(0.1 * s, 0.7, 0), h = new P3(0.035 * s, 0.6, 0.24), u = h.clone().sub(e), l = u.length(); u.divideScalar(l); const d = p.clone().sub(e), t = clamp(d.dot(u), 0, l + 0.12); return d.addScaledVector(u, -t).length(); };
    for (const [x, y, z] of [[0, 0.72, 0.2], [0.05, 0.75, 0.15], [-0.12, 0.7, 0.2], [0, 0.9, 0.2]]) { const p = new P3(x, y, z), o = off(av, p), q = p.clone().addScaledVector(o, 1), m = Math.min(seg(q, 1), seg(q, -1)); assert(o.length() <= 0.181, '最多挪 18 公分'); assert(m > BALL_R * 1.125 + 0.02, `球要在前臂外面（${m.toFixed(3)}）`); assert(m < 0.2, `球要貼著手（${m.toFixed(3)}）`); }
    console.log('PASS 球推到前臂表面'); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
