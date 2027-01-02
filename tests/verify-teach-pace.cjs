'use strict';
// 12-30 使用者選「少等一點」：教學一趟 163 秒裡約 119 秒在等 → 教的球不播重播、死球和吹哨早一點；不停的那顆每種只試一次，沒做到也往下教、說一句沒關係，放手以後真的輪到他時再提醒（每種最多兩次）
//   球飛多快不能因為趕時間改變；開始計分以後的節奏照舊
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
function lesson(o = {}) {   // 整個 13-z-trial-teach.js 真的跑，畫面換成假的
  const words = [], steps = [], shown = [], pos = { me: { x: 5, z: 1 }, aiT: { x: 4, z: -2 } }; let now = 10000, land = null;
  const c = { console, Math, Object, performance: { now: () => now }, window: {}, RP: { on: false }, walk: {}, NET: {}, THREE: {}, VB: {}, STA: {}, vmServer: () => o.srv || 'ai1', setRawOn: () => !!o.raw, vbSetPhone: () => !!o.phone, setHoldUse: () => false, setHoldOld: () => false, trialStep: (k) => steps.push(k), spkWord: (a, b) => words.push([a, b || '']), vmMe: () => 'me', vmPos: (id) => pos[id], vmSide: (t) => (t ? -1 : 1), vmBallL: () => ({}), vmPredL: () => land,
    VM: { noScore: true, phase: 'rally', t: 100, srvSeq: 1, srvTeam: 1, touch: { team: -1, n: 0, last: null }, ball: {}, to: 3 } };
  vm.createContext(c); vm.runInContext(rd('13-z-trial-teach.js'), c); c.SHOW = shown; vm.runInContext(`teachUi = (k) => { TEACH.prompt = k; if (k) SHOW.push(k); }; TEACH = { on: true, done: {}, tries: 1, seen: 1, prompt: '' }`, c);
  return { c, T: c.TEACH, V: c.VM, words, steps, shown, pos, at: (n) => { now = n; }, go: (n) => { now += n; }, land: (p) => { land = p; } };
}
const plain = (x) => JSON.parse(JSON.stringify(x));
for (const [k, fn, why] of [['set', 'teachSetDone', '太早放開'], ['recv', 'teachRecvDone', '太慢去'], ['block', 'teachBlockDone', '跳太早']]) {
  let g = lesson(); g.c[fn]({ stage: 0, ok: false }); g.c[fn]({ stage: 0, ok: false }); assert.equal({ set: g.T.set, recv: g.T.rcv, block: g.T.blk }[k], 1, k + ' 停住教的那顆最多兩次');
  assert(!g.T.done[k]); g.c[fn]({ stage: 1, ok: false, shot: true, why }); assert.equal(g.T.done[k], true, k + ' 不停的沒做到一次就往下教'); assert.deepEqual(plain(g.words), [[why, '沒關係　打球時再提醒你']]); assert.deepEqual(g.steps, [], '沒做到不能記成學會');
  g = lesson(); g.c[fn]({ stage: 1, ok: true, mate: true, shot: true }); assert.deepEqual(g.steps, [k]); assert.equal(g.T.miss, undefined); assert.deepEqual(g.words, []);
}
{ const g = lesson(); g.c.teachRecvDone({ stage: 1, ok: false, why: '' }); assert(!g.T.done.recv, '隊友先碰走了：不怪他，再一顆'); g.c.teachRecvDone({ stage: 1, ok: false, why: '' }); assert(g.T.done.recv, '但不能一直重來'); assert.equal(g.words[0][0], '沒關係'); }
{ // 扣球：兩種不停的球各一次；做到一次就算會。不怪他的那種最多讓兩次
  let g = lesson(); const f = (o) => g.c.teachSpikeDone(o); f({ stage: 1, ok: false, why: '跳太早' }); assert(!g.T.done.spike); f({ stage: 2, ok: false, why: '沒助跑' }); assert(g.T.done.spike && g.T.miss.spike === 2 && !g.steps.length);
  g = lesson(); f({ stage: 1, ok: true }); f({ stage: 2, ok: false, why: '沒助跑' }); assert.deepEqual(g.steps, ['spike']); assert.equal(g.T.miss, undefined);
  g = lesson(); f({ stage: 1, void: true }); assert(!g.T.spkN); f({ stage: 1, void: true, why: '' }); assert.equal(g.T.spkN, 1, '一直站太遠也不會卡在這一課');
}
{ // 攔網一直沒球可攔：最多四顆
  const g = lesson(); for (let i = 0; i < 4; i++) g.c.teachBlockDone({ stage: i < 2 ? 0 : 1, ok: false, shot: false }); assert(g.T.done.block && g.T.miss.block === 2);
}
{ // 停住的出口：停 7 秒示範；有在按、再 7 秒還沒做到就幫他，這一課過去、之後再提醒；完全沒動的人一直等
  const run = (busy, sec, o = {}) => {
    const g = lesson(), { c, T } = g, S = { ph: 'move?', dir: 1, b: {} }; let W = 0, more = null, help = null; c.S0 = S; T.clock = { held: true, real: () => W }; T.stk = {}; c.VBSettings = { isOpen: false }; c.walk.keys = new Set(); c.walk.joy = { x: 0, y: 0 };
    vm.runInContext(rd('13-z-teach-stuck.js') + '\nstuckShow = (T, id) => { TEACH.stkUi = id; }; stuckDrop = () => { TEACH.dropped = 1; }; SPK = SETT = RECT = SRVT = null; BLKT = S0;', c);
    for (; W < sec * 1000; W += 1000 / 60) { if (o.tap && W % 3000 < 17) { T.clock.held = false; c.teachStuck(); T.clock.held = true; } if (busy && Math.round(W / (1000 / 60)) % 30 === 0) vm.runInContext('TSTUCK.act = true', c); c.teachStuck(); if (T.stkUi && more == null) more = W / 1000; if (S.help && help == null) help = W / 1000; } return { g, T, more, help };
  };
  const a = run(true, 16); assert(Math.abs(a.more - 7) < 0.2 && Math.abs(a.help - 14) < 0.3, JSON.stringify([a.more, a.help])); assert.equal(a.T.helped, 'block'); a.g.c.teachBlockDone({ stage: 0, ok: true, shot: true }); assert(a.T.done.block && a.T.miss.block === 2 && a.g.words[0][0] === '就是這樣' && !a.g.steps.length, '這一課過去，但不記學會');
  const b = run(false, 120); assert(Math.abs(b.more - 7) < 0.2); assert.equal(b.help, null, '沒動的人不能自己跑完'); const t = run(true, 18, { tap: true }); assert(t.help < 15, '停停走走也一直加，不會從頭算：' + t.help);
  const d = run(true, 25); assert.equal(d.T.dropped, 1, '幫了還是過不去：這顆放掉');
}
{ // 一直沒輪到要教的球：連續四球就先往下，不能沒完沒了；中間有教到就從頭算
  const g = lesson(), { c, T, V } = g; T.done.recv = true; V.phase = 'serve'; V.whT = V.srvDl = V.serveAt = 1e9; const next = (had) => { V.srvSeq++; T.had = had; c.teachPace(); };
  next(true); for (let i = 0; i < 4; i++) next(false); assert(!T.done.set); next(true); for (let i = 0; i < 4; i++) next(false); assert(!T.done.set, '有教到就重算'); next(false); assert(T.done.set && T.miss.set === 2 && !g.steps.length, '先往下、不記學會'); for (let i = 0; i < 8; i++) next(false); assert(T.done.spike && T.done.block);
}
{ // 按錯鍵也算有在動：收按鍵的那一行要排在各課前面（各課會把按錯的鍵擋下來）
  const src = rd('00-imports-setup.js'), a = src.indexOf('(e) => stuckSeen(e), true)'); assert(a > 0 && a < src.indexOf('teachInput(e), true)') && a < src.indexOf('spkInput(e);'), 'stuckSeen 要第一個收到');
}
{ // 舉球輔助關著：後面那句是「設定可以打開輔助」，不要兩句疊在一起
  const g = lesson({ raw: true, phone: true }); g.c.teachSetDone({ stage: 1, ok: false, why: '太晚放開' }); assert.deepEqual(plain(g.words), [['太晚放開', '']]); assert.equal(g.T.tip, true); assert(g.T.whyT >= 11600, '先讓他看完哪裡不對');
}
{ // 吹哨、電腦發球早一點；只縮短、不會變長；開始計分以後不動
  const g = lesson(), V = g.V; V.phase = 'serve'; Object.assign(V, { whT: 12500, srvDl: 20500, serveAt: 104 }); g.c.teachPace(); assert.deepEqual([V.whT, V.srvDl, V.serveAt], [11500, 19500, 102.1]);
  V.whT = 15000; V.serveAt = 110; g.c.teachPace(); assert.deepEqual([V.whT, V.serveAt], [15000, 110], '每次發球只調一次：等他走到黃圈的時間要照舊'); V.srvSeq = 2; V.noScore = false; g.c.teachPace(); assert.equal(V.whT, 15000, '開始計分後照舊');
  V.noScore = true; g.T.one = {}; g.c.teachPace(); assert.equal(V.whT, 15000, '「打一球」要看得完那一句');
}
{ // 自己發球：停的一次、不停的一次；第二次沒打到也往下，不一直叫他重發
  const g = lesson({ srv: 'me' }), { T, V } = g; V.phase = 'serve'; T.done = { recv: 1 }; T.srv = 0; const next = () => { V.srvSeq++; g.c.teachPace(); }; next(); T.srv = 1; next(); assert(!T.served); assert.equal(T.mine, 2); g.c.teachServer(); assert.equal(V.srvTeam, 1, '換對面發'); next(); assert.equal(T.served, true);
}
{ // 下一球誰發：挑最快輪到下一課的人；自己發兩次；還沒走到黃圈只等 20 秒一次
  const g = lesson(), { T, V } = g, who = (done, srv) => { T.done = done; T.srv = srv; T.mine = srv; V.srvTeam = 0; V.srvIdx = [0, 0]; g.c.teachServer(); return V.srvTeam ? '對面' : V.srvIdx[0] % 2 ? '隊友' : '自己'; };
  assert.deepEqual([who({}, 0), who({ recv: 1 }, 0), who({ recv: 1 }, 1), who({ recv: 1 }, 2), who({ recv: 1, set: 1 }, 2), who({ recv: 1, set: 1, spike: 1 }, 2)], ['對面', '自己', '自己', '對面', '對面', '隊友']);
  const s = rd('13-z-trial-teach.js'); assert(/if \(VM\.phase === 'dead'\) teachServer\(\)/.test(s)); assert(s.indexOf("'dead') teachServer()") > s.indexOf('function teachTick') && s.indexOf('if (!T.on) {') < s.indexOf("'dead') teachServer()"), '學完、按跳過以後照得分決定'); assert(/T\.moveT > 20\) T\.done\.move = true/.test(s));
}
for (const phone of [false, true]) { // 放手以後：輪到他做沒學會的那件事才提醒，每種最多兩次，球一換手就收
  const g = lesson({ phone }), { T, V } = g, hit = (team, n, last, serve) => { V.touch = { team, n, last, serve }; g.c.teachAgain(); }; T.on = false; T.learned = true; T.miss = { recv: 2, set: 2, spike: 2, block: 2 };
  g.pos.me.x = 1.5; g.pos.aiT.x = 6; hit(1, 2, 'ai1'); assert.equal(T.prompt, 'aBlock'); g.c.teachAgain(); assert.equal(T.miss.block, 1, '同一下只算一次'); g.pos.me.x = 6; g.pos.aiT.x = 1.5;
  hit(1, 3, 'ai2'); assert.equal(T.prompt, '', '球換手就收'); g.land({ x: 6, z: 1 }); g.c.teachAgain(); assert.equal(T.prompt, 'aRecv', '球往他那裡來'); hit(0, 1, 'aiT'); assert.equal(T.prompt, phone ? '' : 'aSet', '手機的舉球在 teachSet 講'); hit(0, 2, 'aiT'); assert.equal(T.prompt, 'aSpike');
  hit(0, 2, 'me'); assert.equal(T.prompt, '', '自己舉的不是給自己扣'); g.pos.aiT = { x: 6, z: 1 }; g.pos.me = { x: 2, z: -3 }; hit(1, 0, 'ai1', true); assert.equal(T.prompt, '', '球往隊友那裡去：不叫他接');
  for (let i = 0; i < 5; i++) { V.srvSeq++; g.pos.me = { x: 6, z: 1 }; g.pos.aiT = { x: 3, z: -3 }; hit(1, 0, 'ai1', true); } assert.equal(g.shown.filter((k) => k === 'aRecv').length, 2, '最多提醒兩次');
  V.phase = 'dead'; g.c.teachAgain(); assert.equal(T.prompt, ''); T.learned = false; V.phase = 'rally'; V.srvSeq++; T.miss.recv = 2; hit(1, 0, 'ai1', true); assert.equal(T.prompt, '', '按跳過的人不提醒');
  const card = rd('13-z-trial-teach.js'); for (const k of ['aRecv', 'aSpike', 'aBlock']) assert.equal(card.split(k + ": '").length, 4, k + ' 電腦、手機都要有字、有亮的鍵');
}
(async () => { // 得分以後：教的球 2 秒就擺下一球、不等重播；計分的球照舊
  const { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href); let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'))); g.walk.x = g.walk.z = 40;
  g.vmApplyRoomRules({ to: 15, bestOf: 1, lv: 3 }); g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null); const V = g.VM; let last = '';
  const pts = (no, n) => { const r = []; for (let k = 0; k < 60 * 900 && r.length < n; k++) { clock += 1000 / 60; V.noScore = no; if (V.phase === 'rally') V.hlLast = { id: 'ai1', team: 1, kind: 'spike' }; /* 對面得分＝他打出來的，平常會重播 */ g.step(1 / 60); if (V.phase === 'dead' && last === 'rally') r.push([+(V.next.at - V.t).toFixed(1), !!V.hlWait]); last = V.phase; } return r; };
  const a = pts(true, 6); assert.equal(a.length, 6); assert(a.every((x) => x[0] === 2 && !x[1]), '教的球 2 秒：' + JSON.stringify(a)); const b = pts(false, 40); assert(b.length >= 8 && b.every((x) => x[0] === (x[1] ? 10.5 : 3.2)) && b.some((x) => x[1]), '計分的球照舊：' + JSON.stringify(b));
  const s = rd('09-replay.js'), i = s.indexOf('function hlOnPoint('), f = s.slice(i, s.indexOf('\n}', i) + 2); let life = 0, hold = 0; const on = (no) => new Function('lifeOnPoint', 'walk', 'VM', 'HL', 'hlSkipDraw', 'hlHold', 'clearTimeout', 'performance', 'setTimeout', 'HL_POST', f + "; hlOnPoint(0, '球落地', 'aiT', 'spike');")(() => { life++; }, { on: true }, { noScore: no }, { buf: [] }, () => {}, () => { hold++; }, () => {}, { now: () => 0 }, () => 1, 0.9);
  on(true); assert.deepEqual([life, hold], [1, 0], '教的球：有反應、不重播'); on(false); assert.deepEqual([life, hold], [2, 1]);
  console.log('verify-teach-pace：全部通過');
})().catch((e) => { console.error(e); process.exit(1); });
