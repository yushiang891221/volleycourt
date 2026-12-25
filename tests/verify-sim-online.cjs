'use strict';
// 連線比賽（伺服器當裁判）：隊友剛接完球站在旁邊，真人舉球不能被當成「同時碰球」噴掉（12-25 電腦球員看程式發現）
//   加入者的 VM.touch 停在開局的值，要看同步來的 VM.tc。以前 vmSimMate 看 VM.touch：網頁自己把球噴掉，伺服器只查位置和時間、不查球路，就照噴掉的球判
//   不開比賽：伺服器和四個人各跑真的 vmSimMate、vbLaunch、收送、規則，訊息互相傳。很輕
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict'), sync = require('../js/match-sync.js');
const rd = f => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
const net = rd('07-net.js'), ctl = rd('11-volley-control.js'), two = rd('12-match-2v2.js'), six = rd('13-match-6v6.js'), toss = [net, two, six].find(s => s.includes('const TOSS_SEEN ='));
const code = cut(net, 'function vmWireInit(', 'function netOnMessage(') + [net, two, six].map(s => s.match(/^function vmNums2\(.*$/m)?.[0]).find(Boolean) + '\n' + cut(toss, 'const TOSS_SEEN =', 'function vmTossBall(')
  + require('./engine-for-tests.cjs').rulesScript(fs.readFileSync(path.join(__dirname, '../gym.html'), 'utf8')) + cut(two, 'function vmOnTouch(', 'function vmGrade(') + cut(two, 'function vmSimMate(', '// 2026-12-06 使用者：人撞人') + (six.match(/^const vmTouchNow = .*$/m)?.[0] || '') + '\n' + cut(ctl, 'function vbLaunch(', '\n}\n') + '\n}\n';
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { return Object.assign(this, { x, y, z }); } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V3(this.x, this.y, this.z); } add(o) { return this.set(this.x + o.x, this.y + o.y, this.z + o.z); } sub(o) { return this.set(this.x - o.x, this.y - o.y, this.z - o.z); } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); } length() { return Math.hypot(this.x, this.y, this.z); } setLength(l) { return this.multiplyScalar(l / (this.length() || 1)); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } toArray() { return [this.x, this.y, this.z]; } }
const mesh = () => ({ position: new V3(), quaternion: { a: [0, 0, 0, 1], set(...a) { this.a = a; return this; }, toArray() { return this.a.slice(); } }, rotateOnWorldAxis() { return this; }, userData: {} });
function match() {
  let now = 1000, rnd = 0; const nodes = new Map(), at = { a: [4, 0], b: [4.5, 0], c: [-4, 0], d: [-6, 2] }, q = [], claims = [];
  for (const [id, skew] of [['srv', 0], ['a', 7000], ['b', -400], ['c', 100], ['d', 50]]) {
    const host = id === 'srv', c = vm.createContext({ SPIN_AX: new V3(), BALL_SPIN_STEP: .45, VBMatchSync: sync, Math, Date, clamp: (n, a, b) => Math.max(a, Math.min(b, n)), performance: { now: () => now + skew }, THREE: { Vector3: V3 }, BALL_R: .105, VB: { ts: .7 }, balls: [], ballsGroup: { add() {}, remove() {} }, newBallMesh: mesh, NETS: { n: { h: 2.43 } }, state: { net: 'n' }, BALL_OPEN: { on: false, sand: false },
      walk: { x: at[id]?.[0] ?? 40, z: at[id]?.[1] ?? 40 }, NET: { on: true, me: id, lat: new Map(), peers: new Map(Object.entries(at).filter(([k]) => k !== id).map(([k, [x, z]]) => [k, { last: { x, y: 0, z } }])) },
      VM: { on: true, host, hostId: 'srv', ai: new Map(), startData: {}, phase: 'rally', sc: [0, 0], team: [['a', 'b'], ['c', 'd']], touch: host ? { team: 1, n: 1, last: 'c' } : { team: -1, n: 0, last: null }, poss: [null, null], t: 0, sg: 1, srvId: 'c' },
      sfx() {}, vbImpact() {}, vbMarkSet() {}, vbBlockTest() {}, vmTrailPush() {}, vmAiSnapshot() {}, vmStatePayload: () => ({ ai: [] }), vmPerfTouch() {}, vmGrade() {}, vmName: x => x, vmServer: () => 'c', netLat: () => .04, vmDropHeld() {}, vmL: (x, z) => [x, z], vmSide: t => t ? -1 : 1, vbNetCourts: () => [], vbCourt: () => null, vmThird: () => false, vbSpinFor: () => new V3(), gameRandom: () => [.4, .7, .9][rnd++ % 3], netStatus() {}, vmSay() {} });
    c.vmMe = () => id; c.vmTeamOf = w => c.VM.team[0].includes(w) ? 0 : c.VM.team[1].includes(w) ? 1 : -1; c.vmClearBalls = () => { c.balls.length = 0; }; c.vmPos = w => at[w] ? { x: at[w][0], z: at[w][1] } : null; c.vmPoint = (t, why) => { c.VM.phase = 'dead'; c.fault = why; }; c.netBallHit = (b, kind, ql) => { if (!host) c.vmWireHit(b, kind, ql); };
    c.NET.tx = { publish(t, d) { if (t === 'match-claim') claims.push(d); for (const to of nodes.keys()) if (to !== id) q.push({ from: id, to, t, d: structuredClone(d), at: now + 40 }); } };
    vm.runInContext(code, c); c.vmWireInit(host, host ? c.VM.startData : nodes.get('srv').VM.startData); if (host) c.VM.wire.order.reset(1); nodes.set(id, c);
  }
  const srv = nodes.get('srv'), M = { srv, nodes, claims, put(p, v) { const b = srv.vmWireGetBall(); srv.vmWireApply(b, { p, v, s: [0, 0, 0], q: [0, 0, 0, 1] }); srv.VM.ball = b; srv.VM.wire.dirty = true; } };
  M.tick = ms => { for (const end = now + ms; now < end; now += 10) { for (let i = 0; i < q.length;) if (q[i].at <= now) { const { from, to, t, d } = q.splice(i, 1)[0], c = nodes.get(to); if (t === 'match-frame') c.vmWireReceive(d, from); if (t === 'match-claim' && c === srv) srv.vmWireClaim(d, from); if (t === 'match-ack' && d.to === to && !d.accepted) c.VM.wire.pending = null; } else i++; for (const c of nodes.values()) c.vmWireTick(); } };
  // 這個人碰球：回傳網頁算出來的球路、伺服器收下後的球路
  M.hit = (id, kind, want) => { const c = nodes.get(id), b = c.VM.ball; assert(b, id + ' 沒有球'); const n = claims.length, seq = srv.VM.wire.order.seq; c.vbLaunch(b, b.m.position.clone(), new V3(...want), kind, 1, true); const web = b.v.toArray(); assert.equal(claims.length, n + 1, id + ' 沒有送出去'); M.tick(60); assert.equal(srv.VM.wire.order.seq, seq + 1, '伺服器要收下'); return { web, srv: srv.VM.ball.v.toArray(), sent: claims.at(-1).ball.v }; };
  return M;
}
const kept = (r, w, msg) => { for (const k of ['web', 'sent']) assert(Math.hypot(...r[k].map((v, i) => v - w[i])) < .01, `${msg}：${k} ${r[k].map(v => +v.toFixed(2))}，應該是 ${w}`); assert(Math.hypot(r.srv[0] - w[0], r.srv[2] - w[2]) < .01, msg + '：伺服器 ' + r.srv); };
const S = {
  '隊友剛接完、站在旁邊：舉球照原本的球路，伺服器也照這條'() {
    const M = match(); M.put([4, 1, 0], [0, 0, 0]); M.srv.VM.team[0] = ['a', 'b']; M.nodes.get('b').walk.x = 9; const pos = M.nodes.get('a').vmPos; for (const c of M.nodes.values()) c.vmPos = w => w === 'b' ? { x: 9, z: 0 } : pos(w);   // 接的時候旁邊沒人
    M.tick(120); kept(M.hit('a', 'bump', [.2, 5, 0]), [.2, 5, 0], '接球'); assert.equal(M.srv.VM.touch.last, 'a');
    for (const c of M.nodes.values()) c.vmPos = pos; M.put([4.4, 2, 0], [0, -1, 0]); M.tick(120);   // b 走過來舉，a 還站在 0.4 公尺旁邊
    kept(M.hit('b', 'set', [-1, 6, 2]), [-1, 6, 2], '舉球'); const T = M.srv.VM.touch; assert.equal(T.n, 2); assert.equal(T.last, 'b'); assert.equal(M.srv.VM.phase, 'rally');
  },
  '兩個人真的一起搶：照樣噴掉、只算一下；其中一個接著再碰不會又噴'() {
    const M = match(); M.put([4.2, 1, 0], [0, 0, 0]); M.tick(120); const w = [.2, 5, 0], r = M.hit('a', 'bump', w); assert(Math.hypot(...r.web.map((v, i) => v - w[i])) > .5, '搶球要噴掉');
    assert(Math.hypot(r.srv[0] - r.sent[0], r.srv[2] - r.sent[2]) < .01, '伺服器照網頁送來的球路判'); assert.equal(M.srv.VM.touch.n, 1); assert.equal(M.srv.VM.touch.last, null);
    for (const who of ['a', 'b']) { const N = match(); N.put([4.2, 1, 0], [0, 0, 0]); N.tick(120); N.hit('a', 'bump', w); N.put([4.2, 1.6, 0], [0, -1, 0]); N.tick(120); kept(N.hit(who, 'set', [-1, 6, 2]), [-1, 6, 2], who + ' 接著舉'); assert.equal(N.srv.VM.touch.n, 2); }
  },
  '對面剛打過來：旁邊有隊友還是算搶球'() {
    const M = match(); M.put([4.4, 1, 0], [0, 0, 0]); M.tick(120); const w = [.2, 5, 0], r = M.hit('b', 'bump', w); assert(Math.hypot(...r.web.map((v, i) => v - w[i])) > .5);
  },
};
let bad = 0; for (const [k, f] of Object.entries(S)) try { f(); console.log('通過', k); } catch (e) { bad++; console.log('沒過', k, '\n  ', e.stack.split('\n').slice(0, 4).join('\n   ')); }
if (bad) process.exit(1); console.log('PASS 連線同時碰球');
