// ---------------------------------------------------------------- 腳底貼地的暗影
// 2026-12-14 使用者：「為什麼感覺有點像不是真的站在球場上」→ 比賽中為了順暢會關掉角落陰影（GTAO），腳和地板交接的地方沒有變暗，人像貼上去的。
//   每個人兩隻腳底各一塊柔邊暗影（照骨頭走，腳抬越高越淡、越糊）＋身體下面一塊很淡的大暗影；全部的人共用一個 InstancedMesh，每格只多畫 1 次。
//   realSync（07-net.js）擺好姿勢後馬上算，不會慢一格。沙灘（沙會凹下去，影子自己出來）和關燈模式不畫。
const FOOT_SH = { N: 96, n: 0, mesh: null, p: null, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), s: new THREE.Vector3(), q: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), m4: new THREE.Matrix4() };
function footShMesh() {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  FOOT_SH.p = new THREE.InstancedBufferAttribute(new Float32Array(FOOT_SH.N * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aP', FOOT_SH.p);   // 半長、實心半徑、柔邊寬、濃度（公尺）
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'attribute vec4 aP; varying vec4 vP; varying vec2 vM; void main(){ vP = aP; vM = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec4 vP; varying vec2 vM; void main(){ float d = length(vec2(vM.x, max(0.0, abs(vM.y) - vP.x))); float k = 1.0 - clamp((d - vP.y) / vP.z, 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, vP.w * k * k * (3.0 - 2.0 * k)); }',
    transparent: true, depthWrite: false, ...FLOOR_PO,
  });
  const m = new THREE.InstancedMesh(geo, mat, FOOT_SH.N); m.frustumCulled = false; m.renderOrder = 4; m.raycast = () => {}; m.userData.noInk = m.userData.noPick = true; m.count = 0;   // 比腳下的圈圈晚畫：圈圈上也看得到影子
  scene.add(m); return (FOOT_SH.mesh = m);
}
// 一塊：中心 (x, z)、朝 (dx, dz)、半長 L、實心半徑 r、柔邊 e、濃度 k
function footShPut(x, z, dx, dz, L, r, e, k) {
  const F = FOOT_SH; if (k < 0.01 || F.n >= F.N) return;
  F.q.setFromAxisAngle(F.up, Math.atan2(dx, dz)); F.m4.compose(F.c.set(x, 0.0155, z), F.q, F.s.set((r + e) * 2, 1, (L + r + e) * 2));
  F.mesh.setMatrixAt(F.n, F.m4); F.p.setXYZW(F.n, L, r, e, k); F.n++;
}
// 2026-12-26 使用者「就是不夠精緻不夠好看」、站在地上像貼上去的 → 身體下面那塊圓圓的暗影，換成照燈光方向投下來的人形（頭、身體、手、腳各一段，離地越高越糊）。
//   一個人一塊，全部的人還是只多畫 1 次；重疊的地方取最深的，不會越疊越黑。燈再斜，影子也不會拉太長（看得清楚地板）。球的影子不變，照樣在球的正下方（要靠它判斷落點）
// 2026-12-26 使用者「照新的做」（體育館）、看過說「可以」、再選「其他場地」：人和球的新受光＋人形影子，一個開關一起切，每個場地都用。
//   換場地 hallShade('arena'／'beach'／'snow'／'paddy'／''＝練球室) 換成那個場地的微調；娛樂模式關燈（dark，那時候球自己發光）、手機太慢（slow，02-render-setup 降到第 1 階）時自動收掉，跟以前的畫法一模一樣。
//   第一人稱的手有自己的受光，不受影響
const HALL_SH = { on: false, dark: false, slow: false, k: '' };
const HALL_TUNE = {   // 各場地的微調（js/look-shade.js TUNE_BASE）；沒寫的（體育館）照基本的
  beach: { lo: 0.22, a: [1.08, 1, 0.93] },   // 沙子把陽光反上來：暗面亮一點、暖一點
  snow: { lo: 0.26, rim: 1.8, sp: 1.3 },     // 月光弱、雪地反光多：暗面不能太灰，靠光邊把人從雪地切出來
  paddy: { lo: 0.22, a: [1.02, 1.02, 0.98] },
  '': { lo: 0.05, rim: 2, sp: 1.5 },         // 練球室：主燈只有別的場地的三分之一，明暗要拉大才看得出來
};
function hallShade(k) { if (typeof k === 'string') HALL_SH.k = k; HALL_SH.on = k !== false; hallShadeSet(); }
function hallSlow(v) { if (HALL_SH.slow === v) return; HALL_SH.slow = v; hallShadeSet(); }
function hallShadeSet() { const k = HALL_SH.on && !HALL_SH.dark && !HALL_SH.slow; setShade(k, HALL_TUNE[HALL_SH.k]); BODY_SH.on = k; if (k && !BODY_SH.mesh) bodyShMesh(); if (!FOOT_SH.mesh) footShMesh();   /* 12-31 腳底那塊也要先做好：以前第一個人踩地才做，慢手機要等背景排隊的畫法全部編完（iPhone 開打後停 3～4 秒） */ propShShow(); }   /* 影子先做好，開局預先編譯才編得到 */
const BODY_SH = { on: false, N: 24, n: 0, mesh: null, at: null, R: [0.05, 0.05, 0.085, 0.085, 0.17, 0.11, 0.045, 0.045, 0.035, 0.035], E: [0.06, 0.06, 0.1, 0.1, 0.17, 0.17, 0.14, 0.14, 0.13, 0.13], sx: 0, sz: 0, p: new Float32Array(40),
  B: [['calf_l', 'foot_l'], ['calf_r', 'foot_r'], ['thigh_l', 'calf_l'], ['thigh_r', 'calf_r'], ['pelvis', 'neck_01'], ['head', 'head'], ['upperarm_l', 'lowerarm_l'], ['upperarm_r', 'lowerarm_r'], ['lowerarm_l', 'hand_l'], ['lowerarm_r', 'hand_r']] };
function bodyShMesh() {
  const F = BODY_SH, geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), n = F.B.length, f = (v) => v.toFixed(3); q.rotateX(-Math.PI / 2); geo.index = q.index; geo.setAttribute('position', q.attributes.position);
  F.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(F.N * (6 + n * 4)), 6 + n * 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aR', new THREE.InterleavedBufferAttribute(F.buf, 4, 0)); geo.setAttribute('aK', new THREE.InterleavedBufferAttribute(F.buf, 2, 4)); for (let i = 0; i < n; i++) geo.setAttribute('c' + i, new THREE.InterleavedBufferAttribute(F.buf, 4, 6 + i * 4));
  const ids = F.B.map((_, i) => i), mat = new THREE.ShaderMaterial({
    vertexShader: `attribute vec4 aR; attribute vec2 aK; varying vec2 vM, vK; ${ids.map((i) => `attribute vec4 c${i}; varying vec4 v${i};`).join(' ')}
void main(){ vM = position.xz * aR.zw; vK = aK; ${ids.map((i) => `v${i} = c${i};`).join(' ')} gl_Position = projectionMatrix * modelViewMatrix * vec4(aR.x + vM.x, 0.0145, aR.y + vM.y, 1.0); }`,
    fragmentShader: `varying vec2 vM, vK; ${ids.map((i) => `varying vec4 v${i};`).join(' ')}
float cap(vec4 c, float r, float e){ vec2 a = vM - c.xy, b = c.zw - c.xy; float t = clamp(dot(a, b) / max(dot(b, b), 1e-5), 0.0, 1.0); float k = 1.0 - clamp((length(a - b * t) - r) / (e + vK.y) + 0.35, 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
void main(){ float k = 0.0; ${ids.map((i) => `k = max(k, cap(v${i}, ${f(F.R[i])}, ${f(F.E[i])}) * ${f(i < 4 ? 1 : i === 4 ? 0.92 : i === 5 ? 0.8 : 0.72)});`).join(' ')} float a = vK.x * k;
#ifndef TONE_MAPPING
 a = 1.0 - pow(1.0 - a, 1.8);   // 電腦先畫到後製的暫存畫面（線性亮度）：同樣的濃度看起來會淡很多，這裡補回來，跟手機一樣深
#endif
gl_FragColor = vec4(0.02, 0.013, 0.012, a); }`,
    transparent: true, depthWrite: false, ...FLOOR_PO });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 4; m.raycast = () => {}; m.userData.noInk = m.userData.noPick = true; geo.instanceCount = 0; scene.add(m); return (F.mesh = m);
}
function bodyShAdd(B) {
  const F = BODY_SH; if (F.n >= F.N) return; if (!F.mesh) bodyShMesh();
  if (!F.n) { const x = sun.position.x - sun.target.position.x, y = Math.max(1, sun.position.y - sun.target.position.y), z = sun.position.z - sun.target.position.z, h = Math.hypot(x, z) / y, k = h > 1e-4 ? Math.min(h, 0.5) / h / y : 0; F.sx = -x * k; F.sz = -z * k; }
  const C = F.p, V = FOOT_SH.a; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, low = 1e9, i = 0;
  for (const pair of F.B) for (const b of pair) { const o = B[b]; if (!o) return; V.setFromMatrixPosition(o.matrixWorld); if (b === 'head') V.y += 0.09; const y = Math.max(0, V.y); if (V.y < low) low = V.y; const x = V.x + F.sx * y, z = V.z + F.sz * y; C[i++] = x; C[i++] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const lift = Math.max(0, low - 0.11), pad = 0.3 + lift * 0.25, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, A = F.buf.array; let o = F.n * F.buf.stride;
  A[o++] = cx; A[o++] = cz; A[o++] = x1 - x0 + pad * 2; A[o++] = z1 - z0 + pad * 2; A[o++] = 0.46 * Math.max(0.35, 1 - lift * 0.55); A[o++] = lift * 0.22;
  for (let j = 0; j < i; j += 2) { A[o++] = C[j] - cx; A[o++] = C[j + 1] - cz; } F.n++;
}
function bodyShDone() {
  const F = BODY_SH; if (!F.mesh) return; F.mesh.position.y = FOOT_SH.mesh ? FOOT_SH.mesh.position.y : 0; F.mesh.geometry.instanceCount = F.n; F.mesh.visible = F.n > 0; if (F.n) F.buf.needsUpdate = true; F.n = 0;
}
function footShAdd(av) {
  const B = av.real && av.real.B; if (!B || !B.foot_l || !B.ball_l || !B.pelvis || !B.spine_03 || mapSoft() && renderer.shadowMap.enabled && MAPX.kind !== 'paddy' /* 水面不接即時陰影，一律畫 */ || FUN.mode === 'dark') return;   /* 12-17 手機沒有即時陰影：沙灘也畫 */
  if (av.g.matrixWorld.elements[13] < -5) return;   /* 12-18 使用者「每次開局都會有隱形人的腳步在網子前面走來走去」：開局前在地板下 50 公尺預先準備的球員（vbWarmMatch／vbWarmPeople／vbWarmMe）影子高度寫死在地面，畫在場中間（0,0）＝網子前 → 人在地板下就不畫 */
  if (!av.real.root.visible) return;   // 12-27 使用者「一進遊戲都會看到透明人 腳印有 但是沒有人」：人還沒準備好（臉、頭髮在下載）先藏著 → 影子、倒影也一起藏
  arenaReflAdd(av, B);   // 體育館地板上的倒影（03-z-map-arena-look.js）
  const F = FOOT_SH, A = F.a, C = F.b; if (!F.mesh) footShMesh();
  if (MAPX.kind !== 'paddy') for (const s of ['_l', '_r']) {   /* 水田：腳在水面下，腳底那兩塊不畫（會浮在水上像黑條） */
    A.setFromMatrixPosition(B['foot' + s].matrixWorld); C.setFromMatrixPosition(B['ball' + s].matrixWorld);
    const dx = C.x - A.x, dz = C.z - A.z, n = Math.hypot(dx, dz) || 1, h = Math.max(0, Math.min(C.y - 0.046, A.y - 0.1));   // h＝鞋底離地多高
    footShPut(A.x + dx * 0.5 + dx / n * 0.02, A.z + dz * 0.5 + dz / n * 0.02, dx, dz, Math.min(n, 0.2) * 0.5 + 0.04, 0.03, 0.055 + h * 0.5, 0.72 * Math.exp(-h * 9));
  }
  if (BODY_SH.on) { bodyShAdd(B); return; }
  A.setFromMatrixPosition(B.pelvis.matrixWorld); C.setFromMatrixPosition(B.spine_03.matrixWorld);
  const dx = C.x - A.x, dz = C.z - A.z, L = Math.hypot(dx, dz), low = clamp((0.7 - A.y) / 0.45, 0, 1);   // 趴下、倒地：身體離地近，影子變濃
  footShPut(A.x + dx * 0.5, A.z + dz * 0.5, dx, dz, L * 0.5 + low * 0.15, 0.06, 0.5 - low * 0.2, (0.3 + low * 0.3) * clamp(1 - (A.y - 1.15) / 1.1, 0.25, 1));
}
function footShDone() {
  arenaReflDone(); bodyShDone(); const F = FOOT_SH; if (!F.mesh) return;
  F.mesh.position.y = MAPX.kind === 'paddy' ? PADDY_WY : 0;   /* 水田：影子在水面上 */
  F.mesh.count = F.n; F.mesh.visible = F.n > 0; if (F.n) { F.mesh.instanceMatrix.needsUpdate = true; F.p.needsUpdate = true; } F.n = 0;
}
