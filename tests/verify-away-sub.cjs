// 12-24 使用者「要代打」：積分賽切到別的視窗，5 秒後電腦代打，回來馬上換回本人（src/gym/game/07-z-away.js）
// 一、人不在（分頁藏起來；電腦視窗失去焦點）回報改成「我離開了」；手機不看焦點；盃賽、觀眾、一般房間不做；瀏覽器說沒焦點但人還在按鍵＝沒離開
// 二、真的伺服器比賽（host.mjs）：切走 4 秒回來＝沒事；切走 5 秒＝代打；回來馬上換回，連續第二次也不用等冷卻
// 三、紀錄分得出切走、沒回應、舊網頁；切走的人不讓別人停下來等；新舊網頁、新舊伺服器混著都一樣會代打
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), src = fs.readFileSync(path.join(root, 'src/gym/game/07-z-away.js'), 'utf8');
let T = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
function page({ search = '?ranked=1', phone = false, watch = false } = {}) {
  const S = { hidden: false, focus: true, lock: null, on: {}, asks: 0, sent: [], VM: { subMe: false, on: true, wire: {}, hostId: 'srv' } };
  const document = { get hidden() { return S.hidden; }, hasFocus: () => S.focus, get pointerLockElement() { return S.lock; }, addEventListener: (k, f) => { S.on[k] = f; }, createElement: () => ({ setAttribute() {} }), body: { append() {} } };
  const f = new Function('netRanked', 'CUP_WATCH', 'location', 'document', 'coarse', 'VM', '$', 'addEventListener', 'vmAskBack', 'setTimeout', 'clearTimeout', 'NET', src + '\nreturn { vmAway, vmAwayWhy, vmAwayAck, vmAwayMute, vmAwayFresh, vmAwayLeft, vmAwayNote, AWAY };');
  Object.assign(S, f(() => /ranked=1/.test(search), watch, { search }, document, () => phone, S.VM, () => null, (k, g) => { S.on[k] = g; }, () => S.asks++, (g, ms) => { if (!ms) g(); return 0; }, () => {}, { tx: { publish: (t, d) => S.sent.push([t, S.vmAwayAck(d)]) } }));
  return S;
}
{
  const p = page(); assert.deepEqual(p.vmAwayAck({ frame: 7 }), { frame: 7, w: 1 }, '人在：照常回報');
  p.hidden = true; p.on.visibilitychange(); assert.deepEqual(p.sent[0], ['match-frame-ack', { away: 'hid' }], '分頁藏起來：當下就說離開了'); assert.deepEqual(p.vmAwayAck({ frame: 8 }), { away: 'hid' }, '之後的回報也改成離開');
  assert(!p.vmAwayMute('room-match-sync'), '還沒被代打：進場要資料照送（背景載入的比賽才進得去）');
  for (const t of ['match-frame-ack', 'st', 'match-claim', 'vm', 'rk-quit', 'pong']) assert(!p.vmAwayMute(t), t + ' 不受影響');
  T += 6000; p.VM.subMe = true; assert(p.vmAwayMute('room-match-sync') && p.vmAwayLeft(), '被代打、人還沒回來：不要回位置');
  p.hidden = false; p.on.visibilitychange(); assert.equal(p.asks, 1, '回來馬上要回位置'); assert(p.vmAwayFresh() && !p.vmAwayMute('room-match-sync'), '回來第一次不用等冷卻'); assert(!p.vmAwayFresh(), '第二次起照原本的冷卻');
  assert.equal(p.AWAY.el.textContent, '換你了'); T += 11000; p.vmAwayNote(); assert(p.AWAY.el.hidden, '提示收起來');
  { const q = page(); q.VM.subMe = true; assert(!q.vmAwayFresh() && !q.vmAwayLeft(), '人在、是網路斷線：不跳過冷卻、照樣寫連線中斷'); q.hidden = true; q.on.visibilitychange(); T += 1000; q.hidden = false; q.on.visibilitychange(); assert(!q.vmAwayFresh(), '只離開 1 秒：不是因為離開被代打'); }
  { const q = page({ phone: true }); q.hidden = true; q.on.visibilitychange(); T += 20000; q.hidden = false; q.on.visibilitychange(); q.VM.subMe = true; assert(q.vmAwayLeft() && q.vmAwayFresh(), '手機整頁停住、回來才收到「被代打」：一樣馬上換回'); }
  const b = page(); b.focus = false; assert.equal(b.vmAwayWhy(), 'blur', '電腦：視窗沒焦點也算不在'); b.VM.subMe = true; b.vmAwayNote(); assert(/電腦先幫你打/.test(b.AWAY.el.textContent) && !b.AWAY.el.hidden);
  b.focus = true; b.on.focus(); assert.equal(b.asks, 1, '點回視窗馬上要回位置');
  const m = page({ phone: true }); m.focus = false; assert(!m.vmAway(), '手機不看焦點'); m.hidden = true; assert(m.vmAway());
  for (const o of [{ search: '?room=abc' }, { search: '?ranked=1&cup=3' }, { watch: true }]) { const q = page(o); q.hidden = true; q.focus = false; assert(!q.vmAway(), '不做：' + JSON.stringify(o)); assert.deepEqual(q.vmAwayAck({ frame: 1 }), { frame: 1 }, '不做的地方回報不變'); }
  {   // 誤判：瀏覽器說沒焦點，人其實在玩
    const key = { isTrusted: true }, g = page(); g.focus = false; assert(g.vmAway()); g.on.keydown({ isTrusted: false }); assert(g.vmAway(), '程式自己送的按鍵不算');
    g.on.keydown(key); assert(!g.vmAway(), '還按得到鍵＝人在'); T += 60000; assert(!g.vmAway(), '站著不動一分鐘也不算離開');
    g.on.blur(); assert.equal(g.vmAwayWhy(), 'blur', '真的切走（失去焦點之後沒有再按）照舊算離開'); assert.deepEqual(g.sent.at(-1), ['match-frame-ack', { away: 'blur' }], '切走當下就說');
    T += 6000; g.VM.subMe = true; g.on.pointerdown(key); assert.equal(g.asks, 1, '被代打時點畫面：馬上要回位置'); assert(g.vmAwayFresh(), '不用等冷卻');
    const l = page(); l.focus = false; l.lock = {}; assert(!l.vmAway(), '滑鼠還鎖在遊戲裡＝人在');
    const alt = page(); alt.on.keydown(key); alt.focus = false; alt.on.blur(); assert(alt.vmAway(), '按 Alt+Tab 離開：那一下按鍵不能當成還在玩');
  }
}
{   // 代打中打完：VM.wire 已經清掉，還是要收到結算（同一場的才收）
  const { parse } = require('node:module').createRequire(path.join(root, 'server/package.json'))('acorn'), m = fs.readFileSync(path.join(root, 'src/gym/game/13-match-6v6.js'), 'utf8'), fn = parse(m, { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true }).body.find(n => n.id?.name === 'vmOnNet');
  let last = null;
  const run = (VM, d) => { const got = []; new Function('VM', 'netRanked', 'toBtn', 'vmNums2', 'drawScore', 'ROOM', 'vmGotResult', 'vmAwayNote', 'clearTimeout', 'd', m.slice(fn.start, fn.end) + "; vmOnNet(d, 'srv');")(VM, () => true, () => {}, x => x, () => {}, null, x => { last = x; got.push(x); }, () => {}, () => {}, d); return got.length; };
  const d = { e: 'result', id: 'r1', session: 's1', sc: [15, 9], team: [['p'], ['q']] }, V = o => ({ host: false, hostId: 'srv', wire: null, ...o });
  const v = V({ subMe: true, subSes: 's1' }); assert.equal(run(v, d), 1, '代打中打完：開結算'); assert.equal(last.subEnd, true, '告訴結算「代打到打完」'); assert(!v.subMe && v.phase === 'over', '不再一直要回位置'); assert.equal(run(v, d), 0, '同一份結算只開一次');
  assert.equal(run(V({ subMe: true, subSes: 's0' }), d), 0, '別場的結算不收'); assert.equal(run(V({ subSes: 's1' }), d), 0, '沒在代打、也沒有比賽：照舊不收'); assert.equal(run(V({ wire: { session: 's1' } }), d), 1, '人在場上：照舊'); assert(!last.subEnd, '人在場上打完：照常等經驗');
  { const v2 = fs.readFileSync(path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8'), a = v2.indexOf('if (d.subEnd)'), b = v2.indexOf('srvRewardWait(d.id)'); assert(a > 0 && a < b, '代打到打完：馬上寫原因，不等伺服器的戰績'); }
}
{ const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
  assert(/publish: \(t, d\) => \{\s*netCount\(\);[^\n]*\n\s*if \(mainNet\) \{ if \(vmAwayMute\(t\)\) return; if \(t === 'match-frame-ack'\) d = vmAwayAck\(d\); if \(t === 'room-match-sync' && vmAwayFresh\(\)\) d = \{ \.\.\.d, fresh: 1 \}; \}/.test(net), '送訊息的出口有先問 vmAwayMute、vmAwayAck');
  assert.equal((net.match(/'room-match-sync', d: \{\} \}\)/g) || []).length, 1, '不走出口、直接送的只有重連那一次');
  assert(/if \(!\(mainNet && vmAwayMute\('room-match-sync'\)\)\) ws\.send/.test(net), '斷線重連那次也有先問'); }
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const open = (ids) => {   // 真的伺服器比賽；say(id)＝那個人的網頁這一格送什麼（null＝什麼都沒送）
    const out = [], subs = [], backs = [], say = {}, h = new MatchHost((t, d) => { out.push([t, d]); if (t === 'match-frame') h.lastF = d; }, () => {}); h.onSub = (id, why) => subs.push({ id, why, at: T }); h.onUnsub = (id, why) => backs.push({ id, why });
    h.start({ c: { id: 'test-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [[ids[0], ids[2] || null], [ids[1], null]], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7 }, requireFrameAck: true });
    clearInterval(h.timer); let ackT = 0, paused = 0;
    const run = (ms) => { for (let e = T + ms; T < e;) { T += 1000 / 60; h.tick(); paused += h.paused ? 1 : 0; if (T - ackT >= 800 && h.lastF) { ackT = T; for (const id of ids) { const d = say[id] ? say[id]({ session: h.lastF.session, frame: h.lastF.frame }) : null; if (d) h.receive('match-frame-ack', d, id); } } } };
    return { h, out, subs, backs, say, run, paused: () => paused };
  };
  const now = (d) => ({ ...d, w: 1 }), old = (d) => d;
  {
    const p = page(), G = open(['p1', 'p2']), { h, subs, run } = G; G.say.p1 = now; G.say.p2 = (d) => (p.VM.subMe ? null : p.vmAwayAck(d));
    const back = () => { p.hidden = false; p.on.visibilitychange(); if (!p.vmAwayMute('room-match-sync')) h.receive('room-match-sync', p.vmAwayFresh() ? { fresh: 1 } : {}, 'p2'); p.VM.subMe = h.subbed.has('p2'); };
    run(2000); p.hidden = true; run(3500); assert.equal(subs.length, 0, '切走 4 秒還沒代打'); p.hidden = false; run(3000); assert.equal(subs.length, 0, '回來沒事');
    for (const n of [1, 2, 3]) {
      const t0 = T; p.hidden = true; run(6000); assert.equal(subs.length, n, `第 ${n} 次切走有代打`); assert(subs[n - 1].at - t0 >= 4100 && subs[n - 1].at - t0 < 5400, '大約 5 秒：' + (subs[n - 1].at - t0)); assert.equal(subs[n - 1].why, '切走（頁面藏起來）');
      p.VM.subMe = true; run(1000); back(); assert(!h.subbed.has('p2'), `第 ${n} 次回來馬上換回本人`); assert.equal(G.backs[n - 1].why, '切走（頁面藏起來）'); run(9000); assert.equal(subs.length, n, '換回後不會又被代打');
    }
    assert.equal(G.paused(), 0, '比賽沒有因此暫停'); h.stop();
  }
  {   // 紀錄分得出來
    for (const [name, before, after, why] of [['真的卡住', now, null, '沒回應'], ['點到別的視窗', now, () => ({ away: 'blur' }), '切走（點到別的視窗）'], ['舊網頁不送', old, null, '沒回應或切走（舊網頁分不出）'], ['怪資料', now, () => ({ away: { x: 1 } }), '切走（點到別的視窗）']]) {
      const G = open(['p1', 'p2']); G.say.p1 = now; G.say.p2 = before; G.run(2000); G.say.p2 = after; G.run(7000);
      assert.deepEqual(G.subs.map(s => [s.id, s.why]), [['p2', why]], name); assert.equal(G.paused(), 0); G.h.stop();
    }
    const G = open(['p1', 'p2']); G.say.p1 = G.say.p2 = now; G.run(2000); G.say.p2 = () => ({ away: 'hid' }); G.run(2000); G.say.p2 = now; G.run(2000); G.say.p2 = null; G.run(7000); assert.equal(G.subs[0].why, '沒回應', '回來過、後來才卡住：不能還寫切走'); G.h.stop();
  }
  {   // 一個人切走，另一個人剛好慢 3.5 秒：不能整場停下來等
    const G = open(['p1', 'p2']); G.say.p1 = G.say.p2 = now; G.run(2000); G.say.p2 = () => ({ away: 'hid' }); G.say.p1 = null; G.run(4200); G.say.p1 = now; G.run(9000);
    assert.deepEqual(G.subs.map(s => s.id), ['p2'], '只有切走的換電腦'); assert.equal(G.paused(), 0, '在打的人不用等切走的人'); G.h.stop();
    const N = open(['p1', 'p2']); N.say.p1 = N.say.p2 = now; N.run(2000); N.say.p1 = N.say.p2 = null; N.run(4500); assert(N.paused() > 0 && N.subs.length === 0, '沒人切走、大家一起沒回：照舊暫停等'); N.h.stop();
  }
  console.log('切視窗先代打：過（誤判、紀錄分開、不拖別人、新舊網頁）'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
