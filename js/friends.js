import { configureNotifications, reconcileInvites, queueInvites, flushInvites } from './friend-notifications.js';
import './player-menu.js';
import { maskText } from './profanity.js';
import { tierOf } from './ranks.js';
const beatOn = () => { try { return sessionStorage.getItem('vb.beat') === '1'; } catch { return false; } };   // 12-16 合併心跳（js/online-time.js、supabase/050）可用：記號在這個分頁；不 import 那個檔，免得開著的舊分頁新舊程式對不上   // 12-11 私訊髒話打星號
// 12-28 剛進大廳：第一次心跳馬上會帶回同樣的東西，等它（最多 8 秒）；沒有心跳可用才自己查
const waitBeat = () => new Promise((ok) => { try { if (sessionStorage.getItem('vb.beat')) return ok(); } catch { return ok(); } const t = setTimeout(ok, 8000); addEventListener('vb-beat', () => { clearTimeout(t); ok(); }, { once: true }); });
// WEB-011 好友系統：加好友（暱稱）、接受／拒絕邀請、好友清單（大廳在線的會亮）、私訊、未讀數
// 資料在 Supabase（server/supabase/005_friends.sql）；沒登入或還沒建資料表時，按鈕會提示、不會壞掉
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function svc() {
  const { getAccountService, authMode } = await import('./auth.js');
  if (authMode() !== 'account') throw new Error('要登入才能使用好友');
  const s = await getAccountService(); if (!s || !(await s.signedIn())) throw new Error('要登入才能使用好友');
  return s;
}
const call = async (name, args) => (globalThis.__vbFriendApi ? globalThis.__vbFriendApi(name, args) : (await svc()).rpc(name, args));   /* __vbFriendApi：開發預覽用的假資料（跟 __vbTeamApi 一樣） */

// 從清單上加好友（大廳在線玩家、比賽中的玩家）
export async function addFriend(nickname) {
  const r = await call('friend_request', { p_nickname: String(nickname || '').trim() });
  await friendList(true);
  await refreshBadge();
  return { sent: `已送出好友邀請給「${nickname}」`, pending: `已經邀請過「${nickname}」了，等對方接受`, already: `「${nickname}」已經是你的好友`, accepted: `你和「${nickname}」成為好友了！` }[r] || '已送出好友邀請';
}

// 12-16 好友默契值（supabase/052）：成績面板只要好友暱稱＋默契值（不帶外觀）；還沒貼 052 的話退回整份好友名單
export async function friendNames() {
  try { return (await call('friend_names')) || []; } catch (x) { if (/要登入/.test(x.message)) throw x; return (await friendList()).filter((f) => f.state === 'friend').map((f) => ({ n: f.nickname, aff: f.aff | 0 })); }
}
const AFF_T = [10, 30, 60, 100, 150, 210, 280, 360, 450];
export const affLevel = (v) => 1 + AFF_T.filter((t) => (v | 0) >= t).length;   // Lv1～Lv10

// 大廳底下「好友」按鈕的未讀／邀請數字
// 12-16 省 Supabase 流量（使用者「回大廳不重讀」）：好友名單存在這個分頁 10 分鐘（換頁不重讀；在線狀態是大廳連線給的，不在這份）。
//   加好友、接受、打開好友頁、有新邀請都會傳 force 重讀
let cachedList = null, cachedAt = 0, listPending = null, cachedOwner = null;
try { const c = JSON.parse(sessionStorage.getItem('vb.c.friends') || 'null'); if (c && Array.isArray(c.v) && c.u) { cachedList = c.v; cachedAt = c.at; cachedOwner = c.u; } } catch { /* 沒存：照讀 */ }
const ownerNow = async () => { if (globalThis.__vbFriendApi) return 'dev'; try { return (await (await svc()).signedIn()) || null; } catch { return null; } };
export async function friendList(force = false) {
  if (!force && cachedList && Date.now() - cachedAt < 600000 && cachedOwner && cachedOwner === await ownerNow()) return cachedList;   // 換帳號：不用上一個人的
  if (force && listPending) await listPending;
  if (!listPending) listPending = Promise.all([call('friend_list'), ownerNow()]).then(([list, owner]) => {
    cachedList = list || []; cachedAt = Date.now(); cachedOwner = owner; reconcileInvites(cachedList);
    try { sessionStorage.setItem('vb.c.friends', JSON.stringify({ u: owner, at: cachedAt, v: cachedList })); } catch { /* 存不下就算了 */ }
    return cachedList;
  }).finally(() => { listPending = null; });
  return listPending;
}
export async function respondFriend(friend, accept) {
  await call('friend_respond', { p_user: friend.id, p_accept: accept });
  await friendList(true); await refreshBadge();
}
let badgeTimer = 0, badgePending = null, detailedBadge = true;
// 12-16 省 Supabase 流量：上次看到幾個好友邀請記在這個分頁（以前每次換頁都當成新的，有邀請就整份好友名單重讀一次）
let lastIncoming = (() => { try { const v = sessionStorage.getItem('vb.c.incoming'); return v == null ? -1 : +v; } catch { return -1; } })();
export function refreshBadge() {
  if (badgePending) return badgePending;
  badgePending = (async () => {
    const badge = document.getElementById('friends-badge');
    try {
      let counts, list;
      if (detailedBadge) {
        try { counts = await call('friend_badge', { p_details: true }); }
        catch (error) { if (/還沒開通/.test(error.message)) detailedBadge = false; else throw error; }
      }
      if (!counts) {
        list = await friendList(true);
        counts = { incoming: list.filter(f => f.state === 'incoming').length, total: list.reduce((n, f) => n + (f.unread | 0) + Number(f.state === 'incoming'), 0) };
      }
      await showCounts(counts, list);
    } catch { if (badge) badge.hidden = true; }
  })().finally(() => { badgePending = null; });
  return badgePending;
}
// 12-16 省流量（使用者「大量玩家互相聊天會不會導致超大用量」）：
//   ① 只讀新的：dm_since（supabase/047）只回上次之後的訊息，平常是 []；還沒貼 047 時退回 dm_history
//   ② 沒在看不讀：切到別的分頁就停；沒新訊息時 8 → 16 → 30 秒，大廳連線在時最慢 60 秒
//   ③ 有新訊息才通知：傳完送 dm-ping 給台北，對方大廳連線收到 dm-new 馬上讀（js/lobby.js 轉成 vb-dm 事件）
let noSince = false, dmAt = 0, dmT = 0, dmFrom = null;
const pushOn = () => !!(window.VBPartyBridge?.online && window.VBPartyBridge.dm);   // 台北是新版（連上時說 dm:1）才有通知
// 12-19 玩家建議「好友傳訊息都不會收到通知」：以前只有好友鍵上的小紅點 → 收到台北的「有新訊息」就在角落跳小卡＋提示音（不多讀資料庫）；
//   比賽中不打擾，打完比賽（回到不是比賽的畫面）再看一次未讀，有就跳「比賽中有 N 則未讀私訊」
const dmSettings = () => globalThis.VBSettings?.values || {};
function dmBeep() {
  const v = dmSettings(); if (v.mute) return; const vol = ((v.sfx ?? 100) / 100) * ((v.volume ?? 100) / 100); if (vol <= 0) return;
  try {
    const A = dmBeep.ctx || (dmBeep.ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)()), t = A.currentTime;
    for (const [f, at] of [[880, 0], [1320, 0.11]]) {
      const o = A.createOscillator(), g = A.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(0.16 * vol, t + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.22);
      o.connect(g).connect(A.destination); o.start(t + at); o.stop(t + at + 0.25);
    }
  } catch { /* 沒有聲音也沒關係 */ }
}
const dmCards = new Map();
function dmNotice(key, title, name) {
  let stack = document.getElementById('friend-notices');
  if (!stack) { stack = document.createElement('aside'); stack.id = 'friend-notices'; stack.setAttribute('aria-live', 'polite'); document.body.append(stack); }
  stack.hidden = false;
  let card = dmCards.get(key);
  if (!card) {
    card = document.createElement('section'); card.className = 'friend-notice fr-dm-note';
    card.innerHTML = '<b></b><div><button type="button" data-go>看訊息</button><button type="button" data-x aria-label="關閉">✕</button></div>';
    const close = () => { clearTimeout(card._t); card.remove(); dmCards.delete(key); };
    card.querySelector('[data-x]').onclick = close;
    card.querySelector('[data-go]').onclick = () => { close(); if (globalThis.VBOpenFriends) globalThis.VBOpenFriends(name); else openFriendsPanel(() => [], name); };
    stack.append(card); dmCards.set(key, card);
  }
  card.querySelector('b').textContent = title;
  clearTimeout(card._t); const hide = () => { if (document.hidden) { card._t = setTimeout(hide, 3000); return; } card.remove(); dmCards.delete(key); }; card._t = setTimeout(hide, 9000);   // 切去別的分頁時不收，回來看得到
  dmBeep();
}
let dmPlaying = () => false;
async function dmArrived(from) {
  const d = document.getElementById('friends-panel');
  if (d?.open || dmPlaying() || !from) return;   // 好友頁開著＝那邊會更新；比賽中不打擾
  let f = (cachedList || []).find((x) => x.id === from);
  if (!f) { try { f = (await friendList()).find((x) => x.id === from); } catch { /* 名單讀不到：不寫名字 */ } }
  dmNotice('dm:' + from, `${f?.nickname || '好友'} 傳訊息給你`, f?.nickname || null);
}
addEventListener('vb-dm', (e) => {   // 被別人一直戳也最多 3 秒讀一次
  dmArrived(e.detail?.from || null);
  dmFrom = e.detail?.from || null; if (dmT) return;
  const run = () => { dmT = 0; dmAt = Date.now(); const d = document.getElementById('friends-panel'); if (d?.open && d._onDm) d._onDm(dmFrom); else refreshBadge(); };
  const w = 3000 - (Date.now() - dmAt); if (w > 0) dmT = setTimeout(run, w); else run();
});
let lastCounts = null, lastCountsAt = 0;
async function showCounts(counts, list) {
  lastCounts = counts; lastCountsAt = Date.now();
  const badge = document.getElementById('friends-badge');
  if (badge) { badge.textContent = counts.total > 99 ? '99+' : String(counts.total); badge.hidden = !counts.total; }
  if (counts.incoming > lastIncoming && counts.incoming > 0) queueInvites(list || await friendList(true));
  lastIncoming = counts.incoming; try { sessionStorage.setItem('vb.c.incoming', String(lastIncoming)); } catch { /* 不能存就算了 */ }
}
addEventListener('vb-beat', (e) => { const c = e.detail?.b; if (badgeTimer && c && Number.isFinite(+c.total)) showCounts({ incoming: +c.incoming || 0, total: +c.total }).catch(() => {}); });
export function startBadge(playing = () => false) {
  configureNotifications(playing); dmPlaying = playing;
  let was = false;   // 12-19 打完比賽：有未讀私訊就提醒（一場最多讀一次；心跳剛帶過數字就不讀）
  setInterval(async () => {
    const now = !!playing(); if (now) { was = true; return; } if (!was) return; was = false;
    if (!(beatOn() && Date.now() - lastCountsAt < 190000))   /* 12-22 心跳最慢每 3 分鐘（073） */ { try { await refreshBadge(); } catch { return; } }
    const unread = Math.max(0, (+lastCounts?.total || 0) - (+lastCounts?.incoming || 0));
    if (unread > 0) dmNotice('dm:match', `比賽中有 ${unread} 則未讀私訊`, null);
  }, 2000);
  if (badgeTimer) return;
  if (!beatOn()) waitBeat().then(() => { if (!beatOn()) refreshBadge(); }); else { try { const c = JSON.parse(sessionStorage.getItem('vb.c.badge') || 'null'); if (c && Number.isFinite(+c.total)) showCounts({ incoming: +c.incoming || 0, total: +c.total }).catch(() => {}); } catch { /* 沒存：等下一次心跳 */ } }   // 12-16 合併心跳：換頁先用上次心跳帶回的紅點
  badgeTimer = setInterval(() => { if (!document.hidden && !beatOn()) refreshBadge(); }, 120000);   // 12-07 省資料庫流量：60 → 120 秒（好友邀請紅點最多晚 2 分鐘；組隊邀請走大廳連線，不受影響）
  setInterval(flushInvites, 500);
  addEventListener('visibilitychange', () => { if (!document.hidden && !beatOn()) refreshBadge(); });
}



// 12-16 使用者「好友的介面也要重做」→「照草圖做」：
//   左邊：加好友、好友／邀請兩個分頁、在線（在大廳／比賽中／配對中…）和離線分組、默契等級
//   右邊：選到的好友卡片（等級、段位、球隊、邀請組隊、默契進度、一起打幾場、同隊勝率、最近一起打），按「私訊」換成聊天
//   卡片資料走 supabase/054 friend_detail；還沒貼的話只顯示默契值
const STATUS = { '大廳中': '在大廳', '比賽中': '比賽中', '匹配中': '配對中', '練習中': '練習中', '房間中': '在房間' };
const SVG = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const IC = { invite: SVG('<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a7 7 0 0 1 12-4.9M19 14v6M16 17h6"/>'), chat: SVG('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.1A8 8 0 1 1 21 12z"/>'), back: SVG('<path d="M15 18l-6-6 6-6"/>'), card: SVG('<rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="9" cy="11" r="2.2"/><path d="M5.5 16c.6-1.8 2-2.5 3.5-2.5s2.9.7 3.5 2.5M15 10h3.5M15 14h3.5"/>'), more: SVG('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>') };
const affNext = (v) => { const lv = affLevel(v), lo = lv === 1 ? 0 : AFF_T[lv - 2], hi = AFF_T[lv - 1]; return { lv, pct: hi ? Math.round(((v | 0) - lo) / (hi - lo) * 100) : 100, left: hi ? hi - (v | 0) : 0 }; };
let detailOff = false; const detailCache = new Map();
async function friendDetail(id, force) {
  const c = detailCache.get(id); if (!force && c && Date.now() - c.at < 60000) return c.d;
  if (detailOff) return null;
  try { const d = await call('friend_detail', { p_friend: id }); detailCache.set(id, { at: Date.now(), d }); return d; }
  catch (x) { if (/還沒開通|PGRST202|friend_detail/.test(x.message)) { detailOff = true; return null; } throw x; }
}
let faceQueue = Promise.resolve();
function faces(box) {
  const imgs = [...box.querySelectorAll('img.fr-face[data-look]')].filter((i) => i.dataset.look && !i.src).slice(0, 30);
  faceQueue = faceQueue.then(async () => {
    const { preview } = await import('./character-panel.js');
    for (const img of imgs) { if (!img.isConnected || img.src) continue; try { preview(img, img.dataset.look, { w: 128, h: 128, head: true, jersey: 'orange' }); } catch { /* 留首字 */ } await new Promise((r) => setTimeout(r, 0)); }
  }).catch(() => {});
}
const face = (name, look, cls = '') => `<span class="fr-av${cls}" data-i="${esc([...String(name || '球')][0])}"><img class="fr-face" alt="" data-look="${esc(typeof look === 'string' ? look : '')}"></span>`;

export async function openFriendsPanel(onlineNames = () => [], selectedName = null) {
  let d = document.getElementById('friends-panel');
  if (d?.open) { d._selectFriend?.(selectedName); return; }
  if (!d) {
    d = document.createElement('dialog'); d.id = 'friends-panel'; d.className = 'po-fr'; d.setAttribute('aria-labelledby', 'fr-title');   // 12-19 海報風（跟設定、個人檔案同一套）：從左邊滑出、大標題
    d.innerHTML = `<form method="dialog"><header class="fr-top"><div class="fr-ttl"><small>FRIENDS</small><h2 id="fr-title">好友</h2></div><button class="fr-back" aria-label="關閉">✕</button></header>
      <div class="fr-cols"><section class="fr-left"><div class="fr-add"><input data-add maxlength="12" placeholder="輸入暱稱加好友"><button type="button" data-op="add" class="orange">加好友</button></div><p class="fr-msg" role="status"></p>
      <nav class="fr-tabs"><button type="button" data-tab="friends">好友</button><button type="button" data-tab="req">邀請</button></nav><div class="fr-list"></div></section>
      <section class="fr-chat"><div class="fr-empty">選一個好友</div></section></div></form>`;
    document.body.append(d);
  }
  const $q = (s) => d.querySelector(s), msg = (t) => { $q('.fr-msg').textContent = t || ''; };
  let list = [], sel = null, poll = 0, idle = 0, tab = 'friends', view = 'card';
  const statusOf = (name) => {
    const p = (window.VBPartyBridge?.players || []).find((x) => x.name === name);
    if (p) return STATUS[p.status] || '在線';
    return onlineNames().includes(name) ? '在線' : '';
  };
  const drawList = () => {
    const fr = list.filter((f) => f.state === 'friend'), inc = list.filter((f) => f.state === 'incoming'), out = list.filter((f) => f.state === 'outgoing');
    if (!inc.length && !out.length) tab = 'friends';
    d.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    $q('[data-tab=req]').innerHTML = `邀請${inc.length ? `<b class="fr-count">${inc.length}</b>` : ''}`;
    const row = (f, extra = '') => {
      const st = f.state === 'friend' ? statusOf(f.nickname) : '';
      return `<div class="fr-row${sel && sel.id === f.id ? ' on' : ''}${st ? ' live' : ''}" data-id="${f.id}">${face(f.nickname, f.appearance)}<span class="fr-dot${st ? ' online' : ''}${st && st !== '在大廳' ? ' busy' : ''}"></span>
        <span class="fr-who"><b data-player="${esc(f.nickname)}" title="按右鍵查看更多">${esc(f.nickname)}</b><small>${f.state === 'friend' ? esc(st || '離線') : f.state === 'incoming' ? '想加你' : '等回覆'}</small></span>
        ${f.state === 'friend' && f.aff != null ? `<small class="fr-aff" title="默契值 ${f.aff | 0}">默契 Lv${affLevel(f.aff)}</small>` : ''}${f.unread ? `<span class="fr-unread">${f.unread}</span>` : ''}${extra}</div>`;
    };
    if (tab === 'req') {
      $q('.fr-list').innerHTML = (inc.length ? `<h4>收到的邀請</h4>${inc.map((f) => row(f, '<button type="button" data-op="accept" class="orange">接受</button><button type="button" data-op="reject">拒絕</button>')).join('')}` : '')
        + (out.length ? `<h4>等對方接受</h4>${out.map((f) => row(f, '<button type="button" data-op="cancel">取消</button>')).join('')}` : '') || '<p class="eq-note">沒有邀請</p>';
    } else {
      const on = fr.filter((f) => statusOf(f.nickname)), off = fr.filter((f) => !statusOf(f.nickname));
      $q('.fr-list').innerHTML = fr.length ? (on.length ? `<h4>在線 ${on.length}</h4>${on.map((f) => row(f)).join('')}` : '') + (off.length ? `<h4>離線 ${off.length}</h4>${off.map((f) => row(f)).join('')}` : '')
        : '<p class="eq-note">還沒有好友：在大廳點玩家名字，或在上面輸入暱稱。</p>';
    }
    faces($q('.fr-list'));
  };
  const load = async () => { try { list = await friendList(true); if (selectedName) { sel = list.find(f => f.nickname === selectedName && f.state === 'friend') || null; selectedName = null; if (sel) view = 'card'; } else if (sel) sel = list.find((f) => f.id === sel.id && f.state === 'friend') || null; drawList(); syncCard(); refreshBadge(); } catch (x) { $q('.fr-list').innerHTML = `<p class="eq-note">${esc(x.message)}</p>`; } };
  // 好友卡片
  const drawCard = async (force = false) => {
    const who = sel; chatOf = null;
    if (!who) { $q('.fr-chat').innerHTML = `<div class="fr-empty">${list.some((f) => f.state === 'friend') ? '選一個好友' : '加了好友，這裡會顯示你們一起打球的紀錄'}</div>`; return; }
    const st = statusOf(who.nickname), a = affNext(who.aff);
    if (force || !$q(`.fr-card[data-id="${who.id}"]`)) {
      $q('.fr-chat').innerHTML = `<div class="fr-card" data-id="${who.id}">
        <div class="fr-card-h">${face(who.nickname, who.appearance, ' big')}<div class="fr-card-who"><b>${esc(who.nickname)}</b><small class="fr-meta${st ? '' : ' off'}"><em>${esc(st || '離線')}</em><span></span></small></div>
          <button type="button" class="fr-icon" data-op="menu" aria-label="更多">${IC.more}</button><div class="fr-menu" hidden><button type="button" data-op="remove">刪除好友</button></div></div>
        <div class="fr-acts"><button type="button" data-op="invite" class="orange"${st === '在大廳' ? '' : ' disabled'}>${IC.invite}邀請組隊</button><button type="button" data-op="chat">${IC.chat}私訊${who.unread ? `<b class="fr-count">${who.unread}</b>` : ''}</button><button type="button" data-op="profile">${IC.card}個人檔案</button></div>
        <div class="fr-affbox"><div class="fr-affh"><b>默契 Lv${a.lv}</b><small>${a.left ? `再 ${a.left} 升級` : '最高等級'}</small></div><i class="fr-bar"><i style="width:${a.pct}%"></i></i><small class="fr-tip">一起打就會累積，同隊加更多</small></div>
        <div class="fr-stats"></div></div>`;
      faces($q('.fr-chat'));
    }
    let det; try { det = await friendDetail(who.id, force); } catch (x) { msg(x.message); return; }
    if (sel?.id !== who.id || view !== 'card' || !det) return;
    const box = $q('.fr-card .fr-stats'); if (!box) return;
    const meta = [`Lv${det.level | 0}`, det.r2 != null ? `2 對 2 ${esc(tierOf(det.r2))}` : '', det.team ? esc(det.team) : ''].filter(Boolean).join('　');
    $q('.fr-card .fr-meta span').innerHTML = meta;
    const rate = det.same ? Math.round(det.sameWins / det.same * 100) + '%' : '—';
    const day = (t) => new Date(t).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
    box.innerHTML = `<div class="fr-nums"><div><b>${det.games | 0}</b><small>一起打</small></div><div><b>${rate}</b><small>同隊勝率</small></div><div><b>${det.mode ? `${det.mode} 對 ${det.mode}` : '—'}</b><small>最常玩</small></div><div class="fr-last"><b>${det.recent?.length ? det.recent.slice(0, 5).map((g) => `<i class="${g.won ? 'w' : 'l'}">${g.won ? '勝' : '敗'}</i>`).join('') : '—'}</b><small>最近</small></div></div>
      ${det.recent?.length ? `<h4>最近一起打</h4><ul class="fr-recent">${det.recent.map((g) => `<li class="${g.won ? 'w' : 'l'}"><b>${g.won ? '勝' : '敗'}</b><span>${g.same ? '同隊' : '對手'}${g.n ? `・${g.n} 對 ${g.n}` : ''}</span><em>${Array.isArray(g.sc) ? `${g.sc[0]}：${g.sc[1]}` : ''}</em><small>${day(g.at)}</small></li>`).join('')}</ul>` : '<p class="eq-note">還沒一起打過</p>'}`;
  };
  // 名單重讀後：右邊的狀態、能不能邀請跟著換（12-25 使用者的圖：左邊寫比賽中、右邊還寫在房間）
  const syncCard = () => {
    const c = $q('.fr-card'); if (!c || !sel || c.dataset.id !== String(sel.id)) return; const st = statusOf(sel.nickname), m = c.querySelector('.fr-meta'), t = st || '離線';
    c.querySelector('[data-op=invite]').disabled = st !== '在大廳'; m.classList.toggle('off', !st); const e = m.querySelector('em'); if (e.textContent !== t) e.textContent = t;
  };
  const openProfile = async () => (await import('./public-profile.js')).openPublicProfile(sel.nickname);   // 12-25 使用者「還不能從這裡去看他的個人檔案」；關掉會回到好友頁
  const drawRight = (force) => (view === 'chat' ? drawChat(force) : drawCard(force));
  // 12-16 打字會被打斷（使用者「打字會一段時間會跳掉」）：以前每 8 秒把整個聊天區連輸入框一起重畫，焦點、注音選字都會斷
  //   → 選好友時才畫一次框（標題＋訊息＋輸入框），之後只換訊息那一塊，內容沒變就不動；捲到上面看舊訊息時不拉回最下面
  let chatOf = null, chatMsgs = [], lastId = 0, drawn = false;
  const fetchMsgs = async (who) => {
    if (!noSince) try { return { add: await call('dm_since', { p_with: who.id, p_after: lastId }) || [] }; } catch (x) { if (!/還沒開通/.test(x.message)) throw x; noSince = true; }
    return { all: await call('dm_history', { p_with: who.id }) || [] };
  };
  const drawChat = async (force = false) => {   // 回傳有沒有新訊息
    if (!sel) { chatOf = null; view = 'card'; await drawCard(); return false; }
    const who = sel;
    if (chatOf !== who.id || !$q('.fr-chat .fr-send')) {
      chatOf = who.id; chatMsgs = []; lastId = 0; drawn = false;
      $q('.fr-chat').innerHTML = `<div class="fr-chat-h"><button type="button" class="fr-icon" data-op="card" aria-label="回好友資料">${IC.back}</button><b>${esc(who.nickname)}</b></div><div class="fr-msgs"></div><div class="fr-send"><input maxlength="300" placeholder="輸入訊息（Enter 送出）"><button type="button" data-op="send" class="orange">送出</button></div>`;
      $q('.fr-chat input').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } };
    }
    let got; try { got = await fetchMsgs(who); } catch (x) { msg(x.message); return false; }
    if (sel !== who || chatOf !== who.id) return false;   // 讀的時候換了別的好友
    let fresh;
    if (got.all) { fresh = JSON.stringify(got.all) !== JSON.stringify(chatMsgs); chatMsgs = got.all; }
    else { const add = got.add.filter((m) => m.id > lastId); fresh = add.length > 0; if (fresh) { chatMsgs = chatMsgs.concat(add).slice(-200); lastId = add[add.length - 1].id; } }
    if (!fresh && !force && drawn) return false;
    drawn = true;
    const box = $q('.fr-msgs'), atEnd = !box.innerHTML || box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = `${chatMsgs.map((m) => `<div class="fr-m${m.mine ? ' mine' : ''}"><span>${esc(maskText(m.body))}</span><small>${new Date(m.at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small></div>`).join('') || '<p class="eq-note">還沒有訊息，打個招呼吧！</p>'}`;
    if (atEnd || force) box.scrollTop = box.scrollHeight;
    const f = list.find((x) => x.id === who.id); if (f && f.unread) { f.unread = 0; drawList(); refreshBadge(); }
    return fresh;
  };
  const send = async () => { const inp = $q('.fr-chat input'), t = inp.value.trim(), who = sel; if (!t || !who) return; try { await call('dm_send', { p_to: who.id, p_body: t }); inp.value = ''; msg(''); if (pushOn()) window.VBPartyBridge.send({ k: 'dm-ping', to: who.id }); idle = 0; await drawChat(true); } catch (x) { msg(x.message); } };
  $q('[data-add]').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $q('[data-op=add]').click(); } };
  d._selectFriend = async nickname => { selectedName = nickname; tab = 'friends'; await load(); await drawRight(true); };
  d.onclick = async (e) => {
    const b = e.target.closest('button[data-op]'), r = e.target.closest('.fr-row'), t = e.target.closest('button[data-tab]');
    if (!e.target.closest('.fr-menu, [data-op=menu]')) d.querySelectorAll('.fr-menu').forEach((m) => { m.hidden = true; });
    if (t) { tab = t.dataset.tab; drawList(); return; }
    if (b) {
      const op = b.dataset.op, id = r && r.dataset.id;
      try {
        if (op === 'add') { const n = $q('[data-add]').value.trim(); if (!n) return; if (d.classList.contains('k-online')) $q('[data-tab=friends]').click();   /* 新大廳的輸入框在標題列：在「在線」那頁也能加，結果寫在好友頁 */ msg(await addFriend(n)); $q('[data-add]').value = ''; await load(); }
        if (op === 'accept') { await respondFriend({ id }, true); msg('已經成為好友'); await load(); }
        if (op === 'reject' || op === 'cancel') { await respondFriend({ id }, false); await load(); }
        if (op === 'menu') { const m = $q('.fr-menu'); if (m) m.hidden = !m.hidden; }
        if (op === 'remove' && sel && confirm(`確定要刪除好友「${sel.nickname}」嗎？`)) { await respondFriend(sel, false); sel = null; await load(); await drawCard(true); }
        if (op === 'invite' && sel) { window.PlayOneLobby?.openInvite?.(sel.nickname); msg(`已邀請「${sel.nickname}」`); }
        if (op === 'chat' && sel) { view = 'chat'; idle = 0; await drawChat(true); }
        if (op === 'card' && sel) { view = 'card'; await drawCard(true); }
        if (op === 'profile' && sel) await openProfile();
        if (op === 'send') await send();
      } catch (x) { msg(x.message); }
      return;
    }
    if (sel && e.target.closest('.fr-av.big, .fr-card-who')) { try { await openProfile(); } catch (x) { msg(x.message); } return; }   // 點大頭照、名字也可以
    if (r) { const f = list.find((x) => x.id === r.dataset.id); if (f && f.state === 'friend') { sel = f; idle = 0; view = 'card'; drawList(); d.classList.add('fr-picked'); await drawCard(true); } }
  };
  // 定時更新：私訊打開時有新訊息 8 秒，沒有就 16 → 30 秒（大廳連線在時台北會通知，最慢 60 秒）；分頁沒在看不讀；其他時候只偶爾更新名單
  const tick = async () => {
    clearTimeout(poll); poll = 0; if (!d.open) return;
    const slow = pushOn() ? 60 : 30;
    if (document.hidden) { poll = setTimeout(tick, slow * 1000); return; }
    if (sel && view === 'chat') idle = (await drawChat()) ? 0 : idle + 1; else { await load(); idle = 9; }
    if (d.open && !poll) poll = setTimeout(tick, Math.min(slow, 8 * 2 ** Math.min(idle, 3)) * 1000);
  };
  const seen = () => { if (!document.hidden && d.open) { idle = 0; tick(); } };
  d._onDm = (from) => { if (sel && sel.id === from && view === 'chat') { idle = 0; tick(); } else { load(); } };
  addEventListener('visibilitychange', seen);
  d.addEventListener('close', () => { clearTimeout(poll); poll = 0; removeEventListener('visibilitychange', seen); d._onDm = null; d.classList.remove('fr-picked'); }, { once: true });
  msg(''); d.showModal(); await load();
  if (!sel) sel = list.find((f) => f.state === 'friend' && statusOf(f.nickname)) || list.find((f) => f.state === 'friend') || null;
  if (sel) drawList();
  await drawRight(true);
  if (d.open) poll = setTimeout(tick, 8000);
}
