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
  if (!d.dataset.ready) { d.dataset.ready = '1'; addEventListener('vb-rooms', () => { if (d.open) drawRooms(); }); }
  window.VBRooms?.refresh(); drawRooms(); if (!d.open) d.showModal();
}
const create = () => { document.getElementById('l2-rooms').close(); document.getElementById('create').click(); };
function drawRooms() {
  const R = window.VBRooms, all = [...(R?.list || [])], modes = [...new Set(all.map((r) => r.mode))].sort();
  if (filter && !modes.includes(filter)) filter = '';
  const can = (r) => r.status !== 'playing' && r.count < r.max, list = all.filter((r) => !filter || r.mode === filter).sort((a, b) => can(b) - can(a) || b.count - a.count || a.no - b.no);
  const top = body.querySelector('.rl-list')?.scrollTop || 0;
  const bar = mk('div', 'rl-bar'), chips = mk('div', 'rl-chips');
  for (const [k, t] of [['', '全部'], ...modes.map((m) => [m, MODE(m)])]) { const b = btn('k-chip', t, () => { filter = k; drawRooms(); }); b.setAttribute('aria-pressed', String(k === filter)); chips.append(b); }
  const re = btn('k-ic', '', () => { R?.refresh(); drawRooms(); }); re.innerHTML = svg('ref'); re.setAttribute('aria-label', '重新整理'); bar.append(...(all.length ? [chips] : []), re);
  const ul = mk('div', 'rl-list');
  for (const r of list) {
    const row = mk('div', 'k-row'), tx = mk('div', 'k-tx'), n = mk('b', '', r.name); n.dataset.raw = ''; const s = mk('small'), h = mk('span', '', r.hostName || ''); h.dataset.raw = '';
    s.append(h); if (Number.isFinite(r.latency)) s.append(mk('span', 'rl-ms', `${r.latency} ms`));
    tx.append(n, s); const nm = mk('span', 'k-tag', MODE(r.mode)); row.append(nm, tx); if (r.locked) { const l = mk('span', 'rl-lock'); l.innerHTML = svg('lock'); l.title = '有密碼'; row.append(l); }
    row.append(mk('span', 'rl-n', `${r.count} / ${r.max}`)); const play = r.status === 'playing', full = r.count >= r.max, b = btn('k-bt', play ? '比賽中' : full ? '滿了' : '加入', () => R.join(r)); b.disabled = play || full; if (b.disabled) b.classList.add('no'); row.append(b); ul.append(row);
  }
  if (!list.length) { const e = mk('div', 'rl-none'); e.append(mk('b', '', R?.connected === false ? '連線中，請稍候' : '現在沒有人開房')); ul.append(e); }
  const foot = mk('div', 'k-f'), wait = all.some(can), q = btn('k-bt gy', '快速加入', () => R.quick(filter || 'all')); q.hidden = !wait; foot.append(q, btn('k-bt l', '開房間', create));
  body.replaceChildren(bar, ul, foot); ul.scrollTop = top;
}

// ── 練習：在大廳先選好再進球館 ──────────────────────────────────
const CARDS = [['tut', '新手教學', '六個基本動作', '#D8583A', { tutorial: 1 }], ['free', '自由練習', '一直打同一種球', '#2D55D0', { tutorial: 'free' }], ['atk', '挑戰模式', '一分鐘比分數', '#3A4C78', { tutorial: 'drill' }], ['class', '排球小教室', '輪轉、站位、規則', '#1E9489', { tutorial: 'class' }]];
export function openPractice() {
  const d = panel('l2-practice'), b = d.querySelector('.k-b'); let done = 0;
  try { const s = JSON.parse(localStorage.getItem('vb.tutorial') || 'null'); done = Object.values(s?.done || {}).filter(Boolean).length; } catch {}
  b.replaceChildren(...CARDS.map(([im, t, s, c, q]) => {
    const k = btn('pr-card', null, () => { k.disabled = true; const p = new URLSearchParams({ site: 'bs-shenjing', practice: '1', ...q }); window.VBLobby?.carry?.(p); location.href = 'gym.html?' + p; });
    k.style.setProperty('--c', c); const i = mk('span', 'pr-im'); i.style.backgroundImage = `url(assets/img/practice/${im}.webp)`; const x = mk('span', 'pr-tx'); x.append(mk('b', '', t), mk('small', '', s)); k.append(i, x);
    if (im === 'tut' && done) k.append(mk('span', 'k-tag pr-n', done >= 6 ? '完成' : `${done} / 6`)); return k;
  }));
  if (!d.open) d.showModal();
}
