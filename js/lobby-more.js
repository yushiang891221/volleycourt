// 大廳左下角「選單」（2026-12-10 使用者：按鈕太多 → 系統設定、公告、系統郵件、匿名建議收進左下角選單，其他不動）
//   電腦版：點「選單」往上彈出一小塊，點裡面的功能或點外面、按 Esc 就收起；公告或郵件有新的 → 選單鈕亮紅點
//   手機版（html.m-touch）：底部列本來就收在右上「更多」裡，選單鈕藏起來、四個按鈕照舊平鋪在「更多」格子裡（css/lobby-more.css）
//   「個人檔案」＝大廳點自己名字開的同一個視窗（js/public-profile.js）
const $ = id => document.getElementById(id);
const wrap = $('foot-more'), btn = $('more-open'), dot = wrap?.querySelector('.more-dot');
if (wrap && btn) {
  const set = on => { wrap.classList.toggle('open', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); };
  btn.addEventListener('click', () => set(!wrap.classList.contains('open')));
  $('more-menu')?.addEventListener('click', e => { if (e.target.closest('button')) set(false); });
  document.addEventListener('pointerdown', e => { if (wrap.classList.contains('open') && !wrap.contains(e.target)) set(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && wrap.classList.contains('open')) { e.stopPropagation(); set(false); btn.focus(); } }, true);
  const aboutDot = () => { const a = document.getElementById('about-open'); if (!a) return null; let d = document.getElementById('about-dot'); if (!d) { d = document.createElement('i'); d.id = 'about-dot'; d.className = 'about-dot'; d.setAttribute('aria-label', '還沒看過創作想法'); let seen = true; try { seen = localStorage.getItem('po.seen.story') === '1'; } catch (e) { /* ignore */ } d.hidden = seen; a.append(d); } return d; };   // 12-16 使用者「關於遊戲、創作想法亮紅點，提示要看」
  const news = $('news-open'), mail = $('mail-unread-badge'), about = aboutDot();
  const sync = () => { if (dot) dot.hidden = !(news?.classList.contains('news-has-unread') || (mail && !mail.hidden && wrap.contains(mail)) || (about && !about.hidden && wrap.contains(about))); };
  const watch = new MutationObserver(sync);
  if (news) watch.observe(news, { attributes: true, attributeFilter: ['class'] });
  if (mail) watch.observe(mail, { attributes: true, attributeFilter: ['hidden'] });
  if (about) watch.observe(about, { attributes: true, attributeFilter: ['hidden'] });
  sync();
}
import('./cup.js').catch(() => {});   // 12-17 大廳比賽卡（有盃賽才出現）
$('profile-open')?.addEventListener('click', async () => {
  const me = globalThis.VBSettings?.values.nickname;
  if (!me) return;
  (await import('./public-profile.js')).openPublicProfile(me);
});
