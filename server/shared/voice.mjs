// 12-21 比賽語音（使用者「比賽可以做語音系統嗎」→ 選：積分賽組隊、自訂房間、盃賽，只跟隊友講）
// 聲音不經過台北：玩家之間 WebRTC 直接連，台北只做兩件事——
//   1. 牽線：把「我要跟你連」的訊息（SDP／ICE，裡面有對方的網路位址）只轉給那一個隊友，不廣播給全房間
//   2. 發轉接通行證：直連不上的（約一到兩成）走 Cloudflare TURN 轉接；通行證幾小時就過期，每天發的張數有上限，
//      超過就只給 STUN（只能直連），最壞是少數人聽不到，不會多花錢
// 為什麼放這裡、不放網站函式：台北本來就驗過登入、知道誰跟誰同隊，也能在記憶體裡數今天發了幾張

const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }];   // Cloudflare 的 STUN 免費、不限量
const DAY_MS = 86400000, TW = 8 * 3600000;
const dayOf = t => Math.floor((t + TW) / DAY_MS);   // 台灣的日期

// 這兩個人能不能互相講話
//   rk＝積分賽／盃賽房間資料（沒有＝自訂房間：伺服器不知道隊伍，由兩邊網頁照比賽的隊伍判斷，收到的那邊也會再檢查）
//   盃賽：同隊就可以；積分賽：同隊而且開賽時是同一個組隊（隨機配到的陌生人不開）
export function voiceAllowed(rk, from, to) {
  if (!from || !to || from === to) return false;
  if (!rk) return true;
  const plan = rk.plan; if (!plan || !Array.isArray(plan.picks)) return false;
  const side = id => { const i = plan.picks.indexOf(id); return i < 0 ? -1 : Math.floor(i / plan.count); };
  const a = side(from); if (a < 0 || a !== side(to)) return false;
  if (rk.cup) return true;
  const g = rk.vg; if (!g) return false;
  return !!g.get(from) && g.get(from) === g.get(to);
}
// 我可以跟誰講（自訂房間回 null＝照比賽隊伍）
export function voiceMates(rk, me) {
  if (!rk) return null;
  return (rk.plan?.picks || []).filter(id => id && voiceAllowed(rk, me, id));
}
// 開積分賽房間時記下誰跟誰同一個組隊（比賽中有人退隊也不影響這場）
export function voiceGroups(plan, partyOf) {
  const g = new Map(); if (!plan?.ids) return g;
  for (const [player, id] of plan.ids) { const pt = partyOf(player); if (pt && pt.id) g.set(id, pt.id); }
  return g;
}

// 轉接通行證
//   keyId／token：Cloudflare TURN 的金鑰（台北環境變數 CF_TURN_KEY_ID、CF_TURN_TOKEN）；沒設就只給 STUN
//   dayCap：全部玩家一天最多發幾張；perPlayer：一個帳號一天最多幾張；同一個人 1 小時內再要就給同一張
export function createIce({ keyId = '', token = '', fetch: fx = globalThis.fetch, now = Date.now, dayCap = 3000, perPlayer = 12, ttl = 4 * 3600, log = () => {} } = {}) {
  let day = -1, total = 0; const per = new Map(), cache = new Map();
  const roll = () => { const d = dayOf(now()); if (d !== day) { day = d; total = 0; per.clear(); cache.clear(); } };
  const clean = list => (Array.isArray(list) ? list : list ? [list] : []).map(s => {
    const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(u => typeof u === 'string' && !/:53(\?|$)/.test(u));   // Cloudflare 建議：瀏覽器會擋 53 埠，拿掉
    return urls.length ? { urls, ...(s.username ? { username: s.username, credential: s.credential } : {}) } : null;
  }).filter(Boolean);
  async function get(player) {
    roll();
    if (!keyId || !token || !player) return { ice: STUN, relay: false };
    const c = cache.get(player); if (c && now() - c.at < 3600000) return { ice: c.ice, relay: true };
    const n = per.get(player) || 0;
    if (total >= dayCap || n >= perPlayer) { if (total === dayCap) log('今天的轉接通行證發完了，只給直連', dayCap); return { ice: STUN, relay: false, capped: true }; }
    total++; per.set(player, n + 1);
    try {
      const r = await fx(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl }) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), ice = clean(j && j.iceServers);
      if (!ice.some(s => s.username)) throw new Error('沒有拿到轉接帳號');
      cache.set(player, { at: now(), ice });
      return { ice, relay: true };
    } catch (e) { log('拿轉接通行證失敗', String(e && e.message || e).slice(0, 80)); return { ice: STUN, relay: false }; }
  }
  return { get, stats: () => (roll(), { day, total, players: per.size }) };
}

// 牽線訊息檢查：只收看得懂的欄位，太大的丟掉（SDP 一般 2～4 KB）
export function cleanSignal(d) {
  if (!d || typeof d !== 'object' || typeof d.to !== 'string' || d.to.length > 40) return null;
  const s = d.s; if (!s || typeof s !== 'object') return null;
  if (s.sdp !== undefined && (typeof s.sdp !== 'string' || s.sdp.length > 12000 || !['offer', 'answer'].includes(s.type))) return null;
  if (s.c !== undefined && (typeof s.c !== 'object' || !s.c || typeof s.c.candidate !== 'string' || s.c.candidate.length > 600)) return null;
  if (s.sdp === undefined && s.c === undefined && s.bye !== 1 && s.hi !== 1) return null;
  const out = {};
  if (s.sdp !== undefined) { out.sdp = s.sdp; out.type = s.type; }
  if (s.c !== undefined) out.c = { candidate: s.c.candidate, sdpMid: typeof s.c.sdpMid === 'string' ? s.c.sdpMid.slice(0, 20) : null, sdpMLineIndex: Number.isInteger(s.c.sdpMLineIndex) ? s.c.sdpMLineIndex : null };
  if (s.bye === 1) out.bye = 1;
  if (s.hi === 1) out.hi = 1;
  if (typeof s.n === 'number' && Number.isFinite(s.n)) out.n = s.n;   // 第幾次連線（重連時分辨舊訊息）
  return { to: d.to, s: out };
}
