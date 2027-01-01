'use strict';
// 扣、吊、攔、發都不能被當成舉球（12-26：舉球新動作上線前，重播裡的電腦扣完球兩手又一起舉高，當時所有檢查都過、沒有一支會看這件事）
//   直接抽 07-net.js 的 realSetAim／realHitAim，照遊戲每格的順序跑：碰到球 → 0.05 秒後姿勢標記放掉 → 0.6 秒內都不能開始「舉球推出去」（av._snd.push）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(process.env.NET_SRC || path.join(__dirname, '../src/gym/game/07-net.js'), 'utf8');
const fn = (n) => { const i = src.indexOf(`function ${n}(`); if (i < 0) return ''; const line = src.slice(i, src.indexOf('\n', i)); return line.trimEnd().match(/\}(\s*\/\/.*)?$/) ? line : src.slice(i, src.indexOf('\n}', i) + 2); };
assert(fn('realSetAim') && /realSetAim\(av\);/.test(src), '找不到舉球那段');
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } clone() { return new V3(this.x, this.y, this.z); }
  addScaledVector(o, k) { return this.set(this.x + o.x * k, this.y + o.y * k, this.z + o.z * k); } lerp(o, k) { return this.set(this.x + (o.x - this.x) * k, this.y + (o.y - this.y) * k, this.z + (o.z - this.z) * k); } length() { return Math.sqrt(this.lengthSq()); }
  lengthSq() { return this.x ** 2 + this.y ** 2 + this.z ** 2; } multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); } normalize() { return this.multiplyScalar(1 / (Math.sqrt(this.lengthSq()) || 1)); } setFromMatrixPosition(m) { return this.copy(m); } }
const code = `const RCV_LEAD = 0.45, RCV_P = new THREE.Vector3(), RB_P = new THREE.Vector3(); const rcvClock = () => RP.on ? RP.t * 1000 : performance.now();
${(src.match(/^const (?:AIM_WIN|aimSame|aimNear)\b.*$/gm) || []).join('\n')} const stepT = 0;
${['aimClock', 'aimScan', 'aimSoft', 'rcvFix', 'rcvRpHit', 'sndStay', 'realSetAim', 'realHitAim'].map(fn).join('\n')}
return { realSetAim, realHitAim: typeof realHitAim === 'function' ? realHitAim : () => {} };`;
function run({ tk, kind, jump = 0, rp = false, after = null, srv = false }) {
  let now = 1e5; const env = { THREE: { Vector3: V3 }, performance: { now: () => now }, vmWireNow: () => now, SHARE_CLK: null, RP: { on: rp, t: 100, speed: 1, A: rp ? { hits: [], tracks: new Map() } : null }, TP: {}, FPBODY: {}, VB: { ts: 1 }, VM: { ai: new Map() }, walk: { on: true }, camera: { position: new V3(0, 1.6, 0) }, balls: [], LIVE_BALLS: new Set(), ballShown: () => true, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), rpTrackIdx: () => 0 };
  const f = new Function(...Object.keys(env), code)(...Object.values(env)), pos = new V3(0, 2.6 + jump, 0.4), ud = { hv: new V3(0, -3, 0) }, ball = { parent: {}, position: pos, matrixWorld: pos, updateWorldMatrix() {}, userData: ud }; env.LIVE_BALLS.add(ball);
  const av = { arms: [], real: { step: null }, _tk: tk, _srvBall: srv ? ball : null, g: { position: new V3(), rotation: { y: 0 } }, body: { position: new V3(0, jump, 0) } }; let push = -1;
  const frame = () => { f.realSetAim(av); f.realHitAim(av); push = Math.max(push, av._snd.push); now += 1000 / 60; env.RP.t += 1 / 60; };
  for (let i = 0; i < 12; i++) frame(); push = -1;   // 碰球前
  ud.lock = { av, t0: now, C: pos.clone(), kind }; ud.hv = new V3(0, 2, 8); av._srvBall = null;
  for (let i = 0; i < 36; i++) { if (i === 3) av._tk = after; frame(); }
  return push;
}
let n = 0;
for (const rp of [false, true]) for (const kind of ['set', 'spike', 'reach', 'block']) for (const after of [null, 'keep']) for (const [name, o] of [['扣球', { tk: 'spike', jump: 0.8 }], ['吊球', { tk: 'spike', jump: 0.6 }], ['攔網', { tk: 'block', jump: 0.7 }], ['跳發', { tk: 'spike', jump: 0.8, srv: true }], ['站著發球', { tk: 'spike', srv: true }]]) {
  const p = run({ ...o, kind, rp, after: after ? o.tk : null }); n++;
  assert(p < 0, `${name}被當成舉球（${rp ? '重播' : '比賽當下'}、碰球猜成 ${kind}、${after ? '姿勢還在' : '姿勢已放掉'}）：兩手會又一起舉高`);
}
// 反過來：真的舉球一定要認得到，不然這支等於沒檢查
for (const rp of [false, true]) for (const jump of [0, 0.5]) for (const kind of ['set', 'spike', 'reach']) { assert(run({ tk: 'set', jump, kind, rp, after: 'set' }) >= 0, '真的舉球反而沒認到'); n++; }
console.log(`PASS 扣、吊、攔、發都不會被當成舉球，真的舉球照樣認得到（${n} 種情況）`);
