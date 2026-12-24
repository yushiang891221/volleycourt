// 造型間的草稿：畫面上換什麼都先改這裡，按「儲存」才寫進去（復原、沒儲存就離開先問，都靠它）。這個檔不碰畫面，檢查可以直接跑。
//   草稿 = { L 現在的外觀, O 另一個性別那套（沒捏過＝null）, eq 配件, kit 球衣, ball 排球, wheel 炫技輪盤 }
//   kit：{ t:'orange' | 'blue' } 基本球衣、{ t:'team', i, c } 球隊第幾件＋代碼、{ t:'tee', n } 限量 T 恤
import { decodeLook, encodeEquip, decodeEquip, lookFromReal, EQUIP } from './avatar-toy.js';
import { normReal, encodeReal, decodeReal, randomReal, REAL_DEFAULTS, REAL_OPTIONS } from './real-look.js';
import { decodeJersey, CUT_TOP } from './jersey.js';
import { readLook, saveLook, readSexLooks, keepSexLook, readEquip, saveEquip, readTeamWear, wearTeamJersey, readTee, wearTee, readBasicKit, wearBasicJersey, BASIC_JERSEYS, HEAD_ONE, LONG_ARM_OFF, EQ_CLASH, wearEquip, fitEquip } from './appearance.js';
import { canWear } from './shop-own.js';
import { LOOK_SETS, pastLooks, pastShot } from './look-sets.js';

const cleanEq = (eq, L) => { const e = fitEquip({ ...(eq || {}) }, L), o = {}; for (const k of Object.keys(EQUIP)) if (e[k] | 0) o[k] = e[k] | 0; return o; };
export const copy = (D) => JSON.parse(JSON.stringify(D));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function readDraft(ball = 'classic', wheel = []) {
  const L = normReal(decodeLook(readLook()).real), O = decodeReal(readSexLooks()[1 - L.sex]), w = readTeamWear(), n = readTee();
  return share({ L, O: O || null, eq: cleanEq(readEquip(), L), kit: w ? { t: 'team', i: w.idx, c: w.code } : n >= 0 ? { t: 'tee', n } : { t: readBasicKit() }, ball, wheel: Array.from({ length: 8 }, (_, i) => wheel[i] || null) });
}
export const kitArg = (kit) => (kit.t === 'team' ? { design: kit.c } : kit.t === 'tee' ? { tee: kit.n } : kit.t);   // 畫人物用的球衣
export const lookOf = (D) => lookFromReal(D.L, D.eq);
export const armOff = (D) => D.L.top === 2;   // 長袖蓋住手臂：袖套、護肘、護腕不能戴

// ---------- 改草稿 ----------
const share = (D) => { if (D.O) D.O = normReal({ ...D.O, hand: D.L.hand, num: D.L.num, top: D.L.top }); return D; };   // 背號、袖型、慣用手男女兩套共用
export function setSex(D, sex) { if (sex === D.L.sex) return; const was = D.L; D.L = normReal({ ...(D.O || REAL_DEFAULTS[sex]), sex, hand: was.hand, num: was.num, top: was.top }); D.O = was; share(D); }
export function setPart(D, k, v) { D.L = normReal({ ...D.L, [k]: v }); share(D); }
export function setEq(D, k, v) { if (k === 'top') for (const s of HEAD_ONE) delete D.eq[s]; else D.eq = cleanEq(wearEquip({ ...D.eq }, k, v), D.L); }
export function setKit(D, kit, top) { D.kit = kit; const t = kit.t === 'team' ? CUT_TOP[decodeJersey(kit.c).cut] : top; if (t != null) D.L = normReal({ ...D.L, top: t }); D.eq = cleanEq(D.eq, D.L); share(D); }
export function setWhole(D, i) { const s = LOOK_SETS[i]; if (!s) return; setSex(D, s.look.sex); D.L = normReal({ ...s.look, num: D.L.num, hand: D.L.hand }); D.kit = { t: s.kit }; D.eq = cleanEq(s.eq, D.L); share(D); }
export const setNowOf = (D) => LOOK_SETS.findIndex((s) => D.kit.t === s.kit && same(cleanEq(s.eq, s.look), D.eq) && encodeReal({ ...s.look, num: 0, hand: 0 }) === encodeReal({ ...D.L, num: 0, hand: 0 }));
export function random(D, seed = Math.floor(Math.random() * 1e9)) {   // 只換這個性別的樣子；背號、袖型、慣用手、衣服、配件不變
  const L = D.L; D.L = normReal({ ...randomReal(seed, L.sex), num: L.num, top: L.top, hand: L.hand, knee: L.knee, sock: L.sock, sockColor: L.sockColor, mark: seed % 100 < 35 ? 1 + (seed % (REAL_OPTIONS.mark.length - 1)) : 0 });
}
// 選了這個會拿掉身上哪幾樣（卡片上先寫出來，不要按了才發現）
export function takesOff(D, k, v) {
  if (k === 'kit') return v === 2 ? LONG_ARM_OFF.filter((s) => D.eq[s]) : [];
  return v > 0 ? (EQ_CLASH[k] || []).filter((s) => D.eq[s]) : [];
}

// ---------- 存 ----------
export function writeDraft(D) {
  saveLook(lookFromReal(D.L)); if (D.O) keepSexLook(encodeReal(D.O));
  if (D.kit.t === 'team') wearTeamJersey(D.kit.i, D.kit.c);
  else if (D.kit.t === 'tee') wearTee(D.kit.n);
  else wearBasicJersey(BASIC_JERSEYS.findIndex((b) => b.kit === D.kit.t && b.top === D.L.top));
  saveEquip(D.eq);
}

// ---------- 我的造型（3 格）：外觀＋配件＋球衣。跟著帳號走，別人登入這台電腦看不到 ----------
export const MINE_KEY = 'vb.look.mine', MINE_MAX = 3;
const owner = () => { try { return localStorage.getItem('vb.account.owner') || ''; } catch { return ''; } };
export const slotFrom = (D) => ({ l: encodeReal(D.L), e: encodeEquip(D.eq) || '', k: D.kit });
export function readMine() {
  try {
    const v = JSON.parse(localStorage.getItem(MINE_KEY) || 'null'); if (!v || v.owner !== owner() || !Array.isArray(v.list)) return null;
    return Array.from({ length: MINE_MAX }, (_, i) => { const s = v.list[i]; return s && decodeReal(s.l) && s.k && typeof s.k.t === 'string' ? s : null; });
  } catch { return null; }
}
export function saveMine(list, tell = true) { try { localStorage.setItem(MINE_KEY, JSON.stringify({ owner: owner(), list, ...(tell ? {} : { auto: 1 }) })); } catch {} if (tell) try { dispatchEvent(new Event('vb-look-change')); } catch {} }   // js/account-flow.js 聽到就存進帳號；auto＝第一次打開自動放的，只留在這台，不然會蓋掉別台存好的
// 第一次打開：把現在的樣子（和「整套」那版留下來的「之前的」）先放進格子，原本的樣子一定找得回來
export function firstMine(D) {
  const list = [], add = (s) => { if (list.length < MINE_MAX && !list.some((x) => same(x, s))) list.push(s); };
  if (setNowOf(D) < 0) add(slotFrom(D));
  for (const p of pastLooks()) { const s = pastShot(p), t = s.kit; add({ l: s.look, e: s.eq || '', k: typeof t === 'string' ? { t } : t.design ? { t: 'team', i: 0, c: t.design } : { t: 'tee', n: t.tee } }); }
  while (list.length < MINE_MAX) list.push(null);
  saveMine(list, false); return list;
}
// 套用一格。has：{ phones, tee, jerseys } 這個人現在有什麼；沒有的換成基本款，不會因為套用就拿到
export function wearSlot(D, s, has = {}) {
  const L = decodeReal(s.l); if (!L) return; setSex(D, L.sex); D.L = normReal({ ...L, num: D.L.num, hand: D.L.hand });
  const eq = decodeEquip(s.e) || {}; if (!has.phones) eq.phones = 0; for (const x in eq) if (!canWear(x, eq[x])) eq[x] = 0;   // 商店賣的沒買過＝沒戴
  let k = s.k; if (k.t === 'team') { const i = (has.jerseys || []).indexOf(k.c); k = i >= 0 ? { t: 'team', i, c: k.c } : { t: 'orange' }; } else if (k.t === 'tee' && has.tee !== k.n) k = { t: 'orange' };
  D.kit = { ...k }; D.eq = cleanEq(eq, D.L); share(D);
}
export const slotOn = (D, s) => !!s && same({ ...slotFrom({ ...D, L: { ...D.L, num: 0, hand: 0 } }), k: D.kit.t === 'team' ? D.kit.c : D.kit }, { l: encodeReal({ ...decodeReal(s.l), num: 0, hand: 0 }), e: s.e, k: s.k.t === 'team' ? s.k.c : s.k });
