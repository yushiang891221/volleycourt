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
assert.match(rd('11-volley-control.js'), /balls\.includes\(s\.b\)\) && \(!\(VM\.on && VM\.six\) \|\| vbForMe\(s\)\) && !\(typeof BLKT [^;]*BLKT\.stage < 2 [^;]*\);\s+VB\.ringSet\.visible = on/, '2 對 2、練習照舊；正在教攔網時地上只留要站的那個圈');
console.log('PASS 6 對 6 黃圈只給要打的人');
