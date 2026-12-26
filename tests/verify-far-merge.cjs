'use strict';
// 12-25 遠處的人身體、短褲、鞋、護具併成一筆畫（js/far-merge.js）：併好的一件跟原本幾件的三角形、骨架、顏色、貼圖一模一樣
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url'), root = path.resolve(__dirname, '..');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-')), three = pathToFileURL(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')).href;
  try {
    fs.writeFileSync(path.join(dir, 'f.mjs'), fs.readFileSync(path.join(root, 'js/far-merge.js'), 'utf8').replace("from 'three'", `from '${three}'`));
    const T = await import(three), F = await import(pathToFileURL(path.join(dir, 'f.mjs')).href); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const bones = [new T.Bone(), new T.Bone()], sk = new T.Skeleton(bones), par = new T.Group(); par.add(...bones); const t1 = new T.Texture(), t2 = new T.Texture();
    const geo = (n, nt, gy, inter) => { const g = new T.BufferGeometry(), f = (k) => Float32Array.from({ length: n * k }, () => rnd() * 2 - 1); if (inter) { const b = new T.InterleavedBuffer(f(8), 8); g.setAttribute('position', new T.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('normal', new T.InterleavedBufferAttribute(b, 3, 4)); } else { g.setAttribute('position', new T.BufferAttribute(f(3), 3)); g.setAttribute('normal', new T.BufferAttribute(Int8Array.from(f(3), (x) => x * 127), 3, true)); }
      g.setAttribute('uv', new T.BufferAttribute(f(2), 2)); g.setAttribute('skinIndex', new T.BufferAttribute(Uint8Array.from({ length: n * 4 }, () => rnd() > 0.5 ? 1 : 0), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(f(4), 4)); if (gy) g.setAttribute('gy', new T.BufferAttribute(f(1), 1)); g.setIndex(Array.from({ length: nt * 3 }, () => Math.floor(rnd() * n))); return g; };
    const mesh = (name, g, o, clip) => { const m = new T.SkinnedMesh(g, new T.MeshToonMaterial(o)); m.name = name; if (clip) m.material.userData.clip = clip; m.bind(sk, new T.Matrix4()); par.add(m); return m; };
    const shorts = mesh('shorts', geo(40, 60), { map: t1, side: T.DoubleSide }), H = mesh('Human', geo(80, 120, false, true), { color: '#c08060' }), shoes = mesh('shoes', geo(30, 40), { map: t2 }), knee = mesh('', geo(50, 90, true), { color: '#223344' }, { lo: -0.3, hi: 0.4 }), jersey = mesh('jersey', geo(20, 20), { map: t1 }), ol = mesh('', geo(9, 9), { color: 0 }); ol.userData.of = H;
    const L = F.mergeList(H); assert.deepEqual(L, [H, shorts, shoes, knee], '只併身體、短褲、鞋、護具；球衣、描邊不併');
    const lod = (o) => o.geometry, mk = () => F.mergedMat(null); let r = F.farMerge(H, () => null, mk, 1); assert.equal(r, null, '簡化模型還沒算好要等'); let fr = 100; const till = (n) => { r = null; let k = 0; for (; k < 40 && !r; k++) r = F.farMerge(H, lod, mk, fr++); assert(r && k > n, `要分幾張做完（${k}）`); }; till(5); assert.equal(r.list.length, 4); assert.equal(F.farMerge(H, lod, mk, fr), r, '沒變就直接用同一份');
    // 併好的每個三角形，照順序跟原本的比
    const g = r.geo.attributes, ix = r.geo.index.array; let q = 0, skip = 0; const G = ['getX', 'getY', 'getZ', 'getW'];
    L.forEach((o, k) => { const s = o.geometry.attributes, si = o.geometry.index.array, c = o.material.userData.clip;
      for (let i = 0; i < si.length; i += 3) { const v = [si[i], si[i + 1], si[i + 2]]; if (c) { const y = v.map((x) => s.gy.array[x]); if (Math.max(...y) < c.lo || Math.min(...y) > c.hi) { skip++; continue; } }
        for (const x of v) { const j = ix[q++]; for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) for (let e = 0; e < s[n].itemSize; e++) assert(Math.abs(s[n][G[e]](x) - g[n][G[e]](j)) < 1e-6, `${n} 第 ${k} 件`); assert.equal(g.aP.getX(j), k); if (c) assert(Math.abs(g.aC.getX(j) - (s.gy.array[x] - c.lo)) < 1e-6 && Math.abs(g.aC.getY(j) - (c.hi - s.gy.array[x])) < 1e-6); else assert(g.aC.getX(j) > 0); } } });
    assert.equal(q, ix.length); assert(skip > 0);
    const U = r.mat.userData.mg; L.forEach((o, i) => assert(Math.abs(U.pal.value[i * 3] - o.material.color.r) < 1e-6)); assert.equal(r.mat.map, t1); assert.equal(U.mapB.value, t2); assert.deepEqual([...U.kind.value.slice(0, 12)], [0, 0, 0.25 /* 小數 .25＝皮膚（新受光用） */, 1, 0, 1, 0, 1, 0, 0, 0, 0]);
    knee.visible = false; till(3); assert.equal(r.list.length, 3, '藏起來的（赤腳時的襪子）不併進去'); knee.visible = true; shoes.material.userData.fpcOrig = 1; r = F.farMerge(H, lod, mk, 300); assert.equal(r, null, '第一人稱的身體不併');
    const s = fs.readFileSync(path.join(root, 'js/avatar-real.js'), 'utf8'); assert(/lv >= 2 && MG\.on/.test(s) && /MG\.swap\[i\]\.geometry = MG\.swap\[i \+ 1\]; MG\.swap\[i\]\.material = MG\.swap\[i \+ 2\]/.test(s), '畫完要換回來');
    console.log(`PASS 遠處併成一筆：${q / 3} 個三角形跟原本一樣，邊界外 ${skip} 個不畫，顏色貼圖對得上`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
