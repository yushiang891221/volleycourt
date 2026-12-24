// 扣球說太早太晚（12-24 使用者選「扣球說太早太晚」）：抽出遊戲真正的起跳、揮臂、扣球函式，一格一格打
// 一、放得早＝揮太早、放得晚＝揮太晚、放得準＝照舊寫打點高度；揮空也說對；根本構不到、吊球不說
// 二、只多說原因：開和關，出手（球速、方向、準度、時間）要一模一樣；正式站預設關、測試站預設開
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), THREE = require(path.join(root, 'server/node_modules/three/build/three.cjs'));
const V = fs.readFileSync(path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8').replace(/\r\n/g, '\n');
const line = t => { const i = V.indexOf('\n' + t) + 1; assert(i, '找不到 ' + t); return V.slice(i, V.indexOf('\n', i)); };
const fn = n => { const i = V.indexOf('\nfunction ' + n + '(') + 1; assert(i, '找不到 ' + n); const one = V.slice(i, V.indexOf('\n', i)); return one.split('{').length === one.split('}').length ? one : V.slice(i, V.indexOf('\n}', i) + 2); };
const F = ['vbHandX', 'vbHand', 'vbJumpVy', 'vbJump', 'vbAirStep', 'vbSpikeCamOffset', 'vbClearAir', 'vbApproachFix', 'vbAttack', 'vbChargeOf', 'vbChargeStep', 'vbSwingStep', 'vbShotVel', 'vbSpikeScore', 'vbSpikeShow', 'vbSpikeNear', 'vbSpikeSoon', 'vbHitAttack', 'vbNext'];
const L = ['const VB_REACH', 'const vbFwd', 'const RUN_JUMP', 'const vbPlainJump', 'const ROLE_SUPER', 'const vbHangK', 'const CAM_SPIKE_MAX', 'const CHG ', 'const SPK_KMH', 'const JUMP_G', 'const SPKTIP', 'const vbSpikeBalls', 'const VB_GRADE'].map(line).join('\n');
const code = L + '\n' + F.map(fn).join('\n'), own = new Set(F); for (const m of L.matchAll(/(?:^const |, )([A-Za-z_]+) = /gm)) own.add(m[1]);
const OFF = new Set(['okAtkCap', 'itSmallSpike', 'vbDumpSpot']);
function world() {
  const T = { t: 1e5 }, out = [], court = { rot: 0, id: 0 };
  const walk = { x: 4, z: 0, yaw: Math.PI / 2, pitch: 0.1, vel: [-4, 0], on: true, keys: new Set(), flash: 0 };
  const E = { THREE, Math, Number, Object, Array, Infinity, undefined, walk, EYE: 1.62, BALL_R: 0.105, NET: { on: false }, VM: { on: false }, VM_OPT: {}, VB: { assist: true, assistM: 5, ts: 0.7, dt: 1 / 60 }, balls: [], NETS: { n: { h: 2.43 } }, state: { net: 'n' }, MREC: {}, VBSettings: { values: {} },
    camera: { position: new THREE.Vector3(4, 1.62, 0) }, hands: {}, pose: 'hold', performance: { now: () => T.t }, clamp: (a, l, h) => Math.max(l, Math.min(h, a)), gameRandom: () => 0.5, vbCourt: () => ({ c: court, lx: walk.x, lz: walk.z }), toLocalOf: (c, a, b) => [a, b], toWorldOf: (c, a, b) => [a, b],
    myLeft: () => false, staUse: () => true, staPay: () => 1, staCost: () => 0, collide: (a, b) => [a, b], rkGauss: () => 0, funPanK: () => 1, vbOwnSide: () => true, window: { __gym: {} }, $: () => null, tutEv: (k, o) => out.push([k, o]), vbMine: b => { b.mine = true; b.mineT = T.t; },
    vbLaunch: (b, p, v, kind, q) => { b.v.copy(v); out.push(['hit', [...v.toArray(), q, T.t].join()]); }, vbPop: (a, b) => out.push(['pop', (a + '|' + b).replace(/<[^>]*>/g, '')]) };
  const env = new Proxy(E, { has: (t, k) => typeof k === 'string' && !own.has(k), get: (t, k) => k === Symbol.unscopables || OFF.has(k) ? undefined : k in t ? t[k] : () => undefined, set: (t, k, v) => { t[k] = v; return true; } });
  const api = new Function('env', `with (env) { ${code}\n return { vbJump, vbAirStep, vbAttack, vbSwingStep, vbHand, SPKTIP }; }`)(env);
  const step = dt => { T.t += dt * 1000; E.VB.dt = dt; const h = dt * 0.7; for (const b of E.balls) { b.v.y -= 9.8 * h; b.m.position.addScaledVector(b.v, h); } const y = api.vbAirStep(dt); if (walk.air) { walk.x += walk.air.vx * dt; walk.z += walk.air.vz * dt; } E.camera.position.set(walk.x, 1.62 + y, walk.z); api.vbSwingStep(dt); };
  return { E, walk, out, api, step };
}
let top = null; { const w = world(); w.api.vbJump('attack'); let hi = 0; for (let i = 0; i < 90; i++) { w.step(1 / 60); const H = w.api.vbHand(); if (H.y > hi) { hi = H.y; top = { t: (i + 1) / 60, H }; } } }
// 舉球員從旁邊舉過來，1.2 秒時剛好到最高點的手邊；jump、rel＝起跳、放開比最好的時間早（負）晚（正）幾秒；dz＝球偏多少 m
function hit({ on = true, jump = 0, rel = 0, dz = 0, tip = false } = {}) {
  const w = world(), s = 1.2 * 0.7; w.api.SPKTIP.on = on;
  w.E.balls.push({ m: { position: new THREE.Vector3(top.H.x, top.H.y + 3.2 * s - 4.9 * s * s, top.H.z + dz - 2.6 * s) }, v: new THREE.Vector3(0, -3.2 + 9.8 * s, 2.6), rest: 0 });
  const ev = [[1.2 - top.t + jump, () => w.api.vbJump('attack')], [1.2 + rel, () => { if (w.walk.air) w.api.vbAttack(tip, tip ? null : 0.8); }]];
  for (let i = 0; i < 170; i++) { for (const e of ev) if (!e.d && i / 60 >= e[0] - 1e-6) { e.d = 1; e[1](); } w.step(1 / 60); }
  const get = k => w.out.filter(o => o[0] === k).map(o => o[1]); return { pop: get('pop').join(' '), pops: get('pop').length, shot: get('hit').join(' '), km: get('atk')[0]?.km };
}
const best = hit({ rel: -0.05 }); assert(best.km > 130 && /^\d+km\/h\|\d\.\d\dm$/.test(best.pop), '打得準照舊寫高度：' + JSON.stringify(best));
for (const rel of [-0.4, -0.3, -0.2]) assert.match(hit({ rel }).pop, /^\d+km\/h\|揮太早$/, '放得早 ' + rel);
for (const rel of [0.05, 0.1, 0.2]) assert.match(hit({ rel }).pop, /^\d+km\/h\|揮太晚$/, '放得晚 ' + rel);
{ const e = hit({ jump: -0.5, rel: -0.45 }), l = hit({ rel: 0.35 }); assert(!e.shot && e.pop === '揮太早|', '太早揮空：' + JSON.stringify(e)); assert(!l.shot && l.pop === '揮太晚|', '太晚揮空：' + JSON.stringify(l)); }
{ const far = hit({ dz: 3 }); assert(!far.shot && !far.pops, '根本構不到：不說'); assert.equal(hit({ rel: -0.3, tip: true }).pops, 0, '吊球不說'); assert.equal(hit({ on: false, rel: 0.35 }).pops, 0, '舊的：揮空照舊不跳字'); assert.match(hit({ on: false, rel: 0.1 }).pop, /\|\d\.\d\dm$/, '舊的：照舊寫高度'); }
let n = 0, fast = 0; for (let r = -30; r <= 24; r += 3) for (const dz of [-0.4, 0, 0.4]) for (const jump of [-0.15, 0, 0.15]) {
  const a = hit({ rel: r / 60, dz, jump }), b = hit({ on: false, rel: r / 60, dz, jump }); n++;
  assert.equal(a.shot, b.shot, '出手要一樣'); assert.equal(a.km, b.km); assert(a.pops <= 1, '一次最多一組字');
  if (a.km >= 115) { fast++; assert(!/揮太/.test(a.pop), '打得快就不要說：' + a.pop); }
}
assert(fast > 3);
// 站別：正式站一律開（12-24 使用者說可以）、不放鈕；測試站預設開，記得住
const init = V.slice(V.indexOf('(function spkTipInit'), V.indexOf('})();', V.indexOf('(function spkTipInit')) + 5);
const site = (hostname, search = '', saved = null) => { const S = { on: false }; let btn = 0; new Function('SPKTIP', 'location', 'localStorage', 'document', 'testDock', 'addEventListener', init)(S, { hostname, search }, { getItem: () => saved, setItem() {} }, { body: {}, createElement: () => ({ style: {}, addEventListener() {} }) }, () => btn++, () => {}); return [S.on, btn]; };
assert.deepEqual(site('playone.fyi'), [true, 0]); assert.deepEqual(site('playone.fyi', '?spt=0', '0'), [true, 0]); assert.deepEqual(site('private-test.volleycourt-static.pages.dev'), [true, 1]); assert.deepEqual(site('private-test.volleycourt-static.pages.dev', '', '0'), [false, 1]);
for (const f of ['en', 'ja']) { const d = fs.readFileSync(path.join(root, `js/i18n/${f}.js`), 'utf8'); for (const w of ['揮太早', '揮太晚']) assert(d.includes(`"${w}":`), f + ' 沒有 ' + w); }
console.log(`PASS spike-tip：太早、太晚、揮空都說對，打得準不說；新舊 ${n} 球出手一模一樣`);
