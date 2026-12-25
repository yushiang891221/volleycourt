'use strict';
// 12-25 使用者「手機做動作出來之後還是沒有跳黃字（發球、舉、接、扣、攔）」：
//   手機的球場畫面（html.phone-walk #app .stage）疊在第 50 層，直接掛在 body 上的字只要層數比它低，就整個被蓋住、手機看不到（電腦版沒有這個分層，所以電腦看得到）。
//   12-22「碰球第幾下」就是同一個毛病。這裡把比賽中一定要看得到的都對一次；1 秒內跑完
const fs = require('node:fs'), path = require('node:path'), gym = fs.readFileSync(path.join(__dirname, '..', process.env.GYM || 'gym.html'), 'utf8');
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok' : 'FAIL', m); };
const z = (re, name) => { const m = gym.match(re); if (!m) { ok(false, `找不到${name}`); return -1; } return +m[1]; };
const stage = z(/html\.phone-walk #app \.stage \{[^}]*z-index: ?(\d+)/, '手機球場畫面的層數');
for (const [name, re] of [
  ['做完動作跳的黃字', /\.spk-pop\{[^}]*?z-index: ?(\d+)/], ['碰球第幾下', /\.vm-tn \{[^}]*?z-index: ?(\d+)/],
  ['局間休息的面板', /#brk\{[^}]*?z-index: ?(\d+)/], ['球跑出畫面的箭頭', /ballArrowEl\.style\.cssText = '[^']*?z-index: ?(\d+)/],
]) { const v = z(re, name); ok(v > stage, `${name}在球場上面（${v}，球場 ${stage}）`); }
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); }
console.log('PASS 手機比賽中該看到的字沒有被球場蓋住');
