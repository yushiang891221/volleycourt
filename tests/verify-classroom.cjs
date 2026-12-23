'use strict';
// 12-23 排球小教室：教的要跟比賽一樣。比對站位、輪轉、前排、發球點、防守站位、小測驗答案（不開瀏覽器）
//   真的走完一課看畫面：node tests/verify-classroom-3d.cjs（本機跑，要顯示卡）
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const six = rd('src/gym/game/13-match-6v6.js'), ai = rd('engine/ai.js'), cls = rd('src/gym/game/13-z-classroom.js'), ui = rd('js/classroom.js'), tut = rd('js/tutorial.js');
const val = (s, re) => { const m = s.match(re); assert(m, '找不到 ' + re); return Function('return ' + m[1])(); };
const BASE = val(six, /const V6_BASE = (\[\[.*?\]\]);/), ROLES = val(six, /const V6_ROLES = (\[.*?\]);/), WORK = val(cls, /const CLS_WORK = (\{.*?\});/);
// 輪轉：小教室跟比賽是同一個算法
assert(/VM\.rot\[\w+\] = VM\.rot\[\w+\]\.slice\(1\)\.concat\(VM\.rot\[\w+\]\[0\]\)/.test(six), '比賽的輪轉改了，小教室要一起改');
assert(cls.includes('CLS.rot = CLS.rot.slice(1).concat(CLS.rot[0])'), '小教室的輪轉要跟比賽一樣');
const turn = (r) => r.slice(1).concat(r[0]); let r = [1, 2, 3, 4, 5, 6]; const seen = []; for (let i = 0; i < 6; i++) { seen.push(r.indexOf(4) + 1); r = turn(r); }
assert.deepEqual(seen, [4, 3, 2, 1, 6, 5], '4 號位的人一格一格轉');
// 站位在場上的樣子：1 右後、2 右前、3 前中、4 左前、5 左後、6 後中（往左為正）
assert.deepEqual(BASE.map(([d, L]) => [d < 3 ? '前' : '後', Math.sign(L)]), [['後', -1], ['前', -1], ['前', 0], ['前', 1], ['後', 1], ['後', 0]]);
assert(/clsFront = \(k\) => k >= 1 && k <= 3/.test(cls) && /const FRONT = \[1, 2, 3\], BACK = \[0, 5, 4\]/.test(ui), '前排＝2、3、4 號位');
// 換到拿手的位置＝電腦球員的防守站位
const spot = ai.slice(ai.indexOf('防守：前排照專長站'), ai.indexOf('function vm6RecvForm'));
for (const s of ["r === 'OH' ? 3 : r === 'MB' ? 0 : -3", "r === 'MB' ? 1.2 : 2.0", `r === 'S' ? G.vm6P(team, ${WORK.S})`, `r === 'OH' ? G.vm6P(team, ${WORK.OH[1]})`, `r === 'MB' ? G.vm6P(team, ${WORK.MB[1]})`]) assert(spot.replace(/, /g, ',').includes(s.replace(/, /g, ',')), '電腦的防守站位改了，小教室要一起改：' + s);
assert.deepEqual([WORK.OH[0], WORK.MB[0], WORK.OPP], [[2, 3], [1.2, 0], [2, -3]]);
assert(ai.includes('k === 0 ? G.vm6P(team, 9.8, -2.2)') && cls.includes('CLS_SERVE = [9.8, -2.2]'), '發球站的地方');
assert.equal(ROLES[3], 'OPP'); assert.equal(ROLES[0], 'S');
// 小測驗的答案：轉一格＝號碼少 1，1 號位去 6 號位
assert(ui.includes('a: () => (S.myPos() + 4) % 6 + 1')); assert.deepEqual([1, 2, 3, 4, 5, 6].map((me) => (me + 4) % 6 + 1), [6, 1, 2, 3, 4, 5]);
// 入口：場景在才有卡（新舊檔混到不會點了沒反應）；關掉要收乾淨
assert(tut.includes("root.VBClassStage ? card('classroom'") && tut.includes("s.src = 'js/classroom.js'")); assert(fs.existsSync(path.join(root, 'assets/img/practice/class.webp')), '卡片圖');
assert(!/NET\.send|VM\.\w+ = |balls\.push/.test(cls), '小教室不連線、不動比賽');

// 第二～五課：站位、誰去接、補位真的問電腦球員那份程式，跟課文講的對一次
const c2 = rd('src/gym/game/13-z-classroom2.js'), lv = rd('src/gym/game/12-match-2v2.js');
assert(!/NET\.send|(?<![.\w])VM\.\w+ = |balls\.push/.test(c2), '後面四課也不連線、不動比賽');
(async () => {
  const { createAi } = await import(require('node:url').pathToFileURL(path.join(root, 'engine/ai.js'))), rules = await import(require('node:url').pathToFileURL(path.join(root, 'engine/rules.js')));
  const block = c2.slice(c2.indexOf('let CLS_AI = null;'), c2.indexOf('function clsPaint(')), lvs = lv.slice(lv.search(/const VM_LEVELS = /)); const LV = Function(lvs.slice(0, lvs.search(/\n[\]}];/) + 3) + '; return VM_LEVELS;')();
  const CLS = { rot: ROLES.map((role, i) => ({ role, i })) }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const GAME = { V6_BASE: BASE, clamp, gameRandom: () => 0.5, rkGauss: () => 0, BALL_R: 0.105, NET: { peers: new Map() }, walk: {} };
  const { clsForm, clsDefend, clsWho, clsZone } = Function('CLS', 'AI_GAME', 'createAi', 'VM_LEVELS', 'V6_BASE', block + '; return { clsForm, clsDefend, clsWho, clsZone };')(CLS, GAME, createAi, LV, BASE);
  const role = (k) => CLS.rot[k].role, over = (F) => [[0, 1], [5, 2], [4, 3]].every(([b, f]) => F[b][0] >= F[f][0] - 0.15) && [[1, 2], [2, 3], [0, 5], [5, 4]].every(([a, b]) => F[a][1] <= F[b][1] + 0.15);
  for (let n = 0; n < 6; n++) {
    const R = clsForm('recv'), D = clsForm('defense'), A = clsForm('attack'), S = CLS.rot.findIndex((p) => p.role === 'S');
    if (process.env.SHOW) console.log(n + 1, 'S 在', S + 1, JSON.stringify({ R, D, A, th: [1, 0, -1].map((x) => clsDefend(x * 3)) }, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    assert(over(R), `第 ${n + 1} 輪接發球站位不能越位`); assert(Math.hypot(A[S][0] - 0.9, A[S][1] + 1) < 0.01, '進攻時舉球員到舉球點');
    assert(role(clsWho(R, 6.6, 0.6)) !== 'S', '接發球不是舉球員接');
    for (const x of [1, 0, -1]) { const { walls, out } = clsDefend(x * 3); assert(walls.length === (x ? 2 : 2), `兩個人攔網 ${x}：` + walls.length); for (const [k] of walls) assert(k >= 1 && k <= 3); const [r, m, l] = [0, 4, 5].sort((p, q) => D[p][1] - D[q][1]); assert(out[m][0] >= 7.5 && Math.abs(out[m][1]) < 1, '後中留在後場'); assert(out[l][1] > 2 && out[r][1] < -2 && out[l][0] < 6 && out[r][0] < 6, '兩邊後排往前'); assert.deepEqual([[8.6, 4], [8.6, 0], [8.6, -4], [3, 0.5], [3, -0.5], [5, 4], [5, -4]].map((p) => clsZone(...p)), [m, m, m, l, r, l, r], '後中守後場，兩邊守中間吊球和自己那一塊'); }
    CLS.rot = CLS.rot.slice(1).concat(CLS.rot[0]);
  }
  // 小測驗的落點：答案要是課文說的人（第一輪：左後中間手、後中大砲、右後舉球員）
  { const pts = [...ui.matchAll(/\[(\d\.\d), (-?\d\.\d), '/g)].map((m) => [+m[1], +m[2]]); assert.deepEqual(pts.map((p) => role(clsZone(...p))), ['OH', 'MB', 'S'], '防守範圍小測驗'); }
  // 站反的示範真的是犯規、站對的不是
  const O = (o) => over(BASE.map((q, i) => o[i + 1] || q)), eg = [...ui.matchAll(/(?:ok|fb|lr): \[(\{.*?\}), \[/g)].map((m) => Function('return ' + m[1])()); assert.deepEqual(eg.map(O), [true, false, false], '站位示範');
  // 規則：壓線、攔網不算一下、連碰、四下、後排、贏幾分
  const land = (d, L) => rules.judgeLanding(d, L, 1, 0, 0.105).inside; assert(land(-6.0, -4.56) && !land(-6.6, -5.1), '壓線界內、線外出界');
  const M = () => ({ phase: 'rally', six: true, touch: { team: 0, n: 1, last: 'a' }, to: 15, bestOf: 1, sets: [0, 0], sc: [0, 0], srvTeam: 0 }), T = (m, o) => rules.judgeTouch(m, { team: 0, id: 'b', kind: 'bump', ...o });
  assert.equal(T(M(), { id: 'a' }).fault, 'double'); { const m = M(); assert(!T(m, {}).fault && !T(m, { id: 'c' }).fault); assert.equal(T(m, { id: 'd' }).fault, 'four'); }
  { const m = M(); m.touch = { team: 1, n: 3, last: 'z' }; assert(T(m, { kind: 'block' }).block); assert(!T(m, { id: 'b' }).fault, '攔網的人可以再碰'); assert.equal(m.touch.n, 1); }
  assert.equal(T(M(), { kind: 'block', back: true }).fault, 'backBlock'); const hit = (x) => T(M(), { kind: 'spike', back: true, aboveNet: true, jumpX: x, exactJump: true }).fault; assert.equal(hit(1.7), 'backAttack'); assert.equal(hit(3.1), undefined);
  const won = (a, b) => { const m = M(); m.sc = [a - 1, b]; return !!rules.scorePoint(m, 0).setWon; }; for (const m of ui.matchAll(/(?<=\w: )\[(\d+), (\d+), (true|false), '/g)) assert.equal(won(+m[1], +m[2]), m[3] === 'true', `${m[1]}：${m[2]}`);
  console.log('小教室五課的規則都對得上：站位、輪轉、越位、誰去接、補位、界內、犯規、贏幾分');
})().catch((e) => { console.error(e); process.exit(1); });
