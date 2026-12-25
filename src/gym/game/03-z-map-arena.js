// ---------------------------------------------------------------- 大型體育館（2026-12-14 使用者：「把現在的室內球館改成那種大型體育館裏面，四周是暗的球場是亮的，四周有 1、2F 觀眾席」「牆壁也拿掉像沙灘一樣」）
// 跟沙灘同一套做法（03-z-map-scene.js）：球館資料照舊，只藏起來換景；球沒有牆、沒有天花板（BALL_OPEN.on），落地照室內彈（BALL_OPEN.sand＝false）。
// 省效能：看台、觀眾、屋頂都不吃場上的燈——亮度直接算進顏色（離球場越遠越暗），整個場景不到 20 次繪製；觀眾是一排一排的貼圖，不是一個一個的人。
const ARENA = { mat: null, mirror: null, lampMirror: null, board: null, ribbon: null, roof: null, key: '', t: 0 };
const ARENA_X = 22, ARENA_Z = 17, ARENA_R = 5;   // 場邊擋板的位置（半長、半寬、轉角半徑）：端線外 13 m、邊線外 12.5 m（2026-12-14 使用者：原本 10 m「再遠一點」→ 17 m「太遠了，回來一點點」→ 14.5／14 m；12-18「觀眾席可以離球場再近一點點嗎 一點點就好」→ 各近 1.5 m）
const ARENA_HIDE = new Set(['water', 'clock', 'plant', 'camera', 'speaker', 'bins']);   // 掛牆上的、走道上的擺設收起來；計分板、長椅、球車留著
const ARENA_C = { navy: '#0E1A33', red: '#E4532B', teal: '#17B3A3', sun: '#FFC53A', cream: '#FFF4DF' };
// 人走得到擋板前面（轉角是圓的）
function arenaClamp(x, z, pad = 0.45) {
  const X = ARENA_X - pad, Z = ARENA_Z - pad, r = ARENA_R - pad * 0.5; x = clamp(x, -X, X); z = clamp(z, -Z, Z);
  const dx = Math.abs(x) - (X - r), dz = Math.abs(z) - (Z - r), d = Math.hypot(dx, dz);
  if (dx > 0 && dz > 0 && d > r) { x = Math.sign(x) * (X - r + dx * r / d); z = Math.sign(z) * (Z - r + dz * r / d); }
  return [x, z];
}
// 擋板（高 1 m）：滾過去、低低飛過去的球會彈回來，高的直接飛進觀眾席
const ARENA_SEGS = (() => {
  const X = ARENA_X, Z = ARENA_Z, c = ARENA_R, P = [[-X + c, -Z], [X - c, -Z], [X, -Z + c], [X, Z - c], [X - c, Z], [-X + c, Z], [-X, Z - c], [-X, -Z + c]];
  return P.map((p, i) => [...p, ...P[(i + 1) % P.length]]);
})();
// 繞場一圈的路線：直線＋圓角。每一點＝[位置, 朝外的方向]；aisle＝這一段是樓梯走道（不坐人）
function arenaPath() {
  const out = [], hx = ARENA_X - ARENA_R, hz = ARENA_Z - ARENA_R, AW = 0.6;
  const side = (ax, az, bx, bz, nx, nz, blocks) => {
    const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, put = (s, aisle) => out.push({ x: ax + ux * s, z: az + uz * s, nx, nz, aisle });
    for (let b = 0; b < blocks; b++) {
      const s0 = (L * b) / blocks + (b ? AW : 0), s1 = (L * (b + 1)) / blocks - (b < blocks - 1 ? AW : 0), n = 3;
      for (let i = 0; i < n; i++) put(s0 + ((s1 - s0) * i) / n, false);
      if (b < blocks - 1) put(s1, true);
    }
  };
  const corner = (cx, cz, a0) => { const n = 7; for (let i = 0; i < n; i++) { const a = a0 + (Math.PI / 2) * (i / n); out.push({ x: cx + Math.cos(a) * ARENA_R, z: cz + Math.sin(a) * ARENA_R, nx: Math.cos(a), nz: Math.sin(a), aisle: false }); } };
  side(-hx, -ARENA_Z, hx, -ARENA_Z, 0, -1, 4); corner(hx, -hz, -Math.PI / 2);
  side(ARENA_X, -hz, ARENA_X, hz, 1, 0, 3); corner(hx, hz, 0);
  side(hx, ARENA_Z, -hx, ARENA_Z, 0, 1, 4); corner(-hx, hz, Math.PI / 2);
  side(-ARENA_X, hz, -ARENA_X, -hz, -1, 0, 3); corner(-hx, -hz, Math.PI);
  out.push({ ...out[0] });
  return out;
}
// 離球場越遠、越高越暗；靠近球場的前幾排被場上的光照到
function arenaLit(off, y) { return 0.006 + 0.034 * Math.exp(-off / 3) + 0.005 * Math.exp(-Math.max(0, y - 6) / 4); }   // 2026-12-14 使用者：「觀眾席不夠暗」（原本約 3 倍亮）
// 沿著路線拉出一條帶子：(off0,y0)→(off1,y1)。收集到 B＝{p,c,u,i}
function arenaBand(B, path, o0, y0, o1, y1, col, o = {}) {
  let s = 0, base = -1;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], q = path[i - 1], skip = i && (o.only === 'aisle' ? !q.aisle : o.only === 'seat' ? q.aisle : false);
    const mid = (o0 + o1) / 2, X = (p, d) => p.x + p.nx * d, Z = (p, d) => p.z + p.nz * d;
    if (i) s += Math.hypot(X(a, mid) - X(q, mid), Z(a, mid) - Z(q, mid));
    const n = B.p.length / 3, l0 = (o.lit ?? 1) * (o.flat ? 1 : arenaLit(o0, y0)), l1 = (o.lit ?? 1) * (o.flat ? 1 : arenaLit(o1, y1));
    B.p.push(X(a, o0), y0, Z(a, o0), X(a, o1), y1, Z(a, o1));
    B.c.push(col.r * l0, col.g * l0, col.b * l0, col.r * l1, col.g * l1, col.b * l1);
    const u = (s + (o.shift || 0)) / (o.tile || 1); B.u.push(u, o.v0 ?? 0, u, o.v1 ?? 1);
    if (i && !skip) B.i.push(base, base + 1, n, n, base + 1, n + 1);
    base = n;
  }
  return s;
}
function arenaMesh(B, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2)); g.setIndex(B.i);
  const m = new THREE.Mesh(g, mat); m.raycast = () => {}; return m;
}
const arenaBuf = () => ({ p: [], c: [], u: [], i: [] });
// 觀眾貼圖：一張 4 排、每排 19 個座位（10.56 m × 1.32 m）；有人、有空位、有人舉手、有人拿加油棒
const ARENA_TILE = 10.56, ARENA_ROWH = 1.32;
function arenaCrowdTex(seat = () => ['#1B3A78', '#2450A0', '#16305F']) {   // seat＝這個座位的椅背、椅面內側、椅墊顏色（沙灘看台用自己的顏色，人一模一樣）
  const W = MAP_LITE ? 1024 : 2048, H = W / 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rnd32(77), M = W / ARENA_TILE;
  const SKIN = ['#E9BE9A', '#D9A67E', '#C58E66', '#F0CBAA', '#8F5E40'], HAIR = ['#17120F', '#231A15', '#3A281C', '#0F0E10', '#5A3B24'];
  const SHIRT = ['#C9532F', '#C9532F', '#2C9C90', '#2C9C90', '#DEDBD3', '#B4B9C2', '#2B3550', '#15181F', '#D9AC45', '#6C7688', '#8A3C3C', '#3D5684', '#20242E', '#4A5163'];
  const pick = (a) => a[Math.floor(r() * a.length)];
  for (let row = 0; row < 4; row++) for (let s = 0; s < 19; s++) {
    c.save(); c.translate((s + 0.5) * (ARENA_TILE / 19) * M, (row + 1) * (H / 4)); c.scale(M, -M);   // 這個座位：原點＝地板中間，單位公尺、往上是正
    const rr = (x, y, w, h, q, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, y, w, h, q); c.fill(); };
    const el = (x, y, a, b, col, rot = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, rot, 0, 7); c.fill(); };
    const sc = seat(row, s); rr(0, 0.4, 0.47, 0.5, 0.06, sc[0]); rr(0, 0.44, 0.39, 0.4, 0.05, sc[1]); rr(0, 0.34, 0.46, 0.1, 0.03, sc[2]); rr(0, 0, 0.06, 0.36, 0.01, '#11151D');
    if (r() < 0.86) {
      const k = 0.92 + r() * 0.14, sk = pick(SKIN), hr = pick(HAIR), sh = pick(SHIRT), pant = pick(['#1D2433', '#2A2E38', '#12151C', '#4A5268']), lean = (r() - 0.5) * 0.06, act = r(), fem = r() < 0.45;
      c.scale(k, k);
      for (const q of [-1, 1]) { rr(q * 0.1, 0.06, 0.12, 0.42, 0.05, pant); el(q * 0.1, 0.05, 0.065, 0.045, '#E6E2DA'); el(q * 0.095, 0.47, 0.085, 0.07, pant); }   // 小腿、鞋、膝蓋
      if (fem) el(lean, 1.05, 0.125, 0.19, hr);
      c.fillStyle = sh; c.beginPath(); c.moveTo(-0.15, 0.46); c.lineTo(0.15, 0.46); c.quadraticCurveTo(0.2 + lean, 0.8, 0.205 + lean, 0.88); c.quadraticCurveTo(0.17 + lean, 0.955, 0.05 + lean, 0.97); c.lineTo(-0.05 + lean, 0.97); c.quadraticCurveTo(-0.17 + lean, 0.955, -0.205 + lean, 0.88); c.quadraticCurveTo(-0.2 + lean, 0.8, -0.15, 0.46); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse(0, 0.5, 0.17, 0.13, 0, 0, 7); c.fill();   // 肚子、腿上的暗處
      c.lineWidth = 0.075; c.lineCap = 'round';
      for (const q of [-1, 1]) {
        const up = act < 0.14 || (act < 0.24 && q > 0); c.strokeStyle = sh; c.beginPath(); c.moveTo(q * 0.185 + lean, 0.87);
        if (up) { c.lineTo(q * 0.27, 1.02); c.stroke(); c.strokeStyle = sk; c.lineWidth = 0.055; c.beginPath(); c.moveTo(q * 0.27, 1.02); c.lineTo(q * 0.2, 1.2); c.stroke(); if (act < 0.09) { c.strokeStyle = q > 0 ? '#FFC53A' : '#E4532B'; c.lineWidth = 0.06; c.beginPath(); c.moveTo(q * 0.2, 1.17); c.lineTo(q * 0.06, 1.27); c.stroke(); } c.lineWidth = 0.075; }
        else { c.lineTo(q * 0.24, 0.66); c.stroke(); c.strokeStyle = sk; c.lineWidth = 0.055; c.beginPath(); c.moveTo(q * 0.235, 0.64); c.lineTo(q * 0.06, 0.55); c.stroke(); c.lineWidth = 0.075; }
      }
      rr(lean, 0.93, 0.085, 0.09, 0.02, sk); el(lean, 1.09, 0.083, 0.108, sk);
      c.fillStyle = hr; c.beginPath(); c.ellipse(lean, 1.125, 0.095, 0.092, 0, 0, Math.PI); c.fill(); if (r() < 0.2) rr(lean, 1.125, 0.2, 0.035, 0.015, pick(['#E4532B', '#17B3A3', '#F3F0E8', '#15181F']));   // 頭髮、帽子
      c.fillStyle = 'rgba(0,0,0,0.16)'; c.beginPath(); c.ellipse(lean + 0.045, 1.07, 0.04, 0.09, 0, 0, 7); c.fill();
    }
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy()); return t;
}
// 場邊 LED 擋板、二樓前緣的燈帶
function arenaLedTex(h, big) {
  if (ARENA_NY_ON) return arenaNyLed(h, big);   // 過年換裝（03-z-map-arena-ny.js）
  return canvasTex(2048, h, (c, W, H) => {
    c.fillStyle = ARENA_C.navy; c.fillRect(0, 0, W, H);
    const F = (px) => `italic 900 ${px}px "Anton", "Arial Black", "Noto Sans TC", "Microsoft JhengHei", sans-serif`; c.textBaseline = 'middle'; c.textAlign = 'center';
    const slab = (x, w, col) => { const k = H * 0.35; c.fillStyle = col; c.beginPath(); c.moveTo(x + k, 0); c.lineTo(x + w + k, 0); c.lineTo(x + w - k, H); c.lineTo(x - k, H); c.fill(); };
    const T = big ? [['PLAY ONE', ARENA_C.red, ARENA_C.cream], ['開排球場', null, ARENA_C.sun], ['PLAY ONE', ARENA_C.teal, ARENA_C.navy], ['VOLLEYBALL', null, ARENA_C.cream]] : [['PLAY ONE', null, ARENA_C.cream], ['VOLLEYBALL', null, ARENA_C.teal], ['PLAY ONE', null, ARENA_C.sun], ['開排球場', null, ARENA_C.cream]];
    T.forEach(([t, bg, fg], i) => { const x = i * 512; if (bg) slab(x, 512, bg); c.fillStyle = fg; c.font = F(Math.round(H * 0.66)); c.fillText(t, x + 256, H * 0.54, 440); if (!bg) for (const q of [0, 1]) { c.fillStyle = [ARENA_C.red, ARENA_C.teal][(i + q) % 2]; } });
    c.fillStyle = 'rgba(0,0,0,0.16)'; for (let x = 0; x < W; x += 8) c.fillRect(x, 0, 1, H);   // LED 模組的細格
  });
}
// 場館地板（2026-12-14 使用者：「不要木地板」「藍綠色區塊延伸到看板，不要分三塊顏色」）：跟球場周圍同一個藍綠色、同一種材質一路鋪到擋板，中間接縫看不出來；
//   表面有很淡的顆粒和鞋痕；離球場越遠越暗（算在頂點色裡，從球場那塊的邊緣 12.5×9 m 開始，一開始幾乎不變暗）
//   倒影：地板下面放一份上下顛倒的燈板和頂燈，看得越斜越清楚、糊糊的；越靠近球場越淡（球場那塊沒有倒影）；手機不畫倒影
const ARENA_MAT = 8;
function arenaMatDraw(cv, free) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height, r = rnd32(21), M = W / ARENA_MAT; c.fillStyle = free; c.fillRect(0, 0, W, H); c.lineCap = 'round';
    for (let i = 0; i < 60; i++) { const x = r() * W, y = r() * H, a = r() * 6.28, L = (0.04 + r() * 0.2) * M, b = (r() - 0.5) * L * 0.6; c.strokeStyle = r() < 0.6 ? `rgba(10,30,32,${(0.04 + r() * 0.07).toFixed(3)})` : `rgba(225,245,240,${(0.03 + r() * 0.05).toFixed(3)})`; c.lineWidth = 0.8 + r() * 1.8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * b, y + Math.sin(a) * L / 2 + Math.cos(a) * b, x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }   // 鞋痕
    const im = c.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 6; d[i] += n; d[i + 1] += n; d[i + 2] += n; } c.putImageData(im, 0, 0);   // 顆粒
}
// 顏色直接從球場那塊地墊的角落取（場館資料晚一點才載到、或換了配色，都會跟著重畫）
function arenaMatSync(court) {
  const im = court.material.map?.image; if (!im || !ARENA.mat) return;
  const p = im.getContext('2d').getImageData(3, 3, 1, 1).data, free = `rgb(${p[0]},${p[1]},${p[2]})`; if (free === ARENA.mat.free) return;
  ARENA.mat.free = free; arenaMatDraw(ARENA.mat.tex.image, free); ARENA.mat.tex.needsUpdate = true;
}
function arenaMatTex() {
  const t = canvasTex(1024, 1024, () => {}); ARENA.mat = { tex: t, free: '' };
  t.anisotropy = Math.min(MAP_LITE ? 4 : 8, t.anisotropy); return t;
}
function arenaFloor() {
  const w = ARENA_X * 2 + 1, d = ARENA_Z * 2 + 1, geo = new THREE.PlaneGeometry(w, d, 48, 38), P = geo.attributes.position, U = geo.attributes.uv, C = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getY(i), out = Math.hypot(Math.max(0, Math.abs(x) - 12.5), Math.max(0, Math.abs(z) - 9)), k = 0.1 + 0.9 / (1 + Math.pow(out / 5.6, 2.4));
    const edge = Math.min(ARENA_X - Math.abs(x), ARENA_Z - Math.abs(z)), n = k * (edge < 0.9 ? 0.6 : 1);   // 擋板腳邊比較暗
    C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = n; U.setXY(i, x / ARENA_MAT, z / ARENA_MAT);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const mat = new THREE.MeshStandardMaterial({ map: arenaMatTex(), vertexColors: true, roughness: 0.5, envMapIntensity: 0.12, normalMap: phTex('smooth_concrete_floor', 'nor', ARENA_MAT / 2, ARENA_MAT / 2), normalScale: new THREE.Vector2(0.25, 0.25), transparent: !MAP_LITE });
  const m = new THREE.Mesh(geo, mat), g = new THREE.Group(); m.rotation.x = -Math.PI / 2; m.position.y = 0.001; m.receiveShadow = true; m.raycast = () => {}; g.add(m);
  if (MAP_LITE) return g;
  {   // 12-24 電腦省顯示晶片：地板只有遠處、靠牆那圈要半透明（透出底下的燈帶倒影），球場和周圍 1 公尺本來就完全不透明 → 分成兩塊，中間那塊照不透明的畫（算出來的顏色一樣，不用再跟底下混一次）
    const I = geo.index.array, solid = [], rest = []; for (let i = 0; i < I.length; i += 3) (Math.min(C[I[i] * 3], C[I[i + 1] * 3], C[I[i + 2] * 3]) >= 0.98 ? solid : rest).push(I[i], I[i + 1], I[i + 2]);
    const g2 = new THREE.BufferGeometry(); for (const k in geo.attributes) g2.setAttribute(k, geo.attributes[k]); g2.setIndex(solid); geo.setIndex(rest);
    const mid = new THREE.Mesh(g2, mat.clone()); mid.material.transparent = false; mid.rotation.copy(m.rotation); mid.position.copy(m.position); mid.receiveShadow = true; mid.raycast = () => {}; g.add(mid);
  }
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  diffuseColor.a = 1.0 - (1.0 - smoothstep(0.55, 0.98, vColor.r)) * (0.02 + 0.38 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0));'); };
  mat.customProgramCacheKey = () => 'arenaMat'; m.renderOrder = -10;   // 透明物件裡最先畫，腳下的圈圈、影子才不會被蓋掉
  const L = arenaBuf(), path = arenaPath(), hi = new THREE.Color('#FFFFFF');
  for (const [y0, y1, a] of [[0, -0.5, 0.62], [-0.5, -1.02, 0.4]]) arenaBand(L, path, 0, y0, 0, y1, hi, { flat: true, tile: 24, lit: a, v0: -y0 / 1.02, v1: -y1 / 1.02 });
  ARENA.mirror = arenaMesh(L, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); g.add(ARENA.mirror);
  return g;
}
// 前幾排立體觀眾：沿著繞場路線、不是走道的地方每 0.556 m 一個座位（跟貼圖一樣寬），人和椅子都用一次畫很多個的做法
//   觀眾席本來就壓暗（使用者「觀眾席不夠暗」）：人和椅子的材質整體調暗，跟後面的貼圖接得上；不投影子
const ARENA_CROWD_DIM = 0.2;
function arenaFrontCrowd(path, rows) {
  const spots = [], seatM = [], W = ARENA_TILE / 19;
  for (const [d, y, front] of rows) {
    let run = [];
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      const P = run.map((p) => [p.x + p.nx * d, p.z + p.nz * d, p.nx, p.nz]), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const n = Math.floor(L[L.length - 1] / W), pad = (L[L.length - 1] - n * W) / 2;
      for (let k = 0, j = 1; k < n; k++) {
        const t = pad + (k + 0.5) * W; while (j < P.length - 1 && L[j] < t) j++;
        const f = (t - L[j - 1]) / (L[j] - L[j - 1] || 1), q = P[j - 1], b = P[j], nx = q[2] + (b[2] - q[2]) * f, nz = q[3] + (b[3] - q[3]) * f;
        const x = q[0] + (b[0] - q[0]) * f, z = q[1] + (b[1] - q[1]) * f, ry = Math.atan2(nx, nz);
        spots.push([x, y, z, ry, front]); seatM.push(mapM4(x, y, z, ry));
      }
      run = [];
    };
    for (let i = 0; i < path.length; i++) { const a = path[i]; if (i && path[i - 1].aisle) flush(); run.push(a); if (a.aisle) { flush(); run.push(a); } }
    flush();
  }
  if (!spots.length) return [];
  const out = fanCrowd(spots, 3, true);   // 室內：長褲、不戴草帽
  const parts = [mapCol(new THREE.BoxGeometry(0.42, 0.08, 0.34), '#16305F', mapM4(0, 0.39, 0.02)), mapCol(new THREE.BoxGeometry(0.42, 0.42, 0.04), '#1B3A78', mapM4(0, 0.66, 0.19)), mapCol(new THREE.BoxGeometry(0.05, 0.36, 0.05), '#11151D', mapM4(0, 0.18, 0.05))];
  const seats = new THREE.InstancedMesh(mergeGeometries(parts, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), seatM.length);
  seatM.forEach((m, i) => seats.setMatrixAt(i, m)); out.push(seats);
  const B = fanBake(out); for (const m of out) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } B[0].material.color.setScalar(ARENA_CROWD_DIM); return B;   // 12-26 合成 12 段，沒看到的不畫
}
function arenaStands() {
  const path = arenaPath(), S = arenaBuf(), C = arenaBuf(), L = arenaBuf(), rb = arenaBuf(), st = arenaBuf(), K = (h) => new THREE.Color(h), con = K('#8A93A6'), conD = K('#5D6679'), white = K('#FFFFFF'), r = rnd32(9);
  arenaBand(L, path, 0, 0.02, 0, 1.02, white, { flat: true, tile: 24, lit: 0.36 });                         // 場邊 LED 擋板
  arenaBand(S, path, 0, 1.02, 0.45, 1.02, con); arenaBand(S, path, 0.45, 1.02, 0.45, 0.9, conD);
  const NF = MAP_LITE ? 0 : 2, rows3d = [];   // 12-22 使用者「前幾排改立體」：一樓最前面 2 排換成立體的人＋椅子，後面維持貼圖；手機維持貼圖（一圈 680 人，手機太重）
  const tier = (o0, y0, n, dep, rise, first = false) => {
    for (let k = 0; k < n; k++) {
      const a = o0 + dep * k, y = y0 + rise * k, e = k % 4;
      arenaBand(S, path, a, y, a + dep, y, con); arenaBand(S, path, a + dep, y, a + dep, y + rise, conD);
      if (first && k < NF) { rows3d.push([a + 0.6, y, k === 0]); continue; }
      arenaBand(C, path, a + 0.42, y, a + 0.42, y + ARENA_ROWH, white, { only: 'seat', tile: ARENA_TILE, shift: r() * ARENA_TILE, v0: 1 - (e + 1) / 4 + 0.002, v1: 1 - e / 4 - 0.002, lit: 1.25 });
      arenaBand(st, path, a + dep - 0.01, y + 0.04, a + dep - 0.01, y + 0.075, K('#FFD9A0'), { only: 'aisle', flat: true, lit: 0.5 });   // 樓梯邊的小燈
      arenaBand(S, path, a + dep * 0.5, y + rise * 0.5, a + dep, y + rise * 0.5, con, { only: 'aisle', lit: 1.5 }); arenaBand(S, path, a + dep * 0.5, y, a + dep * 0.5, y + rise * 0.5, conD, { only: 'aisle', lit: 1.3 });
    }
    return [o0 + dep * n, y0 + rise * n];
  };
  const [o1, y1] = tier(0.5, 0.9, 10, 0.85, 0.42, true);                                                           // 一樓 10 排
  arenaBand(S, path, o1, y1, o1, 6.1, conD);                                                                 // 一樓後面的牆
  const oF = o1 - 0.9;
  arenaBand(S, path, o1, 6.1, oF, 6.1, conD, { lit: 0.6 });                                                  // 二樓樓板底
  arenaBand(rb, path, oF, 6.1, oF, 6.95, white, { flat: true, tile: 20, lit: 0.4 });                        // 二樓前緣燈帶
  arenaBand(S, path, oF, 6.95, oF + 0.12, 6.95, con); arenaBand(S, path, oF + 0.12, 6.95, oF + 0.12, 6.6, conD);
  const [o2, y2] = tier(oF + 0.15, 6.6, 12, 0.85, 0.56);                                                     // 二樓 12 排（比較陡）
  arenaBand(S, path, o2, y2, o2, 20, K('#39404F')); arenaBand(S, path, o2, 20, 0, 20.5, K('#2A303C'), { lit: 0.5 });
  const V = (o = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }), g = new THREE.Group();
  ARENA.ribbon = arenaLedTex(80, false); const led = arenaLedTex(128, true); if (ARENA.mirror) { ARENA.mirror.material.map = canvasTex(512, 32, (c, W, H) => { c.filter = 'blur(2px)'; c.drawImage(led.image, 0, 0, W, H); }); ARENA.mirror = null; }   // 倒影糊一點，像地墊反光不像鏡子
  const front = arenaFrontCrowd(path, rows3d); if (front.length) g.add(...front);   // 手機沒有立體觀眾（空的）：不要加空的東西，後台會印錯誤
  g.add(arenaMesh(S, V()), arenaMesh(C, V({ map: arenaCrowdTex(), alphaTest: 0.5 })), arenaMesh(L, V({ map: led })), arenaMesh(rb, V({ map: ARENA.ribbon })), arenaMesh(st, V()));
  return g;
}
// 屋頂鋼架、成排的燈、吊著的大記分板
function arenaRoof() {
  const g = new THREE.Group(), P = [], Y = 15.5, col = '#1A1F2A';
  const truss = (ax, az, bx, bz) => {   // 方形桁架：四根弦桿＋斜撐
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2, s = 0.35, ux = Math.cos(ry), uz = -Math.sin(ry);
    for (const [q, h] of [[-s, 0], [s, 0], [-s, 0.7], [s, 0.7]]) mapBox(P, 0.07, 0.07, L, col, cx + ux * q, Y + h, cz + uz * q, ry);
    const n = Math.round(L / 1.4); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; for (const q of [-s, s]) mapBox(P, 0.04, 0.04, 1.4, col, x + ux * q, Y + 0.35, z + uz * q, ry, (i % 2 ? 1 : -1) * 0.52); }
  };
  const X = 17, Z = 9.6; for (const z of [-Z, Z]) truss(-X, z, X, z); for (const x of [-X, -6, 6, X]) truss(x, -Z - 3, x, Z + 3);
  for (const z of [-22, 0, 22]) mapBox(P, 64, 0.5, 0.3, '#12151D', 0, 18.6, z); for (const x of [-24, -12, 0, 12, 24]) mapBox(P, 0.3, 0.7, 56, '#12151D', x, 18.4, 0);
  const lamp = [], glow = [], N = MAP_LITE ? 9 : 13;
  for (const z of [-Z, Z]) for (let i = 0; i < N; i++) { const x = -15 + (30 * i) / (N - 1), tilt = z > 0 ? 0.5 : -0.5; mapBox(P, 1.0, 0.16, 0.6, '#20242E', x, Y - 0.22, z, 0, tilt); lamp.push(new THREE.PlaneGeometry(0.9, 0.5).applyMatrix4(mapM4(x, Y - 0.31, z - Math.sign(z) * 0.04, 0, Math.PI / 2 + tilt))); glow.push(x, Y - 0.35, z); }
  const steel = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshBasicMaterial({ vertexColors: true })); steel.raycast = () => {}; g.add(steel);
  const lm = new THREE.Mesh(mergeGeometries(lamp, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.9, 4.6), side: THREE.DoubleSide })); lm.raycast = () => {}; g.add(lm);
  const halo = canvasTex(128, 128, (c) => { const q = c.createRadialGradient(64, 64, 2, 64, 64, 64); for (let i = 0; i <= 10; i++) { const u = i / 10; q.addColorStop(u, `rgba(235,240,255,${(0.75 * Math.pow(1 - u, 3.2)).toFixed(4)})`); } c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: halo, size: 4.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 })); pts.raycast = () => {}; g.add(pts);
  if (!MAP_LITE) { const rf = new THREE.Points(pg, new THREE.PointsMaterial({ map: halo, size: 5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 })); rf.scale.y = -1; rf.renderOrder = -11; rf.raycast = () => {}; ARENA.lampMirror = rf; }   // 地板裡的頂燈倒影（掛在地板那邊，屋頂收起來也不影響）
  // 大記分板：四面
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; ARENA.board = { cv, tex };
  const bm = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.85, 0.85, 0.85) }), dk = new THREE.MeshBasicMaterial({ color: '#0B0E15' }), B = new THREE.Group(); B.position.set(0, 12.6, 0);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.5), bm), a = (i * Math.PI) / 2; m.position.set(Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6); m.rotation.y = a; m.raycast = () => {}; B.add(m); }
  for (const [w, h, y] of [[5.4, 0.3, 1.4], [5.4, 0.3, -1.4], [5.1, 2.6, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), dk); m.position.y = y; m.raycast = () => {}; B.add(m); }
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 4.5, 5), dk); m.position.set(x, 3.6, z); m.raycast = () => {}; B.add(m); }
  g.add(B); if (ARENA_NY_ON) g.add(arenaNyRoof()); ARENA.key = ''; return g;
}
// 球員通道：出入口那一邊，一樓看台中間的黑色門洞
function arenaTunnel() {
  const e = typeof entryInfo === 'function' ? entryInfo() : { x: -7, z: 13.5 }, sx = Math.abs(e.z) >= Math.abs(e.x) ? [e.x, Math.sign(e.z || 1) * ARENA_Z, e.z > 0 ? Math.PI : 0] : [Math.sign(e.x) * ARENA_X, e.z, e.x > 0 ? -Math.PI / 2 : Math.PI / 2], g = new THREE.Group(), P = [];
  g.position.set(clamp(sx[0], -ARENA_X, ARENA_X), 0, sx[1]); g.rotation.y = sx[2];   // 局部 +z＝朝球場
  mapBox(P, 4.2, 3.1, 8, '#10141E', 0, 1.55, -3.92); mapBox(P, 3.2, 2.5, 0.04, '#030407', 0, 1.25, 0.1); mapBox(P, 0.1, 2.55, 0.1, ARENA_C.sun, -1.65, 1.275, 0.12); mapBox(P, 0.1, 2.55, 0.1, ARENA_C.sun, 1.65, 1.275, 0.12); mapBox(P, 3.4, 0.1, 0.1, ARENA_C.sun, 0, 2.6, 0.12);
  const m = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshBasicMaterial({ vertexColors: true })); m.raycast = () => {}; g.add(m); return g;
}
function arenaBuild() {
  const g = new THREE.Group(); g.userData.mapScene = true; ARENA.roof = arenaRoof();
  g.add(arenaFloor(), arenaStands(), ARENA.roof, arenaTunnel()); if (ARENA.lampMirror) { g.add(ARENA.lampMirror); ARENA.lampMirror = null; } if (ARENA_NY_ON) g.add(arenaNyPaper()); return g;
}
function arenaBoardDraw(d) {
  const { cv, tex } = ARENA.board, c = cv.getContext('2d'), F = (w, px) => `${w} ${px}px "Arial Black", "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
  c.fillStyle = '#070B16'; c.fillRect(0, 0, 1024, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
  if (!d) { c.fillStyle = ARENA_C.red; c.beginPath(); c.moveTo(150, 120); c.lineTo(944, 120); c.lineTo(874, 392); c.lineTo(80, 392); c.fill(); c.fillStyle = ARENA_C.cream; c.font = 'italic ' + F(900, 150); c.fillText('PLAY ONE', 512, 262, 680); }
  else for (const t of [0, 1]) {
    const x = t ? 768 : 256; c.fillStyle = t ? ARENA_C.teal : ARENA_C.red; c.fillRect(t ? 516 : 0, 0, 508, 108); c.fillStyle = '#FFFFFF'; c.font = F(900, 62); c.fillText(uiT(d.names[t]), x, 58, 460);
    c.font = F(900, 300); c.fillStyle = '#FFFFFF'; c.fillText(String(d.sc[t]), x, 300, 440); if (d.sets) { c.fillStyle = ARENA_C.sun; for (let i = 0; i < d.sets[t]; i++) c.fillRect(x - 30 * d.sets[t] + i * 60, 462, 46, 20); }
  }
  tex.needsUpdate = true;
}
// 每格：燈帶慢慢跑；分數變了才重畫大記分板；鏡頭飛到屋頂上面（俯視重播）就把屋頂收起來
function arenaTick(dt) {
  ARENA.t += dt; if (ARENA.ribbon) ARENA.ribbon.offset.x = (ARENA.t * 0.012) % 1;
  if (ARENA.roof) ARENA.roof.visible = camera.position.y < 11;
  if (ARENA_NY_ON) arenaNyTick(dt);
  if (ARENA.board) {
    const d = VM.on ? { names: [vmTeamLabel(0), vmTeamLabel(1)], sc: [...(VM.sc || [0, 0])], sets: typeof vmMulti === 'function' && vmMulti() ? [...(VM.sets || [0, 0])] : null } : null, k = JSON.stringify(d);
    if (k !== ARENA.key) { ARENA.key = k; arenaBoardDraw(d); }
  }
}
// 燈光：場上一大片白光從正上方打下來、周圍幾乎沒有環境光（室內設定由 mapLight 記住、換回來）
function arenaLight() {
  scene.background = new THREE.Color('#04060B'); scene.fog = null;
  hemi.color.set('#DCE6FF'); hemi.groundColor.set('#6E5A50'); hemi.intensity = 0.85;
  sun.color.set('#FFF8EC'); sun.intensity = 2.45; sun.position.set(7, 44, 10); fill.intensity = 0.45; ground.visible = false;
  BALL_OPEN.on = true; BALL_OPEN.sand = false;
}
function arenaAfterBuild() {
  if (!MAPX.g) { MAPX.g = arenaBuild(); scene.add(MAPX.g); mapLight(true); }
  buildingGroup.visible = false; zonesGroup.visible = false;
  for (const it of state.items) { const g = itemObjs.get(it.id); if (!g) continue;
    if (ARENA_HIDE.has(it.type)) g.visible = false;
    else if (CAT[it.type]?.court === 'vb') g.traverse((o) => { if (o.userData.courtFloor) arenaMatSync(o); if (o.userData.ink && o.parent.userData.courtFloor) o.visible = false; const n = o.userData.netMesh; if (n && n.span > 10) o.material.map = netTextTexture(n.span, n.depth, NET_WORD, 4.5, true); });   // 暗場用淺色的網
  }
}
