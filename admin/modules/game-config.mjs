// 手機按鍵預設位置、模式開關：都是改遊戲程式裡固定的「一行」，改之前自動備份
import { patchFile, readText, buildGym, log, REPO } from '../lib.mjs';
import path from 'node:path';

// ---------- 手機按鍵 ----------
const TOUCH_FILE = 'src/gym/game/17-touch.js';
const TOUCH_RE = /^(\s*)const TOUCH_DEF = (\{.*?\});(.*)$/m;
export function touchGet() {
  const m = readText(path.join(REPO, TOUCH_FILE)).match(TOUCH_RE);
  if (!m) return { ready: false, error: '遊戲程式裡還沒有「全體預設」那一行' };
  let layout = {}; try { layout = JSON.parse(m[2]); } catch { /* 壞掉當空的 */ }
  return { ready: true, layout };
}
function cleanLayout(L) {
  const out = {};
  for (const [k, v] of Object.entries(L || {})) {
    if (!/^[a-z]{2,12}$/.test(k) || !Array.isArray(v)) continue;
    const num = (x, lo, hi) => (x == null ? null : Number.isFinite(+x) ? Math.round(Math.max(lo, Math.min(hi, +x)) * 10) / 10 : null);
    const dx = num(v[0], -900, 900), dy = num(v[1], -900, 900), s = num(v[2], 0.5, 2) ?? 1;
    if (dx == null && dy == null && s === 1) continue;
    out[k] = [dx, dx == null ? null : dy ?? 0, s];
  }
  return out;
}
export async function touchSave(L) {
  const layout = cleanLayout(L);
  patchFile(TOUCH_FILE, TOUCH_RE, (_, ind, _old, tail) => `${ind}const TOUCH_DEF = ${JSON.stringify(layout)};${tail}`);
  await buildGym();
  log('touch', Object.keys(layout).length ? '手機按鍵全體預設：' + Object.keys(layout).join('、') : '手機按鍵全體預設：清掉（回到原本的位置）');
  return { layout };
}

// ---------- 模式開關 ----------
const TEST_RE_SRC = "/^(private-test\\.|[0-9a-f]{8}\\.)volleycourt-static\\.pages\\.dev$|^(localhost|127\\.0\\.0\\.1)$/.test(location.hostname)";
export const FLAGS = [
  {
    key: 'week', name: '七天任務＋排球分頁', desc: '大廳的七天任務、裝備裡換排球的分頁', file: 'js/ball-look.js',
    re: /^export const WEEK_ON = (.+?);(.*)$/m, make: (v, m) => `export const WEEK_ON = ${v};${m[2]}`,
    opts: { all: 'true', test: 'TEST_SITE', off: 'false' },
  },
  {
    key: 'fun', name: '娛樂模式', desc: '開房間時可以選關燈、黑布、道具', file: 'js/room-settings.js',
    re: /^(\s*)const FUN_ON = (.+?);(.*)$/m, make: (v, m) => `${m[1]}const FUN_ON = ${v};${m[3]}`, val: (m) => m[2],
    opts: { all: 'true', test: "typeof location === 'undefined' || " + TEST_RE_SRC, off: "typeof location === 'undefined'" },
    note: '「關」的時候伺服器還是認得娛樂模式（舊網頁送來也不會壞），只是網頁上選不到',
  },
  {
    key: 'phonesdj', name: '耳機 DJ 版音樂', desc: '戴耳機的人比賽時聽耳機顏色的快歌（關掉＝比賽都放一般 DJ）', file: 'src/gym/game/11-z-ambience.js', gym: true,
    re: /^(const AMB_PHONES = \[.*?\], AMB_PHONES_DJ = )(true|false);(.*)$/m, make: (v, m) => `${m[1]}${v};${m[3]}`, val: (m) => m[2],
    opts: { all: 'true', off: 'false' },
  },
];
const OPT_NAME = { all: '全部開放', test: '只開測試站', off: '關閉' };
export function flagsGet() {
  return FLAGS.map((f) => {
    const m = readText(path.join(REPO, f.file)).match(f.re);
    const raw = m ? (f.val ? f.val(m) : m[1]).trim() : null;
    const cur = raw == null ? null : Object.keys(f.opts).find((k) => f.opts[k] === raw) || 'custom';
    return { key: f.key, name: f.name, desc: f.desc, note: f.note || '', file: f.file, value: cur, raw, options: Object.keys(f.opts).map((k) => ({ k, name: OPT_NAME[k] })) };
  });
}
export async function flagsSet(key, value) {
  const f = FLAGS.find((x) => x.key === key); if (!f) throw new Error('沒有這個開關');
  if (!(value in f.opts)) throw new Error('沒有這個選項');
  const changed = patchFile(f.file, f.re, (...args) => f.make(f.opts[value], args));
  if (changed && f.gym) await buildGym();
  if (changed) log('flag', `${f.name} → ${OPT_NAME[value]}`, { file: f.file });
  return flagsGet();
}
