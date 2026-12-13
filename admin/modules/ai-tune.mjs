// 12-11 調整 AI（使用者：AI 還是常被抱怨，想要自己調 AI 的能力和參數）
//   讀／改這幾個地方（改之前都有備份，進「待推清單」）：
//   1. 五個等級的數值 VM_LEVELS：src/gym/game/12-match-2v2.js（網頁練習模式、gym.html）＋ server/match/game-core.mjs（台北伺服器的比賽，從 src/gym 抄過去的同一行）
//   2. 積分 → 電腦強度曲線 AI_CURVE：server/shared/matchmaker.mjs
//   3. 真人的電腦隊友高幾階（只限對手全是電腦）：server/shared/matchmaker.mjs 的 AI_MATE_UP（12-11 取代「1000 分以下＋300」）
//   4. 電腦舉給真人的機率 HUMAN_SET：engine/ai.js
//   試打：admin/ai-sim-run.mjs 用存好的數值讓電腦自己打幾場
import path from 'node:path';
import { REPO, readText, patchFile, buildGym, log, run } from '../lib.mjs';

async function gitOut(args, opt) { const r = await run('git', args, opt); if (!r.ok) throw new Error('git 失敗：' + r.err.slice(0, 200)); return r.out; }

const F = {
  lvSrc: 'src/gym/game/12-match-2v2.js',
  lvCore: 'server/match/game-core.mjs',
  curve: 'server/shared/matchmaker.mjs',
  mate: 'server/shared/matchmaker.mjs',
  human: 'engine/ai.js',
};
const LV_RE = (n) => new RegExp(`^([ \\t]*)${n}: (\\{ name: [^\\r\\n]*?\\}),?([ \\t]*\\/\\*[^\\r\\n]*\\*\\/)?[ \\t]*$`, 'm');
const CURVE_RE = /AI_CURVE = (\[[^\r\n;]*\]);/;
const MATE_RE = /export const AI_MATE_UP = (\{[^\r\n;]*\});/;
const mateObj = (t) => evalObj(t);
const HUMAN_RE = /const HUMAN_SET = ([\d.]+);/;

// 每一項的中文說明、範圍（畫面和存檔檢查共用）
export const FIELDS = [
  { k: 'speed', name: '跑速', unit: '公尺／秒', min: 2, max: 9, step: 0.1, tip: '電腦跑去接球、補位的最快速度。越大越快，越來得及接到遠的球。' },
  { k: 'react', name: '反應時間', unit: '秒', min: 0, max: 1, step: 0.01, tip: '球打過來後，電腦要多久才開始動。越小越快反應。' },
  { k: 'passErr', name: '接球誤差', unit: '', min: 0, max: 2, step: 0.01, tip: '接發球、接扣球傳到舉球位置的偏差。越小傳得越準。' },
  { k: 'setErr', name: '舉球誤差', unit: '', min: 0, max: 1, step: 0.005, tip: '舉球的偏差。越小舉得越漂亮、攻擊手越好打。' },
  { k: 'miss', name: '接噴機率', unit: '%', pct: true, min: 0, max: 0.8, step: 0.01, tip: '重扣、快球直接接噴（碰到但球飛走）的機率。' },
  { k: 'spike0', name: '扣球最慢', unit: '公尺／秒', min: 8, max: 40, step: 0.5, tip: '扣球速度的下限。' },
  { k: 'spike1', name: '扣球最快', unit: '公尺／秒', min: 8, max: 40, step: 0.5, tip: '扣球速度的上限。越快越難接。' },
  { k: 'out', name: '扣發出界率', unit: '%', pct: true, min: 0, max: 0.5, step: 0.005, tip: '扣球、發球打出界的機率。越小越少送分。' },
  { k: 'net', name: '掛網率', unit: '%', pct: true, min: 0, max: 0.5, step: 0.005, tip: '扣球、發球打太平掛網的機率。' },
  { k: 'tip', name: '吊球比例', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '攻擊時改成輕吊的比例。' },
  { k: 'block', name: '後排站位', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '12-06 起電腦一定會攔網（等級只影響攔得準不準＝攔網判斷），這一項已經不是攔網機率：只影響 2 打 2 後排防守站多深（80% 以上站 5.5 m，以下站 6 m）。' },
  { k: 'blockSkill', name: '攔網判斷', unit: '', min: 0, max: 1, step: 0.01, tip: '攔網時機和位置準不準（1＝最準）。' },
  { k: 'judge', name: '找空位誤判', unit: '', min: 0, max: 1.5, step: 0.01, tip: '扣球時看攔網手、找空位的判斷雜訊。越小越會打空檔。' },
  { k: 'aim', name: '找空檔能力', unit: '', min: 0, max: 1, step: 0.05, tip: '扣球、發球會不會挑對面沒人的地方打、會不會換線繞過攔網、能打多斜。0＝完全不看隨便打進場內，1＝最會找洞。' },
  { k: 'jump', name: '跳發比例', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '發球時用跳發（強力）的比例。' },
  { k: 'jfloat', name: '跳飄比例', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '發球時用跳飄的比例。' },
  { k: 'float', name: '站飄比例', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '發球時用站著飄球的比例。剩下的就是一般發球。' },
  { k: 'sweet', name: '打到甜蜜點', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '扣球、跳發打得紮實的機率（球更快、跳發比較不會失誤）。' },
  { k: 'flat', name: '平快舉球', unit: '%', pct: true, min: 0, max: 1, step: 0.01, tip: '舉球用平快球（比較快、比較難攔）的比例。' },
];

const flat = (o) => ({ ...o, spike0: o.spike?.[0], spike1: o.spike?.[1], jump: o.serve?.jump, jfloat: o.serve?.jfloat, float: o.serve?.float });
// 一行物件文字 → 物件（只是自己的程式檔，用 Function 讀）
const evalObj = (t) => Function('"use strict"; return (' + t + ')')();
function levelsFrom(text) {
  const out = [];
  for (let n = 1; n <= 5; n++) { const m = text.match(LV_RE(n)); if (!m) throw new Error(`讀不到第 ${n} 級的數值（程式可能被改過）`); out.push({ lv: n, ...flat(evalObj(m[2])) }); }
  return out;
}
function readAll(get) {
  const lv = levelsFrom(get(F.lvSrc));
  const c = get(F.curve).match(CURVE_RE), m = get(F.mate).match(MATE_RE), h = get(F.human).match(HUMAN_RE);
  return { levels: lv, curve: c ? JSON.parse(c[1]) : null, mate: m ? mateObj(m[1]) : null, human: h ? +h[1] : null };
}

export async function tuneGet() {
  const now = readAll((rel) => readText(path.join(REPO, rel)));
  let online = null;   // 上一次提交的值（大概＝線上版本；比對哪些改過）
  try { const files = {}; for (const rel of Object.values(F)) files[rel] = await gitOut(['show', 'HEAD:' + rel], { timeout: 30000 }); online = readAll((rel) => files[rel]); } catch { /* */ }
  const core = (() => { try { return levelsFrom(readText(path.join(REPO, F.lvCore))); } catch { return null; } })();
  const coreSame = !!core && JSON.stringify(core) === JSON.stringify(now.levels);
  return { ...now, online, coreSame, fields: FIELDS };
}

// 數值 → 一行文字（照原本的順序和寫法）
const num = (v) => String(Math.round(v * 10000) / 10000);
function lineOf(orig, vals) {
  const o = evalObj(orig), parts = [];
  for (const [k, v] of Object.entries(o)) {
    if (k === 'name') parts.push(`name: '${String(v).replace(/'/g, '')}'`);
    else if (k === 'pro') parts.push(`pro: ${v ? 'true' : 'false'}`);
    else if (k === 'spike') parts.push(`spike: [${num(vals.spike0 ?? v[0])}, ${num(vals.spike1 ?? v[1])}]`);
    else if (k === 'serve') parts.push(`serve: { jump: ${num(vals.jump ?? v.jump)}, jfloat: ${num(vals.jfloat ?? v.jfloat)}, float: ${num(vals.float ?? v.float)} }`);
    else if (typeof v === 'number') parts.push(`${k}: ${num(vals[k] ?? v)}`);
    else parts.push(`${k}: ${JSON.stringify(v)}`);
  }
  return '{ ' + parts.join(', ') + ' }';
}
function check(f, v) {
  if (!Number.isFinite(v)) throw new Error(`${f.name} 不是數字`);
  if (v < f.min || v > f.max) throw new Error(`${f.name} 要在 ${f.pct ? f.min * 100 + '%～' + f.max * 100 + '%' : f.min + '～' + f.max} 之間`);
}

export async function tuneSave(b) {
  const what = [];
  // 1. 五個等級
  if (Array.isArray(b.levels)) {
    const cur = readAll((rel) => readText(path.join(REPO, rel))).levels;
    for (const L of b.levels) {
      const n = +L.lv; if (!(n >= 1 && n <= 5)) continue;
      const vals = {}; let diff = false;
      for (const f of FIELDS) { if (L[f.k] == null) continue; const v = +L[f.k]; check(f, v); vals[f.k] = v; if (Math.abs(v - cur[n - 1][f.k]) > 1e-9) diff = true; }
      if (!diff) continue;
      if (vals.spike0 > vals.spike1) throw new Error(`第 ${n} 級：扣球最慢不能比最快還快`);
      if ((vals.jump ?? 0) + (vals.jfloat ?? 0) + (vals.float ?? 0) > 1.0001) throw new Error(`第 ${n} 級：跳發＋跳飄＋站飄加起來不能超過 100%`);
      for (const rel of [F.lvSrc, F.lvCore]) patchFile(rel, LV_RE(n), (_, ind, obj, cm) => `${ind}${n}: ${lineOf(obj, vals)},${cm || ''}`);
      what.push(`第 ${n} 級（${cur[n - 1].name}）`);
    }
  }
  // 2. 積分 → 強度曲線
  if (Array.isArray(b.curve)) {
    const c = b.curve.map((p) => [Math.round(+p[0]), Math.round(+p[1] * 100) / 100]);
    if (c.length < 2 || c.some(([r, l]) => !Number.isFinite(r) || !Number.isFinite(l) || l < -1 || l > 5)) throw new Error('強度曲線：強度要在 -1～5 之間');
    for (let i = 1; i < c.length; i++) if (!(c[i][0] > c[i - 1][0]) || c[i][1] < c[i - 1][1]) throw new Error('強度曲線：分數要越來越高，強度不能往下掉');
    if (patchFile(F.curve, CURVE_RE, () => `AI_CURVE = ${JSON.stringify(c).replace(/\],\[/g, '], [').replace(/,(?=[-\d])/g, ', ')};`)) what.push('積分對應強度');
  }
  // 3. 真人的電腦隊友（對手全是電腦時）：每一階配哪一級
  if (b.mate) {
    const m = {}; for (let k = 1; k <= 5; k++) { const v = Math.round(+b.mate[k]); if (!(v >= 1 && v <= 5)) throw new Error('電腦隊友：每一階要選 1～5 級'); m[k] = v; }
    if (patchFile(F.mate, MATE_RE, () => `export const AI_MATE_UP = { ${[1, 2, 3, 4, 5].map((k) => k + ': ' + m[k]).join(', ')} };`)) what.push('電腦隊友高幾階');
  }
  // 4. 舉給真人的機率
  if (b.human != null) {
    const h = Math.round(+b.human * 100) / 100; if (!(h >= 0 && h <= 1)) throw new Error('舉給真人的機率要在 0%～100%');
    if (patchFile(F.human, HUMAN_RE, () => `const HUMAN_SET = ${h};`)) what.push('舉給真人的機率');
  }
  if (!what.length) return { ok: true, changed: [] };
  if (what.some((w) => w.startsWith('第'))) await buildGym();
  log('ai-tune', '調整 AI：' + what.join('、'));
  return { ok: true, changed: what, server: true };
}

// 試打：電腦自己打幾場（用存好的數值）
export async function tuneSim(b) {
  const mode = b.mode === '6' ? '6' : '2', a = +b.a, bb = +b.b, n = Math.max(1, Math.min(b.mode === '6' ? 10 : 20, +b.games || 6)), rk = Math.max(0, Math.min(1, +b.rk || 0));
  if (!(a >= 1 && a <= 5) || !(bb >= 1 && bb <= 5)) throw new Error('強度要在 1～5');
  const r = await run(process.execPath, [path.join(REPO, 'admin/ai-sim-run.mjs'), mode, String(a), String(bb), String(n), String(rk)], { timeout: 240000 });
  if (!r.ok) throw new Error('試打失敗：' + (r.err || r.out).slice(-400));
  return JSON.parse(r.out.trim().split('\n').pop());
}
