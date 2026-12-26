// ---------------------------------------------------------------- 球柱（2026-12-26 使用者「現在網子球柱標竿不夠寫實」）
// 照比賽用的球柱：2.55 公尺鋁柱、柱身有滑槽、頂端滑輪接鋼索、外側捲線器和手把、一格一格的掛鉤；外面包一件車縫的護墊
//   室內（體育館、練球室）：插進地板的套管＋鋼圈、方圓形藍色護墊、背面魔鬼氈、橘色固定帶
//   沙灘、雪地：直接埋進地裡、圓的厚護墊、用束緊帶拉網；雪地的護墊頂上和腳邊積一點雪
//   稻田：鐵管＋拉繩（03-z-map-paddy.js）
// 兩支一起算 2 件（護墊一件、金屬一件）；位置 z＝±NET_POST，跟以前一樣
const POST_TEX = {}; let POST_METAL = null;
function postPadTex(round) {   // 護墊的布面：一圈攤平（左右＝繞一圈、上下＝高度），最右邊一小條是純白（雪）
  if (POST_TEX[+round]) return POST_TEX[+round];
  const W = 512, H = 1024, U = 480, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#1D5FB4'; c.fillRect(0, 0, U, H); let s = 29; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(0,8,30,0.05)'; c.fillRect(r() * U, r() * H, 1 + r() * 2, 1 + r() * 2); }   // 皮面細紋
  const vs = round ? [0, 240] : [0, 120, 240, 360], hs = round ? [0.33, 0.67] : [0.36, 0.7];
  const dark = (x, y, w, h, v, a) => { const g = v ? c.createLinearGradient(x, 0, x + w, 0) : c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(2,14,44,0)'); g.addColorStop(0.5, `rgba(2,14,44,${a})`); g.addColorStop(1, 'rgba(2,14,44,0)'); c.fillStyle = g; c.fillRect(x, y, w, h); };
  for (const x of vs) for (const q of [x, x + U]) dark(q - 16, 0, 32, H, true, 0.42);   // 直的車縫凹下去
  for (const k of hs) dark(0, H * k - 15, U, 30, false, 0.42);
  dark(0, -34, U, 68, false, 0.5); dark(0, H - 60, U, 120, false, 0.6);
  for (let i = 0; i < 26; i++) { const x = vs[Math.floor(r() * vs.length)] + (r() < 0.5 ? 6 : -30 + 24), y = r() * H, l = 18 + r() * 46; c.strokeStyle = `rgba(3,18,52,${0.12 + r() * 0.16})`; c.lineWidth = 2 + r() * 2; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l * 0.5, y + (r() - 0.5) * 14, x + l, y + (r() - 0.5) * 22); c.stroke(); }   // 車縫旁邊的皺
  c.setLineDash([9, 6]); c.lineWidth = 2; c.strokeStyle = 'rgba(190,214,250,0.5)';
  for (const x of vs) for (const o of [-6, 6]) { c.beginPath(); c.moveTo((x + o + U) % U, 0); c.lineTo((x + o + U) % U, H); c.stroke(); }
  for (const k of hs) for (const o of [-6, 6]) { c.beginPath(); c.moveTo(0, H * k + o); c.lineTo(U, H * k + o); c.stroke(); } c.setLineDash([]);
  const back = round ? 120 : 300; c.fillStyle = 'rgba(4,20,58,0.55)'; c.fillRect(back - 2, 0, 5, H); c.fillStyle = 'rgba(10,34,84,0.5)'; c.fillRect(back - 34, 0, 30, H); c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(back + 3, 0, 3, H);   // 背面的魔鬼氈門襟
  if (!round) { const y = H * 0.225; c.fillStyle = '#D9772A'; c.fillRect(0, y - 14, U, 28); c.fillStyle = 'rgba(90,36,4,0.55)'; c.fillRect(0, y + 14, U, 4); c.fillStyle = 'rgba(255,220,180,0.35)'; c.fillRect(0, y - 14, U, 3); c.setLineDash([6, 5]); c.strokeStyle = 'rgba(255,232,205,0.6)'; c.lineWidth = 1.6; for (const o of [-9, 9]) { c.beginPath(); c.moveTo(0, y + o); c.lineTo(U, y + o); c.stroke(); } c.setLineDash([]); c.fillStyle = '#23262B'; c.fillRect(back + 16, y - 19, 34, 38); c.fillStyle = '#5C636C'; c.fillRect(back + 22, y - 12, 22, 24); }
  c.fillStyle = '#F4F8FC'; c.fillRect(U, 0, W - U, H);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return (POST_TEX[+round] = t);
}
// 一件護墊：斷面一圈 40 點、上下分段，車縫的地方往內縮、格子中間鼓起來
function postPad(round, y0, y1) {
  const N = round ? 32 : 40, hs = round ? [0.33, 0.67] : [0.36, 0.7], M = 26, P = [], U = [], I = [], cu = (x) => Math.sign(x) * Math.pow(Math.abs(x), round ? 1 : 0.42), seams = round ? 2 : 4;
  for (let j = 0; j <= M; j++) { const v = j / M, end = Math.min(v, 1 - v) * (y1 - y0), lip = 1 - 0.16 * Math.max(0, 1 - end / 0.045) ** 2, dh = Math.min(...hs.map((k) => Math.abs(1 - v - k))) * (y1 - y0);
    for (let i = 0; i <= N; i++) { const u = i / N, a = u * Math.PI * 2 + Math.PI / 4, dv = Math.abs(((u * seams + 0.5) % 1) - 0.5) / seams, puff = -0.011 * Math.exp(-((dv / 0.018) ** 2)) - 0.010 * Math.exp(-((dh / 0.03) ** 2));
      const rx = (round ? 0.17 : 0.152) * lip + puff, rz = (round ? 0.17 : 0.135) * lip + puff; P.push(cu(Math.cos(a)) * rx, y0 + (y1 - y0) * v, cu(Math.sin(a)) * rz); U.push(u * 480 / 512, v);
      if (i && j) { const k = j * (N + 1) + i, w = N + 1; I.push(k - w - 1, k, k - w, k - w - 1, k - 1, k); } } }
  const top = P.length / 3; P.push(0, y1 + 0.004, 0); U.push(0.1, 0.985); for (let i = 1; i <= N; i++) { const k = M * (N + 1) + i; I.push(k - 1, top, k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= M; j++) { const a = j * (N + 1), b = a + N, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; for (const q of [a, b]) n.setXYZ(q, x / l, y / l, z / l); }   // 接縫那兩排法線接起來
  return g;
}
function postMetal(P, s, nh, soft) {   // 一支球柱的金屬（s＝哪一側；往球場的方向是 −s）
  const at = (g, col, x, y, z) => P.push(mapCol(g.translate(x, y, NET_POST * s + z * s), col)), tube = (r, h, y, col, seg = 16) => at(new THREE.CylinderGeometry(r, r, h, seg), col, 0, y + h / 2, 0), bx = (w, h, d, x, y, z, col) => at(new THREE.BoxGeometry(w, h, d), col, x, y, z), rod = (r, w, x, y, z, col, seg = 12) => at(new THREE.CylinderGeometry(r, r, w, seg).rotateZ(Math.PI / 2), col, x, y, z);
  const ALU = '#AEB4BB', DK = '#3A3F46', ST = '#80878F', H = 2.55, low = soft ? 1.8 : 1.9;
  tube(0.05, H - (soft ? 0 : 0) + (soft ? 0.3 : 0), soft ? -0.3 : 0, ALU, 20);
  for (const [x, z] of [[0.0495, 0], [-0.0495, 0], [0, 0.0495]]) bx(x ? 0.003 : 0.014, H - low - 0.03, x ? 0.014 : 0.003, x, (H + low) / 2, z, '#2B2F35');   // 滑槽
  tube(0.054, 0.022, H, DK, 20); tube(0.055, 0.03, 2.04, ST, 20);
  const cy = nh - 0.009 - 0.032;   // 頂端滑輪：鋼索切過輪子上緣
  rod(0.032, 0.016, 0, cy, -0.075, ST, 18); rod(0.037, 0.004, 0.01, cy, -0.075, DK, 18); rod(0.037, 0.004, -0.01, cy, -0.075, DK, 18); rod(0.008, 0.046, 0, cy, -0.075, '#D5DADF', 8);
  for (const x of [0.017, -0.017]) bx(0.005, 0.05, 0.075, x, cy, -0.062, DK); tube(0.058, 0.05, cy - 0.025, DK, 20);
  tube(0.057, 0.035, nh - 1 - 0.006, DK, 20); bx(0.018, 0.03, 0.03, 0, nh - 0.99, -0.065, ST);   // 下面那條繩子的扣環
  for (const y of [-0.26, -0.5, -0.74]) bx(0.012, 0.022, 0.022, 0, nh + y + 0.012, -0.058, ST);   // 側邊綁繩的小鉤
  for (let i = 0; i < 6; i++) bx(0.022, 0.003, 0.002, 0, 2.1 + i * 0.05, 0.0512, i % 2 ? '#1B1D21' : '#F2F2F2');   // 高度刻度
  if (soft) return;
  bx(0.004, 0.5, 0.004, 0.02, 2.28, 0.056, '#6D747C');   // 鋼索從頂端沿外側下來到捲線器
  bx(0.085, 0.15, 0.075, 0, 1.0, 0.185, DK); bx(0.095, 0.02, 0.085, 0, 1.08, 0.185, ST); rod(0.036, 0.022, 0.054, 1.0, 0.185, ST, 18); rod(0.012, 0.05, 0.078, 1.0, 0.185, '#D5DADF', 10);
  bx(0.012, 0.17, 0.022, 0.1, 0.925, 0.185, ST); rod(0.015, 0.085, 0.145, 0.85, 0.185, '#1B1D21', 12);   // 手把
  at(new THREE.CylinderGeometry(0.115, 0.12, 0.008, 28), '#8E9399', 0, 0.004, 0); at(new THREE.CylinderGeometry(0.075, 0.08, 0.02, 24), ST, 0, 0.012, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; at(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8), '#4A4F56', Math.cos(a) * 0.098, 0.01, Math.sin(a) * 0.098); }   // 地板鋼圈、螺絲
}
function postSet(nh, kind) {   // kind：hall（室內）／beach／snow；座標跟球場一樣
  const soft = kind !== 'hall', pads = [], metal = [], g = new THREE.Group();
  for (const s of [1, -1]) {
    const q = postPad(soft, soft ? -0.06 : 0.025, soft ? 1.95 : 2.0); if (s < 0) q.rotateY(Math.PI); q.translate(0, 0, NET_POST * s + (soft ? 0 : 0.02 * s)); pads.push(q); postMetal(metal, s, nh, soft);
    if (kind === 'snow') for (const [r, h, y] of [[0.176, 0.06, 1.945], [0.36, 0.13, -0.03]]) { const w = new THREE.SphereGeometry(r, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), p = w.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 3 + s) + 0.05 * Math.sin(a * 5 + r * 9); p.setXYZ(i, p.getX(i) * k, p.getY(i) / r * h, p.getZ(i) * k); } w.computeVertexNormals(); w.translate(0, y, NET_POST * s); for (let i = 0; i < p.count; i++) w.attributes.uv.setXY(i, 0.97, 0.5); pads.push(w); }   // 積雪
  }
  if (!POST_METAL) POST_METAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.45 });
  const a = new THREE.Mesh(mergeGeometries(pads, false), new THREE.MeshStandardMaterial({ map: postPadTex(soft), roughness: 0.58, metalness: 0 })), b = new THREE.Mesh(mergeGeometries(metal, false), POST_METAL);
  a.castShadow = true; b.castShadow = !soft; a.receiveShadow = b.receiveShadow = true;
  for (const m of [a, b]) { m.userData.noInk = true; m.raycast = () => {}; g.add(m); } g.userData.posts = kind; return g;
}
