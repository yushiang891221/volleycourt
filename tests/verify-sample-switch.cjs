// 樣板一球的開關（js/settings.js SAMPLE_LIVE）：正式站關、測試站開、本機要 ?sample=1
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../js/settings.js'), 'utf8');
const m = src.match(/const SAMPLE_LIVE = (true|false);\r?\n\s*const sampleOn = [\s\S]*?\}\)\(\);/); assert(m, '找不到樣板開關');
assert.match(src, /window\.VBSettings=\{[^\n]*sample:sampleOn,/, 'VBSettings.sample 要給大家看');
const on = (hostname, search = '', live = false) => new Function('location', m[0].replace(/SAMPLE_LIVE = (true|false)/, `SAMPLE_LIVE = ${live}`) + '\nreturn sampleOn;')({ hostname, search });
const T = 'private-test.volleycourt-static.pages.dev';
for (const [h, s, live, want] of [['playone.fyi', '', false, false], ['playone.fyi', '?sample=1', false, false], ['playone.fyi', '', true, true], ['playone.fyi', '?sample=0', true, true],
  [T, '', false, true], [T, '?sample=0', false, false], ['localhost', '', false, false], ['localhost', '?practice&sample=1', false, true], ['127.0.0.1', '?sample=1&debug', false, true], ['localhost', '?sample=0', true, false], [`x.${T}`, '', false, false]])
  assert.equal(on(h, s, live), want, `${h}${s} 開放=${live} 應該是 ${want}`);
console.log('樣板開關：正式站關、測試站開、本機加參數才開');
