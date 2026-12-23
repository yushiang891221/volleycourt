/* 排球小教室（12-23 使用者）：練習模式選單的第四張卡，點了才下載。
   這裡只有字、按鈕、翻頁、小測驗；場上的人、球、鏡頭在 src/gym/game/13-z-classroom.js（globalThis.VBClassStage）。
   每頁一句話，按了就看到動畫。以後的課（位置、防守範圍、球路、規則）照 rotation 這一課的樣子加。 */
(function (root) {
  'use strict';
  const POS = {
    1: ['右後方', '發球，再回來守後排'], 2: ['右前方', '在右邊攻擊和攔網'], 3: ['前排中間', '在中間攔網和快攻'],
    4: ['左前方', '在左邊攻擊，舉球最常給這裡'], 5: ['左後方', '接球、守左後方'], 6: ['後排中間', '接球、守正後方']
  };
  const ROLE = {
    S: ['舉球員', '第二下碰球，把球舉給攻擊手'], OH: ['大砲', '在左邊攻擊，也要接球'],
    MB: ['中間手', '在中間打快攻，也負責攔網'], OPP: ['舉對', '站舉球員的對角，在右邊攻擊']
  };
  const FRONT = [1, 2, 3], BACK = [0, 5, 4];
  let S, box, page = 0, run = 0, timers = [], onClose = null, quiz = null, lastFocus = null;
  const later = (fn, sec) => { const r = run; timers.push(setTimeout(() => { if (r === run && S.on) fn(); }, sec * 1000)); };
  const cancel = () => { run++; timers.forEach(clearTimeout); timers = []; };
  const q = s => box.querySelector(s);
  const say = (t, tone = '') => { const e = q('.cls-say'); e.textContent = t; e.dataset.tone = tone; };
  const lit = k => box.querySelectorAll('.cls-keys [data-k]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === String(k))));
  const keys = html => { q('.cls-keys').innerHTML = html; };
  const btn = (k, t, cls = '') => `<button type="button" data-k="${k}" class="${cls}" aria-pressed="false">${t}</button>`;
  const top = () => { S.stop(); S.shot('top'); };

  // 鏡頭一個一個飛過去：list＝要看的，each＝飛到時寫字、亮格子，看完回到高處
  function tour(list, each, end) {
    cancel(); const r = run; let i = 0;
    const next = () => {
      if (r !== run || !S.on) return;
      if (i >= list.length) { lit(null); top(); end(); return; }
      const k = list[i++]; lit(k); each(k); S.show(k, () => later(next, 0.25));
    };
    next();
  }
  const seePos = k => { S.marks({ hi: [k - 1] }); say(`${POS[k][0]}：${POS[k][1]}`); };
  const seeRole = k => { S.marks({ nums: false }); say(`${ROLE[k][0]}：${ROLE[k][1]}`); };

  const PAGES = [
    { t: '六個號位', s: '從右後方開始，逆時針數 1 到 6。',
      in() {
        S.spots('base', true); S.reset(0); S.marks({}); S.tags('me', { me: '你' }); say('點號碼，看那個位置做什麼');
        keys(six() + btn('all', '帶我走一圈', 'main'));
        later(() => this.key('all'), 2.4);
      },
      key(k) {
        const end = () => { S.marks({}); say('點號碼，看那個位置做什麼'); };
        if (k === 'all') tour([1, 2, 3, 4, 5, 6], seePos, end); else if (POS[k]) tour([+k], seePos, end);
      },
      pick(n) { this.key(n); } },
    { t: '前排和後排', s: '靠網子的三個是前排，後面三個是後排。',
      in() { S.spots('base', true); S.reset(0); S.tags('me', { me: '你' }); keys(btn('front', '前排') + btn('back', '後排')); this.key('front'); later(() => this.key('back'), 4); },
      key(k) {
        if (k !== 'front' && k !== 'back') return;
        cancel(); lit(k); S.marks({ hi: k === 'front' ? FRONT : BACK }); say(k === 'front' ? '2、3、4 號位：在網前攻擊和攔網' : '1、6、5 號位：接球和防守');
      },
      pick(n) { this.key(n >= 2 && n <= 4 ? 'front' : 'back'); } },
    { t: '每個角色做什麼', s: '球發出去以後，大家換到自己拿手的位置。',
      in() {
        S.spots('base', true); S.reset(0); S.marks({ nums: false }); S.tags('role', { S: ROLE.S[0], OH: ROLE.OH[0], MB: ROLE.MB[0], OPP: ROLE.OPP[0] });
        say('看大家換位置'); keys(Object.keys(ROLE).map(k => btn(k, ROLE[k][0])).join('') + btn('all', '全部看一次', 'main'));
        later(() => S.spots('work'), 1.2); later(() => this.key('all'), 4.4);
      },
      key(k) {
        const end = () => say('點角色，再看一次'), list = k === 'all' ? Object.keys(ROLE) : ROLE[k] ? [k] : null;
        if (list) { S.spots('work'); tour(list, seeRole, end); }
      } },
    { t: '什麼時候要轉', s: '搶到發球權，全隊順時針轉一格。',
      in() { S.spots('base', true); S.reset(0); S.marks({ arrows: true }); S.tags('me', { me: '你' }); say('選一種情況看看'); keys(btn('win', '對方發球，我們得分', 'main') + btn('keep', '我們發球，又得分') + btn('lose', '對方得分')); },
      key(k) {
        if (!['win', 'keep', 'lose'].includes(k)) return;
        cancel(); S.stop(); S.shot('top'); lit(k); S.marks({ arrows: k === 'win' });
        if (k === 'win') { say('換我們發球，轉一格'); const t = S.turn(); later(() => { say(`你轉到 ${S.myPos()} 號位了`); lit(null); }, t); }
        else if (k === 'keep') { say('不用轉，同一個人繼續發'); S.serve(() => { lit(null); S.stop(); S.marks({ arrows: true }); }); }
        else { say('不用轉，換對方發球'); later(() => { lit(null); S.marks({ arrows: true }); }, 2.5); }
      } },
    { t: '輪到誰發球', s: '轉到 1 號位的人，到底線後面發球。',
      in() { S.spots('base', true); S.reset(0); S.marks({ hi: [0] }); S.tags('me', { me: '你' }); say('轉一格，看誰發球'); keys(btn('go', '轉一格', 'main')); },
      key(k) {
        if (k !== 'go') return;
        cancel(); S.shot('top'); lit(k); S.marks({ hi: [0], arrows: true }); say('順時針轉一格');
        later(() => {
          say(S.myPos() === 1 ? '輪到你發球' : '輪到 1 號位的人發球'); S.marks({ hi: [0] }); S.shot('serve');
          S.serve(() => { S.stop(); S.shot('top'); lit(null); say('再轉一格，換下一個人'); });
        }, S.turn());
      } },
    { t: '換你試試', s: '', in() { quiz = { i: 0, ok: 0, miss: false }; ask(); }, key(k) { if (k === 'next') ask(); else if (k === 'again') go(0); else if (k === 'done') close(); else answer(+k); }, pick(n) { answer(n); } }
  ];

  // 小測驗：[題目, 從轉了幾次開始, 答案, 答完的話, 要不要轉]。答案照場上的人現在站哪算，不寫死
  const ASK = [
    { q: '我們搶到發球權。你會轉到幾號位？', n: 0, a: me => (me + 4) % 6 + 1, ok: '對，順時針轉一格', no: '順時針轉一格，看地上的箭頭', turn: true },
    { q: '我們發球，又得分。你現在站幾號位？', n: 2, a: me => me, ok: '對，自己發球得分不用轉', no: '自己發球得分不用轉', turn: false },
    { q: '我們搶到發球權。現在站幾號位的人要發球？', n: 4, a: () => 2, ok: '對，2 號位轉到 1 號位，由他發球', no: '轉一格以後到 1 號位的人發球', turn: true }
  ];
  const six = () => '<div class="cls-pos">' + [4, 3, 2, 5, 6, 1].map(k => btn(k, k)).join('') + '</div>';
  function ask() {
    cancel(); const Q = ASK[quiz.i]; S.spots('base', true);
    if (!Q) {
      S.reset(0); S.shot('top'); S.marks({}); q('.cls-text').textContent = `答對 ${quiz.ok} 題，共 ${ASK.length} 題`; say('輪轉這一課上完了', 'ok');
      keys(btn('done', '回練習模式', 'main') + btn('again', '再上一次')); quiz.lock = true;
      try { localStorage.setItem('vb.class.rotation', '1'); } catch (_) { /* 存不了就算了 */ }
      return;
    }
    S.reset(Q.n); S.shot('top'); S.marks({}); S.tags('me', { me: '你' }); quiz.miss = false; quiz.lock = false;
    q('.cls-text').textContent = Q.q; say(`第 ${quiz.i + 1} 題，點地上的號碼回答`); keys(six());
  }
  function answer(n) {
    const Q = ASK[quiz.i]; if (!Q || quiz.lock || !(n >= 1 && n <= 6)) return;
    cancel(); lit(n);
    if (n !== Q.a(S.myPos())) { quiz.miss = true; S.marks({ bad: n - 1, arrows: Q.turn }); say(Q.no, 'no'); later(() => { lit(null); S.marks({ arrows: Q.turn }); }, 1.4); return; }
    quiz.lock = true; if (!quiz.miss) quiz.ok++; quiz.i++; S.marks({ hi: [n - 1] }); say(Q.ok, 'ok');
    if (Q.turn) later(() => S.turn(), 0.5);
    later(() => keys(btn('next', quiz.i < ASK.length ? '下一題' : '看結果', 'main')), Q.turn ? 2.4 : 0.8);
  }

  function go(n) {
    if (n < 0 || n >= PAGES.length) return;
    cancel(); S.stop(); page = n; const P = PAGES[n];
    q('h2').textContent = P.t; q('.cls-text').textContent = P.s; q('.cls-dots').innerHTML = PAGES.map((_, i) => `<i class="${i === n ? 'on' : i < n ? 'did' : ''}"></i>`).join('');
    q('[data-go="-1"]').disabled = n === 0; q('[data-go="1"]').hidden = n === PAGES.length - 1;
    S.shot('top'); P.in();
  }
  function close() {
    if (!box || box.hidden) return; cancel(); S.close(); box.hidden = true; document.body.classList.remove('cls-on');
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', eat, true); removeEventListener('resize', fit);
    const f = onClose; onClose = null; f?.(); lastFocus?.focus?.({ preventScroll: true });
  }
  const eat = e => { e.stopImmediatePropagation(); };
  function onKey(e) {   // 上課中遊戲的按鍵全部不作用；Tab、空白、Enter 留給按鈕
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowRight') go(page + 1); else if (e.key === 'ArrowLeft') go(page - 1);
    else if (/^[1-6]$/.test(e.key)) PAGES[page].pick?.(+e.key);
  }
  const fit = () => S.off(innerWidth > innerHeight ? 0.15 : 0);

  function build() {
    const css = document.createElement('style'); css.textContent = `
      body.cls-on > :not(#cls):not(script):not(style):not(:has(canvas)) { visibility: hidden !important; }
      body.cls-on :is(#walk-ui, .pt-menu, #touch-ui, #vpad, #joy, #joy-zone, .walk-top, #room-chat, #wk-keys, .sta, .rc-fab) { visibility: hidden !important; }
      #cls { position: fixed; inset: 0; z-index: 160; color: #FFF4DF; font: 700 17px/1.5 'Noto Sans TC', system-ui, sans-serif; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
      #cls[hidden] { display: none; }
      #cls::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 62vw; pointer-events: none; background: linear-gradient(90deg, rgba(11,27,58,.94) 0, rgba(11,27,58,.82) 42%, rgba(11,27,58,0)); }
      .cls-side { position: absolute; z-index: 1; inset: 0 auto 0 0; width: min(40vw, 580px); box-sizing: border-box; padding: 28px 0 32px 48px; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
      :where(#cls) button { font: inherit; color: inherit; border: 0; margin: 0; cursor: pointer; }
      #cls button:focus-visible { outline: 3px solid #FFB81C; outline-offset: 2px; }
      .cls-back { background: none; padding: 8px 0; display: flex; align-items: center; gap: 10px; }
      .cls-back i { width: 10px; height: 10px; border: solid currentColor; border-width: 0 0 3px 3px; transform: rotate(45deg); }
      .cls-eye { margin-top: auto; font: 400 20px/1 Anton, sans-serif; letter-spacing: .08em; color: #FFB81C; }
      #cls h2 { margin: 0; font: 900 clamp(38px, 3.6vw, 60px)/1.1 'Noto Sans TC', sans-serif; text-shadow: 3px 3px 0 #101723; }
      .cls-text { margin: 0; font-size: 23px; min-height: 1.5em; text-shadow: 0 1px 8px #0B1B3A; }
      .cls-say { margin: 0; padding: 10px 18px; background: #FFB81C; color: #101723; font-weight: 900; font-size: 22px; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
      .cls-say[data-tone="ok"] { background: #1E9489; color: #FFF4DF; } .cls-say[data-tone="no"] { background: #D8583A; color: #FFF4DF; }
      .cls-keys { display: flex; flex-wrap: wrap; gap: 10px; align-items: stretch; }
      .cls-keys button { padding: 12px 24px; min-height: 58px; background: rgba(255,244,223,.2); font-weight: 900; font-size: 20px; clip-path: polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%); }
      .cls-keys button.main { background: #D8583A; } .cls-keys button:hover { filter: brightness(1.15); }
      .cls-keys button[aria-pressed="true"] { background: #FFB81C; color: #101723; }
      .cls-pos { display: grid; grid-template-columns: repeat(3, 92px); gap: 10px; border-top: 4px solid #FFF4DF; padding-top: 8px; }
      .cls-keys .cls-pos button { padding: 0; min-height: 66px; font: 400 36px/1 Anton, sans-serif; }
      .cls-nav { margin-top: auto; display: flex; align-items: center; gap: 14px; }
      .cls-nav button { padding: 12px 28px; min-height: 54px; background: rgba(255,244,223,.2); font-weight: 900; font-size: 19px; clip-path: polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%); }
      .cls-nav [data-go="1"] { background: #1E9489; } .cls-nav button:disabled { opacity: .35; cursor: default; } .cls-nav button[hidden] { display: none; }
      .cls-dots { display: flex; gap: 6px; } .cls-dots i { width: 16px; height: 6px; background: rgba(255,244,223,.25); transform: skewX(-20deg); } .cls-dots i.did { background: #1E9489; } .cls-dots i.on { background: #FFB81C; }
      .cls-tag { padding: 2px 10px; background: #101723; color: #FFF4DF; font: 900 14px/1.5 'Noto Sans TC', sans-serif; clip-path: polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%); white-space: nowrap; }
      .cls-tag.me { background: #FFB81C; color: #101723; } .cls-tag[hidden] { display: none; }
      @media (max-height: 560px) {
        .cls-side { padding: max(8px, env(safe-area-inset-top, 0px)) 0 max(10px, env(safe-area-inset-bottom, 0px)) max(22px, env(safe-area-inset-left, 0px)); gap: 7px; width: 40vw; }
        #cls { font-size: 13px; } .cls-eye { display: none; } #cls h2 { font-size: 25px; margin-top: auto; } .cls-text { font-size: 13px; } .cls-say { font-size: 13px; padding: 5px 12px; }
        .cls-back { padding: 5px 0; } .cls-keys { gap: 6px; } .cls-keys button { padding: 6px 12px; min-height: 38px; font-size: 13px; } .cls-pos { grid-template-columns: repeat(3, 50px); gap: 5px; border-top-width: 3px; padding-top: 5px; } .cls-keys .cls-pos button { min-height: 38px; font-size: 20px; }
        .cls-nav { gap: 9px; } .cls-nav button { padding: 6px 14px; min-height: 38px; font-size: 13px; } .cls-dots { gap: 4px; } .cls-dots i { width: 9px; height: 5px; } .cls-tag { font-size: 11px; padding: 1px 7px; }
      }
      @media (orientation: portrait) {
        #cls::before { width: auto; inset: auto 0 0 0; height: 46vh; background: linear-gradient(0deg, rgba(11,27,58,.95) 70%, rgba(11,27,58,0)); }
        .cls-side { width: auto; inset: auto 0 0 0; height: 44vh; padding: 14px 20px 18px; gap: 9px; } #cls h2 { font-size: 28px; } .cls-text { font-size: 16px; }
      }`;
    document.head.appendChild(css);
    box = document.createElement('section'); box.id = 'cls'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '排球小教室');
    box.innerHTML = '<div class="cls-side"><button type="button" class="cls-back" data-go="x"><i></i>練習模式</button><span class="cls-eye">LESSON 1</span><h2></h2><p class="cls-text"></p><p class="cls-say" role="status"></p><div class="cls-keys"></div>'
      + '<nav class="cls-nav"><button type="button" data-go="-1">上一頁</button><span class="cls-dots"></span><button type="button" data-go="1">下一頁</button></nav></div>';
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) { if (b.dataset.go === 'x') close(); else if (b.dataset.go) go(page + +b.dataset.go); else if (b.dataset.k) PAGES[page].key(b.dataset.k); return; }
      if (!e.target.closest('.cls-side')) { const n = S.pick(e.clientX, e.clientY); if (n) PAGES[page].pick?.(n); }
    });
    for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(box);
  }
  root.VBClassroom = {
    open(done) {
      S = root.VBClassStage; if (!S || (box && !box.hidden)) return false;
      if (!S.open(innerWidth > innerHeight ? 0.15 : 0)) return false;
      if (!box) build(); onClose = done || null; lastFocus = document.activeElement; box.hidden = false; document.body.classList.add('cls-on');
      addEventListener('keydown', onKey, true); addEventListener('keyup', eat, true); addEventListener('resize', fit);
      go(0); q('[data-go="1"]').focus({ preventScroll: true }); return true;
    },
    close, get page() { return page; }, go, get answer() { return quiz && ASK[quiz.i] ? ASK[quiz.i].a(S.myPos()) : 0; }
  };
})(typeof window === 'undefined' ? globalThis : window);
