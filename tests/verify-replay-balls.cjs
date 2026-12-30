// 12-14 使用者「球怎麼會卡在這裡」：看精華時，下一球發球員手上的球（人已經藏起來）還畫在半空中
//   重播畫面一律不畫現場的人手上、拋起來的球；電腦球員下場時，他拋到一半的球要一起收
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), src = read('src/gym/game/02-render-setup.js');
const cut = (s, a) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf('\n}', i) + 2); };
const ball = v => ({ visible: v }), run = on => {
  const peer = ball(true), off = ball(false), toss = ball(true), tp = ball(true), seen = [], hands = { visible: true };
  const env = { renderer: { getContext: () => ({ isContextLost: () => false }), shadowMap: { enabled: true }, domElement: { height: 1 } }, RP: { on }, hands, walk: {}, camera: {}, NET: { peers: new Map([[1, { ball: peer }], [2, { ball: off }], [3, {}]]) }, VM: { ai: new Map([['a', { _toss: toss }], ['b', {}]]) }, TP: { ball: tp },
    realSync() {}, pinPrograms() {}, finishPrograms() {}, composer: { render: () => seen.push(peer.visible, off.visible, toss.visible, tp.visible) },
    olCull() {}, farHidePace() {}, realCull() {}, realUncull() {}, vbDraw: () => env.composer.render() };   /* 12-17 效能：畫面外的人不畫（realCull／realUncull）、畫圖改走 vbDraw；跟重播藏球無關 */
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
{   // 12-28 手機精華：遠處的人用簡化模型；錄影片、手動開的重播維持完整版；鏡頭拉近時距離要換算
  const lod = (RP, fov = 75) => { let got; const env = { renderer: { getContext: () => ({ isContextLost: () => false }), shadowMap: { enabled: false }, domElement: { height: 400 } }, RP, hands: {}, walk: { on: true }, camera: { fov }, VM: { ball: { m: { position: '比賽的球' } } }, liveHandBalls: () => [], PHONE_VIEW: true, realSync() {}, pinPrograms() {}, finishPrograms() {}, olCull() {}, farHidePace() {}, realCull: (...q) => { got = q.slice(2); }, realUncull() {}, vbDraw() {} };
    new Function(...Object.keys(env), `${cut(src, 'function renderScene()')}\nrenderScene();`)(...Object.values(env)); return got; };
  const ballsM = new Map([[1, { visible: false, position: 1 }], [2, { visible: true, position: '精華的球' }]]);
  assert.deepEqual(lod({ on: false }), [true, '比賽的球', 0], '比賽中照舊');
  const h = lod({ on: true, hl: {}, ballsM }); assert.deepEqual(h.slice(0, 2), [true, '精華的球']); assert(Math.abs(h[2] - 1) < 0.01, '視角跟比賽一樣＝不換算'); assert(lod({ on: true, hl: {}, ballsM }, 40)[2] < 0.5, '鏡頭拉近：遠處的人也算近');
  assert.equal(lod({ on: true, hl: {}, ballsM, recorder: { state: 'recording' } })[0], false, '錄影片用完整版'); assert.equal(lod({ on: true, ballsM })[0], false, '手動重播用完整版');
  const av = read('js/avatar-real.js'), fn = cut(av, 'function lodApply(').replace(/\n  const P = lodParts[\s\S]*/, '\n return lv; }'), HD = { on: true, far: +read('js/far-hide.js').match(/far: Q0\('fd', ([\d.]+)\)/)[1] }, at = (d, near, big) => new Function('LOD', 'MG', 'HIDE', `${fn}; return lodApply({}, ${d}, ${near}, ${big});`)({ mode: 3, lv: new Map() }, { nb: +av.match(/\bnb: ([\d.]+)/)[1] }, HD);
  assert.deepEqual([at(2, false, true), at(4, false, true), at(8, false, true), at(15, false, true), at(15, true, true)], [undefined, 1, 2, 3, undefined], '精華：最近的、球旁邊的人完整版'); assert.deepEqual([at(3, false, false), at(8, false, false), at(15, false, false), at(6, true, false), at(8, true, false), at(15, true, false)], [1, 2, 3, 1, 2, 3], '比賽中：球旁邊的人離鏡頭 7 公尺內才用精細的，再遠跟同距離的其他人一樣');
  { const run = new Function('LOD', 'MG', 'HIDE', `${fn}; const r = {}; return (d, near) => lodApply(r, d, near, false);`)({ mode: 3, lv: new Map() }, { nb: 7 }, HD); assert.deepEqual([6, 7.2, 6.8, 7.4, 8, 7.2, 6.8, 6.2].map((d) => run(d, true)), [1, 1, 1, 1, 2, 2, 2, 1], '7 公尺附近來回跑：維持原本那份，不會一直換');
    assert.deepEqual([8.4, 8.6, 8, 7.6, 7.4, 8.4].map((d) => run(d, false)), [2, 3, 3, 3, 2, 2], '12-30 遠的那份從 8.5 公尺開始，7.5～8.5 之間維持原本那份'); }
  console.log('PASS 精華只有遠處的人用簡化模型，錄影片維持完整版');
}
