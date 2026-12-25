'use strict';
// 12-25 打包後的網站真的打一場：別的檢查跑的都是原始碼，玩家拿到的是打包過的（拿掉註解、加安全設定、換版本號）。
//   先照上線的方式打包，再拿打包好的那一份跑 verify-guest-trial：開始畫面 → 一場 2 對 2 → 結算 → 大廳。
//   會開無畫面瀏覽器：在自己電腦跑要先拿 交接/重工作.lock，平常交給 GitHub 就好。會重做 dist-cloudflare 資料夾
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), dist = path.join(root, 'dist-cloudflare'), T = 'verify-guest-trial.cjs';
const run = (f, cwd, stdio) => spawnSync(process.execPath, [f], { cwd, stdio, encoding: 'utf8' });
const b = run(path.join(root, 'tools', 'build-cloudflare-pages.cjs'), root, 'pipe');
if (b.status !== 0) { console.log('FAIL 打包失敗：\n' + (b.stderr || b.stdout).slice(-1500)); process.exit(1); }
if (/\/\/ 12-/.test(fs.readFileSync(path.join(dist, 'js', 'lobby-bg.js'), 'utf8'))) { console.log('FAIL 打包後還看得到註解，tools/strip-comments.cjs 沒生效'); process.exit(1); }
fs.mkdirSync(path.join(dist, 'tests'), { recursive: true }); fs.copyFileSync(path.join(__dirname, T), path.join(dist, 'tests', T));   // 檢查拿它上一層的資料夾當網站
const r = run(path.join('tests', T), dist, 'inherit');
fs.rmSync(path.join(dist, 'tests'), { recursive: true, force: true });   // 不要留在要上線的資料夾裡
if (r.status !== 0) { console.log('FAIL 打包後的網站打一場沒過：如果 verify-guest-trial 過了、只有這支沒過，問題在打包（tools/build-cloudflare-pages.cjs）'); process.exit(1); }
console.log('PASS 打包後的網站：開始畫面、打一場、結算、大廳都正常');
