'use strict';
// 12-26 使用者「一顆球打到越後面 應該是要越緊張的…不會妨礙遊玩」「球不在裏面 所以有提示球在哪裡的圖示」（07-z-edge-cue.js）
//   真的把這個檔案拿出來跑（假的畫面）：過網幾次開始變暗、落地 0.5 秒內退掉、球在邊邊讓開、重播沒有；球在畫面裡沒有光、在外面指對方向、越快到越亮
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), src = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-z-edge-cue.js'), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } length() { return Math.hypot(this.x, this.y, this.z); } applyMatrix4(f) { return f(this); } }
const node = () => { const n = { style: {}, hidden: false, children: [], querySelector: () => node(), insertBefore() {}, appendChild(c) { n.children.push(c); } }; Object.defineProperty(n, 'innerHTML', { set(s) { n.children = (s.match(/<[is]>/g) || []).map(() => { const c = node(); c.children = [node()]; return c; }); } }); return n; };
// 鏡頭站在原點看 -z；上下 60 度、畫面 2 比 1
const T = Math.tan(Math.PI / 6), ball = { rest: 0, m: { position: new V3(0, 0, -5) }, v: new V3() };
let UI = [], PICS = []; const E = { BALLS: { classic: { img: 'a' }, molten: { img: 'm' } }, myBall: () => 'molten', Image: function () { PICS.push(this); }, THREE: { Vector3: V3 }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), document: { createElement: node, querySelector: () => null, querySelectorAll: () => UI.map((r) => ({ hidden: false, getBoundingClientRect: () => r })), documentElement: { classList: { contains: () => true } } }, window: {}, host: { clientWidth: 800, clientHeight: 400, getBoundingClientRect: () => ({ left: 0, top: 0 }), insertBefore() {} }, $: node, labelRenderer: {},
  walk: { on: true, x: 0, z: 0 }, RP: { on: false }, CLS: { on: false }, LOBBY_MODE: false, roomSpectator: () => false, TUT_COACH: {}, reduceMotion: false, BALL_R: 0.105, BALL_VIS: 1.54, LENS: { k: 0 }, lensNdc: (v) => v, frameNo: 1, camera: {},
  VIEW_SNAP: { f: 1, fov: 60, inv: (v) => v, pm: (v) => v.set(v.x / -v.z / T / 2, v.y / -v.z / T, 0) }, VM: { on: true, c: {}, phase: 'rally', ball }, balls: [ball], vmL: (x, z) => [z + 5, x], vbDrawnAt: (m) => m.position, getComputedStyle: () => ({ paddingLeft: '0px' }), screen: { orientation: { angle: 90 } }, Math, isFinite };
vm.createContext(E); vm.runInContext(src + '\n;globalThis.EDGE = EDGE; globalThis.F = { edgeStep, edgeLevel, edgeDir, edgeAt, edgeHurry, edgeNotch, edgeUnder, edgeS, edgeP, edgeLoop, edgeFree, edgeWrap };', E);
const { EDGE, F } = E; let now = 1000; const run = (s) => { for (let i = 0; i < s * 60; i++) { now += 1000 / 60; F.edgeStep(now); } }, at = (x, y, z) => ball.m.position.set(x, y, z);
const cross = (n) => { for (let i = 0; i < n; i++) { at(0, 0, ball.m.position.z > -5 ? -7 : -3); run(0.5); } }, dark = () => EDGE.tn && !EDGE.tn.hidden ? EDGE.tn.children.map((i) => +i.style.opacity) : [0, 0, 0, 0], sum = () => dark().reduce((a, b) => a + b, 0);
at(0, 0, -7); run(0.1); cross(3); run(2); ok(EDGE.n === 3 && sum() === 0, '過網 3 次以前四周不變暗');
cross(1); run(2); const d4 = sum(); cross(2); run(2); const d6 = sum(); cross(2); run(3); const d8 = Math.max(...dark()); ok(d4 > 0 && d6 > d4 && EDGE.n === 8 && EDGE.lv === 1, `之後越打越暗，第 8 次到頂（${d4.toFixed(2)}、${d6.toFixed(2)}、單邊 ${d8}）`);
cross(4); run(1); ok(EDGE.lv === 1 && Math.max(...dark()) <= 1, '再多打也不會更暗');
for (let i = 0, z = ball.m.position.z = -5.1; i < 20; i++) { at(0, 0, z + (i % 2 ? 0.2 : 0)); run(0.05); } ok(EDGE.n === 12, '擦網來回晃不會多算');
at(-2.1, 0, -2); run(0.4); { const [l, r] = dark(); ok(l < 0.02 && r > 0.6, `球靠近左邊時左邊讓開、右邊照舊（左 ${l}、右 ${r}）`); }
at(0, 0, -7); run(1.5); E.VM.phase = 'dead'; run(0.52); ok(sum() === 0 && EDGE.n === 0, '球落地 0.5 秒內退掉、重新算');
E.VM.phase = 'rally'; at(0, 0, -7); run(0.1); cross(8); run(3); E.RP.on = true; run(0.02); ok(sum() === 0 && EDGE.tn.hidden, '精華重播馬上沒有'); E.RP.on = false;
E.VM.phase = 'serve'; run(0.1); E.VM.phase = 'rally'; const lit = () => !!EDGE.el && !EDGE.el.hidden, bars = () => EDGE.el.children.slice(0, 2).map((n) => { const m = n.style.transform.match(/translate\((.*?)px,(.*?)px\) scale\((.*?),(.*?)\)/); return { x: +m[1], y: +m[2], sx: +m[3], sy: +m[4], o: +n.style.opacity }; }), pos = () => { const [v, h] = bars(), t = v.o >= h.o ? v : h; return [t.x, t.y, t.o, t]; };
at(0, 0, -5); run(1); ok(!lit(), '球在畫面裡沒有光'); at(5.7, 0, -5); run(0.5); ok(!lit(), '球貼著右邊、還在畫面裡：沒有光');
at(0, 1.9, -3); run(0.5); ok(!lit(), '球還露一點在上緣（手機的球畫得比較大）：沒有光'); at(0, 2.05, -3); run(0.5); ok(lit(), '整顆都出去了才亮'); at(8, 0, -5); run(0.5); { const [x, y, o, b] = pos(); ok(lit() && x === 800 && Math.abs(y - 200) < 5 && o === 1 && b.sx < 0, '球在右邊外面：光貼在螢幕最右邊、往裡面亮'); }
at(0, 8, -3); run(0.5); { const [x, y, o, b] = pos(); ok(Math.abs(x - 400) < 5 && y === 0 && o === 1 && b.sy > 0, '球在上面外面：光貼在最上面'); }
at(0, -8, -3); run(0.5); { const [, y, o, b] = pos(); ok(y === 400 && o === 1 && b.sy < 0, '球在腳下外面：光貼在最下面'); }
at(-1, 1.5, 5); run(0.5); { const [x] = pos(); ok(x === 0, '球在左後方：光在左邊（往左轉）'); }
{ const x0 = pos()[0]; at(0.1, 1.5, 5); run(0.3); ok(Math.abs(pos()[0] - x0) < 60, '球在正背後左右小晃，光不會跳到另一邊'); }
const o = () => +EDGE.el.style.opacity; at(8, 1, -2); ball.v.set(5, 0, 0); run(1); const away = o(); ball.v.set(-14, 3, 3); run(0.6); ok(o() > away + 0.12, `往我這邊飛來比飛走亮（${o()}、${away}）`);
ok(F.edgeHurry(-6, 0, 1, -12, 1, 0) > F.edgeHurry(-6, 0, 1, -4, 4, 0) && F.edgeHurry(-6, 0, 1, 8, 1, 0) === 0, '越快到越亮；往外飛的不加亮');
at(0, 0, -5); run(0.12); ok(!lit(), '球一回到畫面，光 0.12 秒內就沒了'); at(8, 0, -5); run(0.3); E.VM.phase = 'dead'; run(0.2); ok(!lit(), '落地之後不用找球');
E.VM.phase = 'rally'; run(0.3); E.roomSpectator = () => true; run(0.05); ok(!lit() && EDGE.tn.hidden, '觀眾席沒有這兩個提示');
{ let far = 0, corner = 0, dim = 9, jump = 0, was = null; for (let i = 0; i <= 720; i++) { const t = i * Math.PI / 360, a = F.edgeAt(Math.cos(t), Math.sin(t), 852, 393, 77), p = [a.v.o, a.v.y, a.h.x];
  if (Math.abs(a.v.y) > 393 / 2 - 77 + 0.01 || Math.abs(a.h.x) > 426 - 77 + 0.01) corner++; dim = Math.min(dim, a.v.o + a.h.o); if (was) { jump = Math.max(jump, Math.abs(p[0] - was[0])); far = Math.max(far, a.v.o > 0 && was[0] > 0 ? Math.abs(p[1] - was[1]) : 0); } was = p; }
  ok(!corner && Math.abs(dim - 1) < 1e-9 && jump < 0.15 && far < 12, '繞一整圈：不進圓角、換邊時一段淡掉一段亮起來，不會斷、不會跳'); }
ok(F.edgeNotch(-1, 0, 390, 47, 90) === 35 && F.edgeNotch(1, 0, 390, 47, 90) === 0 && F.edgeNotch(1, 0, 390, 59, 270) === 47 && F.edgeNotch(-1, 150, 390, 47, 90) === 0 && F.edgeNotch(-1, 0, 390, 0, 90) === 0, 'iPhone 瀏海那一邊中間往裡面讓開，其他地方都貼著邊');
{ const sb = { x: 0, w: 336, h: 34 }; ok(F.edgeUnder(0, 190, sb) === 34 && F.edgeUnder(150, 190, sb) === 34 && F.edgeUnder(400, 190, sb) === 0 && F.edgeUnder(0, 190, null) === 0, '球在頭頂：光貼在計分板下緣；離開計分板就貼最上面'); }
{ const css = fs.readFileSync(path.join(__dirname, '../src/gym/style.css'), 'utf8'), w = +css.match(/#edge-ball i:nth-child\(1\)[^}]*?width: (\d+)px/)[1]; at(8, 0.2, -2); E.VM.phase = 'rally'; E.roomSpectator = () => false; ball.v.set(-14, 3, 3); run(1); const b = pos()[3]; ok(w * Math.abs(b.sx) >= 40 && w * Math.abs(b.sx) <= 60 && 200 * b.sy >= 140 && 200 * b.sy <= 215, `最亮的時候看得清楚、又不佔畫面： ${(w * Math.abs(b.sx)).toFixed(0)} 寬（連光暈）、${(200 * b.sy).toFixed(0)} 長`); }
{ let asked = 0; Object.defineProperty(E.host, 'clientWidth', { get() { asked++; return 800; } }); Object.defineProperty(E.host, 'clientHeight', { get() { asked++; return 400; } });
  vm.runInContext('HOST_BOX.w = 800; HOST_BOX.h = 400;', E); run(1); ok(asked === 0, '畫面大小沒變時不重問：每張都問會逼網頁當場重算樣式，慢手機一張多 1.2 毫秒');
  const G = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game/' + f), 'utf8'), cut = (s, a) => { const i = s.indexOf('function ' + a + '('); return s.slice(i, s.indexOf('\n}', i)); };
  ok(/HOST_BOX\.w = host\.clientWidth/.test(cut(G('14-loop.js'), 'resize')) && /HOST_BOX\.cv = null/.test(cut(G('14-loop.js'), 'resize')), '大小變了（轉方向）會更新');
  ok(![cut(G('13-match-6v6.js'), 'vmTouchNum'), cut(G('11-volley-control.js'), 'vbScreen')].some((s) => !/viewBox\(\)/.test(s) || /getBoundingClientRect|innerWidth\b(?!.*也會)/.test(s)), '碰球數字、時機圈用共用的畫布位置');
  ok(![cut(G('12-match-2v2.js'), 'vbTouchFx'), cut(G('12-match-2v2.js'), 'vbBlockFx'), cut(G('12-match-2v2.js'), 'vbWallFx'), cut(G('11-volley-control.js'), 'fpHitFx')].some((s) => !/fxFlat\(/.test(s) || /DoubleSide/.test(s)) && /fxFlatWarm\(\)\]/.test(G('11-volley-control.js')), '攔網、碰球的平面特效一次畫完，進場先備好（以前第一次出現會頓一下）'); }
// 12-29 使用者「可以加一個小箭頭跟小排球的符號 然後這個小排球會取決於你用什麼排球造型」
{ const mk = () => { const m = EDGE.mk.style.transform.match(/translate\((.*?)px,(.*?)px\) scale\((.*?)\)/); return [+m[1], +m[2], +m[3], +EDGE.mk.children[0].style.transform.match(/rotate\((.*?)rad/)[1]]; };
  E.host.clientWidth; vm.runInContext('HOST_BOX.w = 852; HOST_BOX.h = 393;', E); const show = (x, y, z, s = 0.6) => { at(0, 0, -5); run(0.3); at(x, y, z); ball.v.set(0, 0, 0); run(s); return mk(); };
  ok(PICS.length === 1 && PICS[0].src === 'm' && EDGE.mk.children[1] === PICS[0], '小排球＝自己裝備的那顆，進場只讀一次圖');
  { const [x, y, , r] = show(8, 0, -5); ok(x > 780 && x < 852 - 20 && Math.abs(y - 196) < 6 && Math.abs(r) < 0.1, `球在右邊：小球貼右邊、箭頭往右（${x},${y}）`); }
  { const [x, y, , r] = show(0, 8, -3); ok(y > 20 && y < 60 && Math.abs(x - 426) < 6 && Math.abs(r + Math.PI / 2) < 0.1, '球在上面：小球貼上緣、箭頭往上'); }
  { const [x, , , r] = show(-3, 0, 5); ok(x < 72 && Math.abs(Math.abs(r) - Math.PI) < 0.2, '球在左後方：小球貼左邊、箭頭往左'); }
  { let far = 0, c = 9e9, was = null, step = 0, big = 0; show(8, 0, -5); for (let i = 0; i <= 600; i++) { const t = i / 600 * Math.PI * 2; at(9 * Math.cos(t), 9 * Math.sin(t), -0.5); run(1 / 60); const [x, y, k] = mk(); c = Math.min(c, x, 852 - x, y, 393 - y); far = Math.max(far, Math.min(x, 852 - x, y, 393 - y)); if (was) step = Math.max(step, Math.hypot(x - was[0], y - was[1])); was = [x, y]; big = Math.max(big, k); if (k * 34 > 26) ok(false, '太大'); }
    ok(big * 34 >= 22 /* 12-29 使用者「方向小球太大」：手機約 23 */ && c >= 37 * big / 1.1 && far < 60 && step < 40, `繞一整圈都貼著邊、整顆在畫面裡、不跳（離邊 ${c.toFixed(0)}～${far.toFixed(0)}，一張最多走 ${step.toFixed(0)}）`); }
  { const A = 390, B = 160, L = F.edgeLoop(A, B); let bad = 0; for (let s = 0; s < L; s += 7) { const [x, y] = F.edgeP(s, A, B), q = F.edgeS(x / 426, -y / 196.5, 2, 2, 1e9, 1e9); if (Math.abs(Math.abs(x) - A) > 1e-6 && Math.abs(Math.abs(y) - B) > 1e-6) bad++; const k = F.edgeS(x, -y, 2 * A, 2 * B, A, B); if (Math.abs(F.edgeWrap(k - s, L)) > 1e-6) bad++; } ok(!bad, '位置算過去再算回來一樣'); }
  UI = [{ left: 600, top: 180, right: 852, bottom: 393, width: 252, height: 213 }, { left: 0, top: 230, right: 150, bottom: 393, width: 150, height: 163 }];   // 右下動作鍵、左下搖桿
  { let hit = 0, back = 0, n = 0, was = null, step = 0; show(8, 0, -5); for (let i = 0; i <= 1200; i++) { const t = i / 1200 * Math.PI * 2; at(9 * Math.cos(t), 9 * Math.sin(t), -0.5); run(1 / 30); const [x, y] = mk(), on = UI.some((r) => Math.hypot(x - Math.max(r.left, Math.min(r.right, x)), y - Math.max(r.top, Math.min(r.bottom, y))) < 15); n++; if (on) hit++; if (was) { step = Math.max(step, Math.hypot(x - was[0], y - was[1])); } was = [x, y]; }
    ok(hit / n < 0.03, `按鍵、搖桿的地方讓到旁邊（1201 張裡 ${hit} 張正從底下滑過去）`); void back; void step; }
  { at(0, 0, -5); run(0.3); at(8, -3, -5); run(0.02); const [x, y] = mk(); ok(!(x > 600 && y > 180) && !(x < 150 && y > 230), `一出現就在空位（${x},${y}）`); const a = mk(); let j = 0; for (let i = 0; i < 40; i++) { at(8, -3 + (i % 2 ? 0.05 : -0.05), -5); run(1 / 60); j = Math.max(j, Math.hypot(mk()[0] - a[0], mk()[1] - a[1])); } ok(j < 12, '球小晃時不會在按鍵兩邊跳來跳去'); }
  { const t0 = process.hrtime.bigint(); for (let i = 0; i < 20000; i++) { const t = i / 300; F.edgeStep(now += 16.7); at(9 * Math.cos(t), 9 * Math.sin(t), -0.5); } const ms = Number(process.hrtime.bigint() - t0) / 2e10; ok(ms < 0.05, `整段一張 ${ms.toFixed(4)} 毫秒`); }
  at(0, 0, -5); run(0.12); ok(!lit(), '球回到畫面：小排球一起收掉'); at(8, 0, -5); run(0.3); E.RP.on = true; run(0.02); ok(!lit(), '重播沒有'); E.RP.on = false; UI = []; }
ok(!/blur|filter:|backdrop/.test(src), '沒有用模糊和濾鏡');
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); } console.log('PASS 四周的緊張感和找球的光');
