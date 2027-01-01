'use strict';
// 12-31 使用者「選定落點的指標做得更直觀更好看」「會不會有機會能夠轉線」「如果球速太快能轉線的幅度越小？」→ 亮格子＋拋出後可以左右轉線（src/gym/game/06-z-serve-turn.js）
//   用遊戲真的拋球、助跑、起跳、蓄力、揮手跑：拋出後只有左右能動、深淺鎖住；揮手那一刻鎖住；越快轉越少；不能瞬間跳過去；手指放開的晃動不算；身體和自動助跑不受影響
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { phoneServe } = require('./phone-serve-sim.cjs');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8');
// dx(t)＝拋出後 t 秒時手指離按下去的地方幾像素
function go(o, dx = () => 0) {
  const L = [], p = {}; let yaw = null, aim0 = null;
  const r = phoneServe({ face: 'mid', lz: 0, back: 2.4, chg: 0.75, fps: 60, ...o,
    srt: (c, s) => { if (yaw == null) { yaw = c.walk.yaw; aim0 = s.aim; } if (o.mouse) c.srtRad2(o.mouse(s.t)); else if (o.gyro) c.srtGyro(o.gyro(s.t), 1 / 60); else c.srtPull(p, dx(s.t), false); if (o.wheel) c.VB.aimDepth = 3; assert.equal(c.walk.yaw, yaw, '身體、鏡頭不轉'); },
    seen: (c, s) => { if (s.tn) L.push({ t: s.t, z: s.aim.tlz - aim0.tlz, R: s.tn.R, d: s.aim.depth, lock: !!s.lock, hit: s.hit, side: s.tn.side, air: !!c.walk.air, ant: s.aim.ant, in: s.aim.inside, tlz: s.aim.tlz }); } });
  assert(r.ok, '照著做要打得到 ' + JSON.stringify(o)); const a = r.hit.aim; return { r, L, a, aim0, off: a.tlz - aim0.tlz, last: L.at(-1) };
}
const clamp01 = (x) => Math.min(1, Math.max(0, x)); let n = 0; const near = (a, b, e, m) => { n++; assert(Math.abs(a - b) <= e, `${m}：${a} 應該約 ${b}`); }, yes = (v, m) => { n++; assert(v, m); };
// 沒動＝跟以前一樣，落點一步都不動，誤差也不加
for (const chg of [0.05 + 0.2, 0.4, 0.75, 1]) { const g = go({ chg }); near(g.off, 0, 1e-9, '沒滑：落點不動'); near(g.a.turn, 0, 0, '沒滑：不加誤差'); near(g.a.depth, g.aim0.depth, 0, '深淺一樣'); }
// 左右滑到底：矮拋 3 公尺、普通跳發約 1.2、全力約 0.7；滑右邊＝畫面右邊，左右對稱、兩隊都對
for (const team of [0, 1]) for (const dir of [1, -1]) {
  const lo = go({ chg: 0.4, team }, (t) => (t > 0.6 ? 200 * dir : 0)), mid = go({ chg: 0.75, team, hold: 0.12 }, (t) => (t > 0.6 ? 200 * dir : 0)), full = go({ chg: 1, team, hold: 0.33 }, (t) => (t > 0.6 ? 200 * dir : 0));
  near(Math.abs(lo.off), 3, 0.02, '矮拋'); yes(Math.abs(mid.off) > 0.95 && Math.abs(mid.off) < 1.5, '普通跳發 ' + mid.off); yes(Math.abs(full.off) > 0.68 && Math.abs(full.off) < 0.95, '全力跳發 ' + full.off);
  for (const g of [lo, mid, full]) { yes(Math.sign(g.off) === dir * g.last.side, '方向'); near(g.a.turn, Math.abs(g.off), 1e-9, '轉多少'); near(g.a.depth, g.aim0.depth, 0, '深淺鎖住'); }
}
// 深淺鎖住：拋出後滾輪、上下拖不管用
{ const g = go({ chg: 0.75, wheel: true }, () => 30); near(g.a.depth, 6, 0, '拋出後深淺不能動'); }
// 空中蓄力越滿，範圍連續縮小；超出的落點平順收回來（一格不跳）
for (const [chg, less] of [[0.55, 0.35], [0.75, 0.25], [1, 0.1]]) { const g = go({ chg, hold: 0.33, press: 0.05 }, (t) => (t > 0.5 ? 200 : 0)), A = g.L.filter((q) => !q.lock), R0 = A.find((q) => q.air).R, R1 = A.at(-1).R; if (process.env.SHOW) console.log(`拋 ${chg}：起跳時左右各 ${R0.toFixed(2)}、蓄滿 ${R1.toFixed(2)} 公尺`); yes(R1 < R0 - less, `蓄力時縮小 ${R0} ${R1}`); for (let i = 1; i < A.length; i++) { yes(Math.abs(A[i].R - A[i - 1].R) < 0.75, '範圍不跳'); if (A[i].t > 1) yes(Math.abs(A[i].z - A[i - 1].z) < 0.12, '收回來要平順 ' + (A[i].z - A[i - 1].z)); } }
// 從最左到最右約 0.3 秒，不能瞬間跳過去
for (const fps of [20, 30, 60]) { const g = go({ chg: 0.4, fps }, (t) => (t < 0.75 ? -200 : 200)), i = g.L.findIndex((q) => q.t >= 0.75), a = g.L[i - 1].z, b = Math.max(...g.L.map((q) => q.z * g.last.side)) , j = g.L.findIndex((q, k) => k >= i && q.z * g.last.side > b - 0.3); near(a * g.last.side, -3, 0.05, '先到最左'); near(b, 3, 0.05, '再到最右'); const dt = g.L[j].t - g.L[i - 1].t; yes(dt > 0.22 && dt < 0.45, `${fps} 張：${dt} 秒`); }
// 揮手＝鎖住：之後手指怎麼滑都不動
{ const g = go({ chg: 0.4, hold: 0.1 }, (t) => (t > 0.6 ? 20 : 0) + (t > 1.6 ? 300 : 0)); const K = g.L.filter((q) => q.lock); yes(K.length > 0 && K.every((q) => Math.abs(q.z - g.off) < 1e-9), '鎖住以後不動'); }
// 手指放開那一下的小晃動不算；真的還在滑就照滑到的地方
{ let up = 0; const probe = go({ chg: 0.4, hold: 0.2 }, () => 30); up = probe.L.find((q) => q.lock).t; const calm = Math.abs(probe.off), g = go({ chg: 0.4, hold: 0.2 }, (t) => (t > up - 0.04 ? 36 : 30)); near(Math.abs(g.off), calm, 1e-6, '放開前晃 6 像素不算'); }
// 用力滑到底不會自己滑出界、不會繞到標誌桿外；瞄界外的（拿球時就瞄出去）照樣看得出來
for (const lz of [-4, 0, 4]) for (const face of ['L', 'R', 'mid']) for (const depth of [2.5, 6, 8.7]) for (const dir of [1, -1]) { const g = go({ chg: 0.4, lz, face, depth }, (t) => (t > 0.5 ? 200 * dir : 0)); if (g.aim0.inside) yes(g.a.inside, `場內的滑到底還在場內 ${lz} ${face} ${depth} ${dir} ${g.a.tlz}`); else yes(!g.L[0].in, '本來就在界外：照樣灰色'); }
// 滑鼠：不小心碰一點點不算，真的轉才動；轉手機慢慢飄不算
{ near(go({ chg: 0.4, mouse: (t) => (t < 0.7 ? 0.0006 : 0) }).off, 0, 1e-9, '滑鼠碰一下不算'); yes(Math.abs(go({ chg: 0.4, mouse: () => 0.01 }).off) > 2, '滑鼠轉要動'); near(go({ chg: 0.4, gyro: () => 3 }).off, 0, 1e-9, '手機慢慢飄不算'); yes(Math.abs(go({ chg: 0.4, gyro: () => 40 }).off) > 2, '轉手機要動'); }
{ const a = go({ chg: 0.4, mouse: () => 0.01 }), b = go({ chg: 0.4, gyro: () => 40 }); yes(Math.sign(a.off) === -a.last.side && Math.sign(b.off) === -b.last.side, '往左轉＝落點往左'); }
// 自動助跑、起跳、打到球：滑不滑都一樣
for (const chg of [0.4, 0.75, 1]) { const a = go({ chg }).r, b = go({ chg }, (t) => Math.sin(t * 9) * 150).r; near(b.take[0], a.take[0], 1e-9, '起跳的地方一樣'); near(b.hit.d, a.hit.d, 1e-9, '手離球一樣近'); near(b.maxV, a.maxV, 1e-9, '跑一樣快'); }
// 誤差：轉越多越不準；只有發球的人自己畫；每一種輸入都接上
const I = rd('06-interact.js'), T = rd('17-touch.js'), P = rd('09-replay.js');
assert.match(I, /a\.turn \* SRT\.err/); assert.match(I, /const srv = !!\(show && a && a\.court\); srvGrid\(srv \? a : null\);/); assert.match(P, /if \(srtRad\(-e\.movementX/); assert.match(P, /\? srtPx\(dx\) : srtRad\(-dx \* sens\)\) return;/); assert.match(T, /p\.sv && srtPull\(p, dx, gy\)/); assert.match(rd('11-y-one-key.js'), /r\.k === 'srv'\) \{ srtPull\(r, dx, false\)/);
assert(!/NET\.|publish/.test(rd('06-z-serve-turn.js')), '格子不送給別人');
// 1-1 使用者「這樣拋球的視角到發球不變 就是變成抬視角之後一樣有發球轉線的線在空中來提示」「四種都改 操作一致」：滑不滑、怎麼滑，鏡頭都一樣抬頭看球
//   「但視角要轉得很流暢」：一格一格量，不能有哪一格突然轉很多、不能來回晃（60 張和 30 張）；球從離手到打到都要在畫面裡（電腦 117 度、手機 90 度的第一人稱）
{ const cam = (o, dx) => { const P = []; phoneServe({ face: 'mid', lz: 0, back: 2.4, chg: 0.75, fps: 60, ...o, srt: (c, s) => { c.camera.fov = o.fov || 90; c.tpActive = () => !!o.tp; if (o.mouse) c.srtRad2(o.mouse(s.t)); else if (dx) c.srtPull(P.p ||= {}, dx(s.t), false); },
    seen: (c, s) => { const b = s.ball.position, E = c.camera.position; P.push({ t: s.t, p: c.walk.pitch, el: Math.atan2(b.y - E.y, Math.hypot(b.x - E.x, b.z - E.z)), hit: !!s.hit }); } }); return P; };
  const D = 180 / Math.PI, smooth = (P, fps, m) => { const k = 60 / fps; let v0 = 0, turn = 0, dir = 0, big = 0, jerk = 0; for (let i = 1; i < P.length; i++) { const v = (P[i].p - P[i - 1].p) * D; big = Math.max(big, Math.abs(v)); jerk = Math.max(jerk, Math.abs(v - v0)); if (Math.abs(v) > 0.05 * k && Math.sign(v) !== dir) { turn++; dir = Math.sign(v); } v0 = v; } yes(big <= 3.9 * k, `${m}：一格轉 ${big.toFixed(2)} 度`); yes(jerk <= 1.4 * k * k, `${m}：轉速一格突然變 ${jerk.toFixed(2)} 度`); yes(turn <= 2, `${m}：來回晃 ${turn} 次`); };
  for (const [fov, tp] of [[90, 0], [117, 0], [85, 1]]) for (const chg of [0.1, 0.4, 0.75, 1]) for (const fps of [30, 60]) {
    const o = { chg, fps, fov, tp }, base = cam(o), m = `${tp ? '第三人稱' : '第一人稱'} ${fov} 度 拋 ${chg} ${fps} 張`; smooth(base, fps, m); yes(Math.max(...base.map((q) => q.p)) > 0.85 || chg < 0.3, m + '：要抬頭'); yes(!base.at(-1).hit ? chg < 0.3 : Math.abs(base.at(-1).p - 0.12) * D < 4, m + '：打出去以後接回前方 ' + base.at(-1).p * D);
    for (const [k, P] of [['一拋就滑', cam(o, (t) => (t > 0.45 ? 60 : 0))], ['到頂才滑', cam(o, (t) => (t > 1.1 ? -60 : 0))], ['來回滑', cam(o, (t) => Math.sin(t * 9) * 80)], ['滑鼠', cam({ ...o, mouse: (t) => (t > 0.6 ? 0.01 : 0) })]]) yes(P.length === base.length && P.every((q, i) => Math.abs(q.p - base[i].p) < 1e-9), `${m} ${k}：鏡頭要一格都不差`);
    if (!tp) { const out = base.filter((q) => !q.hit && q.t > 0.4 + 0.2 && (q.el - q.p) * D > fov / 2); yes(!out.length, `${m}：${out.length} 格看不到球（${(out[0] || {}).t}）`); }
  }
  const V = rd('11-volley-control.js'), S = rd('06-z-serve-turn.js'); assert.match(V, /srtClear\(x, y, el, R\)/); assert.match(rd('14-loop.js'), /vbChgPlace\(\); srtBar\(\);/, '鏡頭擺好以後才算線在哪'); assert(!/srtLow|srtLook|srtCam/.test(S + V + I), '放低鏡頭那一套不能再出現');
}
{ // 空中的線：在球下面、圓點在滑到的地方、範圍縮了線也縮、往畫面右邊滑＝圓點往右（兩隊都對）；打到球、重播、還在手上＝收掉；發球課有藍色那段
  const S = rd('06-z-serve-turn.js'), vm = require('node:vm'), el = () => ({ style: {}, hidden: false, set innerHTML(v) { this.children = [el(), el(), el()]; }, classList: { s: {}, toggle(k, v) { this.s[k] = v; } } }), ui = { width: 852, height: 393 }, ball = { x: 426, y: 120, r: 8 };
  const C = { Math, JS_REL: 0.42, RP: { on: false }, VB: {}, SRVT: null, SRT: { max: 3 }, walk: { on: true }, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), document: { createElement: el }, $: (k) => C.el[k] ||= { appendChild() {} }, el: {}, vbScreen: () => ball, by: 5, vbHand: () => ({ y: 2.4 }), viewBox: () => ({ ui }) }; vm.createContext(C);
  const i = S.indexOf('function srtBar()'); vm.runInContext(S.slice(i, S.indexOf('\n}', i) + 2) + ';this.srtBar = srtBar;', C);
  const px = (v) => +String(v).match(/-?[\d.]+/)[0], show = (T, s = {}) => { C.walk.jserve = { t: 1, hit: false, ball: { position: { y: C.by } }, v0: { y: 5 }, aim: { court: {}, inside: true }, tn: { base: { tlz: 1 }, side: 1, at: 0, lo: -3, hi: 3, ...T }, ...s }; C.srtBar(); const E = C.VB.srtBar, [b, z, d] = E.children; return { E, l: px(b.style.left), w: px(b.style.width), d: px(d.style.transform), z, pos: E.style.transform.match(/-?[\d.]+/g).map(Number) }; };
  for (const side of [1, -1]) { const a = show({ side, at: 1.5 * side }), q = show({ side, at: -1.5 * side }); yes(a.d > 20 && q.d < -20, '往右滑圓點在右邊'); yes(a.l < a.d && a.l + a.w > a.d, '圓點在線上'); }
  { const a = show({}), c = show({ lo: -0.7, hi: 0.7 }), h = show({ lo: -0.5, hi: 3, side: -1 }); near(a.d, 0, 0.01, '沒轉＝正中間'); yes(c.w < a.w * 0.3 && c.w > 40, `蓄滿線變短 ${c.w}／${a.w}`); yes(h.l < -100 && h.l + h.w < 40, '兩邊不一樣長，左右要對'); yes(a.pos[0] === ball.x && a.pos[1] > ball.y + ball.r + 12, '在球的下面'); }
  { C.el['vm-call'] = { hidden: false }; show({}, { t: 0.2 }); yes(!C.el['vm-call'].hidden, '球還在手上：大字照常'); show({}); yes(C.el['vm-call'].hidden, '球離手：「輪到你發球」收掉，不蓋住球'); }
  { show({}, { hit: true }); yes(C.VB.srtBar.hidden, '打到球就收掉'); show({}); yes(!C.VB.srtBar.hidden, '下一球又有'); show({}, { t: 0.2 }); yes(C.VB.srtBar.hidden, '還在手上不畫'); C.RP.on = true; show({}); yes(C.VB.srtBar.hidden, '重播不畫'); C.RP.on = false; }
  { yes(!show({}).E.classList.s.dim, '球還高：清楚'); C.by = 2.9; yes(!show({}).E.classList.s.dim, '還沒到手：清楚'); C.by = 2.45; yes(show({}).E.classList.s.dim, '快打到：變淡，不擋手和球'); C.SRVT = { ph: 'turn', zone: [2, 4] }; yes(!show({}).E.classList.s.dim, '停住教換線：清楚'); C.SRVT = null; yes(!show({}, { t: 0.5 }).E.classList.s.dim, '剛出手往上飛：清楚'); C.by = 5; }
  { C.SRVT = { zone: [2.2, 4.6] }; const a = show({}); yes(!a.z.hidden && px(a.z.style.left) > 30 && px(a.z.style.width) > 50, '發球課：藍色那段'); C.SRVT = null; yes(show({}).z.hidden, '平常沒有'); }
}
// 1-1 使用者「他們沒有看到轉線的線」：從底線後面看，黃條在畫面上要夠粗、露在圓點兩邊、不是白的、不畫到邊線外；圓點跟黃條一樣高
{ const src = rd('06-z-serve-turn.js'), vm = require('node:vm'), pos = [], col = [], RY = [2.4, 0.5, -0.3], C = { Math, MAPX: { kind: '' }, PADDY_WY: 0.27, srvDotTex: () => 0, RING_PC: [RY], AIM_C: {}, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), toWorldOf: (_c, x, z) => [x, z], mapSoft: () => false, vbDirect: () => false, tpActive: () => C.tp, walk: { air: false }, camera: { fov: 60, position: {} },
    vbTiltToCam: (o, x, z, r, y0) => { o.position.y = y0 + r * 0.2; }, SGR: { n: 20, y: 0.022, thick: +src.match(/thick: ([\d.]+)/)[1], ink: [0, 0, 0], cream: [1, 1, 1], grey: [0.5, 0.5, 0.5], ring: [1, 1, 0] } }; vm.createContext(C);
  const mesh = () => ({ visible: false, geometry: { setDrawRange(a, b) { this.r = [a, b]; }, attributes: { position: { setXYZ: (i, ...v) => { pos[i] = v; } }, color: { setXYZW: (i, ...v) => { col[i] = v; } } } }, material: {}, scale: { setScalar(v) { this.v = v; }, copy() {} } });
  const g = { cells: mesh(), dot: mesh(), see: mesh(), dotSee: mesh(), dotOk: true, gc: { matrix: { set() {} } }, gd: { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } } } }; C.srvGridMake = () => g; C.VB = { srvGrid: g };
  vm.runInContext(src.slice(src.indexOf('function srvGrid(a) {')) + ';this.srvGrid = srvGrid;', C);
  for (const [name, y, x, H] of [['第一人稱', 1.62, 11.5, 720], ['第三人稱', 2.87, 12.5, 720], ['手機', 2.8, 11, 390]]) for (const depth of [4, 7.5, 8.8]) for (const tlz of [-4, 0, 3]) for (const R of [0.7, 3]) for (const inside of [true, false]) {
    Object.assign(C.camera.position, { x, y, z: 0 }); C.tp = y > 2; C.walk.air = !C.tp; const lo = Math.max(-4.2, tlz - R), hi = Math.min(4.2, tlz + R); if (hi - lo < 0.05) continue;
    C.srvGrid({ court: {}, sg: 1, inside, depth, tlz, tx: -depth, tz: tlz, tossed: true, lo, hi });
    const N = g.cells.geometry.r[1] / 6, Q = [...Array(N).keys()].map((q) => ({ p: pos.slice(q * 4, q * 4 + 4), c: col[q * 4] })), f = H / 2 / Math.tan(Math.PI / 6), [m, l, r] = Q.slice(-3), py = ([X, Y]) => f * (y - Y) / (x + X), tall = py(m.p[0]) - py(m.p[2]), w = `${name} 深 ${depth} 左右 ${tlz} 範圍 ${R}`;
    yes(N <= C.SGR.n, '格子數量裝得下'); yes(tall >= H * 0.008 && tall >= 3.2, `${w}：黃條太細 ${tall}`); yes(tall <= H * 0.03, `${w}：黃條太粗 ${tall}`);
    assert.deepEqual([...m.c.slice(0, 3)], inside ? RY : C.SGR.grey, '黃的（界外才灰）'); yes(Q.every((q) => q.c[0] !== 1), '拋出後沒有跟場地線很像的白線');
    const a = m.p[0][2], b = m.p[1][2]; yes(b - a >= g.dot.scale.v * 1.15 || b - a >= hi - lo, `${w}：圓點不能把黃條整個蓋住`); yes(a >= -4.5 - 1e-9 && b <= 4.5 + 1e-9 && a <= lo && b >= hi, '黃條剛好是能滑到的範圍'); near(l.p[1][2], a, 1e-9, '左邊的頭'); near(r.p[0][2], b, 1e-9, '右邊的頭');
    near(g.gd.position.y, (m.p[0][1] + m.p[2][1]) / 2, 0.12, '圓點在黃條上'); yes(g.see.visible === !C.tp, '只有第一人稱跳起來時透過自己的手'); if (g.see.visible) yes(g.see.geometry.r[0] + g.see.geometry.r[1] === N * 6 && g.see.geometry.r[1] === 36, '透出來的只有黃條');
  }
}
{ // 1-1 揮空：視線還在順順轉回前方時，自動跟球要先等，不然球一落地畫面一格往下拉；轉完（或手上又有球、起跳…）要放掉，不然自動跟球一直不動
  const src = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8'), end = /function srvCamEnd\(dt\) \{[\s\S]*?\n\}/.exec(src('06-interact.js'))[0];
  yes(/walk\.charge \|\| walk\.srvC \|\| performance\.now\(\)/.test(src('11-volley-control.js')), '視線還在轉時不自動跟球');
  const run = (o, hit) => { let calls = 0; const walk = { srvC: { hit }, ...o }; const f = new Function('walk', 'srvCamAfter', end + '; return srvCamEnd;')(walk, () => { calls++; }); let i = 0; while (walk.srvC && i < 600) { f(1 / 60); i++; } return [walk.srvC, calls]; };
  const [left, k] = run({}, false); yes(left === null && k >= 55 && k <= 65, `揮空後順順轉 1 秒就放掉 ${k}`);
  for (const o of [{ hold: {} }, { recv: {} }, { air: {} }, { dive: {} }]) { const [l, c] = run(o, false); yes(l === null && c === 0, '開始做別的動作就馬上放掉'); }
  yes(run({}, true)[0] === null, '打到的也要放掉');
}
console.log(`發球轉線檢查通過：${n} 項`);
