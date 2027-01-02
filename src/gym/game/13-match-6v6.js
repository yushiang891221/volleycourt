// ---------------------------------------------------------------- 6 對 6 室內排球
// 開局選位置：舉球、舉對、兩個主攻、兩個中間手（真人照選的坐進去，其他 AI 補）；照輪轉表輪轉，規則照正式比賽：
//   每局 25 分（決勝局 15 分）、要贏 2 分、三局兩勝／五局三勝、每局換場、決勝局 8 分換場；拿回發球權的那一隊順時針輪轉，1 號位發球
//   完整越位規則（前後＋左右，見 vm6Overlap）；後排不能攔網；後排在 3 公尺線前起跳攻擊（球在網子上緣以上）犯規
// VM.rot[隊][k]＝(k+1) 號位的人；k＝1、2、3 是前排（2、3、4 號位）
const V6_ROLES = ['S', 'OH', 'MB', 'OPP', 'OH', 'MB'];   // 開局站位（1～6 號位）：舉球和舉對對角、兩個主攻對角、兩個中間手對角
const V6_NAME = { S: '舉球', OPP: '舉對', OH: '大砲', MB: '中間手' }, V6_TAG = { S: 'S', OPP: 'OP', OH: 'OH', MB: 'M' };   // V6_TAG＝名條、輪轉表上的簡稱
const V6_COLORS = [['#30A46C', '#12A594', '#46A758', '#29A383', '#3D9A50', '#5BB98B'], ['#E5484D', '#F76B15', '#D6409F', '#E54666', '#C2410C', '#DC3E42']];
const V6_BASE = [[6.8, -3], [2.2, -3], [2.2, 0], [2.2, 3], [6.8, 3], [7.4, 0]];   // 各號位的基本站位：[離網, 往左]（從自己面向網子看）
const vm6Idx = (id) => { for (const t of [0, 1]) { const k = VM.rot && VM.rot[t] ? VM.rot[t].indexOf(id) : -1; if (k >= 0) return k; } return -1; };
const vm6Front = (id) => { const k = vm6Idx(id); return vmSmallCount() ? (vmSmallCount() === 1 || !!CourtFormations.get(vmSmallCount())[k]?.front) : k >= 1 && k <= 3; };
const vm6P = (team, d, L) => { const sd = vmSide(team); return { x: sd * d, z: sd * L }; };
// 開局選單
function vm6Menu(c, sg) {
  const peers = NET.on ? [...NET.peers.values()] : [], keep = VM.menu && VM.menu.c === c && VM.menu.asg ? VM.menu.asg : null, asg = {};
  for (const p2 of peers) {   // 朋友預設：站你這半場＝我方、對面半場＝對方；角色預設主攻
    const [lx] = toLocalOf(c, p2.x, p2.z); asg[p2.id] = keep && keep[p2.id] ? keep[p2.id] : { team: Math.sign(lx) === sg ? 0 : Math.abs(lx) < 12 ? 1 : -1, role: 'OH' };
  }
  VM.menu = { c, sg, asg, mate: null, opps: [] };
  const roleBtns = (cur, attr) => ['S', 'OPP', 'OH', 'MB'].map((r) => `<button type="button" ${attr(r)} aria-pressed="${cur === r}">${V6_NAME[r]}</button>`).join('');
  const m = $('rk-menu');
  m.innerHTML = `<div class="rk-box"><h3>6 對 6 室內排球</h3>
    <div class="rk-seg"><button type="button" data-vmmode="2">2 對 2 沙排</button><button type="button" data-vmmode="6" aria-pressed="true">6 對 6 室內</button></div>
    <p class="rk-sub">你的位置（每隊：1 舉球、1 舉對、2 主攻、2 中間手）</p><div class="rk-seg">${roleBtns(VM_OPT.role, (r) => `data-vmrole="${r}"`)}</div>
    ${peers.length ? `<p class="rk-sub">房間裡的朋友</p>${peers.map((p2) => `<div class="vm6-peer"><span>${esc(p2.n)}</span><div class="rk-seg">${[[0, '我方'], [1, '對方'], [-1, '不參加']].map(([v, l]) => `<button type="button" data-vmpt="${p2.id}|${v}" aria-pressed="${asg[p2.id].team === v}">${l}</button>`).join('')}</div>${asg[p2.id].team >= 0 ? `<div class="rk-seg">${roleBtns(asg[p2.id].role, (r) => `data-vmpr="${p2.id}|${r}"`)}</div>` : ''}</div>`).join('')}` : `<p class="rk-sub">要跟朋友打：先開「多人連線」進同一個房間，再按一次這個按鈕就能幫每個人選隊伍和位置</p>`}
    <p class="rk-sub">局數</p><div class="rk-seg">${[[1, '一局'], [3, '三戰兩勝'], [5, '五戰三勝']].map(([n, l]) => `<button type="button" data-vmsets="${n}" aria-pressed="${VM_OPT.sets === n}">${l}</button>`).join('')}</div>
    <p class="rk-sub">每局幾分（決勝局 15 分）</p><div class="rk-seg">${[15, 20, 25].map((n) => `<button type="button" data-vmto6="${n}" aria-pressed="${VM_OPT.to6 === n}">${n} 分</button>`).join('')}</div>
    <p class="rk-sub">AI 強度（隊友和對手一樣）</p><div class="rk-seg">${vmLvChoices().map((k) => `<button type="button" data-vmlv="${k}" aria-pressed="${VM_OPT.lv === k}">${VM_LEVELS[k].name}</button>`).join('')}</div>
    <div class="rk-btns"><button type="button" class="primary" data-vm="go6">開始 6 對 6</button><button type="button" data-vm="sta">體力設定</button><button type="button" data-vm="close">取消</button></div></div>`;
  m.hidden = false; unlockMouse();
}
function vm6Start(c, sg, asg = {}, seats = null) {
  globalThis.VBTutorial?.stop();
  const count = seats ? seats[0].length : 6;
  if (VM.npc || VB.npc) vbNpcToggle();
  vmStop(true);
  STA.v = 1; STA.lock = false;
  Object.assign(VM, { on: true, host: true, hostId: vmMe(), srvDone: false, brk: null, six: true, c, sg, sg0: sg, asg0: asg, to: VM_OPT.to6, bestOf: VM_OPT.sets, sets: [0, 0], setLog: [], setNo: 1, swap8: false, sc: [0, 0], call: null, phase: 'idle', srvIdx: [0, 0], ball: null, touch: { team: -1, n: 0, last: null }, poss: [null, null], t: 0, next: null, srvSeq: 0, names: {}, formC: {}, rotN: [1, 1] });
  // 每隊 6 個號位的角色固定（輪轉表）；真人坐進自己選的角色，重複的就往後排到空的位置，其他 AI 補
  const humans = seats ? [[],[]] : [[{ id: vmMe(), role: VM_OPT.role }], []], clash = [];
  for (const [id, q] of Object.entries(asg)) if (q && q.team >= 0 && NET.peers.has(id)) humans[q.team].push({ id, role: q.role });
  const used = new Set([myChar()]); VM.chars = {}; VM.role = {}; VM.rot = [[], []];
  for (const t of [0, 1]) {
    const slot = seats ? seats[t].slice() : Array(6).fill(null);
    for (const h of humans[t].slice(0, 6)) {
      let k = V6_ROLES.findIndex((r, i) => r === h.role && !slot[i]);
      if (k < 0) { k = slot.findIndex((x) => !x); clash.push(`${h.id === vmMe() ? '你' : (NET.peers.get(h.id) || {}).n || '球友'}→${V6_NAME[V6_ROLES[k]]}`); }
      slot[k] = h.id;
    }
    for (let k = 0; k < count; k++) {
      if (!slot[k]) { const id = `ai${t}${k}`, ch = vmPickChar(used); VM.chars[id] = ch; slot[k] = id; vmMkAi(id, t, count === 6 ? `AI・${V6_TAG[V6_ROLES[k]]}` : `AI・${k+1}`, V6_COLORS[t][k], ch); }
      if (count === 6) VM.role[slot[k]] = V6_ROLES[k];
    }
    VM.rot[t] = slot;
  }
  for (const t of [0, 1]) for (const id of VM.rot[t]) if (!VM.ai.has(id) && id !== vmMe()) VM.names[id] = (NET.peers.get(id) || {}).n || '球友';
  VM.team = VM.rot.map((r) => r.slice()); VM.rot0 = VM.rot.map((r) => r.slice());
  VM.tactics = count === 6 && (ROOM ? ROOM.snapshot.tactics : VM_OPT.tactics) === 'rotation' ? 'rotation' : 'roles';
  vm6SyncRotationRoles();
  VM.srvTeam = gameRandom() < 0.5 ? 0 : 1; VM.firstSrv = VM.srvTeam;   // 擲硬幣決定誰先發球
  for (const a of VM.ai.values()) { const f = vm6Spot(a.team, a.id, 'defense'); a.x = a.tx = f.x; a.z = a.tz = f.z; }
  VM.cupTo = typeof VM_CUPTO !== 'undefined' && VM_CUPTO; VM.toN = [0, 0]; VM.toQ = null; VM.toSet = VM.setNo; VM.toC = null; VM.toQc = null;   // 12-22 盃賽暫停（13-z-set-break.js）
  VM.startData = { e: 'start', ts: VB.ts, c: c.id, sg, team: VM.team, names: { ...VM.names, [vmMe()]: NET.name }, chars: VM.chars, bids: vmBotBids(), to: VM.to, cw: [c.x, c.z, c.rot], stacfg: STA_CFG, six: { rot: VM.rot, role: VM.role, bestOf: VM.bestOf, colors: Object.fromEntries([...VM.ai.values()].map((a) => [a.id, a.color])) }, ...(VM.cupTo ? { cupTo: 1 } : {}) };
  mrecRoles();
  VM.startData.six.tactics = VM.tactics;
  if (NET.on && globalThis.VBMatchSync) vmWireInit(true);
  if (NET.on) NET.tx.publish('vm', VM.startData);
  $('rk-menu').hidden = true; $('vm-hud').hidden = false; $('walk-ui').classList.add('vm'); peerTagsAll();
  VM.firstServePending = true;
  vmSetupServe();
  if (count !== 6) { toast(`${count} 對 ${count} 開始${roomSpectator() ? ' · 你是觀眾' : ' · '+vmSmallLabel(vmMe())}`,3600); return; }
  toast(roomSpectator() ? '6 對 6 開始 · 你是觀眾' : `6 對 6 開始！${VM.bestOf > 1 ? (VM.bestOf === 3 ? '三戰兩勝・' : '五戰三勝・') : ''}每局 ${VM.to} 分・你是${V6_NAME[VM.role[vmMe()]]}（${vm6Idx(vmMe()) + 1} 號位，${vm6Front(vmMe()) ? '前排' : '後排'}）${clash.length ? '・位置重複，改成：' + clash.join('、') : ''}`, 3600);
}
// 輪轉：2 號位的人轉到 1 號位發球，其他人順時針跟著轉
function vm6Rotate(t) {
  if (vmSmallCount()) { VM.rot[t] = CourtFormations.rotate(VM.rot[t]); VM.rotN[t] = VM.rotN[t] % vmSmallCount() + 1; VM.formC = {}; if (VM.rot[t].includes(vmMe())) vm6RotToast(); return; } // WEB003B

  const meK = vm6Idx(vmMe()), mine = VM.rot[t].includes(vmMe());
  VM.rot[t] = VM.rot[t].slice(1).concat(VM.rot[t][0]); VM.rotN[t] = (VM.rotN[t] % 6) + 1; VM.formC = {};
  vm6SyncRotationRoles();
  if (mine && meK >= 0) vm6RotToast();
}
function vm6RotToast() {
  if (vmSmallCount()) { toast(`輪轉：${vmSmallLabel(vmMe())}`,2200); return; } // WEB003B
 const k = vm6Idx(vmMe()); if (k >= 0) toast(`輪轉：你到 ${k + 1} 號位（${k >= 1 && k <= 3 ? '前排' : '後排'}）`, 2200); }
// 新的一局：比分歸零、換場、照開局的輪轉表；上一局先接發球的那隊先發（決勝局重新擲硬幣）
function vm6NextSet() {
  VM.setNo++; VM.sc = [0, 0]; VM.swap8 = false;
  VM.rot = VM.rot0.map((r) => r.slice()); VM.rotN = [1, 1]; VM.formC = {};
  vm6SyncRotationRoles();
  const deciding = VM.bestOf > 1 && VM.sets[0] + VM.sets[1] === VM.bestOf - 1;
  VM.srvTeam = deciding ? (gameRandom() < 0.5 ? 0 : 1) : 1 - VM.firstSrv; VM.firstSrv = VM.srvTeam;
  vm6Swap(); vmSetupServe();
  vmSay(`第 ${VM.setNo} 局${deciding ? '（決勝局，先到 15 分）' : ''}・換場`, 'srv', 2600);
}
function vm6Swap() { VM.sg = -VM.sg; for (const a of VM.ai.values()) { a.x = -a.x; a.tx = -a.tx; a.vx = -a.vx; } VM.formC = {}; }
// 站位（球場座標）：serve＝發球前（發球隊照號位、接發球隊排陣型）、defense＝球在對面、cover＝對面要攻擊時前排沒攔網的人退後接吊球、attack＝我們在組織進攻
function vm6Spot(...a) { return aiEngine().vm6Spot(...a); }   /* B3：AI 在 engine/ai.js */
// 接發球陣型：前排中間手、舉對、舉球員在網前（不接）；其他人（約 3～4 個）左右排開接；後排舉球員躲在對應前排的後面，發球一出手就跑去舉球點
function vm6RecvForm(...a) { return aiEngine().vm6RecvForm(...a); }   /* B3：AI 在 engine/ai.js */
// 每球開始：真人自動放到站位（發球的人另外放到底線）；連線的人收到 form 自己移過去
function vm6PlaceHumans(srv) {
  const spots = {};
  for (const t of [0, 1]) for (const id of VM.rot[t]) { if (VM.ai.has(id) || id === srv) continue; const f = vm6Spot(t, id, 'serve'); spots[id] = [+f.x.toFixed(2), +f.z.toFixed(2)]; }
  vm6GoHome(spots[vmMe()]);
  if (NET.on) NET.tx.publish('vm', { e: 'form', spots, seq: VM.srvSeq });
}
function vm6GoSpot(...a) { return aiEngine().vm6GoSpot(...a); }   /* B3：AI 在 engine/ai.js */
function vm6GoHome(sp) { if (sp && VM.on && emoLater(() => vm6GoSpot(sp))) return; vm6GoSpot(sp); }   // 12-23 正在做動作：做完再站過去
// 發球的位置檢查（完整越位規則；12-23 起看球拋離手那一刻，見 vm6TossMark）：
//   前後：後排的人要比對應的前排離網遠（1↔2、6↔3、5↔4）
//   左右：同一排由右到左照號位——前排 2 在 3 的右邊、3 在 4 的右邊；後排 1 在 6 的右邊、6 在 5 的右邊
//   發球的人（1 號位）在底線外，不算；兩個都是 AI 就不用查（AI 一定站對）
function vm6Overlap() {
  if (vmSmallCount()) return vmSmallOverlap(); // WEB003B
  if (VM.tactics === 'rotation') return null;

  for (const t of [1 - VM.srvTeam]) {   // 發球方整隊不判越位，只判接發球那一隊
    const rot = VM.rot[t], sd = vmSide(t), at = (id) => { const a = VM.ai.get(id); if (a) return { d: Math.abs(a.tx), L: a.tz / sd }; const q = vmPos(id); return q ? { d: Math.abs(q.x), L: q.z / sd } : null; };
    const skip = (k) => t === VM.srvTeam && k === 0, both = (i, j) => VM.ai.has(rot[i]) && VM.ai.has(rot[j]);
    for (const [b, f] of [[0, 1], [5, 2], [4, 3]]) {
      if (both(b, f) || skip(b)) continue;
      const B = at(rot[b]), F = at(rot[f]); if (!B || !F) continue;
      if (B.d < F.d - 0.15) return { team: t, why: `位置錯誤（前後越位：${vmName(rot[b])}在 ${b + 1} 號位，要站在 ${f + 1} 號位${vmName(rot[f])}的後面）` };
    }
    for (const [r, l] of [[1, 2], [2, 3], [0, 5], [5, 4]]) {   // [右邊的號位, 左邊的號位]（索引）
      if (both(r, l) || skip(r) || skip(l)) continue;
      const R = at(rot[r]), Lf = at(rot[l]); if (!R || !Lf) continue;
      if (R.L > Lf.L + 0.15) return { team: t, why: `位置錯誤（左右越位：${vmName(rot[r])}在 ${r + 1} 號位，要站在 ${l + 1} 號位${vmName(rot[l])}的右邊）` };
    }
  }
  return null;
}
// 12-23 使用者「越位的判定是球拋離手就可以跑了，因為我常常一拋就跑然後被吹越位」：以前打到球那一刻才看站位（拋球到擊球約 1～1.5 秒，先跑就犯規）
//   → 球離手那一刻把站位判一次記下來（VM.tossOv），打出去時用記下來的結果；離手後跑去哪都不算
// 發球的人把球拋離手多久了（秒）；還沒拋、球還在手上＝null。蓄力中（手上有球）不算拋
function vmTossOut(srv = vmServer()) {
  const a = VM.ai.get(srv);
  if (a) { const e = a.srvPlan ? VM.t - a.srvPlan.t0 - AI_TOSS_REL : !VM.host && a.tossT0 != null ? (performance.now() - a.tossT0) / 1000 - AI_TOSS_REL : -1; return e >= 0 ? e : null; }   // 主機看電腦的發球計畫；加入的人看送來的拋球時間
  if (srv === vmMe()) { if (walk.serve) return walk.serve.t; const e = walk.jserve ? walk.jserve.t - JS_REL : -1; return e >= 0 ? e : null; }
  const T = NET.peers.get(srv)?.tossP, e = T && !T.end ? (performance.now() - T.t0) / 1000 - JS_REL : -1;   // 連線的人：出手點、拋了幾秒跟著狀態送來（peerTossSync）
  return e >= 0 && e < 4 ? e : null;
}
function vm6TossMark() {   // 主機每一格（發球階段）
  if (VM.tossOv && VM.tossOv.seq === VM.srvSeq) return;
  if (vmTossOut() == null) return;
  const ov = vm6Overlap(), free = ov && VM.team[ov.team].some((id) => !VM.ai.has(id) && emoBusy(id));   // 那一隊有人正在做動作被球拋出去打斷：這球不判越位
  VM.tossOv = { seq: VM.srvSeq, ov: free ? null : ov };
}
function vm6ServeOverlap() { const m = VM.tossOv; return m && m.seq === VM.srvSeq ? m.ov : vm6Overlap(); }   // 沒看到拋球（舊網頁、訊息掉了）才照打出去那一刻
// 誰接第一球：離落點近的人（舉球員、前排的中間手和舉對盡量不接；正在攔網的人不接）
function vm6Possession(...a) { return aiEngine().vm6Possession(...a); }   /* B3：AI 在 engine/ai.js */
function vm6SetterFor(...a) { return aiEngine().vm6SetterFor(...a); }   /* B3：AI 在 engine/ai.js */
// 舉出去的球：照它經過 2.8 m 高的地方找攻擊手（後排只有球在 3 公尺線後才能打）；真人優先（AI 不搶真人的球）
function vm6AttackerFor(...a) { return aiEngine().vm6AttackerFor(...a); }   /* B3：AI 在 engine/ai.js */
// 舉到哪個號位就是誰打：1＝前排大砲、2／6（快攻、高 3）＝前排攔中、3＝前排舉對（不在前排就前排右邊的人）、4＝後排大砲、5＝後排舉對；找不到才照離球近的
function vm6AttackerByCall(...a) { return aiEngine().vm6AttackerByCall(...a); }   /* B3：AI 在 engine/ai.js */
// AI 舉球員要舉給誰：前排主攻（4 號位）、前排中間手（快攻，傳得到位才打）、前排舉對（2 號位）、後排主攻（後排攻擊）；隊上真人喊球照喊的，沒喊也常常舉給他
function vm6ChooseSet(...a) { return aiEngine().vm6ChooseSet(...a); }   /* B3：AI 在 engine/ai.js */
// 攔網：只有前排；中間手跟著攻擊手移動，兩邊的人攔自己那一側（最多三人攔網）
function vm6BlockPick(...a) { return aiEngine().vm6BlockPick(...a); }   /* B3：AI 在 engine/ai.js */
// 離球最近、上一球不是他碰的 AI（舉壞了要有人救）
function vm6Nearest(...a) { return aiEngine().vm6Nearest(...a); }   /* B3：AI 在 engine/ai.js */
// AI 每一格：攔網 → 球在對面就守位置 → 球過來了：輪到自己接／舉／打才去碰，其他人照情況站位
function vm6Brain(...a) { return aiEngine().vm6Brain(...a); }   /* B3：AI 在 engine/ai.js */
// 對面要攻擊、前排沒上去攔網的人：中間手留在中間準備；兩邊的人（攻擊方向的斜對角）退到自己那一邊的 3 公尺線，接吊球和小斜線
function vm6OffBlock(...a) { return aiEngine().vm6OffBlock(...a); }   /* B3：AI 在 engine/ai.js */
// 前排攔中（真人或 AI）現在是不是已經跳在空中（舉球員看到就提早出手舉快攻）
function vm6AirMB(...a) { return aiEngine().vm6AirMB(...a); }   /* B3：AI 在 engine/ai.js */
// 新手教學的球路示範線（12-07 使用者：1 像素虛線很醜 → 跟比賽中球的光帶同一種感覺）：外層柔光＋亮芯，起點淡入、往落點慢慢亮，光點沿著路線往前流
let TUT_GLOW_TEX = null;
function tutGlowTex() {
  if (TUT_GLOW_TEX) return TUT_GLOW_TEX;
  const c = document.createElement('canvas'); c.width = 128; c.height = 2; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 128, 0);
  for (const [k, v] of [[0, 0], [0.12, 0.75], [0.5, 1], [0.92, 1], [1, 0.55]]) g.addColorStop(k, `rgba(255,255,255,${v})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 2); TUT_GLOW_TEX = new THREE.CanvasTexture(c); return TUT_GLOW_TEX;
}
function tutGlowPath(pts, color) {
  const g = new THREE.Group(); g.userData.noPick = true; if (pts.length < 2) return g;
  const curve = new THREE.CatmullRomCurve3(pts), n = Math.max(24, pts.length * 2), col = new THREE.Color(color);
  const mat = (o, add) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, alphaMap: tutGlowTex(), depthWrite: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
  const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.075, 10, false), mat(0.22, false)), core = new THREE.Mesh(new THREE.TubeGeometry(curve, n, 0.022, 8, false), mat(0.95, true));
  core.material.color.lerp(new THREE.Color('#FFFFFF'), 0.35); glow.renderOrder = 12; core.renderOrder = 13;
  const dots = []; for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat(0.9, true)); d.material.alphaMap = null; d.renderOrder = 14; dots.push(d); g.add(d); }
  g.add(glow, core); for (const o of g.children) o.userData.noPick = true;
  core.onBeforeRender = () => { const t = performance.now() / 1600; dots.forEach((d, i) => { const u = (t + i / 3) % 1; curve.getPointAt(u, d.position); const s = Math.sin(u * Math.PI); d.scale.setScalar(0.4 + 0.6 * s); d.material.opacity = 0.9 * s; d.updateMatrixWorld(); }); };
  return g;
}
function tutGlowDrop(o) { o.removeFromParent(); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
// 快攻（AI 舉球員要舉時）：這一球要不要打快攻先決定好；要打就照傳過來的球倒推——先在舉球員左前方後面等，
//   球快到舉球員手上時衝兩步，在舉球員碰到球前一下起跳（舉球那一刻已經在空中），舉球員再把球又低又快地送到手上
function vm6Quick(...a) { return aiEngine().vm6Quick(...a); }   /* B3：AI 在 engine/ai.js */
// cover：照攻擊手的位置排出 5 個區域——兩側近身各一（左右，不站助跑走廊）、往場中間的斜後方中段一個、後場兩角各一；
//   每個人分到離自己最近、還沒人去的那一區（不會全部擠到前面擋住攻擊手）；後排攻擊時近身的兩個站在 3 公尺線前、攻擊手左右兩側
function vm6CoverPlan(...a) { return aiEngine().vm6CoverPlan(...a); }   /* B3：AI 在 engine/ai.js */
function vm6CoverSpot(...a) { return aiEngine().vm6CoverSpot(...a); }   /* B3：AI 在 engine/ai.js */
// 連線的人：收到主機的輪轉表、局數
// 12-07 資安：比分、局數是主機（可能是別的玩家）送來的，會放進計分板 → 只收兩個數字，其他（例如塞程式碼）一律不收
function vmNums2(a) { return Array.isArray(a) && a.length === 2 && a.every((x) => Number.isFinite(x)) ? [Math.max(0, a[0] | 0), Math.max(0, a[1] | 0)] : null; }
function vm6Apply(d) {
  const before = vm6Idx(vmMe());
  VM.rot = d.rot; VM.sets = vmNums2(d.sets) || VM.sets || [0, 0]; VM.setNo = Math.max(1, Math.min(9, d.setNo | 0)); VM.rotN = vmNums2(d.rn) || VM.rotN;
  if (d.tactics) VM.tactics = d.tactics;
  vm6SyncRotationRoles();
  const now = vm6Idx(vmMe()); if (before >= 0 && now !== before) vm6RotToast();
}
// ---- 每一格
function vmUpdate(dt) {
  if (!VM.on) return;
  VM.t += dt;
  if (VM.host) {
    if (!state.items.some((i) => i.id === VM.c.id)) { vmStop(); toast('球場被改掉了，比賽結束'); return; }
    if (VM.next && VM.t >= VM.next.at) { const f = VM.next.fn; VM.next = null; f(); }
    if (VM.phase === 'serve') vmServeClock();
    if (VM.phase === 'serve' && VM.six) vm6TossMark();   /* 12-23 球離手那一刻記站位（越位） */
    if (VM.brk) vmBreakTick();   /* 12-21 局間休息：每 5 秒補送倒數 */
    if (VM.toQ != null) vmToTry();   /* 12-22 盃賽暫停：這球打完（死球）才停 */
    if (VM.phase === 'rally') vmJudgePenetration();
    if (VM.phase === 'rally') vmJudge();
    if (VM.ball) for (const q of balls.slice()) if (q !== VM.ball && !q.room) { ballsGroup.remove(q.m); balls.splice(balls.indexOf(q), 1); }
    for (const a of VM.ai.values()) vmAiStep(a, dt);
  }
  vmRenderAi(dt);
  vmMissStep(dt);
  vbWallFx();
}
const AI_TO = { p0: new THREE.Vector3(), p1: new THREE.Vector3(), v: new THREE.Vector3() };
// WEB-015: receiver-only snapshot timeline.
function vmAiSnapshot(a, row, now) {
  const [id, x, z, y, pose, sta, bs, jp, stamp] = row;
  const buf = a.netBuf || (a.netBuf = []), last = buf[buf.length - 1];
  if (last && stamp != null && last.stamp != null && stamp <= last.stamp) return;
  if (last) a.netGap = (a.netGap || 150) * 0.85 + Math.min(500, now - last.arrival) * 0.15;
  if (a.netOffset == null && stamp != null) a.netOffset = now - stamp * 1000;
  const t = stamp == null ? now : stamp * 1000 + a.netOffset;
  buf.push({ t, arrival: now, stamp, x, z, y, pose, sta, bs });
  while (buf.length > 2 && buf[1].t < t - 1000) buf.shift();
  a.netY = y; a.wx = x; a.wz = z; a.wfNet = row[9] === 1; if (a.wfNet && VM.ball?.dvHold?.id === id) VM.ball.dvHold = null;   // 撲空：球別停在他手邊
  const toss = pose === 25 || pose === 26;
  if (stamp != null) { const L = a.netLates || (a.netLates = []); L.push(now - stamp * 1000); if (L.length > 12) L.shift(); if (toss) a.srvD = L.slice().sort((p, q) => p - q)[L.length >> 1]; }   // srvD＝這陣子的消息平常什麼時候到（中間值）：發球照這個時間畫，見 vmTossE
  if (toss && (!last || last.pose !== pose)) { a._tossP0 = null; a.tossE = null; }   // 新的一次拋球：不能沿用上一次的起點
  // 電腦開始拋球：伺服器有送「拋了幾秒」（bs，負的＝會轉的高拋）就照它；沒有（舊伺服器，發球時 0.2 秒才送一次）就估在兩筆中間開始 → 拋起來的球才會剛好在真的發出去那一刻掉到手上
  if (pose === 25 || pose === 26) {
    const lat = netLat(VM.hostId) * 1000;
    if (bs) { const t0 = now - lat - Math.abs(bs) * 1000; a.tossT0 = last && last.pose === pose && a.tossT0 != null ? Math.min(a.tossT0, t0) : t0; a.tossSpin = bs < 0; }
    else if (!last || last.pose !== pose) { a.tossT0 = now - lat - (last ? clamp(now - last.arrival, 0, 200) / 2 : 0); a.tossSpin = pose === 26; }
    a.tossD0 = bs && stamp != null ? a.srvD + stamp * 1000 - Math.abs(bs) * 1000 - 10 : null;   /* 10 毫秒：打出去的消息到的那一格，畫面上是上一格的球 */
  } else a.tossT0 = a.tossD0 = null;
  if (jp && jp.s > (a.jpS || 0)) {
    a.jpS = jp.s; a.netLanded = false;
    const srv = a.srvD != null, age = srv ? Math.max(0, (now - a.srvD) / 1000 - jp.t) : Math.max(0, (stamp ?? jp.t) - jp.t) + netLat(VM.hostId);
    a.netJump = { ...jp, age }; if (srv) { a.netJump.srv = true; const v = Math.hypot(jp.vx || 0, jp.vz || 0); if (v > AI_TOSS_RUN.air) { a.netJump.vx *= AI_TOSS_RUN.air / v; a.netJump.vz *= AI_TOSS_RUN.air / v; } }   // 助跑跳發：送來的是起跳前衝的速度，空中其實慢一半多；照送來的畫，人會比球超前 1 公尺
  }
}
function vmAiJumpHeight(j, t) {
  const top = j.vy / j.g;
  return Math.max(0, t <= top ? j.vy * t - 0.5 * j.g * t * t : j.vy * j.vy / (2 * j.g) - 0.5 * j.g * j.down * (t - top) ** 2);
}
// 碰球前擺手的程度 0～1：球再過多久（真實秒數，房間球速放慢時球的時間比較慢）會掉到碰球高度、那時離這個人夠不夠近
//   舉球：AI 在球掉到 2.6 m 以下碰（engine/ai.js），擺手看 2.55 m；接球：球掉到 1.5 m 以下碰，看 1.3 m
const ANTIC = { lead: 0.42, full: 0.12, y: { set: 2.55, bump: 1.3 }, near: 1.7 };
function vmAnticW(b, at, role) {
  const p = b.m.position, v = b.v, g = 9.8 - (b.acc ? b.acc.y : 0); if (!v || g <= 0) return 0;
  const y0 = role === 'set' && vmAnticLow(b) ? ANTIC.y.bump : ANTIC.y[role];   // 傳得太低（到不了舉球高度）：AI 會低手墊舉 → 看墊球高度
  const d = v.y * v.y + 2 * g * (p.y - y0); if (d < 0) return 0;
  let tb = (v.y + Math.sqrt(d)) / g; if (tb < 0 && role === 'set' && AIL.on && p.y > 1.5) tb = 0;   // 12-25 球已經掉到手前面、還沒碰到：手繼續舉著（以前這幾格會開始放下）
  if (tb < 0) return 0;   // 往下掉經過碰球高度的那個時間（球的秒數）
  const real = tb / (VB.ts || 1), dh = Math.hypot(p.x + v.x * tb - at.x, p.z + v.z * tb - at.z);
  const st = role === 'set' && AIL.on, ld = st ? AIS.lead : ANTIC.lead, fu = st ? AIS.full : ANTIC.full;   // 12-25 電腦舉球：手早一點舉好等球
  if (real > ld || dh > (st ? 1 + 4 * real : ANTIC.near)) return 0;
  const k = clamp((ld - real) / (ld - fu), 0, 1), w = k * k * (3 - 2 * k); if (!st) return w;
  return Math.min(w, Math.max(clamp(1 - (dh - 0.7) / 2.6, 0, 1), dh < 1.7 ? clamp((0.45 - real) / 0.3, 0, 1) : 0));   // 還在跑過去：離落點越近手舉越高，不是到了才突然舉
}
// 現在是哪一隊碰的、第幾下、最後是誰。加入者（伺服器當裁判的比賽都是）自己的 VM.touch 永遠停在開局的值，要看同步來的 VM.tc
//   12-25 使用者「沒有先舉起來等球啊」「打 22 我接球他舉球，球快到手上了才做」：以前這裡只看 VM.touch → 連線時永遠當成要接球，
//   電腦舉球提早舉手、面向要舉的方向都沒作用，只剩伺服器碰球前 0.15 秒送來的舉手
const vmTouchNow = () => VM.host ? VM.touch || {} : VM.tc ? { team: VM.tc[0], n: VM.tc[1], last: VM.tc[2], blk: !!VM.tc[3] } : VM.srvId ? { team: vmTeamOf(VM.srvId), n: 3, last: VM.srvId, serve: true } : { team: -1, n: 0, last: null };   // 沒有 tc＝發球還在飛
// 連線時電腦的 a.x、a.z 停在開場那一點，要看畫面上的人站哪（1/2 起 vmPos 也是這樣）。12-26：兩個電腦互舉時朝錯邊、蹲錯人
const vmPosNow = (id) => vmPos(id);
// 球的最高點到不了舉球高度（再加 0.1 m）＝傳得太低
//   12-25 記住這一球最高到哪：以前只看現在的高度，正常的球掉到 2.65 m 以下也被當成低球 → 碰球前 0.1 秒手突然往下變墊球、再彈回來舉
function vmAnticLow(b) {
  const p = b.m.position, v = b.v, g = 9.8 - (b.acc ? b.acc.y : 0), y = p.y + (v.y > 0 ? v.y * v.y / (2 * g) : 0), T = vmTouchNow(), k = VM.srvSeq + '|' + T.team + '|' + T.n + '|' + T.last;
  if (!b._top || b._top.k !== k) b._top = { k, y }; else if (y > b._top.y) b._top.y = y;
  return b._top.y < ANTIC.y.set + 0.1;
}
// 跳起來舉、還沒碰到球：a.pose 還留著他上一個動作（發球、攔網、撲救），離地後會照那個畫 → 手突然掉下去再彈回來（12-25）。要當成舉手等球
const vmJumpSet = (a, Pa, Bl) => a.y > 0 && !(VM.host && a.swingT > 0) && a.pose !== 5 && a.pose !== 20 && !a.run && VM.phase === 'rally' && !!Bl && vmAnticRole(a, Pa, Bl) === 'set';
// 這一球輪到誰、做什麼：主機有 AI 的回合資料（VM.poss）就照它；加入者沒有 → 用這隊碰了幾下推（對面打過來＝接、自己隊碰過一下＝舉），
//   再挑球落到碰球高度時離那一點最近的那位 AI
function vmAnticRole(a, Pa, Bl) {
  if (Pa) return Pa.setter === a.id && Pa.stage === 1 ? 'set' : Pa.passer === a.id && Pa.stage === 0 && Bl && Math.sign(Bl.vx) === vmSide(a.team) ? 'bump' : null;
  if (VM.host || !Bl || Math.sign(Bl.vx) !== vmSide(a.team) && vmTouchNow().team !== a.team) return null;
  const T = vmTouchNow(), role = T.team !== a.team || T.blk ? 'bump' : T.n === 1 ? 'set' : null; if (!role) return null;
  if (role === 'bump' && VM.rp !== undefined) return VM.rp === a.id && Math.sign(Bl.vx) === vmSide(a.team) ? role : null;   // 1/2 裁判說誰要接（畫格的 rp，vmWireTick）：自己挑最近的會挑錯，旁邊的人白伸手。舊伺服器沒送才往下猜
  const b = VM.ball, p = b.m.position, v = b.v, g = 9.8 - (b.acc ? b.acc.y : 0), d = v.y * v.y + 2 * g * (p.y - ANTIC.y[role]); if (d < 0 || g <= 0) return null;
  const tb = (v.y + Math.sqrt(d)) / g, px = p.x + v.x * tb, pz = p.z + v.z * tb; let best = null, bd = Infinity; if (role === 'set' && vmL(px, pz)[0] * vmSide(a.team) < -0.1) return null;   // 12-26 球會先飛過網：不是要舉的球
  const key = T.team + '|' + T.n + '|' + T.last;
  if (role === 'set') { const S = VM.remoteSetters, id = VM.team[a.team].length === 2 ? VM.team[a.team].find((q) => q !== T.last) : S && S.key === key ? S[a.team] : null; if (id && id !== T.last) return id === a.id ? 'set' : null; }   // 2 對 2＝沒接球的那個；其他人數＝裁判說這一球輪到誰舉（真人舉＝電腦不舉手）
  const was = VM._an && VM._an.k === key ? VM._an.id : null;
  for (const q of VM.ai.values()) { if (q.team !== a.team || role === 'set' && q.id === T.last) continue; const dd = Math.hypot(q.av.g.position.x - px, q.av.g.position.z - pz) - (q.id === was ? 0.6 : 0); if (dd < bd) { bd = dd; best = q; } }   // 12-25 剛傳球的人不能再舉；選好就不換來換去
  if (best) for (const id of VM.team[a.team]) { if (!id || VM.ai.has(id) || id === T.last) continue; const h = vmPos(id); if (h) { const [hx, hz] = vmW(h.x, h.z); if (Math.hypot(hx - px, hz - pz) < bd - 0.3) return null; } }   // 真人比較近：他要舉、他要接
  if (best) VM._an = { k: key, id: best.id }; return best === a ? role : null;
}
// 連線時主機不送「誰要接、誰在準備攔網」→ 照球和碰了幾下自己看（只管姿勢；12-25 跟舉球沒先舉手同一個原因，以前連線時都直直站著）
//   等接球：球正往這邊來、離落點最近的那位先蹲低；6 對 6 隊友要攻擊時，攻擊手和舉球員以外的人蹲低準備救球
function vmGuestExpect(a, Bl) {
  if (VM.host || VM.phase !== 'rally' || !Bl) return false; const T = vmTouchNow(), sd = vmSide(a.team);
  if (T.team !== a.team || T.blk) { const p = vmPredL(Bl, 0.95); return Math.sign(Bl.vx) === sd && !!p && p.x * sd > 0.3 && vmAnticRole(a, null, Bl) === 'bump'; }   // 12-26 落在自己這邊才蹲：對面自己傳球時球也會往網子飛，網前的人以前會白蹲一下
  if (!VM.six || T.n !== 2 || T.last === a.id) return false;
  const p = vmPredL(Bl, 2.9) || Bl; let who = null, bd = Infinity;   // 攻擊手＝離球掉到打點最近的人
  for (const id of VM.team[a.team]) { const q = id && id !== T.last && vmPosNow(id); if (!q) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; who = id; } }
  return who !== a.id;
}
//   攔網前雙手舉在肩前：2 對 2、小人數，對面舉出去了（或球就在網子上面）、人在網前。6 對 6 前排另外有 vm6NetReady
function vmGuestBlk(a, x, z, Bl) {
  if (VM.host || VM.phase !== 'rally' || !Bl || a.y > 0 || (VM.six && !vmSmallCount())) return false;
  const T = vmTouchNow(), sd = vmSide(a.team), [lx] = vmL(x, z); if (T.serve || T.team !== 1 - a.team || lx * sd <= 0 || lx * sd > 1.35 || Bl.x * sd > 0) return false;
  return T.n === 2 || T.n === 1 && Math.abs(Bl.x) < 1.6 && Bl.y > 2.3;
}
/* 電腦在某個時間點的位置（連線時照現在時間畫，資料還沒到的那一段往前推）。seen：只用這個時間以前收到的資料
   推算的速度用至少 0.045 秒前那一筆算：比賽有事會馬上多送一筆，前後兩筆只隔 0.016 秒，公分四捨五入會把速度算錯 */
function vmAiAt(buf, time, seen = Infinity) {
  let n = buf.length; while (n > 1 && buf[n - 1].arrival > seen) n--;
  let l = buf[0], r = l; for (let i = 0; i < n; i++) { const q = buf[i]; if (q.t <= time) l = q; r = q; if (q.t >= time) break; }
  let x = l.x, z = l.z, y = l.y;
  if (r.t > l.t) { const f = clamp((time - l.t) / (r.t - l.t), 0, 1); x += (r.x - x) * f; z += (r.z - z) * f; y += (r.y - y) * f; }
  else if (time > l.t && n > 1) {
    let p = null; for (let i = n - 2; i >= 0 && l.t - buf[i].t < 400; i--) { p = buf[i]; if (l.t - p.t >= 45) break; }
    const span = p ? Math.max(45, l.t - p.t) / 1000 : 0, d = p ? Math.hypot(l.x - p.x, l.z - p.z) : 0;
    if (p && d / span < 10) { const k = Math.min(1, 7 * span / Math.max(d, 1e-6)) / span * 0.22 * (1 - Math.exp(-(time - l.t) / 220)); x += (l.x - p.x) * k; z += (l.z - p.z) * k; }   // 每秒 10 m 以上＝換位置，不往前推
  }
  return [x, z, y];
}
/* 12-31 使用者「發球看球都是在正常的位置被打出去，已經在腳的高度還打出去的要避免」：等發球時 0.2 秒才送一筆，衝刺、起跳的消息會晚到，人就慢半拍再一格跳上去。
     電腦的助跑和起跳每次都一樣（engine/ai.js SRV_RUN）→ 照拋了幾秒自己算，起跳的消息到了再照它 */
function vmSrvAhead(a, dt) {
  const P = a._tossP0; if (!P || a.pose !== 26 || a.netJump || a.tossD0 == null || a.tossE == null || VM.phase !== 'serve') return null;
  const R = AI_TOSS_RUN, e = a.tossE + dt, up = P.run ? R.up : AI_TOSS_T[1] - (R.T - R.up); if (e < (P.run ? R.go : up)) return null;
  const d = !P.run ? 0 : e < R.up ? R.v * (e - R.go) ** 2 / (2 * (R.up - R.go)) : R.v * (R.up - R.go) / 2 + R.air * (Math.min(e, R.T) - R.up);
  return { run: P.run, x: P.x + P.dx * d, z: P.z + P.dz * d, y: e > up ? vmAiJumpHeight({ vy: 4.2, g: JUMP_G, down: 1 }, e - up) : 0 };
}
function vmAiPlayback(a, dt, now, ox, oz) {
  if (VM.netPaused) return [ox, oz];
  const buf = a.netBuf;
  if (!buf?.length) return [ox, oz];
  if (VM.watchFrames) {
    const time = now - VM.watchOffset - 225;
    let left = buf[0], right = left;
    for (const row of buf) { if (row.stamp * 1000 <= time) left = row; right = row; if (row.stamp * 1000 >= time) break; }
    const fraction = right.stamp > left.stamp ? clamp((time / 1000 - left.stamp) / (right.stamp - left.stamp), 0, 1) : 0;
    a.y = left.y + (right.y - left.y) * fraction;
    if (a.poseC !== left.pose) { a.poseC = left.pose; a.poseT = 0; }
    a.poseT = (a.poseT || 0) + dt; a.pose = left.pose; a.bs = left.bs || 0; a.sta = left.sta;
    return [left.x + (right.x - left.x) * fraction, left.z + (right.z - left.z) * fraction];
  }
  const lpN = buf[buf.length - 1]; if (a.srvD != null && lpN.pose !== 25 && lpN.pose !== 26 && !a.netJump) a.srvD = null;   // 發完、落地了：慢慢追回現在的時間
  const delay = a.srvD != null ? clamp(a.srvD - (a.netOffset || 0), 0, 400) : VM.wire ? 0 : clamp(1.5 * (a.netGap || 150), 120, 300);
  a.netDelay = (a.netDelay ?? delay) + (delay - (a.netDelay ?? delay)) * (1 - Math.exp(-dt * (a.srvD != null ? 10 : 2)));
  const time = Math.max(a.netTime ?? -Infinity, now - a.netDelay); a.netTime = time;
  /* 12-14 使用者「多真人還是會卡、會順移」：以前新資料一到就每秒 8 m 拉過去。現在新資料讓位置變了多少就記在 ex／ez，
     照走路的速度慢慢修掉；起跳的差距分攤到跳到最高點之前 */
  const lp0 = buf[buf.length - 1]; let [x, z, y] = vmAiAt(buf, time);
  if (a.netSeen != null && lp0.arrival > a.netSeen && !a.netJump && !a.netJumpOn) { const [bx, bz] = vmAiAt(buf, time, a.netSeen); a.netEx = (a.netEx || 0) + bx - x; a.netEz = (a.netEz || 0) + bz - z; }
  a.netSeen = lp0.arrival;
  const j0 = a.netJump && a.netJump.x != null ? a.netJump : null, ahead = vmSrvAhead(a, dt);
  if (j0) {   // 起跳中：跳的弧線照現在時間播，人從起跳點照空中水平速度飄（2026-12-09：以前釘在起跳點、落地才拉回＝看起來瞬移）
    const j = j0, ft = Math.min(j.age + dt /* 27-01-02 跟高度（下面 j.age += dt）同一格的時間：以前慢一格，畫面一格長一格短時人在空中一頓一頓 */, j.vy / j.g * (1 + 1 / Math.sqrt(j.down || 1))); x = j.x + (j.vx || 0) * ft; z = j.z + (j.vz || 0) * ft;
    if (vmTeamOf(a.id) >= 0) { const sdA = vmSide(vmTeamOf(a.id)), [jx] = vmL(j.x, j.z), [lx, lz] = vmL(x, z); if (jx * sdA >= 0.3 && Math.abs(lz) < 5.4 && lx * sdA < 0.35) [x, z] = vmW(sdA * 0.35, lz); }   /* 12-15 使用者「電腦會穿過網子」：往網子飄的跳不能飄過網（主機那邊 engine/ai.js 停在離網 0.35 m） */
    if (a.netJumpOn !== j) { a.netJumpOn = j; a.netLeft = clamp(j.vy / j.g * 0.85 - j.age, 0.15, 0.45); a.netEx = ox - x; a.netEz = oz - z; }
  } else if (ahead && ahead.run) { x = ahead.x; z = ahead.z; a.netJumpOn = ahead; a.netEx = a.netEz = 0; }
  else if (a.netJumpOn) { a.netJumpOn = null; a.netEx = ox - x; a.netEz = oz - z; }   // 落地：從落地的地方接著走
  /* 12-22 使用者「6vs6電腦玩也覺得有延遲」「球或電腦一頓一頓」：新資料跟畫面的差距每秒收 12 倍（原本 7），電腦離伺服器上真正的位置比較近。
     verify-peer-smooth：離真正位置 15～30→12～18 cm，不會衝；離線模擬（伺服器比賽核心真實軌跡、延遲 50±40 ms）：6 對 6 速度差一半以上的格子 31→27%。
     試過「照原速度往前推到 0.25 秒」：網路忽快忽慢時電腦會突然衝（每分鐘 26～160 格），沒採用 */
  { const e = Math.hypot(a.netEx || 0, a.netEz || 0), k = e < 1e-4 || e > 3 ? 0 : j0 ? Math.max(0, 1 - dt / Math.max(0.1, a.netLeft)) : Math.max(Math.exp(-dt * 12), 1 - 3 * dt / e);
    if (j0) a.netLeft -= dt; a.netEx = (a.netEx || 0) * k; a.netEz = (a.netEz || 0) * k; x += a.netEx; z += a.netEz; }
  { const k = Math.hypot(x - ox, z - oz) > 3 || ahead && ahead.run || a.netJump && a.netJump.srv ? 1 : 1 - Math.exp(-dt * 30); x = ox + (x - ox) * k; z = oz + (z - oz) * k; }
  const lp = buf[buf.length - 1];   // 動作用最新一筆：跟球（照現在時間）對得上，不會球飛走了才揮手
  /* 12-30 撲救先撲出去、等伺服器的消息（07-z-dive-lead.js dvlEarly）；消息到了接著撲，不重來 */
  if (a._pre && (lp.pose >= 10 && lp.pose <= 12 || now - a._pre.t > 230)) { if (lp.pose >= 10 && lp.pose <= 12) a.poseC = lp.pose; a._pre = null; }
  const poseN = a._pre ? a._pre.pose : lp.pose; if (a.poseC !== poseN) { a.poseC = poseN; a.poseT = 0; }
  a.poseT = (a.poseT || 0) + dt; a.pose = poseN; a.bs = lp.bs || 0; if (lp.sta != null) a.sta = lp.sta;
  if (a.netJump) { const j = a.netJump; j.age += dt; y = vmAiJumpHeight(j, j.age); if (j.age > j.vy / j.g && y === 0) { a.netJump = null; a.netLanded = true; a.netGroundAt = j.t + j.vy / j.g * (1 + 1 / Math.sqrt(j.down)); } }
  else if (ahead) y = ahead.y;
  else if (a.netLanded) y = buf[buf.length - 1].stamp < a.netGroundAt ? 0 : a.netY;
  if (a.netJump && a.netJump.srv) { const j = a.netJump; if (j.dy == null) j.dy = (a.y || 0) - y; j.dy *= Math.exp(-dt * 12); y = Math.max(0, y + j.dy); }   // 消息說跳得比較低（沒體力）、比較晚：慢慢接過去，不跳一下
  a.y = y;
  return [x, z];
}
// 12-10 使用者「看隊友拋球都沒看到球從手上離開到發出去」：電腦發球先拋球（engine/ai.js srvPlan，pose 25／跳發 26），
//   這裡畫拋起來的那顆球：從手上（身前 0.25 m、1.25 m 高）拋起，AI_TOSS_T 秒後剛好掉到擊球點（跟 engine/ai.js 發球出手的位置一樣），真的球就從那裡出去
const AI_TOSS_T = [0.95, 1.05], AI_TOSS_REL = 0.28;   // 跟 engine/ai.js AI_TOSS 同一組；REL＝球離手的時間（之前在手上往上送，12-14）
// 拋了幾秒（加入者）：照伺服器的時間算；跟畫面上差一點就慢慢追，不跳
function vmTossE(a, dt) {
  if (a.tossT0 == null || VM.watchFrames) return (a.tossE = a.poseT);
  /* 12-31 以前照伺服器的「現在」畫（tossT0），打出去的消息還要一趟才到，球就先往下掉（助跑跳發來回 300 毫秒低半公尺以上）→ 照消息到的時間畫（tossD0），
     跟跳起來、揮手、真的球同一個延遲，和真人的拋球一樣（peerTossTime）。tossT0 照舊是伺服器的現在：判越位用的 */
  const want = (performance.now() - (a.tossD0 ?? a.tossT0)) / 1000, e = a.poseT <= dt * 1.5 || a.tossE == null ? want : a.tossE + dt;
  return (a.tossE = e + clamp(want - e, -dt * 0.5, dt * 0.5));
}
const vmTossSpin = (a, jp) => (a.srvPlan ? a.srvPlan.type === 'jump' || a.srvPlan.type === 'std' : a.tossSpin ?? jp);   // 會轉的發球＝單手高拋；飄球＝雙手、球不轉
// 別人拋球（2026-12-14）：收到出手點＋初速就照拋物線自己畫：球離手前跟著他的手、離手後每一格都順；時間扣掉網路延遲，跟真的球接得上
// 12-25 使用者「她拋起來球不見」：拋起來的球沒等到真的球（沒打到、裁判沒算到、網路頓住）就被收掉，場上一顆都沒有 → 照樣掉到地上、小彈兩下留著，真的球出現或換下一球才收
const vmRoundNow = () => (VM.wire && VM.wire.order ? VM.wire.order.round : VM.srvSeq);
function tossDrop(P, p1, v, h) {
  const g = 9.8, hl = (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * g * (p1.y - BALL_R)))) / g, r = h - hl;
  P.copy(p1).addScaledVector(v, r > 0 ? hl + 0.4 * (1 - Math.exp(-r / 0.4)) : h);
  if (r <= 0) { P.y -= 4.9 * h * h; return false; }
  P.y = BALL_R; if (typeof BALL_OPEN !== 'undefined' && BALL_OPEN.sand) return true;   // 沙灘、稻田、雪地：不彈
  for (let k = 0, u = (g * hl - v.y) * 0.5, t = r; k < 4; k++, u *= 0.5) { const d = 2 * u / g; if (t < d) { P.y += u * t - 4.9 * t * t; break; } t -= d; }
  return true;
}
function vmTossMissed(m, p1, v, h) { vmMissClear(); VM.missB = { m, p1: p1.clone(), v: v.clone(), h, rd: vmRoundNow() }; }   // 自己拋了沒打到（連線）：只是畫面上的球，不能打、不能撿
function vmMissClear() { const M = VM.missB; if (M) { ballsGroup.remove(M.m); VM.missB = null; } }
function vmMissStep(dt) {
  const M = VM.missB; if (!M) return;
  if (!VM.on || M.rd !== vmRoundNow() || VM.ball && balls.includes(VM.ball)) { vmMissClear(); return; }
  M.h += dt; tossDrop(M.m.position, M.p1, M.v, M.h);
}
/* 12-29 使用者「球整個掉下來了才發到，看起來像是用腳在發球」：以前拋球照對方的「現在」畫（扣掉延遲），可是打出去的消息還要一趟才到，這段時間球一直往下掉
     （來回 300 毫秒＝低 1.3 公尺）→ 畫的時間改成「消息到的時間」：跟揮手、跳起來（07-net.js netPeerSnapshot 的 sv）、真的球同一個延遲。
     k＝聽說他還在拋的最後一刻（拋了幾秒）、hit＝他打到的那一刻。t0 照舊是對方的現在：判越位、8 秒用的，不動 */
const TOSS_WAIT = 0.35, tossY = (T, e0, e = e0 - (T.z || 0)) => T.p1.y + T.v.y * (e - JS_REL) - 4.9 * (e - JS_REL) * (e - JS_REL);   // 真的球還沒到，最多在手邊等幾秒
function tossHeard(p2, T, now) {   // 這筆消息是拋出去幾秒時送的；lag＝這次拋球的消息平常晚多少（取比較早到的那四分之一）
  const st = p2.netStamp != null && p2.netOffset != null ? p2.netStamp : null, at = st == null ? now : st + p2.netOffset;
  T.off = st == null ? null : p2.netOffset; if (T.lates.length < 12) { T.lates.push(clamp(now - at, 0, 150)); T.lag = T.lates.slice().sort((a, b) => a - b)[T.lates.length >> 2]; }
  return st == null ? null : (st - T.s0) / 1000;
}
function peerTossSync(p2, d, from) {
  const q = d.tp, now = performance.now(), T0 = p2.tossP;
  if (T0 && !T0.end) { const k = tossHeard(p2, T0, now) ?? (now - T0.r0) / 1000; if (d.ts) { T0.k = Math.max(T0.k, k); if (d.b) T0.by = d.b[1]; } else if (k > JS_REL && (T0.by > 1.75 || tossY(T0, k) > 1.15)) { T0.hit = k; T0.h0 = null; } }   // 拋了沒打到是掉到 1 公尺才收，比那高＝打到了
  if (d.b && !d.ts && p2.tossP && p2.tossP.end) p2.tossP = null;   // 手上又拿到球了：地上那顆收掉
  if (Array.isArray(q) && q.length === 8 && q.every(Number.isFinite) && d.b && Math.hypot(q[0] - d.x, q[2] - d.z) < 3 && Math.hypot(q[3], q[4], q[5]) < 20) {
    const t0 = now - q[6] * 1000 - netLat(from) * 1000, T = p2.tossP;
    if (T && !T.end && Math.abs(t0 - T.t0) < 600) { T.t0 = Math.min(T.t0, t0); T.r0 = Math.min(T.r0, now - q[6] * 1000); return; }   // 同一次拋球：用最早到的那筆對時（比較準）
    p2.tossP = { p0: p2.ball && p2.ball.visible ? p2.ball.position.clone() : new THREE.Vector3(...d.b), p1: new THREE.Vector3(q[0], q[1], q[2]), v: new THREE.Vector3(q[3], q[4], q[5]), t0, e: null, spin: !!q[7], end: 0, s0: p2.netStamp != null ? p2.netStamp - q[6] * 1000 : null, r0: now - q[6] * 1000, off: null, lates: [], lag: 0, k: q[6], hit: null, h0: null, w: 0 };
    tossHeard(p2, p2.tossP, now);
  } else if (!d.ts && p2.tossP && !p2.tossP.end) { p2.tossP.end = now; p2.tossP.rd = vmRoundNow(); }   // 打出去了（或沒打到）
}
// 這一格畫到拋球的第幾秒（T.e）：照消息到的時間走；打到了、或球掉到手邊還沒有新消息＝放慢停在手邊，最多 TOSS_WAIT 秒，之後照常往下掉
function peerTossTime(p2, T, now, dt) {
  const want = (now - (T.off == null ? T.r0 : T.s0 + T.off + T.lag)) / 1000; if (T.e == null) { T.e = want; return; }
  if (T.hit != null && (T.h0 != null || T.e + dt >= T.hit)) {
    if (T.h0 == null) { T.h0 = Math.max(T.e, T.hit); T.gap = clamp(0.04 - (T.h0 - T.hit), 0.012, 0.04); T.ha = 0; }
    T.ha += dt; const over = T.ha - TOSS_WAIT; T.e = over <= 0 ? Math.max(T.e, T.h0 + T.gap * (1 - Math.exp(-T.ha / T.gap))) : T.e + dt * Math.min(1, over / 0.15); return;
  }
  let step = dt + clamp(want - T.e - dt, -dt * 0.5, dt * 0.5);
  if (T.hit == null && !T.end && T.e > JS_REL && T.v.y < 9.8 * (T.e - (T.z || 0) - JS_REL) && tossY(T, T.e) - (p2.y || 0) < 2.5) {   // 往下掉到手邊了
    const r = T.w < TOSS_WAIT ? clamp(1 - (T.e - T.k - 0.1) / 0.04, 0, 1) : Math.min(1, (T.w - TOSS_WAIT) / 0.15); T.w += r < 1 ? dt : 0; step = T.w > TOSS_WAIT ? dt * r : Math.min(step, Math.max(step * r, 0));
  }
  T.e += step;
}
function peerTossDraw(p2, av, dt) {
  const T = p2.tossP; if (!T || !p2.ball) { av._toB = av._srvBall = null; return false; }
  const now = vmWireNow() /* 跟拋球的人同一個時間 */, live = VM.on ? VM.ball && balls.includes(VM.ball) : balls.some((q) => q.room);
  if (T.end && (live || (VM.on ? T.rd !== vmRoundNow() : now - T.end > 250))) { if (live) tossSeen(p2.id, p2.ball.position); p2.tossP = null; p2.ball.visible = false; av._toB = av._srvBall = null; return true; }
  if (!T.end && now - T.t0 > 4000) { p2.tossP = null; av._toB = av._srvBall = null; return false; }
  const e0 = T.e; peerTossTime(p2, T, now, dt);
  if (e0 != null && T.e > JS_REL) {   // 12-31 掉到手邊放慢等手，跟發球的人自己看到的一樣（06-interact.js srvWait）
    const P = p2.ball.position, y = p2.y || 0, hv = T.y0 == null ? 0 : clamp((y - T.y0) / Math.max(dt, 1e-3), -5, 5), st = Math.max(0, T.e - e0);
    if (st) srvLag(T, T.e - JS_REL, Math.min(st, T.e - JS_REL), T.p1.y, T.v.y, y + EYE + 0.75, hv, Math.hypot(P.x - p2.x, P.z - p2.z) < 1.3);
  }
  T.y0 = p2.y || 0; const h = T.e - (T.z || 0) - JS_REL, P = p2.ball.position;
  if (h < 0) tossCarry(P, T.p0, T.p1, T.v, T.e / JS_REL, JS_REL);
  else if (!tossDrop(P, T.p1, T.v, h)) { if (T.spin) p2.ball.rotateOnWorldAxis(TOSS_V.set(T.v.z, 0, -T.v.x).normalize(), dt * TOSS_SPIN); }
  tossSeen(p2.id, P); if (T.end && now - T.end > 250) { av._toB = av._srvBall = null; return true; }   // 手不再跟著掉下去的球
  avTossHand(av, p2.ball, T.e, JS_REL, !T.spin);
  const up = P.y - (p2.y || 0); av._srvBall = h > 0 && T.v.y - 9.8 * h < 0 && up > 1.8 && up < 3.1 && Math.hypot(P.x - p2.x, P.z - p2.z) < 1 ? p2.ball : null;   // 球掉到手邊：揮臂的手伸過去
  return true;
}
// 發出去那一刻：記住畫面上拋起來的球最後在哪，真的球從那裡接過去（0.1 秒左右滑到真正的位置），不會突然出現在前面一公尺多
const TOSS_SEEN = { id: null, p: null, t: -1e9 };
function tossSeen(id, p) { TOSS_SEEN.id = id; TOSS_SEEN.p = p.clone(); TOSS_SEEN.t = performance.now(); }
function tossHandoff(actor) {
  const a = VM.ai && VM.ai.get(actor), now = performance.now(); if (a && a._toss && a._toss.visible) { tossSeen(actor, a._toss.position); a._toss.visible = false; a._tossEnd = now; }
  const p2 = NET.peers.get(actor); if (p2 && p2.tossP) { p2.tossP = null; p2.av._toB = p2.av._srvBall = null; if (p2.ball) p2.ball.visible = false; }
  return TOSS_SEEN.id === actor && now - TOSS_SEEN.t < 300 ? TOSS_SEEN.p : null;
}
// 12-29 使用者「跳發的時候怎麼不是衝刺啊」：電腦跳發助跑（engine/ai.js SRV_RUN）。T＝拋球到打幾秒、d＝這段時間人往前幾公尺，數字要跟那邊一起改
//   加入的人看他站多後面就知道會不會助跑（舊伺服器的電腦站在 9.8 m 原地跳），不用多送訊息
const AI_TOSS_RUN = { T: 1.7, d: 2.65, x: 10.6, go: 0.59, up: 1.25, v: 4.8, air: 2.2 };   // go＝開始跑、up＝起跳、v＝起跳前多快、air＝空中往前多快
const vmTossRun = (a, av, jp) => jp && (a.srvPlan ? !!a.srvPlan.run : a._tossP0 ? a._tossP0.run : Math.abs(vmL(av.g.position.x, av.g.position.z)[0]) > AI_TOSS_RUN.x);
// 該打到了、真的球還沒來 late 秒：球放慢停在手邊；0.35 秒還沒來（網路頓住、人也落地了）才慢慢沉到頭上（離地 2 公尺），不會掉到腳邊。drop＝可以再掉幾公尺、u＝這時往下掉多快
function vmTossWait(late, drop, u) {
  const g = 0.03, low = (Math.sqrt(u * u + 19.6 * drop) - u) / 9.8, k = 1 - Math.exp(-Math.max(0, late - 0.35) / 0.3); return g * (1 - Math.exp(-late / g)) * (1 - k) + low * k;
}
function vmTossBall(a, av, jump, e, dt = 0, spin = jump) {
  const run = vmTossRun(a, av, jump), T = run ? AI_TOSS_RUN.T : AI_TOSS_T[jump ? 1 : 0];
  const late = e > T && !VM.host && !VM.watchFrames && VM.phase === 'serve' && a._toss ? e - T : 0; if (late) e = T;   /* 加入者：真的球還沒收到，拋起來的球停在手邊（下面 vmTossWait），不要消失（12-25：以前最多等 0.35 秒，網路頓久一點就不見） */
  if (e < 0 || e > T + 0.02) { if (a._toss) { if (a._toss.visible) a._tossEnd = performance.now(); a._toss.visible = false; } a._tossP0 = null; return; }
  if (!a._toss) { a._toss = newBallMesh(); a._toss.userData.held = true; scene.add(a._toss); }
  if (!a._tossP0 || e < 0.05) { const sd = vmSide(a.team), [x0, z0] = vmW(0, 0), [x1, z1] = vmW(-sd, 0); a._tossP0 = { run, x: av.g.position.x, z: av.g.position.z, dx: x1 - x0, dz: z1 - z0 }; }
  const P = a._tossP0, R = AI_TOSS_REL, F = T - R, fh = 0.36, f0 = 0.33, f1 = (jump ? 0.6 : 0.3) + (run ? AI_TOSS_RUN.d : 0), y0 = jump ? 2.05 : 1.85, y1 = jump ? 3.25 : 2.4;
  AI_TO.p0.set(P.x + P.dx * fh, 1.22, P.z + P.dz * fh); AI_TO.p1.set(P.x + P.dx * f0, y0, P.z + P.dz * f0);
  AI_TO.v.set((P.dx * (f1 - f0)) / F, (y1 - y0 + 4.9 * F * F) / F, (P.dz * (f1 - f0)) / F);
  if (late) e += vmTossWait(late, y1 - 2, 9.8 * F - AI_TO.v.y);
  if (e < R) tossCarry(a._toss.position, AI_TO.p0, AI_TO.p1, AI_TO.v, e / R, R);
  else { const h = e - R; a._toss.position.copy(AI_TO.p1).addScaledVector(AI_TO.v, h); a._toss.position.y -= 4.9 * h * h; if (spin) a._toss.rotateOnWorldAxis(TOSS_V.set(-P.dz, 0, P.dx), -dt * TOSS_SPIN); }
  a._tossSp = spin && e > R; a._toss.visible = true;
}
// 2026-12-15 使用者：6 對 6 前排電腦貼網準備攔網——我方發球時、球在對面時，網前（1.35 m 內）的前排電腦面向對面、雙手舉在肩前；加入者也看得到（只看位置和球，不用多送訊息）
function vm6NetReady(a, x, z) {
  if (!VM.six || vmSmallCount() || a.y > 0 || (VM.phase !== 'serve' && VM.phase !== 'rally') || !vm6Front(a.id)) return false;
  const [lx] = vmL(x, z), sd = vmSide(a.team); if (lx * sd <= 0 || lx * sd > 1.35) return false;
  const srv = VM.host ? vmServer() : VM.srvId, ours = !!srv && vmTeamOf(srv) === a.team; if (VM.phase === 'serve') return ours;
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : null; if (!b) return false;
  if (VM.host ? VM.touch.serve : !VM.tc) return ours;   // 發球還在飛：只有發球那隊舉手（不能攔發球，接發球那隊的前排不舉）
  return Math.sign(vmL(b.m.position.x, b.m.position.z)[0]) === -sd;
}
// 27-01-02 攔網起跳前先蹲：真人膝蓋彎到 80～95 度才跳，以前從半蹲 40 度直接離地。對面舉出去的球再 0.75 秒內落到打點、就在他面前 → 0～1 蹲多少
//   看球算，連線看到的電腦也一樣；球打出去或沒往這邊來就放開
function vmBlkDip(a, x, z, Bl) {
  if (VM.phase !== 'rally' || !Bl) return 0; const T = vmTouchNow(), sd = vmSide(a.team); if (T.serve || T.team !== 1 - a.team || T.n !== 2 || Bl.x * sd > 0) return 0;
  const h = vmPredL(Bl, 2.9), t = h ? h.t : Bl.vy < 0 && Bl.y > 2.3 ? 0.1 : 9, [, lz] = vmL(x, z); if (h && Math.abs(h.x) > 3) return 0;
  return lifeEase(clamp((0.75 - t) / 0.25, 0, 1)) * clamp((1.9 - Math.abs((h ? h.z : Bl.z) - lz)) / 0.5, 0, 1);
}
function vmRenderAi(dt) {
  const k = 1 - Math.exp(-dt * 12); lifeTick();
  for (const a of VM.ai.values()) {
    const av = a.av; let x, z;
    if (VM.host) [x, z] = vmW(a.x, a.z);
    else [x, z] = vmAiPlayback(a, dt, vmWireNow(), av.g.position.x - (a._sfx || 0) - (a._dvl ? a._dvl.x : 0), av.g.position.z - (a._sfz || 0) - (a._dvl ? a._dvl.z : 0));   // 12-26 使用者「他就在網子上卡住然後閃爍」：扣掉上一格為了舉球挪的那一點，不然每一格都從挪過的地方再挪，越拉越遠
    if (typeof rhXZ === 'function') { const o = rhXZ(a.id, av.g.position.x, av.g.position.z, dt); if (o) { x = o[0]; z = o[1]; } }   // 12-18 結算：走到圍圈的位置（07-z-result-hi5.js）
    const sb = VM.ball && balls.includes(VM.ball) ? VM.ball : null, sf = AIL.on ? ailSetFace(a, x, z, sb, VM.poss[a.team], sb && vmBallL(sb), dt) : null; a._sfx = sf ? sf.x - x : 0; a._sfz = sf ? sf.z - z : 0; if (sf) { x = sf.x; z = sf.z; }   // 12-25 舉球：面向要舉的方向（07-z-ai-look.js）
    if (typeof dvlStep === 'function') [x, z] = dvlStep(a, av, x, z, dt);   // 12-30 撲救：人先退好，球才會落在手前面（07-z-dive-lead.js）
    const sp = Math.hypot(x - av.g.position.x, z - av.g.position.z) / Math.max(dt, 1e-3);
    if (!VM.host) sqFromMotion(a, x, z, a.y, dt);   /* 加入者：AI 的腳步聲（主機在 vmAiStep 裡播） */
    av.g.position.set(x, 0, z); av.body.position.y += (a.y - av.body.position.y) * (VM.host ? 0.6 : 1);
    const sd = vmSide(a.team), [ax, az] = vmW(0, 0), [bx, bz] = vmW(sd, 0); let ry = Math.atan2(ax - bx, az - bz);
    const live = !!VM.ball && balls.includes(VM.ball), bb = live ? VM.ball : VM.phase === 'serve' ? null : balls.find((q) => q.room);   // 12-26 使用者「電腦發球姿勢很怪 站側的」：發球時球還沒出手，以前改看地上那顆上一球的球，整個人歪 50 度
    if (bb) { const ddx = bb.m.position.x - x, ddz = bb.m.position.z - z, dd = Math.hypot(ddx, ddz), [blx] = vmL(bb.m.position.x, bb.m.position.z); if (dd > 0.3 && dd < 10 && Math.sign(blx) === sd) ry = Math.atan2(ddx, ddz); }
    if (ailOn() && !(bb && Math.sign(vmL(bb.m.position.x, bb.m.position.z)[0]) === sd)) ry = ailFace(Math.atan2(ax - bx, az - bz), x, z, bb);   // 12-24 球在對面也看著球（07-z-ai-look.js）
    if (VM.phase === 'serve' && !live && a.id === (VM.host ? vmServer() : VM.srvId)) ry = Math.atan2(ax - bx, az - bz);   // 發球的人正對球網
    const netR = vm6NetReady(a, x, z); if (netR) ry = Math.atan2(ax - bx, az - bz);   // 準備攔網：面向對面，不回頭看自己隊的發球
    const js = AIL.on && !!sb && vmJumpSet(a, VM.poss[a.team], vmBallL(sb)), ps = js ? 20 : a.pose;   // 跳起來舉：舉手等球
    if (ps === 9 && (a.y > 0.02 || av.body.position.y > 0.02)) ry = Math.atan2(ax - bx, az - bz);   // 12-15 使用者「電腦攔網在空中會轉身體，球有更大的空檔飛過去」：攔網跳起來到落地都正對網子（以前球過網到自己這邊就轉頭看球，手跟著轉開）
    const sfOn = !!sf && sf.ry != null; if (sfOn) ry = sf.ry;
    if (a.faceW) ry = Math.atan2(a.faceW.x - x, a.faceW.z - z);   // 擊掌：面向圍起來的中間
    if ((!VM.host || a.swingT > 0 || a.y > 0) && ((ps >= 10 && ps <= 12) || ps === 24)) ry = av.g.rotation.y;   // 12-07 撲救倒地中不轉身（以前趴著還一直轉向球＝在地上原地轉圈）
    ry += lifeTurn(av, ry, a._lvx = (a._lvx || 0) + ((x - av._lx || 0) / Math.max(dt, 1e-3) - (a._lvx || 0)) * Math.min(1, dt * 12), a._lvz = (a._lvz || 0) + ((z - av._lz || 0) / Math.max(dt, 1e-3) - (a._lvz || 0)) * Math.min(1, dt * 12), a.y > 0 || a.swingT > 0 || (!VM.host && a.pose > 0) || !!a.faceW || !!a.antic || !!netR || sfOn, a.team); av._lx = x; av._lz = z;   // 12-24 轉身追球（07-z-life.js）
    let dr = ry - av.g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); av.g.rotation.y += dr * Math.min(1, dt * (sfOn ? sf.hit ? 26 : 7 : a.antic === 20 || a.pose === 20 && a.swingT > 0 || a.faceW ? 14 : 8));   // faceW：擊掌快一點轉過去，手才不用往後伸   // 12-25 舉手等球：快一點轉正，碰球時面向球
    av.phase += dt * Math.min(12, sp * 5.5);
    // AI：碰球那一下照動作做（swingT 從 0.35～0.4 倒數＝動作進度）；攔網的人在網前雙手舉在肩前；球在場上時低重心準備
    a._airT = a.y > 0 ? (a._airT || 0) + dt : 0;   // 離地幾秒（空中動作照這個）
    let P2 = !VM.host ? ps : a.swingT > 0 || a.y > 0 ? ps : a.appr ? 13 : 0; if (sfOn && (P2 === 2 || P2 === 23)) P2 = sf.back ? 23 : 2;   // 往身後舉＝背舉的手
    const pr2 = !VM.host ? a.poseT / 0.45 : P2 === 5 ? a._airT / 0.45 : 1 - clamp(a.swingT / (P2 === 4 ? 0.35 : 0.4), 0, 1);
    // AI：只有這一球輪到他接、球正往他那邊來才蹲
    const Pa = VM.poss[a.team], Bl = VM.ball && balls.includes(VM.ball) ? vmBallL(VM.ball) : null, expect = VM.phase === 'rally' && Pa && ((Pa.passer === a.id && Pa.stage === 0 && Bl && Math.sign(Bl.vx) === vmSide(a.team)) || (VM.six && Pa.stage === 2 && Pa.attacker && Pa.attacker !== a.id && Pa.setter !== a.id && VM.touch.team === a.team)) || vmGuestExpect(a, Bl), blkG = vmGuestBlk(a, x, z, Bl);   // 6 對 6：隊友攻擊時，cover 的人蹲低準備救球
    let pz = P2 ? avPoseOf(P2, pr2) : a.blk || netR || blkG ? AVP.blockReady : expect ? AVP.ready : ailOn() ? ailPose(a, Bl, dt) : AVP.idle, kk = P2 === 4 ? 0.5 : k;
    if (!(a.y > 0)) { const c = pz === AVP.blockReady ? vmBlkDip(a, x, z, Bl) : 0; a._bd = (a._bd || 0) + clamp(c - (a._bd || 0), -dt * 4, dt * 5); if (a._bd > 0 && !P2) pz = avMix(pz, AVP.blkDip, a._bd); } else a._bd = 0;   // 27-01-02 對面快打到了：先蹲下去再跳（只有姿勢；起跳時間、高度照舊）
    // 碰球前先擺好手（2026-11-20 使用者：舉球的手還沒舉起來球就出去了）：AI 碰到球那一格才切動作，手是球走了才舉。
    //   這一球輪到他舉／接、球再 ANTIC.lead 秒就到碰球高度 → 先把手擺到位（舉球＝雙手舉到額頭上方等球、接球＝前臂平台）。只改畫面、不加連線訊息。
    a.antic = js ? 20 : 0;
    if (!P2 && !a.blk && !blkG && VM.phase === 'rally' && VM.ball && balls.includes(VM.ball)) {
      const role = vmAnticRole(a, Pa, Bl);
      const w = role ? vmAnticW(VM.ball, av.g.position, role) : 0;
      const up = role === 'set' && !vmAnticLow(VM.ball);   // 舉球＝雙手舉到額頭上方；接球、太低的球（低手墊舉）＝前臂平台
      if (w > 0) { pz = avMix(pz, up ? AVP.setReady : AVP.bump, w); if (w > 0.5) a.antic = up ? 20 : 21; }
    }
    if (sfOn && sf.u >= 0 && (!P2 || P2 === 2 || P2 === 23 || P2 === 20)) pz = avMix(ailSetPose(sf.u, sf.back), pz, lifeEase(clamp((sf.u - 450) / 350, 0, 1)));   // 12-25 舉球：緩衝 → 推 → 手留在上面 → 慢慢放下
    if (P2 === 9 && a.bs) { const [ox, oz] = vmW(0, a.bs), [cx, cz] = vmW(0, 0), r = av.g.rotation.y; pz = avBlockPose((ox - cx) * -Math.cos(r) + (oz - cz) * Math.sin(r)); }   // 攔網雙手往左右移（換算成人物的右手邊）
    if (P2 === 4 && a.y <= 0.05 && a.swingT > 0.3) pz = AVP.spikeHit;
    av._srvBall = null; av._srvK = null; av._toB = null;
    if ((P2 === 25 || P2 === 26) && VM.phase === 'serve') { const jp = P2 === 26, Tt = vmTossRun(a, av, jp) ? AI_TOSS_RUN.T : AI_TOSS_T[jp ? 1 : 0], e = VM.host ? Tt + 0.2 - a.swingT : vmTossE(a, dt), sp1 = vmTossSpin(a, jp); vmTossBall(a, av, jp, e, dt, sp1); pz = jp ? avTossPose(e, AI_TOSS_REL, !sp1) : avServeArm(e, AI_TOSS_REL, Tt, !sp1); kk = 0.5; avTossHand(av, a._toss?.visible ? a._toss : null, e, AI_TOSS_REL, !sp1);
      if (Tt === AI_TOSS_RUN.T && e > AI_TOSS_RUN.go) { const s = clamp((e - AI_TOSS_RUN.go) / 0.15, 0, 1), u = clamp((e - AI_TOSS_RUN.up + 0.3) / 0.16, 0, 1); pz = avMix(avMix(pz, { ...AVP.idle, head: [-0.45, 0] }, s), AVP.approach, u); }   // 助跑：頭看著球、手放下來跟著跑步擺，最後一步雙手甩到後面（跟手機版真人一樣）
      if (jp && a.y > 0.05) pz = avAirPose(a._airT);
      if (e > Tt - 0.13) { pz = avMix(pz, AVP.spikeHit, clamp((e - Tt + 0.13) / 0.11, 0, 1)); if (a._toss?.visible) { av._srvBall = a._toss; av._srvK = clamp((e - Tt + 0.11) / 0.08, 0, 1); } }   // 打之前 0.13 秒才揮：手從頭後面甩上去、最後 0.1 秒對到球（js/avatar-real.js spikeOnBall）。以前 0.35 秒前就一格跳到球那邊舉著等
    } else if (a._toss && !(P2 === 4 && a._toss.visible && !VM.host && !VM.watchFrames && VM.srvId === a.id && !(VM.ball && balls.includes(VM.ball)))) {   /* 揮手的姿勢比真的球早到：拋起來的球先留著 */
      if (a._toss.visible) a._tossEnd = performance.now(); a._toss.visible = false; }
    if (P2 === 4 && performance.now() - (a._tossEnd || -1e9) < 200 && VM.ball && balls.includes(VM.ball)) av._srvBall = VM.ball.m;   // 剛發出去那一下：手還貼著球
    av.fall = P2 >= 10 && P2 <= 12 ? { a: 1, d: DIVE_D[P2 - 10], t: VM.host ? 1.25 - a.swingT : a.poseT } : P2 === 24 ? { a: 1, d: 0, fish: 'slip', t: VM.host ? 1.25 - a.swingT : a.poseT } : null;   // 撲救：整個人往撲的方向倒
    avDrive(av, pz, kk, sp, a.y > 0.05);
  }
  vmStaRings();
  vmHud();
}
// 隊友腳下的體力圓環：剩幾格＝還有多少體力；青綠＝夠、黃＝一半以下、紅＝快沒了（只看得到自己隊的）
//   2026-12-23 使用者「體力圈改好看、更能讓玩家注意到體力，參考發球跟扣球的那個」：米白框＋墨黑底＋十格，顏色跟體力條同一組；快沒了會一脹一縮
//   12-25 省畫圖：以前一個人拆四件各畫一次（外框、黑底、用掉的格子、剩下的格子），五個隊友二十筆 → 顏色和透明度寫在頂點上併成一件，照同樣順序疊，樣子不變；材質全部人共用
const STA_RING = new Map(), staGeoMap = new Map(), STA_COL = { '': '#1E9489', mid: '#FFB81C', low: '#FF3B2F' };
let STA_MAT = null;
function staGeo(n, kind) {   // n＝剩幾小段（40 小段排成 10 格，格跟格中間留縫）
  const key = n + kind; let g = staGeoMap.get(key); if (g) return g;
  const pos = [], col = [], idx = [], c = new THREE.Color();
  const strip = (angs, r0, r1, y, color, op) => { c.set(color); const o = pos.length / 3; for (const t of angs) for (const r of [r0, r1]) { pos.push(Math.cos(t) * r, y, -Math.sin(t) * r); col.push(c.r, c.g, c.b, op); } for (let k = 0; k < angs.length - 1; k++) { const q = o + k * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } };
  const full = Array.from({ length: 49 }, (_, k) => k / 48 * Math.PI * 2), arc = (m, y, color, op) => { for (let k = 0; k < m; k++) { const a = Math.PI / 2 - k * Math.PI / 20, b = a - Math.PI / 20 * (k % 4 === 3 ? 0.55 : 1); strip([b, (a + b) / 2, a], 0.59, 0.68, y, color, op); } };
  strip(full, 0.7, 0.73, 0, '#FFF4DF', 0.95); strip(full, 0.57, 0.7, 0, '#101723', 0.94);   // 12-26 使用者「隊友地板上的體力條改細一點」：整圈粗 31.5 → 16 公分，外圈大小不變
  arc(40, 0.0015, '#FFF4DF', 0.26);   // 用掉的格子（12-24 使用者「紅色的地方也有一格一格」：整圈都看得到 10 格，縫是深色，紅格子在紅色球場上才分得開）
  arc(n, 0.003, STA_COL[kind], 1);
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); staGeoMap.set(key, g); return g;
}
function staRingMesh() {
  // 深度往前推：遠處也不會跟地板打架。depthTest 要開（12-17 使用者「隊友的體力圈把我人物遮住了」），靠抬高 7 cm＋深度往前推不被地板蓋掉
  STA_MAT ||= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  const r = new THREE.Mesh(staGeo(40, ''), STA_MAT); r.renderOrder = 20; r.raycast = () => {}; r.userData.sta = 1; r.key = '40'; return r;   // 排在所有地板貼圖（球場線、標誌）之後才畫：不會被半透明的地板貼圖蓋掉
}
function vmStaRings() {
  const my = VM.on && VM.phase !== 'over' && !RP.on ? vmTeamOf(vmMe()) : -1, seen = new Set();
  if (my >= 0 && VBSettings.values.rings) for (const id of VM.team[my]) {
    if (id === vmMe()) continue;
    const a = VM.ai.get(id), p2 = a ? null : NET.peers.get(id), g = a ? a.av.g : p2 && p2.av ? p2.av.g : null, v = a ? a.sta ?? 1 : p2 ? p2.sta : null;
    if (!g || v == null) continue;
    let r = STA_RING.get(id);
    if (!r) { r = staRingMesh(); scene.add(r); STA_RING.set(id, r); }
    seen.add(id); r.visible = true; mapLayFlat(r, g.position.x, g.position.z, 0.86, 0.07);   // 抬高一點：球場地板比地面高幾公分，不然會被蓋住；沙灘、雪地照地面高低放（12-23 使用者：沙堆把體力圈遮一半）
    const n = Math.round(clamp(v, 0, 1) * 40);
    const kd = staKind(v), key = n + kd; if (key !== r.key) { r.key = key; r.geometry = staGeo(n, kd); }
    r.scale.setScalar(v < 0.3 ? 1.08 + 0.1 * Math.sin(performance.now() / 110) : 1);
  }
  for (const [id, r] of STA_RING) if (!seen.has(id)) r.visible = false;
}
// ---- 連線：主機回合中每 150 ms、等待時每 400 ms 帶上比分與 AI 快照。
function vmStatePayload() {
  const matchBall = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find(b => b.room);
  const watch = { t: VM.t, ball: matchBall ? matchBall.m.position.toArray() : null, rally: VM.srvSeq };
  const ai = [...VM.ai.values()].map((a) => { const [x, z] = vmW(a.x, a.z); return [a.id, +x.toFixed(2), +z.toFixed(2), +a.y.toFixed(2), a.swingT > 0 || a.y > 0 ? a.pose : a.appr ? 13 : 0, +(a.sta ?? 1).toFixed(2), a.bs ? +a.bs.toFixed(2) : 0, a.jp || null, VM.t, ...(a.wf > VM.t ? [1] : [])]; });   /* 最後那個 1＝這次撲空（舊網頁看不到就照舊） */
  return { watch, lz: [VM.langziMatch, VM.srvSeq], sc: VM.sc, ph: VM.phase, srv: vmServer(), ai, sg: VM.sg, six: VM.six ? { rot: VM.rot, sets: VM.sets, setNo: VM.setNo, rn: VM.rotN, tactics: VM.tactics } : undefined, s2: !VM.six && VM.bestOf > 1 ? [VM.sets[0], VM.sets[1], VM.setNo, VM.bestOf] : undefined,   /* 2 對 2 多局：局數、第幾局、幾戰幾勝 */ tc: VM.phase === 'rally' && VM.touch.team >= 0 && !VM.touch.serve ? [VM.touch.team, VM.touch.n, VM.touch.last, VM.touch.blk ? 1 : 0] : undefined, x: VM.ext ? [VM.ext.team, VM.ext.out] : undefined, setter: VM.poss?.map(p=>p?.setter||null), gr: VM.grade ? [VM.grade.s, VM.grade.team, VM.grade.g, VM.grade.why] : undefined };
}
function vmWatchSnapshot(frame) {
  if (!VM.watchFrames) {
    vmClearBalls();
    VM.watchFrames = [];
    VM.watchOffset = performance.now() - frame.t * 1000;
  }
  const frames = VM.watchFrames;
  if (frames.length && frame.t <= frames[frames.length - 1].t) return;
  frames.push(frame);
  while (frames.length > 2 && frames[1].t < frame.t - 2) frames.shift();
  if (!VM.watchBall || !balls.includes(VM.watchBall)) {
    const mesh = newBallMesh();
    const ball = { m: mesh, v: new THREE.Vector3(), rest: 0, room: true, watchOnly: true };
    mesh.userData.ball = ball; mesh.visible = false;
    ballsGroup.add(mesh); balls.push(ball); VM.watchBall = ball;
  }
}
function vmWatchBallFrame(ball) {
  const frames = VM.watchFrames;
  if (!frames?.length) { ball.m.visible = false; return; }
  const time = (vmWireNow() - VM.watchOffset - 225) / 1000;   /* 跟觀戰的人（vmAiPlayback）同一個時間 */
  let left = frames[0], right = left;
  for (const frame of frames) { if (frame.t <= time) left = frame; right = frame; if (frame.t >= time) break; }
  ball.m.visible = !!left.ball;
  if (!left.ball) return;
  const fraction = right.ball && right.rally === left.rally && right.t > left.t ? clamp((time - left.t) / (right.t - left.t), 0, 1) : 0;
  ball.m.position.set(...left.ball);
  if (fraction) ball.m.position.lerp(new THREE.Vector3(...right.ball), fraction);
}
// 比賽有事（得分、換發球、結束）：下一格就跟著主機的狀態送出去
function vmBroadcast(force, msg, pt) {
  if (!NET.on || !VM.host) return;
  if (VM.wire && force) VM.wire.dirty = true;
  if (msg || pt) NET.vmPend = { msg: msg || undefined, pt: pt || undefined };
  if (force) NET.forceSt = true;
}
// 12-25 盃賽準決賽「換邊的時候我們人站在對面的場地」：換局時「你站這裡」（form／serve）比「場地換邊了」（st 的 sg）早到一兩格，
//   這中間還以為沒換邊 → 不准過網那一關（07-z-net-gate.js）把人擋在網子前、發球的人被拉回舊底線。站位一定在自己這半場 → 照站位先把場地方向換好
function vmSideAt(id, lx) { const t = vmTeamOf(id); if (t >= 0 && Number.isFinite(lx) && lx) VM.sg = (t === 0 ? 1 : -1) * Math.sign(lx); }
function vmOnNet(d, from) {
  if (netRanked() && ['start', 'end', 'result'].includes(d.e) && from !== 'srv') return;
  // 結算只收目前這場的裁判；本機接手後，舊伺服器的結果不能結束新比賽。
  if (d.e === 'result' && (VM.host || from !== VM.hostId || (d.session && d.session !== (VM.wire?.session ?? (VM.subMe ? VM.subSes : null))))) return;   /* 12-24 電腦代打中打完：這時沒有 VM.wire，用被代打前那場的代號對，不然看不到結算、卡在空場地 */
  if (d.e === 'result' && VM.subMe) { VM.subMe = false; clearTimeout(VM.backT); vmAwayNote(); d = { ...d, subEnd: true }; }   /* subEnd：打完時還是電腦代打（結算寫為什麼沒加分、沒經驗） */
  if (d.e === 'result' && d.id && VM.resultId === d.id) return;
  if (d.e === 'result' && from === 'srv' && Array.isArray(d.sc) && d.sc.length === 2) { VM.phase = 'over'; if (typeof toBtn === 'function') toBtn(); VM.resultId = d.id; VM.sc = vmNums2(d.sc) || VM.sc; if (vmNums2(d.sets)) VM.sets = vmNums2(d.sets); try { drawScore(); } catch (_) { /* 計分板還沒建好 */ } }   // 結算以伺服器的比分為準，左上角計分板也改成一樣（2026-11-20 使用者：畫面 5:5、結算卻判輸）
  if (d.e === 'result') { if (from === 'srv') VM.srvDone = true; /* 伺服器打完了：不要再當成伺服器斷線而改由房主接手開新的一場 */ if (!ROOM || from === ROOM.host || from === 'srv') vmGotResult(d); return; }   // WEB-010 戰績（B5：伺服器裁判的也收）   // WEB-010 戰績
  if (from === 'srv' && ROOM && ROOM.snapshot?.flow?.phase !== 'playing' && d.e !== 'result' && !netRanked()) return;   /* 積分賽一律收伺服器的（連回比賽時房間可能只剩自己＝等待；伺服器打完才不會再送） */   /* 房間已經結束比賽：伺服器晚到的開賽、狀態都不收 */
  if (ROOM && (d.e === 'start' || d.e === 'end') && from !== ROOM.host && from !== 'srv') return;   /* B5：伺服器（srv）開的比賽也收 */
  if (d.e === 'start') {
    if (VM.on && NET.srvStalled && !VM.host && from === 'srv' && VM.hostId === 'srv' && d.session && VM.wire && d.session !== VM.wire.session) { NET.srvStalled = false; vmStop(true); }   /* 12-24 收不到資料是因為台北已經換了一場（有人重開）：跟上新的那場 */
    if (VM.on && VM.subMe && !d.subs?.[vmMe()]) vmStop(true);   // 換回本人那一則剛好漏掉
    if (VM.on) return;
    const c = state.items.find((i) => i.id === d.c) || (d.cw ? { id: d.c, type: 'vb', x: d.cw[0], z: d.cw[1], rot: d.cw[2] } : null); if (!c) return;
    mrecReset(''); VM.sb = null;   // 真正接受新比賽才清統計，重送開賽資料不清。
    if (Number.isFinite(d.ts) && d.ts >= 0.5 && d.ts <= 1) VB.ts = d.ts;   // 2026-12-07：一場所有人用開賽的球速（天梯由伺服器照分數決定）
    vmStop(true);
    BRK.on = false; brkUi();   /* 12-21 新的一場：收起局間休息 */
    VM.cupTo = !!d.cupTo; VM.toC = null; VM.toQc = null;   /* 12-22 盃賽才有暫停鍵 */
    Object.assign(VM, { on: true, host: false, srvDone: false, hostId: from, c, sg: d.sg, to: d.to, sc: [0, 0], phase: 'serve', team: d.team, names: d.names || {}, t: 0, chars: d.chars || {}, six: !!d.six, rot: d.six ? d.six.rot : null, role: d.six ? d.six.role : {}, bestOf: d.six ? d.six.bestOf : 1, sets: [0, 0], setNo: 1, rotN: [1, 1], stacfg: d.stacfg || null });
    VM.names = { ...VM.names }; for (const id of [...d.team[0], ...d.team[1]]) if (id && !/^ai/.test(id) && NET.peers.get(id)?.n) VM.names[id] = NET.peers.get(id).n;   /* 伺服器開賽時不知道暱稱（名單寫「球友」）：真人一律用自己這邊知道的暱稱 */
    if (d.wire === 2 && globalThis.VBMatchSync) vmWireInit(false, d);
    VM.tactics = d.six?.tactics === 'rotation' ? 'rotation' : 'roles';
    vm6SyncRotationRoles();
    // Ball speed is owned by room-settings, independent of the match simulation host.
    VM_BOTS = d.bids && typeof d.bids === 'object' ? Object.fromEntries(Object.entries(d.bids).map(([id, bid]) => [id, { bid }])) : {};   // 12-14：電腦的外觀照 AI 帳號（vmMkAi），跟大廳、載入畫面同一個人
    const colors = { aiT: '#30A46C', ai1: '#E5484D', ai2: '#F76B15', ...(d.six ? d.six.colors : {}) };
    for (const id of [...d.team[0], ...d.team[1]]) if (/^ai/.test(id)) { const a = vmMkAi(id, d.team[0].includes(id) ? 0 : 1, d.names[id] || id, colors[id] || '#E5484D', d.chars && d.chars[id]); a.wx = null; }
    if (netRanked() && !window.__rankedPlacementReady) { rankedPlacedOnCourt = true; window.__rankedPlacementReady = true; dispatchEvent(new Event('vb-ranked-placement-ready')); }   /* 12-10：連回比賽收到開賽資料＝進場完成（不用等房間選位） */
    VM.placeMe = netRanked() && vmTeamOf(vmMe()) >= 0;   /* 12-11 玩家回報：中離後連回比賽被放在場下、上不了場 → 收到第一筆比賽狀態（換邊、輪轉都更新了）時把自己放回場上（vmPlaceMeBack） */
    VM.subMe = false; clearTimeout(VM.backT);   // 重新開始（被代打後換回來）：自己不再是電腦
    if (d.subs && typeof d.subs === 'object') for (const [id, nm] of Object.entries(d.subs)) vmSubAi(id, nm, false, d.subLooks && d.subLooks[id]);   /* 12-09：途中重新進來，已經由電腦接手的人也換成電腦 */
    $('vm-hud').hidden = false; $('walk-ui').classList.add('vm'); vmClearBalls(); vmDropHeld(); peerTagsAll(); if (typeof toBtn === 'function') toBtn();   /* 12-22 盃賽暫停鍵 */
    const mode = `${d.team[0].length} 對 ${d.team[0].length}`, host = (NET.peers.get(from) || {}).n || '房主';
    toast(d.team[0].includes(NET.me) ? `${host} 開了 ${mode}，你們一隊！${vmSmallCount() ? vmSmallLabel(NET.me) : d.six ? `你是${V6_NAME[VM.role[NET.me]]}` : ''}` : d.team[1].includes(NET.me) ? `${host} 開了 ${mode}，你在對面那一隊！${vmSmallCount() ? vmSmallLabel(NET.me) : d.six ? `你是${V6_NAME[VM.role[NET.me]]}` : ''}` : `旁邊開打 ${mode} 了（你在旁邊看）`, 3000);
    return;
  }
  if (d.e === 'brkR' || d.e === 'brkP' || d.e === 'brkA' || d.e === 'toR') { if (VM.on && VM.host) vmBreakMsg(d, from); return; }   /* 12-21 局間休息：準備好了／換位置（12-22 盃賽暫停 toR；12-26 brkA 回答隊友的交換申請） */
  if (d.e === 'to') { if (!VM.host && VM.on && from === VM.hostId) toRecv(d); return; }   /* 12-22 盃賽暫停：每隊用了幾次 */
  if (d.e === 'brk') { if (!VM.host && VM.on && from === VM.hostId) brkRecv(d); return; }
  if (VM.on && VM.host && d.e === 'noBall') { if (from === d.id && VM.phase === 'serve') console.log('[發球沒球]', from, JSON.stringify({ sc: VM.sc, round: d.round, srv: vmServer(), info: d.info })); return; }   /* 12-10 查「輪到發球沒球」的原因 */
  if (VM.on && VM.host && d.e === 'srvMiss') {   // 加入的人跳發拋了沒打到
    if (VM.phase === 'serve' && from === vmServer()) { const team = vmTeamOf(from); VM.phase = 'rally'; VM.touch = { team, n: 3, last: from, serve: true }; vmPoint(1 - team, `發球失誤（${vmName(from)}拋了沒打到）`, undefined, from); }
    return;
  }
  if (!VM.on || VM.host || from !== VM.hostId) return;
  if (d.e === 'st') VM.lastStT = performance.now();
  if (d.e === 'st') {
    if (Array.isArray(d.lz)) [VM.langziMatch, VM.langziSeq] = d.lz; /* WEB-022 死球訊息所屬的比賽與發球輪次。 */
    // 新的一球：清掉場上的球；但自己剛發出去（或正在發）的球不清——狀態比「輪到你發球」晚到時，會把剛跳發出去的球清掉（球不見）
    const mySrv = d.srv === NET.me && (walk.jserve || walk.serve || balls.some((q) => q.serve && q.room && NET.hitBy === NET.me));
    if (!VM.wire && d.ph === 'serve' && VM.phase !== 'serve' && !mySrv) { vmClearBalls(); if (d.srv !== NET.me) vmDropHeld(); }
    if (!VM.wire) { VM.sc = vmNums2(d.sc) || VM.sc; VM.phase = d.ph; VM.srvId = d.srv; VM.tc = d.tc || null; if (d.x || VM.ext) vmExtSync(d.x); }
    VM.remoteSetters = Array.isArray(d.setter) ? d.setter : null; if (VM.remoteSetters && Array.isArray(d.tc)) VM.remoteSetters.key = d.tc.slice(0, 3).join('|');   /* key＝是哪一下的舉球員（vmAnticRole） */
    if (d.gr && (!VM.grade || VM.grade.s !== d.gr[0])) { const first = !VM.grade; VM.grade = { s: d.gr[0], team: d.gr[1], g: d.gr[2], why: d.gr[3] }; if (!first) vmGradeShow(VM.grade); }   // 到位等級（剛加入時的舊等級不顯示）
    if (d.sg) VM.sg = d.sg;
    if (d.six) vm6Apply(d.six);
    if (VM.placeMe) { VM.placeMe = false; vmPlaceMeBack(); }
    else if (Array.isArray(d.s2) && d.s2.length === 4 && d.s2.every(Number.isFinite)) { VM.sets = [d.s2[0], d.s2[1]]; VM.setNo = d.s2[2]; VM.bestOf = d.s2[3]; }
    if (d.watch && roomSpectator() && !VM.wire) vmWatchSnapshot(d.watch);
    drawScore();
    const nowS = performance.now();
    for (const row of d.ai) { const a = VM.ai.get(row[0]); if (a) vmAiSnapshot(a, row, nowS); }
    if (d.pt && Array.isArray(d.pt.fl) && d.pt.fl.length === 3 && d.pt.fl.slice(0, 2).every(Number.isFinite)) vmMark(d.pt.fl[0], d.pt.fl[1], !!d.pt.fl[2]);   // 落點旗子（房主／伺服器判的）
    if (d.pt && d.pt.sb && typeof d.pt.sb === 'object') VM.sb = d.pt.sb;   // TAB 戰績板：房主／伺服器每分送一次
    if (d.pt) vmSrvLate(d.pt.why);
    if (d.pt) { vmSay(vmPointMsg(d.pt.win, d.pt.why), VM.team[d.pt.win].includes(vmMe()) ? 'gold' : 'warn', 3000); vbAudioEvent('point', d.pt.win, d.pt.why, 'by' in d.pt ? d.pt.by : undefined, d.pt.k); if (typeof hlOnPoint === 'function') hlOnPoint(d.pt.win, d.pt.why, 'by' in d.pt ? d.pt.by : undefined, d.pt.k); }
    else if (d.msg) { vmSay(d.msg, /你們得分/.test(d.msg) ? 'gold' : 'warn', 3000); sfx('whistle', 1); }
    if (d.ph === 'over') vmOver();
  } else if (d.e === 'serve' && d.id === NET.me) {
    if (VM.wire) vmMyServe(VM.wire, d.seq, performance.now());   // 這一球什麼時候輪到我（哨音掉了要自己補，07-net.js vmWhistleLost）
    /* 12-09：裁判補發（again）＝它還沒看到你手上有球。已經拿著、正在蓄力或拋了、或發出去等確認中：不理（不能把人拉回去重來） */
    if (d.again && (walk.hold || walk.jserve || walk.serve || walk.tossChg || VM.wire?.pending || balls.some((q) => q.serve && q.m.parent))) return;
    VM.srvGot = d.seq; VM.srvSide = d.s;   /* 沒球自己拿（vmNoBallWatch）用：有沒有收到過這一球的通知 */
    vmSideAt(NET.me, d.s);
    vmPrepServe(d.s);
    if (d.again) { const now = performance.now(); VM.whT = now; VM.srvDl = now + 8000; VM.cdN = null; }   // 補發一定在吹哨之後：拿到球就從現在開始算 8 秒（不再等哨音）
  }
  else if (d.e === 'whistle') vmWhistle();
  else if (d.e === 'form') { if (VM.subMe) return; const sp = d.spots && d.spots[NET.me]; if (sp) vmSideAt(NET.me, sp[0]); vm6GoHome(sp); }
  else if (d.e === 'ts') { /* Legacy field retained; room-settings is authoritative. */ }
  else if (d.e === 'end') { vmStop(true); toast('比賽結束了'); }
  else if (d.e === 'sub') vmSubAi(d.id, d.name, true, d.look);
  else if (d.e === 'unsub') vmUnsubAi(d.id, d.name, d.p);
}
// 12-09 使用者：積分賽有人斷線 60 秒，伺服器的電腦用同一個代號接手打完 → 畫面上把他換成電腦；是自己的話這場就結束了（算中途離開）
function vmSubAi(id, name, say, look, own) {
  if (typeof id !== 'string' || !VM.on || VM.ai.has(id)) return;
  const t = VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1; if (t < 0) return;
  name = typeof name === 'string' && name ? name.slice(0, 24) : `${vmName(id)}（電腦）`;
  if (id === vmMe() && !own) {   // 12-10 使用者：自己被電腦代打（網頁卡住、切到背景太久）→ 不再送回大廳：跟伺服器要比賽資料，伺服器換回自己打再重新開始
    if (VM.subMe) return;
    VM.subSes = VM.wire?.session ?? VM.subSes; VM.subMe = true; if (!vmAwayLeft()) toast('連線中斷：電腦先幫你打，連回來會自動換回你', 5000);   /* 12-24 是切到別的視窗就不寫斷線（vmAwayNote 會說） */
    VM.subLook = look; VM.subT = performance.now(); vmDropHeld(); if (typeof vbClearAir === 'function') vbClearAir();   // 27-01-02 以前先把整場收掉：要等死球才換回來時，場上沒人、沒球 → 照常看得到（vmSubWatch）
    vmAskBack(); vmAwayNote();
    return;
  }
  // 12-11 使用者：「接管應該是要接管我的角色繼續玩」→ 代打的電腦用他自己的角色（外觀、球衣、暱稱），頭上寫「AI・暱稱」表示現在是電腦在打
  //   外觀先用畫面上他本人的、再用斷線前記下的（NET.looks）、最後用伺服器送來的（晚進來的人）
  const p = NET.peers.get(id), was = NET.looks?.get(id), srv = look && typeof look === 'object' ? look : null;
  const ch = p?.ch ?? was?.ch ?? (srv && srv.ch != null ? normalizeLook(srv.ch) : null), tj = p?.tj ?? was?.tj ?? srv?.tj ?? null, c = p?.c || was?.c || '#8B8D98';
  const nick = name.replace(/（電腦）$/, '');
  if (NET.peers.has(id)) netDropPeer(id);
  const a = vmMkAi(id, t, nick, c, ch, { keep: ch != null, tj }); a.wx = null; peerTagsAll();
  if (say) vmSay(`${nick} 暫時離開，電腦先代打`, 'warn', 3000);
}
// 27-01-02 電腦代打、還沒換回來：鏡頭跟在「我」後面看他打，按什麼都不算（walk.sit：當成坐著，出手、走路都會擋）。馬上就換回來的不用先做人物
function vmSubWatch(dt) {
  const me = vmMe(), a = VM.ai.get(me), yaw = walk.yaw;
  if (a?.wx != null) {
    const p = a.av.g.position; walk.x = p.x; walk.z = p.z; walk.sit = { x: p.x, z: p.z, eye: 1.6, it: { rot: 0 }, sub: true }; hands.visible = false;
    camera.position.set(p.x + Math.sin(yaw) * 3.4, 2.4, p.z + Math.cos(yaw) * 3.4); camera.rotation.set(walk.pitch, yaw, 0);
  } else if (!a && performance.now() - VM.subT > 400) vmSubAi(me, '', false, VM.subLook, true);
  vbParts(dt); vbRings();
}
// 跟伺服器說「我回來了」（room-match-sync）：伺服器把電腦換回我、重送開賽資料。切到背景時等回到畫面再要；最快 3 秒一次
function vmAskBack() {
  if (!VM.subMe || !NET.on || !NET.tx) return;
  if (document.visibilityState !== 'visible') { addEventListener('visibilitychange', vmAskBack, { once: true }); return; }
  const now = performance.now(); if (now - (VM.backAsk || 0) < 3000) { clearTimeout(VM.backT); VM.backT = setTimeout(vmAskBack, 3000); return; }
  VM.backAsk = now; NET.tx.publish('room-match-sync', {});
  clearTimeout(VM.backT); VM.backT = setTimeout(vmAskBack, 4000);   // 伺服器還不肯換回（剛換回又斷，要等久一點）：一直問到換回來（重新開賽會把 subMe 清掉）
}
// 12-10：斷線的人連回來，伺服器把代打的電腦換回真人（vm／e:'unsub'）→ 拿掉電腦，等他的位置訊息進來就是真人
function vmUnsubAi(id, name, p) {
  if (typeof id !== 'string') return;
  if (id === vmMe()) { vmStop(true); VM.subMe = false; clearTimeout(VM.backT); VM.backSpot = Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? { p, at: performance.now() } : null; return; }   // 代打的電腦剛剛站的位置（球場座標）：重新開賽後站回那裡
  const a = VM.ai.get(id); if (!a) return;
  vmAiDrop(a); VM.ai.delete(id);
  if (typeof name === 'string' && name) VM.names[id] = name.slice(0, 24);
  peerTagsAll(); vmSay(`${VM.names[id] || '球友'} 回來了`, '', 2500);
}
// 12-11 玩家回報：比賽中中離、電腦代打，重新登入連回比賽後被放在場下（進場門口），上不了場。
//   原因：連回來的網頁收到開賽資料就當成「進場完成」，沒有把人放到場上（2 對 2 一直站在外面；6 對 6 要等下一球站位才會被搬上場）。
//   現在收到第一筆比賽狀態時：伺服器有給代打電腦剛剛的位置就站那裡；沒有的話，人不在自己的半場就放到自己號位的基本站位
function vmPlaceMeBack() {
  const me = vmMe(), t = vmTeamOf(me); if (t < 0 || !VM.c) return;
  const back = VM.backSpot && performance.now() - VM.backSpot.at < 15000 ? VM.backSpot.p : null; VM.backSpot = null;
  const s = vmSide(t); let lx, lz;
  if (back) [lx, lz] = back;
  else {
    if (roomSideOf(me) === (s < 0 ? 0 : 1)) return;   // 已經在自己的半場（一般開賽、選位時站好的）：不動
    const n = VM.team[t].length, r6 = n === 6 && Array.isArray(VM.rot?.[t]) ? VM.rot[t].indexOf(me) : -1, k = Math.max(0, r6 >= 0 ? r6 : VM.team[t].indexOf(me));
    const [depth, left] = n === 6 ? V6_BASE[k] : n === 2 ? [6, k === 0 ? 2.1 : -2.1] : CourtFormations.home(n, k);
    lx = s * depth; lz = s * left;
  }
  [walk.x, walk.z] = vmW(lx, lz); walk.vel = [0, 0]; walk.keys.clear(); if (typeof vbClearAir === 'function') vbClearAir();
  const [nx, nz] = vmW(0, lz); walk.yaw = Math.atan2(walk.x - nx, walk.z - nz);
  window.wakeRender?.(1000);
}
// ---- 計分板（左上角）
// 12-07 使用者：裁判結果、狀態要顯示但要好看、不要多餘說明 → 大字＝結果（誰得分／第幾局），小字＝原因；括號裡的解釋、重複的比分都拿掉
function vmSayFmt(t) {
  let s = String(t || '').replace(/（[^）]*）/g, '').replace(/[　\s]*\d+：\d+\s*$/, '').trim(), head = s, sub = '', side = -1;
  const pt = s.match(/^(.*)・(.+)得分$/);   // vmPointMsg：「原因・誰得分　比分」→ 計分板上那隊的分數閃一下，字只留原因
  if (pt) { side = pt[2] === vmTeamLabel(0) ? 0 : pt[2] === vmTeamLabel(1) ? 1 : -1; head = pt[1] || '得分'; }   /* 12-17 計分板隊名改成橘隊／白隊：用原本的隊名比對 */
  else { const k = s.search(/[：｜・]/); if (k > 0) { head = s.slice(0, k); sub = s.slice(k + 1); } }
  /* 12-17 使用者：裁判結果「只留一個詞」「要顯示在顯眼的地方」→ 只留原因（小字說明拿掉），大字放畫面上方中間（#vm-call） */
  return { side, word: head.replace(/[！!]+$/, '') };
}
// 12-07 使用者：放中間上面還是擋視野 → 裁判訊息直接寫在計分板裡（隊名右邊），得分那隊的分數閃一下；手機打球中計分板收起來，只有 2 秒以上的重要訊息才讓它掉下來
function vmSay(t, kind = '', ms = 1600) {
  const m = $('vm-call'), f = vmSayFmt(t), sc = $('vm-sc');
  m.textContent = uiAtk(f.word); m.dataset.k = kind; m.hidden = !f.word; m.classList.remove('in'); void m.offsetWidth; m.classList.add('in');
  $('vm-hud').classList.add('saying'); document.body.classList.toggle('vm-say', ms >= 2000);
  sc.classList.remove('fa', 'fb'); void sc.offsetWidth; if (f.side >= 0) sc.classList.add(f.side ? 'fb' : 'fa');
  clearTimeout(VM.sayT); VM.sayT = setTimeout(() => { m.hidden = true; $('vm-hud').classList.remove('saying'); document.body.classList.remove('vm-say'); sc.classList.remove('fa', 'fb'); }, ms);
}
function vmHud() {
  if ($('vm-hud').hidden) { if (!$('w-end').hidden) $('w-end').hidden = true; return; }
  /* 12-06 使用者：手機打球中藏計分板、死球才顯示；發球員把球拋起來那一刻就往上收（樣式在 style.css 最後）
     拋球＝自己正在發（walk.serve／jserve）、連線的人在拋、或有球飛到 2.2 公尺以上（電腦發球員拋起來的球） */
  const tossing = VM.phase === 'serve' && !!(walk.serve || walk.jserve || (NET.peers && [...NET.peers.values()].some((q) => q && q.tossing)) || balls.some((b) => b.m.position.y > 2.2));
  document.body.classList.toggle('vm-live', VM.phase === 'rally' || tossing);
  /* 12-17 使用者「結束比賽放在右上角的三條線裡面」：計分板上的鍵不顯示，改成 ☰ 清單裡的「結束比賽」（誰看得到照舊：自訂房間只有房主、積分賽沒有） */
  { const h = !!ROOM && (!ROOM.isHost || netRanked()); if ($('w-end').hidden !== h) $('w-end').hidden = h; }   /* 12-17 每格都重寫字＝每格重排版面：一樣就不寫 */   /* 12-10 使用者：積分賽房主按「結束比賽」大家畫面退回等待、伺服器那場還在打 → 整個卡住；積分賽不給結束 */
  vmServeHint();
  if (!VM.host && !VM.srvDone && VM.hostId !== 'srv' && VM.lastStT && performance.now() - VM.lastStT > 4000 && performance.now() - (VM.stallSayT || 0) > 4000) { VM.stallSayT = performance.now(); vmSay(`主機（${vmName(VM.hostId)}）的遊戲畫面沒有在前景或斷線了：比賽暫停中`, 'warn', 3800); }
  const srv = VM.host ? (VM.phase === 'serve' || VM.phase === 'rally' ? vmServer() : null) : VM.srvId, sTeam = srv ? vmTeamOf(srv) : -1;
  const t = `${VM.sc[0]}：${VM.sc[1]}`, sk = t;   /* Play One 風格：兩塊大比分（12-17 使用者：中間不寫第幾局，改成兩邊局數燈） */
  if ($('vm-sc').dataset.k !== sk) { $('vm-sc').dataset.k = sk; $('vm-sc').innerHTML = `<i class="sa">${VM.sc[0]}</i><b>：</b><i class="sb">${VM.sc[1]}</i>`; $('vm-sc').setAttribute('aria-label', t); }
  vmSetLights();
  drawScore();   // 球館裡的計分板跟著比賽比分
  $('vm-a').classList.toggle('srv', sTeam === 0); $('vm-b').classList.toggle('srv', sTeam === 1);
  const tc = VM.host ? (VM.phase === 'rally' && VM.touch.team >= 0 && !VM.touch.serve ? [VM.touch.team, VM.touch.n] : null) : VM.tc;
  /* 12-17 使用者：觸球次數「顯示在接觸球的那個地方 用一個很小很小的數字顯示 1 2」→ 計分板不寫觸球，碰到的那一下在球旁邊跳小數字 */
  const tk = VM.phase === 'rally' && tc ? tc[0] + '|' + tc[1] : '';
  if (tk !== VM.tnK) { VM.tnK = tk; if (tk) vmTouchNum(tc[1]); }
  /* 12-17 使用者：「左邊改叫橘隊 右邊改叫白隊」「不要顯示甚麼玩家 你們 +AI」「不用寫6對6」→ 計分板只寫隊色（球衣 teamKit：0 橘、1 藍白） */
  if ($('vm-a').textContent !== uiT('橘隊')) $('vm-a').textContent = '橘隊'; if ($('vm-b').textContent !== uiT('白隊')) $('vm-b').textContent = '白隊';
}
// 局數燈：幾局制就幾個圈，那隊贏一局亮一顆黃燈（12-17 使用者「只有1局就一個空白圈 贏了就填滿亮黃燈 輸的就空著 如果有三局就三個圈」）
function vmSetLights() {
  const bo = Math.max(1, VM.bestOf || 1), w = VM.sets || [0, 0], k = bo + '|' + w[0] + '|' + w[1];
  if (VM.slK === k) return; VM.slK = k;
  for (const [id, t] of [['vm-la', 0], ['vm-lb', 1]]) {
    const el = $(id); if (!el) continue;
    el.innerHTML = Array.from({ length: bo }, (_, i) => `<i${i < (w[t] | 0) ? ' class="on"' : ''}></i>`).join('');
    el.setAttribute('aria-label', `贏 ${w[t] | 0} 局`);
  }
}
// 碰球的小數字：跟著碰到的地方（世界座標）走 0.9 秒，往上飄一點淡掉
function vmTouchNum(n) {
  const b = VM.ball && balls.includes(VM.ball) ? VM.ball : balls.find((x) => !x.langzi); if (!b || !camera) return;
  const at = b.m.position.clone(), el = document.createElement('div'); el.className = 'vm-tn'; el.textContent = String(n);
  document.body.appendChild(el);
  const t0 = performance.now(), v = new THREE.Vector3();
  const step = () => {
    const f = (performance.now() - t0) / 900; if (f >= 1 || !el.isConnected) { el.remove(); return; }
    const { cv } = viewBox();   /* 12-24 每張都量畫布位置會逼網頁當場重新排版（12-28 連問 innerWidth 也會）→ 用共用的那一份，大小變了才重量 */
    v.copy(at); v.y += 0.25 + f * 0.35; const p = lensNdc(v.project(camera));
    if (p.z > 1 || p.z < -1) el.style.opacity = '0';
    else { el.style.left = (cv.left + (p.x + 1) / 2 * cv.width) + 'px'; el.style.top = (cv.top + (1 - p.y) / 2 * cv.height) + 'px'; el.style.opacity = String(f < 0.7 ? 1 : (1 - f) / 0.3); }
    requestAnimationFrame(step);
  };
  step();
}
$('vm-x').addEventListener('click', () => { vmStop(); toast('離開 2 對 2 了'); });
$('w-end').addEventListener('click', () => { if (VM.on) $('vm-x').click(); });
// 體力設定：每個動作耗幾 %、專職少耗幾 %、每秒回幾 %
function vmStaMenu() {
  const row = (k) => `<label class="sta-row"><span>${STA_LBL[k]}</span><input type="number" min="0" max="${k === 'spec' ? 90 : 100}" step="0.5" data-stak="${k}" value="${STA_CFG[k]}"><i>%</i></label>`;
  $('rk-menu').innerHTML = `<div class="rk-box"><h3>體力設定</h3>
    <p class="rk-sub">每個動作耗掉多少體力（%）</p><div class="sta-grid">${['sprint', 'jump', 'jserve', 'block', 'spike', 'hit', 'serve', 'tip', 'set', 'bump', 'dive'].map(row).join('')}</div>
    <p class="rk-sub">6 對 6 專職：做自己位置專長的動作少耗（舉球：舉球、二次球；大砲：扣、起跳、接球、撲救；舉對：扣、起跳、攔網；攔中：攔網、起跳、扣）</p><div class="sta-grid">${row('spec')}</div>
    <p class="rk-sub">回復（停下來 0.8 秒後開始回）</p><div class="sta-grid">${['regMove', 'regStill', 'regDead'].map(row).join('')}</div>
    <p class="rk-sub">存在這台電腦；連線比賽時大家照開局的人的設定。AI 也照這套扣。</p>
    <div class="rk-btns"><button type="button" class="primary" data-vm="staback">好了</button><button type="button" data-vm="stareset">恢復預設</button></div></div>`;
  $('rk-menu').hidden = false; unlockMouse();
}
$('rk-menu').addEventListener('change', (e) => {
  const k = e.target.dataset && e.target.dataset.stak; if (!k) return;
  const v = clamp(Number(e.target.value) || 0, 0, k === 'spec' ? 90 : 100); STA_CFG[k] = v; e.target.value = v;
  staCfgSave();
});
$('rk-menu').addEventListener('click', (e) => {
  const t = e.target.closest('[data-vm],[data-vmto],[data-vmlv],[data-vmmate],[data-vmmode],[data-vmrole],[data-vmsets],[data-vmto6],[data-vmpt],[data-vmpr]'); if (!t) return;
  const save = () => { try { localStorage.setItem('vb.vmopt', JSON.stringify(VM_OPT)); } catch (er) { /* ignore */ } };
  if (t.dataset.vmmode || t.dataset.vmrole || t.dataset.vmsets || t.dataset.vmto6) {
    if (t.dataset.vmmode) VM_OPT.mode = t.dataset.vmmode; if (t.dataset.vmrole) VM_OPT.role = t.dataset.vmrole; if (t.dataset.vmsets) VM_OPT.sets = +t.dataset.vmsets; if (t.dataset.vmto6) VM_OPT.to6 = +t.dataset.vmto6;
    save(); vmOpenMenu(VM.menu.c); return;
  }
  if (t.dataset.vmpt || t.dataset.vmpr) { const [pid, v] = (t.dataset.vmpt || t.dataset.vmpr).split('|'), q = VM.menu.asg && VM.menu.asg[pid]; if (q) { if (t.dataset.vmpt) q.team = +v; else q.role = v; } vmOpenMenu(VM.menu.c); return; }
  const a = t.dataset.vm || 'opt';
  if (a === 'close') { $('rk-menu').hidden = true; return; }
  if (a === 'sta') { vmStaMenu(); return; }
  if (a === 'staback') { vmOpenMenu(VM.menu.c); return; }
  if (a === 'stareset') { STA_CFG = { ...STA_DEF }; try { localStorage.removeItem('vb.stacfg2'); localStorage.removeItem('vb.stacfg3'); } catch (er) { /* ignore */ } vmStaMenu(); return; }
  if (a === 'opt') { const k = t.dataset.vmto ? 'to' : t.dataset.vmlv ? 'lv' : 'mate'; VM_OPT[k] = +(t.dataset.vmto || t.dataset.vmlv || t.dataset.vmmate); try { localStorage.setItem('vb.vmopt', JSON.stringify(VM_OPT)); } catch (er) { /* ignore */ } vmOpenMenu(VM.menu.c); return; }
  if (a === 'quit') { $('rk-menu').hidden = true; vmStop(); return; }
  if (a === 'again' && VM.six) { $('rk-menu').hidden = true; vm6Start(VM.c, VM.sg0, VM.asg0); return; }
  if (a === 'go6') { vm6Start(VM.menu.c, VM.menu.sg, VM.menu.asg || {}); return; }
  if (a === 'again') { $('rk-menu').hidden = true; const { c, sg } = VM, mate = VM.team[0][1]; vmStart(c, sg, /^ai/.test(mate) ? null : mate, VM.team[1].filter((id) => !/^ai/.test(id))); return; }
  if (a === 'go' && (VM.menu.mate || VM.menu.opps.length)) vmStart(VM.menu.c, VM.menu.sg, VM.menu.mate ? VM.menu.mate.id : null, VM.menu.opps.map((q) => q.id));
  if (a === 'goai') vmStart(VM.menu.c, VM.menu.sg, null);
});

/* 教學場景只組合現有球路，球仍由原本的碰撞與擊球流程處理。 */
function tutAutoOpen() {   // 進練習模式：等「進入球館中…」載入畫面收掉、真的進了球館，就跳出大面板（自由練習／新手教學）
  if (tutAutoOpen.done || VS_AI || !new URLSearchParams(location.search).has('practice')) return;
  const cover = $('game-loading');
  if (!window.VBTutorial || !walk.on || (cover && !cover.hidden)) { clearTimeout(tutAutoOpen.t); tutAutoOpen.t = setTimeout(tutAutoOpen, 300); return; }
  tutAutoOpen.done = true;
  const tut = new URLSearchParams(location.search).get('tutorial');
  if (tut === '1') window.VBTutorial.startFull();
  else window.VBTutorial.go(tut);
}
// 自己助跑、跳起來扣到過球沒有（記在這台）：結算要不要換成「練扣球」、第一次積分賽要不要問（交接/新手教學重做_1227.md 第 7 項）
function spikedYet(set) { try { if (set) localStorage.setItem('vb.spiked', '1'); spikedYet.on ||= !!set || localStorage.getItem('vb.spiked') === '1'; } catch { if (set) spikedYet.on = true; /* 不能存：這一頁記得 */ } return !!spikedYet.on; }
function tutEv(name, data, ball) {
  spkEvent(name, data, ball); settEvent(name, data, ball); blktEvent(name, data, ball); rectEvent(name, data, ball);   /* 助跑扣球、舉球教學：第一場也要聽 */
  const tutorial = window.VBTutorial;
  if (!tutorial?.active) return;
  if (!TUT_COACH.event(name, data, ball)) return;
  tutorial.emit(name, data);
}
function tutSnapshot() {
  const ct = vbCourt(), velocity = walk.vel || [0, 0];
  return { x: walk.x, z: walk.z, yaw: typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw /* 新視角：看的是畫面，不是身體 */, pitch: walk.pitch,
    speed: Math.hypot(...velocity), sprint: (walk.keys.has('shift') || walk.joyRun) && Math.hypot(...velocity) > 0.1,
    focused:!globalThis.document?.hidden && (locked() || !!walk.noLock || coarse()), stamina: STA.v, crouch: !!walk.crouch, air: !!walk.air, airBlock: !!walk.air?.block,
    blkAim: walk.blkAim || 0, locked: locked(), tp: tpActive(), hold: !!walk.hold,
    nearNet: ct ? Math.abs(ct.lx) : null, onCourt: !!ct && Math.abs(ct.lx) <= 9 && Math.abs(ct.lz) <= 4.5,
    incoming: TUT_COACH.incoming() };
}
// 2026-12-09 使用者：舉球教學沒對準舉球點時，畫面邊緣出現箭頭指「視角要轉去哪」，看到黃圈就收起來
function tutAimArrow(c) {
  let el = document.getElementById('tut-aim');
  const on = c.id === 'set' && c.aim && !c.paused && !c.drill && walk.on && !c.pv?.noArrow();   /* 新視角：按住「舉」才是在瞄準 */
  if (!on) { if (el) el.hidden = true; return; }
  if (!el) { el = document.createElement('div'); el.id = 'tut-aim'; el.textContent = '➜'; el.style.cssText = 'position:fixed;left:50%;top:50%;z-index:160;pointer-events:none;font:900 15vh/1 sans-serif;color:#ffd34e;text-shadow:0 0 1.5vh #000,0 0 .4vh #000'; document.body.append(el); }
  const v = c.aim.clone().project(camera), behind = v.z > 1;
  let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
  if (!behind && Math.abs(x) < 0.35 && Math.abs(y) < 0.5) { el.hidden = true; return; }
  if (Math.hypot(x, y) < 0.01) x = 1;
  const a = Math.atan2(y, x), r = Math.min(innerWidth, innerHeight) * 0.36;
  el.hidden = false;
  el.style.transform = `translate(-50%,-50%) translate(${(Math.cos(a) * r * 1.4).toFixed(0)}px,${(-Math.sin(a) * r).toFixed(0)}px) rotate(${(-a * 180 / Math.PI).toFixed(0)}deg)`;
}
// 2026-12-09 使用者：教學要有示範＋按鍵亮起來 → 每一步開始時出現發光示範員做一次（球也飛），要按的那一刻手機按鍵閃亮＋手指
// 2026-12-10 使用者：示範員站的位置都錯、球路不能參考 → 改成照球場座標（TUT_COACH.demoPlan）：站在這一步真正該站的位置，
//   球照真的物理飛（教練實際餵的球、正確回球、舉球黃線），時間照遊戲速度 VB.ts
// 教練拋起來的球：落回 3.25 公尺時扣向 target（飛 flight 秒）→ 到高度 y 時在哪、還要幾秒
function tossNext(b, target, flight, y) {
  const p = b.m.position, a = Math.max(0, (b.v.y + Math.sqrt(Math.max(0, b.v.y * b.v.y + 19.6 * (p.y - 3.25)))) / 9.8), vy = (target.y - 3.25) / flight + 4.9 * flight, t = (vy + Math.sqrt(Math.max(0, vy * vy + 19.6 * (3.25 - y)))) / 9.8, k = t / flight;
  return { t: (a + t) / VB.ts, x: p.x + (target.x - p.x) * k, z: p.z + (target.z - p.z) * k };
}
const TUT_RECV_X = 6.5;   // 接球課的起點離網幾公尺
const TUT_SET_START = 4.4, TUT_SET_T = 1.6;   // 12-28 舉球教學起點：離網 4.4 公尺，球傳到網前的黃圈——要先跑過去再舉（以前球直接傳到手上，上場不知道要去）
const TUT_ATK_START = 4, TUT_ATK_Z = 1.8;   // 攻擊教學起點：離網 4 公尺（12-27 使用者「照這樣做」）、球輪流舉到左右兩邊；以前站三米線，球又低又快，跟比賽不一樣
const TUT_DEMO_OF = { recv: { 1: 'bump', 2: 'bump', 3: 'dive' }, set: { 0: 'set', 1: 'set', 2: 'set', 3: 'set', 4: 'dump' },   // 12-16 補撲救、第二球吊過網的示範
  atk: { 0: 'atk', 3: 'atk' }, serve: { 1: 'serve', 2: 'serve', 3: 'serve' }, block: { 0: 'block', 1: 'block' } };
// 示範員＝發光的青色殘影（一眼看出不是教練）
const TUT_GHOST_MAT = new THREE.MeshBasicMaterial({ color: 0x7FE8FF, transparent: true, opacity: 0.45, depthWrite: false });
function tutGhost(av) { av.g.traverse((m) => { if (m.isMesh && m.material !== TUT_GHOST_MAT) { m.material = TUT_GHOST_MAT; m.castShadow = false; } }); }
function tutPressBtn(act) {
  for (const b of document.querySelectorAll('.vpad button.tut-press')) if (b.dataset.act !== act) b.classList.remove('tut-press');
  if (act) document.querySelector('.vpad button[data-act="' + act + '"]')?.classList.add('tut-press');
}
const TUT_COACH = {
  id: null, index: 0, court: null, sg: 1, ball: null, owned: new Set(), objects: [],
  next: 0, lastServe: -Infinity, paused: false, settled: false, failed: false, mate: null, ring: null, held: null,
  coach: null, toss: null, cj: 0,
  // 攔網教練：手上 2.3 m 往上拋（約到 3.7 m），球落回 3.3 m 時扣過來；球到最高點那一刻教練起跳（玩家看這個起跳）
  TOSS: { y0: 2.3, vy: 5.2, hitY: 3.3, speed: 8, jumpH: 0.6, jumpMs: 700 },
  // 12-30 使用者看圖選「改」：以前球掉在身後，黃圈下半部在畫面外 → 起點往後站（TUT_RECV_X），球一律落在前面 1.3 公尺、偏一邊，整個圈都看得到
  recvTarget(index) {   // 接球落點：照玩家「現在」的位置算，都在自己場內
    const [lx, lz] = toLocalOf(this.court, walk.x, walk.z), px = lx * this.sg, x = (lo, hi) => clamp(px - 1.3, lo, hi);
    const side = (r) => { const s = Math.random() < 0.5 ? 1 : -1; return Math.abs(lz + s * r) <= 4 ? lz + s * r : lz - s * r; };
    if (index === 0) return this.world(x(2, 7), side(1.7 + Math.random() * 0.4));   // 走進落點圈：離 2.1～2.5 公尺
    if (index === 3) return this.world(x(3, 6), side(2.8 + Math.random() * 0.4));   // 撲救：離 3.1～3.5 公尺（撲救最遠 5 m）
    if (index === 2) return this.world(clamp(px - 0.9, 4.2, 5.6), [-1.6, -0.9][this.rep || 0] * this.sg);   // 左右都落在藍圈那一側（球照你面對的方向傳出去，落在正中間會擦邊）。重扣：球又低又快，到腰高時還在圈前面 1.6 公尺 → 落近一點才來得及；也不能太靠網（會打到網子）
    return this.rep ? this.world(clamp(px - 1.9, 3.8, 5), -1.2 * this.sg) : this.world(x(4, 5.6), -1.8 * this.sg);   // 兩顆要跑的距離一樣（2.2 公尺）：太近會太早到、手抬太平
  },
  tossStep(now) {
    const t = this.toss, b = t.ball;
    if (!balls.includes(b)) { this.toss = null; return; }
    if(t.receive){
      if(b.tutorialHeavy&&!b.next&&b.v.y<0)b.next=(y)=>tossNext(b,t.target,t.flight,y);   // 12-30 按住「接」：球拋到最高點就開始幫忙跑過去（等扣下來只剩 0.3 秒、到不了；一拋就跑會太早到，手抬太平）
      if(b.v.y<0 && b.m.position.y<=3.25){const cp=b.m.position.clone(),v=t.target.clone().sub(cp).multiplyScalar(1/t.flight);v.y+=4.9*t.flight;b.next=null;vbLaunch(b,cp,v,'spike');this.trajectory(cp,v);this.hitUntil=now+450;this.toss=null;}return;
    }
    if (!t.apex && b.v.y < 0) { t.apex = now; this.cj = now; }
    if (t.apex && b.m.position.y <= this.TOSS.hitY) {
      const v = this.world(-1, 0).sub(this.world(-2, 0)).multiplyScalar(this.TOSS.speed); v.y = -0.5;
      vbLaunch(b, b.m.position.clone(), v, 'spike'); this.trajectory(b.m.position,v); this.toss = null;
    }
  },
  face(av) { av.g.rotation.y = Math.atan2(walk.x - av.g.position.x, walk.z - av.g.position.z); },   // 角色面向玩家（角色朝向＝rotation.y 的 sin、cos 方向）
  coachAnim(now) {
    const av = this.coach, k = this.cj ? (now - this.cj) / this.TOSS.jumpMs : -1, air = k >= 0 && k < 1;
    av.g.position.y = air ? this.TOSS.jumpH * Math.sin(Math.PI * k) : 0;
    avDrive(av, this.toss ? (air ? AVP.airUp : AVP.serveToss) : air ? AVP.spikeHit : AVP.ready, 0.5, 0, air);
    if (k >= 1) this.cj = 0;
  },
  world(x, z, y = 0) {
    const [wx, wz] = toWorldOf(this.court, x * this.sg, z);
    return new THREE.Vector3(wx, y, wz);
  },
  place(x, z) {
    this.home = [x, z];   // 示範完回到這裡
    const p = this.world(x, z), net = this.world(0, z);
    walk.x = p.x; walk.z = p.z; walk.vel = [0, 0]; walk.target = null;
    walk.yaw = Math.atan2(p.x - net.x, p.z - net.z); walk.pitch = 0;
    walk.turn = null; camera.position.set(p.x, EYE, p.z);
    camera.rotation.set(0, walk.yaw, 0, 'YXZ');
  },
  circle(p, color = 0xffb300) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.8, 48), new THREE.MeshBasicMaterial({ color, toneMapped: false /* 照原色：不然洗成米白，木地板上看不清楚 */, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));   // transparent：地板最後才畫（12-29 降溫），不透明的圈會先畫、被地板整片蓋掉（12-30 使用者「沒有那個圈圈」）
    ring.renderOrder = 4; ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, 0.035, p.z); ring.userData.noPick = true;
    scene.add(ring); this.objects.push(ring); return ring;
  },
  progress(value) {
    const ring=this.ring;if(!ring)return;
    if(!ring.userData.progress){
      const arc=new THREE.Mesh(new THREE.RingGeometry(.67,.8,120),new THREE.MeshBasicMaterial({color:0x42dd88,transparent:true,side:THREE.DoubleSide,depthWrite:false,...FLOOR_PO,polygonOffsetFactor:-9,polygonOffsetUnits:-9}));
      arc.renderOrder=5;arc.rotation.x=-Math.PI/2;arc.userData.noPick=true;scene.add(arc);this.objects.push(arc);ring.userData.progress=arc;
    }
    const arc=ring.userData.progress;arc.position.copy(ring.position);arc.position.y+=.003;arc.visible=value>0;arc.geometry.setDrawRange(0,Math.floor(clamp(value,0,1)*120)*6);
  },
  trajectory(from,velocity) {
    if(this.path){tutGlowDrop(this.path);this.objects=this.objects.filter(o=>o!==this.path);}
    const points=[];
    for(let i=0;i<=100;i++){const t=i*.035,p=from.clone().add(velocity.clone().multiplyScalar(t));p.y-=4.9*t*t;if(p.y<BALL_R){p.y=BALL_R;points.push(p);break;}points.push(p);}
    this.path=tutGlowPath(points,'#6CE8FF');scene.add(this.path);this.objects.push(this.path);
  },
  moveTarget(index,rep=0){
    if(index===1)return this.world([9,6,3][rep],0);
    if(index===3){let p;for(let i=0;i<20;i++){p=this.world(2+Math.random()*6,(Math.random()-.5)*6);if(Math.hypot(p.x-walk.x,p.z-walk.z)>2)break;}return p;}
    if(index===5)return this.world([5,6,4][rep],[-1.8,1.8,0][rep]*this.sg);
    return new THREE.Vector3(walk.x,0,walk.z);
  },
  atkZ() { return ((this.atkN || 0) % 2 ? -1 : 1) * TUT_ATK_Z * this.sg; },
  // 助跑扣球一顆打完（13-z-spike-teach.js）：做到了＝算一次；沒做到＝回起點再來，連兩顆沒打好就再停一次教他
  atkDone(r) {
    const blk = this.id === 'block'; if (this.id !== 'atk' && !blk || this.drill) return; const now = performance.now(), help = r.stage !== this.index;
    this.settled = true; this.next = now + 1700; if (blk) { this.blkN++; this.toss = null; } else this.back = now + 1100;
    stuckLobbyDone(r); if (r.void) return; if (help) { if (r.ok) this.atkHelp = 0; return; }
    this.atkHelp = r.ok ? 0 : (this.atkHelp || 0) + 1; window.VBTutorial.emit((blk ? 'block' : 'spike') + (r.ok ? '' : 'Miss'), { reason: r.why, kind: r.hit?.kind });
  },
  // 舉球教學（2026-12-02 使用者：空中放一個圈圈、先有示範）：攻擊點畫黃色直立圈＋從舉球位置過去的示範虛線
  route(r){
    if(this.guide){for(const o of this.guide)tutGlowDrop(o);this.objects=this.objects.filter(o=>!this.guide.includes(o));}
    this.guide=null;this.aim=null;this.routeR=r;
    if(!r||!this.court)return;
    const me=this.world(1.45,this.setZ||0),[flx,flz]=toLocalOf(this.court,me.x,me.z),sp=vbSpot({c:this.court,lx:this.sg},r[0],flx,flz,r[1]);
    const [tx,tz]=toWorldOf(this.court,sp.lx,sp.lz),fy=2.6,T=sp.T;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.5,.6,40),new THREE.MeshBasicMaterial({color:0xffd34e,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false}));
    ring.position.set(tx,sp.y,tz);ring.rotation.y=Math.atan2(me.x-tx,me.z-tz);ring.userData.noPick=true;scene.add(ring);
    const pts=[];for(let i=0;i<=40;i++){const k=i/40,t=T*k;pts.push(new THREE.Vector3(me.x+(tx-me.x)*k,fy+((sp.y-fy)/T+4.9*T)*t-4.9*t*t,me.z+(tz-me.z)*k));}
    const line=tutGlowPath(pts,'#FFD34E');scene.add(line);
    this.guide=[ring,line];this.objects.push(ring,line);this.aim=new THREE.Vector3(tx,sp.y,tz);
  },
  deferSuccess(done){if(this.ball && !this.ball.floorHit && !this.settled){this.afterLanding=done;return true;}return false;},
  roundComplete(){if(this.id!=='move'){this.settled=true;this.next=performance.now()+1800;}},
  repeat(id,index,rep){
    this.rep=rep;
    if(id==='atk'){this.atkN=(this.atkN||0)+1;this.back=0;this.place(TUT_ATK_START,this.atkZ());}   // 每一顆都從起點助跑，左右輪流
    if(id==='set'&&index<3){this.back=0;this.place(TUT_SET_START,this.setZ);}   // 每一顆都從後面跑上來
    if(id==='recv'){this.back=0;this.place(TUT_RECV_X,0);}   // 接球也是：接完人在前面，不回來的話下一顆的圈又在身後
    if(id==='move'){if(index===4){STA.v=1;STA.lock=false;STA.useT=performance.now();}const p=this.moveTarget(index,rep);if(this.ring)this.ring.position.set(p.x,.035,p.z);return {x:p.x,z:p.z};}
    this.updateZone();this.next=Math.max(this.next===Infinity?0:this.next,performance.now()+900);return null;
  },
  updateZone(){
    const needed=this.id==='recv' && [1,2].includes(this.index) || this.id==='atk' && this.index===3 || this.id==='serve';
    if(!needed)return;
    const recv=this.id==='recv',z=recv?-1.2*this.sg:[-2.4,0,2.4][(this.rep||0)%3]*this.sg;
    this.zone={p:this.world(recv?1.8:this.id==='atk' && this.index===3?-2:-6,z),r:recv?1.8:2};
    // 12-16 發球教學每一步目標不一樣（以前一律離網 6 m＝預設落點，不用調就過）：①瞄準先近後遠 ②站發深角 ③跳發另一邊 ④跳飄網前
    if(this.id==='serve'){const T=this.index===0?((this.rep||0)?[-7.9,-2.4,1.1]:[-3.5,2.4,1.1]):[null,[-7,2.2,2],[-6.8,-2.2,2],[-3.8,0,3]][this.index];this.zone={p:this.world(T[0],T[1]*this.sg),r:T[2]};}   /* 12-16 使用者：跳飄那步藍圈加大（飄球會亂飄，半徑 2 m 時約一半失手） */
    if(!this.zoneMesh)this.zoneMesh=this.circle(this.zone.p,0x65dfff);
    this.zoneMesh.scale.set(this.zone.r/.8, this.zone.r/.8,1);
    this.zoneMesh.position.set(this.zone.p.x,.045,this.zone.p.z);
  },
  avatar(p) {
    const av = makeAvatar('#30A46C', practiceLook(this.objects.filter(o => o.userData.cast).length, myChar()));   // 每個人長得不一樣（2026-11-30 使用者：全部都是自己有點恐怖）
    av.g.userData.cast = true;
    av.g.position.copy(p); this.face(av);
    scene.add(av.g); this.objects.push(av.g); this.casts = (this.casts || []).filter((q) => q.g.parent); this.casts.push(av);   /* casts：揮拳認得練習的電腦（07-z-bonk.js） */ return av;
  },
  // 拋球的人（2026-11-30 使用者：餵球的人沒有拋球動作、球從莫名其妙的地方衝出來）：
  //   平常雙手捧著球 → 要餵球前 TOSS_MS 開始蹲低、再往上拋 → 時間到（this.next）球從手上離開
  TOSS_MS: 600, SET_MS: 800,
  // 12-27 使用者「練習模式專項挑戰的時候為什麼要先拋球再舉 直接舉啊」：攻擊挑戰的舉球員不拋了，球從胸前舉到頭上（SET_MS）就直接推出去
  handSet() { const d = this.drill; return !!(d && d.ch && d.mode === 'atk'); },
  feedMs() { return this.handSet() ? this.SET_MS : this.TOSS_MS; },
  TP_HOLD: { sh: [[-0.62, -0.1], [-0.62, -0.1]], el: [0.95, 0.95], hip: [0.12, 0.12], kn: [0.22, 0.22], hab: [0.1, 0.1], sp: 0.08, tw: 0, arm: 0, gait: 0 },
  TP_DIP: { sh: [[-0.42, -0.1], [-0.42, -0.1]], el: [0.55, 0.55], hip: [0.62, 0.62], kn: [1.0, 1.0], hab: [0.12, 0.12], sp: 0.36, tw: 0, arm: 0, gait: 0 },
  TP_UP: { sh: [[-1.9, -0.06], [-1.9, -0.06]], el: [0.3, 0.3], hip: [0.04, 0.04], kn: [0.08, 0.08], hab: [0.1, 0.1], sp: -0.06, tw: 0, head: [-0.2, 0], arm: 0, gait: 0 },
  throwBy(av) {
    if (!av.rig) return;   // 沒有骨架（測試）：維持時間到直接出球
    const ball = new THREE.Group(); ball.add(newBallMesh()); ball.visible = false; (av.real ? av.real.B.middle_01_r : av.hands[0]).add(ball); this.objects.push(ball);   /* 掛在手上，球才不會比手慢一格 */
    this.thrower = { av, ball, t0: 0, rel: -Infinity };
  },
  // 兩隻手中間（球心）；新角色用看得到的那雙手
  throwPoint(av, out) {
    const B = av.real && av.real.B, a = B ? B.middle_01_l : av.hands[1], b = B ? B.middle_01_r : av.hands[0];
    out.copy(a.getWorldPosition(new THREE.Vector3())).add(b.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
    out.y += BALL_R * 0.6; return out;
  },
  // 可以出球了嗎；有拋球的人就先做拋球動作
  feedReady(now, ok) {
    const T = this.thrower;
    if (!T) return now >= this.next && ok;
    if (!ok) { T.t0 = 0; return false; }
    if (!T.t0 && now >= this.next - this.feedMs()) T.t0 = now;
    return !!T.t0 && now >= T.t0 + this.feedMs();
  },
  throwFrame(now) {
    const T = this.thrower; if (!T) return;
    const s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, k = T.t0 ? (now - T.t0) / this.feedMs() : 0, r = now - T.rel;
    const hold = !(this.srvT && !this.rep) /* 這顆是對面發球：近的教練手上沒球 */ && (!this.demoS && this.next < Infinity && now >= this.next - 1500 || T.t0);   /* 示範時不拿球（示範的球從教練手上出去） */
    const spike = !T.t0 && this.id === 'recv' && (this.toss || now < this.hitUntil);   // 站在箱子上扣球的教練：出手後換成拉弓、扣球（在 frame 裡）
    if (this.handSet()) avDrive(T.av, hold ? avMix(this.TP_HOLD, AVP.setReady, s(k / 0.6)) : r < 350 ? AVP.setPush : AVP.ready, T.t0 || r < 350 ? 0.6 : 0.2);
    else if (!spike) avDrive(T.av, hold ? (k < 0.5 ? avMix(this.TP_HOLD, this.TP_DIP, s(k / 0.5)) : avMix(this.TP_DIP, this.TP_UP, 0.6 * s((k - 0.5) / 0.5)))   /* 手到胸口～臉的高度就放球，手再順勢往上 */
      : r < 350 ? this.TP_UP : AVP.ready, T.t0 ? 0.6 : r < 350 ? 0.4 : 0.2);
    T.ball.visible = !!hold && (!T.av.real || T.av.real.root.visible);
    if (T.ball.visible) { const h = T.ball.parent; h.worldToLocal(this.throwPoint(T.av, T.ball.position)); T.ball.scale.setScalar(1 / (h.getWorldScale(new THREE.Vector3()).x || 1)); }
  },
  // 球離手：傳回出球的位置
  throwRelease(now, fallback) {
    const T = this.thrower; if (!T) return fallback;
    const p = this.throwPoint(T.av, new THREE.Vector3());
    T.t0 = 0; T.rel = now; T.ball.visible = false; return p;
  },
  startDrill(mode, setType, interval, opts = {}) {
    if (mode === 'own') return selfStart(this);
    if (!this.start('drill')) return false;
    const [slot, variant] = setType.split('-');
    this.drill = { mode, slot: Number(slot) === 6 ? 7 : Number(slot), variant,
      delay: Math.max(3, interval) * 1000, hitters: [], handBalls: [], hitter: null, target: null, strike: false, poseUntil: 0,
      zone: Number(slot) || 0, srv: null, n: 0, ok: 0, note: '' };   // zone／srv／n／ok／note：自由練習的接發球、發球、攻擊球路（12-23）
    const d = this.drill;
    this.place(({ atk: 3.5, set: 1.5, fset: 1.45, block: 0.7, defense: 5.5, srecv: 6.5, serve: 11.5 })[mode], mode === 'fset' ? -1.2 * this.sg : 0);   // fset＝12-24 使用者「定點舉球的練習也要加回自由練習」：從舉球員的位置開始
    if (mode === 'srecv' || mode === 'serve') {
      if (mode === 'srecv') this.coach = this.avatar(this.world(-9.7, 0)); else this.drillZone(d.zone);
      this.settled = true; this.paused = false; this.next = performance.now() + 900; return true;
    }
    const setter = this.world(mode === 'block' ? -1.5 : mode === 'set' ? 6 : mode === 'fset' ? 7.5 : 1, (mode === 'atk' ? -2.3 : mode === 'fset' ? 0.6 : 1.2) * this.sg);
    if (mode !== 'defense') this.coach = this.avatar(setter);
    if (mode === 'atk' && !opts.noFeeder) {
      d.feeder = this.avatar(this.world(6, this.pv?.third() ? -2.2 * this.sg : 0));   /* 手機第三人稱：站旁邊，才不會擋在鏡頭前面 */
      d.feeder.g.rotation.y = Math.atan2(setter.x - d.feeder.g.position.x, setter.z - d.feeder.g.position.z);
    }
    if (mode === 'block' || mode === 'defense') {
      for (const z of [-3.25, 0, 3.25]) {
        const base = this.world(-1.25, z);
        const stool = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), new THREE.MeshStandardMaterial({ color: 0x876849 }));
        stool.position.copy(base); stool.position.y = 0.425; scene.add(stool); this.objects.push(stool);
        base.y = 0.85;
        const hitter = this.avatar(base); d.hitters.push(hitter);
        if (mode === 'defense') {
          const mesh = newBallMesh(); hitter.hands[0].add(mesh); mesh.position.y = -(mesh.geometry?.parameters?.radius ?? BALL_R);   /* 球放大後手上的球也跟著往下挪 */
          d.handBalls.push(mesh);
        }
      }
    }
    if (d.feeder || this.coach) this.throwBy(d.feeder || this.coach);
    this.settled = true; this.paused = false; this.next = performance.now() + 900;
    return true;
  },
  drillFeed(now) {
    const d = this.drill;
    if (d.ch) this.chFeed(now);
    const index = Math.floor(Math.random() * d.hitters.length);
    d.hitter = d.hitters[index]; d.strike = false;
    let from = d.mode === 'defense' ? d.handBalls[index].getWorldPosition(new THREE.Vector3()) : (d.feeder || this.coach).g.position.clone();
    if (d.mode !== 'defense') from.y = ['atk', 'set', 'fset'].includes(d.mode) ? 1.1 : 2.1;
    if (d.mode !== 'defense') from = this.throwRelease(now, from);
    const mesh = newBallMesh(); mesh.position.copy(from);
    const ball = { m: mesh, v: new THREE.Vector3(), rest: 0 };
    mesh.userData.ball = ball; ballsGroup.add(mesh); balls.push(ball); this.owned.add(ball);
    this.ball = ball; this.settled = false; this.next = Infinity; d.poseUntil = now + 500;
    if (d.mode === 'atk') {
      d.awaitingSet = true;
      d.poseUntil = 0;
      if (d.ch) { this.drillSet(ball, from, now); return; }   // 挑戰：舉球員手上的球直接舉（12-19「開始就是舉球」、12-27「直接舉啊」）
      const target = this.coach.g.position.clone(); target.y = 2.1;
      const seconds = 1.5;
      const velocity = target.sub(from).multiplyScalar(1 / seconds);
      velocity.y += 4.9 * seconds;
      vbLaunch(ball, from, velocity, 'bump');
      return;
    }
    const send = (target, seconds, kind) => {
      const velocity = target.clone().sub(from).multiplyScalar(1 / seconds);
      velocity.y += 4.9 * seconds; vbLaunch(ball, from, velocity, kind);
    };
    if (d.mode === 'fset') { const s = this.fsetSpot(); d.up = false; d.note = ''; send(s.p, s.T, 'bump'); return; }
    if (d.mode === 'set') {
      const good = Math.random() < 0.7;
      const target = this.world(good ? 1.3 + Math.random() * 0.5 : 3.4 + Math.random() * 3,
        good ? this.sg * (0.5 + Math.random()) : (Math.random() - 0.5) * 7, 2.1);
      if (d.ch) this.chHoopMove(target);   // 12-20 挑戰：框照「這球會餵到哪（你在哪裡舉）」擺、框面朝那裡
      send(target, good ? 1.4 : 1.7, 'bump'); return;
    }
    const lane = [-3.25, 0, 3.25][index];
    const cross = Math.random() < 0.5;
    d.target = this.world(5.7 + Math.random() * 1.7, cross ? (lane === 0 ? (Math.random() < 0.5 ? -3 : 3) : -lane) : lane, BALL_R);
    const contact = this.world(-0.95, lane, 3.25);
    d.hitter.g.rotation.y = Math.atan2(d.target.x - contact.x, d.target.z - contact.z);
    if (d.mode === 'defense') d.handBalls[index].visible = false;
    send(contact, d.mode === 'defense' ? 0.95 : 1.18, 'set');
    d.strike = true;
  },
  // ---- 12-23 使用者「可以做回來，放進自由練習裡面有練習接發、練習發球、不同攻擊球路這些」
  // 接發球：對面底線的電腦拋球、發過來（拋球動作、球速、球路跟比賽裡的電腦一樣，數字同 engine/ai.js vmAiServeStep）
  SRV: { std: [13, 9.8, 0.22], float: [12.5, 9.8, 0.45], jfloat: [16, 9.8, 0.45], jump: [22.5, 14.3, 0.22] },   // [球速, 重力（上旋下墜快）, 過網多留的高度]
  // 新手教學接球第 2 步（12-28）：第一顆是真的發球——對面底線的教練拋球、發過來，落在你旁邊；第二顆照舊輕拋
  srvTeach() {
    const target = this.recvTarget(1); target.y = 0; const g = new THREE.Group(); g.add(newBallMesh()); g.visible = false; scene.add(g); this.objects.push(g);
    this.dropBall(); this.settled = true; this.failed = false; this.next = Infinity; if (this.thrower) this.thrower.t0 = 0; this.srvT.target = target; this.srvT.srv = { kind: 'std', jump: false, t0: performance.now(), ball: g };
  },
  srvStart(now) {
    const d = this.drill, all = Object.keys(this.SRV), kind = this.SRV[d.variant] ? d.variant : all[Math.floor(Math.random() * all.length)];
    this.dropBall(); this.settled = true;
    const [lx, lz] = toLocalOf(this.court, walk.x, walk.z), cl = (v, a, b) => Math.max(a, Math.min(b, v));
    // 落點在你附近 2 m 左右（一個人守不了整個半場）
    d.target = this.world(cl(lx * this.sg + (Math.random() - 0.4) * 2.4, 4, 8.3), cl(lz + (Math.random() - 0.5) * 4, -3.7, 3.7));
    const g = new THREE.Group(); g.add(newBallMesh()); g.visible = false; scene.add(g); this.objects.push(g);
    d.srv = { kind, jump: kind[0] === 'j', t0: now, ball: g }; this.next = Infinity;
  },
  srvFrame(now, av = this.coach, d = this.drill) {
    const S = d.srv; if (!av) return;
    const net = this.world(0, 0), base = this.world(-9.7, 0), f = net.clone().sub(base).multiplyScalar(1 / 9.7);
    av.g.rotation.y = Math.atan2(f.x, f.z);
    if (!S) { const k = (now - (d.srvAt || -1e9)) / 1000; av.g.position.copy(base); if (d.srvJump && k < 0.45) { av.g.position.addScaledVector(f, 0.55); av.g.position.y = 0.75 * Math.max(0, 1 - (k / 0.45) ** 2); } avDrive(av, k < 0.3 ? AVP.spikeHit : AVP.ready, 0.45, 0, av.g.position.y > 0.05); return; }
    const R = AI_TOSS_REL, T = AI_TOSS_T[S.jump ? 1 : 0], e = (now - S.t0) / 1000, F = T - R, spin = S.kind === 'jump' || S.kind === 'std', y0 = S.jump ? 2.05 : 1.85, y1 = S.jump ? 3.25 : 2.4, f1 = S.jump ? 0.6 : 0.3;
    if (e >= T) { this.srvHit(now, base.clone().addScaledVector(f, f1).setY(y1), av, d); return; }
    const p0 = base.clone().addScaledVector(f, 0.36).setY(1.22), p1 = base.clone().addScaledVector(f, 0.33).setY(y0), v = f.clone().multiplyScalar((f1 - 0.33) / F); v.y = (y1 - y0 + 4.9 * F * F) / F;
    if (e < R) tossCarry(S.ball.position, p0, p1, v, e / R, R); else { const h = e - R; S.ball.position.copy(p1).addScaledVector(v, h); S.ball.position.y -= 4.9 * h * h; }
    S.ball.visible = true; av.g.position.copy(base);
    if (S.jump && e > T - 0.45) { const k = (e - T + 0.45) / 0.45; av.g.position.addScaledVector(f, 0.55 * k); av.g.position.y = 0.75 * (1 - (1 - k) ** 2); }
    if (!av.rig) return;   // 沒有骨架（測試）
    const air = av.g.position.y > 0.05; let pz = air ? avAirPose(e - T + 0.45) : avTossPose(e, R, !spin);
    if (e > T - 0.35) pz = avMix(pz, AVP.spikeHit, clamp((e - T + 0.35) / 0.25, 0, 1));
    avTossHand(av, S.ball, e, R, !spin); av._srvBall = e > T - 0.35 ? S.ball : null; avDrive(av, pz, 0.5, 0, air);
  },
  srvHit(now, p, av, d) {
    const S = d.srv, [spd, g, margin] = this.SRV[S.kind], t = d.target;
    S.ball.visible = false; this.objects = this.objects.filter((o) => o !== S.ball); S.ball.removeFromParent(); d.srv = null; d.srvAt = now; d.srvJump = S.jump; av._srvBall = av._toB = null;
    const mesh = newBallMesh(); mesh.position.copy(p); ballsGroup.add(mesh);
    const v = serveVel(p, t.x, t.z, spd, g, this.court, 0, margin), b = { m: mesh, v, rest: 0 }, h = Math.hypot(v.x, v.z) || 1;
    if (S.kind === 'jump' || S.kind === 'std') b.spinW = new THREE.Vector3(v.z / h, 0, -v.x / h).multiplyScalar(S.kind === 'jump' ? 60 : 15);
    if (S.kind === 'jump') b.acc = new THREE.Vector3(0, 9.8 - g, 0);
    if (S.kind === 'float' || S.kind === 'jfloat') b.float = { t: 0, w: 4.5 + Math.random() * 3, ph: Math.random() * 6.3, a: S.kind === 'float' ? 4.5 : 8 };
    mesh.userData.ball = b; balls.push(b); this.owned.add(b); this.ball = b; this.settled = false;
    vbImpact(b, 'serve', 1);
  },
  dropBall() {
    const b = this.ball; if (!b) return;
    b.m.removeFromParent(); this.owned.delete(b); const i = balls.indexOf(b); if (i >= 0) balls.splice(i, 1); this.ball = null;
  },
  // 發球：落在對面幾號位（從對面看：1 右後、6 中後、5 左後、4 左前、3 中前、2 右前）；沒進場回 0
  landZone(hit) {
    if (!hit) return 0;
    const [x, z] = toLocalOf(this.court, hit[0], hit[1]), dist = -x * this.sg, L = -z * this.sg;
    if (dist < 0 || dist > 9 + BALL_R || Math.abs(L) > 4.5 + BALL_R) return 0;
    return (dist < 4.5 ? [2, 3, 4] : [1, 6, 5])[L < -1.5 ? 0 : L > 1.5 ? 2 : 1];
  },
  drillZone(n) {   // 指定要發到幾號位：那一格（3 × 4.5 m）鋪一塊淡藍色
    if (!n) return;
    const back = [1, 5, 6].includes(n), L = { 1: -3, 2: -3, 3: 0, 6: 0, 4: 3, 5: 3 }[n], c = this.world(back ? -6.75 : -2.25, -L * this.sg), u = this.world(1, 0).sub(this.world(0, 0));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.9), new THREE.MeshBasicMaterial({ color: 0x65dfff, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, ...FLOOR_PO }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-u.z, u.x); m.position.set(c.x, 0.03, c.z); m.userData.noPick = true; scene.add(m); this.objects.push(m);
  },
  drillServe(now) {
    const d = this.drill, b = this.ball, idle = !walk.hold && !walk.serve && !walk.jserve;
    if (b && !this.settled && (b.floorHit || b.rest > 0.3 || !balls.includes(b))) {
      const z = this.landZone(b.floorHit); this.settled = true; this.next = now + 1300; d.n++; if (z && (!d.zone || z === d.zone)) d.ok++;
      d.note = z ? `落在 ${z} 號位` : b.floorHit && -toLocalOf(this.court, b.floorHit[0], b.floorHit[1])[0] * this.sg > 0 ? '出界' : '沒過網';
    }
    if (this.settled && idle && this.next === Infinity) this.next = now + 1200;   // 拋了沒打到：再給一顆
    if (this.settled && idle && now >= this.next) this.give();
  },
  // 舉球練習（12-24 使用者「就是拋 然後讓玩家去跑動然後舉自己想舉的 球不能餵太固定在同個位置」）：
  //   落點照你現在站的地方算，近（0.8～1.8 m）四成、遠（1.8～3.6 m）六成，跟上一球至少差 1 m，不出網前 1～6 m、左右 3.8 m
  //   飛行時間照距離給（反應 0.45 秒＋平常跑 2.6 m/s 跑得到），再加一點亂數 → 遠的球比較高
  //   12-24 使用者「因為球也沒有拋很貼的」「4球大概1球吧」：每四球有一球貼網（第幾球不固定），練貼網跳起來單手舉。
  //     跳起來的手高（約 2.8 m）離網 0.5 m 上下、站著的手高 0.2 m 左右：拋高一點、掉得比較直，才不會還沒舉就掛網
  fsetSpot() {
    const d = this.drill, cl = (v, a, b) => Math.max(a, Math.min(b, v)), [px, pz] = toLocalOf(this.court, walk.x, walk.z), x0 = cl(px * this.sg, 1, 6), z0 = cl(pz, -3.8, 3.8);
    const i = d.feeds = (d.feeds ?? -1) + 1; if (i % 4 === 0) d.tightAt = Math.floor(Math.random() * 4);
    if (i % 4 === d.tightAt) {
      const x = 0.17 + Math.random() * 0.07; let z = 0;
      for (let k = 0; k < 40; k++) { z = cl(z0 + (Math.random() - 0.5) * 4, -3, 3); if (!d.last || Math.hypot(x - d.last[0], z - d.last[1]) >= 1) break; }
      d.last = [x, z]; return { p: this.world(x, z, 2.1), T: 2 };
    }
    let x = 0, z = 0, r = 0;
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2; r = Math.random() < 0.4 ? 0.8 + Math.random() : 1.8 + Math.random() * 1.8; x = x0 + Math.cos(a) * r; z = z0 + Math.sin(a) * r;
      if (x >= 1 && x <= 6 && Math.abs(z) <= 3.8 && (!d.last || Math.hypot(x - d.last[0], z - d.last[1]) >= 1)) break;
    }
    x = cl(x, 1, 6); z = cl(z, -3.8, 3.8); d.last = [x, z];
    return { p: this.world(x, z, 2.1), T: cl(0.45 + Math.max(0, r - 0.5) / 2.6 + Math.random() * 0.3, 1.3, 2) };
  },
  // 舉出去之後：掉到攻擊高度那一刻離哪個號位近（2 m 內）就寫舉到哪，不打分數
  FSET_AT: [[1, 'high', '4 號位'], [2, 'high3', '3 號位'], [3, 'high', '2 號位'], [7, 'line3', '後排 5 號位'], [4, 'line3', '後排 6 號位'], [5, 'line3', '後排 1 號位']],
  fsetFrame(now, ball) {
    const d = this.drill, p = ball.m.position; if (!(ball.floorHit || ball.rest > 0.3 || ball.v.y < 0 && p.y < 2.9)) return;
    const [x, z] = toLocalOf(this.court, p.x, p.z); let best = 2;
    for (const [n, v, name] of this.FSET_AT) { const s = vbSpot({ lx: this.sg }, n, x, z, v), r = Math.hypot(s.lx - x, s.lz - z); if (r < best) { best = r; d.note = '舉到 ' + name; } }
    if (this.pv?.setDid?.()?.qw) d.note = '快攻';   // 手機點一下＝快攻，不看號位
    d.up = false; this.drillFinish(now, true);
  },
  drillSet(ball, from, now) {   // 舉球員把球從 from 舉到選好的攻擊點
    const d = this.drill, same = !d.ch;
    if (same) { from = this.world(1, -2.3 * this.sg, 2.1); ball.m.position.copy(from); }   // 12-29 玩家建議、使用者「應該是要寫固定球路」：自由練習每顆都從同一點舉出來，高度、速度、位置才會一樣（以前照球那一格飛到哪，每顆差一點）；挑戰照舊換位置
    const [lx, lz] = toLocalOf(this.court, from.x, from.z);
    const spot = vbSpot({ lx: this.sg }, d.slot, lx, lz, d.variant);
    if (d.slot === 2 && d.variant !== 'high3') {
      const [playerX, playerZ] = same ? [1.2 * this.sg, 0] : toLocalOf(this.court, walk.x, walk.z);   // 固定球路：快攻也固定在網前中間，不跟著人跑
      spot.lx = this.sg * clamp(playerX * this.sg - 0.1, 0.7, 1.4);
      spot.lz = clamp(playerZ, -4, 4);
      spot.y = 3.05;
      spot.T = clamp(0.1 + Math.hypot(spot.lx - lx, spot.lz - lz) * 0.05, 0.15, 0.3);
    }
    const [x, z] = toWorldOf(this.court, spot.lx, spot.lz);
    vbSendSet(ball, x, z, spot.y, spot.T, d.variant === 'high3' ? 6 : d.slot, '陪練', from);
    d.awaitingSet = false;
    d.poseUntil = now + 500;
  },
  drillInfo() { const d = this.drill; if (d?.own) return selfInfo(this); return d && !d.ch ? { n: d.n, ok: d.ok, note: d.note, paused: !locked() && !coarse() } : null; },
  drillFrame(now) {
    const d = this.drill, ball = this.ball;
    if (d.mode === 'serve') { this.drillServe(now); return; }
    if (d.mode === 'srecv') {
      if (ball && !this.settled && (ball.floorHit || ball.rest > 0.3 || !balls.includes(ball))) this.drillFinish(now);
      if (!d.srv && this.settled && now >= this.next && (locked() || coarse())) this.srvStart(now);
      this.srvFrame(now); return;
    }
    if (d.ch) this.chFrame(now);
    if (d.mode === 'atk' || d.mode === 'fset') this.face(this.coach);
    if (d.mode === 'fset' && ball && !this.settled && d.up) this.fsetFrame(now, ball);
    this.throwFrame(now);
    if (this.coach && this.thrower?.av !== this.coach) avDrive(this.coach, now < d.poseUntil ? AVP.setPush : AVP.ready, 0.45);
    for (const av of d.hitters) {
      const active = av === d.hitter;
      avDrive(av, active && d.strike ? AVP.gndUp : active && now < d.hitUntil ? AVP.spikeHit : AVP.ready, 0.45);
    }
    if (ball && !this.settled) {
      if (ball.floorHit || ball.rest > 0.3 || !balls.includes(ball)) this.drillFinish(now);
      else if (d.awaitingSet && ball.v.y < 0 && ball.m.position.y <= 2.2
        && Math.hypot(ball.m.position.x - this.coach.g.position.x, ball.m.position.z - this.coach.g.position.z) < 0.8) {
        this.drillSet(ball, ball.m.position.clone(), now);
      }
      else if (d.strike && ball.v.y < 0 && ball.m.position.y <= 3.28) {
        const cp = ball.m.position.clone(), t = 0.55;
        const velocity = d.target.clone().sub(cp).multiplyScalar(1 / t);
        velocity.y += 4.9 * t; vbLaunch(ball, cp, velocity, 'spike');
        d.strike = false; d.hitUntil = now + 420;
      }
    }
    if (d.ch && d.ch.state !== 'run') return;
    if (!this.feedReady(now, locked() || coarse())) return;
    if (ball) {
      ball.m.removeFromParent(); this.owned.delete(ball);
      const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
    }
    for (const mesh of d.handBalls) mesh.visible = true;
    this.drillFeed(now);
  },
  drillFinish(now, good = false) {
    { const d = this.drill, b = this.ball; d.n++; if (d.mode === 'atk' ? b && (b.lk === 'spike' || b.lk === 'tip') && this.landZone(b.floorHit) : good) d.ok++; }   // 自由練習的次數：攻擊＝打過去落在場內；接發球＝接起來
    this.drill.awaitingSet = false;
    this.drill.strike = false; this.settled = true; this.next = now + this.drill.delay;
    const ch = this.drill.ch;
    if (ch && this.drill.mode === 'atk' && ch.state === 'run') {   // 攻擊挑戰：同一個位置連 3 球沒倒 → 換位置，多給時間跑過去（扣倒的在 chKnock 瓶子一倒就排換位置）
      if (!ch.repickAt && ch.score <= (ch.scoreFeed ?? 0) && ++ch.miss >= this.CH_ATK_MISS) this.chRepick(now, 450);
      if (ch.readyAt) this.next = Math.max(this.next, ch.readyAt);   // 換位置還沒好＋跑過去的時間 → 下一球等一下
    }
  },
  // 12-20 使用者「寶特瓶倒了偶爾不會更新／打倒了一個球舉出來了但是瓶子卻還沒更新」：以前要等這球判完（drillFinish）才看有沒有扣倒，
  //   球還在飛、或落地後滾過去才撞倒的就被當成沒倒 → 不換位置、下一球照常舉 → 改成瓶子一倒就排換位置（wait 毫秒後，讓人看到倒下），下一球等新位置出來再加跑位時間
  chRepick(now, wait) {
    const ch = this.drill.ch; ch.miss = 0; ch.repickAt = now + wait; ch.readyAt = ch.repickAt + this.CH_MOVE_GAP;
    this.next = Math.max(this.next, ch.readyAt); if (this.thrower) this.thrower.t0 = 0;   // 已經開始舉的動作也收回來，等跑位時間過了再舉
  },
  // 12-19 使用者「專項練習改成挑戰模式」：一分鐘內 攻擊＝扣倒寶特瓶（像排球少年）、攔網＝Monster Block、舉球＝舉進籃框、接球＝接起來；分數上排行榜
  //   12-19 使用者「寶特瓶只會一支、一直換位置」：場上只有一支，每一球換位置，扣倒＝1 分
  //   電腦一樣是專項練習那幾個人（舉球員／站箱子的攻擊手／餵球教練），只是節奏變快、有計時；滑鼠沒鎖定（按 Esc）時計時暫停
  CH_MS: 60000, CH_COUNT: 3000,
  // 12-20 使用者「練習模式的攻擊現在太難了 1是有快攻根本來不及」：拿掉快攻
  CH_SETS: [[1, 'high'], [1, 'flat'], [2, 'high3'], [3, 'high'], [3, 'flat'], [4, 'high'], [5, 'high'], [7, 'high']],
  CH_GAP: { atk: 900, block: 600, set: 600, defense: 450 },   // 球結束到下一球（毫秒）：拋球動作另外 0.6 秒
  // 12-20 使用者「2是舉球位置跟瓶子位置一直換 根本還沒打到這個就又換下一個／3是要提早多一點提示才可以準備去那裡助跑」：
  //   瓶子＋舉球位置固定到扣倒瓶子（或同一個位置連 3 球沒扣倒）才換；換位置那一刻地上馬上亮出擊球點＋球路名（一直亮著），再多等 2.2 秒才拋下一球
  CH_ATK_MISS: 3, CH_MOVE_GAP: 2200,
  // 12-22 使用者「如果達標幾顆 就延遲時間 但是難度要設好 不然會無限延長」→ 又說「最多加40秒我覺得不合理 如果有人能力好本來就可以讓他加…只能把後面級距拉大」：
  //   每過一關加 10 秒、沒有上限；CH_GAPS＝每一關比上一關多要幾顆（越後面越多，表用完之後每關再多 1 顆），再強也會自然停下來
  //   照 12-22 排行榜真實分數定（60 秒：攻擊 中位 2／最高 7、攔網 6／13、舉球 7／14、接球 7／21）：一般玩家過 1 關、目前最高的人約 100～130 秒；使用者看過表說「照這張表改」
  //   另外每過一關球餵得快 12%（最快到原本一半的間隔）
  CH_GAPS: { atk: [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8], block: [4, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13], set: [5, 4, 5, 5, 6, 7, 8, 9, 10, 11, 12, 13], defense: [5, 4, 5, 6, 6, 7, 8, 9, 10, 11, 12, 13] }, CH_ADD_MS: 10000,
  chGap(mode, lv) { const g = this.CH_GAPS[mode]; return lv < g.length ? g[lv] : g[g.length - 1] + lv - g.length + 1; },
  CH_RIM: { y: 3.0, half: 0.36, lx: 1.0, lz: 3.3 },           // 籃框：框中心在攻擊手擊球點的高度（vbSpot 舉球點 2.95～3.05 m）；12-19 使用者「網口不會是平的 這樣舉球才可以練習舉到攻擊手可以打的那個球點」
  startChallenge(kind) {
    const mode = { atk: 'atk', block: 'block', set: 'set', recv: 'defense' }[kind];
    if (!mode || !this.startDrill(mode, '1-high', 3, { noFeeder: true })) return false;
    const d = this.drill, now = performance.now();
    d.delay = this.CH_GAP[mode];
    d.ch = { lv: 0, need: this.chGap(mode, 0), bonus: 0, added: null, gap0: d.delay, kind, score: 0, km: 0, hh: 0, miss: 0, repickAt: 0, readyAt: 0, scoreFeed: 0, state: 'count', t0: now + this.CH_COUNT, end: now + this.CH_COUNT + this.CH_MS, last: now, paused: false, touched: false, pop: 0, popAt: 0, popP: null };
    this.next = Infinity;
    if (mode === 'atk') { d.clusters = [this.chCluster()]; this.chPickAtk(); }   // 倒數那 3 秒就看得到第一個位置
    if (mode === 'set') this.chHoop();
    return true;
  },
  // 寶特瓶：一支（腳下一圈淡色圈，遠遠也看得到）
  chBottleKit() {
    if (TUT_COACH.kit) return TUT_COACH.kit;
    const M = (o) => new THREE.MeshStandardMaterial({ roughness: 0.35, ...o });
    return (TUT_COACH.kit = {
      body: new THREE.CylinderGeometry(0.062, 0.062, 0.25, 16), neck: new THREE.CylinderGeometry(0.024, 0.062, 0.08, 16),
      cap: new THREE.CylinderGeometry(0.027, 0.027, 0.035, 12), band: new THREE.CylinderGeometry(0.0635, 0.0635, 0.008, 16, 1, true),
      // 12-19 使用者「白色透明那種」：整支透明白，沒有標籤；瓶蓋白色、瓶身幾圈凹紋比較亮
      clear: M({ color: 0xf4fbff, transparent: true, opacity: 0.55, roughness: 0.08, emissive: 0x9fb8c4, emissiveIntensity: 0.18, depthWrite: false }),
      capM: M({ color: 0xffffff, roughness: 0.5 }), bandM: M({ color: 0xffffff, transparent: true, opacity: 0.8, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false })
    });
  },
  chBottle() {
    const k = this.chBottleKit(), g = new THREE.Group(), add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
    add(k.body, k.clear, 0.125); add(k.neck, k.clear, 0.29); add(k.cap, k.capM, 0.3475); for (const y of [0.04, 0.09, 0.15, 0.21]) add(k.band, k.bandM, y);
    g.userData.noPick = true; return g;
  },
  chCluster() {
    const g = new THREE.Group(), b = this.chBottle(), bottles = [{ m: b, home: b.position.clone(), fall: null }];
    b.scale.setScalar(1.4); g.add(b);   // 比真的大一點（球也有放大），從三米線看得到
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 48), new THREE.MeshBasicMaterial({ color: 0xFFB81C, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.userData.noPick = true; g.add(ring);
    scene.add(g); this.objects.push(g);
    return { g, bottles };
  },
  // 倒掉的那組換位置重新擺（all＝全部重擺）；三組彼此離 2.5 m 以上、離網 1.8 m 以上
  chSpread(all = false) {
    const d = this.drill;
    for (const c of d.clusters) {
      if (!all && !c.bottles.some((b) => b.fall)) continue;
      let p;
      for (let i = 0; i < 30; i++) {
        p = this.world(-(1.8 + Math.random() * 6.6), (Math.random() * 2 - 1) * 3.7);
        if (d.clusters.every((o) => o === c || !o.placed || Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) > 2.5)) break;
      }
      c.g.position.set(p.x, 0, p.z); c.g.rotation.y = Math.random() * Math.PI * 2; c.placed = true;
      for (const b of c.bottles) { b.fall = null; b.m.position.copy(b.home); b.m.quaternion.identity(); }
    }
  },
  // 瓶子倒下：繞著底部邊緣往 dir 方向倒、再滑一點；旁邊 20 cm 內的瓶子隔一下也可能被撞倒
  chKnock(c, b, dir, now) {
    if (b.fall) return;
    const local = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -c.g.rotation.y);
    b.fall = { t0: now, dir: local, spin: (Math.random() - 0.5) * 0.8 };
    const d = this.drill, ch = d.ch; ch.score++; ch.pop++; ch.popAt = now + 380; ch.popP = c.g.position.clone();
    if (d.mode === 'atk' && ch.state === 'run' && !ch.repickAt) this.chRepick(now, 700);   // 12-20 一倒就排換位置（不等這球判完）
    for (const o of c.bottles) if (!o.fall && o.m.position.distanceTo(b.m.position) < 0.2 && Math.random() < 0.4) {
      const nd = o.m.position.clone().sub(b.m.position).setY(0).normalize().lerp(local, 0.5).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), c.g.rotation.y);
      setTimeout(() => { if (this.drill === d) this.chKnock(c, o, nd, performance.now()); }, 70 + Math.random() * 90);
    }
  },
  chBottleFrame(now) {
    const up = new THREE.Vector3(0, 1, 0);
    for (const c of this.drill.clusters) for (const b of c.bottles) {
      if (!b.fall) continue;
      const k = clamp((now - b.fall.t0) / 280, 0, 1), a = Math.PI / 2 * k * k, dir = b.fall.dir;
      const axis = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
      b.m.quaternion.setFromAxisAngle(axis, a).premultiply(new THREE.Quaternion().setFromAxisAngle(up, b.fall.spin * k));
      const r = 0.062 * b.m.scale.x, pivot = b.home.clone().addScaledVector(dir, r), off = dir.clone().multiplyScalar(-r).applyAxisAngle(axis, a);
      b.m.position.copy(pivot).add(off).addScaledVector(dir, 0.35 * Math.sin(k * Math.PI / 2));
    }
  },
  // 扣出去的球（這一格走過的線段）掃到瓶子：水平 35 cm 內、球低於 60 cm
  chSweep(ball, now) {
    const ch = this.drill.ch, cur = ball.m.position, prev = ch.prev || cur.clone();
    const dx = cur.x - prev.x, dz = cur.z - prev.z, L = dx * dx + dz * dz;
    for (const c of this.drill.clusters) for (const b of c.bottles) {
      if (b.fall) continue;
      const w = b.m.getWorldPosition(new THREE.Vector3());
      const t = L > 1e-6 ? clamp(((w.x - prev.x) * dx + (w.z - prev.z) * dz) / L, 0, 1) : 1;
      const x = prev.x + dx * t, z = prev.z + dz * t, y = prev.y + (cur.y - prev.y) * t;
      if (Math.hypot(w.x - x, w.z - z) < 0.35 && y < 0.6) {
        const v = new THREE.Vector3(ball.v.x, 0, ball.v.z); if (v.lengthSq() < 0.01) v.set(w.x - x || 1, 0, w.z - z); v.normalize();
        this.chKnock(c, b, v, now);
      }
    }
    ch.prev = cur.clone();
  },
  // 舉球籃框：12-19 使用者「舉球的網子做錯了要像我貼給你的圖片做成那樣」（球車＋框的照片）
  //   藍色布球車架高在細腳上、外面一副黑色ㄇ字推架（底下兩根橫桿＋輪子、前面一根把手）；黑桿從球車後面升上去，
  //   頂端夾著黃色方框，框立起來 60 度、框面朝向舉球的人（不是平的：球要送到攻擊手打的那一點才進得去）；白色菱形網從框長長地垂進球車
  //   群組座標：+z＝離舉球的人遠的那邊（桿子在這邊）；框中心在原點正上方 R.y
  CH_TILT: 1.05,
  chHoop() {
    const R = this.CH_RIM, h = R.half, g = new THREE.Group(), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o });
    const blue = M(0x2D55D0, { roughness: 0.85 }), black = M(0x1a1d24, { metalness: 0.4, roughness: 0.4 }), yellow = M(0xFFC21C, { roughness: 0.45 }), alu = M(0xc9ccd2, { metalness: 0.6, roughness: 0.35 });
    const box = (w, hh, dd, mat, x, y, z, to = g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, dd), mat); m.position.set(x, y, z); m.castShadow = true; to.add(m); return m; };
    const rod = (r, a, b, mat, to = g) => { const v = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 10), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); m.castShadow = true; to.add(m); return m; };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // 球車：布箱 0.6×0.5（高 0.45～0.95 m），開口朝上
    const BW = 0.3, BD = 0.25, BZ = 0.06, B0 = 0.45, B1 = 0.95;
    box(BW * 2, 0.012, BD * 2, blue, 0, B0, BZ);
    box(BW * 2, B1 - B0, 0.012, blue, 0, (B0 + B1) / 2, BZ - BD); box(BW * 2, B1 - B0, 0.012, blue, 0, (B0 + B1) / 2, BZ + BD);
    box(0.012, B1 - B0, BD * 2, blue, -BW, (B0 + B1) / 2, BZ); box(0.012, B1 - B0, BD * 2, blue, BW, (B0 + B1) / 2, BZ);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(0.012, V(sx * (BW - 0.03), 0.05, BZ + sz * (BD - 0.03)), V(sx * (BW - 0.03), B0, BZ + sz * (BD - 0.03)), alu);
    // 黑色推架：兩邊底下各一根橫桿（前後各一顆輪子）、前面兩根立柱接一根把手
    const FX = BW + 0.06;
    for (const sx of [-1, 1]) {
      rod(0.016, V(sx * FX, 0.05, BZ - BD - 0.12), V(sx * FX, 0.05, BZ + BD + 0.1), black);
      rod(0.016, V(sx * FX, 0.05, BZ - BD - 0.06), V(sx * FX, 1.02, BZ - BD - 0.06), black);
      for (const z of [BZ - BD - 0.1, BZ + BD + 0.08]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), black); w.rotation.z = Math.PI / 2; w.position.set(sx * FX, 0.035, z); g.add(w); }
    }
    rod(0.016, V(-FX, 1.02, BZ - BD - 0.06), V(FX, 1.02, BZ - BD - 0.06), black);
    rod(0.014, V(-FX, 0.05, BZ + BD + 0.1), V(FX, 0.05, BZ + BD + 0.1), black);
    // 框：中心在 R.y，立起來 60 度（離舉球的人遠的那邊高），框面朝向舉球的人
    const rim = new THREE.Group(); rim.position.set(0, R.y, 0); rim.rotation.x = -this.CH_TILT; g.add(rim);
    const cs = [V(-h, 0, -h), V(h, 0, -h), V(h, 0, h), V(-h, 0, h)];
    for (let k = 0; k < 4; k++) rod(0.018, cs[k], cs[(k + 1) % 4], yellow, rim);
    for (let k = 0; k < 4; k++) for (let f = 0.2; f < 0.9; f += 0.3) { const kn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M(0xffffff)); kn.position.copy(cs[k]).lerp(cs[(k + 1) % 4], f); rim.add(kn); }   // 網子綁在框上的白色結
    rim.updateMatrix();
    // 桿子：球車後面升到框後緣的夾具
    const clamp0 = V(0, 0, h).applyMatrix4(rim.matrix), poleZ = BZ + BD + 0.02;
    rod(0.02, V(0, B1 - 0.1, poleZ), V(0, clamp0.y + 0.05, poleZ), black);
    box(0.07, 0.07, Math.max(0.04, poleZ - clamp0.z + 0.04), black, 0, clamp0.y, (poleZ + clamp0.z) / 2);
    rod(0.012, V(0, B1, poleZ), V(0, B1 + 0.18, poleZ - 0.08), black); rod(0.012, V(0, B1, poleZ - 0.12), V(0, B1 + 0.18, poleZ - 0.08), black);   // 桿子底部的三角撐
    // 網子：框邊 16 點 → 球車開口上方一圈小口（高 1.0 m），菱形格子、中間稍微鼓
    const N = 16, L = 9, top = [], bot = [];
    for (let i = 0; i < N; i++) {
      const u = i / N * 4, sd = Math.floor(u), f = u - sd;
      top.push(cs[sd].clone().lerp(cs[(sd + 1) % 4], f).applyMatrix4(rim.matrix));
      const a = (i + 0.5) / N * Math.PI * 2; bot.push(V(Math.cos(a) * 0.13, B1 + 0.05, BZ + Math.sin(a) * 0.11));
    }
    const at = (i, k) => { const t = k / L, q = top[i % N].clone().lerp(bot[i % N], t), c = V(0, q.y, BZ * t); return q.add(q.clone().sub(c).setY(0).multiplyScalar(0.18 * Math.sin(Math.PI * t))); };
    const pts = [];
    for (let k = 0; k < L; k++) for (let i = 0; i < N; i++) { const p = at(i, k); pts.push(p, at(i + 1, k + 1)); pts.push(p, at(i + N - 1, k + 1)); }
    const net = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    g.add(net);
    const p = this.world(R.lx, R.lz * this.sg);
    g.position.set(p.x, 0, p.z);
    const away = this.world(R.lx, (R.lz + 1) * this.sg);
    g.rotation.y = Math.atan2(away.x - p.x, away.z - p.z);
    g.userData.noPick = true; g.traverse((o) => { o.userData.noPick = true; });
    this.drill.bag = { A: V(0, R.y, 0), B: V(0, B1 + 0.05, BZ), bot: B1, r0: h, r1: 0.13 };   // 網袋（群組座標）：框中心→球車開口上方，半徑 0.36→0.13、中間鼓 18%（跟畫的網子一樣）
    scene.add(g); this.objects.push(g); this.drill.hoop = g; this.drill.rim = rim;
  },
  // 計分的球：縮小淡出、從場上拿掉（接起來、進框之後馬上換下一顆）
  chFade(ball, now, wait = 0) { this.drill.ch.fade = { ball, t0: now + wait }; },   // wait：先讓球照飛多久（毫秒）再淡掉
  chFeed(now) {
    const d = this.drill, ch = d.ch;
    ch.touched = false; ch.touchAt = 0; ch.prev = null; ch.fade = null; ch.rimY = null;
    if (d.mode === 'atk' && ch.repickAt) { ch.repickAt = 0; d.atkPick = null; }   // 12-20 保險：該換位置還沒換就要舉了 → 現在就換，不會舉到舊位置
    if (d.mode === 'atk') { ch.scoreFeed = ch.score; if (!d.atkPick) this.chPickAtk(); else this.chAtkPop(); }
  },
  // 12-19 使用者「攻擊應該要先提示會舉什麼球（瓶子在對面很前面就不要舉後排）你要先驗證打得到的可行性才能舉那種球」
  //   瓶子先擺好 → 只從「從那個舉球點扣得到瓶子」的球路裡挑 → 一球都扣不到就重擺瓶子 → 拋球前在擊球點跳出球路（例「4 號位」「高球」）
  chPickAtk() {
    const d = this.drill;
    for (let i = 0; i < 40; i++) {
      this.chSpread(true);
      const B = d.clusters[0].g.position, ok = this.CH_SETS.filter(([s, v]) => this.chCanHit(s, v, B));
      if (ok.length) { [d.slot, d.variant] = ok[Math.floor(Math.random() * ok.length)]; break; }
      if (i === 39) [d.slot, d.variant] = this.CH_SETS[0];
    }
    const sp = vbSpot({ lx: this.sg }, d.slot, this.sg * 0.8, 0, d.variant), [hx, hz] = toWorldOf(this.court, sp.lx, sp.lz);
    const name = ['', '4 號位', '快攻', '2 號位', '後排中間', '後排 1 號位', '3 號位', '後排 5 號位'][d.variant === 'high3' ? 6 : d.slot], kind = d.variant === 'flat' ? '平球' : d.variant === 'quick' ? '' : '高球';
    d.atkPick = { name, kind, at: new THREE.Vector3(hx, 3, hz) };
    this.chAtkMark(hx, hz, name + (kind ? ' ' + kind : ''));
    this.chAtkPop();
  },
  chAtkPop() { const k = this.drill.atkPick; if (k && typeof vbPop === 'function') vbPop(k.name, k.kind, k.at.clone()); },
  // 12-20 擊球點標記：地上一個青綠圈（球會舉到這一點的正上方）＋圈上方一塊球路名，換位置前一直亮著，可以提早跑過去助跑
  chAtkMark(x, z, text) {
    const d = this.drill;
    if (!d.atkMark) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 48), new THREE.MeshBasicMaterial({ color: 0x1E9489, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, ...FLOOR_PO }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true, toneMapped: false }));
      sp.scale.set(2.2, 0.55, 1); sp.position.y = 2.3; sp.renderOrder = 20; g.add(sp);
      g.traverse((o) => { o.userData.noPick = true; }); scene.add(g); this.objects.push(g);
      d.atkMark = { g, cv, sp };
    }
    const { g, cv, sp } = d.atkMark, c = cv.getContext('2d');
    text = uiT(text); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 512, 128); c.setTransform(1, 0, -0.21, 1, 13, 0);   // 斜體（跟其他跳字同一種）
    let f = 76; c.font = `900 ${f}px "Noto Sans TC", sans-serif`; const w = c.measureText(text).width; if (w > 470) { f = Math.floor(f * 470 / w); c.font = `900 ${f}px "Noto Sans TC", sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = 'rgba(16,23,35,.85)'; c.shadowOffsetX = 4; c.shadowOffsetY = 4; c.shadowBlur = 0;
    c.fillStyle = '#FFB81C'; c.fillText(text, 256, 66); sp.material.map.needsUpdate = true;
    sp.visible = !coarse();   // 12-29 手機只留球旁邊跳出來的那一行（每顆都會跳），這塊剛好在「扣球」鍵底下、同樣的字出現兩次；地上的圈照舊
    g.position.set(x, 0, z); g.updateMatrixWorld(true);
  },
  // 從這個舉球點扣得到瓶子嗎：照玩家扣球同一套規則模擬（11-volley-control.js vbHitAttack）——
  //   對著瓶子扣、落點離網 2～6.6 m（低頭多少）；沒往下壓時球太低會自動往深處推過網（最多多推 3 m），往下壓只多推 1 m；
  //   打點 3.25 m（一般起跳）、球速 72 km/h（普通的扣）；球飛到 60 cm 以下時離瓶子 35 cm 內＝撞倒（chSweep 同一個數）
  //   座標：自己這邊 X 是正的、對面負的
  chCanHit(slot, v, B) {
    const sg = this.sg, sp = vbSpot({ lx: sg }, slot, sg * 0.8, 0, v), [bx, bz] = toLocalOf(this.court, B.x, B.z);
    const P = new THREE.Vector3(sp.lx * sg, 3.25, sp.lz), Bx = bx * sg, H = NETS[state.net].h + BALL_R + 0.06;
    const dx = Bx - P.x, dz = bz - P.z, L = Math.hypot(dx, dz), fx = dx / L, fz = dz / L;
    if (fx > -0.12) return false;                                   // 要面向對面才扣得下去
    const netY = (u) => { const t = -P.x / u.x; return t > 0 && Math.abs(P.z + u.z * t) < 4.5 - BALL_R ? P.y + u.y * t - 4.9 * t * t : -9; };
    for (let depth = 2; depth <= 6.61; depth += 0.2) {
      const steep = depth < 5.45; let dist = (P.x + depth) / -fx, u = vbShotVel(P, P.x + fx * dist, P.z + fz * dist, 20);
      for (let i = 0; i < (steep ? 2 : 6) && netY(u) < H; i++) { dist += 0.5; u = vbShotVel(P, P.x + fx * dist, P.z + fz * dist, 20); }
      if (netY(u) < H) continue;                                      // 掛網或從標誌桿外面過
      for (let t = 0.02; t < 2.5; t += 0.01) {
        const y = P.y + u.y * t - 4.9 * t * t; if (y < 0) break;
        if (y < 0.6 && Math.hypot(P.x + u.x * t - Bx, P.z + u.z * t - bz) < 0.35) return true;
      }
    }
    return false;
  },
  // 12-19 使用者「網子要一直不斷地換位置」＋「舉到攻擊手可以打的那個球點」：每一球換到一個攻擊手的擊球點——
  //   大多是前排（離網 0.8～1.6 m、沿著網子 4 號位到 2 號位都有），四分之一是後排攻擊點（離網 3.3～3.9 m）
  // 12-20 使用者「籃框要面向球會舉過去的位置啊 背對我然後我要怎麼舉進去」「要驗證一下舉球的位置真的可以舉到籃框 剛剛拋了一顆球跟籃框位置完全重疊」：
  //   at＝這一球餵到哪（你在那裡舉）→ 框離那裡 2.8 m 以上（連球車都不擋路）、框面朝那裡；
  //   而且先驗證舉得進去：照手動舉球同一套（出手 2.1 m、力道 4.5～10.5 m/s、出手 35～75 度，見 vbManualSetShot），有一種舉法是「球往下掉時經過框中心」才放
  chHoopMove(at) {
    const d = this.drill, g = d.hoop; if (!g || !at) return;
    const [px, pz] = toLocalOf(this.court, at.x, at.z); let lx = 0, lz = 0;
    for (let i = 0; i < 60; i++) {
      lx = this.sg * (Math.random() < 0.25 ? 3.3 + Math.random() * 0.6 : 0.8 + Math.random() * 0.8); lz = (Math.random() * 2 - 1) * 3.8;
      if (Math.hypot(lx - px, lz - pz) > 2.8 && this.chCanSet(Math.hypot(lx - px, lz - pz), this.CH_RIM.y - 2.1)) break;
    }
    const [x, z] = toWorldOf(this.court, lx, lz), [ax, az] = toWorldOf(this.court, lx + (lx - px), lz + (lz - pz));
    g.position.set(x, 0, z); g.rotation.y = Math.atan2(ax - x, az - z); g.updateMatrixWorld(true);
    d.hoopSpot = { name: '籃框', x, z, y: this.CH_RIM.y, kind: 'set' };
  },
  // 水平 dist、高 dh 的框中心：有沒有一個出手角度（35～75 度）用 4.6～10.4 m/s 的力道、球往下掉時剛好經過
  chCanSet(dist, dh) {
    for (let a = 35; a <= 75; a += 2.5) { const n = vbManualSetNeed(dist, dh, a * Math.PI / 180); if (n && !n.rising && n.speed >= 4.6 && n.speed <= 10.4) return true; }
    return false;
  },
  // 舉球的瞄準輔助（11-volley-control.js vbManualSetSpots）：挑戰舉球時只瞄籃框，不會被拉去固定的攻擊點
  chSetSpot() { const d = this.drill; return d?.ch && d.mode === 'set' && d.hoopSpot && d.ch.state !== 'count' ? d.hoopSpot : null; },
  // 12-20 使用者「如果舉歪要有打到框的效果不會直接穿透網子」：
  //   黃框（四根管子）：碰到就彈開（彈性 0.55）；網袋：從外面打到彈回來、吸掉大半力道；從框口進去的球留在網袋裡往下掉
  //   一格切 4 段檢查（球快的時候不會整個穿過去）
  chHoopHit(ball) {
    const d = this.drill, ch = d.ch, rim = d.rim, g = d.hoop, bag = d.bag, p = ball.m.position, R = this.CH_RIM, rr = BALL_R + 0.018;
    const prev = ch.cprev && ch.cprevB === ball ? ch.cprev : p.clone(); ch.cprevB = ball;
    const C = d.rimW || (d.rimW = [0, 1, 2, 3].map(() => new THREE.Vector3()));
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) C[k].set(cs[k][0] * R.half, 0, cs[k][1] * R.half).applyMatrix4(rim.matrixWorld);
    const bounce = (n, e, keep) => { const vn = ball.v.dot(n); if (vn < 0) ball.v.addScaledVector(n, -(1 + e) * vn); ball.v.multiplyScalar(keep); };
    const q = new THREE.Vector3(), seg = new THREE.Vector3(), cl = new THREE.Vector3();
    let qy0 = rim.worldToLocal(prev.clone()).y;
    for (let s4 = 1; s4 <= 4; s4++) {
      q.copy(prev).lerp(p, s4 / 4);
      let hit = false;
      const rq = rim.worldToLocal(q.clone());
      if (!ball.inBag && qy0 > 0 && rq.y <= 0 && Math.abs(rq.x) < R.half && Math.abs(rq.z) < R.half) ball.inBag = true;   // 從框口穿進去＝進網袋（先判斷，網子才不會把它彈出去）
      qy0 = rq.y;
      for (let k = 0; k < 4 && !hit; k++) {   // 框的管子
        const a = C[k], b = C[(k + 1) % 4]; seg.subVectors(b, a); const t = clamp(q.clone().sub(a).dot(seg) / seg.lengthSq(), 0, 1); cl.copy(a).addScaledVector(seg, t);
        const dv = q.clone().sub(cl), L = dv.length(); if (L < rr && L > 1e-4) { const n = dv.multiplyScalar(1 / L); p.copy(cl).addScaledVector(n, rr + 0.002); bounce(n, 0.55, 0.9); hit = true; }
      }
      if (!hit) {   // 網袋
        const l = g.worldToLocal(q.clone()), ax = bag.B.clone().sub(bag.A), t = (l.clone().sub(bag.A)).dot(ax) / ax.lengthSq();
        const behind = rq.y < 0;
        if (t > 0 && t < 1 && behind) {
          const c = bag.A.clone().addScaledVector(ax, t), rv = l.clone().sub(c), ru = rv.clone().sub(ax.clone().multiplyScalar(rv.dot(ax) / ax.lengthSq())), L = ru.length();
          const r = (bag.r0 + (bag.r1 - bag.r0) * t) * (1 + 0.18 * Math.sin(Math.PI * t));
          const nW = ru.clone().normalize().applyQuaternion(g.quaternion);
          if (ball.inBag) {   // 在網袋裡：撞到網子就留在裡面
            if (L > r - BALL_R && L > 1e-4) { p.copy(g.localToWorld(c.clone().add(ru.multiplyScalar((r - BALL_R) / L)))); bounce(nW.negate(), 0.1, 0.5); hit = true; }
          } else if (L < r + BALL_R) {   // 從外面打到網子：彈回來
            p.copy(g.localToWorld(c.clone().add(L > 1e-4 ? ru.multiplyScalar((r + BALL_R + 0.002) / L) : new THREE.Vector3(r + BALL_R, 0, 0)))); bounce(nW, 0.2, 0.6); hit = true;
          }
        }
        if (ball.inBag && l.y < bag.bot + BALL_R) { p.y = g.position.y + bag.bot + BALL_R; if (ball.v.y < 0) ball.v.y = 0; ball.v.multiplyScalar(0.5); hit = true; }   // 掉到球車底
      }
      if (hit) break;
    }
    ch.cprev = p.clone();
  },
  chEvent(name, data, ball) {
    const d = this.drill, ch = d.ch;
    if (!ball || ball !== this.ball || ch.state === 'count' || ch.state === 'done' || ch.fade) return;
    if (d.mode === 'atk' && name === 'atk') {
      ch.touched = true; ch.prev = ball.m.position.clone();
      if (data?.air && !data.tip) { ch.km = Math.max(ch.km, data.km | 0); ch.hh = Math.max(ch.hh, +data.hh || 0); }   // 12-19 使用者「攻擊也要記錄最高打點跟最快球速」
    }
    if (d.mode === 'block' && name === 'block' && !ch.touched) {
      ch.touched = true; if (data?.kind === 'stuff') ch.score++;
      if (!this.settled) this.drillFinish(performance.now());
    }
    if (d.mode === 'set' && name === 'set') ch.touched = true;
    if (d.mode === 'defense' && (name === 'recv' || name === 'set') && !ch.touchAt) ch.touchAt = performance.now();
  },
  chFrame(now) {
    const d = this.drill, ch = d.ch, ball = this.ball, dt = now - ch.last; ch.last = now;
    const ok = locked() || coarse();
    ch.paused = !ok && ch.state !== 'done';
    if (ch.paused) { ch.t0 += dt; ch.end += dt; }
    if (ch.state === 'count' && now >= ch.t0) { ch.state = 'run'; this.next = now + 200; }
    if (ch.state === 'run') this.chLevel(now);
    if (ch.state === 'run' && now >= ch.end) { ch.state = 'over'; ch.overAt = now; this.next = Infinity; if (this.thrower) this.thrower.t0 = 0; }
    if (ch.state === 'over' && (this.settled || !ball || now - ch.overAt > 2500)) ch.state = 'done';
    if (d.clusters) this.chBottleFrame(now);
    if (ch.repickAt && now >= ch.repickAt) { ch.repickAt = 0; d.atkPick = null; if (ch.state === 'run') this.chPickAtk(); }
    if (ch.readyAt && now >= ch.readyAt) ch.readyAt = 0;
    if (ch.pop && now >= ch.popAt) { if (typeof vbPop === 'function') vbPop('+' + ch.pop, '', ch.popP.clone().setY(0.6)); ch.pop = 0; }
    if (!ball || ch.state === 'count' || ch.state === 'done') return;
    if (d.mode === 'set' && d.rim && !(ch.fade && now >= ch.fade.t0)) this.chHoopHit(ball);   // 12-20 打到框彈開、不穿網
    if (ch.fade) {
      if (now < ch.fade.t0) return;   // 還在照飛
      const k = clamp((now - ch.fade.t0) / 260, 0, 1); ball.m.scale.setScalar(Math.max(0.001, 1 - k));
      if (k >= 1) { const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1); ball.m.visible = false; }
      return;
    }
    const p = ball.m.position;
    if (d.mode === 'atk' && ch.touched) this.chSweep(ball, now);
    if (d.mode === 'set' && ch.touched && !ball.floorHit) {
      /* 框會換位置、而且是立起來的：從舉球的人那一面穿過框口＝chHoopHit 標成進網袋（ball.inBag） */
      if (ball.inBag && !ball.chScored) {
        ball.chScored = true; ch.score++; if (typeof vbPop === 'function') vbPop('+1', '', p.clone()); ball.inBag = true; this.chFade(ball, now, 700);   // 12-20 進框：掉進網袋 0.7 秒再淡掉
      }
    }
    if (d.mode === 'defense' && ch.touchAt && !ball.floorHit && now - ch.touchAt < 1500) {
      const [lx] = toLocalOf(this.court, p.x, p.z);
      /* 12-19 使用者「接球只算接好球（然後球消失的太快了）」：光帶綠／黃（Nice、Chance !，跟跳字同一個品質 trQ）才算；算分後球照飛 0.9 秒再淡掉 */
      if (ball.v.y > 0.8 && p.y > 1.3 && lx * this.sg > 0.3 && (ball.trQ ?? 0) >= 0.6) { ch.score++; if (typeof vbPop === 'function') vbPop('+1', '', p.clone()); this.chFade(ball, now, 900); }
    }
  },
  // 過關加時間（CH_GAPS 上面的說明）：分數到了就加，一次可能連過兩關
  chLevel(now) {
    const d = this.drill, ch = d.ch;
    while (ch.score >= ch.need) {
      const add = this.CH_ADD_MS;
      ch.end += add; ch.bonus += add; ch.lv++; ch.need += this.chGap(d.mode, ch.lv);
      ch.added = { s: Math.round(add / 1000) + (ch.added && now - ch.added.at < 1500 ? ch.added.s : 0), at: now };
      d.delay = Math.max(ch.gap0 * 0.5, Math.round(d.delay * 0.88));
    }
  },
  chInfo() {
    const ch = this.drill?.ch; if (!ch) return null;
    const now = performance.now();
    return { kind: ch.kind, score: ch.score, km: ch.km, hh: ch.hh, state: ch.state, paused: ch.paused,
      left: ch.state === 'count' ? this.CH_MS : Math.max(0, ch.end - now), count: ch.state === 'count' ? Math.ceil((ch.t0 - now) / 1000) : 0,
      since: now - ch.t0, need: ch.need - ch.score, nextAdd: this.CH_ADD_MS / 1000,
      added: ch.added && now - ch.added.at < 1500 ? ch.added.s : 0 };
  },
  // 排行榜（supabase/062_challenge.sql）：送分數、拿本週／歷史前幾名；還沒貼 SQL 或沒登入就回 null
  async chSubmit(kind, score, km = 0, hh = 0) { try { return await gameAccount.rpc('challenge_submit', { p_kind: kind, p_score: score, p_km: km | 0, p_hh: Math.round(hh * 100) }); } catch (_) { return null; } },
  async chBoard(kind, period = 'week', scope = 'all') { try { return await gameAccount.rpc('challenge_board', { p_kind: kind, p_period: period, p_scope: scope }); } catch (_) { return null; } },
  // 示範的劇本（時間都是真實秒數）：at＝示範員腳下、face＝面向、path＝[[秒, 位置]] 移動、jump＝[起跳, 落地, 高度]、
  //   poses＝[[秒, AVP 姿勢]]、segs＝球（拋物線，跟遊戲同一個重力、沒有空氣阻力）、press＝手機要按的鍵
  demoPlan(key, index) {
    const sg = this.sg, W = (x, z, y = 0) => this.world(x, z, y), ts = VB.ts || 1, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const P = { segs: [], poses: [], press: [], path: null, jump: null, at: null, face: 0, dur: 3 };
    const arcTo = (t0, p0, v, T) => { P.segs.push({ t0, t1: t0 + T / ts, p0: p0.clone(), v: v && v.clone() }); return t0 + T / ts; };   // v＝null：球拿在手上不動
    const at = (p0, v, T) => p0.clone().addScaledVector(v, T).add(V3(0, -4.9 * T * T, 0));
    const aim = (p0, p1, T) => V3((p1.x - p0.x) / T, (p1.y - p0.y) / T + 4.9 * T, (p1.z - p0.z) / T);
    const down = (p0, v, y) => (v.y + Math.sqrt(Math.max(0, v.y * v.y + 19.6 * (p0.y - y)))) / 9.8;   // 往下掉到高度 y 要幾秒（遊戲時間）
    const faceTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z), dirOf = (a) => V3(Math.sin(a), 0, Math.cos(a));
    const flat = (v) => { v.y = 0; return v; };
    const toNet = faceTo(W(3, 0), W(0, 0)), fwdNet = dirOf(toNet);
    let t = 0.5;
    if (key === 'bump') {   // 接球：教練的球（第 2 步站箱子上自己拋、扣）→ 平台在 0.78 m 高碰到 → 送進藍色舉球區
      const tgt = this.recvTarget(index); tgt.y = BALL_R;
      let p0, v;
      if (index >= 2) { const b = W(-1.25, 0, 2.35), up = V3(0, Math.sqrt(19.6 * (3.55 - 2.35)), 0), Tt = down(b, up, 3.25); t = arcTo(t, b, up, Tt); p0 = at(b, up, Tt); v = aim(p0, tgt, 0.32); }
      else { p0 = W(-4, 0, 1.6); v = solveShot(p0, tgt.x, tgt.z, this.court, -sg, 1.65); }
      const Tc = down(p0, v, 0.78), C = at(p0, v, Tc), tc = arcTo(t, p0, v, Tc), Z = W(1.8, -1.2 * sg, 1.7);
      P.face = faceTo(C, Z); P.at = flat(C.clone().addScaledVector(dirOf(P.face), -0.42));
      arcTo(tc, C, aim(C, Z, 1.35), 1.35);
      P.poses = [[0, index >= 2 ? 'crouch' : 'ready'], [tc - 0.4, 'bump'], [tc, 'bumpHit'], [tc + 0.55, 'ready']];
      P.press = [[tc - 0.4, tc, 'bump']]; P.dur = tc + 1.35 / ts + 0.3;
    } else if (key === 'dive') {   // 12-16 撲救：教練打到身旁約 3 m 的低球 → 示範員蹲低起步、衝過去魚躍，手在地板上把球托起來送到舉球區
      const st = W(TUT_RECV_X, 0), C = W(TUT_RECV_X - 1.3, 2.9 * sg, 0.3), p0 = W(-4, 0, 1.6), tc = arcTo(t, p0, aim(p0, C, 1.25), 1.25), Z = W(1.8, -1.2 * sg, 1.7);
      arcTo(tc, C, aim(C, Z, 1.5), 1.5);
      P.face = faceTo(st, C); P.at = st; const dir = dirOf(P.face), end = flat(C.clone()).addScaledVector(dir, -0.75), mid = st.clone().lerp(end, 0.45);
      P.path = [[0, st], [tc - 0.7, st], [tc - 0.3, mid], [tc, end], [tc + 1.1, end]];
      P.poses = [[0, 'ready'], [tc - 0.7, 'crouch'], [tc - 0.3, 'dive'], [tc + 0.45, 'down'], [tc + 1.1, 'ready']];
      P.press = [[tc - 0.35, tc, 'bump']]; P.dur = tc + 1.5 / ts + 0.4;
    } else if (key === 'dump') {   // 12-16 舉球員第二球吊：教練傳到舉球位置 2.6 m → 示範員輕跳、雙手一推，球擦網過去落在對面三米線附近
      const me = W(1.45, this.setZ || 0, 2.6), c0 = W(5.2, 0.6 * sg, 1.55), tc = arcTo(t, c0, aim(c0, me, 1.25), 1.25), D = W(-3, (this.setZ || 0) - 1.5 * sg, BALL_R);
      arcTo(tc, me, aim(me, D, 0.9), 0.9);
      P.face = toNet; P.at = flat(me.clone().addScaledVector(fwdNet, -0.25));
      P.jump = [tc - 0.3, tc + 0.35, 0.45];
      P.poses = [[0, 'ready'], [tc - 0.6, 'setReady'], [tc - 0.3, 'airUp'], [tc - 0.05, 'setPush'], [tc + 0.5, 'idle']];
      P.press = [[tc - 0.3, tc, 'spike']]; P.dur = tc + 0.9 / ts + 0.4;
    } else if (key === 'set') {   // 舉球：教練傳到舉球位置 2.6 m 高 → 照黃色虛線舉到黃圈（背舉＝背對目標）
      const r = this.routeR || [1, 'high'], me = W(1.45, this.setZ || 0, 2.6), [flx, flz] = toLocalOf(this.court, me.x, me.z);
      const sp = vbSpot({ c: this.court, lx: sg }, r[0], flx, flz, r[1]), [tx, tz] = toWorldOf(this.court, sp.lx, sp.lz), Q = V3(tx, sp.y, tz), back = r[0] === 3;
      P.face = faceTo(me, Q) + (back ? Math.PI : 0); const S1 = flat(me.clone().addScaledVector(dirOf(P.face), -0.25)), S0 = W(TUT_SET_START, this.setZ || 0);
      const c0 = W(5.2, 0.6 * sg, 1.55), tc = arcTo(t, c0, aim(c0, me, TUT_SET_T), TUT_SET_T);
      P.at = S0; P.path = [[0, S0], [t + 0.15, S0], [tc - 0.75, S1], [tc + 5, S1]];   // 球一傳就跑到圈裡
      arcTo(tc, me, aim(me, Q, sp.T), sp.T);
      P.jump = [tc - 0.3, tc + 0.3, 0.35];   // 球在 2.6 m（跟黃線起點一樣）：站著手搆不到，輕跳舉
      P.poses = [[0, 'ready'], [tc - 0.65, 'setReady'], [tc - 0.1, back ? 'setBack' : 'setPush'], [tc + 0.5, 'idle']];
      P.press = [[tc - 0.65, tc, 'set']]; P.dur = tc + sp.T / ts + 0.4;
    } else if (key === 'atk') {   // 攻擊：跟實際餵的同一種高球；等球上去 → 跑 0.8 秒 → 起跳 → 最高點扣（第 4 步輕吊）。時間是在遊戲裡量的（13-z-spike-teach.js）
      const lz = this.atkZ(), f0 = W(0.9, 0, 1.6), S = W(1.05, lz, 3.4), tc = arcTo(t + 0.3, f0, aim(f0, S, 1.43), 1.43);
      P.face = toNet; const hit = flat(S.clone().addScaledVector(fwdNet, -0.35)), take = W(SPK_C.take, lz), st0 = W(TUT_ATK_START, lz), tTake = tc - SPK_C.jump + 0.1, tRun = tTake - 0.1 - SPK_C.run, land = tTake + 1.04; P.at = st0;
      P.path = [[0, st0], [tRun, st0], [tTake, take], [tc, hit], [land, hit.clone().addScaledVector(fwdNet, 0.15)]]; P.jump = [tTake, land, 1.2];
      const tip = index === 3, zone = tip ? W(-2, -2.4 * sg, BALL_R) : W(-6.6, lz, BALL_R), T = tip ? 0.9 : 0.5;
      arcTo(tc, S, aim(S, zone, T), T);
      P.poses = [[0, 'ready'], [tRun, 'approach'], [tTake - 0.06, 'swUp'], [tTake + 0.05, 'bowOpen'], [tTake + 0.14, 'airUp'], [tc - 0.2, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']];   /* 提早揮：手要先舉到最高 */
      P.press = tip ? [[tTake - 0.1, tTake - 0.02, 'spike'], [tc - 0.12, tc, 'spike']] : [[tTake - 0.1, tc - 0.05, 'spike']]; P.dur = tc + T / ts + 0.5;   /* 手機：到要跳的時候才按「扣」，一路按到金色放開 */
    } else if (key === 'serve') {   // 發球：端線後；站發拋到 3.3 m 落到頭上前方擊球，跳發往前高拋、助跑起跳在空中打；球過網落進藍區
      const zone = this.zone ? V3(this.zone.p.x, BALL_R, this.zone.p.z) : W(-6, -2.4 * sg, BALL_R), jump = index >= 2,   /* 12-16：打進這一步的藍圈；跳飄也示範跳起來打 */ st0 = W(jump ? 11.3 : 10, 0); P.face = toNet; P.at = st0;
      const h0 = st0.clone().addScaledVector(fwdNet, 0.42); h0.y = jump ? 1.3 : 1.55;
      arcTo(0, h0, null, t + 0.3);
      let C, tc;
      if (!jump) { const up = V3(0, Math.sqrt(19.6 * (3.0 - h0.y)), 0), Tt = down(h0, up, 2.35);   /* 拋到 3 m、落到手舉直的高度打 */ C = at(h0, up, Tt); tc = arcTo(t + 0.3, h0, up, Tt); }
      else {
        C = W(9.35, 0, 3.1); tc = arcTo(t + 0.3, h0, aim(h0, C, 1.25), 1.25);
        const hit = flat(C.clone().addScaledVector(fwdNet, -0.35)), take = hit.clone().addScaledVector(fwdNet, -0.3), tTake = tc - 0.42, tRun = tTake - 0.7;
        P.path = [[0, st0], [tRun, st0], [tTake, take], [tc, hit], [tc + 0.42, hit.clone().addScaledVector(fwdNet, 0.25)]]; P.jump = [tTake, tc + 0.42, 1.15];
        P.poses = [[0, 'jsPrep'], [t + 0.3, 'jsToss'], [t + 0.6, 'jsWatch'], [tRun, 'approach'], [tTake - 0.06, 'swUp'], [tTake + 0.05, 'bowOpen'], [tTake + 0.14, 'airUp'], [tc - 0.2, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']];
      }
      if (!jump) P.poses = [[0, 'hold'], [t + 0.15, 'serveToss'], [tc - 0.07, 'spikeHit'], [tc + 0.4, 'idle']];
      const v = solveShot(C, zone.x, zone.z, this.court, -sg, jump ? 0.85 : 1.05), T = down(C, v, BALL_R);
      arcTo(tc, C, v, T);
      P.press = [[0, t + 0.3, 'spike'], [tc - 0.4, tc, 'spike']]; P.dur = tc + T / ts + 0.4;
    } else if (key === 'block') {   // 攔網：教練拋給箱子上的攻擊手、在 3.25 m 扣；示範員在網前起跳，雙手擋在扣球路線上、球彈回對面（第 2 步扣斜線：先往那邊移）
      const c0 = W(-3, 1.4 * sg, 1.55), cp = W(-1.25, 0, 3.25), tc = arcTo(t, c0, aim(c0, cp, 1.18), 1.18);
      const tg = W(6, index === 1 ? -0.7 : 0, BALL_R), vs = aim(cp, tg, 0.55);
      const [clx] = toLocalOf(this.court, cp.x, cp.z), [tlx] = toLocalOf(this.court, tg.x, tg.z), th = 0.55 * (clx - 0.1 * sg) / (clx - tlx), H = at(cp, vs, th), [, hlz] = toLocalOf(this.court, H.x, H.z);
      const tHit = arcTo(tc, cp, vs, th);
      arcTo(tHit, H, aim(H, W(-2.4, hlz * 1.4, BALL_R), 0.5), 0.5);
      P.face = faceTo(W(0.7, 0), W(-1, 0)); const G0 = W(0.6, 0), G1 = W(0.6, hlz);
      P.path = [[0, G0], [tc - 0.5, G0], [tHit - 0.4, G1]]; P.jump = [tHit - 0.36, tHit + 0.36, 0.7];
      P.poses = [[0, 'blockReady'], [tHit - 0.34, 'block'], [tHit + 0.45, 'blockReady']];
      P.press = [[tHit - 0.5, tHit - 0.36, 'block']]; P.dur = tHit + 0.5 / ts + 0.4;
    } else return null;
    if (!P.at) P.at = P.path[0][1];
    return P;
  },
  // 示範：照 demoPlan 做一次；示範時玩家先退到示範員的後方旁邊看（第一人稱才看得到），示範完回練習位置
  demo(id, index) {
    this.demoEnd();
    const key = TUT_DEMO_OF[id]?.[index], P = key && this.court && walk.on ? this.demoPlan(key, index) : null; if (!P) return 0;
    const av = makeAvatar('#5FD8FF', practiceLook(7, myChar()));
    tutGhost(av);
    av.g.position.copy(P.at); av.g.rotation.y = P.face; scene.add(av.g);
    const seen = this.demoSeen || (this.demoSeen = new Set()), slow = !seen.has(id + index) ? 0.5 : 1; seen.add(id + index);   // 12-16 第一次看用半速（再按 💡 是正常速度）
    const tag = document.createElement('div'); tag.textContent = slow < 1 ? '示範・慢動作' : '示範'; tag.style.cssText = 'font:900 20px/1 sans-serif;color:#0B1B3A;background:#7FE8FF;padding:4px 10px;border-radius:6px;border:2px solid #fff;box-shadow:0 0 12px #7FE8FF;pointer-events:none';
    const lab = new CSS2DObject(tag); lab.position.set(0, 2.15, 0); av.g.add(lab);
    const ball = newBallMesh(); scene.add(ball); ball.visible = false;
    if (this.held) { this.held.removeFromParent(); if (walk.hold === this.held) walk.hold = null; this.held = null; hands.visible = false; }   // 發球：示範時手上先不拿球（會擋住畫面），示範完才給（frame 的 give）
    // 看示範的位置：示範員起點往後 2.6 m、往場中間 1.4 m，看向示範員前方 2 m
    let [alx, alz] = toLocalOf(this.court, P.at.x, P.at.z); alx *= this.sg;
    let wx = alx + 2.6, wz = alz + (alz > 0 ? -1.4 : 1.4); if (wx > 12.6) { wx = 12.6; wz = alz + (alz > 0 ? -2.4 : 2.4); }
    const w = this.world(wx, wz), look = P.at.clone().addScaledVector(new THREE.Vector3(Math.sin(P.face), 0, Math.cos(P.face)), 2);
    walk.x = w.x; walk.z = w.z; walk.vel = [0, 0]; walk.target = null; walk.turn = null; walk.yaw = Math.atan2(w.x - look.x, w.z - look.z); walk.pitch = -0.08;
    camera.position.set(w.x, EYE, w.z); camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
    this.demoS = { P, av, ball, t0: performance.now(), k: slow };
    this.next = Math.max(this.next === Infinity ? 0 : this.next, performance.now() + (P.dur / slow) * 1000 + 900);
    return P.dur / slow;
  },
  demoFrame() {
    const S = this.demoS; if (!S) return;
    const t = ((performance.now() - S.t0) / 1000) * (S.k || 1), P = S.P, ts = VB.ts || 1;
    if (t > P.dur || !walk.on) { this.demoEnd(true); return; }
    tutGhost(S.av);   // 外觀貼圖晚到會換掉材質：每格補回發光殘影
    let sp = 0;
    if (P.path) {   // 照關鍵點直線移動；跑的速度給腳步動畫
      const k = P.path.findIndex(([pt]) => pt > t), [ta, a] = P.path[k < 0 ? P.path.length - 1 : Math.max(0, k - 1)], [tb, b] = P.path[k < 0 ? P.path.length - 1 : k];
      const u = tb > ta ? clamp((t - ta) / (tb - ta), 0, 1) : 1; S.av.g.position.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
      sp = tb > ta ? Math.hypot(b.x - a.x, b.z - a.z) / (tb - ta) : 0;
    }
    S.av.g.rotation.y = P.face;
    let air = false;
    if (P.jump) { const [a, b, h] = P.jump; if (t > a && t < b) { S.av.g.position.y = h * Math.sin(Math.PI * (t - a) / (b - a)); air = true; sp = 0; } else S.av.g.position.y = 0; }
    let pn = P.poses[0][1]; for (const [pt, p] of P.poses) if (t >= pt) pn = p;
    avDrive(S.av, AVP[pn] || AVP.idle, 0.35, sp, air);
    const seg = P.segs.find((g) => t >= g.t0 && t <= g.t1);
    S.ball.visible = !!seg;
    if (seg) { const T = (t - seg.t0) * ts; S.ball.position.copy(seg.p0); if (seg.v) { S.ball.position.addScaledVector(seg.v, T); S.ball.position.y -= 4.9 * T * T; S.ball.rotation.x += 0.15; } }
    const pr = document.body.classList.contains('touch-ui') ? P.press.find(([a, b]) => t >= a && t <= b) : null;
    tutPressBtn(pr ? pr[2] : '');
  },
  demoEnd(back) {
    const S = this.demoS; if (!S) return; this.demoS = null;
    S.av.g.traverse((o) => { if (o.isCSS2DObject) o.element.remove(); }); S.av.g.removeFromParent(); S.ball.removeFromParent(); tutPressBtn('');
    if (back && this.home && this.court) this.place(...this.home);   // 示範完回練習位置
  },
  clearStep() {
    this.demoEnd(); spkStop(); blktStop(); srvtStop(); this.back = 0; this.atkHelp = 0; document.documentElement.classList.remove('tc-spk');
    if (this.held?.userData.ball) this.owned.add(this.held.userData.ball);
    for (const ball of this.owned) {
      const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
      ball.m.removeFromParent();
    }
    if (VB.setSpot && this.owned.has(VB.setSpot.b)) VB.setSpot = null;
    if (VB.target && this.owned.has(VB.target.b)) VB.target = null;
    this.owned.clear();
    for (const object of this.objects) {
      object.removeFromParent();
      if (object.isMesh || object.isLine) { object.geometry.dispose(); object.material.dispose(); }
      else if (object.isGroup) tutGlowDrop(object);   /* 示範光帶 */
    }
    this.objects = []; this.ring = null; this.ball = null; this.next = 0;
    this.coach = null; this.thrower = null; this.toss = null; this.cj = 0; this.pending=null;this.guide=null;this.afterLanding=null;this.zone=null;this.zoneMesh=null;this.srvT=null;this.hitters=[];this.path=null;this.hitUntil=0;
    if (this.held) {
      this.held.removeFromParent(); if (walk.hold === this.held) walk.hold = null;
      this.held = null;
    }
    walk.serve = null; walk.jserve = null; walk.recv = null; walk.jumpPrep = null; walk.ohQ = null; walk.setQ = null; if (walk.setAim) vbManualSetCancel();
    walk.swing = null; walk.charge = null; walk.chargeArm = null; walk.chargeArmGround = false;
    vbClearAir(); walk.dive = null; walk.down = 0; walk.slideV = null; walk.blkAim = 0; walk.blkShift = 0;
    setMenuClose(false); pose = 'hold'; hands.visible = !!walk.hold;
  },
  start(id) {
    if (!walk.on || VM.on || window.__rkOn || NET.on) { toast('請先進入單人練習房，再開始教學'); return false; }
    const current = vbCourt();
    this.court = current?.c || state.items.find(c => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use);
    if (!this.court) { toast('場館裡需要一座已架網的排球場'); return false; }
    this.sg = current ? Math.sign(current.lx) || 1 : 1; this.id = id;
    if (VB.npc) vbNpcToggle();
    if (walk.hold) { walk.hold.removeFromParent(); walk.hold = null; }
    skill.mode = null; walk.sit = null; walk.spike = null; walk.keys.clear();
    this.place(id === 'move' ? 12 : id === 'recv' ? TUT_RECV_X : id === 'serve' ? 10 : id === 'block' ? 0.7 : id === 'atk' ? TUT_ATK_START : id === 'set' ? TUT_SET_START : 1.8, id === 'atk' ? this.atkZ() : 0);   // 12-09 使用者：攻擊教學站三米線，教助跑
    return true;
  },
  step(id, index) {
    this.clearStep(); this.id = id; this.index = index; this.rep=0; this.paused = false; globalThis.document?.documentElement?.classList?.toggle('tc-recv', id === 'recv');   /* 手機：接球課收起「0 / 2」，不蓋到黃圈（style.css） */
    this.settled = false; this.failed = false; this.next = performance.now() + 1200;
    if (id === 'move') {
      if(index===4){STA.v=1;STA.lock=false;STA.useT=performance.now();}
      const p=this.moveTarget(index);if(index!==4)this.ring=this.circle(p);this.progress(0);return {x:p.x,z:p.z};
    }
    const setZ = this.setZ = id === 'set' && index < 4 ? -1.6 * this.sg : 0;   // 舉球：靠近比賽舉球員站的位置（12-28 1.2 → 1.6：離 3 號位 1.3 公尺太近，球還在往上就到了、照著拖也舉不過去），教練在後面傳過來
    this.place(id === 'recv' ? TUT_RECV_X : id === 'serve' ? 10 : id === 'block' ? 0.7 : id === 'atk' ? TUT_ATK_START : id === 'set' && index < 3 ? TUT_SET_START : 1.8, id === 'atk' ? this.atkZ() : setZ);
    this.updateZone(); if (id === 'atk' && index < 3) document.documentElement.classList.add('tc-spk');
    if (id === 'serve') {
      this.next = Math.max(performance.now(), this.lastServe + 1500);
      if (performance.now() >= this.next) this.give();
      return null;
    }
    this.coach = this.avatar(setZ ? this.world(5.2, 0.6 * this.sg) : this.world(id === 'recv' ? -4 : id === 'block' ? -2 : 0.9, id === 'set' ? -1.5*this.sg : 0));
    if(id==='recv' && index>=2){
      const base=this.world(-1.25,0);const stool=new THREE.Mesh(new THREE.BoxGeometry(.85,.85,.85),new THREE.MeshStandardMaterial({color:0x876849}));
      stool.position.copy(base);stool.position.y=.425;scene.add(stool);this.objects.push(stool);base.y=.85;this.coach.g.position.copy(base);
    }
    if (id === 'block') {
      this.coach.g.position.copy(this.world(-1.6, 3.4 * this.sg)); this.ring = this.circle(this.world(BLKT_C.x, 0)); this.ring.visible = false;   // 舉球的教練、助跑扣球的教練（13-z-block-teach.js）
      this.blkN = index * 2; this.blkT = 0; this.hop = { y: 0, vy: 0, t: 0 }; this.hitters.push(this.avatar(this.world(-BLKC.back, blkcLane(this))));
    } else if (id !== 'atk') this.ring = this.circle(this.world(id === 'recv' ? 5 : 1.45, setZ));   // 攻擊段不畫圈：以前圈在球掉下來的地方，會學成先走過去站著等
    if (id === 'recv' && index === 1) { this.srvT = {}; this.hitters.push(this.avatar(this.world(-9.7, 0))); }
    this.throwBy(this.coach);
    return null;
  },
  give() {
    if (walk.hold || walk.serve || walk.jserve) return;
    if (this.held?.userData.ball) this.owned.add(this.held.userData.ball);
    for (const ball of this.owned) {
      ball.m.removeFromParent(); const i = balls.indexOf(ball); if (i >= 0) balls.splice(i, 1);
    }
    this.owned.clear();
    this.place(this.drill ? 11.5 : 10, 0);   // 自由練習發球：跟比賽一樣站底線後 2.5 m，有空間助跑
    grabBall(); this.held = walk.hold; this.next = Infinity;
  },
  feed() {
    const id = this.id;
    const hard=id==='recv' && this.index>=2;
    let from = id === 'set' && this.setZ ? this.world(5.2, 0.6 * this.sg, 2.2) : this.world(hard?-1.25:id === 'recv' ? -4 : id === 'block' ? -1.6 : 0.9, id === 'set' ? -1.5*this.sg : id === 'block' ? 3.4*this.sg : 0, hard?3.15:2.2);
    from = this.throwRelease(performance.now(), from);
    const mesh = newBallMesh(); mesh.position.copy(from);
    const ball = { m: mesh, v: new THREE.Vector3(), rest: 0 };
    mesh.userData.ball = ball; ballsGroup.add(mesh); balls.push(ball); this.owned.add(ball);
    this.ball = ball; this.settled = false; this.failed = false; this.next = Infinity;
    if(hard){
      ball.tutorialHeavy=this.index===2;
      const target=this.recvTarget(this.index);target.y=BALL_R;
      const flight=this.index===3?.65:.32;
      vbLaunch(ball,from,new THREE.Vector3(0,Math.sqrt(19.6*Math.max(.1,3.55-from.y)),0),'set');   // 拋到 3.55 m 高，落回 3.25 m 時扣
      this.toss={ball,receive:true,target,flight};
      const contact=from.clone();contact.y=3.25;const v=target.clone().sub(contact).multiplyScalar(1/flight);v.y+=4.9*flight;this.trajectory(contact,v);
    } else if (id === 'block') blkcFeed(this, ball, from);
    else if (id === 'atk') {
      const lz = this.atkZ(), v = spkBall(ball, this.court, this.sg, lz, SPK_C.T).clone(); ball.setT = performance.now(); vbLaunch(ball, from, v, 'set', 0.9, true); vbMarkSet(ball);
      if (this.index < 3) spkStart(ball, { stage: this.atkHelp >= 2 ? (SPK_RUN && this.index === 2 ? 1 : 0) /* 上一顆用衝刺：看信號（會晚一點亮）比停住走一次有用 */ : this.index, c: this.court, sg: this.sg, lz, el: spkEl(), tut: true, done: (r) => this.atkDone(r) });
      else this.trajectory(ball.m.position, ball.v);
    } else {
      const run = id === 'set' && this.index < 3, T = run ? TUT_SET_T : 1.15, target = id === 'recv' ? this.recvTarget(this.index) : run ? this.world(1.45, this.setZ) : new THREE.Vector3(walk.x - Math.sin(walk.yaw) * 0.3, 0, walk.z - Math.cos(walk.yaw) * 0.3);
      const velocity = id === 'recv' ? solveShot(from, target.x, target.z, this.court, -this.sg, this.index === 2 ? 1.25 : 1.65)
        : new THREE.Vector3((target.x - from.x) / T, (2.05 - from.y) / T + 4.9 * T, (target.z - from.z) / T);
      vbLaunch(ball, from, velocity, 'bump');this.trajectory(ball.m.position,ball.v);
    }
  },
  incoming() {
    if (this.id !== 'recv' || !this.ball || this.settled || this.ball.floorHit) return null;
    if(this.toss?.receive)return {x:this.toss.target.x,z:this.toss.target.z,t:this.toss.flight};
    return vbPredict(this.ball.m.position, this.ball.v, BALL_R, this.ball);
  },
  event(name, data, ball) {
    if ((this.id === 'atk' && this.index < 3 || this.id === 'block') && !this.drill) return false;   // 助跑扣球、攔網自己判（atkDone）
    if (this.drill?.ch) { this.chEvent(name, data, ball); return false; }
    if (this.drill?.own) { selfEvent(this, name, data, ball); return false; }   // 自己發自己接（13-z-self-rally.js）
    if (this.drill) {
      if (this.drill.mode === 'serve') { if (name === 'serve' && ball) { this.owned.add(ball); this.ball = ball; this.settled = false; this.next = Infinity; this.held = null; } return false; }
      if (this.drill.mode === 'srecv') { if (!this.settled && ball === this.ball && (name === 'recv' || name === 'set')) this.drillFinish(performance.now(), true); return false; }   // 上手接（Q）也算
      if (this.drill.mode === 'fset') { if (name === 'set' && !this.settled && ball === this.ball) this.drill.up = true; return false; }   // 舉出去了：等球掉下來看舉到哪
      const expected = { set: 'set', block: 'block', defense: 'recv' }[this.drill.mode];
      if (!this.settled && expected === name && ball === this.ball) this.drillFinish(performance.now());
      return false;
    }
    if(['recv','set','atk','block'].includes(name) && ball && ball!==this.ball)return false;
    if (name === 'recvMiss') {
      if (!this.ball || this.settled || this.failed) return false;
      this.failed = true;
    }
    if (['recv','set','atk','block','serve'].includes(name) && ball) {
      if(this.pending || ball.floorHit || ball===this.ball && this.settled)return false;
      this.owned.add(ball);this.ball=ball;this.settled=false;
      if(name==='serve')this.lastServe=performance.now();
      this.pending={name,data,zoneReached:false};this.next=Infinity;this.toss=null;
      if(this.path)this.path.visible=false;
      return false;
    }
    return true;
  },
  frame() {
    tutAimArrow(this); this.demoFrame();
    if (this.paused || !this.id) return;
    const now = performance.now();
    if (this.drill?.own) { selfFrame(this, now); return; }
    if (this.drill) { this.drillFrame(now); return; }
    if (this.coach) this.face(this.coach);   // 拋球／餵球的教練一直面向玩家
    if (this.toss && !this.toss.block) this.tossStep(now);
    if (this.srvT) { const had = this.ball; this.srvFrame(now, this.hitters[0], this.srvT); if (this.ball !== had && this.ball) this.trajectory(this.ball.m.position, this.ball.v); }
    this.throwFrame(now);
    if (this.id === 'block' && this.hitters[0]) blkcFrame(this, now);
    if(this.coach && this.id==='recv' && this.index>=2 && !this.thrower?.t0 && (this.toss || now<this.hitUntil))avDrive(this.coach,this.toss?AVP.gndUp:now<this.hitUntil?AVP.spikeHit:AVP.ready,.5,0,false);
    const incoming = this.incoming();
    if (this.id === 'recv' && this.ring) {
      this.ring.visible = !!incoming || this.settled;
      if (incoming) this.ring.position.set(incoming.x, 0.035, incoming.z);
      const arc=this.ring.userData.progress;if(arc){arc.position.copy(this.ring.position);arc.position.y+=.003;}
    }
    if(this.pending && this.zone && this.id==='recv'){
      const p=this.ball.m.position;
      if(p.y>=1.5 && p.y<=3.2 && this.ball.v.y<0 && Math.hypot(p.x-this.zone.p.x,p.z-this.zone.p.z)<=this.zone.r)this.pending.zoneReached=true;
    }
    if (this.back && now >= this.back && this.id === 'recv') { this.back = 0; this.place(TUT_RECV_X, 0); }
    if (this.back && now >= this.back && this.id === 'set') { this.back = 0; this.place(TUT_SET_START, this.setZ); }
    if (this.back && now >= this.back) { this.back = 0; this.atkN = (this.atkN || 0) + 1; this.place(TUT_ATK_START, this.atkZ()); }   // 攻擊段：回起點，換另一邊
    if (this.ball && !this.settled && !SPK && !(this.id === 'atk' && this.index < 3 || this.id === 'block') && (this.ball.floorHit || this.ball.rest > 0.3 || !balls.includes(this.ball))) {
      this.settled=true;this.next=now+2000;if((this.id==='set'&&this.index<3||this.id==='recv')&&!this.drill)this.back=now+1100;
      const pending=this.pending;this.pending=null;
      const floor=this.ball.floorHit;
      const inside=!this.zone || (this.id==='recv'?pending?.zoneReached:floor && Math.hypot(floor[0]-this.zone.p.x,floor[1]-this.zone.p.z)<=this.zone.r);
      if(this.afterLanding){const finish=this.afterLanding;this.afterLanding=null;finish();}
      else if(pending && inside)window.VBTutorial.emit(pending.name,pending.data);
      else if(!this.failed){this.failed=true;window.VBTutorial.emit('feedMiss',pending && this.zone?{reason:this.id==='recv'?'球沒有進入藍色舉球區。面向目標、站穩再接；重扣要蹲低卸力。':this.id==='serve'?'落點沒進藍圈：發之前先把落點圈對準藍圈（轉頭＝方向，'+(coarse()?'右半邊上下拖':'滾輪')+'＝遠近）。':'落點未進入藍色區域，調整方向再試一次。'}:{});}
    }
    if (this.id === 'serve' && this.zoneMesh && this.zone) vbTiltToCam(this.zoneMesh, this.zone.p.x, this.zone.p.z, this.zone.r, 0.045, -Math.PI / 2);   // 12-16 藍圈跟落點圈一樣微微立起，從底線才看得到
    if (this.id === 'serve' && this.index === 0 && this.zone) {   // 12-16 瞄準：拿著球，把落點圈移進藍圈停 0.5 秒（不用發）
      const a = walk.hold ? vbServeAim() : null, ok = !!a && Math.hypot(a.tx - this.zone.p.x, a.tz - this.zone.p.z) <= this.zone.r * 0.8;
      this.aimT = ok ? (this.aimT || 0) + Math.min(0.1, (now - (this.aimF || now)) / 1000) : 0; this.aimF = now;
      if (this.aimT >= 0.5) { this.aimT = 0; window.VBTutorial.emit('aim'); }
    }
    if (this.id === 'serve') {
      srvtLobby(this);
      if (!this.pending && !walk.hold && !walk.serve && !walk.jserve && this.next === Infinity) this.next = now + 1500;
      if (now >= this.next) this.give();
      return;
    }
    if (this.id === 'move') return;
    if (!this.feedReady(now, locked() || coarse())) return;
    if (this.ball) { this.ball.m.removeFromParent(); const i = balls.indexOf(this.ball); if (i >= 0) balls.splice(i, 1); this.owned.delete(this.ball); }
    this.back = 0; if (this.srvT && !this.rep) this.srvTeach(); else this.feed();
  },
  pause() { this.paused = true; this.next = Infinity; srvtStop(); if (BLKT || SPK) { spkStop(); blktStop(); } },   // 停住的時候按「略過這步」：不放開的話時間一直停著，永遠換不到下一步（12-30）
  stop() { if (!this.id) return; globalThis.document?.documentElement?.classList?.remove('tc-recv'); this.pv?.end(this);   /* 走位課最後一步要按「視角」：教完換回第三人稱，下一課才不會停在第一人稱 */ this.clearStep(); selfStop(); this.drill = null; this.id = null; this.court = null; this.paused = false; this.lastServe = -Infinity; },
  release() { unlockMouse(); walk.keys.clear(); }
};

