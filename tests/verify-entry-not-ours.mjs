// 12-24 錯誤紀錄：iPad 的「自動填入」小程式自己出錯（_AutofillCallbackHandler），遊戲當成「球館載入失敗」，那位玩家連兩次進不去。
//   真的從 shell.html 切出那兩段來跑：別人塞進來的程式出錯不算，遊戲自己的錯照樣要跳出來
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../src/gym/shell.html', import.meta.url), 'utf8'), err = readFileSync(new URL('../js/err-report.js', import.meta.url), 'utf8');
const def = html.match(/window\.__notOurs = \(e\) => .*?;(?=\s+\/\*)/)?.[0]; assert.ok(def, '找不到 __notOurs');
const from = html.indexOf("addEventListener('error', (e) => { if (/Importing module"), to = html.indexOf('})();', from); assert.ok(from > 0 && to > from, '找不到進場失敗那段');
let hit = null; const window = { entryFail: () => { hit = 'fail'; } }, cover = { hidden: false };
const setup = new Function('window', '$', 'noGlFail', 'addEventListener', 'sessionStorage', def + '\n' + html.slice(from, to));
let on; setup(window, () => cover, () => { hit = 'gl'; }, (t, f) => { on = f; }, { setItem() {} });
const run = (message, stack = '') => { hit = null; on({ message, error: stack ? { stack } : undefined }); return hit; };
assert.equal(run("ReferenceError: Can't find variable: _AutofillCallbackHandler", 'global code@https://playone.fyi/gym:1:25'), null, '自動填入的錯不能擋人進場');
assert.equal(run("undefined is not an object (evaluating 'window.webkit.messageHandlers')"), null, 'IG／Threads 內建瀏覽器');
assert.equal(run('Uncaught Error: 請先登入。'), null, '沒登入是跳去登入畫面，不是載入失敗');
assert.equal(run("TypeError: Cannot read properties of undefined (reading 'x')", 'at https://playone.fyi/gym:1992:9'), 'fail', '遊戲自己的錯照樣要說');
assert.equal(run('Error creating WebGL context.'), 'gl', '3D 開不起來照樣要說');
assert.equal(run(undefined), 'fail', '沒有訊息的錯照舊');
window.__glTrouble = () => true; assert.equal(run('TypeError: x'), null, '3D 被收回中不算進場失敗'); window.__glTrouble = () => false; assert.equal(run('TypeError: x'), 'fail');
cover.hidden = true; assert.equal(run('TypeError: x'), null, '進場後不再跳');
assert.match(err, /_AutofillCallbackHandler\|webkit/, '錯誤紀錄也不收');
console.log('PASS 別人塞進來的程式出錯，不會擋人進場');
