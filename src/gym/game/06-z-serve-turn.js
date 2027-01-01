// ---- 發球：亮格子＋拋出後轉線（12-31 使用者「選定落點的指標做得更直觀更好看」「會不會有機會能夠轉線」「如果球速太快能轉線的幅度越小？」→ 看圖選「甲 亮格子」「一 可以轉線」，「照這樣做」）
//   拿著球：左右、深淺都能選（06-interact.js 的 vbServeAim）
//   拋出後、助跑、跳起來、空中蓄力：只剩左右，深淺鎖住；身體和鏡頭不動，只有落點在地上左右滑（跟攔網移手一樣）
//   放開「扣」（電腦放開左鍵）揮手那一刻：鎖住。球離手後不能動，格子收掉、換原本的落點圈
//   身體朝原本的方向 → 對面從身體看不出你轉了線
// 轉多少照「這一球會多快」連續變：站發、飄球 3 公尺，普通跳發約 1.2，全力約 0.7。空中蓄力越滿，範圍即時縮小
//   原本說好先抓跳發 2 和 1；量出來對「會看身體先靠過去」的人，直接得分會多 3～13 個百分點 → 照說好的縮小，縮完最多約 3 個
const SRT = {
  max: 3, min: 0.7, v0: 13, v1: 27, pow: 2,   // 左右各最多幾公尺：球速 13 m/s 以下＝3、27 以上＝0.7，中間連續（越快縮得越多）
  sweep: 0.3,                            // 從一邊滑到另一邊幾秒
  err: 0.15,                             // 轉 1 公尺，落點誤差多多少（serveLaunch 的 err，之後乘 0.6）
  line: 4.2, ant: 4.25,                  // 最多滑到離中線 4.2 公尺（邊線 4.5 內）、過網點在標誌桿裡 → 用力滑到底不會自己滑出界，壓線的風險在誤差
  px: 0.05, dead: 6, deadG: 14,          // 手機：手指 1 像素幾公尺；按下去先滑 6 像素才算（開著陀螺儀時 14，才不會跟轉手機打架）
  mouse: 0.5, deg: 0.25, slow: 4,        // 滑鼠：拿著球轉頭的一半（範圍小，照原本的會一碰就到底）；轉手機：1 度＝0.25 公尺，每秒 4 度以下是手抖不算
  skip: 0.3,                             // 滑鼠、轉手機、拖畫面：拋出後先動 0.3 公尺以上才算（抬頭看球時不小心碰到不算）
  slid: 0.35,                            // 算數的滑動累積超過 0.35 公尺＝真的滑過（提示的字收掉）
  still: 0.07, shake: 0.4,               // 放開前 0.07 秒內只動了 0.4 公尺以下＝手指放開的晃動，用晃之前的位置
};
const srtReach = (v) => SRT.min + (SRT.max - SRT.min) * Math.pow(clamp((SRT.v1 - v) / (SRT.v1 - SRT.v0), 0, 1), SRT.pow);
// 這一球現在打出去會多快 → 左右能轉幾公尺。矮拋（飄球）和站著打＝3；高拋＝照現在的蓄力算跳發的球速（起跳前先當成點一下的力道，才不會一起跳就突然縮）
function srtRange(s) {
  if (!s.spin || typeof jumpServePower !== 'function') return SRT.max;
  const c = walk.charge ? Math.min(CHG.max, walk.charge.t / CHG.full) : 0; s.tn.c = Math.max(s.tn.c, Math.min(c, CHG.sw0));   // 蓄過頭球速會掉，範圍不跟著變回來
  const vy = (walk.air && s.auto && s.auto.vy) || s.vy || 4.5, y = EYE + 0.75 + (vy * vy) / (2 * JUMP_G);
  return srtReach(jumpServePower({ toss: s.k, y, early: 0, q: 1, C: vbChargeOf(s.tn.c) }).spd);
}
// 正在發球、還能轉線 → 這顆球（walk.jserve）；其他時候 null
function srtNow() {
  const s = walk.jserve; if (!s || s.hit || s.swung || s.lock || !s.aim || !s.aim.court || (typeof RP !== 'undefined' && RP.on)) return null;
  if (!s.tn) {
    const a = s.aim, c = a.court, [, z0] = toLocalOf(c, walk.x, walk.z), [, z1] = toLocalOf(c, walk.x + Math.cos(walk.yaw), walk.z - Math.sin(walk.yaw));
    s.tn = { base: a, side: Math.sign(z1 - z0) || 1, d: Math.hypot(a.tx - walk.x, a.tz - walk.z), want: 0, at: 0, R: SRT.max, lo: -SRT.max, hi: SRT.max, c: 0, raw: 0, mv: 0, h: [], touch: false, fg: false };   // side＝往右是球場的哪一邊
  }
  return s;
}
function srtAdd(m, touch, skip = true) {   // 落點往右 m 公尺（畫面的右邊）
  const s = srtNow(); if (!s) return false;
  const T = s.tn; if (skip) { const a = T.raw; T.raw += m; const cut = (x) => Math.sign(x) * Math.max(0, Math.abs(x) - SRT.skip); m = Math.abs(a) >= SRT.skip ? m : cut(T.raw); if (Math.abs(a) >= SRT.skip) T.raw = a; }   // 過了一次就不再扣
  T.mv += m; if (Math.abs(T.mv) > SRT.slid) s.slid = true;   // 真的在滑（滑到底、範圍很小也算）
  T.want = clamp(T.want + m * T.side, T.lo, T.hi); T.touch = !!touch; return true;
}
const srtRad = (r) => { const s = srtNow(); return !!s && srtAdd(-r * s.tn.d * SRT.mouse, false); };   // 轉滑鼠（r＝往左幾弧度）
const srtPx = (dx) => srtAdd(dx * SRT.px, true);   // 手機右半邊拖
function srtGyro(v, dt) { const s = srtNow(); if (!s) return false; if (!s.tn.fg) srtAdd(-Math.sign(v) * Math.max(0, Math.abs(v) - SRT.slow) * dt * SRT.deg, true); return true; }   // 轉手機（v＝往左每秒幾度）；這一下已經用手指滑了就不算
// 按著「扣」左右滑：dx＝離按下去的地方幾像素。gy＝陀螺儀開著
function srtPull(p, dx, gy) {
  const s = srtNow(); if (!s) return false;
  const D = gy ? SRT.deadG : SRT.dead, x = Math.sign(dx) * Math.max(0, Math.abs(dx) - D); if (gy && x) s.tn.fg = true;
  if (p.srt !== s) { p.srt = s; p.srx = 0; } if (x !== p.srx) { srtAdd((x - p.srx) * SRT.px, true, false); p.srx = x; } return true;
}
// 左右還能滑到哪：範圍、邊線、標誌桿三個取最小
function srtLimit(T, R, lx, lz) {
  const b = T.base, side = (g) => {
    let m = Math.min(R, Math.max(0, SRT.line - g * b.tlz));
    if (!b.ant) { const kz = Math.abs(lx) / (Math.abs(lx) + b.depth); if (kz > 0.05) m = Math.min(m, Math.max(0, g * (lz + (g * SRT.ant - lz) / kz - b.tlz))); }
    return m;
  };
  return [-side(-1), side(1)];
}
function srtAim(T) {
  const b = T.base, [lx, lz] = toLocalOf(b.court, walk.x, walk.z), tlz = b.tlz + T.at, [tx, tz] = toWorldOf(b.court, -b.sg * b.depth, tlz), kz = lx / (lx + b.sg * b.depth), ant = Math.abs(T.at) > 0.02 ? Math.abs(lz + (tlz - lz) * kz) > 4.5 - BALL_R : b.ant;
  return { ...b, tx, tz, tlz, ant, inside: b.depth <= 9 && Math.abs(tlz) <= 4.5 && !ant, turn: Math.abs(T.at), lo: b.tlz + T.lo, hi: b.tlz + T.hi, tossed: true };
}
// 每格（updateJumpServe 呼叫）：範圍跟著球速縮、落點平順地滑過去
function srtStep(dt) {
  const s = srtNow(); if (!s) return; const T = s.tn, [lx, lz] = toLocalOf(T.base.court, walk.x, walk.z);
  T.R += (srtRange(s) - T.R) * (1 - Math.exp(-dt * 14));
  [T.lo, T.hi] = srtLimit(T, T.R, lx, lz); T.want = clamp(T.want, T.lo, T.hi);
  const v = Math.max(4, (T.hi - T.lo) / SRT.sweep) * dt; T.at += clamp((T.want - T.at) * (1 - Math.exp(-dt * 24)), -v, v);
  if (Math.abs(T.want - T.at) < 0.005) T.at = T.want;
  const now = performance.now(); T.h.push([now, T.want]); while (T.h.length > 2 && now - T.h[1][0] > SRT.still * 1000) T.h.shift();
  s.aim = srtAim(T);
}
// 1-1 使用者「有人反應原本抬頭看球的方式比較好 但這樣就不能轉線了」→ 先做成「滑了才把鏡頭放低看地上的黃條」
//   手機第一人稱放低以後球跑出畫面（高拋 1.5 秒裡有 1.1 秒看不到）→ 使用者「抬視角之後一樣有發球轉線的線在空中來提示」「四種都改 操作一致」：
//   鏡頭從拋球到打到球都看球，滑不滑都一樣；轉線的線畫在空中、球的下面（srtBar）
//   每次拋出後留一行短字，滑了就收掉；有三次發球真的滑過就不再說
const srtSeen = (n) => { try { if (n != null) localStorage.setItem('vb.srvturn2', n); return +localStorage.getItem('vb.srvturn2') || 0; } catch (e) { return 9; } };
const srtKnow = () => { const s = walk.jserve; if (s && s.knew) return; if (s) s.knew = true; if (srtSeen() < 3) srtSeen(srtSeen() + 1); };   // 這一球滑過了
function srtTip() {
  const s = walk.jserve; if (!s || s.hit || s.swung || s.lock || s.t < JS_REL || !VM.on || !s.aim?.court || (typeof SRVT !== 'undefined' && SRVT) || (typeof TEACH !== 'undefined' && TEACH?.on)) return '';
  if (s.tip == null) s.tip = srtSeen() < 3;
  if (s.slid) { srtKnow(); s.tip = false; }
  return !s.tip ? '' : coarse() || document.body.classList.contains('touch-ui') ? '左右滑可以換線' : '左右移滑鼠可以換線';
}
// 快打到球時視線轉回前方，但球不能跑出畫面：第一人稱最多只轉到球還在畫面上緣裡面 12 度
function srtBack(up) { return Math.max(0.12, tpActive() ? 0 : Math.min(1.05, up - camera.fov * Math.PI / 360 + 0.21)); }
// 空中的轉線線：中間＝沒轉，圓點＝現在轉到哪，兩頭＝最多到哪（蓄力越滿越短）。跟著球走、一直在球的下面；揮手後定住，打到球就收掉
//   藍色那段＝發球課要滑進去的地方（SRVT.zone＝[從, 到]，球場左右）
function srtBar() {
  const s = walk.on && walk.jserve, T = s && !s.hit && s.t >= JS_REL && s.aim?.court && !RP.on ? s.tn : null; let el = VB.srtBar;
  if (!T) { if (el) el.hidden = true; return; }
  if (!el) {
    el = VB.srtBar = document.createElement('div'); el.className = 'srt-bar'; el.innerHTML = '<i></i><u></u><b></b>'; $('walk-ui').appendChild(el); }
  if (!s.call) { s.call = true; $('vm-call').hidden = true; }   // 球一離手就收掉「輪到你發球」大字，不然會蓋住球
  const p = vbScreen(s.ball.position), { ui } = viewBox(); if (p) el._p = p; const q = p || el._p; if (!q) { el.hidden = true; return; }
  const k = Math.min(ui.width * 0.28, 420) / (SRT.max * 2), g = T.side, [bar, zone, dot] = el.children, z = typeof SRVT !== 'undefined' && SRVT && SRVT.zone, at = (v) => (v * g * k).toFixed(1), put = (o, a, b) => { o.style.left = Math.min(a * g * k, b * g * k).toFixed(1) + 'px'; o.style.width = (Math.abs(b - a) * k).toFixed(1) + 'px'; };
  el.hidden = false; el.classList.toggle('off', !s.aim.inside); el.classList.toggle('dim', !(z && SRVT.ph === 'turn') && (!!s.swung || s.ball.position.y - vbHand(true).y < 0.14 * (9.8 * (s.t - JS_REL - (s.z || 0)) - s.v0.y)));   // 再 0.14 秒到手：變淡，不擋手和球（停住教換線時要清楚）
  el.style.transform = `translate(${clamp(q.x, 90, ui.width - 90).toFixed(1)}px, ${clamp(q.y + q.r + 24, 64, ui.height - 36).toFixed(1)}px)`;
  put(bar, T.lo, T.hi); dot.style.transform = `translateX(${at(T.at)}px)`; zone.hidden = !z;
  if (z) { const c = (v) => clamp(v - T.base.tlz, T.lo, T.hi); put(zone, c(z[0]), c(z[1])); }
}
// 力道條不要蓋住對面場地：會蓋到就移到場地外側（右撇子往右、左撇子往左）
function srtClear(x, y, el, R) {
  const s = walk.jserve, a = s && !s.hit && s.aim; if (!a?.court || !(typeof pfCam === 'function' && pfCam())) return x;   // 只有手機第三人稱的鏡頭看得到對面場地，要讓開；其他的抬頭看球，力道條在原本的位置
  const w = el.offsetWidth || 32, h = el.offsetHeight || 178, left = myLeft(); y = clamp(y, 40, R.height - h - 14); let e = left ? 9e9 : -9e9, t = 9e9, b = -9e9;
  for (const d of [3, 9]) for (const z of [-4.5, 4.5]) {
    const [X, Z] = toWorldOf(a.court, -a.sg * d, z), v = new THREE.Vector3(X, 0, Z).project(camera); lensNdc(v); if (v.z > 1) return x;
    const px = (v.x * 0.5 + 0.5) * R.width, py = (-v.y * 0.5 + 0.5) * R.height; e = left ? Math.min(e, px) : Math.max(e, px); t = Math.min(t, py); b = Math.max(b, py);
  }
  return y > b + 6 || y + h < t - 10 ? x : left ? Math.min(x, e - w - 16) : Math.max(x, e + 16);
}
// 揮手那一刻：落點定住。手機：手指放開時的小晃動不算
function srtLock() {
  const s = srtNow(); if (!s) return; const T = s.tn, w = T.h.length ? T.h[0][1] : T.want;
  if (T.touch && w !== T.want && Math.abs(T.want - w) < SRT.shake && Math.abs(T.at - w) < SRT.shake) T.at = clamp(w, T.lo, T.hi);
  s.aim = srtAim(T); s.lock = true;
}

// ---- 亮格子：對面半場 3～9 公尺分 6 格（左中右 × 深淺），瞄哪格亮哪格，圓點＝準確的落點；瞄 3 公尺線前面的短球就亮前面那一格
//   只畫在自己畫面、平貼地板（使用者：不要看板、不要空中箭頭、不要花俏），球員照樣站在格子上面。全部放同一張網格，一次畫完
//   拋出後亮的那一格收成一條粗黃條＝現在左右能滑到的範圍，兩頭立起來的短邊＝最多到這裡，蓄力越滿縮越短
//   1-1 使用者「在正式站上沒有看到可以轉線的發球」「他們沒有看到轉線的線」：以前是米白短線，跟球場白線混在一起、又被圓點整個蓋住
//     → 換成跟落點圈同一個黃、粗細照畫面算（再遠再扁都一樣粗）、拋出後圓點縮小、整個半場先墊一片深色。青綠試過：體育館場外的地就是青綠，會混在一起
const SGR = { n: 20, y: 0.022, thick: 0.01, ...Object.fromEntries(Object.entries(AIM_C).map(([k, v]) => [k, new THREE.Color(v).toArray()])), ring: new THREE.Color('#F2B705').toArray() };   // 顏色跟落點圈同一組
function srvDotTex(ok) {
  const id = 'dot' + +ok; if (AIM_TEX[id]) return AIM_TEX[id];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), C = S / 2;
  for (const [r, col] of [[122, AIM_C.ink], [104, ok ? AIM_C.cream : AIM_C.grey], [52, AIM_C.ink], [34, ok ? AIM_C.sun : AIM_C.greyD]]) { c.beginPath(); c.arc(C, C, r, 0, Math.PI * 2); c.fillStyle = col; c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return (AIM_TEX[id] = t);
}
function srvGridMake() {
  if (VB.srvGrid) return VB.srvGrid;
  const geo = new THREE.BufferGeometry(), n = SGR.n, ix = []; for (let i = 0; i < n; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  geo.setIndex(ix); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 16), 4));
  const base = { transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true };
  const cells = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ ...base, vertexColors: true, ...FLOOR_PO })); cells.renderOrder = 2; cells.frustumCulled = false; cells.raycast = () => {};
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ ...base, map: srvDotTex(true), ...FLOOR_PO })); dot.rotation.x = -Math.PI / 2; dot.renderOrder = 3; dot.raycast = () => {};
  const geo2 = new THREE.BufferGeometry(); geo2.setIndex(geo.index); geo2.setAttribute('position', geo.attributes.position); geo2.setAttribute('color', geo.attributes.color);   // 透出來的那一份：同一組點，只畫黃條那幾塊
  const see = new THREE.Mesh(geo2, Object.assign(cells.material.clone(), { depthTest: false, opacity: 0.55 })), dotSee = new THREE.Mesh(dot.geometry, Object.assign(dot.material.clone(), { depthTest: false, opacity: 0.55 })); for (const m of [see, dotSee]) { m.renderOrder = 30; m.frustumCulled = false; m.visible = false; m.raycast = () => {}; } dotSee.renderOrder = 31; dotSee.rotation.copy(dot.rotation);
  const gc = new THREE.Group(), gd = new THREE.Group(); gc.matrixAutoUpdate = false; gc.add(cells, see); gd.add(dot, dotSee);
  const g = new THREE.Group(); g.add(gc, gd); g.visible = false; scene.add(g); return (VB.srvGrid = Object.assign(g, { cells, dot, gc, gd, see, dotSee }));
}
function srvGrid(a) {
  if (!a || !a.court) { if (VB.srvGrid) VB.srvGrid.visible = false; return; }
  const g = srvGridMake(), c = a.court, sg = -a.sg, P = g.cells.geometry.attributes.position, K = g.cells.geometry.attributes.color; let q = 0; g.visible = true;
  { const [ox, oz] = toWorldOf(c, 0, 0), [ax, az] = toWorldOf(c, sg, 0), [bx, bz] = toWorldOf(c, 0, 1); g.gc.matrix.set(ax - ox, 0, bx - ox, ox, 0, 1, 0, 0, az - oz, 0, bz - oz, oz, 0, 0, 0, 1); g.gc.matrixWorldNeedsUpdate = true; }   // x＝離網幾公尺（對面那邊）、z＝左右
  const quad = (x0, x1, z0, z1, col, o, up = 0) => { for (let i = 0; i < 4; i++) { P.setXYZ(q * 4 + i, i < 2 ? x0 : x1, SGR.y + (i < 2 ? 0 : up), i % 2 ? z1 : z0); K.setXYZW(q * 4 + i, col[0], col[1], col[2], o); } q++; };
  const Y = vbDirect() ? SGR.ring : RING_PC[0], tn = a.tossed && a.hi - a.lo > 0.05;   // 黃＝跟落點圈同一個（電腦最後的調色會洗淡，給反算過的）
  const ok = a.inside, line = ok ? SGR.cream : SGR.grey, W = 0.045, X = 0.12;   // 橫線粗一點：從底線看過去是扁的
  const soft = mapSoft(), lo = soft ? 0.8 : 0.55; quad(3, 9, -4.5, 4.5, SGR.ink, soft ? 0.3 : 0.26);   // 墊一片淡淡的深色：跟球場的線、地板分得開（沙、雪、水面很亮又花，更需要）
  if (!tn) { quad(6 - X, 6 + X, -4.5, 4.5, line, lo); quad(3, 9, -1.5 - W, -1.5 + W, line, lo); quad(3, 9, 1.5 - W, 1.5 + W, line, lo); }   // 米白格線跟球場白線很像，拋出後用不到了就收掉
  if (ok && !tn) {   // 拋出後格子收掉，把亮的讓給能轉的範圍
    const x0 = a.depth >= 6 ? 6 : a.depth >= 3 ? 3 : 0.3, x1 = a.depth >= 6 ? 9 : a.depth >= 3 ? 6 : 3, zi = clamp(Math.floor((a.tlz + 4.5) / 3), 0, 2), z0 = -4.5 + zi * 3, z1 = z0 + 3;
    quad(x0, x1, z0, z1, Y, 0.88);
    quad(x0, x0 + X * 2, z0, z1, Y, 0.95); quad(x1 - X * 2, x1, z0, z1, Y, 0.95); quad(x0, x1, z0, z0 + W * 2, Y, 0.95); quad(x0, x1, z1 - W * 2, z1, Y, 0.95);
  }
  const d = Math.hypot(camera.position.x - a.tx, camera.position.z - a.tz), tilt = Math.max(0, 0.35 - Math.atan2(camera.position.y, d));
  const s = clamp(d * 0.085, 0.5, 1.45) * (tn ? 0.62 : 1);
  let up = 0; const q0 = q;
  if (tn) {   // 左右能滑到哪：u＝畫面高度的 1% 多一點在那個距離是幾公尺；圓點最多滑到貼著兩頭的短邊（短邊不畫到邊線外）
    const u = 2 * Math.tan(camera.fov * Math.PI / 360) * d * SGR.thick, k = Math.sin(clamp(Math.atan2(camera.position.y, d) + tilt, 0.35, 1.5)), h = clamp(u / 2 / k, 0.07, 0.6), H = h * 1.6, b = u * 0.55, i = u * 0.18, r = s * 0.42;
    const e = Math.max(4.5, Math.abs(a.tlz)), lo = Math.max(a.lo - r, -e), hi = Math.min(a.hi + r, e), bar = (x, z0, z1, col, o, m) => quad(a.depth - x - m / k, a.depth + x + m / k, z0 - m, z1 + m, col, o, 2 * (x + m / k) * Math.sin(tilt)), col = ok ? Y : SGR.grey;
    bar(h, lo, hi, SGR.ink, 0.95, i); bar(H, lo - b, lo, SGR.ink, 0.95, i); bar(H, hi, hi + b, SGR.ink, 0.95, i);
    up = h * Math.sin(tilt); bar(h, lo, hi, col, 1, 0); bar(H, lo - b, lo, col, 1, 0); bar(H, hi, hi + b, col, 1, 0);
  }
  P.needsUpdate = K.needsUpdate = true; g.cells.geometry.setDrawRange(0, q * 6);
  if (g.dotOk !== ok) { g.dotOk = ok; g.dot.material.map = srvDotTex(ok); g.dot.material.needsUpdate = true; }
  g.dot.scale.setScalar(s); g.gd.position.set(a.tx, 0.03, a.tz); vbTiltToCam(g.gd, a.tx, a.tz, 0.5 * s, 0.03); g.gd.position.y = Math.max(g.gd.position.y, 0.03 + up); if (up && MAPX.kind === 'paddy' && g.gd.position.y > 0.12) g.gd.position.y += PADDY_WY;   // 稻田只會自動把 12 公分以下的抬到水面（paddyFloorUp），高的自己抬。圓點跟黃條一樣高，才不會看起來掉在黃條前面
  // 第一人稱跳起來：自己舉著的左手剛好擋在對面場地前面 → 被擋住的地方淡淡透出來。其他時候照樣被人擋住
  const see = tn && walk.air && !tpActive(); g.see.visible = g.dotSee.visible = !!see; if (see) { g.see.geometry.setDrawRange(q0 * 6, (q - q0) * 6); g.dotSee.material.map = g.dot.material.map; g.dotSee.scale.copy(g.dot.scale); g.see.material.opacity = g.dotSee.material.opacity = vbDirect() ? 0.8 : 0.55; }   // 電腦先混色才調色，同樣的透明度看起來濃
}
