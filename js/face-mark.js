// 臉上小特徵（12-23 使用者看過對照圖「六種都做」，雀斑不要）：痣、腮紅、眼影、OK 繃、鼻貼、比賽臉彩。
// 不加面、不多畫一次：臉皮上色時多查一張正面投影的小圖。圖以兩眼中間為原點、兩眼距離當 1（x 往畫面右、y 往下），換臉型、眼距都對得上。
// 同一種大家共用一張圖，沒有人用就不做。編號跟 js/real-look.js 的 REAL_OPTIONS.mark 一樣，不能改順序。
import * as THREE from 'three';

const W = 512, SPAN = 2.4, EY = 0.42;   // 圖寬＝2.4 個眼距，眼睛在從上面數 0.42 的高度；邊緣一定要留透明（超出圖的地方會沿用邊緣）
const dot = (x, a, b, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
const hex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
function soft(x, a, b, rx, ry, c, al, rot = 0) {   // 邊緣暈開的橢圓
  x.save(); x.translate(a, b); x.rotate(rot); x.scale(rx, ry);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, c + hex(al)); g.addColorStop(0.55, c + hex(al * 0.59)); g.addColorStop(1, c + '00');
  x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
}
const rr = (x, w, h, r) => { x.beginPath(); x.roundRect(-w / 2, -h / 2, w, h, r); };
const DRAW = [
  null,
  (x) => dot(x, 0.6, 0.35, 0.024, '#3a2420'),   // 痣
  (x) => { for (const q of [-1, 1]) soft(x, q * 0.6, 0.42, 0.32, 0.19, '#e8484e', 0.62, q * -0.15); soft(x, 0, 0.42, 0.14, 0.08, '#f0686a', 0.22); },   // 腮紅
  (x) => { for (const q of [-1, 1]) { soft(x, q * 0.6, -0.2, 0.44, 0.24, '#8E2F55', 0.78, q * -0.18); soft(x, q * 0.8, -0.1, 0.22, 0.2, '#8E2F55', 0.6); } },   // 眼影
  (x) => {   // OK 繃
    x.translate(0.56, 0.46); x.rotate(-0.4); rr(x, 0.4, 0.14, 0.07); x.fillStyle = '#C47F4E'; x.fill(); x.lineWidth = 0.014; x.strokeStyle = '#7A4526'; x.stroke();
    rr(x, 0.14, 0.13, 0.01); x.fillStyle = '#E2B78E'; x.fill(); for (const q of [-1, 1]) for (const k of [-0.03, 0.03]) dot(x, q * 0.125, k, 0.01, '#8A5432');
  },
  (x) => {   // 鼻貼
    x.translate(0, 0.24); rr(x, 0.46, 0.13, 0.045); x.fillStyle = '#DCDCDA'; x.fill(); x.lineWidth = 0.014; x.strokeStyle = '#6E6A66'; x.stroke();
    x.lineWidth = 0.008; for (const k of [-0.13, 0.13]) { x.beginPath(); x.moveTo(k, -0.06); x.lineTo(k, 0.06); x.stroke(); }
  },
  (x) => { for (const q of [-1, 1]) for (let i = 0; i < 2; i++) { x.save(); x.translate(q * 0.58, 0.4 + i * 0.115); x.rotate(q * 0.12); x.fillStyle = i ? '#FFFFFF' : '#F07C24'; rr(x, 0.34 - i * 0.06, 0.07, 0.012); x.fill(); x.restore(); } },   // 比賽臉彩
];
const TINT = [0, 0, 1, 1, 0, 0, 0];   // 1＝化妝類（腮紅、眼影）：顏色跟著膚色變深，深膚色才不會像貼上去的
const TEX = [];
function markTex(i) {
  if (TEX[i]) return TEX[i];
  const c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'), u = W / SPAN; x.translate(W / 2, W * EY); x.scale(u, u); DRAW[i](x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (TEX[i] = t);
}
// gf＝臉那一組（js/avatar-real.js attachHead 的 headF），要在 patchLit 之前叫；臉朝 -Z、角色左眼在 +x
export function faceMark(gf, i) {
  if (!DRAW[i]) return;
  const s = [[0, 0, 0], [0, 0, 0]], skins = [];
  gf.traverse((m) => {
    if (m.userData.kind === 'skin' && !m.userData.of) skins.push(m);
    if (m.userData.kind !== 'iris') return;
    const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count;
    for (let k = 0; k < n; k++) { const v = ix ? ix.getX(k) : k, a = s[p.getX(v) >= 0 ? 0 : 1]; a[0] += p.getX(v); a[1] += p.getY(v); a[2]++; }
  });
  if (!s[0][2] || !s[1][2]) return;
  const xl = s[0][0] / s[0][2], xr = s[1][0] / s[1][2], ey = (s[0][1] + s[1][1]) / (s[0][2] + s[1][2]);
  const U = { uMk: { value: markTex(i) }, uMe: { value: new THREE.Vector4((xl + xr) / 2, ey, (xl - xr) * SPAN, EY) }, uMt: { value: TINT[i] } };
  for (const m of skins) {
    const mt = m.material, prev = mt.onBeforeCompile, key = mt.customProgramCacheKey();
    mt.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mt, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform vec4 uMe; varying vec3 vMk;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vMk = vec3(0.5 - (position.x - uMe.x) / uMe.z, 1.0 - uMe.w + (position.y - uMe.y) / uMe.z, -normal.z);`);
      sh.fragmentShader = 'uniform sampler2D uMk; uniform float uMt; varying vec3 vMk;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec4 mk = texture2D(uMk, vMk.xy); mk.rgb *= mix(1.0, min(1.0, pow(dot(diffuse, vec3(0.299, 0.587, 0.114)), 0.6)), uMt); diffuseColor.rgb = mix(diffuseColor.rgb, mk.rgb, mk.a * smoothstep(0.05, 0.3, vMk.z)); }`);
    };
    mt.customProgramCacheKey = () => key + '+mk'; mt.needsUpdate = true;
  }
}
