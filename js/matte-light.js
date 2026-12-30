// 12-30 使用者「繼續想辦法降」（手機發燙，樣子不能變）：木屋、樹、椰子樹、岩石這些霧面的東西，光本來每一點都重算一次 →
//   改成在模型的每個角算一次、中間自動漸變。公式照 three 的標準材質（方向燈、點光、天空光、環境光、淡淡的反光），花紋、顏色、鏤空照舊每一點算
//   只給粗糙度 0.6 以上、沒有金屬、沒有凹凸貼圖的用：這種材質的光本來就是慢慢變的。亮面的（球柱、海）、沙和雪的地面不走這裡
//   兩面都畫的東西正面、背面各算一份（樹葉背面、旗子背面的光才對）。沒有陰影、聚光燈（手機本來就沒有），要加的話這裡也要加
import * as THREE from 'three';
const U = { uMe: { value: null } }, X = (v) => v.toFixed(6);
export const matteFit = (m) => !!m && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && m.roughness > 0.6 && !m.metalness && !m.flatShading && !m.normalMap && !m.bumpMap && !m.roughnessMap && !m.metalnessMap && !m.aoMap && !m.lightMap && !m.envMap;
export function matteShader(sh, r, two) {
  const V = sh.vertexShader, F = sh.fragmentShader, a = r * r, k = 1 - r, e = V.lastIndexOf('}'), p = F.indexOf('#include <lights_physical_fragment>'), end = '#include <lights_fragment_end>', q = F.indexOf(end);
  if (p < 0 || q < p || e < 0 || !V.includes('#include <project_vertex>') || !V.includes('#include <defaultnormal_vertex>') || !F.includes('#include <normal_fragment_begin>')) return false;
  Object.assign(sh.uniforms, U);
  // 傳給每一點的：天空光（vLa、vLc 前三個）、太陽照到的角度（vLb.x；每一點才切掉照不到的，明暗交界不會被拉寬）、
  //   天空的反光是天空光的幾倍（.w；顏色幾乎一樣，少傳一組數）、太陽的反光有多強（vLb.y 正面、vLb.z 背面；只加在照得到的地方，不然木屋的圓木會被拉白）
  // 側著看的角反光特別強，漸變時會把整面拉亮 → 看過去的角度最小當 0.3
  sh.vertexShader = V.slice(0, e).replace('void main() {', `#include <lights_pars_begin>
uniform sampler2D uMe; uniform float envMapIntensity; varying vec4 vLa; varying ${two ? 'vec3' : 'vec2'} vLb;${two ? ' varying vec4 vLc;' : ''}
float mtSp(float nl, float nv, vec3 L, vec3 v) { float c2 = max(2.0 + 2.0 * dot(v, L), 1e-4), su = max(nl + nv, 0.0), d = 1.0 - ${X(1 - a * a)} * min(su * su / c2, 1.0), x = 1.0 - 0.5 * sqrt(c2), x2 = x * x; return (0.04 + 0.96 * x2 * x2 * x) * ${X(a * a * 0.5)} / (d * d * max(mix(2.0 * nl * nv, nl + nv, ${X(a)}), 1e-3)); }
vec4 mtLit(vec3 n, vec3 v, vec3 p, out float sp) {
  vec3 A = ambientLightColor, B = vec3(0.0); float nv = min(max(dot(n, v), 0.3), 1.0); sp = 0.0;
  #define MT_LIT(L, C) { float nl = saturate(dot(n, L)); vec3 c = nl * C; A += c; B += c * mtSp(nl, nv, L, v); }
  #if NUM_DIR_LIGHTS > 0
  sp = mtSp(saturate(dot(n, directionalLights[0].direction)), nv, directionalLights[0].direction, v);
  for (int i = 1; i < NUM_DIR_LIGHTS; i++) MT_LIT(directionalLights[i].direction, directionalLights[i].color)
  #endif
  #if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) { IncidentLight I; getPointLightInfo(pointLights[i], p, I); MT_LIT(I.direction, I.color) }
  #endif
  #if NUM_HEMI_LIGHTS > 0
  for (int i = 0; i < NUM_HEMI_LIGHTS; i++) A += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, 0.5 * dot(n, hemisphereLights[i].direction) + 0.5);
  #endif
  #ifdef USE_ENVMAP
  vec3 w = inverseTransformDirection(n, viewMatrix); w /= abs(w.x) + abs(w.y) + abs(w.z); vec2 o = w.y >= 0.0 ? w.xz : (1.0 - abs(w.zx)) * vec2(w.x >= 0.0 ? 1.0 : -1.0, w.z >= 0.0 ? 1.0 : -1.0);
  vec3 E = PI * envMapIntensity * texture2D(uMe, o * 0.484375 + 0.5).rgb;
  float g = min(${X(k * k)}, exp2(-9.28 * nv)) * ${X(k)} + ${X(0.0425 - 0.0275 * r)}; vec2 f = vec2(-1.04, 1.04) * g + vec2(${X(1.04 - 0.572 * r)}, ${X(0.022 * r - 0.04)}); float s = 0.04 * f.x + f.y, m = 1.0 - f.x - f.y; s += s * 0.085714 / (1.0 - m * 0.085714) * m;
  A += E * (1.0 - s); B += E * s;
  #endif
  return vec4(A * RECIPROCAL_PI, dot(B, vec3(0.3, 0.59, 0.11)) / max(dot(A, vec3(0.3, 0.59, 0.11)), 1e-4));
}
void main() {`) + `
  { vec3 mtN = normalize(transformedNormal), mtV = normalize(-mvPosition.xyz); float mtS; vLa = mtLit(mtN, mtV, mvPosition.xyz, mtS); vLb.x = 0.0; vLb.y = mtS;${two ? ' vLc = mtLit(-mtN, mtV, mvPosition.xyz, mtS); vLb.z = mtS;' : ''}
  #if NUM_DIR_LIGHTS > 0
  vLb.x = dot(mtN, directionalLights[0].direction);
  #endif
  }
}`;
  sh.fragmentShader = `varying vec4 vLa; varying ${two ? 'vec3' : 'vec2'} vLb;${two ? ' varying vec4 vLc;' : ''}\n` + F.slice(0, p).replace('#include <normal_fragment_begin>', '').replace('#include <normal_fragment_maps>', '')
    + `${two ? 'vec4 mtL = gl_FrontFacing ? vLa : vLc; vec2 mtD = gl_FrontFacing ? vLb.xy : vec2(-vLb.x, vLb.z);' : 'vec4 mtL = vLa; vec2 mtD = vLb;'}
vec3 mtO = (diffuseColor.rgb + mtL.w) * mtL.rgb;
#if NUM_DIR_LIGHTS > 0
mtO += (diffuseColor.rgb + mtD.y) * (max(mtD.x, 0.0) * RECIPROCAL_PI) * directionalLights[0].color;
#endif
reflectedLight.directDiffuse = mtO;
` + F.slice(q + end.length);
  return true;
}
export function matteMat(m) {
  if (!matteFit(m) || m.onBeforeCompile.was) return false;
  const was = m.onBeforeCompile, ck = m.customProgramCacheKey.bind(m), key = ck(), r = Math.min(1, m.roughness), two = m.side === THREE.DoubleSide;
  m.onBeforeCompile = function (sh, R) { was.call(this, sh, R); matteShader(sh, r, two); };
  m.onBeforeCompile.was = was; m.customProgramCacheKey = () => 'matte' + r + two + key; m.needsUpdate = true; return true;
}
export function matteAll(g) { const s = new Set(); g.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) for (const m of [].concat(o.material)) s.add(m); }); let n = 0; for (const m of s) if (matteMat(m)) n++; return n; }
// 天空每個方向照過來的光先畫成一張 32x32 的小圖（整顆球攤平成正方形），每個角查一次；換場地、天空圖晚到就重畫
const S = { rt: null, of: null };
export function matteEnv(renderer, env) {
  if (!env || !env.image || S.of === env) return; const h = env.image.height, lod = Math.log2(h) - 2;
  S.rt ||= new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType, depthBuffer: false });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { envMap: { value: env } }, defines: { ENVMAP_TYPE_CUBE_UV: 1, CUBEUV_TEXEL_WIDTH: (1 / (3 * Math.max(2 ** lod, 7 * 16))).toFixed(10), CUBEUV_TEXEL_HEIGHT: (1 / h).toFixed(10), CUBEUV_MAX_MIP: lod.toFixed(1) },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy / 0.96875; gl_Position = vec4(position.xy, 0.0, 1.0); }',   // 邊上半格是同一個方向，查圖時不會混到對面
    fragmentShader: '#include <common>\n#include <cube_uv_reflection_fragment>\nuniform sampler2D envMap; varying vec2 vP; void main() { vec2 p = clamp(vP, -1.0, 1.0); vec3 d = vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y); if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); gl_FragColor = vec4(textureCubeUV(envMap, normalize(d), 1.0).rgb, 1.0); }' });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), o = renderer.getRenderTarget(); q.frustumCulled = false; sc.add(q);
  renderer.setRenderTarget(S.rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(o); m.dispose(); q.geometry.dispose(); S.of = env; U.uMe.value = S.rt.texture;
}
