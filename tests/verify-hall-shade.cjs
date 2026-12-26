'use strict';
// 12-26 人和球的新受光只有體育館用（使用者「照新的做」）：預設關、關著跟以前的畫法一樣、娛樂模式關燈時自動收掉、開了再關會回到原樣
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-')), three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href;
  try {
    fs.writeFileSync(path.join(dir, 's.mjs'), rd('js/look-shade.js').replace("from 'three'", `from '${three}'`));
    const T = await import(three), S = await import(pathToFileURL(path.join(dir, 's.mjs')).href), m = S.olMat(new T.MeshBasicMaterial({ color: 0x2A1E1C }));
    const seen = []; S.onShade((on) => seen.push(on));
    const old = (why) => {
      const d = S.RAMP.image.data, n = d.length / 4; for (let i = 0; i < n; i++) assert.equal(d[i * 4], i < n / 2 ? 178 : 255, why + '：亮暗兩段要跟以前一樣');
      assert.equal(S.RAMP.magFilter, T.NearestFilter, why); assert.equal(S.SHADE.uLk.value, 0, why); assert.equal(S.SHADE.uOlK.value, 1, why + '：黑邊粗細'); assert.equal(m.color.getHex(), 0x2A1E1C, why + '：黑邊顏色');
    };
    old('預設'); const gym = rd('src/gym/game/07-z-foot-shadow.js'), cut = gym.slice(gym.indexOf('const HALL_SH'), gym.indexOf('const BODY_SH'));
    const B = { on: false, mesh: 1 }, { hallShade, hallShadeSet, HALL_SH } = new Function('setShade', 'BODY_SH', 'bodyShMesh', cut + '; return { hallShade, hallShadeSet, HALL_SH };')(S.setShade, B, () => {});
    const lit = (why) => { assert.equal(S.SHADE.uLk.value, 1, why); assert.equal(B.on, true, why); assert(S.SHADE.uOlK.value < 1); assert.equal(S.RAMP.magFilter, T.LinearFilter); assert.notEqual(m.color.getHex(), 0x2A1E1C); };
    hallShade(true); lit('進體育館'); HALL_SH.dark = true; hallShadeSet(); old('關燈'); assert.equal(B.on, false); hallShade(true); old('關燈時再叫一次打開也不能亮'); HALL_SH.dark = false; hallShadeSet(); lit('開燈'); hallShade(false); old('離開'); assert.equal(B.on, false);
    assert.deepEqual(seen, [false, true, false, true, false], '球的凹凸要跟著切'); assert(/const BODY_SH = \{ on: false/.test(gym), '人形影子預設關');
    const fun = rd('src/gym/game/07-z-fun-mode.js'); assert.equal((fun.match(/HALL_SH\.dark = (true|false); hallShadeSet\(\)/g) || []).length, 2, '關燈、開燈都要叫');
    console.log('PASS 新受光：預設關著跟以前一樣，進體育館才開，關燈自動收掉，離開回到原樣');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
