import { authMode, getAccountService } from './auth.js';
import { claimWelcomeMail, loadProgress } from './progress.js';
import { uiIcon } from './ui-icons.js';
import { emoIcon } from './emote-icons.js';
import { THREADS_URL, FOLLOW_SPRAY, goFollow, followBack, onFollowBack, followClaimed, claimFollowSpray } from './follow-gift.js';
import { INVITE_SPRAY, inviteInfo } from './invite.js';

const REWARDS = [
  ['gouxiong', '狗熊哆嗦毛'],
  ['yaotou', '搖頭晃腦'],
  ['shanshen', '閃身步'],
  ['langzi', '浪子踢球'],
];
const READ_KEY = 'vb.system-mail.read.v1.';
const MAIL_IDS = ['invite-mybad', 'follow-qmark', 'maintenance-2026-12-03', 'welcome'];   // 12-16 加「送你一個噴漆」（js/follow-gift.js）
let readOwner = null, readIds = new Set(), welcomeReadChecked = new Set(), storageBound = false;
let dialog;

function dateLabel(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

function ensureDialog() {
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.id = 'system-mail';
  dialog.setAttribute('aria-labelledby', 'system-mail-title');
  dialog.innerHTML = `<header class="sm-top"><span aria-hidden="true">${uiIcon('mail')}</span><h2 id="system-mail-title">系統郵件</h2><button type="button" class="sm-close" aria-label="關閉">×</button></header>
    <div class="sm-tabs" role="tablist" aria-label="郵件分類"><button type="button" role="tab" aria-selected="true">系統郵件</button></div>
    <div class="sm-layout"><nav class="sm-list" aria-label="郵件列表">
      <button type="button" class="sm-row" data-mail="invite-mybad"><span class="sm-envelope" aria-hidden="true">${uiIcon('mail')}</span><span><b>邀請好友送噴漆</b><small>PLAY ONE</small></span><span class="sm-unread-tag" data-unread-for="invite-mybad" hidden>未讀</span><span class="sm-read-tag" data-read-for="invite-mybad" hidden>已讀</span><time>12/17</time></button>
      <button type="button" class="sm-row" data-mail="follow-qmark"><span class="sm-envelope" aria-hidden="true">${uiIcon('mega')}</span><span><b>社群帳號上線啦！</b><small>PLAY ONE</small></span><span class="sm-unread-tag" data-unread-for="follow-qmark" hidden>未讀</span><span class="sm-read-tag" data-read-for="follow-qmark" hidden>已讀</span><time>12/16</time></button>
      <button type="button" class="sm-row" data-mail="maintenance-2026-12-03" aria-current="true"><span class="sm-envelope" aria-hidden="true">${uiIcon('mega')}</span><span><b>伺服器維護公告</b><small>系統通知</small></span><span class="sm-unread-tag" data-unread-for="maintenance-2026-12-03" hidden>未讀</span><span class="sm-read-tag" data-read-for="maintenance-2026-12-03" hidden>已讀</span><time>12/03</time></button>
      <button type="button" class="sm-row" data-mail="welcome"><span class="sm-envelope" aria-hidden="true">${uiIcon('mail')}</span><span><b>歡迎加入 Play One</b><small>系統郵件</small></span><span class="sm-unread-tag" data-unread-for="welcome" hidden>未讀</span><span class="sm-read-tag" data-read-for="welcome" hidden>已讀</span><time>今天</time></button>
    </nav>
      <article class="sm-detail" data-mail-detail="maintenance-2026-12-03"><p class="sm-kicker">PLAY ONE · 系統通知</p><h3>伺服器維護公告</h3><p>近期遊玩人數增加，為提升服務穩定度與遊戲體驗，遊戲將於今天（12/3）19:00 起暫停服務並進行部分功能維護與伺服器效能提升。維護期間將無法登入或遊玩，恢復時間另行公告。造成大家不便，真的很抱歉。</p></article>
      <article class="sm-detail" data-mail-detail="welcome" hidden><p class="sm-kicker">PLAY ONE · SYSTEM</p><h3>歡迎加入 Play One！</h3><p>感謝你註冊並加入球館，送你四個炫技。</p>
        <ul class="sm-rewards">${REWARDS.map(([key, name]) => `<li><span>${emoIcon(key)}</span>${name}</li>`).join('')}</ul>
        <p class="sm-status" role="status" aria-live="polite"></p><div class="sm-actions"><button type="button" class="sm-claim">領取炫技</button></div></article>
      <article class="sm-detail" data-mail-detail="invite-mybad" hidden><p class="sm-kicker">PLAY ONE · SYSTEM</p><h3>邀請好友送噴漆</h3>
        <div class="sm-fq-row"><p>邀請 1 位好友用你的連結加入<br>玩完新手教學，送你「我的我的」</p><span class="sm-fq-img" aria-hidden="true"></span></div>
        <p class="sm-iv-by" hidden></p><ul class="sm-iv-list" hidden></ul>
        <p class="sm-status" role="status" aria-live="polite"></p><div class="sm-actions sm-fq-actions"><button type="button" class="sm-claim sm-iv-copy" disabled>複製邀請連結</button></div></article>
      <article class="sm-detail" data-mail-detail="follow-qmark" hidden><p class="sm-kicker">PLAY ONE · SYSTEM</p><h3>PLAY ONE 社群帳號上線啦！</h3>
        <div class="sm-fq-row"><a class="sm-fq-acct" href="${THREADS_URL}" target="_blank" rel="noopener noreferrer"><img src="assets/img/social/threads-avatar.webp?v=1" alt="PLAY ONE 的脆頭貼" width="64" height="64"><span><small>Threads</small><b>@playone.fyi</b></span></a><span class="sm-fq-img" aria-hidden="true"></span></div>
        <p>追蹤 Threads 領取噴漆<br>一起問號隊友吧？？？</p>
        <p class="sm-status" role="status" aria-live="polite"></p><div class="sm-actions sm-fq-actions"><a class="sm-claim sm-fq-go" href="${THREADS_URL}" target="_blank" rel="noopener noreferrer">前往脆追蹤</a><button type="button" class="sm-claim sm-fq-claim" disabled>領取噴漆</button></div></article></div>`;
  document.body.append(dialog);
  // 12-16 使用者：手機看不到下面兩個按鍵：手機版 css/lobby-mobile.css 的 html.m-touch footer（大廳選單）會把所有 footer 移走藏起來 → 按鈕列改用 div；
  //   另外視窗太矮時信的內容自己捲動、按鈕貼在下面；樣式放這裡跟著程式一起更新
  if (!document.getElementById('sm-fq-style')) document.head.append(Object.assign(document.createElement('style'), { id: 'sm-fq-style', textContent: `
    html #system-mail[open] { display: flex; flex-direction: column; }
    html #system-mail .sm-layout { flex: 1 1 auto; min-height: 0; grid-template-rows: minmax(0, 1fr); }
    html #system-mail .sm-detail { min-height: 0; }
    html #system-mail .sm-status { overflow-wrap: anywhere; }
    html #system-mail .sm-iv-by { margin: 4px 0; color: #5EE0C8; }
    html #system-mail .sm-iv-list { list-style: none; margin: 6px 0; padding: 0; display: grid; gap: 4px; }
    html #system-mail .sm-iv-list li { display: flex; justify-content: space-between; gap: 12px; padding: 4px 10px; border-radius: 8px; background: rgba(255,255,255,.06); }
    html #system-mail .sm-iv-list li small { opacity: .75; white-space: nowrap; }
    html #system-mail .sm-iv-list li.done small { opacity: 1; color: #FFC93C; }
    html #system-mail .sm-fq-row { display: flex; align-items: center; gap: 12px; margin: 6px 0; }
    html #system-mail .sm-fq-acct { display: flex; align-items: center; gap: 12px; color: inherit; text-decoration: none; }
    html #system-mail .sm-fq-acct img { flex: none; width: 64px; height: 64px; border-radius: 50%; border: 2px solid var(--po-cream, #F6F1E8); }
    html #system-mail .sm-fq-acct span { display: flex; flex-direction: column; }
    html #system-mail .sm-fq-acct small { opacity: .7; }
    html #system-mail .sm-fq-acct b { font-size: 18px; }
    html #system-mail .sm-fq-img { margin-left: auto; }
    html #system-mail .sm-fq-img canvas { display: block; width: 80px; height: 80px; }
    html #system-mail .sm-fq-actions { position: sticky; bottom: -18px; gap: 10px; margin: 0 -20px -18px; padding: 10px 20px 12px; background: #0E2045; }
    html #system-mail .sm-fq-go { text-decoration: none; background: var(--po-cream, #F6F1E8); }
    @media (max-height: 520px) {
      html #system-mail .sm-tabs, html #system-mail [data-mail-detail="follow-qmark"] .sm-kicker { display: none; }
      html #system-mail .sm-layout { min-height: 0; }
      html #system-mail .sm-detail { padding: 10px 16px; }
      html #system-mail .sm-detail h3 { margin: 0 0 4px; font-size: 17px; }
      html #system-mail .sm-fq-acct img { width: 46px; height: 46px; }
      html #system-mail .sm-fq-img canvas { width: 56px; height: 56px; }
      html #system-mail [data-mail-detail="follow-qmark"] > p:not(.sm-status) { margin: 4px 0; line-height: 1.5; }
      html #system-mail .sm-fq-actions { bottom: -10px; margin: 0 -16px -10px; padding: 8px 16px 10px; }
    }` }));
  dialog.querySelector('.sm-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.querySelectorAll('.sm-row[data-mail]').forEach(row => row.addEventListener('click', () => { selectMail(row.dataset.mail); }));
  dialog.querySelector('.sm-claim').addEventListener('click', claim);   // 第一個 .sm-claim＝歡迎信（噴漆信排在它後面）
  dialog.querySelectorAll('.sm-fq-go, .sm-fq-acct').forEach((a) => a.addEventListener('click', () => goFollow()));   // 點頭貼或按鈕都算去過脆
  dialog.querySelector('.sm-fq-claim').addEventListener('click', claimFollow);
  dialog.querySelector('.sm-iv-copy').addEventListener('click', copyInvite);
  onFollowBack(() => { if (dialog.open) refreshFollowMail(); });
  return dialog;
}

export async function openSystemMail() {
  const d = ensureDialog();
  await initMailNotifications();
  if (!d.open) d.showModal();
  await selectMail('invite-mybad');
}

async function mailOwner() {
  try {
    if (authMode() !== 'account') return 'guest';
    const service = await getAccountService();
    return await service.signedIn() || 'guest';
  } catch { return 'guest'; }
}

function readList(owner) {
  try {
    const value = JSON.parse(localStorage.getItem(READ_KEY + owner) || '[]');
    return new Set(Array.isArray(value) ? value.filter(id => MAIL_IDS.includes(id)) : []);
  } catch { return new Set(); }
}

function saveReadList() {
  try { localStorage.setItem(READ_KEY + readOwner, JSON.stringify([...readIds])); } catch {}
}

function renderMailNotifications() {
  const unread = MAIL_IDS.filter(id => !readIds.has(id));
  const badge = document.getElementById('mail-unread-badge');
  if (badge) {
    badge.hidden = unread.length === 0;
    badge.textContent = unread.length > 9 ? '9+' : String(unread.length);
    badge.title = `${unread.length} 封未讀郵件`;
    badge.setAttribute('aria-label', `${unread.length} 封未讀郵件`);
  }
  if (!dialog) return;
  dialog.querySelectorAll('.sm-row[data-mail]').forEach(row => {
    const isUnread = !readIds.has(row.dataset.mail);
    row.classList.toggle('is-unread', isUnread);
    const unreadTag = row.querySelector('.sm-unread-tag'), readTag = row.querySelector('.sm-read-tag');
    if (unreadTag) unreadTag.hidden = !isUnread;
    if (readTag) readTag.hidden = isUnread;
  });
}

async function syncMailReadState() {
  const owner = await mailOwner();
  if (readOwner !== owner) {
    readOwner = owner;
    readIds = readList(owner);
  }
  if (owner !== 'guest' && !welcomeReadChecked.has(owner)) {
    welcomeReadChecked.add(owner);
    loadProgress().then(progress => {
      if (readOwner === owner && progress?.welcome_mail_claimed_at && !readIds.has('welcome')) {
        readIds.add('welcome');
        saveReadList();
        renderMailNotifications();
      }
    }).catch(() => {});
  }
  renderMailNotifications();
}

export async function initMailNotifications() {
  await syncMailReadState();
  if (!storageBound) {
    storageBound = true;
    window.addEventListener('storage', event => {
      if (readOwner && event.key === READ_KEY + readOwner) {
        readIds = readList(readOwner);
        renderMailNotifications();
      }
    });
  }
}

async function selectMail(which) {
  await syncMailReadState();
  const d = ensureDialog();
  d.querySelectorAll('.sm-row[data-mail]').forEach(row => {
    if (row.dataset.mail === which) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
  d.querySelectorAll('[data-mail-detail]').forEach(detail => { detail.hidden = detail.dataset.mailDetail !== which; });
  if (MAIL_IDS.includes(which) && !readIds.has(which)) {
    readIds.add(which);
    saveReadList();
    renderMailNotifications();
  }
  if (which === 'welcome') refreshWelcomeMail();
  if (which === 'follow-qmark') refreshFollowMail();
  if (which === 'invite-mybad') refreshInviteMail();
}

async function refreshWelcomeMail() {
  const d = ensureDialog();
  const status = d.querySelector('.sm-status'), button = d.querySelector('.sm-claim');
  button.disabled = true;
  if (authMode() !== 'account') {
    status.textContent = '請先使用 Google 登入，再領取系統郵件。';
    button.textContent = '需要登入';
    return;
  }
  status.textContent = '正在讀取郵件…';
  try {
    const service = await getAccountService();
    if (!await service.signedIn()) {
      status.textContent = '請先使用 Google 登入，再領取系統郵件。';
      button.textContent = '需要登入';
      return;
    }
    const progress = await loadProgress();
    const claimedAt = progress?.welcome_mail_claimed_at;
    if (claimedAt) {
      status.textContent = `已於 ${dateLabel(claimedAt)} 領取。四個炫技已加入玩家動作。`;
      button.textContent = '已領取';
      button.disabled = true;
    } else {
      status.textContent = '這封郵件可領取一次。';
      button.textContent = '領取炫技';
      button.disabled = false;
    }
  } catch (error) {
    status.textContent = error.message || '郵件讀取失敗，請稍後再試。';
  }
}

async function claim() {
  const d = dialog, status = d.querySelector('.sm-status'), button = d.querySelector('.sm-claim');
  button.disabled = true;
  status.textContent = '正在領取…';
  try {
    const result = await claimWelcomeMail();
    const claimedAt = result?.claimed_at || result?.claimedAt || (await loadProgress())?.welcome_mail_claimed_at;
    status.textContent = `已於 ${dateLabel(claimedAt)} 領取。四個炫技已加入玩家動作。`;
    button.textContent = '已領取';
  } catch (error) {
    status.textContent = error.message || '領取失敗，請稍後再試。';
    button.disabled = false;
  }
}

// 12-16「送你一個噴漆」：還沒點「前往脆追蹤」、或點了還沒回到遊戲，領取鈕都是灰的（js/follow-gift.js）
const fqBox = () => dialog.querySelector('[data-mail-detail="follow-qmark"]');
async function refreshFollowMail() {
  const box = fqBox(), status = box.querySelector('.sm-status'), button = box.querySelector('.sm-fq-claim'), img = box.querySelector('.sm-fq-img');
  if (!img.firstChild) import('./spray.js').then(({ drawSpray }) => { if (img.firstChild) return; const c = drawSpray(FOLLOW_SPRAY, 160); img.append(c); }).catch(() => {});
  button.disabled = true;
  const owner = await mailOwner();
  if (owner === 'guest') { status.textContent = '請先使用 Google 登入，再領取系統郵件。'; button.textContent = '需要登入'; return; }
  if (await followClaimed(owner)) { status.textContent = '已領取。到 裝備 → 炫技 放進輪盤。'; button.textContent = '已領取'; return; }
  button.textContent = '領取噴漆';
  if (followBack(owner)) { status.textContent = ''; button.disabled = false; }
  else status.textContent = '追蹤後回到遊戲即可領取。';
}
async function claimFollow() {
  const box = fqBox(), status = box.querySelector('.sm-status'), button = box.querySelector('.sm-fq-claim');
  button.disabled = true; status.textContent = '正在領取…';
  try {
    const r = await claimFollowSpray(await mailOwner());
    if (!r) { status.textContent = '請先使用 Google 登入，再領取系統郵件。'; button.textContent = '需要登入'; return; }
    status.textContent = r.new === false ? '這個帳號已經領過了。到 裝備 → 炫技 放進輪盤。' : '領到了！到 裝備 → 炫技 放進輪盤。';   // 換手機、清過資料：帳號裡已經有就說領過了（資料庫只會加一次） button.textContent = '已領取';
  } catch (_) { status.textContent = '領取失敗，請稍後再試。'; button.disabled = false; }
}

// 12-17「邀請好友送噴漆」（js/invite.js、supabase/055）：開信才讀自己的邀請連結和進度
const ivBox = () => dialog.querySelector('[data-mail-detail="invite-mybad"]');
let ivUrl = '';
async function refreshInviteMail() {
  const box = ivBox(), status = box.querySelector('.sm-status'), button = box.querySelector('.sm-iv-copy'), img = box.querySelector('.sm-fq-img');
  if (!img.firstChild) import('./spray.js').then(({ drawSpray }) => { if (!img.firstChild) img.append(drawSpray(INVITE_SPRAY, 160)); }).catch(() => {});
  button.disabled = true;
  if (await mailOwner() === 'guest') { status.textContent = '請先使用 Google 登入，再領取系統郵件。'; button.textContent = '需要登入'; return; }
  button.textContent = '複製邀請連結'; status.textContent = '正在讀取…';
  try {
    const r = await inviteInfo();
    if (!r) { status.textContent = '請先使用 Google 登入，再領取系統郵件。'; button.textContent = '需要登入'; return; }
    ivUrl = r.url; button.disabled = r.joined > 0;   // 12-17 使用者「只能邀1位」（supabase/057）：有人用了連結就不能再複製
    if (r.joined > 0) button.textContent = '已邀請 1 位';
    const by = box.querySelector('.sm-iv-by'), list = box.querySelector('.sm-iv-list');   // 12-17 使用者「都要」：誰邀我來的、我邀了誰（supabase/056）
    by.hidden = r.by == null; by.textContent = r.by == null ? '' : `你是 ${r.by || '一位玩家'} 邀請來的`;
    list.replaceChildren(...r.friends.map((f) => { const li = document.createElement('li'), b = document.createElement('span'), s = document.createElement('small');
      li.className = f.done ? 'done' : ''; b.textContent = f.name || '新玩家'; s.textContent = f.done ? '已完成教學' : '已加入'; li.append(b, s); return li; }));
    list.hidden = !r.friends.length;
    status.textContent = r.got ? '已拿到！到 裝備 → 炫技 放進輪盤。' : r.joined && !r.friends.length ? '好友已加入，等他玩完新手教學' : r.friends.length ? '等他玩完新手教學' : '';
  } catch (e) { status.textContent = e.notReady ? '邀請功能還沒開通，請稍後再試。' : '讀取失敗，請稍後再試。'; }
}
async function copyInvite() {
  const status = ivBox().querySelector('.sm-status');
  if (!ivUrl) return;
  try { await navigator.clipboard.writeText(ivUrl); status.textContent = '已複製邀請連結'; }
  catch { status.textContent = ivUrl; }   // 不能自動複製：把連結秀出來給玩家自己複製
}
