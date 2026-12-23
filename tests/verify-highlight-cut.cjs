// 得分精華剪輯（2026-12-06）：hlCut 要真的跑得完、照規則決定從哪裡開始剪
//   起因：12-02 的剪輯規則寫成 last.k === serve（少了引號），每次得分都出錯、一球精華都沒有，原本的檢查沒跑到這一步
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const gym = fs.readFileSync(path.join(__dirname, '..', 'gym.html'), 'utf8').replaceAll('\r\n', '\n');
function source(name) {
  const i = gym.indexOf(`function ${name}(`); assert(i >= 0, `找不到 ${name}`);
  let depth = 0, j = gym.indexOf('{', i);
  for (; j < gym.length; j++) { if (gym[j] === '{') depth++; else if (gym[j] === '}' && --depth === 0) break; }
  return gym.slice(i, j + 1);
}
const consts = gym.match(/const HL_PRE = [^;]+;/)[0] + '\n' + gym.match(/const HL_SND = [^\n]+/)[0] + '\n' + gym.match(/const HL_KIND = [^\n]+/)[0] + '\n' + gym.match(/const HL_DIG_KMH = [^;]+;/)[0] + '\n' + gym.match(/const HL_WAIT_MAX = [^;]+;/)[0];

// 一段 9.5 秒的比賽：每 1/30 秒一格；touches＝[秒, 代號, 種類, 球速]；A、B 是 0 隊，X、Y 是 1 隊
function run(touches, by, kind, ballAt = null, pplAt = null, me = by) {
  let opened = null;
  const team = { A: 0, B: 0, X: 1, Y: 1 };
  const ctx = {
    console, Math, Set, Map, Array, Number, Object, JSON,
    HL: { buf: [], snd: [], touch: [], mine: [], matchNo: 0 }, RP: { on: false }, VM: { on: true, c: null },
    vmTeamOf: id => team[id] ?? -1, vmMe: () => me, vmName: id => id,
    recAnalyze: () => ({ hits: [] }), hlAddToss: () => {}, hlFree: () => {},
    hlWipe: fn => fn(), hlOpen: clips => { opened = clips[0]; return true; },
  };
  for (let t = 0; t <= 9.5; t += 1 / 30) ctx.HL.buf.push({ t: 100 + t, b: ballAt ? [ballAt(t)] : [], p: pplAt ? pplAt(t) : [] });
  for (const [t, id, k, spd] of touches) { ctx.HL.touch.push({ t: 100 + t, id, k, team: team[id], spd }); ctx.HL.snd.push({ t: 100 + t, k }); }
  vm.createContext(ctx);
  vm.runInContext(consts + '\n' + source('hlCut') + '\n' + source('hlTossStart') + '\n' + source('hlDefPick') + '\n' + source('hlScoreSc') + '\n' + source('hlLandT') + '\nthis.hlCut = hlCut;', ctx);
  assert.equal(ctx.hlCut(by, kind), true, '要開始播重播');
  assert(opened, '比賽中有播重播');
  run.opened = opened; run.mine = ctx.HL.mine;
  if (me !== by) return null;   // 得分的不是自己：只看比賽中播哪一段
  const full = ctx.HL.mine[0]; assert(full, '自己的得分有存進賽後下載');
  // 12-16（ad7ae5b）使用者「扣球得分球還沒落地就切掉」→ 比賽中自動播：得分那一下前 HL_LEAD 秒起，一律播到這一球最後（落地後 HL_POST 秒）
  if (!/強扣|撲救/.test(opened.title)) {   // 12-22 改播防守精華時，比賽中播的是防守那段（另外檢查）
    const pv0 = full.hit - opened.hit, fullEnd = full.frames[full.frames.length - 1].t;
    assert(Math.abs(opened.frames[opened.frames.length - 1].t + pv0 - fullEnd) < 1e-6, '比賽中播到這一球最後');
    if (kind !== 'serve') assert(Math.abs(opened.hit - Math.min(1.5, full.hit)) < 1e-6, `比賽中從得分那一下前 1.5 秒開始（${opened.hit}）`);
  }
  return 100 + 9.5 - (full.frames[full.frames.length - 1].t - full.frames[0].t);   // 完整片段開始的時間（秒）
}
// 12-07 ACE 的比賽中重播要看得到拋球：4.0 秒出手高拋、6.0 秒擊球 → 從出手前 0.3 秒開始播
{ const toss = (t) => (t < 4 ? [1, 0, 1.3, 0, 1] : t < 6 ? [1, 0, 1.3 + 10 * (t - 4) - 4.9 * (t - 4) ** 2, 0, 1] : [1, 0, 3, 0, 0]);
  run([[6.0, 'A', 'serve', 20]], 'A', 'serve', toss);
  const o = run.opened, firstHeldLow = o.frames.findIndex((f) => f.b[0] && f.b[0][2] > 1.35);
  assert(firstHeldLow > 0 && o.frames[firstHeldLow].t >= 0.25 && o.frames[firstHeldLow].t <= 0.4, `ACE 重播從拋球前開始（球離手在第 ${o.frames[firstHeldLow]?.t} 秒）`); }
const near = (a, b, msg) => assert(Math.abs(a - b) < 0.1, `${msg}：${a.toFixed(2)} 應該約 ${b}`);

// ACE：發球在 6.0 秒 → 從拋球（約 2.1 秒前）開始
near(run([[6.0, 'A', 'serve', 20]], 'A', 'serve'), 100 + 6.0 - 2.1, 'ACE 從拋球開始');
// 攔網得分：對面 4.0 舉球、5.0 扣、5.2 我方攔 → 從對面舉球前 0.5 秒
near(run([[3.0, 'X', 'bump', 8], [4.0, 'Y', 'set', 7], [5.0, 'X', 'spike', 22], [5.2, 'B', 'block', 10]], 'B', 'block'), 100 + 3.5, '攔網從對方舉球開始');
// 攻擊得分：我方 4.0 接、5.0 舉、6.0 扣 → 從我方第一下前 0.8 秒
near(run([[2.5, 'X', 'hit', 10], [4.0, 'A', 'bump', 8], [5.0, 'B', 'set', 7], [6.0, 'A', 'spike', 24]], 'A', 'spike'), 100 + 3.2, '攻擊從我方第一下開始');
// 救起強扣再反擊：對面 3.0 重扣（24 m/s）、我方 3.4 救起 → 從對面扣球前 1 秒
near(run([[2.0, 'Y', 'set', 7], [3.0, 'X', 'spike', 24], [3.4, 'A', 'bump', 9], [4.5, 'B', 'set', 7], [5.5, 'A', 'spike', 25]], 'A', 'spike'), 100 + 2.0, '救起強扣整串都算');
// 12-22 防守精華：對面得分，但這分裡 A 接起 26 m/s（94 km/h）重扣、還組織得起舉球＋攻擊 → 比賽中改播 A 的防守，從對方扣球前開始
const rally = (dig) => [[2.0, 'Y', 'set', 7], [3.0, 'X', 'spike', dig], [3.4, 'A', 'bump', 9], [4.5, 'B', 'set', 7], [5.5, 'A', 'spike', 15], [6.3, 'X', 'bump', 8], [7.0, 'Y', 'set', 7], [7.8, 'X', 'spike', 15]];
run(rally(26), 'X', 'spike', null, null, 'A');
assert(/你 接起 94 km\/h 強扣/.test(run.opened.title), `改播防守：${run.opened.title}`);
assert(run.opened.frames.length && run.opened.frames[run.opened.frames.length - 1].t > 2.5, '防守那段播到救起來之後');
// 12-23 使用者「我攔網得分，他卻只放對方接起一顆好球」：別人的好防守不能蓋掉得分那一下（自己得分、隊友得分、旁觀都一樣）
const stuff = [[2.0, 'B', 'set', 7], [3.0, 'A', 'spike', 28], [3.4, 'X', 'bump', 9], [4.5, 'Y', 'set', 7], [5.5, 'X', 'spike', 20], [5.7, 'A', 'block', 10]];
for (const me of ['A', 'B', 'X', 'Y', 'Z']) {
  run(stuff, 'A', 'block', null, null, me);
  if (me === 'X') { assert(/你 接起 101 km\/h 強扣/.test(run.opened.title), '自己救的照樣算精華'); continue; }
  assert(/攔網得分/.test(run.opened.title), `${me} 看到的是攔網得分：${run.opened.title}`); assert(Math.abs(run.opened.hit - 1.5) < 0.05, '攔網那一下前 1.5 秒開始播');
}
for (const me of ['X', 'Y', 'B']) { run(rally(26), 'X', 'spike', null, null, me); assert(/扣球得分/.test(run.opened.title), `${me} 看到的是得分：${run.opened.title}`); }
// 連線時畫面晚到：錄影只錄到落地後 0.6 秒，攔下去 0.2 秒就落地 → 還是要對準攔網那一下，不能對到前一下的扣球
{ const y = (t) => (t < 8.7 ? 3 : t < 8.9 ? 3 - (t - 8.7) * 14.4 : 0.105);
  run([[7.0, 'Y', 'set', 7], [8.0, 'X', 'spike', 20], [8.7, 'A', 'block', 10]], 'A', 'block', (t) => [1, 0, Math.max(0.105, y(t)), 0, 0]);
  assert(Math.abs(run.opened.hit - 1.5) < 0.05 && run.opened.frames.length < 75, `對準攔網那一下（片段 ${run.opened.frames.length} 格）`); }
// 球速不夠（65 km/h）＝照播得分
run(rally(18), 'X', 'spike'); assert(/得分/.test(run.opened.title), `65 km/h 不算強扣：${run.opened.title}`);
// 撲救：A 在 3.4 秒撲救姿勢（11）碰到、隊友接著碰 → 算；站著接（姿勢 0）不算（對面打得不快）
const dive = (pose) => (t) => [['A', 0, 0, 0, 0, Math.abs(t - 3.4) < 0.25 ? pose : 0]];
run(rally(12), 'X', 'spike', null, (t) => dive(11)(t).map((q) => ['me', ...q.slice(1)]), 'A'); assert(/你 撲救救起來/.test(run.opened.title), `撲救改播：${run.opened.title}`);
run(rally(12), 'X', 'spike', null, dive(0)); assert(/得分/.test(run.opened.title), `站著接不算：${run.opened.title}`);
// 12-22 落地時間（hlLandT）：地上躺著的球不算；落地那格沒錄到（最低 0.3 m 就彈起來）也要認得
{ const ctx = { HL: { buf: [] } }; vm.createContext(ctx); vm.runInContext(source('hlLandT') + '\nthis.f = hlLandT;', ctx);
  for (let i = 0; i <= 90; i++) { const t = i / 30, y = t < 1 ? 0.3 + 4.9 * (1 - t) ** 2 * 2 : 0.3 + 6 * (t - 1) - 4.9 * (t - 1) ** 2; ctx.HL.buf.push({ t: 100 + t, b: [[1, 0, +y.toFixed(3), 0, 0], [2, 3, 0.105, 3, 0]] }); }
  const land = ctx.f(100); assert(land != null && Math.abs(land - 101) < 0.05, `比賽那顆球 1.0 秒落地（${land && (land - 100).toFixed(2)}）`);
  ctx.HL.buf = ctx.HL.buf.map((f) => ({ ...f, b: [f.b[1]] })); assert.equal(ctx.f(100), null, '只有地上躺著的球＝還沒落地'); }
console.log('PASS 得分精華剪輯：ACE／攔網／攻擊／救起強扣都剪得出來；防守精華（強扣 70 km/h 以上接到位、撲救救起來）');
