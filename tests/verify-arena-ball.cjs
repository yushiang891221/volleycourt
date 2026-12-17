// 大型體育館（使用者 12-14「牆壁也拿掉像沙灘一樣」）：球沒有牆、沒有天花板，低球才碰場邊擋板；落地照室內彈（不像沙灘陷進去）。用伺服器裁判真的跑
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), url = (f) => pathToFileURL(path.join(root, f)).href;
(async () => {
  let T = 1000; Object.defineProperty(globalThis, 'performance', { value: { now: () => T, timeOrigin: 0 }, configurable: true, writable: true });
  const { MatchHost } = await import(url('server/match/host.mjs'));
  const start = (map) => { const h = new MatchHost(() => {}, () => {}); h.start({ c: { id: 'c', x: 0, z: 0, rot: 180 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], names: { p1: 'a', p2: 'b' }, rules: { speed: 1, map, to: 15 }, requireFrameAck: true }); clearInterval(h.timer); return h; };
  const fly = (map, p, v) => {   // 一顆不在比賽裡的球：直接用核心的 updateBalls 飛 3 秒
    const h = start(map), g = h.g; for (let i = 0; i < 1200 && !g.VM.ball; i++) { T += 1000 / 60; for (const q of ['p1', 'p2']) if (!h.subbed.has(q) && !h.subAi(q)) h.frameAcks?.set(q, T); h.tick(); } const b = g.VM.ball; assert(b, '有球'); if (!g.balls.includes(b)) g.balls.push(b); g.VM.on = false; b.m.position.set(...p); b.v.set(...v); b.rest = 0; b.hold = null; b.waitFloor = null; let X = -99, Y = 0;
    for (let i = 0; i < 180; i++) { T += 1000 / 60; g.updateBalls(1 / 60); X = Math.max(X, b.m.position.x); Y = Math.max(Y, b.m.position.y); } h.running = false; return { X, Y, sink: b.sink || 0 };
  };
  const gym = fly('', [5, 3, 2], [16, 18, 0]), big = fly('arena', [5, 3, 2], [16, 18, 0]), low = fly('arena', [15, 0.4, 2], [18, 1, 0]);
  assert(gym.Y < 9.1, '舊球館有 9 m 天花板：' + JSON.stringify(gym)); assert(big.X > 27 && big.Y > 10, '大館：高球飛過擋板、沒有天花板：' + JSON.stringify(big)); assert(low.X < 22.1 && low.X > 21   /* 擋板在 ARENA_X＝22（12-18 拉近 1.5 m） */, '低球碰到擋板：' + JSON.stringify(low)); assert(!big.sink && !low.sink, '不會陷進地板');
  console.log('PASS 大館的球：高球飛到 ' + big.X.toFixed(1) + ' m、最高 ' + big.Y.toFixed(1) + ' m；低球停在擋板 ' + low.X.toFixed(1) + ' m');
  const h = start('arena'); let k = 0, lands = 0, was = null, up = 0;
  for (; k < 60 * 60 * 60 && h.running; k++) { T += 1000 / 60; for (const p of ['p1', 'p2']) if (!h.subbed.has(p) && !h.subAi(p)) h.frameAcks?.set(p, T); h.tick(); const b = h.g.VM.ball, f = b && b.floorHit; if (f && was !== f) { was = f; lands++; assert(!b.sink); } }
  assert(!h.running || h.g.VM.phase === 'over', '打得完，比分 ' + h.g.VM.sc); assert(lands >= 10, '落地 ' + lands);
  console.log('PASS 伺服器裁判：大館打完一場 ' + h.g.VM.sc + '，落地 ' + lands + ' 次'); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
