// ---------------------------------------------------------------- 手機：舉球輔助「關」（12-30 使用者「我覺得舉球輔助改三段 … 預設關輔助 玩家可以自己選」）
// 使用者 12-30（總機轉來）：「如果舉球用舊版的但是你轉到哪就是舉哪沒有輔助呢?」「舊版其實就是可以滑稈上下是高度 左右是舉的面向對吧 我覺得這個可以 然後不要幫玩家自動到位這樣」
//   按住「舉」：左右＝方向、上下＝高低、按多久＝力道，球就照這樣飛；不修方向力道角度、不自動跑到球下。
//   12-30 又說：「應該說跑上來就會自動面左 然後再開始無輔助自己調」→ 自己跑到球下時人先面向 4 號位（還沒按之前），按下去從那裡開始；按著以後不再幫忙轉
//   留著：手碰得到球的範圍、早放開記住、時機放寬、點一下給跳起來的隊友。第三下照舊自動過網
const setRawOn = () => typeof PHONE_VIEW !== 'undefined' && !!PHONE_VIEW && VBSettings.setHelp === 2;
// 輪到我舉第二球：該站的位置（x、z）、離多遠（d）、面向 4 號位是哪個方向（yaw）。從「球到手上的地方」算，邊跑方向不會變
//   球本來就掉在 4 號位旁邊（1.5 公尺內）：左邊沒有人可以給 → 改面向 3 號位。接發球、第三下、救標誌桿外側、舉進籃框：回傳 null，照舊
const SET_RAW = { near: 1.5, nearFp: 0.9, side: 1.5 };   // 第三人稱離該站的位置 1.5 公尺就開始轉（只有身體轉，畫面不動）；第一人稱畫面會跟著轉，等到 0.9 公尺才轉，跑步方向才不會歪
function setRawFace() {
  if (!setRawOn()) return null; const L = vbManualSetLanding(), n = L || vbManualSetBall(); if (vbManualSetPhase(n && n.b) !== 'set') return null;
  const S = vbManualSetSpots(false), at = (k) => S.find((s) => s.name === k), p = L || vbManualSetHand(); let s = at('4 號位'); if (!s) return null;
  if (Math.hypot(s.x - p.x, s.z - p.z) < SET_RAW.side) s = at('3 號位') || s;
  return { b: L ? L.b : null, x: p.x, z: p.z, d: L ? L.d : 99, yaw: Math.atan2(p.x - s.x, p.z - s.z) };
}
// 2027-01-01 使用者「手機版舉球好難舉右邊的球喔」：「半」「關」按下去先面向 4 號位，到 2 號位要轉將近半圈，以前手指 1 像素轉 0.57 度，滑到螢幕邊也不夠
//   手指往右滑 x 像素＝身體往右轉幾度（弧度）：4、3、2 號位附近照原本的速度（好停），中間走快一點；到了 2 號位再往右幾乎不動（滑過頭也還是 2 號位，不會變成後排）。右邊空間小（小手機、鍵移到很右邊）就整段等比例縮短
//   只管第二下舉球、身體和畫面分開的鏡頭；算不出來回傳 null＝照原本。往左、上下、轉手機、按多久都不經過這裡
const SET_SL = { four: 16, mid: [28, 60], two: 78, edge: 14, soft: 0.08 };
function setSlide(x, room, kx) {
  if (!(typeof pfCam === 'function' && pfCam()) || typeof vbManualSetLanding !== 'function') return null; const n = vbManualSetBall(); if (vbManualSetPhase(n && n.b) !== 'set') return null;
  const p = vbManualSetLanding() || vbManualSetHand(), S = vbManualSetSpots(false), dir = (k, far = 0.6) => { const s = S.find((q) => q.name === k); return s && Math.hypot(s.x - p.x, s.z - p.z) >= far ? Math.atan2(p.x - s.x, p.z - s.z) : null; };
  const R = setRawOn() ? setRawFace() : null, y0 = R ? R.yaw : dir('4 號位'), y2 = dir(setRtName()), y3 = dir('3 號位', 0.3); if (y0 == null || y2 == null) return null;
  const cw = (y) => { const d = (y0 - y) % (Math.PI * 2); return d < 0 ? d + Math.PI * 2 : d; }, C = SET_SL, k0 = 0.01, a = cw(y2), m = y3 == null ? 0 : cw(y3), fit = Math.min(1, Math.max(0.2, (room - C.edge) / C.two)), a4 = k0 * C.four * fit;   // fit＝右邊不夠寬時縮成幾倍；剛開始滑永遠是原本的速度，手指抖一下不會偏掉
  if (a < k0 * C.two || a > 4) return null;   // 本來就滑得到、或 2 號位不在右邊
  const P = [[0, 0], [C.four, a4]]; const s3 = S.find((q) => q.name === '3 號位'), mid = m - C.soft > a4 + 0.15 && m + C.soft < a - 0.15 && (setRawOn() || Math.hypot(s3.x - p.x, s3.z - p.z) > 1.25);   // 「半」站在 3 號位旁邊：那個方向舉不到人、球會過網 → 不停在中間，直接到右邊
  if (mid) P.push([C.mid[0], m - C.soft], [C.mid[1], m + C.soft]); else if (!setRawOn()) P.push([C.four + 5, a4 + 0.08], [C.four + 10, a - 0.35]); P.push([mid ? C.two : C.mid[1], a]);
  const u = x * Math.max(1, kx / k0) / fit; for (let i = 1; i < P.length; i++) if (u <= P[i][0]) { const [q, w] = P[i - 1]; return w + (P[i][1] - w) * (u - q) / (P[i][0] - q); }
  return a;
}
// 往右舉（全、半、關共用）。右邊的隊友要從後面跑上來：從他現在的位置算球要飛多久他才打得到，最多跟高球一樣久
const setRtSide = (p, s) => { const ct = vbCourt(), sg = Math.sign(ct && ct.lx) || 1; return !!ct && (toLocalOf(ct.c, s.x, s.z)[1] - toLocalOf(ct.c, p.x, p.z)[1]) * sg < -0.2; };   // s 在 p 的右邊（2 號位那邊）
// 往右是給誰：右攻在前排（和其他人數的場）＝2 號位；6 對 6 他輪到後排、前排右邊沒有人＝右後方給他打後排（量過：舉到 2 號位 18 球只打到 1 球，舉到右後方 19 球全中）
function setRtBack() {
  if (!VM.on || !VM.six || vmSmallCount() || (typeof vmRotSet === 'function' && vmRotSet())) return false; const me = vmMe(), o = (VM.team[vmTeamOf(me)] || []).find((id) => id && id !== me && VM.role[id] === 'OPP'); return !!o && !vm6Front(o);
}
const setRtName = () => (setRtBack() ? '後排 1 號位' : '2 號位'), setRtAt = () => (setRtBack() ? [3, -3] : [1, -3.3]);   // 名字、[離網, 往 4 號位那邊]
function setRtT() {
  if (setRtBack()) return 1.35;   // 從後排助跑：跟高球一樣久
  const ct = vbCourt(), T = VM.on && ct && VM.team[vmTeamOf(vmMe())]; if (!T) return 0; const sg = Math.sign(ct.lx) || 1; let d = 9;
  for (const id of T) { if (!id || id === vmMe() || (VM.six && !vm6Front(id))) continue; const q = vmPos(id); if (!q) continue; const [x, z] = vmW(q.x, q.z), [l, w] = toLocalOf(ct.c, x, z); d = Math.min(d, Math.hypot(l * sg - 1.4, w * sg + 3.3)); }
  return d > 8 ? 0 : Math.min(1.35, SET_RT + d / 3.6);
}
const SET_RT = 0.7;
function setRtHigh(p, fix) {   // 「半」：角度太平、右邊的隊友跑不到 → 舉高一點，落點不變
  const s = fix.spot; if (!s || s.name !== setRtName()) return; const T = setRtT(), d = Math.hypot(s.x - p.x, s.z - p.z), deg = Math.PI / 180;
  for (let a = fix.angle; a <= 80 * deg; a += deg) { const n = vbManualSetNeed(d, s.y - p.y, a); if (!n || n.rising) continue; if (n.T >= T || a + deg > 80 * deg) { if (a > fix.angle) { fix.angle = a; fix.speed = n.speed; } return; } }
}
// 「半」「關」點一下往右滑、右邊沒有人跳起來：點一下沒有力道可以說，照「全」那樣舉到 2 號位（以前會舉給左邊跳起來的人；照力道飛只有 1 公尺，沒人打得到）
function setRtTap(p) {
  const s = vbManualSetSpots(false).find((q) => q.name === setRtName()), d = s ? Math.hypot(s.x - p.x, s.z - p.z) : 0, angle = 57 * Math.PI / 180, n = s && vbManualSetNeed(d, s.y - p.y, angle); if (!n) return null;
  const f = { yaw: Math.atan2(p.x - s.x, p.z - s.z), speed: n.speed, angle, spot: s, dy: 0, dv: 0, low: false, lv: 0.25, hit: true, bands: [{ name: s.name, speed: n.speed }] }; setRtHigh(p, f); return f;
}
const setRawBody = () => (typeof pfCam === 'function' && pfCam()) || (typeof okCam === 'function' && okCam());   // 身體和畫面分開的鏡頭：轉身體，畫面不動
// 按下「舉」：從左邊開始。身體和畫面分開＝馬上到位（人的動作自己會順順轉過去）；第一人稱已經轉好了＝不動，還沒＝0.15 秒內轉完，手指拖的照樣加上去
function setRawStart() {
  const F = setRawFace(); if (!F) return false;
  if (setRawBody()) { if (walk.bodyYaw == null) walk.bodyYaw = walk.yaw; walk.yaw = F.yaw; walk.pitch = PF_C.set; return true; }
  if (!F.b || !VB.rawT || VB.rawT.b !== F.b) VB.rawT = setRawGo(F); VB.rawT.k = 25; return true;
}
const setRawGo = (F) => ({ b: F.b, k: 9, y: Math.atan2(Math.sin(F.yaw - walk.yaw), Math.cos(F.yaw - walk.yaw)), p: PF_C.set - walk.pitch });   // 第一人稱還要轉多少：一次算好、慢慢加上去，不會跟手指搶
// 第一人稱：跑到了就把畫面順順轉到左邊、抬到一般高球的高度，每一球只轉一次；轉好以後不再跟著球跑。回傳 true＝這一格不用再幫忙看球
function setRawTurn(dt) {
  if (!setRawOn()) return false; let R = VB.rawT; const F = walk.setAim ? null : setRawFace();
  if (F && F.b && (!R || R.b !== F.b)) { if (F.d > SET_RAW.nearFp) return false; R = VB.rawT = setRawGo(F); }
  if (!R || !(walk.setAim || (F && F.b === R.b))) return false;
  const e = 1 - Math.exp(-R.k * dt); walk.yaw += R.y * e; walk.pitch += R.p * e; R.y -= R.y * e; R.p -= R.p * e; return true;
}
// 照原樣飛；at＝剛好掉在哪個攻擊點旁邊（只拿來跳字、教學判斷、告訴隊友，球不會因此改）
function setRawFix(p, shot, recv) {
  const v = vbManualSetVel(shot.yaw, shot.angle, shot.speed); let at = null, best = 1.1;
  const fall = (y) => { const q = v.y * v.y + 19.6 * (p.y - y); return q > 0 ? (v.y + Math.sqrt(q)) / 9.8 : 0; };
  const S = vbManualSetSpots(recv); for (const s of S) { if (s.kind === 'quick') continue; const t = fall(s.y), d = t ? Math.hypot(p.x + v.x * t - s.x, p.z + v.z * t - s.z) : 9; if (d < best) { best = d; at = s; } }
  if (!at) for (const s of S) if (s.id) { const h = Math.hypot(v.x, v.z), t = h > 0.1 ? Math.hypot(s.x - p.x, s.z - p.z) / h : 9; if (t < 0.6 && Math.hypot(p.x + v.x * t - s.x, p.y + v.y * t - 4.9 * t * t - s.y, p.z + v.z * t - s.z) < 0.5) at = s; }   // 沒掉在別的點、又真的經過跳起來的隊友手邊＝給他
  return { yaw: shot.yaw, speed: shot.speed, angle: shot.angle, spot: null, at, hit: false, raw: true, dy: 0, dv: 0, low: false, lv: 0, bands: [] };
}
