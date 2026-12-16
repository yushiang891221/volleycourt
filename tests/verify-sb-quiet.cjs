// 12-16 使用者「還可以讓使用者無感的再減少用量嗎」：
//   經驗（my_progress）同時讀合成一次、20 秒內讀過用那份，剛改過資料一定重讀；大廳名單一次 24 人；
//   帳號完整同步 3 小時（被別處登入踢掉會清掉紀錄）；台北通行證記到到期
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiet-'));
fs.copyFileSync(path.join(root, 'js/progress.js'), path.join(dir, 'progress.mjs'));
fs.writeFileSync(path.join(dir, 'spray.js'), 'export const SPRAYS = {}; export const ownedSprays = () => [];');
fs.writeFileSync(path.join(dir, 'auth.js'), "export const authMode = () => 'account'; export const getAccountService = async () => globalThis.__svc;");
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
Object.assign(globalThis, { localStorage: mem(), sessionStorage: mem(), dispatchEvent() {}, Event: class { constructor(t) { this.type = t; } } });
let reads = 0;
globalThis.__svc = { signedIn: async () => 'u1', progress: async () => { reads++; await new Promise(r => setTimeout(r, 20)); return { user_id: 'u1', exp: 100 + reads }; } };
(async () => {
  const P = await import('file:///' + path.join(dir, 'progress.mjs').replace(/\\/g, '/'));
  const [a, b, c] = await Promise.all([P.loadProgress(), P.loadProgress(), P.loadProgress()]);
  assert.strictEqual(reads, 1, '同時三個地方讀：只問一次'); assert.strictEqual(a.exp, 101); assert.strictEqual(b.exp, 101); assert.strictEqual(c.exp, 101);
  assert.strictEqual((await P.loadProgress()).exp, 101); assert.strictEqual(reads, 1, '20 秒內再讀：用那份');
  assert.strictEqual((await P.loadProgress({ force: true })).exp, 102); assert.strictEqual(reads, 2, 'force：一定重讀');
  console.log('PASS 經驗：同時讀合成一次、20 秒內用那份、剛改過一定重讀');
  const src = fs.readFileSync(path.join(root, 'js/progress.js'), 'utf8');
  assert.ok(!/await loadProgress\(\);/.test(src), 'progress.js 裡改過資料後的重讀都帶 force');
  assert.ok(/loadProgress\(\{ force: true \}\)/.test(fs.readFileSync(path.join(root, 'js/login-week.js'), 'utf8')), '七天領完重讀');
  assert.ok(/loadProgress\(\{ force: true \}\)/.test(fs.readFileSync(path.join(root, 'js/team-panel.js'), 'utf8')), '球隊頁重讀');
  const lobby = fs.readFileSync(path.join(root, 'js/lobby.js'), 'utf8');
  assert.ok(/const ACCOUNT_PAGE_SIZE=24;/.test(lobby) && /const ACCOUNT_CACHE='vb\.lobby\.accounts2';/.test(lobby), '大廳名單一次 24 人、暫存換新名字');
  const af = fs.readFileSync(path.join(root, 'js/account-flow.js'), 'utf8'), sg = fs.readFileSync(path.join(root, 'js/session-guard.js'), 'utf8');
  assert.ok(/SYNC_MS = 3 \* 3600e3/.test(af) && /ls\.del\('vb\.account\.synced'\)/.test(sg), '完整同步 3 小時、被踢清掉');
  assert.ok(/now \+ 3600000/.test(fs.readFileSync(path.join(root, 'server/shared/verify-player.mjs'), 'utf8')), '台北通行證記到到期');
  console.log('PASS 大廳名單 24 人、完整同步 3 小時（被踢清掉）、台北通行證記到到期');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.error('FAIL', e); process.exit(1); });
