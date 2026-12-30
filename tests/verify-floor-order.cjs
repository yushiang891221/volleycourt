'use strict';
// 12-29 練球室的地板疊三層（木地板、館的水泥地、館外的大地），被蓋住的要最後畫，不然整片白算（手機每張多 1.7～3.4 毫秒，畫面看不出來，所以在這裡擋）
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const rs = rd('src/gym/game/02-render-setup.js'), vb = rd('src/gym/game/03-venue-build.js'), gym = rd('gym.html');
const num = (s, re) => { const m = re.exec(s); assert(m, '找不到 ' + re); return +m[1]; };
const wood = num(vb, /if \(under\) fl\.userData\.last = (\d+)/), hall = num(vb, /floor\.userData\.last = (\d+)/), out = num(rs, /ground\.userData\.last = (\d+)/);
assert(0 < wood && wood < hall && hall < out, '先畫上面的：木地板 → 水泥地 → 大地');
// 真的跑一次排序：人 → 其他東西 → 木地板 → 水泥地 → 大地（材質編號故意倒過來，以前就是照編號排）
const src = rs.slice(rs.indexOf('const last = (r) =>'), rs.indexOf('\n}', rs.indexOf('renderer.setOpaqueSort('))); let sort; new Function('renderer', 'who', 'prog', src)({ setOpaqueSort: (f) => { sort = f; } }, (r) => r.who || 0, () => 0);
const R = (n, id, last, who) => ({ n, id, groupOrder: 0, renderOrder: 0, z: 0, who, material: { id }, object: { userData: { last } } });
assert.deepEqual([R('大地', 1, out), R('水泥地', 2, hall), R('木地板', 3, wood), R('牆', 4), R('人', 5, 0, 1)].sort(sort).map((r) => r.n), ['人', '牆', '木地板', '水泥地', '大地']);
assert(gym.includes('ground.userData.last = ') && gym.includes('fl.userData.last = '), 'gym.html 要重新打包');
{   // 12-30：人物裡先畫頭髮、衣服，再畫臉和手，身體最後（被蓋住的皮膚不用算顏色）
  const mk = (n, name, userData) => ({ n, who: 1, groupOrder: 0, renderOrder: 0, z: 0, id: 0, material: { id: 9 - n }, object: { name, userData } }), L = [mk(0, 'Human', {}), mk(1, '', { kind: 'skin' }), mk(2, '', { kind: 'jersey' }), mk(3, '', { hair: true })];
  const got = L.sort(sort).map((r) => r.n).join(); if (got !== '3,2,1,0') throw new Error('人物的畫圖順序不對：' + got);
}
{   // 12-30 使用者「沒有那個圈圈」：地板最後才畫，貼在地上的圈如果是不透明、又不佔深度，會先畫、再被地板整片蓋掉 → 貼地的材質只要 depthWrite: false 就一定要 transparent: true
  const dir = path.join(__dirname, '../src/gym/game'); let n = 0;
  for (const f of fs.readdirSync(dir)) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/new THREE\.Mesh\w+Material\(\{[^}]*FLOOR_PO[^}]*\}/g)) if (/depthWrite: ?false/.test(m[0])) { n++; assert(/transparent: ?true/.test(m[0]), f + '：貼在地上的東西會被地板蓋掉（少 transparent: true）：' + m[0].slice(0, 160)); }
  assert(n >= 5, '沒找到貼地的材質，檢查寫法變了：' + n);
}
console.log('PASS 練球室地板：上面的先畫，被蓋住的最後畫');
