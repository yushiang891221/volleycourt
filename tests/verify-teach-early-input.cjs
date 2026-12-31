// 12-28 GitHub 抓到：載入中就點畫面、按鍵，教學的按鍵入口去讀還沒準備好的 walk → 每個入口在「沒在教」時都要先離開，什麼都不碰
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const dir = path.resolve(__dirname, '../src/gym/game'), src = fs.readdirSync(dir).filter((f) => /^13-z-.*teach\.js$/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const names = [...fs.readFileSync(path.join(dir, '00-imports-setup.js'), 'utf8').matchAll(/\b(\w+Input)\(e\)/g)].map((m) => m[1]); assert.deepEqual([...new Set(names)].sort(), ['blktInput', 'rectInput', 'settInput', 'spkInput', 'srvtInput', 'teachInput']);
for (const n of new Set(names)) {
  const at = src.indexOf(`function ${n}(e) {`); assert(at >= 0, n); const body = src.slice(at, src.indexOf('\n}', at) + 2), v = { teachInput: 'TEACH', spkInput: 'SPK', settInput: 'SETT', blktInput: 'BLKT', rectInput: 'RECT', srvtInput: 'SRVT' }[n];
  assert(new RegExp(`^var ${v}\\b`, 'm').test(src), v + ' 要用 var：載入中讀到的是空的，不會出錯');
  const run = new Function('e', `var ${v}; ${body}; ${n}(e); const walk = {}, VBSettings = {};`);   // walk 宣告在後面＝還沒準備好
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointerup']) assert.doesNotThrow(() => run({ type, key: 'a', target: null }), `${n} ${type}：載入中不能出錯`);
}
console.log('PASS 載入中點畫面、按鍵：五個教學入口都不出錯');
