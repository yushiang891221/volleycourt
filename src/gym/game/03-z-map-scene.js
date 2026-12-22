// ---------------------------------------------------------------- 比賽地圖（2026-12-11 使用者：「比賽地圖 想要做沙灘上、草地上、田裡面的地圖」「先從沙灘上的」）
// 球館照樣建（物理、牆、站位、伺服器都不變），開了地圖就把館的牆、天花、館內擺設藏起來，換成戶外場景。
// 球的物理照舊有「牆」（館的外圍 34×27 m）和 9 m 天花板；使用者：「不用圍起來」→ 牆的位置什麼都不放（球很少飛那麼遠）。
// 原型：網址 ?map=beach 才會開，之後再決定玩家怎麼選地圖。
const MAPX = { kind: null, g: null, save: null, t: 0, sea: null, seaU: null, sandMat: null, marks: new Map() };
const MAP_HIDE = new Set(['water', 'speaker', 'clock', 'plant', 'camera', 'scoreboard']);   // 室內才有的擺設；網、板凳、球車、垃圾桶留著
const MAP_SUN = new THREE.Vector3(-0.62, 0.3, -0.62).normalize();   // 下午偏晚的太陽（12-11 使用者：照熱帶海灘照片，但加一點點夕陽、不能太黃）：仰角約 19 度（12-11 使用者：夕陽不夠多 → 再低一點、再暖一點）
// 沙灘沒有牆、沒有屋頂：球不撞牆、不撞天花板（06-interact.js updateBalls；伺服器裁判由開賽規則 map 帶過去）
const BALL_OPEN = { on: false, sand: false };   // on＝沒有牆、沒有屋頂（沙灘、大型體育館）；sand＝地上是沙，落地陷進去不彈（只有沙灘）
const CART_ON = new URLSearchParams(location.search).has('practice');   // 球車只有練習模式才出現（2026-12-14 使用者）；比賽、等人的房間、大廳都沒有
const mapHidden = (type) => (type === 'ballcart' && !CART_ON) || (BALL_OPEN.on && (BALL_OPEN.sand ? MAP_HIDE : ARENA_HIDE).has(type));   // 藏起來的擺設：不擋人、也點不到
// 手機省電版（12-11 使用者：手機不要求太細節，例如踩沙噴沙）：遠景面數更少、岩石不算細碎凹凸、不噴踩沙、球不沾沙、噴沙量少一半以上
const MAP_LITE = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW;
const MAP_SUN_SKY = MAP_SUN;
// 地上是軟的（會被踩出痕跡、球落地陷進去不彈）：沙灘、聖誕雪地（2026-12-21，03-z-map-snow.js）
const mapSoft = (k = MAPX.kind) => k === 'beach' || k === 'snow', MAP_KINDS = new Set(['beach', 'snow']);
// 用哪張地圖：網址 ?map=beach／?map=gym 直接指定（測試用）；積分賽（ranked=1）用房間代碼抽——同一場的人代碼一樣，抽到的就一樣，
//   不用多傳任何訊息、伺服器也不用改（2026-12-11 使用者：「積分賽隨機抽」）。其他模式照舊是室內球館
const MAP_POOL = ['', 'beach'];   // ''＝室內（2026-12-14 起室內＝大型體育館 'arena'，03-z-map-arena.js；網址 ?map=gym 可以叫回原本的球館）
function mapRoomPick(room) { let h = 2166136261; for (const ch of String(room)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return MAP_POOL[(h >>> 0) % MAP_POOL.length]; }
function mapWanted() {
  if (LOBBY_MODE) return null;
  return mapPicked() ?? null;
}
const mapIndoor = () => (new URLSearchParams(location.search).get('map') === 'gym' || LOBBY_MODE || CART_ON ? '' : 'arena');   // 室內用哪個館：比賽＝大型體育館；練習模式＝木地板練球室（原本的球館，2026-12-14 使用者「做個木地板的練球室，練習就會去那裏，格局可以用原本的地圖」）
function mapPicked() {
  const q = new URLSearchParams(location.search), k = q.get('map');
  if (k === 'beach' || k === 'snow' || k === 'arena' || k === 'gym') return k === 'gym' ? '' : k;
  if (q.get('ranked') === '1' && /^\d+$/.test(q.get('cup') || '')) return 'arena';   /* 12-21 使用者「盃賽場地應該是固定的吧」「大體育館那個」：盃賽（選手、觀眾網址都帶 cup＝編號）一律大型體育館，不抽沙灘 */
  if (q.get('ranked') === '1' && q.get('room')) return mapRoomPick(q.get('room')) || mapIndoor();
  return mapIndoor();
}
setRealBarefoot(mapWanted() === 'beach'); setRealWinter(mapWanted() === 'snow');   // 沙灘：大家打赤腳、不穿襪子（js/avatar-real.js）
// 自訂房間的一般模式：房主選場地（12-12 使用者「自訂模式的一般模式也要可以選圖」）。房間設定 rules.map（'' 室內／'beach'），娛樂模式一律室內；
//   積分賽照舊用房號抽（mapWanted）、網址 ?map= 指定的照網址。只在沒有比賽進行時換（比賽中進來的觀眾等這場打完才換）
function mapRoomRule(rules) {
  if (!rules || netRanked() || new URLSearchParams(location.search).has('map')) return;
  const want = (rules.fun || 'none') === 'none' && MAP_KINDS.has(rules.map) ? rules.map : mapIndoor();
  if (want !== (MAPX.kind ?? '') && !VM.on) mapSwitch(want);
}
// 中途換場地：拆掉現在的戶外場景、燈光換回室內，再照新場地重建（renderItems → mapAfterBuild）；場上的人換赤腳／穿回鞋
function mapSoftReset() {
  MAPX.softKind = null; MAPX.sandMat = MAPX.sandU = null; MAPX.sky = MAPX.env = null; MAPX.htTex = MAPX.htGTex = null;
  for (const t of [HF.tex, HF.gtex]) t?.dispose(); HF.tex = HF.gtex = null; HF.h = null; HF.rects.length = 0;
}
function mapSwitch(kind) {
  kind = MAP_KINDS.has(kind) ? kind : mapIndoor();
  if ((MAPX.kind ?? '') === kind) return false;
  if (typeof BATCH !== 'undefined' && BATCH.on) batchOff();
  if (MAPX.g) {
    scene.remove(MAPX.g);
    MAPX.g.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material || [])) m.dispose?.(); });
    MAPX.g = null; MAPX.marks.clear(); MAPX.sea = MAPX.seaU = null; SAND.parts.length = 0; if (SAND.mounds) SAND.mounds.length = 0; SAND.steps.clear(); SAND.dives.clear();
  }
  if (mapSoft(kind) && MAPX.softKind && MAPX.softKind !== kind) mapSoftReset();   // 沙灘↔雪地：地面材質、腳印、天空都不一樣，重做
  ARENA.board = ARENA.ribbon = ARENA.roof = null;
  if (SAND.amb) { try { SAND.amb.src.stop(); } catch (e) {} SAND.amb = null; }   // 海浪聲停掉（回沙灘會重做）
  mapLight(false); buildingGroup.visible = true; zonesGroup.visible = true;
  MAPX.kind = kind; MAPX.ballSand = 0;
  for (const b of balls) { const m = b.m.userData.sandM; if (m) { b.m.remove(m); b.m.userData.sandM = null; } }
  setRealBarefoot(kind === 'beach'); for (const av of REAL_AVS) realSetBare(av, kind === 'beach');
  setRealWinter(kind === 'snow'); for (const av of REAL_AVS) realSetWinter(av, kind === 'snow');   // 雪地冬裝：長袖＋緊身褲
  renderItems();   // 小地圖每格照 MAPX.kind 畫，不用另外通知
  if (WARM.done) { WARM.done = false; setTimeout(() => { try { vbWarmFx(); } catch (e) { console.warn('[預先準備]', e); } }, 200); }   // 換了光、霧：畫法不一樣，再先準備一次（12-12 開局卡頓）
  window.wakeRender?.(500);
  return true;
}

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
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(PHONE_VIEW ? 4 : 8, renderer.capabilities.getMaxAnisotropy());   /* 12-17 手機 4（見 mapSandTex） */ return t;
}
// 沙子：細顆粒＋風吹的小波紋＋一點貝殼碎屑；一張 2.5 m
function mapSandTex() {
  const N = 512, h = mapTileNoise(N, [[4, 0.3], [16, 0.25], [64, 0.2], [256, 0.12], [512, 0.13]], 11), r = rnd32(12);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] += 0.07 * Math.sin(2 * Math.PI * (5 * x / N + 2 * y / N) + h[i] * 5); }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) {
    let k = 0.9 + 0.36 * (h[i] - 0.5) + (r() - 0.5) * 0.12, cr = 247, cg = 228, cb = 188;   // 12-11 使用者給熱帶海灘照片：淺米白的細沙（之前金黃太黃）
    const s = r(); if (s < 0.012) { cr = 150; cg = 128; cb = 104; } else if (s < 0.022) { cr = 255; cg = 250; cb = 240; k = 1; }
    d[i * 4] = Math.min(255, cr * k); d[i * 4 + 1] = Math.min(255, cg * k); d[i * 4 + 2] = Math.min(255, cb * k); d[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  /* 12-17 使用者「降熱度又提升 FPS」：手機沙灘 6 對 6 清晰度降到 1.0 還是每秒約 30 格、體育館 1.4 就滿 60 → 沙灘多的是沙地：每個點讀約 18 次高度圖（坑影＋起伏），而且都是斜看加強銳利（各向異性）的讀法、沙地占畫面約 1/3。
     手機把斜看銳利度降一半：沙面、沙面法線 8 → 4，高度圖 4 → 2（本機逐點比對：最多差 14／255，差超過 6 的像素 0.03%）。坑影次數不再減（減到 3 次坑邊看得出來） */
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = Math.min(PHONE_VIEW ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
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
  // 照照片：頭頂深藍 → 中間鈷藍 → 海平線淡淡的白藍
  const C = (h) => new THREE.Color(h), zen = C('#0F3FA8'), mid = C('#2F7FDC'), pale = C('#A9D4F0'), hor = C('#DDEFF7'), low = C('#CFE6F0'), peach = C('#FFB884'), cream = C('#F7EFCF'), cyan = C('#CDEBF2'), col = new THREE.Color(), S = MAP_SUN_SKY;
  for (let y = 0; y < H; y++) {
    const e = (0.5 - (y + 0.5) / H) * Math.PI, t = e / (Math.PI / 2);
    if (e < 0) col.copy(hor).lerp(low, Math.min(1, -e * 5));
    else if (t > 0.2) col.copy(mid).lerp(zen, Math.pow((t - 0.2) / 0.8, 0.6));
    else if (t > 0.04) col.copy(pale).lerp(mid, (t - 0.04) / 0.16);
    else col.copy(hor).lerp(pale, t / 0.04);
    for (let x = 0; x < W; x += 4) {   // 一點點夕陽：太陽那一邊、靠海平線的天空帶淡淡的蜜桃色（只有那一邊，不會整片黃）
      const ph = ((x + 2) / W - 0.5) * 2 * Math.PI, ca = Math.cos(ph) * Math.cos(e) * S.x + Math.sin(e) * S.y + Math.sin(ph) * Math.cos(e) * S.z;
      const sd = Math.max(0, ca * 0.5 + 0.5), g0 = e < 0 ? 0 : Math.pow(sd, 3) * Math.exp(-t * 2.2) * 0.6, g1 = e < 0 ? 0 : Math.pow(sd, 3) * Math.exp(-t * 6) * 0.75, g2 = e < 0 ? 0 : Math.pow(sd, 4) * Math.exp(-t * 10) * 0.9;   // 藍 → 米白 → 貼海平線才橘粉（直接混橘會變紫）
      c.fillStyle = '#' + col.clone().lerp(cyan, g0).lerp(cream, g1).lerp(peach, g2).getHexString(); c.fillRect(x, y, 4, 1);
    }
  }
  const at = (d) => [(Math.atan2(d.z, d.x) / (2 * Math.PI) + 0.5) * W, (0.5 - Math.asin(d.y) / Math.PI) * H];
  // 積雲：一朵一朵蓬蓬的，底部平、上面圓圓鼓起來；上面亮白、底下一點灰藍；多半貼在海平線上方
  const r = rnd32(31), cc = document.createElement('canvas'), q = cc.getContext('2d');
  for (let i = 0; i < 80; i++) {
    const w = 26 + r() * r() * 120, h = w * (0.32 + r() * 0.22), pad = h * 1.2;   // 小畫布四邊留空間：以前雲邊超出畫布被切成一條直線
    cc.width = Math.ceil(w + pad * 2); cc.height = Math.ceil(h * 2.4);
    q.clearRect(0, 0, cc.width, cc.height); q.globalCompositeOperation = 'source-over'; q.fillStyle = '#FFFFFF';
    const base = cc.height * 0.82, n = 10 + Math.floor(r() * 12);
    for (let k = 0; k < n; k++) {   // 好幾團疊起來：中間高、兩邊低，上緣一顆一顆鼓起來
      const u = r(), x = pad + w * u, rr = h * (0.18 + 0.5 * Math.pow(Math.sin(Math.PI * u), 0.8) * (0.55 + 0.6 * r()));
      q.beginPath(); q.arc(x, base - rr * (0.55 + 0.35 * r()), rr, 0, Math.PI * 2); q.fill();
    }
    q.clearRect(0, base, cc.width, cc.height);   // 底部切平
    q.globalCompositeOperation = 'source-atop';
    const g = q.createLinearGradient(0, base - h * 1.2, 0, base); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(225,232,245,0.25)'); g.addColorStop(1, 'rgba(150,170,205,0.7)'); q.fillStyle = g; q.fillRect(0, 0, cc.width, cc.height);
    const el = r() < 0.75 ? 0.004 + r() * 0.03 : 0.035 + r() * 0.09, x = r() * W, sq = 0.7 + el * 2, dh = cc.height * sq, y = H * (0.5 - el) - base * sq;   // 多半貼著海平線
    c.globalAlpha = 0.96;
    for (const wrap of [-W, 0, W]) c.drawImage(cc, x + wrap, y, cc.width, dh);
    c.globalAlpha = 1;
  }
  const [sx, sy] = at(MAP_SUN_SKY);
  c.globalCompositeOperation = 'source-over';   // 蓋上去（疊加亮度會把藍天混成紫色）
  for (const [rad, a, cl] of [[650, 0.12, '235,248,246'], [320, 0.22, '255,248,226'], [90, 0.5, '255,250,238'], [22, 1, '255,252,242']]) for (const wrap of [-W, 0, W]) {   // 左右接縫兩邊都畫（以前光暈超出貼圖左邊被切掉，天空有一條一半亮一半暗的直線）
    const X = sx + wrap, g = c.createRadialGradient(X, sy, 0, X, sy, rad); g.addColorStop(0, `rgba(${cl},${a})`); g.addColorStop(1, `rgba(${cl},0)`); c.fillStyle = g; c.fillRect(X - rad, sy - rad, rad * 2, rad * 2);
  }
  c.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}
// 棕櫚葉：中間葉脈、兩邊一條一條的細葉（透明裁切）
function mapLeafTex() {
  const W = 128, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), r = rnd32(41);
  c.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const t = i / 64, y = 8 + t * (H - 16), len = (W / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) * (0.85 + r() * 0.15);
    const g = Math.round(108 + t * 50 + r() * 16), col = `rgb(${Math.round(50 + t * 62 + r() * 12)},${g},${Math.round(34 + t * 8)})`;   // 12-22 灰一點的綠，越到尖端越黃
    c.strokeStyle = col; c.lineWidth = 3.1 + r() * 0.6;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * len * 0.5, y + 6, W / 2 + s * len, y + 22 + r() * 6); c.stroke(); }
  }
  c.strokeStyle = '#8A8A4A'; c.lineWidth = 4; c.beginPath(); c.moveTo(W / 2, 4); c.lineTo(W / 2, H - 4); c.stroke();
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
//   海在球場一側（z 負）而且繞到球場一端（x 正）後面——站在場上往遠處看、往旁邊看都看得到海
const MAP_SEA_Y = -0.12;
const MAP_SHORE0 = -16.5;   // 邊線外 12 m 就是水邊（站在場上平視也看得到海）
const MAP_SHORE_X = 22, MAP_SHORE_R = 12;   // 兩端（x 正、x 負）端線後面約 13 m 都是海；轉角是半徑 12 m 的圓弧
// 12-22 使用者「這邊看過去也一樣都是海」「物件放在面向觀眾席的右邊」：x 負那端也改成海（跟 x 正那端對稱），
//   吧台、小屋、遮陽傘搬到看台右手邊（x＜-22、z＞10）那塊陸地；從球場沿著長邊往兩端看都是海
const MAP_SHORE_BX = -10, MAP_SHORE_BZ = 10, MAP_SHORE_K = 8;   // 看台右手邊那塊陸地：x＜-10、z＞10；跟球場那塊接起來的內角磨圓 8 m
function mapShoreBox(qx, qz) { return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - MAP_SHORE_R); }
function mapShoreD(x, z) {   // 離海岸線多遠（正＝岸上、負＝海裡）：陸地＝|x|＜22、z＞-16.5（轉角磨圓）＋看台右手邊 x＜-10、z＞10 兩塊接起來
  const a = mapShoreBox(Math.abs(x) - (MAP_SHORE_X - MAP_SHORE_R), MAP_SHORE0 + MAP_SHORE_R - z), b = mapShoreBox(x - (MAP_SHORE_BX - MAP_SHORE_R), MAP_SHORE_BZ + MAP_SHORE_R - z);
  const h = Math.max(MAP_SHORE_K - Math.abs(a - b), 0) / MAP_SHORE_K; return Math.max(a, b) + h * h * MAP_SHORE_K * 0.25;
}
// 沙灘上真人走得到的範圍（2026-12-14 使用者「要，拿掉」：以前會被看不見的球館牆擋住，底線後約 8 m、邊線外約 9 m）
//   看得到的東西才擋：海（走到水邊）、看台、救生員塔；再遠到海灘小屋前面、後面的沙丘為止。電腦走的範圍在 vmRoomClamp（12-match-2v2.js）
const MAP_SOLID = [[-8, 16.5, 1.4, 1.2], [8, 16.5, 1.4, 1.2], [0, 18.1, 2.7, 1.7], [-13, 14.2, 1.5, 0.25], [-21.5, MAP_SHORE_BZ + 4.6, 1.4, 1.4], [12.4, -13, 0.55, 0.3], [-9.2, -12.9, 0.25, 0.25], [-11.5, -12.5, 0.25, 0.25], [-14.5, -13, 0.25, 0.25]];   // 看台、救生員塔、靠海那側的 5 個人：中心 x、z，半寬、半深
function mapWalkClamp(x, z) {
  if (!BALL_OPEN.sand) return arenaClamp(x, z);
  if (MAPX.kind === 'snow') return snowWalkClamp(x, z);
  x = clamp(x, -(MAP_SHORE_X - 0.5), MAP_SHORE_X - 0.5); z = clamp(z, MAP_SHORE0 + 0.5, 20);
  const sx = Math.sign(x) || 1, cx = sx * (MAP_SHORE_X - MAP_SHORE_R), cz = MAP_SHORE0 + MAP_SHORE_R, r = MAP_SHORE_R - 0.5, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
  if (dx * sx > 0 && dz < 0 && d > r) { x = cx + dx * r / d; z = cz + dz * r / d; }   // 兩邊海岸轉角是圓的
  for (const [bx, bz, w, h] of MAP_SOLID) {
    const u = x - bx, v = z - bz, hx = w + RADIUS * 0.8, hz = h + RADIUS * 0.8; if (Math.abs(u) >= hx || Math.abs(v) >= hz) continue;
    if (hx - Math.abs(u) < hz - Math.abs(v)) x = bx + Math.sign(u || 1) * hx; else z = bz + Math.sign(v || 1) * hz;
  }
  return [x, z];
}
// 地形（2026-12-11 使用者：「真正沙灘排球不會整片這麼平」）：
//   球場區（|x|<12.5、|z|<7.5）只有幾公分的起伏（人和球的物理照平地算，腳會陷進沙裡一點）；
//   往外一堆堆被風吹、被人踢起來的沙堆越來越大（球的牆以內壓低，免得人跑過去整個陷進沙堆）；
//   靠水邊一道微微隆起的灘肩再斜斜下到水裡；看台後面和遠處是長草的大沙丘；吧台、第二座球場底下鋪平
const MAP_FLAT = [[-50, 21, 6, 5], [-35, 20, 10, 4]];   // 地面整平的地方：吧台、一排海灘小屋
function mapLandY(x, z) {
  const ax = Math.abs(x), az = Math.abs(z), out = Math.hypot(Math.max(0, ax - 12.5), Math.max(0, az - 7.5));
  const inC = ax < 10.5 && az < 6 ? 1.2 : 1;   // 場內踩得比較亂
  let h = Math.max(-0.012, Math.min(0.05, 0.012 + inC * (0.05 * (mapVN(x * 0.42 + 3, z * 0.42) - 0.5) + 0.024 * (mapVN(x * 1.1, z * 1.1 + 9) - 0.5))));
  let k = hfSm(out / 8);
  for (const [cx, cz, rx, rz] of MAP_FLAT) k *= hfSm((Math.hypot((x - cx) / rx, (z - cz) / rz) - 1) / 0.4);   // 鋪平的地方
  const wl = hfSm((Math.max(ax - 17, az - 13.5) + 1) / 4);   // 0＝牆內（人跑得到）、1＝牆外 3 m
  h += k * (0.35 + 0.65 * wl) * (0.55 * Math.max(0, mapVN(x * 0.2 + 7, z * 0.2) - 0.3) + 0.15 * (mapVN(x * 0.55, z * 0.55 + 3) - 0.35) + 0.05 * (mapVN(x * 1.6 + 1, z * 1.6) - 0.5));
  const back = Math.max(z - 22, -x - 60, 0);   // 看台後面、遠處的大沙丘
  h += Math.min(1, back / 12) ** 2 * (1.8 + 2.8 * mapVN(x * 0.045 + 2, z * 0.045)) + 0.35 * Math.min(1, back / 5) * mapVN(x * 0.25, z * 0.25 + 5);
  const st = (1 - hfSm((ax - 11.8) / 1.5)) * hfSm((z - 12.8) / 1.2) * (1 - hfSm((z - 20.5) / 1.5));   // 看台底下鋪平
  return h * (1 - st);
}
function mapGroundY(x, z) {
  if (MAPX.kind === 'snow') return snowLandY(x, z);
  const d = mapShoreD(x, z);
  if (d < 0) return MAP_SEA_Y + 0.03 + d * 0.08;   // 海底：越往外越深
  const berm = 0.22 * Math.exp(-(((d - 6.5) / 2.5) ** 2)) * hfSm(Math.hypot(Math.max(0, Math.abs(x) - 12.5), Math.max(0, Math.abs(z) - 7.5)) / 3);
  return Math.min(mapLandY(x, z) + berm, MAP_SEA_Y + 0.03 + d * 0.045 + 0.02 * Math.max(0, d - 3.5) ** 1.6);   // 水邊 3.5 m 內跟海的算法一樣（浪沖上來才對得上）
}
const mapCourtSandY = mapGroundY;
function mapSandColor(x, z, col, i) {
  if (MAPX.kind === 'snow') return snowColor(x, z, col, i);
  const k = 0.93 + 0.12 * mapVN(x * 0.05 + 7, z * 0.05) + 0.06 * mapVN(x * 0.4, z * 0.4), d = mapShoreD(x, z), wet = Math.max(0, Math.min(1, 1 - d / 3));   // 靠海 3 m 內是濕沙
  const dry = 0.05 * Math.max(0, Math.min(1, (d - 8) / 10)) * (0.6 + 0.8 * mapVN(x * 0.11 + 3, z * 0.13)), dune = Math.min(1, Math.max(z - 22, -x - 60, 0) / 6);   // 12-22 離海遠的乾沙白一點、一塊一塊；沙丘上偏淡
  const kk = k + dry + 0.04 * dune;
  col[i * 3] = kk * (1 - 0.36 * wet); col[i * 3 + 1] = kk * (1 - 0.38 * wet) * (1 - 0.01 * dune); col[i * 3 + 2] = kk * (1 - 0.34 * wet) * (1 - 0.04 * dune);
}
// ---------------------------------------------------------------- 沙地高度圖（2026-12-11 使用者：「沙子沒有高度，應該是要踩過去會陷下去」「有高低就會有光影、顏色就會有深淺」）
// 場地附近 36×22 m、每格 2.5 cm（更外面用一張重複鋪的踩痕圖），記「沙面比原本高／低多少」：腳印、球坑、撲救拖痕真的壓下去、旁邊擠起來一圈
// 沙的材質照這張圖算每一點的斜度 → 向著太陽的一面亮、背光的一面暗（像真的凹痕），凹越深顏色也暗一點
// 一開始就有很多舊的、被風吹軟的踩痕；新的痕跡大約兩分鐘慢慢被吹回原樣。只改畫面，人和球的物理照舊
const HF = { x0: -18, z0: -11, res: 0.025, W: 1440, H: 880, lo: -0.11, span: 0.16, h: null, base: null, u8: null, buf: null, tex: null, rects: [], row: 0, fr: 0 };
const hfEnc = (v) => { const q = Math.round((v - HF.lo) / HF.span * 255); return q < 0 ? 0 : q > 255 ? 255 : q; };
/* 12-17 使用者選「沙地再減輕」：手機的沙面光影（斜度）以前每個點讀 4 次高度自己算，改成高度圖一改就先算好斜度存成一張圖（左右、前後兩個值），
   畫的時候讀 1 次。斜度最大 ±1.5（坑邊、腳印也不超過），一格 0.012 */
const HG_MAX = 1.5, hgEnc = (g) => { const q = Math.round(127.5 + g / HG_MAX * 127.5); return q < 0 ? 0 : q > 255 ? 255 : q; };
function hgFill(A, W, H, res, G, i0, j0, i1, j1, wrap) {
  for (let j = j0; j <= j1; j++) {
    const jd = wrap ? (j - 1 + H) % H : Math.max(0, j - 1), ju = wrap ? (j + 1) % H : Math.min(H - 1, j + 1), dz = wrap ? 2 * res : (ju - jd) * res;
    for (let i = i0; i <= i1; i++) {
      const il = wrap ? (i - 1 + W) % W : Math.max(0, i - 1), ir = wrap ? (i + 1) % W : Math.min(W - 1, i + 1), dx = wrap ? 2 * res : (ir - il) * res, n = (j * W + i) * 2;
      G[n] = hgEnc((A[j * W + ir] - A[j * W + il]) / dx); G[n + 1] = hgEnc((A[ju * W + i] - A[jd * W + i]) / dz);
    }
  }
}
const hgTex = (G, W, H, wrap) => {
  const t = new THREE.DataTexture(G, W, H, THREE.RGFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(2, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
};
function hfAt(x, z) {
  const i = Math.floor((x - HF.x0) / HF.res), j = Math.floor((z - HF.z0) / HF.res);
  return HF.h && i >= 0 && j >= 0 && i < HF.W && j < HF.H ? HF.h[j * HF.W + i] : 0;
}
// (x,z) 方圓 R 內每一格呼叫 fn(離中心的 dx, dz, 格子編號)，記下要上傳的範圍
function hfEach(x, z, R, fn) {
  if (!HF.h) return;
  const { W, H, res, x0, z0 } = HF;
  const i0 = Math.max(0, Math.floor((x - R - x0) / res)), i1 = Math.min(W - 1, Math.ceil((x + R - x0) / res));
  const j0 = Math.max(0, Math.floor((z - R - z0) / res)), j1 = Math.min(H - 1, Math.ceil((z + R - z0) / res));
  if (i0 > i1 || j0 > j1) return;
  for (let j = j0; j <= j1; j++) { const dz = z0 + (j + 0.5) * res - z; for (let i = i0; i <= i1; i++) fn(x0 + (i + 0.5) * res - x, dz, j * W + i); }
  HF.rects.push([i0, j0, i1, j1]);
}
const hfSm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// 鞋印：前腳掌＋腳跟兩個橢圓，往前的方向＝局部 -z；邊緣擠出一圈沙（蹬地的腳尖那邊多一點）；鞋底有一條一條的紋
//   mir＝±1 左右腳；D＝深度；soft＝舊的、被風吹軟的
function hfFoot(x, z, yaw, mir, D, soft) {
  const c = Math.cos(yaw), s = Math.sin(yaw), h0 = hfAt(x, z), A = HF.h, wall = soft ? 0.03 : 0.011, rim = D * (soft ? 0.15 : 0.4);
  hfEach(x, z, 0.22, (dx, dz, i) => {
    const lx = (dx * c - dz * s) * mir, lz = dx * s + dz * c;
    const da = (Math.hypot((lx - 0.008) / 0.05, (lz + 0.055) / 0.085) - 1) * 0.05, db = (Math.hypot(lx / 0.04, (lz - 0.085) / 0.05) - 1) * 0.04, dist = Math.min(da, db);
    if (dist < 0) {
      const tread = soft ? 0 : 0.0012 * (Math.sin(lz * 350) > 0.2 ? 1 : 0);
      A[i] = Math.min(A[i], h0 - D * (lz > 0.04 ? 1.1 : lz < -0.08 ? 1.0 : 0.85) * hfSm(-dist / wall) + tread * hfSm(-dist / 0.012));
    } else if (dist < 0.04) A[i] += rim * Math.sin(Math.PI * dist / 0.04) ** 2 * (lz < -0.1 ? 1.7 : 1);
  });
}
// 球砸的坑：碗形＋一圈擠起來的沙＋旁邊灑開的小沙團
// 撲救：骨盆在 (x,z)、往 (dx,dz) 撲。腳到頭一長條壓下去（衣服拖出一條條紋）、兩邊擠起來、前面推出一堆沙
function hfDrag(x, z, dx, dz) {
  const h0 = hfAt(x, z), A = HF.h, D = MAPX.kind === 'snow' ? 0.085 : 0.045;   // 雪：撲下去壓出整個人的形狀，深 8 公分
  hfEach(x + dx * 0.1, z + dz * 0.1, 1.2, (px, pz, i) => {
    const u = px * dx + pz * dz, v = -px * dz + pz * dx, hw = u > -0.3 ? 0.24 : Math.max(0.1, 0.24 - (-0.3 - u) * 0.15);
    const lenF = Math.min(hfSm((0.95 - u) / 0.14), hfSm((u + 0.9) / 0.15)), sd = Math.abs(v) - hw;
    if (lenF > 0) {
      if (sd < 0) A[i] = Math.min(A[i], h0 - D * lenF * hfSm(-sd / 0.06) * (1 + 0.12 * Math.sin(v * 95)));
      else if (sd < 0.07) A[i] += 0.007 * lenF * Math.sin(Math.PI * sd / 0.07) ** 2;
    }
    const mu = (u - 1.05) / 0.16, mv = v / 0.3, mq = mu * mu + mv * mv; if (mq < 4) A[i] += 0.02 * Math.exp(-mq * 1.6);
  });
}
// 一個被踩亂的坑（照片那種：圓圓的碗、邊緣擠起一圈）
function hfBlob(x, z, rx, rz, rot, D) {
  const c = Math.cos(rot), s = Math.sin(rot), h0 = hfAt(x, z), A = HF.h;
  hfEach(x, z, Math.max(rx, rz) * 1.7, (dx, dz, i) => {
    const q = Math.hypot((dx * c - dz * s) / rx, (dx * s + dz * c) / rz);
    if (q < 1) A[i] = Math.min(A[i], h0 - D * (1 - q * q));
    else if (q < 1.7) A[i] += D * 0.28 * Math.sin(Math.PI * (q - 1) / 0.7) ** 2;
  });
}
// 挖一條溝（三米線）寫進 B：溝兩邊的沙先整平（不然周圍的坑比溝還深，看不出溝），兩邊擠起一點沙
function hfLine(ax, az, bx, bz, D, w, B) {
  const { W, H, res, x0, z0 } = HF, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, cx = (ax + bx) / 2, cz = (az + bz) / 2, R = L / 2 + w * 4;
  const i0 = Math.max(0, Math.floor((cx - R - x0) / res)), i1 = Math.min(W - 1, Math.ceil((cx + R - x0) / res)), j0 = Math.max(0, Math.floor((cz - R - z0) / res)), j1 = Math.min(H - 1, Math.ceil((cz + R - z0) / res));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = x0 + (i + 0.5) * res - cx, pz = z0 + (j + 0.5) * res - cz, u = px * ux + pz * uz, v = -px * uz + pz * ux; if (Math.abs(u) > L / 2 || Math.abs(v) > w * 4) continue;
    const br = (0.85 + 0.15 * Math.sin(u * 37) * Math.sin(u * 13 + 1.3)) * hfSm((L / 2 - Math.abs(u)) / 0.3);
    const d = -D * Math.exp(-((v / w) ** 2)) + D * 0.3 * Math.exp(-(((Math.abs(v) - w * 1.7) / (w * 0.6)) ** 2)), k = 0.9 * Math.exp(-((v / (w * 2.6)) ** 2)) * br, n = j * W + i;
    B[n] = B[n] * (1 - k) + d * br;
  }
}
// 球場的溝全部重挖：從一開始的坑（base0）重新算，跟現在差多少就改多少（腳印照留）。
//   以前每次建場線就直接挖、不會清：遊戲剛載入時球場在別的位置，留下兩條穿過球場的直溝（2026-12-11 使用者：不要有直的那條）
function hfMarksRebuild(lines) {
  if (!HF.base0) return;
  const nb = HF.base0.slice(), A = HF.h, B = HF.base;
  for (const l of lines) hfLine(...l, nb);
  for (let i = 0; i < nb.length; i++) { const d = nb[i] - B[i]; if (d) A[i] += d; }
  HF.base = nb; HF.rects.push([0, 0, HF.W - 1, HF.H - 1]);
  // 溝底露出比較深、比較濕的沙：把溝的位置交給沙的材質畫深一點（最多 4 條；被踩亂了也看得出那條線）
  const U = MAPX.sandU; if (U) { for (let k = 0; k < 4; k++) { const l = lines[k]; U.uLn.value[k].set(l ? l[0] : 0, l ? l[1] : 0, l ? l[2] : 0, l ? l[3] : 0); } U.uLnW.value = lines[0] ? lines[0][5] : 0.06; }
}
function hfInit() {
  if (HF.tex) return;
  const { W, H, res, x0, z0 } = HF, A = (HF.h = new Float32Array(W * H)), r = rnd32(123);
  HF.u8 = new Uint8Array(W * H); HF.buf = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const z = z0 + (j + 0.5) * res;
    for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * res;
      A[j * W + i] = 0.012 * (mapVN(x * 2.2 + 11, z * 2.2) - 0.5) + 0.006 * (mapVN(x * 6 + 4, z * 6 + 2) - 0.5);
    }
  }
  if (MAPX.kind === 'snow') snowOldTracks(A, r);
  // 2026-12-11 使用者給真的沙灘照片：整片被踩得坑坑洞洞、坑有 3～8 cm 深 → 全區都踩亂、球場裡更多
  else { const inCourt = () => [(r() - 0.5) * 21, (r() - 0.5) * 11], any = () => [x0 + r() * W * res, z0 + r() * H * res];
  for (let n = 0; n < 5200; n++) { const [x, z] = n < 3600 ? any() : inCourt(); hfBlob(x, z, 0.09 + r() * 0.11, 0.12 + r() * 0.15, r() * 6.28, 0.014 + r() * 0.036); }
  for (let n = 0; n < 3500; n++) { const [x, z] = n < 1500 ? any() : inCourt(); hfFoot(x, z, r() * 6.28, r() < 0.5 ? 1 : -1, 0.01 + r() * 0.026, true); } }
  HF.base = A.slice(); HF.base0 = A.slice(); HF.rects.length = 0;
  for (let i = 0; i < W * H; i++) HF.u8[i] = hfEnc(A[i]);
  const t = new THREE.DataTexture(HF.u8, W, H, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(PHONE_VIEW ? 2 : 4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  HF.tex = t;
  if (MAP_LITE) { HF.g8 = new Uint8Array(W * H * 2); HF.gbuf = new Uint8Array(W * H * 2); hgFill(A, W, H, res, HF.g8, 0, 0, W - 1, H - 1, false); HF.gtex = hgTex(HF.g8, W, H, false); }
}
// 高度圖外面整片沙灘：一張 12.8 m 見方、可以無縫重複鋪的踩痕圖（跟上面同一種坑）
const HT_SIZE = 12.8;
function hfTileTex() {
  const N = 512, res = HT_SIZE / N, T = new Float32Array(N * N), r = rnd32(321);
  const blob = (cx, cz, rx, rz, rot, D) => {
    const c = Math.cos(rot), s = Math.sin(rot), n = Math.ceil(Math.max(rx, rz) * 1.7 / res), ci = Math.round(cx / res), cj = Math.round(cz / res);
    for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) {
      const dx = di * res, dz = dj * res, q = Math.hypot((dx * c - dz * s) / rx, (dx * s + dz * c) / rz), k = ((cj + dj) & (N - 1)) * N + ((ci + di) & (N - 1));
      if (q < 1) T[k] = Math.min(T[k], -D * (1 - q * q)); else if (q < 1.7) T[k] += D * 0.28 * Math.sin(Math.PI * (q - 1) / 0.7) ** 2;
    }
  };
  if (MAPX.kind === 'snow') { const d = mapTileNoise(N, [[4, 0.6], [16, 0.3], [64, 0.1]], 331); for (let i = 0; i < N * N; i++) T[i] = 0.03 * (d[i] - 0.5); for (let n = 0; n < 140; n++) blob(r() * HT_SIZE, r() * HT_SIZE, 0.07 + r() * 0.05, 0.11 + r() * 0.07, r() * 6.28, 0.015 + r() * 0.025); }   // 雪：風吹的平緩起伏＋一點舊腳印
  else for (let n = 0; n < 760; n++) blob(r() * HT_SIZE, r() * HT_SIZE, 0.09 + r() * 0.11, 0.12 + r() * 0.15, r() * 6.28, 0.012 + r() * 0.032);
  const u8 = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) u8[i] = hfEnc(T[i]);
  if (MAP_LITE) { const G = new Uint8Array(N * N * 2); hgFill(T, N, N, res, G, 0, 0, N - 1, N - 1, true); MAPX.htGTex = hgTex(G, N, N, true); }
  const t = new THREE.DataTexture(u8, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(PHONE_VIEW ? 2 : 4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
  return t;
}
// 每一格：慢慢吹平一小段（每 3 格處理 18 列，約 2 秒一輪、兩分鐘左右淡一半），改過的範圍上傳到顯示卡（只傳那一塊）
function hfFlush() {
  if (!HF.tex) return;
  const { W, H } = HF, A = HF.h, B = HF.base, snow = MAPX.kind === 'snow';
  /* 12-21 雪地：腳印、撲救的凹痕一直留著（雪不會被吹平）→ 不用每 3 格整條重算、重傳；手機每 4 格才把新痕跡一起傳一次（手機少算縮小圖，比較不燙） */
  if (snow && MAP_LITE && ++HF.fr % 4) return;
  if (!snow && ++HF.fr % 3 === 0) {
    const j0 = HF.row, j1 = Math.min(H - 1, j0 + 17); HF.row = j1 + 1 >= H ? 0 : j1 + 1;
    for (let i = j0 * W, e = (j1 + 1) * W; i < e; i++) A[i] += (B[i] - A[i]) * 0.02;
    HF.rects.push([0, j0, W - 1, j1]);
  }
  if (!HF.rects.length) return;
  const list = HF.rects; HF.rects = [];
  HF.tex.generateMipmaps = false;
  list.forEach(([i0, j0, i1, j1], n) => {
    const w = i1 - i0 + 1, h = j1 - j0 + 1, buf = HF.buf;
    for (let j = 0; j < h; j++) { const row = (j0 + j) * W; for (let i = 0; i < w; i++) { const v = hfEnc(A[row + i0 + i]); HF.u8[row + i0 + i] = v; buf[j * w + i] = v; } }
    if (n === list.length - 1) HF.tex.generateMipmaps = true;   // 最後一塊傳完才重算縮小圖
    renderer.copyTextureToTexture(new THREE.Vector2(i0, j0), { isDataTexture: true, image: { width: w, height: h, data: buf.subarray(0, w * h) } }, HF.tex);
    if (HF.gtex) {   // 斜度圖：改過的範圍外加一圈（旁邊那格的斜度也變了）
      const a0 = Math.max(0, i0 - 1), b0 = Math.max(0, j0 - 1), a1 = Math.min(W - 1, i1 + 1), b1 = Math.min(H - 1, j1 + 1), gw = a1 - a0 + 1, gh = b1 - b0 + 1, G = HF.g8, gb = HF.gbuf;
      hgFill(A, W, H, HF.res, G, a0, b0, a1, b1, false);
      for (let j = 0; j < gh; j++) gb.set(G.subarray(((b0 + j) * W + a0) * 2, ((b0 + j) * W + a1 + 1) * 2), j * gw * 2);
      HF.gtex.generateMipmaps = n === list.length - 1;
      renderer.copyTextureToTexture(new THREE.Vector2(a0, b0), { isDataTexture: true, image: { width: gw, height: gh, data: gb.subarray(0, gw * gh * 2) } }, HF.gtex);
    }
  });
}
function mapSandMat(sand) {
  if (MAPX.sandMat) return MAPX.sandMat;
  const m = new THREE.MeshStandardMaterial({ map: sand.map, normalMap: sand.nor, normalScale: new THREE.Vector2(0.75, 0.75), vertexColors: true, roughness: 0.96, envMapIntensity: 0.3 });
  const U = { uHF: { value: HF.tex }, uHT: { value: MAPX.htTex || (MAPX.htTex = hfTileTex()) }, uHFG: { value: HF.gtex || HF.tex }, uHTG: { value: MAPX.htGTex || MAPX.htTex }, uHFb: { value: new THREE.Vector4(HF.x0, HF.z0, 1 / (HF.W * HF.res), 1 / (HF.H * HF.res)) }, uHFk: { value: new THREE.Vector2(HF.lo, HF.span) }, uSunL: { value: MAP_SUN }, uLn: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLnW: { value: 0.06 } };
  MAPX.sandU = U;
  /* 12-17 使用者「怎麼讓手機更不燙」選「球場裡看不出差別的東西再簡化」：沙地每個像素都要往太陽方向看 8 次有沒有被坑邊擋住（約 26 次讀貼圖），
     沙子占沙灘畫面大半 → 手機改看 4 次、照樣看到一樣遠（坑影形狀差不多）；坑影、起伏的光影只畫到 28 m（電腦 40 m，手機上遠處的坑本來就小到看不清） */
  const SN = MAPX.kind === 'snow';
  if (SN) { m.roughness = 0.82; m.envMapIntensity = 0.45; m.normalScale.set(0.5, 0.5); }
  m.customProgramCacheKey = () => 'mapSand2' + (MAP_LITE ? 'L3' : '') + (SN ? 'S' : '');
  m.onBeforeCompile = (sh) => {   // 高度 → 斜度改法線（光影）＋往太陽方向看有沒有被坑邊擋住（坑裡的影子，像照片那樣）
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = `uniform sampler2D uHF;
uniform sampler2D uHT;
uniform sampler2D uHFG;
uniform sampler2D uHTG;
uniform vec4 uHFb;
uniform vec2 uHFk;
uniform vec3 uSunL;
uniform vec4 uLn[4];
uniform float uLnW;
varying vec2 vSW;
float lnDist(vec2 p, vec4 l) { vec2 a = l.xy, b = l.zw, ab = b - a; float L2 = dot(ab, ab); if (L2 < 1e-4) return 1e3; float t = clamp(dot(p - a, ab) / L2, 0.0, 1.0); return length(p - a - ab * t); }
${SN ? 'float shoreD(vec2 p) { return 99.0; }' : MAP_SHORE_GLSL}
// 這一點的沙面高低（公尺）：場地附近用會變的高度圖，外面用重複鋪的踩痕圖（tf＝外面要不要有坑：太遠、靠海的不要）
float hAt(vec2 w, vec2 gx, vec2 gy, float tf) {
  vec2 uv = (w - uHFb.xy) * uHFb.zw, ed = min(uv, 1.0 - uv);
  float e = smoothstep(0.0, 0.05, min(ed.x, ed.y)), a = 0.0;
  if (e > 0.0) a = textureGrad(uHF, uv, gx * uHFb.zw, gy * uHFb.zw).r * uHFk.y + uHFk.x;
  if (e >= 1.0) return a;   // 12-17 球場附近（高度圖裡面）外面那張用不到：以前每次都讀兩張（每個點約 18 次），跟算出來的完全一樣，只是不白讀
  if (tf <= 0.0) return a * e;
  float b = textureGrad(uHT, w * ${(1 / HT_SIZE).toFixed(6)}, gx * ${(1 / HT_SIZE).toFixed(6)}, gy * ${(1 / HT_SIZE).toFixed(6)}).r * uHFk.y + uHFk.x;
  return mix(b * tf, a, e);
}
// 這一點的斜度（左右、前後）：手機讀先算好的斜度圖，跟上面一樣場地附近用高度圖那張、外面用重複鋪的
vec2 gAt(vec2 w, vec2 gx, vec2 gy, float tf) {
  vec2 uv = (w - uHFb.xy) * uHFb.zw, ed = min(uv, 1.0 - uv);
  float e = smoothstep(0.0, 0.05, min(ed.x, ed.y)); vec2 a = vec2(0.0);
  if (e > 0.0) a = (textureGrad(uHFG, uv, gx * uHFb.zw, gy * uHFb.zw).rg - 0.5) * ${(2 * HG_MAX).toFixed(1)};
  if (e >= 1.0) return a;
  if (tf <= 0.0) return a * e;
  vec2 b = (textureGrad(uHTG, w * ${(1 / HT_SIZE).toFixed(6)}, gx * ${(1 / HT_SIZE).toFixed(6)}, gy * ${(1 / HT_SIZE).toFixed(6)}).rg - 0.5) * ${(2 * HG_MAX).toFixed(1)};
  return mix(b * tf, a, e);
}
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 hGx = dFdx(vSW) * 0.3, hGy = dFdy(vSW) * 0.3;   // 取清楚一點的那層（斜著看遠處不會糊掉）
      float hCam = length(vSW - cameraPosition.xz), hTf = (1.0 - smoothstep(22.0, 38.0, length(vSW))) * smoothstep(1.0, 5.0, shoreD(vSW)) * 0.6   /* 12-22 場外的坑淡一點、只到球場附近（遠處的沙不是滿地坑洞） */, hNear = 1.0 - smoothstep(${MAP_LITE ? '10.0, 28.0' : '14.0, 40.0'}, hCam);
      float hC = hAt(vSW, hGx, hGy, hTf);
      { vec2 sd = normalize(uSunL.xz); float tanE = uSunL.y / length(uSunL.xz), sh = 0.0;
        ${SN && MAP_LITE ? `sh = smoothstep(0.004, 0.05, -hC) * 0.75; /* 手機雪地：不往太陽方向找坑邊，凹越深越藍（雪坑本來就是藍藍的） */ if (hNear < -1.0) for (int k = 1; k <= 1; k++)` : `if (hNear > 0.0) for (int k = 1; k <= ${MAP_LITE ? 4 : 8}; k++)`} { float s = float(k) * ${MAP_LITE ? '0.012' : '0.006'} + float(k * k) * ${MAP_LITE ? '0.006' : '0.0015'}; sh = max(sh, smoothstep(0.0, 0.005, hAt(vSW + sd * s, hGx, hGy, hTf) - hC - s * tanE)); }
        ${SN ? `sh = max(sh, smoothstep(0.01, 0.06, -hC) * 0.55);   // 雪：深的坑底照不到光，偏藍
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.74, 0.95), sh * max(hNear, 0.5) * 0.85) * (1.0 + clamp(hC * 2.0, -0.08, 0.03));` : `diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.7, 0.84), sh * hNear * 0.8) * (1.0 + clamp(hC * 3.0, -0.12, 0.04));`}
        float ld = min(min(lnDist(vSW, uLn[0]), lnDist(vSW, uLn[1])), min(lnDist(vSW, uLn[2]), lnDist(vSW, uLn[3])));
        diffuseColor.rgb *= mix(vec3(1.0), ${SN ? 'vec3(0.8, 0.86, 0.97)' : 'vec3(0.72, 0.66, 0.58)'}, exp(-pow(ld / (uLnW * 1.1), 2.0))); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { ${MAP_LITE ? 'vec2 hgr = gAt(vSW, hGx, hGy, hTf); vec3 hg = vec3(-hgr.x, 0.0, -hgr.y) * 2.2' : `float hl = hAt(vSW - vec2(0.02, 0.0), hGx, hGy, hTf), hr = hAt(vSW + vec2(0.02, 0.0), hGx, hGy, hTf), hd = hAt(vSW - vec2(0.0, 0.02), hGx, hGy, hTf), hu = hAt(vSW + vec2(0.0, 0.02), hGx, hGy, hTf);
        vec3 hg = vec3(hl - hr, 0.0, hd - hu) * (2.2 / 0.04)`} * (0.4 + 0.6 * hNear);
        normal = normalize(normal + mat3(viewMatrix) * hg); }`);
  };
  // 貼圖用世界座標鋪（大地面、場地細沙兩塊接得起來）：uv 直接算成 x／2.5、z／2.5
  return (MAPX.sandMat = m);
}
// 沙地只有一整塊：球場附近每 35 cm 一格（起伏、沙堆才畫得出來），往外越來越疏
function mapBuildGround(sand) {
  const sn = MAPX.kind === 'snow', st = MAP_LITE ? (sn ? 0.75 : 0.6) : 0.35, gr = MAP_LITE ? (sn ? 1.14 : 1.1) : 1.07, xs = mapSeaAxis(-450, 450, -24, 24, st, gr), zs = sn ? mapSeaAxis(-450, 450, -17, 17, st, gr) : mapSeaAxis(-150, 310, -17, 17, st, gr)   /* 手機格子大一點：腳印、球坑是畫在表面上的，不靠格子密度 */, nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = xs[i], z = zs[j]; pos.set([x, mapGroundY(x, z), z], k * 3); uv.set([x / 2.5, -z / 2.5], k * 2); mapSandColor(x, z, col, k); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, mapSandMat(sand)); o.receiveShadow = true; o.userData.noPick = true; o.raycast = () => {};
  return [o];
}
// 海（使用者：「海不夠逼真」）：浪跟海岸線平行、一波一波往岸上推（約 7 秒一波），靠岸變高、碎成白浪，最後薄薄一層沖上沙灘再退回去；
//   水越淺越透明（看得到底下的沙）、越深越藍；天空倒影、太陽反光照材質算；浪頂薄的地方透光偏綠
function mapFoamTex() {
  const N = 256, h = mapTileNoise(N, [[8, 0.5], [32, 0.35], [128, 0.15]], 81), cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, (h[i] - 0.42) * 4)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// 海的格子：靠近球場的地方每 1 m 一格（浪才畫得出形狀），往外越來越疏
function mapSeaAxis(lo, hi, a, b, step, grow) {
  const v = []; for (let x = a; x <= b + 1e-6; x += step) v.push(x);
  let d = step, x = a; while (x > lo) { d *= grow; x -= d; v.unshift(Math.max(lo, x)); }
  d = step; x = v[v.length - 1]; while (x < hi) { d *= grow; x += d; v.push(Math.min(hi, x)); }
  return v;
}
// 下面這段 GLSL 跟 mapShoreD／mapGroundY 是同一套算法（改一邊要改另一邊）
const MAP_SHORE_GLSL = `float shoreBox(vec2 q) { return -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${MAP_SHORE_R.toFixed(2)}); }
float shoreD(vec2 p) { float a = shoreBox(vec2(abs(p.x) - ${(MAP_SHORE_X - MAP_SHORE_R).toFixed(2)}, ${(MAP_SHORE0 + MAP_SHORE_R).toFixed(2)} - p.y)), b = shoreBox(vec2(p.x - ${(MAP_SHORE_BX - MAP_SHORE_R).toFixed(2)}, ${(MAP_SHORE_BZ + MAP_SHORE_R).toFixed(2)} - p.y));
  float h = max(${MAP_SHORE_K.toFixed(2)} - abs(a - b), 0.0) / ${MAP_SHORE_K.toFixed(2)}; return max(a, b) + h * h * ${(MAP_SHORE_K * 0.25).toFixed(2)}; }`;
const MAP_SEA_GLSL = `
uniform float uT;
const float SEA = ${MAP_SEA_Y.toFixed(3)};
${MAP_SHORE_GLSL}
float bedY(float d) { return SEA + 0.03 + d * (d < 0.0 ? 0.08 : 0.045); }
float along(vec2 p) { float s = p.x + p.y; return 0.035 * sin(s * 0.083) + 0.025 * sin(s * 0.21 + 1.3); }
float swellQ(vec2 p, float d) { return fract(d / 26.0 - uT / 7.0 + along(p)); }   // 0＝浪頂；隨時間往岸邊走
float crest(float q) { return pow(0.5 + 0.5 * cos(6.2832 * q), 3.0); }
float runup(vec2 p) {   // 這一刻水沖上沙灘到多遠（m，0＝平常的水邊）：浪一到很快沖上來、再慢慢退
  float ph = fract(uT / 7.0 - along(p) - 0.12);
  float up = ph < 0.2 ? smoothstep(0.0, 0.2, ph) : 1.0 - smoothstep(0.2, 0.95, ph);
  return -0.8 + 3.6 * up * (0.7 + 0.3 * sin(uT * 0.23 + (p.x + p.y) * 0.04));
}
float seaH(vec2 p) {
  float d = shoreD(p), q = swellQ(p, d);
  float amp = mix(0.16, 0.34, smoothstep(-45.0, -8.0, d)) * (1.0 - 0.75 * smoothstep(-7.0, -1.5, d));   // 靠岸變高、碎掉就變矮
  float y = SEA + amp * (crest(q) - 0.3)
    + 0.035 * sin(dot(p, vec2(0.61, 0.33)) + uT * 2.1) + 0.025 * sin(dot(p, vec2(-0.43, 0.71)) + uT * 2.7) + 0.05 * sin(dot(p, vec2(0.05, 0.12)) - uT * 0.9);
  float lvl = bedY(runup(p)) + 0.004;   // 沖上沙灘的那層水：水面是平的，水邊自然停在沙面跟它一樣高的地方
  y = mix(y, max(y, lvl), smoothstep(-7.0, -1.0, d));
  return mix(y, lvl, smoothstep(-1.0, 0.5, d));
}`;
function mapBuildSea() {
  const st = MAP_LITE ? 1.7 : 1.0, xs = mapSeaAxis(-700, 700, -60, 75, st, 1.07), zs = mapSeaAxis(-900, 300, -70, 45, st, 1.07), nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), nor = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos.set([xs[i], MAP_SEA_Y, zs[j]], k * 3); uv.set([xs[i] / 7, -zs[j] / 7], k * 2); nor[k * 3 + 1] = 1; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (mapShoreD(xs[i], zs[j]) > 6 && mapShoreD(xs[i + 1], zs[j]) > 6 && mapShoreD(xs[i], zs[j + 1]) > 6 && mapShoreD(xs[i + 1], zs[j + 1]) > 6) continue;   // 整格都在岸上（水沖不到）就不要
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -200), 1200);
  const nm = mapWaveTex(), U = { uT: { value: 0 }, uFoam: { value: mapFoamTex() }, uSunV: { value: new THREE.Vector3() } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, roughness: 0.06, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.3 });   // 天空倒影太強海會變灰白
  m.customProgramCacheKey = () => 'mapSea2';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = MAP_SEA_GLSL + '\nvarying vec2 vXZ;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec2 p0 = position.xz; const float e = 0.4;
      vec3 objectNormal = normalize(vec3((seaH(p0 - vec2(e, 0.0)) - seaH(p0 + vec2(e, 0.0))) / (2.0 * e), 1.0, (seaH(p0 - vec2(0.0, e)) - seaH(p0 + vec2(0.0, e))) / (2.0 * e)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position); transformed.y = seaH(p0); vXZ = p0;');
    sh.fragmentShader = MAP_SEA_GLSL + '\nuniform sampler2D uFoam;\nuniform vec3 uSunV;\nvarying vec2 vXZ;\nfloat gFoam = 0.0;\n' + sh.fragmentShader
      .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = normalize( ( texture2D( normalMap, vNormalMapUv + uT * vec2( 0.010, -0.016 ) ).xyz * 2.0 - 1.0 ) + ( texture2D( normalMap, vNormalMapUv * 1.63 + uT * vec2( -0.013, 0.007 ) ).xyz * 2.0 - 1.0 ) );\n\tmapN.xy *= 1.0 - 0.8 * gFoam;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float d = shoreD(vXZ), q = swellQ(vXZ, d), sY = seaH(vXZ), depth = sY - bedY(d), c = crest(q);
      vec3 wc = mix(vec3(0.1, 0.8, 0.72), vec3(0.0, 0.58, 0.68), smoothstep(0.0, 1.6, depth));   // 照片：白沙底的淺水亮青綠、往外變藍綠、遠處深藍   // 水本身很少散射光：顏色要暗，亮的部分靠天空倒影
      wc = mix(wc, vec3(0.0, 0.25, 0.55), smoothstep(2.5, 9.0, depth));
      float brk = smoothstep(-11.0, -6.0, d) * (1.0 - smoothstep(-1.5, 0.0, d));
      wc += vec3(0.03, 0.14, 0.11) * c * (1.0 - brk) * smoothstep(-70.0, -8.0, d);   // 浪頂薄、背光透綠
      float fp = texture2D(uFoam, vXZ * 0.16 + vec2(uT * 0.012, uT * 0.004)).r, fp2 = texture2D(uFoam, vXZ * 0.43 - vec2(uT * 0.02, 0.0)).r;
      float fb = brk * (smoothstep(0.62, 0.99, q) + 1.2 * exp(-pow(q * 12.0, 2.0)));   // 碎浪：浪頂＋後面拖一片白
      fb *= smoothstep(0.05, 0.5, fp + 0.5 * fb);
      float edge = (1.0 - smoothstep(0.004, 0.045, depth)) * smoothstep(-2.5, -0.5, d);   // 沖上來那層水的最前緣
      float ph = fract(uT / 7.0 - along(vXZ) - 0.12);
      float lace = smoothstep(0.5, 0.72, fp2) * smoothstep(-3.0, 0.0, d) * (ph > 0.2 ? 0.75 : 0.35);   // 退下去時留下的網狀泡沫
      float cap = smoothstep(0.93, 1.0, c) * smoothstep(0.62, 0.85, fp) * 0.45 * (1.0 - smoothstep(-16.0, -10.0, d));   // 外海零星白頭浪
      gFoam = clamp(fb + edge * 0.9 * (0.6 + 0.4 * fp2) + lace * smoothstep(0.0, 0.02, depth) + cap, 0.0, 1.0);
      diffuseColor.rgb = mix(wc, vec3(0.93, 0.96, 0.96), gFoam);
      diffuseColor.a = max(mix(0.22, 1.0, smoothstep(0.0, 0.75, depth)), gFoam * 0.95);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.85, gFoam);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 rv = reflect(-normalize(vViewPosition), normal); float sd = max(dot(rv, uSunV), 0.0);   // 太陽在浪上的反光，一閃一閃
        totalEmissiveRadiance += (vec3(1.0, 0.84, 0.6) * pow(sd, 300.0) * 7.0 + vec3(1.0, 0.72, 0.45) * pow(sd, 40.0) * 0.6) * (1.0 - gFoam); }`);
  };
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.renderOrder = -1;
  MAPX.sea = nm; MAPX.seaU = U;
  return [mesh];
}
// 棕櫚樹：一棵彎的樹幹（一節一節）＋一圈下垂的葉子＋椰子；兩種彎法，全部用 InstancedMesh 畫
// 12-22 使用者「棕梠樹 沙灘 還有地上的草 都不寫實」：樹幹灰褐色、底部粗一點（不再兩色一節一節的條紋），頂端一圈枯掉的葉柄、垂下來的枯葉，
//   一串椰子；葉子分上下兩層：上層往上翹、下層往下垂（真的椰子樹就是這樣一把散開）。全部還是一棵一個形狀（InstancedMesh），畫圖指令不變
function mapPalmGeo(lean, h, pw = 2, seed = 1) {
  const trunk = [], leaves = [], seg = 12, up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), r = rnd32(500 + seed), C = new THREE.Color();
  const at = (t) => new THREE.Vector3(lean * Math.pow(t, pw), h * t, 0), rad = (t) => 0.19 - 0.05 * t + 0.13 * Math.pow(1 - t, 7);
  for (let i = 0; i < seg; i++) {
    const a = at(i / seg), b = at((i + 1) / seg), len = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a).normalize();
    const geo = new THREE.CylinderGeometry(rad((i + 1) / seg), rad(i / seg), len * 1.04, 10, 2, true), t = i / seg;
    C.set('#7A6C5B').lerp(new THREE.Color('#9A8768'), t).multiplyScalar(0.94 + 0.1 * r());   // 下面灰、上面偏黃褐；每節只差一點點（看起來是一圈圈的葉痕，不是條紋）
    q.setFromUnitVectors(up, dir); trunk.push(mapCol(geo, '#' + C.getHexString(), new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1))));
  }
  const T = at(1);
  trunk.push(mapCol(new THREE.CylinderGeometry(0.2, 0.15, 0.55, 10), '#6A5638', mapM4(T.x, T.y - 0.3, T.z)));   // 葉柄包起來的那一段
  for (let k = 0; k < 7; k++) { const a = k * 2.4 + r(), d = 0.17 + r() * 0.05; trunk.push(mapCol(new THREE.SphereGeometry(0.1 + r() * 0.02, 8, 6), k % 3 ? '#5D5A2A' : '#7A7434', mapM4(T.x + Math.cos(a) * d, T.y - 0.32 - r() * 0.15, T.z + Math.sin(a) * d))); }   // 椰子一串
  for (let k = 0; k < 7; k++) {   // 枯葉：貼著樹幹垂下來的褐色長條（兩面都有）
    const a = (k / 7) * Math.PI * 2 + r() * 0.5, L = 0.8 + r() * 0.5, w = 0.1 + r() * 0.05, pos = [], idx = [];
    for (let j = 0; j <= 5; j++) { const t = j / 5, out = 0.22 + 0.35 * Math.sin(Math.min(1, t * 2)) * (1 - t * 0.5), y = -0.15 - L * t, ww = w * (1 - 0.6 * t);
      for (const s of [-1, 1]) pos.push(T.x + Math.cos(a) * out - Math.sin(a) * s * ww, T.y + y, T.z + Math.sin(a) * out + Math.cos(a) * s * ww); }
    for (let j = 0; j < 5; j++) { const p = j * 2; idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3, p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    trunk.push(mapCol(g, ['#8A6E45', '#76603E', '#9C8458'][k % 3]));
  }
  const n = 14, rows = 12;
  for (let k = 0; k < n; k++) {
    const top = k % 2 === 0, ang = (k / n) * Math.PI * 2 + (r() - 0.5) * 0.35, Lk = (top ? 3.1 : 3.5) * (0.85 + r() * 0.25);
    const rise = top ? 0.7 + r() * 0.3 : 0.15 + r() * 0.2, droop = top ? 0.7 + r() * 0.15 : 0.85 + r() * 0.15, tw = (r() - 0.5) * 0.5;   // 上層翹、下層垂；每片側邊扭一點
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, w = 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05)), x = t * Lk, y = rise * x - droop * x * x / Lk, cz = tw * x * x / Lk;
      for (const s of [-1, 0, 1]) { pos.push(x, y + (s === 0 ? 0.12 * w : -0.06 * w) + s * w * tw * 0.4, cz + s * w); uv.push((s + 1) / 2, t); }
    }
    for (let j = 0; j < rows; j++) for (let s = 0; s < 2; s++) { const a = j * 3 + s, b = a + 1, c = a + 3, d = a + 4; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    g.applyMatrix4(mapM4(T.x, T.y - (top ? 0 : 0.12), T.z, ang)); leaves.push(g);
  }
  return { trunk: mergeGeometries(trunk, false), leaves: mergeGeometries(leaves, false) };
}
function mapBuildPalms() {
  const spots = [];
  for (const [cx, cz, n] of [[-14, 22.6, 3], [-4.5, 24.2, 2], [6.5, 23.4, 3], [16.5, 21.8, 2]]) for (let k = 0; k < n; k++) spots.push([cx + Math.cos(k * 2.2 + cx) * 1.6 * (k > 0), cz + Math.sin(k * 2.2 + cx) * 1.3 * (k > 0)]);   // 12-22 一叢一叢（2～3 棵），不再排成一整排
  for (const s of [-1, 1]) for (const [dx, z] of [[24, -18], [27, -9], [23, 1], [29, 8], [25, 15], [33, -2], [36, 12], [31, -24], [40, -14]]) spots.push([s * dx + Math.sin(z) * 0.8, z]);
  for (const [x, z] of [[-12, 31], [6, 33], [18, 29], [-26, 27], [28, 26], [-40, 25.5], [44, 20], [-32, 25], [-58, 25], [-66, 19], [-74, 23]]) spots.push([x, z]);
  for (let i = spots.length - 1; i >= 0; i--) { const [x, z] = spots[i]; if (mapShoreD(x, z) < 4 || MAP_FLAT.some(([cx, cz, rx, rz]) => Math.hypot((x - cx) / rx, (z - cz) / rz) < 1.35)) spots.splice(i, 1); }   // 海裡、浪打得到的地方、吧台和小屋那邊不種
  const vars = [mapPalmGeo(1.6, 7.2, 2, 1), mapPalmGeo(-1.1, 8.6, 2, 2), mapPalmGeo(2.6, 6.2, 1.6, 3)], tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const lm = new THREE.MeshStandardMaterial({ map: mapLeafTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.6 });
  const out = [];
  vars.forEach((v, vi) => {
    const mine = spots.filter((_, i) => i % 3 === vi), T = new THREE.InstancedMesh(v.trunk, tm, mine.length), Lf = new THREE.InstancedMesh(v.leaves, lm, mine.length);
    mine.forEach(([x, z], i) => { const m = mapM4(x, mapGroundY(x, z) - 0.1, z, mapHash(i * 7 + vi, 3) * Math.PI * 2, 0, 0, 0.72 + mapHash(i, vi + 9) * 0.6); T.setMatrixAt(i, m); Lf.setMatrixAt(i, m); });
    for (const o of [T, Lf]) { o.castShadow = o === Lf; o.receiveShadow = true; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }   // 樹幹不投影：太陽低，細長樹幹的影子是一條條直線劃過球場（12-11 使用者：不要有直的那條）；葉子照投
  });
  // 水邊幾棵往海那邊斜著長（樹幹幾乎直直斜出去，樹頂伸到沙灘上方）
  const lean = [[-47.5, 17, -0.25], [-58, 16.5, 0.1], [4, -10.6, -0.2], [12, -9.4, 0.35], [-66, 15.8, 0.3]].filter(([x, z]) => mapShoreD(x, z) > 4);
  const v = mapPalmGeo(6.2, 6.4, 1.25, 4), T = new THREE.InstancedMesh(v.trunk, tm, lean.length), Lf = new THREE.InstancedMesh(v.leaves, lm, lean.length);
  lean.forEach(([x, z, d], i) => { const sx = x < -10 ? -0.7 : 0.7, m = mapM4(x, mapGroundY(x, z) - 0.1, z, Math.atan2(0.72, sx) + d * 0.5, 0, 0, 0.95 + 0.15 * mapHash(i, 41)); T.setMatrixAt(i, m); Lf.setMatrixAt(i, m); });
  for (const o of [T, Lf]) { o.castShadow = o === Lf; o.receiveShadow = true; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }
  return out;
}
// 看台、遮陽傘、躺椅、救生員塔、遠方小島（使用者：「不用圍起來」→ 不放圍板、擋球網）
function mapBuildProps(hw, hd) {
  const P = [];
  mapBuildLounge(P);   // 12-22 看台拆掉（使用者「室外的拿掉」「空椅子也拿掉 不如換其他的東西讓地圖更好看」）→ 涼亭、營火、衝浪板（吊床使用者說怪，拿掉）
  // 遮陽傘＋躺椅（海邊）
  const r = rnd32(61);
  for (let i = 0; i < 8; i++) {
    const x = -28 - i * 3.6 - r() * 1.2, z = MAP_SHORE_BZ + 3.6 + r() * 1.4, y = mapGroundY(x, z), cols = [['#F0532D', '#FFFFFF'], ['#15B3A3', '#FFFFFF'], ['#F7C23A', '#1C2A4A']][i % 3];
    mapCyl(P, 0.03, 0.03, 2.3, '#E9E4DA', x, y, z, 6);
    const cone = new THREE.ConeGeometry(1.25, 0.45, 12, 1, true).toNonIndexed(); cone.translate(0, 2.25, 0);
    const pc = mapCol(cone, '#FFFFFF', mapM4(x, y, z, 0, 0.12 * (r() - 0.5))), ca = pc.attributes.color, pa = pc.attributes.position;
    for (let v = 0; v < pa.count; v += 3) { const ang = Math.atan2(pa.getZ(v) + pa.getZ(v + 1) + pa.getZ(v + 2) - 3 * z, pa.getX(v) + pa.getX(v + 1) + pa.getX(v + 2) - 3 * x), cc = new THREE.Color(cols[Math.floor((ang + Math.PI) / (Math.PI * 2) * 12) % 2]); for (let k = 0; k < 3; k++) ca.setXYZ(v + k, cc.r, cc.g, cc.b); }
    P.push(pc);
    for (const s of [-1, 1]) { const lx = x + s * 0.75, ry = (r() - 0.5) * 0.3; mapBox(P, 0.62, 0.1, 1.8, '#FFFFFF', lx, y + 0.3, z + 0.2, ry); mapBox(P, 0.62, 0.1, 0.7, '#FFFFFF', lx, y + 0.55, z + 1.25, ry, -0.9); for (const dz of [-0.75, 0.75]) mapBox(P, 0.56, 0.25, 0.05, '#B8B2A8', lx, y + 0.12, z + 0.2 + dz, ry); }
    if (i % 2 === 0) { mapBox(P, 0.9, 0.02, 1.8, ['#2BA6DE', '#F0532D', '#F7C23A', '#9B5DE5'][(i / 2) % 4], x + 2.0, mapGroundY(x + 2, z - 0.4) + 0.01, z - 0.4, 0.3 * (r() - 0.5)); mapBox(P, 0.5, 0.36, 0.34, '#2E6FD8', x - 1.9, y + 0.18, z - 0.6); mapBox(P, 0.52, 0.08, 0.36, '#FFFFFF', x - 1.9, y + 0.39, z - 0.6); }   // 浴巾、冰桶
  }
  mapBuildScenery(P); fanStand(P);
  // 救生員塔
  { const x = -21.5, z = MAP_SHORE_BZ + 4.6, y = mapGroundY(x, z); for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) mapBox(P, 0.12, 2.4, 0.12, '#F2EDE4', x + dx, y + 1.2, z + dz); mapBox(P, 2.2, 0.12, 2.2, '#F2EDE4', x, y + 2.4, z); mapBox(P, 2.0, 1.2, 2.0, '#E4483A', x, y + 3.05, z); mapBox(P, 2.5, 0.12, 2.5, '#FFFFFF', x, y + 3.75, z); mapBox(P, 0.8, 0.08, 2.6, '#D9CFC0', x, y + 1.1, z + 2.0, 0, 0.75); }
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.6, side: THREE.DoubleSide }));   // 兩面都畫（旗子、帆是薄片）
  props.castShadow = props.receiveShadow = true; props.raycast = () => {};
  // 遠方的小島（霧裡淡淡的）
  const isle = [];
  for (const [x, z, sx, sy, sz] of [[-180, -520, 90, 13, 40], [-110, -540, 50, 8, 26], [150, -570, 120, 17, 45], [260, -530, 60, 7, 30]]) isle.push(mapCol(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4F7F63', new THREE.Matrix4().compose(new THREE.Vector3(x, MAP_SEA_Y - 0.5, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz))));
  const isles = new THREE.Mesh(mergeGeometries(isle, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); isles.raycast = () => {};
  return [props, isles, ...mapBuildGrass(), ...mapBuildBoats(), ...mapBuildBirds(), ...mapBuildCliffs()];
}
// ---------------------------------------------------------------- 海邊會有的東西（2026-12-11 使用者：「至少還是要一些海邊會有的場景吧」）
// 一片薄薄的三角形／四邊形（旗子、帆）
function mapTri(list, pts, color, m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); list.push(mapCol(g, color, m)); }
function mapRock(list, x, z, s, sy, seed) {   // 一顆不規則的石頭
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rnd32(seed);
  const bump = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!bump.has(k)) bump.set(k, 0.75 + r() * 0.5); const b = bump.get(k); p.setXYZ(i, p.getX(i) * b, Math.max(-0.3, p.getY(i)) * b, p.getZ(i) * b); }
  g.computeVertexNormals();
  list.push(mapCol(g, r() < 0.5 ? '#6E6458' : '#7F7466', new THREE.Matrix4().compose(new THREE.Vector3(x, mapGroundY(x, z) - 0.15 * s, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new THREE.Vector3(s, s * sy, s * (0.8 + r() * 0.4)))));
}
// 原本看台那塊（球場 +z 邊線外 z 13～21）：兩座白色涼亭躺床、中間一圈營火＋木頭長凳、左邊一排插在沙裡的衝浪板；後面多種幾棵棕櫚
//   全部併進沙灘擺設那一件（不多畫圖指令）；人走得到的地方用 MAP_SOLID 擋
function mapBuildLounge(P) {
  const gy = mapGroundY, r = rnd32(171);
  for (const [x, z, cs] of [[-8, 16.5, ['#15B3A3', '#F7C23A', '#F0532D']], [8, 16.5, ['#F0532D', '#2E6FD8', '#15B3A3']]]) {   // 涼亭：四根木柱、白布頂、兩邊綁起來的布簾、躺床＋靠墊
    const y = gy(x, z);
    for (const [dx, dz] of [[-1.25, -1.05], [1.25, -1.05], [-1.25, 1.05], [1.25, 1.05]]) mapCyl(P, 0.06, 0.07, 2.55, '#B08A5C', x + dx, y - 0.05, z + dz, 7);
    mapBox(P, 2.75, 0.06, 2.35, '#FAF8F2', x, y + 2.52, z);
    for (const dz of [-1.16, 1.16]) mapBox(P, 2.75, 0.3, 0.03, '#FAF8F2', x, y + 2.35, z + dz);
    for (const dx of [-1.36, 1.36]) mapBox(P, 0.03, 0.3, 2.35, '#FAF8F2', x + dx, y + 2.35, z);
    for (const dx of [-1.25, 1.25]) { const g = new THREE.CylinderGeometry(0.16, 0.07, 2.2, 8); g.scale(1, 1, 0.55); P.push(mapCol(g, '#F1EEE6', mapM4(x + dx * 0.97, y + 1.3, z - 1.05))); mapBox(P, 0.2, 0.05, 0.12, '#C9A46A', x + dx * 0.97, y + 1.2, z - 1.05); }   // 布簾＋綁帶
    mapBox(P, 2.2, 0.32, 1.85, '#9C7A52', x, y + 0.16, z + 0.05); mapBox(P, 2.1, 0.17, 1.75, '#F4F1EA', x, y + 0.4, z + 0.05);
    for (let i = 0; i < 3; i++) mapBox(P, 0.55, 0.32, 0.14, cs[i], x - 0.65 + i * 0.65, y + 0.62, z + 0.78, 0, -0.25);
    mapBox(P, 0.7, 0.04, 0.45, '#E8E2D6', x + 1.65 * Math.sign(x), y + 0.012, z - 0.9, 0.3);   // 床邊浴巾
  }
  { const x = 0, z = 17.6, y = gy(x, z);   // 營火：一圈石頭、燒黑的炭、木頭堆成小帳篷，後面三張半圓排的木頭長凳（開口朝球場）
    for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; mapRock(P, x + Math.cos(a) * 0.72, z + Math.sin(a) * 0.72, 0.2 + r() * 0.06, 0.7, 300 + i); }
    mapCyl(P, 0.62, 0.62, 0.04, '#2A2420', x, y + 0.01, z, 14);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, g = new THREE.CylinderGeometry(0.06, 0.07, 1.0, 6); g.translate(0, 0.5, 0); P.push(mapCol(g, i % 2 ? '#6B4E33' : '#5A4029', mapM4(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, -a + Math.PI / 2, 0, 0.45))); }
    for (const a of [Math.PI * 0.5, Math.PI * 0.18, Math.PI * 0.82]) {
      const bx = x + Math.cos(a) * 2.3, bz = z + Math.sin(a) * 2.3, g = new THREE.CylinderGeometry(0.22, 0.22, 1.9, 10, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(Math.PI / 2);
      P.push(mapCol(g, '#8A6A48', mapM4(bx, gy(bx, bz) + 0.42, bz, -a + Math.PI / 2))); for (const s of [-0.65, 0.65]) mapBox(P, 0.14, 0.42, 0.3, '#6E5539', bx + Math.sin(a) * s, gy(bx, bz) + 0.21, bz - Math.cos(a) * s, -a + Math.PI / 2);
    }
  }
  for (let i = 0; i < 5; i++) {   // 衝浪板插在沙裡（後面一根木頭橫桿靠著）
    const x = -14.4 + i * 0.68, z = 14.2, b = new THREE.SphereGeometry(1, 14, 8); b.scale(0.27, 1.05, 0.045);
    P.push(mapCol(b, ['#F7C23A', '#15B3A3', '#FFFFFF', '#F0532D', '#2E6FD8'][i], mapM4(x, gy(x, z) + 0.85, z, 0.15 * (r() - 0.5), -0.12)));
    mapBox(P, 0.03, 0.25, 0.046, ['#F0532D', '#1C2A4A', '#15B3A3', '#FFFFFF', '#F7C23A'][i], x, gy(x, z) + 1.25, z - 0.055, 0, -0.12);   // 板子上的條紋
  }
  mapBox(P, 3.8, 0.08, 0.08, '#9C7D58', -13, gy(-13, 14.4) + 1.25, 14.4); for (const x of [-14.9, -11.1]) mapCyl(P, 0.05, 0.05, 1.3, '#8A6E50', x, gy(x, 14.4) - 0.05, 14.4, 6);
}
function mapBuildScenery(P) {
  const r = rnd32(71), gy = mapGroundY;
  // 海灘吧台（茅草屋頂）＋高腳椅＋衝浪板
  { const x = -50, z = 21, y = gy(x, z);
    for (const [dx, dz] of [[-2.4, -1.9], [2.4, -1.9], [-2.4, 1.9], [2.4, 1.9]]) mapCyl(P, 0.11, 0.13, 3.1, '#8A6A48', x + dx, y - 0.2, z + dz, 7);
    const roof = new THREE.ConeGeometry(4.3, 1.9, 4, 1, true); roof.rotateY(Math.PI / 4); roof.scale(1.15, 1, 0.95); P.push(mapCol(roof, '#C8A563', mapM4(x, y + 3.75, z)));
    const fringe = new THREE.CylinderGeometry(3.55, 3.6, 0.35, 4, 1, true); fringe.rotateY(Math.PI / 4); fringe.scale(1.15, 1, 0.95); P.push(mapCol(fringe, '#A9874B', mapM4(x, y + 2.72, z)));
    mapBox(P, 4.2, 1.05, 0.7, '#7A5A3A', x, y + 0.52, z - 1.2); mapBox(P, 4.5, 0.08, 0.9, '#B08A5C', x, y + 1.08, z - 1.25);
    mapBox(P, 3.6, 1.6, 0.5, '#6B4E33', x, y + 0.8, z + 1.5); for (let i = 0; i < 5; i++) mapCyl(P, 0.05, 0.05, 0.28, ['#F0532D', '#15B3A3', '#F7C23A', '#FFFFFF', '#9B5DE5'][i], x - 1.2 + i * 0.6, y + 1.6, z + 1.45, 6);   // 架上的瓶子
    for (let i = 0; i < 4; i++) { const sx = x - 1.6 + i * 1.05; mapCyl(P, 0.04, 0.05, 0.72, '#8E8E8E', sx, gy(sx, z - 2.2), z - 2.2, 6); mapCyl(P, 0.2, 0.2, 0.06, '#E4483A', sx, gy(sx, z - 2.2) + 0.72, z - 2.2, 10); }
    mapBox(P, 2.6, 0.55, 0.08, '#F0532D', x, y + 3.05, z - 2.25); mapBox(P, 2.2, 0.12, 0.09, '#FFFFFF', x, y + 3.05, z - 2.27);   // 招牌
    for (let i = 0; i < 4; i++) { const sx = x + 3.4 + i * 0.55, sz = z + 0.5 + (r() - 0.5) * 0.4, b = new THREE.SphereGeometry(1, 14, 8); b.scale(0.27, 1.05, 0.045); P.push(mapCol(b, ['#F7C23A', '#15B3A3', '#FFFFFF', '#F0532D'][i], mapM4(sx, gy(sx, sz) + 0.75, sz, 0.2 * (r() - 0.5), 0, 0.15 * (r() - 0.5)))); }
  }
  // 木棧道：從看台後面的沙丘下來，跟著地面高低
  for (const [ax, az, bx, bz] of [[-15.5, 38, -15.5, 15.5], [-15.5, 22.8, -46, 22.8]]) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.26), ry = Math.atan2(bx - ax, bz - az);
    for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; mapBox(P, 1.5, 0.05, 0.2, i % 7 ? '#A88A64' : '#97795A', x, gy(x, z) + 0.08, z, ry); }
    for (let i = 0; i <= n; i += 12) for (const s of [-1, 1]) { const t = i / n, x = ax + (bx - ax) * t + Math.cos(ry) * 0.8 * s, z = az + (bz - az) * t - Math.sin(ry) * 0.8 * s; mapCyl(P, 0.05, 0.05, 0.75, '#8A6E50', x, gy(x, z) - 0.1, z, 6); }
  }
  // 救生員塔旁邊：紅色救生浮板、海灘車
  mapBox(P, 0.35, 0.08, 1.0, '#E4483A', -19.3, gy(-19.3, MAP_SHORE_BZ + 4.2) + 0.5, MAP_SHORE_BZ + 4.2, 0, 1.3);
  // 木頭棧橋伸進海裡
  { const x = -76, z0 = MAP_SHORE_BZ + 3, z1 = MAP_SHORE_BZ - 7, deck = 0.85;   // 12-22 搬到看台右手邊那塊地、縮短（不擋往端線外看的海）
    for (let z = z0; z > z1; z -= 0.3) mapBox(P, 2.6, 0.06, 0.26, (Math.round(z * 3.3) % 6) ? '#9C7D58' : '#8A6C4B', x, deck, z);
    for (let z = z0 - 1; z > z1; z -= 3) for (const s of [-1, 1]) { const by = Math.min(gy(x + s * 1.2, z), 0) - 0.4; mapCyl(P, 0.13, 0.13, deck + 0.9 - by, '#6E5539', x + s * 1.2, by, z, 8); }
    for (const s of [-1, 1]) mapBox(P, 0.07, 0.07, z0 - z1, '#7C6142', x + s * 1.25, deck + 0.85, (z0 + z1) / 2);
    mapBox(P, 0.6, 0.5, 0.6, '#E8E2D6', x + 0.8, deck + 0.28, z1 + 1.2);   // 盡頭的箱子
  }
  // 岸邊的石頭：球場那一端（x 正）、遠處左邊，有的泡在水裡
  for (const [x, z, sc, sy] of [[33, -22, 3.2, 0.8], [36.5, -19.5, 2.1, 1.0], [30.5, -25.5, 1.6, 0.9], [41, -14, 2.6, 0.7], [44, -9, 1.5, 1.1], [-86, 11.5, 3.6, 0.7], [-90, 14.5, 2.2, 1.0], [-82, 7, 1.7, 0.8]]) mapRock(P, x, z, sc, sy, Math.round(x * 13 + z));
  // 獨木舟、沙灘排球場旁的羽毛旗
  { const b = new THREE.SphereGeometry(1, 16, 8); b.scale(0.36, 0.2, 2.1); P.push(mapCol(b, '#F28C28', mapM4(-58, gy(-58, MAP_SHORE_BZ + 2.5) + 0.06, MAP_SHORE_BZ + 2.5, 1.2))); }
  for (const [x, z, c] of [[-14.2, -9.6, '#F0532D'], [14.2, -9.6, '#15B3A3'], [-14.2, 9.6, '#15B3A3'], [14.2, 9.6, '#F0532D']]) {
    const y = gy(x, z), ry = Math.atan2(-x, -z) + Math.PI / 2;
    mapCyl(P, 0.025, 0.03, 4.2, '#D8DDE2', x, y - 0.2, z, 6);
    const pts = []; for (let i = 0; i < 10; i++) { const t0 = i / 10, t1 = (i + 1) / 10, w = (t) => 0.9 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) ** 0.6 * (1 - 0.35 * t); pts.push([0, 3.9 - t0 * 2.8, 0], [w(t0), 3.9 - t0 * 2.8 - 0.25 * t0, 0], [w(t1), 3.9 - t1 * 2.8 - 0.25 * t1, 0], [0, 3.9 - t0 * 2.8, 0], [w(t1), 3.9 - t1 * 2.8 - 0.25 * t1, 0], [0, 3.9 - t1 * 2.8, 0]); }
    mapTri(P, pts, c, mapM4(x, y, z, ry));
  }
  // 一排彩色海灘小屋（門朝海）＋前面的折疊椅
  for (let i = 0; i < 6; i++) {
    const x = -28 - i * 2.75, z = 20, y = gy(x, z), c = ['#F4A6A6', '#9ED8E6', '#F7D77A', '#B5E3B0', '#F5C49A', '#C9B6E8'][i];
    mapBox(P, 2.1, 2.1, 2.0, c, x, y + 1.0, z); for (let k = 0; k < 6; k++) mapBox(P, 2.12, 0.03, 2.02, '#FFFFFF', x, y + 0.2 + k * 0.33, z);   // 木板縫
    for (const s of [-1, 1]) mapBox(P, 1.25, 0.08, 2.3, '#FAFAF7', x + s * 0.55, y + 2.38, z, 0, 0); 
    { const roof = new THREE.CylinderGeometry(0.0001, 1.0, 0.75, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1.55, 1, 1.6); P.push(mapCol(roof, '#FAFAF7', mapM4(x, y + 2.45, z))); }
    mapBox(P, 0.8, 1.55, 0.05, ['#2E6FD8', '#F0532D', '#15B3A3'][i % 3], x, y + 0.8, z - 1.02); mapBox(P, 1.2, 0.12, 0.5, '#A88A64', x, y + 0.06, z - 1.3);   // 門、台階
    if (i % 2 === 0) for (const s of [-1, 1]) { const cx = x + s * 0.55, cz = z - 2.3; mapBox(P, 0.5, 0.05, 0.5, ['#F0532D', '#2BA6DE'][(i / 2 + (s > 0 ? 1 : 0)) % 2], cx, gy(cx, cz) + 0.35, cz, 0.2 * s); mapBox(P, 0.5, 0.6, 0.05, ['#F0532D', '#2BA6DE'][(i / 2 + (s > 0 ? 1 : 0)) % 2], cx, gy(cx, cz) + 0.62, cz + 0.27, 0.2 * s, -0.25); }
  }
  // 沙堡（旁邊插一支小旗）＋紅水桶、黃鏟子：在球場和海中間
  { const x = -10.5, z = MAP_SHORE0 + 4.4, y = gy(x, z), sc = '#C7A36C';
    mapCyl(P, 0.62, 0.7, 0.28, sc, x, y - 0.05, z, 16);
    mapCyl(P, 0.24, 0.27, 0.6, sc, x, y + 0.2, z, 12); P.push(mapCol(new THREE.ConeGeometry(0.27, 0.32, 12), sc, mapM4(x, y + 0.96, z)));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, tx = x + Math.cos(a) * 0.45, tz = z + Math.sin(a) * 0.45; mapCyl(P, 0.12, 0.14, 0.38, sc, tx, y + 0.15, tz, 10); for (let b = 0; b < 4; b++) mapBox(P, 0.06, 0.06, 0.06, sc, tx + Math.cos(b * 1.57) * 0.1, y + 0.56, tz + Math.sin(b * 1.57) * 0.1); }
    { const m = new THREE.TorusGeometry(0.95, 0.12, 6, 28); m.rotateX(Math.PI / 2); P.push(mapCol(m, '#A98C5C', mapM4(x, y - 0.06, z))); }   // 護城河挖出來的沙
    mapCyl(P, 0.008, 0.008, 0.5, '#FFFFFF', x, y + 1.05, z, 4); mapTri(P, [[0, 1.52, 0], [0, 1.38, 0], [0.18, 1.45, 0]], '#F0532D', mapM4(x, y, z, 0.6));
    mapCyl(P, 0.13, 0.1, 0.22, '#E4483A', x + 1.3, gy(x + 1.3, z + 0.3), z + 0.3, 12); mapBox(P, 0.05, 0.03, 0.42, '#F7C23A', x + 1.1, gy(x + 1.1, z - 0.5) + 0.04, z - 0.5, 0.8);
  }
  // 拖上岸的小漁船（斜斜躺著）＋兩支槳
  { const x = -65, z = MAP_SHORE_BZ + 2.6, y = gy(x, z);
    const hull = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.8, 0.55, 2.4); P.push(mapCol(hull, '#2E6FD8', mapM4(x, y + 0.42, z, 0.9, 0, 0.18)));
    { const rim = new THREE.TorusGeometry(1, 0.05, 6, 32); rim.rotateX(Math.PI / 2); rim.scale(0.8, 1, 2.4); P.push(mapCol(rim, '#FFFFFF', mapM4(x, y + 0.43, z, 0.9, 0, 0.18))); }
    for (const dz of [-0.6, 0.5]) { const ox = Math.sin(0.9) * dz, oz = Math.cos(0.9) * dz; mapBox(P, 1.35, 0.05, 0.22, '#B08A5C', x + ox, y + 0.32 + 0.0, z + oz, 0.9 + Math.PI / 2, 0); }
    for (const s of [-1, 1]) mapBox(P, 0.07, 0.04, 2.0, '#9C7D58', x + 1.3 + s * 0.25, gy(x + 1.3, z) + 0.04, z + 0.4, 0.5 + s * 0.08);
  }
  // 漂流木、海草：沿著水邊零零散散
  { const rr = rnd32(57);
    for (const [x, z, L, ry] of [[-14, MAP_SHORE0 + 3.2, 2.2, 0.5], [9, MAP_SHORE0 + 3.5, 1.6, -0.8], [-70, MAP_SHORE_BZ + 3.8, 2.8, 0.2], [-36, MAP_SHORE_BZ + 2.2, 1.3, 1.9]]) {
      const g = new THREE.CylinderGeometry(0.09, 0.13, L, 7); g.rotateZ(Math.PI / 2); P.push(mapCol(g, '#A49680', mapM4(x, gy(x, z) + 0.06, z, ry)));
      const br = new THREE.CylinderGeometry(0.03, 0.05, L * 0.35, 5); br.rotateZ(Math.PI / 2 - 0.6); P.push(mapCol(br, '#9A8B76', mapM4(x + Math.cos(ry) * L * 0.25, gy(x, z) + 0.14, z - Math.sin(ry) * L * 0.25, ry)));
    }
    for (let x = -70; x < 8; x += 0.7 + rr() * 1.6) { if (rr() < 0.35) continue; const z = (x < -24 ? MAP_SHORE_BZ : MAP_SHORE0) + 2.2 + rr() * 0.8; if (mapShoreD(x, z) < 1.2) continue; mapBox(P, 0.25 + rr() * 0.5, 0.015, 0.06 + rr() * 0.12, rr() < 0.5 ? '#4E5B32' : '#5E5236', x, gy(x, z) + 0.01, z, rr() * 3); }
    for (let n = 0; n < 7; n++) {   // 海星
      const x = -20 + rr() * 26, z = MAP_SHORE0 + 2.6 + rr() * 1.4, pts = [];
      for (let k = 0; k < 5; k++) { const a = k * 1.2566, b = a + 0.628, c = a - 0.628; pts.push([0, 0.025, 0], [Math.cos(c) * 0.04, 0.02, Math.sin(c) * 0.04], [Math.cos(a) * 0.13, 0.015, Math.sin(a) * 0.13], [0, 0.025, 0], [Math.cos(a) * 0.13, 0.015, Math.sin(a) * 0.13], [Math.cos(b) * 0.04, 0.02, Math.sin(b) * 0.04]); }
      mapTri(P, pts, rr() < 0.5 ? '#F28C28' : '#E4573A', mapM4(x, gy(x, z), z, rr() * 6));
    }
  }
  // 救生圈（掛在救生員塔旁的柱子上）、沖腳的戶外蓮蓬頭
  { const x = -19.6, z = MAP_SHORE_BZ + 6.2, y = gy(x, z); mapCyl(P, 0.05, 0.05, 1.7, '#FFFFFF', x, y - 0.1, z, 8);
    for (let k = 0; k < 4; k++) { const t = new THREE.TorusGeometry(0.32, 0.075, 8, 8, Math.PI / 2); t.rotateZ(k * Math.PI / 2); P.push(mapCol(t, k % 2 ? '#FFFFFF' : '#F0532D', mapM4(x, y + 1.2, z - 0.08))); } }
  { const x = -17.5, z = 11.8, y = gy(x, z); mapBox(P, 0.9, 0.06, 0.9, '#A88A64', x, y + 0.03, z); mapCyl(P, 0.04, 0.04, 2.3, '#C8CCD0', x, y, z, 8); mapBox(P, 0.35, 0.05, 0.05, '#C8CCD0', x, y + 2.28, z - 0.15, 0, 0); mapCyl(P, 0.09, 0.05, 0.06, '#C8CCD0', x, y + 2.18, z - 0.32, 10); }
  // 游泳區的浮球線
  for (let x = -70; x <= 6; x += 2.2) { const z = MAP_SHORE0 - 26; P.push(mapCol(new THREE.SphereGeometry(0.2, 8, 6), Math.round(x / 2.2) % 2 ? '#E4483A' : '#FFFFFF', mapM4(x, MAP_SEA_Y + 0.02, z))); }
}
// 沙丘上的海灘草：一叢三片交叉的細葉，透明裁切
// 12-22 使用者「地上的草 都不寫實」：海灘草（濱草）細長、灰綠混枯黃、根部暗，只長在沙丘上（後面、兩端遠處），球場附近平的沙上不長
function mapBuildGrass() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const c = cv.getContext('2d'), r = rnd32(83);
  c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x0 = 34 + r() * 60, lean = (r() - 0.5) * 90, h = 50 + r() * 76, dead = r() < 0.35, gg = r();
    const top = dead ? `rgb(${190 + gg * 20},${172 + gg * 18},${120 + gg * 20})` : `rgb(${128 + gg * 30},${146 + gg * 24},${98 + gg * 20})`, bot = dead ? 'rgb(120,104,70)' : 'rgb(70,86,52)';
    const gr = c.createLinearGradient(0, 128, 0, 128 - h); gr.addColorStop(0, bot); gr.addColorStop(0.5, top); gr.addColorStop(1, top);
    c.strokeStyle = gr; c.lineWidth = 1.1 + r() * 1.3; c.beginPath(); c.moveTo(x0, 128); c.quadraticCurveTo(x0 + lean * 0.25, 128 - h * 0.6, x0 + lean, 128 - h); c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const parts = []; for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(1.0, 0.95); g.translate(0, 0.45, 0); g.rotateY((k * Math.PI) / 3); parts.push(g); }
  const geo = mergeGeometries(parts, false), spots = [], rr = rnd32(84);
  for (let n = 0; n < 6000 && spots.length < 700; n++) {
    const x = (rr() - 0.5) * 160, z = -10 + rr() * 70, out = Math.hypot(Math.max(0, Math.abs(x) - 15), Math.max(0, Math.abs(z) - 10));
    if (out < 7 || mapShoreD(x, z) < 10) continue;
    const dune = Math.max(z - 21, -x - 58, 0), cl = mapVN(x * 0.18, z * 0.18 + 4);   // 一叢一叢：雜訊高的地方才長
    if (dune <= 0 || rr() > Math.min(1, dune / 3) * (cl > 0.5 ? 0.95 : 0.15)) continue;
    spots.push([x + (rr() - 0.5) * 0.6, z + (rr() - 0.5) * 0.6]);
  }
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), spots.length);
  spots.forEach(([x, z], i) => { const s = 0.6 + rr() * 0.8; m.setMatrixAt(i, mapM4(x, mapGroundY(x, z) - 0.06, z, rr() * 6.28, 0, 0, s)); });
  m.castShadow = true; m.receiveShadow = true; m.raycast = () => {}; m.computeBoundingSphere();
  return [m];
}
// 海上的帆船（慢慢晃）
// ---- 山壁＋海蝕拱門（12-11 使用者給照片：泰國那種石灰岩山壁、底下一片樹林；葡萄牙那種海上的拱門）：放在球場 +x 那一端的海上
// 頂點顏色：岩面橘灰、一條條往下流的深色水痕；朝上的平台、山頂、山腳長樹（綠）；水面那一圈濕的、顏色深
function mapRockPaint(geo, kind, jh = 7) {
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  geo.computeVertexNormals();
  const P = geo.attributes.position, N = geo.attributes.normal, n = P.count, C = new Float32Array(n * 3), c = new THREE.Color(), t = new THREE.Color();
  const rock = kind === 'arch' ? ['#D3AD72', '#B98B52', '#E2C38C'] : ['#B9B3A8', '#B9784A', '#E0DACE'];
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), up = N.getY(i), a = Math.atan2(z, x);
    const st = mapVN(x * 0.35 + z * 0.35, y * 0.04), band = 0.5 + 0.5 * Math.sin(y * 1.6 + mapVN(x * 0.1, z * 0.1) * 4);
    c.set(rock[0]).lerp(t.set(rock[1]), kind === 'arch' ? band * 0.6 : Math.max(0, st - 0.35) * 1.1).lerp(t.set(rock[2]), Math.max(0, mapVN(x * 0.6, y * 0.6 + z * 0.3) - 0.55) * 1.5);
    if (kind !== 'arch') { const w = mapVN(a * 14 + x * 0.05, y * 0.02); if (w > 0.6) c.lerp(t.set('#3E3831'), Math.min(0.75, (w - 0.6) * 4)); }   // 往下流的黑色水痕
    const jungle = kind === 'arch' ? (up > 0.55 && y > 4 ? 1 : 0) : Math.max(up > 0.78 ? 1 : 0, y < jh + jh * 0.7 * mapVN(x * 0.05, z * 0.05) ? 1 : 0);
    if (jungle) c.set(kind === 'arch' ? '#7D8A48' : '#3F7A2C').lerp(t.set(kind === 'arch' ? '#A09A5A' : '#5E9A34'), mapVN(x * 0.4, z * 0.4));
    if (y < 0.7) c.lerp(t.set('#4A4234'), 0.6);   // 水面那一圈：濕的、有青苔
    C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); return geo;
}
// 一根石灰岩柱：下面粗、往上縮、中間鼓一點、頂上圓圓的；表面用雜訊推出凹凸和直條紋
function mapKarstGeo(H, R, seed) {
  const NA = MAP_LITE ? 40 : 60, NY = MAP_LITE ? 44 : 64, pos = [], idx = [];   // 250 m 外：電腦 60×64、手機 40×44 格就夠（原本 96×120 是 4 倍面數，看不出差別）
  for (let j = 0; j <= NY; j++) {
    const t = j / NY, y = -4 + (H + 4) * t;
    const r = R * (1.05 - 0.16 * t + 0.1 * Math.sin(t * 3 + seed)) * (t > 0.93 ? Math.sqrt(Math.max(0, (1 - t) / 0.07)) : 1)   // 照片：幾乎垂直的峭壁、頂上圓圓一頂樹林
      * (1 + 0.05 * Math.pow(Math.max(0, Math.sin(y * 0.11 + seed * 2)), 14) + 0.06 * Math.max(0, Math.min(1, (t - 0.72) / 0.1)) * Math.max(0, Math.min(1, (0.92 - t) / 0.05)));   // 偶爾一圈岩台、上面一點點往外凸
    for (let i = 0; i < NA; i++) {
      const a = (i / NA) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      let n = 0.36 * mapVN(ca * 1.6 + sa * 0.7 + seed * 3, y * 0.018 + seed) + 0.12 * mapVN(ca * 5 + sa * 3 + seed, y * 0.07) + 0.04 * mapVN(a * 12, y * 0.4);   // 低頻、上下拉長：一面一面直立的大岩壁
      n -= 0.08 * Math.abs(Math.sin(a * 13 + 3 * mapVN(a * 2 + seed, y * 0.04)));   // 雨水沖出的直溝槽
      const rr = r * (0.8 + n) * (j === NY ? 0 : 1);
      pos.push(ca * rr * (1 + 0.25 * Math.sin(seed)), y, sa * rr);
    }
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a = j * NA + i, b = j * NA + (i + 1) % NA, c = a + NA, d = b + NA; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
// 海蝕拱門：一條 ∩ 形的粗管子壓扁成厚石板、表面推出凹凸、頂上削平長矮樹叢
function mapArchGeo() {
  const curve = new THREE.CatmullRomCurve3([[-10, -5, 0], [-10.5, 5, 0], [-8, 12, 0], [0, 14.5, 0], [8, 12, 0], [10.5, 5, 0], [10, -5, 0]].map((v) => new THREE.Vector3(...v)));
  const g = new THREE.TubeGeometry(curve, MAP_LITE ? 70 : 110, 4.2, MAP_LITE ? 16 : 24, false), P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); v.z *= 1.7;
    const k = 0.9 * mapVN(v.x * 0.25 + 3, v.y * 0.25 + v.z * 0.2) + 0.35 * mapVN(v.x * 0.9, v.y * 0.9 + v.z * 0.5);
    const strata = 1 + 0.05 * Math.sin(v.y * 2.3 + k * 2) + 0.04 * mapVN(v.x * 1.8, v.y * 3);   // 一層一層的岩層
    v.x *= (1 + 0.1 * (k - 0.5)) * strata; v.z *= (1 + 0.18 * (k - 0.5)) * strata; v.y += (k - 0.5) * 0.8;
    if (v.y > 16.6) v.y = 16.6 + (v.y - 16.6) * 0.08;   // 頂上平平的
    P.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
const MAP_KARST = [[-278, -42, 120, 34, 1.3], [-288, 2, 150, 40, 2.9], [-272, 42, 110, 32, 4.1], [-318, -62, 95, 30, 5.7], [-322, 32, 130, 38, 7.2], [-260, -78, 72, 22, 8.4], [-342, -12, 140, 45, 9.6]];   // 沙灘盡頭（-x）一整座石灰岩（mapBuildCliffs 轉到海那一側）大山（12-11 使用者照片：山壁要這麼大）：x、z、高、粗、亂數；離球場 250 m 以上（照片：遠遠的沙灘盡頭）
// 岩石材質：用世界座標的立體雜訊推出細碎凹凸（打光有一點一點的陰影）、顏色深淺不均，遠看才像真的石頭
function mapRockMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, envMapIntensity: 0.5 });
  m.customProgramCacheKey = () => MAP_LITE ? 'mapRockL' : 'mapRock1';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vRW;\nvarying vec3 vRN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRW = (modelMatrix * vec4(transformed, 1.0)).xyz; vRN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `varying vec3 vRW;
varying vec3 vRN;
float rkH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rkN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rkH(i), rkH(i + vec3(1, 0, 0)), f.x), mix(rkH(i + vec3(0, 1, 0)), rkH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(rkH(i + vec3(0, 0, 1)), rkH(i + vec3(1, 0, 1)), f.x), mix(rkH(i + vec3(0, 1, 1)), rkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float rkF(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * rkN(p); p = p * 2.07 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float green = clamp((vColor.g - vColor.r) * 6.0, 0.0, 1.0);
        float rf = rkF(vRW * vec3(0.3, 0.09, 0.3)), rd = ${MAP_LITE ? 'rf' : 'rkF(vRW * 1.4)'};
        diffuseColor.rgb *= mix(0.7 + 0.55 * rf + 0.25 * (rd - 0.5), 0.75 + 0.5 * rd, green); }`)
      .replace('#include <normal_fragment_maps>', MAP_LITE ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
      { const float e = 0.12; vec3 q = vRW * 0.8; float b0 = rkF(q);
        vec3 gr = vec3(rkF(q + vec3(e, 0.0, 0.0)) - b0, rkF(q + vec3(0.0, e, 0.0)) - b0, rkF(q + vec3(0.0, 0.0, e)) - b0) / e;
        vec3 wn = normalize(vRN); gr -= wn * dot(gr, wn);
        normal = normalize(normal - mat3(viewMatrix) * gr * 0.55); }`);
  };
  return m;
}
// 樹叢、矮灌木：一顆凹凸不平的團，底下暗一點
function mapBushGeo(det = 2) {
  const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position, C = new Float32Array(P.count * 3), N = new Float32Array(P.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); N.set([v.x, v.y * 0.8 + 0.25, v.z], i * 3); const k = 0.82 + 0.3 * mapVN(v.x * 2.5 + 3, v.y * 2.5 + v.z * 2.1); v.multiplyScalar(k); v.y = Math.max(v.y * 0.8, -0.35); P.setXYZ(i, v.x, v.y, v.z);
    const sh = 0.55 + 0.45 * Math.min(1, (v.y + 0.4) / 1.2); C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = sh;
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.normalizeNormals(); return g;   // 法線照圓球方向（面少也打光圓滑，不會一片一片）
}
// 從岩石塗成綠色的頂點挑位置種樹叢（樹就長在山腳、岩台、山頂這些綠的地方）
function mapBushesOn(geos, N, size, cols, seed, det = 2) {
  const r = rnd32(seed), spots = [];
  for (const g of geos) { const P = g.attributes.position, Nn = g.attributes.normal, C = g.attributes.color; for (let i = 0; i < P.count; i += 3) if (C.getY(i) - C.getX(i) > 0.12 && P.getY(i) > MAP_SEA_Y + 0.3) spots.push([P.getX(i) + Nn.getX(i) * 0.4, P.getY(i) + Nn.getY(i) * 0.3, P.getZ(i) + Nn.getZ(i) * 0.4]); }
  const n = Math.min(N, spots.length), bush = new THREE.InstancedMesh(mapBushGeo(det), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, envMapIntensity: 0.4 }), n), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [x, y, z] = spots[Math.floor(r() * spots.length)], sc = size[0] + r() * (size[1] - size[0]);
    bush.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(sc * (0.9 + r() * 0.4), sc * (0.7 + r() * 0.4), sc * (0.9 + r() * 0.4))));
    bush.setColorAt(i, col.set(cols[Math.floor(r() * cols.length)]).multiplyScalar(0.85 + r() * 0.3));
  }
  bush.raycast = () => {}; bush.computeBoundingSphere(); return bush;
}
function mapBuildCliffs() {
  const karst = [], archs = [];
  for (const [x, z, H, R, sd] of MAP_KARST) { const g = mapKarstGeo(H, R, sd); g.applyMatrix4(mapM4(x, MAP_SEA_Y, z, sd)); karst.push(mapRockPaint(g, 'karst', 16)); }   // 先放到位置再上色（樹林高度照世界座標的雜訊）
  // 12-22 使用者「洞穴要跟島連在一起 而且顏色要相近」「要讓我們可以從洞穴繼續看到海」：拱門放大、貼在最靠外那根岩柱的側邊（一隻腳插進岩壁），
  //   用同一套石灰岩顏色；開口對著球場、後面是空的海，從球場看過去洞裡是海
  const arch = mapRockPaint(mapArchGeo(), 'karst', 3); arch.applyMatrix4(mapM4(-231, MAP_SEA_Y, -123, Math.atan2(0.884, 0.468), 0, 0, 2.6)); archs.push(arch);
  { const g = mapRockPaint(mapKarstGeo(16, 10, 8.8), 'karst', 4); g.scale(1.5, 1, 1); g.applyMatrix4(mapM4(-246, MAP_SEA_Y, -92, 0.45)); archs.push(g); }   // 拱門和岩柱中間的矮岩台（接起來）
  // 12-22 使用者「沙灘不是有一個島加洞穴是背景嗎 把它移到不會影響某一方打球視線的角度」：以前在球場 -x 端線正後方（一邊的人看球時背景是整座山）
  //   → 整組（石灰岩山、拱門、岩台、上面的樹叢）繞球場中心轉 90 度，搬到海那一側（z 負）正對球網：兩邊打球都是側面才看得到
  for (const g of [...karst, ...archs]) g.rotateY(-Math.PI / 2);
  const m = new THREE.Mesh(mergeGeometries([...karst, ...archs], false), mapRockMat()); m.receiveShadow = true; m.raycast = () => {};
  return [m, mapBushesOn(karst, MAP_LITE ? 1300 : 2200, [2.6, 7.5], ['#2E6A26', '#3B7C2E', '#4B8E36', '#285A24', '#5A9A3A'], 91, 0), mapBushesOn(archs, MAP_LITE ? 150 : 300, [0.8, 2.2], ['#2E6A26', '#3B7C2E', '#4B8E36', '#285A24', '#5A9A3A'], 92, 0)]   // 每顆 20 面（遠看就是一團）;
}
// 長尾船：木頭細長船身、船頭翹高綁彩色布條、篷頂（每艘顏色不同）、尾巴一根長長的引擎桿
function mapLongtail(k) {
  const P = [], wood = ['#7A5536', '#6B4A30', '#8A6240', '#5E4430'][k % 4];
  const hull = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.75, 0.55, 4.6); P.push(mapCol(hull, wood, mapM4(0, 0.45, 0)));
  { const rim = new THREE.TorusGeometry(1, 0.05, 5, 32); rim.rotateX(Math.PI / 2); rim.scale(0.75, 1, 4.6); P.push(mapCol(rim, ['#2A7FD0', '#E04A3A', '#F2F2F2', '#2BA66B'][k % 4], mapM4(0, 0.46, 0))); }
  mapBox(P, 0.12, 1.6, 0.12, '#6E4A2E', 0, 1.0, 4.4, 0, -0.45);
  for (let i = 0; i < 4; i++) mapBox(P, 0.1, 0.9, 0.02, ['#E8342E', '#F5C518', '#1E88E5', '#3DBA4E'][(i + k) % 4], (i - 1.5) * 0.08, 1.25, 4.75, 0, -0.2);
  for (const [px, pz] of [[-0.45, -0.6], [0.45, -0.6], [-0.45, 1.6], [0.45, 1.6]]) mapCyl(P, 0.04, 0.04, 1.4, '#C8B08A', px, 0.45, pz, 5);
  mapBox(P, 1.3, 0.06, 2.6, ['#3B4E86', '#B8402E', '#2E7D6B', '#C99A2E'][k % 4], 0, 1.88, 0.5); mapBox(P, 0.05, 0.05, 3.6, '#6A6A6A', 0, 0.9, -5.6, 0, 0.12);
  const m = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })); m.raycast = () => {}; m.castShadow = true; return m;
}
function mapBuildBoats() {
  const out = []; MAPX.boats = [];
  for (const [x, z, s, c, ry] of [[-150, -170, 1, '#FFFFFF', 0.4], [70, -250, 1.2, '#F0532D', -0.3], [220, -140, 0.9, '#FFFFFF', 1.2], [-40, -400, 1.4, '#15B3A3', 0.1]]) {
    const P = [];
    const hull = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(1.1, 0.7, 3.4); P.push(mapCol(hull, '#F4F4F2', mapM4(0, 0.4, 0)));
    mapBox(P, 1.8, 0.12, 5, '#D9C9A8', 0, 0.42, 0); mapCyl(P, 0.06, 0.06, 8.5, '#C8CCD0', 0, 0.4, 0.4, 6);
    mapTri(P, [[0, 8.6, 0.45], [0, 1.2, 0.45], [0, 1.2, 3.1]], '#FFFFFF'); mapTri(P, [[0, 7.6, 0.35], [0, 1.3, 0.35], [0, 1.3, -2.7]], c);
    const m = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }));
    m.position.set(x, MAP_SEA_Y, z); m.rotation.y = ry; m.scale.setScalar(s); m.raycast = () => {}; m.castShadow = true;
    out.push(m); MAPX.boats.push({ m, ph: x * 0.1 });
  }
  for (const [x, z, ry, k] of [[14, -21.5, 1.2, 0], [-64, -18.8, 0.1, 1], [-70.5, -18.6, -0.12, 2], [-77, -18.9, 0.18, 3], [-83, -18.7, -0.05, 0], [-90, -19, 0.1, 1], [-96.5, -18.8, -0.15, 2], [-103, -19.1, 0.06, 3]]) {   // 長尾船（照片那種）：水邊停一排，船頭朝岸
    const m = mapLongtail(k); m.position.set(x, MAP_SEA_Y, z); m.rotation.y = ry; out.push(m); MAPX.boats.push({ m, ph: x * 0.7 });
  }
  for (const [x, z, s, c, c2, ry] of [[-70, -62, 1, '#BFE6F2', '#BFE6F2', 0.5], [-38, -95, 0.9, '#2A6AE0', '#2A6AE0', -0.2], [-12, -58, 1.1, '#F6F3EA', '#BFE6F2', 0.25], [22, -80, 1, '#1D5FD6', '#FFFFFF', -0.5], [48, -120, 0.9, '#F5F1E6', '#F5F1E6', 0.1], [-110, -110, 0.9, '#2A6AE0', '#2A6AE0', 0.8]]) {
    const P = [];   // 細長船身＋兩邊竹竿浮桿，一面大三角帆（帆頂斜斜往後）
    const hull = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.45, 0.45, 3.6); P.push(mapCol(hull, '#F2F0EA', mapM4(0, 0.35, 0)));
    for (const sx of [-1, 1]) { const g = new THREE.CylinderGeometry(0.07, 0.07, 6.5, 6); g.rotateX(Math.PI / 2); P.push(mapCol(g, '#C9B48A', mapM4(sx * 2.6, 0.2, 0))); }
    for (const z of [-1.4, 1.4]) mapBox(P, 5.4, 0.08, 0.1, '#B39B70', 0, 0.55, z);
    mapCyl(P, 0.05, 0.05, 6.4, '#5B4A36', 0, 0.4, 0.3, 6);
    mapTri(P, [[0, 7.4, -2.6], [0, 0.9, 0.3], [0, 1.0, 3.4]], c); mapTri(P, [[0, 7.4, -2.6], [0, 1.0, 3.4], [0, 0.9, 0.3]], c2);
    const m = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }));
    m.position.set(x, MAP_SEA_Y, z); m.rotation.y = ry; m.scale.setScalar(s); m.raycast = () => {};
    out.push(m); MAPX.boats.push({ m, ph: x * 0.13 + z });
  }
  return out;
}
// 海鷗：在海邊上空繞圈、偶爾拍翅
// 12-17 使用者「讓手機不燙、fps 穩定 50～60」：以前 7 隻海鷗每隻 4 個零件（身體、兩片翅膀、頭）＝每格 28 次畫圖指令（跟 2 個人物差不多）
//   → 同一種零件放一起（InstancedMesh）＝4 次；位置、拍翅照舊每格算（mapSceneTick），樣子、動作完全一樣
//   右翅以前用 scale.x = −1 鏡像：改成先把翅膀幾何鏡像好（三角形反向、法線重算），跟以前正反面、打光一樣
function mapBuildBirds() {
  const mat = new THREE.MeshStandardMaterial({ color: '#F4F4F2', roughness: 0.8, side: THREE.DoubleSide }), wing = new THREE.BufferGeometry(), r = rnd32(97);
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.55, 0.0, -0.05, 0.55, 0, -0.05, 0.95, -0.05, -0.18, 0, 0, -0.12], 3)); wing.computeVertexNormals();
  const p = wing.attributes.position.array, q = [];
  for (let t = 0; t < p.length; t += 9) q.push(-p[t + 6], p[t + 7], p[t + 8], -p[t + 3], p[t + 4], p[t + 5], -p[t], p[t + 1], p[t + 2]);   // 鏡像＋每個三角形反向
  const wingR = new THREE.BufferGeometry(); wingR.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); wingR.computeVertexNormals();
  const tip = new THREE.MeshStandardMaterial({ color: '#3A3A3A', side: THREE.DoubleSide }), N = 7;
  const mk = (geo, m) => { const o = new THREE.InstancedMesh(geo, m, N); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.raycast = () => {}; return o; };
  const body = mk(new THREE.SphereGeometry(1, 8, 6).scale(0.09, 0.08, 0.3), mat), L = mk(wing, mat), R = mk(wingR, mat), head = mk(new THREE.SphereGeometry(0.06, 6, 5).translate(0, 0.03, -0.3), tip);
  MAPX.birds = []; MAPX.birdIM = { body, L, R, head };
  for (let i = 0; i < N; i++) MAPX.birds.push({ cx: -10 + (r() - 0.5) * 50, cz: MAP_SHORE0 - 6 - r() * 25, rad: 12 + r() * 22, h: 9 + r() * 14, sp: (0.08 + r() * 0.08) * (r() < 0.5 ? 1 : -1), a: r() * 6.28, fl: r() * 6.28 });
  mapSceneTick(0, 0);   // 第一格就在對的位置（不會先在原點出現一下）
  return [body, L, R, head];
}
const BIRD_G = new THREE.Object3D(), BIRD_W = new THREE.Object3D(), BIRD_M = new THREE.Matrix4();
function mapSceneTick(dt, t) {
  const IM = MAPX.birdIM;
  if (IM) MAPX.birds.forEach((b, i) => {
    b.a += b.sp * dt; const x = b.cx + Math.cos(b.a) * b.rad, z = b.cz + Math.sin(b.a) * b.rad, G = BIRD_G;
    G.position.set(x, b.h + Math.sin(t * 0.3 + b.fl) * 1.2, z);
    G.rotation.set(0, Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * Math.sign(b.sp)) + Math.PI, -0.25 * Math.sign(b.sp)); G.scale.setScalar(1.3); G.updateMatrix();
    const flap = Math.sin(t * 0.7 + b.fl) > 0.3 ? Math.sin(t * 9 + b.fl) * 0.55 : 0.12;   // 一陣拍翅、一陣滑翔
    IM.body.setMatrixAt(i, G.matrix); IM.head.setMatrixAt(i, G.matrix);
    BIRD_W.rotation.set(0, 0, flap); BIRD_W.updateMatrix(); IM.L.setMatrixAt(i, BIRD_M.multiplyMatrices(G.matrix, BIRD_W.matrix));
    BIRD_W.rotation.set(0, 0, -flap); BIRD_W.updateMatrix(); IM.R.setMatrixAt(i, BIRD_M.multiplyMatrices(G.matrix, BIRD_W.matrix));
  });
  if (IM) for (const k in IM) IM[k].instanceMatrix.needsUpdate = true;
  for (const b of MAPX.boats || []) { b.m.position.y = MAP_SEA_Y + 0.12 * Math.sin(t * 0.8 + b.ph); b.m.rotation.z = 0.05 * Math.sin(t * 0.6 + b.ph); b.m.rotation.x = 0.03 * Math.sin(t * 0.7 + b.ph * 2); }
}
function mapBuildBeach() {
  const g = new THREE.Group(); g.userData.mapScene = true; MAPX.softKind = 'beach';
  hfInit();
  const { L, W } = state.building, sand = mapSandTex();
  g.add(...mapBuildGround(sand), ...mapBuildSea(), ...mapBuildPalms(), ...mapBuildProps(L / 2, W / 2));
  MAPX.sand = sand;
  return g;
}
// 燈光、天空、霧：記下室內的設定，換成戶外
function mapLight(on) {
  if (on) {
    if (!MAPX.save) MAPX.save = { bg: scene.background, env: scene.environment, fog: scene.fog, hemi: [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity], sun: [sun.color.getHex(), sun.intensity, sun.position.clone()], fill: fill.intensity };
    if (MAPX.kind === 'arena') { arenaLight(); return; }
    if (MAPX.kind === 'snow') { snowLight(); return; }
    const sky = MAPX.sky || (MAPX.sky = mapSkyTex());
    scene.background = sky;
    if (!MAPX.env) { const pm = new THREE.PMREMGenerator(renderer); MAPX.env = pm.fromEquirectangular(sky).texture; pm.dispose(); }
    scene.environment = MAPX.env;
    scene.fog = new THREE.Fog('#E6E1D8', 240, 750);   // 遠處一點暖暖的霧氣
    hemi.color.set('#CADDF2'); hemi.groundColor.set('#F0D4AC'); hemi.intensity = 1.0;
    BALL_OPEN.on = BALL_OPEN.sand = true;
    sun.color.set('#FFD9AE'); sun.intensity = 3.0;   // 下午偏晚：白光帶一點點暖（夕陽那版太黃） sun.position.copy(MAP_SUN).multiplyScalar(70);
    fill.intensity = 0.3; ground.visible = false;
  } else if (MAPX.save) {
    const s = MAPX.save; scene.background = s.bg; scene.environment = s.env; scene.fog = s.fog;
    hemi.color.setHex(s.hemi[0]); hemi.groundColor.setHex(s.hemi[1]); hemi.intensity = s.hemi[2];
    sun.color.setHex(s.sun[0]); sun.intensity = s.sun[1]; sun.position.copy(s.sun[2]); fill.intensity = s.fill; ground.visible = true; MAPX.save = null; BALL_OPEN.on = BALL_OPEN.sand = false;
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
  g.userData.hfLines = [-3, 3].map((lx) => [...W(lx, -hz - 0.3), ...W(lx, hz + 0.3), 0.07, 0.06]);   // 三米線：挖出來的溝（約 6 cm 深；12-11 使用者：深一點、橫的那條再明顯一點）→ mapAfterBuild 統一挖
  return g;
}
// 館每次重建（buildBuilding／renderItems）完都再套一次：藏牆和室內擺設、室內球場地板藏起來、換成織帶場線
function mapAfterBuild() {
  const kind = MAPX.kind ?? (MAPX.kind = mapWanted() || '');
  if (!CART_ON) for (const it of state.items) if (it.type === 'ballcart') { const g = itemObjs.get(it.id); if (g) g.visible = false; }
  if (!kind) return;
  if (typeof BATCH !== 'undefined' && BATCH.on) batchOff();   // 下一格會照新的顯示狀態重新合併
  if (kind === 'arena') { arenaAfterBuild(); return; }
  if (!MAPX.g) { MAPX.g = kind === 'snow' ? snowBuild() : mapBuildBeach(); scene.add(MAPX.g); mapLight(true); }
  buildingGroup.visible = false; zonesGroup.visible = false;
  const keep = new Set(); let changed = false;
  for (const it of state.items) {
    const g = itemObjs.get(it.id); if (!g) continue;
    if (MAP_HIDE.has(it.type)) { g.visible = false; continue; }
    if (CAT[it.type]?.court !== 'vb') continue;
    g.traverse((o) => { if (o.userData.ink || o.userData.courtFloor) o.visible = false; });   // 室內球場的地板和外圍描邊線
    g.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (o.userData.antenna) { o.castShadow = false; return; } o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, sx = (b.max.x - b.min.x) * o.scale.x, sy = (b.max.y - b.min.y) * o.scale.y, sz = (b.max.z - b.min.z) * o.scale.z; if (Math.max(sx, sz) < 0.06 && sy > 0.8) o.castShadow = false; });   // 標誌桿這種細長的不投影：沙灘太陽低，影子是一條長直線劃過球場
    const key = `${it.id}|${it.x}|${it.z}|${it.rot}`; keep.add(key);
    if (!MAPX.marks.has(key)) { const m = mapCourtMarks(it); MAPX.g.add(m); MAPX.marks.set(key, m); changed = true; }
  }
  for (const [k, m] of MAPX.marks) if (!keep.has(k)) { MAPX.g.remove(m); m.traverse((o) => o.geometry?.dispose()); MAPX.marks.delete(k); changed = true; }
  if (changed) hfMarksRebuild([...MAPX.marks.values()].flatMap((m) => m.userData.hfLines || []));
}
function mapStep(dt) {
  if (mapSoft()) { mapBallSandTick(); mapMoundTick(dt); }
  if (!MAPX.g) return;
  if (MAPX.kind === 'arena') { arenaTick(dt); return; }
  if (MAPX.kind === 'snow') { MAPX.t += dt; snowTick(dt, MAPX.t); const now = performance.now(); mapSandTick(now); mapSandParts(dt); return; }
  MAPX.t += dt;
  if (MAPX.seaU) { MAPX.seaU.uT.value = MAPX.t; MAPX.seaU.uSunV.value.copy(MAP_SUN_SKY).transformDirection(camera.matrixWorldInverse); }
  mapSceneTick(dt, MAPX.t);
  if (MAPX.kind === 'beach') { const now = performance.now(); mapSandTick(now); mapSandParts(dt); mapAmbTick(now); }
}
// ---------------------------------------------------------------- 沙灘才有的效果（2026-12-11 使用者選：球落地噴沙、撲救噴沙、沙地腳印、沙地腳步聲；玩法不變）
//   全部只在自己電腦畫／放（不多傳任何連線訊息），看得到的人（自己、電腦、連線的人）都會有
//   痕跡（腳印、球砸的凹洞、撲救的拖痕）壓在上面的沙地高度圖 HF 上：真的凹下去、旁邊擠起來，光影自己出來
const SAND = { steps: new Map(), dives: new Map(), parts: [], sndT: 0, w: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), amb: null, gullT: 0, dot: null };
const MAP_SAND_SND = new Set(['floor', 'land', 'squeak', 'step', 'slide']);
// 噴起來的沙粒：每顆有自己的速度，掉回地面就停住、整團 1 秒內淡掉
function mapSandBurst(x, y, z, n, spd, up, dx = 0, dz = 0, push = 0, size = 0.07, dark = 0) {
  if (!SAND.dot) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'), gr = g.createRadialGradient(8, 8, 1, 8, 8, 8); gr.addColorStop(0, '#fff'); gr.addColorStop(0.7, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); SAND.dot = new THREE.CanvasTexture(c); }
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), V = new Float32Array(n * 3), cols = (MAPX.kind === 'snow' ? [[0.97, 0.98, 1], [0.86, 0.9, 0.97], [1, 1, 1]] : [[0.82, 0.7, 0.5], [0.72, 0.6, 0.42], [0.9, 0.8, 0.62]]).map((c) => dark ? [c[0] * 0.5, c[1] * 0.4, c[2] * 0.29] : c);   /* dark＝翻上來的濕沙，跟地面分得開 */
  for (let i = 0; i < n; i++) {
    const a = fxRandom() * Math.PI * 2, s = spd * (0.3 + fxRandom() * 0.8), k = cols[i % 3], pu = push * (0.4 + fxRandom() * 0.9);
    P[i * 3] = x + (fxRandom() - 0.5) * 0.1; P[i * 3 + 1] = y; P[i * 3 + 2] = z + (fxRandom() - 0.5) * 0.1;
    V[i * 3] = Math.cos(a) * s + dx * pu; V[i * 3 + 1] = up * (0.4 + fxRandom() * 0.9); V[i * 3 + 2] = Math.sin(a) * s + dz * pu;
    C.set(k, i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ size, map: SAND.dot, vertexColors: true, transparent: true, depthWrite: false })); m.frustumCulled = false; m.raycast = () => {};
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
//   12-14 使用者「把球釘進沙灘中」：n＝釘多深（0～1），重扣再往前上方掀起一片沙
function mapNail(b) { return b.fallV ? clamp((sandDepth(b.fallV, b.fallD ? Math.hypot(b.fallD[0], b.fallD[1]) : 0) - 0.035) / 0.055, 0, 1) : 0; }
function mapSandHit(p, k, n = 0, d = null) {
  if (n > 0.1) {
    const s = d ? Math.hypot(d[0], d[1]) : 0, ux = s > 1 ? d[0] / s : 0, uz = s > 1 ? d[1] / s : 0, q = MAP_LITE ? 0.35 : 1;
    mapSandBurst(p.x + ux * 0.08, 0.04, p.z + uz * 0.08, Math.round(150 * n * q), 0.5 + 0.5 * n, 2.6 + 2.4 * n, ux, uz, 1.2 + 2.2 * n, 0.07);   // 往球飛的方向掀起來
    mapSandBurst(p.x, 0.04, p.z, Math.round(70 * n * q), 0.35, 3 + 2 * n, 0, 0, 0, 0.055);   // 正中間往上噴的一柱
  }
  mapSandBurst(p.x, 0.03, p.z, Math.round((70 + 130 * k) * (MAP_LITE ? 0.35 : 1)), 0.9 + 2.2 * k, 1.8 + 3.4 * k, 0, 0, 0, 0.095);   // 12-11 使用者：沙子濺起來太少
  if (MAP_LITE || MAPX.kind === 'snow') return;   // 手機：只噴一圈、不噴細沙、球不沾沙；雪不沾在球上
  mapSandBurst(p.x, 0.05, p.z, 30 + Math.round(40 * k), 0.4 + 0.9 * k, 0.8 + 1.4 * k, 0, 0, 0, 0.035);   // 細沙
  mapBallSandy(0.25 + 0.3 * k);
}
// 球沾沙（12-11 使用者：球打一打也會沾到一點沙子）：每次落地沾多一點，球上一層沙點；被碰一下抖掉一些
function mapBallSandy(add) { MAPX.ballSand = Math.min(0.85, (MAPX.ballSand || 0) + add); }
// 球陷進沙裡（engine/ball.js sandSink）：周圍的沙被擠得隆起來圍成一圈，球坐在中間的坑裡（12-13 使用者：只有球陷下去很怪，周圍要跟著起來）
//   砸下去那一刻往上、往外拱起來再落回一點；越重越高，斜著打進來的前面堆得高；死球後球一被拿走，沙堆 1 秒內塌平、不留坑（12-13 使用者：死球後他就會變平）
function mapMound(b) {
  if (!MAPX.g || !MAPX.sandMat) return;
  const M = SAND.mounds || (SAND.mounds = []), NA = MAP_LITE ? 32 : 56, NR = MAP_LITE ? 9 : 16, S = MAPX.sandMat, old = M.find((q) => q.b === b); if (old) old.b = null;
  while (M.length >= (MAP_LITE ? 3 : 7)) mapMoundDrop(M.shift());
  const p = b.m.position, v = b.fallD || [0, 0], sp = Math.hypot(v[0], v[1]), dir = Math.atan2(v[1], v[0]), nail = mapNail(b), lean = Math.min(0.5 + 0.15 * nail, sp / 18);
  const k = clamp(((b.fallV || 0) - 2) / 10, 0, 1), K = BALL_VIS / 1.125, H = 0.05 + 0.01 * k + 0.03 * nail, R0 = (0.085 + 0.01 * nail) * K, RC = (0.185 + 0.015 * k - 0.025 * nail) * K, R1 = RC + 0.2 + 0.05 * k + 0.16 * nail,   /* 釘得越深：沙越貼著球、拱得越高、往外翻得越遠 */
     sd = fxRandom() * 90;
  const gy = mapGroundY(p.x, p.z); b.m.userData.sandY = gy;   // 沙堆照沙面的起伏貼著，球也跟著抬到同一個高度（06-interact.js ballLiftBefore）
  const n = (NA + 1) * (NR + 1), P = new Float32Array(n * 3), C = new Float32Array(n * 4), U = new Float32Array(n * 2), ix = [], col = [0, 0, 0];
  for (let j = 0, i = 0; j <= NR; j++) for (let a = 0; a <= NA; a++, i++) {
    const t = a / NA * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), u = j / NR, wob = 0.85 + 0.3 * mapVN(ct * 1.7 + sd, st * 1.7 + 9), rc = RC * (0.93 + 0.14 * mapVN(ct * 2.6 + sd, st * 2.6)), r1 = RC + (R1 - RC) * wob * (1 + 0.5 * nail * (mapVN(ct * 5 + sd, st * 5) - 0.5)) * (1 + lean * 0.5 * Math.cos(t - dir));
    const r = j === 0 ? 0 : u < 0.4 ? R0 + (rc - R0) * (u / 0.4) : rc + (r1 - rc) * ((u - 0.4) / 0.6), x = ct * r, z = st * r;
    const q = r < rc ? Math.max(0, (r - R0) / (rc - R0)) : 1 - (r - rc) / (r1 - rc), prof = r < rc ? q * q * (3 - 2 * q) : Math.pow(q, 1.9);   // 裡面陡、外面緩緩斜下去
    const lump = 0.62 + 0.5 * mapVN(ct * 3.2 + sd, st * 3.2 + 4) + 0.42 * (mapVN((p.x + x) * 26, (p.z + z) * 26) - 0.35) * prof;
    P.set([x, H * prof * lump * (1 + lean * Math.cos(t - dir)) + mapGroundY(p.x + x, p.z + z) - gy + 0.005, z], i * 3); U.set([(p.x + x) / 2.5, -(p.z + z) / 2.5], i * 2); mapSandColor(p.x + x, p.z + z, col, 0);
    const sh = (r < rc ? 0.8 - 0.07 * q - 0.2 * Math.sin(Math.PI * q) : 1 - 0.27 * Math.sqrt(q)) * (0.94 + 0.12 * mapVN((p.x + x) * 18, (p.z + z) * 18 + 7)); C.set([col[0] * sh, col[1] * sh, col[2] * sh, u > 0.72 ? Math.max(0, (1 - u) / 0.28) : 1], i * 4);   // 坑裡暗、翻出來的沙比較濕顏色深一點；最外圈淡掉接到原本的沙面
    if (j < NR && a < NA) { const c = i + NA + 1; ix.push(i, i + 1, c, i + 1, c + 1, c); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(ix); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normalMap, normalScale: new THREE.Vector2(0.75, 0.75), vertexColors: true, transparent: true, roughness: 0.96, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }));   /* 不能用 FLOOR_PO：拉太近，球後面那圈沙會蓋到球上 */
  m.castShadow = !MAP_LITE; m.receiveShadow = true; m.raycast = () => {}; m.renderOrder = 1; m.position.set(p.x, gy, p.z); m.scale.set(0.6, 0.02, 0.6); MAPX.g.add(m); M.push({ m, b, gy, t: 0, gone: 0 });
}
function mapMoundDrop(q) { MAPX.g?.remove(q.m); q.m.geometry.dispose(); q.m.material.dispose(); }
function mapMoundTick(dt) {
  const M = SAND.mounds; if (!M) return;
  for (let i = M.length - 1; i >= 0; i--) {
    const q = M[i], b = q.b; q.t += dt;
    if (b) { const p = b.m.position; if (balls.includes(b) && p.y < BALL_R - 0.008) { if (q.t < 0.6) q.m.position.set(p.x, q.gy, p.z); } else if (q.t > 0.1) { b.m.userData.sandY = 0; q.b = null; } }
    if (!q.b) q.gone += dt;
    if (q.gone > 1) { mapMoundDrop(q); M.splice(i, 1); continue; }
    const e = Math.min(1, q.t / 0.09), w = q.t < 0.09 ? 1.3 * e * (2 - e) : 1 + 0.3 * Math.exp(-(q.t - 0.09) / 0.07), f = 1 - q.gone, flat = f * f * (3 - 2 * f);   // 拱起來→落回；球拿走後塌平
    q.m.material.opacity = flat * flat; if (!q.b) q.m.castShadow = false; q.m.scale.set(0.6 + 0.4 * Math.min(1, q.t / 0.12), w * flat, 0.6 + 0.4 * Math.min(1, q.t / 0.12));
  }
}
// 12-13 開局卡頓：噴沙、沙堆、球上的沙，以前都是第一次碰地／碰球才準備畫法（手機頓 0.3 秒）→ 各做一個給 vbWarmFx 先編譯、先畫過（真的做一次再從清單拿出來，跟比賽用的一模一樣）
function mapWarmList() {
  if (!mapSoft() || !MAPX.g || !MAPX.sandMat) return [];
  const out = [];
  mapSandBurst(0, 0, 0, 2, 0, 0); out.push(SAND.parts.pop().m);
  mapMound({ m: { position: new THREE.Vector3(), userData: {} }, v: new THREE.Vector3(), fallV: 0 }); out.push(SAND.mounds.pop().m);
  mapBallSandTick(); if (SAND.ballMat) out.push(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), SAND.ballMat));
  for (const m of out) m.removeFromParent();
  return out;
}
function mapBallSandTick() {
  if (MAP_LITE || MAPX.kind === 'snow') return;
  if (!SAND.ballMat) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = rnd32(77);
    for (let i = 0; i < 2200; i++) { const y = 128 * (0.5 + Math.asin(r() * 2 - 1) / Math.PI); g.fillStyle = ['#CDB48C', '#B89C72', '#E2D2B2'][i % 3]; g.globalAlpha = 0.7 + r() * 0.3; g.beginPath(); g.arc(r() * 256, y, 0.7 + r() * 1.6, 0, Math.PI * 2); g.fill(); }
    for (let i = 0; i < 30; i++) { const x = r() * 256, y = 20 + r() * 88; g.globalAlpha = 0.35; g.fillStyle = '#D4BE98'; for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * 18, y + (r() - 0.5) * 10, 0.6 + r(), 0, Math.PI * 2); g.fill(); } }   // 一團一團
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    SAND.ballMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1, opacity: 0 }); SAND.ballGeo = null;
  }
  SAND.ballMat.opacity = MAPX.ballSand || 0;
  for (const b of balls) if (!b.m.userData.sandM) {
    if (!SAND.ballGeo) { b.m.geometry.computeBoundingSphere(); SAND.ballGeo = new THREE.SphereGeometry(b.m.geometry.boundingSphere.radius * 1.012, 32, 20); }   // 照球模型的大小（比 BALL_R 大一點，太小會整層包在球裡看不到）
    const m = new THREE.Mesh(SAND.ballGeo, SAND.ballMat); m.raycast = () => {}; b.m.add(m); b.m.userData.sandM = m; }
}
// 碰到球（舉球、扣球、接球…）：沙從球上抖下來（第一人稱貼著球看得到），球上的沙少一點
function mapBallTouch(b, kind) {
  if (MAP_LITE || MAPX.kind === 'snow') return;
  const s = MAPX.ballSand || 0, p = b.m.position, n = Math.round(10 + 50 * s) + (kind === 'spike' ? 12 : 0);
  mapSandBurst(p.x, p.y - 0.05, p.z, n, 0.35, 0.5, 0, 0, 0, 0.025);
  MAPX.ballSand = s * 0.82;
}
// 撲救：身體貼到沙上那一刻，往撲出去的方向噴一大片沙＋身體底下壓出一道拖痕
function mapSandDive(x, z, dx, dz) {
  const L = Math.hypot(dx, dz); if (L < 1e-3) { dx = 0; dz = -1; } else { dx /= L; dz /= L; }   /* 方向一定要有：0 的話 hfDrag 會把整塊 2.4 m 正方形壓下去（12-14 使用者：地圖上怎麼會有一個正方形） */
  hfDrag(x, z, dx, dz);
  // 12-14 使用者「撲下去沙子沒有噴起來」：以前全噴在胸口正前面，從背後看被身體擋住 → 胸口往前掀一大片，再從身體兩邊往外、往上翻
  const q = MAP_LITE ? 0.35 : 1;
  mapSandBurst(x + dx * 0.55, 0.05, z + dz * 0.55, Math.round(190 * q), 1.2, 3.4, dx, dz, 3.2, 0.1, 1);
  for (const s of [-1, 1]) for (const f of [0.45, 0]) mapSandBurst(x + dx * f - dz * s * 0.2, 0.05, z + dz * f + dx * s * 0.2, Math.round((f ? 110 : 70) * q), 0.7, f ? 3.1 : 2.3, (-dz * s + dx * 0.5) * 0.9, (dx * s + dz * 0.5) * 0.9, 2.6, 0.085, 1);
  if (!MAP_LITE) mapSandBurst(x + dx * 0.4, 0.05, z + dz * 0.4, 90, 1, 2, dx, dz, 2, 0.035);
  if (typeof mfxAdd === 'function') for (let i = 0, n = MAP_LITE ? 7 : 14; i < n; i++) {   // 一團揚起來的細沙，顏色比地面亮
    const a = (i + fxRandom()) / n * Math.PI * 2, c = Math.cos(a), w = Math.sin(a), u = 1.1 + 1.3 * fxRandom(); mfxAdd(0, x + dx * 0.4 + c * 0.3, 0.12 + 0.1 * fxRandom(), z + dz * 0.4 + w * 0.3, { vx: c * u + dx * 1.2, vy: 0.9 + 0.9 * fxRandom(), vz: w * u + dz * 1.2, s0: 0.16, s1: 0.42 + 0.25 * fxRandom(), life: 0.55 + 0.25 * fxRandom(), col: '#EFCB92', al: 0.5, drag: 2.5 });
  }
}
function mapSandStep(x, z, yaw, foot, exact) {
  const ox = exact ? 0 : Math.cos(yaw) * 0.12 * foot, oz = exact ? 0 : -Math.sin(yaw) * 0.12 * foot;
  const sn = MAPX.kind === 'snow'; hfFoot(x + ox, z + oz, yaw, foot > 0 ? -1 : 1, sn ? 0.055 + fxRandom() * 0.015 : 0.025 + fxRandom() * 0.012, false);   // 12-21 使用者「雪地要厚 踩進去會有陷下去的感覺」：腳印 5.5～7 cm 深
  const now = performance.now(), p = SAND.a.set(x + ox, 0.05, z + oz);
  if (!MAP_LITE && SAND.parts.length < 40 && p.distanceTo(camera.position) < 9) mapSandBurst(p.x, 0.03, p.z, 7, 0.35, 0.9, 0, 0, 0, 0.045);   // 跑步踢起一點沙
  if (now - SAND.sndT > 45 && p.distanceTo(camera.position) < 14) { SAND.sndT = now; sfx('step', 0.6 + fxRandom() * 0.4, p.clone()); }   // 太遠、同時太多步就不放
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
// 身上沾的沙（12-14 使用者：同一球內越打越多）：撲到沙上一次沾一大片，跑跳慢慢沾一點；下一球發球前 1.5 秒內拍掉。key＝'me' 或人物
const BODY_SAND = new Map();
function mapBodySand(key, av, now) {
  if (MAP_LITE || MAPX.kind === 'snow') return 0;
  let q = BODY_SAND.get(key); if (!q) BODY_SAND.set(key, (q = { v: 0, done: false, t: now }));
  const dt = Math.min(0.1, (now - q.t) / 1000), dv = SAND.dives.get(key === 'me' && av ? av : key); q.t = now;
  if (dv && dv.done && !q.done && now - (q.at || 0) > 1200) { q.v = Math.min(0.62, q.v + 0.2); q.at = now; } q.done = !!(dv && dv.done);
  if (VM.on && VM.phase === 'rally') q.v = Math.min(0.62, q.v + dt * 0.012); else if (VM.on && VM.phase === 'serve' && !q.done) q.v = Math.max(0, q.v - dt * 0.7);
  if (av && av.real && av.real.sandy) av.real.sandy.value = q.v; return q.v;
}
function mapSandTick(now) {
  let me = walk.on && walk.x != null, mine = null; const W = SAND.w;
  for (const av of LIVE_AVS) {
    if (now - av._drv > (av === TP.av ? 1000 : 200) || !av.g || !av.g.parent || !av.g.visible) continue;
    av.g.getWorldPosition(W);
    const isMe = me && (av === TP.av || Math.hypot(W.x - walk.x, W.z - walk.z) < 0.3); if (isMe) { me = false; mine = av; }
    if (!funFootTrack(av, now, mapSandStep, SAND.steps)) funStepTrack(av, W.x, W.z, W.y < 0.12 && !av.fall, now, mapSandStep, SAND.steps);
    mapDiveTrack(av, av, isMe ? (walk.dive ? walk.dive.t > 0.2 : walk.down > 0) : !!av.fall, now);   /* 12-14 使用者：撲下去沙子沒有噴起來 → 撲出去只算 0.45 秒，身體貼到沙上時已經算「倒地」（walk.down），以前那時就不看了 */
    if (!isMe) mapBodySand(av, av, now);
  }
  if (me && !tpActive()) {   // 第一人稱看不到自己的身體：照走的位置印、撲出去 0.3 秒噴沙
    funStepTrack('me', walk.x, walk.z, !walk.air && !walk.dive, now, mapSandStep, SAND.steps);
    const d = walk.dive; if (mapDiveTrack('me', null, d ? d.t > 0.3 : walk.down > 0, now) === 'nobones') { SAND.dives.get('me').done = true; const a = (walk.bodyYaw ?? walk.yaw) + (walk.diveDir || 0), v = d && Math.hypot(d.vx, d.vz) > 0.1 ? d : { vx: -Math.sin(a) * 2, vz: -Math.cos(a) * 2 };   /* 已經倒地才補：照撲出去的方向 */ mapSandDive(walk.x + v.vx * 0.12, walk.z + v.vz * 0.12, v.vx, v.vz); }
  }
  if (walk.on) { const v = mapBodySand('me', mine, now); if (FP_REAL.R && FP_REAL.R.sandy) FP_REAL.R.sandy.value = v; }
  for (const [k, q] of BODY_SAND) if (now - q.t > 4000) BODY_SAND.delete(k);
  for (const [k, t] of SAND.steps) if (now - t.seen > 2000) SAND.steps.delete(k);
  for (const [k, t] of SAND.dives) if (now - t.seen > 2000) SAND.dives.delete(k);
  hfFlush();
}
// 沙地的聲音：球砸沙、落地、球鞋在沙上（取代木地板的吱吱聲）、腳步、撲救滑沙。回傳 true＝已經放了、不用放木地板的聲音
function mapSandSfx(ac, kind, q, vol, pan) {
  if (!mapSoft() || !MAP_SAND_SND.has(kind)) return false;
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
  if (MAPX.kind === 'snow') {   // 雪：鬆鬆脆脆的「嚓」，球落地悶悶的「噗」，沒有球鞋摩擦聲
    if (kind === 'floor') { noise(0.18, 'lowpass', 700, 0.7, 1.3 * p); noise(0.16, 'bandpass', 3200, 0.9, 0.35 * p, t + 0.01, 1500); thump(75, 0.09, 0.8 * p); }
    else if (kind === 'land') { noise(0.16, 'bandpass', 2600, 1.2, 0.7, t, 1300); noise(0.12, 'lowpass', 600, 0.7, 0.5); }
    else if (kind === 'step') { const f = 2200 * (0.85 + fxRandom() * 0.3); noise(0.06, 'bandpass', f, 1.6, 0.45 * p, t, f * 0.6); noise(0.07, 'bandpass', f * 0.7, 1.4, 0.35 * p, t + 0.035, f * 0.45); noise(0.07, 'lowpass', 380, 0.7, 0.4 * p); }
    else if (kind === 'slide') { noise(0.55, 'bandpass', 2400, 0.9, 0.22, t, 700); noise(0.2, 'lowpass', 450, 0.7, 0.35); thump(60, 0.08, 0.25); }
    return true;
  }
  if (kind === 'floor') { noise(0.2, 'lowpass', 1000, 0.7, 1.4 * p); noise(0.3, 'bandpass', 2600, 0.8, 0.4 * p, t + 0.01, 1100); thump(85, 0.1, 1.0 * p); }   // 悶悶的「噗」＋沙灑開的沙沙
  else if (kind === 'land') { noise(0.22, 'bandpass', 1900, 0.8, 0.8, t, 800); noise(0.14, 'lowpass', 800, 0.7, 0.5); }   // 12-14 使用者：只要沙子的聲音、大一點，不要後面那聲悶悶的
  else if (kind === 'squeak') noise(0.1, 'bandpass', 1700 + fxRandom() * 600, 1.1, 0.1 * p, t, 900);
  else if (kind === 'step') { noise(0.13, 'bandpass', 1200 * (0.9 + fxRandom() * 0.2), 0.7, 0.5 * p, t, 520); noise(0.09, 'lowpass', 400, 0.7, 0.55 * p); }   // 12-14 使用者選 1、再大聲一點
  else if (kind === 'slide') { noise(0.5, 'bandpass', 1800, 0.8, 0.25, t, 500); noise(0.18, 'lowpass', 500, 0.7, 0.4); thump(65, 0.08, 0.3); }
  return true;
}
// 海浪＋海鷗：接在「觀眾與環境」的音量上（11-z-ambience.js 的 AMB.out），切到別的分頁、靜音都跟著關
// 海浪聲（16 秒、雙聲道，約 150 萬個點）。12-14 錯誤紀錄：以前在「聲音第一次解鎖」那一格一口氣算完，iPhone 的聲音多半是開賽哨音才解鎖
//   → 開賽 0.4～0.8 秒時卡 0.2～0.4 秒。改成一進沙灘就分小段算（每段約 3 毫秒、比賽來回中不算），算好才放
async function mapWaves(ac) {
  const sr = ac.sampleRate, sec = 16, L = sec * sr, buf = ac.createBuffer(2, L, sr), r = rnd32(77);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); let b = 0, lp = 0, t0 = performance.now();
    for (let i = 0; i < L; i++) {
      if ((i & 1023) === 0 && performance.now() - t0 > 3) { do await ambRest(); while (VM.on && VM.phase === 'rally'); t0 = performance.now(); }
      const tt = i / sr; let env = 0, crash = 0;
      for (const w0 of [0.4, 5.6, 11.1]) { const ph = (((tt - w0 - ch * 0.25) % sec) + sec) % sec; env += ph < 2.4 ? Math.pow(ph / 2.4, 2) : Math.exp(-(ph - 2.4) / 1.7); if (ph > 2.2 && ph < 4) crash += Math.sin(Math.PI * (ph - 2.2) / 1.8); }
      const wn = r() * 2 - 1; b = (b + 0.02 * wn) / 1.02; lp += (wn - lp) * 0.25;
      d[i] = b * 3.2 * (0.2 + 0.8 * Math.min(1, env)) + lp * 0.22 * crash;
    }
  }
  return buf;
}
function mapAmbTick(now) {
  if (typeof AMB === 'undefined' || !AMB.ac || !AMB.out) return;
  const ac = AMB.ac;
  if (!SAND.waves) { if (!SAND.wavesOn) { SAND.wavesOn = true; mapWaves(ac).then((b) => { SAND.waves = b; }).catch((e) => console.warn('[海浪聲]', e)); } return; }
  if (ac.state !== 'running') return;
  if (!SAND.amb) {
    const src = ac.createBufferSource(); src.buffer = SAND.waves; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const g = ac.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.36, ac.currentTime, 1.5);   // 12-11 使用者：海小聲一點點（0.5→0.36）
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
