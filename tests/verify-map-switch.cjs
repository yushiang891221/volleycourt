// 12-26 從沙灘或雪地換到稻田會出錯（自訂房間房主改場地）：沙灘、雪地、稻田、室內兩兩互換，用遊戲真的換場地程式走一輪
// 蓋場景、燈光、人物換鞋用空殼；拆場景、清資料、挖凹凸、重挖場線都是真的程式
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), read = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8').replace(/\r\n/g, '\n');
const scene = read('03-z-map-scene.js'), src = { beach: scene, snow: read('03-z-map-snow.js'), paddy: read('03-z-map-paddy.js') };
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + a.length); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); }, fn = (s, name) => { const line = cut(s, `function ${name}(`, '\n'), n = (c) => line.split(c).length; return (n('{') === n('}') ? line : cut(s, `function ${name}(`, '\n}\n') + '\n}') + '\n'; };   // 一行寫完的函式只拿那一行
const BUILD = { beach: 'mapBuildBeach', snow: 'snowBuild', paddy: 'paddyBuild' }, usesHf = {};
for (const k in BUILD) usesHf[k] = fn(src[k], BUILD[k]).includes('hfInit()');   // 哪個場地有凹凸：看蓋場景的程式有沒有做
assert(usesHf.beach && usesHf.snow, '沙灘、雪地有踩得出腳印的凹凸'); assert(!usesHf.paddy, '稻田沒有沙雪的凹凸（有的話這支檢查要改）');
const code = cut(scene, 'const mapSoft = ', '\n') + '\n' + fn(scene, 'mapSoftReset') + fn(scene, 'mapFree') + fn(scene, 'mapSwitch') + fn(scene, 'mapHash') + fn(scene, 'mapVN') + cut(scene, 'const HF = {', '\nfunction hfInit(') + '\n' + fn(scene, 'hfInit') + fn(src.snow, 'snowOldTracks') + fn(read('02-render-setup.js'), 'rnd32') + fn(scene, 'mapAfterBuild');
const group = () => ({ userData: {}, children: [], add(...a) { this.children.push(...a); }, remove() {}, traverse(f) { f(this); } });
const court = { id: 'c', type: 'vb', x: 0, z: 0, rot: 0 }, noop = () => {};
const G = new Function('S', `const { MAPX, SAND, ARENA, MAP_SUN, SNOW_SUN, scene, state, itemObjs, CAT, MAP_HIDE, WARM, window, buildingGroup, zonesGroup, balls, REAL_AVS, mapIndoor, mapWanted, group, usesHf } = S;
  const no = () => {}, CART_ON = false, BATCH = { on: false }, batchOff = no, mapLight = no, setRealDirt = no, setRealBarefoot = no, realSetBare = no, setRealWinter = no, realSetWinter = no, setTimeout = no, vbWarmFx = no, arenaAfterBuild = no, renderItems = () => mapAfterBuild();
  const build = (kind) => { MAPX.softKind = kind; if (usesHf[kind]) hfInit(); return group(); }, mapBuildBeach = () => build('beach'), snowBuild = () => build('snow'), paddyBuild = () => build('paddy'), MAP_LITE = true, matteAll = () => {};   // matteAll＝霧面的東西換受光寫法（verify-matte-light 查）
  const mapCourtMarks = () => { const g = group(); g.userData.hfLines = [[-3, -4.8, -3, 4.8, 0.07, 0.06], [3, -4.8, 3, 4.8, 0.07, 0.06]]; return g; }, paddyMarks = () => group();
  ${code.replace(/const hgTex = /, 'const realTex = ')}
  function hgTex() { return { dispose: no }; }
  return { mapSwitch, HF };`)({ MAPX: { kind: '', marks: new Map(), g: null }, SAND: { parts: [], steps: new Map(), dives: new Map() }, ARENA: {}, MAP_SUN: { x: 0.5, y: 0.6, z: 0.3 }, SNOW_SUN: { x: 0.5, y: 0.4, z: 0.3 }, scene: { add: noop, remove: noop, traverse: noop }, state: { items: [court], building: { L: 27, W: 27 } }, itemObjs: new Map([['c', group()]]), CAT: { vb: { court: 'vb' } }, MAP_HIDE: new Set(), WARM: {}, window: {}, buildingGroup: {}, zonesGroup: {}, balls: [], REAL_AVS: [], mapIndoor: () => 'arena', mapWanted: () => 'arena', group, usesHf });
const NAME = { beach: '沙灘', snow: '雪地', paddy: '稻田', arena: '室內' }, seen = new Set(), bad = []; let at = 'arena', n = 0; G.mapSwitch('arena');
const go = (to, why) => { n++; const tag = `${NAME[at]}→${NAME[to]}${why || ''}`; seen.add(at + to); try { assert(G.mapSwitch(to), '有換'); if (usesHf[to]) { const { h, base, base0, tex } = G.HF; assert(h && base && base0 && tex, '沙雪的凹凸要做好'); let groove = 0; for (let i = 0; i < base.length; i++) if (base0[i] - base[i] > 0.04) groove++; assert(groove > 200, '三米線的溝要挖出來'); } } catch (e) { bad.push(`${tag}：${e.message}`); } at = to; };
const K = ['beach', 'snow', 'paddy', 'arena'];
for (const a of K) for (const b of K) if (a !== b && !seen.has(a + b)) { if (at !== a) go(a); if (!seen.has(a + b)) go(b); }
for (const a of ['beach', 'snow']) { if (at !== a) go(a); go('arena'); go('paddy', `（之前玩過${NAME[a]}）`); go(a, '（換回來）'); }
assert.equal(seen.size, 12, '兩兩互換 12 種都要走到'); assert.deepEqual(bad, [], '換場地出錯：\n' + bad.join('\n'));
{ // 12-30 舊的要還給顯示卡：沒人用的放掉，場上還在用的（含沒在場上但在名單裡的球員）不能放
  const T = (n) => ({ n, isTexture: true, k: 0, dispose() { this.k++; } }), node = (map, o = {}) => ({ material: { map, uniforms: { a: { value: o.u } }, dispose: noop }, geometry: T('形狀'), ...o, traverse(f) { f(this); } });
  const both = T('共用'), mine = T('舊的'), uni = T('舊的參數圖'), env = T('環境光'), sky = T('舊天空'), wait = T('等上場的人'), sceneNow = Object.assign(node(both), { background: null, environment: env }); let inst = 0;
  const F = new Function('scene', 'REAL_AVS', fn(scene, 'mapFree') + 'return mapFree;')(sceneNow, new Set([{ g: node(wait) }]));
  const was = node(mine, { u: uni, isInstancedMesh: true, dispose() { inst++; } }); F([null, was, node(both), node(wait), node(env), node(mine), sky]);
  const rt = T('畫布'), oldEnv = T('舊的環境光'); oldEnv.rt = rt; F([oldEnv, oldEnv]); assert.deepEqual([rt.k, oldEnv.k], [1, 0], '畫出來的環境光要放掉畫布本身');
  assert.deepEqual([both.k, wait.k, env.k], [0, 0, 0], '還在用的不能放掉'); assert.deepEqual([mine.k, uni.k, sky.k, was.geometry.k, inst], [1, 1, 1, 1, 1], '沒人用的要放掉，而且只放一次');
  const sw = fn(scene, 'mapSwitch'); assert(sw.indexOf('mapFree(old)') > sw.indexOf('renderItems()') && sw.indexOf('mapFree(old)') > sw.indexOf('realSetWinter('), '新場地、新服裝都做好了才放舊的'); }
console.log(`PASS 換場地：沙灘、雪地、稻田、室內兩兩互換 12 種（共換 ${n} 次）都沒出錯，換回沙灘、雪地時凹凸和三米線的溝都在`);
