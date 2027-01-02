// 27-01-02 自己被電腦代打、還沒換回來的時候（總機派人挑出來的）：真的 MatchHost 當裁判、真的網頁程式（game-core.mjs 是 src/gym 產生的）當我這台，一則一則照順序送
// 一、代打的「我」碰球：聲音、特效、球尾都要有；他發球時從拋起來的球接過去（以前當成是我自己碰的，整個跳過）
// 二、代打中伺服器裁判出錯、自訂房間改由我這台當裁判：不能還記著「電腦代打中」（會整場不能動）
// 三、代打中打完、比賽結束：一樣要清掉
// 五、「這場已經中斷」跳出來之後比賽又來了：自己收掉
// 六、換回本人的第一格帶著電腦替我打的最後一下：不算我的
// 四、精華：場上只有一個我（動作照代打的電腦）；代打得的分不能寫「你得分」、不能存進我的精華；換我自己得的照舊
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
const rd = f => (process.env.OLDSRC ? require('node:child_process').execSync(`git show ${process.env.OLDSRC}:${f}`, { cwd: root, maxBuffer: 1e8 }).toString() : fs.readFileSync(path.join(root, f), 'utf8')).replace(/\r\n/g, '\n');
const fn = (s, n) => { const i = s.indexOf(`\nfunction ${n}(`); assert(i >= 0, n); return s.slice(i + 1, s.indexOf('\n}\n', i) + 3); };
(async () => {
  let T = 1e5; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const stop = fn(rd('src/gym/game/12-match-2v2.js'), 'vmStop').replace('function vmStop', 'function vmStopReal');
  for (const k of ['vmStaRings', 'vmMissClear', 'vbTrailClear', 'vmAiDrop', 'peerTagsAll']) globalThis[k] ||= () => {};   // 只有畫面的
  require('node:module').registerHooks({ load(u, c, nx) { const r = nx(u, c); if (!u.endsWith('/server/match/game-core.mjs')) return r; let s = process.env.OLDSRC ? rd('server/match/game-core.mjs') : String(r.source);
    for (const [a, b] of [['function cwGoneOff() {', 'function cwGoneOff() { S.goneOff?.();'], ['return { GAME_RNG,', 'return { HL, srvJudgeFailed, setRoom(v) { ROOM = v; }, GAME_RNG,'], ['function vmStop(...a) { return', `${stop}\n  function vmStop(...a) { return S.me ? vmStopReal(...a) :`]]) { assert.equal(s.split(a).length, 2, a); s = s.replace(a, () => b); } return { ...r, source: s }; } });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href), { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href), step = 1000 / 60;
  const on = n => !process.env.ONLY || process.env.ONLY === n;   // ONLY=二：只跑那一段；OLDSRC=某個提交：量舊版
  const make = (lv = 3) => {
    const M = { ack: true, fx: [], ev: [], toss: [], sub: 0 }, me = 'p1';
    const note = k => (...a) => M.fx.push([k, a]); const G = M.G = createGameCore({ me, goneOff: () => M.goneOff?.(), sfx: note('sfx'), moveFxHit: note('fx'), vbTrailStart: note('trail'), tossHandoff: id => { M.toss.push(id); return null; } }); G.NET.me = me; G.NET.on = true;
    const h = M.h = new MatchHost((t, d) => { d = structuredClone(d);
      if (t === 'vm' && d.e === 'sub' && d.id === me) M.sub = T;
      if (t === 'match-frame' && M.sub && d.event) { const k = `${d.round}:${d.event.seq}:${d.event.n || 0}`; if (k !== M.key) { M.key = k; if (d.ball) M.ev.push(d.event); } }
      G.netOnMessage(t, d, 'srv'); }, () => {}, () => {});
    G.setState(Object.assign(structuredClone(h.g.state), { items: [...structuredClone(h.g.state.items.filter(i => i.type !== 'vb')), { id: 'c1', type: 'vb', x: 0, z: 0, rot: 180 }] }));
    G.NET.tx = { publish: (t, d) => { if (!M.cut && (t !== 'match-frame-ack' || M.ack)) h.receive(t, structuredClone(d), me); } };
    h.start({ c: { id: 'c1', x: 0, z: 0, rot: 180 }, sg: -1, six: false, count: 2, seats: [[me, null], [null, null]], names: { p1: '小明' }, rules: { speed: 0.7, lv }, requireFrameAck: true }); clearInterval(h.timer);
    M.run = (ms, until) => { for (const e = T + ms; T < e - 1e-6;) { T += step; h.tick(); if (until?.()) return true; } }; return M;
  };
  if (on('一')) { // 一
    const M = make(), V = M.G.VM; M.run(300); assert(V.on && V.hostId === 'srv', '我這台跟上比賽'); M.ack = false; M.cut = true; assert(M.run(20000, () => V.subMe), '沒回報 5 秒：電腦代打'); assert(V.on, '場上照樣看得到');
    const n0 = M.fx.length; M.ev.length = 0; M.fx.length = 0; M.toss.length = 0;
    M.run(120000, () => M.ev.filter(e => e.actor === 'p1' && e.kind !== 'serve').length > 5 && M.ev.some(e => e.actor === 'p1' && e.kind === 'serve'));
    const mine = M.ev.filter(e => e.actor === 'p1'); assert(mine.length > 5, '代打的我有碰到球 ' + mine.length); assert(mine.some(e => e.kind === 'serve'), '代打的我有發球');
    for (const k of ['sfx', 'fx', 'trail']) { const got = M.fx.filter(f => f[0] === k && (k !== 'sfx' || ['bump', 'set', 'spike', 'hit', 'tip', 'serve', 'block', 'overhead'].includes(f[1][0]))).length; assert(got >= M.ev.length - 1, `每一下都要有${{ sfx: '聲音', fx: '特效', trail: '球尾' }[k]}：碰了 ${M.ev.length} 下、只有 ${got}`); }
    assert(M.toss.includes('p1'), '他發球：從拋起來的球接過去'); console.log('代打的我碰球', mine.length, '下，聲音、特效、球尾都有', n0 >= 0 ? '' : '');
    M.h.stop();
  }
  if (on('二')) { // 二
    const M = make(), { G } = M, V = G.VM; M.run(300); M.ack = false; M.cut = true; assert(M.run(20000, () => V.subMe));
    G.setRoom({ isHost: true, host: 'p1', snapshot: { isHost: true, count: 2, flow: { phase: 'playing', round: 1, court: 'c1', picks: ['p1', null, null, null], ready: [] } } });
    G.netOnMessage('srv-fail', { why: '比賽途中出錯' }, 'srv');
    if (!V.on) G.vmStart(G.state.items.find(i => i.type === 'vb') || { id: 'c1', type: 'vb', x: 0, z: 0, rot: 180 }, -1, null, []);   // 房間規則那邊接手開本機的
    assert(V.on && V.host, '改由我這台當裁判'); assert(!V.subMe, '不能還當成電腦代打中（整場不能動）'); console.log('裁判出錯、我接手：可以動'); M.h.stop();
  }
  if (on('三')) { // 三
    for (const why of ['end', 'result']) { const M = make(), V = M.G.VM; M.run(300); M.ack = false; M.cut = true; assert(M.run(20000, () => V.subMe)); M.G.netOnMessage('vm', why === 'end' ? { e: 'end' } : { e: 'result', id: 'r1', sc: [1, 15], sets: [0, 1], session: V.subSes }, 'srv'); assert(!V.subMe, why); M.h.stop(); } console.log('代打中結束：有清掉');
  }
  if (on('五')) { // 五：積分賽那場在伺服器上不見了、跳出「回大廳」之後，比賽又送來了：自己收掉；沒跳過的不能亂收（觀眾席滿了那種也用同一塊）
    const M = make(), { G } = M; let off = 0; M.run(300); M.goneOff = () => { off++; }; G.NET.srvStalled = true; M.run(300); assert.equal(off, 0, '沒跳過'); G.NET.srvStalled = true; G.NET.goneUp = 1; M.run(300); assert.equal(off, 1, '比賽回來：收掉'); assert(!G.NET.goneUp); M.h.stop(); console.log('比賽回來：那塊自己收掉');
  }
  if (on('六')) { // 六：換回本人那一刻，第一格還帶著電腦剛剛替我打的那一下：不能再記一次成我打的（這台從頭到尾沒有碰過球）
    let after = 0, back = 0; for (let k = 0; k < 120 && after < 2; k++) { const M = make(), { G } = M, V = G.VM; M.run(300); M.ack = false; M.cut = true; if (!M.run(20000, () => V.subMe)) continue; M.run(3000 + k % 14 * 700); M.ack = true; M.cut = false; let met = false;
      for (let i = 0; i < 20 && V.subMe; i++) { G.NET.tx.publish('room-match-sync', {}); M.run(4000, () => !V.subMe); } if (V.subMe || !V.on) { M.h.stop(); continue; } back++; M.run(600, () => { if (V.wire?.latest?.event?.actor === 'p1') met = true; }); if (met) after++;
      const bad = (G.HL.touch || []).filter(t => t.id === 'p1' && !t.sub); assert.equal(bad.length, 0, `換回來多記了 ${bad.length} 下成我打的：${bad.map(t => t.k)}`); M.h.stop(); }
    assert(after > 0, `要真的遇到過（換回 ${back} 次）`); console.log('換回本人', back, '次，其中', after, '次最後一下是電腦替我打的：都沒有算成我的');
  }
  if (on('四')) { // 四：錄影
    const rp = rd('src/gym/game/09-replay.js'), obj = (x, z, r) => ({ position: { x, y: 0, z }, rotation: { y: r } }), V = { on: true, subMe: true, ai: new Map(), team: [['p1', 'B'], ['X', 'Y']], names: { p1: '小明' }, c: null, sc: null };
    const C = vm.createContext({ console, Math, Set, Map, VM: V, balls: [], walk: { x: 9, z: 9, yaw: 0 }, NET: { on: true, me: 'p1', name: '小明', color: '#123456', peers: new Map() }, RK: { on: false }, VB: {}, window: {}, SET_CODE: new Set([2]), THREE: {}, walkUpY: () => 0, myPoseCode: () => 0, setLowK: () => 0, myChar: () => 'look-me', vmMe: () => 'p1', myWornForNet: () => 'jersey', tjOk: x => x, performance: { now: () => T }, vmTeamOf: id => V.team.findIndex(t => t.includes(id)),
      vmName: id => id === 'p1' ? '你' : V.names[id] || id, RP: { on: false }, HL: { buf: [], old: [], oldP: [], oldAt: 0, el: 0.9, snd: [], touch: [], mine: [], matchNo: 0 }, recAnalyze: () => ({ hits: [] }), hlAddToss() {}, hlFree() {}, hlWipe: f => f(), hlOpen: c => { C.clips = c; return true; }, shareNote: id => C.shared.push(id), shared: [] });
    vm.runInContext([/const HL_PRE = [^;]+;/, /const HL_SND = [^\n]+/, /const HL_KIND = [^\n]+/, /const HL_DIG_KMH = [^;]+;/, /const HL_TOP = [^;]+;/, /const HL_WAIT_MAX = [^;]+;/].map(r => rp.match(r)[0]).join('\n') + '\n' + ['recFrame', 'hlTouch', 'hlRally', 'hlTop', 'hlPlays', 'hlLandT', 'hlCut', 'hlTossStart'].map(n => fn(rp, n)).join('\n'), C);
    const bot = { id: 'p1', av: { g: obj(3, 1, 0) }, y: 0.4, swingT: 1, pose: 4, color: '#999', name: '小明', ch: 'look-srv' }; V.ai.set('p1', bot); V.ai.set('B', { id: 'B', av: { g: obj(5, 1, 0) }, y: 0, pose: 0, color: '#1', name: 'B' });
    const row = C.recFrame(1, () => 1).p; assert.equal(row.length, 2, '場上只有一個我：' + row.map(r => r[0])); const r = row.find(q => q[0] === 'me'); assert(r, '還是「我」那一列'); assert.deepEqual([r[1], r[2], r[3], r[5]], [3, 1, 0.4, 4], '位置、動作照代打的電腦'); assert.equal(r[8], 'look-me'); assert.equal(r[11], 'jersey', '長相、球衣還是我的');
    V.subMe = false; V.ai.delete('p1'); assert.equal(C.recFrame(1, () => 1).p.map(q => q[0] + q[1]).join(), 'me9,B5', '沒被代打：照舊');
    const play = (sub, dig = 0) => { const H = C.HL; H.buf = []; H.touch = []; H.snd = []; H.mine = []; C.shared.length = 0; const t0 = T / 1000; for (let t = 0; t <= 9.5; t += 1 / 30) H.buf.push({ t: t0 + t, b: [], p: [['me', 3, 1]] });
      for (const [t, id, k, v] of dig ? [[2, 'Y', 'set', 7], [3, 'X', 'spike', 26], [3.4, 'p1', 'bump', 9], [4.5, 'B', 'set', 7], [5.5, 'p1', 'spike', 15], [6.3, 'X', 'bump', 8], [7, 'Y', 'set', 7], [7.8, 'X', 'spike', 15]] : [[4, 'p1', 'bump', 8], [5, 'B', 'set', 7], [6, 'p1', 'spike', 24]]) { const was = T; T = (t0 + t) * 1000; V.subMe = sub; C.hlTouch(id, k, v); H.snd.push({ t: t0 + t, k }); T = was; }
      V.subMe = false;   /* 球一死就換回本人了，精華是之後才剪的 */ assert(C.hlCut(dig ? 'X' : 'p1', 'spike')); return { mine: H.mine, titles: C.clips.map(c => c.title), by: C.clips.at(-1).by }; };
    let o = play(false); assert.equal(o.mine.length, 1); assert(/^你 /.test(o.titles.at(-1))); o = play(true); assert.equal(o.mine.length, 0, '代打得的分不存進我的精華'); assert(!/^你 /.test(o.titles.at(-1)) && /小明/.test(o.titles.at(-1)), o.titles.at(-1)); assert.equal(o.by, 'me', '畫面上還是跟著我那個人'); assert.equal(C.shared.join(), 'B', '分享圖也不算我的');
    o = play(false, 1); assert.equal(o.mine.length, 1, '我自己救的有存'); o = play(true, 1); assert.equal(o.mine.length, 0, '代打救的不存'); assert(!o.titles.some(t => /^你 /.test(t)), o.titles.join('／')); console.log('精華：一個我；代打的不算我的');
  }
  console.log('PASS sub-self'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
