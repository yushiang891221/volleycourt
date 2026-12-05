// 開始畫面：顯示目前登入的帳號＋切換帳號（沒登入就不顯示；訪客模式不顯示）
import { accountInfo, switchAccount } from './account-flow.js';
const el = document.getElementById('intro-account');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function show() {
  if (!el) return;
  const me = await accountInfo();
  if (!me) { el.hidden = true; return; }
  const nick = (window.VBSettings && window.VBSettings.values.nickname) || '';
  // 12-05 使用者：放左上角、只顯示遊戲暱稱（不顯示信箱）；切換帳號改成名字旁邊的小圖示
  el.innerHTML = `<b>${esc(nick || me.name || '玩家')}</b><button type="button" class="intro-switch" aria-label="切換帳號" title="切換帳號"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg></button>`;
  el.querySelector('button').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; b.title = '正在前往 Google…'; try { await switchAccount(); } catch { b.disabled = false; b.title = '切換帳號'; } };
  el.hidden = false;
}
show();
addEventListener('vb-settings-change', show);
