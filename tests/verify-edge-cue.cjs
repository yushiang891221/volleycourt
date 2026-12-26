'use strict';
// 12-26 使用者「一顆球打到越後面 應該是要越緊張的…不會妨礙遊玩」「球不在裏面 所以有提示球在哪裡的圖示」（07-z-edge-cue.js）
//   真的把這個檔案拿出來跑（假的畫面）：過網幾次開始變暗、落地 0.5 秒內退掉、球在邊邊讓開、重播沒有；球在畫面裡沒有光、在外面指對方向、越快到越亮
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), src = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-z-edge-cue.js'), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
class V3 { constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(o) { return this.set(o.x, o.y, o.z); } length() { return Math.hypot(this.x, this.y, this.z); } applyMatrix4(f) { return f(this); } }
const node = () => { const n = { style: {}, hidden: false, children: [], querySelector: () => node(), insertBefore() {} }; Object.defineProperty(n, 'innerHTML', { set(s) { n.children = (s.match(/<i>/g) || []).map(node); } }); return n; };
// 鏡頭站在原點看 -z；上下 60 度、畫面 2 比 1
const T = Math.tan(Math.PI / 6), ball = { rest: 0, m: { position: new V3(0, 0, -5) }, v: new V3() };
const E = { THREE: { Vector3: V3 }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), document: { createElement: node, documentElement: { classList: { contains: () => true } } }, window: {}, host: { clientWidth: 800, clientHeight: 400, insertBefore() {} }, $: node, labelRenderer: {},
  walk: { on: true, x: 0, z: 0 }, RP: { on: false }, CLS: { on: false }, LOBBY_MODE: false, roomSpectator: () => false, TUT_COACH: {}, reduceMotion: false, BALL_R: 0.105, LENS: { k: 0 }, lensNdc: (v) => v, frameNo: 1, camera: {},
  VIEW_SNAP: { f: 1, fov: 60, inv: (v) => v, pm: (v) => v.set(v.x / -v.z / T / 2, v.y / -v.z / T, 0) }, VM: { on: true, c: {}, phase: 'rally', ball }, balls: [ball], vmL: (x, z) => [z + 5, x], vbDrawnAt: (m) => m.position, Math, isFinite };
vm.createContext(E); vm.runInContext(src + '\n;globalThis.EDGE = EDGE; globalThis.F = { edgeStep, edgeLevel, edgeDir, edgeAt, edgeHurry };', E);
const { EDGE, F } = E; let now = 1000; const run = (s) => { for (let i = 0; i < s * 60; i++) { now += 1000 / 60; F.edgeStep(now); } }, at = (x, y, z) => ball.m.position.set(x, y, z);
const cross = (n) => { for (let i = 0; i < n; i++) { at(0, 0, ball.m.position.z > -5 ? -7 : -3); run(0.5); } }, dark = () => EDGE.tn && !EDGE.tn.hidden ? EDGE.tn.children.map((i) => +i.style.opacity) : [0, 0, 0, 0], sum = () => dark().reduce((a, b) => a + b, 0);
at(0, 0, -7); run(0.1); cross(3); run(2); ok(EDGE.n === 3 && sum() === 0, '過網 3 次以前四周不變暗');
cross(1); run(2); const d4 = sum(); cross(2); run(2); const d6 = sum(); cross(2); run(3); const d8 = Math.max(...dark()); ok(d4 > 0 && d6 > d4 && EDGE.n === 8 && EDGE.lv === 1, `之後越打越暗，第 8 次到頂（${d4.toFixed(2)}、${d6.toFixed(2)}、單邊 ${d8}）`);
cross(4); run(1); ok(EDGE.lv === 1 && Math.max(...dark()) <= 1, '再多打也不會更暗');
for (let i = 0, z = ball.m.position.z = -5.1; i < 20; i++) { at(0, 0, z + (i % 2 ? 0.2 : 0)); run(0.05); } ok(EDGE.n === 12, '擦網來回晃不會多算');
at(-2.1, 0, -2); run(0.4); { const [l, r] = dark(); ok(l < 0.02 && r > 0.6, `球靠近左邊時左邊讓開、右邊照舊（左 ${l}、右 ${r}）`); }
at(0, 0, -7); run(1.5); E.VM.phase = 'dead'; run(0.52); ok(sum() === 0 && EDGE.n === 0, '球落地 0.5 秒內退掉、重新算');
E.VM.phase = 'rally'; at(0, 0, -7); run(0.1); cross(8); run(3); E.RP.on = true; run(0.02); ok(sum() === 0 && EDGE.tn.hidden, '精華重播馬上沒有'); E.RP.on = false;
E.VM.phase = 'serve'; run(0.1); E.VM.phase = 'rally'; const lit = () => !!EDGE.el && !EDGE.el.hidden, pos = () => { const m = EDGE.el.style.transform.match(/translate\((.*?)px,(.*?)px\) rotate\((.*?)rad/); return [+m[1], +m[2], +m[3]]; };
at(0, 0, -5); run(1); ok(!lit(), '球在畫面裡沒有光'); at(5.7, 0, -5); run(0.5); ok(!lit(), '球貼著右邊、還在畫面裡：沒有光');
at(8, 0, -5); run(0.5); { const [x, y, r] = pos(); ok(lit() && x > 700 && Math.abs(y - 200) < 5 && Math.abs(r - Math.PI / 2) < 0.05, '球在右邊外面：光在右邊、弧朝右'); }
at(0, 8, -3); run(0.5); { const [x, y, r] = pos(); ok(Math.abs(x - 400) < 5 && y < 100 && Math.abs(r) < 0.05, '球在上面外面：光在上面'); }
at(0, -8, -3); run(0.5); { const [, y, r] = pos(); ok(y > 330 && Math.abs(Math.abs(r) - Math.PI) < 0.05, '球在腳下外面：光在下面'); }
at(-1, 1.5, 5); run(0.5); { const [x] = pos(); ok(x < 150, '球在左後方：光在左邊（往左轉）'); }
{ const x0 = pos()[0]; at(0.1, 1.5, 5); run(0.3); ok(Math.abs(pos()[0] - x0) < 60, '球在正背後左右小晃，光不會跳到另一邊'); }
const o = () => +EDGE.el.style.opacity; at(8, 1, -2); ball.v.set(5, 0, 0); run(1); const away = o(); ball.v.set(-14, 3, 3); run(0.6); ok(o() > away + 0.12, `往我這邊飛來比飛走亮（${o()}、${away}）`);
ok(F.edgeHurry(-6, 0, 1, -12, 1, 0) > F.edgeHurry(-6, 0, 1, -4, 4, 0) && F.edgeHurry(-6, 0, 1, 8, 1, 0) === 0, '越快到越亮；往外飛的不加亮');
at(0, 0, -5); run(0.12); ok(!lit(), '球一回到畫面，光 0.12 秒內就沒了'); at(8, 0, -5); run(0.3); E.VM.phase = 'dead'; run(0.2); ok(!lit(), '落地之後不用找球');
E.VM.phase = 'rally'; run(0.3); E.roomSpectator = () => true; run(0.05); ok(!lit() && EDGE.tn.hidden, '觀眾席沒有這兩個提示');
ok(!/blur|filter:|backdrop/.test(src), '沒有用模糊和濾鏡');
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); } console.log('PASS 四周的緊張感和找球的光');
