// 12-14 使用者「球怎麼會卡在這裡」：看精華時，下一球發球員手上的球（人已經藏起來）還畫在半空中
//   重播畫面一律不畫現場的人手上、拋起來的球；電腦球員下場時，他拋到一半的球要一起收
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), src = read('src/gym/game/02-render-setup.js');
const cut = (s, a) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf('\n}', i) + 2); };
const ball = v => ({ visible: v }), run = on => {
  const peer = ball(true), off = ball(false), toss = ball(true), tp = ball(true), seen = [], hands = { visible: true };
  const env = { renderer: { getContext: () => ({ isContextLost: () => false }), shadowMap: { enabled: true }, domElement: { height: 1 } }, RP: { on }, hands, walk: {}, camera: {}, NET: { peers: new Map([[1, { ball: peer }], [2, { ball: off }], [3, {}]]) }, VM: { ai: new Map([['a', { _toss: toss }], ['b', {}]]) }, TP: { ball: tp },
    realSync() {}, pinPrograms() {}, finishPrograms() {}, composer: { render: () => seen.push(peer.visible, off.visible, toss.visible, tp.visible) },
    olCull() {}, realCull() {}, realUncull() {}, vbDraw: () => env.composer.render() };   /* 12-17 效能：畫面外的人不畫（realCull／realUncull）、畫圖改走 vbDraw；跟重播藏球無關 */
  new Function(...Object.keys(env), `${cut(src, 'function liveHandBalls()')}\n${cut(src, 'function renderScene()')}\nrenderScene();`)(...Object.values(env));
  return { seen, after: [peer.visible, off.visible, toss.visible, tp.visible] };
};
assert.deepEqual(run(true), { seen: [false, false, false, false], after: [true, false, true, true] }, '重播：畫的時候藏起來，畫完放回原樣');
assert.deepEqual(run(false), { seen: [true, false, true, true], after: [true, false, true, true] }, '平常照畫');
const m2 = read('src/gym/game/12-match-2v2.js'), m6 = read('src/gym/game/13-match-6v6.js'), log = [];
new Function('vmFxDrop', 'a', `${m2.match(/^function vmAiDrop\(a\).*$/m)[0]}; vmAiDrop(a); vmAiDrop({ av: { g: 2 }, tag: {} });`)(g => log.push(g), { av: { g: 1 }, tag: { element: { remove: () => log.push('名牌') } }, _toss: { removeFromParent: () => log.push('球') } });
assert.deepEqual(log, [1, '名牌', '球', 2]);
assert.equal((m2.match(/vmAiDrop\(a\);/g) || []).length, 2, '開賽換座位、比賽結束都要收'); assert.match(m6, /vmAiDrop\(a\); VM\.ai\.delete\(id\)/, '真人回來換下電腦也要收');
console.log('PASS 重播不會多一顆停在半空中的球');
