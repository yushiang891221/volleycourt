'use strict';
// 12-24 使用者「手機 FPS 穩定 50～55、不會發燙」：名牌改成只看名牌自己，不再每張翻整個場景（js/label-layer.js）。
//   拿 three.js 內建的 CSS2DRenderer 當標準答案：同樣的場景、鏡頭，位置、藏不藏、前後順序要一模一樣
const path = require('node:path'), fs = require('node:fs'), os = require('node:os'), assert = require('node:assert/strict'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), V = path.join(root, 'js/vendor/three-0.160.0'), U = (f) => pathToFileURL(f).href;
class El { constructor() { this.style = {}; this.parentNode = null; this.kids = []; } setAttribute() {} appendChild(e) { e.parentNode?.removeChild(e); this.kids.push(e); e.parentNode = this; } removeChild(e) { this.kids.splice(this.kids.indexOf(e), 1); e.parentNode = null; } }
globalThis.Element = El; globalThis.document = { createElement: () => new El() };
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'label-')), put = (n, s) => { fs.writeFileSync(path.join(dir, n), s); return U(path.join(dir, n)); };
  try {
    const three = U(path.join(V, 'build/three.module.js'));
    const css = put('css.mjs', fs.readFileSync(path.join(V, 'examples/jsm/renderers/CSS2DRenderer.js'), 'utf8').replace("from 'three'", `from '${three}'`));
    const lay = put('lay.mjs', fs.readFileSync(path.join(root, 'js/label-layer.js'), 'utf8').replace("from 'three'", `from '${three}'`).replace("from 'three/addons/renderers/CSS2DRenderer.js'", `from '${css}'`));
    const T = await import(three), A = await import(css), B = await import(lay);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const make = (M) => { const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 844 / 390, 0.1, 600), R = new M.CSS2DRenderer(), L = []; R.setSize(844, 390); scene.add(cam);
      for (let i = 0; i < 14; i++) { const g = new T.Group(), o = new M.CSS2DObject(new El()); o.position.y = 2; g.add(o); scene.add(g); L.push({ g, o }); } return { scene, cam, R, L }; };
    const a = make(A), b = make(B), look = (w) => w.L.map(({ o }) => [o.element.style.display, o.element.style.transform, String(o.element.style.zIndex), !!o.element.parentNode]);
    let shown = 0, hid = 0;
    for (let f = 0; f < 200; f++) {
      const r = Array.from({ length: 80 }, rnd);
      for (const w of [a, b]) {
        w.cam.position.set(r[0] * 10 - 5, 1 + r[1] * 3, r[2] * 10 - 5); w.cam.rotation.set(r[3] - 0.5, r[4] * 6, 0, 'YXZ');
        w.L.forEach(({ g, o }, i) => { g.position.set(r[5 + i] * 18 - 9, 0, r[20 + i] * 18 - 9); o.visible = r[35 + i] > 0.15; g.visible = r[50 + i] > 0.1; o.renderOrder = r[65 + i] > 0.8 ? 1 : 0;
          if (f % 20 === i) { if (g.parent) w.scene.remove(g); else w.scene.add(g); } });
        const au = f % 2; w.scene.matrixWorldAutoUpdate = !!au; if (!au) w.scene.updateMatrixWorld(); w.R.render(w.scene, w.cam);
      }
      assert.deepEqual(look(b), look(a), `第 ${f} 張跟內建的不一樣`); for (const x of look(b)) x[0] === '' ? shown++ : hid++;
    }
    assert(shown > 300 && hid > 300, `看得到 ${shown}、藏起來 ${hid}：兩種都要測到`);
    let seen = 0; b.scene.traverse = () => { seen++; }; b.R.render(b.scene, b.cam); assert.equal(seen, 0, '不能再翻整個場景');
    // 27-01-02 電腦的名字不擠成一團：遠的、疊到真人或更近的不顯示；真人的永遠都在；在邊邊上不會一閃一閃
    const tag = (x, y, d, ai, t = 'AI・1') => ({ ai, _labX: x, _labY: y, _labD: d * d, element: { textContent: t, style: { display: '' }, cls: 0, classList: { toggle(c, on) { this.n = (this.n || 0) + 1; this.off = on; } } } }), off = (o) => !!o._off;
    { const near = tag(100, 100, 5, true), same = tag(110, 102, 6, true), far = tag(300, 100, 13, true), man = tag(500, 100, 14, false, '小明'), onMan = tag(520, 100, 4, true), ok = tag(700, 100, 11, true), L = [onMan, near, same, ok, far, man];
      B.thinLabels(L, 12); assert.deepEqual([near, same, far, man, onMan, ok].map(off), [false, true, true, false, true, false], '近的留、疊到的收、遠的收、真人不收');
      B.thinLabels(L, 99); assert.equal(off(far), false, '看比賽時遠的也顯示'); }
    { const o = tag(0, 0, 11.9, true); let n = 0; for (let i = 0; i < 60; i++) { o._labD = (12 + (i % 2 ? 0.3 : -0.3)) ** 2; const was = off(o); B.thinLabels([o], 12); if (was !== off(o)) n++; } assert(n <= 1, '在 12 公尺上下晃，不能一直閃：' + n); }
    console.log(`PASS 名牌位置、藏起來、前後順序跟內建的一樣（200 張，看得到 ${shown} 次、藏 ${hid} 次）`);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch((e) => { console.error('FAIL', e.message || e); process.exit(1); });
