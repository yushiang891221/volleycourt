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
function footShAdd(av) {
  const B = av.real && av.real.B; if (!B || !B.foot_l || !B.ball_l || !B.pelvis || !B.spine_03 || mapSoft() && renderer.shadowMap.enabled && MAPX.kind !== 'paddy' /* 水面不接即時陰影，一律畫 */ || FUN.mode === 'dark') return;   /* 12-17 手機沒有即時陰影：沙灘也畫 */
  if (av.g.matrixWorld.elements[13] < -5) return;   /* 12-18 使用者「每次開局都會有隱形人的腳步在網子前面走來走去」：開局前在地板下 50 公尺預先準備的球員（vbWarmMatch／vbWarmPeople／vbWarmMe）影子高度寫死在地面，畫在場中間（0,0）＝網子前 → 人在地板下就不畫 */
  arenaReflAdd(av, B);   // 體育館地板上的倒影（03-z-map-arena-look.js）
  const F = FOOT_SH, A = F.a, C = F.b; if (!F.mesh) footShMesh();
  if (MAPX.kind !== 'paddy') for (const s of ['_l', '_r']) {   /* 水田：腳在水面下，腳底那兩塊不畫（會浮在水上像黑條） */
    A.setFromMatrixPosition(B['foot' + s].matrixWorld); C.setFromMatrixPosition(B['ball' + s].matrixWorld);
    const dx = C.x - A.x, dz = C.z - A.z, n = Math.hypot(dx, dz) || 1, h = Math.max(0, Math.min(C.y - 0.046, A.y - 0.1));   // h＝鞋底離地多高
    footShPut(A.x + dx * 0.5 + dx / n * 0.02, A.z + dz * 0.5 + dz / n * 0.02, dx, dz, Math.min(n, 0.2) * 0.5 + 0.04, 0.03, 0.055 + h * 0.5, 0.72 * Math.exp(-h * 9));
  }
  A.setFromMatrixPosition(B.pelvis.matrixWorld); C.setFromMatrixPosition(B.spine_03.matrixWorld);
  const dx = C.x - A.x, dz = C.z - A.z, L = Math.hypot(dx, dz), low = clamp((0.7 - A.y) / 0.45, 0, 1);   // 趴下、倒地：身體離地近，影子變濃
  footShPut(A.x + dx * 0.5, A.z + dz * 0.5, dx, dz, L * 0.5 + low * 0.15, 0.06, 0.5 - low * 0.2, (0.3 + low * 0.3) * clamp(1 - (A.y - 1.15) / 1.1, 0.25, 1));
}
function footShDone() {
  arenaReflDone();
  const F = FOOT_SH; if (!F.mesh) return;
  F.mesh.position.y = MAPX.kind === 'paddy' ? PADDY_WY : 0;   /* 水田：影子在水面上 */
  F.mesh.count = F.n; F.mesh.visible = F.n > 0; if (F.n) { F.mesh.instanceMatrix.needsUpdate = true; F.p.needsUpdate = true; } F.n = 0;
}
