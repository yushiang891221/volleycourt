// 27-01-01 特效、重播用完放掉顯示卡記憶體：新算法（同一個材質只翻一次）放掉的東西要跟舊算法完全一樣，而且不能每個物件都翻材質
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'src/gym/game/09-replay.js'), 'utf8'), i = src.indexOf('function rpDispose(root) {'), code = src.slice(i, src.indexOf('\n}', i) + 2);
const old = `function rpDispose(root) { if (!root) return; const live = new Set(); scene.traverse((o) => { if (o.skeleton) live.add(o.skeleton); if (o.geometry) live.add(o.geometry); for (const m of [].concat(o.material || [])) { live.add(m); for (const k in m) if (m[k] && m[k].isTexture) live.add(m[k]); } });
  const done = new Set(), drop = (x) => { if (x && !live.has(x) && !done.has(x)) { done.add(x); x.dispose(); } }; root.traverse((o) => { drop(o.skeleton); drop(o.geometry); for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k] && m[k].isTexture) drop(m[k]); drop(m); } }); }`;
let seed = 7; const R = (n) => (seed = (seed * 48271) % 2147483647) % n, pick = (a) => a[R(a.length)];
const group = (L) => ({ traverse(f) { f({}); L.forEach(f); } });
let total = 0, kept = 0;
for (let n = 0; n < 300; n++) {
  let gone; const thing = (name, x = {}) => Object.assign(x, { name, dispose() { gone.push(name); } });
  const T = Array.from({ length: 8 }, (_, k) => thing('貼圖' + k, { isTexture: true })), G = Array.from({ length: 8 }, (_, k) => thing('模型' + k)), S = Array.from({ length: 3 }, (_, k) => thing('骨架' + k));
  const M = Array.from({ length: 8 }, (_, k) => thing('材質' + k, { map: R(2) ? pick(T) : null, normalMap: R(3) ? null : pick(T), opacity: 1 }));
  const obj = () => ({ geometry: R(6) ? pick(G) : undefined, skeleton: R(4) ? undefined : pick(S), material: R(5) ? pick(M) : R(2) ? [pick(M), pick(M)] : undefined });
  const scene = group(Array.from({ length: R(6) }, obj)), root = group(Array.from({ length: 1 + R(5) }, obj)), run = (c) => { gone = []; new Function('scene', c + '\nreturn rpDispose;')(scene)(root); return gone; };
  const a = run(old), b = run(code); assert.equal(new Set(b).size, b.length, '同一個東西放掉兩次'); assert.deepEqual([...b].sort(), [...a].sort()); total += a.length; kept += a.length ? 0 : 1;
}
assert(total > 300 && kept > 0);
{ // 場上 1000 個物件共用一個材質：材質只翻一次
  let reads = 0; const m = new Proxy({ map: null, a: 1, dispose() {} }, { ownKeys(t) { reads++; return Reflect.ownKeys(t); } }), tex = { isTexture: true, dispose() {} }, scene = group(Array.from({ length: 1000 }, () => ({ material: m })));
  new Function('scene', code + '\nreturn rpDispose;')(scene)(group([{ material: { map: tex, dispose() {} } }])); assert(reads <= 1, '同一個材質翻了 ' + reads + ' 次'); }
console.log('PASS 用完放掉：300 種場景跟舊算法一樣，共用的材質只翻一次（共放掉 ' + total + ' 個）');
