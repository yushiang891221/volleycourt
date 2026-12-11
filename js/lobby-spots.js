// 大廳等待畫面的站位（2026-11-30 使用者：要真的像多人連線時站在球場上，不是把隊友縮小貼上去）
// 座標跟遊戲裡的球場一樣，單位公尺：原點＝球場正中央、球網在 x＝0、底線在 x＝-9、邊線在 z＝±4.5。畫面右邊是 +z。
// 這裡只有計算（不碰畫面），js/lobby-court.js 畫 3D、js/lobby-ranked.js 放名牌都用同一份，tests/verify-web027.cjs 也直接測。

// 背景照片 assets/img/lobby-net.jpg 是用這台鏡頭拍的：換照片時這裡的數字要一起換，不然腳會浮起來
export const SHOT = { x: -12, y: 1.4, tx: 0, ty: 1.4, fov: 50, aspect: 16 / 9, posY: 0.85 };   // posY＝CSS background-position 的上下百分比（css/lobby-ranked.css 的 85%）。2026-12-01 使用者：整體往上一點、腳不要被擋 → 鏡頭改平視（以前往上看，ty 2）、多露一點地板（以前 60%）
const PERSON = 1.86, LABEL_Y = 2, CHEST_Y = 1;   // 人高、名牌離地高度、空位「＋」離地高度

// [x, z]：第一個是自己，其餘照隊友順序
export const SPOTS = {
  '2v2': [[-7.5, -0.9], [-7.1, 1]],
  '6v6': [[-7.4, 0], [-6.5, -1.55], [-6.5, 1.3], [-5.8, -2.9], [-5.5, 2.8], [-5.2, -4.4]],   // V 字隊形：自己最前面中間，其他人往兩側後方站
};

// ---- 等待時的姿勢（2026-11-30 使用者：隊友隨機搭肩站在一起、盤腿坐地上、拿球站著；AI 和玩家加入都一樣）
// memory：每個人抽到的姿勢（Map，離開就忘掉），重畫時不會一直換。自己也一起抽。
//   搭肩要兩個站在旁邊的人：其中一個抽到就一起搭；旁邊沒人就改成拿球。坐姿：盤腿、抱膝、張腿坐（2026-12-07 使用者：側坐撐地拿掉）
export const SIT_TYPES = ['cross', 'hug', 'wide'];
const NEXT = { '6v6': [[1, 3], [2, 4], [0, 1], [0, 2], [3, 5]], '2v2': [[0, 1]] };
export function assignStances(ids, memory, mode, rnd = Math.random) {
  for (const id of [...memory.keys()]) if (!ids.includes(id)) memory.delete(id);
  for (const id of ids) if (!memory.has(id)) { const k = rnd(); memory.set(id, k < 0.3 ? 'arm' : k < 0.7 ? SIT_TYPES[Math.min(2, Math.floor((k - 0.3) * 7.5))] : k < 0.9 ? 'ball' : 'stand'); }
  const list = ids.map((id) => ({ type: memory.get(id) }));
  for (const [a, b] of NEXT[mode] || []) {
    if (!list[a] || !list[b] || list[a].mate != null || list[b].mate != null || (list[a].type !== 'arm' && list[b].type !== 'arm')) continue;
    list[a] = { type: 'arm', mate: b }; list[b] = { type: 'arm', mate: a };
  }
  return list.map((s) => (s.type === 'arm' && s.mate == null ? { type: 'ball' } : s));
}
const REACH = { cross: 0.5, hug: 0.75, wide: 1.05 };   // 坐著時腿比髖往前（往鏡頭）伸多遠（公尺）：腳也要留在畫面裡
const SIT_LABEL_Y = 1.12, PAIR_GAP = 0.56;   // 坐著時名牌的高度、搭肩的兩個人相隔多遠

const DEG = Math.PI / 180, pitch = Math.atan2(SHOT.ty - SHOT.y, SHOT.tx - SHOT.x), tan = Math.tan((SHOT.fov / 2) * DEG);

// 2026-12-10 使用者：大廳改成自己很大的特寫（像手遊大廳），人越多鏡頭越遠。
//   做法＝把照片連同 3D 一起放大（等於換長鏡頭），透視不變、腳還是踩在照片的地板上。
//   z＝放大倍數；(fx, fy, fz)＝要對準的球場位置（公尺）；(sx, sy)＝它要出現在畫面哪裡（0～1）。z＝1 就是原本的樣子
export const ZOOM = { z: 1, fx: -7.5, fy: 1, fz: 0, sx: 0.5, sy: 0.5 };
function baseView(W, H) {
  const ph = Math.max(H, W / SHOT.aspect), pw = ph * SHOT.aspect;
  return { pw, ph, x: (pw - W) / 2, y: (ph - H) * SHOT.posY };
}
// 照片用 background-size: cover 鋪滿 W×H 時（再照 ZOOM 放大），整張照片多大、左上角被裁掉多少
export function coverView(W, H) {
  const v0 = baseView(W, H), Z = ZOOM.z; if (!(Z > 1.001)) return v0;
  const f = projWith(v0, ZOOM.fx, ZOOM.fy, ZOOM.fz), px = f.x + v0.x, py = f.y + v0.y, pw = v0.pw * Z, ph = v0.ph * Z;
  const k = Math.min(1, (Z - 1) / 0.3);   /* 剛開始放大時從畫面中間放大，慢慢改成對準目標：拉近拉遠的動畫才連續 */
  const x = ((v0.x + W / 2) * Z - W / 2) * (1 - k) + (px * Z - ZOOM.sx * W) * k, y = ((v0.y + H * SHOT.posY) * Z - H * SHOT.posY) * (1 - k) + (py * Z - ZOOM.sy * H) * k;
  return { pw, ph, x: Math.max(0, Math.min(pw - W, x)), y: Math.max(0, Math.min(ph - H, y)) };
}
// 球場上的一點（公尺）→ 畫面上的位置（px，左上角是 0,0）
export function project(x, y, z, W, H) { return projWith(coverView(W, H), x, y, z); }
function projWith(v, x, y, z) {
  const dx = x - SHOT.x, dy = y - SHOT.y;
  const depth = dx * Math.cos(pitch) + dy * Math.sin(pitch), up = -dx * Math.sin(pitch) + dy * Math.cos(pitch);
  return { x: (0.5 + z / depth / (2 * tan * SHOT.aspect)) * v.pw - v.x, y: (0.5 - up / depth / (2 * tan)) * v.ph - v.y, scale: v.ph / (2 * tan * depth) };   // scale＝那個距離 1 公尺是幾 px
}

// 每個站位的球場座標＋畫面位置。視窗太窄時把兩側的人往中間收、下面被擋住時整隊往球網退，所有人都完整看得到。
//   inset：left／right＝左右被隊友卡片（手機）、積分賽卡片擋住的寬度、bottom＝下面被擋住的高度、center＝只有一個人時站到沒被擋住的區域中間（手機）
export function spotLayout(mode, W, H, { count = Infinity, left = 0, right = 0, bottom = 0, center = false, stances = [], noBack = false } = {}) {
  const base = (SPOTS[mode] || SPOTS['2v2']).slice(0, count);
  if (!(W > 0 && H > 0) || !base.length) return [];
  let back = 0;
  const nearest = Math.min(...base.map((p, i) => p[0] - (REACH[stances[i]?.type] || 0.15)));   // 最靠近鏡頭的腳
  while (!noBack && back < 5 && project(nearest + back, 0, 0, W, H).y > H - bottom - 12) back += 0.05;   /* noBack＝特寫：腳可以切掉，不用整隊往後退 */
  const at = base.map(([x, z]) => [x + back, z]), half = 0.36;   // 一個人的半寬（公尺）
  if (center && at.length === 1) {
    const s = project(at[0][0], 0, 0, W, H); at[0][1] = ((left + W - right) / 2 - s.x) / s.scale;
  } else {
    let kl = 1, kr = 1;
    for (const [i, [x, z]] of at.entries()) {
      const c = project(x, 0, 0, W, H), need = (Math.abs(z) + half + (SIT_TYPES.includes(stances[i]?.type) ? 0.55 : 0)) * c.scale;   /* 坐著的人腿往旁邊伸：多留一點 */
      if (z < 0) kl = Math.min(kl, Math.max(0.2, (c.x - left - 8) / need)); else if (z > 0) kr = Math.min(kr, Math.max(0.2, (W - right - 8 - c.x) / need));
    }
    for (const p of at) p[1] *= p[1] < 0 ? kl : kr;
  }
  stances.forEach((s, i) => {   // 搭肩的兩個人靠在一起（站到兩個站位中間）
    if (s.mate == null || s.mate < i || !at[i] || !at[s.mate]) return;
    const a = at[i], b = at[s.mate], sg = Math.sign(b[1] - a[1]) || 1;
    if (i === 0) { b[0] = a[0]; b[1] = a[1] + sg * PAIR_GAP; return; }   // 跟自己搭肩：隊友走過來，自己的位置不動
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    a[0] = b[0] = x; a[1] = z - (sg * PAIR_GAP) / 2; b[1] = z + (sg * PAIR_GAP) / 2;
  });
  return at.map(([x, z], i) => {
    const foot = project(x, 0, z, W, H), head = project(x, SIT_TYPES.includes(stances[i]?.type) ? SIT_LABEL_Y : LABEL_Y, z, W, H), chest = project(x, CHEST_Y, z, W, H);
    return { x, z, px: head.x, headY: head.y, chestX: chest.x, chestY: chest.y, footX: foot.x, footY: foot.y, height: PERSON * foot.scale };
  });
}
