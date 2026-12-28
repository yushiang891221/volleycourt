// ---------------------------------------------------------------- 電腦的起步、煞車（12-29，樣板一球「操作」）
// 使用者 12-28「無論手機電腦的操作更流暢」。量到：電腦按下去瞬間全速、放開瞬間停，像棋子；手機新手感有起步煞車
// 做法跟手機（11-y-phone-feel.js pfRun）一樣，但快一點：第一格就有一半多的速度，跑同一段路到停好慢不到 0.05 秒
//   只改腳下移動的速度；walk.vel（起跳高度、接球算不算在跑、送出去的資料）照舊是按鍵的速度。手機、樣板開關關著（正式站）完全不動
const PCR = { on: typeof VBSettings !== 'undefined' && !!VBSettings.sample && !matchMedia('(pointer: coarse)').matches, v: [0, 0], raw: null, at: -1e9, dt: 0, x: 0, z: 0, cmd: null };
const PCR_C = { kick: 0.55, acc: 45, brk: 70, turn: 200, plant: 120 };   // 第一格幾成速度、起步、煞車、換方向、邊接邊舉時站住（公尺／秒²）
function pcRun(vx, vz, dt) {   // 05-walk.js：站在地上走路時每格叫；回傳這一格真的速度，null＝照舊
  PCR.raw = null; if (!PCR.on || !(dt > 0) || !staGame()) return null;
  const now = performance.now(), P = PCR, C = PCR_C, s = Math.hypot(vx, vz); if (now - P.at > 250) { P.v = now - (walk.landT || -1e9) < 100 && s > 0.01 ? [vx, vz] : [0, 0]; P.cmd = null; } P.at = now;   // 剛從空中、撲救、暫停回來：不接著以前的速度；落地還按著方向＝直接跑，不多一段起步
  if (P.cmd) {   // 上一格被網子、別人擋住：往那邊的速度收掉，離開時不會黏住
    const l = Math.hypot(...P.cmd), g = l > 0.2 ? ((walk.x - P.x) * P.cmd[0] + (walk.z - P.z) * P.cmd[1]) / (l * l * P.dt) : 1; if (g < 0.5) { const k = Math.max(0, g); P.v = [P.v[0] * k, P.v[1] * k]; }
  }
  P.x = walk.x; P.z = walk.z; P.dt = dt; P.raw = [vx, vz];
  const R = VB.rcv; let [a, b] = P.v;
  if (s < 0.01 && R && R.go && !R.own) { P.v = [0, 0]; P.cmd = null; return null; }   // 接球輔助正在幫你走：不加煞車
  if (s > 0.01) { const lo = s * C.kick, h = Math.hypot(a, b); if (h < lo && a * vx + b * vz >= 0) { a = vx / s * lo; b = vz / s * lo; } }
  const dx = vx - a, dz = vz - b, d = Math.hypot(dx, dz), l = (s < 0.01 ? (walk.recv || walk.setAim ? C.plant : C.brk) : a * vx + b * vz < 0 ? C.turn : C.acc) * dt;
  P.v = d <= l ? [vx, vz] : [a + dx / d * l, b + dz / d * l]; P.cmd = [...P.v]; return [...P.v];
}
function pcRaw(vx, vz) { return PCR.raw && (vx || vz) ? [vx - PCR.v[0] + PCR.raw[0], vz - PCR.v[1] + PCR.raw[1]] : [vx, vz]; }   // 鞋子「唧」照按鍵的速度算，跟以前一樣
