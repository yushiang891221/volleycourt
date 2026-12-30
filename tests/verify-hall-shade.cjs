'use strict';
// 12-26 人和球的新受光每個場地都用（使用者「照新的做」「可以」「其他場地」）：預設開、各場地有自己的微調；娛樂模式關燈、手機太慢會收掉，收掉跟以前的畫法一樣，再開會回到原樣
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hs-')), three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href;
  try {
    fs.writeFileSync(path.join(dir, 's.mjs'), rd('js/look-shade.js').replace("from 'three'", `from '${three}'`));
    const T = await import(three), S = await import(pathToFileURL(path.join(dir, 's.mjs')).href), m = S.olMat(new T.MeshBasicMaterial({ color: 0x2A1E1C }));
    const seen = []; S.onShade((on) => { if (seen.at(-1) !== on) seen.push(on); });
    const old = (why) => {
      const d = S.RAMP.image.data, n = d.length / 4; for (let i = 0; i < n; i++) assert.equal(d[i * 4], i < n / 2 ? 178 : 255, why + '：亮暗兩段要跟以前一樣');
      assert.equal(S.RAMP.magFilter, T.NearestFilter, why); assert.equal(S.SHADE.uLk.value, 0, why); assert.equal(S.SHADE.uOlK.value, 1, why + '：黑邊粗細'); assert.equal(m.color.getHex(), 0x2A1E1C, why + '：黑邊顏色');
    };
    assert.equal(S.SHADE.uLk.value, 1, '預設就是開的（大廳、造型間、載入畫面都不用自己開）'); S.setShade(false); old('關掉');
    const gym = rd('src/gym/game/07-z-foot-shadow.js'), cut = gym.slice(gym.indexOf('const HALL_SH'), gym.indexOf('const BODY_SH'));
    const B = { on: false, mesh: 1 }, FT = { mesh: null, n: 0 }, { hallShade, hallShadeSet, hallSlow, HALL_SH, HALL_TUNE } = new Function('setShade', 'BODY_SH', 'bodyShMesh', 'propShShow', 'FOOT_SH', 'footShMesh', cut + '; return { hallShade, hallShadeSet, hallSlow, HALL_SH, HALL_TUNE };')(S.setShade, B, () => {}, () => {}, FT, () => { FT.n++; FT.mesh = 1; });
    const lit = (why, k) => { const t = { ...S.TUNE_BASE, ...HALL_TUNE[k] }, d = S.RAMP.image.data; assert.equal(S.SHADE.uLk.value, 1, why); assert.equal(B.on, true, why); assert(S.SHADE.uOlK.value < 1); assert.equal(S.RAMP.magFilter, T.LinearFilter); assert.notEqual(m.color.getHex(), 0x2A1E1C);
      assert.equal(d[0], Math.round(255 * t.lo), why + '：背光多亮要照這個場地'); assert.deepEqual(S.SHADE.uLkA.value.toArray(), t.a, why); assert.deepEqual(S.SHADE.uLkK.value.toArray(), [t.rim, t.sp], why); };
    for (const k of ['arena', 'beach', 'snow', 'paddy', '']) { hallShade(k); lit('換到 ' + (k || '練球室'), k); }
    hallShade('snow'); HALL_SH.dark = true; hallShadeSet(); old('關燈'); assert.equal(B.on, false); hallShade('beach'); old('關燈時換場地也不能亮'); HALL_SH.dark = false; hallShadeSet(); lit('開燈', 'beach');
    hallSlow(true); old('手機太慢'); assert.equal(B.on, false); hallShade('arena'); old('太慢時換場地也用省的'); hallSlow(false); lit('降了沒用、退回來', 'arena'); hallShade(false); old('整個關掉');
    assert.equal(FT.n, 1, '腳底影子進場就先做好（只做一次），不然慢手機開打後停 3～4 秒');
    assert.deepEqual(seen, [true, false, true, false, true, false, true, false], '球的凹凸要跟著切'); assert(/const BODY_SH = \{ on: false/.test(gym), '人形影子由開關打開');
    // 每個場地的燈都要說是哪個場地；開局、離開地圖要回到練球室的
    const src = fs.readdirSync(path.join(root, 'src/gym/game')).map((f) => rd('src/gym/game/' + f)).join('\n'); for (const k of ['arena', 'beach', 'snow', 'paddy', '']) assert(src.includes(`hallShade('${k}')`), '少了 ' + k); assert(src.includes("hallShade(MAPX.kind || '')"), '開局要設一次');
    // 手機自動降畫質：第 1 階就收掉（清晰度最後才降）、打到一半升回清楚不跳回來、降了沒用一起退回、下一場順了才換回
    const q = rd('src/gym/game/02-render-setup.js'), lite = q.slice(q.indexOf('function applyGameLite()')); assert(/if \(gameLite >= 1\) hallSlow\(true\)/.test(lite.slice(0, 1500))); assert.equal((q.match(/hallSlow\(false\)/g) || []).length, 2); assert(/if \(want\) \{ gtao\.enabled = false; if \(!gameLite\) hallSlow\(false\);/.test(q)); assert(/gameLite = T\.from; if \(gameLite < 1\) hallSlow\(false\)/.test(q));
    const fun = rd('src/gym/game/07-z-fun-mode.js'); assert.equal((fun.match(/HALL_SH\.dark = (true|false); hallShadeSet\(\)/g) || []).length, 2, '關燈、開燈都要叫');
    console.log('PASS 新受光：每個場地都開、各有微調，關燈和手機太慢自動收掉，收掉跟以前一樣');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
