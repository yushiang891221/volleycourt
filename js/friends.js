import { configureNotifications, reconcileInvites, queueInvites, flushInvites } from './friend-notifications.js';
import './player-menu.js';
import { maskText } from './profanity.js';
const beatOn = () => { try { return sessionStorage.getItem('vb.beat') === '1'; } catch { return false; } };   // 12-16 合併心跳（js/online-time.js、supabase/050）可用：記號在這個分頁；不 import 那個檔，免得開著的舊分頁新舊程式對不上   // 12-11 私訊髒話打星號
// WEB-011 好友系統：加好友（暱稱）、接受／拒絕邀請、好友清單（大廳在線的會亮）、私訊、未讀數
// 資料在 Supabase（server/supabase/005_friends.sql）；沒登入或還沒建資料表時，按鈕會提示、不會壞掉
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function svc() {
  const { getAccountService, authMode } = await import('./auth.js');
  if (authMode() !== 'account') throw new Error('要登入才能使用好友');
  const s = await getAccountService(); if (!s || !(await s.signedIn())) throw new Error('要登入才能使用好友');
  return s;
}
const call = async (name, args) => (await svc()).rpc(name, args);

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
let cachedList = null, cachedAt = 0, listPending = null;
export async function friendList(force = false) {
  if (!force && cachedList && Date.now() - cachedAt < 60000) return cachedList;
  if (force && listPending) await listPending;
  if (!listPending) listPending = call('friend_list').then(list => {
    cachedList = list || []; cachedAt = Date.now(); reconcileInvites(cachedList); return cachedList;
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
addEventListener('vb-dm', (e) => {   // 被別人一直戳也最多 3 秒讀一次
  dmFrom = e.detail?.from || null; if (dmT) return;
  const run = () => { dmT = 0; dmAt = Date.now(); const d = document.getElementById('friends-panel'); if (d?.open && d._onDm) d._onDm(dmFrom); else refreshBadge(); };
  const w = 3000 - (Date.now() - dmAt); if (w > 0) dmT = setTimeout(run, w); else run();
});
async function showCounts(counts, list) {
  const badge = document.getElementById('friends-badge');
  if (badge) { badge.textContent = counts.total > 99 ? '99+' : String(counts.total); badge.hidden = !counts.total; }
  if (counts.incoming > lastIncoming && counts.incoming > 0) queueInvites(list || await friendList(true));
  lastIncoming = counts.incoming; try { sessionStorage.setItem('vb.c.incoming', String(lastIncoming)); } catch { /* 不能存就算了 */ }
}
addEventListener('vb-beat', (e) => { const c = e.detail?.b; if (badgeTimer && c && Number.isFinite(+c.total)) showCounts({ incoming: +c.incoming || 0, total: +c.total }).catch(() => {}); });
export function startBadge(playing = () => false) {
  configureNotifications(playing);
  if (badgeTimer) return;
  if (!beatOn()) refreshBadge(); else { try { const c = JSON.parse(sessionStorage.getItem('vb.c.badge') || 'null'); if (c && Number.isFinite(+c.total)) showCounts({ incoming: +c.incoming || 0, total: +c.total }).catch(() => {}); } catch { /* 沒存：等下一次心跳 */ } }   // 12-16 合併心跳：換頁先用上次心跳帶回的紅點
  badgeTimer = setInterval(() => { if (!document.hidden && !beatOn()) refreshBadge(); }, 120000);   // 12-07 省資料庫流量：60 → 120 秒（好友邀請紅點最多晚 2 分鐘；組隊邀請走大廳連線，不受影響）
  setInterval(flushInvites, 500);
  addEventListener('visibilitychange', () => { if (!document.hidden && !beatOn()) refreshBadge(); });
}



export async function openFriendsPanel(onlineNames = () => [], selectedName = null) {
  let d = document.getElementById('friends-panel');
  if (d?.open) { d._selectFriend?.(selectedName); return; }
  if (!d) {
    d = document.createElement('dialog'); d.id = 'friends-panel'; d.setAttribute('aria-labelledby', 'fr-title');
    d.innerHTML = `<form method="dialog"><header class="fr-top"><button class="fr-back" aria-label="關閉">←</button><h2 id="fr-title">好友</h2></header>
      <div class="fr-cols"><section class="fr-left"><div class="fr-add"><input data-add maxlength="12" placeholder="輸入暱稱加好友"><button type="button" data-op="add" class="orange">加好友</button></div><p class="fr-msg" role="status"></p><div class="fr-list"></div></section>
      <section class="fr-chat"><div class="fr-empty">選一個好友開始私訊</div></section></div></form>`;
    document.body.append(d);
  }
  const $q = (s) => d.querySelector(s), msg = (t) => { $q('.fr-msg').textContent = t || ''; };
  let list = [], sel = null, poll = 0, idle = 0;
  const drawList = () => {
    const online = new Set(onlineNames()), fr = list.filter((f) => f.state === 'friend').sort((a, b) => online.has(b.nickname) - online.has(a.nickname)), inc = list.filter((f) => f.state === 'incoming'), out = list.filter((f) => f.state === 'outgoing');
    const row = (f, extra) => `<div class="fr-row${sel && sel.id === f.id ? ' on' : ''}" data-id="${f.id}"><span class="fr-dot${online.has(f.nickname) ? ' online' : ''}"></span><b data-player="${esc(f.nickname)}" title="按右鍵查看更多">${esc(f.nickname)}</b>${f.state === 'friend' && f.aff != null ? `<small class="fr-aff" title="默契值 ${f.aff | 0}（一起打就會累積）">默契 Lv${affLevel(f.aff)}</small>` : ''}${f.unread ? `<span class="fr-unread">${f.unread}</span>` : ''}${extra || ''}</div>`;
    $q('.fr-list').innerHTML = (inc.length ? `<h4>好友邀請（${inc.length}）</h4>${inc.map((f) => row(f, `<button type="button" data-op="accept" class="orange">接受</button><button type="button" data-op="reject">拒絕</button>`)).join('')}` : '')
      + `<h4>好友（${fr.length}）・綠點＝在大廳</h4>${fr.length ? fr.map((f) => row(f)).join('') : '<p class="eq-note">還沒有好友：在大廳點玩家名字，或在上面輸入暱稱。</p>'}`
      + (out.length ? `<h4>等對方接受（${out.length}）</h4>${out.map((f) => row(f, '<button type="button" data-op="cancel">取消</button>')).join('')}` : '');
  };
  const load = async () => { try { list = await friendList(true); if (selectedName) { sel = list.find(f => f.nickname === selectedName && f.state === 'friend') || null; selectedName = null; } drawList(); refreshBadge(); } catch (x) { $q('.fr-list').innerHTML = `<p class="eq-note">${esc(x.message)}</p>`; } };
  // 12-16 打字會被打斷（使用者「打字會一段時間會跳掉」）：以前每 8 秒把整個聊天區連輸入框一起重畫，焦點、注音選字都會斷
  //   → 選好友時才畫一次框（標題＋訊息＋輸入框），之後只換訊息那一塊，內容沒變就不動；捲到上面看舊訊息時不拉回最下面
  let chatOf = null, chatMsgs = [], lastId = 0, drawn = false;
  const fetchMsgs = async (who) => {
    if (!noSince) try { return { add: await call('dm_since', { p_with: who.id, p_after: lastId }) || [] }; } catch (x) { if (!/還沒開通/.test(x.message)) throw x; noSince = true; }
    return { all: await call('dm_history', { p_with: who.id }) || [] };
  };
  const drawChat = async (force = false) => {   // 回傳有沒有新訊息
    if (!sel) { chatOf = null; $q('.fr-chat').innerHTML = '<div class="fr-empty">選一個好友開始私訊</div>'; return false; }
    const who = sel;
    if (chatOf !== who.id || !$q('.fr-chat .fr-send')) {
      chatOf = who.id; chatMsgs = []; lastId = 0; drawn = false;
      $q('.fr-chat').innerHTML = `<div class="fr-chat-h"><b>${esc(who.nickname)}</b><button type="button" data-op="remove">刪除好友</button></div><div class="fr-msgs"></div><div class="fr-send"><input maxlength="300" placeholder="輸入訊息（Enter 送出）"><button type="button" data-op="send" class="orange">送出</button></div>`;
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
  d._selectFriend = async nickname => { selectedName = nickname; await load(); await drawChat(); };
  d.onclick = async (e) => {
    const b = e.target.closest('button[data-op]'), r = e.target.closest('.fr-row');
    if (b) {
      const op = b.dataset.op, id = r && r.dataset.id;
      try {
        if (op === 'add') { const n = $q('[data-add]').value.trim(); if (!n) return; msg(await addFriend(n)); $q('[data-add]').value = ''; await load(); }
        if (op === 'accept') { await respondFriend({ id }, true); msg('已經成為好友'); await load(); }
        if (op === 'reject' || op === 'cancel') { await respondFriend({ id }, false); await load(); }
        if (op === 'remove' && sel && confirm(`確定要刪除好友「${sel.nickname}」嗎？`)) { await respondFriend(sel, false); sel = null; await load(); await drawChat(); }
        if (op === 'send') await send();
      } catch (x) { msg(x.message); }
      return;
    }
    if (r) { const f = list.find((x) => x.id === r.dataset.id); if (f && f.state === 'friend') { sel = f; idle = 0; drawList(); await drawChat(); } }
  };
  // 定時更新：有新訊息 8 秒，沒有就 16 → 30 秒（大廳連線在時台北會通知，最慢 60 秒）；分頁沒在看不讀；沒選好友時只偶爾更新名單
  const tick = async () => {
    clearTimeout(poll); poll = 0; if (!d.open) return;
    const slow = pushOn() ? 60 : 30;
    if (document.hidden) { poll = setTimeout(tick, slow * 1000); return; }
    if (sel) idle = (await drawChat()) ? 0 : idle + 1; else { await load(); idle = 9; }
    if (d.open && !poll) poll = setTimeout(tick, Math.min(slow, 8 * 2 ** Math.min(idle, 3)) * 1000);
  };
  const seen = () => { if (!document.hidden && d.open) { idle = 0; tick(); } };
  d._onDm = (from) => { if (sel && sel.id === from) { idle = 0; tick(); } else { load(); } };
  addEventListener('visibilitychange', seen);
  d.addEventListener('close', () => { clearTimeout(poll); poll = 0; removeEventListener('visibilitychange', seen); d._onDm = null; }, { once: true });
  msg(''); d.showModal(); await load(); await drawChat();
  if (d.open) poll = setTimeout(tick, 8000);
}
