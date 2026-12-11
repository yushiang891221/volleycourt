// ---------------------------------------------------------------- 比賽地圖（2026-12-11 使用者：「比賽地圖 想要做沙灘上、草地上、田裡面的地圖」「先從沙灘上的」）
// 球館照樣建（物理、牆、站位、伺服器都不變），開了地圖就把館的牆、天花、館內擺設藏起來，換成戶外場景。
// 球的物理照舊有「牆」（館的外圍 34×27 m）和 9 m 天花板：牆的位置放一圈廣告圍板，看起來像沙灘賽場的圍板。
// 原型：網址 ?map=beach 才會開，之後再決定玩家怎麼選地圖。
const MAPX = { kind: null, g: null, save: null, t: 0, sea: null, foam: null, court: new WeakSet() };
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
    let k = 0.93 + 0.3 * (h[i] - 0.5) + (r() - 0.5) * 0.1, cr = 250, cg = 222, cb = 170;
    const s = r(); if (s < 0.012) { cr = 150; cg = 128; cb = 104; } else if (s < 0.022) { cr = 255; cg = 250; cb = 240; k = 1; }
    d[i * 4] = Math.min(255, cr * k); d[i * 4 + 1] = Math.min(255, cg * k); d[i * 4 + 2] = Math.min(255, cb * k); d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return { map, nor: mapNormalFrom(h, N, 9) };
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
// 沙地場線：藍色織帶 6 cm（沙灘排球的線），場地平面整片透明，只畫線
function mapCourtTex(fw, fd) {
  const P = 80, cv = document.createElement('canvas'); cv.width = Math.round(fw * P); cv.height = Math.round(fd * P); const c = cv.getContext('2d');
  const [cw, cd] = PLAY.vb, x0 = (fw - cw) / 2, y0 = (fd - cd) / 2, lw = 0.06 * P, M = (m) => m * P;
  const draw = (col, off) => {
    c.strokeStyle = col; c.lineWidth = lw;
    c.strokeRect(M(x0) + lw / 2 + off, M(y0) + lw / 2 + off, M(cw) - lw, M(cd) - lw);
    for (const dx of [-3, 3]) { c.beginPath(); c.moveTo(M(fw / 2 + dx) + off, M(y0)); c.lineTo(M(fw / 2 + dx) + off, M(y0 + cd)); c.stroke(); }
  };
  draw('rgba(90,70,40,0.35)', 2); draw('#1F6FD6', 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t;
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

// 地面高度：場地附近平的；外面慢慢起伏成沙丘；海那邊（z 負）往下斜進海裡
const MAP_SEA_Y = -0.12;
function mapGroundY(x, z) {
  const out = Math.max(Math.abs(x) - 19, z > 0 ? z - 21 : -z - 16, 0), ramp = Math.min(1, out / 9), n = mapVN(x * 0.07, z * 0.07), n2 = mapVN(x * 0.21 + 40, z * 0.21);
  if (z < -16) { const shore = Math.max(0, -26 - z); return (0.18 * n + 0.05 * n2) * Math.min(1, out / 4) * Math.max(0, 1 - shore / 3) - shore * 0.07; }
  return ramp * ramp * (0.4 + 1.9 * n + 0.4 * n2);
}
function mapBuildGround(sand) {
  const geo = new THREE.PlaneGeometry(900, 460, 180, 115); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 80);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, mapGroundY(x, z));
    let k = 0.95 + 0.1 * mapVN(x * 0.05 + 7, z * 0.05) + 0.05 * mapVN(x * 0.4, z * 0.4);   // 大塊深淺，蓋掉貼圖重複的感覺
    let wet = Math.min(1, Math.max(0, (-24.5 - z) / 3.5));   // 靠海的濕沙比較深
    col[i * 3] = k * (1 - 0.3 * wet); col[i * 3 + 1] = k * (1 - 0.32 * wet); col[i * 3 + 2] = k * (1 - 0.3 * wet);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: sand.map, normalMap: sand.nor, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, roughness: 0.97, envMapIntensity: 0.35 });
  for (const t of [sand.map, sand.nor]) t.repeat.set(900 / 2.5, 460 / 2.5);
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.noPick = true; mesh.raycast = () => {};
  return mesh;
}
function mapBuildSea() {
  const geo = new THREE.PlaneGeometry(1400, 620, 1, 60); geo.rotateX(-Math.PI / 2); geo.translate(0, MAP_SEA_Y, -26 - 310);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color('#5FD3CF'), b = new THREE.Color('#0E5D86'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (-p.getZ(i) - 28) / 45)); c.copy(a).lerp(b, Math.pow(t, 0.6)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const nor = mapWaveTex(); nor.repeat.set(1400 / 9, 620 / 9);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.05, normalMap: nor, normalScale: new THREE.Vector2(0.32, 0.32), envMapIntensity: 1.0 });
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.raycast = () => {};
  // 浪花：岸邊一條白色泡沫，一進一退
  const fc = document.createElement('canvas'); fc.width = 1024; fc.height = 64; const x = fc.getContext('2d'), r = rnd32(51);
  for (let i = 0; i < 900; i++) { const px = r() * 1024, py = 20 + Math.pow(r(), 1.6) * 40, rr = 2 + r() * 7; x.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.5})`; x.beginPath(); x.ellipse(px, py, rr * 2.2, rr, 0, 0, Math.PI * 2); x.fill(); }
  const ft = new THREE.CanvasTexture(fc); ft.wrapS = THREE.RepeatWrapping; ft.repeat.set(1400 / 14, 1); ft.colorSpace = THREE.SRGBColorSpace;
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(1400, 2.2), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, opacity: 0.8 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, MAP_SEA_Y + 0.015, -28.4); foam.raycast = () => {};
  MAPX.sea = nor; MAPX.foam = foam;
  return [mesh, foam];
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
  run(-hw, hd, hw, hd); run(hw, -hd, -hw, -hd); run(hw, hd, hw, -hd); run(-hw, -hd, -hw, hd);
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
  for (let i = 0; i < 9; i++) {
    const x = -34 + i * 8.5 + (r() - 0.5) * 3, z = -18.5 - r() * 4.5, y = mapGroundY(x, z), cols = [['#F0532D', '#FFFFFF'], ['#15B3A3', '#FFFFFF'], ['#F7C23A', '#1C2A4A']][i % 3];
    mapCyl(P, 0.03, 0.03, 2.3, '#E9E4DA', x, y, z, 6);
    const cone = new THREE.ConeGeometry(1.25, 0.45, 12, 1, true).toNonIndexed(); cone.translate(0, 2.25, 0);
    const pc = mapCol(cone, '#FFFFFF', mapM4(x, y, z, 0, 0.12 * (r() - 0.5))), ca = pc.attributes.color, pa = pc.attributes.position;
    for (let v = 0; v < pa.count; v += 3) { const ang = Math.atan2(pa.getZ(v) + pa.getZ(v + 1) + pa.getZ(v + 2) - 3 * z, pa.getX(v) + pa.getX(v + 1) + pa.getX(v + 2) - 3 * x), cc = new THREE.Color(cols[Math.floor((ang + Math.PI) / (Math.PI * 2) * 12) % 2]); for (let k = 0; k < 3; k++) ca.setXYZ(v + k, cc.r, cc.g, cc.b); }
    P.push(pc);
    for (const s of [-1, 1]) { const lx = x + s * 0.75, ry = (r() - 0.5) * 0.3; mapBox(P, 0.62, 0.1, 1.8, '#FFFFFF', lx, y + 0.3, z + 0.2, ry); mapBox(P, 0.62, 0.1, 0.7, '#FFFFFF', lx, y + 0.55, z + 1.25, ry, -0.9); for (const dz of [-0.75, 0.75]) mapBox(P, 0.56, 0.25, 0.05, '#B8B2A8', lx, y + 0.12, z + 0.2 + dz, ry); }
  }
  // 救生員塔
  { const x = 30, z = -21, y = mapGroundY(x, z); for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) mapBox(P, 0.12, 2.4, 0.12, '#F2EDE4', x + dx, y + 1.2, z + dz); mapBox(P, 2.2, 0.12, 2.2, '#F2EDE4', x, y + 2.4, z); mapBox(P, 2.0, 1.2, 2.0, '#E4483A', x, y + 3.05, z); mapBox(P, 2.5, 0.12, 2.5, '#FFFFFF', x, y + 3.75, z); mapBox(P, 0.8, 0.08, 2.6, '#D9CFC0', x, y + 1.1, z + 2.0, 0, 0.75); }
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.6 }));
  props.castShadow = props.receiveShadow = true; props.raycast = () => {};
  const boards = new THREE.Mesh(mergeGeometries(fronts, false), new THREE.MeshStandardMaterial({ map: mapBoardTex(), roughness: 0.55, envMapIntensity: 0.5 }));
  boards.receiveShadow = true; boards.raycast = () => {};
  // 遠方的小島（霧裡淡淡的）
  const isle = [];
  for (const [x, z, sx, sy, sz] of [[-180, -420, 90, 22, 40], [-110, -440, 50, 14, 26], [150, -470, 120, 30, 45], [260, -430, 60, 12, 30]]) isle.push(mapCol(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4F7F63', new THREE.Matrix4().compose(new THREE.Vector3(x, MAP_SEA_Y - 0.5, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))));
  const isles = new THREE.Mesh(mergeGeometries(isle, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); isles.raycast = () => {};
  return [props, boards, isles];
}
function mapBuildBeach() {
  const g = new THREE.Group(); g.userData.mapScene = true;
  const { L, W } = state.building, sand = mapSandTex();
  g.add(mapBuildGround(sand), ...mapBuildSea(), ...mapBuildPalms(), ...mapBuildProps(L / 2, W / 2));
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
// 館每次重建（buildBuilding／renderItems）完都再套一次：藏牆和室內擺設、球場換成沙地場線
function mapAfterBuild() {
  const kind = MAPX.kind ?? (MAPX.kind = mapWanted() || '');
  if (!kind) return;
  if (typeof BATCH !== 'undefined' && BATCH.on) batchOff();   // 下一格會照新的顯示狀態重新合併
  if (!MAPX.g) { MAPX.g = mapBuildBeach(); scene.add(MAPX.g); mapLight(true); }
  buildingGroup.visible = false; zonesGroup.visible = false;
  for (const it of state.items) {
    const g = itemObjs.get(it.id); if (!g) continue;
    if (MAP_HIDE.has(it.type)) { g.visible = false; continue; }
    if (CAT[it.type]?.court !== 'vb') continue;
    g.traverse((o) => {
      if (o.userData.ink) { o.visible = false; return; }   // 室內球場外圍那圈描邊線（沙地上會變成一條黑框）
      if (!o.userData.courtFloor || MAPX.court.has(o.material)) return;
      const def = CAT[it.type], m = new THREE.MeshStandardMaterial({ map: mapCourtTex(def.w, def.d), alphaTest: 0.35, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: o.material.polygonOffsetFactor, polygonOffsetUnits: o.material.polygonOffsetUnits });
      o.material.dispose(); o.material = m; MAPX.court.add(m);
    });
  }
}
function mapStep(dt) {
  if (!MAPX.g) return;
  MAPX.t += dt; const t = MAPX.t;
  if (MAPX.sea) { MAPX.sea.offset.x = t * 0.012; MAPX.sea.offset.y = t * 0.02; }
  if (MAPX.foam) { MAPX.foam.position.z = -28.4 - 0.55 + Math.sin(t * 0.55) * 0.55; MAPX.foam.material.opacity = 0.55 + 0.3 * Math.sin(t * 0.55 + 1.2); }
}
