import { encodeLook, decodeLook, randomLook, decodeEquip, encodeEquip } from './avatar-toy.js';
import { decodeJersey, CUTS, CUT_TOP } from './jersey.js';
import { encodeReal, decodeReal, randomReal } from './real-look.js';
import { ownsCupTee } from './shop-own.js';

export const LOOK_KEY = 'vb.settings.look';
export const normalizeLook = code => encodeLook(decodeLook(code));
export function readLook() {
  try { return localStorage.getItem(LOOK_KEY); } catch { return null; }
}
export function saveLook(look) {
  const { eq, ...base } = look || {}, code = encodeLook(base);   // 外觀本身（帳號裡存的）不含裝備；裝備另外存
  localStorage.setItem(LOOK_KEY, code);
  keepSexLook(code);
  try { dispatchEvent(new Event('vb-look-change')); } catch {}   // 大廳角色卡重畫
  return code;
}
// 男生、女生各存一套外觀（2026-11-30 使用者：換性別不能把原本的樣子改掉）：{ m: 代碼, f: 代碼 }，現在用的那套也在裡面（saveLook 會一起更新）
export const SEX_LOOKS_KEY = 'vb.settings.looks';
export function readSexLooks() {   // → [男生代碼或 null, 女生代碼或 null]
  let v = null; try { v = JSON.parse(localStorage.getItem(SEX_LOOKS_KEY) || 'null'); } catch {}
  const out = ['m', 'f'].map((k, sex) => { const R = v && decodeReal(v[k]); return R && R.sex === sex ? encodeReal(R) : null; });
  const now = decodeReal(readLook()); if (now) out[now.sex] = encodeReal(now);
  return out;
}
export function keepSexLook(code) {
  const R = decodeReal(code); if (!R) return;
  try { const v = JSON.parse(localStorage.getItem(SEX_LOOKS_KEY) || 'null') || {}; v[R.sex ? 'f' : 'm'] = encodeReal(R); localStorage.setItem(SEX_LOOKS_KEY, JSON.stringify(v)); } catch {}
}
// 2026-11-24 起換新角色：存的外觀不是新代碼（r1，舊的公仔是 t2）就要重新建角色
export const needsCreator = () => !/^(r1[0-9a-z]{9}|r2[0-9a-z]{12})\d{2}$/.test(readLook() || '');
// 裝備（帽子、眼鏡、項鍊、護腕）：先存在這台電腦；護膝還是外觀的一部分
export const EQUIP_KEY = 'vb.settings.equip';
// 12-16 頭上只能戴一樣（使用者「耳機跟頭帶應該是二選一」）：帽子、頭帶、耳機；舊存檔同時戴好幾樣時照這個順序留一樣（不改存檔，換裝時才寫回）
export const HEAD_ONE = ['phones', 'hat', 'band', 'deco'];   // deco＝頭飾（12-25）
export function headOne(eq) { let got = false; for (const k of HEAD_ONE) if (eq[k] | 0) { if (got) eq[k] = 0; got = true; } return eq; }
// 12-16 配件搭配規則（使用者「帶袖套就不能帶下面手腕跟手肘了」「全部的配件都是」）：
//   頭上（耳機、帽子、頭帶）只能一樣；袖套跟護肘、護腕不能一起（戴哪個就拿掉另一邊）；長袖球衣（top 2）蓋住手臂，袖套、護肘、護腕都不戴
//   手指膠帶、眼鏡、項鍊、護膝、護踝、球鞋跟什麼都能一起戴
export const EQ_CLASH = { phones: ['hat', 'band', 'deco'], hat: ['phones', 'band', 'deco'], band: ['phones', 'hat', 'deco'], deco: ['phones', 'hat', 'band'], sleeve: ['elbow', 'wrist'], elbow: ['sleeve'], wrist: ['sleeve'] };
export const LONG_ARM_OFF = ['sleeve', 'elbow', 'wrist'];
export function wearEquip(eq, k, i) { eq[k] = i; if (i > 0) for (const s of EQ_CLASH[k] || []) eq[s] = 0; return eq; }   // 換上一樣：衝突的自動拿掉
export function fitEquip(eq, L) {   // 舊存檔有衝突時：頭上照 耳機＞帽子＞頭帶 留一樣、袖套跟護肘護腕留袖套；穿長袖時手臂三樣不算
  headOne(eq); if ((eq.sleeve | 0) && ((eq.elbow | 0) || (eq.wrist | 0))) eq.elbow = eq.wrist = 0;
  if (L && L.top === 2) for (const s of LONG_ARM_OFF) eq[s] = 0;
  return eq;
}
export function readEquip() { try { return fitEquip(decodeEquip(localStorage.getItem(EQUIP_KEY) || '') || {}); } catch { return {}; } }
export function saveEquip(eq) {
  try { const c = encodeEquip(eq); if (c) localStorage.setItem(EQUIP_KEY, c); else localStorage.removeItem(EQUIP_KEY); } catch {}
  syncPhonesMusic(eq);
  try { dispatchEvent(new Event('vb-look-change')); } catch {}
}
// 12-07 耳機顏色決定練習、比賽 DJ 播哪首（大廳主題曲不換；src/gym/game/11-z-ambience.js 讀 vb.phones：1～6，沒戴就沒有）
export function syncPhonesMusic(eq = readEquip()) {
  const n = (eq && eq.phones) | 0;
  try { const old = localStorage.getItem('vb.phones') || ''; if (n > 0) localStorage.setItem('vb.phones', String(n)); else localStorage.removeItem('vb.phones'); if (old !== (n > 0 ? String(n) : '')) dispatchEvent(new Event('vb-phones-change')); } catch {}
}
// WEB-010 球隊球衣：穿上時存在這台電腦（{ name, body, trim, num }），比賽以外的時間穿（比賽照兩隊隊服）
export const TEAM_JERSEY_KEY = 'vb.teamJersey';
export function readTeamJersey() { try { const j = JSON.parse(localStorage.getItem(TEAM_JERSEY_KEY) || 'null'); return j && /^#[0-9a-fA-F]{6}$/.test(j.body || '') ? j : null; } catch { return null; } }
export function saveTeamJersey(j, takeOffMine = true) { try { if (j) localStorage.setItem(TEAM_JERSEY_KEY, JSON.stringify({ name: j.name, body: j.body, trim: j.trim, num: j.num })); else localStorage.removeItem(TEAM_JERSEY_KEY); } catch {}
  if (j && takeOffMine) { try { const v = JSON.parse(localStorage.getItem(MY_JERSEYS_KEY) || 'null'); if (v && v.wear >= 0) { v.wear = -1; localStorage.setItem(MY_JERSEYS_KEY, JSON.stringify(v)); dispatchEvent(new Event('vb-jersey-change')); } } catch {} } try { dispatchEvent(new Event('vb-look-change')); } catch {} }
// 個人球衣（J2）：最多存 3 件（代碼見 js/jersey.js），wear＝穿第幾件（-1＝沒穿自己的）。存在這台電腦，J3 再存進帳號。
// 跟球隊球衣二選一：穿自己的就脫掉球隊球衣，反過來也一樣。比賽中一律照兩隊隊服。
export const MY_JERSEYS_KEY = 'vb.myJerseys', MY_JERSEY_MAX = 3;
export function readMyJerseys() {
  try {
    const v = JSON.parse(localStorage.getItem(MY_JERSEYS_KEY) || 'null') || {};
    const list = (Array.isArray(v.list) ? v.list : []).slice(0, MY_JERSEY_MAX).map((c) => (decodeJersey(c) ? c : null));
    while (list.length < MY_JERSEY_MAX) list.push(null);
    const wear = Number.isInteger(v.wear) && list[v.wear] ? v.wear : -1;
    return { list, wear };
  } catch { return { list: Array(MY_JERSEY_MAX).fill(null), wear: -1 }; }
}
// fromAccount＝從帳號讀回來的（不用再傳上去）；其他改動會發 vb-jersey-change，帳號同步（account-flow.js）聽到就存進帳號
export function saveMyJerseys(v, fromAccount = false) {
  try { localStorage.setItem(MY_JERSEYS_KEY, JSON.stringify({ list: v.list.slice(0, MY_JERSEY_MAX), wear: v.wear })); } catch {}
  try { dispatchEvent(new Event('vb-look-change')); if (!fromAccount) dispatchEvent(new Event('vb-jersey-change')); } catch {}
}
// 存第 i 件（wear＝true 就順便穿上）
export function saveMyJersey(i, code, wear = true) {
  const d = decodeJersey(code);
  if (!d || !(i >= 0 && i < MY_JERSEY_MAX)) return false;
  const v = readMyJerseys(); v.list[i] = code; if (wear) { v.wear = i; saveTeamJersey(null, false); setLookTop(CUT_TOP[d.cut]); }
  saveMyJerseys(v); return true;
}
export function wearMyJersey(i) {   // i＝-1 脫掉自己的
  const v = readMyJerseys(); v.wear = i >= 0 && v.list[i] ? i : -1;
  if (v.wear >= 0) { saveTeamJersey(null, false); setLookTop(CUT_TOP[decodeJersey(v.list[v.wear]).cut]); }
  saveMyJerseys(v);
}
// 基本球衣（短袖、長袖、短版、無袖）：脫掉球隊球衣和自己的，角色換成這種袖子。12-24 多了藍白的（八套造型用到）
//   顏色只管大廳、組隊、裝備畫面看到的；比賽一律照隊伍（隊友才分得出來），所以 readWornJersey 不含基本球衣，大廳用 lobbyKit
export const BASIC_JERSEYS = ['orange', 'blue'].flatMap((kit) => CUTS.map((name, i) => ({ name: `${kit === 'blue' ? '藍白球衣' : '基本球衣'}・${name}`, top: CUT_TOP[i], kit })));
export const BASIC_KIT_KEY = 'vb.basicKit';
export function readBasicKit() { try { return localStorage.getItem(BASIC_KIT_KEY) === 'blue' ? 'blue' : 'orange'; } catch { return 'orange'; } }
export const lobbyKit = () => readWornJersey() || readBasicKit();
export function wearBasicJersey(i) {
  saveTeamJersey(null, false); takeOffTee(); setLookTop(BASIC_JERSEYS[i].top);
  try { localStorage.removeItem(TEAM_WEAR_KEY); if (BASIC_JERSEYS[i].kit === 'blue') localStorage.setItem(BASIC_KIT_KEY, 'blue'); else localStorage.removeItem(BASIC_KIT_KEY); } catch {}
  try { dispatchEvent(new Event('vb-look-change')); } catch {}
}
// 袖型存在外觀裡（比賽穿隊服時也用這種袖子；外觀會同步到帳號）
function setLookTop(top) { const L = decodeLook(readLook()); if (L.top !== top) { L.top = top; saveLook(L); } }
// 球隊球衣（T3）：穿球隊的第幾件，存在這台電腦 { idx, code }（帳號裡也有，登入時 account-flow 會同步）
// 個人設計的「我的球衣」已經拿掉（使用者決定球衣只有球隊能設計），資料保留但不再穿
export const TEAM_WEAR_KEY = 'vb.teamWear';
export function readTeamWear() { try { const v = JSON.parse(localStorage.getItem(TEAM_WEAR_KEY) || 'null'); return v && Number.isInteger(v.idx) && decodeJersey(v.code) ? v : null; } catch { return null; } }
export function wearTeamJersey(idx, code) {   // idx＝-1 或 code 空＝脫掉（穿基本球衣）
  const d = idx >= 0 && decodeJersey(code);
  try { if (d) localStorage.setItem(TEAM_WEAR_KEY, JSON.stringify({ idx, code })); else localStorage.removeItem(TEAM_WEAR_KEY); } catch {}
  if (d) takeOffTee();
  if (d) setLookTop(CUT_TOP[d.cut]);
  try { dispatchEvent(new Event('vb-look-change')); } catch {}
}
// 比賽以外穿什麼：球隊球衣 { design: 代碼 } ＞ null（基本球衣，照預設隊服顏色）
export function readWornJersey() {
  const w = readTeamWear();
  if (w) return { design: w.code };
  const t = readTee();
  return t >= 0 ? { tee: t } : null;
}
// 12-11 送給別人看的球衣（大廳隊友）：個人／球隊球衣送代碼字串、限量 T 恤送 { tee }、藍白基本球衣送 'blue'（舊網頁看不懂就畫橘色）、沒穿送 0
export function wornForNet() { const w = readWornJersey(); return w ? (w.design || w) : readBasicKit() === 'blue' ? 'blue' : 0; }
// 別人送來的球衣：照對方穿的畫（不管自己有沒有那件），格式不對才當沒穿
export function wornFromNet(j) {
  if (j === 'blue') return j;
  if (typeof j === 'string') return decodeJersey(j) ? { design: j } : null;
  return j && typeof j === 'object' && Number.isInteger(j.tee) && j.tee >= 0 && j.tee <= TEE_CUP ? { tee: j.tee } : null;
}
// 12-07 七天任務第 7 天的限量黑 T（0～3＝一接懸命、神隼狂舉、禁止通行、一鎚定音）：存在這台電腦，跟球隊球衣二選一，比賽中照兩隊隊服
export const TEE_KEY = 'vb.limitedTee';
export const TEE_CUP = 4;   // 盃賽獎品「2027」白球衣（js/jersey-2027.js），前 4 名才有
export function readTee() { try { const n = +(localStorage.getItem(TEE_KEY) ?? -1), o = readOwnTee(); return n === TEE_CUP ? (ownsCupTee() ? n : -1) : Number.isInteger(n) && n >= 0 && n < 4 && (o < 0 || o === n) ? n : -1; } catch { return -1; } }
// 12-11 四款只能選一款（supabase/044 記在帳號）：這裡記這台電腦知道的那一款，-1＝還沒選／還不知道
export const OWN_TEE_KEY = 'vb.limitedTee.own';
export function readOwnTee() { try { const n = +(localStorage.getItem(OWN_TEE_KEY) ?? -1); return Number.isInteger(n) && n >= 0 && n < 4 ? n : -1; } catch { return -1; } }
export function setOwnTee(n) { try { if (n >= 0) localStorage.setItem(OWN_TEE_KEY, String(n)); else localStorage.removeItem(OWN_TEE_KEY); } catch {} }
function takeOffTee() { try { localStorage.removeItem(TEE_KEY); } catch {} }
export function wearTee(n) {
  try { localStorage.removeItem(TEAM_WEAR_KEY); localStorage.setItem(TEE_KEY, String(n)); } catch {}
  saveTeamJersey(null, false);
  try { dispatchEvent(new Event('vb-look-change')); } catch {}
}
// 自己的外觀＋裝備（連線送給別人、遊戲裡的角色用這個）
export const myLookCode = () => { const L = decodeLook(readLook()); return encodeLook({ ...L, eq: fitEquip(readEquip(), L) }); };
export const teamKit = team => team === 1 ? 'blue' : 'orange';
export function aiLook(id) {
  let seed = 0;
  for (const char of String(id)) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  return encodeReal(randomReal(seed));   // 電腦球員也是新角色
}
// 練習模式的教練、攻擊手、攔網的人：第 k 個永遠是同一個人；臉型或髮型跟玩家（mine）、前面的人一樣就跳過
export function practiceLook(k, mine) {
  const seen = [decodeLook(mine).real].filter(Boolean); let code, i = 0;   // 臉型、髮型存在 .real（外層的 hair 是舊公仔的）
  for (let n = 1; n <= 60; n++) {
    code = aiLook('coach' + n); const L = decodeLook(code).real;
    if (seen.some(q => q.sex === L.sex && (q.face === L.face || q.hair === L.hair))) continue;
    if (i++ === k) return code;
    seen.push(L);
  }
  return code;
}
