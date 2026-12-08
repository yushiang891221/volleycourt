// Vercel 已停用：其餘 API（建議信箱 feedback、Ably 備援 rt-token）還沒搬到 Cloudflare，
// 先回 503，讓網頁顯示「稍後再試」而不是卡住。搬好的 API 放在 functions/api/<名稱>.js，會優先於這支。
export function onRequest() {
  return new Response(JSON.stringify({ error: '此功能暫停中，請稍後再試。' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}
