// ---------------------------------------------------------------- 練球室的光（2026-12-28 使用者「先做樣板一球」）
// 以前牆、地板、屋頂到處一樣亮，像空屋。現在窗戶照進來的光、角落和屋樑下的暗、牆面淡淡的不均勻先離線算好（tools/bake-gym-light.py），
//   畫進一張 512×256 的小圖（顯示記憶體 0.5 MB），牆、地板、屋頂各查一次。太陽跟人的影子同一個方向，光斑都在邊線外；球場中間的亮度跟以前一樣，白線、球、人都不動。
//   圖沒有變多：練球室的白線那層本來還貼一張水泥地的凹凸圖（1024×1024，顯示記憶體 5.3 MB，白線上看不出來）→ 樣板開著就不貼、也不下載。
// 紅＝整體多亮（×1.6）、綠＝太陽、藍＝牆面不均勻。樣板開關（VBSettings.sample）關著時完全不碰材質，跟以前一模一樣。
const GYM_LIT = CART_ON && typeof VBSettings !== 'undefined' && !!VBSettings.sample, GYM_LM = { tex: null, k: { value: 0 } };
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
function gymLightMat(m, kind) {
  if (m.userData.gymL) return; m.userData.gymL = kind;
  m.onBeforeCompile = (s) => {
    s.uniforms.gymLM = { value: gymLightTex() }; s.uniforms.gymLK = GYM_LM.k;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGymL;').replace('#include <project_vertex>', `#include <project_vertex>\n{ vec3 gw = (modelMatrix * vec4(transformed, 1.0)).xyz; ${GYM_LM_UV[kind]} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGymL; uniform sampler2D gymLM; uniform float gymLK;')
      .replace('#include <opaque_fragment>', `{ vec3 gl = texture2D(gymLM, vGymL).rgb; outgoingLight = mix(outgoingLight, outgoingLight * gl.r * 1.6 * (0.5 + gl.b) + diffuseColor.rgb * vec3(1.0, 0.84, 0.58) * gl.g * 1.5, gymLK); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gymL' + kind; m.needsUpdate = true;
}
function gymLightOn() {   // 場館零件蓋好、合併之前叫一次（batchOn）
  if (!GYM_LIT) return;
  for (const g of zonesGroup.children) g.traverse((o) => { if (o.isMesh && o.material.map && o.material.map === gymWoodMat?.map) gymLightMat(o.material, 'floor'); });
  winMat.emissive.set('#FFF6E4'); winMat.emissiveIntensity = 1.0; plasterMat.normalScale.set(0.8, 0.8);   // 光從窗戶來，窗戶要比牆亮；牆面粉刷的起伏看得到一點
  buildingGroup.traverse((o) => { if (!o.isMesh || !o.material.isMeshStandardMaterial) return; const m = o.material; if (m.normalMap && m.normalMap === roofSheetMat.normalMap) gymLightMat(m, 'roof'); else if (m.normalMap && m.normalMap === plasterMat.normalMap) gymLightMat(m, 'wall'); });
}
