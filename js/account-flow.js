// 登入閘門與帳號同步。
// 流程：開始遊戲 → 沒登入顯示 Google 登入 → 登入後把本機暱稱／外觀帶進帳號 → 沒暱稱先取暱稱 → 沒外觀進捏臉 → 大廳
import { getAccountService, authMode, cleanNickname, clearTeamCache } from './auth.js';
import { asGuest, guestName, isGuestName, dropBack } from './guest.js';
import { roomWaiting, takeRoom } from './guest-trial.js';
import { realToR1, dyeOfCode, noDye } from './real-look.js';
import { readLook, saveLook, readSexLooks, keepSexLook, SEX_LOOKS_KEY, readEquip, saveEquip, normalizeLook, readTeamWear, wearTeamJersey } from './appearance.js';
import { decodeLook, encodeEquip, decodeEquip } from './avatar-toy.js';
import { trialStep } from './trial-steps.js';
import { saveShopOwned, paidOnly, canWear, isShopItem, shopOwned } from './shop-own.js';

const OWNER_KEY = 'vb.account.owner';
let service = null, profile = null;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };

export function accountEnabled() {
  try { return authMode() === 'account'; } catch { return false; }
}
export const currentProfile = () => (profile ? { ...profile } : null);

// ---- 畫面（深色面板、橘色主色，照大廳） ----
const CSS = `
.acct{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0b1220e6;font-family:inherit}
.acct-box{width:min(420px,92vw);background:#152236;border:1px solid #F07C2466;border-radius:16px;padding:28px 28px 22px;color:#e8eef8;box-shadow:0 20px 60px #0008}
.acct-box .eyebrow{font-size:12px;letter-spacing:2px;color:#F2A65A}
.acct-box h2{margin:6px 0 10px;font-size:26px}
.acct-box p{margin:0 0 16px;color:#b8c4d6;line-height:1.6}
.acct-box button{width:100%;height:46px;border:0;border-radius:10px;font:inherit;font-size:16px;font-weight:700;cursor:pointer}
.acct-google{background:#fff;color:#1f2937;display:flex;align-items:center;justify-content:center;gap:10px}
.acct-google:disabled{opacity:.6;cursor:wait}
.acct-box .acct-skip{background:none;color:#e8eef8;border:1px solid #3a4a63;margin-top:10px}
.acct-orange{background:#F07C24;color:#fff;margin-top:10px}
.acct-box input{width:100%;box-sizing:border-box;height:44px;border-radius:10px;border:1px solid #3a4a63;background:#0e1828;color:#fff;padding:0 12px;font:inherit;font-size:16px}
.acct-err{min-height:22px;margin-top:10px;color:#ff9c8a;font-size:14px}
.acct-legal{display:block;color:#8a99b0;font-size:12.5px;line-height:1.5}
.acct-legal a{color:#F2A65A}
`;
function panel(html) {
  if (!document.getElementById('acct-css')) { const st = document.createElement('style'); st.id = 'acct-css'; st.textContent = CSS; document.head.append(st); }
  const el = document.createElement('div'); el.className = 'acct'; el.innerHTML = `<div class="acct-box">${html}</div>`; document.body.append(el); return el;
}
const GOOGLE_ICON = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';

// Google 不讓 App 裡面的瀏覽器登入（403 disallowed_useragent）：先講要改用哪個瀏覽器。手機進遊戲前 js/mobile-gate.js 已經會請人改開外部瀏覽器，這裡是最後一道
const inAppBrowser = () => /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|Messenger|Threads|Barcelona|; wv\)/i.test(navigator.userAgent);
// 12-24 使用者「不登入也能玩」：下面有「先不登入」；按了回 'guest'
function loginScreen(message = inAppBrowser() ? '這裡不能登入 Google，請改用 Safari 或 Chrome 打開' : '') {
  return new Promise((resolve) => {   // 按 Google 會轉過去，回來後頁面重新載入，所以只有按「先不登入」才會結束
    const el = panel(`<span class="eyebrow">LET'S PLAY</span><h2>登入開始打球</h2><p>登入後，你的角色外觀和暱稱會存在帳號裡，換電腦也能用。</p>
      <button class="acct-google" data-g>${GOOGLE_ICON}使用 Google 登入</button><button type="button" class="acct-skip" data-skip>先不登入</button><div class="acct-err" role="status">${message}</div>
      <small class="acct-legal">登入即表示你同意我們依 <a href="privacy.html" target="_blank" rel="noopener">隱私權政策</a> 處理你的資料。</small>`);
    const btn = el.querySelector('[data-g]'), err = el.querySelector('.acct-err');
    el.querySelector('[data-skip]').onclick = () => { el.remove(); dropBack(); resolve('guest'); };
    const test = window.__vbGuestTest; if (test?.on) test.bar(el);   // 測試站的訪客測試：這裡就是終點；按登入＝結束測試，回到這台真正的登入狀態
    btn.onclick = async () => {
      if (test?.on) { test.end('#lobby'); return; }
      btn.disabled = true; err.textContent = '正在前往 Google…';
      try { const back = new URL(location.href); back.hash = ''; back.searchParams.delete('login'); await service.signIn(back.href); }
      catch (e) { btn.disabled = false; err.textContent = (e && e.message) || 'Google 登入未能開始，請重試。'; }
    };
  });
}

function nicknameScreen() {
  return new Promise(resolve => {
    const el = panel(`<span class="eyebrow">WELCOME TO THE COURT</span><h2>取一個暱稱</h2><p>球友會在球場上看到這個名字（2～8 個字），之後只能改一次。</p>
      <form><input maxlength="8" autocomplete="nickname" placeholder="你的暱稱" value=""><button class="acct-orange">確定</button></form><div class="acct-err" role="status"></div>`);
    const input = el.querySelector('input'), err = el.querySelector('.acct-err'), btn = el.querySelector('button');
    input.value = (window.VBSettings && window.VBSettings.values.nickname) || ''; if (isGuestName(input.value)) input.value = ''; input.focus();
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault(); btn.disabled = true; err.textContent = '';
      try { profile = await service.save({ nickname: cleanNickname(input.value, 8) }); cacheNickname(profile.nickname); el.remove(); resolve(); }
      catch (x) { err.textContent = (x && x.message) || '儲存失敗，請重試。'; btn.disabled = false; }
    };
  });
}

// ---- 改名字：每個帳號免費一次（2027-01-01 使用者「免費給一次改的機會」；次數由資料庫 supabase/102 擋） ----
let nameLeft = null;   // 這一頁問過就記著
// 還有機會才長出按鈕：box＝放在哪裡（個人檔案＝加好友那顆、設定＝帳號區）；row＝設定裡的一列。只在大廳（比賽頁沒有 VBPartyBridge）
export async function offerRename(box, row) {
  if (!window.VBPartyBridge || !service || !profile?.nickname) return;
  try { nameLeft ??= (await service.rename()).left; } catch (e) { if (e?.notReady) nameLeft = 0; }
  if (!nameLeft || (row ? box : box.parentNode).querySelector('[data-rename]')) return;
  const b = document.createElement('button'); b.type = 'button'; b.textContent = row || !document.documentElement.classList.contains('m-touch') ? '改名字（剩 1 次）' : '改名字'; b.onclick = renameScreen;
  let add = b; if (row) { const n = document.createElement('span'); n.dataset.raw = ''; n.textContent = profile.nickname; add = document.createElement('div'); add.className = 'settings-row'; add.append(n, b); }
  add.dataset.rename = ''; if (row) box.querySelector('h3').after(add); else { b.dataset.action = ''; box.before(b); }   // 個人檔案：排在「加好友」那顆旁邊（自己的檔案它是藏著的）；大廳會把它搬到新的標題列，所以跟著它走
}
function renameScreen() {
  const S = window.VBSettings, set = S?.isOpen; if (set) S.close(); else [...document.querySelectorAll('dialog[open]')].pop()?.close();   // 大視窗會蓋住，先關；改完、取消再回到那一頁
  const back = () => { el.remove(); if (set) S.open(); else import('./public-profile.js').then((m) => m.openPublicProfile(profile.nickname)); };
  const el = panel(`<h2>改名字</h2><p></p><form><input maxlength="8" autocomplete="off" placeholder="新名字"><button class="acct-orange"></button></form><button type="button" class="acct-skip"></button><div class="acct-err" role="status"></div>`);
  const input = el.querySelector('input'), [ok, no] = el.querySelectorAll('button'), say = el.querySelector('p'), err = el.querySelector('.acct-err'); let want = '';
  const step = (name) => {   // 先打名字，再確認一次
    want = name; input.hidden = !!name; say.textContent = name ? '改了就不能再改' : '2～8 個字，只能改這一次。'; ok.textContent = name ? '確定改名' : '下一步'; no.textContent = name ? '上一步' : '取消';
    el.querySelector('h2').textContent = name || '改名字'; el.querySelector('h2').toggleAttribute('data-raw', !!name); if (!name) input.focus();
  };
  no.onclick = () => { err.textContent = ''; if (want) step(''); else back(); };
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    try {
      if (!want) { const n = cleanNickname(input.value); if (n === profile.nickname) throw new Error('跟現在的名字一樣'); step(n); return; }
      ok.disabled = no.disabled = true; const r = await service.rename(want);
      profile = { ...profile, nickname: r.nickname }; nameLeft = r.left; cacheNickname(r.nickname); rememberSync(); clearTeamCache();   // 大廳名條、在線名單跟著換
      window.VBPartyBridge?.send({ k: 'party-sync' });   // 隊友看到的也換
      if (!nameLeft) document.querySelectorAll('[data-rename]').forEach((x) => x.remove());
      back(); window.VBPartyBridge?.notify('名字改好了');
    } catch (x) { if (want) step(''); err.textContent = x?.message || '儲存失敗，請重試。'; ok.disabled = no.disabled = false; }
  };
  step('');
}

function errorScreen(message) {
  return new Promise(resolve => {
    const el = panel(`<span class="eyebrow">CONNECTION</span><h2>連不上帳號服務</h2><p>${message}</p><button class="acct-orange">重試</button>`);
    el.querySelector('button').onclick = () => { el.remove(); resolve(); };
  });
}

function cacheNickname(name) {
  if (window.VBSettings && window.VBSettings.values.nickname !== name) { syncing = true; window.VBSettings.update({ nickname: name }); syncing = false; }
}
let syncing = false;

// ---- 閘門：intro 進大廳前呼叫 ----
//   沒登入：回 'guest'（訪客的大廳）。下面這些人先看到登入畫面，一樣可以按「先不登入」：
//   按了「使用 Google 登入」或鎖住的功能、組隊／房間連結、別處登入被踢、刪除帳號、Google 登入失敗回來、這台登入過帳號的人
const SKIP = 'vb.guest.skip', NEED = ['login', 'party', 'room', 'kicked', 'deleted', 'code', 'error'];
function enterGuest() {
  asGuest(); window.VBSettings?.session?.({ nickname: guestName() });   // 只在這一頁用，不存成他的暱稱
  const q = new URLSearchParams(location.search);   // 重新整理不要又跳登入
  if (NEED.some((k) => q.has(k))) { for (const k of [...NEED, 'error_code', 'error_description', 'state']) q.delete(k); history.replaceState(null, '', location.pathname + (String(q) ? '?' + q : '') + location.hash); }
  return 'guest';
}
const skipped = () => { try { return sessionStorage.getItem(SKIP) === '1'; } catch { return false; } };
async function askSkip() {   // 顯示登入畫面，等到他按「先不登入」
  if (window.__vbNeedApp) { window.__vbNeedApp(); await new Promise(() => {}); }   // 手機瀏覽器：要登入先請他加到主畫面（js/mobile-gate.js），那一頁自己有回來的按鈕
  await loginScreen(); try { sessionStorage.setItem(SKIP, '1'); } catch { /* 不能存：下次再問 */ } takeRoom();
}
export async function askLogin() {   // 訪客在大廳按了鎖住的功能（js/guest.js login）
  if (document.querySelector('.acct')) return;
  service = service || await getAccountService(); const top = [...document.querySelectorAll('dialog[open]')].pop();
  if (top?._dirty?.()) { top._ask(() => askLogin()); return; }   // 造型間改到一半：先問要不要儲存
  top?.close?.();   // 大視窗會蓋住登入畫面
  await askSkip();
}
export async function accountGate({ login = false } = {}) {
  for (;;) {
    try {
      service = service || await getAccountService();
      const uid = await service.signedIn();
      if (!uid || !await service.accessToken().catch(() => null)) {
        const q = new URLSearchParams(location.search);
        if (login || NEED.some((k) => q.has(k)) || roomWaiting() || (store.get(OWNER_KEY) && !skipped())) await askSkip();
        return enterGuest();
      }
      const owner = store.get(OWNER_KEY);
      // 12-11 省資料庫流量：這個分頁 30 分鐘內完整同步過（打完比賽回大廳）→ 不再重讀帳號、男女外觀、球隊球衣；同帳號檢查照常
      const quick = recentSync(uid);
      if (quick && owner === uid) {
        profile = quick; cacheNickname(profile.nickname); watchNickname(); extrasLater();
        try { const g = await import('./session-guard.js'); if (g.hasClaim()) g.watch(); else await g.claim(); } catch {}
        return 'account';
      }
      const local = { owner: owner || uid, appearance: paidLook(readLook()) };   // 12-24 名字取好就不能改：這台電腦存的名字不自動帶進帳號，只先填在取名畫面讓他確認
      service.openGate?.();   // 12-28 名字外觀、男女外觀、球隊、穿第幾件一次讀回來（supabase/094；沒貼就照舊各讀各的）
      const r = await service.migrate(local); profile = r.profile;
      store.set(OWNER_KEY, uid); if (!owner) trialStep('login');   // 體驗過的裝置第一次登入（沒體驗過的由 trial-steps.js 擋掉）
      if (!profile.nickname) await nicknameScreen();
      else cacheNickname(profile.nickname);
      if (owner && owner !== uid) store.del(SEX_LOOKS_KEY);   // 這台電腦存的男女外觀是別的帳號的：不要帶進來
      // 外觀：帳號有就用帳號的（覆蓋本機），沒有就讓 intro 開捏臉畫面
      if (profile.appearance && !(realToR1(readLook()) === profile.appearance && readLook() !== profile.appearance) && !onlyTried(normalizeLook(readLook()), profile.appearance)) saveLook(decodeLook(profile.appearance));   // 帳號只存得下 r1（還沒執行 029 SQL）時，這台電腦保留完整的 r2
      else if (owner && owner !== uid) store.del('vb.settings.look');
      watchNickname();
      await loadSexLooks(service, owner && owner !== uid ? owner : '');
      await syncTeamWear();   // 球隊球衣 T3：照帳號裡「穿球隊第幾件」更新這台電腦（個人設計的球衣已經拿掉，不再同步）
      try { const g = await import('./session-guard.js'); await g.claim(); } catch {}   // WEB-007：登記「現在是這台裝置」，別處登入的會被踢掉
      rememberSync(uid);
      return 'account';
    } catch (e) {
      await errorScreen((e && e.message) || '帳號服務暫時無法連線，請確認網路後重試。');
    }
  }
}

// 這個分頁最近一次完整同步（sessionStorage：關掉分頁就沒了，換裝置、開新分頁一定完整同步）
const SYNC_KEY = 'vb.account.synced', SYNC_MS = 3 * 3600e3;   // 12-16 省 Supabase 流量：30 分鐘 → 3 小時（同一個帳號只能在一處登入，被別處登入踢掉時 session-guard 會清掉這個紀錄，回來一定完整同步）
function recentSync(uid) {
  try { const s = JSON.parse(sessionStorage.getItem(SYNC_KEY) || 'null'); return s && s.uid === uid && Date.now() - s.at < SYNC_MS && s.profile?.nickname && s.profile.id === uid ? s.profile : null; } catch { return null; }
}
function rememberSync(uid = profile?.id) {
  try { if (uid && profile?.nickname) sessionStorage.setItem(SYNC_KEY, JSON.stringify({ uid, at: Date.now(), profile: { id: profile.id, nickname: profile.nickname, appearance: profile.appearance } })); } catch {}
}
addEventListener('vb-team-change', () => { try { sessionStorage.removeItem(SYNC_KEY); } catch {} });   // 球隊有變：下次回大廳完整同步

// 捏臉／調整外觀存檔後呼叫：同步到帳號（失敗丟錯，讓畫面提示）
export async function syncAppearance() {
  if (!accountEnabled() || !service) return;
  const code = paidLook(normalizeLook(readLook()));
  profile = await service.save({ appearance: code }); rememberSync();
  await uploadSexLooks();
}

// 配件在別的地方換（領到耳機自動戴上…）：等一下一起存，連換好幾次只送最後一次
let extrasT = 0;
function extrasLater() { clearTimeout(extrasT); extrasT = setTimeout(() => { if (service && profile && extrasDirty()) uploadSexLooks(); }, 1500); }
addEventListener('vb-look-change', extrasLater);

// ---- 男生、女生各一套外觀：存進帳號（supabase/030_sex_looks.sql 還沒執行時，就只存在這台電腦，不會出錯） ----
// 現在用的那套以 profiles.appearance 為準，這裡只補另一個性別那套
// 12-24 配件、我的 3 格造型也一起（supabase/086；還沒貼時 myLooks 不會帶 equip、mine，就只存在這台）
export async function loadSexLooks(svc = service, foreign = '') {   // svc 可以換成假的（檢查用）；foreign＝這台上一個登入的是別的帳號（給他的編號）
  try {
    const now = decodeLook(readLook()); if (!now.real) return;
    const saved = await svc.myLooks(), key = now.real.sex ? 'm' : 'f';   // 另一個性別
    if (saved[key] && !onlyTried(readSexLooks()[key === 'f' ? 1 : 0], saved[key])) keepSexLook(saved[key]);   // 帳號裡有：用帳號的
    if (saved.own) saveShopOwned(saved.own);   // 商店買過的（supabase/087 貼了才有）
    const up = takeExtras(saved, foreign);
    if (up || (!saved[key] && readSexLooks()[key === 'f' ? 1 : 0])) await uploadSexLooks(svc);   // 帳號還沒有：把這台電腦的傳上去
  } catch (e) { if (!e?.notReady) console.warn('[外觀] 讀取帳號裡的男女外觀失敗', e?.message); }
}
// 商店賣的染髮（js/shop-own.js）沒真的買過，就不存進帳號；onlyTried＝這台跟帳號只差在測試站假裝買的染髮，這台的留著
function paidLook(code) { const n = dyeOfCode(code); return isShopItem('dye', n) && !shopOwned().includes('dye' + n) ? noDye(code) : code; }
const onlyTried = (mine, saved) => mine !== saved && canWear('dye', dyeOfCode(mine)) && paidLook(mine) === saved;
// 這台戴的配件代碼；商店的東西沒真的買過就不算（測試站假裝買的不能存進帳號）
const wornCode = () => encodeEquip(paidOnly(readEquip()));
export async function uploadSexLooks(svc = service) {
  try {
    const [m, f] = readSexLooks().map(paidLook), was = readSynced(), eq = wornCode(), mine = readMineText();
    // 從來沒戴過配件就不要存「什麼都沒戴」：不然先在手機登入，電腦上戴的會被脫掉
    if (await svc.setMyLooks(m, f, eq || was?.eq ? eq : null, mine ? JSON.parse(mine) : null)) markSynced(eq, mine);
    return true;
  }
  catch (e) { if (!e?.notReady) console.warn('[外觀] 男女外觀存進帳號失敗', e?.message); return false; }
}

// 上次跟帳號一樣時的樣子。這台跟它不同＝這台後來改過、還沒存到 → 這台的存上去；相同 → 用帳號的（別台改的會過來）
const SYNCED_KEY = 'vb.looks.synced', MINE_KEY = 'vb.look.mine', ownerNow = () => localStorage.getItem('vb.account.owner') || '';
function readSynced() { try { const v = JSON.parse(localStorage.getItem(SYNCED_KEY) || 'null'); return v && v.uid === ownerNow() ? v : null; } catch { return null; } }
function markSynced(eq, mine) { try { localStorage.setItem(SYNCED_KEY, JSON.stringify({ uid: ownerNow(), eq, mine })); } catch {} }
function readMineText() { try { const v = JSON.parse(localStorage.getItem(MINE_KEY) || 'null'); return v && !v.auto && v.owner === ownerNow() && Array.isArray(v.list) && v.list.length === 3 ? JSON.stringify(v.list.map((s) => (s?.e ? { ...s, e: encodeEquip(paidOnly(decodeEquip(s.e) || {})) } : s))) : ''; } catch { return ''; } }   // js/look-draft.js 存的 { owner, list }
const KEPT_KEY = 'vb.looks.kept', readKept = () => { try { return JSON.parse(localStorage.getItem(KEPT_KEY) || '{}') || {}; } catch { return {}; } }, keptEquip = (uid) => readKept()[uid] || '';
function keepEquip(uid, eq) { try { localStorage.setItem(KEPT_KEY, JSON.stringify({ ...readKept(), [uid]: eq })); } catch {} }
function extrasDirty() { const was = readSynced(), mine = readMineText(); return !!was && (was.eq !== wornCode() || (!!mine && was.mine !== mine)); }
// 資料庫回來的欄位順序會變：照 js/look-draft.js 的順序重排，比較才會準
const mineSlot = (s) => (s && s.k ? { l: s.l, e: s.e, k: s.k.t === 'team' ? { t: 'team', i: s.k.i, c: s.k.c } : s.k.t === 'tee' && s.k.n < 4 ? { t: 'tee', n: s.k.n } : { t: s.k.t === 'tee' ? 'orange' : s.k.t } } : null);
function takeExtras(saved, foreign) {   // 回傳 true＝這台的要存上去
  if (!('equip' in saved)) return false;
  const was = readSynced(), eq = wornCode(), mine = readMineText(), kept = keptEquip(ownerNow()); let up = false;
  if (was && was.eq !== eq) up = true;
  else if (saved.equip != null) { if (saved.equip !== eq) saveEquip(decodeEquip(saved.equip) || {}); }
  else if (foreign) {   // 別的帳號戴的：不要帶進來。他可能還沒存進帳號過，先替他留著，換回他時還給他
    if (eq) { keepEquip(foreign, eq); saveEquip({}); }
    if (kept) { saveEquip(decodeEquip(kept) || {}); up = true; }
  }
  else if (eq) up = true;
  if (mine && was && was.mine !== mine) up = true;
  else if (Array.isArray(saved.mine)) localStorage.setItem(MINE_KEY, JSON.stringify({ owner: ownerNow(), list: saved.mine.map(mineSlot) }));
  else if (mine) up = true;
  if (!up) markSynced(wornCode(), readMineText());
  return up;
}

// 球隊球衣（T3）：登入時、球隊主頁關掉時，照帳號裡的球隊和「穿第幾件」更新這台電腦；不在球隊或那件被刪了就換回基本球衣
export async function syncTeamWear(svc = service) {
  if (!svc) return;
  try {
    const t = await svc.team('mine');
    const list = (t && t.jerseys) || [], w = t ? await svc.team('myWear').catch(() => -1) : -1;
    if (w >= 0 && list[w]) { const cur = readTeamWear(); if (!cur || cur.idx !== w || cur.code !== list[w]) wearTeamJersey(w, list[w]); }
    else if (readTeamWear()) wearTeamJersey(-1);
  } catch (e) { console.warn('[球隊球衣] 同步失敗', e && e.message); }
}
addEventListener('vb-team-change', () => { syncTeamWear().catch(() => {}); });

let watching = false;
function watchNickname() {   // 名字只能從「改名字」改（renameScreen） → 這台電腦的名字跟帳號不一樣就換回帳號的
  if (watching) return; watching = true;
  addEventListener('vb-settings-change', () => {
    const name = window.VBSettings && window.VBSettings.values.nickname;
    if (syncing || !profile?.nickname || name === profile.nickname) return;
    cacheNickname(profile.nickname);
  });
}

export async function signOut() {
  if (!service) return;
  await service.signOut(); store.del(OWNER_KEY); location.href = location.pathname;
}

// 目前登入的帳號、切換帳號（登出後馬上開 Google 選擇帳戶）
export async function accountInfo() {
  if (!accountEnabled()) return null;
  try { service = service || await getAccountService(); return service ? await service.whoami() : null; } catch { return null; }
}
export async function switchAccount() {
  service = service || await getAccountService(); if (!service) return;
  try { await service.signOut(); } catch { /* 已經登出也沒關係 */ }
  for (const k of [OWNER_KEY, 'vb.account.sid', 'vb.progress']) store.del(k);
  await service.signIn(location.href.replace(/#.*$/, ''));
}
// WEB-008 刪除帳號：資料庫刪掉後，本機的帳號標記、登入裝置代碼、暱稱和外觀也清掉，回首頁
export async function deleteAccount() {
  if (!service) service = await getAccountService();
  if (!service) return;
  await service.deleteAccount();
  for (const k of [OWNER_KEY, 'vb.account.sid', 'vb.mp.name', 'vb.settings.look', SEX_LOOKS_KEY]) store.del(k);
  try { const s = JSON.parse(store.get('vb.settings')); if (s && typeof s === 'object') { s.nickname = ''; store.set('vb.settings', JSON.stringify(s)); } } catch {}   // 按鍵、音量等設定保留
  location.href = location.pathname.replace(/[^/]*$/, '') + 'index.html?deleted=1';
}

// 從 Google 登入回來（網址帶 ?code=）：intro 自動接著走，不用再按一次開始
export const returningFromLogin = () => /[?&](code|error)=/.test(location.search);
