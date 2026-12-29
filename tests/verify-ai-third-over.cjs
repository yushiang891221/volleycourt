// 12-23 使用者「感覺沒有第三球只要碰到一定會回對方場上的那種感覺」→「一定送回對面」：電腦第三下救球（撲、背舉、往上撈）只要碰到，就過網、落在對面場內
//   真的跑 aiRescue＋vmAiTouch 的球速，各種位置、最差的程度、最大的誤差都要過；第二下照舊留在自己這邊
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../engine/ai.js'), 'utf8');
const fn = (name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); const lines = src.slice(i).split('\n'); for (let n = 1; n < lines.length; n++) { const body = lines.slice(0, n).join('\n'); try { new vm.Script(body); return body; } catch {} } throw name; };
const vol = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, ''), arcAt = vol.indexOf('const OVER_TOP ='), arc = vol.slice(arcAt, vol.indexOf('\n}\n', arcAt) + 2);   // 12-29 過網球路跟玩家共用 vbNetArc
class V { constructor(x, y, z) { Object.assign(this, { x, y, z }); } clone() { return new V(this.x, this.y, this.z); } lerp(o, k) { this.x += (o.x - this.x) * k; this.y += (o.y - this.y) * k; this.z += (o.z - this.z) * k; return this; } }
const R = 0.105, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function rescue({ n, x, B, netH = 2.43, g = 0, side = 1, err = 1.2 }) {
  let shot = null, whiff = false; const a = { id: 'a1', team: 0, x: x * side, y: 0, z: 0 }, ball = { m: { position: new V(B.x * side, B.y, B.z) } }, bl = { ...B, x: B.x * side, vx: B.vx * side };
  const ctx = { Math, performance: { now: () => 0 }, aiSmall: () => false, vmSetRush: () => 0, setArcT: (t) => t, aiPay: () => {}, aiPanBusy: () => false, aiSoft: () => 0, vmAiOwnSide: () => true, aiLv: () => ({ setErr: err, passErr: err, speed: 1 }), aiDiveWait: (a2, B2, go) => go(),
    G: { VM: { t: 0, touch: { team: 0, n: n - 1 }, team: [['a1', 'a2']], ball }, gameRandom: () => 0.95, rkGauss: () => g, clamp, BALL_R: R, NETS: { n: { h: netH } }, state: { net: 'n' }, THREE: { Vector3: V },
      vmPos: () => ({ x: 3, z: 0 }), vmSide: () => side, vmSmallCount: () => 2, vmBallL: () => bl, vmL: (X, Z) => [X, Z], vmW: (X, Z) => [X, Z], vbMarkSet: () => {}, vmOnTouch: () => {},
      vmPredL: (b) => ({ x: b.x + b.vx * 0.15, z: b.z + b.vz * 0.15, t: 0.15 }), vbLaunch: (b, p, v) => { shot = { p, v }; } } };
  vm.createContext(ctx); Object.assign(ctx, { BALL_R: R, NETS: ctx.G.NETS, state: ctx.G.state }); vm.runInContext(arc, ctx); ctx.G.vbNetArc = ctx.vbNetArc; for (const f of ['vmAiTouch', 'aiRescue']) vm.runInContext(fn(f), ctx);
  assert.equal(ctx.aiRescue(a, bl, side, null), true, '這球要出手'); whiff = a.down > 0; assert(shot && !whiff, '有碰到球');
  const { p, v } = shot, tl = (v.y + Math.sqrt(v.y * v.y + 19.6 * (p.y - R))) / 9.8, tn = -p.x / v.x;
  return { top: p.y + Math.max(0, v.y) ** 2 / 19.6, land: [(p.x + v.x * tl) * -side, p.z + v.z * tl], net: tn > 0 && tn < tl ? p.y + v.y * tn - 4.9 * tn * tn : -1 };
}
const kinds = { 背對網撲: (x) => ({ x: x + 1.6, y: 0.4, z: 0, vx: 2, vy: -3, vz: 0 }), 面向網撲: (x) => ({ x: x - 1.6, y: 0.4, z: 0, vx: -2, vy: -3, vz: 0 }), 往上撈: (x) => ({ x: x + 0.5, y: 0.7, z: 0, vx: 1, vy: -1, vz: 0 }), 背舉: (x) => ({ x: x + 0.5, y: 2.0, z: 0, vx: 1, vy: -1, vz: 0 }) };
let cnt = 0;
for (const [k, mk] of Object.entries(kinds)) for (const x of [2, 5, 8, 11]) for (const netH of [2.24, 2.43]) for (const g of [-3, 0, 3]) for (const side of [1, -1]) {
  const r = rescue({ n: 3, x, B: mk(x), netH, g, side }), tag = `${k} 離網 ${x} m 誤差 ${g}：`;
  assert(r.top <= 4.81, tag + '太高 ' + r.top.toFixed(1)); assert(r.net > netH + R + 0.2, tag + '過網高度 ' + r.net.toFixed(2)); assert(r.land[0] > 0.8 /* 貼著網撈的落點近一點（12-29 不再飛 5～12 公尺高） */ && r.land[0] < 9 && Math.abs(r.land[1]) < 4.5, tag + '落點 ' + r.land.map((q) => q.toFixed(1))); cnt++;
}
for (const [k, mk] of Object.entries(kinds)) assert(rescue({ n: 2, x: 6, B: mk(6), err: 0.2 }).land[0] < 0, '第二下留在自己這邊：' + k);
console.log(`PASS 電腦第三下救球只要碰到就過網、落在對面場內（${cnt} 種）；第二下照舊`);
