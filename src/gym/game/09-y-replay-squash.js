// ---------------------------------------------------------------- 12-29 回放：球打到地板看得到被壓扁
//   使用者「被打到落地的話從回放看會變形像是很大力打下去的這種做得出來嗎」
// 以前：只有比賽當下會壓扁（0.1～0.18 秒），回放的球落地是硬的，碰到地板下一格就彈走
// 現在：照落地那一刻多快決定壓多扁（重扣很明顯、輕吊幾乎沒有），球停在地板上壓下去、彈回來，離地時稍微拉長；底部一直貼著地板
//   得分精華：重扣落地那一下放慢、鏡頭轉過去拉近；放慢多花的時間從最後面扣掉，整段長度不變
// 只動回放的畫面：比賽當下、判定、連線都不看這裡。跟樣板開關（VBSettings.sample）一起開關
const RPS = { on: typeof VBSettings !== 'undefined' && !!VBSettings.sample, P: new THREE.Vector3(), q: new THREE.Quaternion(), w: [1, 1] };
const rpsEase = (v) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };
// 每顆球每次落地：t 什麼時候、k 多大力（0～1）、amt 最多壓扁幾成、c 在地板上停幾秒、back 之後幾秒內追回原本的球路。開回放後算一次
function rpsList(A) {
  if (A.rps) return A.rps; const M = A.rps = new Map(), sand = !!BALL_OPEN.sand;
  for (const b of A.bounces) {
    const T = A.tracks.get(b.id); if (!T || (T[0].r && T[0].r[5]) || !((b.vy || 0) / VB.ts >= 2.5)) continue;   // 羽球、匹克球不壓；輕輕落地也不壓
    let j = rpTrackIdx(T, b.t - 1e-3); if (j < 0) continue; while (j > 0 && b.t - T[j].t < 0.06 && !T[j].cut && !T[j].held) j--;
    const h = b.t - T[j].t, vh = h > 1e-3 ? Math.hypot(b.x - T[j].x, b.z - T[j].z) / h : 0;
    const e = Math.hypot(b.vy, 0.6 * vh) / VB.ts, k = clamp((e - 7) / 10, 0, 1);   // 落下的速度為主，往前的速度算六成：輕吊從高處掉下來也有 7 m/s，只看落下分不出重扣
    if (!M.has(b.id)) M.set(b.id, []);
    M.get(b.id).push({ t: b.t, x: b.x, z: b.z, k, amt: (0.03 * Math.min(1, e / 7) + 0.42 * k) * (sand ? 0.35 : 1) /* 沙、雪、泥是軟的 */, c: 0.02 + 0.035 * k, back: 0 });
  }
  for (const [id, L] of M) {
    L.sort((a, b) => a.t - b.t); const T = A.tracks.get(id);
    L.forEach((q, i) => { const n = L[i + 1], back = Math.min(0.3, n ? (n.t - q.t - q.c) * 0.6 : 0.3); if (!sand && back > 0.05 && (T.lands || []).some((l) => q.t >= l.t0 - 1e-3 && q.t + q.c + back < l.t1)) q.back = back; });   // 馬上又被碰到、撿起來的：不停，照錄到的走
  }
  return M;
}
// 每格球擺好之後：在地板上停一下、壓扁
function rpsBall(A, id, m, T) {
  m.userData.wsq = null; m.userData.rps = null; if (!RPS.on || !T) return;
  const L = rpsList(A).get(id); if (!L) return; let q = null; for (const n of L) { if (n.t > RP.t) break; q = n; } if (!q) return;
  const s = RP.t - q.t; m.userData.rps = q;
  if (q.back && s < q.c + q.back) {   // 停在碰地那一點 c 秒，之後走快一點點追回去
    const t = q.t + (s < q.c ? 0 : (s - q.c) * (q.c + q.back) / q.back), j = rpTrackIdx(T, t);
    if (j >= 0 && j < T.length - 1) rpCurve(T, j, clamp((t - T[j].t) / (T[j + 1].t - T[j].t), 0, 1), m.position);
  }
  const p = s / q.c, sq = p < 1 ? Math.pow(Math.sin(Math.PI * Math.pow(p, 0.75)), 0.7) * q.amt : p < 2.6 ? -Math.sin(Math.PI * (p - 1) / 1.6) * q.amt * 0.25 : 0;   // 壓下去快、彈回來慢一點，離地後拉長一下
  if (sq) { RPS.w[0] = 1 + sq * 0.6; RPS.w[1] = 1 - sq; m.userData.wsq = RPS.w.slice(); }
}
// 光帶碰地後很快淡掉（以前留約半秒）：不然前端那個圓圈蓋在扁掉的球上，球彈走後還留在地上。from＝這條光帶從哪一秒開始，落地後又被打起來的新光帶不算
function rpsFade(m, from) { const q = m && m.userData.rps; return q && from <= q.t ? 1 - clamp((RP.t - q.t) / (0.15 - (RP.hl ? 0.125 * rpsG(q) : 0)), 0, 1) : 1; }
// 得分精華這一段要放慢的那次落地（擊球之後第一次，夠大力才放慢）
function rpsHit() {
  const s = RPS.on && RP.hl ? hlSeg() : null; if (!s || s.early) return null;
  if (s.rps === undefined) { s.rps = null; for (const L of rpsList(RP.A).values()) for (const q of L) if (q.t > (s.hit != null ? s.hit : s.t0) && q.t <= s.t1 && (!s.rps || q.t < s.rps.t)) s.rps = q; if (s.rps && s.rps.k < 0.15) s.rps = null; }
  return s.rps;
}
// 從 C 看落地點 L，中間有沒有人擋住（當成半徑 0.45 公尺、高 1.9 公尺的柱子）
function rpsBlocked(C, L) {
  const dx = L.x - C.x, dz = L.z - C.z, h = dx * dx + dz * dz || 1;
  for (const av of RP.actors.values()) { const p = av.g.position, k = ((p.x - C.x) * dx + (p.z - C.z) * dz) / h; if (av.g.visible && k > 0.02 && k < 1.05 && Math.hypot(C.x + dx * k - p.x, C.z + dz * k - p.z) < 0.45 && C.y + (L.y - C.y) * k < 1.9 + (av.body ? av.body.position.y : 0)) return true; }
  return false;
}
// 落地點離鏡頭不到 7 公尺本來不切；重扣落地要看得到球：第一人稱、被人擋住時也切到落點旁邊
const rpsCut = (s, L) => !!rpsHit() && (s.view === 'pov' || rpsBlocked(camera.position, L));
const rpsG = (q) => Math.min(1, q.k * 1.6);
function rpsPace(dt) {   // hlPace 決定好速度之後；RP.speed＝0 是進場轉場還蓋著
  const H = RP.hl, q = H && RP.speed > 0 ? rpsHit() : null; if (!q) return; const u = RP.t - q.t;
  const w = u < 0 ? rpsEase((u + 0.05) / 0.045) : 1 - rpsEase((u - q.c - 0.015) / 0.07), sp = Math.min(RP.speed, 1 - 0.82 * rpsG(q) * w);
  if (RP.playing) H.lag = (H.lag || 0) + dt * (RP.speed - sp); RP.speed = sp;
  if (!H.rec && H.lag > 0 && RP.t >= RP.A.dur - Math.min(H.lag, 0.6)) { HL.why = 'end'; hlLeave(); }
}
// 鏡頭擺好之後：落地前後轉過去看球、拉近到球大約佔畫面高的八分之一；本來就夠近的不動
//   第一人稱：落點常常在腳前面，轉過去會看到自己的胸口 → 不轉，改在 hlLandCam 切到落地點旁邊的鏡頭
function rpsCam() {
  const q = rpsHit(); if (!q || RP.povAv) return; const u = RP.t - q.t, w = rpsG(q) * (u < 0 ? rpsEase((u + 0.28) / 0.24) : 1 - rpsEase((u - q.c - 0.06) / 0.4)); if (w <= 0) return;
  const m = hlNearBall(RPS.P.set(q.x, BALL_R, q.z)), P = RPS.P; if (m) P.lerp(m.position, 0.5);
  const d = camera.position.distanceTo(P), f = clamp(2 * Math.atan(BALL_R * BALL_VIS * 8 / d) * 180 / Math.PI, 18, 90);
  RPS.q.copy(camera.quaternion); camera.lookAt(P); RPS.q.slerp(camera.quaternion, w); camera.quaternion.copy(RPS.q); if (f < camera.fov) camera.fov += (f - camera.fov) * w;
}
