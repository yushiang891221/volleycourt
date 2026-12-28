// 12-16 iPhone 載入失敗：載入中被收回 WebGL（顯示記憶體不足）時，three.js 畫圖丟的錯不能判成「球館載入失敗」；被收回過的分頁之後用 1 倍解析度
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const rs = fs.readFileSync(path.join(root, 'src/gym/game/02-render-setup.js'), 'utf8'), sh = fs.readFileSync(path.join(root, 'src/gym/shell.html'), 'utf8');
// 12-23 修檢查：同一個判斷裡多分一種「3D 開不起來」（noGlFail：提示整個關掉瀏覽器），收回中不算失敗的條件沒變
// 12-17 修檢查：錯誤處理多收參數 e、先記「模組載入出錯」再判進場失敗（提交 bcc9661 iOS 16），判斷式本身不變
ok(/addEventListener\('error', \(e?\) => \{(?:[^\n]*\n){0,3}\s*if \(!\$\('game-loading'\)\.hidden && !window\.__glTrouble\?\.\(\)\) \{ if \(\/creating WebGL context\/i\.test\([^)]*\)\) noGlFail\(\); else window\.entryFail\('', errWhy\(e\)\); \} \}\)/.test(sh), '載入中的錯誤：WebGL 收回中／剛還回來不算進場失敗');
ok(/window\.__glTrouble = \(\) => lost \|\| Date\.now\(\) - lostAt < 10000/.test(rs), '收回中＋前後 10 秒算「WebGL 出狀況」');
ok(/lost = true; lostAt = Date\.now\(\);[^\n]*\n\s*if \(!document\.hidden\) \{ try \{ sessionStorage\.setItem\('vb\.glLow', '1'\)/.test(rs), '記憶體不足（不是切背景）才記 vb.glLow');
ok(/lost = false; lostAt = Date\.now\(\);/.test(rs), '還回來也重算 10 秒');
ok(/renderer\.setPixelRatio\(GL_LOW \? 1 :/.test(rs) && /let gameLowRes = GL_LOW;/.test(rs) && /setPixelRatio\(gameLowRes \? Math\.min\(1, prFor\(quality\)\) : prFor\(quality\)\)/.test(rs), '被收回過：一開始、比賽外、比賽中都 1 倍');
ok(/else \{ toast\([^\n]*window\.entryFail\?\.\('手機記憶體不足/.test(rs), '3 分鐘內第二次收回不再重整：載入畫面直接說手機記憶體不足（不會一直卡著）');
const g = fs.readFileSync(path.join(root, 'gym.html'), 'utf8');
ok(g.includes('window.__glTrouble = ') && g.includes('!window.__glTrouble?.()'), 'gym.html 已重新打包');
// 12-28 手機省 23 MB：頭的表情形狀載完只留眉毛要用的；有人改回整份留著，畫面看不出來 → 在這裡擋
{ const a = fs.readFileSync(path.join(root, 'js/avatar-real.js'), 'utf8'); ok(/o\.geometry\.morphAttributes = \{\};/.test(a) && /k\.startsWith\('BRW_'\)/.test(a) && /ms = f\.mo,/.test(a) && !/f\.geo\.morphAttributes/.test(a), '頭的表情形狀只留眉毛要用的'); }
process.exit(bad ? 1 : 0);
