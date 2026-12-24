// 八套搭好的造型（12-24 使用者看過照片選「都可以」）：按一下整套換好（臉、頭髮、球衣、配件、球鞋），再自己改細節。
// 只用現在就有、一開始就能選的東西；背號、慣用手、另一個性別那套不動。換之前的樣子會留著，可以換回來。
import { decodeLook, encodeEquip, decodeEquip, lookFromReal } from './avatar-toy.js';
import { normReal, encodeReal, REAL_DEFAULTS } from './real-look.js';
import { LOOK_KEY, SEX_LOOKS_KEY, EQUIP_KEY, TEAM_JERSEY_KEY, TEAM_WEAR_KEY, TEE_KEY, BASIC_KIT_KEY, BASIC_JERSEYS, readLook, readSexLooks, saveLook, readEquip, saveEquip, readWornJersey, readBasicKit, readTeamWear, wearBasicJersey, fitEquip } from './appearance.js';

const M = (name, id, kit, look, eq) => ({ name, id, kit, eq, look: { ...REAL_DEFAULTS[0], ...look, sex: 0, top: 1 } }), F = (name, id, kit, look, eq) => ({ name, id, kit, eq, look: { ...REAL_DEFAULTS[1], ...look, sex: 1, top: 1 } });
// mark：1 痣 2 腮紅 3 眼影 4 OK 繃 5 鼻貼 6 臉彩。小圖是拍好的全身照（assets/img/look-sets/編號-full.webp），改了造型要重拍
export const LOOK_SETS = [
  M('清爽', 'm1', 'orange', { skin: 1, hair: 15, hairColor: 2, eye: 3, face: 2, brow: 3, sock: 2, mark: 1 }, { tape: 1, shoe: 10 }),
  M('街頭', 'm2', 'blue', { skin: 2, hair: 16, hairColor: 0, eye: 16, face: 5, brow: 10, sock: 3, sockColor: 1, knee: 0, mark: 4 }, { neck: 1, wrist: 2, shoe: 6 }),
  M('熱血', 'm3', 'orange', { skin: 3, hair: 18, hairColor: 7, eye: 2, face: 6, brow: 11, sock: 2, mark: 6 }, { elbow: 1, tape: 1, shoe: 8 }),
  M('冷靜', 'm4', 'blue', { skin: 0, hair: 22, hairColor: 6, eyeColor: 4, eye: 14, face: 9, brow: 2, sock: 3 }, { glasses: 2, sleeve: 4, shoe: 7 }),
  F('清新', 'f1', 'orange', { skin: 1, hair: 24, hairColor: 2, eye: 7, face: 3, brow: 9, sock: 1 }, { wrist: 1, shoe: 2 }),
  F('甜美', 'f2', 'blue', { skin: 0, hair: 29, hairColor: 3, eye: 8, face: 4, brow: 5, sock: 3, mark: 2 }, { shoe: 5 }),
  F('帥氣', 'f3', 'orange', { skin: 1, hair: 25, hairColor: 0, eyeColor: 5, eye: 12, face: 2, brow: 10, sock: 2, sockColor: 1, mark: 3 }, { sleeve: 2, shoe: 6 }),
  F('活力', 'f4', 'blue', { skin: 3, hair: 26, hairColor: 4, eye: 15, face: 1, brow: 4, sock: 2, mark: 5 }, { tape: 1, wrist: 1, shoe: 9 }),
];
export const setImg = (s) => `assets/img/look-sets/${s.id}-full.webp`;
const realOfNow = () => normReal(decodeLook(readLook()).real);
const same = (L, s) => encodeReal({ ...L, num: 0, hand: 0 }) === encodeReal({ ...s.look, num: 0, hand: 0 });
const onlyFree = (eq, owned) => { const o = { ...eq }; if (!owned.phones) o.phones = 0; return o; };   // 還沒解鎖的不會因為套用造型就拿到（以後造型裡放了耳機也一樣）
// 現在身上是哪一套（-1＝都不是，自己搭的）
export function setNow() {
  const L = realOfNow(), eq = encodeEquip(readEquip()), kit = readWornJersey() ? '' : readBasicKit();
  return LOOK_SETS.findIndex((s) => s.kit === kit && encodeEquip(s.eq) === eq && same(L, s));
}

// ---------- 換之前的樣子（最多留 4 個，新的在前面；只給同一個帳號看） ----------
const PAST_KEY = 'vb.look.past', PAST_MAX = 4, KEYS = [LOOK_KEY, SEX_LOOKS_KEY, EQUIP_KEY, TEAM_JERSEY_KEY, TEAM_WEAR_KEY, TEE_KEY, BASIC_KIT_KEY];
const owner = () => { try { return localStorage.getItem('vb.account.owner') || ''; } catch { return ''; } };
export function pastLooks() {
  try { const v = JSON.parse(localStorage.getItem(PAST_KEY) || 'null'); return v && v.owner === owner() && Array.isArray(v.list) ? v.list.filter((p) => p && p[LOOK_KEY] && decodeLook(p[LOOK_KEY]).real).slice(0, PAST_MAX) : []; } catch { return []; }
}
const snap = () => { const o = {}; for (const k of KEYS) { const v = localStorage.getItem(k); if (v != null) o[k] = v; } return o; };
// 比對只看身上的樣子（另一個性別那套不算），一樣的不重複留
const faceKey = (p) => KEYS.filter((k) => k !== SEX_LOOKS_KEY).map((k) => p[k] || '').join('|');
export const pastNow = () => { const k = faceKey(snap()); return pastLooks().findIndex((p) => faceKey(p) === k); };   // 身上就是哪一個「之前的」
function keepPast(other = -1) {   // other：要換成另一個性別（0 男、1 女）→ 那個性別自己捏過的也留一份，不會被蓋掉
  try {
    if (other >= 0) { const code = readSexLooks()[other], L = code && decodeLook(code).real; if (L && !LOOK_SETS.some((s) => same(L, s)) && !pastLooks().some((p) => p[LOOK_KEY] === code)) addPast({ ...snap(), [LOOK_KEY]: code }); }
    if (setNow() < 0) addPast(snap());   // 身上就是搭好的那套、沒有自己改過 → 不用留
  } catch {}
}
function addPast(now) {
  if (!now[LOOK_KEY]) return;
  const list = [now, ...pastLooks().filter((p) => faceKey(p) !== faceKey(now))];
  if (list.length > PAST_MAX) list.splice(PAST_MAX - 2, list.length - PAST_MAX);   // 滿了丟中間的：最早那兩個（玩家原本自己捏的）一直留著
  localStorage.setItem(PAST_KEY, JSON.stringify({ owner: owner(), list }));
}
// owned：{ phones } 這個人解鎖了什麼
export function wearSet(i, owned = {}) {
  const s = LOOK_SETS[i]; if (!s) return false;
  const now = realOfNow(); keepPast(s.look.sex === now.sex ? -1 : s.look.sex);
  const L = normReal({ ...s.look, num: now.num, hand: now.hand });
  saveLook(lookFromReal(L)); saveEquip(fitEquip(onlyFree(s.eq, owned), L));
  wearBasicJersey(BASIC_JERSEYS.findIndex((b) => b.kit === s.kit && b.top === L.top));
  return true;
}
// 換回以前的樣子：衣服、配件、外觀都照那時候的；球隊球衣要不要還能穿，開面板時會再跟帳號對一次
export function wearPast(i, owned = {}) {
  const p = pastLooks()[i]; if (!p) return false;
  keepPast();
  try { for (const k of KEYS) { if (k === SEX_LOOKS_KEY) continue; if (p[k] != null) localStorage.setItem(k, p[k]); else localStorage.removeItem(k); } } catch { return false; }
  saveLook(decodeLook(p[LOOK_KEY])); saveEquip(onlyFree(readEquip(), owned));
  return true;
}
// 小圖要拍的東西：外觀＋穿的球衣
export function pastShot(p) {
  const L = decodeLook(p[LOOK_KEY]); let kit = p[BASIC_KIT_KEY] === 'blue' ? 'blue' : 'orange';
  try { const w = JSON.parse(p[TEAM_WEAR_KEY] || 'null'); if (w && w.code) kit = { design: w.code }; else if (p[TEE_KEY] != null) kit = { tee: +p[TEE_KEY] }; } catch {}
  return { at: 'set', look: encodeReal(L.real), eq: encodeEquip(fitEquip(decodeEquip(p[EQUIP_KEY] || '') || {}, L)), kit };
}
export const teamIdxNow = () => { const w = readTeamWear(); return w ? w.idx : -1; };
