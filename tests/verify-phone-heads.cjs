// 12-29 手機小地圖頭像用場上的人拍（07-z-team-map.js）：不另開 3D 畫面、打球中不拍、一格一張、等不到人才照舊、拍完設定都放回去
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-z-team-map.js'), 'utf8').replace(/\r/g, '');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return src.slice(i, j); };
const code = cut('function tmapHead(look)', '  const img = new Image();').replace('function tmapHeadOld(look) {', '') + cut('function tmapAvOf', 'function tmapBg(');
class V { constructor() { this.x = this.y = this.z = 0; } setFromMatrixPosition(m) { [this.x, this.y, this.z] = m.elements.slice(12, 15); return this; } }
const cams = [], THREE = { Vector3: V, Color: class { }, Scene: class { }, PerspectiveCamera: class { constructor() { this.position = { set: (...a) => cams.push(a) }; } lookAt() { } updateMatrixWorld() { } } };
let T = 1000, url = 0, throwIt = false; const calls = [], old = [], log = (...a) => calls.push(a);
const renderer = { toneMappingExposure: 0.8, domElement: { width: 1200, height: 600 }, getPixelRatio: () => 1.5, setRenderTarget() { }, setViewport: (...a) => log('vp', ...a), setScissor: (...a) => log('sc', ...a), setScissorTest: (v) => log('st', v), render: (S) => { log('render', S.children.length); if (throwIt) throw new Error('壞了'); } };
const m = (x) => ({ elements: [1.1, 0, 0, 0, 0, 1.1, 0, 0, 0, 0, 1.1, 0, x, 1.6, 0, 1] }), man = (x) => ({ g: { visible: false, matrixWorld: m(x) }, real: { root: { visible: true }, B: { head: { matrixWorld: m(x) } } } });
const cover = { hidden: true };
const env = { $: () => cover, THREE, renderer, scene: { traverseVisible: (f) => [{ isLight: true }, {}].forEach(f) }, TMAP: { want: [] }, TMAP_HEADS: new Map(), VM: { on: false, phase: '', ai: new Map() }, NET: { peers: new Map() }, WARM: { pool: new Map() }, TP: {}, RP: { on: false }, myChar: () => 'me', PHONE_DIRECT: true, phoneLightOn: () => 3, phoneLightOff: (h) => log('light', h), tmapHeadOld: (l) => old.push(l), performance: { now: () => T }, console: { warn() { } }, document: { createElement: () => ({ getContext: () => ({ drawImage: (...a) => log('copy', ...a.slice(1)) }), toDataURL: () => { url++; return 'data:x'; } }) } };
const F = new Function(...Object.keys(env), code + '; return { tmapHead, tmapSnap };')(...Object.values(env));
const { TMAP, TMAP_HEADS: H, VM, NET, WARM } = env;
assert.equal(F.tmapHead('a'), null); assert.equal(F.tmapHead('b'), null); assert.equal(F.tmapHead('a'), null); assert.equal(TMAP.want.length, 2, '同一個人只排一次'); assert.equal(old.length, 0, '手機不另開 3D 畫面');
F.tmapSnap(); assert.equal(calls.length, 0, '人還沒做好：等');
const A = man(0); WARM.pool.set('ai01', { key: 'a|0', av: A }); NET.peers.set('p', { avCode: 'b', av: man(5) });
VM.on = true; VM.phase = 'rally'; F.tmapSnap(); assert.equal(calls.length, 0, '打球中不拍'); VM.phase = 'dead';
F.tmapSnap(); assert.equal(calls.filter((c) => c[0] === 'render').length, 1, '一格一張'); assert.equal(TMAP.want.length, 1); assert.equal(url, 0, '拍的時候不能馬上轉成文字檔（程式要停下來等顯示晶片）'); assert(H.get('a').src, 'Tab 看板要用的 src'); assert(H.get('a').src); assert.equal(url, 1, '只轉一次'); assert.equal(H.get('b'), null);
assert.deepEqual(calls.find((c) => c[0] === 'copy').slice(1, 5), [0, 536, 64, 64], '從左下角抄 64 點'); assert.equal(A.g.visible, false, '本來藏著的人要藏回去'); assert(cams[0][2] > 0.5, '鏡頭在臉的前面');
throwIt = true; F.tmapSnap(); assert.equal(TMAP.want.length, 0, '出錯不重試，不會每格都錯');
assert.deepEqual(calls.slice(-3), [['light', 3], ['st', false], ['vp', 0, 0, 800, 400]], '出錯也要把畫面範圍放回去'); assert.equal(renderer.toneMappingExposure, 0.8, '亮度放回去'); assert.equal(TMAP.S.children.length, 0);
VM.on = false; F.tmapHead('me'); cover.hidden = false; T += 40000; F.tmapSnap(); assert.equal(old.length, 0, '載入畫面還蓋著：等多久都不走舊方法'); cover.hidden = true; T += 14000; F.tmapSnap(); assert.equal(old.length, 0); T += 2000; F.tmapSnap(); assert.deepEqual(old, ['me'], '等 15 秒還沒有人才照舊方法');
console.log('PASS 手機小地圖頭像用場上的人拍');
{ // 27-01-02 小地圖把每個人畫好存著貼：名字開頭是數字的人（「8菲特」）不能跟第 8 張頭像共用同一張，自己和隊友、不同人也不能共用
  const pen = new Proxy({}, { get: () => () => {}, set: () => true }), doc = { createElement: () => ({ getContext: () => pen }) };
  const tok = new Function('document', 'TMAP', 'TMAP_COL', cut('const TMAP_SP = new Map();', 'const tmapBall') + '; return tmapTok;')(doc, { pr: 2, w: 74 }, {}), heads = Array.from({ length: 9 }, () => ({}));
  const L = [...heads.map((h) => tok(h, '', false, 4.6)), ...'123456789'.split('').map((c) => tok(null, c, false, 4.6)), tok(heads[0], '', true, 4.6), tok(null, '1', true, 4.6)];
  assert.equal(new Set(L).size, L.length, '小地圖上兩個人共用到同一張'); assert.equal(tok(heads[7], '', false, 4.6), L[7], '同一個人要用存好的那張'); console.log('PASS 小地圖：名字開頭是數字也不會跟別人的頭像撞在一起');
}
