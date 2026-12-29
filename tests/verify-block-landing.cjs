// 使用者 12-14「TOUCH OUT 的球都會沒有出現落點」：舉球後 4 秒內的球不畫落點圈（免得舉給你的球冒出接球圈），攔網碰到的球也被這條擋掉。
//   攔網碰過（最後一下是攔網）要畫；剛舉起來的球照舊不畫；自己還在空中就要看得到，但不帶身體
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (n) => { const i = src.indexOf('function ' + n + '('); assert(i >= 0, n); const j = src.indexOf('\n}', i), one = src.indexOf('\n', i); return src.slice(i, src.slice(i, one).trimEnd().endsWith('}') ? one : j + 2); };
const make = new Function('T', 'S', `const performance = { now: () => T.t }, TUT_COACH = {}, vbFeedRecv = () => false, VB = S.VB, walk = S.walk, balls = S.balls, RECV_PLAT = { fwd: 0.5 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, VM = { on: false };
  const vbCourt = () => ({ c: 0, lx: walk.x, lz: walk.z }), toLocalOf = (c, x, z) => [x, z], vbFwd = () => [-1, 0], vbRecvHy = () => 0.8;
  ${fn('vbTruePos')} ${fn('vbPredict')} ${fn('vbNetStop')} ${fn('vbAssist')} return vbAssist;`);
const run = (ball, walk = {}) => {
  const T = { t: 10000 }, S = { VB: { ts: 1, assist: true }, walk: { x: 1, z: 0, ...walk }, balls: [{ rest: 0, m: { position: { x: 0.3, y: 2.9, z: 2.5 } }, v: { x: 2.5, y: 2.2, z: 2.6, length: () => 4.3 }, ...ball }] };
  const pull = make(T, S)(0); return { ring: !!S.VB.target, land: !!S.VB.land, pull };
};
const now = 10000;
assert(run({ setT: now - 1500, lk: 'block', mine: false }).ring, '隊友攔網碰出去（舉球 1.5 秒後）要有落點圈');
assert(run({ setT: now - 1500, blkT: now - 100, lk: 'spike', mine: true }).ring, '自己攔網碰出去要有落點圈');
const air = run({ setT: now - 1500, blkT: now - 100, lk: 'spike', mine: true }, { air: {} }); assert(air.ring && !air.pull, '自己還在空中：有圈、不帶身體');
assert(!run({ lk: 'spike', oppT: now }, { air: {} }).ring, '空中時其他的球照舊不畫');
assert(!run({ setT: now - 300, lk: 'set', oppT: now }, { x: 2.8, z: 4 }).ring, '剛舉起來的球不畫接球圈');
assert(!run({ setT: now - 300, blkT: now - 2500, lk: 'set', oppT: now - 2600 }).ring, '攔網後又舉起來的球也不畫');
assert(run({ setT: now - 1200, lk: 'spike', oppT: now - 100 }, { x: 2.8, z: 4 }).ring, '對面舉球後扣過來的球要有落點圈');
assert(!run({ setT: now - 300, lk: 'spike', oppT: now - 100, mine: true }, { x: 2.8, z: 4 }).ring, '自己扣的球不畫');
// 12-18 使用者（手機）「一傳到舉球中間沒有落點圈」：練習自己拋的球、陪練傳過來（bump）的球只畫圈，不當成要接的球、不帶身體
const toss = run({ selfToss: true, mine: true }); assert(toss.land && !toss.ring && !toss.pull, '練習自己拋起來的球：有圈、不亮接球、不帶身體');
const feed = run({ lk: 'bump', mine: false }); assert(feed.land && !feed.ring && !feed.pull, '練習傳過來的球：有圈、不亮接球、不帶身體');
assert(!run({ selfToss: true, lk: 'set', mine: true }).land, '自己舉出去以後就不畫');
const own = run({ lk: 'bump', mine: true }); assert(own.land && !own.ring && !own.pull, '自由練習自己墊起來的球：也有圈（12-24 使用者「多個練習模式都沒有落點圈」）');
assert(!run({ lk: 'bump', mine: true, floorHit: [1, 1] }).land, '落地彈起來的不畫');
// 12-29 使用者「落點圈都畫」：比賽中對面打過來、會落在我方半場的球，多遠、跳在空中都畫；以前沒有圈的只畫圈（VB.land），不亮接球、不帶人跑
const match = new Function('T', 'S', `const performance = { now: () => T.t }, TUT_COACH = {}, vbFeedRecv = () => false, VB = S.VB, walk = S.walk, balls = S.balls, RECV_PLAT = { fwd: 0.5 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, VM = { on: true, phase: S.phase || 'rally', ball: S.other ? {} : S.balls[0] };
  const vbCourt = () => ({ c: 0, lx: walk.x, lz: walk.z }), toLocalOf = (c, x, z) => [x, z], vbFwd = () => [-1, 0], vbRecvHy = () => 0.8, vmMe = () => 'me', vmTeamOf = () => S.team ?? 0, vmTouchNow = () => S.touch, vbMatePass = () => false;
  ${fn('vbFoeBall')} ${fn('vbTruePos')} ${fn('vbPredict')} ${fn('vbNetStop')} ${fn('vbAssist')} return vbAssist;`);
const go = (walk, o = {}, ball = {}) => { const T = { t: 10000 }, v = { x: 18, y: -3, z: 0 }, b = { rest: 0, lk: 'spike', oppT: 9900, m: { position: { x: -1, y: 3.4, z: 0 } }, v: { ...v, length: () => 18.2 }, ...ball }; const S = { VB: { ts: 1, assist: true, assistM: 0 }, walk: { x: 7, z: 0, ...walk }, touch: { team: 1, n: 3, last: 'foe' }, balls: [b], ...o }; const pull = match(T, S)(0, 0.016); return { ring: !!S.VB.target, land: !!S.VB.land, pull }; };
const only = (r, m) => assert(r.land && !r.ring && !r.pull, m), none = (r, m) => assert(!r.land && !r.ring, m);
{ const r = go({}); assert(r.ring && !r.land, '3.5 公尺內照舊：當成要接的球'); }
only(go({ x: 3, z: 8 }), '離落點很遠：只畫圈'); only(go({ x: 1, z: -4, air: {} }), '遠、又跳在空中：只畫圈'); only(go({ air: {} }), '就在落點但人在空中：只畫圈，不當成要接的球');
only(go({ x: 3, z: 8 }, {}, { oppT: 0 }), '連線剛收到球：也畫'); only(go({}, {}, { mine: true }), '我碰過、對面又打回來：也畫');
none(go({ x: 3, z: 8 }, { touch: { team: 0, n: 1, last: 'm' } }), '自己隊碰的不走這條'); none(go({ x: 3, z: 8 }, { other: true }), '場上別的球不畫'); none(go({ x: 3, z: 8 }, { team: -1 }), '看比賽的人不畫'); none(go({ x: 3, z: 8 }, { phase: 'dead' }), '死球不畫'); none(go({ x: 3, z: 8 }, {}, { floorHit: [1, 1] }), '落地後不再算新的落點');
none(go({ x: 3, z: 8 }, {}, { v: { x: 2, y: -3, z: 0, length: () => 3.6 }, m: { position: { x: -4, y: 3, z: 0 } } }), '落在對面半場的不畫'); none(go({ x: 3, z: 8 }, {}, { m: { position: { x: -3, y: 1.6, z: 0 } }, v: { x: 12, y: 0, z: 0, length: () => 12 } }), '會掛網的不畫');
console.log('PASS 攔網碰過的球有落點圈（自己攔、隊友攔、還在空中），舉球照舊沒有');
