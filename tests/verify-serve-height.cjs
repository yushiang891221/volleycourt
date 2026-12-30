'use strict';
// 12-31 使用者「確保發球第三人稱 第一人稱去看球都是正常的位置被打出去 如果有那種已經是在腳的高度然後還打出去的就要避免」
//   每種發球（原地拋、矮拋、高拋站著打；跳發、跳飄；手機自動跑跳）不管早按晚按：打出去那一格球離腳底至少 1.9 公尺、手搆得到；照著「發亮再按」一定打得到；太低就打不到，還要說原因
//   看別人發球在 verify-serve-hand-net.cjs
const assert = require('node:assert/strict'), { serveTry } = require('./serve-height-sim.cjs');
const LOW = 1.9, KINDS = { 原地拋: { chg: 0.1 }, 矮拋站著打: { chg: 0.35 }, 高拋站著打: { chg: 0.75 }, 拋最高站著打: { chg: 1 }, 跳飄: { chg: 0.35, jump: true }, 跳發: { chg: 0.75, jump: true }, 全力跳發: { chg: 1, jump: true } };
let n = 0; const good = (r, w) => { n++; if (!r.ok) return; assert(r.hit.y >= LOW - 0.005, `${w}：打出去時球只離腳底 ${r.hit.y.toFixed(2)} 公尺`); assert(r.hit.y <= 2.5, `${w}：球太高 ${r.hit.y.toFixed(2)}`); assert(r.hit.d <= 0.75, `${w}：手離球 ${r.hit.d.toFixed(2)} 公尺`); };
for (const [k, o] of Object.entries(KINDS)) for (const fps of [20, 30, 60]) {
  let ok = 0; for (let e = -0.5; e <= 0.6; e += 0.04) { const r = serveTry({ ...o, fps, at: (h, i) => i + e }); good(r, `${k} ${fps} 張 早晚 ${e.toFixed(2)}`); if (Math.abs(e) <= 0.1) { assert(r.ok, `${k} ${fps} 張：差 ${e.toFixed(2)} 秒也要打得到 ${r.says}`); } ok += r.ok; }
  for (const re of o.jump ? [0, 0.1] : [0.15, 0.25, 0.35]) { const r = serveTry({ ...o, fps, at: (h) => h == null ? null : h + re }); good(r, k); assert(r.ok, `${k} ${fps} 張：看到發亮過 ${re} 秒按要打得到 ${r.says}`); assert.equal(r.up0, null, `${k}：球往上飛的時候不能亮`); }
  const r = serveTry({ ...o, fps, at: (h, i) => i + 0.4 }); if (!r.ok) assert(r.says.some((t) => /按太晚|發球失誤/.test(t)), `${k}：沒打到要說原因 ${r.says}`);
}
for (const chg of [0.3, 0.45, 0.55, 0.75, 1]) for (const back of [0.1, 1, 2.4]) for (const fps of [15, 30, 60]) for (const hold of [0.05, 0.2, 0.33, 0.45, 0.55]) { const r = serveTry({ chg, back, fps, auto: true, jump: true, press: 0.05, hold }); good(r, `手機自動 ${chg} ${back} ${fps} ${hold}`); assert(r.ok, `手機自動要打得到 ${[chg, back, fps, hold]} ${r.says}`); }
// 太低真的打不到：球掉到頭以下才按
{ const r = serveTry({ chg: 0.1, fps: 60, at: (h, i) => i + 0.32 }); assert(!r.ok && r.says.some((t) => /按太晚/.test(t)), '掉到頭以下要打不到 ' + JSON.stringify(r.hit) + r.says); }
// 在手邊放慢：一格一格都往下、不停住、不往回，拋出去往上那段不變
{ const r = serveTry({ chg: 0.75, fps: 60, at: () => null }), Y = r.Y.slice(26); let top = Y.indexOf(Math.max(...Y)); for (let i = top + 6; i < Y.length; i++) assert(Y[i] < Y[i - 1] - 0.01, '球不能停在空中'); }
console.log(`發球高度檢查通過：${n} 球都在離腳底 ${LOW} 公尺以上打出去`);
