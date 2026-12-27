// 12-27 舊 iPhone（iOS 16.4 以前）打開大廳出錯：js/i18n.js 用了「往前看」的比對寫法，那種 Safari 看不懂，整支檔都載不進來，靠它的檔也跟著壞
//   玩家會載到的檔都不准有這種寫法（連字串裡的也算，new RegExp 一樣會壞）；寫法換過，英文單複數和「AI・」的句子要照舊
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), BAD = /\(\?<[=!]/, SKIP = new Set(['node_modules', '.git', 'dist', 'tests', 'tools', 'server', 'docs', 'admin']), hit = []; let n = 0;
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name); if (f.isDirectory()) { if (!SKIP.has(f.name) && !f.name.startsWith('.')) walk(p); continue; }
    if (!/\.(m?js|html)$/.test(f.name)) continue; n++;
    fs.readFileSync(p, 'utf8').split('\n').forEach((s, i) => { const m = BAD.exec(s); if (m) hit.push(`${path.relative(root, p)}:${i + 1} ${s.slice(Math.max(0, m.index - 20), m.index + 40)}`); });
  }
})(root);
assert(n > 150 && fs.existsSync(path.join(root, 'gym.html')), `只看了 ${n} 個檔，漏了`);
assert.deepEqual(hit, [], '舊 iPhone 看不懂「往前看」的比對寫法，換一種寫');
const w = { document: { documentElement: { dataset: {}, setAttribute() {}, classList: { add() {} } }, addEventListener() {}, write() {}, getElementById: () => null }, navigator: { languages: ['en'] }, localStorage: { getItem: () => 'en', setItem() {} }, location: {},
  MutationObserver: class { observe() {} }, addEventListener() {}, console, Intl };
w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8'), w); vm.runInContext(fs.readFileSync(path.join(root, 'js/i18n/en.js'), 'utf8'), w);
const t = w.VBI18n.t; assert.equal(t('發球 5 次、直接得 1 分、失誤 1'), '5 serves, 1 ace, 1 error'); assert.equal(t('發球 1 次、直接得 2 分、失誤 1'), '1 serve, 2 aces, 1 error'); assert.equal(t('加 AI・舉球 好友'), 'Add AI・Setter as a friend');
console.log(`PASS 舊 iPhone 看得懂的寫法（${n} 個檔）`);
