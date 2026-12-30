// 12-26 使用者「整體畫面就是有精緻高級的感覺 但是我們的就是不夠精緻不夠好看」：人和球的受光（同一套算法，人跟球才像同一個遊戲）
//   以前：亮暗只有兩段、暗面還有七成亮 → 平塗像貼紙；黑邊粗；球是寫實畫法，跟人不搭
//   現在：明暗有過渡、暗面帶顏色（皮膚偏暖紅、衣服偏冷）、頭髮一圈淡淡的光澤、上緣有天花板燈的光邊、黑邊變細變淡
//   12-26 先只有體育館用，使用者看過說「可以」、再選「其他場地」→ 現在到處都用（預設開著）；每個場地的燈不一樣，各有一組微調（TUNE_BASE、球館 hallShade）
//   娛樂模式關燈、手機太慢時會關掉（球館 hallShade）：關著的時候跟以前的畫法一模一樣
//   不多讀圖、不多畫東西，只是每個點多幾行算式。畫法只有一種（不同材質用參數分），不會多編譯
import * as THREE from 'three';
const G = { uLk: { value: 0 }, uOlK: { value: 1 }, uOlH: { value: 1080 }, uLkA: { value: new THREE.Vector3(1, 1, 1) }, uLkK: { value: new THREE.Vector2(1, 1) } };   // uLkA＝暗面再乘的顏色、uLkK＝光邊、光澤的倍數
export const SHADE = G;
// 亮暗的坡度（0～1）：背光 → 交界 → 正對光
const S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 場地微調：lo＝背光多亮（越大明暗差越小）、rim 光邊、sp 光澤、a 暗面的顏色
export const TUNE_BASE = { lo: 0.16, rim: 1, sp: 1, a: [1, 1, 1] };
let TUNE = TUNE_BASE;
const N = 64, curve = (x) => TUNE.lo + (0.66 - TUNE.lo) * S(-0.1, 0.26, x) + 0.34 * S(0.12, 0.95, x), OLD = (x) => (x < 0 ? 178 / 255 : 1);
export const RAMP = (() => { const t = new THREE.DataTexture(new Uint8Array(N * 4), N, 1); return t; })();
const fill = (f) => { RAMP.minFilter = RAMP.magFilter = f === OLD ? THREE.NearestFilter : THREE.LinearFilter; for (let i = 0; i < N; i++) RAMP.image.data.fill(Math.round(255 * f((i + 0.5) / N * 2 - 1)), i * 4, i * 4 + 3), RAMP.image.data[i * 4 + 3] = 255; RAMP.needsUpdate = true; };
fill(OLD);
// 黑邊：大家共用幾份材質，換顏色就好
const OL = new Set(), OL_NEW = 0x3B2A30, OL_OLD = 0x2A1E1C;
export function olMat(m) { m.transparent = true; m.color.setHex(G.uLk.value ? OL_NEW : OL_OLD); OL.add(m); m.addEventListener('dispose', () => OL.delete(m)); return m; }
// 12-28 大升級「黑邊斷斷續續」：以前線粗是固定幾公釐，離鏡頭 2 公尺就不到一個像素 → 只冒出一點一點、一動就閃
//   現在照畫面算：至少 OL_PX 個像素（畫面越清楚越多，看起來一樣粗）；人在畫面上小到一個程度就慢慢淡掉，olCull 接著整個不畫
//   n＝往外推的方向（模型座標）；w＝近看時多粗（公尺，照模型縮放）；OL_CULL＝每公尺剩幾個像素就不畫
// 12-31 使用者看圖說「修」：稻田的水面不透明，但黑邊算半透明、排在水面之後才畫 → 泡在水裡的小腿透出一圈黑線。水面以下的黑邊不畫；水面多高寫在那個場景的 userData.olCut（沒寫＝整圈照舊）
const OL_CUT = { value: -99 };
export const OL_CULL = 130, OL_VP = new THREE.Vector4(), olSee = (r, s) => { G.uOlH.value = r.getCurrentViewport(OL_VP).w; OL_CUT.value = s?.userData.olCut ?? -99; };   // 每次畫之前看現在畫多高（大廳、縮圖、重播的大小都不一樣）
export function olShader(sh, w, n, back = 0.003) {   // back＝深度往後幾公尺
  sh.uniforms.uOl = { value: w }; sh.uniforms.uOlB = { value: back }; sh.uniforms.uOlK = G.uOlK; sh.uniforms.uOlH = G.uOlH; sh.uniforms.uOlCut = OL_CUT;
  sh.vertexShader = 'uniform float uOl, uOlK, uOlH, uOlB, uOlCut;\nvarying vec2 vOlA;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  float olS = projectionMatrix[1][1] * uOlH * 0.5 / max(0.05, -mvPosition.z), olT = max(1.25, uOlH * 0.0012) * (uOl < 0.001 ? 0.8 : 1.0);
  mvPosition.xyz += normalize(normalMatrix * (${n})) * max(uOl * uOlK * length(modelViewMatrix[0].xyz), olT / olS);
  gl_Position = projectionMatrix * mvPosition; vec4 olB = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - uOlB, 1.0); gl_Position.z = olB.z / olB.w * gl_Position.w;   /* 深度往後一點：貼在一起的髮片、布料之間不會冒出小點，只留外圈的線 */
  vOlA = vec2(smoothstep(${OL_CULL.toFixed(1)}, ${(OL_CULL * 1.9).toFixed(1)}, olS), dot(viewMatrix[1].xyz, mvPosition.xyz - viewMatrix[3].xyz) - uOlCut);   /* 第二個＝比水面高幾公尺 */`);
  sh.fragmentShader = 'varying vec2 vOlA;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vOlA.x * smoothstep(0.0, 0.01, vOlA.y);');
}
// 各種材質：t＝暗面的顏色、b＝明暗交界多一點的顏色、s＝光澤（強度、集中、頭髮 1）、r＝光邊
const KIND = {
  cloth: { t: [0.93, 0.96, 1.08], b: [0, 0, 0], s: [0, 20, 0], r: 0.55 },
  skin: { t: [1.05, 0.96, 0.94], b: [0.07, 0.012, 0.006], s: [0.05, 14, 0], r: 0.5 },
  face: { t: [1.04, 0.97, 0.95], b: [0.04, 0.008, 0.004], s: [0, 14, 0], r: 0.4, f: 0.62 },   // 臉：明暗收小，嘴巴、鼻子旁邊才不會像鬍子
  hair: { t: [0.94, 0.95, 1.10], b: [0, 0, 0], s: [0.16, 46, 1], r: 0.4 },
  shoe: { t: [0.90, 0.95, 1.12], b: [0, 0, 0], s: [0.22, 34, 0], r: 0.45 },
};
export const kindOf = (o) => (o.userData?.hair ? 'hair' : o.userData?.kind === 'skin' ? 'face' : o.name === 'Human' || o.name === 'feet' ? 'skin' : o.name === 'shoes' ? 'shoe' : 'cloth');
export function shadeUniforms(sh, kind) { const k = KIND[kind] || KIND.cloth; Object.assign(sh.uniforms, G); sh.uniforms.uLkT = { value: new THREE.Vector3(...k.t) }; sh.uniforms.uLkB = { value: new THREE.Vector3(...k.b) }; sh.uniforms.uLkS = { value: new THREE.Vector4(...k.s, k.r) }; sh.uniforms.uLkF = { value: k.f || 0 }; }
export const SHADE_HEAD = 'uniform float uLk, uLkF; uniform vec2 uLkK; uniform vec3 uLkT, uLkB, uLkA; uniform vec4 uLkS;\n';
// 12-30 手機降溫（使用者「繼續想辦法降」）：同樣的公式換成比較短的寫法，樣子不變：光澤、頭髮那圈光只用幾個內積算，不用每一點求好幾次單位向量、開根號
//   lkQ／lkM＝法線跟「光和視線中間那個方向」的內積（平方後才用，所以次方減半）；分母、次方的底數都墊一個很小的數，正對著光、頭頂朝上時才不會冒黑點白點
//   shadeGlsl 會用文字換掉 uLkT、uLkB、uLkF、uLkS.w：名字和寫法要留著
const SHADE_GLSL = `if (uLk > 0.5) {
  vec3 lkV = normalize(vViewPosition), lkU = viewMatrix[1].xyz;   // lkU＝朝上（鏡頭沒有縮放，直接拿就是單位長）
  #if NUM_DIR_LIGHTS > 0
    vec3 lkL = directionalLights[0].direction, lkC = directionalLights[0].color;
  #else
    vec3 lkL = lkU, lkC = vec3(1.0);
  #endif
  float lkD = dot(normal, lkL), lkE = dot(normal, lkV), lkW = dot(normal, lkU), lkA = smoothstep(-0.15, 0.45, lkD), lkF = 1.0 - saturate(lkE);
  outgoingLight = mix(outgoingLight, diffuseColor.rgb * RECIPROCAL_PI * lkC * 0.78 + reflectedLight.indirectDiffuse, uLkF);
  outgoingLight *= mix(uLkT * uLkA, vec3(1.0), lkA);
  outgoingLight += diffuseColor.rgb * uLkB * lkC * (lkA * (1.0 - lkA));
  if (uLkS.x > 0.0) {
    float lkM = max(2.0 + 2.0 * dot(lkL, lkV), 1e-4), lkQ = lkD + lkE, lkP;
    if (uLkS.z > 0.5) { lkQ = dot(lkU, lkL + lkV) - lkQ * lkW; lkP = 1.0 - lkQ * lkQ / (lkM * max(1.0 - lkW * lkW, 1e-6)); }
    else { lkQ = max(lkQ, 0.0); lkP = min(lkQ * lkQ / lkM, 1.0); }
    outgoingLight += (diffuseColor.rgb * 1.3 + 0.04) * lkC * (uLkS.x * uLkK.y * pow(max(lkP, 1e-6), uLkS.y * 0.5) * lkA);
  }
  outgoingLight += (diffuseColor.rgb * 0.75 + 0.05) * lkC * (uLkS.w * uLkK.x * 0.32 * lkF * lkF * lkF * smoothstep(-0.1, 0.75, lkW));
}
`;
// 遠處的人併成一件（far-merge.js）：皮膚和衣服在同一份材質裡，暗面的顏色照零件換（vK.z 小數 .25＝皮膚），走遠時膚色才不會跳一下
//   臉那 8 片也一樣（'face'）：臉皮用 face 那組、其他片用 cloth 那組
const V3 = (a) => `vec3(${a.map((x) => x.toFixed(3)).join()})`;
export const shadeGlsl = (merged) => (merged === 'face' ? `float lkSk = step(1.5, uFk[vP].w), lkFc = lkSk * ${KIND.face.f.toFixed(3)}, lkRm = mix(${KIND.cloth.r.toFixed(3)}, ${KIND.face.r.toFixed(3)}, lkSk); vec3 lkT0 = mix(${V3(KIND.cloth.t)}, ${V3(KIND.face.t)}, lkSk), lkB0 = lkSk * ${V3(KIND.face.b)};\n` + SHADE_GLSL.replace(/uLkT/g, 'lkT0').replace(/uLkB/g, 'lkB0').replace(/uLkF/g, 'lkFc').replace(/uLkS\.w/g, 'lkRm') : merged ? 'float lkSk = step(abs(fract(vK.z) - 0.25), 0.1); vec3 lkT0 = mix(uLkT, vec3(1.05, 0.96, 0.94), lkSk), lkB0 = lkSk * vec3(0.07, 0.012, 0.006);\n' + SHADE_GLSL.replace(/uLkT/g, 'lkT0').replace(/uLkB/g, 'lkB0') : SHADE_GLSL);
// 開關：true＝新受光
const ON = new Set();
export const onShade = (f) => { ON.add(f); f(!!G.uLk.value); };
export function setShade(on, tune) {
  const t = { ...TUNE_BASE, ...(on ? tune : null) }, same = !on || Object.keys(TUNE_BASE).every((k) => String(t[k]) === String(TUNE[k])); if (!!G.uLk.value === !!on && same) return;
  if (on) { TUNE = t; G.uLkA.value.set(...t.a); G.uLkK.value.set(t.rim, t.sp); }
  G.uLk.value = on ? 1 : 0; G.uOlK.value = on ? 0.62 : 1; fill(on ? curve : OLD); for (const m of OL) m.color.setHex(on ? OL_NEW : OL_OLD); for (const f of ON) f(on);
}
setShade(true);
