// 12-17 邀請好友送「我的我的」噴漆（使用者 12-16：「邀請好友來玩並且好友解完新手教學」）
//   連結＝index.html?ref=代碼（代碼＝帳號 id 去掉「-」的前 12 碼，跟 supabase/055_invite_spray.sql 同一條規則）
//   新玩家點連結 → 這台裝置記下代碼（vb.ref）→ 登入後告訴資料庫是誰邀的（只算新帳號）→ 玩完新手教學（vb.tutorial.graduated）→ 邀請人拿到噴漆
//   防刷（使用者選「照建議」）：這台裝置登入過邀請人的帳號就不算（vb.accts）；資料庫也比對邀請人開過邀請信的裝置；自己邀自己不算；邀到 1 位就送
//   平常不連網：只有手上有邀請代碼、或等著回報「玩完教學」時才呼叫資料庫
export const INVITE_SPRAY = 'mybad';
const REF_KEY = 'vb.ref', DEV_KEY = 'vb.dev', ACCTS_KEY = 'vb.accts', OK_KEY = 'vb.ref.ok.', REF_DAYS = 7;
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存不下就算了 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
export const codeOf = (uid) => String(uid || '').replace(/-/g, '').slice(0, 12).toLowerCase();

// 這台裝置的代號（隨機，存在這台裝置）
export function deviceId() {
  let d = ls.get(DEV_KEY);
  if (!d || !/^[a-z0-9]{8,40}$/.test(d)) { d = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => (b % 36).toString(36)).join(''); ls.set(DEV_KEY, d); }
  return d;
}

// 點連結進來：記下邀請代碼、網址上的 ?ref 拿掉；已經記著別人的就不換（算第一個邀你的人）
export function catchRef() {
  try {
    const u = new URL(location.href), c = (u.searchParams.get('ref') || '').toLowerCase();
    if (!u.searchParams.has('ref')) return;
    u.searchParams.delete('ref'); history.replaceState(history.state, '', u.href);
    if (!/^[0-9a-f]{12}$/.test(c)) return;
    const old = readRef();
    if (!old) ls.set(REF_KEY, JSON.stringify({ code: c, at: Date.now() }));
  } catch { /* ignore */ }
}
function readRef() {
  try { const r = JSON.parse(ls.get(REF_KEY) || 'null'); return r && /^[0-9a-f]{12}$/.test(r.code) && Date.now() - r.at < REF_DAYS * 864e5 ? r : null; } catch { return null; }
}
const accts = () => { try { const v = JSON.parse(ls.get(ACCTS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

async function account() {
  const { authMode, getAccountService } = await import('./auth.js');
  if (authMode() !== 'account') return null;
  const s = await getAccountService(), uid = await s.signedIn();
  return uid && s.invite ? { s, uid } : null;
}
// 自己的邀請代碼（沒登入＝''）：組隊連結也帶上
export async function myCode() { try { const a = await account(); return a ? codeOf(a.uid) : ''; } catch { return ''; } }
export async function inviteUrl() { const c = await myCode(); if (!c) return ''; const u = new URL('index.html', location.href); u.searchParams.set('ref', c); return u.href; }

// 進大廳跑一次：記邀請人、玩完教學就回報
export async function syncInvite() {
  let a; try { a = await account(); } catch { return; }
  if (!a) { ls.get(REF_KEY) && !readRef() && ls.del(REF_KEY); return; }   // 還沒登入：代碼留著，等登入
  const me = codeOf(a.uid), seen = accts(), ref = readRef();
  if (ls.get(REF_KEY)) {
    ls.del(REF_KEY);   // 只試一次（舊帳號、自己的連結都直接丟掉）
    if (ref && ref.code !== me && !seen.includes(ref.code)) {
      try { const r = await a.s.invite('set', { code: ref.code, device: deviceId() }); if (r?.ok) ls.set(OK_KEY + a.uid, '1'); }
      catch (e) { if (!e.notReady) ls.set(REF_KEY, JSON.stringify(ref)); }   // 網路壞了：下次進大廳再試；資料庫還沒開通就算了
    }
  }
  if (!seen.includes(me)) ls.set(ACCTS_KEY, JSON.stringify([...seen, me].slice(-20)));
  if (ls.get(OK_KEY + a.uid) === '1' && ls.get('vb.tutorial.graduated') === '1') {
    try { await a.s.invite('finish'); ls.del(OK_KEY + a.uid); } catch { /* 下次再試 */ }
  }
}

// 邀請信要顯示的：{ url, joined, done, got, friends:[{name, done}], by }；沒登入＝null（friends、by＝supabase/056，沒貼之前是空的）
export async function inviteInfo() {
  const a = await account(); if (!a) return null;
  const r = await a.s.invite('mine', deviceId());
  if (r?.got) import('./spray.js').then((m) => m.addOwnedSpray(INVITE_SPRAY)).catch(() => {});
  const u = new URL('index.html', location.href); u.searchParams.set('ref', r?.code || codeOf(a.uid));
  return { url: u.href, joined: +r?.joined || 0, done: +r?.done || 0, got: !!r?.got, friends: Array.isArray(r?.friends) ? r.friends : [], by: typeof r?.by === 'string' ? r.by : null };
}
