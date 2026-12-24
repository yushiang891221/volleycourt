// 畫面最後一段：廣角收邊、關燈變暗、色調轉換、邊緣平滑（SMAA）。
// 12-24 使用者「電腦跟手機都要做到」（FPS 穩定 50～55、畫面不變差）：電腦慢的幾乎都是內建顯示晶片，量過 1920×1080 光這一段就要 15 毫秒（60 張一秒每張只有 16.6）。
//   演算法跟以前一樣，只省白做的工：
//   1. 廣角、變暗、色調本來各一趟、每趟都要讀寫整個畫面 → 合成一趟
//   2. 轉完色調的畫面本來就是 0～255，暫存不用再用大一倍的格式；邊緣、權重兩張也是
//   3. 算平滑權重那一趟很貴，但只有「有邊緣的點」用得到 → 第一趟順便在深度圖做記號，沒邊緣的點直接跳過
//   tests/verify-post-final.cjs 比對新舊兩種畫出來的顏色
import { AlwaysDepth, Color, DepthTexture, GreaterDepth, LinearFilter, RGFormat, UnsignedByteType, WebGLRenderTarget } from 'three';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CLR = new Color();
export class FinalPass extends SMAAPass {
  // state()：這一格的 { k 廣角收多少（0＝關）, aspect, dim 變暗乘多少（1＝不變） }
  constructor(state) {
    super(1, 1); this.state = state; this.smooth = true;
    this.edgesRT.dispose(); this.weightsRT.dispose();
    const depth = new DepthTexture(1, 1), o = { depthBuffer: true, stencilBuffer: false, type: UnsignedByteType, generateMipmaps: false, depthTexture: depth };
    this.edgesRT = new WebGLRenderTarget(1, 1, { ...o, format: RGFormat }); this.weightsRT = new WebGLRenderTarget(1, 1, o);
    this.colorRT = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    this.uniformsWeights.tDiffuse.value = this.edgesRT.texture; this.uniformsBlend.tDiffuse.value = this.weightsRT.texture;
    Object.assign(this.materialEdges, { depthTest: true, depthWrite: true, depthFunc: AlwaysDepth });
    Object.assign(this.materialWeights, { depthTest: true, depthWrite: false, depthFunc: GreaterDepth });
    // 記號：有邊緣的點深度寫 0.25、其他是清掉的 1；第二趟畫在 0.75 → 只有比 0.25 遠、比 1 近的地方會算（不用「剛好相等」，不同顯示晶片算出來可能差一點點）
    for (const [m, z] of [[this.materialEdges, '-0.5'], [this.materialWeights, '0.5']]) { const a = m.vertexShader; m.vertexShader = a.replace(/(gl_Position = [^;]+;)/, '$1 gl_Position.z = ' + z + ' * gl_Position.w;'); if (a === m.vertexShader) console.warn('[畫面] 邊緣記號沒有套上（three.js 換版了？）'); }
    Object.assign(this.materialBlend, { depthTest: false, depthWrite: false });
    this.tone = new OutputPass(); const m = this.tone.material; Object.assign(m, { depthTest: false, depthWrite: false });
    Object.assign(m.uniforms, { k: { value: 0 }, aspect: { value: 1 }, dim: { value: 1 } });
    const a = 'gl_FragColor = texture2D( tDiffuse, vUv );', s0 = m.fragmentShader;
    // 很飽和的顏色（例如排球的黃色）經過 AgX 會有一點負值，轉成螢幕顏色時負數開次方＝無效數字（NaN），SMAA 再把它擴散成球邊的綠色鋸齒：
    //   在 AgX 之後、轉成螢幕顏色之前把負值改成 0（大廳、監視器小視窗不經過這裡，同樣的保護在 js/ball-look.js）
    m.fragmentShader = s0.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform float k; uniform float aspect; uniform float dim;')
      .replace(a, `vec2 p = vUv * 2.0 - 1.0; float r2 = (p.x * p.x * aspect * aspect + p.y * p.y) / (aspect * aspect + 1.0);
			gl_FragColor = texture2D( tDiffuse, k > 0.0 ? p * (1.0 + k * r2) / (1.0 + k) * 0.5 + 0.5 : vUv ); gl_FragColor.rgb *= dim;`)
      .replace('#ifdef SRGB_TRANSFER', 'gl_FragColor.rgb = max( gl_FragColor.rgb, vec3( 0.0 ) );\n\t\t\t#ifdef SRGB_TRANSFER');
    if (!s0.includes(a) || !m.fragmentShader.includes('vec3( 0.0 )')) console.warn('[畫面] 最後一段沒有套上（three.js 換版了？）');
  }
  setSize(w, h) { super.setSize(w, h); this.colorRT.setSize(w, h); }
  render(r, writeBuffer, readBuffer) {
    const s = this.state(), u = this.tone.material.uniforms, out = this.renderToScreen ? null : writeBuffer, auto = r.autoClear, al = r.getClearAlpha(); r.getClearColor(CLR);
    u.k.value = s.k; u.aspect.value = s.aspect; u.dim.value = s.dim; r.autoClear = false;
    try {
      this.tone.clear = false; this.tone.renderToScreen = !this.smooth && !out; this.tone.render(r, this.smooth ? this.colorRT : out, readBuffer);
      if (!this.smooth) return;
      r.setClearColor(0x000000, 0);
      const q = this.fsQuad, pass = (m, rt) => { q.material = m; r.setRenderTarget(rt); q.render(r); };
      this.uniformsEdges.tDiffuse.value = this.uniformsBlend.tColor.value = this.colorRT.texture;
      r.setRenderTarget(this.edgesRT); r.clear(true, true, false); pass(this.materialEdges, this.edgesRT);   // 沒邊緣的點不會寫深度
      r.setRenderTarget(this.weightsRT); r.clear(true, false, false); pass(this.materialWeights, this.weightsRT);   // 深度對得上的點才算
      pass(this.materialBlend, out);
    } finally { r.setClearColor(CLR, al); r.autoClear = auto; }
  }
  dispose() { super.dispose(); this.colorRT.dispose(); this.tone.dispose(); }
}
