// 12-25 使用者「戰術板 語音 預選位置 沒在裡面都也能用 這些都可以做 可以清空戰術板畫畫 等等」
//   盃賽隊伍空間的畫面：同隊一起畫戰術板、拖球員、先選位置、講話、打字。報名後在大廳任何地方都打得開，不用進等候室。
//   只管畫面；連線、語音、上限、同隊檢查都在 js/cup-room-net.js（window.VBCupRoom）和台北（格式：交接\盃賽隊伍空間_格式.md）。
//   點球員＝選那個位置（再點一次不選）、拖球員＝移動、其他地方＝畫線，所以不用切換工具。
import './cup-room-net.js';   // 連線和語音（window.VBCupRoom）
import { panel } from './lobby-kit.js';
import { svg } from './lobby-art.js';

const INK = ['#FFF4DF', '#FFB81C', '#FF7F50', '#67E8B0'];   // 跟伺服器的顏色 0～3 對應
const ROLES = { 2: ['右邊', '左邊'], 4: ['後排右', '後排左', '前排左', '前排右'], 6: ['舉球', '大砲', '中間手', '舉對', '大砲', '中間手'] };   // 照比賽的座位順序，不能改：6 人＝13-match-6v6.js 的 V6_ROLES、4 人＝js/court-formations.js
const size = () => net()?.state.tokens?.length || 6, roleOf = (k) => (ROLES[size()] || ROLES[6])[k];
const HOME = [[820, 780], [820, 260], [500, 220], [180, 260], [180, 780], [500, 800]];
const WHY = { 'not-member': '只有同隊的人能用', ended: '比賽結束了', offline: '連線中斷，重試中', 'old-server': '現在還不能用' };
const ic = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const IC = {
  undo: ic('<path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4"/>'), bin: ic('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'),
  ear: ic('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="5" height="7" rx="2" fill="currentColor" stroke="none"/><rect x="16" y="13" width="5" height="7" rx="2" fill="currentColor" stroke="none"/>'),
  mic: ic('<rect x="8.5" y="3" width="7" height="12" rx="3.5" fill="currentColor" stroke="none"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'),
};
const net = () => window.VBCupRoom, mask = (s) => (window.VBProfanity?.maskText || ((x) => x))(String(s ?? ''));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let d = null, ui = null, cup = null, color = 0, armed = 0, hooked = false, raf = 0, drag = null, pen = null, pill = null, news = false;
let cssP; const loadCss = () => cssP ||= new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/cup-room.css?v=270101'; l.onload = l.onerror = () => ok(); document.head.append(l); });

function build() {
  d = panel('cup-room'); const b = d.querySelector('.k-b');
  b.innerHTML = `<p class="cr-why" role="status" hidden></p><div class="cr">
    <div class="cr-tools">${INK.map((c, i) => `<button type="button" class="cr-c" data-c="${i}" style="--c:${c}" aria-label="${['白色', '黃色', '橘色', '綠色'][i]}"></button>`).join('')}
      <button type="button" class="cr-t" data-do="undo" aria-label="退一步">${IC.undo}</button><button type="button" class="cr-t" data-do="clear" aria-label="清空">${IC.bin}<b>再按一次</b></button></div>
    <div class="cr-court"><i class="cr-net"></i><i class="cr-3m"></i><canvas></canvas>${HOME.map((_, k) => `<button type="button" class="cr-p" data-k="${k}"><b>${k + 1}</b><span></span></button>`).join('')}</div>
    <div class="cr-side"><div class="cr-v"><button type="button" data-do="ear">${IC.ear}<span></span></button><button type="button" data-do="mic">${IC.mic}<span></span></button></div>
      <ul class="cr-team"></ul>
      <div class="cr-chat"><ol aria-label="隊伍聊天" aria-live="polite"><li class="cr-net-why" hidden></li></ol><form><input name="t" maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="跟隊友說…" aria-label="跟隊友說"><button type="submit" aria-label="送出">${svg('send')}</button></form></div></div></div>`;
  const q = (s) => b.querySelector(s);
  ui = { b, why: q('.cr-why'), box: q('.cr'), court: q('.cr-court'), cv: q('canvas'), toks: [...b.querySelectorAll('.cr-p')], team: q('.cr-team'), ear: q('[data-do=ear]'), mic: q('[data-do=mic]'), undo: q('[data-do=undo]'), clear: q('[data-do=clear]'), nw: q('.cr-net-why'), ol: q('.cr-chat ol'), f: q('form') };
  b.addEventListener('click', click); ui.f.addEventListener('submit', (e) => { e.preventDefault(); const i = ui.f.t, t = i.value.trim(); if (t && net()?.say(t) !== false) i.value = ''; });
  const c = ui.court; c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(k, up); c.addEventListener('contextmenu', (e) => e.preventDefault());
  new ResizeObserver(() => paint()).observe(c);
  d.addEventListener('close', () => { up(); disarm(); if (!net()?.voice?.listening) net()?.close(); });   // 語音開著：關掉畫面還聽得到
}
// 手指在球場上的哪裡（0～1000；大廳會縮放，所以照畫面上的實際大小算）
const at = (e) => { const r = ui.court.getBoundingClientRect(), n = (v, a, w) => Math.max(0, Math.min(1000, Math.round((v - a) / w * 1000))); return [n(e.clientX, r.left, r.width), n(e.clientY, r.top, r.height)]; };
function down(e) {
  if (e.button || drag || pen || !net()?.state.ok) return; const p = e.target.closest('.cr-p'), [x, y] = at(e);
  try { ui.court.setPointerCapture(e.pointerId); } catch { /* 舊瀏覽器 */ }
  e.preventDefault(); disarm();
  if (p) { const k = +p.dataset.k, t = tok(k); drag = { id: e.pointerId, k, x0: e.clientX, y0: e.clientY, dx: t[0] - x, dy: t[1] - y, go: false, at: t }; return; }
  pen = { id: e.pointerId, x, y }; net().penStart(color); net().penMove(x, y); paint();
}
function move(e) {
  const g = drag || pen; if (!g || g.id !== e.pointerId) return;
  if (drag) {
    if (!drag.go && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 7) return;
    const [x, y] = at(e), n = (v) => Math.max(0, Math.min(1000, v)); drag.go = true; drag.at = [n(x + drag.dx), n(y + drag.dy)]; net().token(drag.k, ...drag.at); tokens(); return;
  }
  for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const [x, y] = at(m); if (Math.abs(x - pen.x) + Math.abs(y - pen.y) < 6) continue; pen.x = x; pen.y = y; net().penMove(x, y); }
  paint();
}
function up(e) {
  if (e && (drag || pen) && (drag || pen).id !== e.pointerId) return;
  if (drag) { const g = drag; drag = null; if (!g.go && e?.type === 'pointerup') pick(g.k); tokens(); }
  if (pen) { pen = null; net()?.penEnd(); paint(); }
}
const tok = (k) => (drag?.k === k && drag.go ? drag.at : net()?.state.tokens?.[k] || HOME[k]);
function pick(k) { const s = net()?.state; if (!s?.ok || s.bench) return; const who = s.pos?.[k]; if (who === s.me) net().pick(-1); else if (!who) net().pick(k); }
function disarm() { clearTimeout(armed); armed = 0; ui?.clear.classList.remove('arm'); }
function click(e) {
  const b = e.target.closest('button'), N = net(); if (!b || !N) return;
  if (b.dataset.k && e.detail === 0) return pick(+b.dataset.k);   // 鍵盤按 Enter（滑鼠、手指走 pointerup）
  if (b.dataset.c) { color = +b.dataset.c; colors(); return; }
  const o = b.dataset.do; if (!o) return;
  if (o === 'clear') { if (!armed) { armed = setTimeout(disarm, 2600); b.classList.add('arm'); return; } disarm(); N.clear(); return; }
  disarm(); if (o === 'undo') N.undo();
  if (o === 'ear') { const v = !N.voice.listening; if (!v && N.voice.micOn) N.voice.mic(false); N.voice.on(v); voice(); }
  if (o === 'mic') { const v = !N.voice.micOn; if (v && !N.voice.listening) N.voice.on(true); N.voice.mic(v); voice(); }
}

// ── 畫 ──
function colors() { for (const b of ui.b.querySelectorAll('.cr-c')) b.setAttribute('aria-pressed', String(+b.dataset.c === color)); }
function paint() { raf ||= requestAnimationFrame(() => {
  raf = 0; const cv = ui.cv, r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), W = Math.round(r.width * k), H = Math.round(r.height * k); if (!W || !d.open) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(2.5 * k, W / 110);
  const S = net()?.state.strokes || []; ui.undo.disabled = !S.some((s) => s.m === net().state.me); ui.undo.dataset.why = '沒有可以復原的';
  for (const s of S) { const p = s.p; if (!p?.length) continue; g.strokeStyle = g.fillStyle = INK[s.c] || INK[0]; const X = (i) => p[i] / 1000 * W, Y = (i) => p[i + 1] / 1000 * H;
    if (p.length < 4) { g.beginPath(); g.arc(X(0), Y(0), g.lineWidth * .8, 0, 7); g.fill(); continue; }
    g.beginPath(); g.moveTo(X(0), Y(0)); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 2)) / 2, (Y(i) + Y(i + 2)) / 2); g.lineTo(X(p.length - 2), Y(p.length - 2)); g.stroke(); }
}); }
const nameOf = (m) => mask(net().state.team?.find((x) => x.m === m)?.n || '');
function tokens() {
  const s = net()?.state; if (!s) return;
  ui.court.classList.toggle('bench', !!s.bench);   // 抽籤後是替補：不能選位置，還是可以拖、可以畫
  const N = size(); ui.toks.forEach((b, k) => { b.hidden = k >= N; if (k >= N) return; const [x, y] = tok(k), who = s.pos?.[k], mine = !!who && who === s.me, n = b.querySelector('span'); b.style.setProperty('left', x / 10 + '%', 'important'); b.style.setProperty('top', y / 10 + '%', 'important');
    b.classList.toggle('me', mine); b.classList.toggle('on', !!who); b.classList.toggle('drag', drag?.k === k && drag.go); if (who) { n.dataset.raw = ''; n.textContent = nameOf(who); } else { delete n.dataset.raw; n.textContent = roleOf(k); }
    b.setAttribute('aria-pressed', String(mine)); b.setAttribute('aria-disabled', String(!!s.bench)); });
}
function team() {
  const s = net()?.state; if (!s) return; const P = new Map((net().voice?.peers || []).map((p) => [p.m, p]));
  ui.team.replaceChildren(...(s.team || []).map((t) => {
    const li = el('li', `${t.on ? 'on' : ''}${t.m === s.me ? ' me' : ''}`), n = el('span', 'n', mask(t.n)), k = (s.pos || []).indexOf(t.m), p = P.get(t.m); n.dataset.raw = ''; li.append(el('i', 'dot'), n);
    if (t.fake) li.append(el('small', '', '電腦')); else if (k >= 0) li.append(el('small', 'pos', `${k + 1} ${roleOf(k)}`)); else if (t.bench) li.append(el('small', '', '替補'));
    const me = t.m === s.me, st = me ? (net().voice?.micOn ? 'talk' : '') : p ? (p.st === '通了' ? (p.talk ? 'talk' : 'ok') : p.st === '連不到' ? 'bad' : 'wait') : '';
    if (st) { const v = el('em', st); v.innerHTML = st === 'talk' ? IC.mic : IC.ear; v.setAttribute('aria-label', { talk: '講話中', ok: '聽得到', wait: '連線中', bad: '連不到' }[st]); li.append(v); }
    return li;
  }));
}
function voice() {
  const v = net()?.voice; if (!v) return; const L = !!v.listening, M = !!v.micOn, set = (b, on, t) => { b.setAttribute('aria-pressed', String(on)); const x = b.querySelector('span'); if (x.textContent !== t) x.textContent = t; };
  set(ui.ear, L, L ? '語音開' : '語音關'); set(ui.mic, M, M ? '麥克風開' : '麥克風關');
  const bad = L && (v.peers || []).some((p) => p.st === '連不到'), w = bad ? (v.relay ? '連不到的隊友網路斷了' : '有隊友的網路不能直接連語音') : ''; if (ui.nw.textContent !== w) { ui.nw.textContent = w; ui.nw.hidden = !w; if (w) ui.ol.scrollTop = ui.ol.scrollHeight; }   // 連不到的原因放在聊天最下面，不另外占一行（小螢幕聊天會只剩半行）
  team();
}
function chat() {
  const s = net()?.state; if (!s) return; const o = ui.ol, low = o.scrollHeight - o.scrollTop - o.clientHeight < 30;
  o.replaceChildren(...(s.chat || []).map((c) => { const li = el('li', c.m === s.me ? 'me' : ''), b = el('b', '', mask(c.n)), t = el('span', '', mask(c.t)); b.dataset.raw = t.dataset.raw = ''; li.append(b, t); return li; }), ui.nw);
  if (low || s.chat?.at(-1)?.m === s.me) o.scrollTop = o.scrollHeight;
}
function status() {
  const N = net(), s = N?.state, w = !N ? WHY['old-server'] : s.ok ? '' : s.why ? WHY[s.why] || WHY.offline : '連線中…'; ui.why.hidden = !w; if (ui.why.textContent !== w) ui.why.textContent = w; ui.box.classList.toggle('off', !!w);
}
function all() { status(); colors(); if (!net()) return; paint(); tokens(); voice(); chat(); }
function changed(k) {
  if (k === 'hint') { if (!d?.open) { news = true; drawPill(); } return; }
  if (k === 'gone' && mine?.id === cup) mine = null;   // 不是這隊的人了、比賽結束：大廳的按鈕也收掉，畫面寫原因
  drawPill(); if (!d?.open || !ui) return;
  if (k === 'draw') paint(); else if (k === 'token') tokens(); else if (k === 'pos') { tokens(); team(); } else if (k === 'chat') chat(); else if (k === 'voice') voice(); else all();
}
const hook = () => { if (hooked || !net()) return; hooked = true; net().on(changed); };

// 打開（盃賽編號）；大廳哪裡都能叫
export async function openCupRoom(id) {
  await loadCss(); if (!d) build(); hook(); if (cup !== id && cup != null) net()?.close(); cup = id; news = false; drawPill();
  net()?.open(id); d.showModal(); all(); ui.ol.scrollTop = ui.ol.scrollHeight;
}

// ── 大廳的按鈕：報名了一場還沒打完的盃賽才有（c＝{ id }，沒有＝null）──
let mine = null;
export async function setMyCup(c) { mine = c && c.id > 0 ? { id: c.id } : null; if (mine) { await loadCss(); hook(); } drawPill(); clearInterval(watch); if (mine) watch = setInterval(() => { if (can() !== shown) drawPill(); }, 2000); }
let watch = 0, shown = false; const can = () => !!window.VBPartyBridge?.cr;   // 台北有這個功能才出現按鈕（重連、換台北會變）
function drawPill() {
  shown = can();
  if (!mine || !shown) { pill?.remove(); pill = null; return; }
  if (!pill) { pill = el('button', 'cr-pill'); pill.type = 'button'; pill.innerHTML = `${svg('pen')}<b>戰術板</b><em></em><i></i>`; pill.onclick = () => openCupRoom(mine.id); }
  const host = document.getElementById('l2') || document.body; if (pill.parentElement !== host) host.append(pill);
  const v = net()?.voice; pill.querySelector('em').innerHTML = v?.listening ? (v.micOn ? IC.mic : IC.ear) : ''; pill.querySelector('i').hidden = !news;
}
window.VBCupBoard = { open: openCupRoom, mine: setMyCup };
