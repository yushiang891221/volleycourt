// ---------------------------------------------------------------- 排球網的樣子（2026-12-26 使用者「現在網子球柱標竿不夠寫實」）
// 照比賽用的網子：10 公分網目、一個一個繩結；上下白帶是對折車縫的帆布，上緣包著鋼索所以鼓鼓的；兩側邊帶、網子兩端的收邊帶；
//   上面一條鋼索、下面一條繩子、側邊三條綁繩拉到球柱；標誌桿用兩圈白色束帶綁在邊帶上。網子中間自己會垂一點點，不是一片玻璃。
// 高度、標誌桿位置、碰網判定都沒動（engine/ball.js）；整組畫 4 次（以前 6 次）。會動的都登記到 netMesh.parts（03-venue-net-sway.js）
const NET_TWINE = [], NET_MESH_MAT = []; let NET_CANVAS = null, NET_BAND_MAT = null;
// pale＝淺色網線（大型體育館：後面是暗的觀眾席，黑網看不見；12-14 使用者「網子感覺顏色被觀眾的背景板吃掉了」）
function netTwineTex(pale) {   // 網線：半公尺一格重複（5 格網目），近看有繩子的捻紋和結，遠看自己變淡、不會閃
  if (NET_TWINE[+pale]) return NET_TWINE[+pale];
  const [COL, TWIST, KNOT, LOOP] = pale ? ['rgba(214,222,232,0.62)', 'rgba(120,130,146,0.5)', 'rgba(228,234,242,0.8)', 'rgba(120,130,146,0.6)'] : ['rgba(24,25,29,0.6)', 'rgba(92,96,106,0.4)', 'rgba(20,21,25,0.72)', 'rgba(104,108,118,0.45)'] /* 黑網半透：以前使用者說過「網格線太黑太粗了 都看不清楚對面」 */;
  const S = 512, n = 5, C = S / n, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  const cord = (x0, y0, x1, y1) => {
    c.lineCap = 'butt'; c.strokeStyle = COL; c.lineWidth = pale ? 3.4 : 3.2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = TWIST; c.lineWidth = 1.1; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(x0 - (x0 === x1 ? 0.8 : 0), y0 - (y0 === y1 ? 0.8 : 0)); c.lineTo(x1 - (x0 === x1 ? 0.8 : 0), y1 - (y0 === y1 ? 0.8 : 0)); c.stroke(); c.setLineDash([]);
  };
  for (let i = 0; i < n; i++) { const p = (i + 0.5) * C; cord(p, 0, p, S); cord(0, p, S, p); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + 0.5) * C, y = (j + 0.5) * C;
    c.fillStyle = KNOT; c.beginPath(); c.ellipse(x, y, pale ? 5.4 : 4.8, pale ? 4.2 : 3.8, 0.7, 0, Math.PI * 2); c.fill();
    c.strokeStyle = LOOP; c.lineWidth = 1; c.beginPath(); c.arc(x - 0.6, y - 0.6, 2.6, 2.6, 5.2); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return (NET_TWINE[+pale] = t);
}
// 12-30 手機降溫：網洞是全透明的，直接跳過不跟後面的顏色混（體育館整張約省 1%，樣子不變）。0.002 不要調高：遠處的網線會變細、會閃
function netMeshMat(pale) {
  if (NET_MESH_MAT[+pale]) return NET_MESH_MAT[+pale];
  const m = NET_MESH_MAT[+pale] = new THREE.MeshBasicMaterial({ map: netTwineTex(pale), transparent: true, side: THREE.DoubleSide, forceSinglePass: true /* 12-25 省計算：正反一次畫完 */, depthWrite: false });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nif (diffuseColor.a < 0.002) discard;'); }; m.customProgramCacheKey = () => 'netHole';
  return m;
}
function netCanvasTex() {   // 帆布白帶：上半張＝有車縫線的帶子、最下面一條＝純白（繩子、鋼索用頂點顏色）
  if (NET_CANVAS) return NET_CANVAS;
  const W = 256, H = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#F3F2EC'; c.fillRect(0, 0, W, H);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 112; y += 2) { c.fillStyle = `rgba(90,86,74,${0.03 + 0.03 * r()})`; c.fillRect(0, y, W, 1); }   // 織紋
  for (let x = 0; x < W; x += 3) { c.fillStyle = `rgba(90,86,74,${0.02 + 0.03 * r()})`; c.fillRect(x, 0, 1, 112); }
  for (let i = 0; i < 7; i++) { const x = r() * W, w = 8 + r() * 16, g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, 'rgba(70,66,58,0)'); g.addColorStop(0.5, 'rgba(70,66,58,0.10)'); g.addColorStop(1, 'rgba(70,66,58,0)'); c.fillStyle = g; c.fillRect(x - w, 0, w * 2, 112); }   // 拉緊的皺
  const sh = c.createLinearGradient(0, 0, 0, 112); sh.addColorStop(0, 'rgba(60,58,52,0.02)'); sh.addColorStop(0.2, 'rgba(60,58,52,0.16)'); sh.addColorStop(0.32, 'rgba(60,58,52,0.02)'); sh.addColorStop(0.94, 'rgba(60,58,52,0.04)'); sh.addColorStop(1, 'rgba(60,58,52,0.3)'); c.fillStyle = sh; c.fillRect(0, 0, W, 112);
  for (const y of [27, 100]) { c.strokeStyle = 'rgba(96,92,82,0.75)'; c.lineWidth = 1.6; c.setLineDash([7, 4]); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); c.setLineDash([]); }   // 車縫線
  c.fillStyle = '#FFFFFF'; c.fillRect(0, 112, W, 16);
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return (NET_CANVAS = t);
}
// 網子沒被碰的時候：上緣中間低 6 mm，下緣再垂 2 公分、不是筆直的，網面有一點點起伏
function netRest(x, y, span, depth) {
  const a = 1 - (2 * x / span) ** 2, b = 0.5 - y / depth, d = clamp(b, 0, 1);
  return [-0.006 * a - d * (0.018 * a + 0.004 * Math.sin(x * 2.3 + 0.7) * a), Math.sin(d * Math.PI) * a * (0.010 * Math.sin(x * 1.7 + 1.1) + 0.005 * Math.sin(x * 4.1)) + d * a * 0.006 * Math.sin(x * 1.1)];
}
// 沿著網子拉一條帶子：prof＝斷面 [離網面, 高低, 貼圖的上下]，從 x0 到 x1 分 seg 段
function netStrip(prof, x0, x1, y, seg, col, flip) {
  const n = prof.length, P = [], U = [], C = [], I = [], k = new THREE.Color(col);
  for (let i = 0; i <= seg; i++) { const x = x0 + (x1 - x0) * i / seg; for (const [z, h, v] of prof) { P.push(x, y + (flip ? -h : h), z); U.push(x / 0.36, v); C.push(k.r, k.g, k.b); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function netBox(w, h, t, x, y, seg, col, v0 = 0.3, v1 = 0.7) {   // 直的帶子（邊帶、收邊帶、束帶）
  const g = new THREE.BoxGeometry(w, h, t, 1, seg, 1).translate(x, y, 0), k = new THREE.Color(col), n = g.attributes.position.count, C = new Float32Array(n * 3), uv = g.attributes.uv;
  for (let i = 0; i < n; i++) { C.set([k.r, k.g, k.b], i * 3); const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v * h / 0.36, 0.14 + 0.84 * (v0 + (v1 - v0) * u)); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
function netCord(x0, y0, x1, y1, r, col) {   // 繩子、鋼索
  const L = Math.hypot(x1 - x0, y1 - y0), g = new THREE.CylinderGeometry(r, r, L, 6, 1, true).rotateZ(Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), k = new THREE.Color(col), n = g.attributes.position.count, C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { C.set([k.r, k.g, k.b], i * 3); g.attributes.uv.setXY(i, 0.5, 0.05); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}
const NET_POST = 5.5, NET_LOOK = { cloth: '#FFFFFF', cord: '#E4E2DA', steel: '#7E858D', grip: '#2A2D33' };
function netBands(span, depth) {
  const T = 0.035, V = (h) => 0.14 + 0.84 * (h + T) / (T * 2), hem = [[-0.0042, -0.035], [-0.0055, 0.012], [-0.0088, 0.022], [-0.0082, 0.03], [-0.0035, 0.0362], [0.0035, 0.0362], [0.0082, 0.03], [0.0088, 0.022], [0.0055, 0.012], [0.0042, -0.035]].map(([z, h]) => [z, h, V(h)]);
  const top = depth / 2 - T, bot = -depth / 2 + T, h = span / 2, P = [netStrip(hem, -h, h, top, NETS_K.nx, NET_LOOK.cloth), netStrip(hem, -h, h, bot, NETS_K.nx, NET_LOOK.cloth, true)];
  for (const s of [-1, 1]) {
    P.push(netBox(0.05, depth - 0.13, 0.007, s * 4.5, 0, 8, NET_LOOK.cloth, 0.05, 0.95));            // 邊帶（邊線正上方）
    P.push(netBox(0.045, depth - 0.02, 0.011, s * (h - 0.0225), 0, 8, NET_LOOK.cloth, 0.05, 0.95));  // 網子兩端的收邊帶
    for (const y of [-0.12, -0.38]) P.push(netBox(0.03, 0.03, 0.026, s * 4.5, y, 1, '#F4F3EE'));      // 標誌桿的束帶
    const e = s * h, p = s * (NET_POST - 0.05);
    P.push(netCord(e, depth / 2 - 0.009, p, depth / 2 - 0.009, 0.0042, NET_LOOK.steel), netCord(e, -depth / 2 + 0.012, p, -depth / 2 + 0.012, 0.0045, NET_LOOK.cord));
    for (const y of [0.24, 0, -0.24]) P.push(netCord(e, y, p, y + 0.012, 0.0035, NET_LOOK.cord));       // 側邊綁繩
    P.push(netBox(0.055, 0.026, 0.022, s * (h + 0.07), -depth / 2 + 0.012, 1, NET_LOOK.grip, 0, 0.02));   // 下面那條的拉緊扣
  }
  for (const g of P) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  return mergeGeometries(P, false);
}
function vbNet(g, span, top, depth) {
  if (!NET_BAND_MAT) {
    NET_BAND_MAT = new THREE.MeshStandardMaterial({ map: netCanvasTex(), vertexColors: true, roughness: 0.82, metalness: 0, emissive: '#FFFFFF', emissiveMap: netCanvasTex(), emissiveIntensity: 0.16 });
  }
  const { nx, ny } = NETS_K, geo = new THREE.PlaneGeometry(span, depth, nx, ny), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * span / 0.5, uv.getY(i) * depth / 0.5);
  const m = new THREE.Mesh(geo, netMeshMat(false)); m.rotation.y = Math.PI / 2; m.position.set(0, top - depth / 2, 0); m.userData.noInk = true; g.add(m);
  const D = m.userData.netMesh = { span, depth, top, sway: true };
  const rest = (gq) => { const p = gq.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), o = netRest(x, y, span, depth), k = Math.abs(x) > span / 2 ? 0 : 1; p.setXYZ(i, x, y + o[0] * k, p.getZ(i) + o[1] * k); } };
  const hang = (geoQ, matQ, whip) => {   // 掛在網面上（座標跟網面一樣），網子動它就動
    const flat = geoQ.attributes.position.array.slice(); if (!whip) rest(geoQ);
    const q = new THREE.Mesh(geoQ, matQ); q.raycast = () => {}; q.userData.noInk = true; m.add(q);
    const T = { mesh: q, base: geoQ.attributes.position.array.slice(), at: new Float32Array(geoQ.attributes.position.count * 2), whip };
    for (let i = 0; i < T.at.length / 2; i++) { T.at[i * 2] = clamp(flat[i * 3], -span / 2, span / 2); T.at[i * 2 + 1] = flat[i * 3 + 1]; }
    (D.parts || (D.parts = [])).push(T); return q;
  };
  const bands = hang(netBands(span, depth), NET_BAND_MAT); bands.castShadow = true; bands.userData.netTape = true; D.bands = bands;
  // 上、下白帶四個角的小字（兩面都正著讀）
  const tags = hang(mergeGeometries([netTagGeo(0.062, depth / 2 - 0.037, 0.0072), netTagGeo(0.062, -depth / 2 + 0.037, 0.0072)], false), netTagMat()); tags.renderOrder = 2;
  // 標誌桿兩支（03-venue-antenna.js），跟著網子晃，露在上面那截甩得比較大
  if (!ANTENNA_GEO) { ANTENNA_GEO = antennaGeo(); ANTENNA_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.7 }); }
  const A = [1, -1].map((s) => { const q = ANTENNA_GEO.clone(); if (s < 0) q.rotateY(Math.PI); return q.rotateY(-Math.PI / 2).translate(-s * 4.5, depth / 2, 0); });
  const an = hang(mergeGeometries(A, false), ANTENNA_MAT, true); an.castShadow = true; an.userData.antenna = true;
  rest(geo); D.base = geo.attributes.position.array.slice(); return m;
}
