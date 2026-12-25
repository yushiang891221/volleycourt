// ---------------------------------------------------------------- 遠景圖（2026-12-25 使用者：「雪地 沙灘 體育館 都一樣佔很大的空間要畫很多三角形(很站效能)卻不寫實」「先看能不能讓他們更寫實」「然後再想怎麼壓?」）
// 跟稻田同一套做法：碰不到的遠景先在 Blender 算好，存成一張繞一圈的圖（站在球場中間看出去），遊戲裡只貼上去；又寫實、又不用畫幾十萬個三角形
//   雪地 snow＝雪山和樹林（天空那邊是透明的，極光照樣飄在山後面）；沙灘 beach＝石山、拱門、小島、海平線上的雲，beach-sky＝整片天空；體育館 arena＝看台和觀眾
//   圖正中間＝世界 +x、往右＝+z。圖存的時候除以 4、先倒著調過色（tools/map-art/pack_far.py，跟稻田一樣），畫的時候乘回來，電腦手機顏色一致；手機用一半大的 -s
//   圖還沒載到先不畫（後面的天空、暗場看得到），不會先黑一片
const MAP_FAR_SC = 4, MAP_FAR_END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const MAP_FAR = { snow: { R: 130, y: 2.1, lo: -4.5, hi: 30 }, beach: { R: 540, y: 2.1, lo: -1.5, hi: 31 }, arena: { y: 3, lo: -6, hi: 56 } };   // 半徑、從多高看出去、圖的最低和最高仰角
function mapFarImg(n, m) {   // m：貼這張圖的東西，圖到了才顯示
  m.visible = false; m.raycast = () => {};
  const t = texLoader.load(`assets/img/far/${n}${MAP_LITE ? '-s' : ''}.webp`, () => { m.visible = true; window.wakeRender?.(800); });
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = MAP_LITE ? 4 : 8; m.userData.farTex = t; return t;   // farTex：換場地時一起放掉（mapSwitch）
}
const mapFarMat = (o) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, depthWrite: false, ...o }); m.color.setScalar(MAP_FAR_SC); return m; };
// 繞一圈的長圖：貼在球面上（最高處離鏡頭跟旁邊一樣遠，不會超出看得到的距離）；fade＝最上緣幾度淡進後面的天空
function mapFarRing(k, order, fade = 0) {
  const F = MAP_FAR[k], n = MAP_LITE ? 64 : 96, E = [F.lo]; for (let e = Math.floor(F.lo / 5) * 5 + 5; e < F.hi - fade; e += 5) E.push(e); if (fade) E.push(F.hi - fade); E.push(F.hi);
  const P = [], U = [], C = [], I = [], W = E.length;
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * Math.PI * 2;
    E.forEach((e, j) => { const q = e * Math.PI / 180, r = Math.cos(q) * F.R; P.push(Math.cos(a) * r, F.y + Math.sin(q) * F.R, Math.sin(a) * r); U.push(i / n, (e - F.lo) / (F.hi - F.lo)); C.push(1, 1, 1, fade && j === W - 1 ? 0 : 1); if (i && j) { const v = i * W + j; I.push(v - W - 1, v - W, v, v - W - 1, v, v - 1); } });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (fade) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, mapFarMat({ transparent: true, vertexColors: !!fade })); m.material.map = mapFarImg(k, m); m.renderOrder = order; m.frustumCulled = false; return m;
}
// 整片天空（一顆大球，跟長圖同一個中心、一樣遠）：球只做到地平線下一點（0.56），圖也只取到那裡
function mapFarSky(n, k) {
  const F = MAP_FAR[k], g = new THREE.SphereGeometry(F.R, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 1 - u.getX(i), 1 - (1 - u.getY(i)) * 0.56);
  const m = new THREE.Mesh(g, mapFarMat({})); m.material.map = mapFarImg(n, m); m.position.y = F.y; m.renderOrder = -30; m.frustumCulled = false; return m;
}
// 體育館看台：一圈簡單的外形（擋板頂 → 一樓斜坡 → 二樓樓板、前緣 → 二樓斜坡 → 後牆 → 屋頂底），每個點照「從球場中間看過去的方向」去圖裡找顏色，
//   所以走動時前後還是會錯開、有深度，不是一張平平的牆。path＝arenaPath()；燈帶、看板、燈、鋼架、大記分板照舊是真的
const ARENA_FAR_PR = [[0, 1.02], [0.5, 1.02], [1.0, 1.75], [9.4, 5.6], [11.4, 6.1], [8.2, 6.12], [8.2, 7.55], [8.8, 7.6], [18.4, 13.9], [18.45, 19], [0, 19.2], [-16.9, 19.3]];   // [離擋板多遠, 多高]
function mapFarStands(path) {
  const F = MAP_FAR.arena, P = [], I = [], W = ARENA_FAR_PR.length;
  path.forEach((p, i) => ARENA_FAR_PR.forEach(([d, y], j) => { P.push(p.x + p.nx * d, y, p.z + p.nz * d); if (i && j) { const k = i * W + j; I.push(k - W - 1, k - W, k, k - W - 1, k, k - 1); } }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: null } },
    vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
    fragmentShader: `uniform sampler2D t; varying vec3 w;
    void main(){ vec3 d = normalize(w - vec3(0.0, ${F.y.toFixed(1)}, 0.0)); vec2 u = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, (asin(d.y) * 57.29578 - (${F.lo.toFixed(1)})) / ${(F.hi - F.lo).toFixed(1)});
      vec2 gx = dFdx(u), gy = dFdy(u); gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);   // 圖的左右接縫：不修會有一條線
      gl_FragColor = vec4(textureGrad(t, u, gx, gy).rgb * ${MAP_FAR_SC.toFixed(1)}, 1.0);${MAP_FAR_END}` }));
  m.material.uniforms.t.value = mapFarImg('arena', m); m.frustumCulled = false; return m;
}
