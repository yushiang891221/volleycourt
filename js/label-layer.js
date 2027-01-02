// 名牌這類跟著 3D 位置走的網頁文字（CSS2DObject）怎麼擺到畫面上。
// 12-24 使用者「手機遊玩 FPS 平均穩定在 50～55、不會發燙、畫面不變差」：three.js 內建的做法每張畫面把整個場景（約 4200 個零件）翻三遍，
//   只為了找十幾個名牌，慢的手機一張要 3～4 毫秒 → 名牌建立時先記起來，每張只看這幾個。擺的位置、前後順序、什麼時候藏起來，都跟內建的一樣
//   （tests/verify-label-layer.cjs 拿內建的當標準答案比）。
import { Matrix4, Vector3 } from 'three';
import { CSS2DObject as BaseLabel } from 'three/addons/renderers/CSS2DRenderer.js';

const ALL = new Set();   // 每個名牌的弱參照：人物拿掉後名牌會自己被回收，不會越積越多
export class CSS2DObject extends BaseLabel {
  constructor(element) { super(element); ALL.add(new WeakRef(this)); }
}

// 27-01-02 電腦球員的名字（label.ai＝true）不擠成一團：遠的不顯示、跟真人或更近的名字疊到就不顯示；真人的永遠都在。只在電腦版做，手機照舊
//   每 0.15 秒看一次；要再出現得多讓開一點（近 1 公尺、空 10 像素），不會一閃一閃。只改網頁文字的樣式，不碰人和球
const textW = (t) => { let n = 0; for (const c of t) n += c > '\u2e7f' ? 1 : 0.62; return n; };
export function thinLabels(list, far) {
  const put = [], hit = (a, g) => put.some((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + g && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + g);
  const box = (o) => ({ x: o._labX, y: o._labY, w: o.ai ? textW(o.element.textContent) * 9 + 4 : 108, h: o.ai ? 12 : 16 });
  for (const o of list) if (!o.ai && o.element.style.display !== 'none') put.push(box(o));
  for (const o of list) {   // 近的先排
    if (!o.ai || o.element.style.display === 'none') continue;
    const b = box(o), off = Math.sqrt(o._labD) > far - (o._off ? 1 : 0) || hit(b, o._off ? 10 : 0);
    if (!off) put.push(b);
    if (off !== !!o._off) { o._off = off; o.element.classList.toggle('off', off); }
  }
}

const P = new Vector3(), CAM = new Vector3(), VP = new Matrix4();
export class CSS2DRenderer {
  constructor({ element } = {}) {
    this.domElement = element || document.createElement('div'); this.domElement.style.overflow = 'hidden';
    this.w = this.h = 0; this.list = []; this.far = null; this.thinAt = 0;   // far＝() => 幾公尺外的電腦名字不顯示；沒給、給 0（手機）就不整理
  }
  getSize() { return { width: this.w, height: this.h }; }
  setSize(w, h) { this.w = w; this.h = h; this.domElement.style.width = w + 'px'; this.domElement.style.height = h + 'px'; }
  render(scene, camera) {
    if (scene.matrixWorldAutoUpdate === true) scene.updateMatrixWorld();
    if (camera.parent === null && camera.matrixWorldAutoUpdate === true) camera.updateMatrixWorld();
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); CAM.setFromMatrixPosition(camera.matrixWorld);
    const hw = this.w / 2, hh = this.h / 2, list = this.list; list.length = 0;
    for (const ref of ALL) {
      const o = ref.deref(); if (!o) { ALL.delete(ref); continue; }
      let top = o; while (top.parent !== null) top = top.parent; if (top !== scene) continue;   // 不在這個場景裡（人已經拿掉、還沒放上來）：跟內建的一樣不碰
      const el = o.element, st = el.style; P.setFromMatrixPosition(o.matrixWorld); o._labD = P.distanceToSquared(CAM); P.applyMatrix4(VP);
      const show = o.visible === true && P.z >= -1 && P.z <= 1 && o.layers.test(camera.layers) === true, d = show ? '' : 'none';
      if (st.display !== d) st.display = d;
      if (show) {
        o._labX = P.x * hw + hw; o._labY = -P.y * hh + hh;
        o.onBeforeRender(this, scene, camera);
        st.transform = `translate(${-100 * o.center.x}%,${-100 * o.center.y}%)translate(${P.x * hw + hw}px,${-P.y * hh + hh}px)`;
        if (el.parentNode !== this.domElement) this.domElement.appendChild(el);
        o.onAfterRender(this, scene, camera);
      }
      list.push(o);
    }
    list.sort((a, b) => (a.renderOrder !== b.renderOrder ? b.renderOrder - a.renderOrder : a._labD - b._labD));
    for (let i = 0, n = list.length; i < n; i++) { const z = String(n - i), st = list[i].element.style; if (st.zIndex !== z) st.zIndex = z; }   // 近的蓋住遠的；順序沒變就不寫，網頁不用重算
    if (this.far && performance.now() - this.thinAt > 150) { this.thinAt = performance.now(); const far = this.far(); if (far) thinLabels(list, far); }
    list.length = 0;
  }
}
