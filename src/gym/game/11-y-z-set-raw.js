// ---------------------------------------------------------------- 手機：舊舉球・沒有輔助（12-30，只有測試站，給使用者比較用）
// 使用者 12-30（總機轉來）：「如果舉球用舊版的但是你轉到哪就是舉哪沒有輔助呢?」「舊版其實就是可以滑稈上下是高度 左右是舉的面向對吧 我覺得這個可以 然後不要幫玩家自動到位這樣」
//   按住「舉」：左右＝方向、上下＝高低、按多久＝力道，球就照這樣飛；不修方向力道角度、不自動跑到球下。
//   12-30 又說：「應該說跑上來就會自動面左 然後再開始無輔助自己調」→ 自己跑到球下時人先面向 4 號位（還沒按之前），按下去從那裡開始；按著以後不再幫忙轉
//   留著：手碰得到球的範圍、早放開記住、時機放寬、點一下給跳起來的隊友。第三下照舊自動過網。他選好以後不用的話整個檔拿掉（搜 setRaw）
const setRawOn = () => typeof PHONE_VIEW !== 'undefined' && !!PHONE_VIEW && !!VBSettings.setRaw;
// 輪到我舉第二球：該站的位置（x、z）、離多遠（d）、面向 4 號位是哪個方向（yaw）。從「球到手上的地方」算，邊跑方向不會變
//   球本來就掉在 4 號位旁邊（1.5 公尺內）：左邊沒有人可以給 → 改面向 3 號位。接發球、第三下、救標誌桿外側、舉進籃框：回傳 null，照舊
const SET_RAW = { near: 1.5, nearFp: 0.9, side: 1.5 };   // 第三人稱離該站的位置 1.5 公尺就開始轉（只有身體轉，畫面不動）；第一人稱畫面會跟著轉，等到 0.9 公尺才轉，跑步方向才不會歪
function setRawFace() {
  if (!setRawOn()) return null; const L = vbManualSetLanding(), n = L || vbManualSetBall(); if (vbManualSetPhase(n && n.b) !== 'set') return null;
  const S = vbManualSetSpots(false), at = (k) => S.find((s) => s.name === k), p = L || vbManualSetHand(); let s = at('4 號位'); if (!s) return null;
  if (Math.hypot(s.x - p.x, s.z - p.z) < SET_RAW.side) s = at('3 號位') || s;
  return { b: L ? L.b : null, x: p.x, z: p.z, d: L ? L.d : 99, yaw: Math.atan2(p.x - s.x, p.z - s.z) };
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
