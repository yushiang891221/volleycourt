// 12-23 使用者「要做」：訪客試玩走到哪一步，只加次數（js/trial-steps.js 送來的）
//   POST /api/trial  {s: 哪一步, d: phone／pad／pc} → Supabase 的 trial_step（supabase/076、085）
//   只存合計：不存 IP、帳號、裝置代號、國家。正式站或測試站看 Origin，不採用網頁自己說的。
import { SUPABASE_URL } from '../../js/auth-config.js';

const STEPS = new Set(['open', 'start', 'move', 'recv', 'set', 'spike', 'block', 'taught', 'skip', 'free', 'done', 'doneT', 'doneS', 'login', 'real']), DEVS = new Set(['phone', 'pad', 'pc']);
const done = (status = 204) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
function siteOf(origin) {
  let h; try { h = new URL(origin).hostname; } catch { return ''; }
  return /(^|\.)playone\.fyi$/.test(h) ? 'prod' : /(^|\.)volleycourt-static\.pages\.dev$/.test(h) ? 'test' : '';
}

let apart = 0;   // 12-28 還沒貼 supabase/095：10 分鐘內照舊一步打一次
export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return done(503);
  const site = siteOf(request.headers.get('origin')); if (!site) return done(403);
  const raw = await request.text(); if (raw.length > 200) return done(413);
  let b; try { b = JSON.parse(raw); } catch { return done(400); }
  const steps = [...new Set([].concat(b?.s))];   // 12-28 一包可以有好幾步（省後台次數），一次最多 8 步
  if (!b || !steps.length || steps.length > 8 || !steps.every((s) => STEPS.has(s)) || !DEVS.has(b.d)) return done(400);
  try {
    const rpc = (fn, args) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', signal: AbortSignal.timeout(6000),
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...args, p_dev: b.d, p_env: site }) });
    if (steps.length > 1 && Date.now() - apart > 600e3) {   // 12-28 省資料庫：一包一次
      const one = await rpc('trial_steps_add', { p_steps: steps });
      if (one.status !== 404) return done(one.ok ? 204 : 502);   // 404＝還沒貼：一步都還沒記，往下照舊
      apart = Date.now();
    }
    const r = await Promise.all(steps.map((s) => rpc('trial_step', { p_step: s })));
    return done(r.every((x) => x.ok) ? 204 : 502);
  } catch { return done(502); }
}
