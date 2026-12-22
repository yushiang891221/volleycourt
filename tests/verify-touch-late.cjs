'use strict';
// 12-22 手機按鍵「晚到」紀錄：把 17-touch.js 的 TB_STAT／tbAdd／TB_SA／tbLate／vbTouchStat 原樣抽出來，在 Node 裡用假的事件跑，
//   查：晚到才記 late、哪顆鍵、貼下緣／右緣分母和分子、超過 0.5 秒、遊戲閒／忙、另一指按著、時間比現在還晚、主畫面打開、整份夠小（回報上限 3000 字）
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/17-touch.js'), 'utf8');
const a = src.indexOf('let TB_STAT'), b = src.indexOf('\n', src.indexOf('globalThis.vbTouchStat'));
if (a < 0 || b < 0) { console.log('FAIL 找不到 TB_STAT／vbTouchStat'); process.exit(1); }
const code = src.slice(a, b);
if (!/function tbLate\(e, k, multi\)/.test(code)) { console.log('FAIL tbLate 沒有 (e, k, multi)'); process.exit(1); }
if (!/tbLate\(e, k, jid != null \|\| TOUCH\.press != null\)/.test(src)) { console.log('FAIL 按鍵沒把鍵名、另一指傳給 tbLate'); process.exit(1); }

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok', m); };
function run(standalone, steps) {
  const S = { now: 10000, frame: 9990 };
  const ctx = {
    performance: { now: () => S.now }, innerWidth: 900, innerHeight: 400,
    navigator: { standalone }, matchMedia: () => ({ matches: false }),
    document: { timeline: { get currentTime() { return S.frame; } } }, globalThis: null,
  };
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(code + '\nglobalThis.tbLate = tbLate;', ctx);
  for (const s of steps) { S.now = s.now; S.frame = s.frame; ctx.tbLate({ timeStamp: s.ts, clientX: s.x, clientY: s.y }, s.k, s.multi); }
  return ctx.vbTouchStat();
}
// 1. 準時（0.05 秒）、中間位置：什麼都不記 → 回傳 null
ok(run(false, [{ now: 10000, frame: 9995, ts: 9950, x: 400, y: 200, k: 'spike' }]) === null, '準時、不貼邊：不記');
// 2. 貼下緣、晚 0.8 秒、遊戲剛畫完、另一指按著搖桿
const t2 = run(false, [{ now: 10000, frame: 9990, ts: 9200, x: 800, y: 380, k: 'spike', multi: true }]);
ok(t2 && t2.late === 1 && t2.lateMax === 800, '晚 0.8 秒記 late、lateMax 800');
ok(t2 && t2.l_spike === 1 && t2.pB === 1 && t2.lB === 1 && !t2.pR, '記哪顆鍵、貼下緣分母分子');
ok(t2 && t2.l500 === 1 && t2.lIdle === 1 && !t2.lBusy && t2.lMulti === 1, '超過 0.5 秒、遊戲沒在忙、另一指按著');
// 3. 貼右緣、晚 0.3 秒、遊戲上一格是 0.2 秒前（在忙）
const t3 = run(false, [{ now: 10000, frame: 9800, ts: 9700, x: 870, y: 200, k: 'block' }]);
ok(t3 && t3.pR === 1 && t3.lR === 1 && t3.lBusy === 1 && !t3.l500 && !t3.lMulti && t3.l_block === 1, '貼右緣、遊戲在忙、0.3 秒不算超過 0.5');
// 4. 事件時間比現在還晚 → neg；不算 late
const t4 = run(false, [{ now: 10000, frame: 9990, ts: 10100, x: 400, y: 200, k: 'set' }]);
ok(t4 && t4.neg === 1 && !t4.late, '時間比現在還晚記 neg、不算晚到');
// 5. 沒有時間（滑到別顆換鍵用的假事件）：不記晚到；從主畫面打開記 sa
const t5 = run(true, [{ now: 10000, frame: 9990, ts: undefined, x: 400, y: 200, k: 'bump' }]);
ok(t5 && t5.sa === 1 && !t5.late && !t5.neg, '假事件不記晚到、主畫面打開記 sa');
// 6. 一場按 300 下、一半晚到、各鍵都有：整份還是很小
const many = []; for (let i = 0; i < 300; i++) many.push({ now: 10000 + i, frame: 9995 + i, ts: i % 2 ? 9000 + i : 9990 + i, x: i % 3 ? 880 : 300, y: i % 5 ? 390 : 100, k: ['spike', 'set', 'bump', 'block', 'jump', 'pass'][i % 6], multi: i % 4 === 0 });
const t6 = run(true, many);
ok(t6 && JSON.stringify(t6).length < 400, '一場 300 下的紀錄只有 ' + JSON.stringify(t6).length + ' 字（回報上限 3000）');
console.log(fails ? 'FAIL ' + fails : 'PASS verify-touch-late');
process.exit(fails ? 1 : 0);
