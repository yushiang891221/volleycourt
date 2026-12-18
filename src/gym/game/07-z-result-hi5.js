// ---------------------------------------------------------------- 結算時全部的人圍圈一直擊掌（12-18）
// 使用者 12-18「不要讓他們可以動就是讓所有角色在擊掌」：結算面板開著（12-18 起半透明、可以「看球場」）時
//   1. 所有人都不能再走動（包括自己）
//   2. 每隊圍一圈（兩個人就面對面），一直拍到離開結算
// 只改每台自己的畫面：電腦（伺服器／主機算的）和別的真人照樣把位置送過來，這裡在畫之前把位置換成圍圈的位置、面向圈的中間；
//   判定、戰績、連線都不動，伺服器（台北）不用換。手掌碰在一起照 07-net.js 擊掌同一套（emoHi5Hands → js/avatar-real.js hi5OnHand）
const RH = { on: false, groups: [], t0: 0 };
const RH_WALK = 1.2, RH_PERIOD = 1.3;   // 先花 1.2 秒走到圈上，之後每 1.3 秒拍一次（手舉起來、拍、放下）
function rhWant() {
  if (!VM.on || VM.phase !== 'over' || RP.on || RP.hl) return false;
  const d = document.getElementById('mr-panel'); return !!d && !d.hidden;
}
function rhStart() {
  const now = performance.now(); RH.on = true; RH.t0 = now; RH.groups = [];
  for (const H of EMO.hi5.values()) if (H.stage !== 'off') emoHi5Off(H, now);
  EMO.hi5.clear();
  for (const t of [0, 1]) {
    const T = VM.team[t]; if (!Array.isArray(T)) continue;
    const ps = T.map((id) => [id, emoPos(id)]).filter((q) => q[1] && emoAvOf(q[0])), n = ps.length; if (n < 2) continue;
    // 圈的中間：大家現在的中間，拉回自己半場裡（不跨網、不出界）
    const C = new THREE.Vector3(); for (const [, p] of ps) C.add(p); C.divideScalar(n);
    const sd = vmSide(t); let [lx, lz] = vmL(C.x, C.z); lx = sd * clamp(lx * sd, 2, 6); lz = clamp(lz, -2.5, 2.5); const [cx, cz] = vmW(lx, lz); C.set(cx, 0, cz);
    // 平均分開站，轉到大家走最少的角度（跟 07-net.js emoHi5Go 一樣）
    const r = (n === 2 ? EMO.GAP : EMO.RING) / (2 * Math.sin(Math.PI / n));
    const an = ps.map(([id, p], i) => ({ id, t: emoD(p, C) < 1e-3 ? i : Math.atan2(p.z - C.z, p.x - C.x) })).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
    let sx = 0, sz = 0; an.forEach((o, i) => { const u = o.t - i * 2 * Math.PI / n; sx += Math.cos(u); sz += Math.sin(u); }); const base = Math.atan2(sz, sx);
    const to = new Map(); an.forEach((o, i) => { const u = base + i * 2 * Math.PI / n; to.set(o.id, { x: C.x + Math.cos(u) * r, z: C.z + Math.sin(u) * r }); });
    RH.groups.push({ team: t, ring: an.map((o) => o.id), C, to, tS: 0, lastS: 0 });
  }
  walk.paused = true; walk.keys.clear(); walk.target = null; vbManualSetCancel(); unlockMouse();
}
function rhStop() {
  RH.on = false;
  for (const G of RH.groups) for (const id of G.ring) { const a = VM.ai.get(id), av = emoAvOf(id); if (a) a.faceW = null; if (av) av._hi5 = av._hi5sh = null; }
  RH.groups = []; EMO.mine = null; walk.paused = walkPauseWant(); updateLockHint();
}
// 圍圈的位置：有就從現在的位置慢慢走過去（電腦 13-match-6v6.js vmRenderAi、別的真人 07-net.js netPeerPlayback 用）
function rhXZ(id, px, pz, dt) {
  if (!RH.on) return null;
  for (const G of RH.groups) { const q = G.to.get(id); if (q) { const k = 1 - Math.exp(-dt * 3); return [px + (q.x - px) * k, pz + (q.z - pz) * k, G.C]; } }
  return null;
}
// 每一格（05-walk.js，畫面那邊；伺服器不跑）
function rhStep(dt) {
  const want = rhWant();
  if (want && !RH.on) rhStart(); else if (!want && RH.on) rhStop();
  if (!RH.on) return;
  const now = performance.now();
  for (const H of EMO.hi5.values()) if (H.stage !== 'off') emoHi5Off(H, now);   // 別的擊掌（按 T、電腦自己跑來）先不要，免得兩邊搶手
  const me = rhXZ(vmMe(), walk.x, walk.z, dt);
  if (me) { walk.x = me[0]; walk.z = me[1]; walk.vel = [0, 0]; const C = me[2]; let d = Math.atan2(-(C.x - walk.x), -(C.z - walk.z)) - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); walk.yaw += d * Math.min(1, dt * 6); }
  const el = (now - RH.t0) / 1000 - RH_WALK, k = el < 0 ? 0 : Math.floor(el / RH_PERIOD + 0.5);
  for (const G of RH.groups) {
    for (const id of G.ring) { const a = VM.ai.get(id); if (a) a.faceW = { x: G.C.x, z: G.C.z }; }
    G.tS = RH.t0 + (RH_WALK + k * RH_PERIOD) * 1000;
    emoHi5Hands(G, now);
    if (now >= G.tS && G.lastS !== G.tS) {   // 拍到的那一下：手掌那邊閃一下、啪一聲
      G.lastS = G.tS; for (const p of G.pts || []) vbBurst(p, '#F2B705', 8, 2);
      sfx('block', 0.45, new THREE.Vector3(G.C.x, 1.75, G.C.z));
    }
  }
}
