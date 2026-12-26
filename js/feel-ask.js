// 12-26 使用者「可以給它們試用然後 再跳出去 看他們要不要 就是整個新版的第三人稱玩法」：手機第一場自動用新版，打完回大廳問一次。
//   選了就記住（vb.settings 的 feel），以後在「設定 → 遊戲 → 新版第三人稱」換。什麼時候問：js/settings.js 的 VBSettings.feelAsk
const CSS = `
#feel-ask { width: min(620px, calc(100vw - 24px)); max-height: calc(100dvh - 16px); overflow: auto; box-sizing: border-box; padding: 14px 18px 16px; color: #FFF6E0; background: linear-gradient(160deg, #12264D, #0B1B3A); border: 2px solid #101723; border-radius: 8px; box-shadow: 0 0 0 3px #FFF6E0; }
#feel-ask::backdrop { background: rgba(11,27,58,.78); }
#feel-ask h2 { margin: 0 0 10px; font-size: 22px; line-height: 1.25; font-weight: 900; text-align: center; color: #FFF6E0; }
#feel-ask .fa { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
#feel-ask .fa button { display: block; width: 100%; height: auto; min-height: 0; margin: 0; padding: 0; overflow: hidden; color: #101723; background: #FFF6E0; border: 3px solid #101723; border-radius: 6px; box-shadow: none; transform: none; cursor: pointer; }
#feel-ask .fa img { display: block; width: 100%; aspect-ratio: 2 / 1; object-fit: cover; }
#feel-ask .fa b { display: block; padding: 9px 4px; font-size: 19px; line-height: 1.2; font-weight: 900; }
#feel-ask .fa .n { background: #F2B705; }
#feel-ask .fa button:active, #feel-ask .fa button:focus-visible { outline: 3px solid #F2B705; outline-offset: 1px; }
#feel-ask p { margin: 10px 0 0; font-size: 14px; text-align: center; color: #FFF6E0; }`;
export function askFeel() {
  if (document.getElementById('feel-ask') || !window.VBSettings?.feelAsk?.()) return null;
  const d = document.createElement('dialog'); d.id = 'feel-ask'; d.setAttribute('aria-labelledby', 'feel-ask-t');
  d.innerHTML = `<style>${CSS}</style><h2 id="feel-ask-t">第三人稱要用哪一種？</h2><div class="fa">
<button type="button" class="n" data-feel="1"><img src="assets/img/feel-new.webp" alt=""><b>新版</b></button>
<button type="button" data-feel="0"><img src="assets/img/feel-old.webp" alt=""><b>舊版</b></button></div><p>之後可以在設定裡換</p>`;
  d.addEventListener('cancel', (e) => e.preventDefault());   // 一定要選一個，不然每次回大廳都會再問
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-feel]'); if (!b) return; VBSettings.update({ feel: b.dataset.feel === '1' }); d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); return d;
}
