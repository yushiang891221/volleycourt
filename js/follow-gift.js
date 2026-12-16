// 12-16 使用者：寄信給所有玩家送「問號」噴漆（隊友沒打好可以噴問號）
//   還沒點連結去脆追蹤都不能領；點了連結、再回到遊戲，領取鈕才會亮
//   脆沒有給外部網站查「有沒有追蹤」，所以只能這樣做；使用者：「不要讓他們發現點下去就已經可以領」→ 要回到遊戲頁面才變成可以領
//   系統郵件（js/system-mail.js）和關於遊戲首頁（js/about-game.js）的脆連結都走這裡；領取＝supabase/049_follow_spray.sql
export const THREADS_URL = 'https://www.threads.com/@playone.fyi';
export const FOLLOW_SPRAY = 'qmark';
const BACK_KEY = 'vb.follow.back2', GOT_KEY = 'vb.follow.got2';   // 12-16 改停 5 秒時換名字：之前測試記下的「去過、領過」作廢，可以重試
const subs = new Set();
let pending = false, left = false, leftAt = 0;
// 12-16 使用者「還沒按追蹤就可以領」→ 要在脆至少停 5 秒才算（先說 8 秒、又改 5 秒）；太快回來不解鎖、也不說原因，再去一次停久一點就好
const STAY_MS = 5000;

export const followBack = () => { try { return localStorage.getItem(BACK_KEY) === '1'; } catch { return false; } };
export const onFollowBack = (fn) => { subs.add(fn); return () => subs.delete(fn); };

// 點了連結（連結本身照常開脆），離開遊戲再回來才算
export function goFollow() { pending = true; left = false; }
function leave() { if (pending && !left) { left = true; leftAt = Date.now(); } }
function back() {
  if (!pending || !left) return;
  if (Date.now() - leftAt < STAY_MS) { left = false; return; }   // 太快回來：還要再去一次
  pending = false;
  try { localStorage.setItem(BACK_KEY, '1'); } catch { /* ignore */ }
  subs.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else back(); });
  addEventListener('blur', leave);
  addEventListener('focus', () => setTimeout(back, 300));
}

// 領過了沒：正式站看帳號裡有沒有這張；測試站噴漆本來就全部能用，改看這台裝置有沒有按過領取
export async function followClaimed() {
  const { ownedSprays, SPRAY_TEST_SITE } = await import('./spray.js');
  if (SPRAY_TEST_SITE) { try { return localStorage.getItem(GOT_KEY) === '1'; } catch { return false; } }
  return ownedSprays().includes(FOLLOW_SPRAY);
}
// 領取：回 { new: true/false }；沒登入回 null；測試站不寫正式帳號
export async function claimFollowSpray() {
  const { addOwnedSpray, SPRAY_TEST_SITE } = await import('./spray.js');
  const r = SPRAY_TEST_SITE ? { new: true } : await (await import('./progress.js')).weekApi('follow');
  if (!r) return null;
  addOwnedSpray(FOLLOW_SPRAY);
  try { localStorage.setItem(GOT_KEY, '1'); } catch { /* ignore */ }
  return r;
}
