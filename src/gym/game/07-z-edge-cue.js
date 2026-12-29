// ---- 畫面四周的兩個提示（2026-12-26 使用者：「一顆球打到越後面 應該是要越緊張的 然後視角越來越狹隘 但是不會妨礙遊玩」
//   「畫面上可能球不在裏面 所以有提示球在哪裡…類似玩槍戰時被打到 會有子彈射過來的那種提示」）
//   1 緊張：這一球過網越多次，四周越暗、慢慢脈動（前 3 次沒有，第 8 次到頂）。只有邊邊變暗，鏡頭角度不變；疊在畫布上面、名牌和按鍵下面，球靠近哪一邊那一邊就讓開
//   2 找球：球整顆在畫面外才出現，貼在螢幕最邊緣的一小段細光；越快到自己這邊越亮越粗。疊在「緊張」上面、按鍵下面，不接手指
//     12-26 使用者看過弧形光：「我想要的是在螢幕的邊上有就好 現在這樣卡在遊戲畫中間 然後 又不好看很大個」→ 不能離開邊緣；改細以後「現在球沒在畫面提示又太小了 不夠清楚」→ 還是貼邊，但粗一倍、長三分之一、中間一直是白的（木地板、橘色球衣前面才看得到）
//   兩個都只改透明度和位置（不用模糊、濾鏡），用畫好這一格的鏡頭算（VIEW_SNAP），推近、前傾、震動都對得上
const EDGE = { n: 0, sd: 0, lv: 0, t: 0, ph: 0, y: [1, 1, 1, 1], tn: null, el: null, mk: null, no: null, s: null, op: 0, k: 0, side: 1 };
const EDGE_C = { from: 3, full: 8, wide: 0.3, out: 0.5, g: 9.8 };
const edgeLevel = (n) => clamp((n - EDGE_C.from) / (EDGE_C.full - EDGE_C.from), 0, 1);
// 數過網幾次：看畫面上的球在網子哪一邊（房主、加入的人、伺服器當裁判都一樣，不用等別人送）。擦網來回晃 25 公分內不算
function edgeCount(E, rally, lx) {
  if (!rally) { E.n = 0; E.sd = 0; return; }
  if (lx == null || Math.abs(lx) < 0.25) return;
  const s = Math.sign(lx); if (E.sd && s !== E.sd) E.n++; E.sd = s;
}
// 球在鏡頭裡的位置 → 往畫面哪個方向找（右、上為正，長度 1）。球在正後面時上下不算數，只說該往左轉還是往右轉；正背後左右搖擺時照原本那一邊
function edgeDir(x, y, z, side) {
  const L = Math.hypot(x, y, z) || 1, back = clamp(z / L, 0, 1); let dx = x, dy = y * (1 - Math.sqrt(back));
  if (back > 0.5) { if (Math.abs(x) > 0.35) side = Math.sign(x); dx = side * Math.max(Math.abs(x), 0.6); } else if (Math.abs(x) > 0.01) side = Math.sign(x);
  const d = Math.hypot(dx, dy) || 1; return { x: dx / d, y: dy / d, side };
}
// 這個方向碰到螢幕的哪一邊：v＝左右邊（s 左 -1、右 1，y 離中間多遠）、h＝上下邊（s 上 -1、下 1，x 離中間多遠），o＝那一段多亮
//   細光只走直的邊、不進角落（手機螢幕的角是圓的，會被切掉）；從這一邊換到那一邊時一段淡掉、一段亮起來
function edgeAt(dx, dy, W, H, m) {
  const X = Math.abs(dx) / (W / 2), Y = Math.abs(dy) / (H / 2), M = Math.max(X, Y) || 1, o = clamp((X - Y) / M / 0.2 + 0.5, 0, 1), a = W / 2 - m, b = H / 2 - m;
  return { v: { s: dx < 0 ? -1 : 1, y: clamp(-dy / M, -b, b), o }, h: { s: dy > 0 ? -1 : 1, x: clamp(dx / M, -a, a), o: 1 - o } };
}
// iPhone 橫拿時瀏海那一邊的中間看不到：光往裡面讓到瀏海旁邊（safe＝系統說要留多寬，瀏海大約比它少 12），離開中間就貼回邊緣
const edgeNotch = (s, y, H, safe, ang) => safe >= 44 && s === (ang === 90 ? -1 : ang === 270 ? 1 : 0) ? (safe - 12) * clamp((0.38 - Math.abs(y) / H) / 0.08, 0, 1) : 0;
// 多快到我這邊：0＝不是往我這裡，1＝馬上到。rx、rz＝球到我的水平距離，h＝球比胸口高多少
function edgeHurry(rx, rz, h, vx, vy, vz) {
  const g = EDGE_C.g, tf = h > 0 || vy > 0 ? (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * h))) / g : 0.15, v2 = vx * vx + vz * vz, t = v2 > 0.3 ? clamp((rx * vx + rz * vz) / v2, 0, tf) : tf;
  return clamp((5 - Math.hypot(rx - vx * t, rz - vz * t)) / 3, 0, 1) * clamp((1.9 - t) / 1.5, 0, 1);
}
// 計分板貼在正上方（電腦）：球在頭頂時光貼著計分板下緣，不會被蓋住；離開計分板就貼回最上面。sb＝{ x 中間、w 寬、h 下緣 }
const edgeUnder = (x, len, sb) => sb ? sb.h * clamp((sb.w / 2 + len / 2 + 20 - Math.abs(x - sb.x)) / 40, 0, 1) : 0;
function edgeBoard(W) {
  const e = document.querySelector('.vm-hud .vm-sb'), r = e && e.getBoundingClientRect(), o = host.getBoundingClientRect(); if (!r || r.width < 8 || r.top - o.top > 12) return null;
  return { x: (r.left + r.right) / 2 - o.left - W / 2, w: r.width, h: r.bottom - o.top };
}
// 12-29 使用者：黃邊旁邊「加一個小箭頭跟小排球的符號 然後這個小排球會取決於你用什麼排球造型」：小球沿著螢幕邊走，箭頭指向球。
//   位置用「繞螢幕一圈走了多遠」算（上→右→下→左），順著邊滑、轉角也不跳；邊上有按鍵、搖桿的地方先標起來（EDGE.no），小球停在旁邊最近的空位，不會壓到
//   花色跟場上的球一樣：場上的球本來就是照自己裝備的畫（js/ball-look.js）。縮圖進場就先讀好，不用每張重畫
const EDGE_PIC = typeof Image === 'function' ? Object.assign(new Image(), { src: BALLS[myBall()].img, alt: '', draggable: false }) : null; EDGE_PIC?.decode?.().catch(() => {});
const EDGE_N0 = 160;   // 一圈分幾格看有沒有被擋
const edgeWrap = (d, L) => d - Math.round(d / L) * L;
// 一圈多長、方向 → 走到哪、走到哪 → 離畫面中間多遠。A、B＝中間到小球最外面的左右、上下距離
const edgeLoop = (A, B) => 4 * (A + B);
function edgeS(dx, dy, W, H, A, B) {
  const X = Math.abs(dx) / (W / 2), Y = Math.abs(dy) / (H / 2), M = Math.max(X, Y) || 1, x = clamp(dx / M, -A, A), y = clamp(-dy / M, -B, B);
  return Y >= X ? (dy > 0 ? x + A : 2 * A + 2 * B + A - x) : dx > 0 ? 2 * A + y + B : (4 * A + 2 * B + B - y) % edgeLoop(A, B);
}
function edgeP(s, A, B) {
  const L = edgeLoop(A, B); s = ((s % L) + L) % L; if (s < 2 * A) return [s - A, -B]; s -= 2 * A; if (s < 2 * B) return [A, s - B]; s -= 2 * B; if (s < 2 * A) return [A - s, B]; return [-A, B - (s - 2 * A)];
}
// 要去的地方被擋住：往兩邊找最近的空位；差不多近就留在現在這一邊，不會兩邊跳來跳去
function edgeFree(s, cur, no, L) {
  const n = no.length, at = (k) => no[((k % n) + n) % n], i = Math.round(s / L * n); if (!at(i)) return s;
  let a = 1, b = 1; while (a < n && at(i - a)) a++; while (b < n && at(i + b)) b++; if (a >= n) return s;
  const p = (i - a) / n * L, q = (i + b) / n * L, bias = cur == null ? 0 : Math.abs(edgeWrap(p - cur, L)) < Math.abs(edgeWrap(q - cur, L)) ? -3 : 3; return a + bias <= b ? p : q;
}
// 哪幾格有按鍵、搖桿、記分板：只在光剛亮起來、或畫面大小變了才量一次
function edgeBlocks(W, H, m, u) {
  const o = host.getBoundingClientRect(), A = W / 2 - m, B = H / 2 - m, L = edgeLoop(A, B), no = new Uint8Array(EDGE_N0), R = [];
  for (const e of document.querySelectorAll(EDGE.sb ? EDGE_UI : EDGE_UI + ', .vm-hud .vm-sb')) { const r = e.getBoundingClientRect(); if (r.width > 8 && !e.hidden) R.push([r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6]); }
  for (let i = 0; i < EDGE_N0; i++) { const [x, y] = edgeSpot(i / EDGE_N0 * L, A, B, W, H, u); no[i] = R.some((r) => Math.hypot(x - clamp(x, r[0], r[2]), y - clamp(y, r[1], r[3])) < 19 * u) ? 1 : 0; }
  return no;
}
const EDGE_UI = '#vpad:not([hidden]) button, #joy, #tmenu, .tview, #sta';
// 走到哪 → 畫面上的點：瀏海那邊往裡讓、記分板下面往下讓（跟黃邊一樣）
function edgeSpot(s, A, B, W, H, u) {
  const [x, y] = edgeP(s, A, B), nx = Math.abs(x) >= A - 0.5 ? edgeNotch(x < 0 ? -1 : 1, y, H, EDGE.safe, EDGE.ang) : 0;
  return [W / 2 + x - Math.sign(x) * nx, H / 2 + y + (y <= 0.5 - B ? edgeUnder(x, 60 * u, EDGE.sb) : 0)];
}
function edgeMark(dt, q, W, H, fresh) {
  let el = EDGE.mk; if (!el) { el = EDGE.mk = document.createElement('u'); el.innerHTML = '<s></s>'; if (EDGE_PIC) el.appendChild(EDGE_PIC); EDGE.el.appendChild(el); }
  const u = clamp(H * 0.06, 22, 33) / 34 /* 12-29 使用者「方向小球太大」：手機 36 → 23、電腦 50 → 33，箭頭跟著縮 */, m = 41 * u, A = W / 2 - m, B = H / 2 - m, L = edgeLoop(A, B); if (fresh) { EDGE.no = edgeBlocks(W, H, m, u); EDGE.s = null; }
  const to = edgeFree(edgeS(q.x, q.y, W, H, A, B), EDGE.s, EDGE.no, L); EDGE.s = EDGE.s == null ? to : EDGE.s + edgeWrap(to - EDGE.s, L) * (1 - Math.exp(-14 * dt));
  const [x, y] = edgeSpot(EDGE.s, A, B, W, H, u);
  el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(u * (1 + 0.1 * EDGE.k)).toFixed(3)})`; el.children[0].style.transform = `rotate(${Math.atan2(-q.y, q.x).toFixed(3)}rad)`;
}
function edgeBall(match) {
  if (VM.on && VM.phase === 'dead' || VM.phase === 'over') return null;   // 落地之後不用找
  if (match && VM.phase === 'rally' && VM.ball && balls.includes(VM.ball)) return VM.ball;
  let best = null, bd = 22; for (const b of balls) { if (b.rest > 0.3) continue; const p = b.m.position, d = Math.hypot(p.x - walk.x, p.z - walk.z); if (d < bd) { bd = d; best = b; } } return best;
}
const EDGE_V = new THREE.Vector3(), EDGE_N = new THREE.Vector3();
function edgeOff() { if (EDGE.tn) EDGE.tn.hidden = true; if (EDGE.el) EDGE.el.hidden = true; EDGE.lv = EDGE.op = EDGE.k = 0; }
// 球場畫面多大：真的變了才量（14-loop.js resize 填）。每張都問 clientWidth 會逼網頁當場重算一次樣式，慢手機一張多 1.2 毫秒（12-28 量的）
const HOST_BOX = { w: 0, h: 0, cv: null, ui: null, f: 0 };
// 畫布、介面層在螢幕上的位置：大小變了或過一秒才重量（時機圈、碰球數字每張都要用）
function viewBox() { const B = HOST_BOX; if (!B.cv || Math.abs(frameNo - B.f) > 60) { B.cv = renderer.domElement.getBoundingClientRect(); B.ui = $('walk-ui').getBoundingClientRect(); B.f = frameNo; } return B; }
function edgeStep(now) {
  const dt = Math.min(0.1, Math.max(0, (now - EDGE.t) / 1000)); EDGE.t = now;
  const play = walk.on && !RP.on && !CLS.on && !window.__rkOn && !LOBBY_MODE && !roomSpectator();
  const rally = VM.on && !!VM.c && VM.phase === 'rally', mb = rally && VM.ball ? VM.ball.m.position : null;
  edgeCount(EDGE, rally, mb ? vmL(mb.x, mb.z)[0] : null);
  if (!play) { edgeOff(); return; }   // 重播、大廳、小教室、觀眾席：馬上收掉
  const lesson = !!window.VBTutorial?.active || !!TUT_COACH.id, want = rally && !lesson ? edgeLevel(EDGE.n) : 0;
  EDGE.lv = want > EDGE.lv ? Math.min(want, EDGE.lv + dt * 0.35) : Math.max(want, EDGE.lv - dt / EDGE_C.out);
  const b = edgeBall(rally), W = HOST_BOX.w || host.clientWidth, H = HOST_BOX.h || host.clientHeight; let on = null, hide = null;
  if (b && W && H) {
    const S = VIEW_SNAP.f === frameNo, p = vbDrawnAt(b.m), v = EDGE_V.copy(p).applyMatrix4(S ? VIEW_SNAP.inv : camera.matrixWorldInverse), d = Math.max(0.3, v.length());
    if (v.z < -0.05) {
      const q = lensNdc(EDGE_N.copy(v).applyMatrix4(S ? VIEW_SNAP.pm : camera.projectionMatrix)), r = BALL_R * BALL_VIS * (b.m.userData?.drawK || 1) * d / (v.z * v.z) / Math.tan((S ? VIEW_SNAP.fov : camera.fov) * Math.PI / 360) * (1 + LENS.k);
      if (Math.abs(q.x) < 1 + r * H / W && Math.abs(q.y) < 1 + r) on = q; else hide = v;   // 整顆都出去才算看不到（照畫出來的大小算：手機的球畫得比較大，越靠邊拉得越長）
    } else hide = v;
    if (hide && d > 22) hide = null;
  }
  edgeTense(dt, on);
  edgeLight(dt, b, hide, W, H);
}
function edgeTense(dt, on) {
  let el = EDGE.tn; if (EDGE.lv <= 0) { if (el) el.hidden = true; return; }
  if (!el) { el = EDGE.tn = document.createElement('div'); el.id = 'edge-tense'; el.innerHTML = '<i></i><i></i><i></i><i></i>'; host.insertBefore(el, labelRenderer.domElement); }
  el.hidden = false; const lv = EDGE.lv; EDGE.ph += dt * (0.75 + 0.35 * lv) * Math.PI * 2;
  const beat = reduceMotion ? 0 : Math.sin(EDGE.ph) * lv, D = on ? [on.x + 1, 1 - on.x, 1 - on.y, on.y + 1] : [2, 2, 2, 2];   // 左、右、上、下各離球多遠（整個畫面＝2）
  for (let i = 0; i < 4; i++) {
    const y = clamp((D[i] / 2 / EDGE_C.wide - 0.6) / 0.55, 0, 1); EDGE.y[i] += (y - EDGE.y[i]) * (1 - Math.exp(-(y < EDGE.y[i] ? 16 : 3) * dt));
    const s = el.children[i].style, z = (0.62 + 0.32 * lv + 0.06 * beat).toFixed(3); s.opacity = (lv * (0.88 + 0.12 * beat) * EDGE.y[i]).toFixed(3); s.transform = i < 2 ? `scaleX(${z})` : `scaleY(${z})`;
  }
}
function edgeLight(dt, b, v, W, H) {
  EDGE.op = v ? Math.min(1, EDGE.op + dt * 9) : Math.max(0, EDGE.op - dt * 12); let el = EDGE.el;
  if (!v) { if (el) { if (EDGE.op <= 0) el.hidden = true; else el.style.opacity = (EDGE.op * (0.84 + 0.16 * EDGE.k)).toFixed(3); } return; }
  if (!el) { el = EDGE.el = document.createElement('div'); el.id = 'edge-ball'; el.innerHTML = '<i><b></b></i><i><b></b></i>'; $('stage').insertBefore(el, host.nextSibling); }
  const fresh = el.hidden || EDGE.w !== W || EDGE.h !== H; if (fresh) { EDGE.w = W; EDGE.h = H; EDGE.safe = parseFloat(getComputedStyle(el).paddingLeft) || 0; EDGE.ang = (((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) + 360) % 360; EDGE.sb = edgeBoard(W); }
  const p = b.m.position, u = b.v, k = u ? edgeHurry(walk.x - p.x, walk.z - p.z, p.y - 1.1, u.x, u.y, u.z) : 0; EDGE.k += (k - EDGE.k) * (1 - Math.exp(-10 * dt));
  const q = edgeDir(v.x, v.y, v.z, EDGE.side); EDGE.side = q.side;
  const len = clamp(H * 0.38, 145, 300), a = edgeAt(q.x, q.y, W, H, len * 0.6 + 16), ls = (len / 200 * (0.85 + 0.25 * EDGE.k)).toFixed(3), th = clamp(H / 640, 0.8, 1.25) * (0.95 + 0.25 * EDGE.k), nx = edgeNotch(a.v.s, a.v.y, H, EDGE.safe, EDGE.ang);
  el.hidden = false; el.style.opacity = (EDGE.op * (0.84 + 0.16 * EDGE.k)).toFixed(3);
  const [V, U] = el.children; V.style.opacity = a.v.o.toFixed(3); U.style.opacity = a.h.o.toFixed(3); V.children[0].style.opacity = U.children[0].style.opacity = EDGE.k.toFixed(2);
  V.style.transform = `translate(${(a.v.s < 0 ? nx : W - nx).toFixed(1)}px,${(H / 2 + a.v.y).toFixed(1)}px) scale(${(-a.v.s * th).toFixed(3)},${ls})`;
  U.style.transform = `translate(${(W / 2 + a.h.x).toFixed(1)}px,${a.h.s < 0 ? edgeUnder(a.h.x, len, EDGE.sb).toFixed(1) : H}px) scale(${ls},${(-a.h.s * th).toFixed(3)})`;
  edgeMark(dt, q, W, H, fresh);
}
