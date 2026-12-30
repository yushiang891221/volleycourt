// 水田（2026-12-24 使用者：「不會穿鞋子在這裡打，腳本來就會陷在水裡面，然後跑起來會有泥水潑起來」）
// 一、球浮在水面上輕輕彈（12-25 使用者「球是浮在水面上的…像是球在水面上彈的那種感覺」）：再重也彈不到 50 公分、很快停住，畫出來整顆在水面上
// 二、伺服器裁判：認得水田（沒有牆、不彈），電腦走位不會跑到田埂上
// 三、真人走到田埂、稻子前面停住；裁判梯會擋
// 四、還沒開放：正式站的場地選單和網址都進不去；測試站、本機可以
// 五、腳蓋在水面下、地上的圈圈看得到（畫的順序）；大家光腳；手機減量；圖檔都在；旗子不寫水田
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), url = (f) => pathToFileURL(path.join(root, f)).href, read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const E = await import(url('engine/ball.js')), R = 0.105, paddy = read('src/gym/game/03-z-map-paddy.js'), scene = read('src/gym/game/03-z-map-scene.js'), WY = +paddy.match(/PADDY_WY = ([\d.]+)/)[1];
  const drop = (w, vx, y, vy = -8) => { const b = { v: { x: vx, y: vy, z: 0 } }, p = { x: 0, y, z: 0 }, W = { R, H: 200, segs: [], nets: [], now: () => 0, toLocal: () => [0, 0], ...w }; let top = 0, hops = 0, up = false, far = null; for (let i = 0; i < 480 * 5; i++) { E.ballSubstep(b, p, 1 / 480, W); if (b.floorHit) { far ??= p.x; top = Math.max(top, p.y - R); if (b.v.y > 0.3 && !up) hops++; up = b.v.y > 0.3; } } return { y: p.y, top, hops, far: p.x - far, v: Math.hypot(b.v.x, b.v.y), sink: b.sink }; };
  const hard = drop({ wet: true }, 22, 2.5, -9), soft = drop({ wet: true }, 1, 3, 0), sand = drop({ sand: true }, 16, 3), wood = drop({}, 16, 3);
  assert(hard.top > 0.2 && hard.top < 0.5 && hard.hops >= 2 && !hard.sink, '重扣：在水面上彈兩下以上、不到 50 公分 ' + JSON.stringify(hard)); assert(hard.far < 5 && hard.v < 0.05 && Math.abs(hard.y - R) < 1e-3, '往前漂一點就停 ' + JSON.stringify(hard));
  assert(soft.top > 0.1 && soft.top < hard.top, '輕輕掉下來彈得比較低'); assert(sand.top < 1e-6 && sand.sink > 0.05, '沙灘照舊插進沙裡'); assert(wood.top > 1, '木地板照舊彈高');
  for (const d of [2, 5, 9, 14]) assert(Math.abs(E.wetImpact(E.wetBounce(d)) - d) < 1e-6, '連線：從彈起來的速度反推落地多重');
  const up = vm.createContext({ Math, performance: { now: () => 0 }, BALL_R: R, PADDY_WY: WY, PADDY_OX: 17.2, PADDY_OZ: 12.2, PADDY_BANK: +paddy.match(/PADDY_BANK = ([\d.]+)/)[1], clamp: (v, a, b) => Math.max(a, Math.min(b, v)) }); { const i = paddy.indexOf('function paddyBallUp('); vm.runInContext(paddy.slice(i, paddy.indexOf('\n}', i) + 2) + ';this.f = paddyBallUp;', up); }
  const draw = (y) => y + up.f(0, y, 0), low = draw(R) - R - WY; assert(low < 0 && low > -0.06, '停在水面上：球底只沉 ' + (-low * 100).toFixed(1) + ' 公分'); assert.equal(up.f(0, 0.95, 0), 0, '80 公分以上照原本的位置（接球、打球對得準）');
  for (let y = R; y < 1; y += 0.01) assert(draw(y + 0.01) > draw(y), '往下掉時畫面上也一路往下，不會倒退'); assert(R + up.f(18.5, R, 0) - R >= 0.35, '滾上田埂不會埋在土裡');
  assert(WY >= 0.22 && WY <= 0.35, '水面到小腿');
  console.log(`PASS 球：浮在水面上彈 ${hard.hops} 下、最高 ${(hard.top * 100).toFixed(0)} cm、往前漂 ${hard.far.toFixed(1)} m`);

  let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(url('server/match/host.mjs')), start = (map) => { const h = new MatchHost(() => {}, () => {}); h.start({ c: { id: 'c', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: 'a', p2: 'b' }, rules: { speed: 1, map, to: 15 }, requireFrameAck: true }); clearInterval(h.timer); return h; };
  const h = start('paddy'); assert(h.g.BALL_OPEN.sand && h.g.BALL_OPEN.on && h.g.BALL_OPEN.wet, '伺服器認得水田');
  let lands = 0, was = null, high = 0, out = 0;
  for (let k = 0; k < 60 * 60 * 60 && h.running; k++) { T += 1000 / 60; for (const p of ['p1', 'p2']) if (!h.subbed.has(p) && !h.subAi(p)) h.frameAcks?.set(p, T); h.tick(); const b = h.g.VM.ball, f = b && b.floorHit; if (f) { if (was !== f) { was = f; lands++; f.T0 = T; } if (b.sink) high = 9; if (T - f.T0 > 50) high = Math.max(high, b.m.position.y); } for (const a of h.g.VM.ai.values()) if (Math.abs(a.x) > 17.6 || Math.abs(a.z) > 12.6) out++; }
  assert(!h.running || h.g.VM.phase === 'over', '水田打得完一場'); assert(lands >= 15 && high < R + 0.5, `落地 ${lands} 次、最高 ${high}`); assert.equal(out, 0, '電腦不會跑到田埂上');
  for (const m of ['beach', 'snow', 'arena', '']) assert(!start(m).g.BALL_OPEN.wet, '別的場地不受影響：' + m);
  console.log('PASS 伺服器裁判：打完一場，落地 ' + lands + ' 次，彈起來都不到 50 公分');

  const c = vm.createContext({ Math, RADIUS: 0.32, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) }), i = paddy.indexOf('function paddyWalkClamp('); vm.runInContext(paddy.slice(i) + ';this.f = paddyWalkClamp;', c);
  const go = (x, z, dx, dz) => { for (let k = 0; k < 1000; k++) [x, z] = c.f(x + dx * 0.05, z + dz * 0.05); return [x, z]; };
  assert.equal(go(5, 0, 1, 0)[0], 17); assert.equal(go(5, 0, 0, -1)[1], -12); assert(go(0, 6, 0, 1)[1] < 8.8, '裁判梯會擋'); assert.equal(go(5, 6, 0, 1)[1], 12);
  console.log('PASS 走得到的範圍：到田埂、稻子前面');

  for (const [f, t] of [['03-z-map-paddy.js', paddy], ['room-settings.js', read('js/room-settings.js')], ['room-options.js', read('js/room-options.js')]]) assert.match(t, /PADDY_ON = true;/, f + '：稻田已開放（12-25 使用者「全部都可以現在上」），三個開關要一致');
  assert.match(scene, /k === 'paddy' && PADDY_ON/, '網址 ?map=paddy 跟著開關走'); assert.match(scene, /const MAP_POOL = \['', 'beach'\], MAP_POOL4 = \['snow', 'paddy'\];/, '12-29 稻田只在一般 4 對 4 抽，積分賽不抽');
  const RS = {}; vm.runInNewContext(read('js/room-settings.js'), { window: RS, setTimeout, clearTimeout, Date }); RS.createRoomSettings({ id: 'a', creator: true, send() {}, changed() {} }); assert.equal(RS.VB_PADDY_ON, true, '沒有網址的地方（伺服器）不會出錯');
  console.log('PASS 自訂房間選得到；積分賽不抽稻田、一般 4 對 4 抽得到');

  assert.match(paddy, /m\.position\.y = PADDY_WY; m\.renderOrder = 5;/, '水面在人後面畫（蓋住腳）'); assert.match(paddy, /m\.renderOrder = 5; m\.userData\.keep = true/, '水面底下的田挖空了：分享圖不能把水面藏掉'); assert.match(fs.readFileSync(path.join(root, 'src/gym/game/09-z-share.js'), 'utf8'), /isFx = \(o\) => !o\.userData\.keep && \(/, '分享圖認得 keep'); assert.match(paddy, /X = PADDY_OX - 1, Z = PADDY_OZ - 1/, '洞要比水面（各多 1 公尺）小 2 公尺，從場外看才不會露出來'); assert(/userData\.last = 100/.test(paddy) && /userData\.last = 99/.test(paddy), '先天空再田，都在人後面畫'); assert.match(paddy.slice(paddy.indexOf('function paddyWater'), paddy.indexOf('function paddyLand')), /depthWrite: false/, '水面不擋地上的圈圈、噴漆'); assert.match(paddy, /polygonOffsetFactor > -8/, '圈圈、噴漆畫在水面上'); assert.match(paddy, /paddyFall\(x, z, clamp\(/, '跳起來落地濺水花'); assert.match(read('src/gym/game/07-net.js'), /BALL_OPEN\.wet\) paddyLie\(av, true\)/, '趴下的人不會沉到水裡');
  assert.match(scene, /mapBare = \(k\) => k === 'beach' \|\| k === 'paddy'/, '水田光腳'); assert.match(scene, /realSetBare\(av, mapBare\(kind\)\)/, '自訂房間換場地也換光腳');
  assert.match(paddy, /NF = MAP_LITE \? 0 : 14/, '手機水面不算每個人的水波'); assert.match(paddy, /N = MAP_LITE \? 12 : 28/, '手機水花少');
  assert.match(fs.readFileSync(path.join(root, 'src/gym/game/02-render-setup.js'), 'utf8'), /if \(RP\.on \|\| typeof MAPX !== 'undefined' && MAPX\.kind === 'paddy'\) gtao\.enabled = false;/, '水田不算角落陰影（12-25：球場中間黑板、整面黑草、人被蓋黑）'); assert(!/toneMapped: false/.test(paddy), '背景圖要跟著整張畫面調色，電腦手機才一樣');
  for (const f of ['match-history', 'match-loading', 'room-flow-ui', 'room-options']) { const t = fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'); assert(/稻田/.test(t) && !/['">]水田['"<]/.test(t), f + '：畫面上叫「稻田」（使用者 12-25）'); }
  {   // 身上沾東西（使用者 12-25「稻田的身體跟雪地的身體沒有染上身體效果欸」）：三種場地打一打都越沾越多、換發球拍掉，稻田的泥拍不乾淨；室內和手機不沾
    const i = scene.indexOf('const BODY_SAND = new Map();'), j = scene.indexOf('function mapSandTick('), SAND = { dives: new Map() }, VM = { on: true, phase: 'rally' };
    const run = (kind, lite) => { const c = vm.createContext({ Map, Math, SAND, VM, MAPX: { kind }, MAP_LITE: lite }); vm.runInContext(scene.slice(i, j) + ';globalThis.f = mapBodySand;', c); SAND.dives.clear(); const go = (t0, n) => { let v; for (let k = 0; k <= n; k++) v = c.f('a', null, t0 + k * 50); return v; };
      VM.phase = 'rally'; const a = go(5000, 200); SAND.dives.set('a', { done: true }); const b = go(15050, 2); SAND.dives.set('a', { done: false }); VM.phase = 'serve'; return [a, b, go(15200, 60)]; };
    for (const k of ['beach', 'snow', 'paddy']) { const [a, b, z] = run(k, false); assert(a > 0.1 && b > a + 0.15 && z < a, `${k} 沾身：跑 ${a}、撲 ${b}、換發球 ${z}`); assert(k === 'paddy' ? z > 0.1 : z === 0, k + ' 換發球後 ' + z); }
    assert.deepEqual(run('arena', false), [0, 0, 0], '室內不沾'); assert.deepEqual(run('paddy', true), [0, 0, 0], '手機不沾（省電）');
    const real = read('js/avatar-real.js'); assert.match(real, /beach: \[0, \[0\.50, 0\.37, 0\.22\], \[0\.74, 0\.60, 0\.40\]\]/, '沙灘的沙照舊'); assert.equal((scene.match(/setRealDirt\(/g) || []).length, 2, '進場、自訂房間換場地都要換沾的東西');
  }
  const words = paddy.match(/const words = (\[\[.*?\]\]),/)[1]; assert(!/水田|稻田|二林|盃/.test(words), '旗子只寫我們自己的字：' + words);
  for (const f of ['sky3', 'sky3-s', 'far2', 'far2-s', 'mirror', 'mirror-s', 'rice3', 'splash', 'crowd']) { const n = fs.statSync(path.join(root, 'assets/img/paddy', f + '.webp')).size; assert(n > 3000 && n < 1.2e6, f + ' ' + n); } assert(fs.existsSync(path.join(root, 'assets/img/loading/paddy.webp')), '載入畫面的圖');
  console.log('PASS 腳在水面下、圈圈看得到、光腳、手機減量、圖檔齊全');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
