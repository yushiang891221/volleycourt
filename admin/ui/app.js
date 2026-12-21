// Play One 管理平台畫面
import { toCss, cleanData, renderItems, applyTexts } from './ui-tune-gen.js';

const $ = (s, el = document) => el.querySelector(s);
const main = $('#main');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (p, body, extra = {}) => {
  const opt = body === undefined ? {} : { method: 'POST', headers: { 'X-Admin': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const r = await fetch('/__admin/' + p, { ...opt, ...extra }); const j = await r.json().catch(() => ({ error: '平台沒有回應' }));
  if (!r.ok || j.error && !j.need) throw new Error(j.error || 'HTTP ' + r.status);
  return j;
};
const toast = (msg, bad = false) => { const t = $('#toast'); t.textContent = msg; t.className = bad ? 'bad' : ''; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), bad ? 8000 : 3500); };
const GB = (b) => (b == null ? '—' : b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e3).toFixed(0) + ' KB');
const N = (n) => (n == null ? '—' : Number(n).toLocaleString('zh-TW'));
const ago = (t) => { if (!t) return ''; const s = (Date.now() - new Date(t).getTime()) / 1000; return s < 90 ? '剛剛' : s < 3600 ? Math.round(s / 60) + ' 分鐘前' : s < 86400 ? Math.round(s / 3600) + ' 小時前' : Math.round(s / 86400) + ' 天前'; };
const when = (t) => (t ? new Date(t).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—');
const needBox = (what) => `<div class="need">要先到 <a href="#settings">🔑 金鑰設定</a> 填「${esc(what)}」才看得到。</div>`;
const errBox = (e) => `<div class="err">讀取失敗：${esc(e)}</div>`;

// ---------- 小圖表（SVG，滑過去看數字） ----------
const tip = $('#tip');
document.addEventListener('mousemove', (e) => { if (!tip.hidden) { tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; } });
function hookTips(root) {
  for (const el of root.querySelectorAll('[data-tip]')) {
    el.addEventListener('mouseenter', () => { tip.innerHTML = el.dataset.tip; tip.hidden = false; });
    el.addEventListener('mouseleave', () => (tip.hidden = true));
  }
}
// rows: [{label, values:[a,b?], tip}]；series: [{name, color}]
function bars(rows, series, { h = 170, fmt = (v) => N(Math.round(v)), limit = null } = {}) {
  if (!rows.length) return '<div class="faint">還沒有資料</div>';
  const W = 640, L = 52, B = 22, T = 8, max = Math.max(1, limit || 0, ...rows.map((r) => r.values.reduce((a, b) => a + (b || 0), 0)));
  const bw = (W - L) / rows.length, gap = Math.min(4, bw * 0.25), y = (v) => T + (h - T - B) * (1 - v / max);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img">`;
  for (let i = 0; i <= 3; i++) { const v = (max * i) / 3, yy = y(v); s += `<line class="grid" x1="${L}" x2="${W}" y1="${yy}" y2="${yy}"/><text class="axis" x="${L - 6}" y="${yy + 4}" text-anchor="end">${esc(fmt(v))}</text>`; }
  if (limit) s += `<line x1="${L}" x2="${W}" y1="${y(limit)}" y2="${y(limit)}" stroke="#e0533d" stroke-dasharray="5 4"/><text class="axis" x="${W}" y="${y(limit) - 4}" text-anchor="end" fill="#ff9b86">上限 ${esc(fmt(limit))}</text>`;
  rows.forEach((r, i) => {
    const x = L + i * bw + gap / 2, w = Math.max(1, bw - gap); let acc = 0;
    const tipHtml = `<b>${esc(r.label)}</b><br>` + (r.tip || series.map((se, k) => `${esc(se.name)}：${esc(fmt(r.values[k] || 0))}`).join('<br>'));
    series.forEach((se, k) => {
      const v = r.values[k] || 0; if (!v) return;
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      const top = k === series.length - 1 || !r.values.slice(k + 1).some(Boolean);
      s += `<rect class="bar" x="${x}" y="${y1 + (k ? 0 : 0)}" width="${w}" height="${Math.max(0, y0 - y1 - (k ? 2 : 0))}" rx="${top ? Math.min(4, w / 2) : 0}" fill="${se.color}"/>`;
    });
    s += `<rect class="hit" data-tip="${esc(tipHtml)}" x="${L + i * bw}" y="${T}" width="${bw}" height="${h - T - B}"/>`;
    if (rows.length <= 16 || i % Math.ceil(rows.length / 10) === 0) s += `<text class="axis" x="${x + w / 2}" y="${h - 6}" text-anchor="middle">${esc(r.label.slice(5))}</text>`;
  });
  return (series.length > 1 ? `<div class="legend">${series.map((se) => `<span><i style="background:${se.color}"></i>${esc(se.name)}</span>`).join('')}</div>` : '') + s + '</svg>';
}
function scatter(pts, { xName, yName, h = 260 }) {
  const W = 640, L = 52, B = 30, T = 10, xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x0 = Math.min(...xs) - 0.2, x1 = Math.max(...xs) + 0.2, y0 = Math.min(...ys) * 0.95, y1 = Math.max(...ys) * 1.03;
  const X = (v) => L + (W - L - 10) * (v - x0) / (x1 - x0), Y = (v) => T + (h - T - B) * (1 - (v - y0) / (y1 - y0));
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img">`;
  for (let i = 0; i <= 3; i++) { const v = y0 + ((y1 - y0) * i) / 3; s += `<line class="grid" x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  for (let v = Math.ceil(x0); v <= x1; v++) s += `<text class="axis" x="${X(v)}" y="${h - 12}" text-anchor="middle">${v}</text>`;
  s += `<text class="axis" x="${W}" y="${h}" text-anchor="end">${esc(xName)} →</text><text class="axis" x="${L}" y="${T - 0}" >${esc(yName)}</text>`;
  for (const p of pts) s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" fill="#2BB3A3" stroke="#132038" stroke-width="2" data-tip="${esc(p.tip)}"/>`;
  return s + '</svg>';
}

// ---------- 分頁 ----------
const PAGES = {};
let current = null;
async function show() {
  const tab = (location.hash.slice(1) || 'overview').split('/')[0];
  for (const a of document.querySelectorAll('#side a')) a.classList.toggle('on', a.dataset.tab === tab);
  if (current?.leave) current.leave();
  current = PAGES[tab] || PAGES.overview;
  main.innerHTML = '<p class="muted">讀取中…</p>';
  try { await current.render(); } catch (e) { main.innerHTML = errBox(e.message); }
  hookTips(main);
  if (typeof pubBadge === 'function') pubBadge();
}
addEventListener('hashchange', show);

// ===== LightNode 餘額（總覽、流量監控共用） =====
const usd = (v) => '$' + (Math.round(v * 100) / 100).toFixed(2);
async function billingCard(el) {
  // 12-08 按流量計費：用前後兩次填的餘額算實際花費速度（billing.mjs）
  const day = (t) => new Date(t).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
  const draw = (b) => {
    const form = (first) => `<div class="row" style="margin-top:8px"><span class="faint">主控台目前餘額 $</span><input type="number" step="0.01" id="bl-bal" style="width:90px" placeholder="例如 8.50">
      <button class="sm ok" id="bl-set">${first ? '存' : '填新的餘額'}</button></div>`;
    if (b.need) return el.innerHTML = `<h2>台北伺服器餘額（LightNode）</h2><p class="muted">LightNode 沒有提供讀餘額的方式。偶爾填一次<a href="https://console.lightnode.com/" target="_blank">主控台</a>上看到的餘額，平台用前後兩次的差算出每天實際花多少（按流量計費，流量多就花得快）。</p>${form(true)}`;
    const color = b.level === 'bad' ? 'var(--bad)' : b.level === 'warn' ? 'var(--warn)' : 'var(--text)';
    el.innerHTML = `<h2>台北伺服器餘額（LightNode，按流量計費）</h2>
      <div class="kpis"><span class="kpi"><small>估計還剩</small><span class="big" style="color:${color}">${usd(b.balance)}</span></span>
        <span class="kpi"><small>還能撐</small><span class="big" style="color:${color}">${b.days == null ? '—' : b.days + ' 天'}</span></span>
        <span class="kpi"><small>大約用完</small><span class="big" style="font-size:20px">${b.end ? day(b.end) : '—'}</span></span>
        <span class="kpi"><small>每天約</small><span class="big" style="font-size:20px">${b.perDay == null ? '—' : usd(b.perDay)}</span></span></div>
      <p>${b.days == null ? '<span class="status-warn">再填一次餘額才算得出每天花多少</span>' : b.level === 'bad' ? '<span class="status-bad">快用完了，該儲值了！用完會停機</span>' : b.level === 'warn' ? '<span class="status-warn">剩不到兩週，可以準備儲值</span>' : '<span class="status-ok">還夠用</span>'}
        <a href="${b.console}" target="_blank">打開 LightNode 主控台</a></p>
      ${b.rateFrom ? `<p class="faint">每天花費是用 ${day(b.rateFrom.t)} 的 ${usd(b.rateFrom.balance)}${b.rateFrom.seed ? '（開台時儲值 10＋送 5）' : ''} 到 ${day(b.rateTo.t)} 的 ${usd(b.rateTo.balance)} 算的（中間儲值的有加回去）。一個月約 ${usd(b.monthCost)}。流量變多會花得更快，隔幾天填一次最新餘額就會重新算。</p>` : ''}
      <div class="row"><span class="faint">剛儲值了 $</span><input type="number" step="0.01" id="bl-dep" style="width:80px"><button class="sm primary" id="bl-add">我儲值了</button></div>
      ${form(false)}`;
  };
  try { draw(await api('billing')); } catch (e) { el.innerHTML = '<h2>台北伺服器餘額</h2>' + errBox(e.message); return; }
  el.onclick = async (e) => {
    try {
      if (e.target.id === 'bl-set') {
        const bal = $('#bl-bal', el).value;
        if (bal === '') return toast('先填主控台上的餘額', true);
        draw(await api('billing', { balance: +bal })); toast('已存');
      } else if (e.target.id === 'bl-add') {
        const a = +$('#bl-dep', el).value; if (!(a > 0)) return toast('填儲值金額', true);
        draw(await api('billing/deposit', { amount: a })); toast('已加上');
      }
    } catch (er) { toast(er.message, true); }
  };
}

// ===== 總覽 =====
PAGES.overview = {
  async render() {
    main.innerHTML = `<h1>總覽</h1><p class="sub">各系統進度、伺服器、程式版本一次看</p>
      <div class="grid">
        <div class="card" id="ov-srv"><h2>線上伺服器</h2><p class="muted">讀取中…</p></div>
        <div class="card" id="ov-bill"><h2>台北伺服器餘額（LightNode）</h2><p class="muted">讀取中…</p></div>
        <div class="card" id="ov-dep"><h2>網站版本</h2><p class="muted">讀取中…</p></div>
        <div class="card" id="ov-git"><h2>這台電腦的程式</h2><p class="muted">讀取中…</p></div>
        <div class="card wide" id="ov-prog"><h2>各系統進度</h2><p class="muted">讀取中…</p></div>
        <div class="card wide" id="ov-chg"><h2>平台改過的東西</h2></div>
      </div>`;
    const fill = (id, html) => { const el = $('#' + id); if (el) { el.innerHTML = html; hookTips(el); } };
    billingCard($('#ov-bill'));
    api('overview/servers').then((r) => fill('ov-srv', `<h2>線上伺服器</h2>` + (r.site ? '' : `<p class="err">正式站 playone.fyi 沒回應：${esc(r.siteError)}</p>`) +
      r.servers.map((s) => `<div class="row" style="justify-content:space-between"><span><span class="dot ${s.online ? 'on' : 'off'}"></span><b>${esc(s.name)}</b></span>
        ${s.online ? `<span class="kpis"><span class="kpi"><small>線上人數</small><span class="big">${N(s.players)}</span></span><span class="kpi"><small>房間</small><span class="big">${N(s.rooms)}</span></span><span class="kpi"><small>回應</small>${s.ms} ms</span></span>` : `<span class="err">離線：${esc(s.error)}</span>`}</div>`).join('') +
      `<p class="faint">詳細（CPU、記憶體、錯誤記錄）在 <a href="#traffic">📶 流量監控</a></p>`)).catch((e) => fill('ov-srv', '<h2>線上伺服器</h2>' + errBox(e.message)));
    api('overview/deployments').then((r) => fill('ov-dep', '<h2>網站版本</h2>' + (r.need ? needBox('Cloudflare 金鑰＋帳號 ID') : r.error ? errBox(r.error) :
      [['正式站 playone.fyi', r.prod], ['測試站 private-test', r.test]].map(([n, d]) => `<p><b>${n}</b><br>${d ? `${esc(d.commit || d.id)}　${esc((d.msg || '').split('\n')[0].slice(0, 40))}<br><span class="faint">${when(d.at)}（${ago(d.at)}）</span>` : '<span class="faint">找不到</span>'}</p>`).join('')))).catch((e) => fill('ov-dep', '<h2>網站版本</h2>' + errBox(e.message)));
    api('overview/git').then((g) => fill('ov-git', `<h2>這台電腦的程式</h2>
      <p>分支 <b>${esc(g.branch)}</b>　最新 <b>${esc(g.head)}</b> ${esc(g.message)}<br><span class="faint">${when(g.at)}</span></p>
      <p>${g.changedCount ? `<span class="status-warn">有 <b>${g.changedCount}</b> 個檔案改了還沒提交</span>` : '<span class="status-ok">沒有沒提交的改動</span>'}${g.ahead ? `<br><span class="status-warn">${g.ahead} 個提交還沒推上 GitHub</span>` : ''}</p>
      <details><summary class="faint">最近的提交</summary>${g.recent.map((c) => `<div class="faint">${esc(c.h)} ${esc(c.m)}</div>`).join('')}</details>
      ${g.changedCount ? `<details><summary class="faint">還沒提交的檔案</summary>${g.changed.map((c) => `<div class="faint">${esc(c.st)} ${esc(c.file)}</div>`).join('')}</details>` : ''}`)).catch((e) => fill('ov-git', errBox(e.message)));
    api('overview/progress').then((r) => {
      const order = { wait: 0, test: 1, plan: 2, live: 3, note: 4 };
      const items = r.items.slice().sort((a, b) => order[a.status] - order[b.status] || (b.mtime || 0) - (a.mtime || 0));
      const cnt = (k) => items.filter((i) => i.status === k).length;
      fill('ov-prog', `<h2>各系統進度</h2><p class="faint">從 Claude 的工作記錄自動整理（狀態是照文字自動判斷的，點一項看完整記錄）。共 ${items.length} 項：等回報 ${cnt('wait')}、還沒上正式 ${cnt('test')}、已上線 ${cnt('live')}</p>
        <div class="row" style="margin-bottom:8px"><input type="text" id="pg-q" placeholder="搜尋（例如 手機、AI、球衣）" style="flex:1"><select id="pg-st"><option value="">全部狀態</option><option value="wait">等回報</option><option value="test">還沒上正式</option><option value="live">已上線</option><option value="plan">計畫中</option><option value="note">記錄</option></select></div>
        <div class="list-scroll" id="pg-list"></div>` + (r.error ? errBox(r.error) : ''));
      const draw = () => {
        const q = $('#pg-q').value.trim(), st = $('#pg-st').value;
        $('#pg-list').innerHTML = items.filter((i) => (!st || i.status === st) && (!q || (i.title + i.hook).includes(q)))
          .map((i) => `<div class="prog-item" data-f="${esc(i.file)}"><span><span class="chip ${i.status}">${i.statusName}</span></span><span><b>${esc(i.title)}</b><span class="h">${esc(i.hook)}</span></span><span class="faint">${ago(i.mtime)}</span></div>`).join('');
      };
      $('#pg-q').oninput = draw; $('#pg-st').onchange = draw; draw();
      $('#pg-list').onclick = async (e) => {
        const f = e.target.closest('.prog-item')?.dataset.f; if (!f) return;
        const r2 = await api('overview/progress-file?file=' + encodeURIComponent(f));
        const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div>${esc(r2.text)}</div>`; m.onclick = (ev) => { if (ev.target === m) m.remove(); }; document.body.append(m);
      };
    }).catch((e) => fill('ov-prog', errBox(e.message)));
    api('overview/changes').then((list) => fill('ov-chg', `<h2>平台改過的東西</h2>` + (list.length ? `<table><tr><th>時間</th><th>改了什麼</th></tr>${list.slice(0, 20).map((c) => `<tr><td class="faint" style="white-space:nowrap">${when(c.t)}</td><td>${esc(c.what)}</td></tr>`).join('')}</table>
      <p class="faint">改的是這台電腦上的遊戲檔案（改之前都有備份，<a href="#" id="open-bk">打開備份資料夾</a>）。要讓玩家看到，還要提交、發布到正式站。</p>` : '<p class="faint">還沒有</p>'))).then(() => { const a = $('#open-bk'); if (a) a.onclick = (e) => { e.preventDefault(); api('open-folder', { which: 'backup' }); }; });
  },
};

// ===== 內容庫 =====
PAGES.content = {
  kind: 'hair', sex: 'f',
  async render() {
    const KINDS = [['hair', '💇 髮型'], ['emote', '🕺 炫技'], ['spray', '🎨 噴漆'], ['ball', '🏐 排球'], ['week', '📅 七天任務']];
    main.innerHTML = `<h1>內容庫</h1><p class="sub">新增、改名、停用遊戲裡的東西。改的是這台電腦的檔案，發布後玩家才看得到。</p>
      <div class="seg" id="c-kind" style="margin-bottom:14px">${KINDS.map(([k, n]) => `<button data-v="${k}" class="${this.kind === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="c-body"></div>`;
    $('#c-kind').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== this.kind) { this.kind = v; this.render(); } };
    if (this.kind === 'hair') return this.hair();
    if (this.kind === 'emote') return this.emote();
    if (this.kind === 'week') return this.week();
    return this.others();
  },
  async emote(data) {
    const r = data || await api('content/emotes'); if (r.error) { $('#c-body').innerHTML = errBox(r.error); return; }
    const noMotion = r.list.filter((e) => !e.motion);
    $('#c-body').innerHTML = `<div class="card"><h2>炫技（T 輪盤）</h2>
      <p class="faint">名字、圖示可以直接改。${noMotion.length ? `<b>${noMotion.map((e) => e.name).join('、')}</b> 還沒有真正的動作，現在只會在頭上冒圖示。` : ''}</p>
      <table><tr><th>圖示</th><th>名字</th><th>怎麼拿到</th><th>動作</th><th>喊招式</th><th></th></tr>
      ${r.list.map((e) => `<tr><td style="font-size:22px">${esc(e.icon)}</td><td><b>${esc(e.name)}</b>${e.inDefault ? ' <span class="chip">預設在輪盤</span>' : ''}<br><span class="faint">${esc(e.key)}</span></td><td>${esc(e.unlock)}</td>
        <td>${e.motion ? '<span class="status-ok">有</span>' : '<span class="status-warn">只有圖示</span>'}</td><td>${e.voice ? '<span class="status-ok">有</span>' : '<span class="faint">沒有</span>'}</td>
        <td><button class="sm" data-k="${e.key}">改名字／圖示</button></td></tr>`).join('')}</table></div>
      <div class="card" style="margin-top:14px"><h2>新增炫技、改解鎖條件</h2><p class="muted">這兩件事平台還不能自己完成，原因：</p>
        <ul class="muted"><li><b>動作</b>：要一格一格調姿勢（之後會把動作預覽頁 tools/pose-viewer.html 接進來）。</li>
        <li><b>資料庫</b>：玩家把炫技放進輪盤時，資料庫會檢查「這個人有沒有解鎖」，名單和條件寫在資料庫裡（039 SQL）。新增或改條件都要你到 Supabase 執行一段新的 SQL。</li></ul>
        <p class="faint">之後會做成：在平台填好名字、圖示、解鎖條件，平台產生那段 SQL 給你一鍵複製貼上。</p></div>`;
    $('#c-body').onclick = async (e) => {
      const k = e.target.dataset.k; if (!k) return; const it = r.list.find((x) => x.key === k);
      const name = prompt('名字（10 個字內）', it.name); if (name === null) return;
      const icon = prompt('圖示（一個表情符號）', it.icon); if (icon === null) return;
      try { this.emote(await api('content/emote/edit', { key: k, name, icon })); toast('已改好（發布後生效）'); } catch (er) { toast(er.message, true); }
    };
  },
  async others() {
    const r = await api('content/others'), k = this.kind;
    const later = (what) => `<p class="faint" style="margin-top:10px">${what}</p>`;
    if (k === 'spray') $('#c-body').innerHTML = `<div class="card"><h2>噴漆</h2><table><tr><th>名字</th><th>代號</th><th>怎麼拿到</th></tr>${r.sprays.map((s) => `<tr><td><b>${esc(s.name)}</b></td><td class="faint">${esc(s.key)}</td><td>${esc(s.from)}</td></tr>`).join('')}</table>
      ${later('現在的噴漆圖案是程式畫的（js/spray.js）。之後會改成可以上傳圖片當新噴漆。')}</div>`;
    if (k === 'ball') $('#c-body').innerHTML = `<div class="card"><h2>排球外觀</h2><div class="row" style="gap:18px">${r.balls.map((b) => `<div style="text-align:center"><img src="/${esc(b.img)}" style="width:96px;height:96px;object-fit:contain"><br><b>${esc(b.name)}</b><br><span class="faint">${esc(b.from)}</span></div>`).join('')}</div>
      ${later('新的排球要一組貼圖（顏色＋凹凸＋圖示，由 art/ball_texture*.py 產生）。之後會做成上傳貼圖就能新增。')}</div>`;
  },
  // 七天任務：改任務、禮物、截止日 → 平台產生 SQL（測試資料庫先跑過）→ 你貼到 Supabase 執行
  async week(data) {
    const body = $('#c-body'), r = data || await api('content/week').catch((er) => ({ error: er.message }));
    if (r.error) { body.innerHTML = errBox(r.error); return; }
    const TT = { login: '進入大廳', play: '打完幾場比賽', win: '贏幾場', kill: '扣球得分', block: '攔網得分', ace: '發球得分', assist: '助攻', perfect: '完美接球', mvp: '拿 MVP', fun: '玩娛樂模式', pvp: '跟真人對戰' };
    const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, canon(v[x])])) : v;
    const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
    const draft = JSON.parse(JSON.stringify(r.plan || [])); let end = r.end || r.webEnd || '';
    const L = r.live || {}, liveDiff = L.error ? [] : [...Array(7)].map((_, i) => (!same(L.plan?.[i], r.plan?.[i]) ? i + 1 : 0)).filter(Boolean);
    const status = L.error ? `<p class="err">${esc(L.error)}</p>`
      : r.liveSame ? '<p class="status-ok">線上（玩家現在看到的）跟這裡一樣</p>'
      : `<p class="status-warn">線上跟這裡不一樣：${[liveDiff.length ? `第 ${liveDiff.join('、')} 天的任務或禮物` : '', L.end !== r.end ? `截止日（線上 ${esc(L.end)}）` : ''].filter(Boolean).join('、')}</p>`;
    const webWarn = r.webEnd && r.end && r.webEnd !== r.end ? `<p class="status-warn">網頁的截止日（${esc(r.webEnd)}）跟資料庫（${esc(r.end)}）不一樣</p>` : '';
    const pend = r.pending ? `<div class="card" style="margin-bottom:14px;border-color:var(--orange)"><h2>還差一步：把 SQL 貼到 Supabase 執行</h2>
      <p class="muted">平台已經寫好 <b>supabase/${esc(r.pending.file)}</b>，也在測試資料庫跑過了。要到 Supabase 執行，玩家才會看到新的任務和禮物。</p>
      <ol class="muted"><li>按「複製 SQL」</li><li>按「打開 Supabase」（第一次要登入）</li><li>貼上，按右下角 <b>Run</b></li><li>回來按「我執行了，重新檢查」</li></ol>
      <div class="row" style="margin:8px 0"><button class="primary" id="wk-copy">複製 SQL</button><a class="btn" href="${esc(r.sqlEditor)}" target="_blank" rel="noopener">打開 Supabase</a><button id="wk-recheck">我執行了，重新檢查</button></div>
      <details><summary class="faint">看 SQL 內容</summary><textarea readonly id="wk-sql" style="width:100%;height:220px;font-family:Consolas,monospace;font-size:12px">${esc(r.pending.sql)}</textarea></details>
      ${r.webEnd !== L.end ? '<p class="faint">截止日也改了：網頁那邊（js/ball-look.js）要發布到正式站才會跟著變。</p>' : ''}</div>` : '';
    body.innerHTML = pend + `<div class="card"><h2>七天任務</h2>${status}${webWarn}
      <div class="row" style="margin:10px 0 14px"><label>活動截止日（台北時間，當天還能領）　<input type="date" id="wk-end" value="${esc(end)}"></label></div>
      <table id="wk-tab"></table>
      <p class="faint">第 1 天另外送耳罩式耳機、第 7 天另外送限量 T 恤（寫在網頁程式裡，這裡不能改）。活動中途改任務：已經領過的天數不受影響，還沒領的照新任務重新算。</p>
      <div class="row" style="margin-top:12px"><button class="primary" id="wk-save">存檔並產生 SQL</button><button id="wk-reset">放棄修改</button><span class="faint" id="wk-msg"></span></div></div>`;
    const opt = (list, v, none) => `<option value="">${none}</option>` + list.map((x) => `<option value="${esc(x.key)}"${x.key === v ? ' selected' : ''}>${esc(x.name)}</option>`).join('');
    const taskChip = ([k, n], j) => `<span class="chip" style="padding:3px 6px;background:var(--panel2)"><select data-t="${j}">${r.types.map((x) => `<option value="${x}"${x === k ? ' selected' : ''}>${TT[x]}</option>`).join('')}</select>`
      + (k === 'login' ? '' : ` <input type="number" min="1" max="999" data-n="${j}" value="${n}" style="width:60px"> 次`) + ` <button class="sm" data-x="${j}" title="拿掉">✕</button></span>`;
    const draw = () => {
      $('#wk-tab').innerHTML = '<tr><th>天</th><th>禮物</th><th>任務</th></tr>' + draft.map((d, i) => `<tr data-d="${i}"><td><b>第 ${i + 1} 天</b>${i === 0 ? '<br><span class="faint">＋耳機</span>' : i === 6 ? '<br><span class="faint">＋限量 T 恤</span>' : ''}</td>
        <td><div class="row" style="gap:6px"><label>🪙 <input type="number" min="0" max="100000" step="10" data-g="coins" value="${d.gift.coins || 0}" style="width:84px"></label>
          <select data-g="spray">${opt(r.sprays, d.gift.spray, '不送噴漆')}</select><select data-g="ball">${opt(r.balls, d.gift.ball, '不送排球')}</select></div></td>
        <td><div class="row" style="gap:6px">${d.tasks.map(taskChip).join('')}${d.tasks.length < 8 ? '<button class="sm" data-add="1">＋ 任務</button>' : ''}</div>
          <span class="faint">要完成 ${d.tasks.length} 個才能領</span></td></tr>`).join('');
    };
    draw();
    const tab = $('#wk-tab');
    tab.onchange = (e) => {
      const el = e.target, tr = el.closest('tr[data-d]'); if (!tr) return; const d = draft[+tr.dataset.d];
      if (el.dataset.g === 'coins') d.gift.coins = Math.max(0, Math.round(+el.value || 0)) || undefined;
      else if (el.dataset.g) d.gift[el.dataset.g] = el.value || undefined;
      else if (el.dataset.t != null) {
        const j = +el.dataset.t;
        if (d.tasks.some(([k], i) => k === el.value && i !== j)) { toast('這一天已經有這種任務了', true); draw(); return; }
        d.tasks[j] = [el.value, el.value === 'login' ? 1 : d.tasks[j][1]]; draw();
      } else if (el.dataset.n != null) d.tasks[+el.dataset.n][1] = Math.max(1, Math.min(999, Math.round(+el.value || 1)));
    };
    tab.onclick = (e) => {
      const el = e.target, tr = el.closest('tr[data-d]'); if (!tr || el.tagName !== 'BUTTON') return; const d = draft[+tr.dataset.d];
      if (el.dataset.x != null) { if (d.tasks.length <= 1) { toast('至少要有 1 個任務', true); return; } d.tasks.splice(+el.dataset.x, 1); }
      if (el.dataset.add) { const k = r.types.find((x) => !d.tasks.some(([y]) => y === x)); if (k) d.tasks.push([k, 1]); }
      draw();
    };
    $('#wk-end').onchange = (e) => (end = e.target.value);
    $('#wk-reset').onclick = () => this.week(r);
    $('#wk-save').onclick = async () => {
      const b = $('#wk-save'); b.disabled = true; $('#wk-msg').textContent = '測試資料庫檢查中…';
      try { const d = await api('content/week/save', { plan: draft, end }); toast('存好了，' + d.checked); this.week(d); }
      catch (er) { toast(er.message, true); $('#wk-msg').textContent = ''; b.disabled = false; }
    };
    if (r.pending) {
      $('#wk-copy').onclick = async () => {
        try { await navigator.clipboard.writeText(r.pending.sql); toast('已複製，貼到 Supabase 的 SQL Editor'); }
        catch { $('#wk-sql').closest('details').open = true; $('#wk-sql').select(); toast('請按 Ctrl+C 複製（已幫你選取）', true); }
      };
      $('#wk-recheck').onclick = async () => { const d = await api('content/week'); this.week(d); toast(d.pending ? '線上還是舊的，確定按了 Run 嗎？' : '線上已經是新的了 ✓', !!d.pending); };
    }
  },
  async hair(data) {
    const r = data || await api('content/hair');
    if (r.error) { $('#c-body').innerHTML = errBox(r.error); return; }
    const sx = this.sex, list = r[sx], used = list.length, live = list.filter((h) => h.to == null);
    const same = (h) => h.ref[0] === sx;   // 髮型照男女分開（11-30 使用者），只用同性別的頭髮
    const opt = (sel, filter = () => true) => r.heads.filter(filter).map((h) => `<option value="${h.ref}" ${h.ref === sel ? 'selected' : ''}>${esc(h.name)}</option>`).join('');
    $('#c-body').innerHTML = `<div class="tune" style="grid-template-columns:minmax(0,1fr) 460px"><div>
      <div class="row" style="margin-bottom:10px"><div class="seg" id="h-sex"><button data-v="m" class="${sx === 'm' ? 'on' : ''}">男生</button><button data-v="f" class="${sx === 'f' ? 'on' : ''}">女生</button></div>
        <span class="muted">用了 <b>${used}</b>／${r.max} 格（還能加 ${r.max - used} 款）</span></div>
      <div class="card" style="margin-bottom:14px"><h2>新增髮型</h2>
        <p class="faint">用現有的頭髮組合：整頂用某一款，或「前面瀏海」和「後面頭髮」各挑一款混搭，還可以加程式做的馬尾、瀏海。</p>
        <div class="row" style="margin:8px 0"><input type="text" id="h-name" placeholder="名字（例如 齊瀏海高馬尾）" maxlength="12" style="width:220px">
          <div class="seg" id="h-mode"><button data-v="a" class="on">整頂</button><button data-v="fb">混搭</button></div></div>
        <div class="row" id="h-a"><span class="faint">整頂用</span><select id="h-a-sel">${opt(null, same)}</select></div>
        <div class="row" id="h-fb" hidden><span class="faint">瀏海用</span><select id="h-f-sel">${opt(null, same)}</select><span class="faint">後面用</span><select id="h-b-sel">${opt(null, same)}</select></div>
        <div class="row" style="margin-top:8px"><span class="faint">再加上</span><select id="h-tail">${Object.entries(r.tails).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
          <span style="flex:1"></span><button class="primary" id="h-add" ${used >= r.max ? 'disabled' : ''}>新增</button></div>
        <p class="faint">新增後右邊的捏臉畫面會重新載入，在「髮型」裡就看得到。還沒提交前都可以刪掉；發布後就只能停用（因為可能有玩家在用）。</p></div>
      <div class="card"><h2>現有的髮型</h2><table><tr><th>#</th><th>名字</th><th>怎麼組成的</th><th></th></tr>
        ${list.map((h) => h.to != null ? `<tr class="faint"><td>${h.i}</td><td colspan="2">已停用（舊玩家會換成「${esc(list[h.to]?.n || '第 ' + h.to + ' 款')}」）</td><td></td></tr>`
          : `<tr><td>${h.i}</td><td><b>${esc(h.n)}</b>${h.isNew ? ' <span class="chip test">新・還沒提交</span>' : ''}</td><td class="faint">${esc(h.desc)}</td>
            <td style="white-space:nowrap"><button class="sm" data-act="rename" data-i="${h.i}">改名</button> ${h.isNew && h.i === used - 1 ? `<button class="sm" data-act="del">刪掉</button>` : `<button class="sm" data-act="retire" data-i="${h.i}">停用</button>`}</td></tr>`).join('')}</table></div>
      </div><div class="ctl"><div class="frame-wrap" style="height:calc(100vh - 140px);min-height:560px"><iframe id="h-prev" src="/character-creator.html" style="width:100%;height:100%"></iframe></div>
        <p class="faint">捏臉畫面（只是預覽，在這裡選的不會存到任何帳號）</p></div></div>`;
    const reload = (d) => { this.hair(d); };
    $('#h-sex').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== this.sex) { this.sex = v; reload(r); } };
    let mode = 'a';
    $('#h-mode').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; mode = v; for (const b of $('#h-mode').children) b.classList.toggle('on', b.dataset.v === v); $('#h-a').hidden = v !== 'a'; $('#h-fb').hidden = v === 'a'; };
    const act = async (p, body, msg) => { try { const d = await api('content/hair/' + p, { sex: sx, ...body }); toast(msg); reload(d); } catch (er) { toast(er.message, true); } };
    $('#h-add').onclick = () => {
      const n = $('#h-name').value.trim(); if (!n) return toast('先取個名字', true);
      act('add', { n, tail: $('#h-tail').value || undefined, ...(mode === 'a' ? { a: $('#h-a-sel').value } : { f: $('#h-f-sel').value, b: $('#h-b-sel').value }) }, `已新增「${n}」，右邊捏臉畫面看看`);
    };
    $('#c-body').querySelector('table').onclick = (e) => {
      const b = e.target.closest('button[data-act]'); if (!b) return; const i = +b.dataset.i, h = list[i];
      if (b.dataset.act === 'rename') { const n = prompt('新名字', h.n); if (n && n !== h.n) act('rename', { i, n }, '已改名'); }
      if (b.dataset.act === 'del') { if (confirm(`刪掉還沒提交的「${list[used - 1].n}」？`)) act('remove-new', {}, '已刪掉'); }
      if (b.dataset.act === 'retire') {
        const others = live.filter((x) => x.i !== i), pick = prompt(`停用「${h.n}」：選單不再出現，已經用這款的玩家會換成另一款。\n\n換成哪一款？輸入編號：\n${others.map((x) => `${x.i}＝${x.n}`).join('\n')}`, String(others[0]?.i ?? ''));
        if (pick !== null && others.some((x) => x.i === +pick)) act('retire', { i, to: +pick }, '已停用'); else if (pick !== null) toast('沒有這個編號', true);
      }
    };
  },
};

// ===== 模式開關 =====
PAGES.flags = {
  async render() {
    const flags = await api('flags');
    main.innerHTML = `<h1>模式開關</h1><p class="sub">「只開測試站」＝只有 private-test 測試站和本機看得到。改完要發布才生效。</p><div class="grid" id="fl"></div>`;
    $('#fl').innerHTML = flags.map((f) => `<div class="card"><h2>${esc(f.name)}</h2><p class="muted">${esc(f.desc)}</p>
      ${f.value === null ? `<p class="err">程式裡找不到這個開關（${esc(f.file)} 可能被改過）</p>` : f.value === 'custom' ? `<p class="err">目前是自訂的寫法，平台認不得：<code>${esc(f.raw)}</code></p>` : ''}
      <div class="seg" data-k="${f.key}">${f.options.map((o) => `<button data-v="${o.k}" class="${f.value === o.k ? 'on' : ''}" ${f.value === null ? 'disabled' : ''}>${o.name}</button>`).join('')}</div>
      ${f.note ? `<p class="faint">${esc(f.note)}</p>` : ''}<p class="faint">檔案：${esc(f.file)}</p></div>`).join('');
    $('#fl').onclick = async (e) => {
      const b = e.target.closest('button[data-v]'); if (!b || b.classList.contains('on')) return;
      const k = b.parentElement.dataset.k, f = flags.find((x) => x.key === k);
      if (!confirm(`把「${f.name}」改成「${b.textContent}」？\n（只改這台電腦的檔案，發布後才會給玩家）`)) return;
      b.disabled = true;
      try { await api('flags', { key: k, value: b.dataset.v }); toast('已改好，發布後生效'); this.render(); } catch (er) { toast(er.message, true); b.disabled = false; }
    };
  },
};

// ===== 音樂 =====
PAGES.music = {
  async render() {
    const r = await api('music');
    const COLOR = { white: '#f4f4f4', blue: '#3d7be0', black: '#222', pink: '#f28cc0', green: '#4cc46b', purple: '#9a62e0' };
    const groups = ['大廳', '比賽', '練習', '雪地', '耳機'];
    main.innerHTML = `<h1>音樂</h1><p class="sub">試聽、換歌。換上去的歌會自動壓成 128kbps mp3，音量調成跟其他首差不多（目前大家約 ${r.target} LUFS），舊的會備份，可以換回來。</p>
      ${r.measuring ? '<p class="faint">⏳ 正在量每首歌的長度和音量（第一次比較久），等一下重新整理就有</p>' : ''}
      <div class="grid">${groups.map((g) => `<div class="card ${g === '耳機' ? 'wide' : ''}"><h2>${g === '耳機' ? '耳機（七天任務第 1 天禮物）六種顏色' : g}</h2>
        ${r.tracks.filter((t) => t.group === g).map((t) => `<div class="track" data-k="${t.key}">
          <div><b>${t.color ? `<span class="swatch" style="background:${COLOR[t.color]}"></span>` : ''}${esc(t.name)}</b> <span class="faint">${esc(t.where)}</span>
            <div class="meta">${t.exists ? `${t.sec ? Math.floor(t.sec / 60) + ' 分 ' + Math.round(t.sec % 60) + ' 秒' : ''}　${GB(t.size)}${t.kbps ? '　' + t.kbps + ' kbps' : ''}${t.lufs != null ? `　音量 ${t.lufs} LUFS${Math.abs(t.lufs - r.target) > 3 ? (t.lufs > r.target ? '（比較大聲）' : '（比較小聲）') : ''}` : ''}　<span class="faint">更新於 ${when(t.mtime)}</span>` : '<span class="err">檔案不見了</span>'}</div>
            <audio controls preload="none" src="/${t.file}?t=${Math.round(t.mtime)}"></audio>
            <input class="note" placeholder="風格／歌名／來源（自己記，例如 Pixabay 某某）" value="${esc(t.note)}"></div>
          <div class="row" style="flex-direction:column;align-items:stretch">
            <label class="btn primary" style="text-align:center">換歌…<input type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" hidden></label>
            ${t.hasBackup ? '<button class="sm" data-a="restore">換回上一版</button>' : ''}
          </div></div>`).join('')}</div>`).join('')}
        <div class="card"><h2>宣傳片音樂</h2><p class="muted">影片和歌對位置、出聲點、漸強：用宣傳片的對位工具調，調好的數字跟 Claude 說。</p>
          <button class="ok" onclick="window.open('/promo/音樂對位拉桿.html','_blank')">打開音樂對位拉桿</button> <button onclick="fetch('/__admin/open-folder',{method:'POST',headers:{'X-Admin':'1'},body:JSON.stringify({which:'promo'})})">打開宣傳片資料夾</button></div>
      </div>
      <p class="faint">換好的歌：有 ?v= 版本號的（大廳主題曲）平台會自動加 1，玩家下次開網頁就抓新的；其他的玩家裝置最慢一天內會換成新的。都要發布到正式站才生效。</p>`;
    if (r.measuring) setTimeout(() => { if (current === this && location.hash === '#music') this.render(); }, 15000);
    for (const tr of main.querySelectorAll('.track')) {
      const k = tr.dataset.k, t = r.tracks.find((x) => x.key === k);
      tr.querySelector('input.note').onchange = (e) => api('music/note', { key: k, note: e.target.value }).then(() => toast('已記下'));
      tr.querySelector('input[type=file]').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        const start = prompt(`把「${f.name}」換成「${t.name}」。\n\n要從第幾秒開始？（從頭就填 0）`, '0'); if (start === null) return;
        const norm = confirm('音量要自動調成跟其他首差不多嗎？（建議按「確定」）');
        toast('轉檔中，大約十幾秒…');
        try {
          const res = await fetch(`/__admin/music/replace?key=${k}&name=${encodeURIComponent(f.name)}&start=${+start || 0}&norm=${norm ? 1 : 0}`, { method: 'POST', headers: { 'X-Admin': '1' }, body: f });
          const j = await res.json(); if (!res.ok) throw new Error(j.error);
          toast(`換好了（${Math.round(j.sec)} 秒）`); this.render();
        } catch (er) { toast(er.message, true); }
      };
      const rb = tr.querySelector('[data-a=restore]');
      if (rb) rb.onclick = async () => { if (!confirm(`「${t.name}」換回上一版？`)) return; try { await api('music/restore', { key: k }); toast('已換回'); this.render(); } catch (er) { toast(er.message, true); } };
    }
  },
};

// ===== AI 戰績 =====
// 背景比賽：沒有真人房間時，台北伺服器每 3 分鐘讓 AI 自己打一場（記錄讀自伺服器 journalctl）
function simCard(sim, srv, bots) {
  if (sim.error) return `<div class="card wide"><h2>背景比賽</h2>${errBox(sim.error)}</div>`;
  const tw = (t) => new Date(t + 8 * 3600e3).toISOString().slice(0, 10), today = tw(sim.now);
  const M = sim.matches, last = M[M.length - 1], since = (ms) => sim.now - ms;
  const rooms = srv?.servers?.reduce((a, s) => a + (s.rooms || 0), 0) ?? null;
  const ev24 = sim.events.filter((e) => e.t > since(864e5)), cnt = (k) => ev24.filter((e) => e.kind === k).length;
  const lastMin = last ? (sim.now - last.t) / 60e3 : Infinity;
  let state;
  if (rooms > 0) state = `<span class="status-warn">暫停中：現在有 ${rooms} 個真人房間在打，背景比賽會讓出來</span>`;
  else if (lastMin > 15) state = `<span class="status-bad">已經 ${Math.round(lastMin)} 分鐘沒有背景比賽（現在沒有真人房間，照理每 3 分鐘一場）→ 可能停了</span>`;
  else state = `<span class="status-ok">正常運作：上一場 ${ago(last.t)}</span>`;
  const skill = bots ? Object.fromEntries(bots.map((b) => [b.name, b.skill])) : null;
  const avg = (names) => names.reduce((a, n) => a + (skill[n] ?? 0), 0) / names.length;
  const upset = (m) => { if (!skill) return false; const wa = m.sa > m.sb, d = avg(m.a) - avg(m.b); return wa ? d <= -0.5 : d >= 0.5; };
  const days = [...new Set(M.map((m) => tw(m.t)))].sort().slice(-7);
  const perDay = days.map((d) => { const x = M.filter((m) => tw(m.t) === d); return { label: d, values: [x.filter((m) => m.mode === '2v2').length, x.filter((m) => m.mode === '6v6').length] }; });
  const todayN = M.filter((m) => tw(m.t) === today).length, recent = M.slice(-200), up = recent.filter(upset).length;
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const team = (names, win) => `<span style="${win ? 'color:var(--text);font-weight:700' : 'color:var(--dim)'}">${esc(names.join('、'))}</span>`;
  const KIND = { stop: '被真人房間打斷', unfinished: '沒打完（不算分）', error: '出錯', load: '重新載入 AI 名單', other: '其他' };
  return `<div class="card wide"><h2>背景比賽（沒有真人房間時 AI 自己打）</h2><p>${state}</p>
    <div class="kpis"><span class="kpi"><small>今天打了</small><span class="big">${todayN}</span> 場</span>
      <span class="kpi"><small>最近 7 天</small><span class="big">${N(M.length)}</span> 場</span>
      <span class="kpi"><small>一場比賽多長</small><span class="big">${Math.round(mean(recent.map((m) => m.sec)) / 60 * 10) / 10}</span> 分鐘</span>
      <span class="kpi"><small>伺服器算一場要</small><span class="big">${mean(recent.map((m) => m.calc)).toFixed(1)}</span> 秒</span>
      <span class="kpi"><small>24 小時內被打斷</small><span class="big">${cnt('stop')}</span> 次</span>
      <span class="kpi"><small>沒打完／出錯</small><span class="big">${cnt('unfinished')}／${cnt('error')}</span></span>
      ${skill ? `<span class="kpi"><small>爆冷（弱隊贏）</small><span class="big">${pct(up, recent.length)}</span></span>` : ''}</div>
    <h2 style="margin-top:14px">每天場數</h2>${bars(perDay, [{ name: '2v2', color: '#2BB3A3' }, { name: '6v6', color: '#C98F12' }])}
    <h2 style="margin-top:14px">最近的比賽</h2><div class="list-scroll" style="max-height:340px"><table><tr><th>時間</th><th>模式</th><th>隊伍 A</th><th class="num">比分</th><th>隊伍 B</th><th class="num">比賽</th>${skill ? '<th>實力差</th>' : ''}</tr>
      ${M.slice(-40).reverse().map((m) => `<tr><td class="faint" style="white-space:nowrap">${when(m.t)}</td><td>${m.mode}</td><td>${team(m.a, m.sa > m.sb)}</td><td class="num"><b>${m.sa}:${m.sb}</b></td><td>${team(m.b, m.sb > m.sa)}</td><td class="num faint">${Math.round(m.sec / 60 * 10) / 10} 分</td>
        ${skill ? `<td>${(avg(m.a) - avg(m.b)).toFixed(1)}${upset(m) ? ' <span class="chip wait">爆冷</span>' : ''}</td>` : ''}</tr>`).join('')}</table></div>
    ${sim.events.filter((e) => e.kind !== 'load').length ? `<details style="margin-top:10px"><summary class="faint">其他記錄（被打斷、沒打完、出錯）</summary><table>${sim.events.filter((e) => e.kind !== 'load').slice(-30).reverse().map((e) => `<tr><td class="faint" style="white-space:nowrap">${when(e.t)}</td><td><span class="chip ${e.kind === 'error' ? 'test' : ''}">${KIND[e.kind]}</span></td><td class="faint">${esc(e.msg)}</td></tr>`).join('')}</table></details>` : ''}
    ${skill ? '' : '<p class="faint">填了 Supabase 伺服器金鑰後，還會顯示每場的實力差、爆冷比例。</p>'}</div>`;
}
PAGES.ai = {
  async render() {
    main.innerHTML = `<h1>AI 戰績</h1><p class="sub">30 個隱藏 AI 在伺服器背景互打累積的天梯分數。「隱藏實力」是 AI 真正的強度（0.6 新手～5 企聯），分數應該跟著實力往上排。</p>
      <div class="grid" id="ai-sim" style="margin-bottom:16px"><div class="card wide"><h2>背景比賽</h2><p class="muted">讀取台北伺服器記錄中…</p></div></div>
      <div class="grid" id="ai"><div class="card wide"><p class="muted">讀取中…</p></div></div>`;
    const simP = api('ai/sim').catch((e) => ({ error: e.message })), srvP = api('overview/servers').catch(() => null);
    const [r, lv] = await Promise.all([api('ai'), api('ai/levels')]);
    const box = $('#ai');
    Promise.all([simP, srvP]).then(([sim, srv]) => { if ($('#ai-sim')) { $('#ai-sim').innerHTML = simCard(sim, srv, r.bots || null); hookTips($('#ai-sim')); } });
    const lvCard = `<div class="card wide"><h2>AI 五個等級的數值</h2><p class="faint">src/gym/game/12-match-2v2.js 的 VM_LEVELS（要改到 <a href="#aitune">🎛️ 調整 AI</a>）</p>
      <table><tr><th>等級</th><th class="num">跑速</th><th class="num">反應（秒）</th><th class="num">接球誤差</th><th class="num">舉球誤差</th><th class="num">扣球速度</th><th class="num">失誤率</th><th class="num">出界率</th><th class="num">上來攔網</th></tr>
      ${lv.levels.map((l) => `<tr><td>${l.lv} ${esc(l.name)}</td><td class="num">${l.speed}</td><td class="num">${l.react}</td><td class="num">${l.passErr}</td><td class="num">${l.setErr}</td><td class="num">${l.spike ? l.spike.join('～') : ''}</td><td class="num">${pct(l.miss, 1)}</td><td class="num">${pct(l.out, 1)}</td><td class="num">${pct(l.block, 1)}</td></tr>`).join('')}</table>
      ${lv.curve ? `<p class="faint">積分賽玩家分數 → 對手 AI 強度：${lv.curve.map(([a, b]) => `${N(a)} 分＝${b}`).join('、')}</p>` : ''}</div>`;
    if (r.need) { box.innerHTML = `<div class="card wide">${needBox('Supabase 伺服器金鑰')}</div>` + lvCard; return; }
    if (r.error) { box.innerHTML = `<div class="card wide">${errBox(r.error)}</div>` + lvCard; return; }
    const wr = (m) => (m && m.games ? Math.round((m.wins / m.games) * 100) + '%' : '—');
    const rk2 = r.bots.slice().sort((a, b) => (b.m2?.rating ?? 0) - (a.m2?.rating ?? 0)), bad = [];
    // 實力和分數排名差很多的 AI（可能卡住或強度設錯）
    const bySkill = r.bots.slice().sort((a, b) => b.skill - a.skill).map((b) => b.id);
    rk2.forEach((b, i) => { const d = bySkill.indexOf(b.id) - i; if (Math.abs(d) >= 8 && (b.m2?.games || 0) >= 20) bad.push(`${b.name}（實力第 ${bySkill.indexOf(b.id) + 1}，分數第 ${i + 1}）`); });
    const days = Object.keys(r.perDay).sort().slice(-30);
    const pl = r.players || [], pl2 = pl.filter((p) => p.mode === '2v2' && p.games > 0), pl6 = pl.filter((p) => p.mode === '6v6' && p.games > 0);
    const med = (a) => { const s = a.map((p) => p.rating).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
    box.innerHTML = `
      <div class="card"><h2>概況</h2><div class="kpis">
        <span class="kpi"><small>AI 2v2 打過的場數</small><span class="big">${N(r.bots.reduce((a, b) => a + (b.m2?.games || 0), 0) / 2 | 0)}</span></span>
        <span class="kpi"><small>最近更新</small><span class="big" style="font-size:20px">${ago(r.bots.map((b) => b.m2?.updated_at).sort().pop())}</span></span></div>
        ${bad.length ? `<p class="status-warn">排名跟實力差很多：${esc(bad.join('、'))}</p>` : '<p class="status-ok">分數排名大致跟實力一致</p>'}</div>
      <div class="card"><h2>真人玩家積分</h2><div class="kpis">
        <span class="kpi"><small>打過 2v2 的人</small><span class="big">${N(pl2.length)}</span></span><span class="kpi"><small>中位數分數</small><span class="big">${N(med(pl2))}</span></span>
        <span class="kpi"><small>打過 6v6 的人</small><span class="big">${N(pl6.length)}</span></span><span class="kpi"><small>中位數</small><span class="big">${N(med(pl6))}</span></span></div>
        ${r.playersError ? errBox(r.playersError) : ''}</div>
      <div class="card wide"><h2>每天積分賽場數（最近 30 天）</h2>${r.matchesError ? errBox(r.matchesError) : bars(days.map((d) => ({ label: d, values: [r.perDay[d]['2v2'] || 0, r.perDay[d]['6v6'] || 0] })), [{ name: '2v2', color: '#2BB3A3' }, { name: '6v6', color: '#C98F12' }])}</div>
      <div class="card wide"><h2>實力 vs 2v2 分數</h2><p class="faint">每一點是一個 AI；越往右越強，應該越往上。滑過去看名字。</p>${scatter(r.bots.filter((b) => b.m2).map((b) => ({ x: b.skill, y: b.m2.rating, tip: `<b>${esc(b.name)}</b><br>實力 ${b.skill}<br>2v2 ${N(b.m2.rating)} 分（${b.m2.games} 場、勝率 ${wr(b.m2)}）` })), { xName: '隱藏實力', yName: '2v2 分數' })}</div>
      <div class="card wide"><h2>AI 天梯</h2><div class="list-scroll"><table><tr><th>#</th><th>名字</th><th class="num">隱藏實力</th><th class="num">2v2 分數</th><th class="num">場數</th><th class="num">勝率</th><th class="num">6v6 分數</th><th class="num">場數</th><th class="num">勝率</th></tr>
        ${rk2.map((b, i) => `<tr><td>${i + 1}</td><td>${esc(b.name)}</td><td class="num">${b.skill}</td><td class="num"><b>${N(b.m2?.rating)}</b></td><td class="num">${N(b.m2?.games)}</td><td class="num">${wr(b.m2)}</td><td class="num">${N(b.m6?.rating)}</td><td class="num">${N(b.m6?.games)}</td><td class="num">${wr(b.m6)}</td></tr>`).join('')}</table></div>
        <p class="faint">平台每小時記一次分數（開著平台才會記），之後可以看走勢：目前記了 ${r.history.length} 次。</p></div>` + lvCard;
    hookTips(box);
  },
};

// ===== 調整 AI（12-11）=====
//   五個等級的數值、積分 → 強度、低分玩家的電腦隊友、舉給真人的機率；存檔後可以「試打」看電腦自己打的數字
PAGES.aitune = {
  async render() {
    main.innerHTML = `<h1>調整 AI</h1><p class="sub">改的是這台電腦的遊戲檔案（改之前都有備份）。存檔後按「試打」，讓電腦用新數值自己打幾場、看數字有沒有變好。<br>要給玩家：發布到正式站（練習模式），<b>積分賽和開房比賽的電腦在台北伺服器上算，要另外叫 Claude 更新台北</b>。</p>
      <div class="grid" id="at"><div class="card wide"><p class="muted">讀取中…</p></div></div>`;
    try { this.d = await api('ai/tune'); } catch (e) { $('#at').innerHTML = `<div class="card wide">${errBox(e.message)}</div>`; return; }
    this.draw();
  },
  draw() {
    const d = this.d, F = d.fields, on = d.online;
    const show = (f, v) => (v == null ? '' : f.pct ? Math.round(v * 1000) / 10 : v);
    const diff = (a, b) => on && b != null && Math.abs(a - b) > 1e-9;
    const cell = (f, L, i) => { const o = on?.levels?.[i]?.[f.k], ch = diff(L[f.k], o);
      return `<td class="num"><input type="number" data-lv="${L.lv}" data-k="${f.k}" step="${f.pct ? f.step * 100 : f.step}" value="${show(f, L[f.k])}" style="width:78px${ch ? ';border-color:var(--orange)' : ''}">${ch ? `<div class="faint" style="font-size:11px">線上 ${show(f, o)}</div>` : ''}</td>`; };
    const curve = (d.curve || []).map((p, i) => `<tr><td><input type="number" data-cv="${i}" data-j="0" step="100" value="${p[0]}" style="width:90px"> 分</td><td>→ 強度 <input type="number" data-cv="${i}" data-j="1" step="0.05" value="${p[1]}" style="width:70px"></td><td class="faint">${on?.curve?.[i] && (on.curve[i][0] !== p[0] || on.curve[i][1] !== p[1]) ? `線上 ${on.curve[i][0]} 分 → ${on.curve[i][1]}` : ''}</td></tr>`).join('');
    $('#at').innerHTML = `
      ${d.coreSame ? '' : '<div class="card wide"><div class="err">網頁版和台北伺服器版的數值檔不一樣（可能有人改了 src/gym 還沒重新產生伺服器檔）。存檔會兩邊都改成這裡的數字。</div></div>'}
      <div class="card wide"><h2>五個等級的數值</h2>
        <p class="faint">積分賽的電腦強度是小數（例如 1.4＝新手和球友中間），兩級之間照比例混合。橘框＝跟線上版本不一樣。滑過項目名稱看說明。</p>
        <div style="overflow-x:auto"><table><tr><th>項目</th>${d.levels.map((L) => `<th class="num">${L.lv} ${esc(L.name)}</th>`).join('')}</tr>
        ${F.map((f) => `<tr><td data-tip="${esc(f.tip)}" style="white-space:nowrap;cursor:help"><b>${f.name}</b> <span class="faint">${f.pct ? '%' : f.unit}</span></td>${d.levels.map((L, i) => cell(f, L, i)).join('')}</tr>`).join('')}</table></div></div>
      <div class="card"><h2>積分 → 電腦強度</h2>
        <p class="faint">積分賽裡，對手電腦照真人的平均積分決定強度。強度 1＝新手、2＝球友、3＝高手、4＝校隊、5＝企聯；<b>低於 1</b> 會比新手更弱（0＝弱一半、-1＝最弱）。</p>
        <table>${curve}</table></div>
      <div class="card"><h2>其他</h2>
        <p><b>真人的電腦隊友</b>（只限對手全是電腦；對手有真人時，電腦隊友跟真人同強度）<br>${['新手以下／新手','球友','高手','校隊','企聯'].map((nm, i) => `<span style="display:inline-block;margin:3px 10px 3px 0">${nm} → <select data-mate="${i + 1}">${[1, 2, 3, 4, 5].map((v) => `<option value="${v}"${d.mate?.[i + 1] === v ? ' selected' : ''}>${['','1 新手','2 球友','3 高手','4 校隊','5 企聯'][v]}</option>`).join('')}</select>${on?.mate && on.mate[i + 1] !== d.mate?.[i + 1] ? `<span class="faint">（線上 ${['','1 新手','2 球友','3 高手','4 校隊','5 企聯'][on.mate[i + 1]] || '—'}）</span>` : ''}</span>`).join('')}</p>
        <p><b>電腦舉給真人的機率</b><br>3 打 3 以上、6 打 6：電腦舉球時先挑真人的機率 <input type="number" id="hs" step="5" value="${d.human == null ? '' : Math.round(d.human * 100)}" style="width:70px"> %（2 打 2 本來就是誰接第一球就舉給誰）。
        ${on?.human != null && on.human !== d.human ? `<br><span class="faint">線上 ${Math.round(on.human * 100)}%</span>` : ''}</p></div>
      <div class="card wide"><div class="row" style="gap:8px"><button class="primary" id="at-save">存檔</button><button id="at-undo">放棄沒存的修改</button><button id="at-online">全部填回線上版本的數字</button><span class="faint" id="at-msg"></span></div></div>
      <div class="card wide"><h2>試打（電腦自己打，用存好的數值）</h2>
        <div class="row" style="gap:10px;flex-wrap:wrap"><div class="seg" id="sm-mode"><button data-v="2" class="on">2 打 2</button><button data-v="6">6 打 6</button></div>
          <label>A 隊強度 <input type="number" id="sm-a" value="3" step="0.1" min="1" max="5" style="width:64px"></label>
          <label>B 隊強度 <input type="number" id="sm-b" value="3" step="0.1" min="1" max="5" style="width:64px"></label>
          <label data-tip="積分 1000 分＝0.5、0 分＝1；只套在 B 隊">B 隊菜鳥程度 <input type="number" id="sm-rk" value="0" step="0.1" min="0" max="1" style="width:64px"></label>
          <label>場數 <input type="number" id="sm-n" value="6" min="1" max="20" style="width:56px"></label>
          <button class="ok" id="sm-go">試打</button><span class="faint" id="sm-msg"></span></div>
        <p class="faint">一場 2 打 2 大約 1 秒、6 打 6 大約 4 秒。結果會留在下面的表，改數值前後各打一次就能比較。</p>
        <div id="sm-res"></div></div>`;
    hookTips($('#at'));
    const msg = (t, bad) => { const m = $('#at-msg'); m.textContent = t; m.style.color = bad ? '#ffa58a' : ''; };
    $('#at-undo').onclick = () => this.draw();
    $('#at-online').onclick = () => { if (!on) return toast('讀不到線上版本', true); this.d = { ...this.d, levels: on.levels, curve: on.curve, mate: on.mate, human: on.human }; this.draw(); msg('已填回線上版本，按「存檔」才會寫進去'); };
    $('#at-save').onclick = async () => {
      const levels = d.levels.map((L) => { const o = { lv: L.lv }; for (const f of F) { const el = $(`input[data-lv="${L.lv}"][data-k="${f.k}"]`); const v = parseFloat(el.value); o[f.k] = f.pct ? v / 100 : v; } return o; });
      const cv = (d.curve || []).map((_, i) => [0, 1].map((j) => parseFloat($(`input[data-cv="${i}"][data-j="${j}"]`).value)));
      const body = { levels, curve: cv, mate: Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, +$(`select[data-mate="${k}"]`).value])), human: parseFloat($('#hs').value) / 100 };
      $('#at-save').disabled = true; msg('存檔中（要重新組 gym.html，大約 10 秒）…');
      try { const r = await api('ai/tune', body); this.d = await api('ai/tune'); this.draw(); msg(r.changed.length ? '已存：' + r.changed.join('、') + '。可以試打看看；要給玩家請發布＋叫 Claude 更新台北。' : '沒有改到東西'); }
      catch (e) { msg(e.message, true); $('#at-save').disabled = false; }
    };
    for (const b of $('#sm-mode').querySelectorAll('button')) b.onclick = () => { for (const x of $('#sm-mode').querySelectorAll('button')) x.classList.toggle('on', x === b); };
    $('#sm-go').onclick = async () => {
      const mode = $('#sm-mode .on').dataset.v, a = $('#sm-a').value, b = $('#sm-b').value, rk = $('#sm-rk').value, n = $('#sm-n').value;
      $('#sm-go').disabled = true; $('#sm-msg').textContent = '電腦打球中…';
      try { const r = await api('ai/tune/sim', { mode, a, b, rk, games: n }); this.sims.unshift({ t: Date.now(), mode, a, b, rk, r }); this.sims = this.sims.slice(0, 12); localStorage.setItem('po-ai-sims', JSON.stringify(this.sims)); $('#sm-msg').textContent = `打完 ${r.games} 場（${(r.ms / 1000).toFixed(0)} 秒）`; }
      catch (e) { $('#sm-msg').textContent = e.message; }
      $('#sm-go').disabled = false; this.simTable();
    };
    this.simTable();
  },
  sims: (() => { try { return JSON.parse(localStorage.getItem('po-ai-sims')) || []; } catch { return []; } })(),
  simTable() {
    const box = $('#sm-res'); if (!box) return;
    if (!this.sims.length) { box.innerHTML = '<p class="faint">還沒有試打結果</p>'; return; }
    const H = (t, tip) => `<th class="num" data-tip="${esc(tip)}" style="cursor:help">${t}</th>`;
    const top = (why) => Object.entries(why || {}).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${esc(k)} ${v}`).join('、');
    box.innerHTML = `<div class="list-scroll"><table><tr><th>時間</th><th>模式</th><th class="num">A／B 強度</th>${H('A 隊勝', 'A 隊贏幾場')}${H('平均比分', 'A:B')}${H('扣球得分', '扣球直接得分的比例')}${H('被攔', '扣球被攔網的比例')}${H('被接起', '扣球被對方接起來的比例')}${H('扣球失誤', '扣出界、掛網等失誤的比例')}${H('該攔沒攔', '對方在網前扣球、前排卻沒人起跳的比例（越低越好）')}${H('身邊沒接', '球落在離電腦 1.2 公尺內卻沒碰到的比例（越低越好）')}${H('發呆', '每 100 分有幾次該接球的電腦站著不動（越低越好）')}${H('每分碰球', '每一分平均碰幾下球（越多＝來回越長）')}<th>最常見的得分原因</th></tr>
      ${this.sims.map((s) => { const r = s.r, g = r.games, at = r.atk || {}; return `<tr><td class="faint" style="white-space:nowrap">${when(s.t)}</td><td>${s.mode === '6' ? '6v6' : '2v2'}</td><td class="num">${s.a}／${s.b}${+s.rk ? `<span class="faint">（菜鳥 ${s.rk}）</span>` : ''}</td>
        <td class="num">${r.winA}／${g}</td><td class="num">${(r.ptsA / g).toFixed(1)}:${(r.ptsB / g).toFixed(1)}</td><td class="num">${at.kill ?? 0}%</td><td class="num">${at.blocked ?? 0}%</td><td class="num">${at.dug ?? 0}%</td><td class="num">${at.error ?? 0}%</td>
        <td class="num">${r.noBlockPct}%</td><td class="num">${r.standLandPct}%</td><td class="num">${r.frozenPer100}</td><td class="num">${r.touchesPerRally}</td><td class="faint">${top(r.why)}</td></tr>`; }).join('')}</table></div>
      <button class="sm" id="sm-clear" style="margin-top:6px">清掉結果</button>`;
    hookTips(box);
    $('#sm-clear').onclick = () => { this.sims = []; localStorage.removeItem('po-ai-sims'); this.simTable(); };
  },
};

// ===== 流量監控 =====
PAGES.traffic = {
  async render() {
    main.innerHTML = `<h1>流量監控</h1><p class="sub">網站（Cloudflare）、資料庫（Supabase）、連線對打（台北伺服器）、備援連線（Ably）。上限可以在金鑰設定改。</p><div class="grid" id="tf"><div class="card wide"><p class="muted">讀取中（要連四個地方，大約 10 秒）…</p></div></div>`;
    const r = await api('traffic'), L = r.limits, box = $('#tf');
    const tw = r.taipei, cf = r.cloudflare, sb = r.supabase, ab = r.ably;
    const twDays = tw.vnstat?.length ? tw.vnstat : tw.daily || [];
    const monthTw = twDays.filter((d) => d.d.slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((a, d) => a + d.rx + d.tx, 0);
    const cfMonth = (cf.days || []).filter((d) => d.d.slice(0, 7) === new Date().toISOString().slice(0, 7));
    const cfBytes = cfMonth.reduce((a, d) => a + d.bytes, 0), cfToday = (cf.days || []).slice(-1)[0];
    const fnToday = (cf.fn || []).slice(-1)[0];
    const alerts = [];
    if (fnToday && fnToday.req > L.cfFuncPerDay * 0.7) alerts.push(`Cloudflare 函式今天已用 ${pct(fnToday.req, L.cfFuncPerDay)}（每天上限 ${N(L.cfFuncPerDay)} 次）`);
    if (cf.days?.length > 7) { const d = cf.days, last = d[d.length - 1], avg = d.slice(-8, -1).reduce((a, x) => a + x.bytes, 0) / 7; if (avg && last.bytes > avg * 2.5) alerts.push(`網站今天流量是前 7 天平均的 ${(last.bytes / avg).toFixed(1)} 倍`); }
    if (cfToday && cfToday.threats > 100) alerts.push(`Cloudflare 今天擋了 ${N(cfToday.threats)} 個可疑請求`);
    if (monthTw > L.taipeiGBPerMonth * 1e9 * 0.7) alerts.push(`台北伺服器本月流量已到上限的 ${pct(monthTw, L.taipeiGBPerMonth * 1e9)}`);
    if (tw.service && tw.service !== 'active') alerts.push('台北伺服器的遊戲程式沒有在跑！');
    if (tw.logs?.length) alerts.push(`台北伺服器最近 24 小時有 ${tw.logs.length} 筆警告／錯誤記錄`);
    box.innerHTML = `
      <div class="card wide"><h2>提醒</h2>${alerts.length ? alerts.map((a) => `<div class="status-warn">${esc(a)}</div>`).join('') : '<div class="status-ok">沒有異常</div>'}</div>
      <div class="card" id="tf-bill"></div>
      <div class="card"><h2>台北伺服器</h2>${tw.error ? errBox(tw.error) : `
        <div class="kpis"><span class="kpi"><small>遊戲程式</small><span class="big" style="font-size:20px">${tw.service === 'active' ? '🟢 運作中' : '🔴 ' + esc(tw.service)}</span></span>
          <span class="kpi"><small>已開機</small><span class="big" style="font-size:20px">${(tw.uptime / 86400).toFixed(1)} 天</span></span>
          <span class="kpi"><small>CPU 負載</small><span class="big" style="font-size:20px">${pct(tw.load[0], tw.cpus)}</span></span>
          <span class="kpi"><small>記憶體</small><span class="big" style="font-size:20px">${tw.mem ? pct(tw.mem.total - tw.mem.avail, tw.mem.total) : '—'}</span></span>
          <span class="kpi"><small>硬碟</small><span class="big" style="font-size:20px">${tw.disk ? pct(tw.disk.used, tw.disk.total) : '—'}</span></span></div>
        <p>開機以來：送出 <b>${GB(tw.nic?.tx)}</b>、收到 <b>${GB(tw.nic?.rx)}</b>（平均每天約 ${GB(((tw.nic?.tx || 0) + (tw.nic?.rx || 0)) / Math.max(1, tw.uptime / 86400))}）</p>
        ${twDays.length ? '<h2 style="margin-top:12px">每天流量</h2>' + bars(twDays.slice(-30).map((d) => ({ label: d.d, values: [d.tx, d.rx] })), [{ name: '送出', color: '#2BB3A3' }, { name: '收到', color: '#C98F12' }], { fmt: GB })
          : tw.vnstat ? '<p class="faint">每天的流量：伺服器的流量記錄（vnstat，12-08 裝的）剛開始記，幾分鐘後就會有今天的數字，之後一天一條。</p>' : '<p class="faint">每天的流量：伺服器上沒有流量記錄程式（vnstat），平台只能從開著的時候開始記。</p>'}
        ${tw.logs?.length ? `<details><summary class="faint">最近的警告／錯誤</summary><pre class="faint" style="white-space:pre-wrap">${esc(tw.logs.join('\n'))}</pre></details>` : ''}`}</div>
      <div class="card"><h2>網站（Cloudflare）</h2>${cf.need ? needBox('Cloudflare 金鑰') : cf.error ? errBox(cf.error) : `
        <div class="kpis"><span class="kpi"><small>本月下載量</small><span class="big">${GB(cfBytes)}</span></span>
          <span class="kpi"><small>今天請求</small><span class="big">${N(cfToday?.req)}</span></span>
          <span class="kpi"><small>今天不重複訪客</small><span class="big">${N(cfToday?.uniq)}</span></span>
          <span class="kpi"><small>快取命中</small><span class="big">${cfToday ? pct(cfToday.cached, cfToday.bytes) : '—'}</span></span></div>
        ${cf.daysError ? errBox(cf.daysError) : ''}
        <h2 style="margin-top:12px">每天下載量</h2>${bars((cf.days || []).map((d) => ({ label: d.d, values: [d.bytes], tip: `下載 ${GB(d.bytes)}<br>請求 ${N(d.req)}<br>訪客 ${N(d.uniq)}<br>快取 ${pct(d.cached, d.bytes)}<br>擋下可疑 ${N(d.threats)}` })), [{ name: '下載量', color: '#2BB3A3' }], { fmt: GB })}
        <h2 style="margin-top:12px">網站函式（API）每天次數</h2>${cf.fnError ? `<p class="faint">${esc(cf.fnError)}</p>` : bars((cf.fn || []).map((d) => ({ label: d.d, values: [d.req], tip: `${N(d.req)} 次（錯誤 ${N(d.err)}）` })), [{ name: '次數', color: '#2BB3A3' }], { limit: L.cfFuncPerDay })}`}</div>
      <div class="card wide"><h2>最吃流量的檔案（最近 24 小時）</h2>${cf.need ? needBox('Cloudflare 金鑰') : cf.topError ? errBox(cf.topError) : `<table><tr><th>檔案</th><th class="num">次數</th><th class="num">總共</th><th class="num">平均一次</th></tr>
        ${(cf.top || []).map((t) => `<tr><td>${esc(t.path)}</td><td class="num">${N(t.n)}</td><td class="num"><b>${GB(t.bytes)}</b></td><td class="num">${GB(t.bytes / Math.max(1, t.n))}</td></tr>`).join('')}</table>`}</div>
      <div class="card"><h2>資料庫（Supabase）</h2>${sb.need ? needBox('Supabase 管理金鑰') : sb.error ? errBox(sb.error) : `
        <p class="faint">最近 7 天的請求數（帳號、戰績、存檔）。傳出流量和資料庫大小看 <a href="${sb.usageUrl}" target="_blank">Supabase 用量頁</a>（免費額度每月 ${L.sbEgressGB} GB）。</p>
        ${bars((() => { const m = {}; for (const x of sb.rows) { const d = String(x.t).slice(0, 10); m[d] ||= [0, 0]; m[d][0] += x.rest + x.storage + x.realtime; m[d][1] += x.auth; } return Object.keys(m).sort().map((d) => ({ label: d, values: m[d] })); })(), [{ name: '資料讀寫', color: '#2BB3A3' }, { name: '登入', color: '#C98F12' }])}`}</div>
      <div class="card"><h2>備援連線（Ably）</h2>${ab.need ? needBox('Ably 金鑰') : ab.error ? errBox(ab.error) : `
        <p>本月訊息 <b>${N(ab.days.filter((d) => d.d.slice(0, 7) === new Date().toISOString().slice(0, 7)).reduce((a, d) => a + d.msgs, 0))}</b>／上限 ${N(L.ablyMsgPerMonth)}</p>
        ${bars(ab.days.map((d) => ({ label: d.d, values: [d.msgs], tip: `訊息 ${N(d.msgs)}<br>最多同時連線 ${N(d.peak)}` })), [{ name: '訊息', color: '#2BB3A3' }])}`}</div>`;
    hookTips(box); billingCard($('#tf-bill'));
  },
};

// ===== 金鑰設定 =====
const KEY_INFO = [
  ['sbService', 'Supabase 伺服器金鑰', 'AI 戰績、玩家積分', 'Supabase 網站 → 你的專案 → 左下齒輪 Project Settings → API Keys → 「Secret keys」那一把（sb_secret_ 開頭）。這把權限很大，只會存在這台電腦。'],
  ['sbPat', 'Supabase 管理金鑰', '資料庫請求量', 'Supabase 網站右上頭像 → Account preferences → Access Tokens → Generate new token，名字填 play-one-admin。'],
  ['cfToken', 'Cloudflare 金鑰', '網站流量、網站版本', '（12-08 新版畫面）打開 dash.cloudflare.com/profile/api-tokens → 右上藍色「+ Create token」→ Token name 填 playone-admin → Policies 第一行「Start from scratch」→「Start with an Account policy」→ Account 選你的帳號 → 搜尋框打 Analytics 勾「Account Analytics」的 Read、再打 Pages 勾「Cloudflare Pages」的 Read → 再加一個「Start with a Zone policy」→ 選 playone.fyi → 搜尋 Analytics 勾 Read → 最下面建立，複製出現的那串（只會出現一次）貼到這裡。'],
  ['cfAccount', 'Cloudflare 帳號 ID', '網站版本、函式次數', 'Cloudflare 首頁點 playone.fyi → 右下角「Account ID」那串（32 個英數字）。'],
  ['cfZone', 'Cloudflare 網域（可不填）', '', '不填就是 playone.fyi。'],
  ['ablyKey', 'Ably 金鑰', '備援連線用量', 'Ably 網站 → 你的 App → API Keys → 複製有 Statistics 權限的那把（像 xxxx.yyyy:zzzz）。'],
];
PAGES.settings = {
  async render() {
    const s = await api('settings');
    main.innerHTML = `<h1>金鑰設定</h1><p class="sub">只存在這台電腦（D:\\開排球場\\volleygame\\管理平台\\secrets.json），不會上傳。已經填過的只顯示頭尾幾個字。</p>
      <div class="grid">${KEY_INFO.map(([k, n, use, how]) => `<div class="card"><h2>${n} ${s.keys[k] ? '<span class="chip live">已填</span>' : '<span class="chip">沒填</span>'}</h2>
        ${use ? `<p class="faint">用在：${use}</p>` : ''}<p class="muted" style="font-size:13px">${how}</p>
        <div class="row"><input type="password" data-k="${k}" placeholder="${esc(s.keys[k] || '貼上')}" style="flex:1"><button class="sm" data-save="${k}">存</button>${s.keys[k] ? `<button class="sm" data-clear="${k}">清掉</button>` : ''}</div></div>`).join('')}
        <div class="card"><h2>用量上限（提醒用）</h2><p class="faint">照你的方案填，數字以官網為準。</p>
          ${[['cfFuncPerDay', 'Cloudflare 函式每天次數'], ['sbEgressGB', 'Supabase 每月流量 GB'], ['ablyMsgPerMonth', 'Ably 每月訊息'], ['taipeiGBPerMonth', '台北伺服器每月流量 GB']].map(([k, n]) => `<div class="slider" style="grid-template-columns:1fr 130px"><span>${n}</span><input type="number" data-lim="${k}" value="${s.limits[k]}"></div>`).join('')}
          <button class="ok" id="save-lim">存上限</button></div></div>`;
    main.onclick = async (e) => {
      const k = e.target.dataset.save || e.target.dataset.clear; if (!k && e.target.id !== 'save-lim') return;
      try {
        if (e.target.id === 'save-lim') { const limits = {}; for (const i of main.querySelectorAll('[data-lim]')) limits[i.dataset.lim] = +i.value; await api('settings', { limits }); }
        else { const v = e.target.dataset.clear ? '' : main.querySelector(`input[data-k="${k}"]`).value; if (!e.target.dataset.clear && !v.trim()) return toast('先貼上金鑰', true); await api('settings', { [k]: v }); }
        toast('已存'); this.render();
      } catch (er) { toast(er.message, true); }
    };
  },
  leave() { main.onclick = null; },
};

// ===== 手機按鍵 =====
PAGES.touch = {
  async render() {
    const cur = await api('touch');
    main.innerHTML = `<h1>手機按鍵</h1><p class="sub">在下面的手機畫面拖按鍵、調大小，調好按「存成所有玩家的預設」。自己調過按鍵的玩家會保留他自己的位置；發布後才生效。</p>
      <div class="row" style="margin-bottom:10px">
        <button class="primary" id="t-save">存成所有玩家的預設</button>
        <button id="t-clear">清掉平台預設（回到原本設計的位置）</button>
        <span class="faint">${cur.ready ? (Object.keys(cur.layout).length ? '目前平台預設有調：' + Object.keys(cur.layout).join('、') : '目前沒有平台預設（用原本設計的位置）') : esc(cur.error)}</span></div>
      <div class="frame-wrap" style="height:calc(100vh - 190px);min-height:520px"><iframe id="t-frame" src="/tools/touch-tune.html" style="width:100%;height:100%"></iframe></div>
      <p class="faint">畫面裡「全部回預設」＝清掉這次調的、回到現在的預設。道具格（🍳）的位置只是參考，第一期還不會存。</p>`;
    $('#t-save').onclick = async () => {
      const w = $('#t-frame').contentWindow; let L = {};
      try { L = JSON.parse(w.localStorage.getItem('vb.touchLayout2') || '{}'); } catch { /* 空的 */ }
      const merged = { ...cur.layout, ...L };
      if (!Object.keys(merged).length) return toast('還沒調任何按鍵', true);
      if (!confirm('存成所有玩家的預設？（會重新組 gym.html，發布後生效）')) return;
      try { await api('touch', { layout: merged }); w.localStorage.removeItem('vb.touchLayout2'); toast('存好了，畫面重新載入'); this.render(); } catch (er) { toast(er.message, true); }
    };
    $('#t-clear').onclick = async () => {
      if (!confirm('清掉平台預設，回到原本設計的按鍵位置？')) return;
      try { await api('touch', { layout: {} }); $('#t-frame').contentWindow.localStorage.removeItem('vb.touchLayout2'); toast('已清掉'); this.render(); } catch (er) { toast(er.message, true); }
    };
  },
};

// ===== 介面調整 =====
PAGES.ui = {
  dev: 'desktop', page: 'game', sel: null, pick: false,
  async render() {
    const r = await api('ui');
    this.cat = r.catalog; this.data = r.data; this.saved = JSON.stringify(r.data);
    main.innerHTML = `<h1>介面調整</h1><p class="sub">電腦版、手機版分開調。直接點預覽畫面上的東西就能選（選起來的再點一下＝真的按，例如切分頁），拉大小、位置、透明度。按「存檔」才會寫進遊戲，發布到正式站後所有玩家才看得到。</p>
      ${r.ready ? '' : `<p class="err">${esc(r.error)}</p>`}
      <div class="row" style="margin-bottom:10px">
        <div class="seg" id="u-dev"><button data-v="desktop">🖥️ 電腦版</button><button data-v="mobile">📱 手機版</button></div>
        <div class="seg" id="u-page">${r.pages.map((p) => `<button data-v="${p.key}">${esc(p.name)}</button>`).join('')}</div>
        <button id="u-reload" class="sm">重新載入畫面</button>
        <span style="flex:1"></span>
        <span id="u-dirty" class="faint"></span>
        <button class="primary" id="u-save">存檔</button></div>
      <div class="tune"><div><div class="frame-wrap" id="u-wrap"><iframe id="u-frame"></iframe></div><p class="faint" id="u-hint"></p></div>
        <div class="card ctl"><h2>元件</h2><div class="row" style="gap:6px"><button id="u-pick" class="sm">🎯 點畫面選</button><button id="u-add-text" class="sm">＋ 文字</button><button id="u-add-img" class="sm">＋ 圖片</button><input type="file" id="u-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
          <p class="faint" style="margin:6px 0">選好後在畫面上直接拖曳移動、拉右下角縮放；Delete 刪除、方向鍵微調</p>
          <div class="el-list" id="u-list"></div><div id="u-edit"><p class="faint">先選一個元件</p></div>
          <hr style="border-color:var(--line)"><button class="sm" id="u-reset-all">這個版本全部重設</button></div></div>`;
    const segs = () => { for (const [id, v] of [['u-dev', this.dev], ['u-page', this.page]]) for (const b of $('#' + id).children) b.classList.toggle('on', b.dataset.v === v); };
    $('#u-dev').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== this.dev) { this.dev = v; this.sel = null; segs(); this.load(); } };
    $('#u-page').onclick = (e) => { const v = e.target.dataset.v; if (v && v !== this.page) { this.page = v; this.sel = null; segs(); this.load(); } };
    $('#u-reload').onclick = () => this.load();
    $('#u-pick').onclick = () => { this.pick = !this.pick; $('#u-pick').classList.toggle('primary', this.pick); this.syncDrag(); };
    $('#u-add-text').onclick = () => this.addText();
    $('#u-add-img').onclick = () => { this.swapId = null; $('#u-file').click(); };
    $('#u-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) this.addImage(f); };
    this.onKeyMain = (e) => { if (location.hash === '#ui') this.onKey(e); }; addEventListener('keydown', this.onKeyMain);
    $('#u-save').onclick = () => this.save();
    $('#u-reset-all').onclick = () => { if (!confirm(`把${this.dev === 'desktop' ? '電腦版' : '手機版'}的調整全部清掉？（存檔後才算）`)) return; this.data[this.dev] = {}; this.apply(); this.list(); this.editor(); };
    this.segs = segs; this.pages = r.pages; segs(); this.load();
    this.onBefore = (e) => { if (JSON.stringify(cleanData(this.data)) !== JSON.stringify(cleanData(JSON.parse(this.saved)))) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', this.onBefore);
  },
  leave() { removeEventListener('beforeunload', this.onBefore); removeEventListener('keydown', this.onKeyMain); clearInterval(this.hlTimer); },
  load() {
    const p = this.pages.find((x) => x.key === this.page), mob = this.dev === 'mobile';
    const [W, H] = mob ? [852, 393] : [1366, 768], wrap = $('#u-wrap'), f = $('#u-frame');
    const k = Math.min(1, (wrap.parentElement.clientWidth - 2) / W);
    f.style.width = W + 'px'; f.style.height = H + 'px'; f.style.transform = `scale(${k})`; wrap.style.height = H * k + 'px'; wrap.style.width = W * k + 'px';
    this.k = k;
    f.src = p.url + (mob && p.touchsim ? (p.url.includes('?') ? '&' : '?') + 'touchsim' : '');
    $('#u-hint').textContent = `預覽大小 ${W}×${H}${mob ? '（iPhone 橫拿）' : '（一般筆電）'}。${p.hint || ''}`;
    f.onload = () => { this.hook(); this.apply(); this.list(); };
    this.list(); this.editor();
  },
  doc() { try { return $('#u-frame').contentDocument; } catch { return null; } },
  hook() {
    const d = this.doc(); if (!d) return;
    d.documentElement.classList.toggle('m-touch', this.dev === 'mobile');
    if (this.pages.find((x) => x.key === this.page)?.skipIntro) this.skipIntro();
    for (const l of d.querySelectorAll('link[href*="ui-tune.css"]')) l.disabled = true;   // 預覽時用平台現在的設定，不用存過的
    const ps = d.createElement('style'); ps.textContent = '[data-ut-item] { pointer-events: auto !important; cursor: pointer; }'; d.head.append(ps);   // 預覽裡新增的物件點得到
    let box = d.getElementById('po-admin-hl');
    if (!box) { box = d.createElement('div'); box.id = 'po-admin-hl'; box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #FFB81C;box-shadow:0 0 0 9999px rgba(0,0,0,.18);border-radius:4px;display:none'; d.documentElement.append(box); }
    const hl = (el) => {
      if (!el) { box.style.display = 'none'; return; }
      const layer = this.layerFor(el); if (box.parentElement !== layer) layer.append(box);
      const z = layer === d.documentElement ? 1 : this.zoomOf(layer), r = el.getBoundingClientRect();
      Object.assign(box.style, { display: 'block', left: (r.left - 2) / z + 'px', top: (r.top - 2) / z + 'px', width: (r.width + 4) / z + 'px', height: (r.height + 4) / z + 'px' });
    };
    this.hl = hl;
    if (!d.getElementById('po-admin-drag')) this.makeDrag(d);
    d.addEventListener('mousemove', (e) => { if (this.pick) hl(e.target === d.documentElement || e.target.id === 'po-admin-drag' ? null : e.target); }, true);
    d.addEventListener('click', (e) => {
      const item = e.target.closest?.('[data-ut-item]');
      if (this.passing) return;
      const g = e.target.closest?.('#po-admin-drag');
      if (g) {   // 點在拖曳框上：有拖就不算點；沒拖＝真的按下面那個東西（例如大廳分頁）
        e.preventDefault(); e.stopPropagation();
        const [x0, y0] = this.downAt || [0, 0]; if (e.target !== g || Math.hypot(e.clientX - x0, e.clientY - y0) > 3) return;
        g.style.pointerEvents = 'none'; const u = d.elementFromPoint(e.clientX, e.clientY); g.style.pointerEvents = ''; this.passing = true; try { u?.click?.(); } finally { this.passing = false; } return;
      }
      if (!this.pick && !item) { const s = this.selectorFor(e.target); if (!s || s === this.sel) return; }   // 12-08 不用先按「點畫面選」：點一下＝選；已選的再點一下＝真的按（切分頁等）
      e.preventDefault(); e.stopPropagation();
      if (!item && !this.catFor().some((x) => { try { return e.target.closest(x.sel); } catch { return false; } })) {   // 12-08 點到別頁的元件（例如大廳頁蓋著開始畫面）→ 自動切到那一頁，選最裡面那個
        const hits = this.cat.filter((c) => c.page !== this.page && (!c.dev || c.dev === this.dev)).map((c) => { let h = null; try { h = e.target.closest(c.sel); } catch { /* */ } return h && { c, h }; }).filter(Boolean);
        const best = hits.find((a) => !hits.some((b) => b !== a && b.h !== a.h && a.h.contains(b.h)));
        if (best) { const c = best.c; this.pick = false; $('#u-pick').classList.remove('primary'); hl(null); this.page = c.page; this.sel = c.sel; this.segs(); this.load(); return toast('這個在「' + (this.pages.find((x) => x.key === c.page)?.name || c.page) + '」頁，已幫你切過去'); }
      }
      const sel = item ? 'item:' + item.dataset.utItem : this.selectorFor(e.target); if (!sel) return toast('這裡沒有可以選的元件，換點別的地方', true);
      this.pick = false; $('#u-pick').classList.remove('primary'); hl(null); this.choose(sel);
    }, true);
    d.addEventListener('keydown', (e) => this.onKey(e));
    clearInterval(this.hlTimer); this.hlTimer = setInterval(() => {
      const ms = this.doc()?.getElementById('maintenance-screen'); if (ms) { try { ms.close(); } catch { /* */ } ms.remove(); }   // 本機的維修遮罩：預覽時拿掉（只影響預覽）
      if (this.pages.find((x) => x.key === this.page)?.skipIntro) this.skipIntro();
      if (!this.pick) { hl(null); this.syncDrag(); }
    }, 400);
  },
  // 大廳預覽：直接關掉開始畫面、讓大廳出來（不走登入流程，只影響預覽）
  skipIntro() {
    const d = this.doc(); if (!d?.body) return;
    const i = d.getElementById('intro'); if (i && (i.open || !i.hidden)) { try { i.close(); } catch { /* */ } i.hidden = true; }
    if (d.body.classList.contains('intro-active')) { d.body.classList.remove('intro-active'); d.body.classList.add('intro-skip'); const s = d.getElementById('lobby-shell'); if (s) s.inert = false; this.list(); }
  },
  // 點到的元件 → 選擇器：清單裡有的優先；不然用最近有 id 的祖先＋自己的 class
  selectorFor(el) {
    const d = this.doc(), cat = this.catFor();
    if (!el || el === d.documentElement || el === d.body) return null;   // 點到空白處
    for (let e = el; e && e !== d.documentElement; e = e.parentElement) for (const c of cat) { try { if (e.matches(c.sel)) return c.sel; } catch { /* 選擇器寫壞 */ } }
    if (el.id) return '#' + el.id;
    const cls = [...el.classList].filter((c) => !/^(on|hot|tsel|active|open|show|hidden|sel|cur)$/.test(c)).slice(0, 2);
    const anc = el.parentElement?.closest('[id]');
    const own = el.tagName.toLowerCase() + cls.map((c) => '.' + CSS.escape(c)).join('');
    const s = (anc && anc !== d.body ? '#' + CSS.escape(anc.id) + ' ' : '') + own;
    return d.querySelectorAll(s).length <= 3 ? s : null;
  },
  catFor() { return this.cat.filter((c) => c.page === this.page && (!c.dev || c.dev === this.dev)); },
  // 12-08 新增的物件：只列這個版本（電腦／手機）＋這一頁的
  itemsHere() { return (this.data.items ||= []).filter((it) => it.dev === this.dev && it.page === this.page); },
  item(sel = this.sel) { return sel?.startsWith('item:') ? (this.data.items || []).find((it) => it.id === sel.slice(5)) : null; },
  itemName(it) { return it.kind === 'img' ? '🖼 圖片' : '🔤 ' + (it.text.split('\n')[0].slice(0, 14) || '文字'); },
  // 預覽裡某個選擇器／物件對應的元件
  target(sel = this.sel) {
    const d = this.doc(); if (!d || !sel) return null;
    if (sel.startsWith('item:')) return d.querySelector(`[data-ut-item="${sel.slice(5)}"]`);
    try { return d.querySelector(sel.split(',')[0]); } catch { return null; }
  },
  choose(sel) { this.sel = sel; this.list(); this.editor(); this.syncDrag(); },
  list() {
    const cur = this.data[this.dev] || {}, cat = this.catFor(), extra = Object.keys(cur).filter((s) => !cat.some((c) => c.sel === s));
    const vis = (s) => { const el = this.target(s); return el && el.getClientRects().length; };
    const row = (c, tag) => `<div data-sel="${esc(c.sel)}" class="${this.sel === c.sel ? 'on' : ''}" title="${esc(c.sel)}"><span>${esc(c.name)}${tag}</span>${cur[c.sel]?.hide ? '<em style="background:#5a2a20">已刪除</em>' : cur[c.sel] || this.data.texts?.[c.sel] ? '<em>已調</em>' : ''}</div>`;
    const items = this.itemsHere();
    $('#u-list').innerHTML = [...cat.map((c) => ({ sel: c.sel, name: c.name })), ...extra.map((s) => ({ sel: s, name: cur[s].name || s }))]
      .map((c) => row(c, cur[c.sel]?.hide || vis(c.sel) ? '' : ' <span class="faint">（現在畫面上沒有）</span>')).join('')
      + (items.length ? '<div class="faint" style="pointer-events:none;padding-top:8px">— 新增的物件 —</div>' + items.map((it) => `<div data-sel="item:${it.id}" class="${this.sel === 'item:' + it.id ? 'on' : ''}"><span>${esc(this.itemName(it))}</span><em style="background:#123f2a">新增</em></div>`).join('') : '');
    $('#u-list').onclick = (e) => { const s = e.target.closest('[data-sel]')?.dataset.sel; if (s) this.choose(s); };
  },
  editor() {
    const box = $('#u-edit'); if (!this.sel) { box.innerHTML = '<p class="faint">先選一個元件，或按上面「＋ 文字」「＋ 圖片」新增</p>'; return; }
    if (this.sel.startsWith('item:')) return this.itemEditor();
    const cur = (this.data[this.dev] ||= {}), t = { s: 1, x: 0, y: 0, o: 1, ...(cur[this.sel] || {}) }, c = this.cat.find((x) => x.sel === this.sel);
    if (!t.org) t.org = this.guessOrigin();
    const sl = (k, name, min, max, step, show) => `<label class="slider"><span>${name}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${t[k]}"><output>${show(t[k])}</output></label>`;
    box.innerHTML = `<p><b>${esc(c?.name || this.sel)}</b><br><span class="faint" style="word-break:break-all">${esc(this.sel)}</span></p>
      ${t.hide ? '<p class="status-warn">已從畫面刪除</p>' : ''}
      ${this.textBoxes()}
      ${sl('s', '大小', 0.4, 2.5, 0.05, (v) => Math.round(v * 100) + '%')}${sl('x', '左右', -600, 600, 1, (v) => v + ' px')}${sl('y', '上下', -400, 400, 1, (v) => v + ' px')}${sl('o', '透明度', 0, 1, 0.05, (v) => Math.round(v * 100) + '%')}
      <input type="checkbox" data-k="hide" ${t.hide ? 'checked' : ''} hidden>
      <div class="row faint" style="gap:6px;margin-top:6px">縮放中心<span class="origin">${['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'].map((o) => `<button data-o="${o}" class="${t.org === o ? 'on' : ''}"></button>`).join('')}</span></div>
      <div class="row" style="margin-top:8px"><button class="sm" id="u-del">${t.hide ? '↩ 放回畫面' : '🗑 從畫面刪除'}</button><button class="sm" id="u-one-reset">這個重設</button></div>`;
    const upd = () => {
      const v = { s: +box.querySelector('[data-k=s]').value, x: +box.querySelector('[data-k=x]').value, y: +box.querySelector('[data-k=y]').value, o: +box.querySelector('[data-k=o]').value, hide: box.querySelector('[data-k=hide]').checked, org: box.querySelector('.origin .on')?.dataset.o, name: c?.name };
      for (const out of box.querySelectorAll('.slider')) { const i = out.querySelector('input'), k = i.dataset.k; out.querySelector('output').textContent = k === 's' || k === 'o' ? Math.round(i.value * 100) + '%' : i.value + ' px'; }
      cur[this.sel] = v; this.apply(); this.list();
    };
    box.oninput = (e) => { if (e.target.dataset.tx != null) return this.textInput(); upd(); };
    box.onclick = (e) => {
      if (e.target.id === 'u-tx-reset') { delete (this.data.texts ||= {})[this.sel]; this.apply(); this.list(); return this.editor(); }
      const o = e.target.dataset.o; if (o) { for (const b of box.querySelectorAll('.origin button')) b.classList.toggle('on', b === e.target); upd(); }
      if (e.target.id === 'u-del') this.remove();
      if (e.target.id === 'u-one-reset') { delete cur[this.sel]; delete (this.data.texts ||= {})[this.sel]; this.apply(); this.list(); this.editor(); }
    };
  },
  // 12-08 改原本元件的文字：元件裡每一塊字一格（標題＝PLAY／ONE 兩格，換字不會弄掉橘色或連結）
  origTexts() {
    const el = this.target(); if (!el) return null;
    const w = el.ownerDocument.createTreeWalker(el, 4), now = []; for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim()) now.push(n.nodeValue);
    const o = el.getAttribute('data-ut-orig'); return o ? JSON.parse(o) : now;
  },
  textBoxes() {
    const orig = this.origTexts(); if (!orig) return '';
    if (!orig.length) return '';
    if (orig.length > 8 || orig.join('').length > 300) return '<p class="faint">這個元件字太多（或是會一直變的內容），不能在這裡改字</p>';
    const cur = (this.data.texts || {})[this.sel] || orig;
    return '<div style="margin:6px 0 10px"><div class="row" style="justify-content:space-between"><b>文字</b><span class="faint">電腦、手機一起改</span></div>'
      + orig.map((s, i) => '<input type="text" data-tx="' + i + '" maxlength="300" style="width:100%;margin-top:4px" value="' + esc(cur[i] ?? s) + '" placeholder="' + esc(s.trim()) + '">').join('')
      + (orig.length > 1 ? '<p class="faint" style="margin:2px 0 0">分成幾格是因為顏色或連結不一樣（例如標題的橘色 ONE）</p>' : '')
      + '<button class="sm" id="u-tx-reset" style="margin-top:4px' + ((this.data.texts || {})[this.sel] ? '' : ';display:none') + '">文字改回原本的</button></div>';
  },
  textInput() {
    const orig = this.origTexts(); if (!orig) return; const box = $('#u-edit');
    const v = orig.map((s, i) => box.querySelector('[data-tx="' + i + '"]')?.value ?? s);
    const texts = (this.data.texts ||= {});
    if (v.every((s, i) => s === orig[i])) delete texts[this.sel]; else texts[this.sel] = v;
    const rb = box.querySelector('#u-tx-reset'); if (rb) rb.style.display = texts[this.sel] ? '' : 'none';
    this.apply(); this.list();
  },
  itemEditor() {
    const box = $('#u-edit'), it = this.item(); if (!it) { this.sel = null; return this.editor(); }
    const sl = (k, name, min, max, step, unit) => `<label class="slider"><span>${name}</span><input type="range" data-i="${k}" min="${min}" max="${max}" step="${step}" value="${it[k] ?? 0}"><output>${k === 'o' ? Math.round(it[k] * 100) + '%' : (it[k] ?? 0) + unit}</output></label>`;
    box.innerHTML = `<p><b>${esc(this.itemName(it))}</b> <span class="faint">新增的物件</span></p>
      ${it.kind === 'text' ? `<textarea data-i="text" rows="2" style="width:100%" maxlength="200">${esc(it.text)}</textarea>
        ${sl('size', '字大小', 8, 160, 1, ' px')}
        <div class="row" style="gap:10px;margin:4px 0"><label>顏色 <input type="color" data-i="color" value="${it.color}"></label><label><input type="checkbox" data-i="bold" ${it.bold ? 'checked' : ''}> 粗體</label>
          <label><input type="checkbox" data-i="hasbg" ${it.bg ? 'checked' : ''}> 底色</label><input type="color" data-i="bg" value="${it.bg || '#16243f'}" ${it.bg ? '' : 'disabled'}></div>`
        : `<img src="/${esc(it.src)}" style="max-width:100%;max-height:70px;display:block;margin-bottom:4px">${sl('w', '寬度', 8, 1200, 1, ' px')}`}
      ${sl('x', '左右位置', 0, 100, 0.1, '%')}${sl('y', '上下位置', 0, 100, 0.1, '%')}${sl('o', '透明度', 0, 1, 0.05, '')}${sl('rot', '旋轉', -180, 180, 1, '°')}
      <label class="faint" style="display:block;margin-top:4px">點了打開網址（可不填）<input type="text" data-i="link" value="${esc(it.link || '')}" placeholder="https://…" style="width:100%"></label>
      <div class="row" style="margin-top:8px"><button class="sm" id="u-del">🗑 刪除這個物件</button>${it.kind === 'img' ? '<button class="sm" id="u-swap">換圖片</button>' : ''}<button class="sm" id="u-dup">複製一個</button></div>`;
    box.oninput = (e) => {
      const k = e.target.dataset.i; if (!k) return; const el = e.target;
      if (k === 'hasbg') { it.bg = el.checked ? box.querySelector('[data-i=bg]').value : undefined; box.querySelector('[data-i=bg]').disabled = !el.checked; }
      else if (k === 'bold') it.bold = el.checked || undefined;
      else if (k === 'text' || k === 'color' || k === 'bg' || k === 'link') it[k] = el.value;
      else { it[k] = +el.value; const out = el.parentElement.querySelector('output'); if (out) out.textContent = k === 'o' ? Math.round(it[k] * 100) + '%' : it[k] + (k === 'rot' ? '°' : k === 'x' || k === 'y' ? '%' : ' px'); }
      this.apply(); if (k === 'text') this.list();
    };
    box.onclick = (e) => {
      if (e.target.id === 'u-del') this.remove();
      if (e.target.id === 'u-swap') { this.swapId = it.id; $('#u-file').click(); }
      if (e.target.id === 'u-dup') { const c = { ...it, id: this.newId(), x: Math.min(95, it.x + 3), y: Math.min(95, it.y + 3) }; this.data.items.push(c); this.apply(); this.choose('item:' + c.id); }
    };
  },
  newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },
  addText() { const it = { id: this.newId(), dev: this.dev, page: this.page, kind: 'text', text: '新文字', size: this.dev === 'mobile' ? 20 : 32, color: '#ffffff', bold: true, x: 50, y: 50, o: 1, rot: 0 }; (this.data.items ||= []).push(it); this.apply(); this.choose('item:' + it.id); $('#u-edit textarea')?.select(); },
  async addImage(f) {
    toast('上傳中…');
    try {
      const r = await fetch('/__admin/ui/upload?name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'X-Admin': '1' }, body: f }).then((x) => x.json());
      if (r.error) throw new Error(r.error);
      const old = this.swapId && this.item('item:' + this.swapId); this.swapId = null;
      if (old) { old.src = r.src; this.apply(); this.choose('item:' + old.id); }
      else { const it = { id: this.newId(), dev: this.dev, page: this.page, kind: 'img', src: r.src, w: Math.min(r.w, this.dev === 'mobile' ? 160 : 300), x: 50, y: 50, o: 1, rot: 0 }; (this.data.items ||= []).push(it); this.apply(); this.choose('item:' + it.id); }
      toast(`圖片好了（${r.kb} KB）`);
    } catch (er) { toast(er.message, true); }
  },
  // 刪除：原本就有的元件＝藏起來（可以放回）；新增的物件＝直接拿掉
  remove() {
    if (!this.sel) return;
    if (this.sel.startsWith('item:')) { const id = this.sel.slice(5); this.data.items = this.data.items.filter((x) => x.id !== id); this.sel = null; }
    else { const cur = (this.data[this.dev] ||= {}), c = this.cat.find((x) => x.sel === this.sel); const t = cur[this.sel] || { s: 1, x: 0, y: 0, o: 1, name: c?.name }; cur[this.sel] = { ...t, hide: !t.hide }; }
    this.apply(); this.list(); this.editor(); this.syncDrag();
  },
  guessOrigin() {   // 元件靠哪邊，就從哪邊縮放（放大時不會跑出畫面）
    const d = this.doc(); const el = this.target();
    if (!el) return 'c'; const r = el.getBoundingClientRect(), W = d.documentElement.clientWidth, H = d.documentElement.clientHeight;
    const h = r.left + r.width / 2 < W / 3 ? 'l' : r.left + r.width / 2 > (W * 2) / 3 ? 'r' : '', v = r.top + r.height / 2 < H / 3 ? 't' : r.top + r.height / 2 > (H * 2) / 3 ? 'b' : '';
    return ({ tl: 'tl', tr: 'tr', bl: 'bl', br: 'br', t: 't', b: 'b', l: 'l', r: 'r', '': 'c' })[v + h] || 'c';
  },
  apply() {
    const d = this.doc(); if (!d) return;
    let st = d.getElementById('po-admin-preview'); if (!st) { st = d.createElement('style'); st.id = 'po-admin-preview'; d.head.append(st); }
    const clean = cleanData(this.data);
    st.textContent = toCss(clean);
    renderItems(d, clean.items);
    applyTexts(d, clean.texts);
    const dirty = JSON.stringify(clean) !== JSON.stringify(cleanData(JSON.parse(this.saved)));
    $('#u-dirty').textContent = dirty ? '● 還沒存檔' : '';
    this.syncDrag();
  },
  // ---------- 在預覽裡直接拖：移動、拉右下角縮放 ----------
  zoomOf(el) { let z = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) z *= parseFloat(getComputedStyle(e).zoom) || 1; return z; },
  layerFor(el) { return el?.closest('dialog[open]') || this.doc().documentElement; },   // 開著的對話框（開始畫面）在最上層，框框要放進去才看得到、點得到
  syncDrag() {
    const d = this.doc(), g = d?.getElementById('po-admin-drag'); if (!g) return;
    const el = !this.pick && this.target(); const rect = el && el.getClientRects().length ? el.getBoundingClientRect() : null;
    if (!rect) { g.style.display = 'none'; return; }
    const layer = this.layerFor(el); if (g.parentElement !== layer) layer.append(g);
    const z = layer === d.documentElement ? 1 : this.zoomOf(layer);
    Object.assign(g.style, { display: 'block', left: (rect.left - 3) / z + 'px', top: (rect.top - 3) / z + 'px', width: (rect.width + 6) / z + 'px', height: (rect.height + 6) / z + 'px' });
  },
  makeDrag(d) {
    const g = d.createElement('div'); g.id = 'po-admin-drag'; g.title = '拖曳移動；拉右下角縮放；Delete 刪除；方向鍵微調';
    g.style.cssText = 'position:fixed;z-index:2147483646;border:2px dashed #2BB3A3;background:rgba(43,179,163,.08);cursor:move;display:none;box-sizing:border-box;touch-action:none';
    const h = d.createElement('div'); h.style.cssText = 'position:absolute;right:-7px;bottom:-7px;width:14px;height:14px;background:#2BB3A3;border:2px solid #fff;border-radius:3px;cursor:nwse-resize';
    g.append(h); d.documentElement.append(g);
    let st = null;
    g.addEventListener('pointerdown', (e) => {
      const el = this.target(); if (!el) return; e.preventDefault(); e.stopPropagation(); g.setPointerCapture(e.pointerId); this.downAt = [e.clientX, e.clientY];
      const it = this.item(), cur = (this.data[this.dev] ||= {}), c = this.cat.find((x) => x.sel === this.sel);
      st = { x0: e.clientX, y0: e.clientY, resize: e.target === h, rect: el.getBoundingClientRect(), z: this.zoomOf(el), it: it && { ...it },
        t: it ? null : { s: 1, x: 0, y: 0, o: 1, name: c?.name, org: this.guessOrigin(), ...(cur[this.sel] || {}) } };
    });
    g.addEventListener('pointermove', (e) => {
      if (!st) return; const dx = e.clientX - st.x0, dy = e.clientY - st.y0, W = d.documentElement.clientWidth, H = d.documentElement.clientHeight;
      const f = Math.max(0.1, (st.rect.width + dx) / st.rect.width), r1 = (v) => Math.round(v * 10) / 10;
      if (st.it) {
        const it = this.item(); if (!it) return;
        if (st.resize) { if (it.kind === 'img') it.w = Math.round(Math.max(8, st.it.w * f)); else it.size = Math.round(Math.max(8, Math.min(240, st.it.size * f))); }
        else { it.x = r1(st.it.x + (dx / W) * 100); it.y = r1(st.it.y + (dy / H) * 100); }
      } else {
        const t = { ...st.t };
        if (st.resize) t.s = Math.round(Math.max(0.3, Math.min(3, st.t.s * f)) * 100) / 100;
        else { t.x = Math.round(st.t.x + dx / st.z); t.y = Math.round(st.t.y + dy / st.z); }
        this.data[this.dev][this.sel] = t;
      }
      this.apply();
    });
    const end = () => { if (st) { st = null; this.list(); this.editor(); } };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  },
  // 鍵盤：Delete 刪除、方向鍵移 1 px（按住 Shift 10 px）
  onKey(e) {
    if (!this.sel || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(); return; }
    const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return;
    e.preventDefault(); const k = e.shiftKey ? 10 : 1, it = this.item();
    if (it) { const d = this.doc().documentElement; it.x = Math.round((it.x + (m[0] * k * 100) / d.clientWidth) * 10) / 10; it.y = Math.round((it.y + (m[1] * k * 100) / d.clientHeight) * 10) / 10; }
    else { const cur = (this.data[this.dev] ||= {}), c = this.cat.find((x) => x.sel === this.sel), t = { s: 1, x: 0, y: 0, o: 1, name: c?.name, ...(cur[this.sel] || {}) }; t.x += m[0] * k; t.y += m[1] * k; cur[this.sel] = t; }
    this.apply(); clearTimeout(this.keyT); this.keyT = setTimeout(() => { this.list(); this.editor(); }, 250);
  },
  async save() {
    try { const r = await api('ui', { data: cleanData(this.data) }); this.saved = JSON.stringify(r.data); this.apply(); toast('存好了（發布後玩家才看得到）'); } catch (er) { toast(er.message, true); }
  },
};


// ===== 發布：待推清單 → 檢查 → 測試站／正式站＋GitHub =====
async function pubBadge() {
  try { const r = await api('publish'), n = r.entries.length, b = $('#pub-badge'); b.hidden = !n; b.textContent = n; } catch { /* */ }
}
PAGES.publish = {
  async render(data) {
    const r = data || await api('publish');
    pubBadge();
    const files = r.files.filter((f) => f.changed);
    const fileTag = (f) => f.conflict ? '<span class="chip test">跟別人的改動衝突</span>' : f.isNew ? '<span class="chip live">新檔</span>' : f.removed ? '<span class="chip test">刪除</span>' : '';
    main.innerHTML = `<h1>發布</h1><p class="sub">平台存過的改動都會記在這裡。確定要給玩家看了，先「檢查」看這次會上線什麼，再按推送：一次提交 git、推上正式站和 GitHub。</p>
      <div class="grid"><div class="card wide"><h2>待推清單 ${r.entries.length ? `<span class="chip wait">${r.entries.length} 筆</span>` : ''}</h2>
        ${r.cleared ? '<p class="status-ok">清單裡的東西都已經在 GitHub 上了，自動清掉。</p>' : ''}
        ${r.entries.length ? `<table><tr><th>時間</th><th>改了什麼</th><th>檔案</th><th></th></tr>${r.entries.slice().reverse().map((e) => `<tr><td class="faint" style="white-space:nowrap">${when(e.t)}</td><td>${esc(e.what)}</td><td class="faint" style="word-break:break-all">${e.files.map(esc).join('<br>')}</td>
          <td><button class="sm" data-drop="${e.id}" title="這一筆不推（檔案不會改回去）">不推這筆</button></td></tr>`).join('')}</table>
          <p class="faint" style="margin-top:8px">合起來會改 ${files.length} 個檔案：${files.map((f) => `<code>${esc(f.rel)}</code>${fileTag(f)}`).join('、')}${r.files.some((f) => f.conflict) ? '' : ''}</p>`
          : '<p class="muted">沒有要推的東西。在平台改了東西（介面、內容、音樂、開關…）存檔後，會出現在這裡。</p>'}
        <div class="row" style="margin-top:10px"><button class="primary" id="pb-check" ${r.entries.length ? '' : 'disabled'}>① 檢查這次會上線什麼</button><span class="faint">要 1～2 分鐘：匯出乾淨的版本、組 gym.html、檢查語法、跟正式站比對</span></div></div>
        <div class="card wide" id="pb-job" ${r.job || r.check ? '' : 'hidden'}></div>
        <div class="card wide"><h2>最近發布</h2>${r.history.length ? `<table><tr><th>時間</th><th>到哪裡</th><th>內容</th><th></th></tr>${r.history.map((h) => `<tr><td class="faint">${when(h.t)}</td><td>${h.target === 'prod' ? '<b>正式站</b>' + (h.pushed ? '＋GitHub' : '<span class="err">（GitHub 沒推成功）</span>') : '測試站'}</td><td>${esc((h.what || []).join('、'))}</td><td class="faint">${esc(h.commit || '')}</td></tr>`).join('')}</table>` : '<p class="muted">還沒有。</p>'}</div></div>`;
    main.onclick = async (e) => {
      const id = e.target.dataset.drop;
      if (id) { if (!confirm('這一筆不推？（檔案不會改回去，只是不推上線）')) return; try { this.render(await api('publish/drop', { id })); toast('拿掉了'); } catch (er) { toast(er.message, true); } }
      if (e.target.id === 'pb-check') { try { await api('publish/check', {}); this.poll(); } catch (er) { toast(er.message, true); } }
      if (e.target.id === 'pb-test') { try { await api('publish/deploy', { target: 'test' }); this.poll(); } catch (er) { toast(er.message, true); } }
      if (e.target.id === 'pb-prod') {
        if (!$('#pb-ok')?.checked) return toast('先勾「我看過了」', true);
        if (!confirm('確定推上正式站＋GitHub？推上去所有玩家重新整理後就會看到。')) return;
        try { await api('publish/deploy', { target: 'prod' }); this.poll(); } catch (er) { toast(er.message, true); }
      }
    };
    this.drawJob(r.job, r.check);
    if (r.job && !r.job.done) this.poll();
  },
  leave() { clearTimeout(this.t); },
  async poll() {
    clearTimeout(this.t);
    const r = await api('publish/job').catch(() => null); if (!r || location.hash !== '#publish') return;
    this.drawJob(r.job, r.check);
    if (r.job && !r.job.done) this.t = setTimeout(() => this.poll(), 1500);
    else if (r.job?.done && r.job.kind === 'prod' && !r.job.error) { toast('推上去了！'); setTimeout(() => this.render(), 300); }
  },
  drawJob(job, chk) {
    const box = $('#pb-job'); if (!box) return; if (!job && !chk) { box.hidden = true; return; } box.hidden = false;
    const icon = { run: '⏳', ok: '✅', fail: '❌' };
    const KIND = { check: '檢查', test: '上測試站', prod: '推上正式站＋GitHub' };
    let h = '';
    if (job) {
      h += `<h2>${KIND[job.kind]}${job.done ? (job.error ? ' <span class="chip test">失敗</span>' : ' <span class="chip live">完成</span>') : ' <span class="chip wait">進行中…</span>'}</h2>
        <ul style="list-style:none;padding:0;margin:0 0 10px">${job.steps.map((s) => `<li>${icon[s.status]} ${esc(s.name)}${s.detail ? `<br><span class="${s.status === 'fail' ? 'err' : 'faint'}" style="margin-left:24px;white-space:pre-wrap">${esc(s.detail)}</span>` : ''}</li>`).join('')}</ul>`;
      if (job.done && job.error && !job.steps.some((s) => s.status === 'fail')) h += `<p class="err">${esc(job.error)}</p>`;
      if (job.done && !job.error && job.kind === 'test') h += `<p class="status-ok">測試站更新好了：<a href="${esc(job.result.url)}" target="_blank">${esc(job.result.url)}</a>（只有你進得去）${job.result.deployUrl ? `<br><span class="faint">這一版的網址：<a href="${esc(job.result.deployUrl)}" target="_blank">${esc(job.result.deployUrl)}</a></span>` : ''}</p>`;
      if (job.done && !job.error && job.kind === 'prod') h += `<p class="status-ok">正式站更新好了（提交 ${esc(job.result.commit)}）：<a href="${esc(job.result.url)}" target="_blank">${esc(job.result.url)}</a>${job.result.pushFailed ? '<br><span class="err">GitHub 沒推成功（上面有原因），正式站已經是新的了；GitHub 的部分請叫 Claude 處理。</span>' : ''}</p>`;
    }
    if (chk && !(job && !job.done) && !(job?.kind === 'prod' && !job.error)) {
      const W = { platform: '平台改的', commit: '別人已提交、GitHub 還沒有', unknown: '正式站跟 GitHub 不一樣', error: '比對不到' };
      const groups = ['platform', 'commit', 'unknown', 'error'].map((k) => [k, chk.diffs.filter((d) => d.why === k)]).filter(([, l]) => l.length);
      h += `<h2 style="margin-top:6px">這次會上線的東西${chk.stale ? ' <span class="chip test">結果過期，請重新檢查</span>' : ''}</h2>
        <p class="faint">檢查時間 ${when(chk.t)}，分支 ${esc(chk.branch)} @ ${esc(chk.head)}${chk.extra?.length ? `；部署用、還沒進 git 的照本機放：${chk.extra.map(esc).join('、')}` : ''}</p>
        ${chk.warnings.map((w) => `<p class="status-warn">${esc(w)}</p>`).join('')}
        <p><b>要提交的平台改動</b>（${chk.files.length} 個檔）：${chk.files.map((f) => `<code>${esc(f.rel)}</code>`).join('、')}</p>
        ${chk.ahead.length ? `<details><summary>一起上線的別人的提交（${chk.ahead.length} 個）</summary><ul>${chk.ahead.map((a) => `<li><code>${esc(a.h)}</code> ${esc(a.subj)}</li>`).join('')}</ul></details>` : ''}
        <p style="margin-top:8px"><b>正式站上會變的網頁檔案</b>（${chk.diffs.length} 個）</p>
        ${groups.map(([k, l]) => `<details ${k === 'unknown' ? 'open' : ''}><summary>${W[k]}：${l.length} 個</summary><div class="faint" style="word-break:break-all">${l.map((d) => esc(d.rel) + (d.status === 'new' ? '（新）' : '') + (d.commits?.length ? ` <span class="faint">← ${d.commits.slice(0, 3).join(' ')}</span>` : '')).join('<br>')}</div></details>`).join('')}
        ${chk.stale ? '' : `<div class="row" style="margin-top:12px"><button id="pb-test">② 先上測試站看看</button>
          <label class="row" style="gap:6px"><input type="checkbox" id="pb-ok"> 我看過了</label><button class="primary" id="pb-prod">③ 推上正式站＋GitHub</button></div>
          <p class="faint">測試站不會提交、也不會動到正式站。推正式站時：只把平台改的部分提交到 ${esc(chk.branch)}，部署到 playone.fyi，再推到 GitHub（${esc(chk.branch)} 和 main）。</p>`}`;
    }
    box.innerHTML = h;
  },
};
pubBadge(); setInterval(pubBadge, 30000);

// ===== 錯誤紀錄：玩家畫面、台北伺服器出錯時自動送來（同一種合併成一筆） =====
const ERR_KIND = { js: ['💥', '程式錯誤'], promise: ['💥', '程式錯誤'], res: ['📦', '檔案載不到'], load: ['⏳', '進場失敗'], net: ['📡', '斷線'], game: ['🏐', '遊戲異常'], gl: ['🖥️', '畫面掉了'], server: ['🗄️', '台北伺服器'], crash: ['🔥', '伺服器當機'] };
const ERR_ST = { new: ['test', '新的'], seen: ['wait', '看過了'], fixed: ['live', '已修好'], ignored: ['', '忽略'] };
const DEV = { phone: '手機', pad: '平板', pc: '電腦', server: '伺服器', '?': '不明' };
const SITE = { prod: '正式站', test: '測試站', '?': '不明' };
const countList = (o, names) => Object.entries(o || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(names?.[k] || k)} ${N(v)}`).join('、');
async function errBadge() {
  try { const r = await api('errors/count'), b = $('#err-badge'); b.hidden = !r.n; b.textContent = r.n >= 100 ? '99+' : r.n; } catch { /* */ }
}
PAGES.errors = {
  f: { status: 'open', src: '', env: '' },
  async render() {
    const f = this.f, q = new URLSearchParams(f);
    const r = await api('errors?' + q);
    errBadge();
    const seg = (key, opts) => `<span class="seg">${opts.map(([v, l]) => `<button data-f="${key}" data-v="${v}" class="${f[key] === v ? 'on' : ''}">${l}</button>`).join('')}</span>`;
    let body;
    if (r.need) body = needBox('Supabase 伺服器金鑰');
    else if (r.needSql) body = `<div class="need">資料表還沒建好：到 Supabase 的 SQL Editor 貼上 <code>volleycourt\\supabase\\043_error_log.sql</code> 整份執行一次。</div>`;
    else if (r.error) body = errBox(r.error);
    else if (!r.rows.length) body = `<p class="muted">${f.status === 'open' ? '目前沒有待處理的錯誤 🎉' : '沒有符合的錯誤'}</p>`;
    else body = `<table><tr><th>狀態</th><th>種類</th><th>錯誤</th><th class="num">次數</th><th class="num">人數</th><th>最後出現</th><th>裝置</th><th>版本</th></tr>${r.rows.map((g) => {
      const [ic, kl] = ERR_KIND[g.kind] || ['❔', g.kind], [sc, sl] = ERR_ST[g.status] || ['', g.status];
      const hot = new Date(g.hour_at).getTime() > Date.now() - 3600e3 && g.hour_hits >= 10;
      return `<tr class="err-row" data-fp="${g.fp}" style="cursor:pointer"><td><span class="chip ${sc}">${sl}</span>${g.reopened ? ' <span class="chip test">復發</span>' : ''}</td>
        <td style="white-space:nowrap">${ic} ${esc(kl)}</td><td style="word-break:break-all">${esc(g.msg.slice(0, 140))}${g.note ? `<br><span class="faint">📝 ${esc(g.note)}</span>` : ''}</td>
        <td class="num">${N(g.hits)}${hot ? `<br><span class="chip test" title="這一小時">🔥 ${N(g.hour_hits)}</span>` : ''}</td><td class="num">${g.src === 'server' ? '—' : N(g.users)}</td>
        <td class="faint" style="white-space:nowrap" title="${esc(when(g.last_at))}">${ago(g.last_at)}<br>第一次 ${esc(when(g.first_at))}</td>
        <td class="faint">${countList(g.devs, DEV)}<br>${countList(g.envs, SITE)}</td><td class="faint"><code>${esc(g.last_ver || '')}</code></td></tr>`;
    }).join('')}</table>`;
    main.innerHTML = `<h1>錯誤紀錄</h1><p class="sub">玩家畫面和台北伺服器出錯時會自動送來，同一種錯誤合併成一筆。點一筆看詳細內容；修好、上線後按「已修好」，之後新版本又出現會自動變回「新的」並寄信。</p>
      <div class="row" style="margin-bottom:14px">${seg('status', [['open', '待處理'], ['new', '新的'], ['fixed', '已修好'], ['ignored', '忽略'], ['all', '全部']])}
        ${seg('src', [['', '全部來源'], ['web', '玩家畫面'], ['server', '台北伺服器']])}${seg('env', [['', '兩個站'], ['prod', '正式站'], ['test', '測試站']])}
        <button class="sm" id="err-reload">重新整理</button></div>
      <div class="card wide">${body}</div>`;
    main.onclick = (e) => {
      const b = e.target.closest('[data-f]'); if (b) { this.f[b.dataset.f] = b.dataset.v; this.render(); return; }
      if (e.target.id === 'err-reload') { this.render(); return; }
      const row = e.target.closest('.err-row'); if (row) this.open(row.dataset.fp);
    };
    const want = location.hash.split('/')[1]; if (want && /^[0-9a-f]{16}$/.test(want)) { history.replaceState(null, '', '#errors'); this.open(want); }
  },
  async open(fp) {
    const wrap = document.createElement('div'); wrap.className = 'modal'; wrap.innerHTML = '<div style="white-space:normal"><p class="muted">讀取中…</p></div>'; document.body.appendChild(wrap);
    const box = wrap.firstChild, close = () => wrap.remove();
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    let d; try { d = await api('errors/detail?fp=' + fp); } catch (er) { box.innerHTML = errBox(er.message); return; }
    const g = d.group, [ic, kl] = ERR_KIND[g.kind] || ['❔', g.kind], [sc, sl] = ERR_ST[g.status] || ['', g.status];
    const ctxText = (c) => (c ? Object.entries(c).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('  ') : '');
    box.innerHTML = `<h2>${ic} ${esc(kl)} <span class="chip ${sc}">${sl}</span>${g.reopened ? ' <span class="chip test">復發</span>' : ''} <span class="faint">編號 ${g.fp}</span></h2>
      <p style="word-break:break-all;font-weight:700">${esc(g.msg)}</p>
      <p class="faint">共 ${N(g.hits)} 次${g.src === 'server' ? '' : `、${N(g.users)} 個人`}｜第一次 ${esc(when(g.first_at))}｜最後 ${esc(when(g.last_at))}（${ago(g.last_at)}）<br>
        版本：${countList(g.vers)}<br>裝置：${countList(g.devs, DEV)}｜${countList(g.envs, SITE)}</p>
      ${g.stack ? `<details open><summary>出錯位置</summary><pre style="white-space:pre-wrap;word-break:break-all;font-size:12px;background:#0d1830;padding:8px;border-radius:8px">${esc(g.stack)}</pre></details>` : ''}
      <details ${g.stack ? '' : 'open'}><summary>最近 ${d.events.length} 次的狀況</summary><table style="font-size:12px"><tr><th>時間</th><th>版本</th><th>裝置</th><th>頁面</th><th>當時狀況</th></tr>${d.events.map((e) => `<tr><td style="white-space:nowrap">${esc(when(e.at))}</td><td><code>${esc(e.ver)}</code></td><td>${esc(DEV[e.dev] || e.dev)}${e.env === 'test' ? '（測試站）' : ''}</td><td>${esc(e.page || '')}</td><td style="word-break:break-all">${esc(ctxText(e.ctx))}</td></tr>`).join('')}</table></details>
      <p style="margin:12px 0 4px">備註</p><textarea id="err-note" rows="2" style="width:100%">${esc(g.note || '')}</textarea>
      <div class="row" style="margin-top:12px">
        <button class="primary" id="err-copy" title="複製錯誤內容，貼給 Claude 請他修">📋 複製給 Claude</button>
        <button data-st="seen">看過了</button><button class="ok" data-st="fixed">已修好（已上線）</button><button data-st="ignored">忽略（不再寄信）</button>${g.status !== 'new' ? '<button data-st="new">改回新的</button>' : ''}
        <button id="err-close" style="margin-left:auto">關閉</button></div>`;
    box.onclick = async (e) => {
      if (e.target.id === 'err-close') return close();
      if (e.target.id === 'err-copy') {
        const text = `錯誤紀錄 ${g.fp}（${kl}，${g.src === 'server' ? '台北伺服器' : '玩家畫面'}）\n${g.msg}\n共 ${g.hits} 次、${g.users} 人；第一次 ${when(g.first_at)}、最後 ${when(g.last_at)}\n版本：${countList(g.vers)}\n裝置：${countList(g.devs, DEV)}｜${countList(g.envs, SITE)}\n`
          + (g.stack ? `\n出錯位置：\n${g.stack}\n` : '') + `\n最近幾次的狀況：\n${d.events.slice(0, 8).map((x) => `- ${when(x.at)} ${x.ver} ${DEV[x.dev] || x.dev} ${x.page || ''} ${ctxText(x.ctx)}`).join('\n')}\n`;
        try { await navigator.clipboard.writeText(text); toast('複製好了，貼給 Claude 就可以'); } catch { toast('複製失敗', true); }
        return;
      }
      const st = e.target.dataset.st; if (!st) return;
      try { await api('errors/set', { fp: g.fp, status: st, note: $('#err-note', box).value }); toast('改好了'); close(); this.render(); } catch (er) { toast(er.message, true); }
    };
  },
};
errBadge(); setInterval(errBadge, 60000);

show();
