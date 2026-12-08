// Play One 管理平台：共用小工具（路徑、執行指令、讀寫檔、備份、改單行程式）
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ADMIN = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(ADMIN, '..');                                   // D:\開排球場\volleycourt
export const TOP = path.resolve(REPO, '..');                                     // D:\開排球場
export const DATA = path.join(TOP, 'volleygame', '管理平台');                     // 金鑰、備份、歷史紀錄（不在 repo 裡，不會被推上去）
export const PROMO = path.join(TOP, 'volleygame', '宣傳片');
export const MEMORY = path.join(os.homedir(), '.claude', 'projects', 'D------', 'memory');
fs.mkdirSync(DATA, { recursive: true });

export function run(cmd, args, { cwd = REPO, timeout = 60000, input, env, buffer = false } = {}) {
  return new Promise((resolve) => {
    const p = execFile(cmd, args, { cwd, timeout, maxBuffer: 256 * 1024 * 1024, windowsHide: true, encoding: buffer ? 'buffer' : 'utf8', env: env ? { ...process.env, ...env } : undefined }, (err, stdout, stderr) => {
      const se = Buffer.isBuffer(stderr) ? stderr.toString('utf8') : stderr || '';
      resolve({ ok: !err, code: err ? (err.code ?? 1) : 0, out: stdout || (buffer ? Buffer.alloc(0) : ''), err: se + (err && !se ? String(err.message) : '') });
    });
    if (input != null) { p.stdin.end(input); }
  });
}

export const readText = (f) => fs.readFileSync(f, 'utf8');
export function readJson(f, dflt) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return dflt; } }
export function writeJson(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, f); }
export function appendLine(f, v) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, JSON.stringify(v) + '\n'); }
export function readLines(f, max = 5000) {
  try { const L = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean); return L.slice(-max).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}

const stamp = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
// 改檔前先備份到 volleygame\管理平台\備份\<時間>\<repo 裡的路徑>
export function backup(rel) {
  touch(rel);
  const src = path.join(REPO, rel); if (!fs.existsSync(src)) return null;
  // 12-08：同一秒備份兩次曾互相蓋掉（換歌後馬上換回，原檔不見）→ 一定放到新的資料夾，已經有就加 -2、-3…
  let dir = path.join(DATA, '備份', stamp()), n = 1;
  while (fs.existsSync(path.join(dir, rel))) dir = path.join(DATA, '備份', stamp() + '-' + ++n);
  const dst = path.join(dir, rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL); return dst;
}
// 找某個檔最近一次的備份（還原用）
export function lastBackup(rel) {
  const dir = path.join(DATA, '備份'); if (!fs.existsSync(dir)) return null;
  for (const s of fs.readdirSync(dir).map((x) => [x, x.slice(0, 15), +(x.slice(16) || 1)]).sort((a, b) => a[1].localeCompare(b[1]) || a[2] - b[2]).map((x) => x[0]).reverse()) { const f = path.join(dir, s, rel); if (fs.existsSync(f)) return { file: f, at: s }; }
  return null;
}
// 平台做過的每件事（總覽「平台改過什麼」用）
export const log = (type, what, extra = {}) => { appendLine(path.join(DATA, '紀錄.jsonl'), { t: Date.now(), type, what, ...extra }); flushPending(type, what); };

// ---------- 12-08 待推清單：平台改過的檔案（改之前／改之後各存一份），發布時只把「平台改的那幾行」套到 GitHub 上的版本 ----------
//   同一個檔案裡別的工作階段還沒提交的改動，不會被一起推上去（發布時用 git merge-file 三方合併）
export const PENDING = path.join(DATA, '待推清單.json'), BLOBS = path.join(DATA, '待推檔');
const touched = new Map();   // rel → 改之前那份的代號（null＝本來沒有這個檔）
const blobPut = (buf) => { const h = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32); fs.mkdirSync(BLOBS, { recursive: true }); const f = path.join(BLOBS, h); if (!fs.existsSync(f)) fs.writeFileSync(f, buf); return h; };
export const blobGet = (h) => (h ? fs.readFileSync(path.join(BLOBS, h)) : null);
// 要改 repo 裡的檔案之前呼叫（backup() 會自動呼叫；新檔案要自己呼叫）
export function touch(rel) {
  rel = rel.split(path.sep).join('/');
  if (touched.has(rel)) return;
  const f = path.join(REPO, rel); touched.set(rel, fs.existsSync(f) ? blobPut(fs.readFileSync(f)) : null);
}
// 直接加一筆（before／after 是檔案內容 Buffer，null＝沒有這個檔）
export function addPending(type, what, list) {
  const files = list.map(({ rel, before, after }) => ({ rel, before: before == null ? null : blobPut(before), after: after == null ? null : blobPut(after) })).filter((f) => f.before !== f.after);
  if (!files.length) return;
  const s = readJson(PENDING, { entries: [] });
  s.entries.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), type, what, files });
  writeJson(PENDING, s);
}
function flushPending(type, what) {
  if (!touched.size) return;
  const files = [];
  for (const [rel, before] of touched) {
    const f = path.join(REPO, rel), after = fs.existsSync(f) ? blobPut(fs.readFileSync(f)) : null;
    if (after !== before) files.push({ rel, before, after });
  }
  touched.clear();
  if (!files.length) return;
  const s = readJson(PENDING, { entries: [] });
  s.entries.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), t: Date.now(), type, what, files });
  writeJson(PENDING, s);
}

// 改程式裡「剛好一行」：re 必須只對到一次；保留原本的換行（CRLF／LF）
export function patchFile(rel, re, replacer) {
  const f = path.join(REPO, rel), text = readText(f);
  const all = text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'));
  if (!all || all.length !== 1) throw new Error(`${rel} 裡找不到（或不只一處）要改的那行，程式可能被別人改過了，平台不敢動`);
  const next = text.replace(re, replacer);
  if (next === text) return false;
  backup(rel); fs.writeFileSync(f, next); return true;
}

export async function buildGym() {
  const r = await run(process.execPath, ['tools/build-gym.cjs'], { timeout: 60000 });
  if (!r.ok) throw new Error('重新組 gym.html 失敗：' + (r.err || r.out).slice(0, 400));
  return true;
}

// 讀網路：逾時、錯誤一律變成 {ok:false, error}
export async function fetchJson(url, opt = {}) {
  try {
    const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(opt.timeout || 12000) });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* 不是 JSON */ }
    if (!r.ok) return { ok: false, status: r.status, error: (json && (json.message || json.error || JSON.stringify(json.errors || ''))) || text.slice(0, 200) || ('HTTP ' + r.status), json };
    return { ok: true, status: r.status, json, text };
  } catch (e) { return { ok: false, error: e.name === 'TimeoutError' ? '逾時（連不上）' : String(e.message || e) }; }
}

// 金鑰、上限設定（存在 volleygame\管理平台\secrets.json）
const SECRETS = path.join(DATA, 'secrets.json');
export const SECRET_KEYS = ['sbService', 'sbPat', 'cfToken', 'cfAccount', 'cfZone', 'ablyKey'];
export const LIMIT_DEFAULTS = { cfFuncPerDay: 100000, sbEgressGB: 5, ablyMsgPerMonth: 6000000, taipeiGBPerMonth: 1000 };
export function secrets() { return readJson(SECRETS, {}); }
export function saveSecrets(patch) {
  const s = secrets();
  for (const k of SECRET_KEYS) if (typeof patch[k] === 'string') { const v = patch[k].trim(); if (v === '') delete s[k]; else if (!/^[!-~]+$/.test(v)) throw new Error('這不像金鑰：金鑰只會有英文、數字和符號，不會有中文或空格。請貼建立後出現的那一串。'); else s[k] = v; }
  if (patch.limits && typeof patch.limits === 'object') { s.limits = { ...(s.limits || {}) }; for (const k of Object.keys(LIMIT_DEFAULTS)) if (Number.isFinite(+patch.limits[k]) && +patch.limits[k] > 0) s.limits[k] = +patch.limits[k]; }
  writeJson(SECRETS, s); return s;
}
export const limits = () => ({ ...LIMIT_DEFAULTS, ...(secrets().limits || {}) });
export const mask = (v) => (v ? v.slice(0, 4) + '…' + v.slice(-4) : '');

export const SUPABASE_URL = 'https://uknsdvcrxuckveajjdzk.supabase.co';
export const SUPABASE_REF = 'uknsdvcrxuckveajjdzk';
export const TAIPEI = { host: '130.94.37.34', key: path.join(os.homedir(), '.ssh', 'volley_tw') };
export const SITE = 'https://playone.fyi';

// 在台北伺服器執行「只讀」的指令（金鑰在使用者電腦 ~/.ssh/volley_tw）
export async function sshRun(script, timeout = 25000) {
  if (!fs.existsSync(TAIPEI.key)) return { ok: false, err: '找不到 ssh 金鑰 ' + TAIPEI.key, out: '' };
  return run('ssh', ['-i', TAIPEI.key, '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'StrictHostKeyChecking=accept-new', 'root@' + TAIPEI.host, script], { timeout });
}
