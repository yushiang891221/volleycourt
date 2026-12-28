// 體育館新樣子（2026-12-26 使用者「照新的做」）：地板換新畫法、關燈模式換回會吃燈光的那份（發光線、球照在地上的光要靠它）、倒影圖只在需要時拍、人的倒影跳起來就收
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), G = path.join(root, 'src/gym/game'), read = (f) => fs.readFileSync(path.join(G, f), 'utf8');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href);
  let shots = 0; THREE.CubeCamera.prototype.update = function (r, g) { shots++; const v = []; g.traverseVisible((o) => { if (o.isMesh) v.push(o.name); }); assert.deepEqual(v, ['看台'], '倒影圖只拍看台：' + v); };
  const itemsGroup = new THREE.Group(), MAPX = { kind: 'arena', g: null }, ARENA = {}, renderer = { getContext: () => ({ isContextLost: () => false }), getClearColor: (c) => c, getClearAlpha: () => 1, setClearColor() {} };
  const K = new Function('THREE', 'itemsGroup', 'MAPX', 'ARENA', 'renderer', `const ARENA_X = 22, ARENA_Z = 17, ARENA_MAT = 8, FLOOR_PO = {}, arenaMatTex = () => new THREE.Texture();\n${read('03-z-map-arena-look.js')}\nreturn { ARENA_LK, arenaFloor, arenaCourtFloor, arenaDark, arenaEnvShot, arenaRefl, arenaReflAdd, arenaReflDone };`)(THREE, itemsGroup, MAPX, ARENA, renderer);
  const lit = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), court = new THREE.Mesh(new THREE.PlaneGeometry(25, 18), lit); court.userData.courtFloor = true; itemsGroup.add(court);
  const g = MAPX.g = new THREE.Group(), fl = K.arenaFloor(), st = new THREE.Mesh(); fl.userData.noEnv = true; st.name = '看台'; g.add(fl, st, K.arenaRefl());
  K.arenaCourtFloor(court); assert(court.material.isMeshBasicMaterial && court.material.map === lit.map, '球場換新畫法、貼圖一樣'); assert.equal(court.material.polygonOffsetFactor, -1, '疊在外圍地板上面的設定要帶過去');
  K.arenaDark(true); assert.equal(court.material, lit, '關燈：球場換回會吃燈光、能發光的那份'); assert(fl.material.emissive, '關燈：外圍地板也吃燈光');
  const again = new THREE.Mesh(court.geometry, new THREE.MeshStandardMaterial({ map: lit.map })); K.arenaCourtFloor(again); assert(again.material.emissive, '關燈中館重建：照樣是會發光的那份');
  K.arenaDark(false); assert(court.material.isMeshBasicMaterial && fl.material.isMeshBasicMaterial, '開燈換回來');
  console.log('PASS 地板：平常新畫法，關燈換回會發光的那份，再開燈換回來');
  K.arenaEnvShot(); K.arenaEnvShot(); assert.equal(shots, 1, '倒影圖只拍一次'); assert(fl.visible, '拍完地板要放回來'); K.ARENA_LK.dirty = true; K.arenaEnvShot(); assert.equal(shots, 2, '畫面收回再回來要重拍');
  console.log('PASS 倒影圖：進場拍一次，需要才重拍，不拍地板和人');
  const at = (y) => { const o = new THREE.Object3D(); o.position.y = y; o.updateMatrixWorld(true); return o; }, man = (y) => ({ foot_l: at(y), foot_r: at(y), pelvis: at(y + 0.9) }), av = { real: { parts: {} } };
  K.arenaReflAdd(av, man(0.09)); K.arenaReflAdd(av, man(0.7)); K.arenaReflDone(); assert.equal(K.ARENA_LK.geo.instanceCount, 1, '跳起來的人不畫倒影');
  for (let i = 0; i < 40; i++) K.arenaReflAdd(av, man(0.09)); K.arenaReflDone(); assert.equal(K.ARENA_LK.geo.instanceCount, 24, '人太多不會寫爆'); MAPX.kind = 'beach'; K.arenaReflAdd(av, man(0.09)); K.arenaReflDone(); assert.equal(K.ARENA_LK.geo.instanceCount, 0, '別的場地不畫');
  console.log('PASS 人的倒影：站在地上才有');
  // 12-28 手機降溫：地板、觀眾、看台最後才畫（先人、再球場、再外圈……），被擋住的地方顯示晶片不用算。順序跑掉畫面看不出來、只會變燙 → 在這裡擋
  assert.equal(court.userData.last, 1, '先畫球場這塊'); assert.equal(fl.userData.last, 2, '再畫外圈地板'); assert(/crowd\.userData\.last = 3; seat\.userData\.last = 4/.test(read('03-z-map-arena.js')), '觀眾、看台最後');
  { const s = read('02-render-setup.js'), i = s.indexOf('const props = renderer.properties, who'), j = s.indexOf('\n}', i); let f; new Function('renderer', s.slice(i, j))({ properties: { get: () => ({}) }, info: { render: { frame: 1 } }, setOpaqueSort: (x) => { f = x; } });
    const it = (n, last, o = {}) => ({ n, groupOrder: 0, renderOrder: 0, z: 0, id: 0, object: { userData: last ? { last } : {}, isSkinnedMesh: !!o.man }, material: { id: o.mat || 5 } }), L = [it('看台', 4, { mat: 1 }), it('觀眾', 3, { mat: 2 }), it('外圈', 2, { mat: 3 }), it('網柱', 0, { mat: 9 }), it('球場', 1, { mat: 8 }), it('人', 0, { mat: 10, man: 1 })];
    assert.equal(L.sort(f).map((x) => x.n).join(), '人,網柱,球場,外圈,觀眾,看台', '畫的先後順序'); }
  console.log('PASS 地板、看台最後畫');
  // 12-28 沙灘、雪地的環境光要用縮小的天空算（24 → 6 MB 顯示記憶體），畫面看不出來 → 在這裡擋
  { const s = read('03-z-map-scene.js'); assert(/x\.drawImage\(im, 0, 0, 1024, 512\)/.test(s) && /MAPX\.env = mapSkyEnv\(sky\)/.test(s) && /MAPX\.env = mapSkyEnv\(sky\)/.test(read('03-z-map-snow.js')), '環境光要用縮小的天空算'); }
  assert(/arenaDark\(true\);[^\n]*\n\s*funFloorBlack\(true\)/.test(read('07-z-fun-mode.js')) && /funFloorBlack\(false\); arenaDark\(false\)/.test(read('07-z-fun-mode.js')), '關燈模式要先換地板再塗黑，收掉時反過來');
})().catch((e) => { console.error(e); process.exit(1); });
