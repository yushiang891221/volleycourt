// 發布：待推清單 → 檢查（匯出乾淨的版本、跟正式站比對）→ 測試站／正式站＋GitHub
//   12-08 使用者：改了什麼先記在待推清單，確定後按一個鈕一次推上去。
//   重點：資料夾裡常有別的工作階段改到一半的東西（維修遮罩、娛樂模式…），所以：
//   1. 只提交「平台改的那幾行」：每次存檔記了改之前／改之後（lib.mjs 的 touch），發布時用 git merge-file 套到 GitHub 上的版本（HEAD）
//   2. 網站從「HEAD＋平台的改動」匯出到暫存資料夾再建（gym.html 也在那裡重新組），不從工作資料夾直接部署
//   3. 提交用暫時的 index（不碰你的工作資料夾），update-ref 確認 HEAD 沒被別人動過才寫
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { REPO, DATA, readJson, writeJson, appendLine, readLines, run, log, PENDING, BLOBS, blobGet, SITE } from '../lib.mjs';

const BIN = /\.(mp3|ogg|wav|webp|png|jpe?g|gif|glb|gz|mp4|webm|woff2?|ico|bin)$/i;
const HISTORY = path.join(DATA, '發布紀錄.jsonl');
const WRANGLER = path.join(REPO, 'server/cloudflare-legacy/node_modules/wrangler/bin/wrangler.js');
const PROJECT = 'volleycourt-static';
// 建網站要用到的（tools/build-cloudflare-pages.cjs 會複製其中要上線的部分）
const EXPORT_PATHS = ['assets', 'css', 'engine', 'js', 'src', 'tools', 'functions', 'character-creator.html', 'gym.html', 'index.html', 'manifest.webmanifest', 'privacy.html', 'sw.js', 'wrangler.toml'];
// 部署要用、但目前還沒進 git 的（以前都是從工作資料夾直接部署）：照本機現在的放進去
const LOCAL_EXTRA = ['functions', 'wrangler.toml'];
const TEXT_EXT = /\.(html|js|mjs|cjs|css|json|webmanifest|txt|svg)$/i;

const git = (args, opt) => run('git', args, opt);
async function gitOut(args, opt) { const r = await git(args, opt); if (!r.ok) throw new Error(`git ${args[0]} 失敗：${r.err.slice(0, 300)}`); return r.out; }
const eq = (a, b) => (a == null || b == null ? a == null && b == null : a.equals(b));
const lf = (b) => (b ? Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'), 'utf8') : b);
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');

async function headBlob(rel) {
  const r = await git(['show', `HEAD:${rel}`], { buffer: true });
  return r.ok ? r.out : null;
}

// 照順序把每一筆改動套到 HEAD 上，算出每個檔「平台要的版本」
async function replay() {
  const s = readJson(PENDING, { entries: [] }), byRel = new Map();
  for (const e of s.entries) for (const f of e.files) { if (!byRel.has(f.rel)) byRel.set(f.rel, []); byRel.get(f.rel).push({ ...f, what: e.what, t: e.t }); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'po-merge-')), out = [];
  try {
    for (const [rel, changes] of byRel) {
      const bin = BIN.test(rel), head = await headBlob(rel);
      let cur = head, conflict = false;
      for (const c of changes) {
        let before = blobGet(c.before), after = blobGet(c.after);
        if (!bin) { before = lf(before); after = lf(after); }
        if (eq(cur, before)) { cur = after; continue; }
        if (bin || after == null || cur == null) { cur = after; continue; }   // 圖片音樂：用最新的；新檔／刪檔：照平台的
        // 三方合併：HEAD 的版本＋（平台改之前 → 改之後）的差異
        const [a, b, o] = ['cur', 'base', 'other'].map((n) => path.join(tmp, n));
        fs.writeFileSync(a, cur); fs.writeFileSync(b, before || ''); fs.writeFileSync(o, after);
        const r = await git(['merge-file', '-p', a, b, o], { buffer: true });
        if (r.code !== 0) { conflict = true; break; }
        cur = r.out;
      }
      out.push({ rel, head, final: cur, conflict, bin, changed: !eq(cur, head), whats: [...new Set(changes.map((c) => c.what))] });
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { entries: s.entries, files: out };
}
const fingerprint = () => sha(Buffer.from(JSON.stringify(readJson(PENDING, { entries: [] }))));

// 待推清單（畫面用）：已經都在 GitHub 上的（別人提交了、或改回去了）自動清掉
export async function pendingGet() {
  const { entries, files } = await replay();
  if (entries.length && !files.some((f) => f.changed)) { clearPending(); return { entries: [], files: [], cleared: true, history: history() }; }
  const lines = (b) => (b ? b.toString('utf8').split('\n').length : 0);
  return {
    entries: entries.map((e) => ({ id: e.id, t: e.t, what: e.what, files: e.files.map((f) => f.rel) })),
    files: files.map((f) => ({ rel: f.rel, changed: f.changed, conflict: f.conflict, isNew: f.head == null && f.final != null, removed: f.final == null && f.head != null, size: f.final?.length || 0, lines: f.bin ? null : lines(f.final), whats: f.whats })),
    history: history(), job: jobView(), check: checkView(),
  };
}
function clearPending() { writeJson(PENDING, { entries: [] }); fs.rmSync(BLOBS, { recursive: true, force: true }); }
const history = () => readLines(HISTORY, 20).reverse();
// 不要推某一筆（檔案不會改回去，只是不推；之後別的存檔又動到同一個檔時，會從那時候的樣子開始算）
export function pendingDrop({ id }) {
  const s = readJson(PENDING, { entries: [] }), n = s.entries.length;
  s.entries = s.entries.filter((e) => e.id !== id); if (s.entries.length === n) throw new Error('找不到這一筆');
  writeJson(PENDING, s); return pendingGet();
}

// ---------- 背景工作（檢查、部署都要幾十秒）----------
let job = null, check = null;
const jobView = () => job && { id: job.id, kind: job.kind, steps: job.steps, done: job.done, error: job.error, result: job.result, t: job.t };
const checkView = () => check && { t: check.t, head: check.head.slice(0, 7), branch: check.branch, files: check.files, diffs: check.diffs, ahead: check.ahead, warnings: check.warnings, extra: check.extra, stale: !checkFresh() };
function startJob(kind, fn) {
  if (job && !job.done) throw new Error('上一個工作還在跑，等它做完');
  job = { id: Date.now().toString(36), kind, steps: [], done: false, error: null, result: null, t: Date.now() };
  const me = job;
  const stage = async (name, f) => {
    const st = { name, status: 'run', t: Date.now() }; me.steps.push(st);
    try { const d = await f(); st.status = 'ok'; if (typeof d === 'string') st.detail = d; return d; }
    catch (e) { st.status = 'fail'; st.detail = String(e.message || e); throw e; }
  };
  fn(stage).then((r) => { me.result = r; me.done = true; }).catch((e) => { me.error = String(e.message || e); me.done = true; });
  return jobView();
}
export const jobGet = () => ({ job: jobView(), check: checkView() });

// ---------- 檢查：匯出乾淨的版本、建網站、跟正式站比對 ----------
export function startCheck() {
  return startJob('check', async (stage) => {
    if (check?.tmp) fs.rmSync(check.tmp, { recursive: true, force: true });
    check = null;
    const fp = fingerprint();
    const { files } = await stage('整理平台改過的檔案', async () => {
      const r = await replay(), ch = r.files.filter((f) => f.changed);
      const bad = r.files.filter((f) => f.conflict);
      if (bad.length) throw new Error('這些檔案平台改的地方，GitHub 上也被別人改了同一段，沒辦法自動合併：' + bad.map((f) => f.rel).join('、') + '。請叫 Claude 處理');
      if (!ch.length) throw new Error('待推清單是空的，沒有要推的東西');
      return { files: ch };
    }).then((x) => x);
    const branch = (await gitOut(['symbolic-ref', '--short', 'HEAD'])).trim(), head = (await gitOut(['rev-parse', 'HEAD'])).trim();
    await stage('抓 GitHub 上最新的狀態', async () => { const r = await git(['fetch', 'origin', '--quiet'], { timeout: 90000 }); return r.ok ? '' : '抓不到（網路？），用上次抓的比對：' + r.err.slice(0, 120); });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'po-publish-'));
    const extra = [];
    await stage('匯出乾淨的版本（GitHub 上的＋平台改的）', async () => {
      const have = new Set((await gitOut(['ls-tree', '--name-only', 'HEAD'])).split(/\r?\n/).filter(Boolean));
      const tar = path.join(tmp, '_export.tar');
      await gitOut(['archive', '--format=tar', '-o', tar, 'HEAD', ...EXPORT_PATHS.filter((p) => have.has(p))], { timeout: 180000 });
      const t = await run('tar', ['-xf', tar, '-C', tmp], { timeout: 180000 }); if (!t.ok) throw new Error('解開失敗：' + t.err.slice(0, 200));
      fs.rmSync(tar);
      for (const p of LOCAL_EXTRA) {
        const src = path.join(REPO, p); if (!fs.existsSync(src)) continue;
        const tracked = (await git(['ls-files', '--error-unmatch', p])).ok, dirty = (await git(['status', '--porcelain', '--', p])).out.trim();
        if (!tracked || dirty) { fs.cpSync(src, path.join(tmp, p), { recursive: true }); extra.push(p); }
      }
      for (const f of files) { const dst = path.join(tmp, f.rel); if (f.final == null) fs.rmSync(dst, { force: true }); else { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, f.final); } }
      return extra.length ? '照本機放進去（還沒進 git）：' + extra.join('、') : '';
    });
    await stage('組 gym.html＋檢查語法', async () => {
      const b = await run(process.execPath, ['tools/build-gym.cjs'], { cwd: tmp }); if (!b.ok) throw new Error(b.err.slice(0, 400));
      for (const f of files.filter((x) => x.final && /\.(js|mjs|cjs)$/.test(x.rel))) {
        const c = await run(process.execPath, ['--check', path.join(tmp, f.rel)]); if (!c.ok) throw new Error(`${f.rel} 語法錯誤：${c.err.slice(0, 300)}`);
      }
      // gym.html 裡的主程式也檢查一次
      const html = fs.readFileSync(path.join(tmp, 'gym.html'), 'utf8');
      const m = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].sort((a, b) => b[1].length - a[1].length)[0];   // 最長的那段＝遊戲主程式
      if (m) { const p = path.join(tmp, '_gym-check.mjs'); fs.writeFileSync(p, m[1]); const c = await run(process.execPath, ['--check', p]); fs.rmSync(p); if (!c.ok) throw new Error('gym.html 主程式語法錯誤：' + c.err.slice(0, 300)); }
      return '';
    });
    await stage('建出網站檔案', async () => { const r = await run(process.execPath, ['tools/build-cloudflare-pages.cjs'], { cwd: tmp, timeout: 180000 }); if (!r.ok) throw new Error(r.err.slice(0, 400)); return ''; });
    // 正式站上的版本 vs 這次要上的：列出所有會變的檔案，說得出原因的（平台改的、別人的提交）跟說不出原因的分開
    const aheadRaw = (await git(['log', '--format=@@%h\t%an\t%s', '--name-only', 'origin/main..HEAD'])).out;
    const ahead = [], byFile = new Map();
    for (const block of aheadRaw.split('@@').filter((x) => x.trim())) {
      const [first, ...names] = block.split(/\r?\n/).filter(Boolean), [h, who, subj] = first.split('\t');
      ahead.push({ h, who, subj, files: names.length });
      for (const n of names) { const k = n.startsWith('src/gym/') ? 'gym.html' : n; if (!byFile.has(k)) byFile.set(k, []); byFile.get(k).push(h); }
    }
    const platform = new Set(files.map((f) => f.rel)); if (files.some((f) => f.rel.startsWith('src/gym/'))) platform.add('gym.html');
    const diffs = await stage('跟正式站比對會變的檔案', async () => {
      const dist = path.join(tmp, 'dist-cloudflare'), list = [];
      (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { const rel = path.relative(dist, p).split(path.sep).join('/'); if (TEXT_EXT.test(rel) || platform.has(rel)) list.push(rel); } } })(dist);
      const res = [];
      let i = 0;
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (i < list.length) {
          const rel = list[i++]; if (rel.startsWith('_')) continue;
          const url = SITE + '/' + (rel === 'index.html' ? '' : rel);
          let live = null; try { const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'Cache-Control': 'no-cache' } }); if (r.ok) live = Buffer.from(await r.arrayBuffer()); } catch { live = undefined; }
          const mine = fs.readFileSync(path.join(dist, rel));
          if (live === undefined) res.push({ rel, why: 'error' });
          else if (live && (live.equals(mine) || (TEXT_EXT.test(rel) && lf(live).equals(lf(mine))))) continue;
          else res.push({ rel, status: live ? 'changed' : 'new', why: platform.has(rel) ? 'platform' : byFile.has(rel) ? 'commit' : 'unknown', commits: byFile.get(rel) || [] });
        }
      }));
      return res.sort((a, b) => a.rel.localeCompare(b.rel));
    });
    const warnings = [];
    const unknown = diffs.filter((d) => d.why === 'unknown');
    if (unknown.length) warnings.push(`有 ${unknown.length} 個檔案正式站上的版本跟 GitHub 不一樣、也不是這次改的（可能有人直接部署過還沒提交的東西）。推了會換成 GitHub 上的版本。`);
    if (ahead.length) warnings.push(`GitHub 還沒有的提交有 ${ahead.length} 個（別的工作做的），這次會一起上線。`);
    const srv = [...byFile.keys()].filter((f) => /^server\//.test(f));
    const srvMine = files.map((f) => f.rel).filter((f) => /^server\/|^engine\/ai/.test(f));   // 12-11 調整 AI 改到台北伺服器跑的程式
    if (srvMine.length) warnings.push('平台這次改到台北伺服器的程式（' + srvMine.join('、') + '）：推網站只會更新練習模式；積分賽、開房比賽的電腦在台北伺服器上算，要另外更新台北（要等沒人比賽、會斷線幾秒），請叫 Claude 處理。');
    if (srv.length) warnings.push('這次一起上的提交裡有改到台北伺服器的程式（' + srv.slice(0, 4).join('、') + (srv.length > 4 ? '…' : '') + '）。推網站不會更新台北伺服器；台北如果還沒更新過這些，要另外更新（會讓正在打球的人斷線），請叫 Claude 處理。');
    if (diffs.some((d) => d.why === 'error')) warnings.push('有些檔案連不到正式站比對（網路？），結果可能不完整。');
    check = { t: Date.now(), tmp, head, branch, fp, finals: files, files: files.map((f) => ({ rel: f.rel, isNew: f.head == null, removed: f.final == null, whats: f.whats })), diffs, ahead, warnings, extra };
    return { ok: true };
  });
}
const checkFresh = () => check && Date.now() - check.t < 30 * 60e3 && check.fp === fingerprint();

// ---------- 部署 ----------
async function wrangler(branch, commit, msg) {
  if (!fs.existsSync(WRANGLER)) throw new Error('找不到 wrangler（server/cloudflare-legacy 要先 npm install）');
  const args = [WRANGLER, 'pages', 'deploy', 'dist-cloudflare', '--project-name', PROJECT, '--branch', branch, '--commit-dirty=true'];
  if (commit) args.push('--commit-hash', commit, '--commit-message', msg.slice(0, 200));
  const r = await run(process.execPath, args, { cwd: check.tmp, timeout: 600000, env: { WRANGLER_SEND_METRICS: 'false' } });
  const all = r.out + '\n' + r.err;
  if (!r.ok) throw new Error(/not authenticated|login|OAuth|CLOUDFLARE_API_TOKEN/i.test(all) ? 'Cloudflare 還沒登入：在終端機執行 wrangler login（或叫 Claude 處理）' : all.slice(-500));
  return (all.match(/https:\/\/[0-9a-f]{8}\.[\w.-]+\.pages\.dev/) || [])[0] || '';
}
export function startDeploy({ target }) {
  if (!['test', 'prod'].includes(target)) throw new Error('target 不對');
  if (!check) throw new Error('先按「檢查」');
  if (!checkFresh()) throw new Error('檢查結果過期了（超過 30 分鐘或清單有變），請重新檢查');
  return startJob(target, async (stage) => {
    const c = check;
    const now = (await gitOut(['rev-parse', 'HEAD'])).trim();
    if (now !== c.head) throw new Error('檢查之後有人提交了新的東西，請重新檢查一次');
    if (target === 'test') {
      const url = await stage('部署到測試站', () => wrangler('private-test'));
      appendLine(HISTORY, { t: Date.now(), target: 'test', url, what: c.files.flatMap((f) => f.whats).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8) });
      log('publish', '上測試站' + (url ? ' ' + url : ''));
      return { url: 'https://private-test.volleycourt-static.pages.dev/', deployUrl: url };
    }
    const whats = [...new Set(c.files.flatMap((f) => f.whats))];
    const subject = ('管理平台：' + whats.join('、')).slice(0, 180);
    const msg = subject + '\n\n' + c.files.map((f) => '- ' + f.rel + (f.isNew ? '（新）' : f.removed ? '（刪）' : '')).join('\n') + '\n\n（Play One 管理平台「發布」產生：只含平台改的部分）\n';
    const commit = await stage('提交到 git（只含平台改的部分）', async () => {
      const idx = path.join(c.tmp, '_index'), env = { GIT_INDEX_FILE: idx };
      await gitOut(['read-tree', 'HEAD'], { env });
      const paths = c.finals.map((f) => f.rel);
      const gymHead = await headBlob('gym.html'), gymNew = fs.readFileSync(path.join(c.tmp, 'gym.html'));
      if (!eq(gymHead, gymNew)) paths.push('gym.html');
      for (const rel of paths) {
        const f = path.join(c.tmp, rel);
        if (!fs.existsSync(f)) { await gitOut(['update-index', '--force-remove', '--', rel], { env }); continue; }
        const blob = (await gitOut(['hash-object', '-w', '--path', rel, f])).trim();
        await gitOut(['update-index', '--add', '--cacheinfo', `100644,${blob},${rel}`], { env });
      }
      const tree = (await gitOut(['write-tree'], { env })).trim();
      const mf = path.join(c.tmp, '_msg'); fs.writeFileSync(mf, msg);
      const sha1 = (await gitOut(['commit-tree', tree, '-p', c.head, '-F', mf])).trim();
      await gitOut(['update-ref', '-m', 'admin publish', `refs/heads/${c.branch}`, sha1, c.head]);   // HEAD 剛好被別人動過就會失敗，不會蓋掉
      await git(['reset', '-q', '--', ...paths]);   // 你的 index 跟上新的提交（工作資料夾的檔案不動）
      return sha1;
    });
    const url = await stage('部署到正式站', () => wrangler('main', commit, subject));
    let pushed = '';
    try { pushed = await stage('推上 GitHub', async () => { const r = await git(['push', 'origin', `${c.branch}`, `${c.branch}:main`], { timeout: 180000 }); if (!r.ok) throw new Error(r.err.slice(-400)); return ''; }); } catch (e) { pushed = 'fail'; }
    clearPending();
    appendLine(HISTORY, { t: Date.now(), target: 'prod', commit: commit.slice(0, 7), url, what: whats.slice(0, 8), pushed: pushed !== 'fail' });
    log('publish', `推上正式站 ${commit.slice(0, 7)}${pushed === 'fail' ? '（GitHub 沒推成功）' : '＋GitHub'}`);
    fs.rmSync(c.tmp, { recursive: true, force: true }); check = null;
    return { url: SITE, deployUrl: url, commit: commit.slice(0, 7), pushFailed: pushed === 'fail' };
  });
}
// 平台重開時，上一次留下的暫存匯出（每個約 100 MB）清掉
try { for (const d of fs.readdirSync(os.tmpdir())) if (/^po-(publish|merge)-/.test(d)) fs.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch { /* */ }
