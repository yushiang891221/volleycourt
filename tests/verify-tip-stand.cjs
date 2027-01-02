'use strict';
// 27-01-02 吊球的手停在高處、等發球的站姿。不開瀏覽器，抽遊戲程式來跑：
//   1. 吊球照碰球種類認：重扣馬上被攔、變慢不能改判；慢動作重播的重扣不算吊球；消息晚一點到也認得
//   2. 連線加入的人：哨音時間停在上一球，等發球照樣看得到站姿，而且不是全場同一格一起蹲下
//   3. 第三人稱切第一人稱再切回來：不會閃剛剛的站姿
// 用法：node tests/verify-tip-stand.cjs   （SRC=資料夾 可以查別的版本）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), SRC = process.env.SRC || path.join(__dirname, '../src/gym/game'), rd = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), net = rd('07-net.js');
const N = (n) => { const i = net.indexOf(`function ${n}(`); assert(i >= 0, '找不到 ' + n); const l = net.slice(i, net.indexOf('\n', i)); return l.trimEnd().match(/\}(\s*\/\/.*)?$/) ? l : net.slice(i, net.indexOf('\n}', i) + 2); };
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V3(this.x, this.y, this.z); } lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } length() { return Math.sqrt(this.lengthSq()); } normalize() { const l = this.length() || 1; return this.set(this.x / l, this.y / l, this.z / l); } }
// 扣球的人碰到球之後 0.3 秒：每格這顆球的種類 lk(秒)、球速 v(秒)；回傳認成什麼
function tip({ lk, v, rp, cls }) {
  let now = 1e5; const T0 = now, vel = new V3(), U = { hv: vel }, m = { parent: {}, userData: U }, B = { v: vel, lk: null }; if (!rp && !cls) U.ball = B;
  const RP = { on: !!rp, t: 10, speed: 0.4, A: { hits: rp || [] } }, av = { arms: [], real: {}, _tk: 'spike', body: { position: { y: 0.5 } }, g: { position: new V3(), rotation: { y: 0 } } };
  const f = new Function('THREE', 'performance', 'RP', 'LIVE_BALLS', 'VB', 'rcvClock', `${N('rcvFix')}\n${N('realHitAim')}\nreturn realHitAim;`)({ Vector3: V3 }, { now: () => now }, RP, new Set([m]), { ts: 0.7 }, () => RP.on ? RP.t * 1000 : now);
  U.lock = { av, t0: now, C: new V3(0, 2.8, 0.4) }; let A; const R = []; for (let i = 0; i < 18; i++) { const s = (now - T0) / 1000; vel.set(0, 0, v(s)); if (cls) U.lk = lk(s); else B.lk = lk ? lk(s) : null; A = f(av); R.push(!!A.soft); now += 1000 / 60; RP.t += RP.speed / 60; } return [R[3], R.at(-1)];
}
const both = (r, x, w) => assert.deepEqual(r, [x, x], w);
both(tip({ lk: () => 'tip', v: () => 5 }), true, '吊球要認得'); both(tip({ lk: () => 'tip', v: () => 10 }), true, '快一點的吊球也是吊球');
both(tip({ lk: () => 'spike', v: () => 22 }), false, '重扣'); both(tip({ lk: (s) => (s < 0.03 ? 'spike' : 'block'), v: (s) => (s < 0.03 ? 22 : 4) }), false, '重扣馬上被攔、變慢：還是重扣'); both(tip({ lk: () => 'block', v: () => 4 }), false, '看到時已經被攔');
assert.equal(tip({ lk: (s) => (s < 0.06 ? 'set' : 'tip'), v: () => 5 })[1], true, '消息晚一點到也要認得'); assert.equal(tip({ lk: (s) => (s < 0.06 ? 'set' : 'spike'), v: () => 7 })[1], false, '消息晚到的重扣');
both(tip({ rp: [{ t: 10, v: 20, kind: 'spike' }], v: () => 20 * 0.7 * 0.4 }), false, '慢動作重播的重扣'); both(tip({ rp: [{ t: 10, v: 20 * 0.7, auto: true }], v: () => 20 * 0.7 * 0.4 }), false, '沒記種類的舊重播：重扣'); both(tip({ rp: [{ t: 10, v: 5, kind: 'tip' }], v: () => 1.4 }), true, '重播的吊球'); both(tip({ rp: [{ t: 9.4, v: 5, kind: 'set' }, { t: 10, v: 5 * 0.7, auto: true }], v: () => 1.4 }), true, '沒記種類的舊重播：吊球');
both(tip({ cls: true, lk: () => 'spike', v: () => 8 }), false, '教室的扣球'); both(tip({ cls: true, lk: () => 'tip', v: () => 4 }), true, '教室的吊球');
assert.match(rd('13-z-classroom.js'), /CLS\.ball\.userData\.lk = s && s\.k/, '教室每一段球要寫是哪一種碰球');
console.log('PASS 吊球：比賽、連線、重播、教室都照碰球種類認，被攔變慢不改判');

// 站姿：跑 07-z-ready.js
function stage({ guest, hz = 60 }) {
  let now = 5e4; const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ps = Array.from({ length: 12 }, () => ({ real: { std: { w: 0 } }, body: { position: { y: 0 } }, g: { position: { x: 1, z: 1 } } })), VM = { on: true, phase: 'rally', sc: [3, 2], team: [ps.map((_, i) => i), []], ball: null, whT: 5e4 - 9000, host: !guest };
  const LIFE = { rT: -1e9 }, AVP = { idle: { rest: true, hip: [0, 0], kn: [0, 0], hab: [0, 0] }, ready: { hip: [1, 1], kn: [1, 1] } };
  new Function('performance', 'VBSettings', 'LIFE', 'AVP', 'VM', 'RP', 'TP', 'FPBODY', 'balls', 'emoAvOf', 'emoTossed', 'vmL', 'clamp', 'lifeEase', 'avMix', 'PHONE_VIEW', rd('07-z-ready.js'))({ now: () => now }, { sample: true }, LIFE, AVP, VM, { on: false }, {}, { act: false }, [], (i) => ps[i - 0] || ps[0], () => false, () => [1, 0], clamp, (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, (a) => a, false);
  VM.team[0] = ps.map((_, i) => i + 1); const av = (i) => ps[i - 1], log = []; LIFE.rS = new Set(ps); LIFE.rT = 1e12;
  const run = (sec) => { for (let i = 0; i < sec * hz; i++) { now += 1000 / hz; ps.forEach((p) => LIFE.ready(p, AVP.idle, 0, false)); log.push([now, ps.filter((p) => p._stand).length]); } };
  run(0.5); VM.phase = 'dead'; run(3); VM.phase = 'serve'; const t0 = now; if (!guest) VM.whT = now + 2500; run(5); return { at: (s) => log.find((r) => r[0] >= t0 + s * 1000)[1], log: log.filter((r) => r[0] >= t0), ps, LIFE, AVP };
}
for (const guest of [false, true]) { const w = guest ? '連線加入的人' : '主機', S = stage({ guest }); assert(S.at(1.2) >= 11, `${w}：等發球時要看得到站姿（${S.at(1.2)}／12 人）`); assert.equal(S.at(4), 0, `${w}：吹哨後要都放掉`);
  const drop = Math.max(...S.log.slice(1).map((r, i) => S.log[i][1] - r[1])); assert(drop <= 4, `${w}：同一格一起蹲下 ${drop} 人`); console.log(`PASS ${w}：等發球看得到站姿，陸續壓低（同一格最多 ${drop} 人）`); }
{ const S = stage({ guest: false }), p = S.ps[0]; p._stand = true; p.real.std.w = 1; p._fpv = true; S.LIFE.ready(p, S.AVP.idle, 0, false); assert(!p._stand && p.real.std.w === 0, '切第一人稱要把站姿歸零'); console.log('PASS 切視角回來不閃剛剛的站姿'); }
