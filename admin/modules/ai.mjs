// AI 戰績：30 個 AI 的天梯分數／勝率（Supabase，要伺服器金鑰）、玩家積分分布、每天比賽量、AI 各等級的數值
import path from 'node:path';
import { REPO, DATA, SUPABASE_URL, fetchJson, secrets, readText, appendLine, readLines } from '../lib.mjs';

const HIST = path.join(DATA, 'AI天梯歷史.jsonl');
async function sb(q) {
  const key = secrets().sbService;
  return fetchJson(`${SUPABASE_URL}/rest/v1/${q}`, { headers: { apikey: key, Authorization: 'Bearer ' + key } });
}

export async function aiBoard() {
  if (!secrets().sbService) return { need: true };
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [bots, rat, players, matches] = await Promise.all([
    sb('ranked_bots?select=id,name,skill'),
    sb('ranked_bot_ratings?select=bot,mode,rating,games,wins,updated_at'),
    sb('ranked_ratings?select=mode,rating,games,wins,last_played&limit=10000'),
    sb(`ranked_matches?select=mode,created_at&created_at=gte.${since}&limit=20000`),
  ]);
  if (!bots.ok) return { error: '讀不到 AI 名單：' + bots.error };
  const R = {}; for (const r of rat.json || []) (R[r.bot] ||= {})[r.mode] = r;
  const list = bots.json.map((b) => ({ id: b.id, name: b.name, skill: b.skill, m2: R[b.id]?.['2v2'] || null, m6: R[b.id]?.['6v6'] || null }))
    .sort((a, b) => (b.m2?.rating ?? 0) - (a.m2?.rating ?? 0));
  // 每小時最多存一份，之後畫走勢
  const hist = readLines(HIST, 2000), last = hist[hist.length - 1];
  if (!last || Date.now() - last.t > 3600e3) appendLine(HIST, { t: Date.now(), b: Object.fromEntries(list.map((x) => [x.id, [x.m2?.rating, x.m2?.games, x.m2?.wins, x.m6?.rating, x.m6?.games, x.m6?.wins]])) });
  // 每天比賽量（台灣時間）
  const perDay = {};
  for (const m of matches.json || []) { const d = new Date(new Date(m.created_at).getTime() + 8 * 3600e3).toISOString().slice(0, 10); (perDay[d] ||= { '2v2': 0, '6v6': 0 })[m.mode] = ((perDay[d] ||= {})[m.mode] || 0) + 1; }
  return {
    bots: list,
    players: players.ok ? players.json : null, playersError: players.ok ? null : players.error,
    perDay, matchesError: matches.ok ? null : matches.error,
    history: readLines(HIST, 2000).filter((h) => h.t > Date.now() - 30 * 864e5),
  };
}

// AI 五個等級的數值（第一期只看，第三期才在這裡改）
export function aiLevels() {
  const src = readText(path.join(REPO, 'src/gym/game/12-match-2v2.js')), out = [];
  for (const m of src.matchAll(/^\s*(\d): \{ name: '(.+?)',(.*)\},?\s*$/gm)) {
    const body = m[3], num = (k) => { const x = body.match(new RegExp('\\b' + k + ': ([\\d.]+)')); return x ? +x[1] : null; };
    const sp = body.match(/spike: \[([\d.]+), ([\d.]+)\]/);
    out.push({ lv: +m[1], name: m[2], speed: num('speed'), react: num('react'), passErr: num('passErr'), setErr: num('setErr'), spike: sp ? [+sp[1], +sp[2]] : null, miss: num('miss'), block: num('block'), out: num('out') });
  }
  const curve = (readText(path.join(REPO, 'server/shared/matchmaker.mjs')).match(/AI_CURVE = (\[.*?\]);/) || [])[1];
  return { levels: out, curve: curve ? JSON.parse(curve) : null };
}

// ---------- AI 背景比賽（沒有真人房間時，伺服器每 3 分鐘讓 AI 自己打一場）：讀台北伺服器的記錄 ----------
import { sshRun } from '../lib.mjs';
export async function aiSim() {
  const r = await sshRun(`journalctl -u volleycourt-rt --since "-7d" --no-pager -o short-iso | grep "AI 天梯"; echo "@@NOW $(date +%s)"`, 30000);
  if (!r.out.includes('@@NOW')) return { error: '連不上台北伺服器：' + (r.err || '').slice(0, 200) };
  const matches = [], events = [];
  for (const line of r.out.split('\n')) {
    const m = line.match(/^(\S+) \S+ \S+ \[AI 天梯\] (.*)$/); if (!m) continue;
    const t = Date.parse(m[1]), msg = m[2];
    const g = msg.match(/^(2v2|6v6) (.+?) vs (.+?) (\d+):(\d+) 比賽 (\d+) 秒、算了 (\d+) 秒/);
    if (g) { matches.push({ t, mode: g[1], a: g[2].split('＋'), b: g[3].split('＋'), sa: +g[4], sb: +g[5], sec: +g[6], calc: +g[7] }); continue; }
    const kind = /先停/.test(msg) ? 'stop' : /沒打完/.test(msg) ? 'unfinished' : /出錯|失敗/.test(msg) ? 'error' : /載入/.test(msg) ? 'load' : 'other';
    events.push({ t, kind, msg: msg.slice(0, 300) });
  }
  const now = +(r.out.match(/@@NOW (\d+)/)[1]) * 1000;
  return { now, matches, events, gapMin: 3 };
}
