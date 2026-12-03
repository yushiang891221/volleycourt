import { authMode, getAccountService } from './auth.js';
import { claimWelcomeMail, loadProgress } from './progress.js';

const REWARDS = [
  ['gouxiong', '狗熊哆嗦毛'],
  ['yaotou', '搖頭晃腦'],
  ['shanshen', '閃身步'],
  ['langzi', '浪子踢球'],
];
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
  dialog.innerHTML = `<header class="sm-top"><span aria-hidden="true">✉️</span><h2 id="system-mail-title">系統郵件</h2><button type="button" class="sm-close" aria-label="關閉">×</button></header>
    <div class="sm-tabs" role="tablist" aria-label="郵件分類"><button type="button" role="tab" aria-selected="true">系統郵件</button></div>
    <div class="sm-layout"><nav class="sm-list" aria-label="郵件列表">
      <button type="button" class="sm-row" data-mail="maintenance" aria-current="true"><span class="sm-envelope" aria-hidden="true">📢</span><span><b>伺服器維護公告</b><small>系統通知</small></span><time>12/03</time></button>
      <button type="button" class="sm-row" data-mail="welcome"><span class="sm-envelope" aria-hidden="true">✉</span><span><b>歡迎加入 Play One</b><small>系統郵件</small></span><time>今天</time></button>
    </nav>
      <article class="sm-detail" data-mail-detail="maintenance"><p class="sm-kicker">PLAY ONE · 系統通知</p><h3>伺服器維護公告</h3><p>近期遊玩人數增加，為提升服務穩定度與遊戲體驗，遊戲將於今天（12/3）19:00 起暫停服務並進行部分功能維護與伺服器效能提升。維護期間將無法登入或遊玩，恢復時間另行公告。造成大家不便，真的很抱歉。</p></article>
      <article class="sm-detail" data-mail-detail="welcome" hidden><p class="sm-kicker">PLAY ONE · SYSTEM</p><h3>歡迎加入 Play One！</h3><p>感謝你註冊並加入球館。這封郵件送你四個炫技，領取後就能在「球衣與裝備」的玩家動作中選用。</p>
        <ul class="sm-rewards">${REWARDS.map(([key, name]) => `<li><span>${({ gouxiong: '🐻', yaotou: '🤪', shanshen: '💨', langzi: '🦶' })[key]}</span>${name}</li>`).join('')}</ul>
        <p class="sm-status" role="status" aria-live="polite"></p><footer class="sm-actions"><button type="button" class="sm-claim">領取炫技</button></footer></article></div>`;
  document.body.append(dialog);
  dialog.querySelector('.sm-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.querySelectorAll('.sm-row[data-mail]').forEach(row => row.addEventListener('click', () => selectMail(row.dataset.mail)));
  dialog.querySelector('.sm-claim').addEventListener('click', claim);
  return dialog;
}

export async function openSystemMail() {
  const d = ensureDialog();
  if (!d.open) d.showModal();
  selectMail('maintenance');
}

function selectMail(which) {
  const d = ensureDialog();
  d.querySelectorAll('.sm-row[data-mail]').forEach(row => {
    if (row.dataset.mail === which) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  });
  d.querySelectorAll('[data-mail-detail]').forEach(detail => { detail.hidden = detail.dataset.mailDetail !== which; });
  if (which === 'welcome') refreshWelcomeMail();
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
