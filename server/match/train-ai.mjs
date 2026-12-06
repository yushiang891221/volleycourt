// AI 戰術腦訓練（2026-12-06 使用者：讓 AI 照各自的能力越練越聰明）
//   node server/match/train-ai.mjs [代數=8] [每組人數=10] [每個候選打幾場=6] [同時幾條執行緒=4]
// 做法：演化策略（自我對打）。每種能力卡風格（engine/ai-brain.js 的 STYLES，再加上沒有卡片的一般 AI＝all）各練一顆「戰術腦」：
//   1. 一組候選腦（第一代從預設值附近隨機撒），每顆腦帶著那種風格的能力卡，跟「全能型＋目前最好的腦」打 2 對 2（強度隨機 1.5～4.5）
//   2. 同一代所有候選打同樣幾個亂數種子（比較公平），用淨得分率排名，留前 3 名，從它們附近再撒下一代（範圍越來越小）
//   3. 最後一代的冠軍再跟預設腦多打一輪確認真的比較強才採用，寫回 engine/ai-brain.js 的 TRAINED
// 只比戰術（怎麼判斷、怎麼選），能力（跑多快、扣多重）照強度和能力卡，不會因為訓練變強；所以「同積分的 AI 比較聰明」而不是「作弊」。
// 2026-12 注意：使用者電腦曾經被吃滿 CPU 重開機 → 預設 4 條執行緒、低優先權。
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { STYLES, BRAIN_RANGE, DEFAULT_BRAIN, TRAINED } from '../../engine/ai-brain.js';

const KEYS = Object.keys(BRAIN_RANGE);

if (!isMainThread) {
  try { os.setPriority(19); } catch {}
  const { playMatch } = await import('./ai-metrics.mjs');
  parentPort.on('message', ({ id, job }) => {
    // job：{ brain, base, card, lv, seed } → 回傳淨得分率（-1～1）
    const prof = {}; for (const k of [0, 1]) { if (job.card) prof[`ai0${k}`] = job.card; if (job.baseCard) prof[`ai1${k}`] = job.baseCard; }
    const m = playMatch({ six: false, lv: job.lv, seed: job.seed, to: 11, prof, brain: { 0: job.brain, 1: job.base }, maxSec: 900 });
    parentPort.postMessage({ id, v: (m.sc[0] - m.sc[1]) / Math.max(1, m.sc[0] + m.sc[1]) });
  });
} else {
  const [gens = 8, pop = 10, games = 6, threads = 4] = process.argv.slice(2).map(Number);
  try { os.setPriority(19); } catch {}
  const pool = Array.from({ length: Math.max(1, Math.min(threads, os.cpus().length - 1)) }, () => new Worker(fileURLToPath(import.meta.url)));
  let seq = 0; const waiting = new Map(), queue = [];
  for (const w of pool) { w.idle = true; w.on('message', ({ id, v }) => { waiting.get(id)(v); waiting.delete(id); w.idle = true; pump(); }); }
  function pump() { for (const w of pool) if (w.idle && queue.length) { const [id, job] = queue.shift(); w.idle = false; w.postMessage({ id, job }); } }
  const run = (job) => new Promise((res) => { const id = ++seq; waiting.set(id, res); queue.push([id, job]); pump(); });

  let rs = 12345; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const clampB = (b) => { const o = {}; for (const k of KEYS) { const [lo, hi] = BRAIN_RANGE[k]; o[k] = Math.round(Math.max(lo, Math.min(hi, b[k])) * 1000) / 1000; } return o; };
  const mutate = (b, sig) => { const o = {}; for (const k of KEYS) { const [lo, hi] = BRAIN_RANGE[k]; o[k] = b[k] + gauss() * sig * (hi - lo); } return clampB(o); };
  async function score(brain, base, card, baseCard, seeds) {
    const v = await Promise.all(seeds.map((s, i) => run({ brain, base, card, baseCard, lv: 1.5 + (i % 4), seed: s })));
    return v.reduce((a, b) => a + b, 0) / v.length;
  }
  const flat = { style: 0, s: {} };
  const targets = [['all', null], ...STYLES.map((st, i) => [i, { style: i, s: st.s }])];
  const out = { ...TRAINED }, report = [], t0 = Date.now();
  for (const [key, card] of targets) {
    const start = { ...DEFAULT_BRAIN, ...(out[key] || {}) };
    let elite = [start], sig = 0.22, champ = null;
    for (let g = 0; g < gens; g++) {
      const seeds = Array.from({ length: games }, () => 1 + Math.floor(rnd() * 2e9));
      const cand = [...elite]; while (cand.length < pop) cand.push(mutate(elite[cand.length % elite.length], sig));
      const sc = await Promise.all(cand.map((b) => score(b, start, card, card ? flat : null, seeds)));
      const order = cand.map((b, i) => [b, sc[i]]).sort((p, q) => q[1] - p[1]);
      elite = order.slice(0, 3).map((x) => x[0]); champ = order[0]; sig *= 0.82;
      process.stdout.write(`  ${key === 'all' ? '一般 AI' : STYLES[key].name} 第 ${g + 1} 代：最好 ${(champ[1] * 100).toFixed(1)}%\n`);
    }
    // 確認：冠軍 vs 預設腦，換一批沒看過的種子多打一些
    const seeds = Array.from({ length: games * 6 }, () => 1 + Math.floor(rnd() * 2e9));
    const v = await score(champ[0], DEFAULT_BRAIN, card, card ? flat : null, seeds), base = await score(DEFAULT_BRAIN, DEFAULT_BRAIN, card, card ? flat : null, seeds);
    const gain = v - base, keep = gain > 0.025;   // 要明顯比較好才採用（場數有限，差一點點可能只是運氣）
    if (keep) out[key] = champ[0];
    report.push({ 風格: key === 'all' ? '一般 AI' : STYLES[key].name, 預設腦淨得分率: +(base * 100).toFixed(1), 訓練後: +(v * 100).toFixed(1), 採用: keep });
    console.log(`${key === 'all' ? '一般 AI' : STYLES[key].name}：預設 ${(base * 100).toFixed(1)}% → 訓練後 ${(v * 100).toFixed(1)}%${keep ? '（採用）' : '（沒比較好，不採用）'}`);
  }
  for (const w of pool) w.terminate();
  if (process.env.DRY) { console.table(report); console.log('DRY：不寫檔'); process.exit(0); }
  // 寫回 engine/ai-brain.js（只換 TRAINED 那一行）
  const file = new URL('../../engine/ai-brain.js', import.meta.url), src = fs.readFileSync(file, 'utf8');
  const line = `export const TRAINED = ${JSON.stringify(out)};`;
  if (!/^export const TRAINED = .*;$/m.test(src)) throw new Error('engine/ai-brain.js 找不到 TRAINED 那一行');
  fs.writeFileSync(file, src.replace(/^export const TRAINED = .*;$/m, line));
  console.table(report);
  console.log(`完成，花了 ${Math.round((Date.now() - t0) / 1000)} 秒；已寫回 engine/ai-brain.js`);
}
