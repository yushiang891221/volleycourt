// 12-10 錯誤紀錄（台北伺服器）：server/rt/server.mjs 第一個 import 就載入這支
//   console.warn／console.error 印出來的（開賽失敗、戰績記錄失敗、積分結算失敗…）→ 同一種合併計次，每分鐘最多送一包到 /api/log
//   當機：當下先寫進 crash.json（來不及上網），systemd 重開後下一次啟動補送「伺服器當機重開」
//   金鑰：用伺服器本來就有的 SUPABASE_SERVICE_ROLE_KEY 算出 X-Log-Key（金鑰本身不送出去）；沒有金鑰（本機開發）就整個不啟動
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const URL_LOG = process.env.ERRLOG_URL || 'https://playone.fyi/api/log';
const KEY = SERVICE ? crypto.createHash('sha256').update('errlog:' + SERVICE).digest('hex') : '';
const DIR = path.dirname(process.env.LOBBY_FILE || new URL('../rt/lobby.json', import.meta.url).pathname);
const CRASH = path.join(DIR, 'crash.json');
const tw = new Date(Date.now() + 8 * 3600e3).toISOString();
const VER = 'srv-' + tw.slice(5, 7) + tw.slice(8, 10) + '-' + tw.slice(11, 13) + tw.slice(14, 16);   // 這次啟動的時間
// 平常就會出現、不算錯誤的訊息
const SKIP = [/^\[連線\] 忽略一下擊球/];
const pending = new Map();
let sending = false;

const text = (x) => { if (x instanceof Error) return x.message; if (typeof x === 'string') return x; try { return JSON.stringify(x); } catch { return String(x); } };
function capture(level, args) {
  const first = typeof args[0] === 'string' ? args[0] : '', err = args.find((x) => x instanceof Error);
  if (SKIP.some((re) => re.test(first))) return;
  // 指紋只看第一段文字＋錯誤訊息（房名、玩家編號放補充資料，不然每場都變成新的一種）
  const msg = ((first || (err ? '' : text(args[0]))) + (err ? ' ' + err.message : '')).trim().slice(0, 500);
  if (!msg) return;
  const rest = args.slice(first ? 1 : 0).filter((x) => x !== err).map((x) => text(x).slice(0, 200));
  report('server', msg, err?.stack, { level, args: rest.slice(0, 6) });
}
export function report(kind, msg, stack, ctx) {
  if (!KEY) return;
  const old = pending.get(kind + '|' + msg);
  if (old) { old.n++; old.ctx = ctx; return; }
  if (pending.size >= 50) return;
  pending.set(kind + '|' + msg, { kind, msg, stack: String(stack || '').slice(0, 1500), page: 'taipei', n: 1, ctx });
}
async function flush() {
  if (sending || !pending.size) return;
  sending = true;
  const items = [...pending.values()].slice(0, 20);
  for (const it of items) pending.delete(it.kind + '|' + it.msg);
  try {
    await fetch(URL_LOG, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Log-Key': KEY }, body: JSON.stringify({ ver: VER, env: 'prod', items }), signal: AbortSignal.timeout(8000) });
  } catch { /* 送不出去就算了（不能用 console.warn，會繞回來） */ }
  sending = false;
}

if (KEY) {
  for (const level of ['warn', 'error']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => { orig(...args); try { capture(level, args); } catch { /* 回報壞掉不能影響伺服器 */ } };
  }
  // 不改變當機行為（uncaughtExceptionMonitor 只看不攔）：當下同步寫檔，重開後補送
  process.on('uncaughtExceptionMonitor', (err, origin) => {
    try { fs.writeFileSync(CRASH, JSON.stringify({ at: Date.now(), msg: String(err?.message || err), stack: String(err?.stack || ''), origin })); } catch { /* ignore */ }
  });
  try {
    const c = JSON.parse(fs.readFileSync(CRASH, 'utf8')); fs.rmSync(CRASH, { force: true });
    report('crash', '伺服器當機重開：' + String(c.msg).slice(0, 300), c.stack, { origin: c.origin, at: new Date(c.at).toISOString() });
  } catch { /* 上次沒有當機 */ }
  setTimeout(flush, 5000).unref();
  setInterval(flush, 60000).unref();
}
