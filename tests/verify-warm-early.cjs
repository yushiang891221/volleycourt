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
// 12-31 iPhone 開打後停 0.3～4 秒：連回比賽時載入畫面還蓋著就先備；畫面被手機收回又還來要重新備一次
ok(/const warmBoot = \(\) => \{ if \(!covered\(\) && VM\.on/.test(boot), '載入畫面還蓋著：已經開賽也先備，不等死球');
{ const r = src('02-render-setup.js'), i = r.indexOf("glNote('自己回來')"), line = r.slice(i).split('\n').find((x) => x.includes('WARM.done = false')), go = (on, done) => { let n = 0; const W = { done, me: { av: { real: { fpWarm: 1 } } } }, VM = { on }; new Function('VM', 'WARM', 'TP', 'setTimeout', 'vbWarmFx', line)(VM, W, {}, (f) => f(), () => n++); return [n, W.me.av.real.fpWarm]; };
  ok(i > 0 && go(false, true).join() === '1,0' && go(true, true).join() === '0,1' && go(false, false).join() === '0,1', '畫面被收回又還來：還沒開打就重新備一次，比賽中不動'); }
ok(g.includes('setTimeout(warmBoot, netRanked() ? 300 : 2500)') && g.includes("if (!VM.on && !WARM.done) { try { vbWarmFx()"), 'gym.html 已重新打包');
// 12-27 使用者「一進遊戲都會看到透明人 腳印有 但是沒有人 是不是加載太慢了」：跟電腦打、體驗場要等人都做好才收載入畫面；人還藏著時影子、倒影、腳印、落地灰塵都不能先出來
const last = src('16-venues-and-small-team-ai.js'), gate = last.indexOf('await vbWarmGate(soloSeats()'), open = last.indexOf("entryProgress(100, '準備完成')");
ok(gate > 0 && gate < open && /!guestIn && \(TRIAL \|\| VS_AI\)\) await vbWarmGate/.test(last), '跟電腦打、體驗場：人做好了才收載入畫面');
ok(/performance\.now\(\) - t0 > ms\) return/.test(vc) && /TP\.av\.real\.root\.visible\) \/\* 自己也要看得到/.test(vc), '等人有時間上限、自己也算');
const seats = new Function('VS_AI', 'V6_ROLES', 'VM_OPT', src('13-z-vs-ai.js').match(/function soloSeats\(\) \{[\s\S]*?\n\}/)[0] + '; return soloSeats();');
ok(JSON.stringify(seats(null, [], {})) === '[["aiT",0],["ai1",1],["ai2",1]]' && /VM\.team = \[\[vmMe\(\), mateId \|\| 'aiT'\], \[opps\[0\] \|\| 'ai1', opps\[1\] \|\| 'ai2'\]\]/.test(src('12-match-2v2.js')), '先做的人跟真的上場的是同一批');
ok(seats({ size: '6v6' }, ['a', 'b', 'c', 'd', 'e', 'f'], { role: 'c' }).length === 11, '6 對 6：11 個電腦');
ok(/function footShAdd\(av\) \{[\s\S]*?if \(!av\.real\.root\.visible\) return;[\s\S]*?arenaReflAdd/.test(src('07-z-foot-shadow.js')), '人還沒顯示：影子和倒影不畫');
ok(/const B = av\.real && av\.real\.root\.visible && av\.real\.B/.test(src('07-z-move-fx.js')) && /av\.realSoon && !av\.real\?\.root\.visible/.test(src('07-z-fun-mode.js')), '人還沒顯示：落地灰塵、關燈腳印不出來');
// 12-29 開打後 0.5 秒停 0.2～0.3 秒：開賽前人放在地板下 50 公尺先畫一次，描邊卻因為太遠被省掉、沒真的畫到
{ const f = fs.readFileSync(path.join(__dirname, '..', 'js/avatar-real.js'), 'utf8').match(/export (function olCull\([\s\S]*?\n\})/)[1];
  const at = (y, z) => { const m = { parent: { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, y, z, 1] } }, userData: { of: { visible: true } } }; new Function('OL_ALL', 'OL_P', 'OL_CULL', 'olN', f + ';olCull({ fov: 60, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.6, 0, 1] } }, 1080);')(new Set([m]), { set(...a) { this.a = a; }, length() { return Math.hypot(...this.a); } }, 100, 0); return m.visible; };
  ok(at(-50, 0) === true && at(0, 2) === true && at(0, 40) === false, '描邊：開賽前在地板下也真的畫到；場上太遠照樣省掉'); }
ok(g.includes('renderer.initTexture(vbHaloRingTex())'), '第一次碰球要用的光圈小圖，開賽前就先畫好、送好');
// 12-28 比賽中補拍隊友頭像會停 1 秒 → 比賽中先在背景編譯、貼圖分開送，好了才畫；大廳（排行榜一次很多張）照舊直接畫
const cpj = fs.readFileSync(path.join(__dirname, '..', 'js/character-panel.js'), 'utf8'), wd = fs.readFileSync(path.join(__dirname, '..', 'js/gl-safe.js'), 'utf8').match(/async function warmDraw\([\s\S]*?\n\}/);
ok(/soft: \(\) => VM\.on/.test(src('07-z-team-map.js')) && g.includes('soft: () => VM.on') && /if \(opt\.soft\?\.\(\)\) await warmDraw\(previewR, scene, camera\);\r?\n\s*const jt = performance\.now\(\); previewR\.render/.test(cpj), '比賽中拍頭像：先在背景準備好才畫');
ok(/previewR\.render\(scene, camera\);[^\n]* if \(opt\.soft\?\.\(\)\) await drawn\(previewR\); img\.src = previewR\.domElement\.toDataURL\(\)/.test(cpj), '比賽中拍頭像：等顯示卡畫好才取圖');
(async () => {
  const run = async (r) => { const t = Date.now(); await new Function('return ' + wd[0])()(r, { traverseVisible: (f) => f({ material: { map: { isTexture: true, image: {} } } }) }, {}); return Date.now() - t; };
  let n = 0, up = 0, got = 0; await run({ compile() {}, initTexture() { up++; }, info: { programs: [{ isReady: () => ++n > 3, getUniforms() { got = n; }, getAttributes() {} }] } });
  ok(up === 1 && got > 3, '頭像：貼圖先送、編譯好了才往下');
  ok(await run({ compile() { throw new Error('x'); }, info: { programs: [] } }) < 1000, '頭像：準備失敗就照以前直接畫');
  const ms = await run({ compile() {}, initTexture() {}, info: { programs: [{ isReady: () => null }] } }); ok(ms >= 3900 && ms < 6000, '頭像：畫面被收回也不會一直等（' + ms + ' 毫秒）');
  process.exit(bad ? 1 : 0);
})();
