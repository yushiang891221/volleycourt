'use strict';
// 12-28 質感大升級「東西像浮著」：固定擺設腳下的影子。方向跟人的影子一樣、短、不壓邊線、在噴漆和圈圈下面、不用圖、一次畫完；拖球車時球車那塊先拿掉、關燈不畫；五個場地都有
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
(async () => {
  const THREE = await import(pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href), src = rd('07-z-prop-shadow.js');
  const scene = new THREE.Scene(), sun = { position: new THREE.Vector3(-23.4, 39, -20.8), target: { position: new THREE.Vector3() } }, MAPX = { kind: 'arena', sh: [] }, HALL_SH = { dark: false }, walk = { on: true }, renderer = { shadowMap: { enabled: false } };
  const CAT = { vb: { court: 'vb', h: 2 }, bench: { h: 0.45 }, scoreboard: { h: 1.6 }, ballcart: { h: 0.9 }, clock: { h: 0.4, wall: true }, fan: { h: 1, ceiling: true }, rug: { h: 0.02 } };
  const items = [['vb', 0, 0, 0], ['bench', -3, -4.85, 0], ['scoreboard', 3, 8, 90], ['ballcart', 8, 7, 30], ['clock', 0, 10, 0], ['fan', 0, 3, 0], ['rug', 6, 8, 0]].map(([type, x, z, rot], i) => ({ id: 'i' + i, type, x, z, rot })), itemObjs = new Map();
  for (const it of items) { const g = new THREE.Group(); g.position.set(it.x, 0, it.z); g.rotation.y = it.rot * Math.PI / 180; const m = new THREE.Mesh(new THREE.BoxGeometry(2, 0.5, 0.45)); m.position.y = 0.25; g.add(m); g.updateMatrixWorld(true); itemObjs.set(it.id, g); }
  let drag = null, bump = 0;
  const api = new Function('THREE', 'scene', 'sun', 'MAPX', 'HALL_SH', 'walk', 'renderer', 'CAT', 'state', 'itemObjs', 'PLAY', 'NET_POST', 'PADDY_WY', 'mapSoft', 'mapMeshY', 'G', src.replaceAll('draggedCart', 'G.drag') + '; return { PROP_SH, propShDir, propShList, propShBuild, propShShow };')(
    THREE, scene, sun, MAPX, HALL_SH, walk, renderer, CAT, { items }, itemObjs, { vb: [18, 9] }, 5.5, 0.27, () => ['beach', 'snow', 'paddy'].includes(MAPX.kind), () => bump, { get drag() { return drag; } });
  const at = (n) => api.PROP_SH.mesh.geometry.attributes[n], rows = (n) => { const a = at(n), o = []; for (let i = 0; i < a.count; i++) o.push(Array.from(a.array.slice(i * a.itemSize, (i + 1) * a.itemSize))); return o; };
  // 方向：跟人的影子同一個算法（燈在哪都一樣）
  const body = rd('07-z-foot-shadow.js'), cut = body.slice(body.indexOf('if (!F.n) {', body.indexOf('function bodyShAdd')), body.indexOf('const C = F.p', body.indexOf('function bodyShAdd')));
  for (const p of [[-23.4, 39, -20.8], [24, 60, 32], [-43, 21, -43], [32, 48, 40], [0, 50, 0]]) { sun.position.set(...p); const F = { n: 0 }; new Function('F', 'sun', cut)(F, sun); const [x, z] = api.propShDir(); assert(Math.abs(x - F.sx) < 1e-9 && Math.abs(z - F.sz) < 1e-9, '方向要跟人的影子一樣：' + p); assert(Math.hypot(x, z) <= 0.5 + 1e-9, '斜度上限跟人一樣'); }
  sun.position.set(-23.4, 39, -20.8);
  for (const kind of ['arena', '', 'beach', 'snow', 'paddy']) {
    MAPX.kind = kind; bump = kind === 'beach' || kind === 'snow' ? 0.04 : 0; MAPX.sh = kind && kind !== 'arena' ? [[0, 18.5, 0, 1.4, 1.4, 1.4, 0.6, 1.3, 0.4]] : []; api.propShBuild(); const o = api.PROP_SH.mesh, why = kind || '練球室';
    assert.equal(api.PROP_SH.n, 5 + MAPX.sh.length, why + '：兩支球柱、長椅、計分板、球車（掛牆、天花板、地毯不算）'); assert.equal(scene.children.length, 1, why + '：全部合成一件，重做要把舊的拿掉');
    assert(o.renderOrder < -1 && o.renderOrder > -3, '比噴漆（-1）先畫、比練球室的白線（-3）晚畫'); assert(o.material.transparent && !o.material.depthWrite && !Object.values(o.material.uniforms).length, '不用圖、不寫深度');
    const P = rows('position'), C = rows('aC'), H = rows('aH'), S = rows('aS'); let near = 0;
    P.forEach(([x, y, z], i) => { const inX = Math.abs(x) < 9, inZ = Math.abs(z) < 4.5; if (inX && inZ) { near++; assert(C[i][0] <= 0, why + '：線以內一定要是 0（不壓邊線）'); } assert(y > (kind === 'paddy' ? 0.27 : bump) + 0.0145, why + '：要在地板上面'); assert(y < (kind === 'paddy' ? 0.27 : bump) + 0.03, why + '：不能飄起來'); assert(Math.hypot(S[i][0], S[i][1]) <= 0.71, '影子要短'); assert(S[i][2] <= 0.6 && H[i][3] >= 0.1, '淡、柔邊'); });
    assert(near > 0, why + '：緊貼邊線的長椅影子會往場內，才測得到'); assert(P.length < 4000);
  }
  // 轉 90 度的計分板：影子的方向換成它自己的座標後，轉回來要一樣
  { MAPX.kind = 'arena'; api.propShBuild(); const [dx, dz] = api.propShDir(), S = rows('aS'), q = S[3 * 4], h = Math.hypot(q[0], q[1]) / Math.hypot(dx, dz), cs = 0, sn = 1; assert(Math.abs(q[0] * cs + q[1] * sn - dx * h) < 1e-6 && Math.abs(-q[0] * sn + q[1] * cs - dz * h) < 1e-6, '轉過的東西影子方向也要對'); }
  drag = { item: items[3] }; api.propShBuild(); assert.equal(api.PROP_SH.n, 4, '拖球車時球車的影子先拿掉'); drag = null; api.propShBuild(); assert.equal(api.PROP_SH.n, 5);
  itemObjs.get('i2').visible = false; api.propShBuild(); assert.equal(api.PROP_SH.n, 4, '藏起來的東西沒有影子'); itemObjs.get('i2').visible = true;
  HALL_SH.dark = true; api.propShShow(); assert.equal(api.PROP_SH.mesh.visible, false, '關燈不畫'); HALL_SH.dark = false; api.propShShow(); assert.equal(api.PROP_SH.mesh.visible, true); api.propShShow(false); assert.equal(api.PROP_SH.mesh.visible, false); 
  // 接上的地方
  const batch = rd('03-z-static-batch.js'), on = batch.slice(batch.indexOf('function batchOn()'), batch.indexOf('const BATCH_NONE')); assert(on.includes('propShBuild()'), '場地零件合併時要重做'); assert(/if \(draggedCart\) propShBuild\(\)/.test(batch)); assert(/bodyShMesh\(\);[^\n]* propShShow\(\); \}/.test(body), '關燈、開燈要一起切');
  for (const [f, k] of [['03-z-map-scene.js', 'beach'], ['03-z-map-snow.js', 'snow'], ['03-z-map-paddy.js', 'paddy']]) assert(rd(f).includes(`MAPX.softKind = '${k}'; MAPX.sh = [];`), k + '：重做場地要先清掉舊的位置'); assert((rd('03-z-map-scene.js').match(/mapPalmSh\(x, z, m, PALM_TOP/g) || []).length === 2, '棕櫚樹腳下'); assert(rd('03-z-map-snow.js').includes('mapShSpot(m.elements[12]'), '雪松腳下');
  // 2027-01-02 沙灘的樹長在沙裡：每棵樹根一圈沙，蓋住樹幹底、外圈接進沙面、越靠樹幹越暗，面朝上
  for (const lite of [false, true]) { const sc = rd('03-z-map-scene.js'), cut = sc.slice(sc.indexOf('const PALM_AT = [];'), sc.indexOf('function mapBuildPalms()')), f = new Function('THREE', 'MAP_LITE', 'MAP_SUN', 'MAPX', 'mapVN', 'mapSandColor', 'mapMeshY', cut + '; return (L) => { PALM_AT.push(...L); return mapPalmSand(); };')(THREE, lite, new THREE.Vector3(-0.62, 0.3, -0.62), { sandMat: new THREE.MeshStandardMaterial() }, () => 0.5, (x, z, c) => { c[0] = c[1] = c[2] = 1; }, () => 0.3);
    const g = f([[10, 20, 1], [-13, 19, 1.2]]).geometry, p = g.attributes.position, c = g.attributes.color, N = g.attributes.normal; let top = 0, low = 9; for (let i = 0; i < p.count; i++) { const [x, z, s] = p.getX(i) > 0 ? [10, 20, 1] : [-13, 19, 1.2], r = Math.hypot(p.getX(i) - x, p.getZ(i) - z) / s, y = p.getY(i) - 0.3; assert(N.getY(i) > 0.2, '沙堆要朝上，不然從上面看不到'); if (r < 0.3) { assert(y > 0.1 && c.getX(i) < 0.5, '靠樹幹的沙要蓋住樹幹底、要暗'); } if (r > 0.95) assert(y < 0 && c.getX(i) > 0.99, '外圈要接進沙面、顏色一樣'); top = Math.max(top, y); low = Math.min(low, y); }
    assert(top < 0.25 && low > -0.06); assert(g.index.count / 3 / 2 <= (lite ? 60 : 100), '一棵樹的沙不要太多面'); }
  console.log('PASS 固定擺設的影子：五個場地都有、方向跟人一樣、不壓邊線和噴漆、不加圖、一次畫完');
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
