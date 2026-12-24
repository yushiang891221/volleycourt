'use strict';
// 12-24 使用者「手機 FPS 穩定 50～55、不會發燙」：每個人物的身體、球衣、球褲、鞋子共用一份骨架（js/avatar-real.js shareSkeletons），以前同樣的骨頭每張算四次。
//   檢查：共用之後每一塊的每個頂點位置跟各用各的一樣；綁定姿勢不同的不會被硬湊在一起；重播用的複製品不會跟本尊共用
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), V = path.join(root, 'js/vendor/three-0.160.0'), U = (f) => pathToFileURL(f).href;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skel-'));
  try {
    const three = U(path.join(V, 'build/three.module.js')), T = await import(three), src = fs.readFileSync(path.join(root, 'js/avatar-real.js'), 'utf8');
    const a = src.indexOf('export function shareSkeletons'), fn = src.slice(a, src.indexOf('\n}\n', a) + 2); assert(a > 0 && fn.length > 100, '找不到 shareSkeletons');
    assert(/cloneSkeleton\(T\.root\), parts = \{\}; shareSkeletons\(root\);/.test(src), '做人物時要用到');
    fs.writeFileSync(path.join(dir, 'su.mjs'), fs.readFileSync(path.join(V, 'examples/jsm/utils/SkeletonUtils.js'), 'utf8').replace("from 'three'", `from '${three}'`)); fs.writeFileSync(path.join(dir, 's.mjs'), fn);
    const { clone } = await import(U(path.join(dir, 'su.mjs'))), { shareSkeletons } = await import(U(path.join(dir, 's.mjs')));
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, N = 57;
    const tpl = new T.Group(), bones = Array.from({ length: N }, (_, i) => { const b = new T.Bone(); b.name = 'b' + i; b.position.set(rnd() - 0.5, rnd(), rnd() - 0.5); return b; });
    bones.forEach((b, i) => (i ? bones[Math.floor(rnd() * i)] : tpl).add(b)); tpl.updateMatrixWorld(true);
    const inv = new T.Skeleton(bones).boneInverses;
    const part = (name, inverses) => { const g = new T.BufferGeometry(), n = 60; g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, () => rnd() * 2 - 1), 3));
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(Array.from({ length: n * 4 }, () => Math.floor(rnd() * N)), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(Array.from({ length: n * 4 }, () => 0.25), 4));
      const m = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); m.name = name; m.bind(new T.Skeleton(bones, inverses.map((x) => x.clone())), new T.Matrix4()); tpl.add(m); };
    for (const n of ['Human', 'jersey', 'shorts', 'shoes']) part(n, inv);
    part('odd', inv.map((m, i) => (i === 9 ? m.clone().multiply(new T.Matrix4().makeTranslation(0.01, 0, 0)) : m)));
    const own = clone(tpl), shared = clone(tpl), other = clone(tpl), get = (r) => Object.fromEntries(['Human', 'jersey', 'shorts', 'shoes', 'odd'].map((n) => [n, r.getObjectByName(n)]));
    assert.equal(shareSkeletons(shared), 2, '四塊一樣的合成一份，姿勢不同的那塊自己一份'); shareSkeletons(other);
    const A = get(own), B = get(shared), C = get(other); assert(B.jersey.skeleton === B.Human.skeleton && B.shoes.skeleton === B.Human.skeleton && B.odd.skeleton !== B.Human.skeleton); assert(C.Human.skeleton !== B.Human.skeleton, '兩個人不能共用');
    const p = new T.Vector3(), q = new T.Vector3(); let worst = 0;
    for (let f = 0; f < 5; f++) {
      const e = Array.from({ length: N }, () => new T.Quaternion().setFromEuler(new T.Euler(rnd(), rnd(), rnd())));
      for (const r of [own, shared]) { r.position.set(f, 0, 1); e.forEach((x, i) => r.getObjectByName('b' + i).quaternion.copy(x)); r.updateMatrixWorld(true); r.traverse((o) => o.isSkinnedMesh && o.skeleton.update()); }
      for (const n in A) for (let i = 0; i < 60; i++) { A[n].getVertexPosition(i, p); B[n].getVertexPosition(i, q); worst = Math.max(worst, p.distanceTo(q)); }
    }
    assert.equal(worst, 0, '頂點位置差 ' + worst); console.log('PASS 共用骨架後每個頂點位置完全一樣，綁定姿勢不同的不共用，兩個人不共用');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
