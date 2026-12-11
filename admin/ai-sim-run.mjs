// 管理平台「調整 AI」的試打：用這台電腦上（已存檔）的電腦數值，讓電腦自己打幾場，印出統計（JSON 一行）
//   node admin/ai-sim-run.mjs <2|6> <我方強度> <對方強度> <場數> [對方菜鳥程度 0～1]
import { playMatch, summary } from '../server/match/ai-metrics.mjs';

const [, , mode = '2', a = '3', b = '3', n = '6', rk = '0'] = process.argv;
const six = mode === '6', lvA = +a, lvB = +b, games = Math.max(1, Math.min(30, +n || 6)), r = Math.max(0, Math.min(1, +rk || 0));
const t0 = Date.now(), list = [];
let winA = 0, ptsA = 0, ptsB = 0;
for (let i = 0; i < games; i++) {
  const m = playMatch({ six, lvs: [lvA, lvB], lv: lvA, seed: 1 + i * 7919, rk: r ? [0, r] : null, maxSec: 1500 });
  list.push(m); if (m.sc[0] > m.sc[1]) winA++; ptsA += m.sc[0]; ptsB += m.sc[1];
}
const s = summary(list), K = {};
for (const m of list) for (const [k, v] of Object.entries(m.kinds || {})) K[k] = (K[k] || 0) + v;
console.log(JSON.stringify({ ms: Date.now() - t0, games, winA, ptsA, ptsB, kinds: K, ...s }));
