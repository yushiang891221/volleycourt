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
const consts = gym.match(/const HL_PRE = [^;]+;/)[0] + '\n' + gym.match(/const HL_SND = [^\n]+/)[0] + '\n' + gym.match(/const HL_KIND = [^\n]+/)[0] + '\n' + gym.match(/const HL_DIG_KMH = [^;]+;/)[0] + '\n' + gym.match(/const HL_TOP = [^;]+;/)[0] + '\n' + gym.match(/const HL_WAIT_MAX = [^;]+;/)[0];

// 一段 9.5 秒的比賽：每 1/30 秒一格；touches＝[秒, 代號, 種類, 球速]；A、B 是 0 隊，X、Y 是 1 隊
function run(touches, by, kind, ballAt = null, pplAt = null, me = by) {
  let opened = null;
  const team = { A: 0, B: 0, X: 1, Y: 1 };
  const ctx = {
    console, Math, Set, Map, Array, Number, Object, JSON,
    HL: { buf: [], old: [], oldP: [], oldAt: 0, el: 0.9, snd: [], touch: [], mine: [], matchNo: 0 }, RP: { on: false }, VM: { on: true, c: null },
    vmTeamOf: id => team[id] ?? -1, vmMe: () => me, vmName: id => id,
    recAnalyze: () => ({ hits: [] }), hlAddToss: () => {}, hlFree: () => {},
    hlWipe: fn => fn(), hlOpen: clips => { opened = clips[clips.length - 1]; run.clips = clips; return true; },
  };
  for (let t = 0; t <= 9.5; t += 1 / 30) ctx.HL.buf.push({ t: 100 + t, b: ballAt ? [ballAt(t)] : [], p: pplAt ? pplAt(t) : [] });
  for (const [t, id, k, spd] of touches) { ctx.HL.touch.push({ t: 100 + t, id, k, team: team[id], spd }); ctx.HL.snd.push({ t: 100 + t, k }); }
  vm.createContext(ctx);
  vm.runInContext(consts + '\n' + source('hlCut') + '\n' + source('hlTossStart') + '\n' + ['hlPlays', 'hlTop', 'hlRally', 'hlOldTick'].map(source).join('\n') + '\n' + source('hlLandT') + '\nthis.hlCut = hlCut;', ctx);
  assert.equal(ctx.hlCut(by, kind), true, '要開始播重播');
  assert(opened, '比賽中有播重播');
  run.opened = opened; run.mine = ctx.HL.mine;
  if (me !== by) return null;   // 得分的不是自己：只看比賽中播哪一段
  const full = ctx.HL.mine[0]; assert(full, '自己的得分有存進賽後下載');
  // 12-16（ad7ae5b）使用者「扣球得分球還沒落地就切掉」→ 比賽中自動播：得分那一下前 HL_LEAD 秒起，一律播到這一球最後（落地後 HL_POST 秒）
  const pv0 = full.hit - opened.hit, fullEnd = full.frames[full.frames.length - 1].t;
  assert(Math.abs(opened.frames[opened.frames.length - 1].t + pv0 - fullEnd) < 1e-6, '比賽中播到這一球最後');
  if (kind !== 'serve' && run.clips.length === 1) assert(opened.hit >= Math.min(2.2, full.hit) - 1e-6, `只有一段：從得分那一下前 2.2 秒開始（${opened.hit}）`);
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
// 12-23 使用者「選該球前三好的操作播出來最多三段也可能只有一段」：得分那一下一定在、放最後；前面照時間接好操作；全部加慢動作不超過 6.8 秒
const titles = () => run.clips.map((c) => c.title), total = () => run.clips.reduce((n, c) => n + c.frames[c.frames.length - 1].t + (c.early ? 0.35 : 0.7), 0);
run(rally(26), 'X', 'spike', null, null, 'A');
assert.equal(titles().join('／'), '你 接起 94 km/h 強扣／X 扣球得分', '救起來但輸了：兩段都播');
assert(Math.abs(run.clips[0].hit - 0.75) < 0.05 && run.clips[0].early && run.clips[0].frames.at(-1).t < 1.4, '前面的操作剪短'); assert(!run.clips[1].early);
// 使用者「我攔網得分，他卻只放對方接起一顆好球」：誰在看，最後一段都是攔網得分
const stuff = [[2.0, 'B', 'set', 7], [3.0, 'A', 'spike', 28], [3.4, 'X', 'bump', 9], [4.5, 'Y', 'set', 7], [5.5, 'X', 'spike', 20], [5.7, 'A', 'block', 10]].map(([t, ...q]) => [t + 2.3, ...q]);
for (const me of ['A', 'B', 'X', 'Y', 'Z']) {
  run(stuff, 'A', 'block', null, null, me);
  assert(/攔網得分/.test(run.opened.title), `${me} 看到最後是攔網得分：${run.opened.title}`); assert.equal(run.clips.length, 2); assert(run.clips[0].early);
}
// 一球裡很多好操作：最多三段、照時間順序、不超過上限；重扣和接起它是同一波，只算一段
const wild = [[0.5, 'B', 'set', 7], [1.0, 'A', 'spike', 26], [1.4, 'X', 'bump', 9], [2.2, 'Y', 'set', 7], [2.9, 'X', 'spike', 30], [3.3, 'B', 'bump', 9], [4.1, 'A', 'set', 7], [4.8, 'B', 'spike', 27], [5.2, 'Y', 'bump', 9], [6.0, 'X', 'set', 7], [6.8, 'Y', 'spike', 24], [7.2, 'A', 'bump', 9], [7.7, 'B', 'set', 7], [8.4, 'A', 'spike', 25]];
run(wild, 'A', 'spike', null, null, 'Z');
assert.equal(run.clips.length, 3, titles().join('／')); assert(/108/.test(titles()[0]) && /97/.test(titles()[1]) && /得分/.test(titles()[2]), titles().join('／')); assert(total() <= 6.85, `總長 ${total().toFixed(2)}`);
// 普通來回：只有得分那一段
run(rally(18), 'X', 'spike'); assert.equal(run.clips.length, 1, `普通接球舉球不算：${titles().join('／')}`);
run([[6.0, 'A', 'serve', 20]], 'A', 'serve'); assert.equal(run.clips.length, 1);
// 上一球的好操作不能混進來（中間有發球）
run([...rally(26).slice(0, 5), [7.0, 'X', 'serve', 15], [7.8, 'A', 'bump', 8], [8.2, 'B', 'set', 7], [8.6, 'A', 'spike', 20]], 'A', 'spike'); assert.equal(run.clips.length, 1, `上一球的不算：${titles().join('／')}`);
// 攔到重扣、球繼續打；被救起來的重扣
run([[2.0, 'Y', 'set', 7], [3.0, 'X', 'spike', 26], [3.2, 'A', 'block', 8], [3.9, 'B', 'bump', 7], [4.6, 'A', 'set', 7], [6.5, 'B', 'spike', 15]], 'B', 'spike'); assert.equal(titles()[0], 'A 攔到 94 km/h 重扣');
run([[2.0, 'Y', 'set', 7], [3.0, 'X', 'spike', 26], [3.4, 'A', 'bump', 9], [4.4, 'X', 'bump', 7], [6.5, 'Y', 'spike', 15]], 'Y', 'spike'); assert.equal(titles()[0], 'X 扣球 94 km/h');
// 長來回：20 秒前的好操作，錄影只有 10 秒也留得住
{ let clips = null; const team = { A: 0, B: 0, X: 1, Y: 1 }, ctx = { console, Math, Set, Map, HL: { buf: [], old: [], oldP: [], oldAt: 0, el: 0.9, snd: [], touch: [], mine: [], matchNo: 0 }, RP: { on: false }, VM: { on: true, c: null, phase: 'rally' },
    vmTeamOf: (id) => team[id] ?? -1, vmMe: () => 'Z', vmName: (id) => id, recAnalyze: () => ({ hits: [] }), hlAddToss: () => {}, hlFree: () => {}, hlWipe: (fn) => fn(), hlOpen: (c) => { clips = c; return true; } };
  vm.createContext(ctx); vm.runInContext(consts + '\n' + ['hlCut', 'hlTossStart', 'hlPlays', 'hlTop', 'hlRally', 'hlOldTick', 'hlLandT'].map(source).join('\n') + '\nthis.hlCut = hlCut; this.old = hlOldTick;', ctx);
  const ev = [[100, 'A', 'serve', 15], ...rally(26).slice(0, 5).map(([t, ...q]) => [100 + t, ...q])]; for (let t = 107; t < 119; t += 1.5) ev.push([t, ['A', 'X'][Math.round((t - 107) / 1.5) % 2], 'bump', 8]); ev.push([119.8, 'A', 'set', 7], [120.6, 'B', 'spike', 22]);
  let max = 0;
  for (let t = 100; t <= 122; t += 1 / 30) { while (ev.length && ev[0][0] <= t) { const [a, id, k, spd] = ev.shift(); ctx.HL.touch.push({ t: a, id, k, team: team[id], spd }); ctx.HL.snd.push({ t: a, k }); }
    ctx.HL.buf.push({ t, b: [], p: [] }); ctx.old(t); while (ctx.HL.buf[0].t < t - 10) { const f = ctx.HL.buf.shift(); if (ctx.HL.oldP.some((e) => f.t > e.t - 1 && f.t < e.t + 0.8)) ctx.HL.old.push(f); } max = Math.max(max, ctx.HL.old.length); }
  assert(ctx.hlCut('B', 'spike')); assert.equal(clips.length, 2, clips.map((c) => c.title).join('／')); assert.equal(clips[0].title, 'A 接起 94 km/h 強扣'); assert(clips[0].frames.length > 38 && Math.abs(clips[0].hit - 0.75) < 0.05, `17 秒前那一段錄得完整（${clips[0].frames.length} 格）`); assert(max <= 120, `多留的畫格很少（${max}）`);
  ctx.VM.phase = 'serve'; ctx.old(130); assert.equal(ctx.HL.old.length + ctx.HL.oldP.length, 0, '下一球發球就清掉'); }
// 連線時畫面晚到：錄影只錄到落地後 0.6 秒，攔下去 0.2 秒就落地 → 還是要對準攔網那一下，不能對到前一下的扣球
{ const y = (t) => (t < 8.7 ? 3 : t < 8.9 ? 3 - (t - 8.7) * 14.4 : 0.105);
  run([[7.0, 'Y', 'set', 7], [8.0, 'X', 'spike', 20], [8.7, 'A', 'block', 10]], 'A', 'block', (t) => [1, 0, Math.max(0.105, y(t)), 0, 0]);
  assert(Math.abs(run.opened.hit - 2.2) < 0.05 && run.opened.frames.length < 96, `對準攔網那一下（片段 ${run.opened.frames.length} 格）`); }
// 撲救：A 在 3.4 秒撲救姿勢（11）碰到、隊友接著碰 → 算；站著接（姿勢 0）不算（對面打得不快）
const dive = (pose) => (t) => [['A', 0, 0, 0, 0, Math.abs(t - 3.4) < 0.25 ? pose : 0]];
run(rally(12), 'X', 'spike', null, (t) => dive(11)(t).map((q) => ['me', ...q.slice(1)]), 'A'); assert.equal(titles()[0], '你 撲救救起來');
run(rally(12), 'X', 'spike', null, dive(0)); assert.equal(run.clips.length, 1, '站著接不算');
// 12-22 落地時間（hlLandT）：地上躺著的球不算；落地那格沒錄到（最低 0.3 m 就彈起來）也要認得
{ const ctx = { HL: { buf: [] } }; vm.createContext(ctx); vm.runInContext(source('hlLandT') + '\nthis.f = hlLandT;', ctx);
  for (let i = 0; i <= 90; i++) { const t = i / 30, y = t < 1 ? 0.3 + 4.9 * (1 - t) ** 2 * 2 : 0.3 + 6 * (t - 1) - 4.9 * (t - 1) ** 2; ctx.HL.buf.push({ t: 100 + t, b: [[1, 0, +y.toFixed(3), 0, 0], [2, 3, 0.105, 3, 0]] }); }
  const land = ctx.f(100); assert(land != null && Math.abs(land - 101) < 0.05, `比賽那顆球 1.0 秒落地（${land && (land - 100).toFixed(2)}）`);
  ctx.HL.buf = ctx.HL.buf.map((f) => ({ ...f, b: [f.b[1]] })); assert.equal(ctx.f(100), null, '只有地上躺著的球＝還沒落地'); }
// 12-26 使用者「精華都還沒播完就被切掉」：真的跑 hlOnPoint（假時鐘）→ 剪出來的最後一段，球落地後至少還有 1.1 秒；畫面晚到、低低救起來的球都一樣；放不下就少播前面
{ const go = (landAt, dig, name) => { let T = 0, clips = null; const Q = [], base = 100000, team = { A: 0, B: 0, X: 1 }, ctx = { console, Math, Set, Map, performance: { now: () => base + T }, setTimeout: (f, ms) => Q.push({ at: T + ms, f }), clearTimeout() {}, walk: { on: true }, lifeOnPoint() {}, hlSkipDraw() {}, hlHold() {}, hlFree() {}, hlAbort() { throw new Error('剪壞'); },
      HL: { buf: [], old: [], oldP: [], snd: [], touch: [], mine: [], el: 0 }, RP: { on: false }, VM: { on: true, c: null }, vmTeamOf: (id) => team[id] ?? -1, vmMe: () => 'Z', vmName: (id) => id, recAnalyze: () => ({ hits: [] }), hlAddToss() {}, hlWipe: (f) => f(), hlOpen: (c) => { clips = c; return true; } };
    vm.createContext(ctx); vm.runInContext(consts + '\n' + ['hlOnPoint', 'hlCut', 'hlTossStart', 'hlPlays', 'hlTop', 'hlRally', 'hlLandT'].map(source).join('\n') + '\nthis.go = hlOnPoint;', ctx);
    const hit = landAt - 0.6, y = (t) => (dig && t < hit ? 0.25 + 4 * Math.abs(t + 1) : t < landAt ? 0.105 + 5 * (landAt - t) : 0.105 + Math.max(0, 1.5 * (t - landAt) - 4.9 * (t - landAt) ** 2));
    for (const [t, id, k] of [[hit - 2, 'B', 'set'], ...(dig ? [[-1, 'B', 'bump']] : []), [hit, 'A', 'spike']]) { ctx.HL.touch.push({ t: 100 + t, id, k, team: team[id], spd: 20 }); ctx.HL.snd.push({ t: 100 + t, k }); }
    let n = 0; const feed = () => { for (; -9.5 + n / 30 <= T / 1000; n++) ctx.HL.buf.push({ t: 100 - 9.5 + n / 30, b: [[1, 0, y(-9.5 + n / 30), 0, 0]], p: [] }); };
    feed(); ctx.go(0, '', 'A', 'spike'); for (; T < 6000 && !clips; T += 16) { feed(); for (let i = 0; i < Q.length;) if (Q[i].at <= T) Q.splice(i, 1)[0].f(); else i++; }
    assert(clips, name + '：有播'); const z = clips[clips.length - 1], end = z.frames.at(-1).t - z.hit + hit, land = landAt, sum = clips.reduce((q, c) => q + c.frames.at(-1).t + (c.early ? 0.35 : 0.7), 0);
    assert(z.kind === 'spike' && ctx.HL.land != null && Math.abs(ctx.HL.land - 100 - landAt) < 0.05 && end - land < 1.4, `${name}：對準得分那一下`);
    assert(end - land >= 1.1, `${name}：落地後還有 ${(end - land).toFixed(2)} 秒`); assert(T / 1000 <= Math.max(0.9, landAt + 1.15) + 0.2, `${name}：落地後就剪，不多等（${T}）`); assert(T / 1000 + 0.8 + sum < 10.5, `${name}：伺服器擺發球位置前播完（${(T / 1000 + 0.8 + sum).toFixed(2)}）`); };
  go(-0.35, false, '一般'); go(0.1, false, '畫面晚到'); go(1.2, false, '飛很久才落地'); go(2.2, false, '高高飛出去'); go(2.7, false, '連線慢又飛很久'); go(0.1, true, '前面貼地救過'); go(-1.7, false, '得分訊息晚到'); }
// 12-26 跳過：走路、跳這些鍵不算；彩帶還蓋著時按到不算（以前收不掉卻已經跟伺服器說跳過，下一球提早來、精華被切掉）
{ const o = { sent: 0, left: 0 }, f = (tr, at) => new Function('RP', 'HL', 'performance', 'hlSkipMine', 'hlLeave', 'hlEnd', source('hlSkip') + '; return hlSkip(false);')({ hl: { at: 0 } }, { tr }, { now: () => at }, () => o.sent++, () => o.left++, () => {});
  f({ enter: true, go: false }, 900); f({ enter: true, go: true }, 1000); f(null, 200); assert.deepEqual(o, { sent: 0, left: 0 }, '還沒開始播就按到：不算跳過'); f(null, 2000); assert.deepEqual(o, { sent: 1, left: 1 }, '播的時候按：跳過');
  const line = gym.match(/if \(RP\.hl && !e\.repeat\) \{ ([^\n]+?return; )\}   \/\* 12-16/)[1], press = (key, k = key.toLowerCase()) => { let n = 0; new Function('RP', 'HL', 'performance', 'hlSkip', 'e', 'k', line)({ hl: { at: 0 } }, {}, { now: () => 5000 }, () => n++, { key, preventDefault() {} }, k); return n; };
  for (const k of ['w', 'a', 's', 'd', ' ', 'Shift', 'Control', 'v', 'ArrowUp']) assert.equal(press(k), 0, `按 ${k} 不算跳過`); for (const k of ['t', 'Enter', 'Escape']) assert.equal(press(k), 1, `按 ${k} 跳過`); }
// 12-23 每段選視角：第一人稱抬頭有上限（不會整片天花板）、球一定在畫面裡；看落地的鏡頭要等打完才切；下載的精華照舊倒帶
assert(/RP\.t < Math\.max\(bo\.t - 0\.55, s\.hit != null \? s\.hit \+ 0\.15 : 0\)/.test(gym), '重扣很快落地時不能在擊球前切走');
assert(/if \(s && !s\.pick && s\.plan && s\.hit != null && !s\.povDone/.test(gym), '比賽中一段一個視角、下載的照舊倒帶第一人稱');
import('file:///' + path.join(__dirname, '../js/vendor/three-0.160.0/build/three.module.js').replace(/\\/g, '/')).then((THREE) => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), look = new Function('THREE', source('hlPovLook') + '; return hlPovLook;')(THREE), eye = V(0, 2.4, 0), ahead = V(0, 0.6, -7);
  for (const [ball, name] of [[V(0.3, 3.1, -0.4), '手邊的球'], [V(0, 6, -0.5), '正上方的高球'], [V(1, 2.2, -5), '對面來的球']]) {
    const d = look(eye, ball, ahead).sub(eye).normalize(); assert(Math.asin(d.y) < 0.43, `${name}：抬頭不超過 24 度`);
    if (name !== '正上方的高球') assert(d.angleTo(ball.clone().sub(eye)) < 0.68, `${name}在畫面裡`);
  }
  const pick = (kind, sc, cam, real = true) => new Function('hlPovSc', source('hlPickView') + '; return hlPickView;')(() => sc)({ kind, plan: { sc: cam } }, { real: real && { B: {} } });
  // 12-26 使用者「第一人稱發球的時候就看到破圖了」：實拍後只留攔網、接球；撲著接起來的也算撲救。鏡頭要在這一格手腳擺好之後才放（以前早一步，會拍到自己的脖子和背）
  const okOf = (kind, pose) => new Function('rpFrameAt', gym.match(/const HL_POV = \{[^}]*\};/)[0] + source('hlPovOk') + '; return hlPovOk;')(() => [{ p: [['a', 0, 0, 0, 0, pose]] }])({ kind, by: 'a', hit: 1 });
  for (const k of ['serve', 'spike', 'hit', 'tip', 'dive', 'set']) assert.equal(okOf(k, 0), false, k + ' 一律第三人稱');
  assert.equal(okOf('block', 9), true); assert.equal(okOf('dig', 19), true); assert.equal(okOf('dig', 11), false, '撲著接起來的用第三人稱');
  assert(/if \(av === TP\.av\) fpbAfter\(av\);[^\n]*\s+else if \(RP\.on\) hlPovAfter\(av\);/.test(gym), '精華第一人稱：手腳擺好才放鏡頭');
  assert.equal(pick('spike', 3, 2), 'pov'); assert.equal(pick('spike', 2, 3), 'cam'); assert.equal(pick('spike', 9, 1, false), 'cam', '沒有骨頭的公仔一律第三人稱');
  console.log('PASS 得分精華剪輯：ACE／攔網／攻擊／救起強扣都剪得出來；好操作最多三段、照時間、得分放最後、總長 6.8 秒內；長來回前面的也留得住');
}).catch((e) => { console.error(e); process.exit(1); });
