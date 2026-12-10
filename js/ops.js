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
        <div class="tiles">${tile(num(t.players), '線上人數')}${tile(num(t.rooms), '比賽中房間')}</div>`);
    }
    const o = d.online, lb = d.lobby && !d.lobby.error ? d.lobby : null;
    const where = new Map((lb ? lb.players : []).map((p) => [p.name, p.status]));   // 台北伺服器知道的：大廳中／房間裡／比賽中
    if (!o) put('c-online', '<p class="mute">—</p>');
    else if (o.error) put('c-online', fail(o));
    else put('c-online', `<div class="state ok"><i></i>${num(o.count)} 人登入中　<span class="mute">（大廳、練習、比賽都算）</span></div>
      <div class="chips">${o.list.map((p) => `<span class="chip"><b>${esc(p.name)}</b><small>Lv${p.lv}・${p.hours} 小時${where.has(p.name) ? '・' + esc(where.get(p.name)) : ''}</small></span>`).join('') || '<span class="mute">沒有人</span>'}</div>`);

    const c = d.lobby;
    if (!c) put('c-chat', '<p class="mute">—</p>');
    else if (c.error) put('c-chat', `<p class="mute">${esc(c.error)}</p>`);
    else put('c-chat', `${c.rooms.length ? `<p class="mute">自訂房間：${c.rooms.map((r) => `${esc(r.name || '#' + r.no)}（${r.count} 人）`).join('、')}</p>` : ''}
      <ul class="list">${c.chats.map((m) => `<li><div class="msg"><b>${esc(m.name)}</b>：${esc(m.text)}</div><div class="meta">${clock(new Date(m.at).toISOString())}</div></li>`).join('') || '<li class="mute">這週還沒有留言</li>'}</ul>`);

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

  let busy = false;
  async function load() {
    if (busy) return; busy = true; $('#refresh').classList.add('spin');
    try {
      const r = await fetch('/api/ops', { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 403) { $('#stamp').textContent = '沒有權限：請用你的信箱登入（Cloudflare Access）後重新整理'; return; }
      draw(await r.json());
    } catch (err) { $('#stamp').textContent = `讀取失敗（${err.message}），稍後自動重試`; }
    finally { busy = false; $('#refresh').classList.remove('spin'); }
  }
  $('#refresh').addEventListener('click', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  load();
})();
