// Play One 管理平台（只在這台電腦跑）：node admin/server.mjs → 打開 http://127.0.0.1:5300
//   /admin/      平台畫面（admin/ui）
//   /promo/      宣傳片工具（volleygame\宣傳片，例如音樂對位拉桿.html）
//   /__admin/... 平台的資料（只接受本機，改東西要帶 X-Admin 標頭，別的網頁沒辦法偷偷叫）
//   其他路徑     遊戲本身（repo 根目錄），給「手機按鍵」「介面調整」的預覽畫面用
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ADMIN, REPO, PROMO, DATA, saveSecrets, secrets, SECRET_KEYS, mask, limits, run } from './lib.mjs';
import * as overview from './modules/overview.mjs';
import * as gc from './modules/game-config.mjs';
import * as music from './modules/music.mjs';
import * as ai from './modules/ai.mjs';
import * as aiTune from './modules/ai-tune.mjs';
import * as traffic from './modules/traffic.mjs';
import * as ui from './modules/ui-tune.mjs';
import * as billing from './modules/billing.mjs';
import * as hair from './modules/content-hair.mjs';
import * as misc from './modules/content-misc.mjs';
import * as week from './modules/content-week.mjs';
import * as publish from './modules/publish.mjs';
import * as errs from './modules/errors.mjs';

const PORT = +process.env.ADMIN_PORT || 5300;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

function sendJson(res, code, v) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); }
function serveFile(req, res, root, rel) {
  const f = path.resolve(root, '.' + path.sep + rel);
  if (!f.startsWith(root + path.sep) && f !== root) { res.writeHead(403); return res.end(); }
  let st; try { st = fs.statSync(f); } catch { res.writeHead(404); return res.end('找不到 ' + rel); }
  if (st.isDirectory()) return serveFile(req, res, root, path.join(rel, 'index.html'));
  const type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range && req.headers.range.match(/bytes=(\d*)-(\d*)/);
  if (range) {   // 音樂、影片拖時間軸要分段
    const a = range[1] ? +range[1] : st.size - +range[2], b = range[1] && range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
    if (a >= st.size || a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'no-store' });
    return fs.createReadStream(f, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(f).pipe(res);
}
function readBody(req, max = 2e6) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('檔案太大')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });
}

const GET = {
  'overview/git': () => overview.git(),
  'overview/servers': () => overview.servers(),
  'overview/progress': () => overview.progress(),
  'overview/progress-file': (q) => overview.progressFile(q.get('file') || ''),
  'overview/deployments': () => overview.deployments(),
  'overview/changes': () => overview.changes(),
  'touch': () => gc.touchGet(),
  'flags': () => gc.flagsGet(),
  'music': () => music.musicList(),
  'ai': () => ai.aiBoard(),
  'ai/levels': () => ai.aiLevels(),
  'ai/sim': () => ai.aiSim(),
  'ai/tune': () => aiTune.tuneGet(),
  'traffic': () => traffic.trafficAll(),
  'ui': () => ui.uiGet(),
  'billing': () => billing.billingGet(),
  'content/hair': () => hair.hairGet(),
  'content/emotes': () => misc.emotesGet(),
  'content/others': () => misc.othersGet(),
  'content/week': () => week.weekGet(),
  'publish': () => publish.pendingGet(),
  'publish/job': () => publish.jobGet(),
  'errors': (q) => errs.errorsList(q),
  'errors/count': () => errs.errorsCount(),
  'errors/detail': (q) => errs.errorsDetail(q.get('fp') || ''),
  'settings': () => { const s = secrets(); return { keys: Object.fromEntries(SECRET_KEYS.map((k) => [k, mask(s[k])])), limits: limits() }; },
};
const POST = {
  'touch': (b) => gc.touchSave(b.layout),
  'flags': (b) => gc.flagsSet(b.key, b.value),
  'ai/tune': (b) => aiTune.tuneSave(b),
  'ai/tune/sim': (b) => aiTune.tuneSim(b),
  'music/note': (b) => music.musicNote(b.key, b.note),
  'music/restore': (b) => music.musicRestore(b.key),
  'ui': (b) => ui.uiSave(b.data),
  'billing': (b) => billing.billingSet(b),
  'billing/deposit': (b) => billing.billingDeposit(b),
  'content/hair/add': (b) => hair.hairAdd(b),
  'content/emote/edit': (b) => misc.emoteEdit(b),
  'content/week/save': (b) => week.weekSave(b),
  'publish/check': () => publish.startCheck(),
  'publish/deploy': (b) => publish.startDeploy(b),
  'publish/drop': (b) => publish.pendingDrop(b),
  'errors/set': (b) => errs.errorsSet(b),
  'content/hair/rename': (b) => hair.hairRename(b),
  'content/hair/retire': (b) => hair.hairRetire(b),
  'content/hair/remove-new': (b) => hair.hairRemoveNew(b),
  'settings': (b) => { saveSecrets(b); return GET.settings(); },
  'open-folder': async (b) => { const dir = { backup: DATA, promo: PROMO }[b.which]; if (dir) await run('explorer', [dir]); return { ok: true }; },
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1'), p = decodeURIComponent(url.pathname);
    if (p.startsWith('/__admin/')) {
      const key = p.slice(9);
      if (req.method === 'GET' && GET[key]) return sendJson(res, 200, await GET[key](url.searchParams));
      if (req.method === 'POST') {
        if (req.headers['x-admin'] !== '1') return sendJson(res, 403, { error: '拒絕' });
        if (key === 'music/replace') {   // 上傳整個檔案（body 就是檔案本身）
          const buf = await readBody(req, 120e6), tmp = path.join(os.tmpdir(), 'po-admin-' + Date.now() + path.extname(url.searchParams.get('name') || '.mp3'));
          fs.writeFileSync(tmp, buf);
          try { return sendJson(res, 200, await music.musicReplace(url.searchParams.get('key'), tmp, { normalize: url.searchParams.get('norm') !== '0', startSec: +url.searchParams.get('start') || 0 })); }
          finally { fs.rmSync(tmp, { force: true }); }
        }
        if (key === 'ui/upload') return sendJson(res, 200, await ui.uiUpload(await readBody(req, 16e6), url.searchParams.get('name')));   // 介面調整的新圖片
        if (POST[key]) { const body = JSON.parse((await readBody(req)).toString('utf8') || '{}'); return sendJson(res, 200, await POST[key](body)); }
      }
      return sendJson(res, 404, { error: '沒有這個功能' });
    }
    if (p === '/' || p === '/admin') { res.writeHead(302, { Location: '/admin/' }); return res.end(); }
    if (p.startsWith('/admin/')) return serveFile(req, res, path.join(ADMIN, 'ui'), p.slice(7) || 'index.html');
    if (p.startsWith('/promo/')) return serveFile(req, res, PROMO, p.slice(7));
    if (p === '/sw.js') { res.writeHead(404); return res.end(); }   // 平台裡不要裝遊戲的快取程式（會一直用舊檔）
    return serveFile(req, res, REPO, p.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: String(e.message || e) });
  }
});
server.listen(PORT, '127.0.0.1', () => console.log(`Play One 管理平台：http://127.0.0.1:${PORT}/admin/`));
