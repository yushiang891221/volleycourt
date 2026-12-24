// 使用者 12-14「TOUCH OUT 的球都會沒有出現落點」：舉球後 4 秒內的球不畫落點圈（免得舉給你的球冒出接球圈），攔網碰到的球也被這條擋掉。
//   攔網碰過（最後一下是攔網）要畫；剛舉起來的球照舊不畫；自己還在空中就要看得到，但不帶身體
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/11-volley-control.js'), 'utf8');
const fn = (n) => { const i = src.indexOf('function ' + n + '('); assert(i >= 0, n); const j = src.indexOf('\n}', i), one = src.indexOf('\n', i); return src.slice(i, src.slice(i, one).trimEnd().endsWith('}') ? one : j + 2); };
const make = new Function('T', 'S', `const performance = { now: () => T.t }, TUT_COACH = {}, VB = S.VB, walk = S.walk, balls = S.balls, RECV_PLAT = { fwd: 0.5 }, NETS = { n: { h: 2.43 } }, state = { net: 'n' }, BALL_R = 0.105, VM = { on: false };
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
console.log('PASS 攔網碰過的球有落點圈（自己攔、隊友攔、還在空中），舉球照舊沒有');
