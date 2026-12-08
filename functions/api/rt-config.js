// 即時連線設定（Cloudflare Pages Function 版，取代 Vercel 的 api/rt-config.js）
//   預設回傳台北伺服器；要換網址或加伺服器時，在 Cloudflare Pages 專案設定環境變數：
//   RT_TW_URL＝台北伺服器網址（設成 off 時改用 RT_CF_URL）
//   RT_PREFER＝cf（預設）或 ably
//   RT_SERVERS＝伺服器清單 JSON：[{"id":"tw1","name":"台北","region":"台灣","url":"wss://…"}]
//   GET /api/rt-config → { cf, prefer, servers }
const TW_DEFAULT = 'wss://130-94-37-34.sslip.io';
const ok = (x) => typeof x === 'string' && /^wss:\/\/[\w.-]+(\/[\w./-]*)?$/.test(x);

export function onRequestGet({ env }) {
  const tw = String(env.RT_TW_URL || TW_DEFAULT).trim().replace(/\/+$/, '');
  const u = tw.toLowerCase() === 'off' ? String(env.RT_CF_URL || '').trim().replace(/\/+$/, '') : tw;
  const prefer = String(env.RT_PREFER || '').trim().toLowerCase() === 'ably' ? 'ably' : 'cf';
  let servers = [];
  try { servers = JSON.parse(env.RT_SERVERS || '[]'); } catch (_) { servers = []; }
  servers = (Array.isArray(servers) ? servers : []).filter((v) => v && ok(v.url) && /^[\w-]{1,20}$/.test(v.id || '')).slice(0, 20)
    .map((v) => ({ id: v.id, name: String(v.name || v.id).slice(0, 20), region: String(v.region || '').slice(0, 30), url: v.url.replace(/\/+$/, '') }));
  if (!servers.length && ok(u)) servers = [{ id: 'tw1', name: '台北', region: '台灣・LightNode', url: u }];
  return new Response(JSON.stringify({ cf: ok(u) ? u : servers[0] ? servers[0].url : null, prefer, servers }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' }
  });
}
