// 12-30 手機降溫：霧面的東西（木屋、樹、岩石）每個角算一次光（js/matte-light.js）。用法：node tests/verify-matte-light.cjs
//   three 換版本、算式原文對不上時會悄悄變回舊的 → 這裡先發現；亮面的、有凹凸貼圖的、球不能走這裡（樣子會變）
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
(async () => {
  const three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'matte-'));
  try {
    fs.writeFileSync(path.join(dir, 'm.mjs'), read('js/matte-light.js').replace("from 'three'", `from '${three}'`));
    const T = await import(three), M = await import(pathToFileURL(path.join(dir, 'm.mjs')).href), S = (o) => new T.MeshStandardMaterial(o), L = T.ShaderLib.standard;
    for (const [o, want] of [[{ roughness: 0.75 }, true], [{ roughness: 0.95, side: T.DoubleSide, alphaTest: 0.4 }, true], [{ roughness: 0.5 }, false], [{ roughness: 0.9, metalness: 0.5 }, false], [{ roughness: 0.9, normalMap: new T.Texture() }, false], [{ roughness: 0.9, flatShading: true }, false]]) assert.equal(M.matteFit(S(o)), want, JSON.stringify({ ...o, normalMap: !!o.normalMap }));
    assert(!M.matteFit(new T.MeshBasicMaterial()) && !M.matteFit(new T.MeshPhysicalMaterial({ roughness: 1 })), '別種材質不能改');
    for (const two of [false, true]) {
      const sh = { vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: {} }; assert.equal(M.matteShader(sh, 0.75, two), true, 'three 的材質原文對得上');
      assert(!sh.fragmentShader.includes('lights_physical_fragment') && !sh.fragmentShader.includes('lights_fragment_begin') && sh.fragmentShader.includes('#include <map_fragment>') && sh.fragmentShader.includes('#include <alphatest_fragment>') && sh.fragmentShader.includes('#include <fog_fragment>'), '只換受光，花紋、鏤空、霧照舊');
      assert.equal(sh.fragmentShader.includes('gl_FrontFacing'), two, '兩面都畫的才分正反面'); assert(/NUM_POINT_LIGHTS/.test(sh.vertexShader) && /NUM_HEMI_LIGHTS/.test(sh.vertexShader) && sh.uniforms.uMe, '點光、天空光都要算');
      for (const t of [sh.vertexShader, sh.fragmentShader]) assert.equal((t.match(/{/g) || []).length, (t.match(/}/g) || []).length, '括號成對');
    }
    assert.equal(M.matteShader({ vertexShader: 'x', fragmentShader: L.fragmentShader, uniforms: {} }, 0.75, false), false, '原文對不上就不動');
    let ran = 0; const m = S({ roughness: 0.8 }); m.onBeforeCompile = () => { ran++; }; m.customProgramCacheKey = () => 'mine'; const o = new T.Mesh(new T.BufferGeometry(), m), g = new T.Group(); g.add(o, new T.Mesh(o.geometry, m), new T.Mesh(o.geometry, S({ roughness: 0.3 })));
    assert.equal(M.matteAll(g), 1, '同一種材質只改一次'); assert.equal(M.matteAll(g), 0, '再來一次不會改兩遍'); m.onBeforeCompile({ vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: {} }); assert.equal(ran, 1, '原本自己加的算式還在'); assert(/mine/.test(m.customProgramCacheKey()), '不同材質的著色程式不會混用');
    const sc = read('src/gym/game/03-z-map-scene.js'), gym = read('gym.html');
    assert(/if \(MAP_LITE\) matteAll\(MAPX\.g\)/.test(sc) && /function mapSandEnv\(\) \{ if \(MAP_LITE\) matteEnv\(renderer, scene\.environment\)/.test(sc), '只有手機、平板用；換天空光時小圖要跟著換');
    for (const f of ['03-z-map-scene.js', '03-z-map-snow.js', '03-z-map-paddy.js']) assert(/scene\.environment = MAPX\.env; mapSandEnv\(\);/.test(read('src/gym/game/' + f)), f + ' 換完天空光要重畫小圖'); assert(gym.includes('matteAll(MAPX.g)'), 'gym.html 要重新打包');
    console.log('PASS 霧面的東西每個角算一次光：只換受光、只給霧面的、原本加的算式都在');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
