'use strict';
// 12-25 雪地、沙灘的遠景換成算好的圖（03-z-map-far.js），省三角形：不開瀏覽器，直接把三個場地蓋出來數三角形、量地面準不準、看圖檔
// 12-26 體育館觀眾改回原本的樣子（使用者「觀眾變超可怕 我覺得原本還比較好」）：前兩排立體觀眾合成 12 段，沒看到的不畫；人要跟原本一模一樣
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), G = path.join(root, 'src/gym/game'), read = (f) => fs.readFileSync(path.join(G, f), 'utf8');
(async () => {
  const N = path.join(root, 'server/node_modules/three'), THREE = await import(pathToFileURL(path.join(N, 'build/three.module.js'))), { mergeGeometries } = await import(pathToFileURL(path.join(N, 'examples/jsm/utils/BufferGeometryUtils.js')));
  const src = fs.readdirSync(G).filter((f) => /^03-z-map.*\.js$/.test(f)).sort().map(read).join('\n').replace(/^const texLoader[^\n]*/m, ''), rnd = read('02-render-setup.js').match(/^function rnd32[^\n]*/m)[0];
  const load = (lite) => {
    const pen = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => k === 'createImageData' || k === 'getImageData' ? { data: new Uint8ClampedArray((a[2] ?? a[0]) * (a[3] ?? a[1]) * 4) } : String(k).startsWith('create') ? { addColorStop() {} } : k === 'measureText' ? { width: 1 } : undefined, set: (t, k, v) => (t[k] = v, true) }), asked = [];
    const g = { THREE, mergeGeometries, document: { createElement: () => { const p = pen(); return { getContext: () => p, width: 1, height: 1 }; } }, location: { search: '', hostname: 'x' }, window: {}, PHONE_VIEW: lite, LOBBY_MODE: false, state: { building: { L: 34, W: 27 }, items: [] }, PLAY: { vb: [18, 9] },
      texLoader: { load: (u, ok) => { const t = new THREE.Texture(); asked.push([u, ok]); return t; } }, canvasTex: () => { const t = new THREE.Texture(); t.anisotropy = 1; t.image = {}; return t; }, phTex: () => new THREE.Texture(), renderer: { capabilities: { getMaxAnisotropy: () => 8 }, getPixelRatio: () => 1, getDrawingBufferSize: (v) => v.set(1, 1) },
      camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene(), setRealBarefoot() {}, setRealWinter() {}, setRealDirt() {}, REAL_AVS: [], itemObjs: new Map(), VM: {}, FLOOR_PO: {}, uiT: (x) => x, balls: [], matteAll() {}, matteEnv() {} };   // matte＝霧面的東西換受光寫法，只換材質算式（verify-matte-light 查）
    const F = new Function(...Object.keys(g), `${rnd}\nconst clamp = (v, a, b) => Math.max(a, Math.min(b, v));\n${src}\nreturn { B: { snow: snowBuild, beach: mapBuildBeach, arena: arenaBuild }, MAPX, MAP_FAR, mapMeshY, mapGroundY, mapShoreD, fanCrowd, fanBake };`)(...Object.values(g));
    return { ...F, asked };
  };
  const count = (o) => { let s = 0; o.traverse((q) => { if (q.isMesh) { const g = q.geometry; s += (g.index ? g.index.count : g.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } }); return Math.round(s); };
  // 上限：換圖之前電腦 雪地 27.1 萬、沙灘 36.6 萬、體育館 22.5 萬；手機 9.4 萬、18.8 萬、2.0 萬
  for (const [lite, max] of [[false, { snow: 165e3, beach: 130e3, arena: 230e3 }], [true, { snow: 80e3, beach: 80e3, arena: 22e3 }]]) {
    const L = load(lite), got = {};
    for (const k of ['snow', 'beach', 'arena']) {
      L.MAPX.kind = k; L.MAPX.sandMat = null; L.asked.length = 0; const g = L.B[k](), n = got[k] = count(g); assert(n < max[k], `${lite ? '手機' : '電腦'} ${k} 三角形 ${n}（上限 ${max[k]}）`);
      const far = []; g.traverse((o) => { if (o.userData.farTex) far.push(o); }); assert.equal(far.length, { snow: 1, beach: 2, arena: 0 }[k], k + ' 遠景有放');
      assert(far.every((o) => !o.visible), k + '：圖還沒到先不畫（不會黑一片）'); const urls = L.asked.filter(([u]) => u.includes('/far/')); assert(urls.length === far.length && urls.every(([u]) => u.endsWith('-s.webp') === lite && fs.existsSync(path.join(root, u))), k + ' 圖檔：' + urls.map((u) => u[0]));
      urls.forEach(([, ok]) => ok()); assert(far.every((o) => o.visible), k + '：圖到了就畫');
      for (const o of far) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i), P.getY(i), P.getZ(i)); assert(d < 575, `${k} 遠景離太遠 ${d}（鏡頭只看到 600 公尺）`); } }
      if (k === 'arena') {   // 站在場上、站在場邊往八個方向看：真的會畫到的三角形（看不到的整件不畫）、幾筆畫
        g.updateMatrixWorld(true); const cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.05, 600), fr = new THREE.Frustum(); let most = 0, sum = 0, n = 0, calls = 0;
        for (const [x, z] of [[0, 0], [8, 0], [-8, 3], [11, 0]]) for (let a = 0; a < 8; a++) {
          cam.position.set(x, 1.8, z); cam.lookAt(x + Math.cos(a * Math.PI / 4), 1.8, z + Math.sin(a * Math.PI / 4)); cam.updateMatrixWorld(true); fr.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
          let t = 0, c = 0; g.traverse((o) => { if (o.isMesh && fr.intersectsObject(o)) { t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; c++; } }); most = Math.max(most, t); calls = Math.max(calls, c); sum += t; n++;
        }
        const fans = []; g.traverse((o) => { if (o.userData.fans) fans.push(o); }); assert.equal(fans.length, lite ? 0 : 12, '觀眾分 12 段（手機沒有立體觀眾）'); got['arena看得到'] = [Math.round(sum / n), Math.round(most), calls + ' 筆畫']; assert(most < (lite ? 22e3 : 140e3) && sum / n < (lite ? 22e3 : 110e3), `體育館畫太多 ${got['arena看得到']}`); continue;
      }
      let e = 0, eS = 0; for (let x = -13; x <= 13; x += 0.31) for (let z = -9; z <= 9; z += 0.29) e = Math.max(e, Math.abs(L.mapMeshY(x, z) - L.mapGroundY(x, z)));
      for (let x = -24; x <= 24; x += 0.4) for (let z = -18; z <= 17; z += 0.4) eS = Math.max(eS, Math.abs(L.mapMeshY(x, z) - L.mapGroundY(x, z)));
      assert(e < (lite ? 0.06 : 0.03), `${k} 球場的地面跟算的差 ${e}`); assert(eS < (lite ? 0.3 : 0.12), `${k} 場外走得到的地面差 ${eS}`); got[k + '地面差'] = [e, eS].map((v) => +(v * 100).toFixed(1)) + ' 公分';
    }
    console.log(`PASS ${lite ? '手機' : '電腦'}：` + JSON.stringify(got));
  }
  {   // 觀眾合成前後：每個三角形的位置、顏色都一樣（只差四捨五入）
    const L = load(false), spots = []; for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; spots.push([Math.cos(a) * 20, 0.9, Math.sin(a) * 16, a, i % 2 === 0]); }
    const src = L.fanCrowd(spots, 3, true), bake = L.fanBake(src), bag = new Map(), key = (p, c) => [...p.toArray().map((v) => Math.round(v * 50)), ...c.toArray().map((v) => Math.round(v * 40))].join(), m = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color(); let a = 0, b = 0, hit = 0;
    for (const im of src) { const A = im.geometry.attributes, W = [null, A.iSkin, A.iHair, A.iTop, A.iLow, A.iHat]; for (let q = 0; q < im.count; q++) { im.getMatrixAt(q, m); for (let k = 0; k < A.position.count; k++) { v.fromBufferAttribute(A.position, k).applyMatrix4(m); const w = W[A.aPart.getX(k)]; w ? c.fromBufferAttribute(w, q) : c.fromBufferAttribute(A.color, k); bag.set(key(v, c), 1); a++; } } }
    for (const o of bake) { const A = o.geometry.attributes, I = o.geometry.index; for (let k = 0; k < I.count; k++) { v.fromBufferAttribute(A.position, I.getX(k)); c.fromBufferAttribute(A.color, I.getX(k)); hit += bag.has(key(v, c)) ? 1 : 0; b++; } }
    assert(a === b && a > 5e4, `三角形數一樣 ${a} ${b}`); assert(hit / b > 0.97, `人跟原本一樣 ${hit / b}`); console.log(`PASS 觀眾合成後跟原本一樣（${a / 3} 個三角形，點 ${bake.reduce((s, o) => s + o.geometry.attributes.position.count, 0)}／原本 ${a}）`);
  }
  // 圖檔：寬高對得上角度（圓圓的石山不會被壓扁）、單檔不超過 400 KB
  const size = (f) => { const b = fs.readFileSync(f), t = b.toString('latin1', 12, 16); return t === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : t === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [0, 0]; }, F = load(false).MAP_FAR;
  for (const [n, deg] of [['snow', F.snow.hi - F.snow.lo], ['beach', F.beach.hi - F.beach.lo], ['beach-sky', 180]]) for (const s of ['', '-s']) {
    const f = path.join(root, 'assets/img/far', n + s + '.webp'), [w, h] = size(f), kb = fs.statSync(f).size / 1024; assert(w <= 8192 && w >= 2048 && Math.abs(h / w * 360 / deg - 1) < 0.01, `${n}${s} 尺寸 ${w}×${h}`); assert(kb < 400, `${n}${s} ${kb} KB`); }
  console.log('PASS 圖檔尺寸、大小');
  const scene = read('03-z-map-scene.js'); assert.match(scene, /o\.userData\.farTex\?\.dispose\(\)/, '換場地要放掉遠景圖'); assert.match(scene, /sky\.dispose\(\)/, '算完光就丟掉的天空');
  console.log('PASS 換場地會放掉');
})().catch((e) => { console.error(e); process.exit(1); });
