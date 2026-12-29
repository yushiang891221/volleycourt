'use strict';
// 12-29 手機不燙：骨架換計算順序（js/cheap-shade.js）。three 換版本、原文對不上時會悄悄變回舊的 → 這裡要先發現；再用亂數確認兩種乘法算出來一樣
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cheap-'));
  try {
    for (const [a, b] of [['js/vendor/three-0.160.0/build/three.module.js', 't.mjs'], ['js/cheap-shade.js', 'c.mjs']]) fs.copyFileSync(path.join(root, a), path.join(dir, b));
    const T = await import(pathToFileURL(path.join(dir, 't.mjs'))), { cheapSkin } = await import(pathToFileURL(path.join(dir, 'c.mjs'))), SC = { ...T.ShaderChunk };
    assert.equal(cheapSkin(SC), true, 'three 的骨架算式原文對得上');
    assert(SC.skinbase_vertex.includes('#define skinMatrix') && SC.skinning_vertex.includes('poSkin') && SC.skinnormal_vertex.includes('objectTangent'), '三段都換了，skinMatrix 這個名字還在（衣服飄動要用）');
    assert.equal(cheapSkin({ ...SC, skinning_vertex: '' }), false, '原文對不上就不動');
    const r = () => Math.random() * 2 - 1, M = () => new T.Matrix4().set(...Array.from({ length: 12 }, r), 0, 0, 0, 1);
    for (let k = 0; k < 200; k++) { const B = M(), I = M(), P = M(), v = new T.Vector4(r(), r(), r(), k % 2), a = v.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(I, P).multiply(B)), b = v.clone().applyMatrix4(B).applyMatrix4(P).applyMatrix4(I); assert(a.distanceTo?.(b) < 1e-9 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, '兩種乘法一樣'); }
    const g = fs.readFileSync(path.join(root, 'src/gym/game/02-render-setup.js'), 'utf8'), i = g.indexOf('cheapSkin(THREE.ShaderChunk)'); assert(i > 0 && !/new THREE\.\w*Material\(/.test(g.slice(0, i)), '要在任何材質之前換');
    console.log('PASS 骨架換計算順序：算出來一樣，原文對得上');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
