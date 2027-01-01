// 12-24 使用者：「還是要變成不登入也能玩但就是只有only訪客之間自己配對 不會去影響到有帳號玩家」「然後有些功能要鎖起來訪客不能用」
//   訪客＝沒登入的人。怎麼判斷、哪些功能鎖住、去登入、登入後接回來，全部只寫在這一支，別的檔案都來問這裡，不要各寫各的。
//   完整規則：交接\訪客模式規則.md
//
//   一般 <script>（沒有 import）用 window.VBGuest，名字一樣：
//     VBGuest.on                 現在是不是訪客（馬上知道；網頁剛開時先看有沒有登入紀錄，查完帳號會更新，見下面 guestReady）
//     VBGuest.blocked('ranked')  這個功能對現在這個人是不是鎖住（有登入的人一律 false）→ 畫鎖頭用
//     VBGuest.ask('ranked')      按鈕一開始就叫：鎖住的話帶去登入並回 true（自己就不要再往下做），沒鎖回 false
//     VBGuest.name               「訪客1234」，同一台固定，不能自己打
//   <html class="guest">：訪客時才有，樣式可以直接用。狀態改變會送 vb-guest 事件。
//   登入回來會送 vb-guest-back 事件，detail＝剛剛按的功能代號（例如 'ranked'）→ 大廳把那一頁打開。
import { authMode, getAccountService } from './auth.js';

// 訪客可以用的功能。不在這裡的一律鎖住：之後新增功能忘了登記，也是鎖著，不會開錯
export const GUEST_OPEN = {
  quick: '快速 2 對 2', drill: '自由練習', tutorial: '新手教學', class: '排球小教室', vsai: '跟電腦打', settings: '設定', news: '公告', about: '關於遊戲',
  issues: '公開議題',   // 12-27 匿名建議裡的議題：看可以，要投票、留言、寄信（feedback）才登入
};
export const GUEST_LOCKED = {
  ranked: '積分賽', board: '排行榜', record: '戰績', profile: '個人檔案', challenge: '挑戰模式',
  cup: '大型盃賽', room: '自訂房間', watch: '觀戰',
  friends: '好友', party: '組隊', team: '球隊', chat: '聊天', voice: '語音', mail: '信箱', feedback: '匿名建議',
  missions: '任務', rewards: '獎勵', shop: '商店', equip: '造型', look: '造型',
};
export const LOCK_TEXT = '登入後開放', LOGIN_TIP = '登入可以存紀錄、打積分';
export const LOCK_ICON = '<svg class="guest-lock" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="1.5"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/></svg>';

const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), DEV = LOCAL && new URLSearchParams(location.search).has('dev');
const saved = () => { try { return Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)); } catch { return false; } };
let on = !DEV && !saved();

export const isGuest = () => on;
export function asGuest() { if (!on) { on = true; mark(); } }   // 已經確定用訪客身分進來（登入畫面按「先不登入」、比賽頁守門）
export const blocked = (key) => on && !Object.hasOwn(GUEST_OPEN, key);
export function ask(key) { if (!blocked(key)) return false; login(key); return true; }

// 訪客的名字：這台裝置固定一個號碼（不能存檔就每次不同）
let no = '';
export function guestName() {
  if (!no) { try { no = localStorage.getItem('vb.guest.no') || ''; } catch { /* 用新的 */ } }
  if (!/^\d{4}$/.test(no)) { no = String(1000 + Math.floor(Math.random() * 9000)); try { localStorage.setItem('vb.guest.no', no); } catch { /* 這一頁記得就好 */ } }
  return '訪客' + no;
}
export const isGuestName = (n) => /^訪客\d{4}$/.test(n || '');

function mark() {
  document.documentElement.classList.toggle('guest', on);
  dispatchEvent(new CustomEvent('vb-guest', { detail: on }));
}
// 真的問帳號服務。登入紀錄還在、只是網路一時不通的人不當訪客（不然老玩家會看到整片鎖頭）
export const guestReady = (async () => {
  let was = on;
  if (!DEV) try { on = authMode() === 'account' && !(await (await getAccountService()).accessToken().then(() => true, () => false)) && !saved(); } catch { on = !saved(); }
  if (on !== was || on) mark();
  return on;
})();

// ---- 比賽頁守門：訪客可以開哪些網址。網址要剛剛好，多帶任何別的參數（ranked、watch、cup、host…）一律不行 → 改網址進不了別的模式
//   trial＝2 對 2（在自己這台跟電腦打；多帶 gr＝訪客房號的是配到別的訪客，讀不到座位就變成跟電腦打）、practice＝練習、lobby＝大廳背景的球館；'' ＝不行，要登入
const MORE = LOCAL ? ['site', 'debug', 'touchsim', 'pwa', 'real', 'lobby', 'cf'] : ['site', 'openExternalBrowser'];
const TUT = { 1: 'tutorial', atk: 'tutorial', free: 'drill', class: 'class', six: 'class' };   // six＝第一次打 6 對 6 先看站位；atk＝結算的「練扣球」直接進攻擊那一段   // 挑戰模式（drill）要登入
const ROOM = /^G[0-9A-F]{20}$/;   // 訪客房號（server/rt/guest-rooms.mjs 開的）；真正的守門在台北：要有座位的票，走另一條網址
// 12-26 練習的「跟電腦打」：practice=1&vsai=2v2&lv=1～5（有登入、沒登入都用這個，在自己這台打、不算戰績）。上次選的強度記在這台
// 12-29 測試站專用：gym.html?site=bs-shenjing&practice=1&vsai=6v6&lv=3＝6 對 6、你當舉球員，在自己這台算（試 A 快／B 快，不用等台北換）。正式站打不開，也沒有按鈕
//   01-01 多一個 vsai=4v4：看 4 對 4 電腦的雙人攔網和後排站位（線上的 4 對 4 是台北在算，台北沒換就看不到）；你從後排左開始，跟著輪轉
const SIX_TRY = typeof location !== 'undefined' && /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname || '');
export const VS_AI_SIZES = ['2v2'];   // 6v6 比賽頁已經接好，先不開：11 個電腦都在手機上算，12-26 模擬手機量到每格時間是 2 對 2 的兩倍（28→54 ms）
export function vsAi(search = location.search) {
  const q = new URLSearchParams(search), size = q.get('vsai'), lv = q.get('lv');
  return q.get('practice') === '1' && (VS_AI_SIZES.includes(size) || ((size === '4v4' || size === '6v6') && SIX_TRY)) && /^[1-5]$/.test(lv) ? { size, lv: +lv } : null;
}
export function vsAiUrl(lv, size = '2v2', one = false) {   // one＝新手教學最後的「打一球」，不改上次選的強度
  try { if (one); else if (lv) localStorage.setItem('vb.vsai', String(lv)); else lv = localStorage.getItem('vb.vsai'); } catch { /* 不能存：用新手 */ }
  return `gym.html?site=bs-shenjing&practice=1&vsai=${size}&lv=${/^[1-5]$/.test(lv) ? lv : 1}${one ? '&one=1' : ''}`;
}
export function guestPage(search = location.search) {
  const q = new URLSearchParams(search), only = (...keys) => [...q.keys()].every((k) => keys.includes(k) || MORE.includes(k)) && new Set(q.keys()).size === [...q.keys()].length;
  if (q.get('trial') === '1' && only('trial', 'gr') && (!q.has('gr') || ROOM.test(q.get('gr')))) return 'trial';
  if (vsAi(search) && only('practice', 'vsai', 'lv', 'one')) return 'practice';
  if (q.get('practice') === '1' && only('practice', 'tutorial') && (!q.has('tutorial') || Object.hasOwn(TUT, q.get('tutorial')))) return 'practice';
  if (q.get('lobby') === '1' && [...q.keys()].every((k) => k === 'site' || k === 'lobby')) return 'lobby';
  return '';
}
export const TRIAL_URL = 'gym.html?site=bs-shenjing&trial=1';

// ---- 去登入、登入後接回來
const BACK = 'vb.guest.back', BACK_MS = 30 * 60e3;
export function login(key = '') {
  try { sessionStorage.setItem(BACK, JSON.stringify({ key: String(key || ''), at: Date.now() })); } catch { /* 不能存：登入後到大廳 */ }
  if (/\/gym(\.html)?$/.test(location.pathname)) { window.__leavingOk = true; if (window.VBExit) window.VBExit('index.html?login=1#lobby'); else location.href = 'index.html?login=1#lobby'; return; }
  if (window.__vbNeedApp) { window.__vbNeedApp(); return; }   // 手機瀏覽器：要登入先加到主畫面（js/mobile-gate.js）
  import('./account-flow.js').then((m) => m.askLogin(key)).catch(() => { location.href = 'index.html?login=1#lobby'; });
}
export function takeBack() {
  try { const v = JSON.parse(sessionStorage.getItem(BACK) || 'null'); sessionStorage.removeItem(BACK); return v && Date.now() - v.at < BACK_MS ? v.key || '' : ''; } catch { return ''; }
}
export function dropBack() { try { sessionStorage.removeItem(BACK); } catch { /* 沒存就沒事 */ } }

window.VBGuest = { get on() { return on; }, get name() { return guestName(); }, ready: guestReady, blocked, ask, login, OPEN: GUEST_OPEN, LOCKED: GUEST_LOCKED, LOCK_TEXT, LOGIN_TIP, LOCK_ICON };
mark();
