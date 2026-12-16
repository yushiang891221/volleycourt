// 12-16 場地大亂（網子橫切、沙灘上有冷氣）：遊戲的固定球館要用內建那份，不再進場時下載 sites.json／hall 檔（失敗會變成自動生成的規劃館）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const src = fs.readFileSync(path.join(root, 'src/gym/game/04-planner-legacy.js'), 'utf8');
const m = src.match(/const HALL_FIXED = (\{.*?\});   \/\//);
ok(!!m, '有內建球館 HALL_FIXED');
const file = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/hall-bs-shenjing.json'), 'utf8')).data;
ok(m && JSON.stringify(JSON.parse(m[1])) === JSON.stringify(file), '內建球館＝assets/data/hall-bs-shenjing.json（改球館兩邊一起改）');
const fn = src.match(/async function generateFromSite\(id, opts = \{\}\) \{([\s\S]*?)\n  const gen = /);
ok(fn && /if \(GAME_ONLY\)/.test(fn[1]) && /HALL_FIXED/.test(fn[1]) && !/fetch\(/.test(fn[1]) && /return;/.test(fn[1]), '遊戲模式：一開始就用內建球館，不下載任何東西');
const items = (m ? JSON.parse(m[1]).items : []).map((i) => i.type);
ok(items.filter((t) => t === 'vb').length === 1 && !items.some((t) => /aircon|standac|packac/.test(t)), '內建球館只有一面場、沒有冷氣');
const g = fs.readFileSync(path.join(root, 'gym.html'), 'utf8');
ok(g.includes('const HALL_FIXED = ') && g.includes("window.__site = { id, name: 'Play One' }"), 'gym.html 已重新打包');
process.exit(bad ? 1 : 0);
