'use strict';
// 12-29 使用者看朋友玩：「他是發球發超遠」「而且只有他」：發多遠會記到下一球，以前推到底就每一球都瞄在界外
//   這裡用真的程式片段：手機「扣」的拖曳、拖右半邊畫面、電腦滾輪和觸控板 → 落點圈都要在場內
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src/gym/game', f), 'utf8').replace(/\r/g, '');
const I6 = read('06-interact.js'), T17 = read('17-touch.js'), R9 = read('09-replay.js'), P4 = read('04-planner-legacy.js');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
const core = cut(I6, 'const SRV_D = {', 'function vbServeAim() {') + cut(I6, 'function vbServeAim() {', '\n}') + '\n}\n';
const moveSpike = cut(T17, "        if (p.hold) { if (!gy) walk.yaw = p.yaw", '\n'), movePic = cut(R9, "  if (e.pointerType === 'touch' && walk.hold && !walk.air", '\n'), wheel = cut(P4, '  if (walk.on && walk.hold && (VM.on || vbCourt()))', '\n');
function game() {
  const E = { VB: {}, walk: { on: true, x: 10, z: 0, yaw: Math.PI / 2, hold: {}, air: null }, VM: { on: true }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), BALL_R: 0.105, vbCourt: () => null, vbNetCourts: () => [{}], toLocalOf: (c, x, z) => [x, z], toWorldOf: (c, x, z) => [x, z], now: 0 };
  const k = Object.keys(E), f = new Function(...k, `${core}\nconst sens = 0.006, l = {}; return { SRV_D, srvWheel, vbServeAim, key(p, dx, dy) { const gy = false; ${moveSpike}\n }, pic(e, dx, dy) { ${movePic}\n }, newPic() { delete l.hb; }, wheel(e) { ${wheel}\n } };`)(...k.map((n) => E[n]));
  const inside = (t) => { const a = f.vbServeAim(); assert(a && a.inside && a.depth <= 8.7 && Math.abs(a.tx) <= 8.7 + 1e-9, `${t}：落點圈在場內（離網 ${a && a.depth}）`); return a.depth; };
  return { ...f, E, inside, depth: () => E.VB.aimDepth ?? 6 };
}
// 手機：連續 10 球，每次按住都往上滑 60 點
{ const g = game(); assert.equal(g.inside('沒動過'), 6); let was = 6; for (let i = 0; i < 10; i++) { const p = { hold: true, yaw: g.E.walk.yaw, depth: g.depth() }; for (let y = 5; y <= 60; y += 5) { g.key(p, 0, -y); g.inside('第 ' + (i + 1) + ' 球滑到 ' + y); } assert(g.depth() >= was, '往上滑只會變遠或停住'); was = g.depth(); } assert.equal(was, 8.7);
  const p = { hold: true, yaw: 0, depth: g.depth() }; g.key(p, 0, 80); assert(g.depth() < 8, '滑到底了，往下滑馬上拉得回來'); }
// 小滑不算、左右照舊、記得上一次
{ const g = game(), p = { hold: true, yaw: 1, depth: 6 }; for (const y of [-14, -6, 3, 14]) { g.key(p, 20, y); assert.equal(g.depth(), 6, '14 點內不算'); } assert(Math.abs(g.E.walk.yaw - 0.9) < 1e-9, '左右一樣靈敏');
  g.key(p, 0, -64); const d = g.depth(); assert(Math.abs(d - 6.75) < 1e-9, '多滑的部分才算：' + d); g.key({ hold: true, yaw: 1, depth: d }, 0, -5); assert.equal(g.depth(), d, '下一球記得上一次的遠近'); }
// 手機拖右半邊畫面：同一套；換一顆球、手指沒離開也不會跳
{ const g = game(); let y = 300; const drag = (n) => { for (let i = 0; i < Math.abs(n); i += 4) { y += Math.sign(n) * 4; g.pic({ pointerType: 'touch', clientY: y }, 0, Math.sign(n) * 4); g.inside('拖畫面'); } };
  drag(-12); assert.equal(g.depth(), 6, '小滑不算'); drag(-52); assert(Math.abs(g.depth() - 6.75) < 1e-9); const d = g.depth(); g.E.walk.hold = {}; drag(-8); assert.equal(g.depth(), d, '新的一球從現在的遠近開始'); for (let i = 0; i < 10; i++) { g.newPic(); drag(-60); } assert.equal(g.depth(), 8.7); }
// 電腦：滑鼠一格 0.25；觸控板一次 40 個小事件最多動 0.5，連滑 20 次也在場內；橫向滑不算
{ const g = game(), W = (deltaY, deltaMode = 0) => g.wheel({ deltaY, deltaMode, preventDefault() {} }), real = performance.now; let t = 1000; Object.defineProperty(performance, 'now', { value: () => t, configurable: true, writable: true });
  try {
    for (const [d, m] of [[-100, 0], [-120, 0], [-67, 0], [-3, 1]]) { const a = g.depth(); W(d, m); assert(Math.abs(g.depth() - a - 0.25) < 1e-9, `滾一格 0.25（${d}）`); } W(100); assert.equal(g.depth(), 6.75); W(0); assert.equal(g.depth(), 6.75, '橫向滑不算');
    for (const v of [2, 4, 12, 40]) { g.E.VB.aimDepth = 6; t += 1000; for (let i = 0; i < 40; i++) { t += 16; W(-v); g.inside('觸控板'); } const m = g.depth() - 6; assert(m > 0.15 && m <= 0.5 + 1e-9, `觸控板輕滑一次動 ${m}`); }
    g.E.VB.aimDepth = 6; for (let k = 0; k < 20; k++) { t += 1000; for (let i = 0; i < 40; i++) { t += 16; W(-10); g.inside('連滑'); } } assert.equal(g.depth(), 8.7); for (let i = 0; i < 40; i++) W(-300); g.inside('滾輪滾到底');
    t += 1000; for (let i = 0; i < 60; i++) W(300); assert.equal(g.depth(), 2.5, '最近照舊');
  } finally { Object.defineProperty(performance, 'now', { value: real, configurable: true, writable: true }); }
}
for (const [n, s] of [['06', I6], ['17', T17], ['09', R9], ['04', P4]]) assert(!/VB\.aimDepth = clamp\((?!v, SRV_D)/.test(s), n + '：改遠近只能走 srvDepth');
console.log('PASS 發球瞄準：手機連滑 10 球、拖畫面、滑鼠滾輪、觸控板，落點圈都停在場內；小滑不算；記得上一次的遠近');
