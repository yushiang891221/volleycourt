// 12-07 使用者：大廳「開啟房間」視窗改成畫面正中間的大面板，設定都用按鈕（不要下拉選單），娛樂模式用封底圖卡
//   房名、密碼照舊送伺服器；人數寫回隱藏的 #mode（lobby.js 照舊送出）；其他設定（娛樂模式、AI、分數、局數、視角、球速）
//   存到 sessionStorage 'vb.roomInit'，進房後房主那邊（js/room-flow-ui.js applyInit）自動套上，進去之後還可以在房主設定改
(() => {
  'use strict';
  const form = document.getElementById('room-form'), mode = document.getElementById('mode'), box = document.getElementById('room-opts');
  if (!form || !mode || !box) return;
  const v = { count: 2, fun: 'none', map: '', lv: 3, to: 25, bestOf: 1, view: 'free', speed: 0.7, tactics: 'roles' };
  const PADDY_ON = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 12-24 水田先只在測試站和本機選得到（開放時跟 js/room-settings.js 一起改）
  const ROWS = [
    ['count', '每隊人數', [1, 2, 3, 4, 5, 6].map((n) => [n, `${n}v${n}`])],
    ['tactics', '6 人模式', [['roles', '跑位'], ['rotation', '輪轉']]],
    ['lv', 'AI 強度', [[5, '企聯'], [4, '校隊'], [3, '高手'], [1, '新手']]],
    ['to', '每局分數', [[15, '15 分'], [20, '20 分'], [25, '25 分']]],
    ['bestOf', '局數', [[1, '一局'], [3, '三戰兩勝'], [5, '五戰三勝']]],
    ['map', '場地', [['', '室內'], ['beach', '沙灘'], ['snow', '雪地'], ...(PADDY_ON ? [['paddy', '水田']] : [])]],   // 12-12 使用者：自訂房間一般模式可以選場地（娛樂模式一律室內，不顯示）
    ['view', '比賽視角', [['free', '自由'], ['first', '第一人稱'], ['third', '第三人稱']]],
  ];
  const FUN = [['none', '一般'], ['dark', '關燈'], ['cloth', '黑布'], ['items', '道具']];
  box.innerHTML = `<div class="fun-cards" role="radiogroup" aria-label="娛樂模式">${FUN.map(([k, t]) => `<button type="button" role="radio" data-k="fun" data-v="${k}" style="background-image:url(assets/img/room-fun/${k}.webp)"><span>${t}</span></button>`).join('')}</div>`
    + `<div class="ro-rows">${ROWS.map(([k, t, o]) => `<div class="ro-row" data-for="${k}"><b>${t}</b><div class="seg" role="radiogroup" aria-label="${t}">${o.map(([x, l]) => `<button type="button" role="radio" data-k="${k}" data-v="${x}">${l}</button>`).join('')}</div></div>`).join('')}</div>`;
  function paint() {
    for (const b of box.querySelectorAll('[data-k]')) {
      const on = String(v[b.dataset.k]) === b.dataset.v; b.setAttribute('aria-checked', String(on)); if (b.dataset.k === 'fun') b.classList.toggle('on', on);
      b.disabled = (b.dataset.k === 'view' && v.fun === 'cloth');   // 黑布模式一律第一人稱（12-16 球速統一 70%，沒有球速選項了）
    }
    box.querySelector('[data-for="tactics"]').hidden = v.count !== 6;
    box.querySelector('[data-for="map"]').hidden = v.fun !== 'none';
    mode.value = `${v.count}v${v.count}`;
  }
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
    const k = b.dataset.k; v[k] = typeof v[k] === 'number' ? Number(b.dataset.v) : b.dataset.v;
    if (k === 'fun' && v.fun === 'cloth') v.view = 'first';
    if (k === 'fun' && v.fun !== 'none') v.map = '';
    paint();
  });
  form.addEventListener('submit', () => { try { sessionStorage.setItem('vb.roomInit', JSON.stringify({ ...v, at: Date.now() })); } catch {} });
  paint();
})();
