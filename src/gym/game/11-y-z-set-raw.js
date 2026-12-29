// ---------------------------------------------------------------- 手機：舊舉球・沒有輔助（12-30，只有測試站，給使用者比較用）
// 使用者 12-30（總機轉來）：「如果舉球用舊版的但是你轉到哪就是舉哪沒有輔助呢?」「舊版其實就是可以滑稈上下是高度 左右是舉的面向對吧 我覺得這個可以 然後不要幫玩家自動到位這樣」
//   按住「舉」：左右＝方向、上下＝高低、按多久＝力道，球就照這樣飛；不轉向 4 號位、不修方向力道角度、不自動跑到球下。
//   留著：手碰得到球的範圍、早放開記住、時機放寬、點一下給跳起來的隊友。第三下照舊自動過網。他選好以後不用的話整個檔拿掉（搜 setRaw）
const setRawOn = () => typeof PHONE_VIEW !== 'undefined' && !!PHONE_VIEW && !!VBSettings.setRaw;
// 照原樣飛；at＝剛好掉在哪個攻擊點旁邊（只拿來跳字、教學判斷、告訴隊友，球不會因此改）
function setRawFix(p, shot, recv) {
  const v = vbManualSetVel(shot.yaw, shot.angle, shot.speed); let at = null, best = 1.1;
  const fall = (y) => { const q = v.y * v.y + 19.6 * (p.y - y); return q > 0 ? (v.y + Math.sqrt(q)) / 9.8 : 0; };
  const S = vbManualSetSpots(recv); for (const s of S) { if (s.kind === 'quick') continue; const t = fall(s.y), d = t ? Math.hypot(p.x + v.x * t - s.x, p.z + v.z * t - s.z) : 9; if (d < best) { best = d; at = s; } }
  if (!at) for (const s of S) if (s.id) { const h = Math.hypot(v.x, v.z), t = h > 0.1 ? Math.hypot(s.x - p.x, s.z - p.z) / h : 9; if (t < 0.6 && Math.hypot(p.x + v.x * t - s.x, p.y + v.y * t - 4.9 * t * t - s.y, p.z + v.z * t - s.z) < 0.5) at = s; }   // 沒掉在別的點、又真的經過跳起來的隊友手邊＝給他
  return { yaw: shot.yaw, speed: shot.speed, angle: shot.angle, spot: null, at, hit: false, raw: true, dy: 0, dv: 0, low: false, lv: 0, bands: [] };
}
