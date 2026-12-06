// AI 天梯：在另一條執行緒真的模擬一整場 AI 對 AI（2026-12-02 使用者要「真的模擬」），不卡大廳和比賽
// workerData：{ six, lvs: [[強度…],[…]], names: [[名字…],[…]], seed }；回傳 { sc, sets, over, sec }
import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import { createGameCore } from '../match/game-core.mjs';
import { cardFor } from '../../engine/ai-brain.js';

const { six, lvs, names, seed, ids } = workerData;
let clock = 100000; const performance = { now: () => clock };   // 假時鐘：不用等真的時間，算完就結束
let s = seed; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
const g = createGameCore({ env: { performance } });
g.setState(JSON.parse(fs.readFileSync(new URL('../match/venue-bs-shenjing.json', import.meta.url), 'utf8')));
g.walk.x = 40; g.walk.z = 40;   // 沒有真人
const c = g.state.items.find(i => i.type === 'vb'); g.GAME_RNG.s = seed;
const n = six ? 6 : 2, bots = {};
for (const t of [0, 1]) for (let k = 0; k < n; k++) bots[`ai${t}${k}`] = { name: names[t][k], lv: lvs[t][k] };
g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, bots });   // 跟積分賽一樣：一局 15 分
const seats = [Array(n).fill(null), Array(n).fill(null)];
if (six) g.vm6Start(c, -1, {}, seats); else g.vmStart(c, -1, null, [], seats);
for (const [id, a] of g.VM.ai) if (bots[id]) { a.lv = bots[id].lv; const bid = ids && ids[a.team] && ids[a.team][+id.slice(3)]; if (bid) a.prof = cardFor(bid); }   // 能力卡（2026-12-06）
const MAX = 60 * 60 * 30;   // 比賽時間最多 30 分鐘（卡住就放棄這場）
let steps = 0;
while (g.VM.on && g.VM.phase !== 'over' && steps < MAX) {
  clock += 1000 / 60; g.step(1 / 60); steps++;
  if (steps % 1200 === 0) await new Promise(r => setImmediate(r));   // 讓主執行緒有機會叫停
}
parentPort.postMessage({ sc: g.VM.sc.slice(), sets: g.VM.sets ? g.VM.sets.slice() : null, over: g.VM.phase === 'over', sec: Math.round(steps / 60) });
