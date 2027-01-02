'use strict';
// 27-01-02 使用者「電腦互動性」：3～6 人球在對面時身體也跟著球轉、隊友得分時轉過去看他（07-z-ai-look.js ailTurn、ailSee，07-z-life.js lifeOnPoint）
//   只准動畫面；不能甩來甩去；轉得比手機省計算的門檻慢（07-z-ready.js |_turn| > 0.6 就每張都算）；得分要在切精華（0.9 秒）以前看得到。不開比賽，很輕
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const rd = (f) => fs.readFileSync(path.resolve(__dirname, '../src/gym/game', f), 'utf8').replace(/\r\n/g, '\n'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
const look = rd('07-z-ai-look.js'), life = rd('07-z-life.js'), six = rd('13-match-6v6.js'), ready = rd('07-z-ready.js'), D = 57.3, wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
let clock = 1000; const pos = { s: [-3, 2] }, VM = { on: true, six: true, phase: 'rally', host: false, srvId: null, team: [['a', 's', 'b', 'c'], ['x']], ai: new Map(), setNo: 1, sc: [1, 0] }, LIFE = { stop: false };
const X = vm.createContext({ Math, performance: { now: () => clock }, VM, LIFE, AIL: { on: true, side: 0.87 }, LIFE_RX: { win: [1, 1, 1], lose: [1, 1, 1] }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), okAng: wrap, vmL: (x, z) => [x, z], vmW: (x, z) => [x, z], vmPosNow: () => null, vmMe: () => 'me', lifePos: (id) => pos[id] || null, emoAvOf: (id) => VM.ai.get(id)?.av || (id === 's' ? {} : null) });
vm.runInContext(cut(look, 'function ailFace(', '/* 27-01-02 使用者') + cut(look, 'function ailTurn(', '/* 27-01-02 隊友得分') + cut(look, 'function ailSee(', '/* 12-25 使用者') + cut(life, 'function lifeHash(', '\n') + '\n' + cut(life, 'function lifeOnPoint(', '// avDrive 選好姿勢之後'), X);
const DT = 1 / 60, net = -Math.PI / 2, mk = (id, x, z, ry = net) => { const a = { id, team: 0, x, z, y: 0, av: { g: { position: { x, z }, rotation: { y: ry } } } }; VM.ai.set(id, a); return a; };   // 隊 0 在 x>0，面向 −x
const run = (a, ball, sec, cb) => { for (let t = 0; t < sec; t += DT) { clock += 1000 * DT; const r = a.av.g.rotation, y0 = r.y, ry = net + X.ailTurn(a, net, a.x, a.z, { m: { position: ball(t) } }, DT); r.y += wrap(ry - r.y) * Math.min(1, DT * 8); a.w = (r.y - y0) / DT; cb && cb(t, r.y - net); } return a.av.g.rotation.y - net; };
{ // 球停在對面左邊、右邊：身體轉過去，最多 40 度；轉的速度不超過每秒 0.6
  for (const z of [7, -7]) { const a = mk('a', 6, 0); let mx = 0; const r = run(a, () => ({ x: -3, y: 3, z }), 3, () => { mx = Math.max(mx, Math.abs(a.w)); }); assert(Math.abs(r) > 0.5 && Math.abs(r) < 0.72, `球在旁邊沒轉過去或轉太多：${(r * D).toFixed(0)} 度`); assert.equal(Math.sign(r), Math.sign(wrap(Math.atan2(-9, z) - net)), '轉錯邊'); assert(mx < 0.6, '轉太快，手機上站著的人會變回每張都算：' + mx.toFixed(2)); }
  assert(/Math\.abs\(av\._turn \|\| 0\) > 0\.6/.test(ready), '省計算的門檻改了：ailTurn 的速度要跟著看'); }
{ // 球左右一直換邊：慢半拍，不會跟著甩
  const a = mk('a', 6, 0); let dir = 0, n = 0, lo = 9, hi = -9; run(a, (t) => ({ x: -3, y: 3, z: Math.floor(t / 0.4) % 2 ? 4 : -4 }), 6, (t, r) => { if (Math.abs(a.w) > 0.1 && Math.sign(a.w) !== dir) { dir = Math.sign(a.w); n++; } if (t > 1) { lo = Math.min(lo, r); hi = Math.max(hi, r); } });
  assert((hi - lo) * D < 15, `球每 0.4 秒換邊，身體跟著甩了 ${((hi - lo) * D).toFixed(0)} 度`); }
{ // 球幾乎正前方、晃一點：不動
  const a = mk('a', 6, 0); let m = 0; run(a, (t) => ({ x: -5, y: 3, z: 0.9 * Math.sin(t * 6) }), 3, (_, r) => { m = Math.max(m, Math.abs(r)); }); assert(m < 0.02, '球在正前方還一直調整'); }
{ // 網前、要去攔網的人：正對網子
  const a = mk('a', 1.2, 0), b = mk('b', 4, 0); b.blk = {}; for (const q of [a, b]) assert(Math.abs(run(q, () => ({ x: -3, y: 3, z: 6 }), 2)) < 0.02, '準備攔網的人轉開了'); }
{ // 剛從面向自己這邊的球轉回來：一次轉到那一側就好，不先回正再轉出去
  const a = mk('a', 6, 0, net + 1.4); let m = 9; run(a, () => ({ x: -3, y: 3, z: 7 }), 2, (_, r) => { m = Math.min(m, r); }); assert(m > 0.5, '先轉過頭再轉回來'); }
{ // 隊友得分：看得到他（身體差 55 度以內，頭再轉過去）、0.9 秒以內；自己、對面、走開的、開始發球都不看
  VM.ai.clear(); VM.phase = 'dead'; let seen = 0, all = 0; const who = ['a', 'b', 'c'], go = (sp) => { for (const id of who) mk(id, { a: 6, b: 5, c: 2 }[id], { a: -3, b: 3, c: 0 }[id]); X.lifeOnPoint(0, 's'); const r = {}; for (let t = 0; t < 0.85; t += DT) { clock += 1000 * DT; for (const id of who) { const a = VM.ai.get(id), g = a.av.g, y = X.ailSee(a, a.x, a.z, sp); if (y != null) { const d = Math.max(-0.62, Math.min(0.62, wrap(y - g.rotation.y))); g.rotation.y += d * Math.min(1, DT * 8); assert(a.av._see, '頭沒有一起看'); } r[id] = wrap(Math.atan2(pos.s[0] - a.x, pos.s[1] - a.z) - g.rotation.y); } } return r; };
  pos.s = [7.5, 0]; for (let k = 0; k < 40; k++) { VM.sc[0]++; for (const e of Object.values(go(0))) { all++; if (Math.abs(e) * D < 56) seen++; } } assert(seen / all > 0.7 && seen / all < 0.95, `看得分隊友的比例 ${(seen / all * 100).toFixed(0)}%（八成五上下，不要全部一起轉）`);
  { let n = 0; for (let k = 0; k < 60; k++) { VM.sc[0]++; X.lifeOnPoint(0, 's'); for (const id of who) n += !!VM.ai.get(id).av._rx; } assert(n / 180 > 0.55 && n / 180 < 0.85, `得分反應照舊三成的人不做，現在 ${(n / 1.8).toFixed(0)}% 的人在做`); }
  X.lifeOnPoint(1, 's'); assert(who.every((id) => !VM.ai.get(id)._see), '輸的那隊不看'); X.lifeOnPoint(0, 'a'); assert(!VM.ai.get('a')._see, '自己不看自己'); X.lifeOnPoint(0, 'x'); assert(who.every((id) => !VM.ai.get(id)._see), '對手失誤沒有得分的人');
  const fresh = (f) => { do { VM.sc[0]++; X.lifeOnPoint(0, 's'); } while (!VM.ai.get('b')._see); clock += f.ms || 400; const a = VM.ai.get('b'); f(); const y = X.ailSee(a, a.x, a.z, f.sp || 0); return y; };
  assert(fresh(() => {}) != null); const run1 = () => {}; run1.sp = 2; assert.equal(fresh(run1), null, '還在跑先不轉'); assert(VM.ai.get('b')._see, '得分那一刻還在跑：煞住以後還是要看'); run1.ms = 900; assert.equal(fresh(run1), null); assert(!VM.ai.get('b')._see, '開始走去下一個位置就放掉'); assert.equal(fresh(() => { LIFE.stop = true; }), null, '球拋起來就放掉'); }
assert(/if \(VM\.phase === 'dead'\) dr = clamp\(dr, -0\.62, 0\.62\)/.test(six) && /const see = ailSee\(a, x, z, sp\)/.test(six) && /VM\.six \? nf \+ ailTurn\(/.test(six), '畫面沒接上'); assert(!/ailTurn|ailSee/.test(fs.readFileSync(path.resolve(__dirname, '../engine/ai.js'), 'utf8')), '電腦判斷不能用身體方向');
console.log('PASS 球在對面身體跟著轉（慢半拍、最多 40 度、網前不轉），隊友得分 0.9 秒內轉過去看他');
