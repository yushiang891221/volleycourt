// ---------------------------------------------------------------- 練球室的光（2026-12-28 使用者「先做樣板一球」）
// 以前牆、地板、屋頂到處一樣亮，像空屋。現在窗戶照進來的光、角落和屋樑下的暗、牆面淡淡的不均勻先離線算好（tools/bake-gym-light.py），
//   畫進一張 512×256 的小圖（顯示記憶體 0.5 MB），牆、地板、屋頂各查一次。太陽跟人的影子同一個方向，光斑都在邊線外；球場中間的亮度跟以前一樣，白線、球、人都不動。
//   圖沒有變多：練球室的白線那層本來還貼一張水泥地的凹凸圖（1024×1024，顯示記憶體 5.3 MB，白線上看不出來）→ 樣板開著就不貼、也不下載。
// 紅＝整體多亮（×1.6）、綠＝太陽、藍＝牆面不均勻。樣板開關（VBSettings.sample）關著時完全不碰材質，跟以前一模一樣。
const GYM_LIT = CART_ON && typeof VBSettings !== 'undefined' && !!VBSettings.sample, GYM_LM = { tex: null, k: { value: 0 }, cube: null, cu: { value: null }, ek: { value: 0 } };
function gymLightTex() {
  if (GYM_LM.tex) return GYM_LM.tex;
  const t = GYM_LM.tex = texLoader.load('assets/img/practice/gym-light.webp', () => { GYM_LM.k.value = 1; window.wakeRender && window.wakeRender(600); });   // 圖還沒到之前照以前的亮度
  t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = false; return t;
}
// 哪一點查圖的哪裡：地板、屋頂看 x、z；牆攤開成一長條（z- → x+ → z+ → x-，跟 bake-gym-light.py 一樣）
const GYM_LM_UV = {
  floor: 'vGymL = (vec2(gw.x + 17.0, gw.z + 13.5) / vec2(34.0, 27.0) * vec2(255.0, 203.0) + 0.5) / vec2(512.0, 256.0);',
  roof: 'vGymL = (clamp(vec2(gw.x + 17.0, gw.z + 13.5) / vec2(34.0, 27.0), 0.0, 1.0) * vec2(255.0, 203.0) + vec2(256.5, 0.5)) / vec2(512.0, 256.0);',
  wall: `vec3 gn = mat3(modelMatrix) * normal; float gx = clamp(gw.x, -16.8, 16.8) + 17.0, gz = clamp(gw.z, -13.3, 13.3) + 13.5;
  float gs = abs(gn.z) > abs(gn.x) ? (gw.z < 0.0 ? gx : 61.0 + gx) : (gw.x > 0.0 ? 34.0 + gz : 95.0 + gz);
  vGymL = vec2(gs / 122.0, (204.5 + (1.0 - clamp(gw.y / 10.0, 0.0, 1.0)) * 47.0) / 256.0);`,
};
// 木地板上的亮光漆：把館的窗戶、柱子、牆先拍成一張很小的環境圖，照「看過去反射到哪面牆」查一次；每片木板的角度差一點點（用木板自己的深淺當角度，不多查圖），接縫不反光
const GYM_VARNISH = `
  vec3 rv = normalize(vGw - cameraPosition); float pk = diffuseColor.g - 0.30; vec3 rf = normalize(vec3(rv.x + pk * 0.05, max(-rv.y, 0.002), rv.z + pk * 0.16)), rt = (vec3(sign(rf.x) * 17.0, 11.0, sign(rf.z) * 13.5) - vec3(vGw.x, 0.0, vGw.z)) / rf; float rl = min(rt.x, min(rt.y, rt.z));
  float rk = (0.06 + 0.78 * pow(1.0 - rf.y, 3.2)) * smoothstep(0.10, 0.24, diffuseColor.g) * gymEK;
  outgoingLight = outgoingLight * (1.0 - rk * 0.75) + textureLod(gymCube, vGw + rf * rl - vec3(0.0, 3.0, 0.0), 0.7).rgb * rk;`;
// 2027-01-02 白牆太空：窗戶以下補成真的練球室——牆腳到 2 公尺一整排防撞墊（一塊 1 公尺，跟球柱護墊同色系、淡一點不搶球），上面是牆板的接縫。
//   直接畫在牆的材質上：不加圖、不加零件、不加畫圖指令；離牆腳多高、沿牆第幾公尺從查光圖的位置反推。
//   手機：邊緣用固定寬度、不畫牆板接縫，牆的粉刷凹凸圖也不查（手機上看不出來）
const GYM_PADS = `#include <color_fragment>
  { float gh = 10.0 - (vGymL.y * 256.0 - 204.5) / 4.7, gs = vGymL.x * 122.0, gp = 0.5 - abs(fract(gs) - 0.5); const vec3 GP = vec3(0.085, 0.19, 0.42);
  ${MAP_LITE ? 'if (gh < 2.03) diffuseColor.rgb = mix(diffuseColor.rgb, GP * min(0.55 + gp * 6.0, 1.0), min((2.03 - gh) * 30.0, 1.0));' : `float fh = fwidth(gh), fs = fwidth(gs), gm = 1.0 - smoothstep(2.0 - fh, 2.0 + fh, gh);
  diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.3 * exp(-max(gh - 2.0, 0.0) * 14.0)), GP * (0.55 + 0.45 * smoothstep(0.0, 0.05 + fs, gp)) * (1.0 + 0.35 * smoothstep(1.9, 1.96, gh)), gm);
  vec2 gj = vec2(abs(fract(gs / 2.0 + 0.5) - 0.5) * 2.0, abs(gh - 4.2)) / (vec2(fs, fh) + 0.012); diffuseColor.rgb *= 1.0 - 0.16 * (1.0 - gm) * max(0.0, 1.0 - min(gj.x, gj.y));`} }`;
if (GYM_LIT) renderer.domElement.addEventListener('webglcontextrestored', () => { GYM_LM.ek.value = 0; GYM_LM.cube = null; });   // 畫面被收回再回來：小環境圖空了，先不反光，下次館重新合併時再拍
function gymEnvShot() {
  if (GYM_LM.cube || renderer.getContext().isContextLost()) return;
  const K = GYM_LM.cube = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); GYM_LM.cu.value = K.texture; GYM_LM.ek.value = 1;
  const hide = []; for (const o of scene.children) if (o.visible && !o.isLight && o !== buildingGroup) { hide.push(o); o.visible = false; }
  const cc = new THREE.CubeCamera(0.1, 60, K), bv = buildingGroup.visible; buildingGroup.visible = true; cc.position.set(0, 3, 0);
  try { cc.update(renderer, scene); } catch (e) { console.warn('[練球室倒影]', e); } finally { buildingGroup.visible = bv; for (const o of hide) o.visible = true; }
}
function gymLightMat(m, kind) {
  if (m.userData.gymL) return; m.userData.gymL = kind; if (kind === 'floor') m.roughness = 0.62;   /* 大於 0.6＝不再查房間的環境反光（02-render-setup 第 1 項），換成下面亮光漆查自己的小環境圖：查圖次數不變 */
  m.onBeforeCompile = (s) => {
    const FL = kind === 'floor'; if (FL) { s.uniforms.gymCube = GYM_LM.cu; s.uniforms.gymEK = GYM_LM.ek; }
    s.uniforms.gymLM = { value: gymLightTex() }; s.uniforms.gymLK = GYM_LM.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGymL;' + (FL ? ' varying vec3 vGw;' : '')).replace('#include <project_vertex>', `#include <project_vertex>\n{ vec3 gw = (modelMatrix * vec4(transformed, 1.0)).xyz; ${FL ? 'vGw = gw;' : ''} ${GYM_LM_UV[kind]} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGymL; uniform sampler2D gymLM; uniform float gymLK;' + (FL ? ' varying vec3 vGw; uniform samplerCube gymCube; uniform float gymEK;' : ''))
      .replace('#include <opaque_fragment>', `{ vec3 gl = texture2D(gymLM, vGymL).rgb; outgoingLight = mix(outgoingLight, outgoingLight * gl.r * 1.6 * (0.5 + gl.b) + diffuseColor.rgb * vec3(1.0, 0.84, 0.58) * gl.g * 1.5, gymLK);${FL ? GYM_VARNISH : ''} }\n#include <opaque_fragment>`);
    if (kind === 'wall') s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', GYM_PADS);
  };
  m.customProgramCacheKey = () => 'gymL' + kind; m.needsUpdate = true;
}
function gymLightOn() {   // 場館零件蓋好、合併之前叫一次（batchOn）
  if (!GYM_LIT) return;
  for (const g of zonesGroup.children) g.traverse((o) => { if (o.isMesh && o.material.map && o.material.map === gymWoodMat?.map) gymLightMat(o.material, 'floor'); });
  winMat.emissive.set('#FFF6E4'); winMat.emissiveIntensity = 1.0; plasterMat.normalScale.set(0.8, 0.8);   // 光從窗戶來，窗戶要比牆亮；牆面粉刷的起伏看得到一點
  const W = new Set(); buildingGroup.traverse((o) => { if (!o.isMesh || !o.material.isMeshStandardMaterial) return; const m = o.material; if (m.normalMap && m.normalMap === roofSheetMat.normalMap) gymLightMat(m, 'roof'); else if (m.normalMap && m.normalMap === plasterMat.normalMap) { gymLightMat(m, 'wall'); W.add(m); } });
  if (MAP_LITE) for (const m of W) m.normalMap = null;   // 都認完了才拿掉（上面靠這張圖認哪些是牆）
  gymEnvShot();
}
