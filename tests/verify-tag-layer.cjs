'use strict';
// 27-01-02 手機省電：比賽名牌自己一層（will-change），移動時不用把整個螢幕大的那層重畫。樣子不能變、電腦不能開（一倍螢幕的小字會糊）
// 用法：node tests/verify-tag-layer.cjs
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), root = path.join(__dirname, '..');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ''), css = strip(fs.readFileSync(path.join(root, 'src/gym/style.css'), 'utf8'));
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]]), hit = rules.filter(([s, b]) => /will-change/.test(b) && /mp-tag|label-layer/.test(s));
assert.equal(hit.length, 1, '名牌的 will-change 要剛好一條'); assert.equal(hit[0][0], 'body.touch-ui .label-layer > .mp-tag', '只給手機、只給比賽名牌'); assert.match(hit[0][1], /will-change:\s*transform\s*;/);
const js = fs.readFileSync(path.join(root, 'js/label-layer.js'), 'utf8'); assert.match(js, /st\.transform = `translate\(/, '名牌要用 transform 搬位置，改成 left／top 就又會整層重畫'); assert.doesNotMatch(js, /Math\.(round|floor)\(/, '位置不能取整數：慢慢移動會一格一格跳');
assert(strip(fs.readFileSync(path.join(root, 'gym.html'), 'utf8')).includes('body.touch-ui .label-layer > .mp-tag'), 'gym.html 沒有重新打包');
console.log('PASS 手機的比賽名牌自己一層，電腦不變，位置照樣是小數');
