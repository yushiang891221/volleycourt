// ---------------------------------------------------------------- 場館零件合併（2026-11-30 使用者：玩的時候 FPS 低）
// 場館不會動的零件很碎（牆、鋼架、描邊線、擺設加起來每格要分開畫上千次，影子還要再畫一次），顯示卡很閒、CPU 卻忙著一件一件下指令。
// 走進館內時把它們併起來：①描邊線：每一組（一面牆、一個擺設）併成一條 ②建築的實心零件：同一組、同材質併成一件 ③影子：全部併成一件只拿來投影子的形狀。
// 原本的零件留著（看不見），按 F 互動、擋視線的判斷照舊用它們；場館一改（disposeGroup）就拆開，下一格重新併。
// 擺設和隔間不會整件切換顯示，就跨件合併（每 12 公尺一區，同材質併成一件；沒拍到的區不畫）。
// 會動的不併：門、風扇、冰箱門、隔間屋頂（會切換顯示）、排球場的網子／白帶／地板、其他球場整個；攝影機平常併、看它的畫面時拆開（會把自己藏起來）；
//   拖球車、打別的球把重疊的球網收起來（stowSync）的時候整個先拆開，下一格照新的樣子再併。
const BATCH = { on: false, added: [], hidden: [], cast: [], frozen: [], proxy: [] };
scene.matrixAutoUpdate = buildingGroup.matrixAutoUpdate = zonesGroup.matrixAutoUpdate = itemsGroup.matrixAutoUpdate = false;   // 這幾組本身永遠在原點；自動更新會逼底下幾千個零件每格全部重算位置
function batchMoving() {   // 會動（或會單獨切換顯示）的東西：它和底下的都不併
  const s = new Set([...spinners, ...zoneRoofs]);
  for (const d of zoneDoors) s.add(d.pivot);
  for (const d of mainDoors) for (const q of d.panes) s.add(q.m);
  const camOpen = batchCamOpen();
  for (const it of state.items) {
    const g = itemObjs.get(it.id); if (!g) continue;
    /* 12-17 使用者錄影「人物都會卡」：練球室每格要下 253 次畫圖指令，牆上 4 台攝影機＋排球場柱子這些不會動的就佔一半 →
       攝影機只有正在看它的畫面時才不併（batchSync 會跟著拆開重併）；排球場只留會動的不併：網子、白帶（被打到會晃）、地板（關燈模式換顏色）、名牌 */
    if (it.type === 'camera') { if (camOpen) s.add(g); }
    else if (CAT[it.type]?.court === 'vb') g.traverse((o) => { const u = o.userData; if (u.netMesh || u.netTape || u.courtFloor || u.isTag) s.add(o); });
    else if (CAT[it.type]?.court) s.add(g);
  }
  for (const top of [zonesGroup, itemsGroup]) top.traverse((o) => { if (o.userData.fridgeOf || o.userData.camCone) s.add(o); });
  return s;
}
function batchCamOpen() { try { return !!camView.it; } catch (e) { return false; } }   // camView 在 06-interact.js
// 走過一組裡看得到、不會動的零件
function batchWalk(o, moving, fn) { if (!o.visible || moving.has(o)) return; fn(o); for (const c of [...o.children]) batchWalk(c, moving, fn); }
function batchBake(geo, m, keys, tri = true) {   // 把位置算進形狀裡；面保留共用頂點（併起來快、資料小），鏡像的要把三角形翻回來
  const g = new THREE.BufferGeometry();
  for (const k of keys) g.setAttribute(k, geo.attributes[k].clone());
  g.applyMatrix4(m);
  if (!tri) return geo.index ? (g.setIndex(geo.index.clone()), g.toNonIndexed()) : g;
  const n = geo.index ? geo.index.count : geo.attributes.position.count, ix = new Uint32Array(n), flip = m.determinant() < 0;
  for (let i = 0; i < n; i++) ix[i] = geo.index ? geo.index.getX(i) : i;
  if (flip) for (let i = 0; i + 2 < n; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  return g;
}
const batchPlain = (o) => o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !Array.isArray(o.material) && !o.geometry.morphAttributes.position && o.geometry.attributes.position && !o.geometry.attributes.position.isInterleavedBufferAttribute && o.geometry.drawRange.count === Infinity;
// 把收集好的描邊線、實心零件併起來，掛到 parent 底下（inv＝parent 的反矩陣）
function batchMerge(parent, lines, solids, inv) {
  const rel = new THREE.Matrix4();
  const add = (mesh) => { mesh.raycast = () => {}; mesh.userData.batch = true; mesh.matrixAutoUpdate = false; parent.add(mesh); mesh.updateMatrixWorld(true); BATCH.added.push(mesh); };
  for (const list of lines.values()) {
    if (list.length < 2) continue;
    const g = mergeGeometries(list.map((o) => batchBake(o.geometry, rel.multiplyMatrices(inv, o.matrixWorld), ['position'], false)), false); if (!g) continue;
    const ls = new THREE.LineSegments(g, list[0].material); ls.userData.ink = true; add(ls);
    for (const o of list) { o.visible = false; o.matrixWorldAutoUpdate = false; BATCH.hidden.push([o, null]); }
  }
  for (const list of solids.values()) {
    if (list.length < 2) continue;
    const keys = Object.keys(list[0].geometry.attributes), g = mergeGeometries(list.map((o) => batchBake(o.geometry, rel.multiplyMatrices(inv, o.matrixWorld), keys)), false); if (!g) continue;
    const mesh = new THREE.Mesh(g, list[0].material); mesh.receiveShadow = list[0].receiveShadow; add(mesh);
    for (const o of list) { o.userData.batched = true; BATCH.hidden.push([o, o.material]); o.material = BATCH_NONE; }
  }
}
function batchOn() {
  BATCH.on = true;
  scene.updateMatrixWorld(true); gymLightOn();   // 練球室的光（03-z-map-z-gym-light.js；樣板開關關著什麼都不做）
  const moving = batchMoving(), shadows = new Map(), inv = new THREE.Matrix4();
  const shared = new THREE.Group(); shared.matrixAutoUpdate = false; shared.userData.batch = true; scene.add(shared); BATCH.shared = shared;
  const sharedLines = new Map(), sharedSolids = new Map(), I = new THREE.Matrix4();
  const attrKey = (g) => Object.entries(g.attributes).map(([k, a]) => `${k}${a.itemSize}${a.array.constructor.name}${a.normalized ? 'n' : ''}`).sort().join();
  const put = (map, key, v) => { if (!map.has(key)) map.set(key, []); map.get(key).push(v); };
  for (const top of [buildingGroup, zonesGroup, itemsGroup].filter((t) => t.visible)) for (const unit of top.children) {   /* 整組藏起來的（比賽地圖藏掉的館）不併 */
    if (moving.has(unit) || !unit.visible) continue;
    const own = top === buildingGroup, lines = own ? new Map() : sharedLines, solids = own ? new Map() : sharedSolids;   // 建築一組一組併（牆、天花會整組切換顯示）；擺設和隔間全部一起併
    const cell = own ? '' : `${Math.floor(unit.position.x / 12)},${Math.floor(unit.position.z / 12)}|`;
    batchWalk(unit, moving, (o) => {
      if (o.userData.ink && o.isLineSegments) { put(lines, cell + o.material.uuid, o); return; }
      if (!batchPlain(o)) return;
      const mt = o.material, at = o.geometry.attributes;
      if (o.castShadow && !mt.alphaTest && !mt.alphaMap && !o.customDepthMaterial) put(shadows, mt.shadowSide ?? (mt.side === THREE.DoubleSide ? THREE.DoubleSide : mt.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide), o);
      if ((!own || unit.isGroup) && !mt.transparent && mt.visible && !o.renderOrder && at.normal && Object.values(at).every((a) => !a.isInterleavedBufferAttribute)) put(solids, `${cell}${mt.uuid}|${o.receiveShadow}|${attrKey(o.geometry)}`, o);
    });
    if (own) batchMerge(unit, lines, solids, inv.copy(unit.matrixWorld).invert());
    if (unit.isGroup && ![...moving].some((q) => { for (let p = q; p; p = p.parent) if (p === unit) return true; return false; })) { unit.matrixWorldAutoUpdate = false; BATCH.frozen.push(unit); }
  }
  batchMerge(shared, sharedLines, sharedSolids, I);
  for (const [side, list] of shadows) {   // 影子用的形狀：畫面上看不見（不寫顏色、不寫深度），只投影子
    const g = mergeGeometries(list.map((o) => batchBake(o.geometry, o.matrixWorld, ['position'])), false); if (!g) continue;
    const mt = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, side: THREE.FrontSide }); mt.shadowSide = side;   // transparent＋不寫深度：角落陰影（GTAO）也會跳過它
    const mesh = new THREE.Mesh(g, mt); mesh.castShadow = true; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; mesh.userData.noPick = true;
    g.computeBoundingSphere(); const all = g.index.count; g.setDrawRange(0, 0);   // 平常畫 0 個三角形，只有畫影子的那一刻打開
    mesh.onBeforeShadow = () => g.setDrawRange(0, all); mesh.onAfterShadow = () => g.setDrawRange(0, 0); scene.add(mesh); BATCH.proxy.push(mesh);
    for (const o of list) { o.castShadow = false; BATCH.cast.push(o); }
  }
  propShBuild();   // 固定擺設腳下的影子（07-z-prop-shadow.js）
}
// 併掉的零件換成這個材質：three.js 看到 material.visible＝false 就不畫，但零件本身還是「看得到」的，底下的東西和按 F 的判斷都不受影響
const BATCH_NONE = new THREE.MeshBasicMaterial({ visible: false });
function batchOff() {
  if (!BATCH.on) return;
  BATCH.on = false; if (draggedCart) propShBuild(); else if (!walk.on) propShShow(false);   // 拖球車：球車的影子先拿掉；俯視配置不畫影子（07-z-prop-shadow.js）
  for (const m of BATCH.added) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
  if (BATCH.shared) { scene.remove(BATCH.shared); BATCH.shared = null; }
  for (const m of BATCH.proxy) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
  for (const [o, mt] of BATCH.hidden) { if (mt) { o.material = mt; delete o.userData.batched; } else { o.visible = true; o.matrixWorldAutoUpdate = true; } }
  for (const o of BATCH.cast) o.castShadow = true;
  for (const u of BATCH.frozen) u.matrixWorldAutoUpdate = true;
  BATCH.added = []; BATCH.hidden = []; BATCH.cast = []; BATCH.frozen = []; BATCH.proxy = [];
}
// 每格：走在館內就併起來；俯視配置、球拍對戰（會把擋鏡頭的牆藏起來）照原本的畫
const BATCH_OFF = new URLSearchParams(location.search).has('nobatch');   // 比對用：網址加 &nobatch＝照原本一件一件畫
function batchSync() {
  const want = walk.on && !window.__rkOn && !BATCH_OFF && !draggedCart;
  if (BATCH.on && BATCH.cam !== batchCamOpen()) batchOff();   /* 打開／關掉攝影機畫面：攝影機要不要併改了，拆開重併 */
  if (want && !BATCH.on) { batchOn(); BATCH.cam = batchCamOpen(); } else if (!want && BATCH.on) batchOff();
}
