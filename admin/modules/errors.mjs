// 管理平台「錯誤紀錄」：讀 Supabase 的 error_groups／error_events（supabase/043_error_log.sql）
//   玩家畫面（js/err-report.js）和台北伺服器（server/shared/err-log.mjs）出錯時自動送來的
import { secrets, fetchJson, SUPABASE_URL } from '../lib.mjs';

const headers = (key) => ({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' });
const FP = /^[0-9a-f]{16}$/;

function notReady(r) {
  if (r.ok) return null;
  if (r.status === 404 || /error_groups|log_errors|does not exist|schema cache/i.test(r.error || '')) return { needSql: true };
  return { error: r.error };
}
// 清單：狀態篩選（open＝新的＋看過的；all＝全部）
export async function errorsList(q) {
  const key = secrets().sbService; if (!key) return { need: true };
  const status = q.get('status') || 'open', src = q.get('src') || '', site = q.get('env') || '';
  const p = new URLSearchParams({ select: 'fp,src,kind,msg,first_at,last_at,hits,users,last_ver,devs,envs,status,reopened,note,hour_hits,hour_at', order: 'last_at.desc', limit: '200' });
  if (status === 'open') p.set('status', 'in.(new,seen)');
  else if (['new', 'seen', 'fixed', 'ignored'].includes(status)) p.set('status', 'eq.' + status);
  if (src === 'web' || src === 'server') p.set('src', 'eq.' + src);
  if (site === 'prod' || site === 'test') p.set(`envs->>${site}`, 'not.is.null');
  const r = await fetchJson(`${SUPABASE_URL}/rest/v1/error_groups?${p}`, { headers: headers(key) });
  const bad = notReady(r); if (bad) return bad;
  return { rows: r.json };
}
// 側邊欄的數字：還沒看過的錯誤有幾種
export async function errorsCount() {
  const key = secrets().sbService; if (!key) return { n: 0 };
  const r = await fetchJson(`${SUPABASE_URL}/rest/v1/error_groups?select=fp&status=eq.new&limit=100`, { headers: headers(key) });
  return { n: r.ok && Array.isArray(r.json) ? r.json.length : 0 };
}
export async function errorsDetail(fp) {
  const key = secrets().sbService; if (!key) return { need: true };
  if (!FP.test(fp)) throw new Error('編號不對');
  const g = await fetchJson(`${SUPABASE_URL}/rest/v1/error_groups?fp=eq.${fp}&select=*`, { headers: headers(key) });
  const bad = notReady(g); if (bad) return bad;
  if (!g.json.length) throw new Error('找不到這個錯誤');
  const e = await fetchJson(`${SUPABASE_URL}/rest/v1/error_events?fp=eq.${fp}&select=at,ver,dev,env,page,msg,stack,ctx&order=at.desc&limit=30`, { headers: headers(key) });
  return { group: g.json[0], events: e.ok ? e.json : [] };
}
export async function errorsSet({ fp, status, note }) {
  const key = secrets().sbService; if (!key) return { need: true };
  if (!FP.test(fp || '')) throw new Error('編號不對');
  if (!['new', 'seen', 'fixed', 'ignored'].includes(status)) throw new Error('狀態不對');
  const r = await fetchJson(`${SUPABASE_URL}/rest/v1/rpc/error_set_status`, { method: 'POST', headers: headers(key), body: JSON.stringify({ p_fp: fp, p_status: status, p_note: typeof note === 'string' ? note.slice(0, 500) : null }) });
  if (!r.ok) throw new Error(r.error);
  return { ok: true };
}
