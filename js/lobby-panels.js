// 新大廳的「自訂房間」「練習」面板（12-24）。外框在 js/lobby-kit.js，樣式 css/lobby-kit.css
import { panel } from './lobby-kit.js';
import { svg } from './lobby-art.js';
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, on) => { const b = mk('button', cls, text); b.type = 'button'; b.onclick = on; return b; };
const MODE = (m) => String(m || '').replace(/^(\d)v(\d)$/, '$1 對 $2');

// ── 自訂房間：公開房間列表、快速加入、開房間 ───────────────────────
let filter = '', body = null;
export function openRooms() {
  const d = panel('l2-rooms'); body = d.querySelector('.k-b');
  if (!d.dataset.ready) { d.dataset.ready = '1'; addEventListener('vb-rooms', later); }
  window.VBRooms?.refresh(); drawRooms(); if (!d.open) d.showModal();
}
const create = () => { document.getElementById('l2-rooms').close(); document.getElementById('create').click(); };
// 12-30 手指還按著（或剛放開還在彈回）時先不重畫：整塊換新會把手下那顆丟掉，那一下就白按了。放開後再換成最新的
let due = 0;
function later() { clearTimeout(due); if (!body?.closest('dialog').open) return; if (window.VBPressing?.(body)) due = setTimeout(later, 60); else drawRooms(); }
function drawRooms() {
  const R = window.VBRooms, all = [...(R?.list || [])], modes = [...new Set(all.map((r) => r.mode))].sort();
  if (filter && !modes.includes(filter)) filter = '';
  const can = (r) => r.status !== 'playing' && r.count < r.max, list = all.filter((r) => !filter || r.mode === filter).sort((a, b) => can(b) - can(a) || b.count - a.count || a.no - b.no);
  const top = body.querySelector('.rl-list')?.scrollTop || 0;
  const bar = mk('div', 'rl-bar'), chips = mk('div', 'rl-chips');
  for (const [k, t] of [['', '全部'], ...modes.map((m) => [m, MODE(m)])]) { const b = btn('k-chip', t, () => { filter = k; drawRooms(); }); b.setAttribute('aria-pressed', String(k === filter)); chips.append(b); }
  const re = btn('k-ic', '', () => { R?.refresh(); later(); }); re.innerHTML = svg('ref'); re.setAttribute('aria-label', '重新整理'); bar.append(...(all.length ? [chips] : []), re);
  const ul = mk('div', 'rl-list');
  for (const r of list) {
    const row = mk('div', 'k-row'), tx = mk('div', 'k-tx'), n = mk('b', '', r.name); n.dataset.raw = ''; const s = mk('small'), h = mk('span', '', r.hostName || ''); h.dataset.raw = '';
    if (r.no) s.append(mk('span', 'rl-no', `NO.${r.no}`)); /* 12-24 補回舊大廳的房號：跟朋友說「進 12 號房」找得到 */ s.append(h); if (Number.isFinite(r.latency)) s.append(mk('span', 'rl-ms', `${r.latency} ms`)); if (r.status === 'playing') s.append(mk('span', 'rl-ms', '比賽中'));
    tx.append(n, s); const nm = mk('span', 'k-tag', MODE(r.mode)); row.append(nm, tx); if (r.locked) { const l = mk('span', 'rl-lock'); l.innerHTML = svg('lock'); l.title = '有密碼'; row.append(l); }
    row.append(mk('span', 'rl-n', `${r.count} / ${r.max}`)); const play = r.status === 'playing', full = r.count >= r.max, b = btn(play && !full ? 'k-bt gy' : 'k-bt', full ? '滿了' : play ? '觀戰' : '加入', () => R.join(r)); b.disabled = full; /* 12-24 使用者「為什麼現在變成比賽中就不能加入了」：打到一半也能進去看，下一場再選位（舊大廳本來就可以） */ if (b.disabled) b.classList.add('no'); row.append(b); ul.append(row);
  }
  if (!list.length) { const e = mk('div', 'rl-none'); e.append(mk('b', '', R?.connected === false ? '連線中，請稍候' : '現在沒有人開房')); ul.append(e); }
  const foot = mk('div', 'k-f'), wait = all.some(can), q = btn('k-bt gy', '快速加入', () => R.quick(filter || 'all')); q.hidden = !wait; foot.append(q, btn('k-bt l', '開房間', create));
  body.replaceChildren(bar, ul, foot); ul.scrollTop = top;
}

