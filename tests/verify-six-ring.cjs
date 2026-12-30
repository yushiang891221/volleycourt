'use strict';
// 12-28 新手教學第 8 項：6 對 6 的黃圈只在球是舉給你時才出現（對面舉、舉給隊友、你自己舉出去：都不出現）；看的是同步過來的碰球，自己開房和加入別人的房間一樣
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8'), fn = (s, n) => { const i = s.indexOf('function ' + n + '('); assert(i >= 0, n); let d = 0, k = s.indexOf('{', i); for (let j = k; ; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) return s.slice(i, j + 1); } };
for (const side of [-1, 1]) for (const by of ['me', 'mate', 'far', 'foe']) for (const [where, x, z] of [['我這邊、離我近', side * 1, 1], ['離隊友近', side * 1, -3.5], ['對面', -side * 1, 1]]) {
  const pos = { me: [side * 3, 1], mate: [side * 2, -1], far: [side * 3, -3.5], foe: [-side * 2, 0] };
  const c = { Math, walk: { x: pos.me[0], z: pos.me[1] }, VM: { team: [['me', 'mate', 'far'], ['foe']] }, vmMe: () => 'me', vmTeamOf: (i) => (i === 'foe' ? 1 : 0), vmTouchNow: () => ({ last: by }), vmSide: (t) => (t ? -side : side), vmL: (a, b) => [a, b], vmW: (a, b) => [a, b], vmPosNow: (i) => ({ x: pos[i][0], z: pos[i][1] }) };
  vm.createContext(c); vm.runInContext(fn(rd('11-y-phone-feel.js'), 'pfOther') + fn(rd('11-volley-control.js'), 'vbForMe'), c);
  const want = by !== 'me' && where === '我這邊、離我近';
  assert.equal(c.vbForMe({ x, z }), want, `${by} 舉、球在${where}`);
}
// 12-30 黃圈什麼時候畫（vbSetRing）：2 對 2 只畫自己這邊、練習照舊；正在教攔網時地上只留要站的那個圈；有人碰過、掉到打不到就收；「是不是給我的」來回變不會一直閃
{ const S = rd('11-volley-control.js'), line = S.slice(S.indexOf('const vbDown = ')).split('\n')[0].replace('const', 'var'); let mine = true, now = 1000;
  const b = { lk: 'set', setT: 900, m: { position: { y: 4 } }, v: { y: -1 } }, c = { Math, BLKT: null, VB: { setSpot: { x: 2, z: 0, until: 9000, b } }, VM: { on: true, six: true }, balls: [b], vmMe: () => 'me', vmTeamOf: () => 0, vmSide: () => 1, vmL: (x, z) => [x, z], vbForMe: () => mine }; vm.createContext(c); vm.runInContext(line + '\n' + fn(S, 'vbSetRing'), c);
  const on = (t = 1000) => c.vbSetRing(now += t); assert.equal(on(), true, '舉給你：有黃圈'); let flips = 0, last = true; for (let i = 0; i < 60; i++) { mine = i % 4 < 2; const v = on(16); if (v !== last) flips++; last = v; } assert.equal(flips, 0, '來回變不會閃'); mine = false; on(300); assert.equal(on(300), false, '真的不是給你的就收');
  const re = () => { c.VB.setSeen = null; }; re(); c.VM.six = false; assert.equal(on(), true, '2 對 2 自己這邊照舊'); re(); c.VB.setSpot.x = -2; assert.equal(on(300), false, '2 對 2 對面舉的不畫黃圈'); re(); c.VM.on = false; assert.equal(on(), true, '練習照舊');
  c.BLKT = { stage: 0 }; assert.equal(on(), false, '正在教攔網：只留要站的那個圈'); c.BLKT = null; b.m.position.y = 2; assert.equal(on(), false, '掉到打不到：換成落點圈'); b.m.position.y = 4; assert.equal(on(), true); b.lk = 'spike'; assert.equal(on(), false, '扣出去了就收');
  assert.match(S, /VB\.ringSet\.visible = set; if \(set\)/); }
console.log('PASS 6 對 6 黃圈只給要打的人');
