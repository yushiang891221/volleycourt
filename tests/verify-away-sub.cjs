// 12-24 使用者「要代打」：積分賽切到別的視窗，5 秒後電腦代打，回來馬上換回本人（src/gym/game/13-z-away.js）
// 一、人不在（分頁藏起來；電腦視窗失去焦點）才不回報；手機不看焦點；盃賽、觀眾、一般房間不做
// 二、真的伺服器比賽（host.mjs）：切走 4 秒回來＝沒事；切走 5 秒＝代打；回來馬上換回，連續第二次也不用等冷卻
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), src = fs.readFileSync(path.join(root, 'src/gym/game/13-z-away.js'), 'utf8');
let T = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
function page({ search = '?ranked=1', phone = false, watch = false } = {}) {
  const S = { hidden: false, focus: true, on: {}, asks: 0, VM: { subMe: false } };
  const document = { get hidden() { return S.hidden; }, hasFocus: () => S.focus, addEventListener: (k, f) => { S.on[k] = f; }, createElement: () => ({ setAttribute() {} }), body: { append() {} } };
  const f = new Function('netRanked', 'CUP_WATCH', 'location', 'document', 'coarse', 'VM', '$', 'addEventListener', 'vmAskBack', 'setTimeout', 'clearTimeout', src + '\nreturn { vmAway, vmAwayMute, vmAwayFresh, vmAwayNote, AWAY };');
  Object.assign(S, f(() => /ranked=1/.test(search), watch, { search }, document, () => phone, S.VM, () => null, (k, g) => { S.on[k] = g; }, () => S.asks++, (g, ms) => { if (!ms) g(); return 0; }, () => {}));
  return S;
}
{
  const p = page(); assert(!p.vmAwayMute('match-frame-ack'), '人在：照常回報');
  p.hidden = true; assert(p.vmAwayMute('match-frame-ack'), '分頁藏起來：不回報');
  assert(!p.vmAwayMute('room-match-sync'), '還沒被代打：進場要資料照送（背景載入的比賽才進得去）');
  for (const t of ['st', 'match-claim', 'vm', 'rk-quit', 'pong']) assert(!p.vmAwayMute(t), t + ' 不受影響');
  p.VM.subMe = true; assert(p.vmAwayMute('room-match-sync'), '被代打、人還沒回來：不要回位置');
  p.hidden = false; p.on.visibilitychange(); assert.equal(p.asks, 1, '回來馬上要回位置'); assert(p.vmAwayFresh() && !p.vmAwayMute('room-match-sync'), '回來那次不用等冷卻');
  assert.equal(p.AWAY.el.textContent, '換你了'); T += 11000; assert(!p.vmAwayFresh(), '超過 10 秒還沒換回＝網頁卡住，照原本的冷卻'); p.vmAwayNote(); assert(p.AWAY.el.hidden, '提示收起來');
  const b = page(); b.focus = false; assert(b.vmAwayMute('match-frame-ack'), '電腦：視窗沒焦點也算不在'); b.VM.subMe = true; b.vmAwayNote(); assert(/電腦先幫你打/.test(b.AWAY.el.textContent) && !b.AWAY.el.hidden);
  b.focus = true; b.on.focus(); assert.equal(b.asks, 1, '點回視窗馬上要回位置');
  const m = page({ phone: true }); m.focus = false; assert(!m.vmAway(), '手機不看焦點'); m.hidden = true; assert(m.vmAway());
  for (const o of [{ search: '?room=abc' }, { search: '?ranked=1&cup=3' }, { watch: true }]) { const q = page(o); q.hidden = true; q.focus = false; assert(!q.vmAway(), '不做：' + JSON.stringify(o)); }
}
{ const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
  assert(/publish: \(t, d\) => \{\s*netCount\(\);[^\n]*\n\s*if \(mainNet\) \{ if \(vmAwayMute\(t\)\) return; if \(t === 'room-match-sync' && vmAwayFresh\(\)\) d = \{ \.\.\.d, fresh: 1 \}; \}/.test(net), '送訊息的出口有先問 vmAwayMute');
  assert(/if \(!\(mainNet && vmAwayMute\('room-match-sync'\)\)\) ws\.send/.test(net), '斷線重連那次也有先問'); }
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const out = [], subs = [], h = new MatchHost((t, d) => out.push([t, d]), () => {}); h.onSub = () => subs.push(T);
  h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7 }, requireFrameAck: true });
  clearInterval(h.timer);
  const p = page(), run = (ms) => { for (let e = T + ms; T < e;) { T += 1000 / 60; h.frameAcks?.set('p1', T); if (h.frameAcks?.has('p2') && !p.vmAwayMute('match-frame-ack')) h.frameAcks.set('p2', T); h.tick(); } };
  const back = () => { p.hidden = false; p.on.visibilitychange(); if (!p.vmAwayMute('room-match-sync')) h.receive('room-match-sync', p.vmAwayFresh() ? { fresh: 1 } : {}, 'p2'); p.VM.subMe = h.subbed.has('p2'); };
  run(2000); p.hidden = true; run(4000); assert.equal(subs.length, 0, '切走 4 秒還沒代打'); p.hidden = false; run(3000); assert.equal(subs.length, 0, '回來沒事');
  for (const n of [1, 2, 3]) {
    const t0 = T; p.hidden = true; run(5500); assert.equal(subs.length, n, `第 ${n} 次切走有代打`); assert(subs[n - 1] - t0 >= 4900 && subs[n - 1] - t0 < 5400, '大約 5 秒：' + (subs[n - 1] - t0));
    p.VM.subMe = true; run(1000); back(); assert(!h.subbed.has('p2'), `第 ${n} 次回來馬上換回本人`); run(9000); assert.equal(subs.length, n, '換回後不會又被代打');
  }
  assert(!h.paused, '比賽沒有因此暫停'); h.stop();
  console.log('切視窗先代打：過'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
