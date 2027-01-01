// 12-16 iPhone 載入失敗：載入中被收回 WebGL（顯示記憶體不足）時，three.js 畫圖丟的錯不能判成「球館載入失敗」；被收回過的分頁之後用 1 倍解析度
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const rs = fs.readFileSync(path.join(root, 'src/gym/game/02-render-setup.js'), 'utf8'), sh = fs.readFileSync(path.join(root, 'src/gym/shell.html'), 'utf8');
// 12-23 修檢查：同一個判斷裡多分一種「3D 開不起來」（noGlFail：提示整個關掉瀏覽器），收回中不算失敗的條件沒變
// 12-17 修檢查：錯誤處理多收參數 e、先記「模組載入出錯」再判進場失敗（提交 bcc9661 iOS 16），判斷式本身不變
ok(/addEventListener\('error', \(e?\) => \{(?:[^\n]*\n){0,3}\s*if \(!\$\('game-loading'\)\.hidden && !window\.__glTrouble\?\.\(\)\) \{ if \(\/creating WebGL context\/i\.test\([^)]*\)\) noGlFail\(\); else window\.entryFail\('', errWhy\(e\)\); \} \}\)/.test(sh), '載入中的錯誤：WebGL 收回中／剛還回來不算進場失敗');
ok(/window\.__glTrouble = \(\) => lost \|\| Date\.now\(\) - lostAt < 10000/.test(rs), '收回中＋前後 10 秒算「WebGL 出狀況」');
ok(/lost = true; lostAt = Date\.now\(\);[^\n]*\n\s*if \(!document\.hidden\) \{ try \{ sessionStorage\.setItem\('vb\.glLow', String\(Date\.now\(\)\)\)/.test(rs), '記憶體不足（不是切背景）才記 vb.glLow');
ok(/lost = false; lostAt = Date\.now\(\);/.test(rs), '還回來也重算 10 秒');
ok(/renderer\.setPixelRatio\(GL_LOW \? Math\.min\(window\.devicePixelRatio \|\| 1, GL_LOW_PR\) :/.test(rs) && /let gameLowRes = GL_LOW;/.test(rs) && /setPixelRatio\(gameLowRes \? Math\.min\(GL_LOW_PR, prFor\(quality\)\) : prFor\(quality\)\)/.test(rs), '被收回過：一開始、比賽外、比賽中都用低的');
// 12-28 使用者「畫面好糊」：真的跑一次這幾行，看每一種手機、每一階畫幾倍
{ const cut = (a, b) => { const i = rs.indexOf(a), j = rs.indexOf(b, i); if (i < 0 || j < 0) throw new Error('找不到 ' + a); return rs.slice(i, j); };
  const src = cut('const GL_LOW = (', '\nrenderer.setPixelRatio(') + '\n' + cut('const PHONE_PR = ', '\n/* 12-24 使用者') + '\nlet gameLowRes = GL_LOW;\n' + cut('  const pr = PHONE_VIEW && !BIG_TOUCH', '\n  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);') + '\nreturn pr;';
  const run = (o) => new Function('window', 'sessionStorage', 'PHONE_DIRECT', 'PHONE_VIEW', 'BIG_TOUCH', 'quality', 'gameLite', src)({ devicePixelRatio: o.dpr || 3 }, { getItem: (k) => (k === 'vb.glLow' ? o.low : o.crash) ?? null }, o.phone, o.phone || !!o.pad, !!o.pad, o.q || 'low', o.l || 0);
  const steps = (o) => [0, 1, 2, 3].map((l) => run({ ...o, l })).join();
  ok(steps({ phone: true }) === '1.75,1.6,1.4,1.2' && steps({ phone: true, q: 'high' }) === '2,1.8,1.5,1.2', '手機：省電 1.75 起、高 2 起，最低 1.2');
  ok(steps({ phone: true, low: String(Date.now() - 60000) }) === '1.25,1.25,1.25,1' && steps({ phone: true, low: String(Date.now() - 960000) }) === '1.75,1.6,1.4,1.2', '剛被收回過 1.25 倍，15 分鐘後恢復');
  ok(steps({ phone: true, crash: String(Date.now() - 60000) }) === '1.4,1.4,1.4,1.2' && steps({ phone: true, crash: String(Date.now() - 960000) }) === '1.75,1.6,1.4,1.2', '剛閃退過最多 1.4 倍，15 分鐘後恢復');
  ok(steps({ pad: true }) === '1,1,1,0.8' && run({ phone: false, dpr: 1 }) === 1 && run({ phone: false, dpr: 2, q: 'high' }) === 1.5 && run({ phone: true, dpr: 1 }) === 1, '平板、電腦、螢幕本來就 1 倍的不變'); }
ok(/else \{ toast\([^\n]*window\.entryFail\?\.\('手機記憶體不足/.test(rs), '3 分鐘內第二次收回不再重整：載入畫面直接說手機記憶體不足（不會一直卡著）');
// 12-29 收回後怎麼了要有紀錄：是不是剛從背景切回來、自己回來／重新載入／請玩家重開
ok(/shownAt = Date\.now\(\); \}\);/.test(rs) && /\{ bg: shownAt \?/.test(rs) && ['重新載入', '請玩家自己重開', '自己回來'].every((k) => rs.includes("glNote('" + k + "')")) && /glNote\('自己回來'\); lost = false;/.test(rs), '被收回以後怎麼了會記下來');
const g = fs.readFileSync(path.join(root, 'gym.html'), 'utf8');
ok(g.includes('window.__glTrouble = ') && g.includes('!window.__glTrouble?.()'), 'gym.html 已重新打包');
// 12-28 手機省 23 MB：頭的表情形狀載完只留眉毛要用的；有人改回整份留著，畫面看不出來 → 在這裡擋
{ const a = fs.readFileSync(path.join(root, 'js/avatar-real.js'), 'utf8'); ok(/o\.geometry\.morphAttributes = \{\};/.test(a) && /k\.startsWith\('BRW_'\)/.test(a) && /ms = f\.mo,/.test(a) && !/f\.geo\.morphAttributes/.test(a), '頭的表情形狀只留眉毛要用的'); }
// 12-31 收載入畫面：整張一起淡掉。「哪一種載入畫面」的規則加了 :not(.done)，淡出那 0.3 秒就會露出底下舊的「進入球館中…」小框
{ const css = (t) => t.slice(t.indexOf('<style id="game-entry-style">'), t.indexOf('</style>', t.indexOf('<style id="game-entry-style">'))).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [n, t] of [['原始碼', sh], ['gym.html', g]]) { const c = css(t); ok(!c.includes(':not(.done)') && c.includes('html.ml-entry #game-loading>:not(#ml-root):not(#entry-fail){display:none!important}') && c.includes('html.ranked-entry #game-loading .entry-box{display:none}') && c.includes('.room-entry #game-loading .entry-box{display:none}'), n + '：淡出時不露出舊的小框'); } }
process.exit(bad ? 1 : 0);
