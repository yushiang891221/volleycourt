// ---------------------------------------------------------------- 導覽互動：看著物件（畫面中間的準星）按 E，手機點下方的按鈕，或直接點物件；雙擊物件看資訊報表
const SIT_EYE = { sofa: 1.12, bench: 1.12, foldchair: 1.18, campchair: 1.05, referee: 2.55 };
function actionFor(t, it) {
  if (SIT_EYE[t]) return t === 'referee' ? '爬上裁判椅' : '坐下';
  if (t === 'bleacher') return '坐上觀眾席';
  if (t === 'ballcart' || t === 'ballbasket') return '拿一顆球';
  if (['fan', 'floorfan', 'wallfan', 'exhaust'].includes(t)) return '開／關電扇';
  if (['aircon', 'standac', 'packac'].includes(t)) return '開／關冷氣';
  if (t === 'vending') return '買飲料（隨機）';
  if (['water', 'watertall', 'purifier'].includes(t)) return '拿水壺裝水';
  if (t === 'fridge') return it && walk.open.has(it.id) ? '關冰箱' : '打開冰箱';
  if (t === 'scoreboard') return '加一分（點左半邊／右半邊）';
  if (t === 'flipscore') return '翻分數（點左邊／右邊）';
  if (['locker', 'cubby', 'lowcubby'].includes(t)) return '放／拿包包';
  if (t === 'shoerack') return '放鞋子';
  if (t === 'panel') return '開／關全館的燈';
  if (t === 'tv') return '開／關電視';
  if (t === 'camera') return '看智慧球場即時畫面（可拍照）';
  if (t === 'whiteboard') return '看戰術板';
  if (t === 'sinkrow' || t === 'steelsink') return '洗手';
  if (t === 'bins') return '丟垃圾（點哪一格丟哪一類）';
  if (t === 'toilet') return '沖水';
  if (t === 'showerstall') return '開熱水';
  return '查看';
}
// 拖車位置只屬於本次單人球館，不改動場館設計資料。
const practiceCarts = new Map();
let draggedCart = null;
function freeCartMode() {
  return window.VBTutorial?.view().phase === 'closed' && !VM.on && !NET.on && !window.__rkOn;
}
function togglePracticeCart() {
  if (draggedCart) { draggedCart = null; updateFocus(); return; }
  const item = walk.focus?.it;
  if (!freeCartMode() || item?.type !== 'ballcart' || walk.hold) return;
  let cart = practiceCarts.get(item.id);
  if (!cart) {
    let group = itemsGroup.children.find(g => g.userData.itemId === item.id);
    if (!group) zonesGroup.traverse(g => {
      const fix = g.userData.zoneFix;
      if (!group && fix && !g.parent?.userData.zoneFix && item.id === `zf:${fix.zid}:${fix.i}`) group = g;
    });
    if (!group) return;
    cart = { group, item: { ...item } }; practiceCarts.set(item.id, cart);
  }
  draggedCart = cart; updateFocus();
}
function movePracticeCart(dt) {
  if (!freeCartMode() || walk.hold || walk.sit || !draggedCart.group.parent) { draggedCart = null; return; }
  const { item, group } = draggedCart;
  const dx = walk.x - Math.sin(walk.yaw)*1.35 - item.x, dz = walk.z - Math.cos(walk.yaw)*1.35 - item.z;
  const distance = Math.hypot(dx,dz);
  if (distance > 5) { draggedCart = null; return; }
  const scale = Math.min(1, 6*dt/Math.max(distance,0.001));
  [item.x,item.z] = collide(item.x+dx*scale,item.z+dz*scale,item.id);
  group.position.x=item.x; group.position.z=item.z;
}
$('wk-cart').addEventListener('click', togglePracticeCart);
const centerRay = new THREE.Raycaster(); centerRay.far = 20;
// 射線打到的東西 → 可以互動的目標（一般元件、區域的自動擺設、門、地上的球）
function targetFromHits(hits, maxD) {
  for (const h of hits) {
    if (h.object.visible === false || h.object.userData.noPick) continue;
    if (h.object.userData.ball) { if (h.distance <= maxD + 0.5) return { kind: 'ball', b: h.object.userData.ball, label: '撿起球' }; continue; }
    if (h.object.userData.door) { if (h.distance > maxD) return null; const d = h.object.userData.door; return { kind: 'door', d, point: h.point, label: d.open ? '關門' : '開門' }; }
    const id = h.object.userData.itemId;
    if (id) {
      const it = state.items.find((x) => x.id === id); if (!it || CAT[it.type].court || mapHidden(it.type)) continue;
      if (it.type === 'camera' && (coarse() || document.body.classList.contains('touch-ui'))) continue;   // 12-16 使用者：手機拿掉智慧球場攝影機互動（走到附近不跳提示、點了不開小視窗）
      // 攝影機掛很高：遠一點也能對著它按
      if (h.distance > (it.type === 'camera' ? 20 : maxD)) return null;
      return { kind: 'item', it, point: h.point, label: actionFor(it.type, it) };
    }
    const zf = h.object.userData.zoneFix;
    if (zf) { if (h.distance > maxD) return null; const z = state.zones.find((q) => q.id === zf.zid), f = z && zoneFixtures(z)[zf.i]; if (f) { const it = { id: `zf:${zf.zid}:${zf.i}`, ...f }; return { kind: 'item', it, point: h.point, label: actionFor(f.type, it) }; } }
    // 實心的牆擋住後面的東西；玻璃、霧面玻璃看得穿
    const m = h.object.material; if (!(m && m.transparent)) break;   // 併掉的零件（BATCH_NONE）只有不透明的，照樣算實心
  }
  return null;
}
function pickTargets(ray, maxD) { return targetFromHits(ray.intersectObjects([itemsGroup, zonesGroup, ballsGroup, buildingGroup], true), maxD); }
// 第三人稱（大廳球館、按 P）：攝影機在身後幾公尺、沒有準星，從攝影機中心打射線常常打不到旁邊的東西
//   改從人物眼睛往面向的方向打一排射線（左右、往下幾條），靠近飲水機、沙發、裁判椅就會出現「按 F」提示（2026-11-25 使用者回報）
const TP_FOCUS_DIRS = [[0, -0.2], [0, -0.55], [0.35, -0.35], [-0.35, -0.35], [0, 0.3], [0.3, 0.25], [-0.3, 0.25], [0.7, -0.4], [-0.7, -0.4], [0, -0.9], [0.6, 0.2], [-0.6, 0.2]];   /* 往上幾條：裁判椅座位約 2 m 高、下面是空的框架 */
function tpFocus() {
  const o = new THREE.Vector3(walk.x, (walk.sit ? EYE * 0.6 : EYE) + Math.max(0, (walk.air && walk.air.y) || 0), walk.z), d = new THREE.Vector3();
  for (const [yo, pt] of TP_FOCUS_DIRS) {
    const yw = walk.yaw + yo; d.set(-Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt));
    centerRay.set(o, d); const f = pickTargets(centerRay, 2.2); if (f) return f;
  }
  return null;
}
// 12-29 練習發球的手機提示：短短一句、排在左上牌子下面（以前整條蓋在人身上，後半句伸到「舉球」鍵底下）。拋過兩次就不再出現，這支手機記著
const SRV_TIP = { n: null, was: false };
function srvTip() {
  if (SRV_TIP.n == null) try { SRV_TIP.n = Number(localStorage.getItem('vb.srvtip')) || 0; } catch (e) { SRV_TIP.n = 0; }
  const js = !!walk.jserve; if (js && !SRV_TIP.was && SRV_TIP.n < 2 && coarse()) { SRV_TIP.n++; try { localStorage.setItem('vb.srvtip', SRV_TIP.n); } catch (e) { /* 不能存：只記這一頁 */ } }
  SRV_TIP.was = js; return SRV_TIP.n < 2 && window.VBTutorial?.view().phase === 'drill' ? '按住扣球拋球　跳起來再按' : '';   // 新手教學的每一課自己有說明，不重複寫
}
function updateFocus() {
  const tip = srvTip();
  centerRay.setFromCamera(new THREE.Vector2(0, 0), camera);
  // 上場比賽時不找旁邊能按 F 的東西：第三人稱一次要往 12 個方向掃整座球館（約 4 毫秒、每 0.09 秒一次），打球時會一頓一頓（2026-11-30）；撿球在下面另外判斷
  walk.focus = walk.spike || (VM.on && VM.phase !== 'over' && vmTeamOf(vmMe()) >= 0) ? null : tpActive() ? tpFocus() : pickTargets(centerRay, 3.4);
  // 球很小，準星不一定對得準：走到球旁邊 1.5 m 內、大概面向它，也算看著它
  if (VM.on || typeof selfNoPick === 'function' && selfNoPick()) { if (walk.focus?.kind === 'ball') walk.focus = null; }   /* 12-23 使用者「手機會在比賽中看到球的時候跳出撿起球的按鈕」：比賽中本來就不能撿（pickBall 會擋），提示也不出現 */
  else if (!walk.spike && !walk.hold && (!walk.focus || walk.focus.kind !== 'item')) {
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw); let best = null;
    for (const b of balls) { const dx = b.m.position.x - walk.x, dz = b.m.position.z - walk.z, d = Math.hypot(dx, dz); if (d < 1.5 && (d < 0.4 || (dx * fx + dz * fz) / d > 0.35) && (!best || d < best.d)) best = { b, d }; }
    if (best) walk.focus = { kind: 'ball', b: best.b, label: '撿起球' };
  }
  const near = !walk.spike && nearNet();
  let t = '';
  if (walk.setAim || walk.setQ) t = '';   // 抬手舉球時不顯示「撿起球」等按鈕（會蓋住力道條）
  else if (!window.VBTutorial?.active && (skill.mode || walk.hold || walk.serve)) t = '';   /* 12-07 使用者：操作說明不顯示（新手教學才顯示）；撿球、坐下這種能按的照留 */
  else if (skill.mode) t = '按住 Q 上手或 E 背舉，按越久越大力，球到手上時放開';
  else if (walk.serve) t = '';
  else if (walk.hold) t = coarse() ? (vbAtServeLine() ? tip : '按「扣」把球打出去') : vbAtServeLine() ? '按住左鍵蓄力拋球：短＝飄球、長＝高拋跳發・自己助跑起跳、空中按住左鍵打' : '左鍵扣球・Q／E 自拋舉球・X 拋給隊友';   /* 手機換成按鈕說法 */
  else if (walk.sit) t = '站起來';
  else if (walk.focus && walk.focus.kind === 'ball') t = walk.focus.label;   /* 只寫「撿起球」 */
  else if (walk.focus) t = `${walk.focus.label}・${walk.focus.kind === 'ball' ? '排球' : walk.focus.kind === 'door' ? (walk.focus.d.main ? '主入口' : '門') : labelOf(walk.focus.it)}`;
  else if (!window.VBTutorial?.active || typeof selfNoPick === 'function' && selfNoPick()) t = '';   /* 12-07 使用者：「按住扣起跳蓄力…」這類說明不顯示 */
  else if (near && balls.some((b) => b.rest < 0.3 && b.m.position.y > 1 && Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z) < 3.4)) t = coarse() ? (spkTurn() ? '按住「扣」起跳蓄力、轉手機瞄準、放開扣球' : '按住「扣」起跳蓄力、滑按鈕瞄準、放開扣球') : '空白鍵起跳，在空中按住左鍵蓄力、放開扣球（金色格最強最準）';
  const btn = $('wk-act'); btn.hidden = !t; btn.classList.toggle('srv-tip', !!t && t === tip); if (t) $('wk-act-t').textContent = uiAtk(t);
  const cartButton = $('wk-cart');
  cartButton.hidden = !freeCartMode() || (!draggedCart && (walk.focus?.it?.type !== 'ballcart' || walk.hold));
  { const t = draggedCart ? '放下球車（G）' : '拖動球車（G）'; if (cartButton.textContent !== uiT(t)) cartButton.textContent = t; }   /* 12-17 一樣就不重寫 */
  $('wk-cross').classList.toggle('on', !!walk.focus);
}
function doInteract(tg) {
  if (walk.emote?.keyframes) return;
  if (walk.spike || walk.serve || reachState) return;
  tg = tg || walk.focus;
  if (!walk.hold && !tg) { const nb = incomingBall('set'); if (nb) return hitWorldBall(nb, 'set'); }
  if (walk.hold) return skillPress('set');
  if (walk.sit) return standUp();
  if (!tg) return;
  if (tg.kind === 'ball') return pickBall(tg.b);
  if (tg.kind === 'door') { const dp = tg.point || null; if (dp) return reach(dp, () => toggleDoor(tg.d)); return toggleDoor(tg.d); }
  useItem(tg.it, tg.point);
  updateFocus();
}
function toWorldOf(it, lx, lz) { const r = (it.rot * Math.PI) / 180; return [it.x + lx * Math.cos(r) + lz * Math.sin(r), it.z - lx * Math.sin(r) + lz * Math.cos(r)]; }
function toLocalOf(it, x, z) { const r = (it.rot * Math.PI) / 180, dx = x - it.x, dz = z - it.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; }
const DRINKS = [['運動飲料', '#2F6FB6'], ['礦泉水', '#9FD3F2'], ['綠茶', '#3E8E41'], ['奶茶', '#C9A06A'], ['檸檬汽水', '#E8D44D'], ['黑咖啡', '#3B2A20'], ['可樂', '#B8322B'], ['蘋果西打', '#D98E32']];
const REACH = new Set(['vending', 'water', 'watertall', 'purifier', 'fridge', 'locker', 'cubby', 'lowcubby', 'shoerack', 'sinkrow', 'steelsink', 'bins', 'ballcart', 'ballbasket', 'panel', 'scoreboard', 'flipscore', 'toilet', 'showerstall', 'standac', 'packac', 'floorfan']);
function useItem(it, point, noReach) {
  const t = it.type, { w, d } = sizeOf(it), on = !walk.off.has(it.id);
  // 先伸手過去（洗手兩隻手、丟垃圾拿著垃圾、放包包拿著包包），手到了才發生
  if (!noReach && REACH.has(t) && point && !walk.hold && !reachState) {
    let p = point.clone(), opt = {};
    if (t === 'vending') { const [x, z] = toWorldOf(it, 0, -d / 2 - 0.02); p.set(x, 0.35, z); }
    if (t === 'sinkrow' || t === 'steelsink') { const [x, z] = toWorldOf(it, clamp(toLocalOf(it, point.x, point.z)[0], -w / 2 + 0.2, w / 2 - 0.2), -0.02); p.set(x, 1.0, z); opt = { both: true, wash: true }; }
    if (t === 'bins') opt = { prop: trashProp(binSlot(it, point)) };
    if (['cubby', 'lowcubby'].includes(t)) opt = { prop: bagProp() };
    if (['water', 'watertall', 'purifier'].includes(t)) opt = { prop: bottleProp() };
    reach(p, () => useItem(it, point, true), opt);
    return;
  }
  const r = (it.rot * Math.PI) / 180;
  const side = point ? (toLocalOf(it, point.x, point.z)[0] < 0 ? 0 : 1) : 0;
  if (SIT_EYE[t] || t === 'bleacher') {
    let lz = t === 'sofa' ? 0.08 : 0, eye = SIT_EYE[t];
    if (t === 'bleacher') { const tiers = Math.max(1, Math.round(d / 0.8)); lz = d / 2 - d / tiers / 2 - 0.1; eye = 0.42 * tiers + 0.8; }
    // 坐在點到的那一格（沙發、長椅、看台沿著長邊）
    let lx = 0; if (point && w > 1.2) lx = clamp(toLocalOf(it, point.x, point.z)[0], -w / 2 + 0.35, w / 2 - 0.35);
    const [sx, sz] = toWorldOf(it, lx, lz);
    walk.sit = { x: sx, z: sz, eye, it }; walk.target = null; targetMark.visible = false;
    walk.yaw = r; walk.pitch = t === 'referee' ? -0.35 : -0.05;
    toast(t === 'referee' ? '爬上裁判椅了：從這裡看得到整面網。按 F 或開始走路就會下來' : '坐下了。按 F 或開始走路就會站起來');
    return;
  }
  if (t === 'ballcart' || t === 'ballbasket') { grabBall(); toast('拿到一顆球：按 Q／E 自拋舉球、V 接球、左鍵發球、在網子前起跳按左鍵攻擊'); return; }
  if (['fan', 'floorfan', 'wallfan', 'exhaust', 'aircon', 'standac', 'packac', 'tv'].includes(t)) {
    if (on) walk.off.add(it.id); else walk.off.delete(it.id);
    const ac = ['aircon', 'standac', 'packac'].includes(t);
    if (ac) { if (on) removeWind(it.id); else addWind(it); }
    toast(t === 'tv' ? (on ? '電視關掉了' : '電視打開了：正在轉播比賽（示意）') : ac ? (on ? '冷氣關掉了' : '冷氣開了：設定 26°C') : (on ? '電扇關掉了' : '電扇打開了'));
    return;
  }
  if (t === 'vending') { dropDrink(it); return; }
  if (['water', 'watertall', 'purifier'].includes(t)) { fillBottle(it); return; }
  if (t === 'fridge') { toggleFridge(it); return; }
  // 12-16 使用者「手動按記分板分數會相反」：side 是照記分板正面（+z）看的左右；翻分板的字面朝 -z、電子記分板背面那塊也朝 -z，
  //   從 -z 那邊看左右剛好相反 → 照「點的人站在哪一面」換回來（左半邊＝主隊、右半邊＝客隊，跟畫面上的字一致）
  if (t === 'scoreboard' || t === 'flipscore') { const back = toLocalOf(it, walk.x, walk.z)[1] < 0; addPoint(back ? 1 - side : side, t === 'flipscore'); return; }
  if (['locker', 'cubby', 'lowcubby'].includes(t)) { toggleBag(it, point); return; }
  if (t === 'shoerack') { toast('鞋子放好了：球場只能穿室內球鞋'); return; }
  if (t === 'panel') { setDark(!walk.dark); toast(walk.dark ? '全館的燈關掉了（再按一次打開）' : '燈全部打開了'); return; }
  if (t === 'camera') { openCamView(it); return; }
  if (t === 'whiteboard') { toast('戰術板上畫著 5-1 輪轉的站位（示意）'); return; }
  if (t === 'sinkrow' || t === 'steelsink') { washHands(it, point); return; }
  if (t === 'bins') { throwTrash(it, point); return; }
  if (t === 'toilet') { toast('嘩啦——沖好了'); return; }
  if (t === 'showerstall') { toast('熱水來了（示意）：洗完記得把地板刮乾'); return; }
  showItemCard(it);
}
// 「查看」：左下角卡片顯示名稱與尺寸
function showItemCard(it) {
  const def = CAT[it.type], { w, d } = sizeOf(it), card = $('zcard');
  $('zc-k').textContent = `ITEM · ${def.group || ''}`; $('zc-n').textContent = it.locked ? '已鎖定' : '';
  $('zc-t').textContent = labelOf(it);
  $('zc-d').textContent = '球館設備';
  const dl = [['尺寸', `${fmt1(w)}×${fmt1(d)}${def.h ? '×' + fmt1(def.h) : ''} m`], ['角度', `${f2(it.rot)}°`]];
  $('zc-dl').innerHTML = dl.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('');
  card.classList.remove('out'); walk.zoneKey = 'item:' + it.id;
}
function standUp() {
  const s = walk.sit; if (!s) return; walk.sit = null;
  const r = (s.it.rot * Math.PI) / 180, fx = -Math.sin(r), fz = -Math.cos(r), k = s.it.type === 'bleacher' ? Math.max(1.2, sizeOf(s.it).d) : 0.75;
  [walk.x, walk.z] = collide(s.x + fx * k, s.z + fz * k);
  walk.pitch = -0.04;
}
function setDark(dark) {
  walk.dark = dark;
  renderer.toneMappingExposure = dark ? 0.3 : 1.05;
  ledMat.emissiveIntensity = dark ? 0.04 : 2.2;
}
// ---- 小動畫：每幀推進，做完就移除
const tweens = [];
function tween(dur, step, done) { tweens.push({ t: 0, dur, step, done }); }
function updateTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt; const p = Math.min(1, tw.t / tw.dur);
    tw.step(p);
    if (p >= 1) { tweens.splice(i, 1); tw.done && tw.done(); }
  }
}
const ease = (p) => p * p * (3 - 2 * p);
// ---- 門：區域的門（鉸鍊門）、主入口（玻璃滑門）；關著的門擋路
function toggleDoor(d) {
  d.open = !d.open;
  toast(d.main ? (d.open ? '主入口的自動門打開了' : '主入口的門關上了') : (d.open ? '門開了' : '門關上了'));
}
function updateDoors(dt) {
  for (const d of [...zoneDoors, ...mainDoors]) {
    const target = d.open ? 1 : 0; if (d.t === target) continue;
    d.t = clamp(d.t + Math.sign(target - d.t) * dt * 1.8, 0, 1);
    const p = ease(d.t);
    if (d.main) for (const pn of d.panes) pn.m.position.set(pn.x + d.ux * pn.s * p * d.slide, pn.y, pn.z + d.uz * pn.s * p * d.slide);
    else d.pivot.rotation.y = d.base + d.s * (Math.PI / 2) * 0.95 * p;
  }
}
function blockers() {
  const out = colliders.slice();
  for (const d of zoneDoors) if (d.t < 0.6) out.push(d.seg);
  for (const d of mainDoors) if (d.t < 0.6) out.push(d.seg);
  return out;
}
// ---- 販賣機：隨機掉一瓶飲料到取物口
const cans = [];
function dropDrink(it) {
  const [name, col] = DRINKS[Math.floor(fxRandom() * DRINKS.length)];
  const { d } = sizeOf(it), [x, z] = toWorldOf(it, (fxRandom() - 0.5) * 0.3, -d / 2 - 0.1);
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.12, 16), mat(col)); body.position.y = 0.06; g.add(body);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, 0.02, 16), mat('#C9CDD0', { metalness: 0.8, roughness: 0.3 })); top.position.y = 0.13; g.add(top);
  g.position.set(x, 0.55, z); g.rotation.z = Math.PI / 2; g.rotation.y = fxRandom() * 3; ballsGroup.add(g);
  cans.push(g); while (cans.length > 12) ballsGroup.remove(cans.shift());
  tween(0.45, (p) => { g.position.y = 0.55 - 0.52 * p * p; }, () => { g.position.y = 0.03; });
  walk.drinks++;
  toast(`叮咚！掉出一瓶「${name}」。這趟已經買了 ${walk.drinks} 瓶`);
}
// ---- 飲水機：拿出水壺放到出水口，水慢慢裝滿
function fillBottle(it) {
  if (walk.filling) return;
  const { d } = sizeOf(it), tall = it.type === 'watertall', [x, z] = toWorldOf(it, tall ? -0.12 : 0, -d / 2 + (tall ? 0.02 : -0.06));
  const g = new THREE.Group(); g.position.set(x, tall ? 0.87 : 0.72, z);
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 20), new THREE.MeshStandardMaterial({ color: '#BFE3F2', transparent: true, opacity: 0.35, roughness: 0.1 })); shell.position.y = 0.11; g.add(shell);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 16), mat('#22304A')); cap.position.y = 0.24; g.add(cap);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 20), new THREE.MeshStandardMaterial({ color: '#4FA3D9', transparent: true, opacity: 0.75, roughness: 0.05 }));
  water.position.y = 0.006; water.scale.y = 0.01; g.add(water);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), new THREE.MeshStandardMaterial({ color: '#7FC4EA', transparent: true, opacity: 0.6 })); stream.position.y = 0.34; g.add(stream);
  ballsGroup.add(g); walk.filling = true;
  toast('拿出水壺放到出水口，裝水中…');
  tween(2.2, (p) => { water.scale.y = Math.max(0.01, p); water.position.y = 0.006 + 0.1 * p; stream.visible = p < 0.98; }, () => {
    toast('裝滿一壺水了（600 ml），記得多補水'); walk.filling = false;
    tween(0.9, () => {}, () => ballsGroup.remove(g));
  });
}
// ---- 冰箱：門打開，裡面是空的
function toggleFridge(it) {
  const g = itemObjs.get(it.id) || null;
  let pivot = null; (g || zonesGroup).traverse((o) => { if (o.userData.fridgeOf === it.id) pivot = o; });
  const open = !walk.open.has(it.id);
  if (open) walk.open.add(it.id); else walk.open.delete(it.id);
  if (pivot) { const a0 = pivot.rotation.y, a1 = open ? 1.95 : 0; tween(0.6, (p) => { pivot.rotation.y = a0 + (a1 - a0) * ease(p); }); }
  toast(open ? '打開冰箱……裡面什麼都沒有' : '冰箱關上了');
}
// ---- 置物櫃、木格櫃：放包包（點哪一欄就放那一欄，再按一次拿回來）
function toggleBag(it, point) {
  const { w, d } = sizeOf(it), def = CAT[it.type];
  if (it.type === 'locker') {
    const n = 1 + Math.floor(clamp(point ? toLocalOf(it, point.x, point.z)[0] + w / 2 : 0, 0, w - 0.01) / 0.45);
    const k = `${it.id}:${n}`;
    if (walk.bags.has(k)) { walk.bags.delete(k); toast(`從 ${n} 號櫃拿回包包了`); } else { walk.bags.set(k, null); toast(`包包放進 ${n} 號櫃，門鎖上了`); }
    return;
  }
  const cols = Math.max(1, Math.round(w / 0.4)), cw = w / cols;
  const col = clamp(Math.floor(((point ? toLocalOf(it, point.x, point.z)[0] : 0) + w / 2) / cw), 0, cols - 1);
  const k = `${it.id}:${col}`;
  if (walk.bags.has(k)) { const m = walk.bags.get(k); if (m) ballsGroup.remove(m); walk.bags.delete(k); toast(`拿回第 ${col + 1} 格的包包`); return; }
  const low = it.type === 'lowcubby', y0 = low ? 0.08 : 0.03, cols2 = ['#B8322B', '#22304A', '#3E8E41', '#E07B39', '#6B4FA0', '#1F2124'];
  const bag = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.3, cw - 0.06), 0.17, Math.min(0.26, d - 0.06)), mat(cols2[Math.floor(fxRandom() * cols2.length)], { roughness: 0.8 })); body.position.y = 0.085; bag.add(body);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 16, Math.PI), mat('#1F2124')); strap.position.y = 0.17; bag.add(strap);
  const [x, z] = toWorldOf(it, -w / 2 + cw * (col + 0.5), -0.02);
  bag.position.set(x, y0, z); bag.rotation.y = (it.rot * Math.PI) / 180; ballsGroup.add(bag);
  walk.bags.set(k, bag);
  toast(`包包放進第 ${col + 1} 格了（再按一次拿回來）`);
}
// ---- 計分：電子計分板加分、翻分板翻頁；一局 25 分、要贏 2 分
const scoreCv = document.createElement('canvas'); scoreCv.width = 1024; scoreCv.height = 512;
const scoreTex = new THREE.CanvasTexture(scoreCv); scoreTex.colorSpace = THREE.SRGBColorSpace;
function drawScore() {
  let live = null; try { live = VM.on && VM.sc; } catch (e) { /* 頁面剛載入時 VM 還沒宣告 */ }
  const [a, b] = live ? [VM.sc[1], VM.sc[0]] : walk.score, sets = live ? [(VM.sets || [0, 0])[1], (VM.sets || [0, 0])[0]] : walk.sets;   // 比賽中：記分板左右跟球場方向對齊
  const key = `${a}:${b}:${sets[0]}:${sets[1]}`; if (drawScore.k === key) return; drawScore.k = key;
  const c = scoreCv.getContext('2d');
  /* 12-24 使用者給了黑底黃字的翻牌記分板照片：「數字的地方用這種黑黃」→ 大翻牌黃字＝分數、中間小翻牌白字＝局數，上面掛環 */
  c.fillStyle = '#3A3F47'; c.fillRect(0, 0, 1024, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#B8322B'; c.fillRect(0, 0, 508, 66); c.fillStyle = '#2F5FA8'; c.fillRect(516, 0, 508, 66);
  c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.fillText(uiT('主隊'), 200, 35); c.fillText(uiT('客隊'), 824, 35);
  const card = (x, y, w, h, t, col, px, rings) => {
    c.fillStyle = '#0B0C0E'; c.fillRect(x + 6, y + 8, w, h); c.fillStyle = '#5B616B'; c.fillRect(x + 3, y + 4, w, h);   // 底下疊著的牌
    c.fillStyle = '#16181C'; c.fillRect(x, y, w, h);
    c.fillStyle = col; c.font = `400 ${px}px Anton, Impact, "Arial Narrow", sans-serif`; c.fillText(t, x + w / 2, y + h / 2 + px * 0.05, w - 24);
    for (const k of rings) { c.fillStyle = '#0B0C0E'; c.fillRect(x + w * k - 13, y - 22, 26, 42); c.fillStyle = '#7C838E'; c.fillRect(x + w * k - 8, y - 18, 5, 32); }   // 掛環
  };
  card(24, 100, 352, 388, String(a), '#FFD21F', 330, [0.2, 0.5, 0.8]); card(648, 100, 352, 388, String(b), '#FFD21F', 330, [0.2, 0.5, 0.8]);
  card(396, 100, 108, 176, String(sets[0]), '#FFFFFF', 140, [0.5]); card(520, 100, 108, 176, String(sets[1]), '#FFFFFF', 140, [0.5]);
  scoreTex.needsUpdate = true;
}
function addPoint(side, flip) {
  walk.score[side]++;
  const [a, b] = walk.score;
  if ((a >= 25 || b >= 25) && Math.abs(a - b) >= 2) { walk.sets[a > b ? 0 : 1]++; toast(`這局 ${a}:${b} 結束！局數 主隊 ${walk.sets[0]} : ${walk.sets[1]} 客隊`); walk.score = [0, 0]; }
  else toast(`${flip ? '翻了一頁：' : ''}${side ? '客隊' : '主隊'}得分　主隊 ${a} : ${b} 客隊`);
  drawScore();
}
drawScore(); (globalThis.__fontCss || Promise.resolve()).then(() => document.fonts?.load?.('400 100px Anton', '0')).then(() => { drawScore.k = ''; drawScore(); }).catch(() => {});   // 數字用的字型載好再畫一次
function closeModals() { $('pmodal').hidden = true; walk.paused = walkPauseWant(); updateLockHint(); }
// ---- 智慧球場攝影機：從那支攝影機的位置拍你（畫面裡放一個你的人形）
const avatar = (() => {
  const g = new THREE.Group(), skin = mat('#D9A57E'), jersey = mat('#F2B705', { roughness: 0.7 }), dark = mat('#22304A', { roughness: 0.7 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.065, 0.055, 0.82, 12), skin, s * 0.1, 0.43, 0); add(new THREE.BoxGeometry(0.11, 0.08, 0.26), mat('#F4F4F2'), s * 0.1, 0.04, -0.04); }
  add(new THREE.CylinderGeometry(0.17, 0.15, 0.24, 16), dark, 0, 0.92, 0);
  add(new THREE.CylinderGeometry(0.18, 0.16, 0.52, 16), jersey, 0, 1.3, 0);
  for (const s of [-1, 1]) { const arm = add(new THREE.CylinderGeometry(0.045, 0.04, 0.62, 10), skin, s * 0.24, 1.28, 0); arm.rotation.z = s * 0.22; }
  add(new THREE.SphereGeometry(0.12, 18, 14), skin, 0, 1.72, 0);
  add(new THREE.SphereGeometry(0.125, 18, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1F2124'), 0, 1.75, 0);
  g.visible = false; scene.add(g); return g;
})();
// 智慧球場攝影機：右上角的即時小視窗（廣角、拍整面球場，畫面裡有你），邊走邊看；可以拍下這一張
const camView = { it: null, cam: null, last: 0, big: false };
function openCamView(camIt) {
  const H = state.building.H, cy = Math.min(H - 1.2, 5.5);
  // 對準離這支攝影機最近的排球場中心（沒有球場就對館中心）
  const courts = state.items.filter((c) => CAT[c.type].court);
  const aim = courts.sort((a, b) => Math.hypot(a.x - camIt.x, a.z - camIt.z) - Math.hypot(b.x - camIt.x, b.z - camIt.z))[0] || { x: 0, z: 0 };
  const dx = aim.x - camIt.x, dz = aim.z - camIt.z, dl = Math.hypot(dx, dz) || 1;
  const pc = new THREE.PerspectiveCamera(78, 16 / 9, 0.1, 300);   // 廣角：水平約 110°
  pc.position.set(camIt.x + (dx / dl) * 0.4, cy - 0.1, camIt.z + (dz / dl) * 0.4); pc.lookAt(aim.x, 0.6, aim.z);
  camView.it = camIt; camView.cam = pc; camView.last = 0;
  $('camview').hidden = false; $('cv-name').textContent = labelOf(camIt);
}
function closeCamView() { camView.it = null; $('camview').hidden = true; }
function renderCamView(now) {
  if (!camView.it || now - camView.last < 160 || renderer.getContext().isContextLost()) return;
  camView.last = now;
  const camG = itemObjs.get(camView.it.id), vis = camG ? camG.visible : true; if (camG) camG.visible = false;
  avatar.position.set(walk.x, walk.sit ? walk.sit.eye - 1.6 : 0, walk.z); avatar.rotation.y = walk.yaw + Math.PI; avatar.visible = true;
  const hv = hands.visible; hands.visible = false;
  const src = renderer.domElement; camView.cam.aspect = src.width / src.height; camView.cam.updateProjectionMatrix();
  realSync(); { const h0 = phoneLightOn(); try { renderer.render(scene, camView.cam); } finally { phoneLightOff(h0); } }
  // 從整張畫面裁出 16:9 放進小視窗
  const cv = $('cv-canvas'), ctx = cv.getContext('2d'), sw = Math.min(src.width, (src.height * 16) / 9), sh = (sw * 9) / 16;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(0, 0, 112, 22); ctx.fillStyle = '#ff4d4f'; ctx.beginPath(); ctx.arc(11, 11, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText('LIVE ' + new Date().toLocaleTimeString('zh-TW', { hour12: false }), 20, 15);
  avatar.visible = false; hands.visible = hv; if (camG) camG.visible = vis;
}
function snapCamView() {
  const a = document.createElement('a'); a.href = $('cv-canvas').toDataURL('image/jpeg', 0.92); a.download = '智慧球場.jpg'; document.body.appendChild(a); a.click(); a.remove();
  toast('喀嚓！照片存下來了');
}
// ---- 排球：第一人稱雙手。Q 正舉／上手接球、E 背舉、V 接球（時機對才接得住）、網前 R 攻擊；點一下丟出去
const ballsGroup = new THREE.Group(); scene.add(ballsGroup);
const balls = [];
const BALL_R = 0.105;
// 排球外觀（貼圖、材質）在 js/ball-look.js，跟大廳共用；貼圖由 art/ball_texture.py 產生
const BALL_TEX = loadBallTextures(undefined, (t) => { sendTextures([t]); });   // 12-15 開局卡頓：每張好了就分格送進顯示卡（一格一張），不要等開賽第一次畫球才三張一起送
const ballMat = makeBallMaterial(BALL_TEX), ballHot = makeBallMaterial(BALL_TEX, true);
const BALL_VIS = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW ? (typeof pfGate === 'function' && pfGate(location.hostname, location.search, true, null) != null ? 1.4 : 1.54) : 1.125;   /* 12-28 使用者「球看不清楚」：有新手感的手機 1.125 → 1.4（只有畫面，判定不變） */   /* 12-26 使用者「手機板球條小(如果放大的效果很OK就不用刻意把球條大了)」：有新手感（鏡頭會推近）的手機，球跟電腦一樣大 */   /* 12-18 使用者「球的大小在手機上放大 1.1 倍」1.4 → 1.54（只畫面，判定不變） */   // 2026-12-06 使用者：手機上球太小顆 → 手機畫 1.4 倍（判定不變）；12-14 使用者：遠近統一再大 1.3 倍（1.4 → 1.82）； 畫面上的球比實際碰撞大 1.125 倍，比較好看清楚（物理、判定仍用 BALL_R）；2026-11-18 使用者要求從 1.5 縮成 0.75 倍
// 畫面上的球變大，球心卻還在 BALL_R 高度 → 會陷進地板。畫的時候把貼近地面的球往上抬（離地 0.6 m 以上就不抬），物理位置不動。
// 12-12 使用者：手機上球還是看不清楚 → 手機越遠的球畫越大（離鏡頭 2.5 m 內照舊，手碰球才對得準；9 m 以上 1.7 倍）。只改畫面，物理、判定、影子都不變
const BALL_FAR = 1;   // 12-13 使用者：手機遠處的球先不要放大 → 關掉（要開回來改成 typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW ? 1.7 : 1）
function ballFarK(d) { return 1 + (BALL_FAR - 1) * clamp((d - 2.5) / 6.5, 0, 1); }
function ballLift(y, k = 1) { return (BALL_VIS * k - 1) * (BALL_R * clamp(1 - (y - BALL_R) / 0.6, 0, 1) - Math.max(0, BALL_R - y) /* 沙灘：畫得比較大的球也照比例埋進沙裡 */); }
// 球在 (x, y, z) 時畫的比實際高多少：貼地抬高＋沙面高低＋水田浮在水面上。球、光圈、軌跡（比賽、重播）都用這一條，才會在同一個地方（使用者 12-29「稻田球落地之後的球光圈沒有跟著球」）
function ballDrawUp(x, y, z, k = 1, m = null) {
  return ballLift(y, k) + (y < BALL_R - 0.008 && m ? m.userData.sandY || 0 : 0) /* 沙灘：釘在沙裡的球照那裡的沙面高低畫（沙地有幾公分起伏，不然高的地方整顆被埋掉） */ + (BALL_OPEN.wet ? paddyBallUp(x, y, z) : 0);
}
// 落地壓扁（userData.wsq＝[橫向倍數, 高度倍數]）：在世界座標上下壓（球自己在轉也一樣是貼著地板扁下去），底部仍貼地
const BALL_SAVE = new Float32Array(16);
// 手碰球（avTouch）：畫的時候把球往手那邊挪一點，球面剛好貼在手上（userData.pull＝{x,y,z,t}；只在當格有效，物理位置不動）
const LIVE_BALLS = new Set(), LIVE_AVS = new Set();   // 畫面上的球、有在動的人物（avTouch／touchPass 用）
function ballPullOn(m) { LIVE_BALLS.add(m); const p = m.userData.pull, e = m.matrixWorld.elements; if (p && p.t > (touchPass.prev || 0)) {   /* 只用這一格算出來的（上一次畫之後才設的） */ e[12] += p.x; e[13] += p.y; e[14] += p.z; m.userData.pd = p; } }
function ballPullOff(m) { const p = m.userData.pd; if (p) { const e = m.matrixWorld.elements; e[12] -= p.x; e[13] -= p.y; e[14] -= p.z; m.userData.pd = null; } }
function ballLiftBefore(_r, _s, cam) {
  ballPullOn(this);
  const e = this.matrixWorld.elements, c = BALL_FAR > 1 && cam ? cam.matrixWorld.elements : null, k = c ? ballFarK(Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14])) : 1;
  const d = ballDrawUp(e[12], e[13], e[14], k, this), q = this.userData.wsq, st = this.userData.vst; this.userData.lifted = d; this.userData.drawK = k;
  (this.userData.drawAt || (this.userData.drawAt = new THREE.Vector3())).set(e[12], e[13] + d - (q ? BALL_R * BALL_VIS * k * (1 - q[1]) : 0) /* 落地壓扁：底不動、中心往下，光圈以前沒跟著（沙、雪、水差 2.2 公分，室內最多約 6 公分） */, e[14]); this.userData.drawF = frameNo;   // 這一格球實際畫在哪（連線平滑、拉到手上、貼地抬高都算進去）：光圈跟著它
  if (st && !q) { const s = st[3], w = k / Math.sqrt(s), h = k * s - w; BALL_SAVE.set(e); this.userData.saved = true; for (const i of [0, 4, 8]) { const o = e[i] * st[0] + e[i + 1] * st[1] + e[i + 2] * st[2]; for (let j = 0; j < 3; j++) e[i + j] = e[i + j] * w + st[j] * o * h; } e[13] += d; return; }   /* 12-14 動作特效新版：被打的球沿著飛的方向壓扁、拉長（07-z-move-fx2.js） */
  if (q || k > 1) { const w = (q ? q[0] : 1) * k, h = (q ? q[1] : 1) * k; BALL_SAVE.set(e); this.userData.saved = true; for (const i of [0, 4, 8]) e[i] *= w; for (const i of [1, 5, 9]) e[i] *= h; for (const i of [2, 6, 10]) e[i] *= w; e[13] += d - BALL_R * BALL_VIS * (k - h); return; }
  e[13] += d;
}
function ballLiftAfter() { if (this.userData.saved) { const e = this.matrixWorld.elements; for (let i = 0; i < 16; i++) e[i] = BALL_SAVE[i];   /* three.js 的 elements 是一般陣列，沒有 .set */ this.userData.saved = false; this.userData.lifted = 0; ballPullOff(this); return; } const d = this.userData.lifted; if (d) { this.matrixWorld.elements[13] -= d; this.userData.lifted = 0; } ballPullOff(this); }
// 畫面上的轉速（每秒幾弧度，0＝不轉）。轉太快反而看起來像不轉：排球的色塊每格剛好轉到差不多的位置（2026-11-18 使用者回報扣球、跳發不會轉）
//   扣球、跳發（強上旋）：照球速，越大力轉越快，每秒 10～26 弧度；其他照擊球時的旋轉，最多 26；飄球、落地不轉
const BALL_SPIN_STEP = 0.45;   // 每一格畫面最多轉幾弧度（超過就會出現「看起來不轉」的錯覺）
function ballSpinRate(b) {
  if (!b.spinW || b.float || b.m.position.y <= BALL_R + 0.03) return 0;
  const w = b.spinW.length(); if (w < 0.01) return 0;
  return w >= 28 ? clamp(b.v.length() * 0.9, 10, 26) : Math.min(w, 26);
}
const BALL_GEO = new THREE.SphereGeometry(BALL_R * BALL_VIS, 56, 36);   // 所有球共用一份（輪廓夠圓）
const BALL_GEO_DECOR = new THREE.SphereGeometry(BALL_R * BALL_VIS, 24, 16);   // 球車、球架上的裝飾球（正式球館有將近 200 顆，用比賽球那麼細的模型光是球就超過 150 萬個三角形）
function newBallMesh(decor) { const m = new THREE.Mesh(decor ? BALL_GEO_DECOR : BALL_GEO, ballMat); m.castShadow = true; m.rotation.set(fxRandom() * 6, fxRandom() * 6, fxRandom() * 6); if (!decor) { m.onBeforeRender = ballLiftBefore; m.onAfterRender = ballLiftAfter; } return m; }   /* decor＝球車、球架上的擺設球：維持原尺寸、不抬 */
// 雙手（跟著鏡頭）：前臂＋手掌＋五根手指，每幀用「手肘、手腕、手指方向、掌心方向」擺出姿勢
if (!camera.parent) scene.add(camera);
const hands = new THREE.Group(); hands.visible = false; camera.add(hands);
// 12-25 省計算：手藏著的時候（第三人稱大多數時間）不用跟著鏡頭重算——一張畫面鏡頭會更新六七次、每次 149 個零件。
//   只省「鏡頭帶著算」的那次；直接叫 hands.updateMatrixWorld()、hands.localToWorld() 照樣算，變成看得到之後鏡頭更新也照樣算
let camCarry = false;
{ const up = camera.updateMatrixWorld, hu = hands.updateMatrixWorld;
  camera.updateMatrixWorld = function (f) { camCarry = true; try { up.call(this, f); } finally { camCarry = false; } };
  // 27-01-01 看得到時也一樣：不是在畫圖、只是鏡頭自己更新（擺手勢、第三人稱借鏡頭還鏡頭，一張兩次以上）→ 只算整雙手的位置，149 個零件等真的要畫才算
  hands.updateMatrixWorld = function (f) { if (!camCarry) return hu.call(this, f); if (!this.visible) return; if (sceneDraw) hu.call(this, f); else this.updateWorldMatrix(false, false); }; }
const skinM = new THREE.MeshStandardMaterial({ color: '#D9A57E', roughness: 0.6 }), sleeveM = new THREE.MeshStandardMaterial({ color: '#F2B705', roughness: 0.7 });
const trimM = new THREE.MeshStandardMaterial({ color: '#1C1C21', roughness: 0.7 }), wristM = new THREE.MeshStandardMaterial({ color: '#F4F4F0', roughness: 0.85 });
for (const m of [skinM, sleeveM, trimM, wristM]) m.envMapIntensity = 0.45;   // 手貼著鏡頭，環境光照滿會整片發白：調暗一點，膚色、球衣顏色才看得出來
// 第一人稱的整隻手（2026-11-23 使用者：手要完整、照自己的角色）：肩膀在鏡頭後下方（畫面外）→ 上臂 → 手肘 → 前臂 → 手
//   手肘位置用兩段手臂的長度自己算（姿勢表的 e 只當作手肘往哪邊彎的提示），所以手臂長度固定、一路延伸到畫面邊緣
const FP_UA = 0.34, FP_FA = 0.32;   // 上臂、前臂長（鏡頭座標，公尺）
const FP_SH = [0.19, -0.27, 0.06];   // 右肩（左肩 x 相反）：眼睛往右 19 cm、往下 27 cm、往後 6 cm
const unitCyl = (rTop, rBot, seg = 16) => { const g = new THREE.CylinderGeometry(rTop, rBot, 1, seg, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; };   // 長 1、沿 +z（0＝起點、1＝終點）
function mkArm(side) {
  // side：-1 左手、1 右手
  // 前臂：手肘（z=0）→ 手腕（z=1），整段長度用 scale.z 拉
  const fore = new THREE.Group(); hands.add(fore);
  const fm = new THREE.Mesh(unitCyl(0.042, 0.034), skinM); fore.add(fm);
  const foreSl = new THREE.Mesh(unitCyl(0.05, 0.043), sleeveM); foreSl.scale.set(1, 1, 0.93); fore.add(foreSl);   // 長袖：蓋住前臂
  const cuff = new THREE.Mesh(unitCyl(0.045, 0.045), trimM); cuff.position.z = 0.89; cuff.scale.set(1, 1, 0.07); fore.add(cuff);   // 長袖袖口
  const band = new THREE.Mesh(unitCyl(0.04, 0.038), wristM); band.position.z = 0.8; band.scale.set(1, 1, 0.16); fore.add(band);   // 護腕
  // 上臂：手肘（z=0）→ 肩膀（z=1）
  const upper = new THREE.Group(); hands.add(upper);
  const um = new THREE.Mesh(unitCyl(0.052, 0.044), skinM); upper.add(um);
  const upSl = new THREE.Mesh(unitCyl(0.064, 0.058), sleeveM); upper.add(upSl);   // 袖子：從肩膀往手肘蓋（長度看袖型）
  const upCuff = new THREE.Mesh(unitCyl(0.06, 0.06), trimM); upper.add(upCuff);   // 短袖袖口
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), skinM); hands.add(elbow);   // 手肘關節：前臂、上臂接起來不會有缺口
  [fore, upper, elbow].forEach((o) => o.traverse((q) => { q.userData.noPick = true; q.castShadow = false; }));
  const parts = { fm, foreSl, cuff, band, um, upSl, upCuff, elbow };
  // 手：+z 是手指的方向，+y 是掌心
  const hand = new THREE.Group(); hands.add(hand);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.088), skinM); palm.position.z = 0.044; hand.add(palm);
  // 手指分兩節（指根關節＋中間關節）：彎曲分在兩個關節上，看起來像真的手指；c 彎曲、sp 張開（2026-11-24 舉球手要張開成碗狀）
  const fingers = [];
  [[-0.03, 0.068, 0.0085], [-0.01, 0.082, 0.0092], [0.01, 0.078, 0.009], [0.03, 0.062, 0.008]].forEach(([x, L, r]) => {
    const g = new THREE.Group(); g.position.set(x * -side, 0, 0.086); hand.add(g);
    const L1 = L * 0.52, L2 = L - L1;
    const m1 = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, L1, 8), skinM); m1.rotation.x = Math.PI / 2; m1.position.z = L1 / 2; g.add(m1);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, 8, 6), skinM); kn.position.z = L1; g.add(kn);
    const j = new THREE.Group(); j.position.z = L1; g.add(j);
    const m2 = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, L2, 8), skinM); m2.rotation.x = Math.PI / 2; m2.position.z = L2 / 2; j.add(m2);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 8, 6), skinM); tip.position.z = L2; j.add(tip);
    g.userData.spread = (x / 0.03) * 0.16 * -side; g.userData.j = j; fingers.push(g);
  });
  // 拇指在手的內側（掌心朝上、手指朝前時：右手拇指在右、左手在左 → 本地 -x／+x），也分兩節
  const th = new THREE.Group(); th.position.set(-side * 0.04, 0.004, 0.026); th.rotation.y = -side * 0.85; hand.add(th);
  const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.0098, 0.0115, 0.034, 8), skinM); tm.rotation.x = Math.PI / 2; tm.position.z = 0.017; th.add(tm);
  const thj = new THREE.Group(); thj.position.z = 0.034; th.add(thj);
  const tk = new THREE.Mesh(new THREE.SphereGeometry(0.0098, 8, 6), skinM); thj.add(tk);
  const tm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0088, 0.0098, 0.028, 8), skinM); tm2.rotation.x = Math.PI / 2; tm2.position.z = 0.014; thj.add(tm2);
  const tt = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 8, 6), skinM); tt.position.z = 0.028; thj.add(tt);
  th.userData.j = thj;
  hand.traverse((q) => { q.userData.noPick = true; });
  const meshes = []; for (const o of [fore, upper, elbow, hand]) o.traverse((q) => { if (q.isMesh) meshes.push(q); });
  return { side, fore, upper, hand, fingers, th, parts, meshes, cur: null };
}
const armL = mkArm(-1), armR = mkArm(1);
// 手的外觀照自己的角色：膚色、袖型（無袖／短袖／長袖／短版）、球衣顏色、袖口、護腕；換了角色或隊服就跟著換
const FP_LOOK = { key: '', t: 0 };
function fpArmLook() {
  const now = performance.now(); if (now - FP_LOOK.t < 500) return; FP_LOOK.t = now;
  const code = myChar(), team = readWornJersey() || teamKit(VM.on ? vmTeamOf(vmMe()) : -1) /* 12-07 使用者：有自己的球衣（個人、球隊、限量 T）比賽也直接穿，不受隊服規定 */, key = code + '|' + JSON.stringify(team);
  if (key === FP_LOOK.key) return; FP_LOOK.key = key;
  const L = decodeLook(code), kit = kitOf(team); let top = L.top;
  if (kit.design && CUT_TOP[kit.design.cut] != null) top = CUT_TOP[kit.design.cut];
  skinM.color.set(LOOK_OPTIONS.skin[L.skin] || '#F7D2B4'); sleeveM.color.set(kit.sleeve || kit.body); trimM.color.set(kit.trim);
  const wr = L.eq && L.eq.wrist; if (wr) wristM.color.set(wr === 1 ? '#F4F4F0' : '#22252B');
  const slLen = { 0: 0, 1: 0.42, 2: 1.02, 3: 0.26 }[top] ?? 0.42;   // 袖子從肩膀往下蓋到上臂的幾成
  for (const arm of [armL, armR]) {
    const P = arm.parts;
    P.upSl.visible = slLen > 0; P.upSl.position.z = 1 - slLen; P.upSl.scale.z = slLen + 0.02;
    P.upCuff.visible = slLen > 0 && slLen < 1; P.upCuff.position.z = 1 - slLen; P.upCuff.scale.z = 0.05;
    P.foreSl.visible = P.cuff.visible = top === 2; P.elbow.material = top === 2 ? sleeveM : skinM;
    P.band.visible = !!wr && top !== 2;
  }
}
// 2026-11-30 使用者：第一人稱的手要是新角色 → 畫新角色自己的手臂（js/avatar-real.js）；上面那雙簡單的手只用來算位置（新角色載不到時才顯示）
//   手腕、手肘方向、手指、掌心都照姿勢表（applyPose 算好的 arm.cur），換角色、換隊服就重做。只在畫面端呼叫（14-loop）
const FP_REAL = { R: null, key: '', t: 0 };
function fpRealArms() {
  if (!REAL_ON || !armL.cur || !armR.cur || !armL.sh || !armR.sh) return;
  const now = performance.now(), gap = (now - FP_REAL.t) / 1000, dt = Math.min(0.1, Math.max(0.001, gap)); FP_REAL.t = now;
  if (FP_LOOK.key && FP_LOOK.key !== FP_REAL.key) {
    FP_REAL.key = FP_LOOK.key; const old = FP_REAL.R;
    try { FP_REAL.R = makeRealArms(decodeLook(myChar()), readWornJersey() || teamKit(VM.on ? vmTeamOf(vmMe()) : -1)); } catch (e) { console.warn('[第一人稱的手]', e); FP_REAL.R = null; }
    if (old) disposeRealArms(old);
    if (FP_REAL.R) hands.add(FP_REAL.R.root);
    for (const arm of [armL, armR]) for (const m of arm.meshes) m.layers.set(FP_REAL.R ? 31 : 0);   // 31＝鏡頭看不到的圖層（不動 visible：護腕、袖子會自己開關）
  }
  if (!FP_REAL.R) return;
  const flip = fpFlip(); if (hands.scale.x !== 1) { hands.scale.x = 1; hands.updateMatrixWorld(true); }   // 左撇子：先照右手算完，最後整雙手左右翻面
  const of = (arm) => ({ S: arm.sh, E: arm.cur.e, W: arm.cur.w, F: arm.cur.f, N: arm.cur.n });
  poseRealArms(FP_REAL.R, { l: of(armL), r: of(armR) }, pose === 'bumpHit' ? 'bump' : pose, _tiltQ, dt, { lead: !!(walk.swing && !walk.swing.done), stop: FP_HIT.stop > 0, kick: flip ? { p: FP_FK.copy(FP_HIT.p).setX(-FP_HIT.p.x), r: FP_HIT.r } : FP_HIT, track: FP_CUP.w, bumpLift: fpBumpLift(), bball: fpBumpBall(), sball: fpSpikeBall(flip), srvNow: !!walk.jserve, grip: FP_CUP.w > 0.01 && FP_CUP.ball && (pose === 'set' && FP_CUP.c.copy(fpCupAt(FP_CUP.ball)), FP_CUP),   /* 推出去之後：手停在碰球那一刻包球的位置慢慢張開，球自己飛走（跟著球往上，手臂會被拉進畫面） */ snap: gap > 0.15 });   /* FP_HIT＝被球撞到的反彈（11-volley-control） */
  if (flip) hands.scale.x = -1;
}
// 左撇子的第一人稱（2026-12-14）：扣球、發球這幾個姿勢的計算全部照右撇子算（球的位置也先左右翻過去），畫之前整雙手左右翻面＝左手打、右手拋
//   接球、舉球、攔網、拿東西兩手對稱或另有規則，不翻
const FP_HD = new Set(['cock', 'swing', 'toss', 'toss2', 'jumpUp', 'jumpBack']), FP_FK = new THREE.Vector3(), FP_FR = new THREE.Vector3();
function fpFlip() { return FP_HD.has(pose) && myLeft(); }
function fpMirW(v, dir) {   // 世界座標左右翻（照鏡頭的左右）；dir＝方向（不是位置）
  FP_FR.setFromMatrixColumn(camera.matrixWorld, 0).normalize(); const d = dir ? v.dot(FP_FR) : v.dot(FP_FR) - camera.position.dot(FP_FR);
  return v.addScaledVector(FP_FR, -2 * d);
}
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
// 姿勢（鏡頭座標：x 右、y 上、z 往後；鏡頭看 -z）。e 手肘、w 手腕、f 手指方向、n 掌心方向、c 手指彎曲
const mir = (p) => ({ ...p, e: [-p.e[0], p.e[1], p.e[2]], w: [-p.w[0], p.w[1], p.w[2]], f: [-p.f[0], p.f[1], p.f[2]], n: [-p.n[0], p.n[1], p.n[2]] });
function pair(L, ball, pitch) { return { L, R: mir(L), ball, pitch }; }
const POSE = {
  // 拿著球：兩手托在球的兩側
  hold: pair({ e: [-0.22, -0.42, -0.18], w: [-0.165, -0.25, -0.51], f: [0.0, 0.75, -0.66], n: [1, 0.1, 0], c: 0.3 }, [0, -0.17, -0.56]),
  // 舉球預備（2026-11-24 重做）：兩手在額頭前上方托住球的後下方，掌心朝球、十指張開微彎成碗狀，
  //   兩根大拇指往臉的方向、和食指圍成三角形的窗；手肘往外。sp＝手指張開幾倍、ts＝大拇指往後朝臉
  //   2026-12-02 照使用者的實體照片重做：前臂從畫面左右下角斜斜進來、手在畫面上半部看得到手背，四指靠攏微彎朝上、大拇指往斜上方
  set: pair({ e: [-0.78, -0.66, -0.28], w: [-0.245, -0.03, -0.245], f: [0.16, 0.98, 0.0], n: [0.12, 0.0, -0.99], c: 0.3, sp: 1, ts: 1 }, [0, 0.2, -0.55], 0.38),
  // 舉球出手：手臂打直往球的方向送，手腕往兩側外翻（2026-12-02 使用者；跟第三人稱一樣：手指朝外上、掌心朝前外）
  setPush: pair({ e: [-1.0, -0.25, 0.1], w: [-0.19, 0.04, -0.3], f: [-0.08, 0.92, -0.38], n: [-0.42, -0.35, -0.84], c: 0.15, sp: 1.4, ts: 0.6 }, [0, 0.3, -0.52], 0.38),
  // 背舉出手：手往頭頂上後方推（以前姿勢表沒有這個，背舉時手會跳回拿球的樣子）
  setBack: pair({ e: [-0.24, 0.05, -0.22], w: [-0.05, 0.3, -0.32], f: [-0.4, 0.6, 0.7], n: [0.5, 0.8, 0.1], c: 0.15, sp: 1.8, ts: 0.8 }, [0, 0.4, -0.2], 0.5),
  // 背舉出手後仰頭看球（練習版 Q／E，照使用者給的第一人稱照片）：兩手在畫面下半部往球的方向張開，看得到手背、十指張開，球從兩手中間飛出去
  setBackOut: pair({ e: [-0.36, -0.3, -0.24], w: [-0.23, -0.13, -0.44], f: [-0.12, 0.96, -0.25], n: [0.15, -0.25, -0.95], c: 0.14, sp: 1.9, ts: 0.8 }, [0, 0.3, -0.6], 0.5),
};
// 低手墊球（2026-11-23 使用者照片：疊掌式）：兩臂打直併攏（手腕貼在一起、手肘不彎），掌心朝上、右手疊在左手掌心裡，
//   兩根大拇指併排放在上面、朝前下方；前臂內側形成平台。hs＝手掌往中間／往上挪（兩手疊起來），tb＝大拇指併排
function bumpPose(wy, wz, fy) {
  const f = [0.12, fy, -0.97], n = [0, 0.96, -0.28];
  return {
    L: { e: [-0.1, wy - 0.04, wz * 0.45], w: [-0.02, wy, wz], f, n, c: 0.45, hs: [0.012, 0, 0], tb: 1 },   // 兩隻前臂貼近（手腕幾乎碰在一起）
    R: { e: [0.1, wy - 0.04, wz * 0.45], w: [0.02, wy, wz], f: [-f[0], f[1], f[2]], n, c: 0.45, hs: [-0.012, 0.021, 0.006], tb: 1 },
    ball: [0, wy + 0.13, wz + 0.08], pitch: -0.3,
  };
}
POSE.bump = bumpPose(-0.34, -0.6, -0.3);
POSE.bumpHit = bumpPose(-0.26, -0.62, -0.12);   // 觸球：用腿把平台往上送，手臂不揮
// 攻擊：左手指向球、右手拉弓到頭後上方，再揮下扣球
POSE.cock = { L: { e: [-0.2, -0.12, -0.25], w: [-0.12, 0.14, -0.5], f: [0.05, 0.75, -0.65], n: [0.2, 0, -1], c: 0.15 }, R: { e: [0.25, 0.0, 0.02], w: [0.2, 0.28, -0.04], f: [0, 1, 0.15], n: [0, 0.15, -1], c: 0.1 }, ball: [0, 0.4, -0.9] };
POSE.swing = { L: { e: [-0.2, -0.4, -0.1], w: [-0.15, -0.52, -0.32], f: [0, -0.6, -0.8], n: [1, 0, 0], c: 0.5 }, R: { e: [0.16, -0.05, -0.3], w: [0.08, -0.15, -0.6], f: [0, -0.35, -1], n: [0, -0.7, -0.7], c: 0.25 }, ball: [0, 0.2, -1.2] };
// 起跳擺臂（第一人稱）：先在身體後下方（畫面外），再一起往前上方甩過畫面
POSE.jumpBack = pair({ e: [-0.26, -0.42, 0.02], w: [-0.24, -0.62, 0.1], f: [0, -0.6, 0.8], n: [1, 0, 0], c: 0.3 });
// 跳發拋球（2026-12-06 使用者：以前一拋球就是拉弓）：左手掌心朝上把球往上送、手臂伸直跟著球（applyPose 裡讓左手跟著球），右手垂在身體旁邊（畫面外）
POSE.toss2 = { ...pair({ e: [-0.22, -0.34, -0.2], w: [-0.13, 0.2, -0.46], f: [0.08, 0.8, -0.6], n: [0.45, 0.45, 0.75], c: 0.12 }, [0, 0.3, -0.5]) };   // 2026-12-06 矮拋（飄球）：雙手一起把球往上送
POSE.toss = { L: { e: [-0.16, -0.3, -0.22], w: [-0.07, 0.26, -0.4], f: [0.04, 0.97, -0.2], n: [0.08, 0.2, 0.97], c: 0.3 }, R: mir({ e: [-0.26, -0.42, 0.02], w: [-0.24, -0.62, 0.1], f: [0, -0.6, 0.8], n: [1, 0, 0], c: 0.3 }), ball: [0, 0.3, -0.5] };
POSE.jumpUp = pair({ e: [-0.36, -0.65, -0.35], w: [-0.2, -0.06, -0.3], f: [0.02, 0.97, -0.25], n: [0.6, -0.1, -0.8], c: 0.15 });
// 攔網：兩手往上往前伸、手掌朝前（手在畫面上緣看得到）
// 12-14 擊掌：兩手舉在面前、掌心朝前；拍的時候手腕移到跟對方約好的那一點（EMO.mine）
POSE.hi5 = pair({ e: [-0.42, -0.42, -0.2], w: [-0.2, 0.02, -0.4], f: [0.02, 0.98, -0.18], n: [0.04, -0.17, -0.98], c: 0.05 });
POSE.block = pair({ e: [-1.0, -0.25, 0.1], w: [-0.155, 0.05, -0.3], f: [0.07, 0.92, -0.38], n: [0.04, -0.38, -0.92], c: 0.05 });   // 2026-12-02 使用者：手再高一點、離眼睛遠一點，兩手中間球過不去；手臂打直（js/fp-arms.js STRAIGHT），大拇指往斜上方。只改畫面，攔網判定不看這裡；12-11 使用者：再高一點、兩手稍微開（手腕距 27→28 cm、高 3→7 cm；同天又說太高 → 5 cm），中間還是比球小
let pose = 'hold';
const FP_CUP = { w: 0, c: new THREE.Vector3(), open: 0, ball: null, ballT: 0, w0: 0 };   // 舉球迎球的程度（給 js/fp-arms.js：手直接跟著球、不平滑）
const _w1 = new THREE.Vector3(), _w2 = new THREE.Vector3(), _w0 = new THREE.Vector3();
const _ikD = new THREE.Vector3(), _ikP = new THREE.Vector3();
const FP_H5D = new THREE.Vector3(0, -0.085, 0), FP_UP = new THREE.Vector3(0, 1, 0);
const FP_PIV = new THREE.Vector3(0, -0.27, 0.06), _tiltQ = new THREE.Quaternion(), _tiltE = new THREE.Euler(), _tiltP = new THREE.Vector3();   // 轉平台的軸心：兩肩中間
function fpElbow(arm, c) {
  const shP = arm.sh || (arm.sh = new THREE.Vector3(FP_SH[0] * arm.side, FP_SH[1], FP_SH[2])), E = arm.el || (arm.el = new THREE.Vector3());
  _ikD.copy(c.w).sub(shP); let d = _ikD.length(); _ikD.divideScalar(d || 1);
  const k = Math.max(1, d / ((FP_UA + FP_FA) * 0.995)), ua = FP_UA * k, fa = FP_FA * k;   // 手伸得比手臂還遠：整隻等比例拉長一點點（不會斷開）
  d = Math.max(d, Math.abs(ua - fa) + 1e-3);
  const a = (ua * ua - fa * fa + d * d) / (2 * d), h = Math.sqrt(Math.max(0, ua * ua - a * a));
  _ikP.copy(c.e).sub(shP); _ikP.addScaledVector(_ikD, -_ikP.dot(_ikD));   // 手肘往哪邊彎：姿勢表的手肘位置（扣掉沿手臂方向的部分）
  if (_ikP.lengthSq() < 1e-6) _ikP.set(arm.side, -1, 0.2).addScaledVector(_ikD, -_ikD.dot(_ikP.set(arm.side, -1, 0.2)));
  _ikP.normalize();
  E.copy(shP).addScaledVector(_ikD, a).addScaledVector(_ikP, h);
}
// 網子平面（世界座標）：自己這側的法線、網子上緣高度；手還在網子上緣以下就不能穿過網面（2026-11-24 使用者：攔網手不能穿網）
const _npW = new THREE.Vector3(), _npO = new THREE.Vector3(), _npL = new THREE.Vector3();
function fpNetPlane() {
  const ct = typeof vbCourt === 'function' && vbCourt(); if (!ct || Math.abs(ct.lx) > 1.5) return null;
  const r = (ct.c.rot * Math.PI) / 180, sg = Math.sign(ct.lx) || 1;
  return { x: ct.c.x, z: ct.c.z, nx: sg * Math.cos(r), nz: -sg * Math.sin(r), top: NETS[state.net].h };
}
// 舉球迎球（2026-12-02 使用者）：按住 Q／E 手在額頭前上方等；球進來時手先貼合球（從後下方兩側包住），
//   再跟著球的慣性往額頭靠一點（手就是跟著真正的球走，往下掉多少就跟多少，不另外編位置），碰到球的那一刻才推出去。
//   這段只有零點幾秒，球不會停在手上；只改畫面，判定（vbManualSetStep）不變
const _cupB = new THREE.Vector3(), _cupS = new THREE.Vector3();
function fpCupAt(b) {   // 畫面上的球（碰球時往手上挪的那一點也算）在鏡頭座標的位置
  const U = b.m.userData, C = _cupB.copy(b.m.position); if (U.lock && U.pull) C.set(C.x + U.pull.x, C.y + U.pull.y, C.z + U.pull.z);
  camera.updateMatrixWorld(true); hands.updateMatrixWorld(true); return hands.worldToLocal(C);
}
function fpSetCup() {
  // 碰到球之後 0.09 秒：手先停在包球的樣子，再慢慢放開成推出去的姿勢（不然碰球那一格手先換姿勢、球還在原地，會插進手裡）
  if ((pose === 'setPush' || pose === 'setBackOut') && FP_CUP.ball && performance.now() - FP_CUP.ballT < 90 && balls.includes(FP_CUP.ball)) { const u = (performance.now() - FP_CUP.ballT) / 90; return { w: FP_CUP.w0 * (1 - u * u * (3 - 2 * u)), ball: FP_CUP.ball, b: _cupB, open: 0 }; }
  if (pose !== 'set' || !(walk.setAim || walk.setQ)) return null;
  const s = walk.setQ, b = s && s.b ? s.b : (vbManualSetBall() || {}).b; if (!b || !balls.includes(b)) return null;
  const H = vbManualSetHand(), t = vbOverheadClosest(b.m.position, b.v, H).t / VB.ts;   // 還要幾秒碰到球（負的＝已經過了）
  const sm = (a, z, x) => { const u = clamp((x - a) / (z - a), 0, 1); return u * u * (3 - 2 * u); };
  const w = sm(0.16, 0.05, t) * (t > -0.1 ? 1 : 0); if (w < 0.01) return null;   // 剩 0.16 秒才把手迎上去、0.05 秒前包好；球掉過頭就放開
  // 手型直接包在球現在的位置（畫面上的球，碰球時往手上挪的那一點也算）：球往下掉，手就跟著往額頭靠，不會讓球穿過手指
  //   球心要在畫畫面前、球移動完之後才算（fpCupAt）：這裡算的時候球還沒動，手會晚球一格（球一格掉 7 公分）
  //   球還在手臂搆不到的地方：手先不包（不然整條手臂被拉過去，肩膀、袖子跑進畫面）
  const dReach = fpCupAt(b).distanceTo(_cupS.set(0, -0.07, 0.16))   /* 12-10：包球時肩膀往上藏到鏡頭旁邊（js/fp-arms.js），以前從眼睛下方 27 cm 算，額頭上方的球常常只有一隻手碰到 */, wr = w * sm(0.76, 0.66, dReach); if (wr < 0.01) return null;
  FP_CUP.ballT = performance.now(); FP_CUP.w0 = wr;
  return { w: wr, ball: b, b: _cupB, open: 1 - sm(0.035, -0.01, t) };   // open：球進手裡之前手指張開一點
}
function cupPose(tgt, cup, side) {   // 手腕在球的後下方兩側、手指往球頂包、掌心朝球心
  const B = cup.b, Wr = [B.x + side * 0.112, B.y - 0.075, B.z + 0.075], to = [B.x - Wr[0], B.y + 0.05 - Wr[1], B.z - Wr[2]], m = (a, c) => a.map((v, i) => v + (c[i] - v) * cup.w);
  return { ...tgt, w: m(tgt.w, Wr), f: m(tgt.f, [-side * 0.38, 0.78, -0.5]), n: m(tgt.n, to), e: m(tgt.e, [side * 0.75, -0.62, -0.15]), c: tgt.c + (0.48 - tgt.c) * cup.w };
}
// 接球手臂的角度（2026-12-06 使用者）：照 vbRecvArmDeg（按 V 後 0.6 秒從往前下 43 度抬到平），手在畫面上跟著抬
// 第一人稱接球：身邊 1.1 m 內最近的球（畫面上的球心、半徑、往上還往下）→ fp-arms.js fpBumpOnBall 把手平台貼過去
const FPB = { p: new THREE.Vector3(), r: 0, vy: 0 };
// 12-10 第一人稱扣球：揮臂時離鏡頭 1.6 m 內最近的球（js/fp-arms.js 讓手掌貼到球後面）
const FPSB = { p: new THREE.Vector3(), r: 0 };
function fpSpikeBall(flip) {
  if (!(pose === 'swing' || pose === 'cock') || !walk.swing) return null;
  let best = null, bd = 1.6; for (const b of balls) { if (b.rest > 0.3 || !b.m.parent) continue; const d = b.m.position.distanceTo(camera.position); if (d < bd) { bd = d; best = b; } }
  if (!best) return null; best.m.updateWorldMatrix(true, false); FPSB.p.setFromMatrixPosition(best.m.matrixWorld); FPSB.r = BALL_R * BALL_VIS; if (flip) fpMirW(FPSB.p); return FPSB;
}
function fpBumpBall() {
  if (!(pose === 'bump' || pose === 'bumpHit') || !walk.recv) return null;   // 撲救也算（12-10）
  let best = null, bd = 1.6; for (const b of balls) { if (b.rest > 0.3 || !b.m.parent) continue; const d = b.m.position.distanceTo(camera.position); if (d < bd) { bd = d; best = b; } }
  if (!best) return null; best.m.updateWorldMatrix(true, false); FPB.p.setFromMatrixPosition(best.m.matrixWorld); FPB.r = BALL_R * BALL_VIS; FPB.vy = best.v.y; return FPB;
}
function fpBumpLift() {
  if (!walk.recv || walk.recv.dive) return 0.04;
  // 畫面上照真的角度會整個在畫面外（43 度看不到手）→ 對應到使用者看過的三個高度：剛按（43 度）＝-0.16（之前嫌太低那版）、最準（20 度）＝+0.04（使用者滿意那版）、抬平（0 度）＝+0.15（最早嫌太高那版）
  const d = vbRecvArmDeg();
  return d >= 20 ? 0.04 - ((d - 20) / 23) * 0.2 : 0.04 + ((20 - d) / 20) * 0.11;
}
function applyPose(dt, snap) {
  const fresh = hands.visible && !hands.userData.shown; hands.userData.shown = hands.visible;
  if (fresh && (pose === 'setPush' || pose === 'setBack')) { const p0 = pose; pose = 'set'; applyPose(0, true); pose = p0; }   // 手剛出現就是舉球：從額頭前的準備手型開始推，不要從拿球的位置慢慢飄過來
  const flip = fpFlip(); hands.scale.x = 1;   // 左撇子：這裡也照右撇子算，最後再翻（fpRealArms 同一套）
  camera.updateMatrixWorld(true);
  const NP = fpNetPlane();
  if (NP && flip) { _npW.set(NP.x, 0, NP.z); fpMirW(_npW); NP.x = _npW.x; NP.z = _npW.z; _npW.set(NP.nx, 0, NP.nz); fpMirW(_npW, true); NP.nx = _npW.x; NP.nz = _npW.z; }
  const P = POSE[pose] || POSE.hold, k = snap ? 1 : 1 - Math.exp(-dt * 18), CUP = fpSetCup(); FP_CUP.w = CUP ? CUP.w : 0; FP_CUP.ball = CUP ? CUP.ball : null; if (CUP) FP_CUP.open = CUP.open;
  for (const [arm, tgt0] of [[armL, P.L], [armR, P.R]]) {
    let tgt = CUP ? cupPose(tgt0, CUP, arm.side) : tgt0;
    // 拋球（2026-12-14 使用者「手沒有細節」）：飄球＝兩手從左右下方捧著球一起往上送；跳發＝左手掌心朝上托著球送。球離手後手腕往上撥（回到 POSE.toss／toss2）
    const two = pose === 'toss2', tossT = (two || (pose === 'toss' && arm.side < 0)) && walk.jserve && !walk.jserve.hit && walk.jserve.t < JS_REL + 0.02;
    if (tossT) { hands.worldToLocal(_npO.copy(walk.jserve.ball.position)); if (flip) _npO.x = -_npO.x; const sx = arm.side;
      tgt = two ? { ...tgt0, w: [_npO.x + sx * 0.115, _npO.y - 0.1, _npO.z + 0.07], e: [_npO.x + sx * 0.26, _npO.y - 0.46, _npO.z * 0.45], f: [-sx * 0.12, 0.3, -0.95], n: [-sx * 0.62, 0.74, -0.25], c: 0.35 }
        : { ...tgt0, w: [_npO.x - 0.02, _npO.y - 0.145, _npO.z + 0.085], e: [_npO.x - 0.16, _npO.y - 0.5, _npO.z * 0.45], f: [0.06, 0.12, -0.99], n: [0.05, 0.98, 0.15], c: 0.3 }; }
    const H5 = pose === 'hi5' && EMO.mine && EMO.mine.w > 0.01 ? EMO.mine : null, h5 = H5 && H5[arm.side < 0 ? 'l' : 'r'];
    if (h5) { const fw = h5.f; /* 12-16 巴頭：f＝手指朝哪（擊掌沒給＝手指朝上） */ hands.worldToLocal(_npO.copy(h5.p).addScaledVector(h5.n, -(0.038 + H5.back)).add(fw ? _npL.copy(fw).multiplyScalar(-0.085) : FP_H5D)); hands.worldToLocal(_w1.copy(h5.p).add(fw || _npL.copy(h5.n).multiplyScalar(0.12).add(FP_UP))).sub(hands.worldToLocal(_npL.copy(h5.p))); hands.worldToLocal(_npW.copy(h5.p).add(h5.n)).sub(hands.worldToLocal(_npL.copy(h5.p))); const L5 = (a, b) => a + (b - a) * H5.w;
      tgt = { ...tgt0, w: [L5(tgt0.w[0], _npO.x), L5(tgt0.w[1], _npO.y), L5(tgt0.w[2], _npO.z)], f: [_w1.x, _w1.y, _w1.z], n: [_npW.x, _npW.y, _npW.z] }; }
    else if (H5 && H5.one) tgt = { ...tgt0, e: [tgt0.e[0], -0.8, -0.1], w: [tgt0.w[0], -1.0, -0.2] };   /* 12-16 巴頭只用一隻手：另一隻放下（畫面外） */
    if (!arm.cur || snap) arm.cur = { e: V3(tgt.e), w: V3(tgt.w), f: V3(tgt.f).normalize(), n: V3(tgt.n).normalize(), c: tgt.c };
    const c = arm.cur;
    // 按住 V 斜手臂平台：滑鼠往右＝右手高、左手低，往左反過來。12-23 使用者「手就不要左右伸了」：以兩手中間為軸滾，手留在身體正前方，長度不變
    const rt = (pose === 'bump' || pose === 'bumpHit') && walk.recv && walk.recv.hold ? (walk.recvTilt || 0) / 0.8 : 0;
    arm.tilt = Math.abs(rt - (arm.tilt || 0)) < 0.15 ? rt : (arm.tilt || 0) + (rt - (arm.tilt || 0)) * k;   /* recvTilt 本身已經有速度上限：直接照它畫，看到的手就是判定的位置；放開 V 才平滑收回 */
    const tl = arm.tilt; _tiltE.set(0, 0, tl * 0.45, 'YXZ'); _tiltQ.setFromEuler(_tiltE);   /* 右手往上 */ const tiltC = tl ? _tiltP.set(0, (tgt.e[1] + tgt.w[1]) / 2, FP_PIV.z) : FP_PIV;
    const rotP = (a) => V3(a).sub(tiltC).applyQuaternion(_tiltQ).add(tiltC), rotD = (a) => V3(a).applyQuaternion(_tiltQ);
    (arm.sh || (arm.sh = new THREE.Vector3())).copy(rotP([FP_SH[0] * arm.side, FP_SH[1], FP_SH[2]]));
    const kt = h5 ? Math.max(k, 0.8) : CUP ? Math.max(k, CUP.w) : tossT ? Math.max(k, clamp(walk.jserve.t / 0.12, 0, 1) ** 2) : rt || Math.abs(tl) > 0.02 ? Math.max(k, 1 - Math.exp(-dt * 45)) : k;   // 包著球：手緊跟著球（不平滑，不然會落後）   // 轉平台時手緊跟著（不要比判定慢）
    c.e.lerp(rotP(tgt.e), kt); c.w.lerp(rotP(tgt.w), kt); c.f.lerp(rotD(tgt.f).normalize(), k).normalize(); c.n.lerp(rotD(tgt.n).normalize(), k).normalize(); c.c += (tgt.c - c.c) * k;
    // 網子：指尖（手腕往手指方向 17 cm）離網面至少 6 cm；手腕已經高過網子上緣＝手伸過網上方（攔網本來就可以），不擋
    if (NP) {
      hands.localToWorld(_npW.copy(c.w)); const wy = _npW.y;
      hands.localToWorld(_npW.copy(c.w).addScaledVector(c.f, 0.17));
      const sd = Math.min((_npW.x - NP.x) * NP.nx + (_npW.z - NP.z) * NP.nz, (hands.localToWorld(_npO.copy(c.w)).x - NP.x) * NP.nx + (_npO.z - NP.z) * NP.nz);
      if (wy < NP.top + 0.05 && sd < 0.06) {
        hands.worldToLocal(_npO.set(0, 0, 0)); hands.worldToLocal(_npL.set(NP.nx * (0.06 - sd), 0, NP.nz * (0.06 - sd))).sub(_npO);
        c.w.add(_npL); c.e.add(_npL);
      }
    }
    // 手肘：肩膀和手腕固定，兩段手臂長度固定，往姿勢表的 e 那一側彎
    fpElbow(arm, c);
    // 前臂：手肘 → 手腕；上臂：手肘 → 肩膀（肩膀在畫面外，所以手臂一路延伸到畫面邊緣）
    arm.fore.position.copy(arm.el); arm.parts.elbow.position.copy(arm.el); arm.upper.position.copy(arm.el);
    hands.localToWorld(_w1.copy(c.w)); arm.fore.lookAt(_w1); arm.fore.scale.set(1, 1, arm.el.distanceTo(c.w));
    hands.localToWorld(_w1.copy(arm.sh)); arm.upper.lookAt(_w1); arm.upper.scale.set(1, 1, arm.el.distanceTo(arm.sh));
    // 手：在手腕，手指朝 f，掌心朝 n
    c.hs = (c.hs || new THREE.Vector3()).lerp(_w0.set(...(tgt.hs || [0, 0, 0])).applyQuaternion(_tiltQ), k); c.tb = (c.tb || 0) + ((tgt.tb || 0) - (c.tb || 0)) * k;
    arm.hand.position.copy(c.w).add(c.hs);
    hands.localToWorld(_w0.set(0, 0, 0)); hands.localToWorld(_w2.copy(c.n));
    arm.hand.up.copy(_w2.sub(_w0)).normalize();
    hands.localToWorld(_w1.copy(c.w).add(c.f)); arm.hand.lookAt(_w1);
    c.sp = (c.sp ?? 1) + ((tgt.sp ?? 1) - (c.sp ?? 1)) * k; c.ts = (c.ts || 0) + ((tgt.ts || 0) - (c.ts || 0)) * k;
    for (const g of arm.fingers) { g.rotation.set(-c.c * 0.55, g.userData.spread * c.sp * (1 - 0.6 * Math.min(1, c.c)), 0); g.userData.j.rotation.x = -c.c * 0.85; }
    // 大拇指：平常往外張；墊球時併排放在手背上、跟手指同方向（tb 0→1 漸變）
    // 墊球：兩根大拇指貼在一起，放在疊好的手上面、朝前（照手掌本地 x 軸實際朝向，往兩手中間那一側放）
    const tb = c.tb || 0, inX = _w2.set(1, 0, 0).applyQuaternion(arm.hand.quaternion).x, toC = (arm.side < 0 ? 1 : -1) * (inX >= 0 ? 1 : -1);
    const tx0 = -arm.side * 0.04, tx1 = toC * 0.006, ty1 = arm.side < 0 ? 0.046 : 0.025;   // 下面那隻手（左手）的拇指要高過上面那隻手
    arm.th.position.set(tx0 + (tx1 - tx0) * tb, 0.004 + (ty1 - 0.004) * tb, 0.026 + 0.012 * tb); arm.th.rotation.set(-c.c * 0.6 * (1 - tb) + 0.1 * tb - 0.35 * c.ts, -arm.side * (0.85 + 0.75 * c.ts) * (1 - tb), 0); arm.th.userData.j.rotation.x = -c.c * 0.5 * (1 - tb) - 0.25 * c.ts;
  }
  if (flip) { hands.scale.x = -1; hands.updateMatrixWorld(true); }
}
const skill = { mode: null, h: 0, v: 0, n: 0, best: 0, since: 9, kick: 0, dip: 0 };
const SKV = { set: 4.2, bump: 5.0 };
// 球在鏡頭座標裡沿這個方向飛出去再回來（舉球往上前方、墊球往上前方高一點）
const SKDIR = { set: [0, 0.75, -0.66, 0.5], bump: [0, 0.8, -0.6, 0.45] };
function grabBall() { if (typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE) { toast('大廳只能走走逛逛、坐沙發、喝水；打球請開始配對或進練習模式', 1800); return; } if (walk.hold) return; if (VM.on && !VM.grabOK) { toast('比賽中不能拿球（輪到你發球時球會自動給你）', 1800); return; } walk.hold = newBallMesh(); walk.hold.userData.noPick = true; camera.add(walk.hold); pose = 'hold'; hands.visible = true; applyPose(0, true); placeHeld(); }
// 第三人稱／別人看到的手上的球（2026-12-06 使用者：轉視角時手固定平舉，球卻跟著鏡頭跑進身體）：畫在人形兩手手掌中間，跟著手走
const HELD_A = new THREE.Vector3(), HELD_B = new THREE.Vector3();
//   真人模型：用模型自己的手骨頭（手腕→中指根部的中間＝手掌），要在模型擺好姿勢之後算（07 realSync 會用 av._held 再放一次）
function avHeldBall(av, out) {
  const B = av.real && av.real.B;
  if (B && B.hand_l && B.middle_01_l) {
    B.hand_l.getWorldPosition(HELD_A); B.middle_01_l.getWorldPosition(HELD_B); out.addVectors(HELD_A, HELD_B);
    B.hand_r.getWorldPosition(HELD_A); B.middle_01_r.getWorldPosition(HELD_B); out.add(HELD_A).add(HELD_B);
    return out.multiplyScalar(0.25);
  }
  av.g.updateMatrixWorld(true); av.hands[0].localToWorld(HELD_A.set(0, -0.06, 0)); av.hands[1].localToWorld(HELD_B.set(0, -0.06, 0));
  return out.addVectors(HELD_A, HELD_B).multiplyScalar(0.5);
}
function placeHeld() {
  const m = walk.hold; if (!m) return;
  if (skill.mode) {
    const c = POSE[skill.mode].ball, d = SKDIR[skill.mode], h = skill.h * d[3];
    m.position.set(c[0] + d[0] * h, c[1] + d[1] * h, c[2] + d[2] * h);
  } else { const c = POSE.hold.ball; m.position.set(c[0], c[1], c[2]); m.material = ballMat; }
}
function releaseBall(v) {
  // 手上的球變成場上的球（世界座標＋初速）
  const m = walk.hold; if (!m) return; walk.hold = null;
  const p = new THREE.Vector3(); m.getWorldPosition(p); camera.remove(m); m.position.copy(p); m.material = ballMat; m.visible = true; delete m.userData.noPick;
  m.userData.ball = { m, v, rest: 0 }; ballsGroup.add(m); balls.push(m.userData.ball);
  while (balls.length > 8) { const old = balls.shift(); ballsGroup.remove(old.m); }
  skill.mode = null; skill.dip = 0; hands.visible = false;
  if (NET.on) netBallHit(m.userData.ball, 'throw');
  vmOnTouch(m.userData.ball, vmMe(), 'throw');
  recHit({ x: m.position.x, y: m.position.y, z: m.position.z, v: v.length(), kind: 'throw' });
}
function throwBall() {
  if (walk.emote?.keyframes) return;
  if (!walk.hold || skill.mode) return;
  if (VM.on) return;   /* 12-09 使用者：比賽中點一下畫面會把發球的球丟掉（裁判不算、球被清掉、等 8 秒判失誤）→ 比賽中手上的球只能拿來發球 */
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  releaseBall(fwd.multiplyScalar(9.5).add(new THREE.Vector3(0, 2.2, 0)));
}
function pickBall(b) {
  if (walk.hold) return;
  if (VM.on) { toast('比賽中不能撿球：按住 Q 或 E 舉球', 1800); return; }
  const i = balls.indexOf(b); if (i >= 0) balls.splice(i, 1);
  if (b.room) netGrab();
  ballsGroup.remove(b.m); delete b.m.userData.ball; b.m.userData.noPick = true; walk.hold = b.m; camera.add(b.m);
  pose = 'hold'; hands.visible = true; applyPose(0, true); placeHeld();
  toast('撿起球了：左鍵扣球（發球區改為發球）、Q／E 自拋舉球、X 拋給隊友');
}
// 判定：球往下掉、離觸球點在 -0.38～0.6 m 之間按就算接到（球會亮）；剛觸球後 0.22 秒內的連按不算
const inWindow = () => skill.v < 0 && skill.h < 0.6 && skill.h > -0.38;
function skillPress(kind) {
  if (walk.emote?.keyframes) return;
  if (walk.spike) return;
  // 有球飛到手邊：直接碰出去（不用先拿著球）
  if (!skill.mode) { const nb = incomingBall(kind); if (nb) return hitWorldBall(nb, kind); }
  if (!walk.hold) return;
  if (!skill.mode) {
    skill.mode = kind; skill.h = 0; skill.v = SKV[kind]; skill.n = 0; skill.since = 0; skill.kick = 0.16; pose = kind === 'set' ? 'setPush' : 'bumpHit';
    toast(kind === 'set' ? '舉球：手在額頭前，球掉回手上（球亮起來）時再按' : '墊球：雙手交握、手臂伸直，球掉到前臂（球亮起來）時按 V');
    return;
  }
  if (skill.since < 0.22) return;
  if (!inWindow()) { if (skill.v > 0 && skill.h < 0.3) return; return skillMiss(skill.v > 0 || skill.h >= 0.6 ? '太早按了' : '太晚了'); }
  skill.mode = kind; skill.v = SKV[kind]; skill.h = Math.max(0, skill.h); skill.n++; skill.since = 0; skill.kick = 0.16;
  pose = kind === 'set' ? 'setPush' : 'bumpHit';
  skill.best = Math.max(skill.best, skill.n);
  $('wk-combo').textContent = `${kind === 'set' ? '舉球' : '墊球'} 連續 ${skill.n} 下${skill.best > 1 ? `（最佳 ${skill.best}）` : ''}`; $('wk-combo').hidden = false;
}
function skillMiss(why) {
  const n = skill.n;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y = 0;
  releaseBall(fwd.multiplyScalar(0.6).add(new THREE.Vector3(0, -0.5, 0)));
  $('wk-combo').hidden = true;
  toast(`${why}，球掉了！這次連續 ${n} 下${skill.best ? `，最佳 ${skill.best} 下` : ''}。走過去空手按左鍵拿球`);
}
function updateSkill(dt) {
  // 碰完來球：手亮一下就收起來
  if (walk.flash > 0) { walk.flash -= dt; skill.dip = skill.mode ? skill.dip : 0.05 * clamp(walk.flash / 0.45, 0, 1); if (walk.flash <= 0 && !walk.hold && !reachState && !walk.serve) { if (walk.recv && walk.recv.hold) pose = 'bump'; else { hands.visible = false; pose = 'hold'; } } }   /* 按住 V：接完手回到接球姿勢 */
  else if (!skill.mode) skill.dip = 0;
  if (!skill.mode || !walk.hold) return;
  skill.since += dt;
  skill.v -= 9.8 * dt; skill.h += skill.v * dt;
  // 觸球：手臂送出一下再回到預備姿勢，膝蓋微蹲再站起
  if (skill.kick > 0) { skill.kick -= dt; if (skill.kick <= 0) pose = skill.mode; }
  skill.dip = skill.since < 0.35 ? Math.sin((skill.since / 0.35) * Math.PI) * 0.05 : 0;
  // 視線跟著球：舉球抬頭、墊球看前下方（滑鼠還是可以轉）
  const tp = POSE[skill.mode].pitch; if (tp != null) walk.pitch += (tp - walk.pitch) * (1 - Math.exp(-dt * 4));
  walk.hold.material = inWindow() ? ballHot : ballMat;
  walk.hold.rotation.x += dt * 6;
  if (skill.h < -0.55) skillMiss(skill.mode === 'set' ? '沒接到（球回到額頭前再按）' : '沒接到（墊球要在球掉到前臂時按 V）');
}
// ---- 網前攻擊：助跑、起跳、揮臂把舊舉過來的球扣過網、落地
// ---- 扣球：R 站著扣（手臂揮下去，球從頭上打過網）；按住空白鍵再按 R（或跳起來時按 R）＝助跑起跳扣球
// 球要是真的：手上的球自己拋起來打，或是飛到附近的球（隊友舉過來的）
function courtAt(x, z, far) {
  let best = null;
  for (const c of state.items) {
    if (CAT[c.type].court !== 'vb' || c.mode === 'lines') continue;
    const [lx, lz] = toLocalOf(c, x, z);
    // 先看你在不在這面場的範圍裡（場外多遠），一樣才比離網子多近；隔壁場就不會被挑到
    if (Math.abs(lx) < (far ? 15 : 4) && Math.abs(lz) < (far ? 8 : 4.6)) { const d = (Math.max(0, Math.abs(lx) - 9) + Math.max(0, Math.abs(lz) - 4.5)) * 100 + Math.abs(lx); if (!best || d < best.d) best = { c, lx, lz, d }; }
  }
  return best;
}
const nearNet = () => courtAt(walk.x, walk.z, false);
// 出手速度：讓球落在 (tx, tz)，而且如果要過網，經過網子時高度至少 2.6 m（不夠就把弧線拉高）
function solveShot(p0, tx, tz, court, sg, Tmin) {
  for (let T = Tmin; T < 2.6; T += 0.03) {
    const v = new THREE.Vector3((tx - p0.x) / T, (BALL_R - p0.y) / T + 4.9 * T, (tz - p0.z) / T);
    if (!court) return v;
    const [l0] = toLocalOf(court, p0.x, p0.z), [l1] = toLocalOf(court, tx, tz);
    if (Math.sign(l0) === Math.sign(l1) || l0 === l1) return v;
    const f = l0 / (l0 - l1), t = f * T, y = p0.y + v.y * t - 4.9 * t * t;
    if (y >= 2.6) return v;
  }
  return new THREE.Vector3((tx - p0.x) / 2.6, (BALL_R - p0.y) / 2.6 + 4.9 * 2.6, (tz - p0.z) / 2.6);
}
function startSpike(jump) {
  if (walk.emote?.keyframes) return;
  if (walk.spike || walk.sit || walk.serve) return;
  let own = null, incoming = null;
  if (walk.hold) { const p0 = new THREE.Vector3(); walk.hold.getWorldPosition(p0); own = walk.hold; camera.remove(own); own.position.copy(p0); own.material = ballMat; delete own.userData.noPick; ballsGroup.add(own); walk.hold = null; skill.mode = null; $('wk-combo').hidden = true; }
  else {
    let best = null;
    for (const b of balls) { if (b.rest > 0.3 || b.m.position.y < 1.0) continue; const d = Math.hypot(b.m.position.x - walk.x, b.m.position.z - walk.z); if (d < (jump ? 3.4 : 2.2) && (!best || d < best.d)) best = { b, d }; }
    if (!best) { toast('要有球才能扣：拿著球按左鍵（扣球），或等隊友把球舉過來時再按'); return; }
    incoming = best.b; balls.splice(balls.indexOf(incoming), 1); if (incoming.room) netGrab();
  }
  const ct = courtAt(walk.x, walk.z, true), sg = ct ? Math.sign(ct.lx) || 1 : 1;
  // 跳扣：沿著你面向的方向助跑（最多 2.2 m，不跨過網）；站著扣不助跑
  const dir = [-Math.sin(walk.yaw), -Math.cos(walk.yaw)];
  let run = 0;
  if (jump) {
    if (ct) { const r = (ct.c.rot * Math.PI) / 180, toNet = [-sg * Math.cos(r), sg * Math.sin(r)], along = dir[0] * toNet[0] + dir[1] * toNet[1]; run = along > 0.2 ? Math.max(0, Math.min(2.2, (Math.abs(ct.lx) - 0.9) / along)) : 1.2; }
    else run = 1.2;
  }
  walk.target = null; targetMark.visible = false; walk.jump = null;
  const ball = own || incoming.m; delete ball.userData.ball;
  walk.spike = { t: 0, jump: !!jump, ct, sg, dir, x0: walk.x, z0: walk.z, run, hit: false, ball, from: ball.position.clone(), self: !!own, hitT: jump ? 1.0 : 0.5, endT: jump ? 1.7 : 0.95 };
  hands.visible = true; pose = 'cock';
}
function updateSpike(dt) {
  const s = walk.spike; s.t += dt; const t = s.t;
  let eye = EYE;
  if (s.jump) {
    // 助跑 0–0.45s、蹲 0.45–0.65、跳 0.65–1.0、擊球 1.0、落地 1.0–1.45、站穩 1.7
    const runP = ease(clamp(t / 0.45, 0, 1));
    const nx = s.x0 + s.dir[0] * s.run * runP, nz = s.z0 + s.dir[1] * s.run * runP;
    const ok = !s.ct || (() => { const [nlx] = toLocalOf(s.ct.c, nx, nz); return Math.sign(nlx) === s.sg && Math.abs(nlx) > 0.5; })();
    if (ok) [walk.x, walk.z] = collide(nx, nz);
    if (t < 0.45) eye = EYE + Math.sin(t * 20) * 0.02;
    else if (t < 0.65) eye = EYE - 0.32 * ease((t - 0.45) / 0.2);
    else if (t < 1.0) eye = EYE - 0.32 + 1.05 * Math.sin(((t - 0.65) / 0.35) * Math.PI / 2);
    else if (t < 1.45) eye = EYE + 0.73 - 0.73 * ((t - 1.0) / 0.45) ** 2 - 0.12 * Math.max(0, (t - 1.35) / 0.1);
    else eye = EYE - 0.12 * (1 - ease((t - 1.45) / 0.25));
    walk.pitch = t < 0.45 ? 0.05 : t < 1.0 ? 0.05 + 0.4 * ease((t - 0.45) / 0.55) : 0.45 - 0.75 * ease(Math.min(1, (t - 1.0) / 0.4));
  } else {
    // 站著扣：拉弓（0–0.45s）、揮臂擊球（0.5s）、收手
    eye = EYE - 0.04 * Math.sin(clamp(t / s.endT, 0, 1) * Math.PI);
    walk.pitch += ((t < s.hitT ? 0.3 : -0.1) - walk.pitch) * (1 - Math.exp(-dt * 8));
  }
  // 擊球點跟著你現在面向的方向（還沒打到之前都可以用滑鼠微調）
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  const reachY = s.jump ? EYE + 0.73 + 0.55 : EYE + 0.62;
  const hitP = new THREE.Vector3(walk.x + fx * 0.45, reachY, walk.z + fz * 0.45);
  // 球：自己的球從手上往前上方拋；隊友舉來的球從它現在的位置飄到擊球點
  if (s.ball && !s.hit) {
    const p = clamp(t / s.hitT, 0, 1), arc = Math.sin(p * Math.PI) * (s.self ? (s.jump ? 1.6 : 0.9) : 0.5);
    s.ball.position.lerpVectors(s.from, hitP, p); s.ball.position.y += arc; s.ball.rotation.x += dt * 8;
  }
  pose = t < s.hitT - 0.02 ? 'cock' : 'swing';
  if (t >= s.hitT && !s.hit) {
    s.hit = true;
    // 落點＝你面向的那條線：面向對面就落在網後（跳扣 4～7 m、站著扣 5～8 m），面向別處就照方向往前；瞄出界就是出界
    let tx = walk.x + fx * (s.jump ? 6 : 8), tz = walk.z + fz * (s.jump ? 6 : 8);
    const c = s.ct && s.ct.c;
    if (c) {
      const [lx, lz] = toLocalOf(c, walk.x, walk.z), [ax, az] = toLocalOf(c, walk.x + fx, walk.z + fz), dlx = ax - lx, dlz = az - lz;
      const depth = s.jump ? 4 + Math.random() * 3 : 5 + Math.random() * 3, k = dlx * -s.sg > 0.05 ? (-s.sg * depth - lx) / dlx : 0;
      if (k > 0) [tx, tz] = toWorldOf(c, lx + dlx * k, lz + dlz * k);
    }
    const p0 = s.ball.position.clone(), D = Math.hypot(tx - p0.x, tz - p0.z);
    const v = solveShot(p0, tx, tz, c, s.sg, s.jump ? clamp(D * 0.05, 0.3, 0.7) : clamp(D * 0.07, 0.5, 1.0));
    s.ball.userData.ball = { m: s.ball, v, rest: 0, spike: c ? { c, sg: s.sg } : null }; balls.push(s.ball.userData.ball);
    if (NET.on) netBallHit(s.ball.userData.ball, s.jump ? 'spike' : 'hit');
    recHit({ x: p0.x, y: p0.y, z: p0.z, v: v.length(), by: NET.me || 'me', kind: s.jump ? 'spike' : 'hit' });
    while (balls.length > 8) { const old = balls.shift(); ballsGroup.remove(old.m); }
    toast(s.jump ? '跳起來扣——！' : '扣！');
  }
  camera.position.set(walk.x, eye, walk.z);
  camera.rotation.order = 'YXZ'; camera.rotation.set(walk.pitch, walk.yaw, 0);
  if (t > s.endT) { walk.spike = null; hands.visible = !!walk.hold; pose = 'hold'; if (s.jump) walk.pitch = -0.04; }
}
// ---- 跳（空白鍵）：原地或邊走邊跳，0.6 秒、最高 0.5 m；跳起來時按 R 就是跳扣
function startJump() {
  if (walk.emote?.keyframes) return; if (walk.jump || walk.spike || walk.sit || walk.serve || walk.paused) return; walk.jump = { t: 0 }; }
function jumpY(dt) { const y = vbAirStep(dt); if (typeof jumpEase === 'function') jumpEase(dt, y); return y; }
// 2027-01-01 起跳離地那一格，鏡頭從蹲低（-13 公分）一格彈回 0 → 畫面單獨跳一下。判定、送出去的高度照舊，只有畫的那一下加 walk.jv（第三人稱 tpBegin、第一人稱 fpbAfter）：
//   蹲到底（0.07 秒）就開始越推越快，一路推到離地那一格（中間不停，不然會變成頓一下），剩下的在離地後 0.3 秒內補完（補太快會超過起跳本來的速度，又變成跳一下）
const JV = { jp: null, t: 9, from: 0 };
const jumpPush = (t) => Math.min(0.06, 24 * Math.max(0, t - 0.07) ** 2);
function jumpEase(dt, y) {
  const jp = walk.jumpPrep;
  if (jp) { JV.jp = jp; walk.jv = jumpPush(jp.t); JV.from = y + walk.jv; return; }
  if (JV.jp) { if (walk.air) JV.from = jumpPush(JV.jp.t) - 0.13; JV.jp = null; JV.t = 0; } else if (JV.t < 0.3) JV.t += dt;   // 剛離地（或起跳前被打斷）：從畫面現在的高度接著走
  const u = Math.min(1, JV.t / 0.3); walk.jv = u < 1 ? JV.from * (1 - u * u * (3 - 2 * u)) : 0;
}
// ---- 伸手：右手（洗手是兩手）伸向看著的地方，手上可以拿著東西；手到了才觸發效果
let reachState = null;
const OFF_L = { e: [-0.3, -0.9, 0.05], w: [-0.25, -0.95, -0.1], f: [0, 0, -1], n: [0, 1, 0], c: 0.5 };
const OFF_R = { e: [0.3, -0.9, 0.05], w: [0.25, -0.95, -0.1], f: [0, 0, -1], n: [0, 1, 0], c: 0.5 };
function reach(worldPoint, fn, opt = {}) {
  if (reachState || walk.hold) { fn(); return; }
  camera.updateMatrixWorld(true);
  const local = hands.worldToLocal(worldPoint.clone());
  const armFor = (sx) => {
    const sh = new THREE.Vector3(0.2 * sx, -0.3, 0.05), dir = local.clone().add(new THREE.Vector3(0.05 * sx * (opt.both ? 1 : 0), 0, 0)).sub(sh);
    const L = Math.min(dir.length(), 0.6); dir.normalize();
    const w = sh.clone().addScaledVector(dir, L), e = sh.clone().addScaledVector(dir, L * 0.42).add(new THREE.Vector3(0.07 * sx, -0.06, 0));
    return { e: e.toArray(), w: w.toArray(), f: dir.clone().add(new THREE.Vector3(0, -0.15, 0)).toArray(), n: opt.wash ? [0, 1, 0] : [-sx, 0.2, 0], c: opt.prop ? 0.9 : 0.35 };
  };
  POSE.reach = { L: opt.both ? armFor(-1) : OFF_L, R: armFor(1), ball: [0, 0, 0] };
  POSE.rest = { L: OFF_L, R: OFF_R, ball: [0, 0, 0] };
  pose = 'rest'; applyPose(0, true); hands.visible = true; pose = 'reach';
  if (opt.prop) { opt.prop.position.set(0, 0.05, 0.12); armR.hand.add(opt.prop); }
  reachState = { t: 0, fn, fired: false, opt };
}
function updateReach(dt) {
  const r = reachState; r.t += dt;
  if (r.opt.wash && r.t > 0.3 && r.t < 1.5) { const k = Math.sin(r.t * 22) * 0.025; armL.cur && armL.cur.w.add(new THREE.Vector3(k, 0, 0)); armR.cur && armR.cur.w.add(new THREE.Vector3(-k, 0, 0)); }
  if (!r.fired && r.t > 0.32) { r.fired = true; if (r.opt.prop && r.opt.prop.parent === armR.hand && !r.opt.keepProp) armR.hand.remove(r.opt.prop); r.fn(); }
  const back = r.opt.wash ? 1.6 : 0.6;
  if (r.t > back) pose = walk.hold ? 'hold' : 'rest';
  if (r.t > back + 0.35) { reachState = null; if (r.opt.prop && r.opt.prop.parent) r.opt.prop.parent.remove(r.opt.prop); pose = skill.mode || 'hold'; if (!walk.hold) hands.visible = false; }
}
// 手上的小東西
function trashProp(slot) {
  if (slot === 2) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.18, 14), new THREE.MeshStandardMaterial({ color: '#CFE8F2', transparent: true, opacity: 0.55, roughness: 0.1 })); b.rotation.x = Math.PI / 2; g.add(b); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 10), mat('#2F5FA8')); cap.rotation.x = Math.PI / 2; cap.position.z = 0.1; g.add(cap); return g; }
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), mat(slot === 1 ? '#F4F4F0' : '#8E9399', { roughness: 0.95, flatShading: true })); m.scale.set(1, 0.85, 1.1); return m;
}
function bagProp() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), mat('#22304A', { roughness: 0.8 })); g.add(b); return g; }
function bottleProp() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 14), new THREE.MeshStandardMaterial({ color: '#BFE3F2', transparent: true, opacity: 0.45 })); g.add(b); const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.03, 12), mat('#22304A')); c2.position.y = 0.1; g.add(c2); return g; }
// ---- 分類回收桶：一般垃圾／紙類／瓶罐，丟進點到的那一格
function binSlot(it, point) { const { w } = sizeOf(it); return point ? clamp(Math.floor((toLocalOf(it, point.x, point.z)[0] + w / 2) / (w / 3)), 0, 2) : 0; }
function throwTrash(it, point) {
  const slot = binSlot(it, point), { w } = sizeOf(it), names = ['一般垃圾', '紙類', '瓶罐'];
  const [x, z] = toWorldOf(it, -w / 3 + slot * (w / 3), 0);
  const from = new THREE.Vector3(); armR.hand.getWorldPosition(from);
  const m = trashProp(slot); m.position.copy(from); ballsGroup.add(m);
  const to = new THREE.Vector3(x, 0.82, z);
  tween(0.4, (p) => { m.position.lerpVectors(from, to, p); m.position.y += Math.sin(p * Math.PI) * 0.25; m.rotation.x += 0.2; }, () => { tween(0.2, (p) => { m.position.y = 0.82 - 0.3 * p; }, () => ballsGroup.remove(m)); });
  toast(`丟進「${names[slot]}」了${slot === 2 ? '（瓶罐要先倒乾淨）' : ''}`);
}
// ---- 洗手：水龍頭流水、兩手搓一搓
function washHands(it, point) {
  const { w } = sizeOf(it), lx = point ? clamp(toLocalOf(it, point.x, point.z)[0], -w / 2 + 0.2, w / 2 - 0.2) : 0;
  const [x, z] = toWorldOf(it, lx, 0.06);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.14, 10), new THREE.MeshStandardMaterial({ color: '#BFE3F2', transparent: true, opacity: 0.65, roughness: 0.05 }));
  stream.position.set(x, 1.0, z); ballsGroup.add(stream);
  tween(1.3, (p) => { stream.scale.x = stream.scale.z = 1 + Math.sin(p * 60) * 0.15; }, () => { ballsGroup.remove(stream); toast('洗好手了，記得擦乾再拿球'); });
}
// ---- 冷氣涼風：出風口吹出一串淡藍色的點，慢慢散開淡掉（開著才有）
const winds = new Map();
const windTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
function addWind(it) {
  if (winds.has(it.id) || walk.off.has(it.id)) return;
  const { w, d } = sizeOf(it), def = CAT[it.type], N = 140;
  // 出風口與方向（物件自己的座標）：壁掛冷氣往下前方吹，落地／箱型冷氣從上半部往前吹
  const wall = !!def.wall, y0 = wall ? (def.mountY || 2.4) + 0.05 : it.type === 'packac' ? 1.75 : 1.45;
  const o = wall ? [0, y0, d / 2 + 0.05] : [0, y0, -d / 2 - 0.05], dir = wall ? [0, -0.55, 0.84] : [0, -0.12, -1];
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), seed = [];
  for (let i = 0; i < N; i++) seed.push({ t: fxRandom(), x: (fxRandom() - 0.5) * w * 0.85, y: (fxRandom() - 0.5) * 0.12, sp: 0.7 + fxRandom() * 0.6 });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: windTex, color: '#B9E4FF', size: 0.09, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  const g = new THREE.Group(); g.position.set(it.x, 0, it.z); g.rotation.y = (it.rot * Math.PI) / 180; g.add(pts); scene.add(g);
  pts.frustumCulled = false;
  winds.set(it.id, { g, pts, seed, o, dir, len: wall ? 2.6 : 3.2 });
}
function removeWind(id) { const wd = winds.get(id); if (!wd) return; scene.remove(wd.g); wd.pts.geometry.dispose(); winds.delete(id); }
function updateWind(dt) {
  for (const wd of winds.values()) {
    const a = wd.pts.geometry.attributes.position;
    wd.seed.forEach((s0, i) => {
      s0.t += dt * 0.45 * s0.sp; if (s0.t > 1) s0.t -= 1;
      const L = s0.t * wd.len, spread = 1 + s0.t * 1.6;
      a.setXYZ(i, wd.o[0] + s0.x * spread + wd.dir[0] * L, wd.o[1] + s0.y * spread + wd.dir[1] * L - 0.25 * s0.t * s0.t, wd.o[2] + wd.dir[2] * L);
    });
    a.needsUpdate = true;
  }
}
// ---- 發球瞄準：轉頭左右＝方向；遠近＝電腦滾輪、手機上下拖（12-16 起手機也不再用抬頭：抬頭越高圈越往下沉，被手上的球擋住）；拿著球時對面場上畫一個圈（黃＝場內、灰＝出界）
// 12-29 使用者看朋友玩：「他是發球發超遠」「而且只有他」：遠近會記到下一球，以前每次往上滑、觸控板每滑一下都再加遠，最遠到 9.6（底線是 9）→ 推到底之後每一球都瞄在界外
//   現在最遠停在場內；手指小滑不算；滾輪照滾的量算。上一次的遠近照舊記著
const SRV_D = { lo: 2.5, hi: 8.7, dead: 14, px: 0.015, notch: 0.25, burst: 0.5, at: 0, sum: 0 };
const srvDepth = (v) => (VB.aimDepth = clamp(v, SRV_D.lo, SRV_D.hi));
const srvDrag = (from, dy) => srvDepth(from - Math.sign(dy) * Math.max(0, Math.abs(dy) - SRV_D.dead) * SRV_D.px);   // from＝這一下開始時的遠近；往上拖＝遠
function srvWheel(e, now = performance.now()) {   // 滑鼠滾一格＝0.25 公尺；觸控板一連串小事件照量加，一次滑動最多 0.5 公尺
  const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode ? 100 : 1); if (!d) return;
  if (Math.abs(d) >= 50) { srvDepth((VB.aimDepth ?? 6) - Math.sign(d) * SRV_D.notch * clamp(Math.round(Math.abs(d) / 100), 1, 3)); return; }
  if (now - SRV_D.at > 200) SRV_D.sum = 0; SRV_D.at = now;
  const s = clamp(SRV_D.sum - d / 100 * SRV_D.notch, -SRV_D.burst, SRV_D.burst); srvDepth((VB.aimDepth ?? 6) + s - SRV_D.sum); SRV_D.sum = s;
}
function vbServeAim() {
  let court = null, sg = 1, lx = 0, lz = 0;
  for (const c of vbNetCourts()) { const [x, z] = toLocalOf(c, walk.x, walk.z); if (Math.abs(x) > 14 || Math.abs(z) > 7) continue; court = c; sg = Math.sign(x) || 1; lx = x; lz = z; break; }
  if (!court) return null;
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), [ax, az] = toLocalOf(court, walk.x + fx, walk.z + fz), dlx = ax - lx, dlz = az - lz;
  if (dlx * -sg < 0.05) return null;   // 沒有面向對面
  // 深淺：電腦用滑鼠滾輪（每格 25 cm）、手機按住「扣」上下拖，離網 2.5～8.7 m（SRV_D）
  const depth = VB.aimDepth ?? 6, k = (-sg * depth - lx) / dlx, tlz = lz + dlz * k, [tx, tz] = toWorldOf(court, -sg * depth, tlz);
  // 球要從兩根標誌桿中間過網：直線路徑在網子那裡的位置超過 ±4.5 m＝從標誌桿外過網（犯規）
  const kz = (0 - lx) / (-sg * depth - lx), netZ = lz + (tlz - lz) * kz, ant = Math.abs(netZ) > 4.5 - BALL_R;
  return { court, sg, tx, tz, depth, tlz, ant, inside: depth <= 9 && Math.abs(tlz) <= 4.5 && !ant };
}
// ---- 發球落點標誌的圖（畫在 canvas 上，做一次就快取起來）；ok＝界內（球黃／橘紅），否則灰色
const AIM_C = { ink: '#101723', cream: '#FFF4DF', sun: '#FFB81C', clay: '#D8583A', grey: '#9AA4B2', greyD: '#5E6A7A' }, AIM_TEX = {};
function vbAimTex(ok) {
  const id = 'deco' + +ok; if (AIM_TEX[id]) return AIM_TEX[id];
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), C = S / 2, main = ok ? AIM_C.sun : AIM_C.grey;
  // 2026-12-06 使用者：不用那麼大，只要瞄準圈就好 → 只留一圈（米白邊＋墨黑框＋球黃）＋四個往外的刻度＋靶心
  const band = (r, wd, col) => { c.beginPath(); c.arc(C, C, r, 0, Math.PI * 2); c.lineWidth = wd; c.strokeStyle = col; c.stroke(); };
  c.beginPath(); c.arc(C, C, 160, 0, Math.PI * 2); c.fillStyle = 'rgba(16,23,35,.34)'; c.fill();   // 圈內壓暗一點（球場本身是橘紅／藍，靶心才跳得出來）
  band(160, 50, AIM_C.cream); band(160, 36, AIM_C.ink); band(160, 22, main);   // 12-06 使用者：顏色要明顯一點 → 線加粗
  c.lineCap = 'round';   // 四個刻度：從圈往外，米白底＋墨黑
  for (const [wd, col] of [[34, AIM_C.cream], [20, AIM_C.ink]]) for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2, x = Math.cos(t), y = Math.sin(t); c.beginPath(); c.moveTo(C + x * 118, C + y * 118); c.lineTo(C + x * 232, C + y * 232); c.lineWidth = wd; c.strokeStyle = col; c.stroke(); }
  band(160, 22, main);   // 刻度壓在圈上的地方補回主色，圈看起來是連續的
  c.beginPath(); c.arc(C, C, 60, 0, Math.PI * 2); c.fillStyle = AIM_C.cream; c.fill();   // 靶心：米白邊＋墨黑框＋主色＋墨黑中心點
  c.beginPath(); c.arc(C, C, 49, 0, Math.PI * 2); c.fillStyle = AIM_C.ink; c.fill();
  c.beginPath(); c.arc(C, C, 38, 0, Math.PI * 2); c.fillStyle = main; c.fill();
  c.beginPath(); c.arc(C, C, 12, 0, Math.PI * 2); c.fillStyle = AIM_C.ink; c.fill();
  const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return (AIM_TEX[id] = t);
}
function vbAimRipple(ok) {   // 往外擴散的光圈（米白＋主色細圈），一直從靶心往外散開、變淡，讓落點更顯眼
  const id = 'ripple' + +ok; if (AIM_TEX[id]) return AIM_TEX[id];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), C = S / 2;
  c.beginPath(); c.arc(C, C, 112, 0, Math.PI * 2); c.lineWidth = 14; c.strokeStyle = AIM_C.cream; c.stroke();
  c.beginPath(); c.arc(C, C, 112, 0, Math.PI * 2); c.lineWidth = 7; c.strokeStyle = ok ? AIM_C.sun : AIM_C.grey; c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return (AIM_TEX[id] = t);
}
function vbAimMake() {
  if (VB.aim) return VB.aim;
  const g = new THREE.Group(), deco = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: vbAimTex(true), transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO }));
  deco.rotation.x = -Math.PI / 2; deco.renderOrder = 3; deco.userData.deco = true; g.add(deco);
  const rip = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshBasicMaterial({ map: vbAimRipple(true), transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, ...FLOOR_PO }));
  rip.rotation.x = -Math.PI / 2; rip.renderOrder = 2; rip.userData.rip = true; g.add(rip);
  g.visible = false; scene.add(g); return (VB.aim = g);
}
// 拿著球在發球區：鏡頭自己轉到看得到落點圈的高度（圈在畫面中間偏上、手上的球上面——以前圈在正中間，剛好被球頂擋住），自己轉視角 0.7 秒內不搶
function vbServeView(a) {
  // 12-23 使用者「選發球位置後拋球的時候會把視角壓低，拋出去又抬頭看，影響流暢度」：蓄力拋球中不轉；這顆球拿到之後自己動過視角也不再轉回去
  if (!a || !walk.hold || walk.air || walk.tossChg) return;
  if (VB.svBall !== walk.hold) { VB.svBall = walk.hold; VB.svAt = performance.now(); }
  if ((walk.lookT || 0) > VB.svAt || performance.now() - (walk.lookT || 0) < 700) return;
  const d = Math.hypot(a.tx - camera.position.x, a.tz - camera.position.z), want = -Math.atan2(camera.position.y, d) - 0.12;
  walk.pitch += (want - walk.pitch) * 0.12;
}
// 12-16 從底線看過去，地上的圈幾乎平躺（畫面上只剩 1～2 像素高、遠一點就看不到）：視線太斜時把圈往玩家那邊微微立起（最多立到 20 度視角），
//   靠玩家那一邊還貼著地板；使用者不要看板、空中箭頭，所以只是斜一點，從發球的人看起來還是地上的圈。o＝平放的圈（子物件或自己轉 -90 度）
function vbTiltToCam(o, x, z, r, y0, flat = 0) {
  const dx = camera.position.x - x, dz = camera.position.z - z, a = Math.max(0, 0.35 - Math.atan2(camera.position.y - y0, Math.hypot(dx, dz)));
  o.rotation.order = 'YXZ'; o.rotation.set(flat + a, Math.atan2(dx, dz), 0); o.position.y = y0 + r * Math.sin(a);
}
// 拿到球的前 2 秒，落點圈旁邊閃一句怎麼調遠近（一頁最多 3 次）
function vbAimHint(a) {
  let el = $('aim-hint'); const now = performance.now();
  if (a && walk.hold && VB.aimHintBall !== walk.hold && (VB.aimHintN || 0) < 3) { VB.aimHintBall = walk.hold; VB.aimHintN = (VB.aimHintN || 0) + 1; VB.aimHintT = now; }
  const tip = a && typeof srtTip === 'function' ? srtTip() : '', on = tip || a && walk.hold && now - (VB.aimHintT || 0) < 2000, s = !on ? null : tip ? { x: innerWidth * 0.64, y: innerHeight * 0.66 } : vbScreen(new THREE.Vector3(a.tx, 0.3, a.tz));   // 發球拋出後：抬頭看球時落點不在畫面裡，字固定放在人的右邊（球一直在中間那一條上下，不會擋到）
  if (!s) { if (el) el.style.opacity = '0'; return; }
  if (!el) { el = document.createElement('div'); el.id = 'aim-hint'; el.style.cssText = 'position:absolute;z-index:31;pointer-events:none;transform:translate(-50%,-150%);font:900 15px/1.2 "Noto Sans TC",sans-serif;color:#FFB81C;text-shadow:2px 2px 0 #101723;white-space:nowrap;transition:opacity .3s'; $('walk-ui').appendChild(el); }
  el.textContent = tip || (coarse() || document.body.classList.contains('touch-ui') ? '上下拖：遠／近' : '滾輪：遠／近'); el.style.fontSize = tip ? '22px' : '15px'; el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; el.style.opacity = '1';
}
function vbAimRing() {
  vbTossHud();   // 發球蓄力條（每一格更新）
  if (typeof vbSpikeAim === 'function') vbSpikeAim();   // 12-19 扣球空中瞄準圈（11-z-spike-aim.js）
  const show = !RP.on && (walk.hold || (walk.jserve && !walk.jserve.hit) || (walk.serve && !walk.serve.hit)) && (VM.on || vbCourt());
  const a = (typeof okMark === 'function' && okMark()) || (!show ? null : walk.jserve ? walk.jserve.aim : walk.serve ? walk.serve.aim : vbServeAim());
  // 2026-12-06 使用者：落點標誌改成遊戲的海報風（球黃 #FFB81C、米白 #FFF4DF、墨黑 #101723）；後來說不要看板、不要空中箭頭，只要地上的瞄準圈、顏色明顯一點
  //   地上＝瞄準圈（米白邊＋墨黑框＋粗球黃圈、四個刻度、球黃靶心，慢慢轉、輕輕呼吸）＋一直往外擴散的光圈；出界／標誌桿外＝灰色
  vbAimMake(); vbAimHint(show && a);
  // 12-31 發球改成亮格子（06-z-serve-turn.js）；下面這個圈只剩簡單操作的扣球、舉球在用
  const srv = !!(show && a && a.court); srvGrid(srv ? a : null);
  VB.aim.visible = !!a && !srv; if (!a) return;
  if (show && walk.hold) vbServeView(a);
  if (srv) return;
  const ok = a.inside;
  VB.aim.position.set(a.tx, 0.025, a.tz);
  const deco = VB.aim.children.find((m) => m.userData.deco), rip = VB.aim.children.find((m) => m.userData.rip);
  if (VB.aimOk !== ok) { VB.aimOk = ok; deco.material.map = vbAimTex(ok); rip.material.map = vbAimRipple(ok); deco.material.needsUpdate = rip.material.needsUpdate = true; }
  const now = performance.now(), k = clamp(Math.hypot(camera.position.x - a.tx, camera.position.z - a.tz) / 4.5, 1, 4), s = (1 + (k - 1) * 0.7) * (a.big || 1);   // 遠的時候放大（從底線看過去很扁、很小）（從底線看過去很扁）
  deco.rotation.z = now / 2600; deco.scale.setScalar(s * (1 + 0.035 * Math.sin(now / 260)));
  vbTiltToCam(VB.aim, a.tx, a.tz, 0.55 * s, 0.025);   // 12-16 視線太斜時微微立起，不然從底線看不到
  const ph = (now / 1100) % 1; rip.scale.setScalar(s * (0.7 + ph * 1.1)); rip.material.opacity = 0.9 * (1 - ph) * (1 - ph);   // 1.1 秒一次，從圈內往外散開變淡
}
// 給落點、球速、重力（上旋球下墜快＝重力大）：找出手速度剛好是 spd 的拋物線；過不了網就放慢拉高
function serveVel(p, tx, tz, spd, g, court, sg, margin = 0.12) {
  const V = (T) => new THREE.Vector3((tx - p.x) / T, (BALL_R - p.y) / T + 0.5 * g * T, (tz - p.z) / T);
  // 球速最慢的那條拋物線（Tmin）；要求的球速比它快，就在 Tmin 左邊（比較平、比較快）找剛好的
  let a = 0.12, c = 4; for (let i = 0; i < 40; i++) { const m1 = a + (c - a) / 3, m2 = c - (c - a) / 3; if (V(m1).length() < V(m2).length()) c = m2; else a = m1; }
  const Tmin = (a + c) / 2; let T = Tmin;
  if (V(Tmin).length() < spd) { let lo = 0.08, hi = Tmin; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (V(m).length() > spd) lo = m; else hi = m; } T = hi; }
  const clear = (v) => { if (!court) return true; const [l0] = toLocalOf(court, p.x, p.z), [l1] = toLocalOf(court, tx, tz); if (Math.sign(l0) === Math.sign(l1)) return true; const t = (l0 / (l0 - l1)) * T; return p.y + v.y * t - 0.5 * g * t * t > NETS[state.net].h + BALL_R + margin; };
  let v = V(T); for (let i = 0; i < 40 && !clear(v); i++) { T += 0.03; v = V(T); }
  return v;
}
// 2026-12-14 使用者「發出去球速感覺都差不多，拋的高度、跳的高度、打的時機、力道的準度都要有影響」
//   以前：球速一快就會掛網，程式自動把球放慢到過得了網 → 瞄 6 m 深時不管打多好都是約 18 m/s。
//   現在：四件事算出「打得多好」P（0～1）→ 球速 16～29.5 m/s；打得越好上旋越強（下墜越快），快球才壓得進場內
const JSV = { lo: 16, span: 13.5, pow: 2, w: { toss: 0.15, high: 0.25, time: 0.3, chg: 0.3 }, gLo: 14.3, gHi: 26 };
function jumpServePower(i) {   // i＝{ toss 拋多高 0～1, y 擊球點高度, early 手比球早到幾秒, q 球離手多近 0.3～1, C 蓄力 }
  const z = i.C ? i.C.zone : 'mid', f = {
    toss: clamp(i.toss ?? 0.5, 0, 1),
    high: clamp((i.y - 2.7) / 1.2, 0, 1),   // 站著跳約 3.2 m、全速助跑跳約 3.9 m 以上
    time: Math.min(clamp(1 - ((i.early || 0) - 0.12) / 0.33, 0, 1), clamp((i.q - 0.3) / 0.65, 0, 1)),
    chg: z === 'sweet' || z === 'super' ? 1 : z === 'late' ? 0.8 : z === 'over' ? 0.7 : clamp(0.15 + 0.6 * ((i.C ? i.C.pw : 0.8) - 0.62) / 0.33, 0.15, 0.75),
  };
  const P = f.toss * JSV.w.toss + f.high * JSV.w.high + f.time * JSV.w.time + f.chg * JSV.w.chg;
  return { P, f, spd: JSV.lo + JSV.span * Math.pow(P, JSV.pow), zone: z };
}
// 跳發的球路：先加上旋（下墜）讓快球過得了網又進得了場，加到底還是不行才放慢。
//   使用者 12-14「為了發短球而掛網」：瞄得很短又全力打、時機沒抓準＝上旋不夠，球真的會掉在網子上（回傳 net＝少了多少高度）
function jumpServeVel(p, tx, tz, J, court, sg) {
  let g = JSV.gLo, v = null; const top = JSV.gLo + (JSV.gHi - JSV.gLo) * (0.35 + 0.65 * J.P);
  for (; ; g = Math.min(top, g + 0.7)) { v = serveVel(p, tx, tz, J.spd, g, court, sg, 0.08); if (v.length() > J.spd - 0.4 || g >= top) break; }
  const swing = JSV.lo + JSV.span * J.f.chg, lack = (swing - v.length()) / swing - (J.zone === 'over' ? 0.18 : 0.25), short = court ? clamp((5.8 - Math.abs(toLocalOf(court, tx, tz)[0])) / 0.8, 0, 1) : 0 /* 只有瞄短（離網 5.8 m 以內）才會掛 */, drop = lack > 0 ? short * Math.min(0.6, lack * 5 * (1 - J.f.time) + (J.zone === 'over' ? lack * 1.5 : 0)) : 0;
  let net = false;
  if (drop > 0.02) { const [l0] = toLocalOf(court, p.x, p.z), [l1] = toLocalOf(court, tx, tz); if (Math.sign(l0) !== Math.sign(l1)) { const t = Math.abs(l0 / (l0 - l1)) * Math.hypot(tx - p.x, tz - p.z) / (Math.hypot(v.x, v.z) || 1); v.y -= drop / Math.max(0.1, t); net = p.y + v.y * t - 0.5 * g * t * t < NETS[state.net].h + BALL_R; } }
  return { v, g, drop, net };
}
// 飄球出手前先算它會飄到哪，把方向和高度修回來（使用者 12-29「飄球都在完美時機打了卻還飄去界外或掛網」：以前瞄的時候沒算晃動，打得越完美晃越兇、越容易失誤）
//   空中怎麼晃完全不變，只有起始方向和高度不一樣：落在瞄準點、過網至少高 15 公分、從兩根標誌桿中間過。晃到標誌桿外面的那種換一種晃法
function serveFloatPath(p, v, F, court) {
  const S = { x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, T: F.t }, b = { float: F }, h = 1 / 120, l0 = court ? toLocalOf(court, p.x, p.z)[0] : 0; let net = null;
  for (let i = 1; i <= 600; i++) {
    const x0 = S.x, y0 = S.y, z0 = S.z; vbFloatStep(S, b, h);
    if (court && !net) { const [l, z] = toLocalOf(court, S.x, S.z); if (Math.sign(l) !== Math.sign(l0)) net = { t: i * h, y: Math.min(y0, S.y), z }; }
    if (S.y <= BALL_R && S.y < y0) { const k = (y0 - BALL_R) / (y0 - S.y); return { t: (i - 1 + k) * h, x: x0 + (S.x - x0) * k, z: z0 + (S.z - z0) * k, net }; }
  }
  return null;
}
function serveFloatAim(p, v0, F, tx, tz, court) {
  const cross = court && Math.sign(toLocalOf(court, p.x, p.z)[0]) !== Math.sign(toLocalOf(court, tx, tz)[0]), need = NETS[state.net].h + BALL_R + 0.15; let v = v0;
  for (let n = 0; n < 8; n++) {
    if (n) F.ph = Math.random() * 6.3;
    v = v0.clone(); let e = 9, P = null;
    for (let i = 0; i < 12; i++) {
      P = serveFloatPath(p, v, F, court); if (!P) break;
      e = Math.hypot(tx - P.x, tz - P.z); const low = cross ? (P.net ? need - P.net.y : 0.3) : 0; if (e < 0.05 && low <= 0) break;
      if (low > 0) v.y += (low + 0.02) / Math.max(0.15, P.net ? P.net.t : 0.5);
      v.x += (tx - P.x) / P.t; v.z += (tz - P.z) / P.t;
    }
    if (P && e < 0.3 && (!cross || (P.net && P.net.y >= need - 0.02 && Math.abs(P.net.z) < 4.5 - BALL_R - 0.1))) return v;
  }
  return v;
}
// 發球打出去：瞄準點＋誤差（打得越不準誤差越大；跳發最難控、站發最穩）；how＝跳發的拋球高度、手早到多久
function serveLaunch(ball, p0, type, q, aim, chg = null, how = null) {
  const a = aim !== undefined ? aim : vbServeAim(), fwd = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw));   // 沒對著對面時就往前 13 m
  let tx = a ? a.tx : walk.x + fwd.x * 13, tz = a ? a.tz : walk.z + fwd.z * 13;
  // 跳發／跳飄的蓄力（跟扣球同一條）：
  //   跳發：甜蜜點＝很重很快又準；沒對到＝比較慢、落點有偏差（蓄過頭常出界）
  //   跳飄：甜蜜點＝飄得很兇（左右上下亂晃，很難接）；沒對到＝普通的飄球；蓄過頭＝落點亂掉
  //   沒蓄力（手機按鈕）＝中等
  const C = type === 'jump' || type === 'jfloat' ? vbChargeOf(chg == null ? 0.55 : chg) : null, sweet = !!C && C.zone === 'sweet';
  if (C && C.sta > 1) staPay('jserve', C.sta - 1);   // 用力的跳發多耗體力
  const err = (1 - q) * 2.2 + { std: 0.25, float: 0.35, jump: 0.5, jfloat: 0.45 }[type] + (C ? C.err * 1.6 + (sweet ? 0 : 0.3) : 0) + (a && a.turn ? a.turn * SRT.err : 0) /* 轉線轉越多越不準 */; tx += rkGauss() * err * 0.6; tz += rkGauss() * err * 0.6;
  const flt = type === 'float' || type === 'jfloat', good = flt && q >= 0.6 && (type === 'float' || sweet);   /* 飄球打正了（站著的都算、跳飄要停在金色） */
  if (good && a && a.inside) { const [lx, lz] = toLocalOf(a.court, tx, tz); [tx, tz] = toWorldOf(a.court, clamp(lx, -8.8, 8.8), clamp(lz, -4.3 - (a.turn || 0) * 0.25, 4.3 + (a.turn || 0) * 0.25)); }   // 瞄在場內又打正：小誤差也不會把球帶出界
  const J = type === 'jump' ? jumpServePower({ ...(how || {}), y: p0.y, q, C }) : null, jv = J && jumpServeVel(p0, tx, tz, J, a && a.court, a && a.sg);
  const spd = J ? J.spd : { std: 13, float: 12.5, jfloat: 14 + 3 * q }[type], g = J ? jv.g : 9.8;
  const F = flt ? { t: 0, w: 4.5 + Math.random() * 3, ph: Math.random() * 6.3, a: type === 'float' ? 4.5 : !C ? 5 : sweet ? 12 : C.zone === 'over' ? 7 : C.zone === 'light' ? 3.5 : 5 } : null;   // 飄球：沒有旋轉，空中左右上下亂晃（跳飄甜蜜點晃最兇）
  let v = J ? jv.v : serveVel(p0, tx, tz, spd, g, a && a.court, a && a.sg); if (good) v = serveFloatAim(p0, v, F, tx, tz, a && a.court);
  if (window.__gym) window.__gym.lastServe = { type, q: +q.toFixed(2), chg, zone: C && C.zone, spd: +v.length().toFixed(1), want: +spd.toFixed(1), g: +g.toFixed(1), P: J && +J.P.toFixed(2), f: J && J.f, drop: J && +jv.drop.toFixed(2), y: +p0.y.toFixed(2) };
  const b = { m: ball, v, rest: 0, spike: a ? { c: a.court, sg: a.sg } : null, serve: true };
  if (type === 'jump' || type === 'std') { const hv = Math.hypot(v.x, v.z) || 1, sq = typeof q === 'number' ? q : 0.8; b.spinW = new THREE.Vector3(v.z / hv, 0, -v.x / hv).multiplyScalar(type === 'jump' ? 45 + 45 * J.P : 15); }   /* 跳發強上旋、一般發球輕上旋；飄球不轉 */
  if (type === 'jump') b.acc = new THREE.Vector3(0, 9.8 - g, 0);   // 上旋：下墜比一般快（打得越好轉越快、掉越快）
  if (F) b.float = F;
  ball.userData.ball = b; balls.push(b);
  tutEv('serve', { type, zone: C && C.zone }, b);
  if (NET.on) netBallHit(b, 'serve');
  if (VM.on) { b.spike = null; vmOnTouch(b, vmMe(), 'serve'); }
  vbImpact(b, type === 'jump' ? 'spike' : 'serve', J ? 0.4 + 0.7 * J.P : q);
  if ((type === 'jump' || type === 'std') && typeof vbHitStop === 'function') vbHitStop(b, type === 'jump' ? (typeof q === 'number' ? q : 0.8) : 0.4);   /* 12-11 擊中停頓：自己跳發、站發（飄球不停） */
  recHit({ x: p0.x, y: p0.y, z: p0.z, v: v.length(), kind: 'serve' });
  while (balls.length > 8) { const old = balls.shift(); ballsGroup.remove(old.m); }
  const zt = C ? { sweet: '・完美蓄力', over: '・用力過猛', late: '・蓄過頭一點', light: '・輕', mid: '' }[C.zone] : '';
  // 跳發：只說球速；沒打好就說最差的那一項，下一球知道改哪裡
  const why = J && J.P < 0.85 ? Object.entries({ toss: '拋太低', high: '打點太低', time: how && 1 - ((how.early || 0) - 0.12) / 0.33 < (q - 0.3) / 0.65 ? '揮太早' : '離球太遠' /* 跟 jumpServePower 的 time 同一組數：扣比較多的那個 */, chg: J.zone === 'late' || J.zone === 'over' ? '用力過猛' : '力道太輕' }).sort((x, y) => (1 - J.f[y[0]]) * JSV.w[y[0]] - (1 - J.f[x[0]]) * JSV.w[x[0]])[0][1] : '';
  // 12-23 使用者「接扣攔舉不是會出現黃色的字，發球也要有」：跟扣球同一種黃字，第一行時速、第二行一個詞（跳發沒打好＝最該改的那一項）
  //   跳飄（使用者「那飄球的提示呢 本來就不會拋高」）：好壞看有沒有打正、力道有沒有停在金色（金色飄最兇），不寫拋球高低
  const fw = q < 0.6 ? '離球太遠' : !C || chg == null || sweet ? '飄浮球' : C.zone === 'over' || C.zone === 'late' ? '用力過猛' : '力道太輕';
  if (typeof vbPop === 'function') { const kmh = Math.round(v.length() * 3.6); vbPop(`<b class="sp-k">${kmh}</b><small>km/h</small>`, type === 'jump' ? (jv.net ? '太短太大力' : why || '完美跳發') : { std: '站發', float: '飄浮球', jfloat: fw }[type], p0, kmh); }
  toast({ std: '發球！', float: '飄球！', jump: J && (J.P >= 0.85 ? '完美跳發！' : '跳發 ') + Math.round(v.length() * 3.6) + ' km/h' + (jv.net ? '・太短又太大力' : why ? '・' + why : ''), jfloat: (sweet ? '跳飄！飄得很兇' : '跳飄！') + (sweet ? '' : zt) }[type], 1100);
}
// ---- 站發（左鍵）／站飄（右鍵）：左手把球拋到頭前上方，右手拉弓、在最高點附近揮臂
// 發球區：底線後面、兩條邊線延長線之間。比賽中輪到你發球時走不進場內；跳發的起跳也在線後（落地可以在場內）
function vbServeSide() {
  if (VM.on && VM.c) { const team = vmTeamOf(vmMe()); return team < 0 ? null : { c: VM.c, sg: vmSide(team) }; }
  const ct = vbCourt(); return ct ? { c: ct.c, sg: Math.sign(ct.lx) || 1 } : null;
}
function vbServeZone() {
  if (!VM.on || !(walk.hold || walk.serve || (walk.jserve && !walk.jserve.jumped))) return;
  const z = vbServeSide(); if (!z) return;
  const [lx, lz] = toLocalOf(z.c, walk.x, walk.z); if (lx * z.sg >= 9.1 && Math.abs(lz) <= 4.5) return;
  const [x, w] = toWorldOf(z.c, z.sg * Math.max(9.1, lx * z.sg), clamp(lz, -4.5, 4.5)); walk.x = x; walk.z = w;
  if (performance.now() - (walk.szT || 0) > 2500) { walk.szT = performance.now(); toast('發球要站在底線後面（兩條邊線延長線之間）', 1600); }
}
// 站在場內按發球：不行，要先退到底線後面
function vbServeInside() {
  if (!VM.on) return false;   // 練習時哪裡都可以發；開始比賽才照規則
  const z = vbServeSide(); if (!z) return false;
  const [lx, lz] = toLocalOf(z.c, walk.x, walk.z); if (Math.abs(lx) > 14) return false;
  if (lx * z.sg < 9.0) { vmSrvNo('inside'); toast('要退到底線後面才能發球', 1600); return true; }
  if (Math.abs(lz) > 4.5) { vmSrvNo('side'); toast('要站在兩條邊線（標誌桿）延長線之間發球', 1800); return true; }
  return false;
}
function startServe(type = 'std') {
  if (!emoServeGo()) return;
  if (walk.serve || walk.spike || walk.sit) return;
  if (walk.hold && !vmServeOK()) return;
  if (!walk.hold) { toast('先拿一顆球才能發球'); return; }
  if (vbServeInside()) return;
  if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; }
  const p = new THREE.Vector3(); walk.hold.getWorldPosition(p); camera.remove(walk.hold);
  const ball = walk.hold; walk.hold = null; ball.position.copy(p); ball.material = ballMat; ball.visible = true; delete ball.userData.noPick; ballsGroup.add(ball);   // 第三人稱時手上的球被藏起來過，拋出去要讓它看得見
  const fwd = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw));
  const top = new THREE.Vector3(walk.x, EYE + 0.95, walk.z).addScaledVector(fwd, 0.45);
  walk.serve = { t: 0, ball, from: p, top, fwd, hit: false, type, aim: vbServeAim() }; staPay('serve');   // 落點在按下去那一刻就定了（拋球時鏡頭會抬頭，不能再算）
  hands.visible = true; pose = 'cock';
  toast(type === 'float' ? '拋球——（飄球）' : '拋球——');
}
// ---- 跳發／跳飄：拿著球按空白鍵＝拋球（往前上方拋高），自動跑兩步起跳；在空中按左鍵＝跳發（重、上旋下墜）、右鍵＝跳飄（不轉、會飄）
//      球最好打的時候：你跳到最高點、球剛好掉到手的高度（球會發亮）；拋了沒打到＝發球失誤
const JS_REL = 0.42, JS_GO = 0.5, JS_UP = 1.5;   // 跳發：球出手、開始走、起跳的時間（秒）（2026-11-25 使用者：拋高一點、先小碎步再左右左 → 起跳延到 1.5 秒）
function startJumpServe() {
  if (!emoServeGo()) return;
  if (walk.serve || walk.jserve || walk.air || walk.sit || !walk.hold) return;
  if (!vmServeOK()) return;
  if (vbServeInside()) return;
  if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; }
  const p = new THREE.Vector3(); walk.hold.getWorldPosition(p); camera.remove(walk.hold);
  const ball = walk.hold; walk.hold = null; ball.position.copy(p); ball.material = ballMat; ball.visible = true; delete ball.userData.noPick; ballsGroup.add(ball);
  const fwd = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw));
  // 先算好：助跑多遠（比賽中遇到底線就提早停）、0.72 秒起跳、跳到最高點時手在哪；把球拋到那個時間、那個位置
  let appr = 1.15; const zs = VM.on ? vbServeSide() : null;
  if (zs) { const [lx0] = toLocalOf(zs.c, walk.x, walk.z), [lx1] = toLocalOf(zs.c, walk.x + fwd.x, walk.z + fwd.z), dl = (lx1 - lx0) * zs.sg; if (dl < -0.05) appr = clamp((lx0 * zs.sg - 9.12) / -dl, 0, 1.15); }
  const VY = 4.5, tA = JS_UP + VY / JUMP_G, drift = 0.55 * (VY / JUMP_G), fx = fwd.x, fz = fwd.z, ox = walk.x + fx * (appr + drift), oz = walk.z + fz * (appr + drift);
  const hand = new THREE.Vector3(ox + fx * 0.35 - fz * vbHandX(true), EYE + 0.75 + (VY * VY) / (2 * JUMP_G) - 0.05, oz + fz * 0.35 + fx * vbHandX(true));
  // 2026-11-25 照預覽頁：左手先把球帶到身體中線、往正上方高高拋出去（JS_REL 秒出手），拋完看球才助跑
  const rel = new THREE.Vector3(walk.x + fx * 0.28, EYE + 0.5, walk.z + fz * 0.28), tF = tA - JS_REL;
  const v0 = new THREE.Vector3((hand.x - rel.x) / tF, (hand.y - rel.y + 4.9 * tF * tF) / tF, (hand.z - rel.z) / tF);
  walk.jserve = { t: 0, ball, from: rel, p0: p, fwd, v0, appr, vy: VY, hit: false, swung: false, jumped: false, aim: vbServeAim(), tA };
  hands.visible = true; pose = 'toss';   // 先拋球（以前一開始就是拉弓）
  toast('拋球——跳起來在空中按住左鍵（跳發）或右鍵（跳飄）蓄力，放開就打；金色甜蜜點最強', 2200);
}
// 球在手上那一段（u＝0～1）：從拿球的位置先往下沉、再加速往上，離手那一刻的速度剛好接上拋出去的速度（以前是減速到停、球再突然彈出去）。自己、別人、電腦都用這個
const TOSS_SPIN = 24;   // 高拋的轉速（每秒幾弧度，約 4 圈）
function tossCarry(out, p0, p1, v0, u, T) {
  u = clamp(u, 0, 1); const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = 3 * u2 - 2 * u3, c = (u3 - u2) * T;
  return out.set(p0.x * a + p1.x * b + v0.x * c, p0.y * a + p1.y * b + v0.y * c, p0.z * a + p1.z * b + v0.z * c);
}
// 12-31 使用者「確保發球第三人稱 第一人稱去看球都是正常的位置被打出去 如果有那種已經是在腳的高度然後還打出去的就要避免」
//   以前球掉到腰（1.3 公尺）都還打得到；而且球到手邊才發亮，看到亮再按，球正好掉到腰
//   → 球快到手邊前就先亮；球掉到手邊時放慢一點等手（最多約 0.25 秒）；掉到頭以下（比手的高度低 0.47 公尺＝腳底上約 1.9 公尺）就打不到。看別人發球用同一套（13-match-6v6.js peerTossDraw）
const SRV_H = { low: 0.47, v: 1.9, min: 0.25, lead: 0.3, air: 0.14 };   // low＝打得到的最低點（比手低多少）、v＝在手邊掉多快、min＝最慢放到幾成、lead／air＝站著／空中提早幾秒亮
function srvLow(y, hy) { return y < hy - SRV_H.low; }
function srvWait(dy, vy) { return vy < 0 && dy < 0.05 && dy > -SRV_H.low ? clamp(SRV_H.v / -vy, SRV_H.min, 1) : 1; }   // dy＝球比手高多少、vy＝球相對手的速度 → 這一格球走幾成
// 這一格慢下來多少，記在 o.z（秒）、o.zr（走幾成）；t＝離手幾秒、y0＝出手高度。切成小步算，張數低也一樣
function srvLag(o, t, dt, y0, v0, hy, hv, near) {
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; o.z = o.z || 0; o.zr = o.zr ?? 1;
  for (let i = 1; i <= n; i++) { const e = t - dt + i * h - o.z; o.zr += ((near ? srvWait(y0 + v0 * e - 4.9 * e * e - hy, v0 - 9.8 * e - hv) : 1) - o.zr) * (1 - Math.exp(-h * 60)); o.z += h * (1 - o.zr); }
}
function srvHot(b, H, vy, hvy) {   // 該不該發亮：往下掉，再 lead 秒內會掉到手的高度，而且在手邊
  if (vy > 0 || srvLow(b.position.y, H.y) || Math.hypot(b.position.x - H.x, b.position.z - H.z) > 0.9) return false; const d = b.position.y - H.y - 0.05, T = walk.air ? SRV_H.air : SRV_H.lead; return d <= 0 || d + (vy - hvy) * T - 4.9 * T * T <= 0;
}
// 1-1 使用者「但視角要轉得很流暢」：抬頭、放低、拉回前方都順順起步、順順停（記住轉多快，要看的地方突然變了也不會一格甩過去）
//   w＝跟多快（越大越快）：球在手上 6、看球 9、快打到拉回前方 10、打出去以後 8
function srvTurnCam(s, to, w, dt) { [walk.pitch, s.pv] = fpbSpring(walk.pitch, s.pv || 0, to, w, dt); }
function srvCamAfter(s, dt) {   // 打出去以後：以前視線停在打到那一格（轉到一半突然停住）→ 繼續順順轉回前方；玩家自己動視角就交給他，原本在轉的慢慢停
  if (s.camT == null) s.camT = performance.now(); if (walk.lookT > s.camT) s.camMe = true;
  srvTurnCam(s, s.camMe ? walk.pitch + (s.pv || 0) / 14 : 0.12, s.camMe ? 14 : 8, dt);
}
function srvCamEnd(dt) {   // 沒打到、球掉地上：視線接著順順轉回前方 1 秒，這時不自動跟球（11-volley-control.js），不然會一格往下拉；開始做別的動作就不管
  const s = walk.srvC; s.camE = (s.camE || 0) + dt;
  if (s.hit || s.camE > 1 || walk.hold || walk.recv || walk.setAim || walk.setQ || walk.dive || walk.air) walk.srvC = null; else srvCamAfter(s, dt);
}
function updateJumpServe(dt) {
  const s = walk.srvC = walk.jserve; s.t += dt; const t = s.t, b = s.ball; if (typeof srtStep === 'function') srtStep(dt);   /* 拋出後左右轉線 */
  if (!s.hit) {
    const H = vbHand(true), hvy = walk.air ? walk.air.vy : 0, y0 = b.position.y, x0 = b.position.x, z0 = b.position.z;
    if (s.free && t > JS_REL) srvLag(s, t - JS_REL, Math.min(dt, t - JS_REL), s.from.y, s.v0.y, H.y, hvy, Math.hypot(b.position.x - H.x, b.position.z - H.z) < 1);   // 掉到手邊：放慢等手
    const tf = t - JS_REL - (s.z || 0);
    if (tf < 0) tossCarry(b.position, s.p0, s.from, s.v0, t / JS_REL, JS_REL);   // 還沒出手：球在手上，先沉一下再加速往上送
    else b.position.set(s.from.x + s.v0.x * tf, s.from.y + s.v0.y * tf - 4.9 * tf * tf, s.from.z + s.v0.z * tf);
    if (!s.free) b.rotation.y += dt * 4;
    else if (s.spin && tf > 0) b.rotateOnWorldAxis(TOSS_V.set(-s.fwd.z, 0, s.fwd.x), -dt * TOSS_SPIN);   // 單手高拋：離手那一下撥出上旋，轉得很快；矮拋（飄球）完全不轉
    if (s.free && s.auto && !s.jumped && !walk.air && !walk.jumpPrep) {   // 手機：自動助跑、準時起跳
      const A = s.auto;
      if (t >= A.go && t < A.up) { const [ux, uz, sp] = vbTossRun(s, dt), [nx, nz] = collide(walk.x + ux * sp * dt, walk.z + uz * sp * dt); walk.x = nx; walk.z = nz; s.mv = [ux * sp, uz * sp]; }   /* mv＝跑多快：05-walk.js 拿來畫跑步 */
      else if (t >= A.up) {
        walk.air = { y: 0, vy: A.vy, vx: 0, vz: 0, block: false, serve: true, t: 0, arms: true }; staPay('jserve'); hands.visible = true; pose = 'jumpUp';
        if (NET.on) { NET.jp = { s: (NET.jp ? NET.jp.s : 0) + 1, vy: +A.vy.toFixed(2), g: JUMP_G }; NET.forceSt = true; }   // 起跳送一次，別人自己算弧線（跟電腦版的 vbJump 一樣）
        if (walk.chargeArm) { walk.chargeArm = null; walk.chargeArmGround = false; vbChargeStart('jump'); }   // 起跳前就按住「扣」：起跳那一刻開始蓄力
      }
    }
    if (s.free && s.auto && walk.air && !s.swung && t < s.auto.hit - 0.03) { const [ux, uz, sp] = vbTossRun(s, dt); walk.air.vx = ux * sp; walk.air.vz = uz * sp; }   // 帶著跑的速度往前飛，剛好飛到球後面
    if (s.free && !s.jumped && walk.air) s.jumped = true;
    if (s.free && !walk.air) vbServeZone();   // 比賽中起跳前不能踩進場內
    // 拋完看球，JS_GO 秒才開始助跑（左大步 → 右左很快跟上），JS_UP 秒起跳；這樣跳到最高點時球剛好掉到手的高度
    // 每一段走多遠（照腳步：小碎步走一點點、左大步、右大步、左小步併上）；腳踩在地上的時候身體才往前，不會像在地上滑
    const JS_MOVE = [[0.5, 0.86, 0.15], [0.86, 1.12, 0.4], [1.12, 1.34, 0.45], [1.34, 1.5, 0.15]], seg = JS_MOVE.find((m) => t >= m[0] && t < m[1]);
    if (seg && !walk.air && !s.free) { const sp = (s.appr / 1.15) * seg[2] / (seg[1] - seg[0]), [nx, nz] = collide(walk.x + s.fwd.x * sp * dt, walk.z + s.fwd.z * sp * dt); walk.x = nx; walk.z = nz; vbServeZone(); }   // 助跑（距離已經算好，不會超過底線）
    if (!s.free && !s.jumped && t >= JS_UP) { s.jumped = true; walk.air = { y: 0, vy: s.vy, vx: s.fwd.x * 0.55, vz: s.fwd.z * 0.55, block: false, serve: true, t: 0 }; staPay('jserve'); if (walk.chargeArm) { const k2 = walk.chargeArm; walk.chargeArm = null; vbChargeStart(k2); } }
    // 視角（2026-12-02 使用者）：球拋起來就抬頭看球；跳到快到擊球點（剩 0.32 秒）時視線拉回前方。落點在開始時已算好（s.aim），轉視角不影響
    { const left = s.tA - t, back = s.free ? walk.air && s.v0.y - 9.8 * tf < 0 && b.position.y - vbHand(true).y < 1.0 : left < 0.32;
      const up = tf < 0 || s.v0.y > 9.8 * tf;   // 12-23 球在手上、還在往上飛：只往上抬，不先低頭看手上的球
      const el = Math.atan2(b.position.y - camera.position.y, Math.hypot(b.position.x - camera.position.x, b.position.z - camera.position.z)), look = back ? (typeof srtBack === 'function' ? srtBack(el) : 0.12) : Math.max(up ? walk.pitch : 0.1, 0.1, Math.min(1.05, el));
      srvTurnCam(s, look, back ? 10 : tf < 0 ? 6 : 9, dt); }
    // 第一人稱的手（2026-12-06 使用者）：拋球 → 手放下助跑 → 起跳前兩手往後擺 → 起跳往上甩 → 空中拉弓；蓄力、揮臂中不改
    if (s.free) { if (!walk.charge && !walk.swing && !walk.air && !walk.jumpPrep) { if (t < JS_REL + 0.3) pose = s.spin ? 'toss' : 'toss2'; else { pose = 'hold'; hands.visible = false; } } }   // 拋完手放下，自己跑；起跳後擺臂、拉弓照平常
    else if (!walk.charge && !walk.swing) pose = walk.air ? (walk.air.t < 0.2 ? 'jumpUp' : 'cock') : t < JS_REL + 0.3 ? 'toss' : 'jumpBack';
    // 時機提示：球進到手邊就發亮
    b.material = (walk.air || s.free) && tf > 0 && srvHot(b, H, s.v0.y - 9.8 * tf, hvy) ? ballHot : ballMat;
    if (s.pend && y0 > H.y && b.position.y < H.y && tf > 0) { const k = (y0 - H.y) / (y0 - b.position.y); b.position.set(x0 + (b.position.x - x0) * k, H.y, z0 + (b.position.z - z0) * k); }   // 早就按了：剛好在手的高度打到，不會因為張數低多掉半公尺
    if (s.pend && (walk.air || s.free)) { if (b.position.distanceTo(H) <= 1.0 && !srvGndHigh(b, H) && !srvLow(b.position.y, H.y)) { const tp = s.pend.type, pc = s.pend.chg; s.early = s.t - s.pend.t; s.pend = null; jumpServeHit(tp, pc); return; } if (s.v0.y < 9.8 * tf && srvLow(b.position.y, H.y)) { s.pend = null; s.swung = s.why = true; toast(Math.hypot(b.position.x - H.x, b.position.z - H.z) > 0.8 ? '揮空了：球離你太遠' : '按太晚：球掉到頭以下打不到', 2200); } else if (s.auto ? s.t > s.auto.hit + 0.25 + (s.z || 0) : s.t - s.pend.t > (walk.air ? 0.5 : 0.9) + (s.z || 0)) { s.pend = null; s.swung = true; toast('揮空了：等球發亮（掉到手邊）再按', 1500); } }
    if (tf > 0 && b.position.y < 1.0) {   // 拋了沒打到：球掉下去，發球失誤
      const drop = VM.on && !VM.host && NET.on;   /* 12-25 連線：裁判那邊沒有這顆球，放進 balls 下一筆資料就被清掉（球在半空中不見）→ 只畫它掉到地上 */
      b.material = ballMat; const ob = { m: b, v: new THREE.Vector3(s.v0.x, s.v0.y - 9.8 * tf, s.v0.z), rest: 0 };
      if (drop) vmTossMissed(b, s.from, s.v0, tf); else { b.userData.ball = ob; balls.push(ob); }
      walk.jserve = null; hands.visible = false; pose = 'hold'; if (!s.why) toast('拋了沒打到：發球失誤', 1600);   /* 剛說過為什麼就不蓋掉 */
      if (VM.on && VM.host && VM.phase === 'serve') { const team = vmTeamOf(vmMe()); VM.phase = 'rally'; VM.ball = ob; VM.touch = { team, n: 3, last: vmMe(), serve: true }; vmPoint(1 - team, '發球失誤（拋了沒打到）', undefined, vmMe()); }
      else if (drop) NET.tx.publish('vm', { e: 'srvMiss', id: NET.me });
    }
  } else { srvCamAfter(s, dt); if (t > s.hitT + 0.5 && !walk.air) { walk.jserve = null; hands.visible = false; pose = 'hold'; } }
}
// 空中擊球：手離球越近越好（0.3 m 內＝完美）；太遠就揮空（只能揮一次）
// 12-10 使用者選「改擊球點」：站著打發球以前球在 2.6～2.85 m 就打到（人手伸直只到約 2.3 m，畫面上碰不到）→ 站著打要等球掉到手的高度（約 2.4 m）才碰；
//   按早了照樣先記著，球掉下來自動打（站著等比較久，給 0.9 秒）
//   12-10 使用者「四個動作都要用正確部位接觸」：跳發也一樣（以前球在手上方 30～40 cm 就打到，第三人稱跳發跳得比扣球低、手搆不到）→ 空中也等球掉到手的高度
function srvGndHigh(ball, H) { return ball.position.y > H.y + 0.05; }
function jumpServeHit(type, chg = null) {
  const s = walk.jserve; if (!s || s.hit || s.swung || s.wait /* 教學：還沒換過線 */ || (!walk.air && !s.free) || s.t < JS_REL) return;
  if (typeof srtLock === 'function') srtLock();   // 揮手＝落點定住
  const H = vbHand(true), d = s.ball.position.distanceTo(H);
  walk.swing = { t: 0, tip: false, done: true, doneT: 0, prev: null }; pose = 'swing'; hands.visible = true;   // 揮臂動作（12-10：站著打時手原本藏著，第一人稱揮臂看不到手）
  if (d > 1.1 || srvGndHigh(s.ball, H) || srvLow(s.ball.position.y, H.y)) { if (!s.pend) s.pend = { type, t: s.t, chg }; return; }   // 按早了：先不算揮空，0.5 秒內球掉到手邊就自動打（站著打等球掉到手的高度，見 srvGndHigh）
  const q = clamp(1 - (Math.max(0, d - 0.3) / 0.8) * 0.65, 0.3, 1);
  s.hit = true; s.hitT = s.t; s.ball.material = ballMat;
  const kind = s.free ? (walk.air ? (s.spin ? 'jump' : 'jfloat') : 'std') : type === 'float' ? 'jfloat' : 'jump';   // 跳起來打：拋起來會轉＝打出去也轉、不轉＝飄；站著打一律一般發球（12-23 使用者「改成不會飄就是正常發過去」）
  serveLaunch(s.ball, s.ball.position.clone(), kind, q, s.aim, walk.air ? chg : null, { toss: s.k, early: s.early || 0 });
}
// ---- 2026-12-06 使用者：發球改成「蓄力拋球 → 自己助跑、自己起跳 → 空中蓄力打」（取代站發、站飄、自動助跑的跳發）
//   發球區拿著球按住左鍵（或空白鍵；手機按住「扣」）蓄力，放開＝拋球：
//     蓄力不到一半＝雙手往上拋矮球（0.6～1.4 m）、球不轉 → 跳起來打＝跳飄；站著打＝站發（12-23 起不飄）
//     蓄力超過一半＝左手單手高拋（2.4～4.6 m）、球往前轉、往前拋比較遠 → 打出去是上旋（站著打＝站發、跳起來打＝跳發）
//   拋完自己走、按空白鍵起跳，空中按住左鍵蓄力、放開揮臂（跟扣球一樣）；地上按左鍵＝站著打；球掉下去沒打到＝發球失誤
const TOSS = { full: 1.1, spin: 0.5, tap: 0.2 / 1.1 }, TOSS_V = new THREE.Vector3();
function vbTossVal() { const c = walk.tossChg; return c ? Math.min(1, (performance.now() - c.t0) / 1000 / TOSS.full) : 0; }
function vbTossStart(src) {
  if (!emoServeGo()) { vmSrvNo('emote'); return false; }
  if (walk.tossChg || walk.serve || walk.jserve || walk.air || walk.sit || !walk.hold) return false;
  if (!vmServeOK()) return false;
  if (vbServeInside()) return false;
  walk.tossChg = { t0: performance.now(), src }; vbTossHud(); return true;
}
function vbTossRelease(src) {
  const c = walk.tossChg; if (!c || (src && c.src !== src)) return false;
  const v = vbTossVal(); walk.tossChg = null; vbTossHud(true);
  if (walk.hold && !walk.air) tossServe(v);
  return true;
}
let tossRelT = 0;
function vbTossHud(rel = false) {
  const c = walk.tossChg; if (c && (!walk.hold || walk.air || walk.paused || !walk.on)) walk.tossChg = null;
  /* 12-09：蓄力算「正在發球」（裁判不判 8 秒），所以不能一直按著拖時間 → 滿了再 1.5 秒自己拋出去 */
  else if (c && performance.now() - c.t0 > (TOSS.full + 1.5) * 1000) { vbTossRelease(); return; }
  let el = document.getElementById('wk-toss'); if (!el && !walk.tossChg) return;
  if (!el) {
    // 2026-12-23 使用者「發球是不是也要改成跟這一樣好看」：跟攻擊蓄力條（#wk-chg）同一套外觀，樣式在 style.css 的 .wk-toss／.cg-*
    el = document.createElement('div'); el.id = 'wk-toss'; el.className = 'wk-toss'; el.setAttribute('aria-hidden', 'true');
    const cut = (x) => (x * 100).toFixed(1) + '%';
    el.innerHTML = `<div class="cg-a"><em class="cg-t">拋法</em><div class="cg-b"><b></b><i class="ts" style="bottom:${cut(TOSS.spin)};top:0"></i><i class="tf" style="bottom:${cut(TOSS.tap)};height:${cut(TOSS.spin - TOSS.tap)}"></i></div>`
      + `<em class="c-spin" style="bottom:calc(${cut((1 + TOSS.spin) / 2)} - 12px)">高拋・旋</em><em class="c-float" style="bottom:calc(${cut((TOSS.tap + TOSS.spin) / 2)} - 12px)">矮拋・飄</em><em class="c-tap" style="bottom:calc(${cut(TOSS.tap / 2)} - 12px)">原地拋</em></div>`;   /* 12-16：跟空中的力道條分開——這條只決定怎麼拋 */
    ($('wk-chg')?.parentElement || document.body).appendChild(el);
  }
  if (!walk.tossChg) {   // 放開：停在那一格 0.38 秒再收掉；其他情況（球被收走、暫停）馬上收
    if (rel && !el.hidden) { el.classList.add('rel'); clearTimeout(tossRelT); tossRelT = setTimeout(() => { el.classList.remove('rel'); if (!walk.tossChg) el.hidden = true; }, 380); }
    else if (!el.classList.contains('rel')) el.hidden = true;
    return;
  }
  if (el.classList.contains('rel')) { clearTimeout(tossRelT); el.classList.remove('rel'); }
  const v = vbTossVal(), z = v >= TOSS.spin ? 'spin' : v > TOSS.tap ? 'float' : 'tap'; el.hidden = false;
  if (el.dataset.z !== z) el.dataset.z = z;
  el.querySelector('b').style.height = (v * 100).toFixed(1) + '%';
}
function tossServe(c) {
  if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; }
  const p = new THREE.Vector3(); walk.hold.getWorldPosition(p); camera.remove(walk.hold);
  if (tpActive() && TP.ball && TP.ball.visible) p.copy(TP.ball.position);   // 第三人稱：從人形兩手中間那顆球開始拋（不然球會先跳一下）
  const ball = walk.hold; walk.hold = null; ball.position.copy(p); ball.material = ballMat; ball.visible = true; delete ball.userData.noPick; ballsGroup.add(ball);
  const fwd = new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)), spin = c >= TOSS.spin, k = spin ? (c - TOSS.spin) / (1 - TOSS.spin) : c / TOSS.spin,
    tap = c <= TOSS.tap && !okOn();   // 2026-12-14 使用者「只按一下就是直上直下」：0.2 秒內放開＝原地拋，球落回手邊，站著就能打；按久一點照舊往前拋
  const h = tap ? 1.0 : spin ? 2.4 + 2.2 * k : 1.0 + 1.0 * k,   /* 12-06 使用者：飄球再拋高、遠一點 → 矮拋 1～2 m、往前 1.1～1.8 m */ dist = tap ? 0 : spin ? 2.0 + 1.0 * k : 1.1 + 0.7 * k;   // 出手點以上拋多高、落回出手高度時往前多遠（12-06 使用者：往前拋一點才有助跑空間；高拋 2～3 m、矮拋（飄球）再前面一點 0.9～1.5 m）
  const rf = tap ? 0.36 : spin ? 0.3 : 0.4, rel = new THREE.Vector3(walk.x + fwd.x * rf, EYE + (spin ? 0.5 : 0.3), walk.z + fwd.z * rf);
  const vy = Math.sqrt(2 * 9.8 * h), vh = dist / ((2 * vy) / 9.8);
  walk.jserve = { t: 0, ball, from: rel, p0: p, fwd, v0: new THREE.Vector3(fwd.x * vh, vy, fwd.z * vh), free: true, spin, k, hit: false, swung: false, jumped: false, aim: vbServeAim(), tA: 99 };
  staPay('serve'); hands.visible = true; pose = spin ? 'toss' : 'toss2';
  if (tap) toast(coarse() ? '原地拋：球發亮再按「扣」' : '原地拋：球發亮再按左鍵', 1600);
  else if (coarse()) { vbTossAuto(walk.jserve); if (!okOn()) toast(spin ? '高拋（會轉）：自動助跑起跳，空中按住「扣」放開打' : '矮拋（不轉）：自動起跳，空中按住「扣」放開打＝跳飄', 1600); }
  else toast(spin ? '高拋（會轉）：自己助跑起跳，空中按住左鍵打' : '矮拋（不轉）：跳起來打＝飄球、站著打＝一般發球', 1600);
}
// 手機（2026-12-06 使用者）：拋球照電腦（按住蓄力、放開拋），助跑和起跳照以前自動——算好球掉到跳起來的手邊是什麼時候、在哪裡，
//   自動往前走過去、準時起跳；空中按住「扣」蓄力、放開打。手機沒有自己決定起跳時機的鍵（12-26「跳」換成「撲救」）
function vbTossAuto(s) {
  const VY = s.spin ? 4.5 : 3.6, up = VY / JUMP_G, H = EYE + 0.75 + (VY * VY) / (2 * JUMP_G);   // 跳到最高點時手的高度
  const vy = s.v0.y, D = vy * vy - 19.6 * (H - s.from.y), tf = D > 0 ? (vy + Math.sqrt(D)) / 9.8 : vy / 9.8 + 0.05;   // 球往下掉到那個高度的時間（拋太矮碰不到就用最高點）
  const tUp = Math.max(JS_REL + 0.35, JS_REL + tf - up);
  s.auto = { vy: VY, up: tUp, go: JS_REL + 0.12, hit: JS_REL + tf, fly: 0, toss: 0 };   /* hit＝球掉到手邊的時間（簡單操作的時機圈用） */
  // 12-28 使用者「手機發球好像都會失誤…用走的又飛不遠 所以球拋在場內就打不到」：站太靠底線，跑加飛都到不了 → 這顆拋近一點（高度、時間不變），一定搆得到
  const [ux, uz, , d] = vbTossRun(s, 0), room = vbTossRoom(ux, uz), R = TOSS_RUN, J = R[s.spin ? 'high' : 'low'], tA = s.auto.hit - tUp, far = d - room - R.air * tA, vh = Math.hypot(s.v0.x, s.v0.z);
  // 12-29 使用者「跳發的時候怎麼不是衝刺啊」：以前拋完馬上走、整段一樣慢（約 2 m/s）→ 先看球，剩 J.t 秒才起跑、越跑越快（高拋最後約 4.8 m/s，矮拋約 3），起跳帶約 2.2 m/s 往前飛
  //   真人兩腳起跳的跳發式扣球：助跑最快 4.3、離地剩 2.2 m/s（Huang 等 1999）。高拋太近沒得跑：後面有距離才拋遠一點，最多跟電腦版拉滿差不多（3 m）
  const more = s.spin ? Math.min(J.v * Math.min(J.t, tUp - s.auto.go) / 2, room) + R.fly * tA - d : 0, add = far > 0 ? -far : Math.max(0, more), nd = d + add;
  if (add && vh > 0) { const k = Math.max(0, 1 + add / tf / vh); s.v0.x *= k; s.v0.z *= k; }
  s.auto.fly = Math.max(nd - room, Math.min(R.fly * tA, nd * 0.55)); s.auto.go = Math.max(s.auto.go, tUp - J.t); s.auto.toss = Math.min(JS_REL + 0.4, s.auto.go + 0.12);   // fly＝留給空中飛的距離、toss＝拋球的手放下來的時間
}
// 自動助跑、空中往前飛要多快 → [方向 x, z, 每秒幾公尺, 還差幾公尺]。每一格照現在的位置重算，張數少、轉了方向也會剛好到球後面
//   地上從 0 開始固定加速（越跑越快），最後一步最快；快踩線了就在線後起跳、剩下的用飛的（最多 2.3 m/s＝電腦版衝刺起跳的速度）
const TOSS_RUN = { air: 2.3, fly: 2.2, run: 5, line: 9.12, high: { t: 0.66, v: 4.8, room: 1.6 }, low: { t: 0.5, v: 3.2, room: 0.8 } };
function vbTossRun(s, dt) {
  const A = s.auto, tf = A.hit - JS_REL, fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), hx = vbHandX(true);
  const dx = s.from.x + s.v0.x * tf - fx * 0.35 + fz * hx - walk.x, dz = s.from.z + s.v0.z * tf - fz * 0.35 - fx * hx - walk.z, d = Math.hypot(dx, dz), ux = d ? dx / d : 0, uz = d ? dz / d : 0;   // 身體要在的位置＝球減掉手的位置（vbHand）
  if (walk.air || s.t >= A.up) return [ux, uz, Math.min(TOSS_RUN.air, d / Math.max(0.03, A.hit - s.t)), d];
  const T = A.up - A.go, a = clamp(s.t - A.go, 0, T), b = Math.min(T, a + dt), room = vbTossRoom(ux, uz), g = Math.min(Math.max(0, d - A.fly), room);   // 還要跑 g 公尺：這一格跑的＝固定加速下 a→b 秒佔剩下的幾成
  return [ux, uz, b > a ? Math.min(TOSS_RUN.run, g * (b + a) / (T * T - a * a), room / dt) : 0, d];
}
// 手機按住蓄力拋球時站太靠底線（沒有距離可以衝）：自己往後退幾步，跟真人發球前退後一樣 → [x, z]（1＝平常跑的速度）或 null。推著搖桿就聽玩家的
//   往背後退，瞄的那條線不變；碰到邊線延長線就只往正後面退
function vbTossBack() {
  if (!VM.on || !walk.hold || !coarse() || Math.hypot(walk.joy.x, walk.joy.y) > 0.15) return null;
  const c = vbTossVal(), z = c > TOSS.tap && vbServeSide(), fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw); if (!z || vbTossRoom(fx, fz) >= TOSS_RUN[c >= TOSS.spin ? 'high' : 'low'].room) return null;
  const [ax, az] = toLocalOf(z.c, walk.x, walk.z), [bx, bz] = toLocalOf(z.c, walk.x - fx, walk.z - fz), lx = bx - ax, lz = Math.abs(az) > 4.2 && (bz - az) * az > 0 ? 0 : bz - az; if (lx * z.sg < 0.3 || ax * z.sg > TOSS_RUN.line + 2.4) return null;
  const [wx, wz] = toWorldOf(z.c, ax + lx, az + lz); return [(wx - walk.x) * 0.85, (wz - walk.z) * 0.85];
}
function vbTossRoom(ux, uz) {   // 往這個方向還能跑幾公尺才會踩線（起跳都在線後）
  const z = VM.on ? vbServeSide() : null; if (!z) return 99;
  const [ax, az] = toLocalOf(z.c, walk.x, walk.z), [bx, bz] = toLocalOf(z.c, walk.x + ux, walk.z + uz), lx = (bx - ax) * z.sg, lz = bz - az;
  return Math.max(0, Math.min(lx < -1e-3 ? (ax * z.sg - TOSS_RUN.line) / -lx : 99, Math.abs(lz) > 1e-3 ? (4.48 - az * Math.sign(lz)) / Math.abs(lz) : 99));
}
function updateServe(dt) {
  const s = walk.serve; s.t += dt; const t = s.t;
  // 0–0.55s：球從手上拋到最高點再往下一點；0.6s 擊球
  if (!s.hit) {
    const p = Math.min(1, t / 0.6), arc = Math.sin(p * Math.PI * 0.85);
    s.ball.position.lerpVectors(s.from, s.top, Math.min(1, p * 1.15)); s.ball.position.y = s.from.y + (s.top.y - s.from.y) * arc; s.ball.rotation.y += dt * 3;
    walk.pitch += (0.35 - walk.pitch) * (1 - Math.exp(-dt * 6));
  }
  pose = t < 0.55 ? 'cock' : 'swing';
  if (t >= 0.6 && !s.hit) { s.hit = true; serveLaunch(s.ball, s.ball.position.clone(), s.type === 'float' ? 'float' : 'std', 1, s.aim); }   // 落點＝瞄準圈（站發誤差最小）
  if (t > 1.15) { walk.serve = null; hands.visible = false; pose = 'hold'; }
}
const ballShadows = [];
function ballShadowSync() {
  for (let i = 0; i < Math.max(balls.length, ballShadows.length); i++) {
    let m = ballShadows[i];
    if (!m && i < balls.length) { m = new THREE.Mesh(new THREE.CircleGeometry(0.13 * BALL_VIS, 20), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35, depthWrite: false, ...FLOOR_PO })); m.rotation.x = -Math.PI / 2; m.renderOrder = 2; ballShadows.push(m); }
    if (!m) continue;
    if (i >= balls.length) { m.visible = false; continue; }
    if (!m.parent) ballsGroup.add(m);
    const q = balls[i].m.position; m.visible = true; m.position.set(q.x, 0.013, q.z); m.material.opacity = clamp(0.42 - q.y * 0.05, 0.08, 0.42) * clamp(1 - (BALL_R - q.y) / 0.02, 0, 1) /* 沙灘：埋進沙裡就沒有底下那圈黑影 */; m.scale.setScalar(1 + q.y * 0.08);
  }
}
function vbNetCourts() { return state.items.filter((c) => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use); }
// 比賽中球過網：從網子下面過去犯規；從標誌桿（兩側紅白桿）外面過去，第一球可以追過去救，其他犯規（規則在 engine/rules.js 的 judgeCross）
// 打到標誌桿：彈開、算犯規（送球那一隊失分）
function vbAntenna(b, c, from, lx, yc, lz) {
  const r = (c.rot * Math.PI) / 180, nx = Math.cos(r), nz = -Math.sin(r), vn = b.v.x * nx + b.v.z * nz, p = b.m.position;
  b.v.x -= 1.5 * vn * nx; b.v.z -= 1.5 * vn * nz; b.v.multiplyScalar(0.55); const back = Math.sign(from) * (BALL_R + 0.03) - lx; p.x += nx * back; p.z += nz * back;
  netBallSound(b, 'antenna', Math.min(1, b.v.length() / 8 + 0.4), p);
  if (VM.on && VM.host && VM.phase === 'rally' && b === VM.ball && c.id === VM.c.id) { const team = VM.ext ? VM.ext.team : vmSide(0) === Math.sign(from) ? 0 : 1; vmPoint(1 - team, '球打到標誌桿', 'cross'); }
}
function vmCrossCheck(b, c, from, yc, lz, top, bot) {
  if (!VM.on || !VM.host || VM.phase !== 'rally' || b !== VM.ball || c.id !== VM.c.id) return;
  const team = vmSide(0) === Math.sign(from) ? 0 : 1, outside = Math.abs(lz) > 4.5 + BALL_R && (yc > 0.3 || !!VM.ext);
  const r = judgeCross(VM, { from: team, under: yc <= bot - BALL_R && Math.abs(lz) < 5.3, out: outside ? Math.sign(lz) : 0, canSave: VM.team[team].length > 1 });
  if (r.fault) {
    /* 1/1 落地會等晚到的救球，過網犯規以前當場就判：網前快過線時救到的球一律來不及算 → 附近有送球那隊的真人，先等 0.2 秒（vmWireClaim 收到就取消）；沒有就照舊當場判 */
    if (VM.foul) return; const [fx, fz] = [b.m.position.x, b.m.position.z];
    if (NET.on && r.fault !== 'extBack' && VM.team[team].some((id) => { const q = id && id !== vmMe() && !VM.ai.has(id) && NET.peers.get(id); return q && Math.hypot(q.x - fx, q.z - fz) < 2.5; })) { VM.foul = { at: performance.now(), loser: r.loser, why: CROSS_TEXT[r.fault] }; return; }
    vmPoint(1 - r.loser, CROSS_TEXT[r.fault], 'cross'); return;
  }
  if (r.ext) vmExtSay(VM.ext);
  if (r.ext || r.back) { if (VM.wire) VM.wire.dirty = true; if (NET.on) NET.forceSt = true; }
}
const CROSS_TEXT = { under: '球從網子下面過去', outside: '球從標誌桿外面過網', extBack: '救球犯規（要從同一側的標誌桿外面回來）' };
// 救球中：告訴大家現在可以追過去救（對手不能碰球）
function vmExtSay(e) {
  const t = vmTeamOf(vmMe());
  vmSay(t === e.team ? '還能救：從標誌桿外打回' : t >= 0 ? '對方救球中：別碰球' : '標誌桿外救球', t === e.team ? 'gold' : 'warn', 2200);
}
// 加入者：照主機送來的狀態（x＝[救球的隊, 哪一側]）
function vmExtSync(x) {
  const was = VM.ext; VM.ext = Array.isArray(x) ? { team: x[0], out: x[1] } : null;
  if (VM.ext && !was) vmExtSay(VM.ext);
}
// B1：球的物理交給 engine/ball.js；下面是「遊戲這邊」要做的事（停住等回報、提示、音效、網子特效、標誌桿、攔網）
const BALL_WORLD = { R: BALL_R, H: 9, segs: [], nets: [], toLocal: toLocalOf, netTop: 2.43, netRoll: k => vbNetRoll(k), now: () => performance.now(), midpoint: false, sand: false };
// 沙灘、連線時別人負責的球：照回報的落點直接陷進沙裡停住（木地板是照回報的速度彈起來）
//   hit＝往下的速度、d＝水平速度 [x, z]（落地那一刻的；越重插越深，噴沙和沙堆也照這個）
function ballSandLand(b, hit, d) { b.fallV = hit; b.fallD = d || null; b.sink = 0; b.m.position.y = BALL_R - sandSink(b, hit, d ? Math.hypot(d[0], d[1]) : 0); b.v.set(0, 0, 0); b.acc = null; b.float = null; }
const BALL_HOOKS = {
  floorWait(b, p) {   /* WEB-023：別人負責的球先落地，停住等回報 */
    if (!(NET.on && b.room && !NET.ownBall && !b.floorReport && !b.waitFloor && b.v.y < 0)) return false;
    p.y = BALL_R; b.waitFloor = { t: performance.now(), v: b.v.clone() }; b.v.set(0, 0, 0); b.err = null; b.acc = null; b.float = null; return true;
  },
  floorLand(b, p) {
    if (b.spike) { const [lx, lz] = toLocalOf(b.spike.c, p.x, p.z), inside = Math.sign(lx) === -b.spike.sg && Math.abs(lx) <= 9 && Math.abs(lz) <= 4.5; toast(b.serve ? (inside ? '發球進了！Ace' : '發球出界（或沒過網）') : (inside ? '漂亮！扣球得分' : '可惜，出界了')); b.spike = null; }
    if (b.v.y < -2.5 && performance.now() - SFX.floorT > 120) { SFX.floorT = performance.now(); netBallSound(b, 'floor', Math.min(1, -b.v.y / 9), p); }
    if (b.v.y < -2.5 && BALL_OPEN.sand) { b.fallV = -b.v.y; b.fallD = [b.v.x, b.v.z]; }   /* 沙灘：落地那一刻的速度，噴沙和沙堆用 */
    if (b.v.y < -2.5 && typeof vbFloorImpact === 'function') vbFloorImpact(b, p, -b.v.y);
  },
  floorEvent(b) { netFloorHit(b); },
  wall(b, vn, p) { if (vn < -2.5 && performance.now() - SFX.floorT > 120) { SFX.floorT = performance.now(); netBallSound(b, 'wall', Math.min(1, -vn / 9), p); } },
  antenna(b, c, from, lx, yc, lz) { vbAntenna(b, c, from, lx, yc, lz); },
  netRemote(b) { return b.room && !NET.ownBall; },   /* 遠端網面與網帶由球權端決定，攔網仍在迴圈外執行。 */
  netTouch(b, c, lz, dir, spd, tape, p) {
    if (tape) { netFxHit(c, lz, dir, Math.min(1, spd / 12) * 0.6, true); netBallSound(b, 'tape', Math.min(1, spd / 14), p); }
    else { netFxHit(c, lz, dir, Math.min(1, spd / 10), false); netBallSound(b, 'net', Math.min(1, spd / 14), p); }
    if (b.spike) { toast('掛網了！'); b.spike = null; }
    if (tape && VM.ext && Math.sign(toLocalOf(c, p.x, p.z)[0]) === dir) vmCrossCheck(b, c, -dir, NETS[state.net].h, lz, NETS[state.net].h, NETS[state.net].h - 1);   /* 救球時擦白帶滾回來：不算從標誌桿外側回來 */
  },
  cross(b, c, from, yc, lz, top, bot) { vmCrossCheck(b, c, from, yc, lz, top, bot); },
  after(b, h) { vbBlockTest(b, h); vmBlockTest(b, h); },
};
function updateBalls(dt) {
  if (VM.on && VM.host && VM.wire) VM.wire.tickAt = performance.now();   /* 這一格算到什麼時候（vmWireClaim 補時間用） */
  updateTweens(dt); updateDoors(dt); updateWind(dt); netFxStep(dt); mapStep(dt);
  ballShadowSync();
  if (!balls.length || !dt) return;
  const H = BALL_OPEN.on ? 200 : state.building.H, segs = BALL_OPEN.on ? [] : blockers().concat(solidSegs(true)), netCourts = vbNetCourts();   /* 沙灘：沒有牆、沒有屋頂（03-z-map-scene.js BALL_OPEN） */
  for (const b of balls) {
    if (b.fsq) { const F = b.fsq; F.t += dt; const e = F.t / F.dur; if (e >= 1.6) { b.fsq = null; b.m.userData.wsq = null; } else { const s2 = e < 1 ? Math.sin(e * Math.PI) * F.amt : -Math.sin((e - 1) / 0.6 * Math.PI) * F.amt * 0.25; b.m.userData.wsq = [1 + s2 * 0.6, 1 - s2]; } }   /* 落地：先壓扁、再微微拉長彈回 */
    if (VM.on && VM.wire && b.room && !b.langzi) {
      if (!VM.host && !b.wireLocal) { b.frT = null; vmWireRemoteStep(b, dt); if (!b.wireLocal) continue; b.wireCatchup -= dt; /* 12-26 剛交給本機：這一格就補到現在（補的時間已經含這一格） */ }   /* 加入者：落地前照主機的球路；落地後（wireLocal）自己算彈跳滾動 */
    }
    if (b.watchOnly) { vmWatchBallFrame(b); continue; }
    if (b.snap) { const s2 = b.snap; s2.t += dt; const k = Math.min(1, s2.t / s2.dur), e = 1 - (1 - k) * (1 - k); b.m.position.lerpVectors(s2.from, s2.to, e); if (k >= 1) { b.snap = null; vbImpact(b, s2.kind, s2.q); } continue; }
    if (b.rest > 2) continue;
    if (b.waitFloor && ballWaitFloor(b)) continue;   /* WEB-023：別人負責的球先落地，停住等回報 */
    // 每一小步最多走 4 cm：快的扣球也不會一步跨過網子或牆
    const catchup = Math.min(b.wireCatchup || 0, .35); b.wireCatchup = 0;
    let own = dt; if (VM.on && VM.wire && !VM.host && b.wireLocal) { const t = vmWireNow(); if (b.frT && t > b.frT) own = Math.min(.05, (t - b.frT) / 1000); b.frT = t; }   /* 12-26 落地後本機算彈跳：跟落地前一樣照螢幕換張的時間走，每格才一樣遠 */
    const flightDt = Math.max(0, own + catchup);
    const steps = ballSubsteps(b.v.length(), flightDt * VB.ts, catchup ? 512 : 96), h = (flightDt * VB.ts) / steps;
    BALL_WORLD.H = H; BALL_WORLD.segs = BALL_OPEN.on && !BALL_OPEN.sand && b.m.position.y < 1.1 ? ARENA_SEGS : segs;   /* 大型體育館：場邊擋板只有 1 m 高，高的球飛進觀眾席 */ BALL_WORLD.nets = netCourts; BALL_WORLD.netTop = NETS[state.net].h;
    BALL_WORLD.wet = BALL_OPEN.wet; BALL_WORLD.sand = BALL_OPEN.sand && !BALL_OPEN.wet;   /* 沙灘：落地陷進沙裡不彈（engine/ball.js） */
    BALL_WORLD.midpoint = VM.on && VM.wire && b === VM.ball;
    for (let k = 0; k < steps; k++) if (!ballSubstep(b, b.m.position, h, BALL_WORLD, BALL_HOOKS)) break;   /* B1：球的物理在 engine/ball.js（伺服器共用） */
    if (b.floorHeld && b.wireLocal) vmWireLand(b, dt);
    if (b.err) netSmoothBall(b, dt, netCourts);
    const sp = Math.hypot(b.v.x, b.v.z);
    if (b.netEv && VM.on && VM.wire) { b.netEv = false; VM.wire.dirty = true; }
    if (b.netEv) { b.netEv = false; if (NET.on && NET.ownBall && b.room) { const m = netBallMsg(b); m.n = 1; NET.tx.publish('ball', m); NET.lastBall = performance.now(); } }   // 碰網：負責這顆球的人馬上把結果送出去
    const sr = ballSpinRate(b);
    if (sr > 0) b.m.rotateOnWorldAxis(SPIN_AX.copy(b.spinW).normalize(), Math.min(sr * flightDt, BALL_SPIN_STEP));   // 空中：照擊球時的旋轉（每格最多轉 BALL_SPIN_STEP）
    else if (b.m.position.y <= BALL_R + 0.03) { if (sp > 0.01) (b.spinW ||= new THREE.Vector3()).set(b.v.z / BALL_R, 0, -b.v.x / BALL_R).clampLength(0, 180); /* 轉速上限（重扣落地會超過 200，連線收的一方會把整格丟掉） */ else b.spinW = null; /* 12-06：碰地時把轉向換成滾動方向，彈起來在空中照慣性繼續轉（以前直接歸零，彈起來就不轉） */ if (sp > 0.01) {   /* 地上才滾；空中沒有旋轉的球（飄球、好的舉球）不轉 */ b.m.rotation.x += (b.v.z / BALL_R) * dt; b.m.rotation.z -= (b.v.x / BALL_R) * dt; } }   // 新同步空中零旋轉／飄球不能套用地面滾動。
    b.rest = sp < 0.05 && b.m.position.y <= BALL_R + 0.01 ? b.rest + dt : 0;
    if (b.squash > 0) { b.squash -= dt; const sq = Math.sin((Math.max(0, b.squash) / 0.12) * Math.PI) * 0.22; b.m.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5); if (b.squash <= 0) b.m.scale.set(1, 1, 1); }
  }
}
// ---- 來球：看著球過來，球進到手邊時按 E（上手接球）或 V（接球）→ 手從下往上斜斜碰到球，球往你面向的方向傳出去；
//      抬頭往上看（自己往上打）就是手打平往上擊，球直直往上
function contactPoint(kind) {
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  return new THREE.Vector3(walk.x + fx * 0.45, kind === 'set' ? EYE + 0.22 : 0.95, walk.z + fz * 0.45);
}
function incomingBall(kind) {
  const cp = contactPoint(kind); let best = null;
  for (const b of balls) {
    if (b.rest > 0.3 || b.m.position.y < 0.35) continue;
    const d = b.m.position.distanceTo(cp);
    if (d < (kind === 'set' ? 1.05 : 1.15) && (!best || d < best.d)) best = { b, d };
  }
  return best && best.b;
}
// 準心固定在畫面正中間（第一、第三人稱都一樣；2026-11-20 使用者：第三人稱準心會一直移動不行，要固定住）
function xhairPlace() { const el = XH.el || (XH.el = $('wk-cross')); if (el && el.style.left) { el.style.left = ''; el.style.top = ''; } }
// 準心圈的擊球時機（每一格）：照每顆飛行中的球的軌跡往後推 1.2 秒，最早碰到你擊球點（下手／上手）的時間 → 外圈大小（樣式在 style.css .wk-cross）
const XH = { el: null };
function xhairTick() {
  const el = XH.el || (XH.el = $('wk-cross')); if (!el) return;
  let best = null;
  if (walk.on && !walk.hold && !walk.sit && !walk.serve) {
    const cps = [contactPoint('bump'), contactPoint('set')], near = (x, y, z) => cps.some((c) => Math.hypot(x - c.x, y - c.y, z - c.z) < 0.9);
    for (const b of balls) {
      if (b.rest > 0.3 || !b.v || b === walk.hold) continue;
      const p = b.m.position, v = b.v, g = 9.8 - (b.acc ? b.acc.y : 0);
      if (p.y < 0.3 || near(p.x, p.y, p.z)) continue;   // 已經在手邊（剛打出去的球）不算
      for (let t = 0.02; t <= 1.2; t += 0.02) {
        const y = p.y + v.y * t - 0.5 * g * t * t; if (y < 0.2) break;
        if (near(p.x + v.x * t, y, p.z + v.z * t)) { const real = t / (VB.ts || 1); if (best == null || real < best) best = real; break; }
      }
    }
  }
  const k = best == null ? 1 : clamp(best / 0.9, 0, 1), no = vmNoTouch();
  el.classList.toggle('in', best != null && !no); el.classList.toggle('now', best != null && best < 0.1 && !no); el.classList.toggle('no', no);
  const vp = XH.vp || (XH.vp = $('vpad')); if (vp) vp.classList.toggle('no-touch', no);
  el.style.setProperty('--k', k.toFixed(3));
}
// 12-22 使用者「如果已經接過球了就顯示一個禁止符號，這樣就不會連擊了」：自己剛碰過、隊友還沒碰（再碰＝連擊）→ 準心／手機接舉扣鍵畫禁止符號
//   規則照 engine/rules.js：攔網碰的不算、兩人同時碰（last＝null）誰都可以接、一隊只有一個人（1 打 1）不算連擊、球已經過到對面就不畫
//   加入者、伺服器裁判看同步來的 VM.tc[2]（最後碰的人）、tc[3]（是不是攔網）；舊版主機沒送這兩格就不畫，免得畫錯
function vmNoTouch() {
  if (!VM.on || VM.phase !== 'rally' || !VM.c) return false;
  const me = vmMe(), t = vmTeamOf(me); if (t < 0 || (VM.team[t] || []).length < 2) return false;
  const T = VM.touch, L = VM.host ? (T && !T.serve && T.team >= 0 ? [T.team, T.n, T.last, T.blk ? 1 : 0] : null) : VM.tc;
  if (!L || L.length < 4 || L[0] !== t || L[2] !== me || L[3]) return false;
  const b = VM.ball, p = b && b.m && b.m.position; return !(p && vmL(p.x, p.z)[0] * vmSide(t) < -0.3);
}
// 面前的隊友：在你面向方向左右 25° 以內、20 m 以內最近的那位
function facingPeer(maxAng = 0.44) {
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw); let best = null;
  for (const p2 of NET.peers.values()) { const dx = p2.x - walk.x, dz = p2.z - walk.z, d = Math.hypot(dx, dz); if (d < 1 || d > 20) continue; const a = Math.acos(clamp((dx * fx + dz * fz) / d, -1, 1)); if (a < maxAng && (!best || d < best.d)) best = { p2, d }; }
  return best && best.p2;
}
// F：手上的球用下手拋給面前的人（沒有人就往前 6 m）
function passToFacing() {
  if (walk.emote?.keyframes) return;
  if (VM.on) { toast('比賽中：按住 Q 或 E 舉球', 1500); return; }
  if (!walk.hold || walk.spike || walk.serve) { toast('先拿一顆球，再面向要傳的人按 F'); return; }
  if (skill.mode) { skill.mode = null; $('wk-combo').hidden = true; }
  let peer = facingPeer(0.6); const p0 = new THREE.Vector3(); walk.hold.getWorldPosition(p0);
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  if (!peer && VB.npc) { const n = VB.npc, dx = n.x - walk.x, dz = n.z - walk.z, d = Math.hypot(dx, dz); if (d > 0.5 && (n.mode === 'pepper' || (dx * fx + dz * fz) / d > 0.5)) peer = { x: n.x, z: n.z, n: '陪練' }; }   // 對碰：一定拋給陪練；舉球陪練：大致面向他才拋給他
  const tx = peer ? peer.x : walk.x + fx * 6, tz = peer ? peer.z : walk.z + fz * 6, ty = peer && peer.n === '陪練' ? (VB.npc.mode === 'pepper' ? 1.6 : 2.3) : 1.4;
  const D = Math.hypot(tx - p0.x, tz - p0.z), T = clamp(0.7 + D * 0.08, 0.8, 1.9);
  releaseBall(new THREE.Vector3((tx - p0.x) / T, (ty - p0.y) / T + 0.5 * 9.8 * T, (tz - p0.z) / T));
  const bt = balls[balls.length - 1]; if (bt) { bt.lk = null; bt.lkNpc = false; }
  toast(peer && peer.n === '陪練' ? '拋給陪練了' : peer ? `拋給 ${peer.n}：等他用 E（上手接球）或 V（接球）接` : '拋出去了（面向隊友再按 F 就會拋給他）');
}
function hitWorldBall(b, kind) {
  if (walk.emote?.keyframes) return;
  if (b.langzi && VM.on) return; /* WEB-022 裝飾球排除自由推球。 */
  const p = b.m.position, up = walk.pitch > 0.55;
  const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
  // 傳球距離與滯空時間：舉球高而短、墊球遠一點；往上看就原地往上；大致面向隊友時直接傳到他手上
  const peer = up ? null : facingPeer();
  let D = up ? 0.25 : kind === 'set' ? 5.5 : 7.5, T = up ? 1.15 : kind === 'set' ? 1.35 : 1.2;
  let tx = walk.x + fx * D, tz = walk.z + fz * D;
  if (peer) { tx = peer.x; tz = peer.z; D = Math.hypot(tx - p.x, tz - p.z); T = clamp(0.75 + D * 0.08, 0.9, 2.0); }
  const ty = 1.2;
  b.v.set((tx - p.x) / T, (ty - p.y) / T + 0.5 * 9.8 * T, (tz - p.z) / T);
  b.rest = 0; b.spike = null; b.serve = false;
  b.squash = 0.12; sfx(kind, 0.85, p);   // 球飛到手邊直接碰出去：以前這條路沒出聲
  pose = kind === 'set' ? 'setPush' : 'bumpHit'; hands.visible = true; applyPose(0, true); walk.flash = 0.45;
  skill.dip = 0.05;
  if (NET.on) netBallHit(b, kind);
  vmOnTouch(b, vmMe(), kind);
  recHit({ x: p.x, y: p.y, z: p.z, v: b.v.length(), kind });
  toast(up ? (kind === 'set' ? '手打平往上舉' : '往上墊高') : kind === 'set' ? '舉球傳出去！' : '墊球傳出去！', 1200);
}
