// 內容庫：髮型（js/real-look.js 的 REAL_HAIRS）
// 規則（編號存在玩家外觀代碼裡）：只能往後加、不能刪中間、不能換順序；每個性別最多 36 款（代碼裡髮型只有 1 個 36 進位字）
//   停用＝改成 { to: 第幾款 }：選單不顯示，已經用這款的玩家會變成 to 那款
//   還沒提交過的新髮型（比 git HEAD 多出來的尾巴）可以真的刪掉
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO, run, backup, log } from '../lib.mjs';

const REL = 'js/real-look.js', FILE = path.join(REPO, REL), MAX = 36;
const TAILS = { '': '不加', low: '低馬尾', high: '高馬尾', bun: '丸子頭', braid: '麻花辮', twin: '低雙馬尾', fringe: '自然瀏海', part: '中分', slick: '後梳油頭', buzz: '寸頭', spiky: '刺蝟頭', curly: '捲髮', comma: '逗號瀏海', twoblock: '兩側推短', sidepart: '旁分短髮', wolf: '狼尾', pixie: '運動短髮' };
const BLOCK_RE = /export const REAL_HAIRS = \{\n[\s\S]*?\n\};\n(?=export const headRef)/;

async function load(text) {
  const tmp = path.join(os.tmpdir(), `po-real-look-${process.pid}-${Date.now()}.mjs`);
  fs.writeFileSync(tmp, text);
  try { const m = await import(pathToFileURL(tmp).href); return { heads: m.REAL_HEADS, hairs: JSON.parse(JSON.stringify(m.REAL_HAIRS)) }; }
  finally { fs.rmSync(tmp, { force: true }); }
}
async function committedCount() {
  const r = await run('git', ['show', 'HEAD:' + REL], { timeout: 15000 });
  if (!r.ok) return { m: 0, f: 0 };
  const { hairs } = await load(r.out); return { m: hairs.m.length, f: hairs.f.length };
}

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
function entry(h) {
  if (h.to != null) return `{ to: ${h.to} }`;
  const p = [`n: '${esc(h.n)}'`];
  for (const k of ['a', 'f', 'b']) if (h[k]) p.push(`${k}: '${h[k]}'`);
  if (h.tail) p.push(`tail: '${h.tail}'`);
  return `{ ${p.join(', ')} }`;
}
// 只改動到的那幾筆（新增接在最後、刪掉最後一筆、改某一筆），其他行一個字都不動，git 看得到的差異最小
function rewrite(text, oldH, newH) {
  const blk = text.match(BLOCK_RE); let body = blk[0];
  for (const sx of ['m', 'f']) {
    const open = body.indexOf(`  ${sx}: [`), close = body.indexOf('\n  ],', open);
    if (open < 0 || close < 0) throw new Error('髮型清單格式變了');
    let seg = body.slice(open, close);
    const ms = [...seg.matchAll(/\{[^{}]*\}/g)];
    if (ms.length !== oldH[sx].length) throw new Error('髮型清單格式變了（筆數對不上）');
    const O = oldH[sx], N = newH[sx];
    // 從後面往前改，前面的位置才不會跑掉
    const edits = [];
    for (let i = 0; i < Math.min(O.length, N.length); i++) if (JSON.stringify(O[i]) !== JSON.stringify(N[i])) edits.push([ms[i].index, ms[i].index + ms[i][0].length, entry(N[i])]);
    if (N.length > O.length) { const last = ms[ms.length - 1], end = last.index + last[0].length + (seg[last.index + last[0].length] === ',' ? 1 : 0); edits.push([end, end, N.slice(O.length).map((h) => '\n    ' + entry(h) + ',').join('')]); }
    if (N.length < O.length) { const keep = ms[N.length - 1], from = keep.index + keep[0].length + (seg[keep.index + keep[0].length] === ',' ? 1 : 0); const last = ms[ms.length - 1]; edits.push([from, last.index + last[0].length + (seg[last.index + last[0].length] === ',' ? 1 : 0), '']); }
    for (const [x, y, t] of edits.sort((p, q) => q[0] - p[0])) seg = seg.slice(0, x) + t + seg.slice(y);
    body = body.slice(0, open) + seg + body.slice(close);
  }
  return text.replace(BLOCK_RE, () => body);
}

export async function hairGet() {
  const text = fs.readFileSync(FILE, 'utf8');
  if (!BLOCK_RE.test(text)) return { error: 'js/real-look.js 的髮型清單格式變了，平台認不得（請 Claude 看一下）' };
  const { heads, hairs } = await load(text), done = await committedCount();
  const headName = (r) => { const h = heads[r[0]]?.[+r.slice(1)]; return h ? `${r[0] === 'm' ? '男' : '女'}・${h.n}` : r; };
  const list = (sx) => hairs[sx].map((h, i) => ({ i, ...h, isNew: i >= done[sx], desc: h.to != null ? '' : [h.a && '整頂：' + headName(h.a), h.f && '瀏海：' + headName(h.f), h.b && '後面：' + headName(h.b), h.tail && '加：' + TAILS[h.tail]].filter(Boolean).join('　') }));
  return {
    max: MAX, tails: TAILS, committed: done,
    heads: ['m', 'f'].flatMap((sx) => heads[sx].map((h, i) => ({ ref: sx + i, name: headName(sx + i) }))),
    m: list('m'), f: list('f'),
  };
}

async function save(mutate, what) {
  const text = fs.readFileSync(FILE, 'utf8');
  if (!BLOCK_RE.test(text)) throw new Error('js/real-look.js 的髮型清單格式變了，平台不敢改');
  const { heads, hairs } = await load(text), before = JSON.parse(JSON.stringify(hairs));
  mutate(hairs, heads);
  for (const sx of ['m', 'f']) {
    if (hairs[sx].length > MAX) throw new Error(`${sx === 'm' ? '男生' : '女生'}髮型最多 ${MAX} 款（外觀代碼只放得下這麼多）`);
    hairs[sx].forEach((h, i) => { if (h.to != null && (hairs[sx][h.to] == null || hairs[sx][h.to].to != null || h.to === i)) throw new Error('停用時要換成一款還在用的髮型'); });
  }
  const next = rewrite(text, before, hairs);
  // 改完再讀一次，確定程式還是對的、內容一模一樣
  const check = await load(next);
  if (JSON.stringify(check.hairs) !== JSON.stringify(hairs)) throw new Error('寫出來的結果不對，沒有存');
  backup(REL); fs.writeFileSync(FILE, next); log('content', what);
  return hairGet();
}
const okRef = (heads, r) => typeof r === 'string' && /^[mf]\d{1,2}$/.test(r) && !!heads[r[0]]?.[+r.slice(1)];
const okName = (n) => { n = String(n || '').trim(); if (!n || n.length > 12 || /['"\\<>`]/.test(n)) throw new Error('名字要 1～12 個字，不能有引號或符號'); return n; };

export function hairAdd({ sex, n, a, f, b, tail }) {
  const sx = sex === 'f' ? 'f' : 'm';
  return save((hairs, heads) => {
    const name = okName(n), h = { n: name };
    if (a) { if (!okRef(heads, a)) throw new Error('選的頭髮不存在'); h.a = a; }
    else { if (!okRef(heads, f) || !okRef(heads, b)) throw new Error('混搭要選瀏海和後面'); h.f = f; h.b = b; }
    if (tail) { if (!(tail in TAILS)) throw new Error('沒有這種加工'); h.tail = tail; }
    if (hairs[sx].some((x) => x.n === name)) throw new Error('已經有同名的髮型');
    const same = hairs[sx].find((x) => x.to == null && x.a === h.a && x.f === h.f && x.b === h.b && (x.tail || '') === (h.tail || ''));
    if (same) throw new Error(`跟「${same.n}」一模一樣`);
    hairs[sx].push(h);
  }, `新增髮型（${sx === 'm' ? '男' : '女'}）：${n}`);
}
export function hairRename({ sex, i, n }) {
  const sx = sex === 'f' ? 'f' : 'm';
  return save((hairs) => { const h = hairs[sx][i]; if (!h || h.to != null) throw new Error('沒有這款'); const name = okName(n); if (hairs[sx].some((x, j) => j !== i && x.n === name)) throw new Error('已經有同名的髮型'); h.n = name; }, `髮型改名：${n}`);
}
export function hairRetire({ sex, i, to }) {
  const sx = sex === 'f' ? 'f' : 'm';
  return save((hairs) => { const h = hairs[sx][i]; if (!h || h.to != null) throw new Error('沒有這款'); hairs[sx][i] = { to: +to }; }, `停用髮型（${sx === 'm' ? '男' : '女'}）第 ${i} 款，舊玩家換成第 ${to} 款`);
}
// 只有還沒提交的最後一款可以真的刪（還沒有玩家用過）
export async function hairRemoveNew({ sex }) {
  const sx = sex === 'f' ? 'f' : 'm', done = await committedCount();
  return save((hairs) => { if (hairs[sx].length <= done[sx]) throw new Error('已經提交過的髮型不能刪（可能有玩家在用），只能停用'); hairs[sx].pop(); }, `刪掉還沒提交的新髮型（${sx === 'm' ? '男' : '女'}）`);
}
