// 炫技檢查共用：真的比賽核心＋揮拳（07-z-bonk.js）一起跑，自己（walk）和旁邊一個人 p 可以隨便擺（verify-emo-net、verify-emo-rally 用）
const path = require('node:path'), fs = require('node:fs'), url = require('node:url'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
module.exports = async () => {
  // 比賽核心照抄一份到暫存區，多交出炫技的函式（正式的那份不用改）
  const NAMES = ['emoNet', 'emoKeep', 'emoMove', 'emoAiTo', 'emoHi5Go', 'emoHi5Join', 'emoPos', 'emoTeam', 'emoD', 'emoHi5Ok', 'emoTossed', 'emoServer', 'solidSegs', 'emoLive', 'emoHot', 'emoActing', 'emoKeyBlocked', 'emoStep', 'emoStopAll', 'EMO_RALLY'];
  const find = (m) => require.resolve(m, { paths: [path.join(root, 'server'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)] });
  // 伺服器用不到、沒帶進核心的（emoLive、emoHot…）從 07-net.js 補進來
  const raw = read('server/match/game-core.mjs'), src7 = read('src/gym/game/07-net.js'), lost = NAMES.filter((n) => !new RegExp(`(function|const) ${n}\\b`).test(raw)).map((n) => { const i = src7.search(new RegExp(`^(function|const) ${n}\\b`, 'm')), e = src7.slice(i, src7.indexOf('\n', i)); return (/^const|\}\s*(\/\/.*)?$/.test(e) ? e : src7.slice(i, src7.indexOf('\n}', i) + 2)) + '\n'; }).join('');
  const core = read('server/match/game-core.mjs').replace(/from '([^']+)'/g, (all, m) => m.startsWith('node:') ? all : `from '${url.pathToFileURL(m[0] === '.' ? path.join(root, 'server/match', m) : m === 'three' ? path.join(path.dirname(find('three')), 'three.module.js') : find(m)).href}'`).replaceAll('import.meta.url', JSON.stringify(url.pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href)).replace('  return { GAME_RNG,', `${lost}  return { ${NAMES.join(', ')}, GAME_RNG,`);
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
    const put = (x, z, px, pz, fx = 0, fz = 1) => { [w.x, w.z] = g.vmW(x, z); const [a, b] = g.vmW(px, pz), [p, q] = g.vmW(px + fx, pz + fz), o = new THREE.Group(); o.position.set(a, 0, b); o.rotation.y = Math.atan2(p - a, q - b); peers.set('p', { id: 'p', x: a, z: b, n: 'p', av: { g: o } }); w.yaw = Math.atan2(-(a - w.x), -(b - w.z)); w.pitch = 0; };   // 預設瞄準他
    const said = [], x = { ...g, THREE, Math, Map, Object, walk: w, VM: V, NET: g.NET, EMO: g.EMO, performance: { now: () => G.clock }, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), toast: (t) => said.push(t), camera: new THREE.PerspectiveCamera(), emoAvOf: (id) => (id === 'p' ? peers.get('p').av : null), sfx() {}, vbBurst() {}, coarse: () => false, navigator: {}, tpActive: () => true, reduceMotion: true, MFX: { on: false }, fxFade() {}, document: { createElement: () => ({ style: {} }), body: { appendChild() {} } }, hands: {}, pose: '' };
    vm.createContext(x); vm.runInContext(bonk + '\nthis.BONK = BONK;', x);
    return Object.assign(G, { g, V, w, put, x, said, sd, at: () => g.vmL(w.x, w.z) });
  }
  return { NAMES, game, net, THREE };
};
