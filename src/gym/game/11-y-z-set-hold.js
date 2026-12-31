// ---- 手機舉球試用版（12-29 使用者：「舉球按鈕應該是 按下去的順序越久 點一下a 按一下下b 繼續壓著左邊平快 繼續壓著左邊高球 然後舉球往哪個方向拉就是面向哪邊舉這顆球」）
//   按多久＝哪一種球：A 快 → B 快 → 平快 → 高球（壓到最後停在高球）。手指往畫面哪個方向拉＝球往場上那個方向去：左、右、往上＝中間、往下＝後排；不拉＝左邊那一排
//   力道自己算，球一定到那個點；不吸到隊友身上。放開就記住，球到手上時舉出去；還按著球就到了＝用當下那一段舉出去
//   點一下、按一下下一定是又低又快的球（12-29 使用者「我只點一下而已還是沒有舉出A B 直接是高球」：以前中間手沒跳就自己改成高球）。有人跳起來＝0.28 秒送到他手上；沒有＝低球給跑得到的前排，最高 3.3 公尺
//   方向：往左滑＝往 4 號位再過去一點的快攻、往右滑＝背後的快攻、往下＝後排低球；放開以後、球到手以前，手指在畫面上再滑還能改
//   身體一開始面向左邊（沿著網子），往右就是背舉；畫面不跟著轉。手機新版的第二下都用這一套：比賽、自由練習、專項、陪練、新手教學、體驗場（12-29 使用者「你確保手機跟電腦個別在所有模式下都是一樣的操作方式嗎」）；電腦、舊版、接發球、第三下照舊。第一人稱也用（12-29）：畫面不自己轉，方向照畫面看的那邊算
const SH_LIVE = true;   // 12-29 使用者試過：「第一部分手機都可以了都上正式」
const SH_C = { t: [0.2, 0.45, 0.75] /* 按到幾秒換下一種 */, pull: 22 /* 轉手機要轉到幾個像素才算有拉 */, flick: 13 /* 手指滑幾個像素就算（12-29 使用者「我如果只能點一下下我怎麼分方向」：點的時候順手滑一下就好；手指按著抖大多在 8 以內；按久一點手指會滾，要多 3 個像素） */, top: 3.3 /* 點一下、還沒有人跳：球最高飛到幾公尺 */, reach: 1.3 /* 低球最多離隊友幾公尺 */, max: 60, gyro: 64 /* 轉手機 1 弧度＝拉幾個像素 */, back: 1.75 /* 離左邊超過幾弧度＝背舉 */, turn: 10, flat: [0.55, 0.05], high: [1.25, 0.04] /* 球飛幾秒：固定＋每公尺 */, wait: 3 /* 放開後最多等球幾秒 */, still: -0.5 /* 一直按著沒放：當成早這麼多秒，品質約 9 折 */ };
const SH_ON = (() => { const L = typeof location === 'undefined' ? {} : location, q = /[?&]sethold=([01])(&|$)/.exec(L.search || ''), test = L.hostname === 'private-test.volleycourt-static.pages.dev'; return q && (test || /^(localhost|127\.0\.0\.1)$/.test(L.hostname)) ? q[1] === '1' : SH_LIVE || test; })();
const setHoldOn = () => SH_ON && !VBSettings.setHelp;   // 設定「舉球輔助」：全輔助＝這一套（12-30 使用者改三段，沒選過＝半）；半輔助＝v2.27 那套（按多久＝力道、拖或轉手機＝方向、帶你跑到球下）；關＝11-y-z-set-raw.js。電腦永遠不會用到這個檔
const setHoldOld = () => !setHoldOn() && vbSetPhone();
function setHoldUse(kind, back) {
  return setHoldOn() && kind === 'set' && !back && (!VM.on || VM.phase === 'rally') && typeof pfMatch === 'function' && vbSetPhone() && walk.on && pfMatch() && !(VM.on && VM.ext && vbExtMine());
}
// 練習場沒有隊友：陪練對碰＝不拉就舉給他；舉進籃框＝往籃框那邊拉（差 30 度內）就對準籃框
const SH_MATES = () => (VM.on && VM.team[vmTeamOf(vmMe())]) || [];
function setHoldPep(k) { const n = !VM.on && typeof vbPep === 'function' && vbPep(); return n ? { name: '陪練', x: n.x, z: n.z, y: 2.2, kind: 'set', k, T: 0, pep: true, quick: [0.8, 0.95, 1.1, 1.5][k] } : null; }
function setHoldHoop(t, H) {
  const o = !VM.on && t.k >= 2 && typeof TUT_COACH === 'object' && TUT_COACH.chSetSpot?.(); if (!o) return t;
  return Math.abs(okAng(Math.atan2(o.x - H.x, o.z - H.z) - Math.atan2(t.x - H.x, t.z - H.z))) < 0.52 ? { ...t, name: o.name, x: o.x, z: o.z, y: o.y } : t;
}
let SH_DID = null;   // 最後舉出去的是哪一種、往哪邊（舉球課看這個）
function setHoldDid() { const s = SH_DID, h = s && s.hold; if (!h) return null; const d = h.on ? setHoldDir(h, vbManualSetHand()) : null; return { k: s.k, qw: s.qw, dir: !d ? '' : s.back ? 'R' : d[1] > Math.abs(d[0]) * 0.6 ? 'L' : 'F' }; }
const setHoldK = (sec) => { let k = 0; while (k < 3 && sec >= SH_C.t[k]) k++; return k; };   // 0 A 快、1 B 快、2 平快、3 高球
// 場上位置 → [離網幾公尺, 往 4 號位那邊幾公尺]，和倒過來
//   12-29 站到邊線外很遠時 vbCourt() 是空的，以前每格出錯、畫面停住 → 照這場比賽（練習＝教練用的場地、剛才站的那一邊）算
function setHoldCt() { const ct = vbCourt(); if (ct) return ct; const p = pfCt(); return p && p.c ? { c: p.c, lx: p.sg } : { c: VM.c || state.items.find((i) => i.type === 'vb'), lx: 1 }; }
function setHoldL(x, z) { const ct = setHoldCt(), sg = Math.sign(ct.lx) || 1, [lx, lz] = toLocalOf(ct.c, x, z); return [lx * sg, lz * sg]; }
function setHoldW(l, w) { const ct = setHoldCt(), sg = Math.sign(ct.lx) || 1; return toWorldOf(ct.c, sg * l, sg * w); }
function setHoldPt(l, w, k, T) {
  const [x, z] = setHoldW(l, w), back = l > 2, nm = back ? ['後排 5 號位', '後排 6 號位', '後排 1 號位'] : ['4 號位', '3 號位', '2 號位'];
  return { name: nm[w > 1.65 ? 0 : w < -1.65 ? 2 : 1], x, z, y: back ? 3 : 2.95, kind: 'set', k, T };
}
const setHoldPulled = (h) => !!h.bk || Math.hypot(h.x, h.y) >= (SH_C.flick + (h.k ? 3 : 0)) * (h.on ? 0.55 : 1) || Math.hypot(h.x + h.g, h.y) >= SH_C.pull * (h.on ? 0.55 : 1);
const setHoldFp = () => !pfCam();   // 第一人稱、舊的第三人稱：身體就是畫面，自己轉會暈（12-30 以前關掉「新版第三人稱」的手機選「全」卻是「半」的舉法）
function setHoldDir(h, H) {   // 手指拉的方向換成場上的方向：[離網變多少, 往 4 號位那邊多少]
  if (h.bk) return [0, -1];
  const px = h.x + h.g, a = setHoldFp() ? walk.yaw : PF.yaw, rx = Math.cos(a), rz = -Math.sin(a), fx = -Math.sin(a), fz = -Math.cos(a), [hl, hw] = setHoldL(H.x, H.z), [el, ew] = setHoldL(H.x + rx * px - fx * h.y, H.z + rz * px - fz * h.y); return [el - hl, ew - hw];
}
function setHoldQw(h, H) {   // 點一下、按一下下是哪一種快攻：A 前面、B 往 4 號位再遠一點、C 背後；''＝不是快攻（按得久、往下滑給後排）。中間手（engine/ai.js）看這個決定往哪跑
  if (h.k >= 2) return ''; if (!h.on) return h.k ? 'B' : 'A';
  const [l, w] = setHoldDir(h, H); return l > Math.abs(w) ? '' : w > Math.abs(l) * 0.6 ? 'B' : w < -Math.abs(l) * 0.6 ? (typeof vbQuickBOk === 'function' && vbQuickBOk() ? 'C' : '') /* 背後的快攻要有中間手：2～5 個人的場叫隊友來跳，他提早跳完、2 號位的球就沒人打（2027-01-01 量過 4 對 4 十球打到兩球）→ 直接舉到 2 號位 */ : h.k ? 'B' : 'A';
}
const SH_AT = { A: 1.1, B: 2.1, C: -1.2 };   // 快攻點離舉球的人往 4 號位那邊幾公尺
function setHoldLow(H, qw) {   // 沒有人跳起來：低球給跑得到的前排隊友。先挑離快攻點最近的（中間手優先），他跑不到那裡就給他跑得到的地方
  if (qw === 'C') return setHoldPt(...setRtAt(), 2, setRtT());   // 往右滑、右邊沒有人跳起來：平平的舉到 2 號位，等右邊的隊友跑到（2027-01-01；以前給最近的隊友，常常又舉回左邊）
  const P = setHoldPep(qw === 'B' ? 1 : 0); if (P) return P;
  const me = vmMe(), [hl, hw] = setHoldL(H.x, H.z), dl = clamp(hl - 0.3, 0.95, 1.6), dw = clamp(hw + SH_AT[qw], -3.6, 3.6); let best = null;
  for (const id of SH_MATES()) {
    if (!id || id === me || (VM.six && !vm6Front(id))) continue; const p = vmPos(id); if (!p) continue;
    const [x, z] = vmW(p.x, p.z), [l, w] = setHoldL(x, z), d = Math.hypot(l - 0.5 - dl, w - dw), c = d - (VM.six && !vmSmallCount() && VM.role[id] === 'MB' ? 1.5 : 0); if (!best || c < best.c) best = { c, d, id, l: l - 0.5, w };
  }
  const k = best && best.d > SH_C.reach ? SH_C.reach / best.d : 1; let l = best ? best.l + (dl - best.l) * k : dl, w = best ? best.w + (dw - best.w) * k : dw;
  l = clamp(l, 0.9, 4.5); w = clamp(w, -3.6, 3.6); const d = Math.hypot(l - hl, w - hw); if (d < 0.8) w = clamp(hw + (w < hw || (d < 0.01 && qw === 'C') ? -1 : 1) * 0.8, -3.6, 3.6);   // 不要直直丟在自己頭上
  const [x, z] = setHoldW(l, w); return { name: '快攻', x, z, y: 2.95, kind: 'quick', k: 0, T: 0, top: SH_C.top, id: best ? best.id : undefined };
}
const setHoldName = (s) => s.qw ? (s.qw === 'C' ? '背快' : s.qw + ' 快') : s.to.k >= 3 ? '高球' : '平快';   // 寫在舉球鍵上
function setHoldLate(l, w) {   // 兩個人的隊伍：平快時隊友還離很遠，就飛久一點讓他跑得到（不然往右平快 12 球只打到 3 球）
  const T = SH_MATES(), id = T.length === 2 && T.find((i) => i && i !== vmMe()), p = id && vmPos(id); if (!p) return 0;
  const [x, z] = vmW(p.x, p.z), [pl, pw] = setHoldL(x, z); return 0.35 + Math.hypot(pl - l - 0.4, pw - w) / 3.6;
}
const setHoldTo = (h, H) => setHoldHoop(setHoldTo0(h, H), H);
function setHoldTo0(h, H) {   // 這一下要舉到哪裡
  const [hl, hw] = setHoldL(H.x, H.z), k = h.k;
  if (h.qw) return setHoldLow(H, h.qw);
  if (h.on) {   // 畫面的方向 → 場上的方向；沿著前排、後排兩條線找最接近那個方向的點，哪裡都停得住
    const [el, ew] = setHoldDir(h, H), want = Math.atan2(ew, el); let best = null;
    for (const [l, m, c] of [[1, 3.3, 0], [3, 3, 0.45]]) for (let w = -m; w <= m + 1e-6; w += 0.05) { const dl = l - hl, dw = w - hw; if (Math.hypot(dl, dw) < (k < 3 ? 0.8 : 0.3)) continue; const s = Math.abs(okAng(Math.atan2(dw, dl) - want)) + c; if (!best || s < best.s) best = { s, l, w }; }
    if (best.l <= 2 && best.w < -1.65) return setHoldPt(...(setRtBack() ? setRtAt() : [best.l, best.w]), k < 3 ? 2 : 3, k < 3 ? setRtT() : 0);   // 往右：等右邊的隊友跑到；點一下、按一下下也一樣
    return setHoldPt(best.l, best.w, k < 3 ? 2 : 3, k === 2 ? setHoldLate(best.l, best.w) : 0);
  }
  const P = setHoldPep(k); if (P) return P;
  return setHoldPt(1, 3.3, k, k < 3 ? setHoldLate(1, 3.3) : 0);
}
function setHoldFix(p, shot) {   // 剛好到那個點的力道和角度
  SH_DID = shot; const to = shot.tap && shot.to.top ? setHoldLow(p, shot.qw) : shot.to, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz), F = to.k >= 3 ? SH_C.high : SH_C.flat, hi = SH_C.high[0] + SH_C.high[1] * d, rise = Math.max(0.25, to.top - p.y), T = to.quick || (to.top && Math.sqrt(rise / 4.9) + Math.sqrt(Math.max(0, p.y + rise - to.y) / 4.9)) || Math.min(hi, Math.max(F[0] + F[1] * d, to.T || 0, d < 1 ? 1 : 0)), vh = d / T, vy = (to.y - p.y) / T + 4.9 * T, speed = Math.hypot(vh, vy);
  return { tap: !!shot.tap, yaw: d < 0.05 ? shot.yaw : Math.atan2(-dx, -dz), speed, angle: Math.atan2(vy, vh), spot: to, dy: 0, dv: 0, low: false, lv: 0.25, hit: true, bands: [{ name: to.name, speed }] };
}
const setHoldYaw = (to, H) => Math.atan2(-(to.x - H.x), -(to.z - H.z));
function setHoldFace(to, H) {   // [身體面向哪裡, 是不是背舉]
  if (to.pep) return [setHoldYaw(to, H), false];
  if (setHoldFp()) { const y = Math.hypot(to.x - H.x, to.z - H.z) < 0.5 ? walk.yaw : setHoldYaw(to, H), back = Math.abs(okAng(y - walk.yaw)) > SH_C.back; return [back ? y + Math.PI : y, back]; }   // 點在畫面後面＝背舉的手勢
  const [x, z] = setHoldW(1, 3.3), [ax, az] = setHoldW(1, -3.3), left = Math.atan2(-(x - ax), -(z - az)), y = Math.hypot(to.x - H.x, to.z - H.z) < 0.5 ? left : setHoldYaw(to, H), back = Math.abs(okAng(y - left)) > SH_C.back;
  return [back ? y + Math.PI : y, back];
}
const setHoldTurn = (yaw, dt) => { if (setHoldFp()) return; walk.yaw += okAng(yaw - walk.yaw) * (1 - Math.exp(-SH_C.turn * dt)); };
// 隊友就在旁邊把球接起來：球往上飛、剛好經過你的手 → 不是現在舉，等它掉下來（要跑得到）
function setHoldRise(b) { const L = b && b.v.y > 1 ? vbManualSetLanding() : null; return !!L && L.b === b && L.t > 0.45 && L.d < (typeof phTop === 'function' ? phTop() : RCV_RUN) * L.t; }
function setHoldStep(dt) {   // 每格（vbSetStep）、按下那一刻、放開那一刻
  const a = walk.setAim, q = walk.setQ && walk.setQ.manual;
  if (q) { if (q.hold) { const H = vbManualSetHand(), Q = q.tap && vbManualSetTap(H, q.qb, q.qw === 'C'), f = setHoldFace(Q ? Q.spot : q.tap ? (q.to = setHoldLow(H, q.qw)) : q.to, H); q.back = f[1]; setHoldTurn(f[0], dt); } return; }
  if (!a || a.shot) return;
  const n = vbManualSetBall(), kind = vbManualSetPhase(n && n.b);
  if (!setHoldUse(kind, a.back)) { if (a.hold) { a.hold = null; a.qb = false; a.qw = ''; if (kind === 'over' && !setHoldFp()) a.snap = okAng(PF.net - walk.yaw); } return; }   // 有人先碰了、變成第三下：轉回網子送過去
  const h = a.hold || (a.hold = { x: 0, y: 0, g: 0, on: false, k: 0 }), H = vbManualSetHand(), k = setHoldK((performance.now() - a.chargingAt) / 1000);
  if (k !== h.k && TOUCH.on && navigator.vibrate) try { navigator.vibrate(8); } catch (e) { /* ignore */ }
  h.k = k; setHoldPick(h, H); a.snap = 0; a.qb = h.qb; a.qw = h.qw;
  setHoldTurn(setHoldFace(h.to, H)[0], dt);
  if (dt > 0 && n && n.t <= dt * 1.5 && n.dmin <= vbSetReach(n.b) && !setHoldRise(n.b)) { h.still = true; vbManualSetRelease(); }   // 球到手上了還按著
}
function setHoldPick(h, H) { h.on = setHoldPulled(h); h.qw = setHoldQw(h, H); h.qb = h.qw === 'B' && typeof vbQuickBOk === 'function' && vbQuickBOk(); h.to = setHoldTo(h, H); }
function setHoldMake(h, H) { const [face, back] = setHoldFace(h.to, H); return { hold: h, back, fraction: h.k / 3, speed: 7, yaw: back ? face - Math.PI : face, angle: 1, to: h.to, tap: !!h.qw, qw: h.qw, qb: h.qb, k: h.k, still: !!h.still }; }
function setHoldShot(a, sec) {   // 放開時這一下怎麼舉；null＝照舊
  const h = !a.back && a.hold; return h && h.to ? { ...setHoldMake(h, vbManualSetHand()), seconds: sec } : null;
}
function setHoldLateOk() { const q = walk.setQ && walk.setQ.manual; return !!(q && q.hold && walk.setAim); }   // 放開了、球還沒到手
function setHoldSwipe(x, y) {   // 放開以後手指在畫面上再滑：換方向，哪一種球不變
  if (!setHoldLateOk() || Math.hypot(x, y) < SH_C.flick) return false; const q = walk.setQ.manual, h = q.hold, H = vbManualSetHand(), s = SH_C.max / Math.max(SH_C.max, Math.hypot(x, y));
  h.x = x * s; h.y = y * s; h.g = 0; setHoldPick(h, H); Object.assign(q, setHoldMake(h, H)); return true;
}
function setHoldNow() { const q = walk.setQ && walk.setQ.manual, a = walk.setAim, h = q && q.hold ? q : a && !a.shot && !a.back && a.hold; return h && h.to ? setHoldName(h) : ''; }   // 舉球鍵上寫哪一種；放開後留到球出手
function setHoldHud(a, sec) {   // 畫面上的點和線：快攻還沒有人跳起來時，先標在中間手會跳的地方
  const s = walk.setQ && walk.setQ.manual ? walk.setQ.manual.hold && walk.setQ.manual : setHoldShot(a, sec); if (!s) return null;
  const H = vbManualSetHand(); if (!s.tap || vbManualSetTap(H, s.qb, s.qw === 'C') || typeof vbQuickBOk !== 'function' || !vbQuickBOk()) return s;
  const [l, w] = setHoldL(H.x, H.z); return { ...s, tap: false, seconds: 1 /* 剛按就畫線 */, to: { ...setHoldPt(Math.max(0.95, l - 0.1), clamp(w + { A: 0.9, B: 2, C: -1 }[s.qw], -3.3, 2.3), 2, 0), y: 3.05, quick: s.qw === 'B' ? 0.36 : 0.28 } };
}
function setHoldPull(p, e) {   // 手指拉：從按下去的地方算；拉超過 max 起點跟著走，要換方向不用拉回來
  const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false;
  if (p.hx == null) { p.hx = p.x; p.hy = p.y; } let x = e.clientX - p.hx, y = e.clientY - p.hy; const m = Math.hypot(x, y);
  if (m > SH_C.max) { p.hx += x * (1 - SH_C.max / m); p.hy += y * (1 - SH_C.max / m); x *= SH_C.max / m; y *= SH_C.max / m; }
  h.x = x; h.y = y; return true;   // 照手指真正滑的距離，不乘轉視角的靈敏度（12-29：靈敏度調低的人滑 18 點也不算）
}
function setHoldGyro(y) { const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false; h.g = clamp(h.g - y * SH_C.gyro, -SH_C.max, SH_C.max); return true; }   // 轉手機＝左右拉
function setHoldBack() { const a = walk.setAim, h = a && !a.shot && !a.back ? a.hold : null; if (!h) return false; if (setHoldFp()) { h.bk = !h.bk; return true; } h.g = h.g > SH_C.pull ? 0 : SH_C.max; return true; }   // 點「背舉」＝往右拉；再點一次＝取消
function setHoldSeg() { const a = walk.setAim, q = walk.setQ && walk.setQ.manual; return q && q.hold ? q.k + 1 : a && a.hold && !a.back ? a.hold.k + 1 : 0; }   // 舉球鍵外圈亮幾格
function setHoldBig(L) { if (L.on) L.hold = !!(L.raw || (walk.setAim && walk.setAim.hold) || (walk.setQ && walk.setQ.manual && walk.setQ.manual.hold)); if (L.hold && !L.hot) { L.hot = new THREE.Color('#FF6A00'); const m = L.ring.material; m.fog = m.toneMapped = false; m.needsUpdate = true; } return L.hold ? L.hot : null; }   // 試用版的點大一點、橘色（薄荷綠在天空前面看不清楚）；放開後淡掉時不變色
