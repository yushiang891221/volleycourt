'use strict';
// 12-26 人物第一次畫時抽點估中心（js/skin-sphere.js）：中心跟全部算的差不多、只碰幾十個點；要靠範圍判斷畫不畫的照原本的
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert'), { pathToFileURL } = require('node:url'), R = path.join(__dirname, '..');
(async () => {
  const T3 = pathToFileURL(path.join(R, 'js/vendor/three-0.160.0/build/three.module.js')).href, d = fs.mkdtempSync(path.join(os.tmpdir(), 'skin-'));
  try {
    fs.writeFileSync(path.join(d, 's.mjs'), fs.readFileSync(path.join(R, 'js/skin-sphere.js'), 'utf8').replace("from 'three'", `from '${T3}'`));
    const T = await import(T3), full = T.SkinnedMesh.prototype.computeBoundingSphere; await import(pathToFileURL(path.join(d, 's.mjs')).href); const quick = T.SkinnedMesh.prototype.computeBoundingSphere; assert.notEqual(quick, full);
    const make = (seg) => { const g = new T.CylinderGeometry(0.2, 0.3, 1.7, seg, seg), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = g.attributes.position.getY(i) > 0 ? 1 : 0; sw[i * 4] = 1; } g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); const a = new T.Bone(), b = new T.Bone(); a.add(b); const m = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); m.add(a); m.bind(new T.Skeleton([a, b])); m.position.set(3, 1, -2); b.rotation.z = 0.7; m.updateMatrixWorld(true); let c = 0; const V = m.getVertexPosition; m.getVertexPosition = function (...x) { c++; return V.apply(this, x); }; return { m, n, cnt: () => { const k = c; c = 0; return k; } }; };
    const { m, n, cnt } = make(70); m.frustumCulled = false; full.call(m); const A = m.boundingSphere.clone(); assert.equal(cnt(), n);
    m.boundingSphere = null; m.computeBoundingSphere(); const B = m.boundingSphere, used = cnt(); assert(used <= 48, `只算 ${used} 個點`); assert(A.center.distanceTo(B.center) < 0.12, `中心差 ${A.center.distanceTo(B.center)}`); assert(B.radius > A.radius * 0.95 && B.radius < A.radius * 1.5);
    m.frustumCulled = true; m.computeBoundingSphere(); assert.equal(cnt(), n, '會用範圍判斷的照原本全部算');
    const s = make(4); s.m.frustumCulled = false; s.m.computeBoundingSphere(); assert.equal(s.cnt(), s.n, '點很少的照原本');
    assert(/import '\.\/skin-sphere\.js'/.test(fs.readFileSync(path.join(R, 'js/avatar-real.js'), 'utf8')));
    console.log(`PASS 第一次畫人物：${n} 個點只算 ${used} 個，中心差 ${(A.center.distanceTo(B.center) * 100).toFixed(1)} 公分`);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
