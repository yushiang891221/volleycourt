// 12-22 盃賽暫停（使用者「每隊一局2次 15秒暫停」）：src/gym/game/13-z-set-break.js vmToAsk／vmToTry，用伺服器裁判（假時鐘）真的跑
// 一、盃賽（rules.cup＝1）：發球中喊暫停＝排隊，這一球打完才停 15 秒；停的時候比分不動；對手不能插隊；喊的那隊再按＝提早結束
// 二、每隊每局 2 次，第 3 次不理；換局重算；整局打完那一分不暫停（排隊的取消、不算次數）
// 三、不是盃賽（沒有 rules.cup）：喊暫停不理；台北只信伺服器給的 cup、自訂房間送來的拿掉
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  let T = 1000;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(pathToFileURL(path.join(root, 'server/match/host.mjs')).href);
  const make = (cup) => {
    const out = [], h = new MatchHost((t, d) => out.push([t, d]), () => {});
    h.start({ c: { id: 'cup-court', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: '小明', p2: '小華' }, rules: { speed: 0.7, to: 15, ...(cup ? { cup: 1 } : {}) } });
    clearInterval(h.timer);
    return { h, g: h.g, out };
  };
  const step = 1000 / 60;
  const run = (h, ms, stop) => { for (let i = 0; i < ms / step; i++) { T += step; h.tick(); if (stop && stop()) return true; } return false; };
  const vm = (out, n, e) => out.slice(n).filter(([t, d]) => t === 'vm' && d.e === e).map(([, d]) => d);

  // 一
  const { h, g, out } = make(true);
  assert.equal(g.VM.cupTo, true, '盃賽開賽：主機有暫停');
  assert.equal(g.VM.startData.cupTo, 1, '開賽資料帶 cupTo（網頁才顯示暫停鍵）');
  run(h, 2000);
  let n = out.length; h.receive('vm', { e: 'toR' }, 'p1');
  assert.equal(g.VM.toQ, 0, '發球中喊暫停：排隊（這球打完才停）');
  assert.deepEqual(vm(out, n, 'to').at(-1), { e: 'to', n: [0, 0], q: 0, set: g.VM.setNo }, '告訴大家誰在排隊');
  h.receive('vm', { e: 'toR' }, 'p2'); assert.equal(g.VM.toQ, 0, '已經有人排隊：對手不能插隊');
  n = out.length;
  assert(run(h, 4 * 60e3, () => g.VM.brk), '這一球打完開始暫停（比分 ' + g.VM.sc + '）');
  const B = g.VM.brk; assert.equal(B.to, 0); assert.equal(B.k, 1);
  assert(g.VM.next.at - g.VM.t >= 14.9, '停 15 秒：' + (g.VM.next.at - g.VM.t).toFixed(1));
  const bk = vm(out, n, 'brk').at(-1); assert(bk && bk.to === 0 && bk.k === 1 && bk.left >= 14.9, '暫停倒數送給大家：' + JSON.stringify(bk));
  assert.deepEqual(vm(out, n, 'to').at(-1).n, [1, 0], 'A 隊這局用了 1 次');
  const sc = g.VM.sc.join(), ph = g.VM.phase;
  run(h, 8000); assert.equal(g.VM.sc.join(), sc, '暫停中比分不動'); assert(g.VM.brk && g.VM.phase === ph, '8 秒還在暫停');
  h.receive('vm', { e: 'toR' }, 'p2'); assert(g.VM.brk.to === 0 && g.VM.toQ == null, '暫停中對手按：不理');
  h.receive('vm', { e: 'brkR' }, 'p1'); assert.equal(g.VM.brk.r.size, 0, '暫停中沒有「準備好了」');
  n = out.length; h.receive('vm', { e: 'toR' }, 'p1');
  assert(g.VM.brk.until - g.VM.t <= 1.01, '喊的那隊再按：1 秒後提早結束');
  run(h, 1500); assert.equal(g.VM.brk, null, '暫停結束'); assert(vm(out, n, 'brk').some((d) => d.end), '送出暫停結束');
  assert.equal(g.VM.phase, 'serve', '接著擺下一球');

  // 二
  h.receive('vm', { e: 'toR' }, 'p1'); assert.equal(g.VM.toQ, 0, '第 2 次排隊');
  assert(run(h, 4 * 60e3, () => g.VM.brk), '第 2 次暫停'); assert.equal(g.VM.brk.k, 2);
  run(h, 16000); assert.equal(g.VM.brk, null, '15 秒到自動結束');
  h.receive('vm', { e: 'toR' }, 'p1'); assert.equal(g.VM.toQ, null, '這局第 3 次：不理');
  h.receive('vm', { e: 'toR' }, 'p2'); assert.equal(g.VM.toQ, 1, 'B 隊自己的 2 次還在');
  g.VM.toQ = null;
  g.VM.setNo++; h.receive('vm', { e: 'toR' }, 'p1'); assert.equal(g.VM.toQ, 0, '換局：次數重算'); assert.deepEqual(g.VM.toN, [0, 0]);
  g.VM.next = { at: g.VM.t + 3, fn() {}, end: 1 }; T += step; h.tick();
  assert(g.VM.toQ == null && !g.VM.brk && g.VM.toN[0] === 0, '整局打完那一分：不暫停、排隊取消、不算次數');
  h.stop();

  // 三
  const C = make(false);
  run(C.h, 1000); n = C.out.length; C.h.receive('vm', { e: 'toR' }, 'p1');
  assert(C.g.VM.toQ == null && !vm(C.out, n, 'to').length && !C.g.VM.startData.cupTo, '不是盃賽：喊暫停不理');
  C.h.stop();
  const srv = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  assert.match(srv, /m\.d\.rules\.cup = rk\.cup \? 1 : 0;/, '積分賽／盃賽：cup 只信伺服器');
  assert.match(srv, /if \(!rk && m\.d\?\.rules && typeof m\.d\.rules === 'object' && m\.d\.rules\.cup\) m\.d\.rules = \{ \.\.\.m\.d\.rules, cup: 0 \};/, '自訂房間送來的 cup 拿掉');
  const brk = fs.readFileSync(path.join(root, 'src/gym/game/13-z-set-break.js'), 'utf8');
  assert.match(brk, /const TO_SEC = 15, TO_MAX = 2;/);
  assert.match(fs.readFileSync(path.join(root, 'tools/build-headless.cjs'), 'utf8'), /brkUi toBtn/, '伺服器版：暫停鍵是空殼');
  console.log('PASS cup-timeout：排隊到死球才停 15 秒、比分不動、對手不能插隊、喊的那隊可提早結束；每隊每局 2 次、換局重算、整局打完不暫停；不是盃賽不理');
  process.exit(0);
})().catch((e) => { console.error('FAIL cup-timeout', e); process.exit(1); });
