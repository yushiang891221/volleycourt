// 12-24 使用者「還是要變成不登入也能玩」：訪客不限場數（取代 12-23「玩 1 場後一定要登入」）；鎖住的功能、可以開的網址在 js/guest.js
//   第一次按「開始遊戲」→ 直接進 gym.html?site=…&trial=1：單人對電腦 2 對 2，只在自己這台跑，不連台北、不寫資料庫。
//   打完一場記在這台裝置（vb.trial.done）：之後按「開始遊戲」到訪客的大廳，比賽也不再教；中途離開不算。
//   登入過帳號的裝置（vb.account.owner）、帶組隊連結進來的人先看到登入畫面，可以按「先不登入」。
import { authMode, getAccountService } from './auth.js';
import { trialStep } from './trial-steps.js';
import { TRIAL_URL } from './guest.js';

const DONE = 'vb.trial.done', OWNER = 'vb.account.owner', AFTER = 'vb.afterLogin', AFTER_MS = 30 * 60e3;
let doneHere = false;   // 不能存檔的瀏覽器（無痕、關掉網站資料）：至少這一頁記得

export const trialDone = () => { if (doneHere) return true; try { return localStorage.getItem(DONE) === '1'; } catch { return doneHere; } };
export function markTrialDone() { doneHere = true; try { localStorage.setItem(DONE, '1'); } catch { /* 不能存：這一頁記得就好 */ } trialStep('done'); }
export const trialUrl = () => TRIAL_URL;

// 開始畫面：沒登入嗎（guest）、要不要直接去打第一場（url；沒有就進大廳）
export async function trialOffer(search = location.search) {
  if (authMode() !== 'account') return { guest: false, url: null };
  const s = await getAccountService();
  if (await s.accessToken().catch(() => null)) return { guest: false, url: null };
  let owner = null; try { owner = localStorage.getItem(OWNER); } catch { /* 讀不到就當新玩家 */ }
  const q = new URLSearchParams(search), must = ['party', 'room', 'kicked', 'deleted'].some((k) => q.has(k));
  return { guest: true, url: owner || must || trialDone() ? null : trialUrl() };
}

// 沒登入就點房間網址進來：先記住，登入完接回那個房間（以前會掉在大廳）
export function keepRoom(search = location.search) {
  const q = new URLSearchParams(search);
  if (!/^[\w-]{1,40}$/.test(q.get('room') || '') || q.has('ranked') || q.has('lobby') || q.has('practice')) return;
  const back = new URLSearchParams();
  for (const k of ['site', 'room', 'mode', 'watch', 'cup']) if (q.has(k)) back.set(k, q.get(k));
  try { sessionStorage.setItem(AFTER, JSON.stringify({ q: back.toString(), at: Date.now() })); } catch { /* 不能存：登入後到大廳 */ }
}
export const roomWaiting = () => { try { return !!sessionStorage.getItem(AFTER); } catch { return false; } };
export function takeRoom() {
  try { const v = JSON.parse(sessionStorage.getItem(AFTER) || 'null'); sessionStorage.removeItem(AFTER); return v && typeof v.q === 'string' && Date.now() - v.at < AFTER_MS ? 'gym.html?' + new URLSearchParams(v.q) : null; } catch { return null; }
}
