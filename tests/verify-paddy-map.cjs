// 水田（2026-12-24 使用者：「不會穿鞋子在這裡打，腳本來就會陷在水裡面，然後跑起來會有泥水潑起來」）
// 一、球落在泥水裡不彈，只陷一點點（水面比地面高 11 公分，陷太深球會整顆不見）
// 二、伺服器裁判：認得水田（沒有牆、不彈），電腦走位不會跑到田埂上
// 三、真人走到田埂、稻子前面停住；裁判梯會擋
// 四、還沒開放：正式站的場地選單和網址都進不去；測試站、本機可以
// 五、腳蓋在水面下、地上的圈圈看得到（畫的順序）；大家光腳；手機減量；圖檔都在；旗子不寫水田
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), url = (f) => pathToFileURL(path.join(root, f)).href, read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const E = await import(url('engine/ball.js')), R = 0.105, paddy = read('src/gym/game/03-z-map-paddy.js'), scene = read('src/gym/game/03-z-map-scene.js'), WY = +paddy.match(/PADDY_WY = ([\d.]+)/)[1];
  const drop = (sand, vx, y) => { const b = { v: { x: vx, y: -8, z: 0 } }, p = { x: 0, y, z: 0 }, W = { R, H: 200, segs: [], nets: [], now: () => 0, toLocal: () => [0, 0], sand }; let top = 0; for (let i = 0; i < 1440; i++) { E.ballSubstep(b, p, 1 / 480, W); if (b.floorHit) top = Math.max(top, p.y); } return { y: p.y, top, sink: b.sink }; };
  const hard = drop(0.3, 16, 3), sand = drop(true, 16, 3);
  assert(hard.top <= R && hard.sink < 0.035 && Math.abs(sand.sink - hard.sink / 0.3) < 1e-6, '水田陷三成、沙灘不變：' + hard.sink + '／' + sand.sink);
  assert(hard.y + R - WY > 0.06, '重扣進泥水裡，球至少露出 6 公分：' + (hard.y + R - WY).toFixed(3));
  console.log(`PASS 球：不彈，重扣後露出水面 ${((hard.y + R - WY) * 100).toFixed(1)} cm`);

  let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(url('server/match/host.mjs')), start = (map) => { const h = new MatchHost(() => {}, () => {}); h.start({ c: { id: 'c', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: 'a', p2: 'b' }, rules: { speed: 1, map, to: 15 }, requireFrameAck: true }); clearInterval(h.timer); return h; };
  const h = start('paddy'); assert(h.g.BALL_OPEN.sand && h.g.BALL_OPEN.on && h.g.BALL_OPEN.wet, '伺服器認得水田');
  let lands = 0, was = null, high = 0, out = 0;
  for (let k = 0; k < 60 * 60 * 60 && h.running; k++) { T += 1000 / 60; for (const p of ['p1', 'p2']) if (!h.subbed.has(p) && !h.subAi(p)) h.frameAcks?.set(p, T); h.tick(); const b = h.g.VM.ball, f = b && b.floorHit; if (f) { if (was !== f) { was = f; lands++; } if (b.sink) high = Math.max(high, b.m.position.y); } for (const a of h.g.VM.ai.values()) if (Math.abs(a.x) > 17.6 || Math.abs(a.z) > 12.6) out++; }
  assert(!h.running || h.g.VM.phase === 'over', '水田打得完一場'); assert(lands >= 15 && high <= R + 0.003, `落地 ${lands} 次、不彈 ${high}`); assert.equal(out, 0, '電腦不會跑到田埂上');
  for (const m of ['beach', 'snow', 'arena', '']) assert(!start(m).g.BALL_OPEN.wet, '別的場地不受影響：' + m);
  console.log('PASS 伺服器裁判：打完一場，落地 ' + lands + ' 次都不彈');

  const c = vm.createContext({ Math, RADIUS: 0.32, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) }), i = paddy.indexOf('function paddyWalkClamp('); vm.runInContext(paddy.slice(i) + ';this.f = paddyWalkClamp;', c);
  const go = (x, z, dx, dz) => { for (let k = 0; k < 1000; k++) [x, z] = c.f(x + dx * 0.05, z + dz * 0.05); return [x, z]; };
  assert.equal(go(5, 0, 1, 0)[0], 17); assert.equal(go(5, 0, 0, -1)[1], -12); assert(go(0, 6, 0, 1)[1] < 8.8, '裁判梯會擋'); assert.equal(go(5, 6, 0, 1)[1], 12);
  console.log('PASS 走得到的範圍：到田埂、稻子前面');

  const reg = [paddy, read('js/room-settings.js'), read('js/room-options.js')].map((s) => { const q = s.match(/PADDY_ON = (\/\^\(private-test.*?1\)\$\/)\.test/); assert(q, '三個地方都有開關'); return eval(q[1]); });
  for (const r of reg) { for (const ok of ['private-test.volleycourt-static.pages.dev', '0a1b2c3d.volleycourt-static.pages.dev', 'localhost', '127.0.0.1']) assert(r.test(ok), ok); for (const no of ['playone.fyi', 'www.playone.fyi', 'volleycourt-static.pages.dev', '']) assert(!r.test(no), '正式站不能看到：' + no); }
  assert.match(scene, /k === 'paddy' && PADDY_ON/, '網址 ?map=paddy 只有測試站有用'); assert.match(scene, /const MAP_POOL = \['', 'beach', 'snow'\];/, '積分賽不會抽到水田');
  const RS = {}; vm.runInNewContext(read('js/room-settings.js'), { window: RS, setTimeout, clearTimeout, Date }); RS.createRoomSettings({ id: 'a', creator: true, send() {}, changed() {} }); assert.equal(RS.VB_PADDY_ON, false, '沒有網址的地方（伺服器）不會出錯');
  console.log('PASS 還沒開放：正式站選單、網址、積分賽都進不去');

  assert.match(paddy, /m\.position\.y = PADDY_WY; m\.renderOrder = 5;/, '水面在人後面畫（蓋住腳）'); assert.match(paddy.slice(paddy.indexOf('function paddyWater'), paddy.indexOf('function paddyLand')), /depthWrite: false/, '水面不擋地上的圈圈、噴漆');
  assert.match(scene, /mapBare = \(k\) => k === 'beach' \|\| k === 'paddy'/, '水田光腳'); assert.match(scene, /realSetBare\(av, mapBare\(kind\)\)/, '自訂房間換場地也換光腳');
  assert.match(paddy, /NF = MAP_LITE \? 0 : 14/, '手機水面不算每個人的水波'); assert.match(paddy, /N = MAP_LITE \? 12 : 28/, '手機水花少');
  const words = paddy.match(/const words = (\[\[.*?\]\]),/)[1]; assert(!/水田|二林|盃/.test(words), '旗子只寫我們自己的字：' + words);
  for (const f of ['sky', 'sky-s', 'ring', 'ring-s', 'reflect', 'reflect-s', 'rice']) { const n = fs.statSync(path.join(root, 'assets/img/paddy', f + '.webp')).size; assert(n > 3000 && n < 1.2e6, f + ' ' + n); } assert(fs.existsSync(path.join(root, 'assets/img/loading/paddy.webp')), '載入畫面的圖');
  console.log('PASS 腳在水面下、圈圈看得到、光腳、手機減量、圖檔齊全');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
