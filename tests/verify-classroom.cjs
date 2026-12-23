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
const next = ui.match(/a: (me => \(me \+ 4\) % 6 \+ 1)/); assert(next); const f = Function('return ' + next[1])(); assert.deepEqual([1, 2, 3, 4, 5, 6].map(f), [6, 1, 2, 3, 4, 5]);
// 入口：場景在才有卡（新舊檔混到不會點了沒反應）；關掉要收乾淨
assert(tut.includes("root.VBClassStage ? card('classroom'") && tut.includes("s.src = 'js/classroom.js'")); assert(fs.existsSync(path.join(root, 'assets/img/practice/class.webp')), '卡片圖');
assert(!/NET\.send|VM\.\w+ = |balls\.push/.test(cls), '小教室不連線、不動比賽');
console.log('小教室規則對得上：站位、輪轉、前排、發球點、防守站位、小測驗');
