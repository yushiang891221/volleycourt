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
