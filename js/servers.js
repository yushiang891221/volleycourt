// 選伺服器：清單來自 /api/rt-config 的 servers（Vercel 環境變數 RT_SERVERS；沒設就只有台北）。
// 選好的存在這台電腦（vb.server）；大廳（js/lobby-client.js）和遊戲房間（src/gym/game/07-net.js）都連這一台。
// 每台伺服器的 /status 回傳目前人數、房間數；ping＝從這台電腦問 /status 來回要幾毫秒（取幾次裡最快的）。
export const SERVER_KEY = 'vb.server';
// 12-28 流量：/api/rt-config 吃網站後台一天 10 萬次的免費額度，用完就問不到台北網址，大廳和連線比賽會全部連不上 →
//   ① 問到的記在這台裝置 6 小時，不用每次開頁都問 ② 問不到（額度用完、斷線、網站壞掉）就用記住的，沒有就用寫在這裡的台北
//   ③ 連不上時（again）才提早重新問，離上次問要超過 5 分鐘：伺服器搬家也跟得到，台北重開時不會大家一起狂問
//   只在正式站、測試站這樣做；本機開發照舊（問不到就當沒有伺服器，不會誤連到台北）
export const RT_HOME = { cf: 'wss://130-94-37-34.sslip.io', prefer: 'cf', servers: [{ id: 'tw1', name: '台北', region: '台灣・LightNode', url: 'wss://130-94-37-34.sslip.io' }] };   // 跟 functions/api/rt-config.js 的預設一樣（tests/verify-rt-config.mjs 會比）
const RT_SAVE = 'vb.rt', RT_KEEP = 6 * 3600e3, RT_OLD = 7 * 86400e3, RT_AGAIN = 5 * 60e3;
const rtLive = () => typeof location !== 'undefined' && /(^|\.)playone\.fyi$|(^|\.)volleycourt-static\.pages\.dev$/.test(location.hostname);
const rtGood = (c) => !!c && Array.isArray(c.servers) && c.servers.length > 0 && c.servers.every((s) => s && typeof s.id === 'string' && /^wss:\/\/[\w.-]+(\/[\w./-]*)?$/.test(s.url || ''));
function rtSaved() { try { const o = JSON.parse(localStorage.getItem(RT_SAVE) || 'null'), age = Date.now() - o?.at; return age >= 0 && age < RT_OLD && rtGood(o.c) ? { age, c: o.c } : null; } catch { return null; } }
let rtP = null, rtAt = 0;   // rtAt＝這一頁上次真的去問後台的時間（用記住的不算，不然剛開頁就連不上時會卡在舊網址）
export function rtSettings(again = false) {
  if (rtP && !(again && Date.now() - rtAt > RT_AGAIN)) return rtP;
  const p = rtP = (async () => {
    const live = rtLive(), old = live ? rtSaved() : null;
    if (old && old.age < (again ? RT_AGAIN : RT_KEEP)) return old.c;
    rtAt = Date.now();
    try {
      const r = await fetch('/api/rt-config', { signal: AbortSignal.timeout(8000), cache: again ? 'no-cache' : 'default' });   // 重新問：跳過瀏覽器存的 5 分鐘
      if (!r.ok) throw new Error('config ' + r.status);
      const c = await r.json(); if (!c || typeof c !== 'object') throw new Error('config');
      if (live && rtGood(c)) try { localStorage.setItem(RT_SAVE, JSON.stringify({ at: Date.now(), c })); } catch { /* 不能存：這一頁記得就好 */ }
      return c;
    } catch { if (live) return old?.c || RT_HOME; if (rtP === p) rtP = null;   /* 本機沒讀到：下次再問 */ return { cf: null }; }
  })();
  return p;
}
export async function serverList(again = false) {
  const c = await rtSettings(again);
  return Array.isArray(c.servers) && c.servers.length ? c.servers : c.cf ? [{ id: 'tw1', name: '台北', region: '台灣', url: c.cf }] : [];
}
export function savedServerId() { try { return localStorage.getItem(SERVER_KEY) || ''; } catch { return ''; } }
export function saveServer(id) { try { localStorage.setItem(SERVER_KEY, id); } catch {} }
// 網址參數 server＝指定（球隊戰兩隊要在同一台）＞這台電腦選過的＞清單第一台
export function pickServer(list, search = (typeof location !== 'undefined' ? location.search : '')) {
  const want = new URLSearchParams(search).get('server') || savedServerId();
  return list.find((s) => s.id === want) || list[0] || null;
}
const httpOf = (url) => url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:').replace(/\/+$/, '');
// 量一台：先暖身一次（建立連線），再量 3 次取最快的；某一次卡住就跳過（有的網路會擋 HTTP/3，之後幾次可能超時），有一次成功就算在線
export async function probeServer(s, tries = 3) {
  const url = httpOf(s.url) + '/status';
  const once = async (ms) => { const t = performance.now(); const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(ms) }); const j = await r.json(); return { ms: performance.now() - t, j }; };
  const ok = []; let fail = 0;
  for (let i = 0; i < tries + 2 && ok.length < tries; i++) {   // 最多試 5 次、成功 3 次就停；前兩次都失敗＝離線
    try { ok.push(await once(3000)); } catch { fail++; if (!ok.length && fail >= 2) break; }
  }
  if (!ok.length) return { online: false, ping: null, players: null, rooms: null };
  const best = ok.slice(ok.length > 1 ? 1 : 0).reduce((a, b) => (b.ms < a.ms ? b : a));   // 第一次含建立連線的時間，有其他次就不算它
  return { online: true, ping: Math.round(best.ms), players: best.j.players | 0, rooms: best.j.rooms | 0 };
}
export const pingLevel = (ms) => (ms == null ? 'off' : ms < 20 ? 'good' : ms <= 100 ? 'ok' : 'bad');   // 綠：20 毫秒內（台北實測約 5 ms）、橘：20～100、紅：超過 100（使用者 2026-12-24 改，以前 60；綠色是 2026-11-16 定的）

// ---------- 選伺服器頁面（12-23 起進遊戲不再問；清單有兩台以上時，從大廳「更多」按「換伺服器」打開） ----------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CSS = `
#server-select{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Noto Sans TC',sans-serif;color:#FFF4DF;background-color:#101723;
  background-image:repeating-linear-gradient(-55deg,rgba(255,255,255,.025) 0 2px,transparent 2px 18px),radial-gradient(circle at 18% 0%,rgba(30,148,137,.22) 0%,transparent 48%),radial-gradient(circle at 82% 8%,rgba(255,184,28,.16) 0%,transparent 45%),linear-gradient(160deg,#0B1B3A 0%,#12264D 48%,#071F2E 100%)}
.ss-box{width:min(620px,96vw);max-height:92vh;overflow:auto;background:rgba(11,27,58,.9);border:1px solid rgba(255,184,28,.4);border-radius:14px;box-shadow:0 18px 44px rgba(0,0,0,.6);backdrop-filter:blur(14px);padding:14px 18px}   /* 12-05 使用者：面板太大 → 縮小、拿掉英文小標和說明字 */
.ss-kicker{display:inline-block;margin:0;padding:2px 10px;border-radius:3px;background:#FFB81C;color:#101723;font:700 12px 'Anton','Noto Sans TC',sans-serif;letter-spacing:.18em}
.ss-box h2{margin:0 0 10px;font-size:19px;font-weight:900;color:#fff}.ss-note{margin:0 0 10px;color:#EADFC8;font-size:13px}
.ss-list{display:grid;gap:6px}
.ss-row{display:grid;grid-template-columns:1fr auto auto auto;align-items:center;gap:12px;padding:7px 12px;background:#07261E;border:1px solid rgba(255,255,255,.1);border-radius:10px;cursor:pointer;text-align:left;font:inherit;color:#FFF4DF;transition:border-color .15s,transform .15s}
.ss-row:hover{border-color:rgba(255,184,28,.45);transform:translateY(-1px)}.ss-row[aria-pressed=true]{background:linear-gradient(90deg,rgba(255,184,28,.25),rgba(255,184,28,.06));border-color:rgba(255,184,28,.8)}.ss-row:disabled{opacity:.45;cursor:default;transform:none}
.ss-name b{display:block;font-size:16px;font-weight:900;color:#fff}.ss-name small{color:#A9B6D1;font-size:11px}.ss-tag{display:inline-block;margin-left:8px;padding:0 9px;border-radius:999px;background:rgba(95,211,197,.15);border:1px solid rgba(95,211,197,.45);color:#5FD3C5;font-size:11px;font-weight:800;vertical-align:middle}
.ss-num{text-align:center;min-width:58px}.ss-num b{display:block;font:700 19px/1.1 'Anton','Noto Sans TC',sans-serif;color:#FFD36B}.ss-num small{color:#A9B6D1;font-size:10px}
.ss-ping.good b{color:#5FD3C5}.ss-ping.ok b{color:#FB923C}.ss-ping.bad b{color:#F87171}.ss-ping.off b{color:#6F7DA0;font-size:15px}
.ss-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px}
.ss-foot button{padding:7px 16px;border:1px solid rgba(255,255,255,.12);border-radius:10px;background:#061D17;color:#EADFC8;font:inherit;font-size:13px;font-weight:800;cursor:pointer}
.ss-foot .ss-go{border:0;background:linear-gradient(90deg,#FFB81C,#F29A00);color:#0B1B3A;font-size:15px;font-weight:900;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);padding:8px 24px;box-shadow:0 6px 16px rgba(0,0,0,.3)}.ss-foot button:disabled{opacity:.45;cursor:default}
.ss-refresh{color:#F2A65A;font-size:12px}
`;
// 回傳選好的伺服器（使用者按「進入」才結束）；allowCancel＝大廳裡打開的可以取消（回傳 null）
export async function openServerSelect({ allowCancel = false } = {}) {
  if (!document.getElementById('ss-css')) { const st = document.createElement('style'); st.id = 'ss-css'; st.textContent = CSS; document.head.append(st); }
  const list = await serverList();
  const el = document.createElement('div'); el.id = 'server-select'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ss-title');
  document.body.append(el);
  let chosen = pickServer(list, ''), info = new Map(), timer = 0, alive = true;
  const best = () => { const on = list.filter((s) => info.get(s.id)?.online); return on.sort((a, b) => info.get(a.id).ping - info.get(b.id).ping)[0] || null; };
  const draw = () => {
    const rec = best(), anyOn = list.some((s) => info.get(s.id)?.online);   // 全部量不到（例如伺服器還沒更新）時不鎖，照樣可以進入
    el.innerHTML = `<div class="ss-box"><h2 id="ss-title">選擇伺服器</h2>
      <div class="ss-list">${list.length ? list.map((s) => { const i = info.get(s.id), lv = pingLevel(i?.ping);
        return `<button type="button" class="ss-row" data-id="${esc(s.id)}" aria-pressed="${chosen && chosen.id === s.id}" ${i && !i.online ? 'disabled' : ''}>
          <span class="ss-name"><b>${esc(s.name)}${rec && rec.id === s.id && list.length > 1 ? '<span class="ss-tag">推薦</span>' : ''}</b><small>${esc(s.region || '')}</small></span>
          <span class="ss-num"><b>${i ? (i.online ? i.players : '—') : '…'}</b><small>目前人數</small></span>
          <span class="ss-num"><b>${i ? (i.online ? i.rooms : '—') : '…'}</b><small>房間</small></span>
          <span class="ss-num ss-ping ${lv}"><b>${i ? (i.online ? i.ping : '離線') : '…'}</b><small>${i && i.online ? 'ping（毫秒）' : i ? '連不上' : '量測中'}</small></span></button>`; }).join('') : '<p class="ss-note">找不到伺服器清單，請稍後再試。</p>'}</div>
      <div class="ss-foot"><span class="ss-refresh">${!anyOn && info.size ? '伺服器都連不上，自動重試中' : ''}</span><span>${allowCancel ? '<button type="button" data-act="cancel">取消</button> ' : ''}<button type="button" class="ss-go" data-act="go" ${chosen && info.get(chosen.id)?.online ? '' : 'disabled'}>進入${chosen ? `「${esc(chosen.name)}」` : ''}</button></span></div></div>`;
  };
  const refresh = async () => {
    await Promise.all(list.map(async (s) => { const r = await probeServer(s); if (alive) info.set(s.id, r); }));
    if (!alive) return;
    if (!savedServerId() && best()) chosen = chosen && info.get(chosen.id)?.online ? chosen : best();   // 第一次選：預設選 ping 最低的
    const keepFocus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.id || document.activeElement.dataset.act : null;
    draw();
    if (keepFocus) el.querySelector(`[data-id="${keepFocus}"],[data-act="${keepFocus}"]`)?.focus();
  };
  draw(); refresh(); timer = setInterval(() => { if (!document.hidden) refresh(); }, 5000);
  return new Promise((resolve) => {
    const done = (v) => { alive = false; clearInterval(timer); el.remove(); resolve(v); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.id) { chosen = list.find((s) => s.id === b.dataset.id) || chosen; draw(); el.querySelector('[data-act=go]')?.focus(); return; }
      if (b.dataset.act === 'cancel') return done(null);
      if (b.dataset.act === 'go' && chosen) { saveServer(chosen.id); done(chosen); }
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && allowCancel) done(null); });
    setTimeout(() => el.querySelector('[data-act=go]')?.focus(), 50);
  });
}

// 大廳右上角一小行「● 26 人在線 · 12 ms」（12-23 使用者「直接進主畫面就顯示人數然後ping這樣」；樣式在 css/lobby-hud.css、css/lobby-mobile.css）
//   人數＝「在線」按鈕同一個數字（#player-count），連線狀態＝大廳那條連線（#connection-dot）；ping 15 秒量一次，分頁在背景不量
// btn＝「更多」裡的換伺服器：只有一台就藏起來，兩台以上才出現（換了就重新進大廳）
const NET_MS = 15000;
export function mountServerBadge(btn) {
  const $ = (id) => document.getElementById(id), dot = $('connection-dot'), pc = $('player-count');
  let el = $('lobby-net'); if (el || !dot) return;
  el = document.createElement('div'); el.id = 'lobby-net'; el.innerHTML = '<i></i><span></span><b></b>'; ($('lobby-shell') || document.body).append(el);
  const text = el.querySelector('span'), num = el.querySelector('b'); let cur = null, ping = null, lost = false, at = -1e9, busy = false;
  const put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const draw = () => {
    const st = dot.dataset.state || 'connecting', n = +((pc?.textContent || '').match(/\d+/) || [0])[0];
    if (st === 'online') lost = false; else if (st === 'offline') lost = true;   // 斷過就一直寫「連線中斷」到連回來，不要跟「連線中」閃來閃去
    el.dataset.state = st === 'online' ? 'online' : lost ? 'offline' : 'connecting';
    put(text, st === 'online' ? (n ? n + ' 人在線' : '已連線') : lost ? '連線中斷，重試中' : '連線中…');
    num.hidden = st !== 'online' || !n; num.className = 'lv-' + pingLevel(ping); put(num, ping == null ? '…' : ping + ' ms');
  };
  const measure = async () => {
    if (busy || document.hidden) return; busy = true; at = performance.now();
    try {
      if (!cur) { const list = await serverList(); cur = pickServer(list); if (btn) { const many = list.length > 1; btn.hidden = !many; const box = btn.closest('.status'); if (box) box.hidden = !many; if (cur) btn.textContent = '伺服器：' + cur.name; } }
      if (cur) { const r = await probeServer(cur, ping == null ? 2 : 1); ping = r.online ? r.ping : null; }   // 第一次多量一下：第一下含建立連線的時間，不算
    } catch { ping = null; } finally { busy = false; draw(); }
  };
  if (btn) { btn.hidden = true; const box = btn.closest('.status'); if (box) box.hidden = true;
    btn.addEventListener('click', async () => { const s = await openServerSelect({ allowCancel: true }); if (s && s.id !== cur?.id) { location.hash = '#lobby'; location.reload(); } }); }
  new MutationObserver(draw).observe(dot, { attributes: true, attributeFilter: ['data-state'] });
  if (pc) new MutationObserver(draw).observe(pc, { childList: true, characterData: true, subtree: true });
  draw(); measure(); setInterval(measure, NET_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && performance.now() - at > NET_MS) measure(); });
}
