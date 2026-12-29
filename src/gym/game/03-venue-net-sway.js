// ---------------------------------------------------------------- 網子被球打到（2026-12-26 使用者「網子被打到也都沒有照物理晃動的感覺」「聲音也沒出來」）
// 以前：整張網照一條公式鼓一下，球彈開了網子才自己晃；線上比賽球歸伺服器管，碰網這件事沒有通知網頁 → 網子不晃、也沒聲音。
// 現在：網子是一張有重量的繩網，每一格都照隔壁的繩子拉它多少去算：
//   網子拉得很緊（12-26 使用者「晃動幅度不會太大 要想像網子是拉很緊的 但是被打到還是會彈一下」「上下的白帶比較密 所以應該會比較緊 打到中間網格才會有比較深的凹陷」「都不會太浮誇」
//   「凹陷太大不就打到對面的球員了嗎」「可以有細部的晃動 但是不會有整個網子被打凹陷那麼誇張」）：
//   只有打到的那一小塊淺淺陷一下就彈回來，旁邊細細地抖；打在白帶附近更淺；上下白帶幾乎不動
//   球先陷在網兜裡，再被推出來往下掉（只改畫面；球的判定、彈法照舊在 engine/ball.js）
// 掛在網子上的東西（白帶、字、標誌桿）登記在 netMesh.parts（03-venue-net-look.js），跟著網面動
const NETFX = [];
//   12-26 晚上玩過測試站：「晃子現在反而太緊了 看不清楚晃動」→ 放鬆到中間：重扣凹約 17 公分（以前 8），打到的地方來回晃三下、約一秒停；上下白帶跟著輕輕動 2～4 公分
//   k 越大、cx／cy 越小＝留在原地來回晃（不會一下就散到旁邊去）；damp＝多快停
const NETS_K = { nx: 60, ny: 10, cx: 4.6, cy: 2.4, cable: 10, rope: 9, k: 270, damp: 2.9, rub: 0.005, push: 4.2, base: 0.8, topK: 140, botK: 110, topM: 0.32, botM: 0.42, bandD: 4.5, bandP: 0.15, rx: 0.52, ry: 0.27, pull: 1.8, dip: 0.72, dipW: 0.5, dipC: 4, dipK: 230, dipD: 3.6, h: 1 / 240 };
// 網面上任一點被推了多少 [離網面, 上下]（u 沿網子、y 高，網面座標）
const NET_OUT = [0, 0];
function netFxAt(f, u, y) {
  const D = f.D, { nx, ny } = NETS_K, a = clamp((u / D.span + 0.5) * nx, 0, nx - 1e-4), b = clamp((0.5 - y / D.depth) * ny, 0, ny - 1e-4), i = a | 0, j = b | 0, fx = a - i, fy = b - j, w = nx + 1, q = j * w + i;
  const mix = (A) => (A[q] * (1 - fx) + A[q + 1] * fx) * (1 - fy) + (A[q + w] * (1 - fx) + A[q + w + 1] * fx) * fy;
  NET_OUT[0] = mix(f.z); NET_OUT[1] = mix(f.y); return NET_OUT;
}
function netFxHit(c, lz, dir, amp, tape) {
  const g = itemsGroup.children.find((q) => q.userData.itemId === c.id); if (!g) return;
  const m = g.children.find((q) => q.userData.netMesh && q.userData.netMesh.sway); if (!m) return;
  const D = m.userData.netMesh, { nx, ny } = NETS_K, N = (nx + 1) * (ny + 1);
  let f = NETFX.find((q) => q.m === m);
  if (!f) { f = { m, D, z: new Float32Array(N), v: new Float32Array(N), y: new Float32Array(N), a: new Float32Array(N), ty: new Float32Array(nx + 1), tv: new Float32Array(nx + 1), acc: 0 }; NETFX.push(f); }
  // 打到多高：找碰網的那顆球（找不到就當正中間）
  let best = null; for (const b of balls) { const p = b.m.position, [lx, z] = toLocalOf(c, p.x, p.z), e = Math.abs(lx) + Math.abs(z - lz); if (e < 1.6 && (!best || e < best.e)) best = { b, e, y: p.y }; }
  const u = -lz, y0 = tape ? D.depth / 2 : clamp(best ? best.y - (D.top - D.depth / 2) : 0, -D.depth / 2, D.depth / 2 - 0.12);
  Object.assign(f, { t: 0, lz, dir, amp, tape, hy: y0 });
  // 一顆球推進去的力道：打到的地方最多、旁邊一圈跟著走
  const V = tape ? 1.6 * amp : (NETS_K.base + NETS_K.push * amp) * (0.5 + 0.5 * Math.cos(Math.PI * y0 / D.depth)) /* 越靠近上下白帶越緊、推不太動 */, rx = NETS_K.rx, ry = tape ? 0.14 : NETS_K.ry;
  for (let j = 0; j <= ny; j++) for (let i = 1; i < nx; i++) {
    const x = (i / nx - 0.5) * D.span, y = (0.5 - j / ny) * D.depth, e = Math.exp(-((x - u) ** 2) / (rx * rx) - ((y - y0) ** 2) / (ry * ry));
    f.v[j * (nx + 1) + i] += dir * V * e * (tape || (j && j < ny) ? 1 : NETS_K.bandP);   // 白帶重，同樣的力推得少
  }
  for (let i = 1; i < nx; i++) { const x = (i / nx - 0.5) * D.span; f.tv[i] -= (tape ? 1.1 : NETS_K.dip * (0.7 + 0.6 * (y0 / D.depth + 0.5))) * amp * Math.exp(-((x - u) ** 2) / (tape ? 0.12 : NETS_K.dipW)); }   // 鋼索被往下拉、彈回來（從後面看最看得出來的就是白帶沉一下）
  if (!tape && best && amp > 0.12) best.b.netPk = { c, dir, lz, y: y0, f, t: 0 };
}
function netFxSolve(f, h) {   // 一小步：每個繩結被隔壁拉回來多少
  const { nx, ny, cx, cy, cable, rope, k, rub } = NETS_K, damp = NETS_K.damp + Math.max(0, (f.t || 0) - 0.7) * 10 /* 看得到的晃完了就快點停 */, D = f.D, w = nx + 1, dx = D.span / nx, dy = D.depth / ny, X = cx * cx / (dx * dx), Y = cy * cy / (dy * dy), { z, v, a } = f;
  for (let j = 0; j <= ny; j++) {
    const top = j === 0, bot = j === ny, S = top ? cable * cable / (dx * dx) : bot ? rope * rope / (dx * dx) : X;
    for (let i = 1; i < nx; i++) {
      const q = j * w + i, up = top ? 0 : z[q - w] - z[q], dn = bot ? 0 : z[q + w] - z[q], uv = top ? 0 : v[q - w] - v[q], dv = bot ? 0 : v[q + w] - v[q];
      const m = top ? NETS_K.topM : bot ? NETS_K.botM : 1;   // 上下白帶密、裡面有拉緊的鋼索和繩子：網子拉不太動
      a[q] = S * (z[q - 1] - 2 * z[q] + z[q + 1]) + Y * m * (up + dn) - (top ? NETS_K.topK : bot ? NETS_K.botK : k) * z[q] - (top || bot ? NETS_K.bandD : damp) * v[q]
        + rub * (X * (v[q - 1] - 2 * v[q] + v[q + 1]) + Y * m * (uv + dv));
    }
  }
  for (let q = 0; q < z.length; q++) { v[q] += a[q] * h; z[q] += v[q] * h; }
  const T = NETS_K.dipC ** 2 / (dx * dx); let l = 0;
  for (let i = 1; i < nx; i++) { const o = f.ty[i], n = T * (l - 2 * o + f.ty[i + 1]) - NETS_K.dipK * o - NETS_K.dipD * f.tv[i]; l = o; f.tv[i] += n * h; }
  for (let i = 1; i < nx; i++) f.ty[i] += f.tv[i] * h;
}
function netFxShape(f) {   // 把算好的形狀放到網面和掛在上面的東西；f＝null 的時候放回原樣
  const { nx, ny } = NETS_K, D = f.D, w = nx + 1, dy = D.depth / ny, pos = f.m.geometry.attributes.position, P = pos.array, B = D.base;
  for (let i = 0; i <= nx; i++) { f.y[i] = f.ty[i];
    for (let j = 1; j <= ny; j++) { const q = j * w + i, s = f.z[q] - f.z[q - w]; f.y[q] = f.y[q - w] + (dy - Math.sqrt(Math.max(dy * dy * 0.2, dy * dy - s * s))) * 0.65; } }   // 繩子歪著走就短一截，下面的被往上拉（繩子自己也會伸長一點，只拉上去六成多）
  // 繩子被拉歪，兩邊的網格就往打到的地方收攏（從後面看也看得出凹一塊；上下白帶那兩排不動，跟白帶對齊）
  for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) { const q = j * w + i; P[q * 3] = B[q * 3] + clamp(f.z[q] * (f.z[q + 1] - f.z[q - 1]) / (2 * D.span / nx) * NETS_K.pull, -0.09, 0.09); }
  for (let q = 0; q < f.z.length; q++) { P[q * 3 + 1] = B[q * 3 + 1] + f.y[q]; P[q * 3 + 2] = B[q * 3 + 2] + f.z[q]; }
  pos.needsUpdate = true;
  for (const T of D.parts || []) { const tp = T.mesh.geometry.attributes.position, A = tp.array, at = T.at, n = tp.count, Q = T.whip && netWhip(f);
    for (let i = 0; i < n; i++) { let z, y;
      if (Q) { const r = (at[i * 2] < 0 ? 0 : 38) + clamp(Math.round((at[i * 2 + 1] + 1) * 20), 0, 37); z = Q[r]; y = 0; } else { netFxAt(f, at[i * 2], at[i * 2 + 1]); z = NET_OUT[0]; y = NET_OUT[1]; }
      A[i * 3 + 1] = T.base[i * 3 + 1] + y; A[i * 3 + 2] = T.base[i * 3 + 2] + z; }
    tp.needsUpdate = true; }
}
// 標誌桿：同一個高度動得一樣多，先算好每 5 公分一格（左右各 38 格）；露在網子上面那截，網子歪它就往另一邊甩
const NET_WHIP = new Float32Array(76);
function netWhip(f) {
  const h = f.D.depth / 2;
  for (const s of [0, 1]) { const u = s ? 4.5 : -4.5, t = netFxAt(f, u, h)[0], k = t - netFxAt(f, u, h - 0.3)[0];
    for (let i = 0; i < 38; i++) { const y = i / 20 - 1; NET_WHIP[s * 38 + i] = y > h ? t + clamp(k * (y - h) * 1.6, -0.25, 0.25) : netFxAt(f, u, y)[0]; } }
  return NET_WHIP;
}
function netFxStep(dt) {
  netWatch();
  for (let i = NETFX.length - 1; i >= 0; i--) {
    const f = NETFX[i], h = NETS_K.h; f.t += dt; f.acc = Math.min(f.acc + dt, h * 14);
    while (f.acc >= h) { netFxSolve(f, h); f.acc -= h; }
    let e = 0; for (let q = 0; q < f.z.length; q++) e = Math.max(e, Math.abs(f.z[q]) + Math.abs(f.v[q]) * 0.1);
    const done = !Number.isFinite(e) || e < 0.0025 || f.t > 6 || !f.m.parent;
    if (done) { f.z.fill(0); f.ty.fill(0); }
    netFxShape(f); if (done) NETFX.splice(i, 1);
  }
}
// 球陷在網兜裡：畫面上的球貼著網面，前 0.1 秒跟著網子走，再慢慢放回真正的位置（球走過頭還沒收到裁判結果時，也被網子擋著，不會穿過去）
function netPocket(b, p) {
  const K = b.netPk; if (!K) return p;
  const t = K.f.t, w = K.f.lz !== K.lz || !NETFX.includes(K.f) || !K.c ? 0 : t < 0.1 ? 1 : 1 - (t - 0.1) / 0.26; if (w <= 0) { b.netPk = null; return p; }
  const [lx, lz] = toLocalOf(K.c, p.x, p.z), out = netFxAt(K.f, -lz, clamp(p.y - (K.f.D.top - K.f.D.depth / 2), -K.f.D.depth / 2, K.f.D.depth / 2))[0] * K.dir;
  const e = w * w * (3 - 2 * w), at = lx * K.dir, d = (Math.min(at + (out - BALL_R - at) * e, out - BALL_R) - at) * K.dir /* 網子甩回來的時候推著球走，不會從球中間穿過去 */, r = (K.c.rot * Math.PI) / 180;
  p.x += d * Math.cos(r); p.z -= d * Math.sin(r); return p;
}
// 攔網碰過的球：畫的時候不插進網子裡（手機的球畫得比較大，貼著網子掉的時候會卡一塊在網裡）。只動畫面，留在它真正那一側
function netKeepOut(b, p) {
  if (!VM.c || !(b.lk === 'block' || performance.now() - (b.blkT || -1e9) < 1500)) return p;
  const r = BALL_R * BALL_VIS, top = NETS[state.net].h, dy = Math.max(0, p.y - top); if (dy >= r || p.y < top - 1 - r) return p;
  const q = b.wireRenderPosition || b.m.position, s = Math.sign(toLocalOf(VM.c, q.x, q.z)[0]) || 1, [lx, lz] = toLocalOf(VM.c, p.x, p.z), at = lx * s, need = Math.sqrt(r * r - dy * dy) + 0.005;
  if (Math.abs(lz) > 5 || at >= need || at < -r) return p;
  const d = (need - at) * s, a = (VM.c.rot * Math.PI) / 180; p.x += d * Math.cos(a); p.z -= d * Math.sin(a); return p;
}
function netPocketDraw(begin) {   // 畫圖前移過去、畫完放回來
  for (const b of balls) {
    if (begin) { if (b.netPk || b.lk === 'block' || b.blkT) { b.netPk0 = b.m.position.clone(); if (b.netPk) netPocket(b, b.m.position); else netKeepOut(b, b.m.position); } } else if (b.netPk0) { b.m.position.copy(b.netPk0); b.netPk0 = null; }
  }
}
// 線上比賽：球歸伺服器管，自己看球路碰到網子沒有（規則跟 engine/ball.js 一樣），碰到就晃、出聲
//   先看畫面上的球有沒有走到網子；沒走到就收到「同一下擊球、球速突然變了」的新球路，也算碰網（觀眾的球比伺服器晚，會先收到）
const NETW = { k: '', p: null, ball: null, t0: 0, until: 0, w: null, pred: false };
function netWatchHit(c, lz, dir, spd, kind, x, y, z) {
  const now = performance.now(); if (now < NETW.until) return; NETW.until = now + 380;
  const p = new THREE.Vector3(x, y, z);
  if (kind !== 'antenna') netFxHit(c, lz, dir, Math.min(1, spd / (kind === 'tape' ? 12 : 10)) * (kind === 'tape' ? 0.6 : 1), kind === 'tape');
  if (VM.hostId === 'srv') sfx(kind, kind === 'antenna' ? Math.min(1, spd / 14 + 0.4) : Math.min(1, spd / 14), p);   // 真人當主機的房間會另外送聲音過來
}
function netWatch() {
  // 本機比賽（球自己算）由 BALL_HOOKS.netTouch 負責，這裡不管；重播、暫停、剛進場、重新連線都從頭開始看，不拿舊的球路比
  const b = VM.on && VM.wire && !VM.host && !VM.netPaused && VM.c && !RP.on ? VM.ball : null, L = b && !b.wireLocal && b.wirePath;
  if (!L || L.ball.floor || NETW.w !== VM.wire) { NETW.p = null; NETW.ball = null; NETW.w = VM.wire; if (!L || L.ball.floor) return; }
  const now = vmWireNow(), ts = VB.ts || 1, age = clamp((now - L.t0) / 1000, 0, 0.35), F = VBMatchSync.sample(L.ball, age * ts, BALL_R, 0), c = VM.c, H = NETS[state.net].h;
  const [lx, lz] = toLocalOf(c, F.p[0], F.p[2]), key = L.k || `${VM.wire.order.round}:${NET.hitN}:${VM.wire.eventSeen}` /* 12-29 使用者「蠻容易有籃網打到網子」：要看這條球路自己是哪一下打出來的。以前看「剛收到誰碰球」，比球路早一格換，別人攔死每一球都被當成打到網子（網子晃、碰網聲） */ /* eventSeen＝真人、電腦每碰一下都會變（電腦碰球不動 hitN）：有人在網邊碰球不算碰網 */, same = NETW.k === key, cur = { lx, lz, y: F.p[1], spd: Math.hypot(...F.v) };
  const kindAt = (y, z) => (Math.abs(Math.abs(z) - 4.5) < BALL_R + 0.012 && y > H - 0.02 && y < H + 0.82 ? 'antenna' : Math.abs(z) < 5.3 && y < H + BALL_R && y > H - 1.15 ? (y > H - 0.06 ? 'tape' : 'net') : null);
  const P = NETW.p, dirN = (d) => { const r = (c.rot * Math.PI) / 180; return d[0] * Math.cos(r) - d[2] * Math.sin(r); };
  if (same && P && NETW.ball === L.ball && P.lx !== 0 && Math.sign(lx) !== Math.sign(P.lx)) {
    const k = P.lx / (P.lx - lx), y = P.y + (cur.y - P.y) * k, z = P.lz + (lz - P.lz) * k, kind = kindAt(y, z);
    if (kind) netWatchHit(c, z, -Math.sign(P.lx), P.spd, kind, F.p[0], y, F.p[2]);
  } else if (same && NETW.ball && NETW.ball !== L.ball && !b.wirePrediction && !NETW.pred /* 自己搶打被裁判退回：球路跳回去不是碰網 */ && Math.abs(L.t0 - NETW.t0) < 400) {
    const [x1, z1] = toLocalOf(c, L.ball.p[0], L.ball.p[2]), old = VBMatchSync.sample(NETW.ball, clamp((L.t0 - NETW.t0) / 1000, 0, 0.35) * ts, BALL_R, 0), v0 = dirN(old.v), v1 = dirN(L.ball.v);
    if (Math.abs(x1) < 0.75 && Math.abs(v0) > 0.6 && (v1 * Math.sign(v0) < Math.abs(v0) * 0.45)) {
      const y = clamp(L.ball.p[1], H - 1.1, H + 0.8), up = L.ball.v[1] > 0.25, kind = kindAt(up ? Math.max(y, H) : Math.min(y, H - 0.07), z1);
      if (kind) netWatchHit(c, z1, Math.sign(v0), Math.hypot(...old.v), kind, L.ball.p[0], y, L.ball.p[2]);
    }
  }
  NETW.k = key; NETW.p = cur; NETW.ball = L.ball; NETW.t0 = L.t0; NETW.pred = !!b.wirePrediction;
}
// 精華、回放：照錄到的碰網聲把網子也晃一下
function netFxReplay(p, q, tape) {
  if (!p || !VM.c) return; const [lx, lz] = toLocalOf(VM.c, p.x, p.z); if (Math.abs(lx) < 1) netFxHit(VM.c, lz, -Math.sign(lx) || 1, Math.min(1, (q || 0.5) * 1.4) * (tape ? 0.6 : 1), tape);
}
