// 12-28 新手教學重做第 7、8 項（使用者「要做」）：第一次配對前問一次——還沒自己扣到過球：先練一下；第一次打 6 對 6：先看站位。
//   什麼時候問在 js/lobby-new.js 的 firstAsk。選「直接打」馬上配對；關掉（Esc）就回大廳。回傳 'learn'／'play'／''
const ASK = {
  atk: ['先練一下扣球嗎？', '先練一下', 'n-tut', 'n-2v2'],
  six: ['第一次打 6 對 6', '先看站位', 'n-class', 'n-6v6'],
};
const CSS = `
#first-ask { width: min(600px, calc(var(--m-w, 100vw) - 32px)); box-sizing: border-box; }
#first-ask h2 { margin: 0 0 14px; font: 900 24px/1.3 'Noto Sans TC', sans-serif; text-align: center; color: #FFF4DF; }
#first-ask div { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
#first-ask button { all: unset; box-sizing: border-box; display: block; cursor: pointer; background: rgba(255,244,223,.2); color: #FFF4DF; text-align: center; }
#first-ask button[value=learn] { background: #FFB81C; color: #101723; }
#first-ask button:is(:hover, :focus-visible) { box-shadow: 0 0 0 4px #FFF4DF; }
#first-ask img { display: block; width: 100%; aspect-ratio: 2.3; object-fit: cover; object-position: 50% 25%; }
#first-ask b { display: block; padding: 13px 4px; font: 900 21px/1.2 'Noto Sans TC', sans-serif; }`;
export function ask(kind) {
  const [title, learn, a, b] = ASK[kind], d = document.createElement('dialog'); d.id = 'first-ask'; d.setAttribute('aria-labelledby', 'first-ask-t');
  d.innerHTML = `<style>${CSS}</style><h2 id="first-ask-t">${title}</h2><div><button type="button" value="learn"><img src="assets/img/lobby2/${a}.webp" alt=""><b>${learn}</b></button><button type="button" value="play"><img src="assets/img/lobby2/${b}.webp" alt=""><b>直接打</b></button></div>`;
  return new Promise((done) => {
    d.addEventListener('click', (e) => { const x = e.target.closest('button'); if (x) { done(x.value); d.close(); } });   // 按下去就算數：close 事件是瀏覽器有空才發，很慢的手機會晚很多
    d.addEventListener('close', () => { d.remove(); done(''); }, { once: true });   // Esc 關掉
    document.body.append(d); d.showModal();
  });
}
