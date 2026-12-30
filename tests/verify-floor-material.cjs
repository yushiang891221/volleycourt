'use strict';
// 12-29 使用者「每個場地的地板 材質 要注意」「照新的做」：膠地顆粒、細沙、雪粒、泥水。圖不能變大、顆粒拼起來沒有接縫、稻田水面不能再出現那條彎彎的黑線
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict'), root = path.resolve(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const scene = rd('03-z-map-scene.js'), snow = rd('03-z-map-snow.js'), arena = rd('03-z-map-arena.js'), look = rd('03-z-map-arena-look.js'), paddy = rd('03-z-map-paddy.js');
const cut = (s, a) => { const i = s.indexOf('function ' + a + '('); assert(i >= 0, a); return s.slice(i, s.indexOf('\n}', i) + 2); };
const mapGrain = new Function('rnd32', cut(scene, 'mapGrain') + '; return mapGrain;')((s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; });
{ const N = 128, g = mapGrain(N, 13); let edge = 0, mid = 0, lo = 1, hi = 0; for (let y = 0; y < N; y++) { edge += Math.abs(g[y * N] - g[y * N + N - 1]); mid += Math.abs(g[y * N + 64] - g[y * N + 63]); } for (const v of g) { lo = Math.min(lo, v); hi = Math.max(hi, v); } assert(lo >= 0 && hi <= 1 && hi - lo > 0.6); assert(edge < mid * 1.4, '左右接起來要跟中間一樣平順'); }
for (const [s, f] of [[scene, 'mapSandTex'], [snow, 'snowTex']]) { const t = cut(s, f); assert(/const N = 512/.test(t) && t.includes('mapGrain(N,') && /\+ 3\] = al;/.test(t), f + '：圖一樣大、有顆粒、閃光記在透明度那一格'); }
assert(scene.slice(scene.indexOf('function mapSandMat(')).includes('1.0 - diffuseColor.a'), '沙、雪認得閃光粒');
{   // 手機：三米線兩條一起算，跟一條一條算的距離要一樣（球場轉方向、不在正中間也一樣）
  const i = scene.indexOf('function mapLnPair('), src = scene.slice(i, scene.indexOf('\n}', i) + 2); assert(i > 0 && scene.includes('mapLnPair(U, lines)'), '三米線：重挖溝時要一起更新手機那一對');
  const V = () => ({ set(...a) { this.v = a; } }), U = { uLP: { value: [V(), V()] }, uLq: { value: V() }, uLnW: { value: 0.06 } }, one = (p, l) => { const ax = l[2] - l[0], az = l[3] - l[1], t = Math.min(1, Math.max(0, ((p[0] - l[0]) * ax + (p[1] - l[1]) * az) / (ax * ax + az * az))); return Math.hypot(p[0] - l[0] - ax * t, p[1] - l[1] - az * t); };
  for (const [rot, cx, cz] of [[0, 0, 0], [Math.PI / 2, 2, -1], [0.7, -3, 4]]) {
    const W = (x, z) => [cx + x * Math.cos(rot) + z * Math.sin(rot), cz - x * Math.sin(rot) + z * Math.cos(rot)], L = [-3, 3].map((x) => [...W(x, -4.8), ...W(x, 4.8), 0.07, 0.06]);
    new Function('MAPX', 'MAP_LITE', 'U', 'lines', src + ' mapLnPair(U, lines);')({ sandMat: { defines: {} } }, true, U, L);
    const P = U.uLP.value[0].v, q = U.uLq.value.v; for (let k = 0; k < 400; k++) { const p = [cx + (k % 20) - 10, cz + Math.floor(k / 20) - 10], x = p[0] - P[0], z = p[1] - P[1], d = Math.hypot(Math.abs(x * P[2] + z * P[3]) - q[0], Math.max(Math.abs(x * P[3] - z * P[2]) - q[1], 0)); assert(Math.abs(d - Math.min(one(p, L[0]), one(p, L[1]))) < 1e-9, '三米線：兩條一起算的距離跟一條一條算的不一樣'); }
  }
}
for (const k of ['sandShort', 'seaShort']) { const i = scene.indexOf(`const ${k} = `), t = scene.slice(i, scene.indexOf('\n};', i)); assert(i > 0 && t.includes('i < NUM_DIR_LIGHTS') && t.includes('i < NUM_POINT_LIGHTS') && t.includes('uEn'), '手機沙、雪、海的短算式：每一盞方向燈、點光（娛樂模式的發光球、撞網閃光）和天空光都要照到，漏掉沙地會變暗'); assert(k === 'seaShort' || t.includes("f.indexOf('{ float gq = ')"), '短算式要留著閃光粒那一段'); }
{ const sea = cut(scene, 'mapBuildSea'), out = +/const SEA_OUT = (-[\d.]+);/.exec(scene)[1], g = scene.slice(scene.indexOf('const MAP_SEA_GLSL'), scene.indexOf('function mapBuildSea(')); assert(g.includes('0.03 + d * (d < 0.0 ? 0.08 : 0.045)') && g.includes('mix(0.16, 0.34,') && g.includes('smoothstep(-7.0, -1.0, d)'), '浪高、海底斜度改了：SEA_OUT 要重算');
  assert(-0.34 * 0.3 - 0.11 - 0.03 - out * 0.08 > 0.75 && out < -11, '外海那塊要整片不透明、沒有碎浪'); assert(sea.includes('smoothstep(-11.0, -6.0, d)') && sea.includes('smoothstep(0.0, 0.75, depth)') && sea.includes('last = 49'), '海：碎浪範圍、透明的深度、外海先畫'); }
{   // 12-30 海面小波紋一直停住：換 three 那句沒對上、又沒人發現 → 拿真的 three 內容換一次，電腦手機都要換到
  const chunk = JSON.parse(/var normal_fragment_maps = ("(?:[^"\\]|\\.)*");/.exec(fs.readFileSync(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js'), 'utf8'))[1]), rip = /const SEA_RIPPLE = '([^']+)';/.exec(scene)[1], line = /\.replace\('#include <normal_fragment_maps>', (THREE\.ShaderChunk.*)\)$/m.exec(cut(scene, 'mapBuildSea'));
  assert(line, '電腦的海：小波紋要換到'); const out = new Function('THREE', 'SEA_RIPPLE', 'return ' + line[1])({ ShaderChunk: { normal_fragment_maps: chunk } }, rip);
  assert(out.includes('vec3 mapN = ' + rip + ';\n\tmapN.xy *= normalScale;') && (rip.match(/uT \* vec2/g) || []).length === 2 && rip.includes('gFoam'), '海面小波紋：兩層都要跟著時間流、泡沫的地方壓平'); assert(scene.includes('vec3 mn = ${SEA_RIPPLE};'), '手機的海也要用同一句');
}
assert(/const N = 512/.test(cut(look, 'arenaGrainTex')) && cut(arena, 'arenaMatTex').includes('canvasTex(512, 512'), '膠地：多一張顆粒圖，鞋痕那張就要縮成一半大（手機的圖不能變多）');
{ const w = cut(paddy, 'paddyWater'), sk = w.slice(w.indexOf('vec3 sk('), w.indexOf('void main')); assert(sk.includes('textureLod(sky'), '天空倒影繞一圈的接縫：讓顯示卡自己挑縮小圖會挑錯，多一條彎彎的黑線'); for (const k of ['hit * 0.21', 'vec2(al * 0.11', 'vec2(al * 0.4']) assert(w.includes('textureLod(nz, ' + k), '岸邊倒影也一樣：' + k); }
console.log('PASS 五個場地的地板材質：圖沒有變大、顆粒沒有接縫、稻田沒有黑線');
