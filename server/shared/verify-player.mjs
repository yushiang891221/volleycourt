import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../js/auth-config.js';

// 12-07 省資料庫流量：同一張登入通行證（JWT）在到期前會被大廳、每個房間重複拿來連線；確認過的記到通行證到期（最多 10 分鐘），不用每次都問 Supabase
const seen = new Map();   // 通行證 → { id, until }
function expOf(token) {
  try { const p = JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); return Number(p.exp) * 1000 || 0; } catch { return 0; }
}
export async function verifiedPlayer(token) {
  if (!token || token.length > 16384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const now = Date.now(), hit = seen.get(token);
  if (hit && hit.until > now) return hit.id;
  // 12-24 亂編的、過期超過 1 分鐘的通行證，這裡就看得出來，不用去問 Supabase（12-24 一天被問了 3500 多次，全是假的；有人故意灌也不會拖到資料庫）
  if (!(expOf(token) > now - 60000)) return null;
  const response = await fetch(SUPABASE_URL + '/auth/v1/user', {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token },
    redirect: 'manual', signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return null;
  const user = await response.json();
  const id = !user.is_anonymous && user.identities?.some(i => i.provider === 'google') ? user.id : null;
  const exp = expOf(token);
  if (id && exp > now) {
    if (seen.size > 5000) for (const [k, v] of seen) if (v.until <= now || seen.size > 4000) seen.delete(k);
    seen.set(token, { id, until: Math.min(exp, now + 3600000) });   // 12-16 省 Supabase 流量：10 分鐘 → 通行證到期（最多 1 小時；通行證本身就是 1 小時有效）
  }
  return id;
}
