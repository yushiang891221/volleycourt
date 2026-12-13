// AI 天梯（2026-12-02 使用者）：30 個 AI 帳號，不顯示在大廳、天梯排行榜（存在自己的資料表 ranked_bots／ranked_bot_ratings，
//   見 supabase/031_ranked_bots.sql），每個有固定的隱藏實力（skill＝AI 強度 0.6～5）。
//   - 背景：沒有房間在打的時候，每隔幾分鐘挑分數接近的幾個 AI 真的模擬一場（另一條執行緒），打完照 Elo 加減分 → 實力強的慢慢爬高
//   - 積分賽補位：挑分數接近隊伍的 AI 帳號（越接近機率越高），用它自己的實力打，打完它也加減分
//   使用者在 Supabase 的 ranked_bot_board 看它們的分數
import { Worker } from 'node:worker_threads';
import { SUPABASE_URL } from '../../js/auth-config.js';
import { BOT_K, SCALE } from './elo.mjs';

const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const GAP = 3 * 60 * 1000;   // 背景兩場之間至少隔 3 分鐘

async function rest(path, opt = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...opt, signal: AbortSignal.timeout(8000),
    headers: { apikey: SERVICE, Authorization: 'Bearer ' + SERVICE, 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (!res.ok) throw new Error(`${path} ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

export function createBotLadder({ busy = () => false, log = (...a) => console.log('[AI 天梯]', ...a) } = {}) {
  const bots = new Map();   // id → { id, name, skill, r: { '2v2': { rating, games, wins }, '6v6': … } }
  let worker = null, lastAt = 0, timer = null;
  const ratingOf = (b, mode) => b.r[mode]?.rating ?? 1000;

  async function load() {
    if (!SERVICE) { log('伺服器沒有 SUPABASE_SERVICE_ROLE_KEY，AI 天梯不啟動'); return; }
    try {
      const rows = await rest('ranked_bots?select=id,name,skill'), rs = await rest('ranked_bot_ratings?select=bot,mode,rating,games,wins');
      bots.clear();
      for (const b of rows || []) bots.set(b.id, { id: b.id, name: b.name, skill: +b.skill, r: {} });
      for (const r of rs || []) { const b = bots.get(r.bot); if (b) b.r[r.mode] = { rating: r.rating, games: r.games, wins: r.wins }; }
      log('載入', bots.size, '個 AI 帳號');
    } catch (e) { log('載入失敗（031 SQL 還沒執行？）', e.message); }
  }

  // 挑 count 個分數接近 target 的 AI（前 6 名裡抽，越接近越容易被抽到）
  function pick(mode, target, count, exclude = new Set()) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const c = [...bots.values()].filter(b => !exclude.has(b.id)).sort((a, b) => Math.abs(ratingOf(a, mode) - target) - Math.abs(ratingOf(b, mode) - target)).slice(0, 6);
      if (!c.length) break;
      const w = c.map((_, k) => 1 / (1 + k)); let x = Math.random() * w.reduce((s, v) => s + v, 0), k = 0;
      while (k < c.length - 1 && (x -= w[k]) > 0) k++;
      out.push(c[k]); exclude.add(c[k].id);
    }
    return out;
  }

  // AI 的加減分：一般 Elo（BOT_K、SCALE）；teams＝[[{ bot, rating }…],[…]]，對面的人可能有真人（rating 帶真人的分數）
  function changes(teams, winner) {
    const avg = t => teams[t].reduce((s, p) => s + p.rating, 0) / Math.max(1, teams[t].length), out = [];
    for (const t of [0, 1]) {
      const E = 1 / (1 + 10 ** ((avg(1 - t) - avg(t)) / SCALE)), won = winner === t;
      for (const p of teams[t]) if (p.bot) out.push({ bot: p.bot, won, delta: won ? Math.max(1, Math.round(BOT_K * (1 - E))) : -Math.max(1, Math.round(BOT_K * E)) });
    }
    return out;
  }

  async function apply(mode, list) {
    const rows = [];
    for (const c of list) {
      const b = bots.get(c.bot); if (!b) continue;
      const r = b.r[mode] || (b.r[mode] = { rating: 1000, games: 0, wins: 0 });
      r.rating = Math.max(0, r.rating + c.delta); r.games++; if (c.won) r.wins++;
      rows.push({ bot: b.id, mode, rating: r.rating, games: r.games, wins: r.wins, updated_at: new Date().toISOString() });
    }
    if (!rows.length || !SERVICE) return;
    try { await rest('ranked_bot_ratings?on_conflict=bot,mode', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows) }); }
    catch (e) { log('寫分數失敗', e.message); }
  }

  // 積分賽補位：每一隊缺幾個 AI，就挑分數接近那一隊真人平均的 AI 帳號；回傳 [[bot…],[bot…]]（沒有 AI 帳號時回傳空的，照舊用一般 AI）
  //   prefer＝[[帳號 id…],[…]]：排隊畫面上已經給玩家看過的電腦隊友，有空就先用他們（2026-12-09）
  function fill(mode, need, targets, prefer = [[], []]) {
    if (!bots.size) return [[], []];
    const used = new Set();
    const first = [0, 1].map(t => { const out = []; for (const id of prefer[t] || []) { const b = bots.get(id); if (b && !used.has(id) && out.length < need[t]) { out.push(b); used.add(id); } } return out; });
    return [0, 1].map(t => [...first[t], ...pick(mode, targets[t], need[t] - first[t].length, used)]);
  }

  function stop() { if (worker) { worker.terminate(); worker = null; log('有人開始打積分賽／房間，背景這場先停'); } }

  function next() {
    if (worker || bots.size < 4 || busy() || Date.now() - lastAt < GAP) return;
    lastAt = Date.now();
    const mode = Math.random() < 0.75 || bots.size < 12 ? '2v2' : '6v6', n = mode === '2v2' ? 2 : 6;
    const all = [...bots.values()], first = all[Math.floor(Math.random() * all.length)];
    const group = [first, ...pick(mode, ratingOf(first, mode), 2 * n - 1, new Set([first.id]))].sort((a, b) => ratingOf(b, mode) - ratingOf(a, mode));
    const teams = [[], []]; group.forEach((b, i) => teams[[0, 1, 1, 0][i % 4]].push(b));   // 蛇形分隊：兩隊分數差不多
    const w = worker = new Worker(new URL('./bot-sim-worker.mjs', import.meta.url), { workerData: { six: n === 6, lvs: teams.map(t => t.map(b => b.skill)), names: teams.map(t => t.map(b => b.name)), ids: teams.map(t => t.map(b => b.id)), seed: 1 + Math.floor(Math.random() * 2e9) } });
    const t0 = Date.now();
    w.once('message', async res => {
      if (worker !== w) return; worker = null;
      const A = res.sets && res.sets[0] !== res.sets[1] && Math.max(...res.sets) > 0 ? res.sets : res.sc;
      if (!res.over || !A || A[0] === A[1]) { log('這場沒打完，不算', JSON.stringify(res)); return; }
      const winner = A[0] > A[1] ? 0 : 1, list = changes(teams.map(t => t.map(b => ({ bot: b.id, rating: ratingOf(b, mode) }))), winner);
      await apply(mode, list);
      log(mode, teams.map(t => t.map(b => b.name).join('＋')).join(' vs '), res.sc.join(':'), `比賽 ${res.sec} 秒、算了 ${Math.round((Date.now() - t0) / 1000)} 秒`);
    });
    w.once('error', e => { if (worker === w) worker = null; log('模擬出錯', e && e.message); });
    w.once('exit', () => { if (worker === w) worker = null; });
  }

  return {
    bots, ratingOf, pick, fill, changes, apply, load, stop,
    start() { load().then(() => { clearInterval(timer); let loadedAt = Date.now(); timer = setInterval(() => { if (busy()) stop(); else if (!worker && Date.now() - loadedAt > 30 * 60 * 1000) { loadedAt = Date.now(); load(); } else next(); }, 30000);   /* 每 30 分鐘重讀一次（在後台改名字、加 AI 不用重開伺服器） */ if (timer.unref) timer.unref(); }); },
  };
}
