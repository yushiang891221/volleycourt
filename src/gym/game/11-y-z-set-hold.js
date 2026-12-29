// ---- 手機舉球試用版（12-29 使用者：「舉球按鈕應該是 按下去的順序越久 點一下a 按一下下b 繼續壓著左邊平快 繼續壓著左邊高球 然後舉球往哪個方向拉就是面向哪邊舉這顆球」）
//   按多久＝哪一種球：A 快 → B 快 → 平快 → 高球（壓到最後停在高球）。手指往畫面哪個方向拉＝球往場上那個方向去：左、右、往上＝中間、往下＝後排；不拉＝左邊那一排
//   力道自己算，球一定到那個點；不吸到隊友身上。放開就記住，球到手上時舉出去；還按著球就到了＝用當下那一段舉出去
//   身體一開始面向左邊（沿著網子），往右就是背舉；畫面不跟著轉。只管手機新版比賽裡的第二下；第一人稱、電腦、舊版、接發球、第三下、練習和教學都照舊
const SH_LIVE = false;   // 正式站：他試過說可以再改 true
const SH_C = { t: [0.2, 0.45, 0.75] /* 按到幾秒換下一種 */, pull: 22 /* 手指拉幾個像素才算有拉 */, max: 60, gyro: 64 /* 轉手機 1 弧度＝拉幾個像素 */, back: 1.75 /* 離左邊超過幾弧度＝背舉 */, turn: 10, flat: [0.55, 0.05], high: [1.25, 0.04] /* 球飛幾秒：固定＋每公尺 */, wait: 3 /* 放開後最多等球幾秒 */, still: -0.5 /* 一直按著沒放：當成早這麼多秒，品質約 9 折 */ };
const SH_ON = (() => { const L = typeof location === 'undefined' ? {} : location, q = /[?&]sethold=([01])(&|$)/.exec(L.search || ''), test = L.hostname === 'private-test.volleycourt-static.pages.dev'; return q && (test || /^(localhost|127\.0\.0\.1)$/.test(L.hostname)) ? q[1] === '1' : SH_LIVE || test; })();
function setHoldUse(kind, back) {
  return SH_ON && kind === 'set' && !back && VM.on && VM.phase === 'rally' && typeof pfCam === 'function' && pfCam() && !(typeof TRIAL !== 'undefined' && TRIAL) && !(typeof TEACH !== 'undefined' && TEACH) && !(typeof SETT !== 'undefined' && SETT) && !(VM.ext && vbExtMine());
}
const setHoldK = (sec) => { let k = 0; while (k < 3 && sec >= SH_C.t[k]) k++; return k; };   // 0 A 快、1 B 快、2 平快、3 高球
// 場上位置 → [離網幾公尺, 往 4 號位那邊幾公尺]，和倒過來
function setHoldL(x, z) { const ct = vbCourt(), sg = Math.sign(ct.lx) || 1, [lx, lz] = toLocalOf(ct.c, x, z); return [lx * sg, lz * sg]; }
function setHoldW(l, w) { const ct = vbCourt(), sg = Math.sign(ct.lx) || 1; return toWorldOf(ct.c, sg * l, sg * w); }
function setHoldPt(l, w, k, T) {
  const [x, z] = setHoldW(l, w), back = l > 2, nm = back ? ['後排 5 號位', '後排 6 號位', '後排 1 號位'] : ['4 號位', '3 號位', '2 號位'];
  return { name: nm[w > 1.65 ? 0 : w < -1.65 ? 2 : 1], x, z, y: back ? 3 : 2.95, kind: 'set', k, T };
}
const setHoldPulled = (h) => Math.hypot(h.x + h.g, h.y) >= SH_C.pull * (h.on ? 0.55 : 1);
function setHoldLate(l, w) {   // 兩個人的隊伍：平快時隊友還離很遠，就飛久一點讓他跑得到（不然往右平快 12 球只打到 3 球）
  const T = VM.team[vmTeamOf(vmMe())] || [], id = T.length === 2 && T.find((i) => i && i !== vmMe()), p = id && vmPos(id); if (!p) return 0;
  const [x, z] = vmW(p.x, p.z), [pl, pw] = setHoldL(x, z); return 0.35 + Math.hypot(pl - l - 0.4, pw - w) / 3.6;
}
function setHoldTo(h, H) {   // 這一下要舉到哪裡
  const [hl, hw] = setHoldL(H.x, H.z), k = h.k;
  if (h.on) {   // 畫面的方向 → 場上的方向；沿著前排、後排兩條線找最接近那個方向的點，哪裡都停得住
    const px = h.x + h.g, a = PF.yaw, rx = Math.cos(a), rz = -Math.sin(a), fx = -Math.sin(a), fz = -Math.cos(a), [el, ew] = setHoldL(H.x + rx * px - fx * h.y, H.z + rz * px - fz * h.y), want = Math.atan2(ew - hw, el - hl); let best = null;
    for (const [l, m, c] of [[1, 3.3, 0], [3, 3, 0.45]]) for (let w = -m; w <= m + 1e-6; w += 0.05) { const dl = l - hl, dw = w - hw; if (Math.hypot(dl, dw) < (k < 3 ? 0.8 : 0.3)) continue; const s = Math.abs(okAng(Math.atan2(dw, dl) - want)) + c; if (!best || s < best.s) best = { s, l, w }; }
    return setHoldPt(best.l, best.w, k < 3 ? 2 : 3, k < 3 ? setHoldLate(best.l, best.w) : 0);
  }
  if (k >= 2) return setHoldPt(1, 3.3, k, k < 3 ? setHoldLate(1, 3.3) : 0);
  const me = vmMe(), T = (VM.team[vmTeamOf(me)] || []).filter((id) => id && id !== me && (!VM.six || vm6Front(id)));
  if (VM.six && !vmSmallCount() && T.some((id) => VM.role[id] === 'MB')) return setHoldPt(1, 0, 3);   // 中間手沒跳起來：中間高球
  let near = null; for (const id of T) { const p = vmPos(id); if (!p) continue; const [x, z] = vmW(p.x, p.z), [l, w] = setHoldL(x, z), d = Math.hypot(x - H.x, z - H.z); if (!near || d < near.d) near = { d, l, w }; }
  if (!near) return setHoldPt(1, hw > 0 ? -1.5 : 1.5, 2);
  const w = clamp(near.w, -3.3, 3.3); return setHoldPt(1, w, 2, 0.35 + Math.hypot(near.l - 1.4, near.w - w) / 3.6);   // 沒有中間手：給最近的隊友低球，他離得遠就飛久一點
}
function setHoldFix(p, shot) {   // 剛好到那個點的力道和角度
  const to = shot.to, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), F = to.k >= 3 ? SH_C.high : SH_C.flat, hi = SH_C.high[0] + SH_C.high[1] * d, T = to.quick || Math.min(hi, Math.max(F[0] + F[1] * d, to.T || 0, d < 1 ? 1 : 0)), vh = d / T, vy = (to.y - p.y) / T + 4.9 * T, speed = Math.hypot(vh, vy);
  return { yaw: d < 0.05 ? shot.yaw : Math.atan2(-dx, -dz), speed, angle: Math.atan2(vy, vh), spot: to, dy: 0, dv: 0, low: false, lv: 0.25, hit: true, bands: [{ name: to.name, speed }] };
}
const setHoldYaw = (to, H) => Math.atan2(-(to.x - H.x), -(to.z - H.z));
function setHoldFace(to, H) {   // [身體面向哪裡, 是不是背舉]
  const [x, z] = setHoldW(1, 3.3), [ax, az] = setHoldW(1, -3.3), left = Math.atan2(-(x - ax), -(z - az)), y = Math.hypot(to.x - H.x, to.z - H.z) < 0.5 ? left : setHoldYaw(to, H), back = Math.abs(okAng(y - left)) > SH_C.back;
  return [back ? y + Math.PI : y, back];
}
const setHoldTurn = (yaw, dt) => { walk.yaw += okAng(yaw - walk.yaw) * (1 - Math.exp(-SH_C.turn * dt)); };
function setHoldStep(dt) {   // 每格（vbSetStep）、按下那一刻、放開那一刻
  const a = walk.setAim, q = walk.setQ && walk.setQ.manual;
  if (q) { if (q.hold && !(q.tap && vbManualSetTap(vbManualSetHand(), q.qb))) setHoldTurn(setHoldFace(q.to, vbManualSetHand())[0], dt); return; }
  if (!a || a.shot) return;
  const n = vbManualSetBall(), kind = vbManualSetPhase(n && n.b);
  if (!setHoldUse(kind, a.back)) { if (a.hold) { a.hold = null; a.qb = false; if (kind === 'over') a.snap = okAng(PF.net - walk.yaw); } return; }   // 有人先碰了、變成第三下：轉回網子送過去
  const h = a.hold || (a.hold = { x: 0, y: 0, g: 0, on: false, k: 0 }), H = vbManualSetHand(), k = setHoldK((performance.now() - a.chargingAt) / 1000);
  if (k !== h.k && TOUCH.on && navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* ignore */ }
  h.k = k; h.on = setHoldPulled(h); a.snap = 0; a.qb = k === 1 && !h.on && typeof vbQuickBOk === 'function' && vbQuickBOk(); h.to = setHoldTo(h, H);
  setHoldTurn(setHoldFace(h.k < 2 && !h.on ? setHoldPt(1, 3.3, 2) : h.to, H)[0], dt);
  if (dt > 0 && n && n.t <= dt * 1.5 && n.dmin <= vbSetReach(n.b)) { h.still = true; vbManualSetRelease(); }   // 球到手上了還按著
}
function setHoldShot(a, sec) {   // 放開時這一下怎麼舉；null＝照舊
  const h = !a.back && a.hold; if (!h || !h.to) return null;
  const H = vbManualSetHand(), [face, back] = setHoldFace(h.to, H), tap = h.k < 2 && !h.on;
  return { hold: true, back, seconds: sec, fraction: h.k / 3, speed: 7, yaw: back ? face - Math.PI : face, angle: 1, to: h.to, tap, k: h.k, still: !!h.still };
}
function setHoldHud(a, sec) {   // 畫面上的點和線：A、B 快還沒有人跳起來時，先標在他會跳的地方（近 → B 點 → 左邊）
  const s = walk.setQ && walk.setQ.manual ? walk.setQ.manual.hold && walk.setQ.manual : setHoldShot(a, sec); if (!s) return null;
  if (!s.tap) return s;
  const H = vbManualSetHand(), B = s.k === 1 && typeof vbQuickBOk === 'function' && vbQuickBOk();
  if (vbManualSetTap(H, B)) return { ...s, qb: B };
  if (s.to.k !== 3) return { ...s, tap: false, seconds: 1 };   // 沒有中間手：真的要給的那個人
  const [l, w] = setHoldL(H.x, H.z); return { ...s, tap: false, seconds: 1, to: { ...setHoldPt(Math.max(0.95, l - 0.1), Math.min(w + (B ? 2 : 0.9), 2.3), 2, 0), y: 3.05, quick: B ? 0.36 : 0.28 } };
}
function setHoldPull(p, e) {   // 手指拉：從按下去的地方算；拉超過 max 起點跟著走，要換方向不用拉回來
  const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false;
  if (p.hx == null) { p.hx = p.x; p.hy = p.y; } let x = e.clientX - p.hx, y = e.clientY - p.hy; const m = Math.hypot(x, y);
  if (m > SH_C.max) { p.hx += x * (1 - SH_C.max / m); p.hy += y * (1 - SH_C.max / m); x *= SH_C.max / m; y *= SH_C.max / m; }
  const s = clamp(VBSettings.values.sensitivity || 1, 0.6, 1.8); h.x = x * s; h.y = y * s; return true;
}
function setHoldGyro(y) { const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false; h.g = clamp(h.g - y * SH_C.gyro, -SH_C.max, SH_C.max); return true; }   // 轉手機＝左右拉
function setHoldBack() { const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false; h.g = h.g > SH_C.pull ? 0 : SH_C.max; return true; }   // 點「背舉」＝往右拉；再點一次＝取消
function setHoldSeg() { const a = walk.setAim; return a && a.hold && !a.back ? a.hold.k + 1 : 0; }   // 舉球鍵外圈亮幾格
function setHoldBig(L) { if (L.on) L.hold = !!((walk.setAim && walk.setAim.hold) || (walk.setQ && walk.setQ.manual && walk.setQ.manual.hold)); if (L.hold && !L.hot) { L.hot = new THREE.Color('#FF6A00'); const m = L.ring.material; m.fog = m.toneMapped = false; m.needsUpdate = true; } return L.hold ? L.hot : null; }   // 試用版的點大一點、橘色（薄荷綠在天空前面看不清楚）；放開後淡掉時不變色
