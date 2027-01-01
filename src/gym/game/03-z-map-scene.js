// ---------------------------------------------------------------- 比賽地圖（2026-12-11 使用者：「比賽地圖 想要做沙灘上、草地上、田裡面的地圖」「先從沙灘上的」）
// 球館照樣建（物理、牆、站位、伺服器都不變），開了地圖就把館的牆、天花、館內擺設藏起來，換成戶外場景。
// 球的物理照舊有「牆」（館的外圍 34×27 m）和 9 m 天花板；使用者：「不用圍起來」→ 牆的位置什麼都不放（球很少飛那麼遠）。
// 原型：網址 ?map=beach 才會開，之後再決定玩家怎麼選地圖。
const MAPX = { kind: null, g: null, save: null, t: 0, sea: null, seaU: null, sandMat: null, marks: new Map() };
const MAP_HIDE = new Set(['water', 'speaker', 'clock', 'plant', 'camera', 'scoreboard']);   // 室內才有的擺設；網、板凳、球車、垃圾桶留著
const MAP_SUN = new THREE.Vector3(-0.62, 0.3, -0.62).normalize();   // 下午偏晚的太陽（12-11 使用者：照熱帶海灘照片，但加一點點夕陽、不能太黃）：仰角約 19 度（12-11 使用者：夕陽不夠多 → 再低一點、再暖一點）
// 沙灘沒有牆、沒有屋頂：球不撞牆、不撞天花板（06-interact.js updateBalls；伺服器裁判由開賽規則 map 帶過去）
const BALL_OPEN = { on: false, sand: false, wet: false };   // on＝沒有牆、沒有屋頂（沙灘、大型體育館）；sand＝地上是沙，落地陷進去不彈（只有沙灘）；wet＝水田（12-24）：一樣不彈，但只陷一點點（水面比地面高，陷太深球會整顆不見）
const CART_ON = new URLSearchParams(location.search).has('practice') && !VS_AI;   // 球車只有練習模式才出現（2026-12-14 使用者）；比賽、等人的房間、大廳都沒有
const mapHidden = (type) => (type === 'ballcart' && !CART_ON) || (BALL_OPEN.on && (BALL_OPEN.sand ? MAP_HIDE : ARENA_HIDE).has(type));   // 藏起來的擺設：不擋人、也點不到
// 手機省電版（12-11 使用者：手機不要求太細節，例如踩沙噴沙）：遠景面數更少、岩石不算細碎凹凸、不噴踩沙、球不沾沙、噴沙量少一半以上
const MAP_LITE = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW;
const MAP_SUN_SKY = MAP_SUN;
// 地上是軟的（會被踩出痕跡、球落地陷進去不彈）：沙灘、聖誕雪地（2026-12-21，03-z-map-snow.js）
const mapSoft = (k = MAPX.kind) => k === 'beach' || k === 'snow' || k === 'paddy', MAP_KINDS = new Set(['beach', 'snow', 'paddy']), mapBare = (k) => k === 'beach' || k === 'paddy';   // 水田（12-24，03-z-map-paddy.js）；mapBare＝大家打赤腳
// 用哪張地圖：網址 ?map=beach／?map=gym 直接指定（測試用）；積分賽（ranked=1）用房間代碼抽——同一場的人代碼一樣，抽到的就一樣，
//   不用多傳任何訊息、伺服器也不用改（2026-12-11 使用者：「積分賽隨機抽」）。其他模式照舊是室內球館
const MAP_POOL = ['', 'beach'], MAP_POOL4 = ['snow', 'paddy'];   // 12-29 使用者「積分賽就是在沙灘、室內；雪地、稻田就是一般 4 vs 4」（12-22～12-29 積分賽也抽得到雪地）；盃賽照舊固定大型體育館，見 mapPicked。''＝室內（2026-12-14 起室內＝大型體育館 'arena'，03-z-map-arena.js；網址 ?map=gym 可以叫回原本的球館）
function mapRoomPick(room, pool = MAP_POOL) { let h = 2166136261; for (const ch of String(room)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return pool[(h >>> 0) % pool.length]; }
function mapWanted() {
  if (LOBBY_MODE) return null;
  return mapPicked() ?? null;
}
const mapIndoor = () => (new URLSearchParams(location.search).get('map') === 'gym' || LOBBY_MODE || CART_ON ? '' : 'arena');   // 室內用哪個館：比賽＝大型體育館；練習模式＝木地板練球室（原本的球館，2026-12-14 使用者「做個木地板的練球室，練習就會去那裏，格局可以用原本的地圖」）
function mapPicked() {
  const q = new URLSearchParams(location.search), k = q.get('map');
  if (k === 'beach' || k === 'snow' || k === 'arena' || k === 'gym' || k === 'paddy' && PADDY_ON) return k === 'gym' ? '' : k;
  if (q.get('ranked') === '1' && /^\d+$/.test(q.get('cup') || '')) return 'arena';   /* 12-21 使用者「盃賽場地應該是固定的吧」「大體育館那個」：盃賽（選手、觀眾網址都帶 cup＝編號）一律大型體育館，不抽沙灘 */
  if (q.get('ranked') === '1' && q.get('room')) return mapRoomPick(q.get('room'), q.get('mode') === '4v4' ? MAP_POOL4 : MAP_POOL) || mapIndoor();
  return mapIndoor();
}
setRealBarefoot(mapBare(mapWanted())); setRealWinter(mapWanted() === 'snow'); setRealDirt(mapWanted());   // 沙灘：大家打赤腳、不穿襪子（js/avatar-real.js）
// 自訂房間的一般模式：房主選場地（12-12 使用者「自訂模式的一般模式也要可以選圖」）。房間設定 rules.map（'' 室內／'beach'），娛樂模式一律室內；
//   積分賽照舊用房號抽（mapWanted）、網址 ?map= 指定的照網址。只在沒有比賽進行時換（比賽中進來的觀眾等這場打完才換）
function mapRoomRule(rules) {
  if (rules && !netRanked()) { window.__mlRoom = { map: rules.map, fun: rules.fun }; window.__ml?.setRoom?.(window.__mlRoom); }   // 12-24 載入畫面還在的話，換成房主選的場地、玩法
  if (!rules || netRanked() || new URLSearchParams(location.search).has('map')) return;
  const want = (rules.fun || 'none') === 'none' && MAP_KINDS.has(rules.map) ? rules.map : mapIndoor();
  if (want !== (MAPX.kind ?? '') && !VM.on) mapSwitch(want);
}
// 中途換場地：拆掉現在的戶外場景、燈光換回室內，再照新場地重建（renderItems → mapAfterBuild）；場上的人換赤腳／穿回鞋
function mapSoftReset() {
  MAPX.softKind = null; MAPX.gnd = null; MAPX.sandMat = MAPX.sandU = null; MAPX.sky = MAPX.env = null; MAPX.htTex = null;
  HF.tex?.dispose(); HF.tex = null; HF.h = HF.base = HF.base0 = null /* 三份一起清：只清一份，換到沒有沙雪凹凸的稻田時會拿空的來挖線、出錯（12-26） */; HF.rects.length = 0;
}
// 12-30 換場地時把舊的還給顯示卡（使用者「手機又開始會燙」、iPhone 打久了當掉）：以前舊場館、舊天空、換下來的球員服裝只是不用了，沒有放掉，同一頁換越多次場地佔越多
//   場上還在用的、快取裡之後又用到的都不會壞：放掉的只是顯示卡那一份，再用到會自己重送。都在載入畫面後面做
function mapFree(old) {
  const live = new Set(), done = new Set(), each = (o, f) => {
    f(o.skeleton); f(o.geometry);
    for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture) f(m[k]); for (const k in m.uniforms || {}) if (m.uniforms[k]?.value?.isTexture) f(m.uniforms[k].value); f(m); }
  };
  const use = (r) => r.traverse((o) => each(o, (x) => live.add(x))); use(scene); for (const av of REAL_AVS) if (av.g) use(av.g);
  live.add(scene.background); live.add(scene.environment);
  const drop = (x) => { if (x && !live.has(x) && !done.has(x)) { done.add(x); (x.rt || x).dispose?.(); } };
  for (const r of old) if (r?.isTexture) drop(r); else r?.traverse?.((o) => { each(o, drop); if (o.isInstancedMesh) o.dispose(); });
}
function mapSwitch(kind) {
  kind = MAP_KINDS.has(kind) ? kind : mapIndoor();
  if ((MAPX.kind ?? '') === kind) return false;
  if (typeof BATCH !== 'undefined' && BATCH.on) batchOff();
  const old = [MAPX.g, ...[...itemObjs.values()].flatMap((g) => [...g.children])], wore = [...REAL_AVS].map((av) => [av, av.real?.root]);
  if (mapSoft(kind) && MAPX.softKind !== kind) old.push(MAPX.sky, MAPX.env, MAPX.htTex, HF.tex);
  if (MAPX.g) {
    scene.remove(MAPX.g);
    MAPX.g.traverse((o) => { o.geometry?.dispose?.(); o.userData.farTex?.dispose(); for (const m of [].concat(o.material || [])) m.dispose?.(); });
    MAPX.g = null; MAPX.marks.clear(); MAPX.sea = MAPX.seaU = null; SAND.parts.length = 0; if (SAND.mounds) SAND.mounds.length = 0; SAND.steps.clear(); SAND.dives.clear();
  }
  if (mapSoft(kind) && MAPX.softKind && MAPX.softKind !== kind) mapSoftReset();   // 沙灘↔雪地：地面材質、腳印、天空都不一樣，重做
  ARENA.board = ARENA.ribbon = ARENA.roof = null;
  if (SAND.amb) { try { SAND.amb.src.stop(); } catch (e) {} SAND.amb = null; }   // 海浪聲停掉（回沙灘會重做）
  mapLight(false); buildingGroup.visible = true; zonesGroup.visible = true;
  MAPX.kind = kind; MAPX.ballSand = 0;
  for (const b of balls) { const m = b.m.userData.sandM; if (m) { b.m.remove(m); b.m.userData.sandM = null; } }
  setRealDirt(kind); setRealBarefoot(mapBare(kind)); for (const av of REAL_AVS) realSetBare(av, mapBare(kind));
  setRealWinter(kind === 'snow'); for (const av of REAL_AVS) realSetWinter(av, kind === 'snow');   // 雪地冬裝：長袖＋緊身褲
  renderItems();   // 小地圖每格照 MAPX.kind 畫，不用另外通知
  for (const [av, r] of wore) if (r && av.real?.root !== r) old.push(r);   // 換冬裝＝整個人重做一套，舊的那套
  try { mapFree(old); } catch (e) { console.warn('[換場地放記憶體]', e); }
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
// 一粒一粒的顆粒：每點亂數，再跟旁邊混一點（0～1，可以無縫重複）
function mapGrain(N, seed) {
  const r = rnd32(seed), a = new Float32Array(N * N), o = new Float32Array(N * N); for (let i = 0; i < a.length; i++) a[i] = r();
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = ((y + 1) % N) * N, v = y * N, e = (x + 1) % N; o[v + x] = Math.min(1, Math.max(0, (a[v + x] * 0.52 + a[v + e] * 0.17 + a[u + x] * 0.17 + a[u + e] * 0.14 - 0.5) * 1.35 + 0.5)); }
  return o;
}
// 沙子：細顆粒＋風吹的小波紋＋一點貝殼碎屑；一張 2.5 m
function mapSandTex() {
  const N = 512, h = mapTileNoise(N, [[4, 0.34], [16, 0.2], [48, 0.07]], 11), r = rnd32(12);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] += 0.028 * Math.sin(2 * Math.PI * (9 * x / N + 4 * y / N) + h[i] * 9); }
  const gr = mapGrain(N, 13);   // 12-29 使用者「地板材質要注意」：一粒一粒的細沙（以前中間大小的雜訊太重，近看像一條條蟲紋）
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) {
    let k = 0.9 + 0.3 * (h[i] - 0.4) + (gr[i] - 0.5) * 0.3 + (r() - 0.5) * 0.1, cr = 250, cg = 229, cb = 187;   // 12-11 使用者給熱帶海灘照片：淺米白的細沙（之前金黃太黃）
    const s = r(); let al = 255; if (s < 0.02) { cr = 158; cg = 132; cb = 104; } else if (s < 0.032) { cr = 255; cg = 250; cb = 240; k = 1; } else if (s < 0.036) al = 130 + Math.floor(r() * 90);   // al＝會閃的石英粒（mapSandMat 用透明度那一格認，不另外加圖）
    d[i * 4] = Math.min(255, cr * k); d[i * 4 + 1] = Math.min(255, cg * k); d[i * 4 + 2] = Math.min(255, cb * k); d[i * 4 + 3] = al;
  }
  c.putImageData(img, 0, 0);
  /* 12-17 使用者「降熱度又提升 FPS」：手機沙灘 6 對 6 清晰度降到 1.0 還是每秒約 30 格、體育館 1.4 就滿 60 → 沙灘多的是沙地：每個點讀約 18 次高度圖（坑影＋起伏），而且都是斜看加強銳利（各向異性）的讀法、沙地占畫面約 1/3。
     手機把斜看銳利度降一半：沙面、沙面法線 8 → 4，高度圖 4 → 2（本機逐點比對：最多差 14／255，差超過 6 的像素 0.03%）。坑影次數不再減（減到 3 次坑邊看得出來） */
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = Math.min(PHONE_VIEW ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  for (let i = 0; i < h.length; i++) h[i] += (gr[i] - 0.5) * 0.16;
  return { map, nor: mapNormalFrom(h, N, 11) };
}
// 海浪：整數頻率的正弦波疊起來（才能無縫重複）
function mapWaveTex() {
  const N = 256, h = new Float32Array(N * N), r = rnd32(21), W = [];
  for (let k = 0; k < 14; k++) W.push([Math.round((r() - 0.3) * 8) || 1, Math.round((r() - 0.5) * 8), r() * 6.28, 1 / (1 + k * 0.35)]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [a, b, p, w] of W) s += w * Math.sin(2 * Math.PI * (a * x + b * y) / N + p); h[y * N + x] = s; }
  return mapNormalFrom(h, N, 0.9);
}
// 天空：上深下淺的藍＋太陽光暈＋低空的雲（等距柱狀投影，跟 three.js 背景的對應方式一樣）
// 天空照在人和球上的光：先把天空圖縮成 1024 寬再算。直接用 2048 的，算出來那張佔 24 MB 顯示記憶體（算的當下還要兩份），縮小後 6 MB，畫面最多差 2 階（滿分 255）
// 顯示卡畫出來的圖要連同畫布（rt）一起放才會真的放掉：記在圖上，mapFree 用
function mapEnvMake(t) { const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(t); pm.dispose(); rt.texture.rt = rt; return rt.texture; }
function mapSkyEnv(sky) {
  let t = sky; const im = sky.image;
  if (im?.width > 1024) { const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, 1024, 512); t = new THREE.CanvasTexture(c); t.mapping = sky.mapping; t.colorSpace = sky.colorSpace; }
  const env = mapEnvMake(t); if (t !== sky) t.dispose();
  return env;
}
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
// 沙灘用的圖（assets/img/beach；算圖程式在 tools/map-art）
const mapBeachImg = (n) => { const t = texLoader.load(`assets/img/beach/${n}.webp`, () => window.wakeRender?.(800)); t.colorSpace = THREE.SRGBColorSpace; return t; };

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
// 12-28 地上的東西站在哪、多大：腳下那塊柔柔的影子照這份畫（07-z-prop-shadow.js）。r＝半寬（圓的）或 [半寬, 半深]；e＝柔邊；h＝多高（影子滑多遠，最多算 1.4）；k＝濃度
function mapShSpot(x, z, r, e, h, k, ry = 0) { const [a, b, c] = Array.isArray(r) ? [r[0], r[1], 0.12] : [r, r, r]; (MAPX.sh || (MAPX.sh = [])).push([x, z, ry, a, b, c, e, h, k]); }
function mapCyl(list, r1, r2, h, color, x, y, z, seg = 8) { list.push(mapCol(new THREE.CylinderGeometry(r1, r2, h, seg), color, mapM4(x, y + h / 2, z))); }

// 海岸線（2026-12-11 使用者：「海想要做漂亮一點、近一點，打的時候也可以看到海」）：
//   海在球場一側（z 負）而且繞到球場一端（x 正）後面——站在場上往遠處看、往旁邊看都看得到海
const MAP_SEA_Y = -0.12;
const MAP_SHORE0 = -16.5;   // 邊線外 12 m 就是水邊（站在場上平視也看得到海）
const MAP_SHORE_X = 22, MAP_SHORE_R = 12;   // 兩端（x 正、x 負）端線後面約 13 m 都是海；轉角是半徑 12 m 的圓弧
// 12-22 使用者「這邊看過去也一樣都是海」「物件放在面向觀眾席的右邊」：x 負那端也改成海（跟 x 正那端對稱），
//   吧台、小屋、遮陽傘搬到看台右手邊（x＜-22、z＞10）那塊陸地；從球場沿著長邊往兩端看都是海
const MAP_SHORE_BX = -10, MAP_SHORE_BZ = 10, MAP_SHORE_K = 8, MAP_SHORE_FZ = 27, MAP_SHORE_FX = -84;   // FZ、FX：12-22 使用者「四周都是多一點海」「其中一邊的沙灘延伸比較遠 讓海接近一點」→ 球場後面 z 27、小屋那頭 x -84 以外都是海   // 看台右手邊那塊陸地：x＜-10、z＞10；跟球場那塊接起來的內角磨圓 8 m
function mapShoreBox(qx, qz) { return -(Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - MAP_SHORE_R); }
function mapShoreD(x, z) {   // 離海岸線多遠（正＝岸上、負＝海裡）：陸地＝|x|＜22、z＞-16.5（轉角磨圓）＋看台右手邊 x＜-10、z＞10 兩塊接起來
  const a = mapShoreBox(Math.abs(x) - (MAP_SHORE_X - MAP_SHORE_R), MAP_SHORE0 + MAP_SHORE_R - z), b = mapShoreBox(x - (MAP_SHORE_BX - MAP_SHORE_R), MAP_SHORE_BZ + MAP_SHORE_R - z);
  const h = Math.max(MAP_SHORE_K - Math.abs(a - b), 0) / MAP_SHORE_K, u = Math.max(a, b) + h * h * MAP_SHORE_K * 0.25;
  const c = Math.min(MAP_SHORE_FZ - z, x - MAP_SHORE_FX), h2 = Math.max(MAP_SHORE_K - Math.abs(u - c), 0) / MAP_SHORE_K;   // 12-22 後面、遠端也是海（整塊變成島）
  return Math.min(u, c) - h2 * h2 * MAP_SHORE_K * 0.25;
}
// 沙灘上真人走得到的範圍（2026-12-14 使用者「要，拿掉」：以前會被看不見的球館牆擋住，底線後約 8 m、邊線外約 9 m）
//   看得到的東西才擋：海（走到水邊）；再遠到海灘小屋前面、後面的沙丘為止。電腦走的範圍在 vmRoomClamp（12-match-2v2.js）
const MAP_SOLID = [];   // 中心 x、z，半寬、半深（12-22 使用者「涼亭營火救生員塔也都拿掉」→ 沙灘上沒有會擋人的擺設了）
function mapWalkClamp(x, z) {
  if (!BALL_OPEN.sand) return arenaClamp(x, z);
  if (MAPX.kind === 'snow') return snowWalkClamp(x, z);
  if (MAPX.kind === 'paddy') return paddyWalkClamp(x, z);
  x = clamp(x, -(MAP_SHORE_X - 0.5), MAP_SHORE_X - 0.5); z = clamp(z, MAP_SHORE0 + 0.5, 20);
  const sx = Math.sign(x) || 1, cx = sx * (MAP_SHORE_X - MAP_SHORE_R), cz = MAP_SHORE0 + MAP_SHORE_R, r = MAP_SHORE_R - 0.5, dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
  if (dx * sx > 0 && dz < 0 && d > r) { x = cx + dx * r / d; z = cz + dz * r / d; }   // 兩邊海岸轉角是圓的
  for (const [bx, bz, w, h] of MAP_SOLID) {
    const u = x - bx, v = z - bz, hx = w + RADIUS * 0.8, hz = h + RADIUS * 0.8; if (Math.abs(u) >= hx || Math.abs(v) >= hz) continue;
    if (hx - Math.abs(u) < hz - Math.abs(v)) x = bx + Math.sign(u || 1) * hx; else z = bz + Math.sign(v || 1) * hz;
  }
  return [x, z];
}
// 第三人稱鏡頭能到哪裡 [半長, z 最小, z 最大]：人站在走得到的最外面，鏡頭還是要在他後面至少 1.2 m
//   12-25 使用者「發球球會不見（在海灘的時候）」：人走得到水邊，鏡頭卻還停在舊球館的牆（離網 16.7 m）→ 退到底線後 8 m 以上，人走到鏡頭後面，自己和手上的球都不在畫面上
function mapCamBox() {
  if (MAPX.kind === 'arena') return [ARENA_X, -ARENA_Z, ARENA_Z];   // 體育館：跟以前一模一樣
  if (!BALL_OPEN.on) return null;   // 室內球館：照牆
  if (MAPX.kind === 'snow') return [29.5, -19.7, 23.5];   // 聖誕村的木屋、大樹在 z -20 以外
  if (MAPX.kind === 'paddy') return [18.6, -13.5, 13.5];
  return [MAP_SHORE_X + 3, MAP_SHORE0 - 3, 23.5];
}
// 稻田外圍的稻子高約 1.1 m：鏡頭到田外面時不低於 1.4 m，不會埋進稻子裡
function mapCamLow(x, z) { return MAPX.kind === 'paddy' && (Math.abs(x) > 16.9 || Math.abs(z) > 11.9) ? 1.4 : 0.5; }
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
  const back = Math.max(z - 22, -x - 60, 0);   // 球場後面、遠處
  h += 0.3 * Math.min(1, back / 8) * mapVN(x * 0.08 + 2, z * 0.08);   // 12-22 使用者「沙丘也拿掉」：大沙丘（以前 2～4.6 m 高）壓平，只剩一點點起伏
  const st = (1 - hfSm((ax - 11.8) / 1.5)) * hfSm((z - 12.8) / 1.2) * (1 - hfSm((z - 20.5) / 1.5));   // 看台底下鋪平
  return h * (1 - st);
}
function mapGroundY(x, z) {
  if (MAPX.kind === 'snow') return snowLandY(x, z);
  if (MAPX.kind === 'paddy') return PADDY_WY;
  const d = mapShoreD(x, z);
  if (d < 0) return MAP_SEA_Y + 0.03 + d * 0.08;   // 海底：越往外越深
  const berm = 0.22 * Math.exp(-(((d - 6.5) / 2.5) ** 2)) * hfSm(Math.hypot(Math.max(0, Math.abs(x) - 12.5), Math.max(0, Math.abs(z) - 7.5)) / 3);
  return Math.min(mapLandY(x, z) + berm, MAP_SEA_Y + 0.03 + d * 0.045 + 0.02 * Math.max(0, d - 3.5) ** 1.6);   // 水邊 3.5 m 內跟海的算法一樣（浪沖上來才對得上）
}
const mapCourtSandY = mapGroundY;
// 12-31 使用者「球有一半在水下應該要看不到才對…卻還是看得到球會被遮住的下面」：光圈、光帶在沙、雪、水面以下的那一段不畫（以前被地面擋住也整圈透出來）。
//   只看高度，不看被誰擋住：人、網子擋住球時照舊透出來。室內、體育館回傳 -99＝整圈照舊
function mapCutY(x, z) {
  if (!mapSoft()) return -99;
  if (MAPX.kind !== 'paddy') return mapGroundY(x, z);
  return PADDY_WY + (PADDY_BANK - PADDY_WY) * clamp((Math.max(x - PADDY_OX, z - PADDY_OZ) + 0.1) / 0.5, 0, 1);   // 田埂比水面高
}
function mapCutMat(mat) {   // 小圖、光帶共用：材質的 userData.cut.value＝從多高開始畫（世界座標）
  mat.userData.cut = { value: -99 }; mat.customProgramCacheKey = () => 'mapCut';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uCutY = mat.userData.cut;
    s.vertexShader = 'varying float vCutY;\n' + s.vertexShader.replace('#include <logdepthbuf_vertex>', 'vCutY = dot(viewMatrix[1].xyz, mvPosition.xyz - viewMatrix[3].xyz);\n#include <logdepthbuf_vertex>');
    s.fragmentShader = 'uniform float uCutY; varying float vCutY;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(uCutY, uCutY + 0.012, vCutY);\n#include <opaque_fragment>');
  };
  return mat;
}
// 12-31 使用者「稻田看不到落點圈」：圈一直都有畫，是淡白的圈跟水面反光、腳步的水波太像 → 沙灘、雪地、稻田的圈底下墊一片淡淡的深色、圈本身亮一點
//   12-31 圈全部改黃色（使用者「落地圈可以全部用黃色的嗎」）：木地板、橘色球場上黃色不夠跳 → 圈的兩邊都加一道深色細邊（沙灘、雪地、稻田再墊整片；使用者「現在白色的在沙灘上有點不顯眼」）
function ringGeo(a, b, cut) {   // cut＝斷成四段（攻擊點）
  const g = new THREE.RingGeometry(a, b, 40); if (cut) g.setIndex([...g.index.array].filter((_, i) => ((i / 6) | 0) % 10 > 1)); return g;
}
function mapRingBase(m, a, b, cut) {
  const mk = (geo, op) => { const d = new THREE.Mesh(geo, m.material.clone()); d.material.color.set('#0B0A08'); d.material.opacity = op; d.renderOrder = -1; d.raycast = () => {}; d.visible = false; m.add(d); return d; };
  m.userData.base = mk(new THREE.CircleGeometry(b + 0.05, 40), 0.42); m.userData.edge = mk(ringGeo(Math.max(0.01, a - 0.03), b + 0.03, cut), 0.6);
  m.userData.op0 = m.material.opacity; return m;
}
// 圈的顏色：黃 #F2B705、該跳了＝綠 #30A46C。電腦最後那段調色（AgX）會把黃洗成土黃，在沙灘上跟沙一個樣 → 電腦給反算過的值（線性，可以超過 1、是負的），調完剛好是原色
const RING_PC = [[2.3723, 0.5468, -0.2963], [-0.0559, 0.4017, 0.1046]];
function ringCol(m, go) { if (vbDirect()) m.material.color.set(go ? '#30A46C' : '#F2B705'); else m.material.color.setRGB(...RING_PC[go ? 1 : 0]); }
function mapRingLook(m) {
  const s = mapSoft(), u = m.userData, d = vbDirect(), k = (MAPX.kind || '') + d; if (!u.base || u.look === k) return; u.look = k; u.base.visible = s; u.edge.visible = true;
  const ink = (a) => d ? a : 1 - Math.pow(1 - a, 2.2);   /* 電腦先混色、最後才調色，同樣的透明度會淡很多 → 換算成跟手機一樣深 */
  u.base.material.opacity = ink(MAPX.kind === 'paddy' ? 0.42 : 0.34); u.edge.material.opacity = ink((s ? 0.75 : 0.6) * u.op0);
  m.material.opacity = s ? Math.min(1, u.op0 + 0.25) : u.op0; ringCol(m);
}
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
const HF = { x0: -18, z0: -11, res: 0.025, W: 1440, H: 880, lo: -0.11, span: 0.16, h: null, base: null, g8: null, gbuf: null, tex: null, rects: [], row: 0, fr: 0 };
const hfEnc = (v) => { const q = Math.round((v - HF.lo) / HF.span * 255); return q < 0 ? 0 : q > 255 ? 255 : q; };
/* 12-17 使用者選「沙地再減輕」：手機的沙面光影（斜度）以前每個點讀 4 次高度自己算，改成高度圖一改就先算好斜度存成一張圖，畫的時候讀 1 次。
   12-24 使用者「電腦跟手機都要做到」（FPS 穩定、畫面不變差）：沙子占沙灘、雪地大半個畫面，每個點還要往太陽方向找 8 次（手機 4 次）有沒有被坑邊擋住 →
   坑影也先算好，跟斜度、高度一起放一張圖，電腦手機都是讀 1 次就有全部。四個值：左右斜度、前後斜度、坑影、高度。斜度最大 ±1.5（坑邊、腳印也不超過） */
const HG_MAX = 1.5, hgEnc = (g) => { const q = Math.round(127.5 + g / HG_MAX * 127.5); return q < 0 ? 0 : q > 255 ? 255 : q; };
// 往太陽方向看哪幾格、每格太陽光線高多少（最遠 14 公分）：[左右幾格, 前後幾格, 高多少]
function hgSun(res) {
  const L = MAPX.kind === 'snow' ? SNOW_SUN : MAP_SUN, h = Math.hypot(L.x, L.z), out = [], seen = new Set(['0,0']);
  for (let k = 1; k <= 8; k++) {
    const d = (k * 0.006 + k * k * 0.0015) / res, a = Math.round(L.x / h * d), b = Math.round(L.z / h * d), key = a + ',' + b;
    if (!seen.has(key)) { seen.add(key); out.push([a, b, Math.hypot(a, b) * res * L.y / h]); }
  }
  return out;
}
const HG_REACH = 6;   // 一格的坑影最多看到 6 格外：高度改了，旁邊這麼多格也要重算
function hgFill(A, W, H, res, G, i0, j0, i1, j1, wrap, tall = 1) {   // tall：坑影照幾倍高度算（球場外的坑淡一點）
  const S = hgSun(res), n8 = S.length, R = HG_REACH;
  // 中間（四周都有格子）的走快的：先把「往太陽方向第幾格」換成編號差，不用每格檢查有沒有超出去。手機每 3 張就要重算一條，這段要很快
  const D = S.map((q) => q[1] * W + q[0]), L = S.map((q) => q[2]), kg = 127.5 / HG_MAX / (2 * res), kh = 255 / HF.span, lo = HF.lo, i2 = Math.max(i0, R), i3 = Math.min(i1, W - 1 - R);
  const cell = (i, j) => {
    const il = wrap ? (i - 1 + W) % W : Math.max(0, i - 1), ir = wrap ? (i + 1) % W : Math.min(W - 1, i + 1), jd = wrap ? (j - 1 + H) % H : Math.max(0, j - 1), ju = wrap ? (j + 1) % H : Math.min(H - 1, j + 1);
    const dx = wrap ? 2 * res : (ir - il) * res, dz = wrap ? 2 * res : (ju - jd) * res, n = (j * W + i) * 4, c = A[j * W + i];
    let up = 0;   // 擋住的東西比光線高多少（公尺），5 公釐以上就是全暗
    for (let k = 0; k < n8; k++) {
      const q = S[k]; let a = i + q[0], b = j + q[1];
      if (wrap) { a = (a + W) % W; b = (b + H) % H; } else if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const d = (A[b * W + a] - c) * tall - q[2]; if (d > up) up = d;
    }
    const t = up >= 0.005 ? 1 : up / 0.005;
    G[n] = hgEnc((A[j * W + ir] - A[j * W + il]) / dx); G[n + 1] = hgEnc((A[ju * W + i] - A[jd * W + i]) / dz); G[n + 2] = (255 * t * t * (3 - 2 * t) + 0.5) | 0; G[n + 3] = hfEnc(c);
  };
  for (let j = j0; j <= j1; j++) {
    if (j < R || j > H - 1 - R || i2 > i3) { for (let i = i0; i <= i1; i++) cell(i, j); continue; }
    for (let i = i0; i < i2; i++) cell(i, j);
    for (let i = i2, p = j * W + i2, n = p * 4; i <= i3; i++, p++, n += 4) {
      const c = A[p]; let up = 0, v = 0;
      for (let k = 0; k < n8; k++) { const d = (A[p + D[k]] - c) * tall - L[k]; if (d > up) up = d; }
      if (up >= 0.005) v = 255; else if (up > 0) { const t = up * 200; v = (255 * t * t * (3 - 2 * t) + 0.5) | 0; }
      const gx = 128 + (A[p + 1] - A[p - 1]) * kg, gz = 128 + (A[p + W] - A[p - W]) * kg, h = 0.5 + (c - lo) * kh;   // 四捨五入到 0～255
      G[n] = gx < 0 ? 0 : gx > 255 ? 255 : gx; G[n + 1] = gz < 0 ? 0 : gz > 255 ? 255 : gz; G[n + 2] = v; G[n + 3] = h < 0 ? 0 : h > 255 ? 255 : h;
    }
    for (let i = i3 + 1; i <= i1; i++) cell(i, j);
  }
}
const hgTex = (G, W, H, wrap) => {
  const t = new THREE.DataTexture(G, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(MAP_LITE ? 2 : 4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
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
  for (let j = Math.max(0, j0 - HG_REACH), e = Math.min(H - 1, j1 + HG_REACH); j <= e; j++) { if (i0 - HG_REACH < HF.d0[j]) HF.d0[j] = Math.max(0, i0 - HG_REACH); if (i1 + HG_REACH > HF.d1[j]) HF.d1[j] = Math.min(W - 1, i1 + HG_REACH); }   // 這幾列踩到過哪一段（hfFlush 只重算這一段）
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
// 12-30 手機不燙：一個球場的兩條三米線一定是一對（平行、一樣長、隔著球場中線對稱）→ 手機只算「離中線多遠」就兩條一起好，畫出來一樣
//   uLP＝球場中間的位置、往線的方向；uLq＝線離中間多遠、線的一半長、溝有多窄。沒有線就放到很遠；有兩個球場時材質多算一對（SAND_LN2，重新編譯一次，比賽時只有一個球場）
function mapLnPair(U, lines) {
  for (let k = 0; k < 2; k++) {
    const a = lines[k * 2], b = lines[k * 2 + 1]; if (!a || !b) { U.uLP.value[k].set(1e4, 1e4, 1, 0); continue; }
    const ax = (a[0] + a[2]) / 2, az = (a[1] + a[3]) / 2, dx = (b[0] + b[2]) / 2 - ax, dz = (b[1] + b[3]) / 2 - az, d = Math.hypot(dx, dz) || 1;
    U.uLP.value[k].set(ax + dx / 2, az + dz / 2, dx / d, dz / d); if (!k) U.uLq.value.set(d / 2, Math.hypot(a[2] - a[0], a[3] - a[1]) / 2, 1 / (U.uLnW.value * 1.1) ** 2);
  }
  const m = MAPX.sandMat, two = lines.length > 2; if (m && MAP_LITE && !!m.defines.SAND_LN2 !== two) { if (two) m.defines.SAND_LN2 = 1; else delete m.defines.SAND_LN2; m.needsUpdate = true; }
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
  const U = MAPX.sandU; if (U) { for (let k = 0; k < 4; k++) { const l = lines[k]; U.uLn.value[k].set(l ? l[0] : 0, l ? l[1] : 0, l ? l[2] : 0, l ? l[3] : 0); } U.uLnW.value = lines[0] ? lines[0][5] : 0.06; mapLnPair(U, lines); }
}
function hfInit() {
  if (HF.tex) return;
  const { W, H, res, x0, z0 } = HF, A = (HF.h = new Float32Array(W * H)), r = rnd32(123);
  HF.d0 = new Int32Array(H); HF.d1 = new Int32Array(H);   // 每一列踩過的範圍（hfEach 記、hfFlush 用）；舊踩痕挖完再清空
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
  HF.base = A.slice(); HF.base0 = A.slice(); HF.rects.length = 0; HF.d0.fill(W); HF.d1.fill(-1);
  HF.g8 = new Uint8Array(W * H * 4); HF.gbuf = new Uint8Array(W * H * 4); hgFill(A, W, H, res, HF.g8, 0, 0, W - 1, H - 1, false); HF.tex = hgTex(HF.g8, W, H, false);
}
// 高度圖外面整片沙灘：一張 12.8 m 見方、可以無縫重複鋪的踩痕圖（跟上面同一種坑）
const HT_SIZE = 12.8, HT_TALL = 0.6;   /* 12-22 場外的坑淡一點 */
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
  const G = new Uint8Array(N * N * 4); hgFill(T, N, N, res, G, 0, 0, N - 1, N - 1, true, HT_TALL); return hgTex(G, N, N, true);
}
// 每一格：慢慢吹平一小段（每 3 格處理 18 列，約 2 秒一輪、兩分鐘左右淡一半），改過的範圍上傳到顯示卡（只傳那一塊）
function hfFlush() {
  if (!HF.tex) return;
  const { W, H } = HF, A = HF.h, B = HF.base, snow = MAPX.kind === 'snow';
  /* 12-21 雪地：腳印、撲救的凹痕一直留著（雪不會被吹平）→ 不用每 3 格整條重算、重傳；手機每 4 格才把新痕跡一起傳一次（手機少算縮小圖，比較不燙） */
  if (snow && MAP_LITE && ++HF.fr % 4) return;
  if (!snow && ++HF.fr % 3 === 0) {
    const j0 = HF.row, j1 = Math.min(H - 1, j0 + 17); HF.row = j1 + 1 >= H ? 0 : j1 + 1;
    // 12-26 沒人踩過的地方本來就是平的，怎麼算都一樣 → 只算踩過的那一段（以前整條 1440 格都重算、重傳）
    let a = W, b = -1; for (let j = j0; j <= j1; j++) { if (HF.d0[j] < a) a = HF.d0[j]; if (HF.d1[j] > b) b = HF.d1[j]; }
    for (let j = j0; b >= a && j <= j1; j++) for (let i = j * W + a, e = j * W + b; i <= e; i++) A[i] += (B[i] - A[i]) * 0.02;
    if (b >= a) HF.rects.push([a, j0, b, j1, 1]);   // 1＝只是慢慢吹平一點點（一次 2%），旁邊那幾列等輪到它再算就好
  }
  if (!HF.rects.length) return;
  const list = HF.rects; HF.rects = [];
  HF.tex.generateMipmaps = false;
  list.forEach(([i0, j0, i1, j1, soft], n) => {   // 改過的範圍外加幾圈（旁邊那格的斜度、坑影也變了）
    const E = soft ? 0 : HG_REACH, a0 = Math.max(0, i0 - E), b0 = Math.max(0, j0 - E), a1 = Math.min(W - 1, i1 + E), b1 = Math.min(H - 1, j1 + E), w = a1 - a0 + 1, h = b1 - b0 + 1, G = HF.g8, gb = HF.gbuf;
    hgFill(A, W, H, HF.res, G, a0, b0, a1, b1, false);
    for (let j = 0; j < h; j++) gb.set(G.subarray(((b0 + j) * W + a0) * 4, ((b0 + j) * W + a1 + 1) * 4), j * w * 4);
    if (n === list.length - 1) HF.tex.generateMipmaps = true;   // 最後一塊傳完才重算縮小圖
    renderer.copyTextureToTexture(new THREE.Vector2(a0, b0), { isDataTexture: true, image: { width: w, height: h, data: gb.subarray(0, w * h * 4) } }, HF.tex);
  });
}
// 12-29 手機不燙：沙、雪的天空光每一點都要在環境圖上找半天 → 先把「朝哪邊會收到多少光」畫成一張 32x32 的小圖（只要朝上的半球），畫的時候查一次
function mapEnvUp(env) {
  const S = MAPX.envUp || (MAPX.envUp = { rt: null, of: null }); if (S.of === env && S.rt) return S.rt.texture;
  const w = env.image.width, h = env.image.height, lod = Math.log2(h) - 2;
  S.rt ||= new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { envMap: { value: env } }, defines: { ENVMAP_TYPE_CUBE_UV: 1, CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** lod, 7 * 16))).toFixed(10), CUBEUV_TEXEL_HEIGHT: (1 / h).toFixed(10), CUBEUV_MAX_MIP: lod.toFixed(1) },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: '#include <common>\n#include <cube_uv_reflection_fragment>\nuniform sampler2D envMap; varying vec2 vP; void main() { float r2 = dot(vP, vP); vec2 p = r2 > 0.98 ? vP * sqrt(0.98 / r2) : vP; gl_FragColor = vec4(textureCubeUV(envMap, vec3(p.x, sqrt(max(0.0, 1.0 - dot(p, p))), p.y), 1.0).rgb, 1.0); }' });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), o = renderer.getRenderTarget(); q.frustumCulled = false; sc.add(q);
  renderer.setRenderTarget(S.rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(o); m.dispose(); q.geometry.dispose(); S.of = env; return S.rt.texture;
}
// 12-30 手機不燙：沙、雪的地面不走整套材質算式（先轉到鏡頭座標、算一堆用不到的參數、再轉回來），直接用世界座標算「這一點朝哪邊、照到多少光」；只換算法、樣子不變
//   反光只有淡淡一層：天空那一份用固定值 sky；太陽那一份沙用固定值，雪比較亮、朝月亮看遠處會差到 3 階 → 照角度算。都是原本的公式在這個粗糙度算出來的數，改粗糙度要重算
//   有幾盞方向燈、點光（娛樂模式的發光球、撞網閃光）都會照到；天空光只認一盞，沒有陰影（手機本來就不畫）。要加聚光燈或開陰影，這裡也要加
const sandShort = (f, m, SN) => {
  const i = f.indexOf('#include <roughnessmap_fragment>'), j = f.indexOf('{ float gq = '), R = m.roughness ** 2, k = 1 - R * R, sky = SN ? 0.0277 : 0.0177; if (i < 0 || j < i) throw new Error('沙雪短算式對不上 three 的材質');
  const lit = (dir, col) => `{ vec3 sd = ${dir} * mat3(viewMatrix); float nl = saturate(dot(wn, sd)), ks = ${SN ? '0.0' : '0.0105'};${SN ? ` float nv = saturate(dot(wn, wv)), c2 = max(2.0 + 2.0 * dot(wv, sd), 1e-4), su = nl + nv, d = 1.0 - ${k.toFixed(5)} * min(su * su / c2, 1.0), x = 1.0 - 0.5 * sqrt(c2), x2 = x * x; ks = ${(R * R * 0.5 / Math.PI).toFixed(6)} * (0.04 + 0.96 * x2 * x2 * x) / (d * d * max(mix(2.0 * nl * nv, su, ${R.toFixed(4)}), 1e-3));` : ''} outgoingLight += nl * ${col} * (al + ks); }`;
  return `varying vec3 vNw${SN ? ', vWp' : ''};\nvarying float vTf;\nuniform sampler2D uEn;\n` + f.slice(0, i) + `vec3 mn = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; mn.xy *= normalScale;
      vec3 wn = normalize(vec3(mn.x + vNw.x * mn.z, vNw.z * mn.y - vNw.x * mn.x + vNw.y * mn.z, vNw.z * mn.z - mn.y));   // 貼圖用世界座標鋪：左右＝x、上下＝-z
      wn = normalize(wn - vec3(sS.x, 0.0, sS.y) * (0.88 + 1.32 * hNear));
      vec3 al = diffuseColor.rgb * RECIPROCAL_PI, outgoingLight = ambientLightColor * al;
      ${SN ? 'vec3 wv = normalize(cameraPosition - vWp);' : ''}
      #if NUM_DIR_LIGHTS > 0
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) ${lit('directionalLights[i].direction', 'directionalLights[i].color')}
      #endif
      #if NUM_POINT_LIGHTS > 0
      for (int i = 0; i < NUM_POINT_LIGHTS; i++) { IncidentLight L; getPointLightInfo(pointLights[i], -vViewPosition, L); ${lit('L.direction', 'L.color')} }
      #endif
      #if NUM_HEMI_LIGHTS > 0
      outgoingLight += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 * dot(wn, hemisphereLights[0].direction * mat3(viewMatrix)) + 0.5) * al;
      #endif
      #ifdef USE_ENVMAP
      outgoingLight += envMapIntensity * texture2D(uEn, wn.xz * 0.5 + 0.5).rgb * (diffuseColor.rgb * ${(1 - sky).toFixed(5)} + ${sky.toFixed(5)});
      #endif
      ` + f.slice(j);
};
function mapSandEnv() { if (MAP_LITE) matteEnv(renderer, scene.environment);   // 霧面的東西也要（js/matte-light.js）
  if (MAP_LITE && MAPX.env) for (const U of [MAPX.sandU, MAPX.seaU]) if (U) U.uEn.value = mapEnvUp(MAPX.env); }   // 材質、天空光誰先好都可以
function mapSandMat(sand) {
  if (MAPX.sandMat) return MAPX.sandMat;
  const m = new THREE.MeshStandardMaterial({ map: sand.map, normalMap: sand.nor, normalScale: new THREE.Vector2(0.75, 0.75), vertexColors: true, roughness: 0.96, envMapIntensity: 0.3 });
  const U = { uHF: { value: HF.tex }, uHT: { value: MAPX.htTex || (MAPX.htTex = hfTileTex()) }, uHFb: { value: new THREE.Vector4(HF.x0, HF.z0, 1 / (HF.W * HF.res), 1 / (HF.H * HF.res)) }, uLn: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uLnW: { value: 0.06 } };
  MAPX.sandU = U;
  /* 12-17 使用者「怎麼讓手機更不燙」選「球場裡看不出差別的東西再簡化」：沙地每個像素都要往太陽方向看 8 次有沒有被坑邊擋住（約 26 次讀貼圖），
     沙子占沙灘畫面大半 → 12-24 先算好放進圖裡（hgFill），畫的時候讀 1 次；手機坑影、起伏的光影只畫到 28 m（電腦 40 m，手機上遠處的坑本來就小到看不清） */
  const SN = MAPX.kind === 'snow';
  if (SN) { m.roughness = 0.82; m.envMapIntensity = 0.45; m.normalScale.set(0.6, 0.6); }
  // 12-29 手機不燙（樣子不變，跟舊的最多差 1 個色階）：場外坑、三米線用到才算；天空光查小圖；貼圖方向固定、不用每一點重算
  U.uEn = { value: null }; U.uLP = { value: [0, 1].map(() => new THREE.Vector4(1e4, 1e4, 1, 0)) }; U.uLq = { value: new THREE.Vector3(3, 4.8, 200) };
  m.customProgramCacheKey = () => 'mapSand' + (MAP_LITE ? '8L' : '4') + (SN ? 'S' : '');
  m.onBeforeCompile = (sh) => {   // 高度 → 斜度改法線（光影）＋往太陽方向看有沒有被坑邊擋住（坑裡的影子，像照片那樣）
    Object.assign(sh.uniforms, U);
    const TF = (w) => `(1.0 - smoothstep(22.0, 38.0, length(${w}))) * smoothstep(1.0, 5.0, shoreD(${w})) * 0.6`;   // 12-22 場外的坑淡一點、只到球場附近（遠處的沙不是滿地坑洞）
    const SH = SN ? 'float shoreD(vec2 p) { return 99.0; }' : MAP_SHORE_GLSL;
    sh.vertexShader = 'varying vec2 vSW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    if (MAP_LITE) sh.vertexShader = `varying vec3 vNw${SN ? ', vWp' : ''};\nvarying float vTf;\n${SH}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vNw = normalize(mat3(modelMatrix) * normal); ${SN ? 'vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;' : ''}`).replace('vSW = (modelMatrix * vec4(transformed, 1.0)).xz;', (x) => x + ` vTf = ${TF('vSW')};`);
    sh.fragmentShader = `uniform sampler2D uHF;
uniform sampler2D uHT;
uniform vec4 uHFb;
uniform vec4 uLn[4];
uniform float uLnW;
varying vec2 vSW;
${MAP_LITE ? `uniform vec4 uLP[2];
uniform vec3 uLq;
float lnPair(vec2 p, vec4 l) { p -= l.xy; vec2 q = vec2(abs(dot(p, l.zw)) - uLq.x, max(abs(p.x * l.w - p.y * l.z) - uLq.y, 0.0)); return dot(q, q); }   // 離一對三米線多遠（平方）` : `float lnDist(vec2 p, vec4 l) { vec2 a = l.xy, b = l.zw, ab = b - a; float L2 = dot(ab, ab); if (L2 < 1e-4) return 1e3; float t = clamp(dot(p - a, ab) / L2, 0.0, 1.0); return length(p - a - ab * t); }`}
${MAP_LITE ? '' : SH}
// 這一點的沙面：左右斜度、前後斜度、坑影、高低（公尺）。場地附近用會變的那張，外面用重複鋪的踩痕圖（tf＝外面要不要有坑：太遠、靠海的不要）
vec4 sandAt(vec2 w${MAP_LITE ? '' : ', vec2 gx, vec2 gy, float tf'}) {
  vec2 uv = (w - uHFb.xy) * uHFb.zw, ed = min(uv, 1.0 - uv);
  float e = smoothstep(0.0, 0.05, min(ed.x, ed.y)); vec4 a = vec4(0.0);
  const vec4 K = vec4(${(2 * HG_MAX).toFixed(1)}, ${(2 * HG_MAX).toFixed(1)}, 1.0, ${HF.span.toFixed(3)}), B = vec4(${(-HG_MAX).toFixed(1)}, ${(-HG_MAX).toFixed(1)}, 0.0, ${HF.lo.toFixed(3)});
  if (e > 0.0) a = ${MAP_LITE ? 'texture(uHF, uv, -1.737)' : 'textureGrad(uHF, uv, gx * uHFb.zw, gy * uHFb.zw)'} * K + B;
  if (e >= 1.0) return a;   // 12-17 球場附近外面那張用不到，不白讀
  ${MAP_LITE ? 'float tf = vTf;' : ''}
  if (tf <= 0.0) return a * e;
  const float T = ${(1 / HT_SIZE).toFixed(6)};
  return mix((${MAP_LITE ? 'texture(uHT, w * T, -1.737)' : 'textureGrad(uHT, w * T, gx * T, gy * T)'} * K + B) * vec4(tf, tf, tf / ${HT_TALL.toFixed(1)}, tf), a, e);
}
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${MAP_LITE ? '' : 'vec2 hGx = dFdx(vSW) * 0.3, hGy = dFdy(vSW) * 0.3;'}   // 取清楚一點的那層（斜著看遠處不會糊掉）；手機讀圖時往清楚的那層偏 log2(0.3)，一樣的意思、讀得比較快
      float hCam = length(vSW - cameraPosition.xz), ${MAP_LITE ? '' : `hTf = ${TF('vSW')}, `}hNear = 1.0 - smoothstep(${MAP_LITE ? '10.0, 28.0' : '14.0, 40.0'}, hCam);
      vec4 sS = sandAt(vSW${MAP_LITE ? '' : ', hGx, hGy, hTf'}); float hC = sS.w;
      { float sh = ${SN && MAP_LITE ? 'smoothstep(0.004, 0.05, -hC) * 0.75' /* 手機雪地：凹越深越藍（雪坑本來就是藍藍的） */ : 'sS.z'};
        ${SN ? `sh = max(sh, smoothstep(0.01, 0.06, -hC) * 0.55);   // 雪：深的坑底照不到光，偏藍
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.74, 0.95), sh * max(hNear, 0.5) * 0.85) * (1.0 + clamp(hC * 2.0, -0.08, 0.03));` : `diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.7, 0.84), sh * hNear * 0.8) * (1.0 + clamp(hC * 3.0, -0.12, 0.04));`}
        ${MAP_LITE ? `float l2 = lnPair(vSW, uLP[0]);
        #ifdef SAND_LN2
        l2 = min(l2, lnPair(vSW, uLP[1]));
        #endif` : 'float ld = min(min(lnDist(vSW, uLn[0]), lnDist(vSW, uLn[1])), min(lnDist(vSW, uLn[2]), lnDist(vSW, uLn[3])));'}
        diffuseColor.rgb *= mix(vec3(1.0), ${SN ? 'vec3(0.8, 0.86, 0.97)' : 'vec3(0.72, 0.66, 0.58)'}, ${MAP_LITE ? 'exp(-l2 * uLq.z)' : 'exp(-pow(ld / (uLnW * 1.1), 2.0))'}); }`)
      .replace('#include <opaque_fragment>', `{ float gq = 1.0 - diffuseColor.a; if (gq > 0.1) { vec3 gv = normalize(cameraPosition - vec3(vSW.x, 0.0, vSW.y));   // 一粒一粒閃：每一粒朝的方向不同，走動時亮的換別粒；遠處縮小圖混在一起自己就沒了
        outgoingLight += vec3(${SN ? '0.85, 0.95, 1.1' : '1.0, 0.92, 0.75'}) * pow(max(0.0, sin(gq * 300.0 + dot(gv, vec3(37.0, 23.0, 41.0)))), 10.0) * ${SN ? '1.5' : '0.8'}; } }
      #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 hg = vec3(-sS.x, 0.0, -sS.y) * 2.2 * (0.4 + 0.6 * hNear);
        normal = normalize(normal + mat3(viewMatrix) * hg); }`);
    if (MAP_LITE) sh.fragmentShader = sandShort(sh.fragmentShader, m, SN);
  };
  // 貼圖用世界座標鋪（大地面、場地細沙兩塊接得起來）：uv 直接算成 x／2.5、z／2.5
  MAPX.sandMat = m; mapSandEnv(); return m;
}
// 沙地、雪地只有一整塊：球場附近每 35 cm 一格（起伏、沙堆才畫得出來），往外越來越疏
// 12-25 省三角形（一塊 12 萬 → 4 萬）：最密的只留球場和自由區（以前到 24×17 公尺，坑洞、腳印是畫在表面上的、不靠格子），往外疏得快一點；
//   只做到看得到的地方——雪地 140 公尺外被遠景圖那一圈擋住；沙灘離岸 20 公尺外的海底被水蓋住（水深 0.75 公尺就看不到底）
function mapBuildGround(sand) {
  const sn = MAPX.kind === 'snow', st = MAP_LITE ? (sn ? 0.75 : 0.6) : 0.35, gr = MAP_LITE ? 1.14 : 1.09, xs = sn ? mapSeaAxis(-140, 140, -14, 14, st, gr) : mapSeaAxis(-108, 48, -14, 14, st, gr), zs = sn ? mapSeaAxis(-140, 140, -9.5, 9.5, st, gr) : mapSeaAxis(-42, 54, -19, 9.5, st, gr)   /* 手機格子大一點：腳印、球坑是畫在表面上的，不靠格子密度 */, nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), col = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = xs[i], z = zs[j]; pos.set([x, mapGroundY(x, z), z], k * 3); uv.set([x / 2.5, -z / 2.5], k * 2); mapSandColor(x, z, col, k); }
  const sunk = (i, j) => mapShoreD(xs[i], zs[j]) < -20;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { if (!sn && sunk(i, j) && sunk(i + 1, j) && sunk(i, j + 1) && sunk(i + 1, j + 1)) continue; const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, mapSandMat(sand)); o.receiveShadow = true; o.userData.noPick = true; o.userData.last = 50; o.raycast = () => {};   /* 12-29 沙、雪晚點畫：被人、道具擋住的地方不用算 */
  MAPX.gnd = { xs, zs, nx, nz, pos };
  return [o];
}
// 畫面上的沙面、雪面在 (x, z) 有多高：照地面那塊網格的三角形內插（手機格子大，跟 mapGroundY 會差幾公分），室內回 0
// 12-23 使用者「場地的地板會把噴漆跟體力圈蓋住」：貼在地上的圖照這個高度放，才不會埋進沙堆、雪堆
function mapMeshY(x, z) {
  const G = MAPX.gnd; if (!G || !mapSoft()) return 0;
  const cell = (L, v) => { let a = 0, b = L.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= v) a = m; else b = m; } return a; };
  const i = cell(G.xs, x), j = cell(G.zs, z), y = (p, q) => G.pos[(q * G.nx + p) * 3 + 1];
  const u = clamp((x - G.xs[i]) / (G.xs[i + 1] - G.xs[i]), 0, 1), v = clamp((z - G.zs[j]) / (G.zs[j + 1] - G.zs[j]), 0, 1), b = y(i + 1, j), c = y(i, j + 1);
  if (u + v <= 1) { const a = y(i, j); return a + (b - a) * u + (c - a) * v; }
  const d = y(i + 1, j + 1); return d + (c - d) * (1 - u) + (b - d) * (1 - v);
}
// 平的圈圈（半徑 r）放在沙面、雪面上：照圈圈底下的斜度傾斜，再抬到整圈都露出來；室內照舊平放在 y0
const _mlUp = new THREE.Vector3(0, 1, 0), _mlN = new THREE.Vector3();
function mapLayFlat(o, x, z, r, y0) {
  if (!mapSoft() || !MAPX.gnd) { o.position.set(x, MAPX.kind === 'paddy' ? y0 + PADDY_WY : y0, z); o.quaternion.identity(); return; }
  const h = []; let m = 0, a = 0, b = 0, up = 0;
  for (let k = 0; k < 12; k++) { const c = Math.cos(k * Math.PI / 6), s = Math.sin(k * Math.PI / 6), y = mapMeshY(x + c * r, z + s * r); h.push([c, s, y]); m += y / 12; a += y * c / 6; b += y * s / 6; }
  for (const [c, s, y] of h) up = Math.max(up, y - m - a * c - b * s);
  up = Math.max(up, mapMeshY(x, z) - m);
  o.position.set(x, m + up + 0.03, z); o.quaternion.setFromUnitVectors(_mlUp, _mlN.set(-a / r, 1, -b / r).normalize());
}
// 海（使用者：「海不夠逼真」）：浪跟海岸線平行、一波一波往岸上推（約 7 秒一波），靠岸變高、碎成白浪，最後薄薄一層沖上沙灘再退回去；
//   水越淺越透明（看得到底下的沙）、越深越藍；天空倒影、太陽反光照材質算；浪頂薄的地方透光偏綠
function mapFoamTex() {
  const N = 256, h = mapTileNoise(N, [[8, 0.5], [32, 0.35], [128, 0.15]], 81), cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'), img = c.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const v = Math.max(0, Math.min(1, (h[i] - 0.42) * 4)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// 海的格子：靠近球場的地方每 1.25 m 一格（浪才畫得出形狀），往外越來越疏（12-25 一片 10.6 萬 → 4 萬多個三角形）
function mapSeaAxis(lo, hi, a, b, step, grow) {
  const v = []; for (let x = a; x <= b + 1e-6; x += step) v.push(x);
  let d = step, x = a; while (x > lo) { d *= grow; x -= d; v.unshift(Math.max(lo, x)); }
  d = step; x = v[v.length - 1]; while (x < hi) { d *= grow; x += d; v.push(Math.min(hi, x)); }
  return v;
}
// 下面這段 GLSL 跟 mapShoreD／mapGroundY 是同一套算法（改一邊要改另一邊）
const MAP_SHORE_GLSL = `float shoreBox(vec2 q) { return -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${MAP_SHORE_R.toFixed(2)}); }
float shoreD(vec2 p) { float a = shoreBox(vec2(abs(p.x) - ${(MAP_SHORE_X - MAP_SHORE_R).toFixed(2)}, ${(MAP_SHORE0 + MAP_SHORE_R).toFixed(2)} - p.y)), b = shoreBox(vec2(p.x - ${(MAP_SHORE_BX - MAP_SHORE_R).toFixed(2)}, ${(MAP_SHORE_BZ + MAP_SHORE_R).toFixed(2)} - p.y));
  float h = max(${MAP_SHORE_K.toFixed(2)} - abs(a - b), 0.0) / ${MAP_SHORE_K.toFixed(2)}, u = max(a, b) + h * h * ${(MAP_SHORE_K * 0.25).toFixed(2)};
  float c = min(${MAP_SHORE_FZ.toFixed(2)} - p.y, p.x - (${MAP_SHORE_FX.toFixed(2)})), h2 = max(${MAP_SHORE_K.toFixed(2)} - abs(u - c), 0.0) / ${MAP_SHORE_K.toFixed(2)}; return min(u, c) - h2 * h2 * ${(MAP_SHORE_K * 0.25).toFixed(2)}; }`;
const MAP_SEA_GLSL = `
uniform float uT;
const float SEA = ${MAP_SEA_Y.toFixed(3)};
${MAP_SHORE_GLSL}
float bedY(float d) { return SEA + 0.03 + d * (d < 0.0 ? 0.08 : 0.045); }
float along(vec2 p) { float s = p.x + p.y; return 0.035 * sin(s * 0.083) + 0.025 * sin(s * 0.21 + 1.3); }
float swellQ(vec2 p, float d) { return fract(d / 26.0 - uT / 7.0 + along(p)); }   // 0＝浪頂；隨時間往岸邊走
float crest(float q) { return pow(0.5 + 0.5 * cos(6.2832 * q), 3.0); }
float runup(vec2 p, float ph) {   // 這一刻水沖上沙灘到多遠（m，0＝平常的水邊）：浪一到很快沖上來、再慢慢退
  float up = ph < 0.2 ? smoothstep(0.0, 0.2, ph) : 1.0 - smoothstep(0.2, 0.95, ph);
  return -0.8 + 3.6 * up * (0.7 + 0.3 * sin(uT * 0.23 + (p.x + p.y) * 0.04));
}
float seaHq(vec2 p, float d, float c, float ph) {   // d＝離岸多遠、c＝浪頂、ph＝沖上沙灘的時間點：先算好的直接給，不重算
  float amp = mix(0.16, 0.34, smoothstep(-45.0, -8.0, d)) * (1.0 - 0.75 * smoothstep(-7.0, -1.5, d));   // 靠岸變高、碎掉就變矮
  float y = SEA + amp * (c - 0.3)
    + 0.035 * sin(dot(p, vec2(0.61, 0.33)) + uT * 2.1) + 0.025 * sin(dot(p, vec2(-0.43, 0.71)) + uT * 2.7) + 0.05 * sin(dot(p, vec2(0.05, 0.12)) - uT * 0.9);
  float lvl = bedY(runup(p, ph)) + 0.004;   // 沖上沙灘的那層水：水面是平的，水邊自然停在沙面跟它一樣高的地方
  y = mix(y, max(y, lvl), smoothstep(-7.0, -1.0, d));
  return mix(y, lvl, smoothstep(-1.0, 0.5, d));
}
float seaH(vec2 p) { float d = shoreD(p), al = along(p); return seaHq(p, d, crest(fract(d / 26.0 - uT / 7.0 + al)), fract(uT / 7.0 - al - 0.12)); }`;
// 12-30 手機不燙：離岸 13 公尺外水深超過 0.75 公尺，本來就完全不透明，也沒有碎浪、沒有沖上沙灘的泡沫（算出來都是 0）→ 另外一塊用不透明畫，省掉那些算式和它後面的天空；樣子不變
//   改浪高、海底斜度、碎浪的範圍時要重算這個數（tests/verify-floor-material.cjs 會擋）
const SEA_OUT = -13;
// 海面的小波紋：兩層疊著、往不同方向慢慢流（一秒十公分左右），泡沫的地方壓平。12-30 使用者「照建議」修：以前換 three 那句沒對上，一直是停住的單層
//   電腦、手機共用這一句；兩層直接平均就好，後面本來就會變回長度 1；乘 1.4＝平均後會變平滑，補回跟以前單層一樣的深淺
const SEA_RIPPLE = '( texture2D( normalMap, vNormalMapUv + uT * vec2( 0.010, -0.016 ) ).xyz + texture2D( normalMap, vNormalMapUv * 1.63 + uT * vec2( -0.013, 0.007 ) ).xyz - 1.0 ) * vec3( vec2( 1.4 - 1.12 * gFoam ), 1.0 )';
// 海的光照也跟沙地一樣直接在世界座標算（sandShort 的說明）：公式照 three 的，只是海是灰階反光、沒有金屬，很多向量運算變成一個數字
const seaShort = (f) => {
  const i = f.indexOf('#include <roughnessmap_fragment>'), j = f.indexOf('#include <opaque_fragment>'); if (i < 0 || j < i) throw new Error('海的短算式對不上 three 的材質');
  const lit = (dir, col) => `{ vec3 sd = ${dir} * mat3(viewMatrix); float nl = dot(wn, sd), c2 = max(2.0 + 2.0 * dot(wv, sd), 1e-6), vh = 0.5 * sqrt(c2), nh = max(nl + nv, 0.0); nl = saturate(nl); nh = min(nh * nh / c2, 1.0); float dn = nh * (a2 - 1.0) + 1.0;
        outgoingLight += nl * ${col} * (lam + (0.04 + 0.96 * exp2((-5.55473 * vh - 6.98316) * vh)) * 0.5 / max(nl * sqrt(a2 + (1.0 - a2) * nc * nc) + nc * sqrt(a2 + (1.0 - a2) * nl * nl), 1e-6) * RECIPROCAL_PI * a2 / (dn * dn)); }`;
  return 'varying vec3 vNw;\nuniform sampler2D uEn;\n' + f.slice(0, i) + `vec3 mn = ${SEA_RIPPLE}; mn.xy *= normalScale;
      vec3 wg = normalize(vNw), tx = normalize(vec3(1.0, 0.0, 0.0) - wg * wg.x), wn = normalize(tx * mn.x + cross(wg, tx) * mn.y + wg * mn.z), wv = normalize(cameraPosition - vec3(vXZ.x, vSY, vXZ.y)), gn = normalize(vNormal), gd = max(abs(dFdx(gn)), abs(dFdy(gn)));
      float ro = min(mix(0.06, 0.85, gFoam) + max(max(gd.x, gd.y), gd.z), 1.0), a2 = ro * ro * ro * ro, nv = dot(wn, wv), nc = saturate(nv);
      vec3 lam = diffuseColor.rgb * RECIPROCAL_PI, outgoingLight = ambientLightColor * lam, rv = reflect(-wv, wn);
      #if NUM_DIR_LIGHTS > 0
      for (int i = 0; i < NUM_DIR_LIGHTS; i++) ${lit('directionalLights[i].direction', 'directionalLights[i].color')}
      #endif
      #if NUM_POINT_LIGHTS > 0
      for (int i = 0; i < NUM_POINT_LIGHTS; i++) { IncidentLight L; getPointLightInfo(pointLights[i], -vViewPosition, L); ${lit('L.direction', 'L.color')} }
      #endif
      #if NUM_HEMI_LIGHTS > 0
      outgoingLight += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, 0.5 * dot(wn, hemisphereLights[0].direction * mat3(viewMatrix)) + 0.5) * lam;
      #endif
      #ifdef USE_ENVMAP
      { vec3 ir = envMapIntensity * texture2D(uEn, wn.xz * 0.5 + 0.5).rgb, ra = ro > 0.6 ? ir : envMapIntensity * textureCubeUV(envMap, normalize(mix(rv, wn, ro * ro)), ro).rgb;
        float x = 1.0 - ro, dq = min(x * x, exp2(-9.28 * nc)) * x + 0.0425 - 0.0275 * ro, fa = 1.04 - 0.572 * ro - 1.04 * dq, fb = 1.04 * dq + 0.022 * ro - 0.04, si = 0.04 * fa + fb, em = 1.0 - fa - fb, mu = si * 0.085714 / (1.0 - em * 0.085714) * em;
        outgoingLight += ra * si + ir * (mu + diffuseColor.rgb * (1.0 - si - mu)); }
      #endif
      { float sd = max(dot(rv, uSunV * mat3(viewMatrix)), 0.0);   // 太陽在浪上的反光，一閃一閃
        outgoingLight += (vec3(1.0, 0.84, 0.6) * pow(sd, 300.0) * 7.0 + vec3(1.0, 0.72, 0.45) * pow(sd, 40.0) * 0.6) * (1.0 - gFoam); }
      ` + f.slice(j);
};
function mapBuildSea() {
  const st = MAP_LITE ? 1.7 : 1.25, gr = MAP_LITE ? 1.11 : 1.09, xs = mapSeaAxis(-700, 700, -36, 36, st, gr), zs = mapSeaAxis(-900, 300, -45, 35, st, gr), nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), nor = new Float32Array(nx * nz * 3), idx = [], out = [], D = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; pos.set([xs[i], MAP_SEA_Y, zs[j]], k * 3); uv.set([xs[i] / 7, -zs[j] / 7], k * 2); nor[k * 3 + 1] = 1; D[k] = mapShoreD(xs[i], zs[j]); }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    if (Math.min(D[a], D[b], D[c], D[d]) > 6) continue;   // 整格都在岸上（水沖不到）就不要
    (MAP_LITE && Math.max(D[a], D[b], D[c], D[d]) < SEA_OUT ? out : idx).push(a, c, b, b, c, d);
  }
  const at = [['position', pos, 3], ['uv', uv, 2], ['normal', nor, 3]].map(([n, v, k]) => [n, new THREE.BufferAttribute(v, k)]);
  const geoOf = (ix) => { const geo = new THREE.BufferGeometry(); for (const [n, v] of at) geo.setAttribute(n, v); geo.setIndex(ix); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -200), 1200); return geo; };
  const nm = mapWaveTex(), U = { uT: { value: 0 }, uFoam: { value: mapFoamTex() }, uSunV: { value: new THREE.Vector3() }, uEn: { value: null } };
  const mk = (far) => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: !far, roughness: 0.06, metalness: 0, normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.3 });   // 天空倒影太強海會變灰白
  // 12-29 手機不燙：岸邊距離、浪的位置以前在每一點重算三次 → 算一次大家用（結果一樣）；天空光、貼圖方向跟沙地用同一個省法
  m.customProgramCacheKey = () => MAP_LITE ? 'mapSea6L' + (far ? 'F' : '') : 'mapSea3';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = MAP_SEA_GLSL + '\nvarying vec2 vXZ;\nvarying float vSY;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `vec2 p0 = position.xz; const float e = 0.4;
      vec3 objectNormal = normalize(vec3((seaH(p0 - vec2(e, 0.0)) - seaH(p0 + vec2(e, 0.0))) / (2.0 * e), 1.0, (seaH(p0 - vec2(0.0, e)) - seaH(p0 + vec2(0.0, e))) / (2.0 * e)));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position); transformed.y = vSY = seaH(p0); vXZ = p0;')
      .replace('#include <project_vertex>', far ? `#include <project_vertex>\n  gl_Position.z += projectionMatrix[3][2] * max(0.0, length(mvPosition.xyz) / ${(MAP_FAR.beach.R - 60).toFixed(1)} - 1.0);` : '#include <project_vertex>');   // 海伸得比天空那顆球遠：深度算成在天空前面，海平線才不會被天空蓋掉
    sh.fragmentShader = MAP_SEA_GLSL + '\nuniform sampler2D uFoam;\nuniform vec3 uSunV;\nvarying vec2 vXZ;\nvarying float vSY;\nfloat gFoam = 0.0;\n' + sh.fragmentShader
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n\tmapN.xy', SEA_RIPPLE + ';\n\tmapN.xy'))
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${far ? 'float d = shoreD(vXZ), c = crest(swellQ(vXZ, d)), depth = vSY - bedY(d);' : MAP_LITE ? `float d = shoreD(vXZ), al = along(vXZ), q = fract(d / 26.0 - uT / 7.0 + al), c = crest(q), ph = fract(uT / 7.0 - al - 0.12), sY = seaHq(vXZ, d, c, ph), depth = sY - bedY(d);` : 'float d = shoreD(vXZ), q = swellQ(vXZ, d), sY = seaH(vXZ), depth = sY - bedY(d), c = crest(q);'}
      vec3 wc = mix(vec3(0.1, 0.8, 0.72), vec3(0.0, 0.58, 0.68), smoothstep(0.0, 1.6, depth));   // 照片：白沙底的淺水亮青綠、往外變藍綠、遠處深藍   // 水本身很少散射光：顏色要暗，亮的部分靠天空倒影
      wc = mix(wc, vec3(0.0, 0.25, 0.55), smoothstep(2.5, 9.0, depth));
      ${far ? '' : `float brk = smoothstep(-11.0, -6.0, d) * (1.0 - smoothstep(-1.5, 0.0, d));`}
      wc += vec3(0.03, 0.14, 0.11) * c * ${far ? '' : '(1.0 - brk) * '}smoothstep(-70.0, -8.0, d);   // 浪頂薄、背光透綠
      float fp = texture2D(uFoam, vXZ * 0.16 + vec2(uT * 0.012, uT * 0.004)).r${far ? ';' : `, fp2 = texture2D(uFoam, vXZ * 0.43 - vec2(uT * 0.02, 0.0)).r;
      float fb = brk * (smoothstep(0.62, 0.99, q) + 1.2 * exp(-pow(q * 12.0, 2.0)));   // 碎浪：浪頂＋後面拖一片白
      fb *= smoothstep(0.05, 0.5, fp + 0.5 * fb);
      float edge = (1.0 - smoothstep(0.004, 0.045, depth)) * smoothstep(-2.5, -0.5, d);   // 沖上來那層水的最前緣
      ${MAP_LITE ? '' : 'float ph = fract(uT / 7.0 - along(vXZ) - 0.12);'}
      float lace = smoothstep(0.5, 0.72, fp2) * smoothstep(-3.0, 0.0, d) * (ph > 0.2 ? 0.75 : 0.35);`}   // 退下去時留下的網狀泡沫
      float cap = smoothstep(0.93, 1.0, c) * smoothstep(0.62, 0.85, fp) * 0.45 * (1.0 - smoothstep(-16.0, -10.0, d));   // 外海零星白頭浪
      gFoam = ${far ? 'cap' : 'clamp(fb + edge * 0.9 * (0.6 + 0.4 * fp2) + lace * smoothstep(0.0, 0.02, depth) + cap, 0.0, 1.0)'};
      diffuseColor.rgb = mix(wc, vec3(0.93, 0.96, 0.96), gFoam);
      ${far ? '' : 'diffuseColor.a = max(mix(0.22, 1.0, smoothstep(0.0, 0.75, depth)), gFoam * 0.95);'}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.85, gFoam);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 rv = reflect(-normalize(vViewPosition), normal); float sd = max(dot(rv, uSunV), 0.0);   // 太陽在浪上的反光，一閃一閃
        totalEmissiveRadiance += (vec3(1.0, 0.84, 0.6) * pow(sd, 300.0) * 7.0 + vec3(1.0, 0.72, 0.45) * pow(sd, 40.0) * 0.6) * (1.0 - gFoam); }`);
    if (MAP_LITE) { sh.fragmentShader = seaShort(sh.fragmentShader); sh.vertexShader = 'varying vec3 vNw;\n' + sh.vertexShader.replace('vXZ = p0;', 'vXZ = p0; vNw = objectNormal;'); }
  };
  return m; };
  const mesh = (ix, far) => { const o = new THREE.Mesh(geoOf(ix), mk(far)); o.receiveShadow = true; o.raycast = () => {}; if (far) o.userData.last = 49; else o.renderOrder = -1; return o; };   // 外海比海底的沙、天空早畫：被它蓋住的不用算
  MAPX.sea = nm; MAPX.seaU = U; mapSandEnv();
  return out.length ? [mesh(idx, false), mesh(out, true)] : [mesh(idx, false)];
}
// 棕櫚樹：一棵彎的樹幹（一節一節）＋一圈下垂的葉子＋椰子；兩種彎法，全部用 InstancedMesh 畫
// 12-22 使用者「棕梠樹 沙灘 還有地上的草 都不寫實」：樹幹灰褐色、底部粗一點（不再兩色一節一節的條紋），頂端一圈枯掉的葉柄、垂下來的枯葉，
//   一串椰子；葉子分上下兩層：上層往上翹、下層往下垂（真的椰子樹就是這樣一把散開）。全部還是一棵一個形狀（InstancedMesh），畫圖指令不變
function mapPalmGeo(lean, h, pw = 2, seed = 1) {
  const trunk = [], leaves = [], seg = 12, up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), r = rnd32(500 + seed), C = new THREE.Color();
  const at = (t) => new THREE.Vector3(lean * Math.pow(t, pw), h * t, 0), rad = (t) => 0.19 - 0.05 * t + 0.13 * Math.pow(1 - t, 7);
  {   // 12-25 樹幹：一根連續的彎管子（以前十二節疊起來，看得到一節一節），貼真的樹皮（一圈圈葉痕、直的細裂紋）
    const N = 9, P = [], U = [], K = [], I = []; let L = 0;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = at(t), dir = at(Math.min(1, t + 0.02)).sub(at(Math.max(0, t - 0.02))).normalize(), w = rad(t) * (0.97 + 0.06 * r()); if (i) L += a.distanceTo(at((i - 1) / seg));
      C.set('#8A7D6C').lerp(new THREE.Color('#A8977A'), t); q.setFromUnitVectors(up, dir);
      for (let k = 0; k <= N; k++) { const g = (k / N) * Math.PI * 2, v = new THREE.Vector3(Math.cos(g) * w, 0, Math.sin(g) * w).applyQuaternion(q).add(a); P.push(v.x, v.y, v.z); U.push(k / N, L / 1.5); K.push(C.r, C.g, C.b); if (i && k) { const e = i * (N + 1) + k, f = e - N - 1; I.push(f - 1, e - 1, e, f - 1, e, f); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); trunk.push(g.toNonIndexed());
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
  for (const g of trunk) if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.05), 2));   // 椰子、枯葉不貼樹皮（整片用同一點的顏色）
  // 12-25 葉子：一片一片照真的椰子葉算好的圖（tools/map-art/palm.py；左半青的、右半有點老的）。往四面八方長：上面幾片往上再彎下來、中間橫著、下面垂著
  const n = 20, rows = 8;
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n, ang = k * 2.39996 + (r() - 0.5) * 0.3, Lk = (3.7 - 0.9 * Math.abs(f - 0.55)) * (0.9 + r() * 0.2), e0 = 1.25 - 1.75 * f + (r() - 0.5) * 0.16, bend = 0.95 + 0.35 * r() - 0.35 * f, old = f > 0.72, twist = (r() - 0.5) * 0.7;
    const pos = [], uv = [], nor = [], idx = []; let x = 0.05, y = 0;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, e = e0 - bend * Math.pow(t, 1.25) * 1.25, w = Lk * 0.175, tw = twist * t; if (j) { x += Math.cos(e) * Lk / rows; y += Math.sin(e) * Lk / rows; }
      for (const s of [-1, 0, 1]) {   // 中間高、兩邊的小葉往下垂
        const sag = s ? -w * (0.42 + 0.35 * t) : 0, c = Math.cos(tw * 0.6), sn = Math.sin(tw * 0.6); pos.push(x - Math.sin(e) * sag, y + Math.cos(e) * sag + s * w * sn, s * w * 0.88 * c); uv.push((old ? 0.75 : 0.25) + s * 0.24, 0.02 + t * 0.95);
        const nv = new THREE.Vector3(-Math.sin(e) * 0.6 + 0.2, Math.cos(e) * 0.6 + 0.5, s * 0.45).normalize(); nor.push(nv.x, nv.y, nv.z);
      }
    }
    for (let j = 0; j < rows; j++) for (let s = 0; s < 2; s++) { const a = j * 3 + s, b = a + 1, c = a + 3, d = a + 4; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.applyMatrix4(mapM4(T.x, T.y - 0.05, T.z, ang)); leaves.push(g);
  }
  return { trunk: mergeGeometries(trunk, false), leaves: mergeGeometries(leaves, false) };
}
const PALM_TOP = [[1.6, 7.2], [-1.1, 8.6], [2.6, 6.2], [6.2, 6.4]];   // 四種樹的樹頂在哪（歪多少、多高，跟 mapBuildPalms 的 mapPalmGeo 一樣）
function mapPalmSh(x, z, m, [lean, h]) {   // 樹葉一大片很淡的影子（樹幹腳下那塊畫在樹根的沙堆上；沒有樹幹的長影子）
  const e = m.elements, s = Math.hypot(e[0], e[1], e[2]); if (Math.hypot(x, z) > 48) return;
  PALM_AT.push([x, z, s]); mapShSpot(x + (e[0] * lean + e[4] * h) * 0.8, z + (e[2] * lean + e[6] * h) * 0.8, 1.5 * s, 1.3, 1.4, 0.2); MAPX.sh.at(-1).push(0.2);   /* 抬高 20 公分：蓋在樹根的沙堆上面 */
}
// 2027-01-02 樹像浮在沙上（樹幹底部一刀切平）→ 每棵樹根堆一小圈沙、把樹幹底蓋住，越靠近樹幹越暗、背太陽那邊再暗一點。
//   用沙地自己的材質和顏色（邊緣接進沙面看不到接縫），全部合成一件、不加圖；手機每棵面數少一半
const PALM_AT = [];
function mapPalmSand() {
  const P = [], U = [], K = [], I = [], c = [], n = MAP_LITE ? 9 : 16, sl = Math.hypot(MAP_SUN.x, MAP_SUN.z);
  for (const [x, z, s] of PALM_AT.splice(0)) [[0.27, 0.19, 0.3], [0.42, 0.14, 0.52], [0.72, 0.06, 0.86], [1.15, -0.03, 1]].forEach(([r, h, k], j) => {
    for (let i = 0; i <= n; i++) {
      const a = i % n / n * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), q = r * s * (1 + j * 0.3 * (mapVN(x + u * 1.5, z + v * 1.5) - 0.5)), X = x + u * q, Z = z + v * q, b = P.length / 3;
      mapSandColor(X, Z, c, 0); const d = k * (1 - (1 - k) * 0.5 * Math.max(0, -(u * MAP_SUN.x + v * MAP_SUN.z) / sl));
      P.push(X, mapMeshY(X, Z) + h * s, Z); U.push(X / 2.5, -Z / 2.5); K.push(c[0] * d, c[1] * d, c[2] * d); if (i && j) { const t = b - n - 1; I.push(t - 1, t, b - 1, t, b, b - 1); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals();
  const o = new THREE.Mesh(g, MAPX.sandMat); o.receiveShadow = true; o.userData.noPick = true; o.userData.last = 49; o.raycast = () => {}; return o;
}
function mapBuildPalms() {
  const spots = [];
  for (const [cx, cz, n] of [[-13, 19.5, 2], [9, 20, 2]]) for (let k = 0; k < n; k++) spots.push([cx + Math.cos(k * 2.2 + cx) * 1.6 * (k > 0), cz + Math.sin(k * 2.2 + cx) * 1.3 * (k > 0)]);   // 12-22 一叢一叢（2～3 棵），不再排成一整排
  for (const s of [-1, 1]) for (const [dx, z] of [[27, -9], [29, 8], [36, 12], [40, -14]]) spots.push([s * dx + Math.sin(z) * 0.8, z]);
  for (const [x, z] of [[-12, 31], [18, 29], [-26, 27], [-40, 25.5], [44, 20], [-66, 19]]) spots.push([x, z]);   // 12-22 少一半
  for (let i = spots.length - 1; i >= 0; i--) { const [x, z] = spots[i]; if (mapShoreD(x, z) < 4 || MAP_FLAT.some(([cx, cz, rx, rz]) => Math.hypot((x - cx) / rx, (z - cz) / rz) < 1.35)) spots.splice(i, 1); }   // 海裡、浪打得到的地方、吧台和小屋那邊不種
  const vars = [mapPalmGeo(1.6, 7.2, 2, 1), mapPalmGeo(-1.1, 8.6, 2, 2), mapPalmGeo(2.6, 6.2, 1.6, 3)], bark = mapBeachImg('bark'), tm = new THREE.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.95, envMapIntensity: 0.5 }); bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.anisotropy = 4;
  const leaf = mapBeachImg('palm'), lm = new THREE.MeshStandardMaterial({ map: leaf, color: new THREE.Color(0.8, 0.92, 0.6), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.25, emissiveMap: leaf, emissive: new THREE.Color(0.16, 0.18, 0.08) }); leaf.anisotropy = 4;   // 自己亮一點點＝陽光從葉子背面透過來
  const out = [];
  vars.forEach((v, vi) => {
    const mine = spots.filter((_, i) => i % 3 === vi), T = new THREE.InstancedMesh(v.trunk, tm, mine.length), Lf = new THREE.InstancedMesh(v.leaves, lm, mine.length);
    mine.forEach(([x, z], i) => { const m = mapM4(x, mapGroundY(x, z) - 0.1, z, mapHash(i * 7 + vi, 3) * Math.PI * 2, 0, 0, 0.72 + mapHash(i, vi + 9) * 0.6); T.setMatrixAt(i, m); Lf.setMatrixAt(i, m); mapPalmSh(x, z, m, PALM_TOP[vi]); });
    for (const o of [T, Lf]) { o.castShadow = o === Lf; o.receiveShadow = true; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }   // 樹幹不投影：太陽低，細長樹幹的影子是一條條直線劃過球場（12-11 使用者：不要有直的那條）；葉子照投
  });
  // 水邊幾棵往海那邊斜著長（樹幹幾乎直直斜出去，樹頂伸到沙灘上方）
  const lean = [[-47.5, 17, -0.25], [-58, 16.5, 0.1], [4, -10.6, -0.2], [12, -9.4, 0.35], [-66, 15.8, 0.3]].filter(([x, z]) => mapShoreD(x, z) > 4);
  const v = mapPalmGeo(6.2, 6.4, 1.25, 4), T = new THREE.InstancedMesh(v.trunk, tm, lean.length), Lf = new THREE.InstancedMesh(v.leaves, lm, lean.length);
  lean.forEach(([x, z, d], i) => { const sx = x < -10 ? -0.7 : 0.7, m = mapM4(x, mapGroundY(x, z) - 0.1, z, Math.atan2(0.72, sx) + d * 0.5, 0, 0, 0.95 + 0.15 * mapHash(i, 41)); T.setMatrixAt(i, m); Lf.setMatrixAt(i, m); mapPalmSh(x, z, m, PALM_TOP[3]); });
  for (const o of [T, Lf]) { o.castShadow = o === Lf; o.receiveShadow = true; o.raycast = () => {}; o.computeBoundingSphere(); out.push(o); }
  out.push(mapPalmSand()); return out;
}
// 遮陽傘、躺椅、遠方小島（12-22 看台、涼亭、營火、救生員塔都拿掉）（使用者：「不用圍起來」→ 不放圍板、擋球網）
function mapBuildProps(hw, hd) {
  const P = [];
  // 遮陽傘＋躺椅（海邊）
  const r = rnd32(61);
  for (let i = 0; i < 4; i++) {   // 12-22 八支減成四支
    const x = -28 - i * 3.6 - r() * 1.2, z = MAP_SHORE_BZ + 3.6 + r() * 1.4, y = mapGroundY(x, z), cols = [['#F0532D', '#FFFFFF'], ['#15B3A3', '#FFFFFF'], ['#F7C23A', '#1C2A4A']][i % 3];
    mapCyl(P, 0.03, 0.03, 2.3, '#E9E4DA', x, y, z, 6); mapShSpot(x, z, 1.0, 0.5, 1, 0.34);
    const cone = new THREE.ConeGeometry(1.25, 0.45, 12, 1, true).toNonIndexed(); cone.translate(0, 2.25, 0);
    const pc = mapCol(cone, '#FFFFFF', mapM4(x, y, z, 0, 0.12 * (r() - 0.5))), ca = pc.attributes.color, pa = pc.attributes.position;
    for (let v = 0; v < pa.count; v += 3) { const ang = Math.atan2(pa.getZ(v) + pa.getZ(v + 1) + pa.getZ(v + 2) - 3 * z, pa.getX(v) + pa.getX(v + 1) + pa.getX(v + 2) - 3 * x), cc = new THREE.Color(cols[Math.floor((ang + Math.PI) / (Math.PI * 2) * 12) % 2]); for (let k = 0; k < 3; k++) ca.setXYZ(v + k, cc.r, cc.g, cc.b); }
    P.push(pc);
    for (const s of [-1, 1]) { const lx = x + s * 0.75, ry = (r() - 0.5) * 0.3; mapBox(P, 0.62, 0.1, 1.8, '#FFFFFF', lx, y + 0.3, z + 0.2, ry); mapBox(P, 0.62, 0.1, 0.7, '#FFFFFF', lx, y + 0.55, z + 1.25, ry, -0.9); for (const dz of [-0.75, 0.75]) mapBox(P, 0.56, 0.25, 0.05, '#B8B2A8', lx, y + 0.12, z + 0.2 + dz, ry); }
    if (i % 2 === 0) { mapBox(P, 0.9, 0.02, 1.8, ['#2BA6DE', '#F0532D', '#F7C23A', '#9B5DE5'][(i / 2) % 4], x + 2.0, mapGroundY(x + 2, z - 0.4) + 0.01, z - 0.4, 0.3 * (r() - 0.5)); mapBox(P, 0.5, 0.36, 0.34, '#2E6FD8', x - 1.9, y + 0.18, z - 0.6); mapBox(P, 0.52, 0.08, 0.36, '#FFFFFF', x - 1.9, y + 0.39, z - 0.6); }   // 浴巾、冰桶
  }
  mapBuildScenery(P);   // 12-22 靠海那側 5 個人也拿掉（使用者「室外的拿掉」「元件可以再少一點」）
  const props = new THREE.Mesh(mergeGeometries(P, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.6, side: THREE.DoubleSide }));   // 兩面都畫（旗子、帆是薄片）
  props.castShadow = props.receiveShadow = true; props.raycast = () => {};
  return [props, ...mapBuildGrass(), ...mapBuildBoats(), ...mapBuildBirds()];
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
  // 木頭棧橋伸進海裡
  { const x = -76, z0 = MAP_SHORE_BZ + 3, z1 = MAP_SHORE_BZ - 7, deck = 0.85;   // 12-22 搬到看台右手邊那塊地、縮短（不擋往端線外看的海）
    for (let z = z0; z > z1; z -= 0.3) mapBox(P, 2.6, 0.06, 0.26, (Math.round(z * 3.3) % 6) ? '#9C7D58' : '#8A6C4B', x, deck, z);
    for (let z = z0 - 1; z > z1; z -= 3) for (const s of [-1, 1]) { const by = Math.min(gy(x + s * 1.2, z), 0) - 0.4; mapCyl(P, 0.13, 0.13, deck + 0.9 - by, '#6E5539', x + s * 1.2, by, z, 8); }
    for (const s of [-1, 1]) mapBox(P, 0.07, 0.07, z0 - z1, '#7C6142', x + s * 1.25, deck + 0.85, (z0 + z1) / 2);
    mapBox(P, 0.6, 0.5, 0.6, '#E8E2D6', x + 0.8, deck + 0.28, z1 + 1.2);   // 盡頭的箱子
  }
  // 岸邊的石頭：球場那一端（x 正）、遠處左邊，有的泡在水裡
  for (const [x, z, sc, sy] of [[33, -22, 3.2, 0.8], [36.5, -19.5, 2.1, 1.0], [30.5, -25.5, 1.6, 0.9], [41, -14, 2.6, 0.7], [44, -9, 1.5, 1.1], [-86, 11.5, 3.6, 0.7], [-90, 14.5, 2.2, 1.0], [-82, 7, 1.7, 0.8]]) mapRock(P, x, z, sc, sy, Math.round(x * 13 + z));
  // 獨木舟（12-22 羽毛旗拿掉：使用者「元件可以再少一點」）
  { const b = new THREE.SphereGeometry(1, 16, 8); b.scale(0.36, 0.2, 2.1); P.push(mapCol(b, '#F28C28', mapM4(-58, gy(-58, MAP_SHORE_BZ + 2.5) + 0.06, MAP_SHORE_BZ + 2.5, 1.2))); }
  // 一排彩色海灘小屋（門朝海）＋前面的折疊椅
  for (let i = 0; i < 6; i++) {
    const x = -28 - i * 2.75, z = 20, y = gy(x, z), c = ['#F4A6A6', '#9ED8E6', '#F7D77A', '#B5E3B0', '#F5C49A', '#C9B6E8'][i];
    mapBox(P, 2.1, 2.1, 2.0, c, x, y + 1.0, z); mapShSpot(x, z, [1.05, 1.0], 0.35, 1.2, 0.42); for (let k = 0; k < 6; k++) mapBox(P, 2.12, 0.03, 2.02, '#FFFFFF', x, y + 0.2 + k * 0.33, z);   // 木板縫
    for (const s of [-1, 1]) mapBox(P, 1.25, 0.08, 2.3, '#FAFAF7', x + s * 0.55, y + 2.38, z, 0, 0); 
    { const roof = new THREE.CylinderGeometry(0.0001, 1.0, 0.75, 4, 1); roof.rotateY(Math.PI / 4); roof.scale(1.55, 1, 1.6); P.push(mapCol(roof, '#FAFAF7', mapM4(x, y + 2.45, z))); }
    mapBox(P, 0.8, 1.55, 0.05, ['#2E6FD8', '#F0532D', '#15B3A3'][i % 3], x, y + 0.8, z - 1.02); mapBox(P, 1.2, 0.12, 0.5, '#A88A64', x, y + 0.06, z - 1.3);   // 門、台階
    if (i % 2 === 0) for (const s of [-1, 1]) { const cx = x + s * 0.55, cz = z - 2.3; mapBox(P, 0.5, 0.05, 0.5, ['#F0532D', '#2BA6DE'][(i / 2 + (s > 0 ? 1 : 0)) % 2], cx, gy(cx, cz) + 0.35, cz, 0.2 * s); mapBox(P, 0.5, 0.6, 0.05, ['#F0532D', '#2BA6DE'][(i / 2 + (s > 0 ? 1 : 0)) % 2], cx, gy(cx, cz) + 0.62, cz + 0.27, 0.2 * s, -0.25); }
  }
  // 拖上岸的小漁船（斜斜躺著）＋兩支槳
  { const x = -65, z = MAP_SHORE_BZ + 2.6, y = gy(x, z);
    const hull = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hull.scale(0.8, 0.55, 2.4); P.push(mapCol(hull, '#2E6FD8', mapM4(x, y + 0.42, z, 0.9, 0, 0.18)));
    { const rim = new THREE.TorusGeometry(1, 0.05, 6, 32); rim.rotateX(Math.PI / 2); rim.scale(0.8, 1, 2.4); P.push(mapCol(rim, '#FFFFFF', mapM4(x, y + 0.43, z, 0.9, 0, 0.18))); }
    for (const dz of [-0.6, 0.5]) { const ox = Math.sin(0.9) * dz, oz = Math.cos(0.9) * dz; mapBox(P, 1.35, 0.05, 0.22, '#B08A5C', x + ox, y + 0.32 + 0.0, z + oz, 0.9 + Math.PI / 2, 0); }
    for (const s of [-1, 1]) mapBox(P, 0.07, 0.04, 2.0, '#9C7D58', x + 1.3 + s * 0.25, gy(x + 1.3, z) + 0.04, z + 0.4, 0.5 + s * 0.08);
  }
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
  for (let n = 0; n < 6000 && spots.length < 160; n++) {   // 12-22 使用者「草不要那麼多」700 → 160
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
  const g = new THREE.Group(); g.userData.mapScene = true; MAPX.softKind = 'beach'; MAPX.sh = [];
  hfInit();
  const { L, W } = state.building, sand = mapSandTex();
  g.add(mapFarSky('beach-sky', 'beach'), mapFarRing('beach', -20, 3), ...mapBuildGround(sand), ...mapBuildSea(), ...mapBuildPalms(), ...mapBuildProps(L / 2, W / 2));
  MAPX.sand = sand;
  return g;
}
// 燈光、天空、霧：記下室內的設定，換成戶外
function mapLight(on) {
  if (on) {
    if (!MAPX.save) MAPX.save = { bg: scene.background, env: scene.environment, fog: scene.fog, hemi: [hemi.color.getHex(), hemi.groundColor.getHex(), hemi.intensity], sun: [sun.color.getHex(), sun.intensity, sun.position.clone()], fill: fill.intensity };
    if (MAPX.kind === 'arena') { arenaLight(); return; }
    if (MAPX.kind === 'snow') { snowLight(); return; }
    if (MAPX.kind === 'paddy') { paddyLight(); return; }
    scene.background = new THREE.Color('#A9D4F0');   // 看得到的天空是算好的圖（mapFarSky，12-25）；這是圖還沒到的時候
    if (!MAPX.env) { const sky = mapSkyTex(); MAPX.env = mapSkyEnv(sky); sky.dispose(); }   // 照在人、球、海面上的光照舊用原本畫的天空算，算完就丟
    scene.environment = MAPX.env; mapSandEnv();
    scene.fog = new THREE.Fog('#E6E1D8', 240, 750);   // 遠處一點暖暖的霧氣
    hemi.color.set('#CADDF2'); hemi.groundColor.set('#F0D4AC'); hemi.intensity = 1.0;
    BALL_OPEN.on = BALL_OPEN.sand = true;
    sun.color.set('#FFD9AE'); sun.intensity = 3.0;   // 下午偏晚：白光帶一點點暖（夕陽那版太黃） sun.position.copy(MAP_SUN).multiplyScalar(70);
    fill.intensity = 0.3; ground.visible = false; hallShade('beach');   /* 人、球的受光照場地微調（07-z-foot-shadow.js） */
  } else if (MAPX.save) { scene.userData.olCut = -99; hallShade('');   /* 人、球的受光換回練球室的 */
    const s = MAPX.save; scene.background = s.bg; scene.environment = s.env; scene.fog = s.fog;
    hemi.color.setHex(s.hemi[0]); hemi.groundColor.setHex(s.hemi[1]); hemi.intensity = s.hemi[2];
    sun.color.setHex(s.sun[0]); sun.intensity = s.sun[1]; sun.position.copy(s.sun[2]); fill.intensity = s.fill; ground.visible = true; MAPX.save = null; BALL_OPEN.on = BALL_OPEN.sand = BALL_OPEN.wet = false;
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
  { const p = postSet(NETS[state.net].h, MAPX.kind === 'snow' ? 'snow' : 'beach'); p.position.set(it.x, 0, it.z); p.rotation.y = r; g.add(p); }   // 球柱（03-venue-post.js）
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
  if (!MAPX.g) { MAPX.g = kind === 'snow' ? snowBuild() : kind === 'paddy' ? paddyBuild() : mapBuildBeach(); if (MAP_LITE) matteAll(MAPX.g);   /* 12-30 手機降溫：霧面的東西每個角算一次光（js/matte-light.js） */ scene.add(MAPX.g); mapLight(true); }
  buildingGroup.visible = false; zonesGroup.visible = false;
  const keep = new Set(); let changed = false;
  for (const it of state.items) {
    const g = itemObjs.get(it.id); if (!g) continue;
    if (MAP_HIDE.has(it.type)) { g.visible = false; continue; }
    if (CAT[it.type]?.court !== 'vb') continue;
    g.traverse((o) => { if (o.userData.ink || o.userData.courtFloor) o.visible = false; });   // 室內球場的地板和外圍描邊線
    g.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (o.userData.antenna) { o.castShadow = false; return; } o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, sx = (b.max.x - b.min.x) * o.scale.x, sy = (b.max.y - b.min.y) * o.scale.y, sz = (b.max.z - b.min.z) * o.scale.z; if (Math.max(sx, sz) < 0.06 && sy > 0.8) o.castShadow = false; });   // 標誌桿這種細長的不投影：沙灘太陽低，影子是一條長直線劃過球場
    for (const o of g.children) if (o.userData.posts) o.visible = false;   // 室內的球柱收起來：沙灘、雪地換圓護墊（mapCourtMarks），稻田換鐵管（paddyMarks）
    const key = `${it.id}|${it.x}|${it.z}|${it.rot}`; keep.add(key);
    if (!MAPX.marks.has(key)) { const m = kind === 'paddy' ? paddyMarks(it) : mapCourtMarks(it); MAPX.g.add(m); MAPX.marks.set(key, m); changed = true; }
  }
  for (const [k, m] of MAPX.marks) if (!keep.has(k)) { MAPX.g.remove(m); m.traverse((o) => o.geometry?.dispose()); MAPX.marks.delete(k); changed = true; }
  if (changed) hfMarksRebuild([...MAPX.marks.values()].flatMap((m) => m.userData.hfLines || []));
}
function mapStep(dt) {
  if (mapSoft()) { mapBallSandTick(); mapMoundTick(dt); }
  if (!MAPX.g) return;
  if (MAPX.kind === 'arena') { arenaTick(dt); return; }
  if (MAPX.kind === 'paddy') { const now = performance.now(); paddyTick(dt); mapSandTick(now); mapSandParts(dt); return; }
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
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), V = new Float32Array(n * 3), wet = MAPX.kind === 'paddy', cols = (wet ? [[0.24, 0.17, 0.1], [0.15, 0.1, 0.055], [0.36, 0.28, 0.19]] : MAPX.kind === 'snow' ? [[0.97, 0.98, 1], [0.86, 0.9, 0.97], [1, 1, 1]] : [[0.82, 0.7, 0.5], [0.72, 0.6, 0.42], [0.9, 0.8, 0.62]]).map((c) => dark && !wet ? [c[0] * 0.5, c[1] * 0.4, c[2] * 0.29] : c);   /* dark＝翻上來的濕沙，跟地面分得開 */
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
  const G0 = MAPX.kind === 'paddy' ? PADDY_WY : 0.012;   // 掉到哪裡停：水田是水面
  SAND.parts = SAND.parts.filter((q) => {
    q.t += dt; const a = q.m.geometry.attributes.position, p = a.array, V = q.V;
    for (let i = 0; i < V.length; i += 3) {
      if (p[i + 1] <= G0 && V[i + 1] <= 0) continue;   // 已經掉回沙上
      V[i + 1] -= 9.8 * dt; V[i] *= 1 - dt * 0.8; V[i + 2] *= 1 - dt * 0.8;
      p[i] += V[i] * dt; p[i + 1] += V[i + 1] * dt; p[i + 2] += V[i + 2] * dt;
      if (p[i + 1] < G0) { p[i + 1] = G0; V[i + 1] = 0; }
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
  if (MAPX.kind === 'paddy') { paddyHit(p, k, n); return; }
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
  if (MAPX.kind === 'paddy' && MAPX.g) { mapSandBurst(0, 0, 0, 2, 0, 0); const m = SAND.parts.pop().m; m.removeFromParent(); return [m]; }
  if (!mapSoft() || !MAPX.g || !MAPX.sandMat) return [];
  const out = [];
  mapSandBurst(0, 0, 0, 2, 0, 0); out.push(SAND.parts.pop().m);
  mapMound({ m: { position: new THREE.Vector3(), userData: {} }, v: new THREE.Vector3(), fallV: 0 }); out.push(SAND.mounds.pop().m);
  mapBallSandTick(); if (SAND.ballMat) out.push(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), SAND.ballMat));
  for (const m of out) m.removeFromParent();
  return out;
}
function mapBallSandTick() {
  if (MAP_LITE || MAPX.kind !== 'beach') return;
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
  if (MAP_LITE || MAPX.kind !== 'beach') return;
  const s = MAPX.ballSand || 0, p = b.m.position, n = Math.round(10 + 50 * s) + (kind === 'spike' ? 12 : 0);
  mapSandBurst(p.x, p.y - 0.05, p.z, n, 0.35, 0.5, 0, 0, 0, 0.025);
  MAPX.ballSand = s * 0.82;
}
// 撲救：身體貼到沙上那一刻，往撲出去的方向噴一大片沙＋身體底下壓出一道拖痕
function mapSandDive(x, z, dx, dz) {
  const L = Math.hypot(dx, dz); if (L < 1e-3) { dx = 0; dz = -1; } else { dx /= L; dz /= L; }   /* 方向一定要有：0 的話 hfDrag 會把整塊 2.4 m 正方形壓下去（12-14 使用者：地圖上怎麼會有一個正方形） */
  if (MAPX.kind === 'paddy') { paddyDive(x, z, dx, dz); return; }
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
  if (MAPX.kind === 'paddy') { paddyStep(x + ox, z + oz, foot); return; }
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
// 每種場地：最少沾多少（泥站著就有、拍不掉）、撲一次加多少、跑跳每秒加多少、最多。12-25 使用者「稻田的身體跟雪地的身體沒有染上身體效果欸」（以前只有沙灘有）
const BODY_DIRT = { beach: [0, 0.2, 0.012, 0.62], snow: [0, 0.22, 0.014, 0.62], paddy: [0.15, 0.28, 0.02, 0.75] };
function mapBodySand(key, av, now) {
  const D = BODY_DIRT[MAPX.kind]; if (MAP_LITE || !D) return 0;
  let q = BODY_SAND.get(key); if (!q) BODY_SAND.set(key, (q = { v: D[0], done: false, t: now }));
  const dt = Math.min(0.1, (now - q.t) / 1000), dv = SAND.dives.get(key === 'me' && av ? av : key); q.t = now;
  if (dv && dv.done && !q.done && now - (q.at || 0) > 1200) { q.v = Math.min(D[3], q.v + D[1]); q.at = now; } q.done = !!(dv && dv.done);
  if (VM.on && VM.phase === 'rally') q.v = Math.min(D[3], q.v + dt * D[2]); else if (VM.on && VM.phase === 'serve' && !q.done) q.v = Math.max(D[0], q.v - dt * 0.7);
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
  if (MAPX.kind === 'paddy') {   // 泥水：嘩啦一聲＋水珠掉回去的細聲，底下一點悶悶的泥
    if (kind === 'floor') { noise(0.3, 'bandpass', 1500, 0.6, 1.1 * p, t, 500); noise(0.35, 'highpass', 3200, 0.7, 0.28 * p, t + 0.05); noise(0.14, 'lowpass', 500, 0.7, 1.1 * p); thump(90, 0.1, 0.8 * p); }
    else if (kind === 'land') { noise(0.26, 'bandpass', 1200, 0.7, 0.8, t, 450); noise(0.25, 'highpass', 3000, 0.7, 0.16, t + 0.05); noise(0.13, 'lowpass', 420, 0.7, 0.6); }
    else if (kind === 'step') { const f = 1000 * (0.8 + fxRandom() * 0.5); noise(0.13, 'bandpass', f, 0.9, 0.5 * p, t, f * 0.45); noise(0.1, 'highpass', 3400, 0.7, 0.1 * p, t + 0.05); noise(0.07, 'bandpass', 420, 2.2, 0.45 * p, t + 0.02, 760); }
    else if (kind === 'slide') { noise(0.6, 'bandpass', 1300, 0.6, 0.55, t, 420); noise(0.5, 'highpass', 2800, 0.7, 0.18, t + 0.06); thump(65, 0.09, 0.35); }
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
