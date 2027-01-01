'use strict';
// 12-29 使用者「然後我發現扣球跟發球會頓一下欸」：碰球那一張畫面不准逼瀏覽器當場重新排版；第一次碰球要用的先靜靜跑過一遍
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const G = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, n) => { const i = s.search(new RegExp(`^ *function ${n}\\(`, 'm')); assert(i >= 0, '找不到 ' + n); const L = s.slice(i).split('\n'), pad = L[0].match(/^ */)[0]; if (/\}\s*(\/\/.*)?$/.test(L[0]) && !/\{\s*(\/\/.*)?$/.test(L[0])) return L[0]; const e = L.findIndex((x, k) => k && x === pad + '}'); return L.slice(0, e + 1).join('\n'); };
let n = 0; const ok = (v, m) => { assert(v, m); n++; };
const T = G('17-touch.js'), V = G('11-volley-control.js'), H = G('11-z-hit-warm.js');

// ---- 按鍵變大：換階段的那一張不量，畫完才量；結果跟以前一樣
{
  let asked = 0; const q = [], el = (x, y, w) => { const st = {}, c = new Set(); return { hidden: false, get offsetWidth() { asked++; return w; }, getBoundingClientRect() { asked++; return { left: x - w / 2, top: y - w / 2, width: w, height: w }; }, classList: { contains: (k) => c.has(k), add: (k) => c.add(k) }, style: { getPropertyValue: (k) => st[k] || '', setProperty: (k, v) => { st[k] = v; }, removeProperty: (k) => { delete st[k]; } }, st }; };
  const E = { TOUCH: { press: null }, document: { body: { className: '', classList: { contains: () => false } } }, HOST_BOX: { w: 844, h: 390 }, performance: { now: () => E.t }, t: 0, setTimeout: (f) => q.push(f), btn: { bump: el(700, 300, 90), set: el(600, 230, 64), spike: el(720, 180, 70) }, Math, Object, String };
  Object.defineProperty(E, 'innerWidth', { get() { asked++; return 844; } }); Object.defineProperty(E, 'innerHeight', { get() { asked++; return 390; } });
  vm.createContext(E); vm.runInContext("const GROW = { max: 1.25, rest: 0.92, gap: 5 }; let gId = null, gW = 0, gAt = 0, gQ = null;" + cut(T, 'growStep') + cut(T, 'growSet'), E);
  const step = (k, id) => vm.runInContext(`growStep('${k}', '${id}')`, E), flush = () => { for (const f of q.splice(0)) f(); };
  step('bump', 'a'); ok(asked === 0, '換階段的那一張不能問按鍵大小'); ok(q.length === 1, '排好等畫完再量');
  step('set', 'b'); ok(q.length === 1 && asked === 0, '還沒量又換階段：只量一次、量最新的'); flush();
  ok(+E.btn.set.st['--g'] > 1 && E.btn.bump.st['--g'] === '0.92', '輪到的那顆變大、旁邊縮小'); const c = asked; step('set', 'b'); ok(asked === c && !q.length, '沒換就不再量');
  E.t = 400; step('set', 'b'); ok(q.length === 1, '0.3 秒後再量一次'); flush();
  step('bump', 'c'); E.TOUCH.press = 1; const old = JSON.stringify(E.btn.bump.st); flush(); ok(JSON.stringify(E.btn.bump.st) === old, '手指按著：不變'); E.TOUCH.press = null; step('bump', 'c'); flush(); ok(+E.btn.bump.st['--g'] > 1, '放開後補量');
}
// ---- 跳字：不當場問、樣式先放好
{ const P = cut(V, 'vbPop'); ok(!/getBoundingClientRect|offsetWidth|innerWidth|clientWidth/.test(P) && /viewBox\(\)/.test(P), '跳字用共用的畫布位置，不當場問'); ok(/vbPopCss\(\)/.test(P) && /visibility = 'hidden'/.test(cut(V, 'vbPopWarm')), '樣式先放好，先做的那個字看不到'); }
{ // 12-30 手機：跳字會碰到右上角「視角」、選單就放到鍵的下面；離得遠的、電腦的照舊貼著球
  const at = (phone, w, h, nx, ny) => { let el; const E = { PHONE_VIEW: phone, camera: {}, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), lensNdc: (v) => v, viewBox: () => ({ cv: { left: 0, top: 0, width: w, height: h } }), vbPopCss() {}, setTimeout() {}, matchMedia: () => ({ matches: true }), document: { querySelectorAll: () => [], createElement: () => (el = { style: {}, querySelector: () => null }), body: { appendChild() {} } } };
    vm.createContext(E); vm.runInContext(cut(V, 'vbPop'), E); E.vbPop('Monster Block', '30', { clone: () => ({ project: () => ({ x: nx, y: ny, z: 0 }) }) }); return [parseFloat(el.style.left), parseFloat(el.style.top)]; };
  for (const [w, h] of [[844, 390], [667, 375], [932, 430], [1180, 820]]) for (let nx = -1; nx <= 1; nx += 0.1) { const fs = Math.min(54, Math.max(26, h * 0.054)), [x, y] = at(true, w, h, nx, 0.95); ok(x + fs * 7 <= w - 180 || y - fs * 0.8 >= 52, `${w}x${h} 跳字碰到右上角的鍵 ${x},${y}`); }
  ok(JSON.stringify(at(true, 844, 390, -0.6, 0.95)) === JSON.stringify(at(false, 844, 390, -0.6, 0.95)), '左邊的照舊'); ok(at(false, 844, 390, 0.6, 0.95)[1] < 60, '電腦照舊');
}
// ---- 先跑一遍：不出聲、不在對打中跑、不碰比賽
{
  ok(/vbHitWarm\(\)/.test(cut(V, 'vbWarmFx')) && !/await|return vbHitWarm/.test(cut(V, 'vbWarmFx').split('vbHitWarm')[1]), '預先準備會叫它，而且不等它（載入不會變久）');
  const log = [], q = []; class V3 { constructor(x, y, z) { Object.assign(this, { x, y, z }); } copy(o) { return Object.assign(this, { x: o.x, y: o.y, z: o.z }); } }
  const fn = (k) => (...a) => { log.push([k, ...a]); return k === 'jumpServePower' ? {} : undefined; }, E = { THREE: { Vector3: V3, Object3D: class { constructor() { this.position = new V3(0, 0, 0); } } }, setTimeout: (f, ms) => q.push([f, ms]), walk: { on: true }, RP: { on: false }, VM: { on: true, phase: 'rally' }, MFX: { on: true, lv: 2 }, reduceMotion: false, SFX: { on: true, ctx: {}, rec: null }, SMASH: { snd: 0.4 }, console, performance };
  for (const k of ['vbPopWarm', 'vbChargeOf', 'jumpServePower', 'jumpServeVel', 'serveVel', 'vbShotVel', 'vbTrailStart', 'moveFxHit', 'vbScreenFlash', 'smashLines', 'sfxPlay']) E[k] = fn(k);
  let warn = 0; E.console = { warn: () => warn++ }; vm.createContext(E); vm.runInContext(H + ';vbHitWarm();vbHitWarm();', E); ok(warn === 2, '得分的先備出錯，不能連累碰球的'); ok(q.length === 1, '只做一次'); const run = (k) => { for (let i = 0; i < k && q.length; i++) q.shift()[0](); };
  run(5); ok(!log.length && q.length === 1, '對打中先等著'); E.VM.phase = 'serve'; let most = 0; for (let i = 0; i < 9; i++) { run(1); most = Math.max(most, q.length ? q[0][1] : 0); } ok(!log.some((l) => l[0] === 'sfxPlay') && q.length === 1, '錄音還沒好：晚點再來'); E.SFX.rec = {}; run(5);
  const S = log.filter((l) => l[0] === 'sfxPlay'); ok(S.length === 2 && S.every((l) => l[4] === 0), '聲音音量是 0'); ok(E.SMASH.snd === 0.4, '重扣的聲音設定還原'); ok(!q.length, '做完就停');
  ok(log.filter((l) => l[0] === 'moveFxHit').every((l) => l[3].y === -50 && l[3].x === 500), '特效在地板下、很遠的地方'); ok(log.filter((l) => /smashLines|vbScreenFlash/.test(l[0])).every((l) => l[1] === 0), '全畫面的光亮度是 0');
  E.SFX.on = false; ok(!/netBallHit|vmOnTouch|staPay|vbImpact|vbShake|NET\.|sfx\(/.test(H.replace(/\/\/.*/g, '')), '不碰分數、體力、連線');
}
// ---- 27-01-01 第一次得分才出現的旗子、白圈、黃字，和第一顆球的影子：載入時用同一種畫法先畫過；換地圖重做
{
  const M = G('12-match-2v2.js'), I6 = G('06-interact.js'), mk = cut(M, 'vmMark'), drawn = [], added = [], gone = [], tm = [], empty = { isInstancedMesh: true, count: 0, geometry: 'g', material: 'm', renderOrder: 7 }, E = { console, mat: (c, o) => ({ c, ...o }), scene: { traverse: (f) => [empty, { isInstancedMesh: true, count: 3 }, { isMesh: true }].forEach(f), add: (m) => added.push(m), remove: (m) => gone.push(m) }, document: { createElement: () => ({ getContext: () => ({}) }) }, FLOOR_PO: { polygonOffset: true }, WARM: { keep: [] }, setTimeout: (f) => tm.push(f), vbPopSprite: () => ({ sprite: 1 }), realPrep: () => ({ then: (f) => { f(); return { catch() {} }; } }), vbWarmDraw: (L) => drawn.push(L),
    THREE: { Matrix4: class { makeScale() { return this; } setPosition(x, y) { this.y = y; return this; } }, InstancedMesh: class { constructor(g, m, n) { Object.assign(this, { g, m, n }); } setMatrixAt(i, m) { this.y = m.y; } dispose() { this.off = 1; } }, DoubleSide: 2, SRGBColorSpace: 'srgb', PlaneGeometry: class {}, CanvasTexture: class {}, Group: class { add() {} }, MeshBasicMaterial: class { constructor(o) { Object.assign(this, o); } }, Mesh: class { constructor(g, m) { this.material = m; } } } };
  vm.createContext(E); vm.runInContext(H + ';vbScoreWarm();vbScoreWarm();', E); ok(drawn.length === 2 && drawn[0].length === 5 && E.WARM.keep.length === 10, '每次預先準備都做，材質留著'); const [sh, rim, flag, pop, pole] = drawn[0], key = (m) => [!!m.map, m.side === 2, !!m.transparent, m.depthWrite === false, !!m.polygonOffset].join();
  const real = (s) => key({ map: /map: tex/.test(s), side: /DoubleSide/.test(s) ? 2 : 0, transparent: /transparent: true/.test(s), depthWrite: /depthWrite: false/.test(s) ? false : 1, polygonOffset: /FLOOR_PO/.test(s) }), mat = (s, re) => { const i = s.search(re); assert(i >= 0, '找不到 ' + re); return s.slice(i).match(/new THREE\.MeshBasicMaterial\(\{.*?\}\)/)[0]; };
  ok(key(rim.material) === real(mat(mk, /const rim = /)), '白圈'); ok(key(flag.material) === real(mat(mk, /const flag = /)), '旗子'); ok(key(sh.material) === real(mat(I6, /m = new THREE\.Mesh\(new THREE\.CircleGeometry\(0\.13/)), '球影子'); ok(pop.sprite, '黃字');
  ok(mk.includes(`'${pole.material.c}', 0, 0, 0, { metalness: ${pole.material.metalness}, roughness: ${pole.material.roughness} }`), '旗桿'); ok(added.length === 2 && added[0].g === 'g' && added[0].m === 'm' && added[0].n === 1 && added[0].y === -50 && added[0].renderOrder === 7, '空著的整批物件各畫一個，在地板下'); tm.forEach((f) => f()); ok(gone.length === 2 && gone[0].off && empty.count === 0, '畫完收掉，本尊不動');
}
console.log(`碰球不停格檢查通過（${n} 項）`);
