'use strict';
// 27-01-02 加入別人的比賽（有伺服器裁判的都是）：旁邊明明沒人，自己接球、舉球卻亂噴
//   電腦由伺服器動，這台的 a.x、a.z 停在舊的地方；「兩人同時碰球」拿舊位置來比 → 那裡像站著一個看不見的隊友。現在看畫面上的人站哪（vmPos）
//   跑真的 vbLaunch、vmSimMate、vmPos、pfPick。SRC=舊版 src/gym/game 可以拿來比
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const dir = process.env.SRC || path.join(__dirname, '../src/gym/game'), rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, ''), fn = (s, n) => { const i = s.indexOf('function ' + n + '('); assert(i >= 0, n); return s.slice(i, s.indexOf('\n}', i) + 2); };
const two = rd('12-match-2v2.js'), six = rd('13-match-6v6.js'), ctl = rd('11-volley-control.js'), feel = rd('11-y-phone-feel.js'), now = six.match(/const vmPosNow = [^\n]*/)[0].replace('const', 'var');
(async () => {
  const THREE = await import(pathToFileURL(path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js')).href), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // 我站 (5,0)、球在手上；ai＝{ 代號: [舊位置（a.x、a.z）, 畫面上真的站哪, 離地] }；turn＝球場轉 180 度（世界座標和球場座標不一樣）。回傳：球有沒有亂噴
  function hit({ host = false, kind = 'bump', ai = {}, tc = [1, 3, 'foe', 0], manual = false, turn = false, n = 4 } = {}) {
    const k = turn ? -1 : 1, ais = new Map(Object.entries(ai).map(([id, [old, at, y = 0]]) => [id, { id, team: 0, x: old[0], z: old[1], y, av: { g: { position: V(at[0] * k, 0, at[1] * k) } } }]));
    const c = { Math, THREE, VM: { on: true, host, phase: 'rally', six: n > 2, ai: ais, team: [['me', ...ais.keys()], ['foe']], tc: host ? null : tc, touch: host ? { team: tc[0], n: tc[1], last: tc[2] } : { team: -1, n: 0, last: null } }, NET: { on: false, peers: new Map() }, walk: { x: 5 * k, z: 0 }, vmMe: () => 'me', vmTeamOf: (id) => (id === 'foe' ? 1 : 0), vmSide: (t) => (t ? -1 : 1), vmL: (x, z) => [x * k, z * k], vmW: (x, z) => [x * k, z * k], vmThird: () => false, vbCourt: () => null, vbNetCourts: () => [], vbSpinFor: () => null, vbImpact() {}, gameRandom: () => 0.37, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) };
    vm.createContext(c); vm.runInContext(fn(two, 'vmPos') + fn(two, 'vmSimMate') + fn(two, 'vbShankVel') + fn(ctl, 'vbLaunch') + six.match(/const vmTouchNow = [^\n]*/)[0].replace('const', 'var') + '\n' + now, c);
    const b = { m: { position: V(4.7 * k, 1, 0) }, v: V(0, 0, 0) }, out = V(-3 * k, 7, 1); c.vbLaunch(b, b.m.position.clone(), out.clone(), kind, 0.9, !manual); return b.v.distanceTo(out) > 0.01;
  }
  const GHOST = { b: [[5, 0.3], [2, 3]], c: [[6, 2], [7, -3]] }, NEAR = { b: [[6, 2], [4.6, 0.5]] };
  for (const turn of [false, true]) for (const n of [2, 4, 6]) for (const kind of ['bump', 'set']) for (const manual of [false, true]) { const o = { turn, n, kind, manual }, t = JSON.stringify(o);
    assert.equal(hit({ ...o, ai: GHOST }), false, '電腦早就走開了，我在他的舊位置碰球：不能亂噴 ' + t); assert.equal(hit({ ...o, ai: NEAR }), true, '真的有人貼著一起碰：照舊亂噴 ' + t);
    assert.equal(hit({ ...o, host: true, ai: { b: [[4.6, 0.5], [0, 0]] } }), true, '自己當裁判：照舊看 a.x、a.z ' + t); assert.equal(hit({ ...o, host: true, ai: { b: [[2, 3], [0, 0]] } }), false, t); }
  assert.equal(hit({ ai: { b: [[6, 2], [4.6, 0.5], 0.4] } }), false, '跳起來的隊友不算');
  for (const manual of [false, true]) assert.equal(hit({ kind: 'set', manual, tc: [0, 1, 'b', 0], ai: { b: [[6, 2], [4.7, 0.2]] } }), false, '他剛傳給我、還站在球旁邊（比我近）：不是搶球');
  { // 算「這顆舉給誰」不能動到別人的座標，而且要用真的位置算
    const ai = new Map([['b', { id: 'b', x: 6, z: 2, av: { g: { position: V(1.5, 0, 3) } } }], ['c', { id: 'c', x: -6, z: 2, av: { g: { position: V(-4, 0, 1) } } }]]), seen = {}; let who = null;
    const c = { Math, VM: { host: false, ai, team: [['me', 'b'], ['c']] }, NET: { peers: new Map() }, walk: { x: 5, z: 0 }, vmMe: () => 'me', vmL: (x, z) => [x, z], vmW: (x, z) => [x, z], vm6Front: () => true, vm6AttackerFor: () => { who = c.vmPos('b'); return 'b'; } }; vm.createContext(c); vm.runInContext(fn(two, 'vmPos') + now + '\n' + fn(feel, 'pfPick'), c);
    assert.equal(c.pfPick({ x: 1.5, z: 3, b: {} }, 0, 'me'), 'b'); assert.deepEqual([...ai.values()].map((a) => [a.x, a.z]), [[6, 2], [-6, 2]], '算扣球圈時改到了電腦的座標'); assert.deepEqual([who.x, who.z], [1.5, 3], '要用畫面上的位置選人'); }
  console.log('PASS 加入別人的比賽：旁邊沒人，接球、舉球不會亂噴；真的有人貼著同時碰照舊');
})().catch((e) => { console.error(e); process.exit(1); });
