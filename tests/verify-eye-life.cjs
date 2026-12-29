'use strict';
// 12-29 樣板一球：眨眼、眼睛看球（js/eye-life.js）、手腳深淺（js/skin-form.js）。開關關著時跟以前一樣；只動最近 3 個人；閉得起來；看的方向對；眨眼不會太多或不眨
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), U = (f) => pathToFileURL(f).href, read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eye-'));
  try {
    const three = U(path.join(root, 'js/vendor/three-0.160.0/build/three.module.js')), T = await import(three), src = read('js/avatar-real.js');
    fs.writeFileSync(path.join(dir, 'e.mjs'), read('js/eye-life.js').replace("from 'three'", `from '${three}'`)); fs.writeFileSync(path.join(dir, 's.mjs'), read('js/skin-form.js').replace("from 'three'", `from '${three}'`));
    const E = await import(U(path.join(dir, 'e.mjs'))), S = await import(U(path.join(dir, 's.mjs')));
    for (const f of [E.EYE_ON, S.FORM_ON]) { delete globalThis.VBSettings; assert.equal(f(), false); globalThis.VBSettings = { sample: false }; assert.equal(f(), false); globalThis.VBSettings = { sample: true }; assert.equal(f(), true); }
    for (const [name, use, gate] of [['lidMorph', /lidMorph\(out/g, 'if (EYE_ON())'], ['eyeMat', /eyeMat\(R/g, 'if (EYE_ON())'], ['skinForm', /skinForm\(T/g, 'if (FORM_ON())'], ['formGlsl', /formGlsl\(sh\)/g, 'if (fm)'], ['eyeTick', /eyeTick\(EYE_C/g, 'if (EYE_C)']]) { const L = src.split('\n').filter((l) => use.test(l) && !/^import/.test(l)); assert.equal(L.length, 1, name + ' 應該只接一處'); assert(L[0].includes(gate), name + ' 要看開關'); }
    assert(!/attributes\.position\.(set|array)|P\.setXYZ/.test(read('js/skin-form.js')), '手腳深淺不能動到點的位置');
    // 12-29 嘴邊小白點：嘴巴裡面那片不能跟睫毛一起往前推（牙齒會透過臉皮），也不能不畫（嘴唇的縫會看穿）
    assert(src.includes("const mouth = /FaceMouth/.test(f.mn)") && src.includes("(f.kind === 'line' && !mouth)) { m.material.polygonOffset = true"), '嘴巴裡面不能往前推'); assert(!/isHiddenPart = .*Mouth/.test(src), '嘴巴裡面要畫，塞住嘴唇的縫');
    // 閉眼：上緣和下緣的點要碰在一起，嘴巴那邊不動
    const N = 24, rim = (s) => { const at = (k, h) => new T.Vector3(s * (0.015 + 0.03 * k / N), h * Math.sin(Math.PI * k / N), -0.08); return { pts: [...Array.from({ length: N + 1 }, (_, k) => at(k, 0.012)), ...Array.from({ length: N - 1 }, (_, k) => at(k + 1, -0.008))] }; }, rims = { 1: rim(1), '-1': rim(-1) };
    const pts = [...rims[1].pts, ...rims[-1].pts, new T.Vector3(0, -0.06, -0.08)], g = new T.BufferGeometry().setFromPoints(pts); E.lidMorph([{ f: { kind: 'skin', mn: 'Face_00_SKIN' }, geo: g }], rims, N);
    const bk = g.attributes.bk, y = (i) => pts[i].y + bk.getY(i) * 0.04; for (const o of [0, 2 * N]) for (let k = 1; k < N; k++) assert(Math.abs(y(o + k) - y(o + N + k)) < 0.0004, `第 ${k} 段閉不起來`); assert.equal(bk.getY(pts.length - 1), 0, '嘴巴不能跟著動');
    // 看球、眨眼
    const box = new T.Box3(new T.Vector3(-0.08, -0.12, -0.1), new T.Vector3(0.08, 0.12, 0.1)), man = () => { const m = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial()), R = { headF: new T.Group() }; R.headF.userData.box = box; E.eyeMat(R, m.material, 'iris', m.geometry); return R; }, P = Array.from({ length: 6 }, man), cand = (n) => P.slice(0, n).map((R, i) => ({ R, d: 2 + i }));
    let t = 1000; const run = (c, ball, s) => { for (let i = 0; i < s * 60; i++) E.eyeTick(c, ball, (t += 1000 / 60)); }, gz = (i) => P[i].eye.gz.value;
    run(cand(6), new T.Vector3(2, 0, -3), 1); assert(gz(0).x > 0.003); assert.equal(P.filter((R) => R.eye.gz.value.x !== 0).length, 3, '只動最近 3 個人');
    run(cand(6), new T.Vector3(-2, 0, -3), 1); assert(gz(0).x < -0.003); run(cand(6), new T.Vector3(0, 3, -3), 1); assert(gz(0).y > 0.002 && Math.abs(gz(0).x) < 0.0005); run(cand(6), new T.Vector3(0, 0, 4), 1); assert(gz(0).length() < 0.0005, '球在背後就看前面');
    run([{ R: P[0], d: 30 }], new T.Vector3(2, 0, -3), 0.1); assert(P.every((R) => R.eye.gz.value.length() === 0 && R.eye.bk.value === 0), '走遠了要回到平常');
    let n = 0, was = 0, open = 0; for (let i = 0; i < 60 * 120; i++) { E.eyeTick(cand(1), null, (t += 1000 / 60)); const v = P[0].eye.bk.value; assert(v >= 0 && v <= 1); if (v > 0.9 && !was) n++; was = v > 0.9; if (v < 0.05) open++; }
    assert(n >= 16 && n <= 60, '兩分鐘眨了 ' + n + ' 次'); assert(open / 7200 > 0.85, '大部分時間眼睛要張著');
    console.log(`PASS 開關關著不動、只動最近 3 個人、閉得起來、看的方向對、兩分鐘眨 ${n} 次`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
