// 12-25 使用者「地上會留著體力圈但比賽已經結束了」「做炫技的時候明明隔著網子卻會讓人為了打到人而穿過網子」
//   1. 比賽一停、進結算，體力圈馬上收掉（每種結束都走 vmStop）
//   2. 揮拳、擊掌找人時隔著網子的不算；走過去、圍圈時整路都不跨過網子
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), url = require('node:url'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const pass = (s) => console.log('PASS ' + s);
function fn(src, name) { const i = src.indexOf(`function ${name}(`); assert(i >= 0, name); return src.slice(i, src.indexOf('\n}', i) + 2); }
(async () => {
  // ---- 1. 體力圈
  {
    const two = read('src/gym/game/12-match-2v2.js'), six = read('src/gym/game/13-match-6v6.js');
    const ends = fs.readdirSync(path.join(root, 'src/gym/game')).flatMap((f) => (read('src/gym/game/' + f).match(/VM\.on = false/g) || []).map(() => f));
    assert.deepEqual(ends, ['12-match-2v2.js'], '比賽只能從 vmStop 結束（別的地方關掉就會留下東西）');
    const ring = () => ({ visible: true, n: 40, fg: { material: { color: { set() {} } } }, scale: { setScalar() {} } });
    const c = { Map, Set, Math, Number, performance, NET: { on: false, peers: new Map() }, RP: { on: false }, VBSettings: { values: { rings: true } }, ROOM: null, balls: [], netRanked: () => false, vbTrailClear() {}, peerTagsAll() {}, vmAiDrop() {}, mapLayFlat() {}, staArc() {}, STA_COL: {}, staKind: () => '',
      clamp: (v, a, b) => Math.max(a, Math.min(b, v)), $: () => ({ hidden: true, classList: { remove() {} } }), vmMe: () => 'me', vmTeamOf: () => 0, STA_RING: new Map([['ai1', ring()], ['ai2', ring()]]) };
    const start = () => { c.VM = { on: true, host: true, phase: 'rally', team: [['me', 'ai1', 'ai2'], []], ai: new Map(['ai1', 'ai2'].map((id) => [id, { sta: 1, av: { g: { position: { x: 1, z: 1 } } } }])) }; };
    vm.createContext(c); vm.runInContext(fn(six, 'vmStaRings') + '\n' + fn(two, 'vmStop'), c);
    const on = () => [...c.STA_RING.values()].filter((r) => r.visible).length;
    start(); c.vmStaRings(); assert.equal(on(), 2, '比賽中照舊看得到');
    c.VM.phase = 'over'; c.vmStaRings(); assert.equal(on(), 0, '結算時收掉');
    for (const silent of [true, false]) { start(); c.vmStaRings(); assert.equal(on(), 2); c.vmStop(silent); assert.equal(on(), 0, '比賽停掉要收掉'); }
    pass('體力圈：結算、比賽停掉都收掉');
  }
  // ---- 2. 不過網
  // 比賽核心照抄一份到暫存區，多交出炫技的函式（正式的那份不用改）
  const NAMES = ['emoNet', 'emoKeep', 'emoMove', 'emoAiTo', 'emoHi5Go', 'emoHi5Join', 'emoPos', 'emoTeam', 'emoD', 'emoHi5Ok', 'emoTossed', 'emoServer', 'solidSegs'];
  const find = (m) => require.resolve(m, { paths: [path.join(root, 'server'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)] });
  const core = read('server/match/game-core.mjs').replace(/from '([^']+)'/g, (all, m) => m.startsWith('node:') ? all : `from '${url.pathToFileURL(m[0] === '.' ? path.join(root, 'server/match', m) : m === 'three' ? path.join(path.dirname(find('three')), 'three.module.js') : find(m)).href}'`).replaceAll('import.meta.url', JSON.stringify(url.pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href)).replace('  return { GAME_RNG,', `  return { ${NAMES.join(', ')}, GAME_RNG,`);
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'emo-net-')), file = path.join(dir, 'core.mjs'); fs.writeFileSync(file, core); process.on('exit', () => { fs.unlinkSync(file); fs.rmdirSync(dir); });
  const { createGameCore } = await import(url.pathToFileURL(file).href);
  const venue = read('server/match/venue-bs-shenjing.json'), bonk = read('src/gym/game/07-z-bonk.js'), net = read('src/gym/game/07-net.js');
  const THREE = await import(url.pathToFileURL(path.join(path.dirname(find('three')), 'three.module.js')).href);
  function game(match) {
    const G = { clock: 100000 }, g = createGameCore({ env: { performance: { now: () => G.clock } } }); g.setState(JSON.parse(venue));
    const c = g.state.items.find((i) => i.type === 'vb'); g.vm6Start(c, -1, {}, [[null, null, null, g.vmMe(), null, null], Array(6).fill(null)]); g.VM.phase = 'dead';
    const V = g.VM, peers = g.NET.peers, w = g.walk, sd = Math.sign(g.vmL(...g.vmW(1, 0))[0]);
    if (!match) V.on = false;
    // 旁邊那個人（不在比賽裡＝誰都能打）；face＝他面向哪裡（球場座標）
    const put = (x, z, px, pz, fx = 0, fz = 1) => { [w.x, w.z] = g.vmW(x, z); const [a, b] = g.vmW(px, pz), [p, q] = g.vmW(px + fx, pz + fz), o = new THREE.Group(); o.position.set(a, 0, b); o.rotation.y = Math.atan2(p - a, q - b); peers.set('p', { id: 'p', x: a, z: b, n: 'p', av: { g: o } }); };
    const said = [], x = { ...g, THREE, Math, Map, Object, walk: w, VM: V, NET: g.NET, EMO: g.EMO, performance: { now: () => G.clock }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), toast: (t) => said.push(t), camera: new THREE.PerspectiveCamera(), emoAvOf: (id) => (id === 'p' ? peers.get('p').av : null), sfx() {}, vbBurst() {}, coarse: () => false, navigator: {}, tpActive: () => true, reduceMotion: true, MFX: { on: false }, fxFade() {}, document: { createElement: () => ({ style: {} }), body: { appendChild() {} } }, hands: {}, pose: '' };
    vm.createContext(x); vm.runInContext(bonk + '\nthis.BONK = BONK;', x);
    return Object.assign(G, { g, V, w, put, x, said, sd, at: () => g.vmL(w.x, w.z) });
  }
  const g0 = game(false).g; for (const n of NAMES) assert.equal(typeof g0[n], 'function', n + ' 要在比賽核心裡');
  // 揮拳：隔著網子找不到人
  { const G = game(false); G.put(0.6, 0, -0.6, 0); G.x.bonkDo(); assert.equal(G.x.BONK.on.size, 0, '隔著網子不能揮拳'); assert(G.said.includes('旁邊沒有隊友'));
    G.put(0.6, 0, 1.6, 0); G.x.bonkDo(); assert.equal(G.x.BONK.on.size, 1, '同一邊照舊'); pass('揮拳：隔著網子的人不算'); }
  // 揮拳：同一邊、貼著網子，不管他面向哪、從哪裡過去，都不能踩到網子另一邊，也不能疊在他身上
  { let n = 0, min = 9, close = 9;
    for (const px of [0.4, 0.6, 1]) for (let f = 0; f < 8; f++) for (let k = 0; k < 8; k++) for (const s of [1, -1]) {
      const A = k * Math.PI / 4, F = f * Math.PI / 4, x = px + Math.cos(A) * 1.6; if (x < 0.4) continue;
      const G = game.keep || (game.keep = game(false)); G.x.BONK.on.clear(); G.put(s * x, Math.sin(A) * 1.6, s * px, 0, s * Math.cos(F), Math.sin(F)); G.x.bonkDo(); assert.equal(G.x.BONK.on.size, 1); n++;
      for (let i = 0; i < 40; i++) { G.clock += 1000 / 60; G.g.EMO.dt = 1 / 60; G.x.bonkStep(); min = Math.min(min, G.at()[0] * s); }
      const [lx, lz] = G.at(); close = Math.min(close, Math.hypot(lx - s * px, lz));
    }
    assert(min > 0.3, `離網子最近 ${min.toFixed(2)} 公尺`); assert(close > 0.35, `離他最近 ${close.toFixed(2)} 公尺`); pass(`揮拳：貼網 ${n} 種站法都不過網（離網子最近 ${min.toFixed(2)}、離他最近 ${close.toFixed(2)} 公尺）`); }
  // 擊掌：隔著網子不回；同一邊貼網圍圈整圈挪過來；電腦也不會被帶過去
  { const G = game(false), { g } = G; G.put(0.6, 0, -0.6, 0); g.netOnMessage('emo', { e: 'hi5', s: 'p', id: 'p', tm: 'all' }, 'p'); g.emoHi5Join('p', g.vmMe(), 'all'); assert.equal(g.EMO.hi5.get('p').members.size, 1, '隔著網子不能擊掌');
    G.put(0.4, 0.9, 0.4, -0.9); g.EMO.hi5.clear(); g.emoHi5Join('p', 'p', 'all'); g.emoHi5Join('p', g.vmMe(), 'all'); const H = g.EMO.hi5.get('p'); assert.equal(H.members.size, 2); g.emoHi5Go(H, [...H.members]);
    for (const q of H.to.values()) assert(g.vmL(q.x, q.z)[0] > 0.3, '站的位置不能在網子上'); pass('擊掌：隔著網子不算、貼網圍圈不踩到網子'); }
  { const G = game(true), { g, V } = G, T = V.team[0], a = V.ai.get(T.find((id) => V.ai.has(id))), s = Math.sign(a.x); a.x = s * 0.5; a.z = 0; const [x, z] = g.vmW(-s * 1.5, 0); g.EMO.dt = 1 / 60;
    for (let i = 0; i < 30; i++) g.emoMove(a.id, { x, z }, { x, z }, 0.1); assert(a.x * s > 0.3, '電腦不能被帶過網子'); pass('電腦：炫技不會把他帶過網子'); }
  // 伺服器沒把重疊的羽球網收起來：同隊的電腦照樣要能過來擊掌
  { const { g, V } = game(true), T = V.team[0], ai = T.filter((id) => V.ai.has(id)), a = V.ai.get(ai[0]), b = V.ai.get(ai[1]), s = g.vmSide(0); let n = 0; for (let i = 0; i < 17; i++) for (let j = -4; j <= 4; j++) { [a.x, a.z, b.x, b.z] = [s * (0.5 + i / 2), j, s * 1, 0]; if (g.emoNet(g.emoPos(a.id), g.emoPos(b.id))) n++; } assert.equal(n, 0, '同一邊的隊友中間不會有網子'); pass('比賽中只看這一場的排球網'); }
  // 會走動的輪盤炫技（閃身步、狗熊）每 1 公分都問 collide，網子在 collide 裡
  assert.match(fn(net, 'emoKeyPosition'), /collide\(nx, nz\)/); assert.match(fn(read('src/gym/game/05-walk.js'), 'collide'), /solidSegs\(false\)/); pass('閃身步、狗熊：照舊碰到網子就停');
})().catch((e) => { console.error(e); process.exit(1); });
