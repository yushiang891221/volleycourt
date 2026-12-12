// 12-12 手機監控頁的「大廳留言」顯示「台北 403」：網站和這台用的資料庫服務金鑰不是同一把，算出來的通關碼對不上。
// 改成驗監控頁的登入憑證（Cloudflare Access 簽的 JWT，Access 只允許使用者自己的信箱）：網站函式把它轉過來，這裡用公開憑證驗簽章，兩邊不用有同一把金鑰。
import crypto from 'node:crypto';

const TEAM = 'https://volleycourt-static-pages.cloudflareaccess.com';
let certs = null, certsAt = 0, missAt = 0;

async function loadCerts(fetcher) {
  const r = await fetcher(`${TEAM}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('certs ' + r.status);
  certs = (await r.json()).keys || []; certsAt = Date.now();
}

export async function accessJwtOk(token, fetcher = fetch) {
  if (typeof token !== 'string' || token.length > 4000) return false;
  const [h, p, s, more] = token.split('.');
  if (!h || !p || !s || more !== undefined) return false;
  try {
    const head = JSON.parse(Buffer.from(h, 'base64url')), body = JSON.parse(Buffer.from(p, 'base64url'));
    // 先擋掉格式不對、過期的，不用為它們去抓憑證
    if (head.alg !== 'RS256' || body.iss !== TEAM || !(body.exp * 1000 > Date.now())) return false;
    if (!certs || Date.now() - certsAt > 3600e3) await loadCerts(fetcher);
    let jwk = certs.find((k) => k.kid === head.kid);
    if (!jwk && Date.now() - missAt > 60e3) { missAt = Date.now(); await loadCerts(fetcher); jwk = certs.find((k) => k.kid === head.kid); }   // 憑證換新了：最多每分鐘重抓一次
    if (!jwk) return false;
    return crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url'));
  } catch { return false; }
}
