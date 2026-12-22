// ---------------------------------------------------------------- 聖誕雪地（2026-12-21 使用者：「想要做聖誕節的雪地地圖 元素場地是雪,木屋,聖誕樹,聖誕節裝飾.雪人,雪橇,觀眾,聖誕老公公」
//   「雪地要厚 踩進去會有陷下去的感覺 但不會影響走路跑步手感 鋪下去也會有凹陷的形狀」「讓地圖不會像沙灘一樣變成讓手機很燙」）
// 跟沙灘同一套（03-z-map-scene.js）：球館資料照舊，只藏起來換景；沒有牆、沒有屋頂；球落地陷進雪裡不彈（BALL_OPEN.sand）
// 厚雪：整片雪面比鞋底高 1～4 cm（站著鞋底就埋在雪裡）；腳印 5.5～7 cm、撲救壓出整個人的形狀 8 cm，用沙灘那張高度圖畫，
//   只改畫面、人和球的物理照平地算 → 走路跑步手感跟其他場地一樣；雪不會被風吹平，痕跡一直留著
// 配置：+z 原本是看台（12-22 拆掉改成聖誕市集）（跟沙灘同一個位置：觀賽視角、電腦走位範圍都不用改）；-z 那邊是聖誕村（大聖誕樹、兩間木屋、雪橇＋麋鹿＋聖誕老公公）；
//   兩邊端線後面各一間木屋、雪人、小聖誕樹（從自己底線往對面看得到）；最外圈一圈雪松、遠處雪山
// 手機（MAP_LITE）：樹、人的面數少、樹少一半；雪坑不找影子（凹越深越藍）；雪花少；擺設不投影；燈泡不閃
const SNOW = { fallU: null, blink: null, aurU: null, fairyU: null, t: 0 };
const SNOW_V2 = new THREE.Vector2();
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
// 天空（12-21 使用者「天空太亮 想要極光 但又不能暗到看不到球」）：剛入夜的深藍，地平線留一圈亮一點的藍（樹、看台的輪廓看得出來），
//   星星、月亮；極光＝綠色的光幕、上緣帶一點紫：電腦是會慢慢飄的一層（snowAurora），手機直接畫在天空貼圖裡（不會動、不多畫一層）
const SNOW_MOON = new THREE.Vector3(-0.42, 0.5, -0.76).normalize();
function snowSkyTex(aur) {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const C = (h) => new THREE.Color(h), zen = C('#070D22'), mid = C('#11214A'), hor = C('#3B5C8C'), low = C('#2A3F62'), col = new THREE.Color();
  for (let y = 0; y < H; y++) { const e = (0.5 - (y + 0.5) / H) * Math.PI, t = e / (Math.PI / 2); col.copy(e < 0 ? low : t > 0.22 ? mid.clone().lerp(zen, Math.pow((t - 0.22) / 0.78, 0.7)) : hor.clone().lerp(mid, Math.pow(t / 0.22, 0.8))); c.fillStyle = '#' + col.getHexString(); c.fillRect(0, y, W, 1); }
  const r = rnd32(52);
  for (let i = 0; i < 1600; i++) { const y = H * 0.5 * Math.pow(r(), 0.7) * 0.94, x = r() * W, b = r(); c.fillStyle = `rgba(255,255,255,${(0.25 + 0.75 * b * b) * Math.min(1, (H * 0.48 - y) / 60)})`; c.fillRect(x, y, b > 0.93 ? 2 : 1, b > 0.93 ? 2 : 1); }   // 星星（越靠地平線越淡）
  const at = (d) => [(Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * W, (0.5 - Math.asin(d.y) / Math.PI) * H], [mx, my] = at(SNOW_MOON);
  for (const [rad, a] of [[180, 0.1], [60, 0.22], [13, 1]]) { const g = c.createRadialGradient(mx, my, 0, mx, my, rad); g.addColorStop(0, `rgba(236,242,255,${a})`); g.addColorStop(rad > 20 ? 1 : 0.8, 'rgba(236,242,255,0)'); c.fillStyle = g; c.fillRect(mx - rad, my - rad, rad * 2, rad * 2); }
  if (aur) {   // 手機：極光畫進天空
    c.globalCompositeOperation = 'lighter';
    for (const b of SNOW_AUR) for (let x = 0; x < W; x += 2) {
      const u = x / W, w = snowAurW(b, u); if (w <= 0) continue;
      const yb = H * (0.5 - (b.e0 + b.amp * Math.sin(u * b.k + b.ph) + 0.6 * b.amp * Math.sin(u * b.k * 2.3 + b.ph * 1.7)) / 180), hh = H * b.h / 180 * (0.7 + 0.5 * mapVN(u * 60 + b.ph, 0.5)), ray = 0.55 + 0.45 * mapVN(u * 160 + b.ph * 3, 1.5);
      const g = c.createLinearGradient(0, yb, 0, yb - hh); g.addColorStop(0, 'rgba(70,255,170,0)'); g.addColorStop(0.08, `rgba(70,255,170,${0.5 * w * ray})`); g.addColorStop(0.45, `rgba(60,230,190,${0.26 * w * ray})`); g.addColorStop(0.8, `rgba(150,90,230,${0.14 * w * ray})`); g.addColorStop(1, 'rgba(150,90,230,0)');
      c.fillStyle = g; c.fillRect(x, yb - hh, 2, hh);
    }
    c.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
// 極光帶：方位（0～1 繞一圈）從 u0 到 u1、底邊仰角 e0 度上下彎、光幕高 h 度
const SNOW_AUR = [{ u0: 0.02, u1: 0.42, e0: 16, amp: 5, k: 13, ph: 0.4, h: 26 }, { u0: 0.3, u1: 0.66, e0: 22, amp: 6, k: 9, ph: 2.1, h: 30 }, { u0: 0.55, u1: 0.98, e0: 14, amp: 4, k: 15, ph: 4.2, h: 22 }];
function snowAurW(b, u) { const L = b.u1 - b.u0, f = (u - b.u0) / L; return f <= 0 || f >= 1 ? 0 : Math.sin(Math.PI * f) ** 0.6; }
// 電腦：一圈半透明的光幕掛在 300 m 外，光束慢慢左右飄、亮度一波一波（只在顯示卡算）
function snowAurora() {
  const N = 160, R = 320, pos = [], uv = [], idx = [];
  for (let b = 0; b < SNOW_AUR.length; b++) {
    const A = SNOW_AUR[b], base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = A.u0 + (A.u1 - A.u0) * i / N, ph = (u - 0.5) * 2 * Math.PI, e = (A.e0 + A.amp * Math.sin(u * A.k + A.ph) + 0.6 * A.amp * Math.sin(u * A.k * 2.3 + A.ph * 1.7)) * Math.PI / 180;
      for (const top of [0, 1]) { const el = e + top * A.h * Math.PI / 180, rr = R * Math.cos(el); pos.push(Math.cos(ph) * rr, R * Math.sin(el), Math.sin(ph) * rr); uv.push(u * 40 + b * 7, top, snowAurW(A, u)); }
      if (i) { const k = base + (i - 1) * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(idx);
  const U = (SNOW.aurU = { uT: { value: 0 } });
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec3 aU; varying vec3 vU; void main() { vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + cameraPosition * vec3(1.0, 0.0, 1.0), 1.0); }`,
    fragmentShader: `uniform float uT; varying vec3 vU;
      float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
      void main() {
        float x = vU.x + 0.6 * sin(uT * 0.07 + vU.x * 0.05), y = vU.y;
        float rays = 0.45 + 0.55 * n1(x * 3.0 + uT * 0.25) * n1(x * 7.0 - uT * 0.4);
        float wave = 0.65 + 0.35 * sin(uT * 0.35 + vU.x * 0.6);
        float a = vU.z * rays * wave * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.35, 1.0, y));
        vec3 c = mix(vec3(0.27, 1.0, 0.66), vec3(0.24, 0.85, 0.8), smoothstep(0.1, 0.5, y)); c = mix(c, vec3(0.6, 0.36, 0.92), smoothstep(0.5, 0.95, y));
        gl_FragColor = vec4(c * a * 0.55, 1.0);
      }`,
  });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = -1; o.raycast = () => {};
  return o;
}
function snowLight() {
  const sky = MAPX.sky || (MAPX.sky = snowSkyTex(MAP_LITE));
  scene.background = sky;
  if (!MAPX.env) { const pm = new THREE.PMREMGenerator(renderer); MAPX.env = pm.fromEquirectangular(sky).texture; pm.dispose(); }
  scene.environment = MAPX.env;
  scene.fog = new THREE.Fog('#22365A', 70, 420);
  /* 夜裡但要看得到球：天光（藍）＋月光（從村子那邊斜照）加起來，球、人、雪地的亮度大約是白天的六成；燈泡、窗戶自己會亮 */
  hemi.color.set('#8FB0E6'); hemi.groundColor.set('#B9C9E2'); hemi.intensity = 1.05;
  sun.color.set('#CFDDFF'); sun.intensity = 1.55; sun.position.copy(SNOW_SUN);
  fill.intensity = 0.3; ground.visible = false;
  BALL_OPEN.on = BALL_OPEN.sand = true;
  if (MAPX.sandU) MAPX.sandU.uSunL.value = SNOW_SUN.clone().normalize();   // 雪坑的影子照這個光算
}
// ---- 走得到的範圍：擋住看得到的東西（看台、聖誕樹、雪橇、雪人、木屋）
const SNOW_SOLID = [[0, 17.6, 13, 1.1], [0, -20, 3.4, 3.4], [-6.1, -17.6, 2.9, 0.75], [-10.4, -16.4, 0.3, 0.3], [0, -16.3, 4.5, 0.15], [5.9, -16.8, 0.65, 0.35], [-2.8, -17.2, 0.3, 0.3], [-20.6, -11.2, 0.3, 0.3], [21.05, 12.6, 0.5, 0.4], [-22, 4, 0.3, 0.3], [-13, -16.4, 0.15, 0.15], [13, -16.4, 0.15, 0.15], [-20, -16.4, 0.15, 0.15], [20, -16.4, 0.15, 0.15], [21, -9.5, 0.6, 0.6], [-21.5, 7.5, 0.6, 0.6], [9, -17, 0.6, 0.6], [22.5, 10, 0.6, 0.6], [-23, -12, 0.9, 0.9], [23.5, -14, 0.9, 0.9], [-23.5, 13.5, 0.9, 0.9], [23.5, 13.5, 0.9, 0.9], [-10, -20.5, 0.15, 0.15], [10, -20.5, 0.15, 0.15]];   // 最後兩個：燈帶的細桿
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
// ---- 12-22 使用者「樹跟物件都做的不寫實不好看」→ 松樹改成一片片往外伸、往下垂的枝葉（像真的冷杉）：
//   每片枝葉＝一張彎的長條，貼「針葉」貼圖（細枝＋兩邊一排排針葉，透明的地方挖空）；上面那面有積雪、下面那面深綠
//   貼圖左半＝沒雪（下面）、右半＝同一片枝葉積了雪（上面）；兩半外形一樣，正反面看起來是同一片
//   每棵樹：一輪一輪的枝葉（下面長、下垂多；上面短、往上翹）＋中間補幾片；樹幹另外一個網格
function snowNeedleTex() {
  if (SNOW.needle) return SNOW.needle;
  const S = MAP_LITE ? 256 : 512, W = S * 2, cv = document.createElement('canvas'); cv.width = W; cv.height = S;
  const c = cv.getContext('2d'), G = ['#16301f', '#1c3a25', '#23462c', '#2b5233', '#1f4128', '#335c3a'];
  const hw = (t) => S * 0.47 * Math.pow(t < 0.28 ? 0.55 + 0.45 * t / 0.28 : Math.max(0, (1 - t) / 0.72), 0.75);   // 枝葉半寬：靠樹幹窄、三成處最寬、尖端收掉
  const draw = (ox, snow) => {
    const r = rnd32(4242), Y = (t) => S * (1 - t), X0 = ox + S / 2, needle = (x, y, a, l) => { c.strokeStyle = G[Math.floor(r() * G.length)]; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y - Math.sin(a) * l); c.stroke(); };
    c.lineCap = 'round';
    const twigs = [];
    for (let t = 0.04; t < 0.93; t += 0.075) for (const sd of [-1, 1]) { const tt = t + (r() - 0.5) * 0.03, L = hw(tt) * (0.8 + 0.25 * r()), a = Math.PI / 2 - sd * (0.75 + 0.25 * r()); twigs.push([X0, Y(tt), a, L]); }
    twigs.push([X0, Y(0), Math.PI / 2, S * 0.97]);   // 中間主枝
    for (const [x, y, a, L] of twigs) {
      c.strokeStyle = '#3b2a1c'; c.lineWidth = S * (L > S * 0.9 ? 0.014 : 0.007); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y - Math.sin(a) * L); c.stroke();
      c.lineWidth = S * 0.0075;
      for (let d = 0; d < L; d += S * 0.011) {
        const px = x + Math.cos(a) * d, py = y - Math.sin(a) * d, k = 1 - d / L * 0.45;
        for (const s2 of [-1, 1]) needle(px, py, a + s2 * (0.85 + 0.35 * r()), S * (0.03 + 0.025 * r()) * k);
      }
      needle(x + Math.cos(a) * L, y - Math.sin(a) * L, a, S * 0.03);
    }
    if (!snow) return;
    // 積雪：沿著主枝、細枝靠裡面堆一坨一坨（先畫一點陰影、再畫白的）
    for (const [x, y, a, L] of twigs) for (let d = 0; d < L * 0.85; d += S * 0.022) {
      if (r() > 0.78) continue;
      const px = x + Math.cos(a) * d, py = y - Math.sin(a) * d, rad = S * (0.018 + 0.022 * r()) * (1 - d / L * 0.5);
      c.fillStyle = '#b9c8db'; c.beginPath(); c.ellipse(px, py + rad * 0.35, rad * 1.15, rad * 0.9, a, 0, 6.29); c.fill();
      c.fillStyle = r() < 0.5 ? '#f4f7fb' : '#e8eef6'; c.beginPath(); c.ellipse(px, py, rad * 1.05, rad * 0.8, a, 0, 6.29); c.fill();
    }
  };
  draw(0, false); draw(S, true);
  // 透明的地方也填綠色（縮小貼圖時邊緣才不會黑一圈）：顏色另外畫一張有底色的，透明度用原本那張
  const A = c.getImageData(0, 0, W, S).data, cv2 = document.createElement('canvas'); cv2.width = W; cv2.height = S; const c2 = cv2.getContext('2d');
  c2.fillStyle = '#1f3d27'; c2.fillRect(0, 0, W, S); c2.drawImage(cv, 0, 0);
  const B = c2.getImageData(0, 0, W, S).data;
  for (let i = 3; i < B.length; i += 4) B[i] = Math.min(255, A[i] * 1.25);
  const t = new THREE.DataTexture(B, W, S, THREE.RGBAFormat); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = MAP_LITE ? 1 : 4; t.needsUpdate = true;
  return (SNOW.needle = t);
}
function snowFirMat() {
  const map = snowNeedleTex(), m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.88, envMapIntensity: 0.45 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSnow; varying float vSnow;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvSnow = aSnow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSnow;').replace('#include <map_fragment>',
      'vec4 tA = texture2D(map, vMapUv), tB = texture2D(map, vMapUv + vec2(0.5, 0.0)); float sn = gl_FrontFacing ? vSnow : 0.0; diffuseColor *= mix(tA, tB, sn);');
  };
  m.customProgramCacheKey = () => 'snowFir';
  return m;
}
// 一棵冷杉的枝葉（不含樹幹）；snow＝上面積雪多少（0～1）
//   效能（使用者：「不要因為提升品質而導致玩家卡頓」）：細節分三級，面數跟舊的一層層圓錐差不多
//   near＝大聖誕樹、端線小樹（約 1600 面，只有 5 棵）；far＝外圈森林（約 280 面，跟舊的差不多）；手機一律 lite（約 150 面）
//   遠的枝葉一片只有一段（4 面）、片數多 → 看起來密；樹裡面一個深綠圓錐（樹心），枝葉縫看到的是深綠不是天空
const SNOW_FIR_LOD = { near: { S: 2, n: 16, k: 7, kx: 3, fill: 26 }, far: { S: 1, n: 10, k: 5, kx: 2, fill: 4 }, lite: { S: 1, n: 7, k: 4, kx: 1, fill: 0 } };
function snowFirGeo(H, R, snow = 0.8, seed = 7, lod = 'near') {
  const D = SNOW_FIR_LOD[MAP_LITE ? 'lite' : lod], r = rnd32(seed), S = D.S, pos = [], uv = [], col = [], sn = [], idx = [];
  const frond = (y, a, L, up, droop, sAmt, tint) => {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, base = pos.length / 3, W = L * 1.0, roll = (r() - 0.5) * 0.25;
    for (let i = 0; i <= S; i++) {
      const s = i / S, cx = dx * (0.04 + L * s), cy = y + L * (up * s - droop * s * s), cz = dz * (0.04 + L * s), rg = W * 0.14 * (1 - 0.6 * s);
      for (let j = 0; j < 3; j++) {
        const side = j - 1, lift = j === 1 ? rg : -rg * 0.35 + side * roll * W * 0.5;
        pos.push(cx + px * W / 2 * side, cy + lift, cz + pz * W / 2 * side); uv.push(j / 4, s); sn.push(sAmt); col.push(tint, tint * (0.97 + 0.06 * r()), tint);
      }
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < 2; j++) { const a0 = base + i * 3 + j, b0 = a0 + 3; idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0); }
  };
  const n = D.n, rad = (f) => R * Math.pow(Math.max(0, 1 - f * 0.95), 0.75) + 0.15;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), y = H * (0.1 + 0.8 * f), k = Math.max(3, Math.round(D.k + D.kx * (1 - f))), a0 = r() * 6.28;
    for (let j = 0; j < k; j++) {
      const a = a0 + (j / k) * 6.28 + (r() - 0.5) * 0.5, L = rad(f) * (0.85 + 0.3 * r());
      frond(y + (r() - 0.5) * H * 0.03, a, L, 0.1 + 0.12 * f, 0.2 + 0.3 * (1 - f), snow * (0.35 + 0.5 * r()) * (0.6 + 0.4 * (1 - f)), 0.85 + 0.25 * r());
    }
  }
  for (let i = 0, m = D.fill; i < m; i++) { const f = 0.05 + r() * 0.85; frond(H * (0.12 + 0.8 * f), r() * 6.28, rad(f) * (0.55 + 0.25 * r()), 0.2, 0.3, snow * 0.6 * r(), 0.8 + 0.2 * r()); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aSnow', new THREE.Float32BufferAttribute(sn, 1)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// 樹上 f（0＝底、1＝頂）、角度 a 那一圈枝葉外緣的位置（掛彩球、燈泡用）；out＝往外幾成
const snowFirAt = (H, R, f, a, out = 1) => { const rr = (R * Math.pow(Math.max(0, 1 - f * 0.95), 0.75) + 0.15) * out; return [Math.cos(a) * rr, H * (0.12 + 0.8 * f) - rr * 0.22 * (1 - f), Math.sin(a) * rr]; };
// 樹幹（只露底下一截）＋樹心（深綠圓錐，一直到樹頂當尖端）
const snowTrunkGeo = (H, R) => mergeGeometries([mapCol(new THREE.CylinderGeometry(R * 0.04, R * 0.07, H * 0.3, 6).translate(0, H * 0.15, 0), '#3A281C'),
  snowPaint([], new THREE.ConeGeometry(R * 0.3, H * 0.92, MAP_LITE ? 6 : 8, 1, true).translate(0, H * 0.54, 0), (x, y) => snowMix('#14281A', '#22432B', y / H + 0.3 * (mapVN(x * 5, y * 3) - 0.5)))], false);
// 一棵單獨的樹（大聖誕樹、端線後的小樹）：樹幹併進擺設，枝葉放進 F；全部的樹最後併成一個網格（snowFirMerged，一次畫完）
function snowFirMesh(P, F, H, R, snow, seed, m) { P.push(snowTrunkGeo(H, R).applyMatrix4(m)); F.push(snowFirGeo(H, R, snow, seed).applyMatrix4(m)); }
function snowFirMerged(F) {
  const mat = snowFirMat(), mesh = new THREE.Mesh(mergeGeometries(F, false), mat);
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaTest: 0.38 });   // 影子照枝葉挖空
  mesh.castShadow = !MAP_LITE; mesh.receiveShadow = !MAP_LITE; mesh.raycast = () => {}; return mesh;
}
// ---- 12-22 擺設寫實一點：照「位置＋法線」一點一點上色（原木頭尾的年輪、樹皮深淺、石頭一塊塊、雪的背光面偏藍）
const snowC = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k), snowMix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
function snowPaintN(list, geo, fn, m) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const c = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (m) g.applyMatrix4(m); list.push(g); return g;
}
const snowM = (m, x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
// 原木（沿 y 軸）：樹皮一段段深淺＋頭尾切面淺色年輪
function snowLog(P, len, rad, base, seed, m) {
  const g = new THREE.CylinderGeometry(rad * (0.96 + 0.08 * mapVN(seed, 1)), rad, len, MAP_LITE ? 6 : 8, MAP_LITE ? 1 : Math.max(2, Math.round(len * 0.7)));
  snowPaintN(P, g, (x, y, z, nx, ny) => {
    if (Math.abs(ny) > 0.9) { const d = Math.hypot(x, z) / rad; return d > 0.86 ? snowC('#4A2E1A') : snowC('#C79C6B', 0.82 + 0.2 * Math.abs(Math.sin(d * 20 + seed))); }
    return snowC(base, 0.72 + 0.45 * mapVN(y * 3 + seed * 7, Math.atan2(z, x) * 1.6 + seed));
  }, m);
}
// 一塊蓬蓬的雪（圓邊、上面凹凸不平、下面背光偏藍）
function snowPillow(P, w, h, d, m, seed = 0) {
  const g = new THREE.BoxGeometry(w, h, d, Math.max(3, Math.round(w * (MAP_LITE ? 1 : 1.6))), MAP_LITE ? 2 : 3, Math.max(3, Math.round(d * (MAP_LITE ? 1 : 1.6)))), p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(), cl = THREE.MathUtils.clamp;
  const r = h * 0.48, hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); q.set(cl(v.x, -hx, hx), cl(v.y, -hy, hy), cl(v.z, -hz, hz)); const o = v.clone().sub(q); if (o.lengthSq() > 1e-9) o.setLength(r); v.copy(q).add(o);
    if (v.y > -h * 0.2) v.y += h * 0.35 * (mapVN(v.x * 1.6 + seed, v.z * 1.6 - seed) - 0.5);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  snowPaintN(P, g, (x, y, z, nx, ny) => snowMix('#C3D0E2', '#F4F7FB', 0.55 + ny * 0.6 + 0.15 * (mapVN(x * 4 + seed, z * 4) - 0.5)), m);
}
// 木屋：一根根原木疊起來（四角交叉凸出）、斜屋頂上厚厚的雪、石頭煙囪、門上掛花圈、窗戶透出暖暖的光（glow）
function snowCabin(P, G, x, z, ry, w = 5.2, d = 4.2) {
  const m = mapM4(x, snowLandY(x, z) - 0.05, z, ry), add = (g, col) => P.push(mapCol(g, col, m)), log = 0.3, n = 8, H = n * log * 0.92, seg = MAP_LITE ? 6 : 8, r = rnd32(Math.round(x * 13 + z * 7));
  for (let i = 0; i < n; i++) {
    const y = log / 2 + i * log * 0.92, c = ['#7A4E2C', '#6E4526', '#84552F'][i % 3];
    for (const s of [-1, 1]) {
      snowLog(P, w + 0.5 + 0.12 * r(), log / 2, c, i * 2 + s + x, snowM(m, 0, y + (i % 2 ? log * 0.46 : 0), s * d / 2, 0, 0, Math.PI / 2));
      snowLog(P, d + 0.5 + 0.12 * r(), log / 2, c, i * 3 - s + z, snowM(m, s * w / 2, y + (i % 2 ? 0 : log * 0.46), 0, Math.PI / 2, 0, 0));
    }
  }
  // 山牆（三角形）＋屋頂兩片＋上面的雪
  const rise = 1.6, pitch = Math.atan2(rise, d / 2 + 0.5), slab = Math.hypot(d / 2 + 0.6, rise);
  for (const s of [-1, 1]) {
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-d / 2, 0, 0, d / 2, 0, 0, 0, rise, 0], 3)); tri.computeVertexNormals();
    const t2 = tri.clone(); t2.rotateY(Math.PI / 2 * (s > 0 ? 1 : -1)); t2.translate(s * (w / 2 + 0.02), H, 0); add(t2, '#6E4526');
    const rf = new THREE.BoxGeometry(w + 1.0, 0.16, slab); rf.rotateX(s * pitch); rf.translate(0, H + rise / 2 - 0.02, s * (d / 4 + 0.15)); add(rf, '#3B2A20');
    snowPillow(P, w + 1.15, 0.36, slab + 0.12, snowM(m, 0, H + rise / 2 + 0.2, s * (d / 4 + 0.17), s * pitch, 0, 0), x + s * 5);
    if (!MAP_LITE) for (let k = 0; k < 9; k++) { const ic = new THREE.ConeGeometry(0.035, 0.12 + r() * 0.22, 5); ic.rotateX(Math.PI); ic.translate(-w / 2 - 0.3 + (k + r() * 0.6) * (w + 0.6) / 9, H - 0.05 - 0.1, s * (d / 2 + 0.55)); add(ic, '#DDEBF7'); }   // 冰柱
  }
  { const ch = new THREE.BoxGeometry(0.62, 1.9, 0.62, 4, 12, 4); snowPaintN(P, ch, (px, py, pz) => { const row = Math.floor(py * 6.5), col = Math.floor((px + pz + (row % 2) * 0.08) * 6.5), h = mapHash(row * 7 + col, row - col * 3); return snowC(['#8E8A83', '#6F6B66', '#A29D95', '#7C7770'][Math.floor(h * 4)], 0.85 + 0.25 * h); }, snowM(m, w / 2 - 1.1, H + 1.1, -0.6));
    snowPillow(P, 0.78, 0.2, 0.78, snowM(m, w / 2 - 1.1, H + 2.12, -0.6), x); }
  // 正面（+z）：門、花圈、兩扇窗
  const fz = d / 2 + log / 2 + 0.02;
  { const dr = new THREE.BoxGeometry(0.95, 1.9, 0.08); dr.translate(0, 0.95, fz); add(dr, '#4E3220'); const wr = new THREE.TorusGeometry(0.26, 0.075, 6, MAP_LITE ? 10 : 16); wr.translate(0, 1.45, fz + 0.08); add(wr, SC.green); const bow = new THREE.BoxGeometry(0.16, 0.12, 0.05); bow.translate(0, 1.2, fz + 0.12); add(bow, SC.red); }
  for (const s of [-1, 1]) {
    const fr = new THREE.BoxGeometry(1.1, 1.0, 0.08); fr.translate(s * 1.55, 1.45, fz); add(fr, '#3B2A20');
    G.push(mapCol(new THREE.PlaneGeometry(0.9, 0.8).translate(s * 1.55, 1.45, fz + 0.05), '#FFC46B', m));   // 窗戶的暖光（不受光照，會亮）
    const bar = new THREE.BoxGeometry(0.06, 0.82, 0.03); bar.translate(s * 1.55, 1.45, fz + 0.07); add(bar, '#3B2A20'); const bar2 = new THREE.BoxGeometry(0.92, 0.06, 0.03); bar2.translate(s * 1.55, 1.45, fz + 0.07); add(bar2, '#3B2A20');
    snowPillow(P, 1.22, 0.14, 0.3, snowM(m, s * 1.55, 0.99, fz + 0.1), x * 3 + s);
  }
  { const drift = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2); drift.scale(w / 2 + 0.6, 0.35, 0.5); drift.translate(0, -0.05, -d / 2 - 0.25); add(drift, SC.snow); }   // 後面牆腳堆的雪
}
// 雪人：三顆雪球、炭塊眼睛釦子、紅蘿蔔鼻子、樹枝手、圍巾、帽子
function snowMan(P, x, z, ry, s = 1, hat = 0) {
  const m = mapM4(x, snowLandY(x, z) - 0.08, z, ry, 0, 0, s), add = (g, col) => P.push(mapCol(g, col, m)), seg = MAP_LITE ? 10 : 16;
  // 雪球：滾出來的不規則形狀（有點扁、表面一塊塊）、下半部背光偏藍、接縫處陰影
  const ball = (r, y) => { const g = new THREE.SphereGeometry(r, seg + 4, seg), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), k = 1 + 0.09 * (mapVN(px * 5 + y * 3, pz * 5 + py * 4) - 0.5) + 0.03 * (mapVN(px * 17, pz * 17 + py * 9) - 0.5); p.setXYZ(i, px * k * 1.03, py * k * 0.93, pz * k * 1.03); } g.computeVertexNormals();
    snowPaintN(P, g, (px, py, pz, nx, ny) => snowMix('#B9C7DA', '#F5F8FC', 0.62 + ny * 0.55 + 0.2 * (mapVN(px * 9 + y, pz * 9) - 0.5) - (py < -r * 0.75 ? 0.25 : 0)), snowM(m, 0, y, 0)); };
  ball(0.55, 0.48); ball(0.4, 1.2); ball(0.28, 1.72);
  const coal = (r, px, py, pz, k) => { const e = new THREE.DodecahedronGeometry(r, 0); e.scale(1, 0.8 + 0.3 * k, 0.75); e.rotateY(k * 3); e.translate(px, py, pz); add(e, SC.coal); };
  for (const sx of [-1, 1]) coal(0.038, sx * 0.1, 1.8, -0.245, sx > 0 ? 0.3 : 0.8);
  { const n = new THREE.ConeGeometry(0.05, 0.3, 8, 6); n.rotateZ(0.12); snowPaintN(P, n, (px, py) => snowC('#E8731C', 0.78 + 0.28 * Math.abs(Math.sin(py * 46))), snowM(m, 0.01, 1.71, -0.41, -Math.PI / 2 + 0.1, 0, 0)); }
  for (let i = 0; i < 3; i++) coal(0.045, 0, 1.03 + i * 0.15, -0.375 + Math.abs(i - 1) * 0.012, i * 0.37);
  for (const sx of [-1, 1]) { const a = new THREE.CylinderGeometry(0.018, 0.025, 0.75, 5); a.rotateZ(sx * 1.05); a.translate(sx * 0.62, 1.42, 0); add(a, '#5A3E2B'); const f = new THREE.CylinderGeometry(0.012, 0.015, 0.2, 4); f.rotateZ(sx * 0.4); f.translate(sx * 0.92, 1.63, 0); add(f, '#5A3E2B'); }
  // 針織圍巾：紅白條紋、垂下來的兩條尾巴有流蘇
  { const knit = (px, py, pz, i) => snowC(Math.floor(i) % 2 ? '#F1EEE8' : '#B3182A', 0.85 + 0.15 * Math.abs(Math.sin((px + pz) * 60)));
    const sc = new THREE.TorusGeometry(0.27, 0.07, 8, seg + 8); sc.scale(1, 1, 0.92); snowPaintN(P, sc, (px, py) => knit(px, py, 0, (Math.atan2(py, px) + 3.2) * 3.2), snowM(m, 0, 1.5, 0, Math.PI / 2, 0, 0));
    for (const [tx, tl, ang] of [[0.13, 0.42, 0.12], [0.02, 0.32, -0.18]]) { const t = new THREE.BoxGeometry(0.13, tl, 0.035, 1, 8, 1); snowPaintN(P, t, (px, py) => knit(px, py, 0, (py + tl) * 18), snowM(m, tx, 1.47 - tl / 2, -0.27, -0.2, 0, ang)); for (let f = 0; f < 4; f++) { const fr = new THREE.CylinderGeometry(0.008, 0.008, 0.06, 3); fr.translate(tx - 0.05 + f * 0.033 + Math.sin(ang) * tl, 1.47 - tl - 0.03, -0.27); add(fr, '#B3182A'); } } }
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
function snowBigTree(P, G, bulbs, M) {
  const x = 0, z = -20, y = snowLandY(x, z) - 0.1, H = 9, R = 3.1, seg = MAP_LITE ? 12 : 18, r = rnd32(9);
  snowFirMesh(P, M, H, R, 0.3, 9, mapM4(x, y, z));
  const at = (f, a, out = 1.0) => { const [dx, dy, dz] = snowFirAt(H, R, f, a, out); return [x + dx, y + dy, z + dz]; };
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
// 燈帶（12-22 使用者照片「雪地可以加一些燈帶但是不影響球場」）：從大聖誕樹頂往外拉一條條暖白小燈（少數藍色），
//   垂到樹後、兩邊的細桿和前面的路燈上，外圈再一段一段垂掛連起來，像一頂燈的帳篷；全部在樹那一側（z＜-16），球場上面沒有
//   12-22 使用者「太明顯太粗了 不要那麼亮」：光點縮小、亮度砍一半
//   一顆燈＝一個點、整片一次畫完（一個畫圖指令），亮光用一張小圓光貼圖；電腦慢慢一閃一閃，手機燈少一半
function snowFairy(P) {
  const top = [0, snowLandY(0, -20) + 8.75, -20], per = MAP_LITE ? 0.6 : 0.25, pos = [], col = [], ph = [], r = rnd32(23);
  const poles = [[-10, -20.5], [10, -20.5], [-8, -27.5], [8, -27.5], [0, -31]].map(([x, z]) => [x, snowLandY(x, z) - 0.05 + 4.2, z]);
  for (const [x, yTop, z] of poles) { const y = yTop - 4.2; mapCyl(P, 0.05, 0.065, 4.25, '#22262B', x, y, z, 8); mapBox(P, 0.16, 0.08, 0.16, SC.snow, x, yTop + 0.04, z); }
  const ring = [[-13, 3.35, -16.4], poles[0], poles[2], poles[4], poles[3], poles[1], [13, 3.35, -16.4]];   // 外圈：前面兩支路燈→兩邊細桿→樹後
  const add = (a, b, sag) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(3, Math.round(L / per));
    for (let i = 1; i < n; i++) { const t = i / n, blue = r() < 0.18; pos.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t);
      col.push(...(blue ? [0.45, 0.7, 1.0] : [1.0, 0.8, 0.5])); ph.push(r() * 6.28); } };
  const fan = [];   // 樹頂往外：每個掛點一條，兩個掛點中間再多兩條垂到外圈那段垂掛的低點
  for (let i = 0; i < ring.length; i++) { fan.push(ring[i]); const b = ring[i + 1]; if (b) for (const f of [1 / 3, 2 / 3]) fan.push([ring[i][0] + (b[0] - ring[i][0]) * f, ring[i][1] + (b[1] - ring[i][1]) * f - 0.55 * 4 * f * (1 - f), ring[i][2] + (b[2] - ring[i][2]) * f]); }
  fan.push([-20, 3.35, -16.4], [20, 3.35, -16.4]);   // 再遠一點的兩支路燈也拉一條
  for (const p of fan) add(top, p, 0.45 + 0.012 * Math.hypot(p[0], p[2] + 20));
  for (let i = 0; i + 1 < ring.length; i++) add(ring[i], ring[i + 1], 0.55);
  // 12-22 使用者「想要多一點四周都有」：場地外圍一圈細桿（真人走不到的地方：兩端 x ±26.8 外、看台後面），
  //   一段一段垂掛兩層燈（高低各一條），從樹那邊的路燈接過來繞一圈；不經過球場上方
  const side = [-16, -8, 0, 8, 16, 23.5], back = [-18, -9, 0, 9, 18], pp = (x, z) => [x, snowLandY(x, z) - 0.05 + 4.2, z];
  const loop = [[-20, 3.35, -16.4], ...side.map((z) => pp(-26.8, z)), ...back.map((x) => pp(x, 23.5)), ...side.slice().reverse().map((z) => pp(26.8, z)), [20, 3.35, -16.4]];
  for (const [x, yTop, z] of loop) if (Math.abs(x) !== 20) { mapCyl(P, 0.05, 0.065, 4.25, '#22262B', x, yTop - 4.2, z, 8); mapBox(P, 0.16, 0.08, 0.16, SC.snow, x, yTop + 0.04, z); }
  for (let i = 0; i + 1 < loop.length; i++) { add(loop[i], loop[i + 1], 0.7); add([loop[i][0], loop[i][1] - 0.6, loop[i][2]], [loop[i + 1][0], loop[i + 1][1] - 0.6, loop[i + 1][2]], 1.3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1));
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.1, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
  SNOW.fairyU = { uT: { value: 0 }, uTw: { value: MAP_LITE ? 0 : 1 }, uS: { value: 0.26 * renderer.getDrawingBufferSize(new THREE.Vector2()).y }, uMap: { value: new THREE.CanvasTexture(cv) } };
  const mat = new THREE.ShaderMaterial({ uniforms: SNOW.fairyU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aPh; attribute vec3 color; uniform float uT, uTw, uS; varying vec3 vC;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        float k = 0.72 + 0.28 * uTw * sin(uT * (1.3 + 0.9 * fract(aPh * 3.7)) + aPh); vC = color * k;
        gl_PointSize = clamp(uS * projectionMatrix[1][1] * 0.5 / -mv.z, 1.5, 24.0); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec3 vC; void main() { float a = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vC * a * 0.95, a); }` });
  const pts = new THREE.Points(geo, mat); pts.raycast = () => {}; pts.computeBoundingSphere?.(); geo.computeBoundingSphere(); return pts;
}
// 外圈的雪松（同一個形狀、一棵一個位置）＋小聖誕樹（端線後面，有彩球）
// 遠處雪山（12-22 使用者「雪地遠處的山不寫實」：以前是幾個圓錐、又放在霧的最遠處，看起來像平平的剪影）
//   → 繞一整圈的山脈高度圖：尖的稜線（脊狀雜訊疊幾層）、陡的地方露出岩石、緩的地方積雪、山腳一圈深色森林
//   自己算一層淡淡的遠景藍（不吃場景的霧，霧在 420 m 就全蓋掉了）；一個網格一次畫，手機格子比較粗
function snowRidge(x, z) {
  let sum = 0, amp = 1, w = 1, f = 1 / 65;
  for (let o = 0; o < (MAP_LITE ? 4 : 6); o++) {
    let n = 1 - Math.abs(2 * mapVN(x * f + o * 17.3, z * f - o * 9.1) - 1); n *= n;
    sum += n * amp * w; w = Math.min(1, n * 1.8); amp *= 0.5; f *= 2.1;
  }
  return sum / 1.6;
}
function snowMountains() {
  const NA = MAP_LITE ? 140 : 300, NR = MAP_LITE ? 12 : 30, R0 = 150, R1 = 285;   // 極光光幕在 320 m：山要在它前面，山峰才擋得住極光
  const pos = new Float32Array(NA * NR * 3), hs = new Float32Array(NA * NR), rs = new Float32Array(NA * NR), idx = [];
  for (let a = 0; a < NA; a++) for (let j = 0; j < NR; j++) {
    const th = (a / NA) * Math.PI * 2, u = j / (NR - 1), r = R0 + (R1 - R0) * Math.pow(u, 0.8), x = Math.cos(th) * r, z = Math.sin(th) * r;
    const big = mapVN(x / 180 + 40, z / 180 - 13), env = hfSm((r - R0) / 80) * (1 - 0.35 * hfSm((r - 230) / 55));
    const h = env * (20 + 150 * Math.pow(big, 1.6)) * snowRidge(x, z) + env * 10 - 4, k = a * NR + j;
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; hs[k] = h; rs[k] = u;
  }
  for (let a = 0; a < NA; a++) for (let j = 0; j < NR - 1; j++) {
    const a2 = (a + 1) % NA, p = a * NR + j, q = a2 * NR + j;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(pos.length), c = new THREE.Color(), rock = new THREE.Color(), snow = new THREE.Color('#E9EFF8'), sh = new THREE.Color('#B9C7DE'), wood = new THREE.Color('#1F2D2A'), haze = new THREE.Color('#556C95');
  for (let k = 0; k < NA * NR; k++) {
    const x = pos[k * 3], z = pos[k * 3 + 2], h = hs[k], ny = nrm.getY(k), nz1 = mapVN(x / 10, z / 10), nz2 = mapVN(x / 28 + 7, z / 28);
    rock.set('#2E343E').lerp(new THREE.Color('#545B68'), nz1 * 0.9);
    const sn = hfSm((ny - 0.74 + 0.22 * (h / 140) + 0.3 * (nz2 - 0.5) + 0.12 * (nz1 - 0.5)) / 0.08);   // 緩坡、高處積雪；陡的地方是岩石
    c.copy(rock).lerp(snow, sn); if (sn > 0.5) c.lerp(sh, 0.35 * (1 - ny));                     // 背光的雪偏藍
    const tree = hfSm((27 + 15 * nz2 - h) / 7) * hfSm((ny - 0.45) / 0.15) * (0.6 + 0.4 * nz1);                       // 山腳的森林
    c.lerp(wood, tree * 0.9);
    c.lerp(haze, 0.15 + 0.35 * rs[k]);                                                           // 越遠越淡
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, fog: false, envMapIntensity: 0.6 }));
  m.raycast = () => {}; m.castShadow = m.receiveShadow = false;
  return m;
}
function snowForest() {
  const out = [], r = rnd32(77), spots = [];
  for (let i = 0, n = MAP_LITE ? 110 : 240; i < n; i++) {
    const a = r() * Math.PI * 2, d = 34 + r() * r() * 50, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d;
    if (z > 12 && z < 26 && Math.abs(x) < 16) continue;   // 看台後面留空（從場上看得到看台）
    spots.push([x, z, 0.75 + r() * 0.7, r() * 6.28]);
  }
  for (const [x, z] of [[-34, -20], [-38, -12], [-36, 16], [36, -18], [39, -6], [35, 18], [-20, -32], [20, -33], [-8, -34], [9, -36], [-28, 24], [28, 26]]) spots.push([x, z, 1 + r() * 0.4, r() * 6.28]);
  const im = new THREE.InstancedMesh(snowFirGeo(8, 2.4, 0.85, 77, 'far'), snowFirMat(), spots.length), tk = new THREE.InstancedMesh(snowTrunkGeo(8, 2.4), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), spots.length);
  spots.forEach(([x, z, s, ry], i) => { const m = mapM4(x, snowLandY(x, z) - 0.2, z, ry, 0, 0, s); im.setMatrixAt(i, m); tk.setMatrixAt(i, m); });
  for (const o of [im, tk]) { o.castShadow = false; o.receiveShadow = !MAP_LITE; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }
  out.push(snowMountains());
  return out;
}
// 12-22 看台拆掉（使用者「室外的拿掉」「空椅子也拿掉 不如換其他的東西讓地圖更好看」）→ 原本看台那塊（z 13～21）改成市集
//   使用者給照片「攤位應該會長這樣 白色遮陽 白色小桌子 然後排連在一起好幾攤」：七攤排成一排（微微彎），每攤一支白色方形大陽傘、
//   鋪白桌巾的小桌子、桌上一盞暖黃小燈和小東西；傘底下自己亮（像照片被燈照亮）；傘頂之間拉一串串燈泡，後面一排雪松
//   全部併進雪地擺設那一件（不多畫圖指令）
const SNOW_MKT = [-12, -8, -4, 0, 4, 8, 12].map((x) => [x, 16.9 + 0.012 * x * x]);
function snowMarket(P, G, bulbs, M) {
  // 12-22 使用者「市集再做的寫實一點」：傘改成上尖下緩兩段＋八根傘骨＋頂上小帽、傘柱有底座和手搖把；桌巾從桌面垂下來、下擺寬一點；
  //   桌上有木盤、玻璃罐、麵包籃、小盆栽、價格牌、木箱疊在桌邊；攤主的高腳凳、桌子底下的紙箱；燈改成玻璃罩小燈；地上被燈照到的暖色光暈（snowMarketPools）
  const r = rnd32(181), tops = [], tri = (a, b, c, col, list = P) => mapTri(list, [a, b, c], col, new THREE.Matrix4());
  for (const [x, z] of SNOW_MKT) {
    const y = snowLandY(x, z) - 0.03, ry = -x * 0.02, cx = x, cz = z + 0.55, c = Math.cos(ry), sn = Math.sin(ry);
    const W = (dx, dz) => [cx + dx * c + dz * sn, cz - dx * sn + dz * c];   // 傘的座標（跟著傘轉一點）
    // 傘柱＋十字底座＋手搖把
    mapCyl(P, 0.035, 0.035, 2.9, '#E2E1DC', cx, y, cz, 8); mapBox(P, 0.9, 0.06, 0.12, '#9A9A96', cx, y + 0.03, cz, ry); mapBox(P, 0.12, 0.06, 0.9, '#9A9A96', cx, y + 0.03, cz, ry);
    mapBox(P, 0.05, 0.05, 0.14, '#B8B8B4', cx, y + 1.5, cz + 0.07, ry); mapCyl(P, 0.04, 0.04, 0.05, '#2A2A2A', cx, y + 1.48, cz + 0.15, 6);
    // 傘面：上段尖（高 0.55）、下段緩（外圈）；四角方傘，裡面一層自己亮
    const H0 = y + 2.55, rimR = 1.85, midR = 1.15, apex = [cx, H0 + 0.8, cz], mid = [], rim = [];
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, [mx, mz] = W(Math.cos(a) * midR, Math.sin(a) * midR), [rx, rz] = W(Math.cos(a) * rimR, Math.sin(a) * rimR); mid.push([mx, H0 + 0.3, mz]); rim.push([rx, H0, rz]); }
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4, lift = 0.012;
      tri(apex, mid[n], mid[k], '#F5F4EF'); tri(mid[k], mid[n], rim[n], '#F2F1EC'); tri(mid[k], rim[n], rim[k], '#F2F1EC');
      const dn = (p) => [p[0], p[1] - lift, p[2]]; tri(dn(apex), dn(mid[k]), dn(mid[n]), '#F3D3A0', G); tri(dn(mid[k]), dn(rim[n]), dn(mid[n]), '#EFCB92', G); tri(dn(mid[k]), dn(rim[k]), dn(rim[n]), '#EFCB92', G);
      const e0 = rim[k], e1 = rim[n]; tri(e0, e1, [e1[0], e1[1] - 0.16, e1[2]], '#ECEBE5'); tri(e0, [e1[0], e1[1] - 0.16, e1[2]], [e0[0], e0[1] - 0.16, e0[2]], '#ECEBE5');   // 傘邊垂布
    }
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, [rx, rz] = W(Math.cos(a) * rimR * (k % 2 ? 1 : 0.72), Math.sin(a) * rimR * (k % 2 ? 1 : 0.72)), ty = H0 - 0.03 + (k % 2 ? 0 : 0.1), v = new THREE.Vector3(rx - cx, ty - (H0 + 0.2), rz - cz), L = v.length();
      const g = new THREE.CylinderGeometry(0.012, 0.012, L, 4); g.translate(0, L / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); P.push(mapCol(g, '#CFCFCA', new THREE.Matrix4().compose(new THREE.Vector3(cx, H0 + 0.2, cz), q, new THREE.Vector3(1, 1, 1)))); }   // 傘骨（從傘柱撐到傘面）
    mapCyl(P, 0.05, 0.03, 0.12, '#DADAD5', cx, H0 + 0.78, cz, 8);   // 頂上小帽
    // 桌子：桌面＋垂下來的桌巾（上窄下寬一點）＋桌腳露一點
    mapBox(P, 1.8, 0.04, 0.82, '#F8F7F3', x, y + 0.78, z, ry);
    { const g = new THREE.CylinderGeometry(0.66, 0.74, 0.66, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(1.36, 1, 0.63); P.push(mapCol(g, '#F1F0EA', mapM4(x, y + 0.45, z, ry))); }
    // 桌上：木盤、玻璃罐、麵包籃、小盆栽、價格牌、熱紅酒杯
    const top = y + 0.8, at = (dx, dz) => [x + dx * c + dz * sn, z - dx * sn + dz * c];
    { const [px, pz] = at(-0.55, -0.05); mapCyl(P, 0.24, 0.24, 0.03, '#9C7148', px, top, pz, 12); for (let k = 0; k < 4; k++) snowSph(P, 0.055, ['#C98A3E', '#B5162B', '#D9A93A', '#8A5A2B'][(k + x) & 3 & 3], px + Math.cos(k * 1.6) * 0.12, top + 0.07, pz + Math.sin(k * 1.6) * 0.1, 1, 0.8, 1, 6); }
    for (let k = 0; k < 3; k++) { const [px, pz] = at(-0.1 + k * 0.13, -0.18); mapCyl(P, 0.045, 0.045, 0.14, '#CFE3E6', px, top, pz, 8); mapCyl(P, 0.04, 0.04, 0.09, ['#B5162B', '#D9A93A', '#6B3A2A'][k], px, top + 0.01, pz, 8); mapCyl(P, 0.048, 0.048, 0.03, '#C9A24A', px, top + 0.14, pz, 8); }   // 果醬罐
    { const [px, pz] = at(0.4, -0.05); const b = new THREE.CylinderGeometry(0.2, 0.15, 0.12, 10, 1, true); P.push(mapCol(b, '#A8784E', mapM4(px, top + 0.06, pz))); for (let k = 0; k < 3; k++) { const g = new THREE.SphereGeometry(0.09, 8, 6); g.scale(1.6, 0.7, 0.8); P.push(mapCol(g, '#C68A45', mapM4(px + (k - 1) * 0.09, top + 0.12, pz + (k - 1) * 0.03, k))); } }   // 麵包籃
    { const [px, pz] = at(0.72, 0.18); mapCyl(P, 0.07, 0.055, 0.1, '#9A5A3A', px, top, pz, 8); snowSph(P, 0.09, '#2E5E3A', px, top + 0.16, pz, 1, 1.2, 1, 6); }   // 小盆栽
    { const [px, pz] = at(0.15, -0.36); mapBox(P, 0.22, 0.15, 0.02, '#2A2420', px, top + 0.08, pz, ry, -0.3); mapBox(P, 0.24, 0.17, 0.015, '#8A6A48', px, top + 0.08, pz + 0.006, ry, -0.3); }   // 價格小黑板
    { const [lx, lz] = at(-0.15, 0.22); mapCyl(P, 0.07, 0.08, 0.04, '#3A3A3E', lx, top, lz, 10); G.push(mapCol(new THREE.CylinderGeometry(0.065, 0.065, 0.16, 10), '#FFD596', mapM4(lx, top + 0.12, lz))); mapCyl(P, 0.075, 0.06, 0.03, '#3A3A3E', lx, top + 0.2, lz, 10); }   // 玻璃罩小燈
    // 桌邊疊兩個木箱、桌子後面一張高腳凳、底下一個紙箱
    { const [bx, bz] = at(1.15, -0.05); mapBox(P, 0.48, 0.32, 0.38, '#8E6A44', bx, y + 0.16, bz, ry + 0.1); mapBox(P, 0.44, 0.3, 0.36, '#9C7650', bx + 0.02, y + 0.47, bz, ry - 0.08); for (let k = 0; k < 4; k++) snowSph(P, 0.06, k % 2 ? '#B5162B' : '#D98C2B', bx - 0.1 + (k % 2) * 0.18, y + 0.66, bz - 0.08 + (k > 1) * 0.16, 1, 1, 1, 6); }   // 木箱裝蘋果橘子
    { const [sx, sz] = at(0.3, 0.75); mapCyl(P, 0.17, 0.17, 0.04, '#7A5A3A', sx, y + 0.66, sz, 10); for (let k = 0; k < 3; k++) { const a = k * 2.1, g = new THREE.CylinderGeometry(0.018, 0.022, 0.68, 5); P.push(mapCol(g, '#5A4430', mapM4(sx + Math.cos(a) * 0.12, y + 0.33, sz + Math.sin(a) * 0.12))); } }   // 攤主的高腳凳
    tops.push([cx, H0 + 0.75, cz]);
  }
  for (let k = 0; k + 1 < tops.length; k++) { const [a, b] = [tops[k], tops[k + 1]]; snowString(bulbs, a[0], a[1] - 0.05, a[2], b[0], b[1] - 0.05, b[2], 10, 0.35); }   // 傘頂之間一串串
  for (let k = 0; k < tops.length; k++) { const [x, yy, z] = tops[k], bx = x + (k % 2 ? 1.2 : -1.2); snowString(bulbs, x, yy - 0.05, z, bx, 3.8, z + 4.2, 9, 0.45); mapCyl(P, 0.05, 0.05, 3.9, '#3A3A3E', bx, snowLandY(bx, z + 4.2) - 0.1, z + 4.2, 6); }   // 往後拉到細桿上（像照片斜斜的燈串）
  for (const [x, z] of [[-4.5, 23.2], [4.5, 23.4], [-13.5, 22.6], [13.5, 22.8], [-9, 24], [9.5, 24.2]]) { const s = 0.8 + r() * 0.35; snowFirMesh(P, M, 6.5 * s, 2.0 * s, 0.75, Math.round(x * 3 + z), mapM4(x, snowLandY(x, z) - 0.15, z, r() * 6)); }   // 後面一排雪松
}
// 每攤地上被燈照到的一圈暖光（中間亮、往外淡掉；加法混色、不寫深度，一次畫完）
function snowMarketPools() {
  const parts = [];
  for (const [x, z] of SNOW_MKT) {
    const g = new THREE.CircleGeometry(2.3, 24); g.rotateX(-Math.PI / 2); g.scale(1.25, 1, 1);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const px = g.attributes.position.getX(i), pz = g.attributes.position.getZ(i), f = i === 0 ? 1 : 0; col.set([0.32 * f, 0.2 * f, 0.08 * f], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.translate(x, snowLandY(x, z + 0.3) + 0.04, z + 0.3); parts.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.raycast = () => {}; m.renderOrder = 1; return m;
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
  if (SNOW.aurU) SNOW.aurU.uT.value = t;
  if (SNOW.fairyU) { SNOW.fairyU.uT.value = t; SNOW.fairyU.uS.value = 0.26 * renderer.getDrawingBufferSize(SNOW_V2).y; }   // 視窗大小變了燈的大小跟著
  if (SNOW.blink && !MAP_LITE) SNOW.blink.forEach((b, k) => b.mat.color.copy(b.base).multiplyScalar(0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.57))));
}
// ---- 整張地圖
function snowBuild() {
  const g = new THREE.Group(); g.userData.mapScene = true; MAPX.softKind = 'snow';
  hfInit();
  const { W } = state.building, sn = snowTex(), P = [], G = [], bulbs = [], M = [];
  snowMarket(P, G, bulbs, M); snowBigTree(P, G, bulbs, M);
  snowCabin(P, G, -14, -24.5, 0); snowCabin(P, G, 14, -24.5, 0, 4.6, 4.0); snowCabin(P, G, -30, -5, Math.PI / 2, 5.0, 4.2); snowCabin(P, G, 30, 6, -Math.PI / 2, 4.8, 4.0);
  snowSleigh(P, -7.6, -17.6);
  snowMan(P, 21, -9.5, -Math.PI / 2 - 0.4, 1, 0); snowMan(P, -21.5, 7.5, Math.PI / 2 + 0.3, 0.95, 1); snowMan(P, 9, -17, Math.PI * 0.95, 0.8, 1); snowMan(P, 22.5, 10, -Math.PI / 2 + 0.5, 1.1, 0);
  for (const [x, z] of [[-23, -12], [23.5, -14], [-23.5, 13.5], [23.5, 13.5]]) {   // 端線後面的小聖誕樹（有彩球、燈泡）
    const y = snowLandY(x, z) - 0.1, r = rnd32(Math.round(x * 3 - z));
    snowFirMesh(P, M, 3.6, 1.3, 0.45, Math.round(x * 3 - z), mapM4(x, y, z, r() * 6));
    for (let i = 0; i < (MAP_LITE ? 10 : 18); i++) { const [dx, dy, dz] = snowFirAt(3.6, 1.3, r() * 0.85, r() * 6.28, 0.85); snowSph(P, 0.08, [SC.red, SC.gold, '#2E6FD0', '#C9D3DE'][i % 4], x + dx, y + dy, z + dz, 1, 1, 1, 7); }
    for (let i = 0; i < 30; i++) { const f = i / 30 * 0.92, [dx, dy, dz] = snowFirAt(3.6, 1.3, f, f * 6.28 * 4, 0.95); bulbs.push([x + dx, y + dy - 0.08, z + dz, i % 4]); }
    snowGift(P, x + 0.9, z + 0.4, 0.4, 0.3, 0.35, SC.red, SC.gold, 0.4); snowGift(P, x - 0.7, z + 0.8, 0.3, 0.35, 0.3, '#2E6FD0', SC.white, 1.1);
  }
  for (let i = 0; i < 7; i++) snowCane(P, -4.2 + i * 1.4 + (i > 2 ? 0 : 0), -16.3, Math.PI / 2 + (i % 2 ? 0.25 : -0.25), 0.95);   // 聖誕樹前一排糖果柺杖
  const lamps = [[-13, -16.4], [13, -16.4], [-20, -16.4], [20, -16.4]];
  for (const [x, z] of lamps) snowLamp(P, G, x, z);
  snowString(bulbs, -13, 3.35, -16.4, -20, 3.35, -16.4, 14, 0.5); snowString(bulbs, 13, 3.35, -16.4, 20, 3.35, -16.4, 14, 0.5);
  snowPeople(P); const fairy = snowFairy(P);
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.6, side: THREE.DoubleSide }));
  props.castShadow = !MAP_LITE; props.receiveShadow = true; props.raycast = () => {};
  const glow = new THREE.Mesh(mergeGeometries(G, false), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide })); glow.raycast = () => {};
  g.add(...mapBuildGround(sn), props, glow, snowFirMerged(M), ...snowBulbs(bulbs), fairy, ...snowForest(), snowMarketPools(), snowFall(), ...(MAP_LITE ? [] : [snowAurora()]));
  MAPX.sand = sn;
  return g;
}
