// 12-16 開局卡頓：預先準備（vbWarmFx，約 40 個畫法）要在選位／開選單時就做，開機排的那次遇到已開賽要等死球或吹哨前
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src/gym/game', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const vc = src('11-volley-control.js'), m = vc.match(/async function vbWarmMatch\(ids\) \{([\s\S]*?)\n\}/);
ok(m && /if \(!VM\.on && !WARM\.done\)[^\n]*vbWarmFx\(\)/.test(m[1]), 'vbWarmMatch（選位、開選單）會先做 vbWarmFx');
ok(m && m[1].indexOf('vbWarmFx()') < m[1].indexOf('if (!REAL_ON || VM.on) return'), '在 REAL_ON／VM.on 提早離開之前');
const boot = src('15-boot.js'), b = boot.match(/const warmBoot = \(\) => \{([^\n]*)\};/);
ok(b && /VM\.on && VM\.phase !== 'dead' && VM\.phase !== 'over'/.test(b[1]) && /setTimeout\(warmBoot, 400\)/.test(b[1]), '開機那次：比賽中（不是死球、吹哨前）就等一下再做');
// 12-17 修檢查：積分賽頁 0.3 秒就預先準備、其他照舊 2.5 秒（提交 e752dad「積分賽進場就準備畫面」）
ok(/setTimeout\(warmBoot, netRanked\(\) \? 300 : 2500\)/.test(boot) && !/setTimeout\(\(\) => \{ try \{ vbWarmFx\(\);[^\n]*2500\)/.test(boot), '開機 2.5 秒（積分賽 0.3 秒）改走 warmBoot');
const g = fs.readFileSync(path.join(__dirname, '..', 'gym.html'), 'utf8');
ok(g.includes('setTimeout(warmBoot, netRanked() ? 300 : 2500)') && g.includes("if (!VM.on && !WARM.done) { try { vbWarmFx()"), 'gym.html 已重新打包');
process.exit(bad ? 1 : 0);
