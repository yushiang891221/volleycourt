// 12-17 手機監控頁「比賽」卡片：開比賽（只有你看得到這頁）、看報名／報到人數和名單、取消比賽。
//   開好之後台北伺服器自己照時間推進：報到開放提醒 → 開賽前 5 分鐘分隊 → 開賽開房帶人進場 → 打完記冠亞軍（server/shared/cup.mjs）
(() => {
  const box = document.querySelector('#c-cup .body'); if (!box) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const when = (iso) => new Date(iso).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const ST = { open: '報名中', teams: '已分隊', playing: '比賽中', done: '結束', cancelled: '已取消' };
  const post = async (body) => {
    const r = await fetch('/api/ops', { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Ops-Req': '1' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({ error: r.status === 403 ? '登入過期，請重新整理' : '送不出去' }));
    if (!r.ok || d.error) throw new Error(d.error || '送不出去');
    return d;
  };
  // 預設下一個整點後一天的晚上 8 點
  const next8 = () => { const d = new Date(Date.now() + 86400e3); d.setHours(20, 0, 0, 0); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T20:00`; };
  const form = `<form id="cup-new" class="cup-new" autocomplete="off">
    <label>名稱<input name="name" maxlength="20" required placeholder="例：PLAY ONE 試辦盃"></label>
    <label>開賽<input name="starts_at" type="datetime-local" required value="${next8()}"></label>
    <div class="cup-row"><label>每局<select name="score_to"><option>25</option><option>21</option><option>15</option></select></label>
      <label>局數<select name="best_of"><option value="3">三局兩勝</option><option value="1">一局</option><option value="5">五局三勝</option></select></label></div>
    <div class="cup-row"><label>等級下限<input name="min_lv" type="number" min="1" max="100" value="5"></label>
      <label>名額<input name="max_entries" type="number" min="2" max="64" value="16"></label></div>
    <div class="cup-row"><label>最少報到<input name="min_humans" type="number" min="2" max="12" value="4"></label>
      <label>提前報到（分）<input name="checkin_min" type="number" min="10" max="180" value="30"></label></div>
    <label>冠軍稱號<input name="title" maxlength="12" placeholder="不填＝名稱＋冠軍"></label>
    <button type="submit">開比賽</button><p class="say-msg" hidden></p>
    <p class="mute">報到截止＝開賽前 5 分鐘；報到不到「最少報到」人數會自動取消。報到超過 12 人，照報名先後取前 12 人，其他是候補。缺的位置電腦補。</p></form>`;
  function draw(list) {
    const rows = (list || []).map((c) => `<li><div class="msg"><span class="tag ${c.status === 'open' || c.status === 'playing' ? 'main' : ''}">${ST[c.status] || esc(c.status)}</span><b>${esc(c.name)}</b>　${when(c.starts_at)}</div>
      <div class="meta">報名 ${c.n}/${c.max_entries}・報到 ${c.checked}・${c.score_to} 分 ${c.best_of} 局・Lv${c.min_lv}・稱號「${esc(c.title)}」${c.why ? '・' + esc(c.why) : ''}${c.result ? `・${c.result.win === 0 ? '橘隊' : '白隊'}贏` : ''}</div>
      ${c.list?.length ? `<div class="meta">${c.list.map((x) => esc(x.name) + (x.side === 0 ? '（橘）' : x.side === 1 ? '（白）' : x.checked ? '（已報到）' : '')).join('、')}</div>` : ''}
      ${['open', 'teams'].includes(c.status) ? `<button type="button" class="cup-cancel" data-id="${c.id}">取消這場</button>` : ''}</li>`).join('');
    box.innerHTML = `<ul class="list">${rows || '<li class="mute">還沒有比賽</li>'}</ul><details${rows ? '' : ' open'}><summary>開新比賽</summary>${form}</details>`;
  }
  let busy = false;
  async function load() {
    if (busy) return; busy = true;
    try {
      const r = await fetch('/api/ops?cups=1', { cache: 'no-store', credentials: 'same-origin' });
      const d = r.ok ? await r.json() : null;
      if (!d) box.innerHTML = '<p class="mute">讀不到</p>';
      else if (d.cups?.error) box.innerHTML = `<p class="mute">${esc(d.cups.error)}</p>`;
      else if (!box.querySelector('#cup-new input:focus, #cup-new select:focus')) draw(d.cups);   // 正在填表就不重畫
    } catch { /* 登入過期：ops.js 會顯示重新登入 */ } finally { busy = false; }
  }
  box.addEventListener('submit', async (ev) => {
    if (ev.target.id !== 'cup-new') return; ev.preventDefault();
    const f = ev.target, msg = f.querySelector('.say-msg'), btn = f.querySelector('button[type=submit]'), v = Object.fromEntries(new FormData(f));
    const show = (t, bad) => { msg.hidden = false; msg.textContent = t; msg.className = 'say-msg' + (bad ? ' bad' : ''); };
    const at = new Date(v.starts_at);
    if (!(at > Date.now() + 10 * 60e3)) return show('開賽時間要在 10 分鐘以後', true);
    btn.disabled = true;
    try {
      await post({ cup: { name: v.name, title: v.title, starts_at: at.toISOString(), score_to: +v.score_to, best_of: +v.best_of, min_lv: +v.min_lv, max_entries: +v.max_entries, min_humans: +v.min_humans, checkin_min: +v.checkin_min } });
      show('比賽開好了：大廳上方會出現「比賽」'); setTimeout(load, 800);
    } catch (e) { show(e.message, true); } finally { btn.disabled = false; }
  });
  box.addEventListener('click', async (ev) => {
    const b = ev.target.closest('.cup-cancel'); if (!b) return;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '再按一次確定取消'; return; }
    b.disabled = true;
    try { await post({ cupCancel: b.dataset.id, why: '主辦取消' }); load(); } catch (e) { b.textContent = e.message; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
  load();
})();
