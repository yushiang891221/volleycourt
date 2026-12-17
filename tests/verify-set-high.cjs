// 12-15 使用者：「三號位高球沒辦法貼著網子面向標竿舉，一定會流出去」→ 大力＝舉得更高、落點還是 3 號位；原本打得到的球照舊
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, '');
const fn = (n) => { const i = src.indexOf(`\nfunction ${n}(`); assert(i >= 0, n); const line = src.slice(i + 1, src.indexOf('\n', i + 1)); return line.trimEnd().endsWith('}') && line.split('{').length === line.split('}').length ? line : src.slice(i + 1, src.indexOf('\n}\n', i) + 2); };
const c = { Math, Set, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), VM: { on: false }, walk: { yaw: 0, pitch: 0 }, vbCourt: () => ({ lx: 5, c: {} }), toWorldOf: (_, x, z) => [x, z], toLocalOf: (_, x, z) => [x, z], vbManualSetJumpers: () => [], vmRotSet: () => false,
  vbSetPhone: () => false };   // 12-16 手機抬頭角度另外換算（vbSetPhone 是一行 const，fn() 抽不到）：這裡測電腦版
vm.createContext(c); for (const n of ['vbManualSetShot', 'vbManualSetNeed', 'vbManualSetSpots', 'vbManualSetSteep', 'vbManualSetAssist', 'vbManualSetAim', 'vbManualSetName', 'vbManualSetRoute']) vm.runInContext(fn(n), c);
const deg = Math.PI / 180, H = 1.95;
// 照修正後的角度、球速飛：掉到 2.95 m 高的地方、最高點
function fly(p, f) { const vy = Math.sin(f.angle) * f.speed, vh = Math.cos(f.angle) * f.speed, T = (vy + Math.sqrt(vy * vy - 19.6 * (2.95 - p.y))) / 9.8; return { x: p.x - Math.sin(f.yaw) * vh * T, z: p.z - Math.cos(f.yaw) * vh * T, top: p.y + vy * vy / 19.6, T }; }
const go = (p, yaw, pitch, sec) => c.vbManualSetAssist(p, c.vbManualSetShot(false, sec, yaw, pitch * deg));
const along = Math.PI;   // 面向 +z＝沿著網子看 4 號位那根標竿
// 12-16 使用者（電腦）「舉球很難舉到前排」：抬頭看球時力道對得上 4 號位就舉給 4 號位；力道離 4 號位差很多（小力）才舉直給 3 號位
for (const x of [0.8, 1.2]) for (const z of [-1.3, -0.9, -0.4]) for (const pitch of [61.5, 62.5, 63]) {
  const p = { x, y: H, z }, f = go(p, along, pitch, 0.2), q = fly(p, f);
  assert(f.hit && f.spot.name === '3 號位' && f.steep, `貼網 ${x},${z} 抬頭 ${pitch} 小力：${f.spot && f.spot.name}`);
  assert(Math.hypot(q.x - 1, q.z) < 0.03, '落在 3 號位'); assert(q.x > 0.3, '沒有飛過網'); assert(q.top > 3.2, `夠高 ${q.top.toFixed(1)}`);
}
for (const z of [-1.3, -0.9]) for (const pitch of [58, 61, 63, 70]) for (const sec of [0.45, 0.6]) {
  const f = go({ x: 0.8, y: H, z }, along, pitch, sec); assert(f.hit && f.spot.name === '4 號位' && !f.steep, `抬頭 ${pitch} 按 ${sec} 舉得到 4 號位：${f.spot && f.spot.name}`);
}
// 抬頭 60 度以內（12-17 以前是 55）：不管力道多大，都跟以前一模一樣（只多一句提示）
for (const pitch of [20, 40, 52, 55, 58, 60]) for (const sec of [0.3, 0.4, 0.5, 0.6]) for (const z of [-2, -0.9]) { const p = { x: 0.8, y: H, z }, shot = c.vbManualSetShot(false, sec, along, pitch * deg), f = c.vbManualSetAssist(p, shot), o = c.vbManualSetAim(p, shot, false); for (const k of ['yaw', 'speed', 'hit']) assert.equal(f[k], o[k]); assert.equal(f.angle, shot.angle); }
assert.equal(go({ x: 0.8, y: H, z: -0.9 }, along, 50, 0.6).up, '3 號位');
// 原本打得到 4 號位的球：角度、球速跟以前完全一樣
{ const p = { x: 1, y: H, z: -1.2 }, yaw = Math.atan2(0, -4.5), need = (a) => c.vbManualSetNeed(4.5, 1, a * deg).speed;
  for (const a of [45, 60, 70, 75]) { const shot = { yaw, angle: a * deg, speed: need(a) * 1.05 }, f = c.vbManualSetAssist(p, shot), o = c.vbManualSetAim(p, shot, false); assert.equal(f.spot.name, '4 號位', String(a)); assert.equal(f.speed, o.speed); assert.equal(f.yaw, o.yaw); assert.equal(f.angle, shot.angle); } }
// 抬頭 60 度以下的出手角度：55～60 度停在 75 度，62.5 度以上 88 度
for (const [p, a] of [[0, 35], [20, 35], [37.5, 55], [55, 75], [58, 75], [60, 75], [62.5, 88], [63, 88]]) assert(Math.abs(c.vbManualSetShot(false, 0.5, 0, p * deg).angle / deg - a) < 1e-9);
// 旁邊沒有攻擊點就不亂幫
assert.equal(go({ x: 1, y: H, z: -1 }, -Math.PI / 2, 45, 0.6).hit, false);
// 12-17 使用者「太容易變成往上方舉、要舉高到前排的球變成舉在後排」：面向後場抬頭看球，直上舉不會給後排點
for (const pitch of [56, 58, 60, 61, 63]) for (const sec of [0.1, 0.2, 0.35]) for (const z of [-0.5, 0, 0.5]) {
  const f = go({ x: 1, y: H, z }, -Math.PI / 2, pitch, sec); assert(!(f.steep && f.spot.name.startsWith('後排')), `面向後場 ${pitch} 度 ${sec}：${f.spot && f.spot.name}`);
}
console.log('PASS 貼網小力舉直給 3 號位、抬頭看球力道對得上就舉給 4 號位、原本的舉球照舊');
