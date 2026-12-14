// 跳發球速（2026-12-14 使用者）：拋的高度、跳的高度、打的時機、力道準度都要影響球速；瞄短又太大力、時機沒抓準會掛網，其他情況一定過網
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert');
const root = path.resolve(__dirname, '..'), src = ['06-interact.js', '11-volley-control.js'].map((f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8')).join('\n');
const fn = (n) => { const m = src.match(new RegExp(`^function ${n}\\([^]*?(?=^(?:function|const|let|//|async) )`, 'm')); assert(m, '找不到 ' + n); return m[0]; };
class V3 { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } length() { return Math.hypot(this.x, this.y, this.z); } }
const c = { THREE: { Vector3: V3 }, clamp: (x, a, b) => Math.max(a, Math.min(b, x)), BALL_R: 0.105, NETS: { men: { h: 2.43 } }, state: { net: 'men' }, toLocalOf: (_, x, z) => [x, z], Math };
vm.createContext(c); for (const r of [/const JSV = [^;]+;/, /const CHG = [^;]+;/]) vm.runInContext(src.match(r)[0], c);
for (const n of ['vbChargeOf', 'serveVel', 'jumpServePower', 'jumpServeVel']) vm.runInContext(fn(n), c);
const court = {}, shoot = (i, depth, chg) => { const C = c.vbChargeOf(chg), J = c.jumpServePower({ ...i, C }), p = new V3(8.6, i.y, 1), r = c.jumpServeVel(p, -depth, -1, J, court, 1), t = 8.6 / -r.v.x, y = i.y + r.v.y * t - 0.5 * r.g * t * t; return { P: J.P, spd: r.v.length(), over: y - 2.43 - 0.105, drop: r.drop, net: r.net, g: r.g }; };
const best = { toss: 1, y: 3.9, early: 0, q: 1 }, mid = { toss: 0.5, y: 3.45, early: 0.2, q: 0.85 }, poor = { toss: 0.1, y: 3.1, early: 0.4, q: 0.5 };
if (process.argv.includes('--table')) for (const [n, i, k] of [['完美', best, 0.8], ['普通', mid, 0.5], ['很差', poor, 0.2], ['時機差但全力', { ...mid, early: 0.35 }, 0.8], ['時機普通全力', mid, 0.8], ['時機普通用力過猛', mid, 1.1]]) console.log(n.padEnd(9), [3.5, 4.5, 5.2, 6, 7.5, 8.7].map((d) => { const r = shoot(i, d, k); return `${d}m ${(r.spd * 3.6).toFixed(0)}km/h${r.over < 0 ? '掛網' : ''}`; }).join('  '));
const S = (i, d, k) => shoot(i, d, k).spd;
assert(S(best, 6, 0.8) > S(mid, 6, 0.5) + 4 && S(mid, 6, 0.5) > S(poor, 6, 0.2) + 1.5, '預設瞄準深度也要看得出好壞');
for (const [k, v] of [['toss', 0], ['y', 3.1], ['early', 0.4], ['q', 0.5]]) assert(S({ ...best, [k]: v }, 8, 0.8) < S(best, 8, 0.8) - 1, `${k} 沒有影響球速`);
for (const g of [0.2, 0.6, 0.95, 1.15]) assert(S(best, 8, g) < S(best, 8, 0.8) - 0.8, '力道沒對準也一樣快：' + g);
for (const i of [best, mid, poor]) for (const d of [6, 7, 8, 8.8]) for (const g of [0.1, 0.5, 0.8, 0.95]) assert(shoot(i, d, g).over > 0, `瞄 ${d} m 不該掛網`);
for (const d of [3, 4, 5]) { assert(shoot(best, d, 0.8).over > 0, '時機完美，短球也要過網'); assert(shoot({ ...poor, early: 0.1, q: 0.8 }, d, 0.15).over > 0, '輕輕打的短球要過網'); }
assert(shoot({ ...mid, early: 0.35 }, 4, 0.8).over < 0, '瞄短又全力、時機沒抓準要掛網');
for (const i of [best, mid, poor, { ...mid, early: 0.35 }]) for (const d of [3.5, 4, 4.5, 5.2, 6, 8]) for (const g of [0.2, 0.5, 0.8, 1.1]) { const r = shoot(i, d, g); assert(!!r.net === r.over < 0, '「太短又太大力」的提示要跟真的掛網一致'); }
for (const d of [3, 6, 9]) { const r = shoot(best, d, 0.8); assert(r.spd <= 31 && r.g <= 26.01, '不能超過連線檢查的上限'); }
console.log('跳發球速檢查通過');
