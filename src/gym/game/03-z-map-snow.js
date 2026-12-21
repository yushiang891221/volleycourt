// ---------------------------------------------------------------- 聖誕雪地（2026-12-21 使用者：「想要做聖誕節的雪地地圖 元素場地是雪,木屋,聖誕樹,聖誕節裝飾.雪人,雪橇,觀眾,聖誕老公公」
//   「雪地要厚 踩進去會有陷下去的感覺 但不會影響走路跑步手感 鋪下去也會有凹陷的形狀」「讓地圖不會像沙灘一樣變成讓手機很燙」）
// 跟沙灘同一套（03-z-map-scene.js）：球館資料照舊，只藏起來換景；沒有牆、沒有屋頂；球落地陷進雪裡不彈（BALL_OPEN.sand）
// 厚雪：整片雪面比鞋底高 1～4 cm（站著鞋底就埋在雪裡）；腳印 5.5～7 cm、撲救壓出整個人的形狀 8 cm，用沙灘那張高度圖畫，
//   只改畫面、人和球的物理照平地算 → 走路跑步手感跟其他場地一樣；雪不會被風吹平，痕跡一直留著
// 配置：看台在 +z（跟沙灘同一個位置：觀賽視角、電腦走位範圍都不用改）；-z 那邊是聖誕村（大聖誕樹、兩間木屋、雪橇＋麋鹿＋聖誕老公公）；
//   兩邊端線後面各一間木屋、雪人、小聖誕樹（從自己底線往對面看得到）；最外圈一圈雪松、遠處雪山
// 手機（MAP_LITE）：樹、人的面數少、樹少一半；雪坑不找影子（凹越深越藍）；雪花少；擺設不投影；燈泡不閃
const SNOW = { fallU: null, blink: null, t: 0 };
const SNOW_SUN = new THREE.Vector3(-26, 40, -34);   // 冬天下午的太陽：從聖誕村那邊斜斜照過來（看台觀眾的臉是亮的），仰角約 43 度
const SC = { red: '#B5162B', green: '#1E6B3C', dkgreen: '#174F2E', gold: '#D9A93A', white: '#F4F6FA', wood: '#7A4E2C', dkwood: '#4E3220', snow: '#F1F5FB', coal: '#1B1B1E' };

// ---- 地形
const SNOW_FLAT = [[0, -20, 6.5, 4.5], [-14, -24.5, 8, 5], [14, -24.5, 8, 5], [-7, -17.6, 6, 2.6], [-30, -5, 5, 6], [30, 6, 5, 6]];   // 鋪平：聖誕樹廣場、木屋、雪橇
function snowLandY(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), out = Math.hypot(Math.max(0, ax - 12.5), Math.max(0, az - 7.5));
  let h = Math.max(0.012, Math.min(0.045, 0.027 + 0.022 * (mapVN(x * 0.42 + 3, z * 0.42) - 0.5) + 0.01 * (mapVN(x * 1.1, z * 1.1 + 9) - 0.5)));   // 場內：厚厚一層、比鞋底高 1～4 cm
  let k = hfSm(out / 6);
  for (const [cx, cz, rx, rz] of SNOW_FLAT) k *= hfSm((Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) / 0.5);
  const wl = hfSm((Math.max(ax - 17, az - 13.5) + 1) / 4);
  h += k * (0.3 + 0.7 * wl) * (0.45 * Math.max(0, mapVN(x * 0.22 + 7, z * 0.22) - 0.3) + 0.12 * (mapVN(x * 0.6, z * 0.6 + 3) - 0.4));   // 場外：風吹的雪堆
  const far = Math.max(0, Math.hypot(x / 1.15, z) - 34);
  h += Math.min(1, far / 30) ** 2 * (2.5 + 6 * mapVN(x * 0.03 + 2, z * 0.03)) + 0.4 * Math.min(1, far / 8) * mapVN(x * 0.2, z * 0.2 + 5);   // 遠處的雪丘
  const st = (1 - hfSm((ax - 11.8) / 1.5)) * hfSm((z - 12.8) / 1.2) * (1 - hfSm((z - 20.5) / 1.5));   // 看台底下
  return h * (1 - st) + 0.02 * st;
}
function snowColor(x, z, col, i) {
  const k = 0.93 + 0.05 * mapVN(x * 0.05 + 7, z * 0.05) + 0.03 * mapVN(x * 0.4, z * 0.4);
  col[i * 3] = k * 0.95; col[i * 3 + 1] = k * 0.975; col[i * 3 + 2] = k;
}
// 一開始的雪：球場裡有一些暖身留下的舊腳印（軟軟的），外面幾乎是新雪
function snowOldTracks(A, r) {
  const { W, H, res, x0, z0 } = HF, any = () => [x0 + r() * W * res, z0 + r() * H * res], inCourt = () => [(r() - 0.5) * 20, (r() - 0.5) * 10];
  for (let n = 0; n < 1400; n++) { const [x, z] = n < 300 ? any() : inCourt(); hfFoot(x, z, r() * 6.28, r() < 0.5 ? 1 : -1, 0.015 + r() * 0.03, true); }
  for (let n = 0; n < 500; n++) { const [x, z] = inCourt(); hfBlob(x, z, 0.12 + r() * 0.14, 0.15 + r() * 0.2, r() * 6.28, 0.01 + r() * 0.025); }
}
function snowTex() {
  const N = 512, h = mapTileNoise(N, [[4, 0.35], [16, 0.3], [64, 0.2], [256, 0.15]], 17), r = rnd32(18);
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) {
    let k = 0.94 + 0.1 * (h[i] - 0.5) + (r() - 0.5) * 0.05; const s = r();
    if (s < 0.004) k = 1.06;   // 一點一點亮晶晶的冰晶
    d[i * 4] = Math.min(255, 236 * k); d[i * 4 + 1] = Math.min(255, 242 * k); d[i * 4 + 2] = Math.min(255, 250 * k); d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = Math.min(PHONE_VIEW ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  return { map, nor: mapNormalFrom(h, N, 6) };
}
// 天空：冬天下午，頭頂淡藍、地平線白白的霧，太陽那邊一點暖光，幾條薄雲
function snowSkyTex() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const C = (h) => new THREE.Color(h), zen = C('#5F8FCB'), mid = C('#93B6DE'), hor = C('#E3EAF1'), low = C('#E9EEF3'), col = new THREE.Color();
  for (let y = 0; y < H; y++) { const e = (0.5 - (y + 0.5) / H) * Math.PI, t = e / (Math.PI / 2); col.copy(e < 0 ? low : t > 0.25 ? mid.clone().lerp(zen, (t - 0.25) / 0.75) : hor.clone().lerp(mid, t / 0.25)); c.fillStyle = '#' + col.getHexString(); c.fillRect(0, y, W, 1); }
  const S = SNOW_SUN.clone().normalize(), sx = (Math.atan2(S.z, S.x) / (2 * Math.PI) + 0.5) * W, sy = (0.5 - Math.asin(S.y) / Math.PI) * H, r = rnd32(51);
  for (let i = 0; i < 26; i++) {   // 薄雲：扁扁的白色一條
    const x = r() * W, y = H * (0.5 - 0.02 - r() * 0.16), w = 60 + r() * 160, hh = 4 + r() * 8;
    for (const wrap of [-W, 0, W]) { const g = c.createRadialGradient(x + wrap, y, 0, x + wrap, y, w); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.save(); c.translate(x + wrap, y); c.scale(1, hh / w); c.translate(-x - wrap, -y); c.fillStyle = g; c.fillRect(x + wrap - w, y - w, w * 2, w * 2); c.restore(); }
  }
  for (const [rad, a, cl] of [[300, 0.18, '255,240,215'], [110, 0.35, '255,246,228'], [14, 1, '255,252,240']]) for (const wrap of [-W, 0, W]) { const X = sx + wrap, g = c.createRadialGradient(X, sy, 0, X, sy, rad); g.addColorStop(0, `rgba(${cl},${a})`); g.addColorStop(1, `rgba(${cl},0)`); c.fillStyle = g; c.fillRect(X - rad, sy - rad, rad * 2, rad * 2); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
function snowLight() {
  const sky = MAPX.sky || (MAPX.sky = snowSkyTex());
  scene.background = sky;
  if (!MAPX.env) { const pm = new THREE.PMREMGenerator(renderer); MAPX.env = pm.fromEquirectangular(sky).texture; pm.dispose(); }
  scene.environment = MAPX.env;
  scene.fog = new THREE.Fog('#DFE7EF', 90, 480);
  hemi.color.set('#CFDDF0'); hemi.groundColor.set('#DCE4EE'); hemi.intensity = 0.85;
  sun.color.set('#FFEBD2'); sun.intensity = 2.3; sun.position.copy(SNOW_SUN);
  fill.intensity = 0.2; ground.visible = false;
  BALL_OPEN.on = BALL_OPEN.sand = true;
  if (MAPX.sandU) MAPX.sandU.uSunL.value = SNOW_SUN.clone().normalize();   // 雪坑的影子照這個太陽算
}
// ---- 走得到的範圍：擋住看得到的東西（看台、聖誕樹、雪橇、雪人、木屋）
const SNOW_SOLID = [[0, 16.8, 11.4, 2.9], [0, -20, 3.4, 3.4], [-6.1, -17.6, 2.9, 0.75], [-10.4, -16.4, 0.3, 0.3], [0, -16.3, 4.5, 0.15], [5.9, -16.8, 0.65, 0.35], [-2.8, -17.2, 0.3, 0.3], [-20.6, -11.2, 0.3, 0.3], [21.05, 12.6, 0.5, 0.4], [-22, 4, 0.3, 0.3], [-13, -16.4, 0.15, 0.15], [13, -16.4, 0.15, 0.15], [-20, -16.4, 0.15, 0.15], [20, -16.4, 0.15, 0.15], [21, -9.5, 0.6, 0.6], [-21.5, 7.5, 0.6, 0.6], [9, -17, 0.6, 0.6], [22.5, 10, 0.6, 0.6], [-23, -12, 0.9, 0.9], [23.5, -14, 0.9, 0.9], [-23.5, 13.5, 0.9, 0.9], [23.5, 13.5, 0.9, 0.9]];
function snowWalkClamp(x, z) {
  x = clamp(x, -26, 26); z = clamp(z, -18.2, 20);
  for (const [bx, bz, w, h] of SNOW_SOLID) {
    const u = x - bx, v = z - bz, hx = w + RADIUS * 0.8, hz = h + RADIUS * 0.8; if (Math.abs(u) >= hx || Math.abs(v) >= hz) continue;
    if (hx - Math.abs(u) < hz - Math.abs(v)) x = bx + Math.sign(u || 1) * hx; else z = bz + Math.sign(v || 1) * hz;
  }
  return [x, z];
}

// ---- 零件
// 自己上色的零件（糖果柺杖的條紋、樹的雪）：fn(位置 x,y,z) → 顏色
function snowPaint(list, geo, fn, m) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, a = new Float32Array(p.count * 3), cc = new THREE.Color();
  for (let i = 0; i < p.count; i++) { cc.set(fn(p.getX(i), p.getY(i), p.getZ(i), i)); a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g); return g;
}
const snowSph = (list, r, col, x, y, z, sx = 1, sy = 1, sz = 1, seg = MAP_LITE ? 8 : 12) => list.push(mapCol(new THREE.SphereGeometry(r, seg, Math.max(5, seg - 4)).scale(sx, sy, sz), col, mapM4(x, y, z)));
// 一層一層的松樹（邊緣一齒一齒）；snow＝每層上面積的雪多厚（0～1）
function snowPineGeo(H, R, tiers, snow, seg) {
  const P = [], tr = new THREE.CylinderGeometry(R * 0.08, R * 0.11, H * 0.22, 6); tr.translate(0, H * 0.11, 0); P.push(mapCol(tr, '#4A3324'));
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, y0 = H * (0.14 + 0.76 * f), h = H * (0.36 - 0.12 * f), r = R * (1 - 0.72 * f), g = new THREE.ConeGeometry(r, h, seg, 2, true), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const yy = p.getY(k); if (yy < -h / 2 + 1e-3) { const a = Math.atan2(p.getZ(k), p.getX(k)), w = 1 + 0.14 * Math.cos(a * seg * 0.5 + i); p.setX(k, p.getX(k) * w); p.setZ(k, p.getZ(k) * w); p.setY(k, yy - 0.06 * h * Math.abs(Math.cos(a * seg * 0.5 + i))); } }
    g.translate(0, y0 + h / 2, 0); g.computeVertexNormals();
    snowPaint(P, g, (x, y, z) => { const top = (y - y0) / h, rr = Math.hypot(x, z) / r; return snow > 0 && top > 0.15 && (top + 0.35 * mapVN(x * 9 + i, z * 9)) > 1.05 - snow * 0.55 ? '#EEF3FA' : rr > 0.7 ? '#2A5E3A' : '#1F4A2E'; });
  }
  const g = mergeGeometries(P, false); g.computeBoundingSphere(); return g;
}
// 木屋：一根根原木疊起來（四角交叉凸出）、斜屋頂上厚厚的雪、石頭煙囪、門上掛花圈、窗戶透出暖暖的光（glow）
function snowCabin(P, G, x, z, ry, w = 5.2, d = 4.2) {
  const m = mapM4(x, snowLandY(x, z) - 0.05, z, ry), add = (g, col) => P.push(mapCol(g, col, m)), log = 0.3, n = 8, H = n * log * 0.92, seg = MAP_LITE ? 6 : 8, r = rnd32(Math.round(x * 13 + z * 7));
  for (let i = 0; i < n; i++) {
    const y = log / 2 + i * log * 0.92, c = ['#7A4E2C', '#6E4526', '#84552F'][i % 3];
    for (const s of [-1, 1]) {
      const gx = new THREE.CylinderGeometry(log / 2, log / 2, w + 0.5, seg); gx.rotateZ(Math.PI / 2); gx.translate(0, y + (i % 2 ? log * 0.46 : 0), s * d / 2); add(gx, c);
      const gz = new THREE.CylinderGeometry(log / 2, log / 2, d + 0.5, seg); gz.rotateX(Math.PI / 2); gz.translate(s * w / 2, y + (i % 2 ? 0 : log * 0.46), 0); add(gz, c);
    }
  }
  // 山牆（三角形）＋屋頂兩片＋上面的雪
  const rise = 1.6, pitch = Math.atan2(rise, d / 2 + 0.5), slab = Math.hypot(d / 2 + 0.6, rise);
  for (const s of [-1, 1]) {
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-d / 2, 0, 0, d / 2, 0, 0, 0, rise, 0], 3)); tri.computeVertexNormals();
    const t2 = tri.clone(); t2.rotateY(Math.PI / 2 * (s > 0 ? 1 : -1)); t2.translate(s * (w / 2 + 0.02), H, 0); add(t2, '#6E4526');
    const rf = new THREE.BoxGeometry(w + 1.0, 0.16, slab); rf.rotateX(s * pitch); rf.translate(0, H + rise / 2 - 0.02, s * (d / 4 + 0.15)); add(rf, '#3B2A20');
    const sn = new THREE.BoxGeometry(w + 1.1, 0.24, slab + 0.05); sn.rotateX(s * pitch); sn.translate(0, H + rise / 2 + 0.17, s * (d / 4 + 0.16)); add(sn, SC.snow);
    if (!MAP_LITE) for (let k = 0; k < 9; k++) { const ic = new THREE.ConeGeometry(0.035, 0.12 + r() * 0.22, 5); ic.rotateX(Math.PI); ic.translate(-w / 2 - 0.3 + (k + r() * 0.6) * (w + 0.6) / 9, H - 0.05 - 0.1, s * (d / 2 + 0.55)); add(ic, '#DDEBF7'); }   // 冰柱
  }
  { const ch = new THREE.BoxGeometry(0.6, 1.9, 0.6); ch.translate(w / 2 - 1.1, H + 1.1, -0.6); add(ch, '#8C8A86'); const cap = new THREE.BoxGeometry(0.72, 0.14, 0.72); cap.translate(w / 2 - 1.1, H + 2.1, -0.6); add(cap, SC.snow); }
  // 正面（+z）：門、花圈、兩扇窗
  const fz = d / 2 + log / 2 + 0.02;
  { const dr = new THREE.BoxGeometry(0.95, 1.9, 0.08); dr.translate(0, 0.95, fz); add(dr, '#4E3220'); const wr = new THREE.TorusGeometry(0.26, 0.075, 6, MAP_LITE ? 10 : 16); wr.translate(0, 1.45, fz + 0.08); add(wr, SC.green); const bow = new THREE.BoxGeometry(0.16, 0.12, 0.05); bow.translate(0, 1.2, fz + 0.12); add(bow, SC.red); }
  for (const s of [-1, 1]) {
    const fr = new THREE.BoxGeometry(1.1, 1.0, 0.08); fr.translate(s * 1.55, 1.45, fz); add(fr, '#3B2A20');
    G.push(mapCol(new THREE.PlaneGeometry(0.9, 0.8).translate(s * 1.55, 1.45, fz + 0.05), '#FFC46B', m));   // 窗戶的暖光（不受光照，會亮）
    const bar = new THREE.BoxGeometry(0.06, 0.82, 0.03); bar.translate(s * 1.55, 1.45, fz + 0.07); add(bar, '#3B2A20'); const bar2 = new THREE.BoxGeometry(0.92, 0.06, 0.03); bar2.translate(s * 1.55, 1.45, fz + 0.07); add(bar2, '#3B2A20');
    const sill = new THREE.BoxGeometry(1.2, 0.1, 0.25); sill.translate(s * 1.55, 0.98, fz + 0.1); add(sill, SC.snow);
  }
  { const drift = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2); drift.scale(w / 2 + 0.6, 0.35, 0.5); drift.translate(0, -0.05, -d / 2 - 0.25); add(drift, SC.snow); }   // 後面牆腳堆的雪
}
// 雪人：三顆雪球、炭塊眼睛釦子、紅蘿蔔鼻子、樹枝手、圍巾、帽子
function snowMan(P, x, z, ry, s = 1, hat = 0) {
  const m = mapM4(x, snowLandY(x, z) - 0.08, z, ry, 0, 0, s), add = (g, col) => P.push(mapCol(g, col, m)), seg = MAP_LITE ? 10 : 16;
  const ball = (r, y) => { const g = new THREE.SphereGeometry(r, seg, seg - 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.04 * (mapVN(p.getX(i) * 6 + y, p.getZ(i) * 6) - 0.5); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); g.translate(0, y, 0); add(g, SC.snow); };
  ball(0.55, 0.48); ball(0.4, 1.2); ball(0.28, 1.72);
  for (const sx of [-1, 1]) { const e = new THREE.SphereGeometry(0.035, 6, 4); e.translate(sx * 0.1, 1.8, -0.25); add(e, SC.coal); }
  { const n = new THREE.ConeGeometry(0.045, 0.26, 7); n.rotateX(-Math.PI / 2); n.translate(0, 1.72, -0.4); add(n, '#F07A1E'); }
  for (let i = 0; i < 3; i++) { const b = new THREE.SphereGeometry(0.04, 6, 4); b.translate(0, 1.05 + i * 0.15, -0.39 + Math.abs(i - 1) * 0.01); add(b, SC.coal); }
  for (const sx of [-1, 1]) { const a = new THREE.CylinderGeometry(0.018, 0.025, 0.75, 5); a.rotateZ(sx * 1.05); a.translate(sx * 0.62, 1.42, 0); add(a, '#5A3E2B'); const f = new THREE.CylinderGeometry(0.012, 0.015, 0.2, 4); f.rotateZ(sx * 0.4); f.translate(sx * 0.92, 1.63, 0); add(f, '#5A3E2B'); }
  { const sc = new THREE.TorusGeometry(0.25, 0.06, 6, seg); sc.rotateX(Math.PI / 2); sc.translate(0, 1.5, 0); add(sc, SC.red); const tail = new THREE.BoxGeometry(0.12, 0.38, 0.04); tail.translate(0.14, 1.32, -0.24); add(tail, SC.red); }
  if (hat === 0) { const b = new THREE.CylinderGeometry(0.3, 0.3, 0.03, seg); b.translate(0, 1.94, 0); add(b, '#202024'); const c = new THREE.CylinderGeometry(0.19, 0.2, 0.3, seg); c.translate(0, 2.1, 0); add(c, '#202024'); const rb = new THREE.CylinderGeometry(0.205, 0.205, 0.06, seg); rb.translate(0, 1.99, 0); add(rb, SC.red); }
  else { const c = new THREE.ConeGeometry(0.24, 0.45, seg); c.translate(0, 2.13, 0); add(c, SC.red); const t = new THREE.TorusGeometry(0.23, 0.05, 5, seg); t.rotateX(Math.PI / 2); t.translate(0, 1.92, 0); add(t, SC.white); const p = new THREE.SphereGeometry(0.06, 8, 6); p.translate(0, 2.38, 0); add(p, SC.white); }
}
// 雪橇：紅色車身、金邊、前面捲起來、金色滑板；後面一大袋禮物；前面兩隻麋鹿（第一隻紅鼻子）
function snowSleigh(P, x, z) {
  const m = mapM4(x, snowLandY(x, z) - 0.05, z, 0), add = (g, col) => P.push(mapCol(g, col, m)), seg = MAP_LITE ? 8 : 12;
  for (const s of [-1, 1]) {   // 滑板
    const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(-1.3, 0.08, s * 0.55), new THREE.Vector3(0.8, 0.06, s * 0.55), new THREE.Vector3(1.4, 0.25, s * 0.55), new THREE.Vector3(1.45, 0.6, s * 0.55), new THREE.Vector3(1.2, 0.72, s * 0.55)]);
    add(new THREE.TubeGeometry(cv, MAP_LITE ? 14 : 24, 0.035, 6, false), SC.gold);
    for (const px of [-0.9, 0.5]) { const st = new THREE.CylinderGeometry(0.025, 0.025, 0.36, 5); st.translate(px, 0.26, s * 0.55); add(st, SC.gold); }
  }
  { const b = new THREE.BoxGeometry(2.0, 0.55, 1.15); b.translate(-0.15, 0.72, 0); add(b, SC.red); const back = new THREE.BoxGeometry(0.35, 0.75, 1.15); back.translate(-1.0, 1.1, 0); add(back, SC.red); const seat = new THREE.BoxGeometry(0.9, 0.12, 1.0); seat.translate(-0.4, 1.02, 0); add(seat, '#6B1020'); }
  for (const s of [-1, 1]) { const tr = new THREE.BoxGeometry(2.05, 0.06, 0.04); tr.translate(-0.15, 0.98, s * 0.6); add(tr, SC.gold); const tr2 = new THREE.BoxGeometry(2.05, 0.06, 0.04); tr2.translate(-0.15, 0.48, s * 0.6); add(tr2, SC.gold); }
  { const sc = new THREE.TorusGeometry(0.28, 0.12, 8, seg, Math.PI * 1.3); sc.rotateZ(-0.4); sc.scale(1, 1, 4.6); sc.translate(0.98, 0.92, 0); add(sc, SC.red); }   // 前面捲起來
  { const sack = new THREE.SphereGeometry(0.5, seg, seg - 4); sack.scale(1, 1.15, 0.9); sack.translate(-0.55, 1.5, 0); add(sack, '#8E2B1F'); const tie = new THREE.TorusGeometry(0.12, 0.04, 5, 10); tie.rotateX(Math.PI / 2); tie.translate(-0.55, 2.03, 0); add(tie, SC.gold); }
  for (const [gx, gy, gz, s, c] of [[0.1, 1.15, 0.25, 0.32, '#2E7BC4'], [0.25, 1.12, -0.28, 0.28, '#1E6B3C'], [0.05, 1.42, -0.05, 0.22, SC.gold]]) { const b = new THREE.BoxGeometry(s, s, s); b.rotateY(0.4); b.translate(gx, gy, gz); add(b, c); const rb = new THREE.BoxGeometry(s + 0.01, s + 0.01, 0.05); rb.rotateY(0.4); rb.translate(gx, gy, gz); add(rb, SC.red); }
  for (const [rx, nose] of [[2.4, '#1B1B1E'], [3.9, '#E0202E']]) snowDeer(P, x + rx, z, nose);
  { const h = new THREE.CylinderGeometry(0.02, 0.02, 2.6, 4); h.rotateZ(Math.PI / 2); h.translate(2.65, 0.95, 0); add(h, '#5A2A1A'); }   // 韁繩
}
function snowDeer(P, x, z, nose) {
  const m = mapM4(x, snowLandY(x, z) - 0.05, z, -Math.PI / 2), add = (g, col) => P.push(mapCol(g, col, m)), seg = MAP_LITE ? 6 : 8, br = '#7A5230';
  { const b = new THREE.CapsuleGeometry(0.26, 0.75, 2, seg); b.rotateX(Math.PI / 2); b.translate(0, 1.05, 0); add(b, br); const bl = new THREE.CapsuleGeometry(0.2, 0.55, 2, seg); bl.rotateX(Math.PI / 2); bl.translate(0, 0.93, 0); add(bl, '#D8C2A0'); }
  for (const [lx, lz] of [[-0.15, -0.38], [0.15, -0.38], [-0.15, 0.4], [0.15, 0.4]]) { const l = new THREE.CylinderGeometry(0.05, 0.04, 0.85, seg); l.translate(lx, 0.45, lz); add(l, br); const hf = new THREE.CylinderGeometry(0.05, 0.06, 0.08, seg); hf.translate(lx, 0.04, lz); add(hf, '#2A1E16'); }
  { const n = new THREE.CapsuleGeometry(0.12, 0.4, 2, seg); n.rotateX(-0.6); n.translate(0, 1.42, -0.55); add(n, br); }
  { const hd = new THREE.SphereGeometry(0.16, seg, seg - 2); hd.scale(0.9, 0.9, 1.4); hd.translate(0, 1.66, -0.72); add(hd, br); const sn = new THREE.SphereGeometry(0.06, 8, 6); sn.translate(0, 1.62, -0.93); add(sn, nose); }
  for (const s of [-1, 1]) {
    const e = new THREE.ConeGeometry(0.05, 0.16, 5); e.rotateZ(s * -1.2); e.translate(s * 0.15, 1.75, -0.65); add(e, br);
    const a = new THREE.CylinderGeometry(0.02, 0.025, 0.45, 4); a.rotateZ(s * -0.5); a.translate(s * 0.14, 1.95, -0.62); add(a, '#C9B48E');
    for (const [h, ang] of [[0.12, 1.1], [0.24, 0.2]]) { const t = new THREE.CylinderGeometry(0.014, 0.018, 0.2, 4); t.rotateZ(s * -ang); t.translate(s * (0.14 + 0.11 * (h / 0.24) + 0.05), 1.78 + h, -0.62); add(t, '#C9B48E'); }
  }
  { const hr = new THREE.TorusGeometry(0.28, 0.035, 5, 14); hr.translate(0, 1.05, -0.2); add(hr, SC.red); for (const s of [-1, 1]) { const bell = new THREE.SphereGeometry(0.045, 6, 5); bell.translate(s * 0.27, 0.98, -0.2); add(bell, SC.gold); } }
}
// 糖果柺杖：紅白斜條紋
function snowCane(P, x, z, ry, s = 1) {
  const cv = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(0.06, 1.08, 0), new THREE.Vector3(0.2, 1.14, 0), new THREE.Vector3(0.3, 1.04, 0), new THREE.Vector3(0.31, 0.92, 0)]);
  const g = new THREE.TubeGeometry(cv, MAP_LITE ? 18 : 30, 0.045, 6, false), N = MAP_LITE ? 18 : 30;
  const col = new Float32Array(g.attributes.position.count * 3), cc = new THREE.Color();
  for (let i = 0; i <= N; i++) for (let j = 0; j <= 6; j++) { const k = i * 7 + j; cc.set(((i * 0.7 + j * 0.45) % 2) < 1 ? SC.red : SC.white); col.set([cc.r, cc.g, cc.b], k * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.applyMatrix4(mapM4(x, snowLandY(x, z) - 0.1, z, ry, 0, 0, s)); g.deleteAttribute('uv'); P.push(g.toNonIndexed());
}
// 禮物盒＋十字緞帶＋蝴蝶結
function snowGift(P, x, z, w, h, d, col, rib, ry = 0) {
  const m = mapM4(x, snowLandY(x, z) - 0.02, z, ry), add = (g, c) => P.push(mapCol(g, c, m));
  add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), col);
  add(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.06).translate(0, h / 2, 0), rib); add(new THREE.BoxGeometry(0.06, h + 0.01, d + 0.01).translate(0, h / 2, 0), rib);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.06, 0.02, 4, 8).rotateY(s * 0.6).translate(s * 0.05, h + 0.05, 0), rib);
}
// 路燈：黑色燈柱、暖黃燈罩（glow）、綁一圈綠色花圈＋紅蝴蝶結
function snowLamp(P, G, x, z) {
  const y = snowLandY(x, z) - 0.05;
  mapCyl(P, 0.06, 0.08, 3.1, '#1F2226', x, y, z, 8); mapBox(P, 0.34, 0.06, 0.34, '#1F2226', x, y + 3.1, z); mapBox(P, 0.38, 0.08, 0.38, SC.snow, x, y + 3.62, z);
  G.push(mapCol(new THREE.BoxGeometry(0.26, 0.42, 0.26), '#FFD58A', mapM4(x, y + 3.36, z)));
  P.push(mapCol(new THREE.TorusGeometry(0.16, 0.06, 5, 10).rotateX(Math.PI / 2), SC.green, mapM4(x, y + 2.4, z))); mapBox(P, 0.14, 0.12, 0.05, SC.red, x, y + 2.4, z - 0.2);
}
// ---- 大聖誕樹（村子中間）：9 m、彩球、金星、一圈一圈的燈泡；樹下一堆禮物
function snowBigTree(P, G, bulbs) {
  const x = 0, z = -20, y = snowLandY(x, z) - 0.1, H = 9, R = 3.1, seg = MAP_LITE ? 12 : 18, r = rnd32(9);
  P.push(snowPineGeo(H, R, MAP_LITE ? 6 : 8, 0.35, seg).applyMatrix4(mapM4(x, y, z)));
  const at = (f, a, out = 1.0) => { const rr = R * (1 - 0.78 * f) * out; return [x + Math.cos(a) * rr, y + H * (0.16 + 0.74 * f), z + Math.sin(a) * rr]; };
  const cols = [SC.red, SC.gold, '#C9D3DE', '#2E6FD0', '#E0202E', '#F2C14E'];
  for (let i = 0, n = MAP_LITE ? 36 : 70; i < n; i++) { const f = r() * 0.92, [ox, oy, oz] = at(f, r() * 6.28, 0.88); snowSph(P, 0.13 + 0.06 * (1 - f), cols[i % cols.length], ox, oy, oz, 1, 1, 1, MAP_LITE ? 7 : 10); }
  for (let i = 0, n = MAP_LITE ? 70 : 140; i < n; i++) { const f = i / n * 0.95, a = f * 6.28 * 6.5, [bx, by, bz] = at(f, a, 0.94); bulbs.push([bx, by - 0.15, bz, i % 4]); }   // 燈串繞六圈半
  // 金星：兩片交叉的立體星星
  const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.22 : 0.55; if (i) sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  for (const ry of [0, Math.PI / 2]) { const st = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }); st.translate(0, 0, -0.06); G.push(mapCol(st, '#FFD45C', mapM4(x, y + H + 0.45, z, ry))); }
  const gc = [[SC.red, SC.gold], ['#2E6FD0', SC.white], [SC.green, SC.red], [SC.gold, SC.red], [SC.white, SC.red], ['#7A3FA8', SC.gold]];
  for (let i = 0; i < (MAP_LITE ? 9 : 16); i++) { const a = r() * 6.28, d = 2.3 + r() * 1.2, s = 0.35 + r() * 0.35, [c1, c2] = gc[i % gc.length]; snowGift(P, x + Math.cos(a) * d, z + Math.sin(a) * d, s, s * (0.7 + r() * 0.6), s * (0.8 + r() * 0.4), c1, c2, r() * 3); }
}
// 燈泡：紅綠金藍四組，各一個 InstancedMesh；四組輪流變亮變暗（電腦）；手機不閃
function snowBulbs(list) {
  const cols = ['#FF3B3B', '#3BFF6A', '#FFD34D', '#4DA6FF'], geo = new THREE.SphereGeometry(0.075, 6, 4), out = [];
  SNOW.blink = cols.map((c, k) => {
    const mine = list.filter((b) => b[3] === k); if (!mine.length) return null;
    const mat = new THREE.MeshBasicMaterial({ color: c, toneMapped: false }), im = new THREE.InstancedMesh(geo, mat, mine.length);
    mine.forEach(([x, y, z], i) => im.setMatrixAt(i, mapM4(x, y, z))); im.raycast = () => {}; im.computeBoundingSphere(); out.push(im);
    return { mat, base: new THREE.Color(c) };
  }).filter(Boolean);
  return out;
}
// 一串燈沿著 a→b 垂下來（看台頂、路燈之間）
function snowString(bulbs, ax, ay, az, bx, by, bz, n, sag = 0.35) { for (let i = 0; i <= n; i++) { const t = i / n; bulbs.push([ax + (bx - ax) * t, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t, i % 4]); } }
// 外圈的雪松（同一個形狀、一棵一個位置）＋小聖誕樹（端線後面，有彩球）
function snowForest() {
  const out = [], r = rnd32(77), spots = [];
  for (let i = 0, n = MAP_LITE ? 110 : 240; i < n; i++) {
    const a = r() * Math.PI * 2, d = 34 + r() * r() * 50, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d;
    if (z > 12 && z < 26 && Math.abs(x) < 16) continue;   // 看台後面留空（從場上看得到看台）
    spots.push([x, z, 0.75 + r() * 0.7, r() * 6.28]);
  }
  for (const [x, z] of [[-34, -20], [-38, -12], [-36, 16], [36, -18], [39, -6], [35, 18], [-20, -32], [20, -33], [-8, -34], [9, -36], [-28, 24], [28, 26]]) spots.push([x, z, 1 + r() * 0.4, r() * 6.28]);
  const geo = snowPineGeo(8, 2.4, MAP_LITE ? 4 : 5, 0.7, MAP_LITE ? 8 : 12), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.5 });
  const im = new THREE.InstancedMesh(geo, mat, spots.length);
  spots.forEach(([x, z, s, ry], i) => im.setMatrixAt(i, mapM4(x, snowLandY(x, z) - 0.2, z, ry, 0, 0, s)));
  im.castShadow = false; im.receiveShadow = !MAP_LITE; im.raycast = () => {}; im.computeBoundingSphere(); out.push(im);
  // 遠處雪山（霧裡淡淡的）
  const mt = [];
  for (const [x, z, sx, sy, sz] of [[-260, -380, 150, 95, 90], [-60, -420, 120, 130, 100], [150, -400, 170, 105, 95], [330, -300, 120, 80, 80], [-380, -160, 110, 70, 90], [380, 120, 130, 75, 100], [-360, 220, 140, 85, 100], [60, 430, 180, 90, 100], [-180, 400, 110, 70, 80]]) {
    const g = new THREE.ConeGeometry(1, 1, MAP_LITE ? 9 : 14, 4), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.25 * (mapVN(p.getX(i) * 3 + x, p.getZ(i) * 3 + z) - 0.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.translate(0, 0.5, 0); g.computeVertexNormals();
    snowPaint(mt, g, (_, yy) => (yy > 0.35 + 0.1 * Math.sin(x) ? '#F2F5FA' : '#7D8FA3'), new THREE.Matrix4().compose(new THREE.Vector3(x, -2, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)));
  }
  const mts = new THREE.Mesh(mergeGeometries(mt, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); mts.raycast = () => {}; out.push(mts);
  return out;
}
// 看台：跟沙灘同一個位置、同一張觀眾貼圖（不會動）；椅子紅綠白，看台頂一串彩色燈泡＋綠色花圈
const SNOW_SEAT = [['#B5162B', '#C9283C', '#8E0F20'], ['#F1EDE3', '#FFFFFF', '#CFC9BC'], ['#1E6B3C', '#28804A', '#154E2B'], ['#F1EDE3', '#FFFFFF', '#CFC9BC']];
const snowSeat = (row, s) => SNOW_SEAT[(row % 2) * 2 + s % 2];
function snowStands(P, bulbs, hd) {
  for (let s = 0; s < 6; s++) {
    const z = hd + 1.2 + s * 0.85, y = s * 0.45;
    mapBox(P, 22, 0.08, 0.85, '#C9D0D8', 0, y + 0.42, z); mapBox(P, 22, 0.42, 0.06, '#9AA4AF', 0, y + 0.21, z - 0.42);
    for (let i = 0; i < FAN_N; i++) { const c = snowSeat(s % 4, (fanShift(s) + i) % 19), x = (FAN_N / 2 - i - 0.5) * FAN_W; mapBox(P, 0.42, 0.08, 0.34, c[2], x, y + 0.85, z + 0.19); mapBox(P, 0.42, 0.42, 0.04, c[0], x, y + 1.12, z + 0.36); }
  }
  const top = hd + 1.2 + 5 * 0.85 + 0.4;
  for (const x of [-11, -5.5, 0, 5.5, 11]) { mapBox(P, 0.08, 3.1, 0.08, '#7D8792', x, 1.55, top); mapBox(P, 0.2, 0.1, 0.2, SC.snow, x, 3.15, top); }
  mapBox(P, 22.2, 0.06, 0.06, '#7D8792', 0, 3.1, top); mapBox(P, 22.2, 0.08, 0.12, SC.snow, 0, 3.16, top);
  const gar = new THREE.CatmullRomCurve3(Array.from({ length: 23 }, (_, i) => new THREE.Vector3(-11 + i, 3.0 - 0.28 * Math.abs(Math.sin((i * Math.PI) / 5.5)), top - 0.08)));
  P.push(mapCol(new THREE.TubeGeometry(gar, MAP_LITE ? 44 : 88, 0.08, 5, false), SC.dkgreen));
  for (let k = 0; k < 4; k++) snowString(bulbs, -11 + k * 5.5, 3.08, top - 0.12, -5.5 + k * 5.5, 3.08, top - 0.12, 11, 0.32);
}
// 站著的人（冬天衣服）＋聖誕老公公（雪橇旁揮手）
function snowPeople(P) {
  const r = rnd32(216);
  for (const [x, z, o] of [[-10.4, -16.4, { s: 1.05, santa: true, arm: 3 }], [5.6, -16.7, { s: 1.0, winter: true, fem: true }], [6.3, -16.95, { s: 0.62, winter: true }], [-2.8, -17.2, { s: 0.98, winter: true, arm: 2 }], [-20.6, -11.2, { s: 1.02, winter: true }], [20.8, 12.4, { s: 0.97, winter: true, fem: true }], [21.3, 12.8, { s: 1.04, winter: true }], [-22, 4, { s: 1.0, winter: true, fem: true }]])
    fanPerson(P, mapM4(x, snowLandY(x, z) - 0.03, z, Math.atan2(x * 0.75, z - 1)), { r, ...o });
}
// ---- 下雪：一大盒雪花跟著鏡頭，在顯示卡裡往下飄（不用每格算位置）
function snowFall() {
  const N = MAP_LITE ? 500 : 1600, B = 28, p = new Float32Array(N * 3), r = rnd32(5);
  for (let i = 0; i < N * 3; i++) p[i] = r() * B;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const U = (SNOW.fallU = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uS: { value: (MAP_LITE ? 26 : 22) * Math.min(2, renderer.getPixelRatio()) } });
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; uniform vec3 uC; uniform float uS; varying float vA;
      void main() { const float B = ${B.toFixed(1)}; vec3 q = position; q.y -= uT * (0.55 + 0.35 * fract(position.x * 7.3)); q.x += uT * 0.25 + 0.3 * sin(uT * 0.7 + position.z); q.z += 0.25 * sin(uT * 0.5 + position.x);
        vec3 w = uC + mod(q - uC + B * 0.5, B) - B * 0.5; vec4 mv = modelViewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; gl_PointSize = uS * (0.6 + 0.6 * fract(position.y * 3.1)) / max(d, 0.5); vA = smoothstep(0.4, 1.5, d) * (1.0 - smoothstep(B * 0.35, B * 0.5, d)); }`,
    fragmentShader: `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.15, length(c)) * vA * 0.85; if (a < 0.02) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, a); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.raycast = () => {}; pts.renderOrder = 5;
  return pts;
}
function snowTick(dt, t) {
  if (SNOW.fallU) { SNOW.fallU.uT.value = t; SNOW.fallU.uC.value.copy(camera.position); }
  if (SNOW.blink && !MAP_LITE) SNOW.blink.forEach((b, k) => b.mat.color.copy(b.base).multiplyScalar(0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.57))));
}
// ---- 整張地圖
function snowBuild() {
  const g = new THREE.Group(); g.userData.mapScene = true; MAPX.softKind = 'snow';
  hfInit();
  const { W } = state.building, sn = snowTex(), P = [], G = [], bulbs = [];
  snowStands(P, bulbs, W / 2); snowBigTree(P, G, bulbs);
  snowCabin(P, G, -14, -24.5, 0); snowCabin(P, G, 14, -24.5, 0, 4.6, 4.0); snowCabin(P, G, -30, -5, Math.PI / 2, 5.0, 4.2); snowCabin(P, G, 30, 6, -Math.PI / 2, 4.8, 4.0);
  snowSleigh(P, -7.6, -17.6);
  snowMan(P, 21, -9.5, -Math.PI / 2 - 0.4, 1, 0); snowMan(P, -21.5, 7.5, Math.PI / 2 + 0.3, 0.95, 1); snowMan(P, 9, -17, Math.PI * 0.95, 0.8, 1); snowMan(P, 22.5, 10, -Math.PI / 2 + 0.5, 1.1, 0);
  for (const [x, z] of [[-23, -12], [23.5, -14], [-23.5, 13.5], [23.5, 13.5]]) {   // 端線後面的小聖誕樹（有彩球、燈泡）
    const y = snowLandY(x, z) - 0.1, r = rnd32(Math.round(x * 3 - z));
    P.push(snowPineGeo(3.6, 1.3, 4, 0.5, MAP_LITE ? 9 : 12).applyMatrix4(mapM4(x, y, z, r() * 6)));
    for (let i = 0; i < (MAP_LITE ? 10 : 18); i++) { const f = r() * 0.85, a = r() * 6.28, rr = 1.3 * (1 - 0.78 * f) * 0.85; snowSph(P, 0.08, [SC.red, SC.gold, '#2E6FD0', '#C9D3DE'][i % 4], x + Math.cos(a) * rr, y + 3.6 * (0.16 + 0.74 * f), z + Math.sin(a) * rr, 1, 1, 1, 7); }
    for (let i = 0; i < 30; i++) { const f = i / 30 * 0.92, a = f * 6.28 * 4, rr = 1.3 * (1 - 0.78 * f) * 0.95; bulbs.push([x + Math.cos(a) * rr, y + 3.6 * (0.16 + 0.74 * f) - 0.08, z + Math.sin(a) * rr, i % 4]); }
    snowGift(P, x + 0.9, z + 0.4, 0.4, 0.3, 0.35, SC.red, SC.gold, 0.4); snowGift(P, x - 0.7, z + 0.8, 0.3, 0.35, 0.3, '#2E6FD0', SC.white, 1.1);
  }
  for (let i = 0; i < 7; i++) snowCane(P, -4.2 + i * 1.4 + (i > 2 ? 0 : 0), -16.3, Math.PI / 2 + (i % 2 ? 0.25 : -0.25), 0.95);   // 聖誕樹前一排糖果柺杖
  const lamps = [[-13, -16.4], [13, -16.4], [-20, -16.4], [20, -16.4]];
  for (const [x, z] of lamps) snowLamp(P, G, x, z);
  snowString(bulbs, -13, 3.35, -16.4, -20, 3.35, -16.4, 14, 0.5); snowString(bulbs, 13, 3.35, -16.4, 20, 3.35, -16.4, 14, 0.5);
  snowPeople(P);
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.6, side: THREE.DoubleSide }));
  props.castShadow = !MAP_LITE; props.receiveShadow = true; props.raycast = () => {};
  const glow = new THREE.Mesh(mergeGeometries(G, false), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })); glow.raycast = () => {};
  g.add(...mapBuildGround(sn), props, glow, ...snowBulbs(bulbs), ...snowForest(), ...mapBuildFans(W / 2, snowSeat), snowFall());
  MAPX.sand = sn;
  return g;
}
