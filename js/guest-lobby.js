// 12-24 訪客（沒登入的人）看到的大廳：鎖頭、按了去登入、快速 2 對 2。新大廳（js/lobby-new.js）和舊大廳共用。
//   現在是不是訪客、哪些功能鎖住，一律問 js/guest.js（VBGuest），這裡只寫「哪顆按鈕是哪個功能」。
//   鎖是在最外層先攔點擊：代按（.click()）、鍵盤按下去也攔得到，各功能自己的程式不用改。
//   新增大廳按鈕：在按鈕上寫 data-g="功能代號" 就好（代號見 js/guest.js）。樣式 css/guest-lobby.css（訪客才載）。
import { guestReady, isGuest, blocked, ask, TRIAL_URL, LOCK_ICON, LOCK_TEXT, guestName } from './guest.js';

const $ = (id) => document.getElementById(id), de = document.documentElement, isNew = de.classList.contains('lb2');
const MAP = [   // [按鈕, 功能代號]；兩種大廳都有的原本按鈕＋舊大廳自己的
  ['[data-gquick]', 'quick'], ['#rank-open', 'board'], ['#profile-open, #my-summary', 'profile'], ['#equip-open', 'equip'], ['#friends-open', 'friends'],
  ['.players.panel, :is(.hud-btn, .m-tb-btn):has([data-icon="users"])', 'friends'], ['#team-open, #tab-team', 'team'], ['#tab-cup', 'cup'], ['#mail-open', 'mail'], ['#feedback-open', isNew ? 'issues' : 'feedback'],
  ['#login-week-open', 'missions'], ['.lobby-tabs [data-page="custom"], #create, #quick, .hud-fun', 'room'], ['#start-match, .match-card [data-mode]', 'ranked'],
  ['#m-invite, .empty-slot button', 'party'], ['#lobby-shell .chat, .hud-chat-fold, :is(.hud-btn, .m-tb-btn):has([data-icon="chat"])', 'chat'],
];
const ALL = ['[data-g]', ...MAP.map((m) => m[0])].join(', ');
const keyOf = (el) => el.dataset.g || MAP.find(([s]) => el.matches(s))?.[1] || '';

addEventListener('click', (e) => {
  if (!isGuest() || !(e.target instanceof Element)) return;
  const el = e.target.closest(ALL), key = el && keyOf(el); if (!key) return;
  if (key === 'quick') { stop(e); quick(); return; }
  if (blocked(key)) { stop(e); ask(key); }
}, true);
const stop = (e) => { e.preventDefault(); e.stopPropagation(); };   // 不能用 stopImmediatePropagation：js/tap-fix.js 在後面也要聽到這一下，不然手機會以為沒按到、0.12 秒後再補按一次，登入畫面疊兩層（01-02）
// 按 Enter 打字的快捷鍵：訪客沒有聊天
addEventListener('keydown', (e) => { if (e.key === 'Enter' && isGuest() && globalThis.VBIntro?.entered && !document.querySelector('dialog[open]') && !e.target.closest?.('button, a, input, textarea, select')) e.stopImmediatePropagation(); }, true);

// 快速 2 對 2：現在直接跟電腦打；要不要先找別的訪客看 js/guest-wait.js 的 GUEST_MATCH；那個檔載不到也直接跟電腦打
let going = false;
export function quick() { if (going) return; going = true; import('./guest-wait.js').then((m) => { going = false; m.guestQuick(); }).catch(() => { const u = TRIAL_URL; if (globalThis.VBGo) VBGo(u); else location.href = u; }); }
addEventListener('pageshow', (e) => { if (e.persisted) going = false; });

// ---- 畫鎖頭：小按鈕角落一顆。新大廳（#l2）01-02 起不掛鎖：上面那一排鎖住的不顯示（g-off），卡片和貼紙變暗，左邊只有一顆「登入就能玩這些」（js/lobby-new.js 的 join）
function paint() {
  const g = isGuest();
  if (!g) { document.querySelectorAll('.g-lk, #guest-quick').forEach((x) => x.remove()); return; }
  if (!$('guest-css')) { const l = document.createElement('link'); l.id = 'guest-css'; l.rel = 'stylesheet'; l.href = 'css/guest-lobby.css?v=270102'; document.head.append(l); }
  for (const el of document.querySelectorAll(ALL)) {
    const key = keyOf(el); if (!blocked(key) || el.matches('.l2-card, .l2-chat, .l2-me, .players.panel, #lobby-shell .chat, #my-summary')) continue;
    if (!el.dataset.gt) { el.dataset.gt = '1'; el.title = LOCK_TEXT; }
    if (el.closest('#l2')) { el.classList.add('g-off'); continue; }
    if (!el.querySelector(':scope > .g-lk')) { const s = document.createElement('span'); s.className = 'g-lk'; s.innerHTML = LOCK_ICON; el.append(s); }
  }
  if (!isNew) old();
}
// 舊大廳：積分賽的大按鈕換成「快速 2 對 2」，三張圖卡照樣看得到、有鎖頭；左上換成訪客名字
function old() {
  const start = $('start-match'), card = start?.closest('.match-card'); if (!card) return;
  if (!$('guest-quick')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'guest-quick'; b.className = 'orange'; b.dataset.gquick = ''; b.textContent = '快速 2 對 2'; start.before(b); }
  const sum = $('my-summary');
  if (sum && !sum.querySelector('.g-me')) { const b = document.createElement('button'), n = document.createElement('b'), t = document.createElement('span'); b.type = 'button'; b.className = 'g-me'; n.textContent = guestName(); n.dataset.raw = ''; t.textContent = '登入'; b.append(n, t); sum.replaceChildren(b); }
}
let raf = 0; const later = () => { if (!raf && isGuest()) raf = setTimeout(() => { raf = 0; paint(); }, 60); };
addEventListener('vb-guest', paint); addEventListener('vb-lobby-enter', paint); addEventListener('DOMContentLoaded', paint);
guestReady.then(paint); paint();
for (const id of ['party-slots', 'my-summary']) if ($(id)) new MutationObserver(later).observe($(id), { childList: true });
new MutationObserver(later).observe(document.body, { childList: true }); { const t = document.querySelector('.lobby-tabs'); if (t) new MutationObserver(later).observe(t, { childList: true, subtree: true }); }   // 晚一點才出現的（七天任務）

// ---- 登入回來：打開他剛剛按的那一頁（要等公告、取名、教學那些視窗關掉）
const HOME = { ranked: '.l2-card[data-k=rank]', room: isNew ? '.l2-card[data-k=room]' : '.lobby-tabs [data-page="custom"]', cup: isNew ? '.l2-card[data-k=cup]' : '#tab-cup', challenge: isNew ? '.l2-card[data-k=free]' : '#practice', board: '#rank-open', record: '#profile-open', profile: '#profile-open', friends: '#friends-open', team: '#team-open', mail: '#mail-open', feedback: '#feedback-open', missions: '#login-week-open', rewards: '#login-week-open', equip: '#equip-open', look: '#equip-open' };
addEventListener('vb-guest-back', (e) => {
  const sel = HOME[e.detail]; if (!sel) return; const t0 = Date.now();
  const go = () => {
    if (isGuest() || Date.now() - t0 > 10 * 60e3) return;
    const el = document.querySelector(sel); if (!globalThis.VBIntro?.entered || document.querySelector('dialog:modal') || !el || el.hidden) { setTimeout(go, 400); return; }
    el.click();
  };
  setTimeout(go, 300);
});
