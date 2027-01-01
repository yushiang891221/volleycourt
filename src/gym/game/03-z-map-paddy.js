// ---------------------------------------------------------------- 水田（2026-12-24 使用者：「像可能都有那種水田…大家在泥巴裡面去打排球」「旁邊可以做像二林水田盃的場景」
//   「不會穿鞋子在這裡打，腳本來就會陷在水裡面，然後跑起來會有泥水潑起來」「不要水田那個旗子」）
// 跟沙灘同一套（03-z-map-scene.js）：球館資料照舊，只藏起來換景；沒有牆、沒有屋頂；球落地浮在水面上輕輕彈（BALL_OPEN.wet，engine/ball.js）
// 腳陷在水裡：人、球、網子的高度都不動（碰球、跳的高度跟別的場地一樣），是把水面畫高 27 公分蓋到小腿（12-25 使用者「水面不夠高…腳其實是到小腿都插在水裡面的」）。
//   水面最後才畫、不寫深度：蓋得住腳，但地上的圈圈、噴漆、影子照樣看得到；畫的時候一起抬到水面（paddyFloorUp），不然會跟人差半公尺；球快落地時也跟著抬（paddyBallUp），落點、判定都不變
// 配置：兩邊是田埂（世界 +x 端線後、+z 邊線外）站觀眾，另外兩邊是稻子；東西照球場局部座標寫，整組轉 180 度
// 手機（MAP_LITE）：天空小一半、觀眾六成、稻子稀一點、水上沒有一圈圈的波、水滴少
const PADDY_ON = true;   // 稻田：12-25 使用者「全部都可以現在上」→ 開放（要關時跟 js/room-options.js、js/room-settings.js 一起改）
const PADDY_WY = 0.27, PADDY_OX = 17.2, PADDY_OZ = 12.2, PADDY_BANK = 0.36;   // 水面高度、泥水半長半寬、田埂高度
const PADDY_SUN = new THREE.Vector3(0.455, 0.682, 0.573);   // 跟天空那張圖的太陽同一個方向
const PADDY = { u: null, sp: null, rf: null, steps: [], t: 0, me: { up: 0, top: 0 }, hook: null };
const paddyImg = (n, set) => { const t = texLoader.load(`assets/img/paddy/${n}${MAP_LITE && n !== 'rice3' && n !== 'splash' && n !== 'crowd' ? '-s' : ''}.webp`, (x) => { set?.(x); window.wakeRender?.(800); }); t.colorSpace = THREE.SRGBColorSpace; return t; };
const PADDY_VS = 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }';
const PADDY_END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';

// 泥的深淺、水面的斜度：先算好存成一張會重複的圖（手機每個點只要查幾次圖，不用現算雜訊）
function paddyNoiseTex() {
  const N = 256, norm = (h) => { let a = 9, b = -9; for (const v of h) { a = Math.min(a, v); b = Math.max(b, v); } return h.map((v) => (v - a) / (b - a)); };
  const A = norm(mapTileNoise(N, [[4, 0.5], [8, 0.27], [16, 0.14], [32, 0.09]], 21)), B = norm(mapTileNoise(N, [[16, 0.45], [32, 0.3], [64, 0.25]], 22)), H = norm(mapTileNoise(N, [[6, 0.6], [12, 0.3], [24, 0.1]], 23)), d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = H[y * N + (x + 1) % N] - H[i], dy = H[((y + 1) % N) * N + x] - H[i]; d[i * 4] = A[i] * 255; d[i * 4 + 1] = B[i] * 255; d[i * 4 + 2] = clamp(128 + dx * 2600, 0, 255); d[i * 4 + 3] = clamp(128 + dy * 2600, 0, 255); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// 注意：田地（paddyLand）中間有洞，水面要是變透明或變小，洞要先補回來
// 泥水：越平著看越像鏡子（倒映天空、稻子、田埂上的人），低頭看是黃褐色的泥
function paddyWater(nz) {
  const NF = MAP_LITE ? 0 : 14, U = PADDY.u = { sky: { value: paddyImg('mirror') }, nz: { value: nz }, uO: { value: new THREE.Vector2(PADDY_OX, PADDY_OZ) }, uT: { value: 0 }, ...(NF ? { uF: { value: Array.from({ length: NF }, () => new THREE.Vector4()) } } : {}) };
  U.sky.value.wrapS = THREE.RepeatWrapping;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(PADDY_OX * 2 + 2, PADDY_OZ * 2 + 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U, depthWrite: false, vertexShader: PADDY_VS, fragmentShader: `
    uniform sampler2D sky, nz; uniform vec2 uO; uniform float uT; ${NF ? `uniform vec4 uF[${NF}];` : ''} varying vec3 w;
    vec3 sk(vec3 d){ return textureLod(sky, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5), 1.2).rgb; }
    void main(){
      vec3 V = normalize(w - cameraPosition); vec2 p = w.xz;
      vec4 a = texture2D(nz, p * 0.09), b = texture2D(nz, p * 0.47 + 0.37), c = texture2D(nz, p * 0.17 + uT * vec2(0.005, 0.0035)), e = texture2D(nz, p * 0.83 - uT * vec2(0.011, 0.008));
      float mudN = a.r, mudF = b.g, silt = smoothstep(0.55, 0.85, b.r), rim = 1.0 - smoothstep(0.0, 1.6, min(uO.x - abs(p.x), uO.y - abs(p.y))), murk = 0.0;
      vec2 s = (c.ba - 0.5) * 0.06 + (e.ba - 0.5) * 0.055;
      ${NF ? `for (int i = 0; i < ${NF}; i++) { if (uF[i].w <= 0.0) continue; vec2 d = p - uF[i].xy; float l = length(d), env = exp(-l * l / (uF[i].z * uF[i].z)) * uF[i].w; s += d / max(l, 0.02) * sin(l * 24.0 - uT * 9.0) * env * 0.13; murk = max(murk, env); }` : ''}
      vec3 N = normalize(vec3(s.x, 1.0, s.y)), R = reflect(V, N); R.y = abs(R.y) + 0.004;
      vec3 rc = sk(normalize(R)) * 1.05;
      vec2 sg = sign(R.xz), t2 = (uO - p * sg) / (abs(R.xz) + 1e-5); float t = min(t2.x, t2.y), hh = R.y * t; vec2 hit = p + R.xz * t;
      float bank = t2.x < t2.y ? step(0.0, R.x) : step(0.0, R.z), al = t2.x < t2.y ? hit.y : hit.x, bn = textureLod(nz, hit * 0.21, 1.5).g;   /* 指定用哪一層縮小圖：轉角兩邊查的地方差很遠，讓顯示卡自己挑會挑錯，水面上多一條彎彎的黑線 */
      float who = textureLod(nz, vec2(al * 0.11, 0.3), 1.0).g, top = mix(0.6 + 0.2 * bn, mix(0.22, 1.72, smoothstep(0.5, 0.56, who)), bank);
      vec3 rice = mix(vec3(0.035, 0.085, 0.012), vec3(0.15, 0.29, 0.035), clamp(hh / 0.75, 0.0, 1.0)) * (0.7 + 0.6 * bn), men = mix(vec3(0.2, 0.17, 0.1), mix(vec3(0.05, 0.055, 0.07), vec3(0.2, 0.16, 0.13), textureLod(nz, vec2(al * 0.4, hh * 0.3), 1.0).r), smoothstep(0.18, 0.3, hh));
      rc = mix(rc, mix(rice, men, bank), 1.0 - smoothstep(top - 0.1, top + 0.05, hh));
      float c0 = clamp(dot(-V, N), 0.0, 1.0), F = mix(0.04, 0.56, pow(1.0 - c0, 3.0)) * (1.0 - murk * 0.4) * (1.0 - silt * 0.22);
      rc = mix(vec3(dot(rc, vec3(0.3, 0.59, 0.11))), rc, 0.66) * vec3(0.78, 0.69, 0.56);
      vec3 mud = mix(vec3(0.050, 0.031, 0.015), vec3(0.126, 0.083, 0.042), smoothstep(0.2, 0.8, mudN)) * (0.70 + 0.6 * smoothstep(0.15, 0.85, mudF)); mud = mix(mud, vec3(0.155, 0.106, 0.057), silt * 0.34 + rim * 0.3 + murk * 0.22);   // 深褐色的泥水；被攪起來的地方（人的腳邊、靠田埂）濁一點、黃一點
      float sg2 = max(dot(R, vec3(0.455, 0.682, 0.573)), 0.0); vec3 sun = vec3(1.0, 0.93, 0.78) * (pow(sg2, 900.0) * 2.2 + pow(sg2, 40.0) * 0.07);   // 太陽在水面上的反光：小波紋打散成一點一點
      gl_FragColor = vec4(mix(mud, rc, F) + sun, 1.0);${PADDY_END}` }));
  m.position.y = PADDY_WY; m.renderOrder = 5; m.userData.keep = true;   /* 分享圖不能把水面當特效藏掉（09-z-share.js），底下的田是挖空的 */
  m.raycast = () => {}; return m;
}
// 遠景（assets/img/paddy/far.webp，Blender 算的一條長圖：仰角 -4.5～18 度，站在球場中間 2.1 公尺高看出去）：同一張圖，地平線以下投影在外面的田上、以上貼在一圈牆上
const PADDY_SC = 4;   // 背景圖（far2、sky3、rice3）存的時候除以 4，而且先「倒著調過色」（tools/map-art/pack.py）：遊戲最後整張畫面調色後剛好是原本的樣子，電腦（後製）、手機（直接畫）一致
const paddyMat = (o) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, forceSinglePass: true, fog: false, ...o }); m.color.setScalar(PADDY_SC); return m; };   // 27-01-01 forceSinglePass：透明又兩面都畫的，three 會背面、正面各畫一次；鏡頭在圈裡只看得到一面 → 畫一次就好，樣子不變
const PADDY_FAR = { t: null, y: 2.1, lo: -4.5, hi: 18, R: 120 };
const paddyFarTex = () => PADDY_FAR.t || (PADDY_FAR.t = paddyImg('far2'), PADDY_FAR.t.wrapS = THREE.RepeatWrapping, PADDY_FAR.t.anisotropy = 8, PADDY_FAR.t);
// 12-30 手機降溫：泥水整片蓋住的地方（往內縮 2 公尺）挖空，不用先畫一次田再蓋掉；鏡頭在水面上方的話，洞一定整個被水面擋住。水面要變透明、變小就不能挖
function paddyLandGeo() {
  const p = new THREE.CircleGeometry(PADDY_FAR.R + 2, 48).attributes.position, s = new THREE.Shape(Array.from({ length: 48 }, (_, i) => new THREE.Vector2(p.getX(i + 1), p.getY(i + 1)))), X = PADDY_OX - 1, Z = PADDY_OZ - 1;
  s.holes.push(new THREE.Path([[-X, -Z], [-X, Z], [X, Z], [X, -Z]].map(([x, y]) => new THREE.Vector2(x, y)))); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}
function paddyLand(nz) {
  const m = new THREE.Mesh(paddyLandGeo(), new THREE.ShaderMaterial({ uniforms: { nz: { value: nz }, far: { value: paddyFarTex() } }, depthWrite: false, vertexShader: PADDY_VS, fragmentShader: `
    uniform sampler2D nz, far; varying vec3 w;
    void main(){ vec2 p = w.xz; float d = length(p), el = -atan(${PADDY_FAR.y.toFixed(1)} - w.y, d) * 57.29578;
      vec3 a = mix(vec3(0.05, 0.11, 0.012), vec3(0.15, 0.27, 0.03), texture2D(nz, p * 0.3).g) * (0.8 + 0.4 * texture2D(nz, p * 0.02).r);
      float u = atan(p.y, p.x) * 0.15915494 + 0.5; vec3 b = textureLod(far, vec2(u, (el + 4.5) / 22.5), clamp(log2(d / 45.0) * 0.5, 0.0, 1.2)).rgb * ${PADDY_SC.toFixed(1)};
      gl_FragColor = vec4(mix(a, b, smoothstep(30.0, 44.0, d)), 1.0);${PADDY_END}` }));
  m.position.y = 0.1; m.userData.last = 100; m.raycast = () => {}; return m;
}
function paddyRing() {
  const F = PADDY_FAR, n = 96, E = [-0.98, 3, 7, 11, 14.5, F.hi], P = [], U = [], C = [], I = [], W = E.length;
  for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * Math.PI * 2; E.forEach((e, j) => { P.push(Math.cos(a) * F.R, F.y + Math.tan(e * Math.PI / 180) * F.R, Math.sin(a) * F.R); U.push(i / n, (e - F.lo) / (F.hi - F.lo)); C.push(1, 1, 1, e > 17 ? 0 : 1); if (i && j) { const k = i * W + j; I.push(k - W - 1, k - W, k, k - W - 1, k, k - 1); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, paddyMat({ map: paddyFarTex(), vertexColors: true, transparent: true, depthWrite: false })); m.renderOrder = -20; m.raycast = () => {}; return m;   // 最上面 3 度淡進天空那張圖，鏡頭移動時接縫看不到
}
// 天空：一顆大球（跟遠景同一個中心、同樣遠，接縫才對得起來）。不用 scene.background：那個手機不會調色、電腦會，兩邊顏色不一樣
function paddySky() {
  const g = new THREE.SphereGeometry(PADDY_FAR.R, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 1 - u.getX(i), 1 - (1 - u.getY(i)) * 0.56);   /* 球只做到地平線下一點（0.56），圖也只取到那裡 */
  const t = paddyImg('sky3'); t.wrapS = THREE.RepeatWrapping; const m = new THREE.Mesh(g, paddyMat({ map: t, depthWrite: false })); m.position.y = PADDY_FAR.y; m.userData.last = 99;   /* 天空、田在人和稻子後面才畫：被擋住的地方不用算（先天空、再田） */
  m.raycast = () => {}; return m;
}
// 稻子：一排一排的卡片；田埂和隔壁那塊比賽田不長（PADDY_BARE：球場局部座標 x0, x1, z0, z1）
const PADDY_BARE = [[-22.6, -16.9, -19, 19], [-19, 19, -14.9, -12], [-41, -25.5, -8.5, 7]];
function paddyRice() {
  const P = [], U = [], C = [], I = [], r = rnd32(9), OX = PADDY_OX, OZ = PADDY_OZ, far = MAP_LITE ? 20 : 30; let d = 0.02, n = 0;
  const card = (ax, az, bx, bz, h) => {
    const mx = -(ax + bx) / 2, mz = -(az + bz) / 2; if (PADDY_BARE.some((q) => mx > q[0] && mx < q[1] && mz > q[2] && mz < q[3])) return;
    const k = P.length / 3, u = r(), len = Math.hypot(bx - ax, bz - az) / 2.4, s = 0.82 + r() * 0.3, jx = (r() - 0.5) * 0.1, jz = (r() - 0.5) * 0.1;
    P.push(ax + jx, 0.12, az + jz, bx + jx, 0.12, bz + jz, bx + jx + 0.05, h + 0.2, bz + jz + 0.05, ax + jx + 0.05, h + 0.2, az + jz + 0.05); U.push(u, 0, u + len, 0, u + len, 1, u, 1); for (let i = 0; i < 4; i++) C.push(s, s, s); I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  while (d < far) {
    const X = OX + d, Z = OZ + d, nx = Math.ceil(2 * X / 2.2), nz = Math.ceil(2 * Z / 2.2);
    for (const s of [-1, 1]) { for (let i = 0; i < nx; i++) card(-X + 2 * X * i / nx, s * Z, -X + 2 * X * (i + 1) / nx, s * Z, 0.82 + r() * 0.16); for (let i = 0; i < nz; i++) card(s * X, -Z + 2 * Z * i / nz, s * X, -Z + 2 * Z * (i + 1) / nz, 0.82 + r() * 0.16); }
    n++; d += MAP_LITE ? 0.3 + n * 0.08 : 0.2 + n * 0.035;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const t = paddyImg('rice3'); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; const m = new THREE.Mesh(g, paddyMat({ map: t, vertexColors: true, alphaTest: 0.35 })); m.raycast = () => {}; return m;
}
// 觀眾、工作人員、裁判：遊戲裡的真人模型先拍好的 16 張小圖（crowd.webp，8x2；13、14＝藍背心工作人員，15＝坐著的裁判），一人兩個三角形、永遠轉向鏡頭，全部一次畫完；腳下一塊淡影子。spots：{ x, y, z, v, s }
function paddyCrowd(spots) {
  const r = rnd32(171), n = spots.length, cell = new Float32Array(n * 3), pos = new Float32Array(n * 4), sh = []; let last = -1;
  spots.forEach((p, i) => { let v = p.v; if (v == null) { do v = Math.floor(r() * 13); while (v === last); last = v; } const s = 0.95 + r() * 0.1; cell.set([v % 8, 1 - Math.floor(v / 8), v < 13 && r() < 0.5 ? 1 : 0], i * 3); pos.set([p.x, p.y, p.z, s], i * 4); if (v < 15 && p.y > 0) { const q = new THREE.PlaneGeometry(1.3, 0.62).rotateX(-Math.PI / 2); sh.push(q.applyMatrix4(mapM4(p.x - 0.28, p.y + 0.012, p.z + 0.2, 0.9))); } });
  const G = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1.22, 2.44).translate(0, 1.18, 0); G.index = q.index; G.attributes.position = q.attributes.position; G.attributes.uv = q.attributes.uv; G.setAttribute('iC', new THREE.InstancedBufferAttribute(cell, 3)); G.setAttribute('iP', new THREE.InstancedBufferAttribute(pos, 4)); G.instanceCount = n;
  const m = new THREE.Mesh(G, new THREE.ShaderMaterial({ uniforms: { map: { value: paddyImg('crowd') } }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 iC; attribute vec4 iP; varying vec2 u; void main(){ u = (vec2(iC.z > 0.5 ? 1.0 - uv.x : uv.x, uv.y) * vec2(0.98, 0.99) + vec2(0.01, 0.005) + iC.xy) * vec2(0.125, 0.5); vec4 o = modelMatrix * vec4(iP.xyz, 1.0); vec2 d = normalize(cameraPosition.xz - o.xz); o.xyz += vec3(d.y * position.x, position.y, -d.x * position.x) * iP.w; gl_Position = projectionMatrix * viewMatrix * o; }',
    fragmentShader: `uniform sampler2D map; varying vec2 u; void main(){ vec4 t = texture2D(map, u); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * 1.3, 1.0);${PADDY_END}` }));
  m.frustumCulled = false; m.raycast = () => {};
  const st = canvasTex(64, 64, (k) => { const gr = k.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(18,14,8,.62)'); gr.addColorStop(1, 'rgba(18,14,8,0)'); k.fillStyle = gr; k.fillRect(0, 0, 64, 64); });
  const f = new THREE.Mesh(mergeGeometries(sh, false), new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, fog: false })); f.raycast = () => {}; return [m, f];
}
const paddyBar = (S, a, b, rad, col, seg = 7) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); S.push(mapCol(new THREE.CylinderGeometry(rad, rad, d.length(), seg), col, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)))); };
// 田埂上的比賽現場（學二林水田排球賽的場面；字都是我們自己的）
function paddyScene() {
  const g = new THREE.Group(), S = [], who = [], r = rnd32(41), Y = PADDY_BANK; g.rotation.y = Math.PI;
  const face = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)) + (r() - 0.5) * 0.5, man = (x, y, z, tx, tz, o = {}) => who.push({ x, y, z, ry: face(x, z, tx, tz), ...o }), staff = (v) => ({ v }), skip = () => MAP_LITE && r() < 0.4;
  { const tx = canvasTex(512, 128, (k, W, H) => { const q = rnd32(6); k.fillStyle = '#8C7A58'; k.fillRect(0, 0, W, H); for (let i = 0; i < 5200; i++) { const y = q() * H, gr = q() < Math.pow(Math.abs(y / H - 0.5) * 2, 2.2) * 1.3; k.fillStyle = gr ? `rgba(${70 + q() * 50 | 0},${105 + q() * 45 | 0},${34 + q() * 20 | 0},0.75)` : `rgba(${105 + q() * 60 | 0},${90 + q() * 50 | 0},${60 + q() * 40 | 0},0.35)`; k.fillRect(q() * W, y, 2 + q() * 7, 1.5 + q() * 3); } });   // 土路，兩邊有草
    const M = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95, envMapIntensity: 0.3 });
    for (const [x, z, len, w, ry] of [[-19.9, 0, 38, 4.6, Math.PI / 2], [0, -13.6, 35.2, 2.2, 0]]) { const G = new THREE.BoxGeometry(len, 0.34, w), U = G.attributes.uv; for (let i = 8; i < 12; i++) U.setX(i, U.getX(i) * len / 7); const m = new THREE.Mesh(G, M); m.rotation.y = ry; m.position.set(x, Y - 0.17, z); m.receiveShadow = true; m.raycast = () => {}; g.add(m); } }
  // 觀眾三三兩兩，工作人員穿藍背心
  for (let z = -11; z < 13; z += 0.8 + r() * 1.7) for (let i = 0, n = 1 + (r() * 4 | 0); i < n && z < 13; i++) { if (!skip()) man(-18.1 - r() * 0.9, Y, z, -4, z * 0.4); if (r() < 0.4 && !skip()) man(-19.2 - r() * 0.5, Y, z + 0.3, -4, z * 0.4); z += 0.62 + r() * 0.3; }
  for (let x = -15.5; x < 15; x += 0.9 + r() * 2) for (let i = 0, n = 1 + (r() * 4 | 0); i < n && x < 15; i++) { if (Math.abs(x) > 1.6 && !skip()) man(x, Y, -13.1 - r() * 0.7, x * 0.4, 0); x += 0.62 + r() * 0.35; }
  [[-1.15, -12.9], [1.3, -12.8], [-18, 6.9]].forEach(([x, z], i) => man(x, Y, z, 0, 0, staff(13 + i % 2)));
  // 裁判坐在白色鋁梯上，紅色遮陽傘
  { const z = -9.7, w = 0.36, al = '#DDE2E6';
    for (const s of [-1, 1]) { paddyBar(S, [s * w * 1.35, -0.1, z + 0.62], [s * w * 0.8, 2.05, z + 0.12], 0.026, al); paddyBar(S, [s * w * 1.35, -0.1, z - 0.75], [s * w * 0.8, 2.05, z - 0.14], 0.026, '#C9CFD4'); }
    for (let i = 0; i < 6; i++) { const t = (i + 0.7) / 6.6, q = w * (1.35 - 0.55 * t); paddyBar(S, [-q, 2.15 * t - 0.1, z + 0.62 - 0.5 * t], [q, 2.15 * t - 0.1, z + 0.62 - 0.5 * t], 0.022, al); }
    mapBox(S, 0.72, 0.06, 0.5, '#E3E7EA', 0, 2.06, z); who.push({ x: 0, y: 1.6, z: z + 0.05, v: 15 });
    paddyBar(S, [0.42, 1.9, z - 0.2], [0.42, 4.05, z - 0.2], 0.02, '#D8DCE0');
    for (let i = 0; i < 8; i++) S.push(mapCol(new THREE.ConeGeometry(1.15, 0.42, 1, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? '#D83A36' : '#F0B9A8', mapM4(0.42, 3.95, z - 0.2))); }
  // 棚子兩頂（報名、休息）
  for (const [x, z, col] of [[-21.2, -7.6, '#2E78C2'], [-21.2, -4.2, '#F2F1EA']]) {
    for (const a of [-1.5, 1.5]) for (const b of [-1.5, 1.5]) mapCyl(S, 0.025, 0.025, 2.3, '#D5D9DD', x + a, Y, z + b, 6);
    S.push(mapCol(new THREE.ConeGeometry(2.25, 0.85, 4, 1, true).rotateY(Math.PI / 4), col, mapM4(x, Y + 2.95, z))); mapBox(S, 3.18, 0.26, 3.18, col, x, Y + 2.42, z); mapBox(S, 0.7, 0.05, 2.4, '#E9E6DC', x + 0.9, Y + 0.74, z);
    for (const b of [-1, 1]) mapBox(S, 0.05, 0.72, 0.05, '#9AA0A6', x + 0.9, Y + 0.37, z + b); for (const b of [-0.6, 0.5]) man(x + 0.1, Y, z + b, 0, 0, staff(b < 0 ? 13 : 14));
  }
  // 直立旗：只寫我們自己的字
  { const words = [['PLAY ONE', '#2C9C90', '#FFF4DF'], ['PLAY ONE', '#E4532B', '#FFF4DF'], ['加油', '#FFC53A', '#0E1A33']], F = [];
    const tex = canvasTex(384, 512, (k) => words.forEach(([w, bg, fg], i) => { k.fillStyle = bg; k.fillRect(i * 128, 0, 128, 512); k.fillStyle = fg; k.textAlign = 'center'; k.textBaseline = 'middle'; if (/[A-Z]/.test(w)) { k.save(); k.translate(i * 128 + 64, 256); k.rotate(Math.PI / 2); k.font = 'italic 900 88px "Anton","Arial Black",sans-serif'; k.fillText(w, 0, 6, 440); k.restore(); } else { k.font = '900 98px "Noto Sans TC","Microsoft JhengHei",sans-serif'; [...w].forEach((s, j) => k.fillText(s, i * 128 + 64, 36 + 440 / w.length * (j + 0.5))); } }));
    [[-17.75, -9.8, 1], [-17.75, -1.4, 1], [-17.75, 9.2, 1], [-11.5, -14.3, 0], [-4.6, -14.3, 0], [6.2, -14.3, 0], [13, -14.3, 0]].forEach(([x, z, side], i) => { mapCyl(S, 0.02, 0.026, 3.7, '#E6E8EA', x, Y, z, 6); const G = new THREE.PlaneGeometry(0.62, 2.5, 6, 1), U = G.attributes.uv, p = G.attributes.position; for (let j = 0; j < U.count; j++) { p.setZ(j, Math.sin((p.getX(j) + 0.31) * 7 + i) * 0.05); U.setX(j, (U.getX(j) + i % 3) / 3); } G.translate(0.33, 0, 0); G.computeVertexNormals(); F.push(G.applyMatrix4(mapM4(x, Y + 2.4, z, side ? Math.PI / 2 : 0))); });
    const m = new THREE.Mesh(mergeGeometries(F, false), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.9 })); m.castShadow = !MAP_LITE; m.raycast = () => {}; g.add(m); }
  // 燈泡串
  { const poles = [[-20.9, 15], [-20.9, 5], [-20.9, -10.8], [-16.2, -14.7], [-5.5, -14.7], [5.5, -14.7], [16, -14.7]], pts = []; for (const [x, z] of poles) mapCyl(S, 0.04, 0.055, 4.3, '#7A6248', x, Y, z, 7);
    for (let i = 1; i < poles.length; i++) { const [ax, az] = poles[i - 1], [bx, bz] = poles[i]; let pv = null; for (let k = 0; k <= 14; k++) { const t = k / 14, q = [ax + (bx - ax) * t, Y + 4.2 - 2.4 * t * (1 - t), az + (bz - az) * t]; if (pv) pts.push(...pv, ...q); if (k % 2) S.push(mapCol(new THREE.SphereGeometry(0.07, 6, 4), '#FFF3D0', mapM4(q[0], q[1] - 0.12, q[2]))); pv = q; } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const l = new THREE.LineSegments(G, new THREE.LineBasicMaterial({ color: '#2A2A2A' })); l.raycast = () => {}; g.add(l); }
  // 木頭鞦韆、橘色水桶
  { const x = -24.2, z = 10.5, W = '#8A6A44'; for (const s of [-1.4, 1.4]) for (const q of [-0.8, 0.8]) paddyBar(S, [x + q, 0, z + s], [x, 3, z + s], 0.065, W); mapBox(S, 0.12, 0.12, 3.2, W, x, 3, z); for (const s of [-0.4, 0.4]) mapBox(S, 0.02, 2.2, 0.02, '#D8CDB4', x, 1.9, z + s); mapBox(S, 0.3, 0.05, 1, '#A07C50', x, 0.8, z); }
  for (const [x, z] of [[-18.4, 13.2], [-18.7, 13.8], [9.2, -13.9], [9.8, -13.7]]) { mapCyl(S, 0.26, 0.2, 0.42, '#E0672E', x, Y, z, 12); mapCyl(S, 0.24, 0.24, 0.02, '#7D6F5A', x, Y + 0.4, z, 12); }
  // 旁邊那塊田也在比賽
  { const x = -33.2, w = new THREE.Mesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8C8170', roughness: 0.2, envMapIntensity: 0.9 })); w.position.set(x, 0.2, -0.8); w.raycast = () => {}; g.add(w);
    for (const z of [-5.4, 3.8]) mapCyl(S, 0.035, 0.035, 2.5, '#A9AEB2', x, 0, z, 7); for (const y of [2.36, 1.5]) mapBox(S, 0.02, 0.07, 9.2, '#F2C81E', x, y, -0.8);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 0.8), new THREE.MeshBasicMaterial({ color: '#E8E8E0', transparent: true, opacity: 0.22, side: THREE.DoubleSide })); m.rotation.y = Math.PI / 2; m.position.set(x, 1.93, -0.8); m.raycast = () => {}; g.add(m);
    for (const [a, b, v] of [[-3, -3, 4], [-5, 1, 1], [-2, 2.4, 3], [1, -1, 3], [3, 2, 4], [5, -3.4, 1], [3.4, -4.6, 1]]) man(x + a, -0.06, -0.8 + b, x, -0.8, { v: [9, 2, 4, 6, 12, 1, 3, 8][v] }); }
  const m = new THREE.Mesh(mergeGeometries(S, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.5, side: THREE.DoubleSide })); m.castShadow = !MAP_LITE; m.receiveShadow = true; m.raycast = () => {};
  g.add(m, ...paddyCrowd(who)); return g;
}
// 場線：黃色浮條一節一節；鐵管球柱、拉繩、木樁（室內那兩支藍色球柱在 mapAfterBuild 收起來）；三米線：邊線外各一顆橘色浮球
function paddyMarks(it) {
  const r = (it.rot || 0) * Math.PI / 180, B = mapM4(it.x, 0, it.z, r), S = [], g = new THREE.Group(), rnd = rnd32(37), [pw, pd] = PLAY.vb, hx = pw / 2, hz = pd / 2;
  const row = (L, at, along) => { const n = Math.round(L / 1.8), q = L / n; for (let i = 0; i < n; i++) { const u = -L / 2 + q * (i + 0.5), j = (rnd() - 0.5) * 0.05; S.push(mapCol(new THREE.CapsuleGeometry(0.055, q - 0.2, 3, 8), '#EBC52E', along ? mapM4(u, PADDY_WY, at + j, 0, 0, Math.PI / 2) : mapM4(at + j, PADDY_WY, u, 0, Math.PI / 2))); } };
  for (const s of [-1, 1]) {
    row(pw, s * hz, true); row(pd, s * hx, false); for (const x of [-3, 3]) S.push(mapCol(new THREE.SphereGeometry(0.13, 12, 8), '#FF7A2F', mapM4(x, PADDY_WY + 0.03, s * (hz + 0.4))));
    /* 12-26 鐵管移到網子外面（以前在 5.05 公尺，網子從柱子中間穿出去）；加生鏽、接頭、綁網子的鐵絲圈 */
    const z = s * NET_POST, nh = NETS[state.net].h; mapCyl(S, 0.04, 0.04, 2.75, '#A9AEB2', 0, -0.15, z, 14); mapCyl(S, 0.0405, 0.0408, 0.42, '#8C6A4C', 0, -0.05, z, 14); mapCyl(S, 0.0404, 0.0404, 0.05, '#94745A', 0, 1.31, z, 14); mapCyl(S, 0.05, 0.05, 0.07, '#7E858B', 0, 1.24, z, 14); mapCyl(S, 0.047, 0.047, 0.03, '#5F666C', 0, 2.58, z, 14);
    for (const y of [1.02, 2.05]) mapCyl(S, 0.043, 0.043, 0.09, '#E2B91C', 0, y, z, 14);
    for (const y of [nh - 0.009, nh - 0.988, nh - 0.248, nh - 0.488, nh - 0.728]) for (const k of [-0.008, 0.008]) mapCyl(S, 0.046, 0.046, 0.007, '#DAD6CA', 0, y + k, z, 14);
    for (const q of [-1.5, 1.5]) { paddyBar(S, [0, 2.5, z], [q, 0.36, z + s * 1.9], 0.009, '#E9C93A', 5); mapCyl(S, 0.03, 0.025, 0.6, '#8A6A44', q, -0.12, z + s * 1.95, 6); }
  }
  const m = new THREE.Mesh(mergeGeometries(S, false).applyMatrix4(B), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, envMapIntensity: 0.7 })); m.castShadow = !MAP_LITE; m.receiveShadow = true; m.raycast = () => {}; g.add(m); return g;
}
// 人的倒影：每個人一張糊糊的卡片，倒著立在水面下、跟著鏡頭轉；全部的人一次畫。水面畫完才畫、前面有人擋著就看不到
function paddyMirror() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const z = cv.getContext('2d'); z.filter = 'blur(3px)'; z.fillStyle = '#C79A7A'; z.fillRect(46, 0, 14, 110); z.fillRect(68, 0, 14, 110); z.fillStyle = '#17181C'; z.fillRect(42, 82, 44, 44); z.fillStyle = '#FFFFFF'; z.fillRect(38, 118, 52, 80); z.fillStyle = '#C79A7A'; z.fillRect(26, 124, 12, 70); z.fillRect(90, 124, 12, 70); z.beginPath(); z.ellipse(64, 218, 14, 18, 0, 0, 7); z.fill(); z.fillStyle = '#2A1C14'; z.beginPath(); z.ellipse(64, 226, 15, 14, 0, 0, 7); z.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; const N = 14, g = new THREE.PlaneGeometry(1.05, 1.95).translate(0, -0.975, 0); g.setAttribute('iTop', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: t } }, side: THREE.DoubleSide, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // 不是「半透明」那一批：要在圈圈、影子前面畫
    vertexShader: 'attribute vec3 iTop; varying vec2 u; varying vec3 k; varying float s, h; void main(){ u = uv; k = iTop; h = position.y * instanceMatrix[1].y + instanceMatrix[3].y; vec3 o = instanceMatrix[3].xyz, d = cameraPosition - o; vec2 r = normalize(vec2(d.z, -d.x)); s = o.x + o.z; vec3 p = o + vec3(r.x * position.x * instanceMatrix[0].x, position.y * instanceMatrix[1].y, r.y * position.x * instanceMatrix[0].x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); float e = cameraPosition.y - ' + PADDY_WY.toFixed(2) + '; if (e > 0.02) { vec4 q = projectionMatrix * viewMatrix * vec4(cameraPosition + (p - cameraPosition) * e / max(cameraPosition.y - p.y, 0.01), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; } }',   // 前後用「水面上那一點」比：以前卡片插在水裡，被泡在水下的腿擋住，倒影中間挖出兩條腿的形狀（12-31）
    fragmentShader: `uniform sampler2D map; varying vec2 u; varying vec3 k; varying float s, h; void main(){ if (h > ${PADDY_WY.toFixed(2)}) discard; float d = 1.0 - u.y; vec2 q = vec2(u.x + sin(d * 46.0 + s * 3.0) * 0.035 * (0.3 + d) + sin(d * 19.0) * 0.02 * d, d); vec4 t = texture2D(map, q); float a = t.a * 0.62 * (1.0 - d * 0.45); if (a < 0.01) discard; float j = smoothstep(0.45, 0.48, q.y) * (1.0 - smoothstep(0.75, 0.78, q.y)) * (1.0 - smoothstep(0.19, 0.22, abs(q.x - 0.5))); gl_FragColor = vec4(mix(t.rgb, k, j) * 0.62, a);${PADDY_END}` }), N);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 6; m.raycast = () => {}; return (PADDY.rf = m);
}
// 踩出來的水花：八格連續圖（assets/img/paddy/splash.webp，一條條水舌甩出去、斷成水珠），兩格之間淡接；最多同時幾朵、一次畫完
function paddySplashMesh() {
  const N = MAP_LITE ? 12 : 28, g = new THREE.PlaneGeometry(1, 1).translate(0, 0.42, 0); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: paddyImg('splash') } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'attribute float iA; varying vec2 u; varying float a; void main(){ u = uv; a = iA; vec3 o = instanceMatrix[3].xyz, d = cameraPosition - o; a = max(a, 1.0 - smoothstep(0.25, 1.0, length(d.xz))); vec2 r = normalize(vec2(d.z, -d.x)); gl_Position = projectionMatrix * viewMatrix * vec4(o + vec3(r.x * position.x * instanceMatrix[0].x, position.y * instanceMatrix[1].y, r.y * position.x * instanceMatrix[0].x), 1.0); }',
    fragmentShader: `uniform sampler2D map; varying vec2 u; varying float a; void main(){ float f = clamp(a, 0.0, 0.999) * 7.0, i = floor(f), j = i + 1.0; vec2 q = clamp(u, 0.01, 0.99); vec4 t = mix(texture2D(map, vec2((mod(i, 4.0) + q.x) * 0.25, (1.0 - floor(i * 0.25) + q.y) * 0.5)), texture2D(map, vec2((mod(j, 4.0) + q.x) * 0.25, (1.0 - floor(j * 0.25) + q.y) * 0.5)), f - i); if (t.a < 0.01) discard; gl_FragColor = vec4(t.rgb * 0.8, t.a * (1.0 - smoothstep(0.75, 1.0, a)));${PADDY_END}` }), N);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 7; m.raycast = () => {}; return (PADDY.sp = { m, N, list: [] });
}
function paddySplash(x, z, s, life = 0.42) { const P = PADDY.sp; if (!P) return; if (P.list.length >= P.N) P.list.shift(); P.list.push({ x, z, s, life, t: 0, f: fxRandom() < 0.5 ? -1 : 1 }); }
const paddyRing2 = (x, z, r, al = 0.5) => { if (typeof mfxAdd === 'function') mfxAdd(1, x, PADDY_WY + 0.01, z, { s0: 0.08, s1: r, life: 0.6, col: '#D9CFBC', al, w: 0.05 }); };
// 一步：走路小小一圈，跑起來（上一步離現在很近）潑高；手機只有水花、不噴水滴
function paddyStep(x, z, foot) {
  const now = performance.now(), L = PADDY.steps; while (L.length && now - L[0][2] > 600) L.shift();
  const run = L.some((q) => now - q[2] < 420 && Math.hypot(q[0] - x, q[1] - z) > 0.45 && Math.hypot(q[0] - x, q[1] - z) < 2.2); L.push([x, z, now]);
  const p = SAND.a.set(x, PADDY_WY, z), d = p.distanceTo(camera.position), k = run ? 1 : 0.45; if (d > (MAP_LITE ? 14 : 24)) return;
  paddySplash(x, z, (0.62 + fxRandom() * 0.25) * k); if (!MAP_LITE || run) paddyRing2(x, z, 0.35 + 0.35 * k, 0.4);
  if (run && !MAP_LITE && SAND.parts.length < 24 && d < 10) mapSandBurst(x, PADDY_WY, z, 9, 0.9, 2.1, 0, 0, 0, 0.035);
  if (now - SAND.sndT > 45 && d < 14) { SAND.sndT = now; sfx('step', (run ? 0.7 : 0.4) + fxRandom() * 0.3, p.clone()); }
}
function paddyHit(p, k, n) {   // 球砸進泥水
  const s = 0.5 + 1.4 * k + 0.6 * n; paddySplash(p.x, p.z, s, 0.5); paddySplash(p.x + 0.06, p.z + 0.04, s * 0.7, 0.42); for (const q of [0.5, 0.95]) paddyRing2(p.x, p.z, q * (0.8 + k), 0.6);
  mapSandBurst(p.x, PADDY_WY, p.z, Math.round((40 + 90 * k) * (MAP_LITE ? 0.3 : 1)), 0.9 + 1.8 * k, 2 + 3 * k, 0, 0, 0, 0.05);
}
// 跳起來落地：腳一碰到水面，往四周濺一圈、中間沖高一柱，跳越高濺越大（12-25 使用者「跳起來落地應該會濺起蠻大的水花」）；離地那一下也帶起一點水
function paddyFall(x, z, k) {
  const d = Math.hypot(x - camera.position.x, z - camera.position.z); if (d > (MAP_LITE ? 16 : 26)) return;
  const n = MAP_LITE ? 3 : 6, a0 = fxRandom() * 6.28; paddySplash(x, z, 0.9 + 1.0 * k, 0.62);
  for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, r = 0.28 + 0.22 * k; paddySplash(x + Math.cos(a) * r, z + Math.sin(a) * r, (0.6 + 0.75 * k) * (0.85 + fxRandom() * 0.3), 0.5 + fxRandom() * 0.12); }
  paddyRing2(x, z, 0.7 + 0.8 * k, 0.6); paddyRing2(x, z, 1.2 + 1.3 * k, 0.4);
  if (SAND.parts.length < 24 && d < 14) mapSandBurst(x, PADDY_WY, z, Math.round((45 + 75 * k) * (MAP_LITE ? 0.25 : 1)), 1.1 + 1.1 * k, 2.4 + 2.2 * k, 0, 0, 0, 0.05);
}
// 離地多高（公尺）→ 起跳、落地各濺一次；S＝這個人的紀錄 { up 上一格, top 這次跳到多高 }
function paddyAir(S, up, x, z) {
  if (up > 0.1 && S.up <= 0.1) { paddySplash(x, z, 0.7, 0.45); paddyRing2(x, z, 0.7, 0.45); }
  S.top = up > 0.05 ? Math.max(S.top, up) : S.top; if (S.top > 0.16 && up < S.up && up <= Math.min(PADDY_WY, S.top * 0.6)) { paddyFall(x, z, clamp((S.top - 0.1) / 0.5, 0.2, 1.2)); S.top = -1; }
  if (up < 0.03) S.top = 0; S.up = up;
}
function paddyDive(x, z, dx, dz) {   // 人撲進泥水：往前掀一大片，兩邊也濺起來
  for (const [f, s, k] of [[0.75, 0, 1.5], [0.45, 0.45, 1.15], [0.45, -0.45, 1.15], [-0.2, 0.4, 0.8], [-0.2, -0.4, 0.8]]) paddySplash(x + dx * f - dz * s, z + dz * f + dx * s, k, 0.6);
  paddyRing2(x, z, 1.7, 0.6); mapSandBurst(x + dx * 0.5, PADDY_WY, z + dz * 0.5, MAP_LITE ? 40 : 150, 1.3, 3.2, dx, dz, 2.6, 0.055);
}
const _pdM = new THREE.Matrix4(), _pdQ = new THREE.Quaternion(), _pdP = new THREE.Vector3(), _pdS = new THREE.Vector3(), _pdC = new THREE.Color();
function paddyTick(dt) {
  const U = PADDY.u, R = PADDY.rf, P = PADDY.sp, now = performance.now(); if (!U) return; U.uT.value = (U.uT.value + dt) % 2000;
  let n = 0; const F = U.uF && U.uF.value, A = R.geometry.attributes.iTop;
  for (const av of LIVE_AVS) {
    if (n >= 14) break; if (now - av._drv > (av === TP.av ? 1000 : 200) || !av.g || !av.g.parent || !av.g.visible || av === TP.av && !tpActive()) continue;
    const E = av.real && av.real.B && av.real.B.pelvis ? av.real.B.pelvis.matrixWorld.elements : null; if (!E || E[13] < -5 || !av.real.root.visible) continue;   // 人還沒載好就不畫倒影
    const up = Math.max(0, E[13] - 0.98), low = clamp((0.75 - E[13]) / 0.4, 0, 1), x = E[12], z = E[14];   // 跳起來：倒影往下移一樣多；趴下：倒影變矮
    R.setMatrixAt(n, _pdM.compose(_pdP.set(x, PADDY_WY * 2 - up, z), _pdQ, _pdS.set(1 + low * 0.6, 1 - low * 0.75, 1))); _pdC.set(av.real.look?.jersey || '#E9EDF2'); A.setXYZ(n, _pdC.r, _pdC.g, _pdC.b);
    paddyAir(av._pdA || (av._pdA = { up: 0, top: 0 }), low > 0.2 || av.fall ? 0 : up, x, z);
    if (F) F[n].set(x, z, 0.5 + low * 0.4, 0.85 * Math.max(0, 1 - up * 5)); n++;
  }
  if (walk.on && !tpActive()) paddyAir(PADDY.me, walk.air ? walkUpY() : 0, walk.x, walk.z);   // 第一人稱看不到自己的身體，照鏡頭離地多高算
  if (F) for (let i = n; i < F.length; i++) F[i].w = 0;
  R.count = n; if (n) { R.instanceMatrix.needsUpdate = true; A.needsUpdate = true; }
  P.list = P.list.filter((q) => (q.t += dt / q.life) < 1); const a = P.m.geometry.attributes.iA;
  P.list.forEach((q, i) => { P.m.setMatrixAt(i, _pdM.compose(_pdP.set(q.x, PADDY_WY - 0.02, q.z), _pdQ, _pdS.set(q.s * q.f * 1.5, q.s * 1.35, 1))); a.setX(i, q.t); });
  P.m.count = P.list.length; if (P.list.length) { P.m.instanceMatrix.needsUpdate = true; a.needsUpdate = true; }
}
function paddyBuild() {
  paddyFloorUp(); const g = new THREE.Group(), nz = paddyNoiseTex(); g.userData.mapScene = true; MAPX.softKind = 'paddy'; MAPX.sh = []; mapShSpot(0, 9.75, [0.45, 0.6], 0.3, 1, 0.3); /* 裁判椅 */ PADDY.steps.length = 0;
  g.add(paddySky(), paddyLand(nz), paddyRing(), paddyRice(), paddyScene(), paddyWater(nz), paddyMirror(), paddySplashMesh().m); return g;
}
function paddyLight() {
  if (!MAPX.sky) { const t = paddyImg('mirror', () => { if (MAPX.kind !== 'paddy' || MAPX.sky !== t) return; MAPX.env = null; mapLight(true); }); t.mapping = THREE.EquirectangularReflectionMapping; MAPX.sky = t; }
  const ok = MAPX.sky.image?.width; scene.background = new THREE.Color('#B9D2E8');   // 天空圖還沒到先看到這個顏色；MAPX.sky＝沒調過色的小張，只拿來算人身上的環境光
  if (ok && !MAPX.env) MAPX.env = mapEnvMake(MAPX.sky);
  if (MAPX.env) scene.environment = MAPX.env; mapSandEnv();
  scene.fog = new THREE.Fog('#CFE0EC', 200, 700);
  hemi.color.set('#CFE2F6'); hemi.groundColor.set('#8E8468'); hemi.intensity = 1.15; sun.color.set('#FFF0D8'); sun.intensity = 2.7; sun.position.copy(PADDY_SUN).multiplyScalar(70);
  scene.userData.olCut = PADDY_WY;   // 人物黑邊在水面以下不畫（js/look-shade.js），離開稻田 mapLight(false) 還原
  fill.intensity = 0.35; ground.visible = false; hallShade('paddy'); BALL_OPEN.on = BALL_OPEN.sand = BALL_OPEN.wet = true;
}
// 貼在地上的圖（圈圈、噴漆、影子、落點，全部共用 FLOOR_PO）：畫的那一刻抬到水面，畫完放回去；離開水田就不動
function paddyFloorUp() {
  if (PADDY.hook) return; PADDY.hook = true; const P = THREE.Object3D.prototype, a = P.onBeforeRender, b = P.onAfterRender;
  P.onBeforeRender = function (r, s, c, g, m) { a.apply(this, arguments); if (MAPX.kind !== 'paddy' || !m || !m.polygonOffset || m.polygonOffsetFactor > -8 || this.isInstancedMesh) return; const e = this.matrixWorld.elements; if (e[13] > 0.12 || e[13] < -0.02) return; e[13] += PADDY_WY; this._pdUp = true; };
  P.onAfterRender = function () { if (this._pdUp) { this.matrixWorld.elements[13] -= PADDY_WY; this._pdUp = false; } b.apply(this, arguments); };
}
// 球畫多高：離地 80 公分以下慢慢抬，碰地那一刻剛好浮在水面（沉三公分、輕輕晃）；滾上田埂就停在田埂上。只動畫面
function paddyBallUp(x, y, z) {
  const u = 1 - clamp((y - BALL_R) / 0.8, 0, 1); if (!u) return 0;
  const bank = clamp((Math.max(x - PADDY_OX, z - PADDY_OZ) + 0.1) / 0.5, 0, 1), top = (PADDY_WY - 0.03) * (1 - bank) + PADDY_BANK * bank;
  return top * Math.pow(u, 1.5) + (u > 0.99 && !bank ? Math.sin(performance.now() * 0.0045 + x * 3) * 0.008 : 0);
}
// 撲倒、坐下的人：身體抬到浮在水面上（只動畫面）。動作全部擺好之後才抬，下一格擺動作之前先放回去
function paddyLie(av, on) {
  const R = av.real, B = R && R.B; if (!B || !B.pelvis) return;
  if (!on) { if (av._pdUp0) { R.root.position.y -= av._pdUp0; av._pdUp0 = 0; } return; }
  const to = 0.25 * clamp((0.55 - B.pelvis.matrixWorld.elements[13]) / 0.3, 0, 1), k = av._pdLie = (av._pdLie || 0) + (to - (av._pdLie || 0)) * 0.35; if (k < 0.004) { av._pdLie = 0; return; }
  const m = R.root.parent.matrixWorld.elements; av._pdUp0 = k / (Math.hypot(m[4], m[5], m[6]) || 1); R.root.position.y += av._pdUp0; R.root.updateMatrixWorld(true);
}
// 走得到的範圍：泥水裡（田埂、稻子不上去）；裁判梯會擋
function paddyWalkClamp(x, z) {
  x = clamp(x, -17, 17); z = clamp(z, -12, 12); const hx = 0.5 + RADIUS * 0.8, hz = 0.75 + RADIUS * 0.8, v = z - 9.75;
  if (Math.abs(x) < hx && Math.abs(v) < hz) { if (hx - Math.abs(x) < hz - Math.abs(v)) x = Math.sign(x || 1) * hx; else z = 9.75 + Math.sign(v || 1) * hz; }
  return [x, z];
}
