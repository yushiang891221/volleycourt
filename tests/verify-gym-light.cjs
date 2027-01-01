'use strict';
// 12-28 樣板一球：練球室的光先算好。開關關著完全不碰材質；光圖小、只有一張；光斑都在邊線外、場上亮度跟以前一樣；牆攤開的位置跟算圖的程式一樣
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), src = rd('src/gym/game/03-z-map-z-gym-light.js');
  const run = (cart, sample, lite = false) => {
    const nor = new THREE.Texture(), wood = new THREE.Texture(), loads = [], roofSheetMat = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() }), plasterMat = new THREE.MeshStandardMaterial({ normalMap: nor }), steel = new THREE.MeshStandardMaterial(), gymWoodMat = new THREE.MeshStandardMaterial({ map: wood });
    const seen = [], renderer = { domElement: { addEventListener() {} }, getContext: () => ({ isContextLost: () => false }) }, scene = new THREE.Scene(), man = new THREE.Group(); THREE.CubeCamera.prototype.update = function (_, sc) { seen.push(sc.children.filter((o) => o.visible && !o.isLight)); };
    const M = (m) => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m), buildingGroup = new THREE.Group(), zonesGroup = new THREE.Group(), fl = M(gymWoodMat.clone()); buildingGroup.add(M(plasterMat), M(plasterMat.clone()), M(roofSheetMat), M(steel)); zonesGroup.add(fl); scene.add(new THREE.DirectionalLight(), buildingGroup, zonesGroup, man);
    const api = new Function('MAP_LITE', 'THREE', 'CART_ON', 'VBSettings', 'window', 'texLoader', 'zonesGroup', 'buildingGroup', 'gymWoodMat', 'roofSheetMat', 'plasterMat', 'winMat', 'renderer', 'scene', src + '; return { GYM_LIT, GYM_LM, gymLightOn, GYM_LM_UV };')(lite, THREE, cart, { sample }, {}, { load: (u, ok) => { const t = new THREE.Texture(); loads.push([u, ok]); return t; } }, zonesGroup, buildingGroup, gymWoodMat, roofSheetMat, plasterMat, new THREE.MeshStandardMaterial(), renderer, scene);
    api.gymLightOn(); api.gymLightOn(); return { api, loads, seen, buildingGroup, scene, mats: [fl.material, ...buildingGroup.children.map((o) => o.material)] };
  };
  for (const [c, s] of [[true, false], [false, true], [false, false], [true, undefined]]) { const r = run(c, s); assert(!r.api.GYM_LIT); assert(r.mats.every((m) => !m.userData.gymL && !Object.hasOwn(m, 'onBeforeCompile')), '開關關著或不是練球室：材質不能動'); }
  const r = run(true, true), comp = (m) => { const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s); return s; };
  assert.deepEqual(r.mats.map((m) => m.userData.gymL), ['floor', 'wall', 'wall', 'roof', undefined], '地板、牆、山牆、屋頂各用自己的，鋼架不動');
  for (const m of r.mats.slice(0, 4)) { const s = comp(m); assert(s.vertexShader.includes('vGymL =') && s.fragmentShader.includes('texture2D(gymLM') && s.uniforms.gymLK.value === 0, '有接上；圖還沒到之前跟以前一樣亮'); }
  assert(r.seen.length === 1 && r.seen[0].length === 1 && r.seen[0][0] === r.buildingGroup && r.scene.children.every((o) => o.visible), '亮光漆的小環境圖只拍一次、只拍館（不拍人、地板），拍完都放回來');
  { const s = comp(r.mats[0]), w = comp(r.mats[1]); assert(s.fragmentShader.includes('textureLod(gymCube') && s.uniforms.gymEK.value === 1 && !w.fragmentShader.includes('gymCube'), '只有木地板有亮光漆'); assert(r.mats[0].roughness > 0.6 && r.api.GYM_LM.cube.width <= 64, '亮光漆不能多查一次圖、環境圖要小'); }
  // 2027-01-02 牆腳的防撞墊：只畫在牆上、不多查圖、手機不畫牆板接縫；「離地多高、沿牆第幾公尺」反推回來要對
  { const cnt = (m) => (comp(m).fragmentShader.match(/texture2D\(|textureLod\(/g) || []).length, pad = r.mats.slice(0, 4).map((m) => comp(m).fragmentShader.includes('float gh =')); assert.deepEqual(pad, [false, true, true, false], '防撞墊只在牆上');
    const ph = run(true, true, true); assert(comp(ph.mats[1]).fragmentShader.includes('float gh =') && !comp(ph.mats[1]).fragmentShader.includes('vec2 gj ='), '手機有防撞墊、沒有牆板接縫'); assert(ph.mats[1].normalMap === null && ph.mats[2].normalMap === null && ph.mats[3].normalMap && r.mats[1].normalMap, '手機的牆不查凹凸圖'); assert.equal(cnt(ph.mats[1]), cnt(r.mats[1]));
    assert(r.api.GYM_LM_UV.wall.includes('(204.5 + (1.0 - clamp(gw.y / 10.0, 0.0, 1.0)) * 47.0) / 256.0') && r.api.GYM_LM_UV.wall.includes('gs / 122.0')); for (const h of [0, 2, 4.2, 9]) assert(Math.abs(10 - ((204.5 + (1 - h / 10) * 47) / 256 * 256 - 204.5) / 4.7 - h) < 1e-9); assert(comp(r.mats[1]).fragmentShader.includes('10.0 - (vGymL.y * 256.0 - 204.5) / 4.7')); }
  assert.equal(r.loads.length, 1, '光圖只載一次'); r.loads[0][1](); assert.equal(r.api.GYM_LM.k.value, 1, '圖到了才生效');
  assert.equal(new Set(r.mats.slice(0, 4).map((m) => m.customProgramCacheKey())).size, 3, '三種畫法');
  const f = path.join(root, r.loads[0][0]), b = fs.readFileSync(f); assert(b.length < 100 * 1024, '光圖要小'); assert.equal(b.toString('latin1', 8, 12), 'WEBP');
  if (b.toString('latin1', 12, 16) === 'VP8L') { const v = b.readUInt32LE(21); assert.deepEqual([(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1], [512, 256]); }
  // 牆攤開：跟 bake-gym-light.py 同一個順序
  const uv = (x, z, nx, nz) => { const gx = x + 17, gz = z + 13.5; return Math.abs(nz) > Math.abs(nx) ? (z < 0 ? gx : 61 + gx) : (x > 0 ? 34 + gz : 95 + gz); }, py = rd('tools/bake-gym-light.py');
  assert(r.api.GYM_LM_UV.wall.includes('gw.z < 0.0 ? gx : 61.0 + gx') && r.api.GYM_LM_UV.wall.includes('gw.x > 0.0 ? 34.0 + gz : 95.0 + gz')); assert.deepEqual([uv(-17, -13.5, 0, 1), uv(17, -13.5, -1, 0), uv(-17, 13.5, 0, -1), uv(-17, -13.5, 1, 0)], [0, 34, 61, 95]); for (const k of ['(0, 34,', '(34, 61,', '(61, 95,', '(95, 122.1,']) assert(py.includes(k));
  assert(rd('src/gym/game/04-planner-legacy.js').includes('"building":{"L":34,"W":27,"H":9,"wall":"plaster","entry":[-7,13.5]}'), '球館大小改了：光圖要重算（tools/bake-gym-light.py）');
  const batch = rd('src/gym/game/03-z-static-batch.js'); assert(batch.indexOf('gymLightOn();') > batch.indexOf('function batchOn()') && batch.indexOf('gymLightOn();') < batch.indexOf('batchMoving(), shadows'), '合併之前先接');
  assert(/normalMap: gw && GYM_LIT \? null : phTex/.test(rd('src/gym/game/03-venue-build.js')), '多一張光圖，就拿掉白線那層看不出來的凹凸圖');
  { const all = fs.readdirSync(path.join(root, 'src/gym/game')).sort().map((n) => rd('src/gym/game/' + n)).join('\n'), at = all.indexOf('const GYM_LIT ='); for (const n of ['CART_ON', 'texLoader']) assert(all.indexOf(`const ${n} =`) >= 0 && all.indexOf(`const ${n} =`) < at, n + ' 要排在前面，不然整個遊戲開不起來（12-29 真的發生過，沒推出去）'); }
  console.log('PASS 練球室的光：開關關著不碰、只有一張小圖、牆的位置對得上、圖沒有變多');
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
