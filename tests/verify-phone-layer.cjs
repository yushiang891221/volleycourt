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
  ['局間休息的面板', /#brk\{[^}]*?z-index: ?(\d+)/],
]) { const v = z(re, name); ok(v > stage, `${name}在球場上面（${v}，球場 ${stage}）`); }
// 整片的效果跟球場同一層就好（掛在 body 最後面，同層時後面的畫在上面），這樣不會蓋住 51 層的字
for (const [name, re] of [
  ['水糊鏡頭', /el\.style\.cssText = `[^`]*?z-index: ?(\d+);opacity:1;transition:none;backdrop-filter/], ['小水滴', /box\.id = 'fun-drops'; box\.style\.cssText = '[^']*?z-index: ?(\d+)/],
  ['護盾', /sh\.id = 'fun-shield'; sh\.style\.cssText = '[^']*?z-index: ?(\d+)/], ['磁鐵紅光', /f\.id = 'fun-mag'; f\.style\.cssText = '[^']*?z-index: ?(\d+)/],
  ['被瞄準的警告', /#fun-warn\{[^}]*?z-index: ?(\d+)/], ['命中記號', /#fun-hitm\{[^}]*?z-index: ?(\d+)/],
]) { const v = z(re, name); ok(v >= stage && v <= 50, `${name}看得到、也不蓋住字（${v}）`); }
// 蓋滿畫面的閃光、衝擊線：跟球場同一層就看得到（掛在 body 最後面，同層畫在上面），但要比黃字低，字才不會被蓋住
const word = z(/\.spk-pop\{[^}]*?z-index: ?(\d+)/, '黃字的層數');
for (const [name, re] of [
  ['重扣的周圍變暗', /dk\.style\.cssText = '[^']*?z-index: ?(\d+)/], ['重扣的衝擊線', /el\.height = 360; el\.style\.cssText = '[^']*?z-index: ?(\d+)/],
  ['扣球的邊緣白光', /VB\.flashEl = document\.createElement\('div'\); el\.style\.cssText = '[^']*?z-index: ?(\d+)/], ['揮拳被打到的閃光', /BONK\.el = document\.createElement\('div'\); el\.style\.cssText = '[^']*?z-index: ?(\d+)/],
]) { const v = z(re, name); ok(v >= stage && v < word, `${name}看得到、也不蓋住黃字（${v}，球場 ${stage}、黃字 ${word}）`); }
// 12-26 四周的兩個提示：都放在球場那一塊「裡面」（跟著球場在第 50 層），變暗的在名牌、按鍵下面，找球的光在變暗上面、按鍵下面，兩個都不接手指
const ui = z(/\n\.walk-ui \{[^}]*z-index: ?(\d+)/, '按鍵和比分那一層'), eb = z(/#edge-ball \{[^}]*z-index: ?(\d+)/, '找球的光');
ok(eb > 0 && eb < ui, `找球的光在按鍵下面（${eb}，按鍵 ${ui}）`);
ok(/\$\('stage'\)\.insertBefore\(el, host\.nextSibling\)/.test(gym) && /host\.insertBefore\(el, labelRenderer\.domElement\)/.test(gym), '兩個提示都在球場裡面，變暗的在名牌下面');
ok(/#edge-ball \{[^}]*pointer-events: none/.test(gym) && /#edge-tense \{[^}]*pointer-events: none/.test(gym), '兩個提示都不接手指');
ok(!/ballArrow/.test(gym), '舊的小箭頭拿掉了（不會兩個一起出現）');
if (fails) { console.log(`FAIL ${fails} 項`); process.exit(1); }
console.log('PASS 手機比賽中該看到的字沒有被球場蓋住');
