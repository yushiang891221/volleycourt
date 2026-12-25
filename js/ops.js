// 12-10 手機監控頁（ops.html）：每 60 秒讀 /api/ops（只給 Cloudflare Access 登入的使用者），只看不改。
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '—' : Number(n).toLocaleString('zh-TW'));
  const ago = (iso) => {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return '剛剛';
    if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
    if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
    return `${Math.floor(s / 86400)} 天前`;
  };
  const clock = (iso) => new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  const put = (id, html) => { $(`#${id} .body`).innerHTML = html; };
  const fail = (x) => `<p class="err">讀不到：${esc(x.error)}</p>`;
  const tile = (n, l) => `<div class="tile"><div class="n">${n}</div><div class="l">${esc(l)}</div></div>`;

  function draw(d) {
    const t = d.taipei;
    if (t.error) put('c-taipei', `<div class="state bad"><i></i>連不上</div>${fail(t)}`);
    else {
      const cls = !t.ok ? 'bad' : t.ms > 1500 ? 'warn' : 'ok';
      put('c-taipei', `<div class="state ${cls}"><i></i>${t.ok ? '正常' : '異常'}　<span class="mute">回應 ${t.ms} ms</span></div>
        <div class="tiles">${tile(num(d.online && d.online.full ? d.online.count : t.players), '線上人數')}${tile(num(t.rooms), '比賽中房間')}</div>`);
    }
    const o = d.online;
    if (!o) put('c-online', '<p class="mute">—</p>');
    else if (o.error) put('c-online', fail(o));
    else put('c-online', `<div class="state ok"><i></i>${num(o.count)} 人在線　<span class="mute">（大廳、練習、比賽都算）</span></div>
      <div class="chips">${o.list.map((p) => `<span class="chip"><b>${esc(p.name)}</b><small>Lv${p.lv}・${p.hours} 小時${p.st ? '・' + esc(p.st) : ''}</small></span>`).join('') || '<span class="mute">沒有人</span>'}</div>`);

    const c = d.lobby;
    if (!c) put('c-chat', '<p class="mute">—</p>');
    else if (c.error) put('c-chat', `<p class="mute">${esc(c.error)}</p>`);
    else put('c-chat', `${c.rooms.length ? `<p class="mute">自訂房間：${c.rooms.map((r) => `${esc(r.name || '#' + r.no)}（${r.count} 人）`).join('、')}</p>` : ''}
      <ul class="list">${c.chats.map((m) => `<li><div class="msg">${m.gm ? '<span class="tag main">管理員</span>' : ''}<b>${esc(m.name)}</b>：${esc(m.text)}</div><div class="meta">${clock(new Date(m.at).toISOString())}</div></li>`).join('') || '<li class="mute">這週還沒有留言</li>'}</ul>`);

    const y = d.today;
    if (y.error) put('c-today', fail(y));
    else put('c-today', `<div class="tiles">${tile(num(y.ranked), '積分賽場數')}${tile(num(y.records), '比賽紀錄（人次）')}${tile(num(y.active24h), '24 小時內上線')}${tile(num(y.newToday), '今天新帳號')}</div>`);

    const e = d.errors;
    if (e.error) put('c-errors', fail(e));
    else put('c-errors', `<div class="state ${e.fresh ? 'warn' : 'ok'}"><i></i>新錯誤 ${num(e.fresh)} 種</div>
      <ul class="list">${e.list.map((g) => `<li><div class="msg">${g.status === 'new' ? '<span class="tag new">新</span>' : ''}<span class="tag">${g.src === 'server' ? '伺服器' : '網頁'}</span>${esc(g.msg)}</div>
        <div class="meta">${num(g.hits)} 次・${num(g.users)} 人・${ago(g.last)}</div></li>`).join('') || '<li class="mute">沒有錯誤</li>'}</ul>`);

    const p = d.prod, dep = d.deploys;
    let html = `<div class="row"><span>正式站版本</span><b>${p.error ? '讀不到' : esc(p.ver || '—')}</b></div>`;
    if (dep.off) html += '<p class="mute">最近部署：還沒設定（Cloudflare 唯讀權杖）</p>';
    else if (dep.error) html += fail(dep);
    else html += `<ul class="list">${dep.list.map((x) => `<li><div class="msg"><span class="tag ${x.env === 'production' ? 'main' : ''}">${x.env === 'production' ? '正式' : x.branch === 'private-test' ? '測試' : esc(x.branch || '')}</span>${esc(x.commit)} ${esc(x.msg)}</div>
      <div class="meta">${clock(x.at)}・${esc(x.id)}</div></li>`).join('')}</ul>`;
    put('c-ver', html);
    $('#stamp').textContent = `更新：${clock(d.at)}（每 60 秒自動更新）`;
  }

  // 12-11 玩家留存（每 10 分鐘讀一次 /api/ops?stats=1，資料庫算好只回一小包）
  const pct = (a, b) => (b ? Math.round(a / b * 100) : null);
  const rate = (label, a, b, note) => { const v = pct(a, b);
    return `<div class="rate"><div class="top2"><span>${esc(label)}</span><b>${v == null ? '—' : v + '%'}</b></div>
      <div class="bar"><i style="width:${v || 0}%"></i></div><div class="note">${num(a)} / ${num(b)} 人${note ? '・' + esc(note) : ''}</div></div>`; };
  const cell = (a, b) => (b ? `${pct(a, b)}%<small> ${num(a)}</small>` : '—');
  const md = (d) => { const [, m, dd] = String(d).split('-'); return `${+m}/${+dd}`; };
  function drawStats(r) {
    if (!r) return put('c-keep', '<p class="mute">—</p>');
    if (r.error) return put('c-keep', `<p class="mute">${esc(r.error)}</p>`);
    const bk = r.buckets || [0, 0, 0, 0], bt = bk.reduce((a, b) => a + b, 0);
    const DEV = [['mobile', '手機／平板'], ['pc', '電腦'], ['both', '兩種都用']];
    const dv = r.devs || {};
    put('c-keep', `<div class="tiles">${tile(num(r.total), '總共玩過（有取名的帳號）')}${tile(num(r.act7), '最近 7 天有來')}${tile(num(r.act30), '最近 30 天有來')}${tile(num(r.act1), '今天有來')}</div>
      <div class="sub">留不留得住</div>
      ${rate('玩一天就沒再來', r.once, r.m3, '註冊滿 3 天的人')}
      ${rate('隔天有回來', r.d1, r.m1, '註冊滿 1 天的人')}
      ${rate('7 天後還有來', r.stay7, r.m7, '註冊滿 7 天的人')}
      ${rate('老玩家最近 7 天還在玩', r.loyal, r.m7, '註冊滿 7 天的人')}
      <div class="sub">每個人來過幾天</div>
      ${['1 天', '2～3 天', '4～7 天', '8 天以上'].map((l, i) => rate(l, bk[i], bt)).join('')}
      <div class="sub">手機和電腦${r.rec ? `<small>（${md(r.rec)} 起才開始記）</small>` : ''}</div>
      ${r.rec ? `<table class="tbl"><tr><th>裝置</th><th>人數</th><th>最近 7 天有來</th><th>新玩家隔天回來</th><th>新玩家有回來</th></tr>
        ${DEV.map(([k, l]) => { const x = dv[k] || { n: 0, act7: 0, newn: 0, newd1: 0, newback: 0 };
          return `<tr><td>${l}</td><td>${num(x.n)}</td><td>${cell(x.act7, x.n)}</td><td>${cell(x.newd1, x.newn)}</td><td>${cell(x.newback, x.newn)}</td></tr>`; }).join('')}</table>
        <p class="mute">「新玩家」＝開始記錄後才註冊、而且註冊滿 1 天的人</p>` : '<p class="mute">還沒有裝置紀錄（新版上線後玩家進大廳就會開始記）</p>'}
      <div class="sub">最近 14 天的新玩家</div>
      <table class="tbl"><tr><th>註冊日</th><th>新玩家</th><th>隔天回來</th><th>有回來</th><th>最近 3 天還在</th></tr>
        ${(r.cohorts || []).map((c) => `<tr><td>${md(c.d)}</td><td>${num(c.n)}</td><td>${c.d === r.today ? '—' : cell(c.d1, c.n)}</td><td>${cell(c.back, c.n)}</td><td>${cell(c.now, c.n)}</td></tr>`).join('') || '<tr><td colspan="5" class="mute">沒有新玩家</td></tr>'}</table>
      <p class="mute">另外登入了但沒取名就離開：${num(r.unnamed)} 人。以前沒有每天的上線紀錄，「來過幾天」是用註冊日、有打比賽的日子和最後上線日估的（會偏少），之後每天都會記。</p>`);
  }
  function drawDaily(r) {   // 12-24 每日任務
    if (!r || r.error) return put('c-daily', `<p class="mute">${esc(r?.error || '—')}</p>`);
    const list = (r.days || []).slice(-14).reverse();
    put('c-daily', list.length ? `<table class="tbl"><tr><th>日期</th><th>有領的人</th><th>三個都領完</th><th>發出金幣</th></tr>
      ${list.map((x) => `<tr><td>${md(x.d)}</td><td>${num(x.any)}</td><td>${cell(x.all, x.any)}</td><td>${num(x.coins)}</td></tr>`).join('')}</table>` : '<p class="mute">還沒有人領過</p>');
  }
  function drawShop(r) {   // 12-25 金幣商店
    if (!r || r.error) return put('c-shop', `<p class="mute">${esc(r?.error || '—')}</p>`);
    const NAME = { band6: '閃電頭帶', glasses4: '藍鏡面墨鏡', shoe11: '櫻花粉球鞋', shoe12: '夜光球鞋', dye2: '臉旁挑染', dye3: '瀏海換色', dye4: '內層染' }, days = (r.days || []).slice(-14).reverse(), items = Object.entries(r.items || {}).sort((a, b) => b[1] - a[1]);
    put('c-shop', days.length || items.length ? `<table class="tbl"><tr><th>日期</th><th>有買的人</th><th>賣幾件</th><th>花掉金幣</th></tr>
      ${days.map((x) => `<tr><td>${md(x.d)}</td><td>${num(x.people)}</td><td>${num(x.sold)}</td><td>${num(x.coins)}</td></tr>`).join('')}</table>
      <div class="sub">每件總共賣幾個</div><table class="tbl">${items.map(([k, n]) => `<tr><td>${esc(NAME[k] || k)}</td><td>${num(n)}</td></tr>`).join('')}</table>` : '<p class="mute">還沒有人買過</p>');
  }
  let statsAt = 0;
  async function loadStats() {
    statsAt = Date.now();
    try {
      const r = await fetch('/api/ops?stats=1', { cache: 'no-store', credentials: 'same-origin' });
      if (r.ok) { const d = await r.json(); drawStats(d.retention); drawDaily(d.daily); drawShop(d.shop); }
    } catch { statsAt = 0; }
  }

  let busy = false;
  async function load() {
    if (busy) return; busy = true; $('#refresh').classList.add('spin');
    try {
      const r = await fetch('/api/ops', { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 403) { $('#stamp').textContent = '沒有權限：請用你的信箱登入（Cloudflare Access）後重新整理'; return; }
      if (r.redirected || !(r.headers.get('content-type') || '').includes('json')) throw new Error('登入頁');
      draw(await r.json());
      if (Date.now() - statsAt > 600e3) loadStats();
    } catch (err) {
      /* 12-12 使用者「手機管理系統 讀取失敗」：Access 登入過期時 /api/ops 被轉去登入頁（跨網域）→ fetch 失敗或拿到網頁不是 JSON。
         這種情況重試也沒用，要整頁重新整理才會重新登入 → 顯示「點這裡重新登入」 */
      const st = $('#stamp'); st.textContent = `讀取失敗（${err.message}）：多半是登入過期，`;
      const a = document.createElement('a'); a.href = '/ops.html?re=' + Date.now(); a.textContent = '點這裡重新登入'; a.style.cssText = 'color:#f5c542;text-decoration:underline'; st.appendChild(a);
    }
    finally { busy = false; $('#refresh').classList.remove('spin'); }
  }
  $('#refresh').addEventListener('click', load);
  // 12-15 使用者「可以讓手機監控也可以回訊息嗎」：大廳留言卡片的輸入框 → POST /api/ops → 台北用你的遊戲暱稱發到大廳
  $('#say').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const box = $('#say-text'), btn = $('#say button'), msg = $('#say-msg'), text = box.value.trim();
    if (!text) return;
    const show = (t, bad) => { msg.hidden = false; msg.textContent = t; msg.className = 'say-msg' + (bad ? ' bad' : ''); };
    btn.disabled = true;
    try {
      const r = await fetch('/api/ops', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Ops-Req': '1' }, body: JSON.stringify({ text }) });
      const d = await r.json().catch(() => ({ error: r.status === 403 ? '登入過期，請重新整理' : '送不出去' }));
      if (!r.ok || d.error) show(d.error || '送不出去', true);
      else { box.value = ''; show(d.notice ? '公告已發出' : '已送出'); setTimeout(() => { msg.hidden = true; }, 3000); load(); }
    } catch { show('送不出去：多半是登入過期，請重新整理', true); }
    finally { btn.disabled = false; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  load();
})();
