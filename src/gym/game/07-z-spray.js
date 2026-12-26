// ---- 噴漆（12-07 使用者：像瓦羅蘭局內噴漆）
//   T 輪盤選噴漆（12-07 起跟動作共用 4 格，Z 鍵和手機 🎨 拿掉）：在看著的地板（場內也可以）或牆上噴一張圖，大家都看得到
//   比賽中只有死球、得分後、局間能噴（跟炫技動作同一個判斷）；噴上去留 15 秒再慢慢淡掉，開始打了還在也沒關係
//   每人場上只留一張（再噴就換掉舊的）；自己 8 秒噴一次；一次只送一則小訊息（圖案代號＋位置＋方向）
const SPRAY = { list: new Map(), tex: new Map(), geo: null, last: 0, rx: new Map(), ray: new THREE.Raycaster(),
  LIFE: 15000, FADE: 1500, CD: 8000, RANGE: 9, MAX: 14, FLOOR: 1.1, WALL: 0.9 };
const _spV = new THREE.Vector3(), _spN = new THREE.Vector3(), _spQ = new THREE.Quaternion(), _spM = new THREE.Matrix4();
function sprayTex(id) {
  let t = SPRAY.tex.get(id);
  if (!t) { t = new THREE.CanvasTexture(drawSpray(id, 256)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; SPRAY.tex.set(id, t); }
  return t;
}
// 看著的地方：先找牆（直立的面），再算地板（y＝0）；取比較近的，太遠（9 m）不行
function sprayAim() {
  camera.updateMatrixWorld();
  const o = camera.getWorldPosition(new THREE.Vector3()), dir = typeof pfCam === 'function' && pfCam() ? pfDir(PF_C.spray) : camera.getWorldDirection(new THREE.Vector3());
  const me = new THREE.Vector3(walk.x, 1.2, walk.z), B = hallBounds();
  let best = null;
  SPRAY.ray.set(o, dir); SPRAY.ray.far = 40;
  // 12-23 體育館、沙灘、雪地把練球室整個藏起來：看不見的牆不能噴（以前噴漆會浮在半空中）
  if (buildingGroup.visible) for (const h of SPRAY.ray.intersectObject(buildingGroup, true)) {
    if (!h.face || !h.object.visible || h.object.userData.noInk) continue;
    _spN.copy(h.face.normal).transformDirection(h.object.matrixWorld);
    if (Math.abs(_spN.y) > 0.25) continue;   // 只要直立的牆（屋頂、樑不算）
    if (_spN.dot(dir) > 0) _spN.negate();
    if (h.point.y < 0.4 || h.point.y > 4.5) continue;
    best = { p: h.point.clone(), n: _spN.clone(), wall: true, d: h.distance }; break;
  }
  if (dir.y < -0.02) {
    let d = -o.y / dir.y; const p = o.clone().addScaledVector(dir, d);
    if (mapSoft()) for (let i = 0; i < 3; i++) { d = (mapMeshY(p.x, p.z) - o.y) / dir.y; p.copy(o).addScaledVector(dir, d); }   // 沙堆、雪堆：看著的那一點在坡面上
    if ((!best || d < best.d) && (buildingGroup.visible ? p.x > B.x0 + 0.3 && p.x < B.x1 - 0.3 && p.z > B.z0 + 0.3 && p.z < B.z1 - 0.3 : sprayWalkable(p))) best = { p, n: new THREE.Vector3(0, 1, 0), wall: false, d };
  }
  if (!best) return null;
  const flat = Math.hypot(best.p.x - me.x, best.p.z - me.z);
  if (flat > SPRAY.RANGE) return null;
  if (best.wall) best.p.y = clamp(best.p.y, SPRAY.WALL / 2 + 0.05, 4.4);
  return best;
}
// 比賽地圖沒有牆：人走得到的地方才能噴（不會噴到海裡、看板外）
function sprayWalkable(p) { const [x, z] = mapWalkClamp(p.x, p.z); return Math.hypot(x - p.x, z - p.z) < 0.05; }
// 放一張：地板的圖上方朝噴的人看出去的方向（自己看是正的），牆上的圖照牆擺正
function sprayPlace(owner, id, p, n, yaw) {
  sprayRemove(owner);
  if (SPRAY.list.size >= SPRAY.MAX) { let old = null; for (const s of SPRAY.list.values()) if (!old || s.t0 < old.t0) old = s; if (old) sprayRemove(old.owner); }
  if (!SPRAY.geo) SPRAY.geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ map: sprayTex(id), transparent: true, roughness: 0.92, metalness: 0, depthWrite: false, ...FLOOR_PO });   // 跟其他地上的圈圈一樣往前推（以前 -4，比別的少）
  mat.color.setScalar(0.72);   // 球館燈很亮：原色會被泛光吃掉變白，壓暗一點才像漆
  const m = new THREE.Mesh(SPRAY.geo, mat), floor = n.y > 0.9;
  m.renderOrder = -1; m.userData.noInk = true; m.raycast = () => {};   /* 12-07：比半透明的網子、玻璃先畫，網子才會蓋在噴漆上面（以前 3＝後畫，噴漆把網子蓋掉） */
  if (floor && mapSoft()) m.geometry = sprayDrape(p.x, p.z, yaw + Math.PI);
  else if (floor) {
    m.scale.setScalar(SPRAY.FLOOR);
    m.rotation.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ');   // 平放；上方朝噴的人前面
    m.position.set(p.x, 0.012, p.z);
  } else {
    m.scale.setScalar(SPRAY.WALL);
    _spN.copy(n); _spN.y = 0; _spN.normalize();
    m.quaternion.setFromUnitVectors(_spV.set(0, 0, 1), _spN);
    m.position.copy(p).addScaledVector(_spN, 0.02);
  }
  scene.add(m);
  SPRAY.list.set(owner, { owner, m, t0: performance.now() });
  sprayHiss(m.position);
}
// 沙灘、雪地：地面高高低低，圖切成小格、每個角照沙面（雪面）的高度貼上去（12-23 使用者「地板會把噴漆蓋住，遮全部或遮一半」：以前固定離地 1.2 公分，埋進沙堆）
function sprayDrape(x, z, yaw) {
  const N = 14, g = new THREE.PlaneGeometry(SPRAY.FLOOR, SPRAY.FLOOR, N, N), P = g.attributes.position, c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < P.count; i++) { const a = P.getX(i), b = -P.getY(i), wx = x + a * c + b * s, wz = z - a * s + b * c; P.setXYZ(i, wx, mapMeshY(wx, wz) + 0.012, wz); }
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// 「嘶—」噴漆聲：一小段雜訊過帶通濾波，越遠越小聲
function sprayHiss(at) {
  try {
    if (!SFX.on) return;
    if (!SFX.ctx) SFX.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const ac = SFX.ctx, bus = sfxBus(ac), t = ac.currentTime, vol = clamp(1.2 - at.distanceTo(camera.position) / 20, 0.08, 1);
    const src = ac.createBufferSource(); src.buffer = bus.noise;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 0.9;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * vol, t + 0.04); g.gain.setValueAtTime(0.22 * vol, t + 0.32); g.gain.linearRampToValueAtTime(0, t + 0.5);
    src.connect(bp).connect(g).connect(bus.master); src.start(t); src.stop(t + 0.55);
  } catch (_) { /* 不支援就安靜 */ }
}
function sprayRemove(owner) { const s = SPRAY.list.get(owner); if (!s) return; scene.remove(s.m); s.m.material.dispose(); if (s.m.geometry !== SPRAY.geo) s.m.geometry.dispose(); SPRAY.list.delete(owner); }
function sprayClear() { for (const k of [...SPRAY.list.keys()]) sprayRemove(k); }
function sprayAllowed() { return !(VM.on && emoKeyBlocked(vmMe())); }
function sprayDo(id = mySpray()) {
  if (!walk.on || walk.paused || RP.on || window.__rkOn) return;
  if (!id) { toast('還沒有噴漆：七天任務第 2、4、6 天的禮物', 1800); return; }
  if (!sprayAllowed()) { toast('比賽中只有死球、得分後、局間可以噴漆', 1600); return; }
  const now = performance.now(), wait = SPRAY.last + SPRAY.CD - now;
  if (wait > 0) { toast(`噴漆還要等 ${Math.ceil(wait / 1000)} 秒`, 1000); return; }
  const a = sprayAim(); if (!a) { toast('對準近一點的地板或牆再噴', 1300); return; }
  const yaw = Math.atan2(a.p.x - walk.x, a.p.z - walk.z);
  SPRAY.last = now;
  sprayPlace(vmMe(), id, a.p, a.n, yaw);
  if (NET.on && NET.tx) {
    const r2 = (v) => Math.round(v * 100) / 100;
    NET.tx.publish('spray', { k: id, p: [r2(a.p.x), r2(a.p.y), r2(a.p.z)], n: [r2(a.n.x), r2(a.n.y), r2(a.n.z)], y: r2(yaw) });
  }
}
function sprayOnNet(d, from) {
  if (!from || !d || !SPRAYS[d.k]) return;
  const ok = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
  if (!ok(d.p, 3) || !ok(d.n, 3) || !Number.isFinite(d.y)) return;
  if (Math.abs(d.p[0]) > 80 || Math.abs(d.p[2]) > 80 || d.p[1] < -1 || d.p[1] > 6) return;
  const now = performance.now(); if (now - (SPRAY.rx.get(from) || -1e9) < SPRAY.CD * 0.6) return;   // 別人洗版：太快的不理
  SPRAY.rx.set(from, now);
  const n = new THREE.Vector3(...d.n); if (n.lengthSq() < 0.5) return; n.normalize();
  sprayPlace(from, d.k, new THREE.Vector3(...d.p), n, d.y);
}
// 每格：15 秒後 1.5 秒淡掉
function sprayStep() {
  emoMenuOff();   // T 輪盤開著時：能不能用（放這裡，伺服器那份就不會帶到）
  if (!SPRAY.list.size) return;
  const now = performance.now();
  for (const s of [...SPRAY.list.values()]) {
    const age = now - s.t0;
    if (age > SPRAY.LIFE + SPRAY.FADE) { sprayRemove(s.owner); continue; }
    s.m.material.opacity = age > SPRAY.LIFE ? 1 - (age - SPRAY.LIFE) / SPRAY.FADE : 1;
  }
}
