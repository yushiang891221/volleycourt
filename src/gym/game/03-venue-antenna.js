// ---------------------------------------------------------------- 標竿（標誌桿）（2026-12-15 使用者給照片「標竿長這樣，重作，每張地圖都是用這個」）
// 1.8 m 長、網子上面露出 80 公分、紅白 10 公分一節；網頂一個紅色夾具夾住白帶（旁邊有勾），桿子上一個白色小環；最下面一節白管＋白色旋鈕和掛勾
// 兩支桿子、每張地圖共用同一份形狀，一支只畫 1 次。碰撞照舊在 engine/ball.js（只看邊線正上方）
let ANTENNA_GEO = null, ANTENNA_MAT = null;
function antennaGeo() {   // 原點＝網子上緣
  const P = [], RED = '#D01F26', DEEP = '#A3161D', WHITE = '#F6F6F3', IVORY = '#E9E8E1';
  const tube = (r1, r2, h, col, y, seg = 12) => P.push(mapCol(new THREE.CylinderGeometry(r1, r2, h, seg).translate(0, y + h / 2, 0), col));
  const hook = (r, t, y, z, col) => {   // 往旁邊伸出去再往下彎的勾
    P.push(mapCol(new THREE.CapsuleGeometry(t, r, 3, 8).rotateX(Math.PI / 2).translate(0, y, z + r / 2), col));
    P.push(mapCol(new THREE.TorusGeometry(r * 0.55, t, 6, 10, Math.PI / 2).rotateY(-Math.PI / 2).translate(0, y - r * 0.55, z + r), col));
    P.push(mapCol(new THREE.CapsuleGeometry(t, r * 0.5, 3, 8).translate(0, y - r * 0.85, z + r * 1.55), col));
  };
  for (let i = 0; i < 16; i++) tube(0.0085, 0.0085, 0.1, i % 2 ? WHITE : RED, 0.7 - i * 0.1);   // 最上面一節是紅的
  P.push(mapCol(new THREE.SphereGeometry(0.0085, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.8, 0), RED));
  tube(0.0125, 0.0125, 0.2, IVORY, -1.0);                                                       // 最下面一節白管
  tube(0.016, 0.016, 0.012, WHITE, 0.15);                                                       // 夾具上方的白色小環
  // 紅色夾具：上面細、中間一圈外框、下面一段粗的、底部收尖
  tube(0.0165, 0.0165, 0.034, RED, 0.016, 16); tube(0.0215, 0.0215, 0.016, RED, 0.004, 16); tube(0.023, 0.023, 0.006, DEEP, -0.002, 16); tube(0.0215, 0.0215, 0.082, RED, -0.084, 16); tube(0.0215, 0.012, 0.03, RED, -0.114, 16);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; P.push(mapCol(new THREE.BoxGeometry(0.003, 0.07, 0.003).translate(Math.cos(a) * 0.0215, -0.044, Math.sin(a) * 0.0215), DEEP)); }   // 夾具上的直紋
  hook(0.02, 0.0055, 0.04, 0.014, RED);
  tube(0.018, 0.018, 0.045, WHITE, -0.965, 14); tube(0.0195, 0.0195, 0.006, IVORY, -0.968, 14); tube(0.012, 0.0165, 0.022, WHITE, -0.99, 14);   // 下面的白色旋鈕
  hook(0.02, 0.0055, -0.985, 0.01, WHITE);
  return mergeGeometries(P, false);
}
function antenna(g, nh, z) {
  if (!ANTENNA_GEO) { ANTENNA_GEO = antennaGeo(); ANTENNA_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMapIntensity: 0.7 }); }
  const m = new THREE.Mesh(ANTENNA_GEO, ANTENNA_MAT); m.position.set(0, nh, z); if (z < 0) m.rotation.y = Math.PI;   // 勾子朝網子外側
  m.castShadow = true; m.userData.noInk = true; m.userData.antenna = true; m.raycast = () => {}; g.add(m); return m;
}
