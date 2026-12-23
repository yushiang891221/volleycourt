// 12-23 使用者「讓大家先以訪客模式先玩，玩 1 場後想玩下一場一定要用 Google 帳號」「沒登入進去就先讓他直接體驗一場 2vs2」
//   沒登入按「開始遊戲」→ 直接進 gym.html?site=…&trial=1：單人對電腦 2 對 2，只在自己這台跑，不連台北、不寫資料庫。
//   打完一場就記在這台裝置（vb.trial.done），之後都要登入；中途離開不算。清掉瀏覽紀錄可以再體驗一次沒關係（使用者同意）。
//   登入過帳號的裝置（vb.account.owner）、帶組隊連結進來的人直接到登入畫面，不會被丟進體驗場。
import { authMode, getAccountService } from './auth.js';
import { trialStep } from './trial-steps.js';

const DONE = 'vb.trial.done', OWNER = 'vb.account.owner', AFTER = 'vb.afterLogin', AFTER_MS = 30 * 60e3;
const local = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let doneHere = false;   // 不能存檔的瀏覽器（無痕、關掉網站資料）：至少這一頁記得

export const trialDone = () => { if (doneHere) return true; try { return localStorage.getItem(DONE) === '1'; } catch { return doneHere; } };
export function markTrialDone() { doneHere = true; try { localStorage.setItem(DONE, '1'); } catch { /* 不能存：這一頁記得就好 */ } trialStep('done'); }
export const trialUrl = () => 'gym.html?site=bs-shenjing&trial=1';

// 比賽頁守門：只有網址剛剛好是體驗場才放行；多帶任何別的參數（room、practice、ranked、lobby…）一律照舊要登入，改網址進不了其他模式
export function trialAllowed(search = location.search, isLocal = local()) {
  const q = new URLSearchParams(search);
  if (q.getAll('trial').join() !== '1' || trialDone()) return false;
  const ok = isLocal ? ['site', 'trial', 'debug', 'touchsim', 'pwa', 'real'] : ['site', 'trial', 'openExternalBrowser'];
  return [...q.keys()].every((k) => ok.includes(k));
}

// 開始畫面：沒登入嗎（guest）、可不可以直接去體驗場（url）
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
export function takeRoom() {
  try { const v = JSON.parse(sessionStorage.getItem(AFTER) || 'null'); sessionStorage.removeItem(AFTER); return v && typeof v.q === 'string' && Date.now() - v.at < AFTER_MS ? 'gym.html?' + new URLSearchParams(v.q) : null; } catch { return null; }
}
