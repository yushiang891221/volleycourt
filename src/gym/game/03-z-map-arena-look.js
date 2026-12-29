// ---------------------------------------------------------------- 體育館的光、地板、倒影（2026-12-26 使用者看過新舊對照圖「照新的做」，地板再調暗一點，橘色球衣才不會融進去）
//   場外：看過深藍和藍綠兩種，使用者選「B 藍綠」（原本的顏色壓暗一點）
// 省效能：地板不吃燈光，亮度直接算好（中間亮、外圍暗）；四周的倒影進場時拍一張很小的環境圖（128），之後每一點只查一次；人腳邊的倒影全部的人一起只多畫 1 次。
// 關燈模式要靠燈光和自發光（球照亮地板、發光的球場線）→ 那時候換回會吃燈光的地板（arenaDark）。
const ARENA_SUN = [-23.4, 39, -20.8];   // 主光：從場邊斜後方照下來，人才有亮面、暗面
const ARENA_LK = { cube: null, u: { value: null }, dirty: true, dark: false, floor: null, lit: null, n: 0, geo: null, a: null, k: null, v: new THREE.Vector3(), w: new THREE.Vector3() }, ARENA_REFL_N = 24;
// 運動膠地墊的表面（12-29 使用者「地板材質要注意」）：2 公尺一張——紅綠＝顆粒的斜度、藍＝深淺、透明度＝捲材接縫（2 公尺一條）
function arenaGrainTex() {
  if (ARENA_LK.gr) return ARENA_LK.gr;
  const N = 512, h = mapTileNoise(N, [[170, 0.5], [256, 0.5]], 31), q = mapTileNoise(N, [[4, 0.5], [10, 0.3], [24, 0.2]], 32), g = mapGrain(N, 33), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = h[y * N + (x + 1) % N] - h[i], dy = h[((y + 1) % N) * N + x] - h[i], e = Math.min(y, N - y);
    d[i * 4] = clamp(128 + dx * 420, 0, 255); d[i * 4 + 1] = clamp(128 + dy * 420, 0, 255); d[i * 4 + 2] = clamp(128 + (q[i] - 0.5) * 150 + (g[i] - 0.5) * 70 + (h[i] - 0.5) * 50, 0, 255); d[i * 4 + 3] = e < 1.6 ? 255 : 0;
  }
  const t = ARENA_LK.gr = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = MAP_LITE ? 4 : 8; t.needsUpdate = true; return t;
}
function arenaFloorMat(map) {
  const m = new THREE.MeshBasicMaterial({ map });
  m.onBeforeCompile = (s) => {
    s.uniforms.uCube = ARENA_LK.u; s.uniforms.uGr = { value: arenaGrainTex() };
    s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    // q＝亮的中心（稍微偏主光那邊）；ed＝離擋板多遠（腳邊比較暗）；om＝場外；t＝倒影打到四周哪裡（把看台當成一個盒子算）
    s.fragmentShader = 'varying vec3 vWp; uniform samplerCube uCube; uniform sampler2D uGr;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
      vec4 gr = texture2D(uGr, vWp.xz * 0.5); vec2 gs = gr.rg - 0.502;   /* 顆粒：深淺、朝主光那面亮一點、倒影被顆粒打散 */
      diffuseColor.rgb *= (0.88 + 0.24 * gr.b + dot(gs, vec2(-0.42, -0.38))) * (1.0 - 0.2 * gr.a);
      vec2 q = (vWp.xz + vec2(1.8, 1.4)) / vec2(11.5, 8.0); float lp = exp(-dot(q, q)), ed = min(22.0 - abs(vWp.x), 17.0 - abs(vWp.z));
      vec3 li = mix(vec3(0.34, 0.40, 0.56), vec3(1.38, 1.24, 1.06), lp) * mix(0.55, 1.0, smoothstep(0.0, 1.6, ed));
      vec3 V = normalize(vWp - cameraPosition), Rf = normalize(vec3(V.x + gs.x * 0.22, max(-V.y, 0.001), V.z + gs.y * 0.22)), t3 = (sign(Rf) * vec3(24.0, 15.2, 19.0) - vec3(vWp.x, 0.0, vWp.z)) / Rf; float t = min(t3.x, min(t3.y, t3.z));
      float fr = (0.05 + 0.62 * pow(1.0 - Rf.y, 3.4)) * (0.75 + 0.5 * gr.b); vec3 env = textureLod(uCube, vWp + Rf * t - vec3(0.0, 1.2, 0.0), mix(1.8, 3.6, smoothstep(0.12, 0.5, Rf.y))).rgb;
      float om = max(smoothstep(8.99, 9.01, abs(vWp.x)), smoothstep(4.49, 4.51, abs(vWp.z)));
      vec3 cin = diffuseColor.rgb * vec3(0.543, 0.60, 0.205); cin = mix(vec3(dot(cin, vec3(0.3, 0.59, 0.11))), cin, 0.86) * 0.62;   /* 場內：陶紅壓成偏橘的深色，跟橘色、紅色球衣分得開 */
      cin = mix(cin, diffuseColor.rgb * 0.86, smoothstep(0.35, 0.6, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))));   /* 白線照樣白 */
      outgoingLight = mix(cin, diffuseColor.rgb * 0.62 + vec3(0.0, 0.004, 0.012), om) * li * (1.0 - fr) + min(env, vec3(0.42)) * fr * 1.8;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'arenaFloor2'; return m;
}
function arenaFloor() {
  const w = ARENA_X * 2 + 1, d = ARENA_Z * 2 + 1, geo = new THREE.PlaneGeometry(w, d), U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * w / ARENA_MAT, U.getY(i) * d / ARENA_MAT);
  const m = new THREE.Mesh(geo, arenaFloorMat(arenaMatTex())); m.rotation.x = -Math.PI / 2; m.position.y = 0.001; m.raycast = () => {}; m.userData.arenaNew = m.material; m.userData.arenaLit = null; m.userData.last = 2; ARENA_LK.floor = m; if (ARENA_LK.dark) arenaFloorPick(m); return m;
}
// 球場那塊地板：館每次重建都是新的一塊，換上新畫法；原本會吃燈光的那份留著給關燈模式
function arenaCourtFloor(o) {
  const L = o.material; if (o.userData.arenaNew || !L.map) return;
  const m = arenaFloorMat(L.map); for (const k of ['transparent', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits']) m[k] = L[k];
  o.userData.arenaLit = L; o.userData.arenaNew = m; o.userData.last = 1;   /* 先畫球場這塊，再畫外圈：外圈被它蓋住的地方就不用算 */ arenaFloorPick(o);
}
function arenaFloorPick(o) {
  const u = o.userData; if (ARENA_LK.dark && !u.arenaLit) u.arenaLit = new THREE.MeshStandardMaterial({ map: u.arenaNew.map, color: '#555555', roughness: 0.5, envMapIntensity: 0.12 });
  o.material = ARENA_LK.dark ? u.arenaLit : u.arenaNew;
}
// 關燈模式開、關（07-z-fun-mode.js funDark）：地板換成會吃燈光的／換回來
function arenaDark(on) {
  ARENA_LK.dark = on; if (MAPX.kind !== 'arena' || !MAPX.g) return;
  if (ARENA_LK.floor) arenaFloorPick(ARENA_LK.floor); itemsGroup.traverse((o) => { if (o.userData.arenaNew) arenaFloorPick(o); });
}
// 四周的環境圖：只拍看台、看板、屋頂（不拍地板、人、球）；進場、換回體育館、畫面被收回再回來時拍一次
function arenaEnvShot() {
  const K = ARENA_LK, G = MAPX.g; if (!K.dirty || !G || renderer.getContext().isContextLost()) return; K.dirty = false;
  if (!K.cube) { K.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); K.u.value = K.cube.texture; }
  const hide = []; G.traverse((o) => { if (o.visible && (o.isPoints || o.isInstancedMesh || o.userData.noEnv)) { hide.push(o); o.visible = false; } });
  const cc = new THREE.CubeCamera(0.1, 120, K.cube), c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha(), roof = ARENA.roof && ARENA.roof.visible; cc.position.set(0, 1.2, 0); if (ARENA.roof) ARENA.roof.visible = true;
  renderer.setClearColor('#0A1530', 1);
  try { cc.update(renderer, G); } catch (e) { console.warn('[體育館倒影]', e); } finally { renderer.setClearColor(c0, a0); if (ARENA.roof) ARENA.roof.visible = roof; for (const o of hide) o.visible = true; }
}
// 人的倒影：從腳下往鏡頭方向一塊，襪子、膝蓋的顏色，越高越淡；跳起來就淡掉
function arenaRefl() {
  const K = ARENA_LK, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  K.a = new THREE.InstancedBufferAttribute(new Float32Array(ARENA_REFL_N * 3), 3).setUsage(THREE.DynamicDrawUsage); K.k = new THREE.InstancedBufferAttribute(new Float32Array(ARENA_REFL_N * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', K.a); g.setAttribute('aK', K.k); g.instanceCount = 0; K.geo = g; K.n = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO,
    vertexShader: `attribute vec3 aP, aK; varying vec3 vK, vW; varying float vH;
      void main() {   // aP＝骨盆的 x、z，腳離地多高
        vec2 tc = cameraPosition.xz - aP.xy; float D = max(length(tc), 0.01), H = max(cameraPosition.y, 0.05), h1 = aP.z + 1.0; tc /= D;
        float s = mix(D * aP.z / (H + aP.z) - 0.12, D * h1 / (H + h1), position.z * 0.5 + 0.5); vec2 p = aP.xy + tc * s + vec2(-tc.y, tc.x) * position.x * 0.42;
        vK = aK; vH = aP.z; vW = vec3(position.x, s, D); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 0.0155, p.y, 1.0);
      }`,
    fragmentShader: `varying vec3 vK, vW; varying float vH;
      void main() {
        float H = cameraPosition.y, h = H * vW.y / max(0.05, vW.z - vW.y) - vH, side = 1.0 - smoothstep(0.02, 0.78, abs(vW.x)), fr = pow(1.0 - H / length(vec2(H, vW.z - vW.y)), 1.5);
        vec3 c = mix(vK, vec3(0.05), smoothstep(0.45, 0.80, h));
        gl_FragColor = vec4(c * 0.55, side * smoothstep(-0.06, 0.10, h) * pow(1.0 - smoothstep(0.0, 0.85, h), 1.2) * (0.05 + 0.34 * fr) * (1.0 - smoothstep(0.03, 0.3, vH)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = 3; m.raycast = () => {}; m.userData.noInk = m.userData.noPick = m.userData.noEnv = true; return m;
}
// 跟腳底暗影同一個時間點加（07-z-foot-shadow.js）：骨頭剛擺好，不會慢一格
function arenaReflAdd(av, B) {
  const K = ARENA_LK; if (MAPX.kind !== 'arena' || !K.geo || K.n >= ARENA_REFL_N) return;
  const y = Math.max(0, Math.min(K.v.setFromMatrixPosition(B.foot_l.matrixWorld).y, K.w.setFromMatrixPosition(B.foot_r.matrixWorld).y) - 0.09); if (y > 0.3) return;
  const p = K.v.setFromMatrixPosition(B.pelvis.matrixWorld), H = av.real.parts && av.real.parts.Human, c = H && H.material && H.material.color;
  K.a.setXYZ(K.n, p.x, p.z, y); if (c) K.k.setXYZ(K.n, c.r, c.g, c.b); else K.k.setXYZ(K.n, 0.69, 0.38, 0.21); K.n++;
}
function arenaReflDone() { const K = ARENA_LK; if (!K.geo) return; K.geo.instanceCount = K.n; if (K.n) K.a.needsUpdate = K.k.needsUpdate = true; K.n = 0; }
