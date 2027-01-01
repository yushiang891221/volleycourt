// 聖誕雪地（2026-12-21 使用者：「想要做聖誕節的雪地地圖」「雪地要厚 踩進去會有陷下去的感覺 但不會影響走路跑步手感」）
// 一、伺服器裁判：開賽 rules.map＝'snow' → 跟沙灘一樣沒有牆、球落地陷進雪裡不彈（網頁和伺服器要一樣，不然落點對不上）
// 二、自訂房間：場地選單有「雪地」、房間設定收得進去
// 三、雪面高度：球場裡比鞋底高 1～4.5 cm（鞋子埋進雪裡；不超過沙灘的 5 cm，地上的圈圈才不會被雪蓋住）；看台底下鋪平
// 四、手機省電：雪地的地面不往太陽方向找坑邊、雪痕不用每 3 格重傳、地面格子比沙灘粗
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), url = (f) => pathToFileURL(path.join(root, f)).href, read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(url('server/match/host.mjs'));
  for (const [map, sand, on] of [['snow', true, true], ['beach', true, true], ['arena', false, true], ['', false, false]]) {
    const h = new MatchHost(() => {}, () => {});
    h.start({ c: { id: 'c', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: 'a', p2: 'b' }, rules: { speed: 1, map, to: 15 }, requireFrameAck: true });
    clearInterval(h.timer);
    assert.equal(h.g.BALL_OPEN.sand, sand, `${map || '室內'}：落地陷進去 ${sand}`); assert.equal(h.g.BALL_OPEN.on, on, `${map || '室內'}：沒有牆 ${on}`);
    h.stop?.();
  }
  console.log('PASS 伺服器裁判：雪地沒有牆、落地陷進雪裡');

  assert.match(read('js/room-options.js'), /\['snow', '雪地'\]/, '房間場地選單有雪地');
  assert.match(read('js/room-settings.js'), /MAPS=\['','beach','snow','paddy'\]/, '房間設定收得進雪地');
  const scene = read('src/gym/game/03-z-map-scene.js');
  assert.match(scene, /MAP_KINDS = new Set\(\['beach', 'snow', 'paddy'\]\)/, '換場地認得雪地');
  console.log('PASS 自訂房間：可以選雪地');

  // 雪面高度：把需要的函式拿出來單獨跑
  const snow = read('src/gym/game/03-z-map-snow.js'), fn = (src, name) => { const i = src.indexOf('function ' + name + '('); assert(i >= 0, name); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && !--d) break; } return src.slice(i, j + 1); };
  const ctx = { Math }; vm.createContext(ctx);
  vm.runInContext([fn(scene, 'mapHash'), fn(scene, 'mapVN'), scene.match(/const hfSm = [^\n]*/)[0], snow.match(/const SNOW_FLAT = [^\n]*/)[0], fn(snow, 'snowLandY'), 'this.snowLandY = snowLandY;'].join('\n'), ctx);
  let lo = 9, hi = -9;
  for (let x = -9; x <= 9; x += 0.13) for (let z = -4.5; z <= 4.5; z += 0.11) { const y = ctx.snowLandY(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  assert(lo >= 0.012 && hi <= 0.045, `球場裡雪面 ${lo.toFixed(3)}～${hi.toFixed(3)} m`);
  for (const [x, z] of [[0, 15], [-8, 17.5], [8, 19]]) assert(Math.abs(ctx.snowLandY(x, z) - 0.02) < 0.01, '看台底下鋪平 ' + x + ',' + z);
  assert(ctx.snowLandY(70, 0) > 1, '遠處有雪丘');
  console.log(`PASS 雪面：球場裡比鞋底高 ${(lo * 100).toFixed(1)}～${(hi * 100).toFixed(1)} cm`);

  assert.match(scene, /SN && MAP_LITE \? 'smoothstep/, '手機雪地不找坑邊影子');
  assert.match(scene, /if \(snow && MAP_LITE && \+\+HF\.fr % 4\) return;/, '手機雪痕每 4 格才傳一次');
  assert.match(scene, /st = MAP_LITE \? \(sn \? 0\.75 : 0\.6\)/, '手機雪地地面格子比沙灘粗');
  assert.match(read('src/gym/game/03-z-map-snow.js'), /N = MAP_LITE \? 500 : 1600/, '手機雪花少');
  { const m = /s = \(([\d.]+) \+ ([\d.]+) \* fract/.exec(read('src/gym/game/03-z-map-snow.js')); assert(m && +m[1] + +m[2] <= 0.0161 && +m[1] >= 0.004, '2027-01-02 雪花照真的大小（一顆最多 1.6 公分），不能又變成小白球'); const low = /gl_PointSize = max\(s, \$\{MAP_LITE \? '([\d.]+)' : 'uS \* 0\.004'\}\); vA = min\(1\.0, s \/ gl_PointSize\)/.exec(read('src/gym/game/03-z-map-snow.js')); assert(low && +low[1] >= 2 && +low[1] <= 3, '手機雪花最小要固定格數、不小於 2（跟著清晰度變小會一閃一閃），小的用變淡'); assert(read('src/gym/game/03-z-map-snow.js').includes('c.fillRect(x | 0, y | 0, 1, 1); }   // 星星'), '星星只能一格大'); }
  console.log('PASS 手機省電設定都在');
  // 12-22 樹改寫實（一片片枝葉）但不能變卡：外圈森林一片枝葉只有一段、手機一律最省的那級、單獨的樹併成一個網格、森林用同一個形狀一次畫
  { const sn = read('src/gym/game/03-z-map-snow.js');
    assert.match(sn, /far: \{ S: 1, n: 10, k: 5, kx: 2, fill: 4 \}, lite: \{ S: 1, n: 7, k: 4, kx: 1, fill: 0 \}/, '森林、手機枝葉細節');
    assert.match(sn, /SNOW_FIR_LOD\[MAP_LITE \? 'lite' : lod\]/, '手機一律 lite');
    assert.match(sn, /snowFirMerged\(M\)/, '單獨的樹併成一個網格');
    assert.match(sn, /new THREE\.InstancedMesh\(snowFirGeo\(8, 2\.4, 0\.85, 77, 'far'\)/, '森林一次畫');
    console.log('PASS 雪地寫實樹：細節分級、不多畫'); }
{ const sn = read('src/gym/game/03-z-map-snow.js');   // 12-25 遠山、遠處的樹林改成算好的圖（verify-map-far.cjs 查圖和三角形）：要在極光後面畫、離得比極光近，山才擋得住極光
    const a = sn.match(/const N = 160, R = (\d+), pos/), R = read('src/gym/game/03-z-map-far.js').match(/snow: \{ R: (\d+)/); assert(a && R && +R[1] < +a[1] - 25, '山要在極光前面');
    assert.match(sn, /mapFarRing\('snow', 1\)/, '遠山最後畫'); assert.match(sn, /Math\.hypot\(x, z\) < 62/, '更遠的樹在圖裡');
    console.log('PASS 雪地遠山：在極光前面'); }

  // 12-21 雪地冬裝（第二版）：只換雪靴＋聖誕帽，袖型、褲子照自己的設定；進場、換場地都會換
  const ar = read('js/avatar-real.js');
  assert.doesNotMatch(ar, /WINTER \? 2 : L\.top/, '不強制長袖');
  assert.doesNotMatch(ar, /wearTights/, '不穿緊身褲');
  assert.match(ar, /if \(WINTER\) gear\.push\(\[T\.boot, BOOT_C\], \[T\.bootFur, BOOT_FUR\]\);/, '雪靴靴筒＋毛毛靴口');
  assert.match(ar, /else if \(WINTER\) \{ parts\.shoes\.geometry = bootGeo\(T\);/, '雪靴鞋身');
  assert.match(ar, /if \(WINTER\) return addSanta\(gf, Df\);/, '聖誕帽');
  assert.match(scene, /setRealWinter\(mapWanted\(\) === 'snow'\)/, '進場就知道是雪地');
  assert.match(scene, /realSetWinter\(av, kind === 'snow'\)/, '自訂房間換場地也換');
  console.log('PASS 雪地冬裝：雪靴、聖誕帽（袖型、褲子照自己的）');
  // 12-22 雪地放聖誕歌（傳統曲自己編曲合成）：練習、死球 DJ 都換；練習中換地圖歌也換；DJ 不能再用沒定義的 ph（12-07～12-22 比賽 DJ 整個沒聲音）
  const amb = read('src/gym/game/11-z-ambience.js');
  assert.match(amb, /const AMB_DJ_LO = 0\.1, AMB_DJ_HI = 0\.3;/, '比賽中整場小聲、落地調大（12-22）');
  assert.match(amb, /AMB\.dj\?\.vol\(AMB_DJ_LO, 1\.2\)/, '發球哨音樂降回小聲');
  assert.match(amb, /AMB_SNOW = \{ dj: \['assets\/bgm\/snow-rock-dj\.mp3'\] \}/, '雪地得分後放聖誕歌（練習不會進雪地，照舊）');
  assert.match(amb, /function ambMusicList\(kind\) \{ if \(ambSnow\(\) && AMB_SNOW\[kind\]\) return AMB_SNOW\[kind\];/, '雪地優先放聖誕歌');
  assert.doesNotMatch(amb, /&& !!ph\)/, 'DJ 不能用沒定義的 ph');
  for (const f of ['assets/bgm/snow-rock-dj.mp3']) assert.ok(fs.statSync(path.join(root, f)).size > 500000, f);
  console.log('PASS 雪地聖誕歌：死球 DJ');
  // 12-22 使用者「鞋子沒做好 然後帽子尾巴不會甩 然後耳機穿模了」
  assert.match(ar, /T\.bootFur = bootCuff\(/, '靴口是另外做的一圈圓毛邊（不是腿的網格往外推）');
  assert.match(ar, /if \(eq\.phones && !WINTER\) addPhones\(/, '雪地戴聖誕帽就不戴耳機');
  assert.match(ar, /hairSwayInit\(R, [^;]*gf\.userData\.santa\)/, '聖誕帽尾巴跟頭髮一起甩');
  assert.match(read('js/hair-sway.js'), /santa: \{ k: /, '聖誕帽甩動參數');
  assert.match(ar, /w = sstep\(0\.45, 0\.72, t\)/, '聖誕帽往上那段保持水平圈（後腦包得住、頭髮不穿出來）');
  console.log('PASS 雪地冬裝 12-22：圓毛靴口、不戴耳機、聖誕帽尾巴會甩、帽子包住後腦');
  { // 12-29 使用者：積分賽＝沙灘、室內；一般 4 對 4＝雪地、稻田。同一個房號每個人抽到一樣、每張都抽得到；盃賽固定大型體育館；伺服器認得雪地是軟地
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src/gym/game/03-z-map-scene.js'), 'utf8');
    const pools = src.match(/const MAP_POOL = (\[[^\]]*\]), MAP_POOL4 = (\[[^\]]*\]);/), pickSrc = src.match(/function mapRoomPick\(room, [^\n]*\}/)[0];
    const pick = new Function('MAP_POOL', pickSrc + '; return mapRoomPick;')(eval(pools[1]));
    const seen = {}; for (let i = 0; i < 3000; i++) { const k = pick('rk' + i.toString(36) + 'x' + (i * 7919)); seen[k] = (seen[k] || 0) + 1; }
    const seen4 = {}; for (let i = 0; i < 3000; i++) { const k = pick('rk' + i.toString(36) + 'x' + (i * 7919), eval(pools[2])); seen4[k] = (seen4[k] || 0) + 1; }
    assert.deepEqual([Object.keys(seen).sort(), Object.keys(seen4).sort()], [['', 'beach'], ['paddy', 'snow']], '積分賽只有室內、沙灘，4 對 4 只有雪地、稻田：' + JSON.stringify([seen, seen4]));
    { // 照網址真的走一次 mapPicked
      const body = src.match(/function mapPicked\(\) \{[\s\S]*?\n\}/)[0], at = (search) => new Function('location', 'PADDY_ON', 'mapIndoor', `${src.match(/const MAP_POOL = [^;]*;/)[0]}${pickSrc}${body}return mapPicked();`)({ search }, true, () => 'arena');
      for (const [m, want] of [['2v2', ['arena', 'beach']], ['6v6', ['arena', 'beach']], ['4v4', ['paddy', 'snow']]]) { const g = new Set(); for (let i = 0; i < 60; i++) g.add(at(`?room=r${i * 7919}&mode=${m}&ranked=1`)); assert.deepEqual([...g].sort(), want, m + ' 抽到的場地'); }
      assert.equal(at('?room=a&mode=6v6&ranked=1&cup=3'), 'arena', '盃賽固定體育館'); assert.equal(at('?room=a&mode=4v4'), 'arena', '自訂房間 4 對 4 不抽，照房主選的');
    }
    for (const n of [...Object.values(seen), ...Object.values(seen4)]) assert(n > 1300 && n < 1700, '兩張大約平均：' + JSON.stringify([seen, seen4]));
    assert.equal(pick('ABC123'), pick('ABC123'), '同一個房號抽到一樣');
    assert.match(src, /cup'\) \|\| ''\)\) return 'arena';/, '盃賽固定大型體育館');
    const host = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'server/match/host.mjs'), 'utf8');
    assert.match(host, /BALL_OPEN\.sand = d\.rules\?\.map === 'beach' \|\| d\.rules\?\.map === 'snow'/, '伺服器裁判：雪地也是軟地（球不彈）');
    assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src/gym/game/07-net.js'), 'utf8'), /lv: plan\.lv[^\n]*map: MAPX\.kind \|\| ''/, '積分賽開賽把畫出來的地圖告訴伺服器');
    console.log('PASS 地圖輪替 12-29：積分賽室內／沙灘、一般 4 對 4 雪地／稻田，各自平均、同房號同地圖、盃賽固定體育館、伺服器認得雪地：' + JSON.stringify([seen, seen4]));
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
