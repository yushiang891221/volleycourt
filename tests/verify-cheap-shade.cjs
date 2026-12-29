'use strict';
// 12-29 手機不燙：骨架換計算順序（js/cheap-shade.js）。three 換版本、原文對不上時會悄悄變回舊的 → 這裡要先發現；再用亂數確認兩種乘法算出來一樣
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cheap-'));
  try {
    for (const [a, b] of [['js/vendor/three-0.160.0/build/three.module.js', 't.mjs'], ['js/cheap-shade.js', 'c.mjs']]) fs.copyFileSync(path.join(root, a), path.join(dir, b));
    const T = await import(pathToFileURL(path.join(dir, 't.mjs'))), { cheapSkin, cheapTone } = await import(pathToFileURL(path.join(dir, 'c.mjs'))), SC = { ...T.ShaderChunk };
    assert.equal(cheapSkin(SC), true, 'three 的骨架算式原文對得上');
    assert(SC.skinbase_vertex.includes('#define skinMatrix') && SC.skinning_vertex.includes('poSkin') && SC.skinnormal_vertex.includes('objectTangent'), '三段都換了，skinMatrix 這個名字還在（衣服飄動要用）');
    assert.equal(cheapSkin({ ...SC, skinning_vertex: '' }), false, '原文對不上就不動');
    const r = () => Math.random() * 2 - 1, M = () => new T.Matrix4().set(...Array.from({ length: 12 }, r), 0, 0, 0, 1);
    for (let k = 0; k < 200; k++) { const B = M(), I = M(), P = M(), v = new T.Vector4(r(), r(), r(), k % 2), a = v.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(I, P).multiply(B)), b = v.clone().applyMatrix4(B).applyMatrix4(P).applyMatrix4(I); assert(a.distanceTo?.(b) < 1e-9 || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9, '兩種乘法一樣'); }
    const g = fs.readFileSync(path.join(root, 'src/gym/game/02-render-setup.js'), 'utf8'), i = g.indexOf('cheapSkin(THREE.ShaderChunk)'); assert(i > 0 && !/new THREE\.\w*Material\(/.test(g.slice(0, i)), '要在任何材質之前換');
    { // 12-30 色調短版：拿真的寫進畫法裡的係數，跟 three 的原式逐色比
      const S2 = { ...T.ShaderChunk }; assert.equal(cheapTone(S2), true, 'three 的色調原文對得上'); assert.equal(cheapTone({ ...S2 }), false, '不會換兩次'); assert.equal(cheapTone({ ...T.ShaderChunk, colorspace_fragment: '' }), false, '原文對不上就不動');
      assert(/#define PO_TONED/.test(S2.tonemapping_fragment) && /^#ifndef PO_TONED[^]*linearToOutputTexel[^]*#endif$/.test(S2.colorspace_fragment), '轉過的不再轉第二次，沒經過色調的照舊');
      const src = S2.tonemapping_pars_fragment, cut = src.slice(src.indexOf('vec3 poTone(')), num = (s) => s.split(',').map((x) => +x.replace(/\s/g, '')), mat = (s) => [...s.matchAll(/mat3\(([^()]*)\)/g)].map((m) => num(m[1])), mul = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]);
      const M = mat(cut), ln = cut.split('\n').map((l) => l.trim().replace(/;$/, '')), lg = /\* ([\d.]+) \+ ([\d.]+), 0\.0, 1\.0/.exec(ln[1]), poly = new Function('x', 'return ' + ln[2].split('x = ')[1]), e0 = +/0\.0 \) \+ ([\d.]+)/.exec(ln[5])[1], end = new Function('s', 'x', 'const min = Math.min; return ' + ln[6].replace('return ', '')); assert.equal(M.length, 3);
      const neo = (c) => { let x = mul(M[0], c.map((v) => v * 1.05)).map((v) => poly(Math.min(1, Math.max(0, Math.log2(Math.max(v, 1e-10)) * +lg[1] + +lg[2])))); x = mul(M[1], x).map((v) => Math.max(v, 0) ** 2); x = mul(M[2], x); return x.map((v) => end(Math.sqrt(Math.max(v, 0) + e0), v)); };
      const vm = (name) => [...src.slice(src.indexOf(name)).matchAll(/vec3\(([^()]*)\)/g)].slice(0, 3).flatMap((m) => num(m[1])), R1 = vm('LINEAR_SRGB_TO_LINEAR_REC2020 = '), R2 = vm('LINEAR_REC2020_TO_LINEAR_SRGB = '), I = vm('AgXInsetMatrix = '), O = vm('AgXOutsetMatrix = ');
      const old = (c) => { let x = mul(I, mul(R1, c).map((v) => v * 1.05)).map((v) => { const a = Math.min(1, Math.max(0, (Math.log2(Math.max(v, 1e-10)) + 12.47393) / 16.499999)); return 15.5 * a ** 6 - 40.14 * a ** 5 + 31.96 * a ** 4 - 6.868 * a ** 3 + 0.4298 * a * a + 0.1191 * a - 0.00232; }); x = mul(R2, mul(O, x).map((v) => Math.max(0, v) ** 2.2)); return x.map((v) => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** 0.41666 - 0.055); };
      let mx = 0, sum = 0, n = 0, sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
      for (let k = 0; k < 60000; k++) { const v = 2 ** (rnd() * 15 - 12), p = [0, 0.3, 1, 3][k & 3], c = [0, 1, 2].map(() => v * rnd() ** p), a = old(c), b = neo(c); for (let i = 0; i < 3; i++) { const d = Math.abs(Math.min(1, a[i]) - Math.min(1, b[i])) * 255; sum += d; n++; if (d > mx) mx = d; } }
      assert(mx < 2.6 && sum / n < 0.6, `色調短版跟原式差太多：最大 ${mx.toFixed(2)}、平均 ${(sum / n).toFixed(2)} 階`); console.log(`色調短版：最大差 ${mx.toFixed(2)} 階、平均 ${(sum / n).toFixed(2)} 階`);
      assert(g.indexOf('cheapTone(THREE.ShaderChunk)') > 0 && !/new THREE\.\w*Material\(/.test(g.slice(0, g.indexOf('cheapTone(THREE.ShaderChunk)'))), '色調也要在任何材質之前換');
      const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === 'vendor' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []);
      for (const f of [...walk(path.join(root, 'js')), ...walk(path.join(root, 'src/gym'))]) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\.toneMapping = THREE\.(\w+)/g)) assert.equal(m[1], 'AgXToneMapping', path.basename(f) + ' 用了別種色調，短版只適用 AgX');
    }
    console.log('PASS 骨架換計算順序、色調短版：算出來一樣，原文對得上');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); process.exit(1); });
