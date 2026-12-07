// 12-07 介面改版：右上角 ☰ 打開下拉小清單（練習模式、房主設定、房間名單、設定、回大廳），不再一顆一顆大方塊擋畫面
// 「練習模式」由 js/tutorial.js 插進 .walk-top；手機（body.touch-ui）照舊用 17-touch.js 的 #tmenu 開關 touch-more，清單樣式一樣
{
  const btn = $('w-menu'), list = $('walk-top');
  const isOpen = () => list.classList.contains('open');
  const setOpen = (on) => {
    list.classList.toggle('open', on); btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', String(on));
    if (on) $('w-list-n').textContent = ($('room-count').textContent || '').split('·')[0].trim();
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (!isOpen()) walk.keys.clear(); setOpen(!isOpen()); });
  list.addEventListener('click', (e) => { if (e.target.closest('button')) setOpen(false); });
  addEventListener('pointerdown', (e) => { if (isOpen() && !list.contains(e.target) && !btn.contains(e.target)) setOpen(false); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) setOpen(false); });
  // 房間名單：電腦版平常只留房名，按這裡才把名單攤開在左上角
  $('w-list').addEventListener('click', () => {
    const on = !document.body.classList.contains('show-roomlist'), d = document.querySelector('.room-info details');
    document.body.classList.toggle('show-roomlist', on); if (d) d.open = on;
  });
}
