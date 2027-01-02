'use strict';
// 12-26 比賽介面大小固定：瀏覽器縮放（Ctrl＋滾輪；Ctrl 是蹲下）不影響小地圖、記分板；玩家自己在設定裡調
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), on = {}, props = {};
const c = { Math, Number, innerWidth: 1920, innerHeight: 1080, outerWidth: 1920, PHONE_VIEW: false, VBSettings: { values: { mapSize: 100, boardSize: 100 } }, document: { documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } } }, addEventListener: (t, f, o) => { (on[t] ||= []).push([f, o]); } };
c.window = c; vm.createContext(c); vm.runInContext(read('src/gym/game/05-y-hud-size.js') + ';globalThis.T = { HUD, hudCalc, hudFit };', c);
const { hudCalc, HUD, hudFit } = c.T;
assert.equal(hudCalc(1920, 1080, 1920, false), 1); assert.equal(hudCalc(844, 390, 844, true), 1, '手機照舊');
for (const [w, h] of [[1920, 1080], [2560, 1440], [1536, 864]]) for (const z of [0.5, 0.67, 0.8, 0.9, 1.1, 1.25, 1.5, 2]) {
  const real = hudCalc(Math.round(w / z), Math.round(h / z), w, false) * z, base = hudCalc(w, h, w, false);
  assert(Math.abs(real / base - 1) < 0.02, `${w}x${h} 縮放 ${z}：看起來的大小要一樣（${real} ${base}）`);
}
assert(Math.round(176 * hudCalc(2560, 1440, 2560, false)) === 203, '1440 高的小地圖＝203'); assert.match(read('src/gym/game/07-z-team-map.js'), /phone \? 74 : 176/, '手機照舊 74、電腦 176'); assert(hudCalc(1920, 950, 1936, false) < 1, '視窗沒開滿：邊框不算縮放');
const ev = (o) => { let stop = false; return { ...o, preventDefault: () => { stop = true; }, get stop() { return stop; } }; };
const fire = (t, o) => { const e = ev(o); on[t].forEach(([f]) => f(e)); return e.stop; };
assert.equal(on.wheel[0][1].passive, false); assert.equal(on.wheel[0][1].capture, true);
assert(fire('wheel', { ctrlKey: true, deltaY: 100 })); assert(!fire('wheel', { deltaY: 100 }), '一般滾輪照舊（發球深淺、換頁）');
for (const code of ['Equal', 'Minus', 'Digit0', 'NumpadAdd', 'NumpadSubtract', 'Numpad0']) assert(fire('keydown', { ctrlKey: true, code })); assert(!fire('keydown', { code: 'Minus' })); assert(!fire('keydown', { ctrlKey: true, code: 'KeyR' }));
c.VBSettings.values.boardSize = 150; on['vb-settings-change'].forEach(([f]) => f()); assert.equal(props['--sb'], 1.5); assert.equal(props['--hud'], 1); c.VBSettings.values.boardSize = 999; hudFit(); assert.equal(props['--sb'], 1.5);
c.innerWidth = 2560; c.innerHeight = 1440; c.outerWidth = 2560; on.resize.forEach(([f]) => f()); assert(HUD.k > 1.1);
assert.match(read('src/gym/game/07-z-team-map.js'), /hudPref\('mapSize'\) \* HUD\.k/); assert.match(read('src/gym/style.css'), /scale\(calc\(1\.3 \* var\(--sb, 1\)\)\)/); assert.match(read('js/settings.js'), /slider\('boardSize','記分板大小',60,150,10\)/);
console.log('PASS 比賽介面大小：瀏覽器縮放不影響、擋掉 Ctrl＋滾輪和加減號、一般滾輪照舊、記分板和小地圖可自己調');
