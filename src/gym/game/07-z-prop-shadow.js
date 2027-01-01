// ---------------------------------------------------------------- 固定擺設的影子（球柱、長椅、計分板、垃圾桶、樹、小屋……）
// 2026-12-28 質感大升級「東西像浮著」：人有影子，旁邊的柱子、長椅、樹都沒有 → 每樣東西腳下一塊柔柔的暗影，方向跟人的影子一樣（同一盞燈、同一個斜度上限）。
//   不用圖：形狀在顯示卡裡算（一個圓角方塊，從腳下往影子的方向滑一小段，越遠越淡越糊）；全部合成一件，每張只多畫 1 次，不會動就不用每格算。
//   不蓋別的：離球場邊線 30 公分內淡到沒有（不壓白線、織帶）；比噴漆（-1）、圈圈、人的影子都先畫，它們一律在上面。
//   影子都短（最多約 0.7 公尺），細長的東西不會拖出一條直線（使用者 12-11：不要有直的那條）。
//   場地零件合併（batchOn）時做一次；拖球車時球車那塊先拿掉。沙灘、雪地貼著地面的起伏，稻田畫在水面上。關燈模式不畫。
const PROP_SH = { mesh: null, mat: null, n: 0 };
// 影子往哪邊、多長：每 1 公尺高往旁邊移多少（跟人的影子 bodyShAdd 同一個算法，燈再斜也不超過 0.5）
function propShDir() {
  const x = sun.position.x - sun.target.position.x, y = Math.max(1, sun.position.y - sun.target.position.y), z = sun.position.z - sun.target.position.z, h = Math.hypot(x, z) / y, k = h > 1e-4 ? Math.min(h, 0.5) / h / y : 0;
  return [-x * k, -z * k];
}
function propShMat() {
  return PROP_SH.mat || (PROP_SH.mat = new THREE.ShaderMaterial({
    vertexShader: 'attribute vec2 aM; attribute vec4 aH, aS; attribute float aC; varying vec2 vM; varying vec4 vH, vS; varying float vC; void main(){ vM = aM; vH = aH; vS = aS; vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // vH＝半寬、半深、圓角、柔邊；vS＝影子滑多遠（x、z）、濃度、滑到底淡掉多少；vC＝離邊線多遠
    fragmentShader: `varying vec2 vM; varying vec4 vH, vS; varying float vC;
float bx(vec2 p){ vec2 q = abs(p) - vH.xy + vH.z; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vH.z; }
void main(){ float k = 0.0; for (int i = 0; i < 5; i++) { float t = float(i) * 0.25, e = vH.w * (1.0 + 1.3 * t); k = max(k, (1.0 - smoothstep(-0.3 * e, e, bx(vM - vS.xy * t))) * (1.0 - vS.w * t)); }
 float a = vS.z * k * smoothstep(0.03, 0.3, vC);
#ifndef TONE_MAPPING
 a = 1.0 - pow(1.0 - a, 1.8);   // 電腦先畫到後製的暫存畫面：補到跟手機一樣深（同人的影子）
#endif
 gl_FragColor = vec4(0.02, 0.013, 0.012, a); }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
}
// 現在場上有哪些：[x, z, 轉幾度（弧度）, 半寬, 半深, 圓角, 柔邊, 高, 濃度, 抬高多少（沒寫＝貼地）]
function propShList() {
  const L = [], courts = [], soft = mapSoft(), kind = MAPX.kind || '', m = new THREE.Matrix4(), b = new THREE.Box3();
  for (const it of state.items) {
    const g = itemObjs.get(it.id), def = CAT[it.type]; if (!g || !g.visible || !def) continue;
    const r = (it.rot || 0) * Math.PI / 180, cs = Math.cos(r), sn = Math.sin(r);
    if (def.court) {
      if (def.court !== 'vb') continue;
      courts.push([it.x, it.z, cs, sn, PLAY.vb[0] / 2, PLAY.vb[1] / 2]);
      const [hw, hd, rd, e, k] = kind === 'paddy' ? [0.045, 0.045, 0.045, 0.1, 0.42] : kind === 'snow' ? [0.2, 0.2, 0.2, 0.36, 0.24] /* 柱腳有一小堆雪：淡一點、散一點，不然雪堆邊會被切出一圈白 */ : kind === 'beach' ? [0.17, 0.17, 0.17, 0.14, 0.5] : [0.16, 0.15, 0.07, 0.13, 0.55];
      for (const s of [-1, 1]) L.push([it.x + s * NET_POST * sn, it.z + s * NET_POST * cs, r, hw, hd, rd, e, 1.4, k]);
      continue;
    }
    if (def.ceiling || def.wall || def.room || def.h < 0.3 || (draggedCart && draggedCart.item === it)) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0; g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();   // 照真的零件量：貼近地面的那些圍出來的範圍、整件多高
    g.traverse((o) => { if (!o.isMesh || o.isSkinnedMesh || o.userData.isTag || !o.geometry.attributes.position) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); if (b.max.y > top) top = b.max.y; if (b.min.y > 0.15 || b.min.y < -0.5) return; x0 = Math.min(x0, b.min.x); x1 = Math.max(x1, b.max.x); z0 = Math.min(z0, b.min.z); z1 = Math.max(z1, b.max.z); });
    const hw = (x1 - x0) / 2, hd = (z1 - z0) / 2; if (!(hw > 0.02) || hw > 3 || hd > 3 || top < 0.25) continue;
    const lx = (x0 + x1) / 2, lz = (z0 + z1) / 2; L.push([it.x + lx * cs + lz * sn, it.z - lx * sn + lz * cs, r, hw, hd, Math.min(hw, hd, 0.08), 0.16, Math.min(top, 1), 0.42]);
  }
  if (soft) for (const s of MAPX.sh || []) L.push(s);
  return { L, courts };
}
function propShBuild() {
  const { L, courts } = propShList(), [dx, dz] = propShDir(), soft = mapSoft(), P = [], M = [], H = [], S = [], C = [], I = [];
  for (const [x, z, r, hw, hd, rd, e, h, k, up = 0] of L) {
    const cs = Math.cos(r), sn = Math.sin(r), wx = dx * h, wz = dz * h, sx = wx * cs - wz * sn, sz = wx * sn + wz * cs, E = e * 2.3 + 0.02;   // 影子的方向轉進這樣東西自己的座標
    const ax = -hw - E + Math.min(0, sx), bx = hw + E + Math.max(0, sx), az = -hd - E + Math.min(0, sz), bz = hd + E + Math.max(0, sz);
    let c = null, best = 1e9;   // 最近的球場、在哪一條線外面：往線那邊淡掉
    for (const q of courts) { const ux = x - q[0], uz = z - q[1], lx = ux * q[2] - uz * q[3], lz = ux * q[3] + uz * q[2], ox = Math.abs(lx) - q[4], oz = Math.abs(lz) - q[5], o = Math.max(ox, oz); if (o > 0 && o < best) { best = o; c = ox > oz ? [q, 0, Math.sign(lx), q[4]] : [q, 1, Math.sign(lz), q[5]]; } }
    const nx = soft ? Math.max(1, Math.ceil((bx - ax) / 0.45)) : 1, nz = soft ? Math.max(1, Math.ceil((bz - az) / 0.45)) : 1, base = P.length / 3;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const lx = ax + (bx - ax) * i / nx, lz = az + (bz - az) * j / nz, X = x + lx * cs + lz * sn, Z = z - lx * sn + lz * cs;
      P.push(X, (soft ? MAPX.kind === 'paddy' ? PADDY_WY : mapMeshY(X, Z) : 0) + 0.0165 + up, Z); M.push(lx, lz); H.push(hw, hd, rd, e); S.push(sx, sz, k, 0.85);
      if (c) { const ux = X - c[0][0], uz = Z - c[0][1]; C.push(c[2] * (c[1] ? ux * c[0][3] + uz * c[0][2] : ux * c[0][2] - uz * c[0][3]) - c[3]); } else C.push(9);
      if (i && j) { const q = base + j * (nx + 1) + i, w = nx + 1; I.push(q - w - 1, q - 1, q - w, q - w, q - 1, q); }
    }
  }
  PROP_SH.n = L.length; if (PROP_SH.mesh) { scene.remove(PROP_SH.mesh); PROP_SH.mesh.geometry.dispose(); PROP_SH.mesh = null; } if (!L.length) return;
  const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['aM', M, 2], ['aH', H, 4], ['aS', S, 4], ['aC', C, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I);
  const o = new THREE.Mesh(g, propShMat()); o.renderOrder = -2; o.frustumCulled = false; o.raycast = () => {}; o.userData.noInk = o.userData.noPick = true; scene.add(o); o.updateMatrixWorld(true); PROP_SH.mesh = o; propShShow();
}
function propShShow(on = walk.on) { if (PROP_SH.mesh) PROP_SH.mesh.visible = on && !HALL_SH.dark && !renderer.shadowMap.enabled; }   // 關燈模式、俯視配置不畫；哪天打開即時陰影也不畫（不要兩份）
