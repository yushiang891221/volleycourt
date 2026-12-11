// ---------------------------------------------------------------- 比賽地圖（2026-12-11 使用者：「比賽地圖 想要做沙灘上、草地上、田裡面的地圖」「先從沙灘上的」）
// 球館照樣建（物理、牆、站位、伺服器都不變），開了地圖就把館的牆、天花、館內擺設藏起來，換成戶外場景。
// 球的物理照舊有「牆」（館的外圍 34×27 m）和 9 m 天花板：牆的位置放一圈廣告圍板，看起來像沙灘賽場的圍板。
// 原型：網址 ?map=beach 才會開，之後再決定玩家怎麼選地圖。
const MAPX = { kind: null, g: null, save: null, t: 0, sea: null, seaU: null, sandMat: null, marks: new Map() };
const MAP_HIDE = new Set(['water', 'speaker', 'clock', 'plant', 'camera', 'scoreboard']);   // 室內才有的擺設；網、裁判台、板凳、球車、垃圾桶留著
const MAP_SUN = new THREE.Vector3(-0.42, 0.62, -0.66).normalize();   // 下午的太陽，在海那一邊偏左（看海是逆光、波光）
function mapWanted() { if (LOBBY_MODE) return null; const k = new URLSearchParams(location.search).get('map'); return k === 'beach' ? k : null; }

// 不會重複的平滑雜訊（地形、沙地深淺用）
function mapHash(x, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function mapVN(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), tx = x - ix, tz = z - iz, sx = tx * tx * (3 - 2 * tx), sz = tz * tz * (3 - 2 * tz);
  const a = mapHash(ix, iz), b = mapHash(ix + 1, iz), c = mapHash(ix, iz + 1), d = mapHash(ix + 1, iz + 1);
  return (a * (1 - sx) + b * sx) * (1 - sz) + (c * (1 - sx) + d * sx) * sz;
}
// 可以無縫重複的雜訊（貼圖用）：oct＝[[格數, 強度]…]
function mapTileNoise(N, oct, seed) {
  const r = rnd32(seed), out = new Float32Array(N * N);
  for (const [g, amp] of oct) {
    const v = new Float32Array(g * g); for (let i = 0; i < v.length; i++) v[i] = r();
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * g, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), r0 = (iy % g) * g, r1 = ((iy + 1) % g) * g;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * g, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), c0 = ix % g, c1 = (ix + 1) % g;
        out[y * N + x] += amp * ((v[r0 + c0] * (1 - sx) + v[r0 + c1] * sx) * (1 - sy) + (v[r1 + c0] * (1 - sx) + v[r1 + c1] * sx) * sy);
      }
    }
  }
  return out;
}
function mapNormalFrom(h, N, k) {   // 高度 → 法線貼圖
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), img = x.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) {
    const dx = (h[y * N + ((i + 1) % N)] - h[y * N + ((i - 1 + N) % N)]) * k, dy = (h[((y + 1) % N) * N + i] - h[((y - 1 + N) % N) * N + i]) * k, l = Math.hypot(dx, dy, 1), o = (y * N + i) * 4;
    d[o] = (-dx / l * 0.5 + 0.5) * 255; d[o + 1] = (dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
// 沙子：細顆粒＋風吹的小波紋＋一點貝殼碎屑；一張 2.5 m
function mapSandTex() {
  const N = 512, h = mapTileNoise(N, [[4, 0.3], [16, 0.25], [64, 0.2], [256, 0.12], [512, 0.13]], 11), r = rnd32(12);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] += 0.07 * Math.sin(2 * Math.PI * (5 * x / N + 2 * y / N) + h[i] * 5); }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) {
    let k = 0.9 + 0.36 * (h[i] - 0.5) + (r() - 0.5) * 0.12, cr = 232, cg = 190, cb = 128;   // 使用者：沙子太淺 → 金黃一點
    const s = r(); if (s < 0.012) { cr = 150; cg = 128; cb = 104; } else if (s < 0.022) { cr = 255; cg = 250; cb = 240; k = 1; }
    d[i * 4] = Math.min(255, cr * k); d[i * 4 + 1] = Math.min(255, cg * k); d[i * 4 + 2] = Math.min(255, cb * k); d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return { map, nor: mapNormalFrom(h, N, 14) };
}
// 海浪：整數頻率的正弦波疊起來（才能無縫重複）
function mapWaveTex() {
  const N = 256, h = new Float32Array(N * N), r = rnd32(21), W = [];
  for (let k = 0; k < 14; k++) W.push([Math.round((r() - 0.3) * 8) || 1, Math.round((r() - 0.5) * 8), r() * 6.28, 1 / (1 + k * 0.35)]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [a, b, p, w] of W) s += w * Math.sin(2 * Math.PI * (a * x + b * y) / N + p); h[y * N + x] = s; }
  return mapNormalFrom(h, N, 0.9);
}
// 天空：上深下淺的藍＋太陽光暈＋低空的雲（等距柱狀投影，跟 three.js 背景的對應方式一樣）
function mapSkyTex() {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const top = new THREE.Color('#2F7FD8'), hor = new THREE.Color('#D7ECF6'), low = new THREE.Color('#BFD8E2'), col = new THREE.Color();
  for (let y = 0; y < H; y++) {
    const e = (0.5 - (y + 0.5) / H) * Math.PI;
    if (e >= 0) col.copy(hor).lerp(top, Math.pow(Math.sin(e), 0.5)); else col.copy(hor).lerp(low, Math.min(1, -e * 6));
    c.fillStyle = '#' + col.getHexString(); c.fillRect(0, y, W, 1);
  }
  const at = (d) => [(Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * W, (0.5 - Math.asin(d.y) / Math.PI) * H];
  const r = rnd32(31);
  for (let i = 0; i < 70; i++) {   // 雲：一團一團扁扁的
    const u = r() * W, v = H * (0.5 - (0.02 + r() * 0.16)), n = 4 + Math.floor(r() * 6), s = 30 + r() * 70;
    for (let j = 0; j < n; j++) {
      const x = u + (r() - 0.5) * s * 3, y = v + (r() - 0.5) * s * 0.35, rr = s * (0.5 + r() * 0.7);
      const g = c.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      for (const wrap of [-W, 0, W]) { c.save(); c.translate(wrap, 0); c.translate(x, y); c.scale(1, 0.38); c.translate(-x, -y); c.fillStyle = g; c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill(); c.restore(); }   // 左右接縫處也畫，天空才不會有一條直線
    }
  }
  const [sx, sy] = at(MAP_SUN);
  for (const [rad, a] of [[420, 0.35], [120, 0.6], [22, 1]]) { const g = c.createRadialGradient(sx, sy, 0, sx, sy, rad); g.addColorStop(0, `rgba(255,250,232,${a})`); g.addColorStop(1, 'rgba(255,250,232,0)'); c.fillStyle = g; c.fillRect(sx - rad, sy - rad, rad * 2, rad * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
// 圍板廣告：四種配色（Play One 海報風：橘紅、青綠、球黃、深藍）排成一張圖
function mapBoardTex() {
  const W = 1024, Hh = 300, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh * 4; const c = cv.getContext('2d');
  const sets = [['#F0532D', '#FFFFFF', 'PLAY ONE'], ['#15B3A3', '#FFFFFF', 'PLAYONE.FYI'], ['#F7C23A', '#1C2A4A', 'PLAY ONE'], ['#1C2A4A', '#F7C23A', 'BEACH CUP']];
  sets.forEach(([bg, fg, txt], i) => {
    const y = i * Hh; c.fillStyle = bg; c.fillRect(0, y, W, Hh);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.moveTo(W * 0.62, y); c.lineTo(W * 0.78, y); c.lineTo(W * 0.68, y + Hh); c.lineTo(W * 0.52, y + Hh); c.fill();
    c.fillStyle = fg; c.font = `italic 900 ${Hh * 0.5}px Impact, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W / 2, y + Hh * 0.54, W * 0.86);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
// 棕櫚葉：中間葉脈、兩邊一條一條的細葉（透明裁切）
function mapLeafTex() {
  const W = 128, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rnd32(41);
  c.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const t = i / 64, y = 8 + t * (H - 16), len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) * (0.85 + r() * 0.15);
    const g = Math.round(95 + t * 60 + r() * 20), col = `rgb(${Math.round(40 + t * 70)},${g},${Math.round(30 + t * 10)})`;
    c.strokeStyle = col; c.lineWidth = 3.2;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * len * 0.5, y + 6, W / 2 + s * len, y + 22 + r() * 6); c.stroke(); }
  }
  c.strokeStyle = '#6E8A34'; c.lineWidth = 4; c.beginPath(); c.moveTo(W / 2, 4); c.lineTo(W / 2, H - 4); c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 收集零件：全部轉成不共用頂點＋頂點顏色，最後併成一件（少畫幾次）
function mapCol(geo, color, m) {
  const g = (geo.index ? geo.toNonIndexed() : geo); if (m) g.applyMatrix4(m);
  g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = new THREE.Color(color);
  for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const mapM4 = (x, y, z, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
function mapBox(list, w, h, d, color, x, y, z, ry = 0, rx = 0) { list.push(mapCol(new THREE.BoxGeometry(w, h, d), color, mapM4(x, y, z, ry, rx))); }
function mapCyl(list, r1, r2, h, color, x, y, z, seg = 8) { list.push(mapCol(new THREE.CylinderGeometry(r1, r2, h, seg), color, mapM4(x, y + h / 2, z))); }

// 海岸線（2026-12-11 使用者：「海想要做漂亮一點、近一點，打的時候也可以看到海」）：
//   海在球場一側（z 負，離圍網只有 7 m）而且繞到球場一端（x 正）後面——站在場上往遠處看、往旁邊看都看得到海
//   海邊那兩側不放圍板，改成看得穿的擋球網（物理的牆還在，球撞網彈回來也合理）
const MAP_SEA_Y = -0.12;
function mapShoreZ(x) { const u = Math.max(0, x - 12); return -21 + u * u * 0.12; }   // 球場那一端（x 正）擋球網後面 8 m 就是海
function mapShoreD(x, z) { const s = Math.max(0, x - 12) * 0.24; return (z - mapShoreZ(x)) / Math.sqrt(1 + s * s); }   // 離海岸線多遠（正＝岸上、負＝海裡），大約值
function mapGroundY(x, z) {
  const d = mapShoreD(x, z);
  if (d < 0) return MAP_SEA_Y + 0.03 + d * 0.08;   // 海底：越往外越深
  const out = Math.max(Math.abs(x) - 19, z > 0 ? z - 21 : -z - 16, 0), n = mapVN(x * 0.07, z * 0.07), n2 = mapVN(x * 0.21 + 40, z * 0.21);
  const dune = Math.min(1, out / 9) ** 2 * (0.4 + 1.9 * n + 0.4 * n2) + 0.1 * n2 * Math.min(1, out / 3);
  return Math.min(dune - 0.03, MAP_SEA_Y + 0.03 + d * 0.045);   // 場地附近比 0 低 3 cm，上面再鋪一層細的場地沙（mapBuildCourtSand）
}
// 場地這一塊的細沙：有踩過、刮過的起伏（使用者：「沙子有點太平」）；高低只在 -3～+1.5 cm，球、人的物理還是照平地算
const MAP_CS = { hx: 18.6, hz: 15.2 };
function mapCourtSandY(x, z) {
  const inC = Math.abs(x) < 10.5 && Math.abs(z) < 6 ? 1.25 : 1;   // 場內踩得比較亂
  let h = -0.006 + inC * (0.024 * (mapVN(x * 0.55 + 3, z * 0.55) - 0.5) + 0.012 * (mapVN(x * 2.1, z * 2.1 + 9) - 0.5) + 0.006 * (mapVN(x * 6.5 + 5, z * 6.5) - 0.5));
  h = Math.max(-0.03, Math.min(0.015, h));
  const e = Math.max(0, Math.min(1, Math.min(MAP_CS.hx - Math.abs(x), MAP_CS.hz - Math.abs(z)) / 1.2));   // 邊緣降回大地面的高度
  return -0.03 + (h + 0.03) * e;
}
function mapSandColor(x, z, col, i) {
  const k = 0.93 + 0.12 * mapVN(x * 0.05 + 7, z * 0.05) + 0.06 * mapVN(x * 0.4, z * 0.4), d = mapShoreD(x, z), wet = Math.max(0, Math.min(1, 1 - d / 3));   // 靠海 3 m 內是濕沙
  col[i * 3] = k * (1 - 0.36 * wet); col[i * 3 + 1] = k * (1 - 0.38 * wet); col[i * 3 + 2] = k * (1 - 0.34 * wet);
}
function mapSandMat(sand) {
  if (MAPX.sandMat) return MAPX.sandMat;
  const m = new THREE.MeshStandardMaterial({ map: sand.map, normalMap: sand.nor, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.96, envMapIntensity: 0.3 });
  // 貼圖用世界座標鋪（大地面、場地細沙兩塊接得起來）：uv 直接算成 x／2.5、z／2.5
  return (MAPX.sandMat = m);
}
function mapGroundGeo(w, d, sx, sz, cz, hfn) {
  const geo = new THREE.PlaneGeometry(w, d, sx, sz); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, cz);
  const p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, hfn(x, z)); uv.setXY(i, x / 2.5, -z / 2.5); mapSandColor(x, z, col, i); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
}
function mapBuildGround(sand) {
  const m = mapSandMat(sand);
  const big = new THREE.Mesh(mapGroundGeo(900, 460, 300, 160, 80, mapGroundY), m);
  const fine = new THREE.Mesh(mapGroundGeo(MAP_CS.hx * 2, MAP_CS.hz * 2, 150, 122, 0, mapCourtSandY), m);
  for (const o of [big, fine]) { o.receiveShadow = true; o.userData.noPick = true; o.raycast = () => {}; }
  return [big, fine];
}
// 海：岸邊淺水透明看得到沙、越往外越藍；水面有慢慢湧上岸的浪、兩層方向不同的波紋，岸邊一條會一進一退的白浪花
function mapFoamTex() {
  const N = 256, h = mapTileNoise(N, [[8, 0.5], [32, 0.35], [128, 0.15]], 81), cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, (h[i] - 0.42) * 4)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function mapBuildSea() {
  const geo = new THREE.PlaneGeometry(1400, 1000, 280, 170); geo.rotateX(-Math.PI / 2); geo.translate(0, MAP_SEA_Y, -200);
  const p = geo.attributes.position, col = new Float32Array(p.count * 4), sh = new Float32Array(p.count), c = new THREE.Color();
  const A = new THREE.Color('#6FE0D6'), B = new THREE.Color('#1E9FBA'), C = new THREE.Color('#0B4E7C');
  for (let i = 0; i < p.count; i++) {
    const d = mapShoreD(p.getX(i), p.getZ(i)), t = Math.max(0, Math.min(1, -d / 40)); sh[i] = d;
    if (t < 0.25) c.copy(A).lerp(B, t / 0.25); else c.copy(B).lerp(C, Math.min(1, (t - 0.25) / 0.75));
    col.set([c.r, c.g, c.b, 0.42 + 0.58 * Math.min(1, t / 0.3)], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4)); geo.setAttribute('aShore', new THREE.BufferAttribute(sh, 1));
  const nor = mapWaveTex(); nor.repeat.set(1400 / 7, 1000 / 7);
  const U = { uT: { value: 0 }, uFoam: { value: mapFoamTex() } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.05, metalness: 0.02, normalMap: nor, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.15 });
  m.customProgramCacheKey = () => 'mapSea';
  m.onBeforeCompile = (sh0) => {
    Object.assign(sh0.uniforms, U);
    sh0.vertexShader = 'uniform float uT;\nattribute float aShore;\nvarying float vShore;\nvarying vec2 vXZ;\n' + sh0.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vShore = aShore; vXZ = position.xz;
      float far = clamp(-aShore / 25.0, 0.0, 1.0);
      transformed.y += (0.05 * sin(dot(position.xz, vec2(0.09, 0.33)) + uT * 1.1) + 0.03 * sin(dot(position.xz, vec2(-0.27, 0.17)) + uT * 1.7)) * (0.5 + 0.5 * far);`);
    sh0.fragmentShader = 'uniform float uT;\nuniform sampler2D uFoam;\nvarying float vShore;\nvarying vec2 vXZ;\n' + sh0.fragmentShader
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = normalize( ( texture2D( normalMap, vNormalMapUv + uT * vec2( 0.010, 0.016 ) ).xyz * 2.0 - 1.0 ) + ( texture2D( normalMap, vNormalMapUv * 1.63 + uT * vec2( -0.013, 0.007 ) ).xyz * 2.0 - 1.0 ) );')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float sw = vShore + 0.9 * sin(uT * 0.55);
      float band = smoothstep(-3.4, -0.6, sw) * (1.0 - smoothstep(-0.2, 0.6, sw));
      float sw2 = vShore + 7.0 - 4.0 * fract(uT * 0.07);
      float band2 = 0.5 * smoothstep(-1.2, 0.0, sw2) * (1.0 - smoothstep(0.0, 0.9, sw2));
      float fp = texture2D(uFoam, vXZ * 0.22 + vec2(uT * 0.01, 0.0)).r;
      float foam = clamp((band + band2) * (0.35 + fp), 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam * 0.9);
      diffuseColor.a = max(diffuseColor.a, foam);`);
  };
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.renderOrder = -1;
  MAPX.sea = nor; MAPX.seaU = U;
  return [mesh];
}
// 棕櫚樹：一棵彎的樹幹（一節一節）＋一圈下垂的葉子＋椰子；兩種彎法，全部用 InstancedMesh 畫
function mapPalmGeo(lean, h) {
  const trunk = [], leaves = [], seg = 12, up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const at = (t) => new THREE.Vector3(lean * t * t, h * t, 0);
  for (let i = 0; i < seg; i++) {
    const a = at(i / seg), b = at((i + 1) / seg), len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a).normalize();
    const r0 = 0.24 - 0.09 * (i / seg), r1 = 0.24 - 0.09 * ((i + 1) / seg);
    const geo = new THREE.CylinderGeometry(r1 * 0.9, r0 * 1.04, len * 1.02, 9, 1, true);
    q.setFromUnitVectors(up, dir); trunk.push(mapCol(geo, i % 2 ? '#7E6145' : '#8E7050', new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1))));
  }
  const T = at(1);
  trunk.push(mapCol(new THREE.SphereGeometry(0.22, 10, 8), '#6F6A35', mapM4(T.x, T.y - 0.05, T.z)));
  for (let k = 0; k < 4; k++) trunk.push(mapCol(new THREE.SphereGeometry(0.12, 8, 6), '#7A6A2A', mapM4(T.x + Math.cos(k * 1.7) * 0.2, T.y - 0.25, T.z + Math.sin(k * 1.7) * 0.2)));
  const n = 11, rows = 12, L = 3.4;
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * Math.PI * 2 + Math.sin(k * 2.3) * 0.2, rise = 0.55 + 0.35 * Math.sin(k * 1.9), Lk = L * (0.8 + 0.25 * Math.abs(Math.sin(k * 3.1)));
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, w = 0.62 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05)), x = t * Lk, y = rise * x - 0.55 * x * x / Lk * 1.6;
      for (const s of [-1, 0, 1]) { pos.push(x, y + (s === 0 ? 0.1 * w : -0.05 * w), s * w); uv.push((s + 1) / 2, t); }
    }
    for (let j = 0; j < rows; j++) for (let s = 0; s < 2; s++) { const a = j * 3 + s, b = a + 1, c = a + 3, d = a + 4; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    g.applyMatrix4(mapM4(T.x, T.y, T.z, ang)); leaves.push(g);
  }
  return { trunk: mergeGeometries(trunk, false), leaves: mergeGeometries(leaves, false) };
}
function mapBuildPalms() {
  const spots = [];
  for (let x = -15; x <= 15; x += 5.2) spots.push([x + Math.sin(x) * 1.2, 23 + Math.cos(x * 1.3) * 2]);
  for (const s of [-1, 1]) for (const [dx, z] of [[24, -18], [27, -9], [23, 1], [29, 8], [25, 15], [33, -2], [36, 12], [31, -24], [40, -14]]) spots.push([s * dx + Math.sin(z) * 0.8, z]);
  for (const [x, z] of [[-12, 31], [6, 33], [18, 29], [-26, 27], [28, 26], [-40, 22], [44, 20]]) spots.push([x, z]);
  for (let i = spots.length - 1; i >= 0; i--) if (mapShoreD(spots[i][0], spots[i][1]) < 4) spots.splice(i, 1);   // 海裡、浪打得到的地方不種
  const vars = [mapPalmGeo(1.6, 7.2), mapPalmGeo(-1.1, 8.6)], tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const lm = new THREE.MeshStandardMaterial({ map: mapLeafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.6 });
  const out = [];
  vars.forEach((v, vi) => {
    const mine = spots.filter((_, i) => i % 2 === vi), T = new THREE.InstancedMesh(v.trunk, tm, mine.length), Lf = new THREE.InstancedMesh(v.leaves, lm, mine.length);
    mine.forEach(([x, z], i) => { const m = mapM4(x, mapGroundY(x, z) - 0.1, z, mapHash(i * 7 + vi, 3) * Math.PI * 2, 0, 0, 0.85 + mapHash(i, vi + 9) * 0.35); T.setMatrixAt(i, m); Lf.setMatrixAt(i, m); });
    for (const o of [T, Lf]) { o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }
  });
  return out;
}
// 圍板（館的牆的位置）、看台、遮陽傘、躺椅、救生員塔、遠方小島
function mapBuildProps(hw, hd) {
  const P = [], fronts = [], uv = (g, row) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, (3 - row + a.getY(i)) / 4); return g; };
  let n = 0;
  const run = (x1, z1, x2, z2) => {   // 一邊的圍板：一塊約 3.4 m，往外斜 12 度
    const len = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.round(len / 3.4)), seg = len / k;
    let nx = -(z2 - z1) / len, nz = (x2 - x1) / len; if (nx * (x1 + x2) + nz * (z1 + z2) > 0) { nx = -nx; nz = -nz; }   // 往館內的方向
    for (let i = 0; i < k; i++) {
      const t = (i + 0.5) / k, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t, tilt = -0.21, ry = Math.atan2(nx, nz);
      const back = new THREE.Matrix4().compose(new THREE.Vector3(x - nx * 0.12, 0.5, z - nz * 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
      P.push(mapCol(new THREE.BoxGeometry(seg - 0.04, 1.0, 0.05), '#2A3348', back));
      const f = uv(new THREE.PlaneGeometry(seg - 0.06, 0.96), n++ % 4); f.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x - nx * 0.12 + nx * 0.03, 0.5, z - nz * 0.12 + nz * 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)));
      fronts.push(f);
    }
  };
  run(-hw, hd, hw, hd); run(-hw, -hd, -hw, hd);   // 看台那邊、沒有海那一端放圍板
  // 海那兩側：4 m 高的擋球網（細網看得穿，看得到海），每 4 m 一根桿子
  const nets = [], net = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), k = Math.max(1, Math.round(len / 4)), H = 4, ux = (x2 - x1) / len, uz = (z2 - z1) / len, ox = Math.abs(x1 - x2) < 1e-3 ? Math.sign(x1) * 0.15 : 0, oz = Math.abs(z1 - z2) < 1e-3 ? Math.sign(z1) * 0.15 : 0;   // 往牆外退 15 cm
    for (let i = 0; i <= k; i++) mapCyl(P, 0.045, 0.05, H + 0.15, '#8A949E', x1 + ux * len * i / k + ox, 0, z1 + uz * len * i / k + oz, 8);
    mapBox(P, len, 0.03, 0.03, '#59626B', (x1 + x2) / 2 + ox, H, (z1 + z2) / 2 + oz, Math.atan2(-uz, ux));
    const g = new THREE.PlaneGeometry(len, H); g.translate(0, H / 2, 0); g.applyMatrix4(mapM4((x1 + x2) / 2 + ox, 0, (z1 + z2) / 2 + oz, Math.atan2(-uz, ux)));
    const a = g.attributes.uv; for (let j = 0; j < a.count; j++) a.setXY(j, a.getX(j) * len / 0.5, a.getY(j) * H / 0.5);   // 一格貼圖 0.5 m
    nets.push(g);
  };
  net(-hw, -hd, hw, -hd); net(hw, -hd, hw, hd);
  // 看台（海的對面）：六階鋁架＋彩色座椅
  for (let s = 0; s < 6; s++) {
    const z = hd + 1.2 + s * 0.85, y = s * 0.45;
    mapBox(P, 22, 0.08, 0.85, '#C9D0D8', 0, y + 0.42, z);
    mapBox(P, 22, 0.42, 0.06, '#9AA4AF', 0, y + 0.21, z - 0.42);
    for (let i = 0; i < 26; i++) mapBox(P, 0.5, 0.14, 0.42, s % 2 ? (i % 2 ? '#15B3A3' : '#F7C23A') : (i % 2 ? '#F0532D' : '#FFFFFF'), -10.6 + i * 0.85, y + 0.53, z + 0.05);
  }
  for (const x of [-11, -5.5, 0, 5.5, 11]) mapBox(P, 0.08, 3.1, 0.08, '#7D8792', x, 1.55, hd + 1.2 + 5 * 0.85 + 0.4);
  mapBox(P, 22.2, 0.06, 0.06, '#7D8792', 0, 3.1, hd + 1.2 + 5 * 0.85 + 0.4);
  // 遮陽傘＋躺椅（海邊）
  const r = rnd32(61);
  for (let i = 0; i < 8; i++) {
    const x = -36 + i * 6.4 + (r() - 0.5) * 2, z = -15.2 - r() * 2.4, y = mapGroundY(x, z), cols = [['#F0532D', '#FFFFFF'], ['#15B3A3', '#FFFFFF'], ['#F7C23A', '#1C2A4A']][i % 3];
    mapCyl(P, 0.03, 0.03, 2.3, '#E9E4DA', x, y, z, 6);
    const cone = new THREE.ConeGeometry(1.25, 0.45, 12, 1, true).toNonIndexed(); cone.translate(0, 2.25, 0);
    const pc = mapCol(cone, '#FFFFFF', mapM4(x, y, z, 0, 0.12 * (r() - 0.5))), ca = pc.attributes.color, pa = pc.attributes.position;
    for (let v = 0; v < pa.count; v += 3) { const ang = Math.atan2(pa.getZ(v) + pa.getZ(v + 1) + pa.getZ(v + 2) - 3 * z, pa.getX(v) + pa.getX(v + 1) + pa.getX(v + 2) - 3 * x), cc = new THREE.Color(cols[Math.floor((ang + Math.PI) / (Math.PI * 2) * 12) % 2]); for (let k = 0; k < 3; k++) ca.setXYZ(v + k, cc.r, cc.g, cc.b); }
    P.push(pc);
    for (const s of [-1, 1]) { const lx = x + s * 0.75, ry = (r() - 0.5) * 0.3; mapBox(P, 0.62, 0.1, 1.8, '#FFFFFF', lx, y + 0.3, z + 0.2, ry); mapBox(P, 0.62, 0.1, 0.7, '#FFFFFF', lx, y + 0.55, z + 1.25, ry, -0.9); for (const dz of [-0.75, 0.75]) mapBox(P, 0.56, 0.25, 0.05, '#B8B2A8', lx, y + 0.12, z + 0.2 + dz, ry); }
  }
  // 救生員塔
  { const x = -43, z = -17.2, y = mapGroundY(x, z); for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) mapBox(P, 0.12, 2.4, 0.12, '#F2EDE4', x + dx, y + 1.2, z + dz); mapBox(P, 2.2, 0.12, 2.2, '#F2EDE4', x, y + 2.4, z); mapBox(P, 2.0, 1.2, 2.0, '#E4483A', x, y + 3.05, z); mapBox(P, 2.5, 0.12, 2.5, '#FFFFFF', x, y + 3.75, z); mapBox(P, 0.8, 0.08, 2.6, '#D9CFC0', x, y + 1.1, z + 2.0, 0, 0.75); }
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.6 }));
  props.castShadow = props.receiveShadow = true; props.raycast = () => {};
  const boards = new THREE.Mesh(mergeGeometries(fronts, false), new THREE.MeshStandardMaterial({ map: mapBoardTex(), roughness: 0.55, envMapIntensity: 0.5 }));
  boards.receiveShadow = true; boards.raycast = () => {};
  // 遠方的小島（霧裡淡淡的）
  const isle = [];
  for (const [x, z, sx, sy, sz] of [[-180, -420, 90, 22, 40], [-110, -440, 50, 14, 26], [150, -470, 120, 30, 45], [260, -430, 60, 12, 30]]) isle.push(mapCol(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4F7F63', new THREE.Matrix4().compose(new THREE.Vector3(x, MAP_SEA_Y - 0.5, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))));
  const isles = new THREE.Mesh(mergeGeometries(isle, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); isles.raycast = () => {};
  const nc = document.createElement('canvas'); nc.width = nc.height = 64; const nx2 = nc.getContext('2d'); nx2.strokeStyle = 'rgba(25,28,32,0.85)'; nx2.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) { nx2.beginPath(); nx2.moveTo(i * 16 + 0.8, 0); nx2.lineTo(i * 16 + 0.8, 64); nx2.moveTo(0, i * 16 + 0.8); nx2.lineTo(64, i * 16 + 0.8); nx2.stroke(); }
  const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const netMesh = new THREE.Mesh(mergeGeometries(nets, false), new THREE.MeshStandardMaterial({ map: nt, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1 })); netMesh.raycast = () => {};
  return [props, boards, isles, netMesh];
}
function mapBuildBeach() {
  const g = new THREE.Group(); g.userData.mapScene = true;
  const { L, W } = state.building, sand = mapSandTex();
  g.add(...mapBuildGround(sand), ...mapBuildSea(), ...mapBuildPalms(), ...mapBuildProps(L / 2, W / 2));
  MAPX.sand = sand;
  return g;
}
// 燈光、天空、霧：記下室內的設定，換成戶外
function mapLight(on) {
  if (on) {
    if (!MAPX.save) MAPX.save = { bg: scene.background, env: scene.environment, fog: scene.fog, hemi: [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity], sun: [sun.color.getHex(), sun.intensity, sun.position.clone()], fill: fill.intensity };
    const sky = MAPX.sky || (MAPX.sky = mapSkyTex());
    scene.background = sky;
    if (!MAPX.env) { const pm = new THREE.PMREMGenerator(renderer); MAPX.env = pm.fromEquirectangular(sky).texture; pm.dispose(); }
    scene.environment = MAPX.env;
    scene.fog = new THREE.Fog('#CFE5F0', 140, 580);
    hemi.color.set('#CFE6FF'); hemi.groundColor.set('#D8C29A'); hemi.intensity = 1.0;
    sun.color.set('#FFF1DA'); sun.intensity = 2.6; sun.position.copy(MAP_SUN).multiplyScalar(70);
    fill.intensity = 0.3; ground.visible = false;
  } else if (MAPX.save) {
    const s = MAPX.save; scene.background = s.bg; scene.environment = s.env; scene.fog = s.fog;
    hemi.color.setHex(s.hemi[0]); hemi.groundColor.setHex(s.hemi[1]); hemi.intensity = s.hemi[2];
    sun.color.setHex(s.sun[0]); sun.intensity = s.sun[1]; sun.position.copy(s.sun[2]); fill.intensity = s.fill; ground.visible = true; MAPX.save = null;
  }
}
// 場線（使用者：「沙灘上的界外線有一點違和」）：不畫在地上，改成真的藍色織帶——5 cm 寬、壓在沙上跟著起伏、一點點彎，四個角有固定釘
//   三米線（使用者：「沙灘要怎麼分前後排」）：正式沙灘排球沒有三米線；遊戲規則還用得到，改成耙出來的一條淺沙溝＋邊線外插兩支橘色小旗
function mapCourtMarks(it) {
  const r = ((it.rot || 0) * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r), W = (lx, lz) => [it.x + lx * cs + lz * sn, it.z - lx * sn + lz * cs];
  const [pw, pd] = PLAY.vb, hx = pw / 2, hz = pd / 2, rnd = rnd32(91), pos = [], idx = [], g = new THREE.Group();
  const strip = (ax, az, bx, bz) => {   // 一條織帶：每 25 cm 一節，左右微微彎
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 0.25), ux = (bx - ax) / len, uz = (bz - az) / len, w = 0.025, base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n, wig = (i === 0 || i === n) ? 0 : (rnd() - 0.5) * 0.012, lx = ax + (bx - ax) * t - uz * wig, lz = az + (bz - az) * t + ux * wig;
      for (const sgn of [-1, 1]) { const [x, z] = W(lx - uz * w * sgn, lz + ux * w * sgn); pos.push(x, mapCourtSandY(x, z) + 0.007, z); }
      if (i) { const k = base + (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  };
  strip(-hx, -hz, hx, -hz); strip(-hx, hz, hx, hz); strip(-hx, -hz - 0.025, -hx, hz + 0.025); strip(hx, -hz - 0.025, hx, hz + 0.025);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const rib = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#1E62C8', roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  rib.receiveShadow = true; rib.raycast = () => {}; g.add(rib);
  const P = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [x, z] = W(sx * hx, sz * hz); mapBox(P, 0.16, 0.025, 0.16, '#173F7A', x, mapCourtSandY(x, z) + 0.012, z, r); mapCyl(P, 0.018, 0.018, 0.05, '#E9EEF4', x, mapCourtSandY(x, z), z, 6); }   // 角釘
  for (const lx of [-3, 3]) for (const sz of [-1, 1]) {   // 三米線位置：邊線外 50 cm 一支橘色小旗
    const [x, z] = W(lx, sz * (hz + 0.5)), y = mapCourtSandY(x, z);
    mapCyl(P, 0.012, 0.012, 0.75, '#F2F2F2', x, y - 0.1, z, 6);
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.62, 0, 0, 0.45, 0, 0.26, 0.535, 0, 0, 0.45, 0, 0, 0.62, 0, 0.26, 0.535, 0], 3)); f.computeVertexNormals();   // 正反兩面
    P.push(mapCol(f, '#FF7A2F', mapM4(x, y, z, r + (sz > 0 ? 0 : Math.PI))));
  }
  const pm = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); pm.castShadow = pm.receiveShadow = true; pm.raycast = () => {}; g.add(pm);
  // 三米線的沙溝：相乘畫上去（中間深、兩邊淡，沿著線有一點斷斷續續）
  const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, ...FLOOR_PO,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main() { float p = exp(-pow((vUv.x - 0.5) * 4.2, 2.0)); float b = 0.7 + 0.3 * sin(vUv.y * 131.0) * sin(vUv.y * 47.0 + 1.3); gl_FragColor = vec4(vec3(1.0 - 0.3 * p * b), 1.0); }' });
  for (const lx of [-3, 3]) {
    const gg = new THREE.PlaneGeometry(0.16, pd, 1, 1).rotateX(-Math.PI / 2), [x, z] = W(lx, 0), m = new THREE.Mesh(gg, gm);
    m.position.set(x, 0.02, z); m.rotation.y = r; m.renderOrder = 1; m.raycast = () => {}; g.add(m);
  }
  return g;
}
// 館每次重建（buildBuilding／renderItems）完都再套一次：藏牆和室內擺設、室內球場地板藏起來、換成織帶場線
function mapAfterBuild() {
  const kind = MAPX.kind ?? (MAPX.kind = mapWanted() || '');
  if (!kind) return;
  if (typeof BATCH !== 'undefined' && BATCH.on) batchOff();   // 下一格會照新的顯示狀態重新合併
  if (!MAPX.g) { MAPX.g = mapBuildBeach(); scene.add(MAPX.g); mapLight(true); }
  buildingGroup.visible = false; zonesGroup.visible = false;
  const keep = new Set();
  for (const it of state.items) {
    const g = itemObjs.get(it.id); if (!g) continue;
    if (MAP_HIDE.has(it.type)) { g.visible = false; continue; }
    if (CAT[it.type]?.court !== 'vb') continue;
    g.traverse((o) => { if (o.userData.ink || o.userData.courtFloor) o.visible = false; });   // 室內球場的地板和外圍描邊線
    const key = `${it.id}|${it.x}|${it.z}|${it.rot}`; keep.add(key);
    if (!MAPX.marks.has(key)) { const m = mapCourtMarks(it); MAPX.g.add(m); MAPX.marks.set(key, m); }
  }
  for (const [k, m] of MAPX.marks) if (!keep.has(k)) { MAPX.g.remove(m); m.traverse((o) => o.geometry?.dispose()); MAPX.marks.delete(k); }
}
function mapStep(dt) {
  if (!MAPX.g) return;
  MAPX.t += dt;
  if (MAPX.seaU) MAPX.seaU.uT.value = MAPX.t;
  if (MAPX.kind === 'beach') { const now = performance.now(); mapSandTick(now); mapSandParts(dt); mapAmbTick(now); }
}
// ---------------------------------------------------------------- 沙灘才有的效果（2026-12-11 使用者選：球落地噴沙、撲救噴沙、沙地腳印、沙地腳步聲；玩法不變）
//   全部只在自己電腦畫／放（不多傳任何連線訊息），看得到的人（自己、電腦、連線的人）都會有
//   痕跡（腳印、球砸的凹洞、撲救的拖痕）用「相乘」畫在沙上：貼圖白色＝不變、越深＝沙被壓下去的陰影；慢慢淡回白色
const SAND = { steps: new Map(), dives: new Map(), feet: null, holes: null, drags: null, parts: [], sndT: 0, w: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), amb: null, gullT: 0, dot: null };
const MAP_SAND_SND = new Set(['floor', 'land', 'squeak', 'step', 'slide']);
function mapSandDecalTex(kind) {
  const W = kind === 'foot' ? 64 : 128, H = kind === 'foot' ? 160 : kind === 'drag' ? 320 : 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), r = rnd32(kind.length * 17); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  // 顏色要很淡：沙子是「相乘」上去的，而且在線性色彩下算，sRGB 200 就已經壓暗四成
  const ell = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
  c.filter = 'blur(1.5px)';
  if (kind === 'foot') {   // 鞋印：腳尖在上（往前的方向）；邊緣被擠出去比較深，中間平、有鞋底紋路
    for (const [y, rx, ry] of [[50, 22, 40], [124, 17, 26]]) { ell(32, y, rx, ry); c.fillStyle = 'rgb(230,222,210)'; c.fill(); c.lineWidth = 5; c.strokeStyle = 'rgb(206,193,174)'; c.stroke(); }
    c.fillStyle = 'rgba(214,204,188,0.7)'; for (let y = 18; y < 148; y += 9) if (y < 88 || y > 100) c.fillRect(18, y, 28, 2);
  } else if (kind === 'hole') {   // 球砸出來的小坑＋四周灑開的沙點
    ell(64, 64, 28, 28); c.fillStyle = 'rgb(222,212,198)'; c.fill(); c.lineWidth = 9; c.strokeStyle = 'rgb(202,188,167)'; c.stroke();
    ell(58, 58, 12, 12); c.fillStyle = 'rgb(240,234,226)'; c.fill();
    for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, d = 36 + r() * 24; c.fillStyle = `rgba(205,190,170,${0.4 + r() * 0.5})`; c.beginPath(); c.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 1 + r() * 2.4, 0, Math.PI * 2); c.fill(); }
  } else {   // 撲救拖痕：身體滑過去壓平的一長條，兩邊和前面堆起來
    c.filter = 'blur(4px)';
    ell(64, 175, 46, 128); c.fillStyle = 'rgb(228,219,206)'; c.fill(); c.lineWidth = 9; c.strokeStyle = 'rgb(207,194,175)'; c.stroke();
    c.filter = 'blur(1.5px)';
    for (let i = 0; i < 14; i++) { const x = 34 + r() * 60; c.strokeStyle = `rgba(214,204,188,${0.4 + r() * 0.4})`; c.lineWidth = 2 + r() * 3; c.beginPath(); c.moveTo(x, 70 + r() * 40); c.lineTo(x + (r() - 0.5) * 6, 250 + r() * 40); c.stroke(); }
    c.filter = 'blur(5px)'; ell(64, 40, 50, 20); c.fillStyle = 'rgb(206,193,174)'; c.fill();   // 前面推起來的一堆沙
  }
  c.filter = 'none';
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 痕跡池：一整塊網格，每個痕跡 4 個頂點（四個角自己算好位置），輪流用；淡掉＝aFade 變 0（相乘白色＝不變）
function mapDecalPool(kind, N, life) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 12), uv = new Float32Array(N * 8), fade = new Float32Array(N * 4), idx = [];
  for (let i = 0; i < N; i++) { uv.set([0, 1, 1, 1, 0, 0, 1, 0], i * 8); const k = i * 4; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aFade', new THREE.BufferAttribute(fade, 1).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: mapSandDecalTex(kind) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true, ...FLOOR_PO,
    vertexShader: 'attribute float aFade; varying float vF; varying vec2 vUv; void main() { vUv = uv; vF = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying float vF; varying vec2 vUv; void main() { vec3 t = texture2D(map, vUv).rgb; gl_FragColor = vec4(mix(vec3(1.0), t * t, vF), 1.0); }',   // t*t：沙子上要看得出來
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 1; m.raycast = () => {};
  MAPX.g.add(m);
  return { m, pos, fade, born: new Float64Array(N).fill(-1e9), str: new Float32Array(N), i: 0, N, life };
}
function mapDecal(P, x, z, yaw, sx, sz, str) {
  const i = P.i++ % P.N, c = Math.cos(yaw), s = Math.sin(yaw);
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([a, b], k) => {   // 跟 uv 的順序一樣：左上（腳尖）、右上、左下、右下；局部 -z＝往前
    const lx = a * sx, lz = b * sz; P.pos.set([x + lx * c + lz * s, 0.02, z - lx * s + lz * c], (i * 4 + k) * 3);
  });
  P.m.geometry.attributes.position.needsUpdate = true;
  P.born[i] = performance.now(); P.str[i] = str;
}
function mapDecalTick(P, now) {
  let any = false;
  for (let i = 0; i < P.N; i++) {
    if (P.born[i] < 0) continue;
    const e = (now - P.born[i]) / P.life;
    let f; if (e >= 1) { f = 0; P.born[i] = -1e9; } else f = P.str[i] * (e < 0.6 ? 1 : 1 - (e - 0.6) / 0.4);   // 前 6 成時間清楚，之後淡掉
    P.fade.fill(f, i * 4, i * 4 + 4); any = true;
  }
  if (any) P.m.geometry.attributes.aFade.needsUpdate = true;
}
// 噴起來的沙粒：每顆有自己的速度，掉回地面就停住、整團 1 秒內淡掉
function mapSandBurst(x, y, z, n, spd, up, dx = 0, dz = 0, push = 0) {
  if (!SAND.dot) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'), gr = g.createRadialGradient(8, 8, 1, 8, 8, 8); gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); SAND.dot = new THREE.CanvasTexture(c); }
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), V = new Float32Array(n * 3), cols = [[0.89, 0.78, 0.58], [0.8, 0.68, 0.47], [0.95, 0.87, 0.69]];
  for (let i = 0; i < n; i++) {
    const a = fxRandom() * Math.PI * 2, s = spd * (0.3 + fxRandom() * 0.8), k = cols[i % 3], pu = push * (0.4 + fxRandom() * 0.9);
    P[i * 3] = x + (fxRandom() - 0.5) * 0.1; P[i * 3 + 1] = y; P[i * 3 + 2] = z + (fxRandom() - 0.5) * 0.1;
    V[i * 3] = Math.cos(a) * s + dx * pu; V[i * 3 + 1] = up * (0.4 + fxRandom() * 0.9); V[i * 3 + 2] = Math.sin(a) * s + dz * pu;
    C.set(k, i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.07, map: SAND.dot, vertexColors: true, transparent: true, depthWrite: false })); m.frustumCulled = false; m.raycast = () => {};
  MAPX.g.add(m); SAND.parts.push({ m, V, t: 0 });
}
function mapSandParts(dt) {
  SAND.parts = SAND.parts.filter((q) => {
    q.t += dt; const a = q.m.geometry.attributes.position, p = a.array, V = q.V;
    for (let i = 0; i < V.length; i += 3) {
      if (p[i + 1] <= 0.012 && V[i + 1] <= 0) continue;   // 已經掉回沙上
      V[i + 1] -= 9.8 * dt; V[i] *= 1 - dt * 0.8; V[i + 2] *= 1 - dt * 0.8;
      p[i] += V[i] * dt; p[i + 1] += V[i + 1] * dt; p[i + 2] += V[i + 2] * dt;
      if (p[i + 1] < 0.012) { p[i + 1] = 0.012; V[i + 1] = 0; }
    }
    a.needsUpdate = true; q.m.material.opacity = Math.min(1, 2.5 * (1 - q.t / 1.1));
    if (q.t > 1.1) { MAPX.g.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); return false; }
    return true;
  });
}
// 球砸到沙：小坑＋沙往上噴一圈（打越用力越大）；原本木地板的白色波紋不畫
function mapSandHit(p, k) {
  if (!SAND.holes) return;
  mapDecal(SAND.holes, p.x, p.z, fxRandom() * 6.28, 0.42 + 0.3 * k, 0.42 + 0.3 * k, 0.75 + 0.25 * k);
  mapSandBurst(p.x, 0.03, p.z, 26 + Math.round(44 * k), 0.7 + 1.6 * k, 1.4 + 2.6 * k);
}
// 撲救：身體貼到沙上那一刻，往撲出去的方向噴一大片沙＋身體底下一道拖痕
function mapSandDive(x, z, dx, dz) {
  const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
  mapDecal(SAND.drags, x - dx * 0.2, z - dz * 0.2, Math.atan2(-dx, -dz), 0.75, 1.9, 0.55);
  mapSandBurst(x + dx * 0.5, 0.05, z + dz * 0.5, 70, 0.9, 2.2, dx, dz, 2.6);
}
function mapSandStep(x, z, yaw, foot, exact) {
  const ox = exact ? 0 : Math.cos(yaw) * 0.12 * foot, oz = exact ? 0 : -Math.sin(yaw) * 0.12 * foot;
  mapDecal(SAND.feet, x + ox, z + oz, yaw, foot > 0 ? -0.12 : 0.12, 0.29, 0.85);
  const now = performance.now(), p = SAND.a.set(x + ox, 0.05, z + oz);
  if (now - SAND.sndT > 60 && p.distanceTo(camera.position) < 10) { SAND.sndT = now; sfx('step', 0.6 + fxRandom() * 0.4, p.clone()); }   // 太遠、同時太多步就不放
}
function mapDiveTrack(key, av, on, now) {
  let t = SAND.dives.get(key); if (!t) SAND.dives.set(key, (t = { done: false }));
  t.seen = now; if (!on) { t.done = false; return; }
  if (t.done) return;
  const B = av && av.real && av.real.B;
  if (B && B.pelvis && B.head) {
    const P = B.pelvis.getWorldPosition(SAND.a), H = B.head.getWorldPosition(SAND.b); if (P.y > 0.42) return;
    t.done = true; mapSandDive(P.x, P.z, H.x - P.x, H.z - P.z); return;
  }
  return 'nobones';
}
function mapSandTick(now) {
  if (!SAND.feet) { SAND.feet = mapDecalPool('foot', 360, 11000); SAND.holes = mapDecalPool('hole', 24, 9000); SAND.drags = mapDecalPool('drag', 16, 14000); }
  let me = walk.on && walk.x != null; const W = SAND.w;
  for (const av of LIVE_AVS) {
    if (now - av._drv > 200 || !av.g || !av.g.parent || !av.g.visible) continue;
    av.g.getWorldPosition(W);
    const isMe = me && Math.hypot(W.x - walk.x, W.z - walk.z) < 0.3; if (isMe) me = false;
    if (!funFootTrack(av, now, mapSandStep, SAND.steps)) funStepTrack(av, W.x, W.z, W.y < 0.12 && !av.fall, now, mapSandStep, SAND.steps);
    mapDiveTrack(av, av, isMe ? !!walk.dive && walk.dive.t > 0.2 : !!av.fall, now);
  }
  if (me) {   // 第一人稱看不到自己的身體：照走的位置印、撲出去 0.3 秒噴沙
    funStepTrack('me', walk.x, walk.z, !walk.air && !walk.dive, now, mapSandStep, SAND.steps);
    const d = walk.dive; if (mapDiveTrack('me', null, !!d && d.t > 0.3, now) === 'nobones') { SAND.dives.get('me').done = true; mapSandDive(walk.x + d.vx * 0.12, walk.z + d.vz * 0.12, d.vx, d.vz); }
  }
  for (const [k, t] of SAND.steps) if (now - t.seen > 2000) SAND.steps.delete(k);
  for (const [k, t] of SAND.dives) if (now - t.seen > 2000) SAND.dives.delete(k);
  mapDecalTick(SAND.feet, now); mapDecalTick(SAND.holes, now); mapDecalTick(SAND.drags, now);
}
// 沙地的聲音：球砸沙、落地、球鞋在沙上（取代木地板的吱吱聲）、腳步、撲救滑沙。回傳 true＝已經放了、不用放木地板的聲音
function mapSandSfx(ac, kind, q, vol, pan) {
  if (MAPX.kind !== 'beach' || !MAP_SAND_SND.has(kind)) return false;
  const bus = sfxBus(ac), t = ac.currentTime + 0.004, out = ac.createGain(); out.gain.value = vol;
  let node = out; if (ac.createStereoPanner) { const pn = ac.createStereoPanner(); pn.pan.value = pan; out.connect(pn); node = pn; }
  node.connect(bus.master);
  const send = ac.createGain(); send.gain.value = 0.04; out.connect(send).connect(bus.conv);   // 戶外：幾乎沒有回音
  const noise = (dur, type, f, Q, peak, at = t, f2) => {
    const s = ac.createBufferSource(); s.buffer = bus.noise; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, at); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, at + dur); fl.Q.value = Q;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + Math.min(0.012, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(fl).connect(g).connect(out); s.start(at, fxRandom() * 0.4); s.stop(at + dur + 0.02);
  };
  const thump = (f, dur, peak) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + dur); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02); };
  const p = Math.min(1.3, q);
  if (kind === 'floor') { noise(0.16, 'lowpass', 900, 0.7, 0.55 * p); noise(0.24, 'bandpass', 2600, 0.8, 0.14 * p, t + 0.01, 1100); thump(85, 0.09, 0.5 * p); }   // 悶悶的「噗」＋沙灑開的沙沙
  else if (kind === 'land') { noise(0.14, 'lowpass', 700, 0.7, 0.45); noise(0.18, 'bandpass', 2000, 0.9, 0.1, t + 0.01, 900); thump(60, 0.08, 0.35); }
  else if (kind === 'squeak') noise(0.1, 'bandpass', 1700 + fxRandom() * 600, 1.1, 0.1 * p, t, 900);
  else if (kind === 'step') { noise(0.08, 'bandpass', 1300 + fxRandom() * 700, 1.0, 0.07 * p, t, 700); noise(0.05, 'lowpass', 400, 0.7, 0.06 * p); }
  else if (kind === 'slide') { noise(0.5, 'bandpass', 1800, 0.8, 0.25, t, 500); noise(0.18, 'lowpass', 500, 0.7, 0.4); thump(65, 0.08, 0.3); }
  return true;
}
// 海浪＋海鷗：接在「觀眾與環境」的音量上（11-z-ambience.js 的 AMB.out），切到別的分頁、靜音都跟著關
function mapAmbTick(now) {
  if (typeof AMB === 'undefined' || !AMB.ac || !AMB.out || AMB.ac.state !== 'running') return;
  const ac = AMB.ac;
  if (!SAND.amb) {
    const sr = ac.sampleRate, sec = 16, L = sec * sr, buf = ac.createBuffer(2, L, sr), r = rnd32(77);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let b = 0, lp = 0;
      for (let i = 0; i < L; i++) {
        const tt = i / sr; let env = 0, crash = 0;
        for (const w0 of [0.4, 5.6, 11.1]) { const ph = (((tt - w0 - ch * 0.25) % sec) + sec) % sec; env += ph < 2.4 ? Math.pow(ph / 2.4, 2) : Math.exp(-(ph - 2.4) / 1.7); if (ph > 2.2 && ph < 4) crash += Math.sin(Math.PI * (ph - 2.2) / 1.8); }
        const wn = r() * 2 - 1; b = (b + 0.02 * wn) / 1.02; lp += (wn - lp) * 0.25;
        d[i] = b * 3.2 * (0.2 + 0.8 * Math.min(1, env)) + lp * 0.22 * crash;
      }
    }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const g = ac.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.5, ac.currentTime, 1.5);
    src.connect(f).connect(g).connect(AMB.out); src.start();
    SAND.amb = { src, g }; SAND.gullT = now + 4000;
  }
  if (now > SAND.gullT) {   // 海鷗：每 9～24 秒叫 2～4 聲，左右隨機
    SAND.gullT = now + 9000 + fxRandom() * 15000;
    const n = 2 + Math.floor(fxRandom() * 3), base = 1500 + fxRandom() * 500, pn = ac.createStereoPanner ? ac.createStereoPanner() : null, bus = ac.createGain(); bus.gain.value = 0.05 + fxRandom() * 0.04;
    if (pn) { pn.pan.value = fxRandom() * 1.6 - 0.8; bus.connect(pn).connect(AMB.out); } else bus.connect(AMB.out);
    for (let i = 0; i < n; i++) {
      const at = ac.currentTime + 0.05 + i * (0.3 + fxRandom() * 0.12), o = ac.createOscillator(), bp = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(base * 0.8, at); o.frequency.exponentialRampToValueAtTime(base * 1.25, at + 0.06); o.frequency.exponentialRampToValueAtTime(base * 0.7, at + 0.24);
      lfo.frequency.value = 28; lg.gain.value = 45; lfo.connect(lg).connect(o.frequency);
      bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 2.2;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(1, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
      o.connect(bp).connect(g).connect(bus); o.start(at); lfo.start(at); o.stop(at + 0.3); lfo.stop(at + 0.3);
    }
  }
}
