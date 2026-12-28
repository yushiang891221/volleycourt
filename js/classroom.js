/* 排球小教室（12-23 使用者）：練習模式選單的第四張卡，點了才下載。
   這裡只有字、按鈕、翻頁、小測驗；場上的人、球、鏡頭在 src/gym/game/13-z-classroom.js（globalThis.VBClassStage）。
   五課：輪轉、位置、防守範圍、球路、規則（使用者看過第一課說「可以，照這樣做後面四課」）。每頁一句話，按了就看到動畫。
   規則都問遊戲：誰去接、怎麼補位、舉球點、界內界外由場景那邊回答，這裡不寫死。 */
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
  let S, box, cur = null, page = 0, run = 0, timers = [], onClose = null, quiz = null, lastFocus = null, play = null;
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

  const PAGES = [   // 第一課：輪轉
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
    { quiz: () => [
      { q: '我們搶到發球權。你會轉到幾號位？', set: () => S.reset(0), a: () => (S.myPos() + 4) % 6 + 1, ok: '對，順時針轉一格', no: '順時針轉一格，看地上的箭頭', turn: true },
      { q: '我們發球，又得分。你現在站幾號位？', set: () => S.reset(2), a: () => S.myPos(), ok: '對，自己發球得分不用轉', no: '自己發球得分不用轉' },
      { q: '我們搶到發球權。現在站幾號位的人要發球？', set: () => S.reset(4), a: () => 2, ok: '對，2 號位轉到 1 號位，由他發球', no: '轉一格以後到 1 號位的人發球', turn: true }
    ] }
  ];

  // ---- 第二課：位置
  const roleTags = () => S.tags('role', { S: ROLE.S[0], OH: ROLE.OH[0], MB: ROLE.MB[0], OPP: ROLE.OPP[0] });
  const BASE = [[6.8, -3], [2.2, -3], [2.2, 0], [2.2, 3], [6.8, 3], [7.4, 0]];   // 站反的示範只改其中兩個人，其他照比賽的基本站位（檢查會比對）
  const swap = o => BASE.map((q, i) => o[i + 1] || q);
  const RUN = { recv: ['接發球', '會接球的人站後面，舉球員不接'], attack: ['進攻', '舉球員到網前，攻擊手退開準備助跑'], defense: ['防守', '前排攔網，後排各守一塊'] };
  let turns = 0;
  const setterAt = () => { for (let n = 1; n <= 6; n++) if (S.role(n) === 'S') return n; return 0; };
  const POSITION = [
    { t: '發球前照號位站', s: '接發球時，前後和左右的順序不能站反。',
      in() { S.reset(0); S.marks({}); say('看三種站法'); keys(btn('ok', '站對了') + btn('fb', '前後站反') + btn('lr', '左右站反')); later(() => this.key('ok'), 0.8); },
      key(k) {
        const v = { ok: [{}, [], '前排在前，後排在後'], fb: [{ 5: [2.4, 3.4], 4: [5.6, 2.4] }, [4, 5], '5 號位跑到 4 號位前面，犯規'], lr: [{ 3: [2.4, -3.5], 2: [2.0, -1.2] }, [2, 3], '3 號位跑到 2 號位右邊，犯規'] }[k];
        if (!v) return; cancel(); lit(k); S.shot('top'); S.rings([]); S.place(swap(v[0])); say(v[2], k === 'ok' ? 'ok' : 'no');
        if (v[1].length) later(() => { S.rings(v[1]); S.blow(); }, 1.6);
      } },
    { t: '接發球怎麼站', s: '會接球的人排在後面，舉球員不接第一球。',
      in() { S.reset(0); S.marks({ nums: false }); roleTags(); say('看大家站好'); keys(btn('go', '看一球', 'main')); later(() => { S.form('recv'); }, 0.6); later(() => this.key('go'), 3.4); },
      key(k) {
        if (k !== 'go') return; cancel(); S.reset(0); S.form('recv', true); lit('go'); say('對方發球');
        S.play('recvBall', [], { touch: n => say(['接球：傳到舉球員那裡', '舉球員跑到網前舉', '前排攻擊'][n - 1]), done: () => { lit(null); S.form('recv'); S.shot('top'); say('再看一次也可以'); } });
      } },
    { t: '跑位模式', s: '對方拋球離手後，就能換到拿手的位置。',
      in() { turns = 0; S.reset(0); S.marks({ nums: false }); roleTags(); this.draw(); later(() => this.key('all'), 1.0); },
      draw() { keys(btn('all', '連著看一次', 'main') + btn('turn', '換下一輪') + '<div class="cls-row">' + Object.keys(RUN).map(k => btn(k, RUN[k][0])).join('') + '</div>'); say(`這一輪，舉球員在 ${setterAt()} 號位`); },
      key(k) {
        if (k === 'turn') { cancel(); turns = (turns + 1) % 6; S.shot('top'); S.spots('base'); S.turn(); this.draw(); lit('turn'); later(() => this.key('all'), 2.6); return; }
        if (k === 'all') { cancel(); S.shot('top'); lit('all'); S.spots('base'); say(`這一輪，舉球員在 ${setterAt()} 號位`); ['recv', 'attack', 'defense'].forEach((m, i) => later(() => this.run(m), 1.6 + i * 3)); return; }
        if (RUN[k]) { cancel(); this.run(k); }
      },
      run(m) { S.shot('top'); lit(m); S.form(m); say(`${RUN[m][0]}：${RUN[m][1]}`); } },
    { quiz: () => [
      { q: '你站 4 號位。接發球時，誰一定要站在你後面？', set: () => { S.reset(0); S.tags('me', { me: '你' }); }, a: () => 5, ok: '對，5 號位要在 4 號位後面', no: '看同一邊的後排是幾號' },
      { q: '你是前排的舉對。防守時要跑到幾號位？', set: () => { S.reset(0); S.tags('me', { me: '你' }); }, a: () => 2, ok: '對，舉對守右前方', no: '舉對在右邊攻擊，也在右邊防守', after: () => S.form('defense') },
      { q: '前排的中間手，防守時站幾號位？', set: () => { S.reset(1); roleTags(); }, a: () => 3, ok: '對，站中間才能往兩邊攔', no: '他要往左右兩邊去攔網', after: () => S.form('defense') }
    ] }
  ];

  // ---- 第三課：防守範圍
  // 照使用者 12-23 給的參考圖「攔直線、守斜線」（對方 4 號位打）。S.threat(-1)＝對方 4 號位、1＝對方 2 號位
  const defend = (side, now) => { S.reset(0); S.threat(side, now); };
  const PART = {
    b: ['雙人攔網', '雙人攔網：封住直線到 6 號位的扣球'], f: ['前排大砲', '前排大砲：守小斜線和 3、4 號位小球'], c: ['後排中間手', '後排中間手：守 4、5 號位斜線和地中海區'],
    m: ['後排大砲', '後排大砲：守大斜線和場地後方 TOUCH'], n: ['後排舉球員', '後排舉球員：守 1、2 號位小球和 TOUCH']
  };
  const BALLS = { cross: '打斜線：斜線那邊的後排去接', small: '打小球：沒攔網的前排去接', tip: '吊過攔網：直線那邊的後排去接', touch: 'TOUCH 往後飛：後排大砲去接' };
  const MIDDLE = { ...BALLS, cross: '打兩邊：那一邊的後排去接', tip: '吊中間：旁邊的後排往前接' };
  const DEFENSE = [
    { t: '攔直線、守斜線', s: '攔網封住直線，其他四個人守剩下的球。',
      in() { defend(-1); S.marks({ nums: false }); roleTags(); S.paint(); say('紅色是攔網封住的，斜紋是誰去撿漏過來的球'); keys(Object.keys(PART).map(k => btn(k, PART[k][0])).join('') + btn('all', '全部', 'main')); lit('all'); },
      key(k) { cancel(); lit(k); if (k === 'all') { S.paint(); S.rings([]); say('紅色是攔網封住的，斜紋是誰去撿漏過來的球'); } else if (PART[k]) { S.rings(S.paint(k), '#FFB81C'); say(PART[k][1]); } } },
    { t: '這球誰去接', s: '球落在誰的範圍，就由誰去接。',
      in() { defend(-1, true); S.marks({ nums: false }); roleTags(); S.paint(); keys(btn('go', '換一球', 'main')); say('點自己半場的地板，看誰去接'); later(() => this.ball(...S.demo('cross')), 1.6); },
      key(k) { if (k === 'go') this.ball(1.6 + Math.random() * 6.8, -3.8 + Math.random() * 7.6); },
      floor(p) { if (p && p[0] > 0.3 && p[0] < 8.9 && Math.abs(p[1]) < 4.4) this.ball(...p); },
      ball(d, L) {
        cancel(); defend(-1, true); S.paint(); lit('go'); const z = S.zone(d, L), end = z === 'm' && S.shut(d, L) ? BALLS.touch : `${PART[z][0]}守這一塊，他去接`; say('對方打過來');
        S.play('ball', [d, L], { cam: null, touch: n => { if (n === 2) say(end); }, done: () => { lit(null); S.threat(-1); say('點自己半場的地板，看誰去接'); } });
      } },
    { t: '對方從哪裡打', s: '攔網換地方，其他人的範圍也跟著換。',
      in() { defend(-1, true); S.marks({ nums: false }); roleTags(); keys(btn('r', '對方 4 號位打') + btn('one', '中間打，單人攔網') + btn('three', '中間打，三人攔網') + btn('l', '對方 2 號位打')); say('選對方從哪裡打'); later(() => this.key('r'), 1.0); },
      key(k) {
        const v = { l: 1, one: 0, three: 0, r: -1 }[k], n = k === 'three' ? 3 : 1; if (v == null) return; cancel(); S.wipe(); S.shot('top'); roleTags(); lit(k); S.threat(v, false, n); S.paint(); say(v ? '先站好，再看球怎麼來' : n === 3 ? '前排三個人都攔，兩邊後排往前守' : '中間手一個人攔，兩邊前排退下來');
        const list = Object.keys(BALLS).filter(b => S.demo(b)), next = i => { const b = list[i]; if (!b) { say('換一邊看看'); return; } say((v ? BALLS : MIDDLE)[b]); S.play('ball', S.demo(b), { cam: null, done: () => { S.threat(v, false, n); later(() => next(i + 1), 1.0); } }); };
        later(() => next(0), 2.6);
      } },
    { quiz: () => [[7.6, 2.6, '大斜線是後排大砲守的'], [2.0, 2.8, '小球是沒攔網的前排守的'], [3.6, -2.8, '攔網後面的小球，直線那邊的後排守']].map(([d, L, no]) => ({
      q: '球會落在黃圈。誰去接？', opts: ['f', 'c', 'm', 'n'].map(k => [k, PART[k][0]]), set: () => { defend(-1, true); roleTags(); S.at(d, L); }, a: () => S.zone(d, L), ok: '對，這一塊是他守的', no, after: () => S.play('ball', [d, L], { cam: null, done: () => S.threat(-1) }) })) }
  ];

  // ---- 第四課：球路
  const SETS = { high: ['4 號位高球', '飛得高，攻擊手有時間準備'], flat: ['4 號位平球', '又平又快，攔網來不及過去'], quick: ['快攻', '最快，球一離手就打'], back: ['背舉', '往後舉給右邊的舉對'], pipe: ['後排攻擊', '後排的人從三米線後面跳起來打'] };
  const HITS = { line: ['直線', '沿著邊線打，從攔網旁邊過'], cross: ['斜線', '往對角打，場地最長'], tip: ['吊球', '輕輕放到攔網後面'] };
  const SERVES = { float: ['飄球', '球不轉，會左右晃，不好接'], jump: ['跳發', '球轉得快，又重又往下掉'] };
  const showBalls = (map, play, idle) => ({
    draw() { keys(Object.keys(map).map(k => btn(k, map[k][0])).join('') + btn('all', '全部看一次', 'main')); },
    key(k) {
      const list = k === 'all' ? Object.keys(map) : map[k] ? [k] : null; if (!list) return; cancel(); const r = run; let i = 0;
      const next = () => { if (r !== run || !S.on) return; if (i >= list.length) { lit(null); say(idle); return; } const m = list[i++]; lit(m); say(`${map[m][0]}：${map[m][1]}`); play(m, () => later(next, 0.6)); };
      next();
    }
  });
  const timed = (r) => { q('.cls-fly').textContent = `${r.fly.toFixed(1)} 秒`; };
  const PATHS = [
    { t: '舉球的球路', s: '越高越好打，越平越快、越難攔。', ...showBalls(SETS, (m, done) => { S.reset(0); S.form('defense', true); S.play('set', [m], { done }); }, '點一種球再看一次'),
      in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); S.shot('wide'); this.draw(); say('黃線是球飛的路線'); later(() => this.key('all'), 1.4); } },
    { t: '調調看高低', s: '拉一拉，看球飛多久。', v: 60,
      in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); S.shot('wide'); say('往左低，往右高'); keys(`<label class="cls-slide"><span>低</span><input type="range" min="0" max="100" value="${this.v}" aria-label="舉球高低"><span>高</span></label><b class="cls-fly"></b>` + btn('go', '再看一次', 'main')); later(() => this.key('go'), 1.2); },
      slide(v) { this.v = +v; this.key('go'); },
      key(k) { if (k !== 'go') return; cancel(); S.reset(0); S.form('defense', true); timed(S.play('height', [this.v / 100], { done: () => say('往左低，往右高') })); say(this.v < 35 ? '低：攔網來不及，攻擊手也要很快' : this.v > 70 ? '高：好打，攔網也有時間站好' : '中間：兩邊都有一點時間'); } },
    { t: '扣球的球路', s: '先看攔網站哪裡，再打空的地方。', ...showBalls(HITS, (m, done) => { S.reset(0); S.form('defense', true); S.play('hit', [m], { done }); }, '點一種球再看一次'),
      in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); S.shot('path'); this.draw(); say('白衣服的人在攔網'); later(() => this.key('all'), 1.4); } },
    { t: '發球的球路', s: '飄球會晃，跳發又快又重。', ...showBalls(SERVES, (m, done) => { S.reset(0); S.spots('base', true); S.play('serve', [m], { done }); }, '點一種球再看一次'),
      in() { S.reset(0); S.spots('base', true); S.marks({ nums: false }); S.shot('behind'); this.draw(); say('黃線是球飛的路線'); later(() => this.key('all'), 1.4); } },
    { quiz: () => [
      { q: '這是哪一種舉球？', opts: ['high', 'quick', 'back'].map(k => [k, SETS[k][0]]), set() { S.reset(0); S.form('defense', true); S.play('set', ['back']); }, a: () => 'back', ok: '對，球往舉球員背後飛', no: '看球往舉球員的前面還是後面飛' },
      { q: '攔網擋住直線。你該打哪裡？', opts: [['line', '直線'], ['cross', '斜線']], set() { S.reset(0); S.form('defense', true); S.shot('path'); }, a: () => 'cross', ok: '對，打沒有人擋的斜線', no: '直線有人擋，打另一邊', after: () => S.play('hit', ['cross']) },
      { q: '這是哪一種發球？', opts: Object.keys(SERVES).map(k => [k, SERVES[k][0]]), set() { S.reset(0); S.spots('base', true); S.play('serve', ['float']); }, a: () => 'float', ok: '對，球會左右晃', no: '看球有沒有左右晃' }
    ] }
  ];

  // ---- 第五課：規則（只教這個遊戲真的會判的）
  const foul = t => { say(t, 'no'); S.blow(); };
  const ruled = play => ({ key(k) { cancel(); lit(k); S.rings([]); S.reset(0); play(k, () => lit(null)); } });
  const WIN = { a: [15, 10, true, '到 15 分，也贏 2 分以上，贏了'], b: [15, 14, false, '只贏 1 分，還要繼續打'], c: [17, 15, true, '贏 2 分了，這局結束'] };
  const RULES = [
    { t: '最多碰三下', s: '接、舉、攻，第三下要把球打過去。', ...ruled((k, end) => {
        S.form('defense', true); S.play('three', [k === 'ok' ? 3 : 4], { touch: n => { if (n === 4) foul('第 4 下：犯規'); else say(['第 1 下：接', '第 2 下：舉', k === 'ok' ? '第 3 下：打過去' : '第 3 下：還沒過網'][n - 1]); }, done: end });
      }), in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); say('數一數碰了幾下'); keys(btn('ok', '三下過網') + btn('no', '碰了四下')); later(() => this.key('ok'), 1.4); } },
    { t: '不能自己連碰', s: '同一個人不能連續碰兩下，攔網碰到的不算。', ...ruled((k, end) => {
        S.form('defense', true); if (k === 'no') S.play('twice', [], { touch: n => { if (n === 2) { S.rings([6]); foul('同一個人連碰兩下：犯規'); } else say('碰第 1 下'); }, done: end });
        else S.play('blockTwice', [], { touch: n => { if (n === 2) say('攔網碰到，不算一下'); if (n === 3) say('攔網的人可以再碰', 'ok'); }, done: end });
      }), in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); say('看兩種情況'); keys(btn('no', '自己連碰') + btn('ok', '攔網後再碰')); later(() => this.key('no'), 1.4); } },
    { t: '界內還是出界', s: '球碰到線就算界內。',
      in() { S.reset(0); S.form('defense', true); S.marks({ nums: false }); S.shot('far'); say('點對面的地板，看算不算界內'); keys(btn('in', '壓到線') + btn('out', '線外面')); later(() => this.key('in'), 1.6); },
      key(k) { if (k === 'in') this.ball(-6.0, -4.56, k); else if (k === 'out') this.ball(-6.6, -5.1, k); },
      floor(p) { if (p && p[0] < -1.2) this.ball(p[0], p[1], null); },
      ball(d, L, k) { cancel(); lit(k); S.reset(0); S.form('defense', true); say('看球落在哪裡'); let r; r = S.play('land', [d, L], { done: () => { lit(null); say('點對面的地板，看算不算界內'); } }); later(() => { S.blow(); say(r.inside ? '界內，我們得分' : '出界，對方得分', r.inside ? 'ok' : 'no'); }, r.dur - 1.55); } },
    { t: '後排不能做的事', s: '後排不能攔網，攻擊要在三米線後面起跳。', ...ruled((k, end) => {
        S.spots('base', true); S.rings([6], '#FFB81C');
        if (k === 'block') S.play('backBlock', [], { touch: n => { if (n === 2) { S.rings([6]); foul('後排攔網：犯規'); } }, done: end });
        else S.play('backHit', [k === 'ok'], { touch: n => { if (n === 2) { if (k === 'ok') say('線後面起跳：可以', 'ok'); else { S.rings([6]); foul('線前面起跳：犯規'); } } }, done: end });
        say('黃圈是後排的 6 號位');
      }), in() { S.reset(0); S.spots('base', true); S.marks({ nums: false }); say('看三種情況'); keys(btn('block', '後排攔網') + btn('no', '線前面起跳') + btn('ok', '線後面起跳')); later(() => this.key('block'), 1.4); } },
    { t: '怎麼算贏', s: '先打到 15 分，而且要贏對方 2 分。',
      in() { S.reset(0); S.spots('base', true); S.marks({ nums: false }); S.shot('top'); say('自訂房間可以選 15、20、25 分'); keys(Object.keys(WIN).map(k => btn(k, `${WIN[k][0]}：${WIN[k][1]}`, 'num')).join('')); },
      key(k) { const w = WIN[k]; if (!w) return; cancel(); lit(k); say(w[3], w[2] ? 'ok' : ''); if (w[2]) S.blow(); } },
    { quiz: () => [
      { q: '球壓在邊線上，算什麼？', opts: [['in', '界內'], ['out', '出界']], set() { S.reset(0); S.form('defense', true); S.play('land', [-6.0, -4.56]); }, a: () => 'in', ok: '對，碰到線就算界內', no: '球碰到線就算界內' },
      { q: '幾號位的人不能攔網？點一個。', set() { S.reset(0); S.spots('base', true); S.marks({}); }, a: () => [1, 5, 6], ok: '對，後排不能攔網', no: '前排可以攔，後排不行' },
      { q: '比數 15：14，這局結束了嗎？', opts: [['yes', '結束了'], ['no', '還沒']], set() { S.reset(0); S.spots('base', true); }, a: () => 'no', ok: '對，要贏 2 分才結束', no: '只贏 1 分，還要繼續打' }
    ] }
  ];

  const LESSONS = [
    { id: 'rotation', t: '輪轉', s: '六個號位、什麼時候轉、誰發球', pages: PAGES },
    { id: 'position', t: '位置', s: '接發球怎麼站、換到拿手的位置', pages: POSITION },
    { id: 'defense', t: '防守範圍', s: '這球誰去接、怎麼補位', pages: DEFENSE },
    { id: 'path', t: '球路', s: '舉球、扣球、發球怎麼飛', pages: PATHS },
    { id: 'rule', t: '規則', s: '什麼會被吹犯規、怎麼算贏', pages: RULES }
  ];
  const read = k => { try { return localStorage.getItem('vb.class.' + k) === '1'; } catch (_) { return false; } };

  // 小測驗（每一課最後一頁）：{ q 題目, set 擺好場景, a 答案, opts 選項（沒有＝點號位）, ok／no 答對答錯說什麼, turn 答完轉一格, after 答完演一次 }
  const six = () => '<div class="cls-pos">' + [4, 3, 2, 5, 6, 1].map(k => btn(k, k)).join('') + '</div>';
  function ask() {
    cancel(); S.wipe(); const Q = quiz.list[quiz.i]; S.shot('top');
    if (!Q) {
      S.spots('base', true); S.reset(0); S.marks({}); S.tags('me', { me: '你' }); q('.cls-text').textContent = `答對 ${quiz.ok} 題，共 ${quiz.list.length} 題`; say('這一課上完了', 'ok'); quiz.lock = true;
      try { localStorage.setItem('vb.class.' + cur.id, '1'); } catch (_) { /* 存不了就算了 */ }
      const nx = LESSONS[LESSONS.indexOf(cur) + 1]; if (play && cur.id === 'position') { keys(btn('play', '去配對', 'main') + btn('again', '再上一次')); return; }   // 第一次打 6 對 6 先來看站位：兩課看完就回去配對
      keys((nx ? btn('more', '下一課', 'main') : '') + btn('list', '回課程', nx ? '' : 'main') + btn('again', '再上一次')); return;
    }
    S.spots('base', true); S.marks({ nums: !Q.opts }); S.tags('me', { me: '你' }); quiz.miss = false; quiz.lock = false; Q.set();
    q('.cls-text').textContent = Q.q; say(Q.opts ? `第 ${quiz.i + 1} 題，選一個` : `第 ${quiz.i + 1} 題，點地上的號碼回答`); keys(Q.opts ? Q.opts.map(o => btn(...o)).join('') : six());
  }
  function answer(n) {
    const Q = quiz.list[quiz.i]; if (!Q || quiz.lock || (Q.opts ? !Q.opts.some(o => o[0] === n) : !(n >= 1 && n <= 6))) return;
    cancel(); lit(n); const cell = i => Q.opts ? [] : [i - 1], a = Q.a();
    if (![].concat(a).includes(n)) { quiz.miss = true; if (!Q.opts) S.marks({ bad: n - 1, arrows: !!Q.turn }); say(Q.no, 'no'); later(() => { lit(null); if (!Q.opts) S.marks({ arrows: !!Q.turn }); }, 1.4); return; }
    quiz.lock = true; if (!quiz.miss) quiz.ok++; quiz.i++; if (!Q.opts) S.marks({ hi: cell(n) }); say(Q.ok, 'ok');
    if (Q.turn) later(() => S.turn(), 0.5); if (Q.after) later(() => Q.after(), 0.5);
    later(() => keys(btn('next', quiz.i < quiz.list.length ? '下一題' : '看結果', 'main')), Q.turn || Q.after ? 2.4 : 0.8);
  }
  const QUIZ = { t: '換你試試', s: '', in() { quiz = { i: 0, ok: 0, miss: false, list: cur.pages[page].quiz() }; ask(); },
    key(k) { if (k === 'play') play(); else if (k === 'next') ask(); else if (k === 'again') go(0); else if (k === 'list') home(); else if (k === 'more') start(LESSONS.indexOf(cur) + 1); else answer(/^\d$/.test(k) ? +k : k); }, pick(n) { answer(n); } };
  const P = () => cur ? (cur.pages[page].quiz ? QUIZ : cur.pages[page]) : LIST;

  // 課程選單：鏡頭在場邊慢慢看全場
  const LIST = { in() {}, key(k) { const i = LESSONS.findIndex(l => l.id === k); if (i >= 0) start(i); }, pick(n) { if (n <= LESSONS.length) start(n - 1); } };
  function start(i) { cur = LESSONS[i]; q('.cls-eye').textContent = `LESSON ${i + 1}`; box.dataset.view = 'lesson'; q('.cls-back span').textContent = '課程'; go(0); }
  function home() {
    cancel(); S.wipe(); S.stop(); cur = null; page = 0; box.dataset.view = 'list'; q('.cls-back span').textContent = '練習模式'; q('.cls-eye').textContent = 'CLASSROOM'; q('h2').textContent = '排球小教室'; q('.cls-text').textContent = '';
    S.spots('base', true); S.reset(0); S.marks({}); S.tags('me', { me: '你' }); S.shot('top');
    keys(LESSONS.map((l, i) => `<button type="button" data-k="${l.id}" class="cls-les${read(l.id) ? ' did' : ''}"><i>${i + 1}</i><b>${l.t}</b><small>${l.s}</small></button>`).join(''));
  }

  function go(n) {
    if (!cur || n < 0 || n >= cur.pages.length) return;
    cancel(); S.wipe(); S.stop(); page = n; const C = P();
    q('h2').textContent = C.t; q('.cls-text').textContent = C.s; q('.cls-dots').innerHTML = cur.pages.map((_, i) => `<i class="${i === n ? 'on' : i < n ? 'did' : ''}"></i>`).join('');
    q('[data-go="-1"]').disabled = n === 0; q('[data-go="1"]').hidden = n === cur.pages.length - 1;
    S.marks({}); S.spots('base', true); S.tags('me', { me: '你' }); S.shot('top'); C.in();
  }
  function close() {
    if (!box || box.hidden) return; cancel(); S.close(); box.hidden = true; document.body.classList.remove('cls-on');
    removeEventListener('keydown', onKey, true); removeEventListener('keyup', eat, true); removeEventListener('resize', fit);
    const f = onClose; onClose = null; f?.(); lastFocus?.focus?.({ preventScroll: true });
  }
  const eat = e => { e.stopImmediatePropagation(); };
  function onKey(e) {   // 上課中遊戲的按鍵全部不作用；Tab、空白、Enter 留給按鈕
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { e.preventDefault(); if (cur) home(); else close(); } else if (e.target.type === 'range') return; else if (e.key === 'ArrowRight') go(page + 1); else if (e.key === 'ArrowLeft') go(page - 1);
    else if (/^[1-6]$/.test(e.key)) P().pick?.(+e.key);
  }
  const fit = () => S.off(innerWidth > innerHeight ? 0.15 : 0);

  function build() {
    const css = document.createElement('style'); css.textContent = `
      body.cls-on > :not(#cls):not(script):not(style):not(:has(canvas)) { visibility: hidden !important; }
      body.cls-on :is(#walk-ui, .pt-menu, #touch-ui, #vpad, #joy, #joy-zone, .walk-top, #room-chat, #wk-keys, .sta, .rc-fab) { visibility: hidden !important; }
      #cls { position: fixed; inset: 0; z-index: 160; color: #FFF4DF; font: 700 17px/1.5 'Noto Sans TC', system-ui, sans-serif; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
      #cls[hidden] { display: none; }
      #cls::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 46vw; pointer-events: none; background: linear-gradient(90deg, rgba(11,27,58,.94) 0, rgba(11,27,58,.84) 60%, rgba(11,27,58,0)); }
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
      #cls[data-view="list"] :is(.cls-nav, .cls-text, .cls-say) { display: none; }
      #cls[data-view="list"] .cls-keys { flex-direction: column; margin-bottom: auto; width: 100%; }
      .cls-keys .cls-les { display: grid; grid-template-columns: 58px 1fr; column-gap: 14px; align-items: center; text-align: left; width: min(100%, 470px); padding: 9px 26px 9px 0; }
      .cls-les i { grid-row: 1 / 3; align-self: stretch; margin: -9px 0; display: grid; place-items: center; background: #D8583A; font: 400 30px/1 Anton, sans-serif; } .cls-les.did i { background: #1E9489; }
      .cls-les b { font-size: 24px; line-height: 1.25; } .cls-les small { font-size: 15px; font-weight: 700; opacity: .85; line-height: 1.35; }
      .cls-row { display: flex; gap: 10px; flex-basis: 100%; } .cls-keys button.num { font: 400 26px/1 Anton, sans-serif; }
      .cls-slide { display: flex; align-items: center; gap: 14px; font-size: 20px; flex-basis: 100%; } .cls-slide input { width: 260px; height: 40px; accent-color: #FFB81C; cursor: pointer; touch-action: none; } .cls-fly { align-self: center; font: 400 30px/1 Anton, sans-serif; color: #FFB81C; min-width: 92px; }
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
        .cls-keys .cls-les { grid-template-columns: 38px 1fr; padding: 3px 14px 3px 0; min-height: 40px; width: min(100%, 300px); } .cls-les i { margin: -3px 0; font-size: 19px; } .cls-les b { font-size: 15px; } .cls-les small { font-size: 10.5px; }
        .cls-row { gap: 6px; } .cls-keys button.num { font-size: 17px; } .cls-slide { font-size: 13px; gap: 8px; } .cls-slide input { width: 150px; height: 34px; } .cls-fly { font-size: 19px; min-width: 56px; }
        .cls-nav { gap: 9px; } .cls-nav button { padding: 6px 14px; min-height: 38px; font-size: 13px; } .cls-dots { gap: 4px; } .cls-dots i { width: 9px; height: 5px; } .cls-tag { font-size: 11px; padding: 1px 7px; }
      }
      @media (orientation: portrait) {
        #cls::before { width: auto; inset: auto 0 0 0; height: 46vh; background: linear-gradient(0deg, rgba(11,27,58,.95) 70%, rgba(11,27,58,0)); }
        .cls-side { width: auto; inset: auto 0 0 0; height: 44vh; padding: 14px 20px 18px; gap: 9px; } #cls h2 { font-size: 28px; } .cls-text { font-size: 16px; }
      }`;
    document.head.appendChild(css);
    box = document.createElement('section'); box.id = 'cls'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '排球小教室');
    box.innerHTML = '<div class="cls-side"><button type="button" class="cls-back" data-go="x"><i></i><span>練習模式</span></button><span class="cls-eye"></span><h2></h2><p class="cls-text"></p><p class="cls-say" role="status"></p><div class="cls-keys"></div>'
      + '<nav class="cls-nav"><button type="button" data-go="-1">上一頁</button><span class="cls-dots"></span><button type="button" data-go="1">下一頁</button></nav></div>';
    box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) { if (b.dataset.go === 'x') { if (cur) home(); else close(); } else if (b.dataset.go) go(page + +b.dataset.go); else if (b.dataset.k) P().key(b.dataset.k); return; }
      if (!e.target.closest('.cls-side')) { const C = P(), n = C.pick && S.pick(e.clientX, e.clientY); if (n) C.pick(n); if (C.floor) C.floor(S.spotAt(e.clientX, e.clientY)); }
    });
    box.addEventListener('change', e => { if (e.target.type === 'range') P().slide?.(e.target.value); });
    for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(box);
  }
  root.VBClassroom = {
    open(done, toPlay = null) {   // toPlay＝第一次打 6 對 6 帶過來的：直接從「輪轉」開始，看完「位置」按「去配對」
      S = root.VBClassStage; if (!S || (box && !box.hidden)) return false;
      if (!S.open(innerWidth > innerHeight ? 0.15 : 0)) return false;
      if (!box) build(); play = toPlay; onClose = done || null; lastFocus = document.activeElement; box.hidden = false; document.body.classList.add('cls-on');
      addEventListener('keydown', onKey, true); addEventListener('keyup', eat, true); addEventListener('resize', fit);
      if (play) { start(0); return true; }
      home(); q('.cls-les').focus({ preventScroll: true }); return true;
    },
close, go, home, start, get page() { return page; }, lessons: LESSONS.map(l => [l.id, l.pages.length]), get answer() { return quiz && quiz.list[quiz.i] ? [].concat(quiz.list[quiz.i].a())[0] : 0; }, get last() { return quiz && !quiz.list[quiz.i]; }
  };
})(typeof window === 'undefined' ? globalThis : window);
