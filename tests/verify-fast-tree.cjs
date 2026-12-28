'use strict';
// 12-24 使用者「手機 FPS 穩定 50～55、不會發燙」：人物的位置重算只算有變的（js/fast-tree.js）。
//   同樣的人物做兩個，一個用 three.js 內建、一個用新的，隨機亂動一萬多次（轉、移、縮放、加減零件、改完又改回來、只更新一節、直接寫矩陣），每次全部零件的矩陣要逐位元一樣
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), U = (f) => pathToFileURL(f).href;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-'));
  try {
    const three = U(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')), T = await import(three); fs.writeFileSync(path.join(dir, 'f.mjs'), fs.readFileSync(path.join(root, 'js/fast-tree.js'), 'utf8').replace("from 'three'", `from '${three}'`));
    const { fastTree, lazyRotation } = await import(U(path.join(dir, 'f.mjs')));
    {   // 角度有人讀才換算：讀、寫、複製都要跟內建一樣
      const a = new T.Bone(), b = lazyRotation(new T.Bone()), q = new T.Quaternion(), near = (n) => { for (const k of ['x', 'y', 'z']) assert(Math.abs(a.rotation[k] - b.rotation[k]) < 1e-9, n); assert(a.quaternion.angleTo(b.quaternion) < 1e-6, n); };
      for (let i = 0; i < 50; i++) { q.setFromEuler(new T.Euler(Math.sin(i), Math.cos(i * 2), Math.sin(i * 3))); for (const o of [a, b]) o.quaternion.copy(q); near('轉動後讀角度'); for (const o of [a, b]) o.rotation.x += 0.2; near('直接改一個角度'); for (const o of [a, b]) o.rotation.set(1.5 * Math.sin(i * 5), 0.2, -0.3); near('整組改角度'); for (const o of [a, b]) { o.rotateY(0.3); o.lookAt(1, 2, i); } near('內建的轉法'); }
      // 12-28 骨頭要維持瀏覽器的「快的格式」：以前 rotation 改成讀的時候才算的欄位，整根骨頭變慢，每次讀位置、方向都慢
      require('node:v8').setFlagsFromString('--allow-natives-syntax'); const fast = new Function('o', 'return %HasFastProperties(o)'); assert(fast(new T.Bone()) && fast(b), '骨頭被改成慢的格式'); console.log('PASS 骨頭維持快的格式');
      b.quaternion.set(0, 0.6, 0, 0.8); const e = new T.Euler().copy(b.rotation), w = new T.Euler().setFromQuaternion(b.quaternion); assert(e.equals(w) && b.rotation.equals(w) && b.rotation.toArray()[1] === w.y, '複製、比較角度也要是最新的');
      const c = b.clone(); assert(c.quaternion.angleTo(b.quaternion) < 1e-6 && Math.abs(c.rotation.y - b.rotation.y) < 1e-9, '複製');
    }
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = (n) => Math.floor(rnd() * n);
    const make = (fast) => {   // 人（g）→ 公仔＋真人（root，另一條清單）→ 骨頭、網格、自動轉一半的骨頭、不自動算的零件、鏡頭
      let s = 99; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, sc = new T.Scene(), g = new T.Group(), rt = new T.Group(), L = [g, rt]; sc.add(g); g.add(rt); rt.scale.setScalar(0.83);
      for (let i = 0; i < 70; i++) { const o = i % 9 === 0 ? new T.SkinnedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial()) : i % 5 === 0 ? new T.Mesh() : i === 41 ? new T.PerspectiveCamera() : i % 3 ? new T.Bone() : new T.Group(); o.position.set(r(), r(), r()); o.quaternion.set(r(), r(), r(), r()).normalize(); L[ri2(L.length, r)].add(o); L.push(o); }
      const src = L[12], half = L[20]; half.updateMatrix = function () { this.quaternion.copy(src.quaternion); T.Object3D.prototype.updateMatrix.call(this); };
      L[25].matrixAutoUpdate = false; const bones = L.filter((o) => o.isBone); for (const o of L) if (o.isSkinnedMesh) o.bind(new T.Skeleton(bones, bones.map(() => new T.Matrix4())), new T.Matrix4());
      for (const i of [15, 23, 31, 44]) L[i]._treeLate = true; if (fast) { fastTree(rt); fastTree(g); } return { sc, g, rt, L, out: [] };
    };
    const ri2 = (n, r) => Math.floor(r() * n), A = make(false), B = make(true), W = [A, B]; let checks = 0, lite = 0, part = 0, bare = 0;
    const same = (step) => { for (let i = 0; i < A.L.length; i++) { const a = A.L[i], b = B.L[i]; for (const k of ['matrixWorld', 'matrix', 'bindMatrixInverse', 'matrixWorldInverse']) if (a[k]) for (let e = 0; e < 16; e++) if (a[k].elements[e] !== b[k].elements[e]) assert.fail(`第 ${step} 步 零件 ${i} ${k}[${e}] 內建 ${a[k].elements[e]} 新的 ${b[k].elements[e]}`); checks++; } };
    const inTree = (o, w) => { for (; o; o = o.parent) if (o === w.g) return true; return false; };
    for (let step = 0; step < 12000; step++) {
      const op = ri(13), i = 2 + ri(A.L.length - 2), v = [rnd(), rnd(), rnd(), rnd()], j = ri(A.L.length);
      for (const w of W) { const o = w.L[i];
        if (op === 0) o.quaternion.set(...v).normalize(); else if (op === 1) o.position.set(v[0], v[1], v[2]); else if (op === 2) w.rt.position.y = v[0]; else if (op === 3) w.g.position.set(v[0], 0, v[1]); else if (op === 4) w.g.rotation.y = v[0] * 6;
        else if (op === 5) { const q = o.quaternion.clone(); o.quaternion.set(...v).normalize(); o.updateMatrixWorld(true); o.quaternion.copy(q); }   // 試一下又改回來
        else if (op === 6) o.updateMatrixWorld(true); else if (op === 7) o.updateWorldMatrix(false, false); else if (op === 8 && v[0] < 0.3) o.scale.setScalar(0.5 + v[1]);
        else if (op === 9 && v[0] < 0.2) { const p = w.L[j]; let bad = false; for (let x = p; x; x = x.parent) if (x === o) bad = true; if (!bad && i !== 12 && i !== 20) p.add(o); }   // 換到別的地方掛
        else if (op === 10 && v[0] < 0.1) { const m = new T.Object3D(); m.position.set(v[1], v[2], v[3]); o.add(m); w.L.push(m); } else if (op === 11) o.matrixWorld.elements[12] += 1; else if (op === 12 && w.L[25].matrixAutoUpdate === false) w.L[25].matrix.elements[13] = v[0]; }
      // 12-25 擺姿勢途中只算主要的（treeLite）：主要零件當下就要跟內建一樣；沒算到的（手指、末端網格）下一次整個算時要補上（由下面的 same 檢查；網格不比，末端網格剛掛上東西要等整個算才會發現）；網格不比，末端網格剛掛上東西時要等整個算才會發現
      if (ri(2) === 0) { const k = ri(2), a = k ? A.rt : A.g, b = k ? B.rt : B.g; a.updateMatrixWorld(true); b.treeLite(); lite++; a.traverse((x) => { let late = false, own = false; for (let y = x; y && y !== a; y = y.parent) { if (y._treeLate) late = true; if (y === A.rt) own = true; } if (late || own || x.isCamera) return; for (let y = x; y && y !== a; y = y.parent) if (y.isCamera || y.isMesh) return; const z = B.L[A.L.indexOf(x)]; for (let e = 0; e < 16; e++) if (x.matrixWorld.elements[e] !== z.matrixWorld.elements[e]) assert.fail(`第 ${step} 步 只算主要的：零件 ${A.L.indexOf(x)} 不一樣`); part++; }); }
      if (step % 40 === 0) {   // 12-25 沒東西要畫的骨頭畫圖時先藏：藏了之後，要畫的一件都不能少走到
        for (const w of W) w.sc.updateMatrixWorld(true); const seen = (hid) => { const S = new Set(), go = (o) => { if (hid.has(o)) return; if (o.isMesh || o.isCamera) S.add(o); o.children.forEach(go); }; go(B.sc); return S; }, all = seen(new Set()), left = seen(new Set([...B.g.treeBare(), ...B.rt.treeBare()]));
        assert.equal(left.size, all.size, '藏骨頭不能藏到要畫的東西'); bare += B.g.treeBare().length + B.rt.treeBare().length;
      }
      if (ri(3) === 0) { const k = ri(3); for (const w of W) (k === 0 ? w.sc : k === 1 ? w.g : w.rt).updateMatrixWorld(true); if (k < 2) same(step); }
    }
    for (const w of W) w.sc.updateMatrixWorld(); same('最後'); assert(inTree(B.L[30], B)); console.log(`PASS 只算有變的，結果跟內建逐位元一樣（比了 ${checks} 個零件）`); assert(lite > 4000 && part > 40000, `只算主要的比太少 ${lite} ${part}`); console.log(`PASS 擺姿勢途中只算主要的 ${lite} 次，當下的主要零件和之後補算的全部零件都一樣`);
    assert(bare > 300, `沒東西要畫的骨頭太少 ${bare}`); console.log(`PASS 畫圖時藏起沒東西要畫的骨頭 ${bare} 串，要畫的一件都沒少`);
    let n = 0; const M = T.Matrix4.prototype, mm = M.multiplyMatrices; M.multiplyMatrices = function (a, b) { n++; return mm.call(this, a, b); }; const C = make(false), D = make(true); C.g.updateMatrixWorld(true); D.g.updateMatrixWorld(true); n = 0; C.g.updateMatrixWorld(true); const na = n; n = 0; D.g.updateMatrixWorld(true); const nb = n; M.multiplyMatrices = mm;
    assert(nb < na / 6, `沒動的時候內建乘 ${na} 次、新的 ${nb} 次`); console.log(`PASS 沒動的時候：內建乘 ${na} 次，新的 ${nb} 次`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
