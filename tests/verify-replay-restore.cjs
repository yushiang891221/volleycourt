// 12-25 精華收掉時中間出錯，現場的球也要放回來（不然飛行中的球會一直看不見）；別人手上的球馬上看得到，沒球的人不能多一顆
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(process.env.ROOT || path.join(__dirname, '..')), rp = fs.readFileSync(path.join(root, 'src/gym/game/09-replay.js'), 'utf8').replaceAll('\r\n', '\n');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, '找不到：' + a); return s.slice(i, j); };
const src = cut(rp, 'function closeReplay() {', 'function rpSetPlay('), run = (boom) => {
  const peer = (o) => ({ av: { g: { visible: false } }, ball: { visible: false }, ballT: [0, 1, 0], hasBall: true, tossing: false, ...o }), P = { a: peer(), b: peer({ hasBall: false }), c: peer({ tossing: true }) }, el = () => ({ hidden: false });
  const g = vm.createContext({ Map, RP: { on: true, trails: new Map(), actors: new Map(), lite: true, g: {} }, VM: { on: true, phase: 'rally' }, ballsGroup: { visible: false }, NET: { peers: new Map(Object.entries(P)) }, hands: {}, walk: { hold: null }, camera: { updateProjectionMatrix() {} }, scene: { remove() {} },
    applyQuality() { if (boom) throw new Error('壞了'); }, rpDispose() {}, rpLive() {}, rpCover() {}, walkPauseWant: () => false, walkFov: () => 70, $: el, ceilingGroup: null });
  vm.runInContext(src, g); let err = null; try { g.closeReplay(); } catch (e) { err = e; } return { g, P, err };
};
{ const { g, P, err } = run(false); assert.equal(err, null); assert(g.ballsGroup.visible && P.a.ball.visible, '收掉後現場的球、別人手上的球都看得到'); assert(!P.b.ball.visible, '手上沒球的人不能多一顆'); assert(!P.c.ball.visible, '已經打出去的不能多一顆'); }
{ const { g, err } = run(true); assert(err, '這次真的有出錯'); assert(g.ballsGroup.visible, '收到一半出錯，現場的球也要看得到');
  /* 使用者「她拋起來球不見」：出錯之後才拋的下一球（加進 ballsGroup）也要真的看得到 */ const ball = { visible: true, parent: g.ballsGroup }; let see = true; for (let o = ball; o; o = o.parent) see = see && o.visible; assert(see, '出錯後，下一球拋起來要看得到'); }
console.log('PASS 精華收掉：現場的球一定放回來，別人手上的球馬上出現');
