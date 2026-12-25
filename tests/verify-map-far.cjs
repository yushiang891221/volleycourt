'use strict';
// 12-25 雪地、沙灘、體育館的遠景換成算好的圖（03-z-map-far.js），省三角形：不開瀏覽器，直接把三個場地蓋出來數三角形、量地面準不準、看圖檔
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..'), G = path.join(root, 'src/gym/game'), read = (f) => fs.readFileSync(path.join(G, f), 'utf8');
(async () => {
  const N = path.join(root, 'server/node_modules/three'), THREE = await import(pathToFileURL(path.join(N, 'build/three.module.js'))), { mergeGeometries } = await import(pathToFileURL(path.join(N, 'examples/jsm/utils/BufferGeometryUtils.js')));
  const src = fs.readdirSync(G).filter((f) => /^03-z-map.*\.js$/.test(f)).sort().map(read).join('\n').replace(/^const texLoader[^\n]*/m, ''), rnd = read('02-render-setup.js').match(/^function rnd32[^\n]*/m)[0];
  const load = (lite) => {
    const pen = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => k === 'createImageData' || k === 'getImageData' ? { data: new Uint8ClampedArray((a[2] ?? a[0]) * (a[3] ?? a[1]) * 4) } : String(k).startsWith('create') ? { addColorStop() {} } : k === 'measureText' ? { width: 1 } : undefined, set: (t, k, v) => (t[k] = v, true) }), asked = [];
    const g = { THREE, mergeGeometries, document: { createElement: () => { const p = pen(); return { getContext: () => p, width: 1, height: 1 }; } }, location: { search: '', hostname: 'x' }, window: {}, PHONE_VIEW: lite, LOBBY_MODE: false, state: { building: { L: 34, W: 27 }, items: [] }, PLAY: { vb: [18, 9] },
      texLoader: { load: (u, ok) => { const t = new THREE.Texture(); asked.push([u, ok]); return t; } }, canvasTex: () => { const t = new THREE.Texture(); t.anisotropy = 1; t.image = {}; return t; }, phTex: () => new THREE.Texture(), renderer: { capabilities: { getMaxAnisotropy: () => 8 }, getPixelRatio: () => 1, getDrawingBufferSize: (v) => v.set(1, 1) },
      camera: new THREE.PerspectiveCamera(), scene: new THREE.Scene(), setRealBarefoot() {}, setRealWinter() {}, setRealDirt() {}, REAL_AVS: [], itemObjs: new Map(), VM: {}, uiT: (x) => x, balls: [] };
    const F = new Function(...Object.keys(g), `${rnd}\nconst clamp = (v, a, b) => Math.max(a, Math.min(b, v));\n${src}\nreturn { B: { snow: snowBuild, beach: mapBuildBeach, arena: arenaBuild }, MAPX, MAP_FAR, mapMeshY, mapGroundY, mapShoreD, ARENA_FAR_PR };`)(...Object.values(g));
    return { ...F, asked };
  };
  const count = (o) => { let s = 0; o.traverse((q) => { if (q.isMesh) { const g = q.geometry; s += (g.index ? g.index.count : g.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); } }); return Math.round(s); };
  // 上限：換圖之前電腦 雪地 27.1 萬、沙灘 36.6 萬、體育館 22.5 萬；手機 9.4 萬、18.8 萬、2.0 萬
  for (const [lite, max] of [[false, { snow: 165e3, beach: 130e3, arena: 15e3 }], [true, { snow: 80e3, beach: 80e3, arena: 12e3 }]]) {
    const L = load(lite), got = {};
    for (const k of ['snow', 'beach', 'arena']) {
      L.MAPX.kind = k; L.MAPX.sandMat = null; L.asked.length = 0; const g = L.B[k](), n = got[k] = count(g); assert(n < max[k], `${lite ? '手機' : '電腦'} ${k} 三角形 ${n}（上限 ${max[k]}）`);
      const far = []; g.traverse((o) => { if (o.userData.farTex) far.push(o); }); assert.equal(far.length, k === 'beach' ? 2 : 1, k + ' 遠景有放');
      assert(far.every((o) => !o.visible), k + '：圖還沒到先不畫（不會黑一片）'); const urls = L.asked.filter(([u]) => u.includes('/far/')); assert(urls.length === far.length && urls.every(([u]) => u.endsWith('-s.webp') === lite && fs.existsSync(path.join(root, u))), k + ' 圖檔：' + urls.map((u) => u[0]));
      urls.forEach(([, ok]) => ok()); assert(far.every((o) => o.visible), k + '：圖到了就畫');
      for (const o of far) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i), P.getY(i), P.getZ(i)); assert(d < 575, `${k} 遠景離太遠 ${d}（鏡頭只看到 600 公尺）`); } }
      if (k === 'arena') continue;
      let e = 0, eS = 0; for (let x = -13; x <= 13; x += 0.31) for (let z = -9; z <= 9; z += 0.29) e = Math.max(e, Math.abs(L.mapMeshY(x, z) - L.mapGroundY(x, z)));
      for (let x = -24; x <= 24; x += 0.4) for (let z = -18; z <= 17; z += 0.4) eS = Math.max(eS, Math.abs(L.mapMeshY(x, z) - L.mapGroundY(x, z)));
      assert(e < (lite ? 0.06 : 0.03), `${k} 球場的地面跟算的差 ${e}`); assert(eS < (lite ? 0.3 : 0.12), `${k} 場外走得到的地面差 ${eS}`); got[k + '地面差'] = [e, eS].map((v) => +(v * 100).toFixed(1)) + ' 公分';
    }
    console.log(`PASS ${lite ? '手機' : '電腦'}：` + JSON.stringify(got));
  }
  // 圖檔：寬高對得上角度（圓圓的石山不會被壓扁）、單檔不超過 400 KB
  const size = (f) => { const b = fs.readFileSync(f), t = b.toString('latin1', 12, 16); return t === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : t === 'VP8 ' ? [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff] : [0, 0]; }, F = load(false).MAP_FAR;
  for (const [n, deg] of [['snow', F.snow.hi - F.snow.lo], ['beach', F.beach.hi - F.beach.lo], ['arena', F.arena.hi - F.arena.lo], ['beach-sky', 180]]) for (const s of ['', '-s']) {
    const f = path.join(root, 'assets/img/far', n + s + '.webp'), [w, h] = size(f), kb = fs.statSync(f).size / 1024; assert(w <= 8192 && w >= 2048 && Math.abs(h / w * 360 / deg - 1) < 0.01, `${n}${s} 尺寸 ${w}×${h}`); assert(kb < 400, `${n}${s} ${kb} KB`); }
  console.log('PASS 圖檔尺寸、大小');
  const scene = read('03-z-map-scene.js'); assert.match(scene, /o\.userData\.farTex\?\.dispose\(\)/, '換場地要放掉遠景圖'); assert.match(scene, /sky\.dispose\(\)/, '算完光就丟掉的天空');
  console.log('PASS 換場地會放掉');
})().catch((e) => { console.error(e); process.exit(1); });
