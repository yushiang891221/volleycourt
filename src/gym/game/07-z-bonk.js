// 12-16 使用者「死球的時候可以巴隊友頭」→ 12-23「把巴頭改成揮他一拳，被打到的動畫做得生動一點」：T 輪盤「揮拳」。只有好玩、不影響比賽
//   12-25 使用者「瞄準誰就是打誰，不會亂拉去打別人，大不了就是沒打到、沒奏效」：只看畫面中間對到誰（bonkPick）；沒對到人、太遠、隔著網子、是對手 → 原地揮空，不會換打旁邊的人
//   自己走到瞄準的隊友旁邊（2.5 m 內）→ 拳頭往後拉、上身扭開 → 從側面一記勾拳打在臉上 → 他頭甩過去、身體歪一邊、手甩開、踉蹌半步
//   12-23 使用者「晃一晃不用，被打的人被硬控太久了」：被打的反應 BONK.OUCH 毫秒就回正，而且整段都照常能走、能接球、不扣體力
//   12-23 使用者「可以選部位瞄準，打到的部分也會相應反映」：看哪裡就打哪裡（畫面中心最靠近的部位）h：f 臉、l／r 左右肩膀、b 肚子；沒在看他＝打臉
//   12-23 使用者「應該要每個部位都有感覺，被揍的人也要多點感受」：聲音、特效照部位不同；被打的人自己的畫面照部位頂一下（bonkCam，只在畫的那一下動鏡頭，瞄準和操作不變、0.4 秒內回正不來回晃）、那一側的畫面邊緣閃一下、手機震一下
//   連線：送 emo { e: 'bonk', id: 打的人, t: 被打的人（揮空＝空字串，舊版網頁會直接略過）, h: 部位 }，每台照自己畫面上兩個人現在的位置畫（跟擊掌一樣），伺服器只轉送
//   畫面：打的人 av._bonk、被打的人 av._bonkd（js/avatar-real.js bonkOnHand／bonkedHead，欄位說明在那邊）
const BONK = { on: new Map(), cast: new Map(), R: 2.5, UP: 210, UP2: 370, DN: 100, STOP: 45, TAIL: 520, OUCH: 480, GAP: 0.7, RL: 1.2, CD: 3000, SEE: 4.5, W: 0.5 };   // GAP＝自己兩肩中間離他頭多遠；UP＝站在旁邊時拳頭往後拉多久（ms）、UP2＝要走過去（2.5 m）時、DN＝揮出去多久、STOP＝打到時停一下、TAIL＝打到之後收手；RL＝回合中多近才打得到、CD＝回合中多久才能再打一次（ms）；SEE＝瞄準時看多遠以內的人、W＝畫面中間離他身體多少公尺以內算瞄準他（肩膀約 0.25）
// 12-25 使用者「想要讓扁人這個炫技可以在球賽進行中的時候使用」：回合中（K.live）不轉鏡頭、不定住電腦，一移動就不再帶著走，一打球或球快到了就馬上放掉
// 12-25 使用者「要可以扁電腦」：練習模式的電腦（教練、餵球的、攻擊手、陪練）不在比賽名單裡，按揮拳那一刻收進來（BONK.cast：代號 → 人物）；比賽中的電腦照舊從 VM.ai 找
function bonkCast() {
  BONK.cast.clear(); if (VM.on) return; let n = 0;
  for (const av of [typeof VB === 'object' && VB.npc?.av, ...(typeof TUT_COACH === 'object' && TUT_COACH.casts || [])]) if (av && av.g.parent && av.g.visible) BONK.cast.set('cast' + n++, av);
}
const bonkAv = (id) => BONK.cast.get(id) || emoAvOf(id);
function bonkPos(id) { const c = BONK.cast.get(id); return c ? c.g.parent ? new THREE.Vector3(c.g.position.x, 2.1, c.g.position.z) : null : emoPos(id); }
// 畫面中間對到誰：對手、隔著網子的、太遠的也一起看，瞄準的是他們就回傳 null（揮空），不換成旁邊的隊友
function bonkPick(live, mp) {
  const me = vmMe(), mine = emoTeam(me), yw = typeof pfCam === 'function' && pfCam() ? PF.yaw : walk.yaw, fx = -Math.sin(yw), fz = -Math.cos(yw), tp = tpActive(), ok = tp && ((typeof okCam === 'function' && okCam()) || (typeof pfCam === 'function' && pfCam())); let best = null, bs = 1e9;
  for (const id of [...(VM.on ? VM.ai.keys() : BONK.cast.keys()), ...NET.peers.keys()]) {
    if (id === me || (VM.on && emoTeam(id) !== mine && emoTeam(id) < 0)) continue;   // 觀戰的人不擋
    const p = bonkPos(id); if (!p) continue;
    const dx = p.x - walk.x, dz = p.z - walk.z, far = dx * fx + dz * fz; if (far < 0.05 || far > BONK.SEE) continue;
    const off = Math.abs(dz * fx - dx * fz - (tp && !ok ? 0.6 * (2.5 - far) / 5.5 : 0)), near = Math.hypot(dx, dz) < 1;   // 第三人稱鏡頭在右肩後面、看向前方 2.5 m（tpBegin），畫面中間稍微偏右
    if (off > (ok ? 0.9 : BONK.W) && !(near && off < 0.6 && far > off * 0.7)) continue;   // near：貼在身上時他佔滿畫面，差一點（60 公分、55 度內）也是在打他
      // 手機簡單操作從高處看全場，沒有準星：放寬
    const s = off < (near ? 0.4 : 0.25) ? far - 10 : off; if (s < bs) { bs = s; best = id; }   // 正對著身體的，前面的人先；都沒正對就挑最靠近中間的
  }
  const p = best && bonkPos(best);
  return p && (!VM.on || emoTeam(best) === mine) && emoD(p, mp) < (live ? BONK.RL : BONK.R) && !emoNet(p, mp) ? best : null;   // 12-25：他正要打球也打得到（以前變揮空，看起來像沒成功），只是身體不晃（K.soft）
}
function bonkDo() {
  const me = vmMe();
  const live = emoLive(); if (VM.on && !live && !emoHi5Ok()) { toast('死球的時候才能揮拳', 1300); return; }
  if (live && (emoHot(me) || performance.now() - (BONK.last ?? -1e9) < BONK.CD)) return;   // 先打球
  if (walk.hold) { toast('手上有球，先發球或放下球', 1300); return; }
  if (BONK.on.has(me) || walk.dive || walk.down > 0 || walk.air || walk.sit) return;
  const mp = emoPos(me); if (!mp) return;
  if (typeof pfCam === 'function' && pfCam()) pfFace();   /* 手感試玩版：身體平常看球、看網子，揮拳那一下轉向畫面 */
  bonkCast(); const best = bonkPick(live, mp), h = best ? bonkAim(best) : 'f'; if (live) BONK.last = performance.now(); bonkStart(me, best, h, live);
  if (NET.on) NET.tx.publish('emo', { e: 'bonk', id: me, t: BONK.cast.has(best) ? '' : best || '', h, v: live ? 1 : 0 });
}
function bonkStart(by, t, part = 'f', live = false) { if (by === t) return; bonkEnd(by); const p = emoPos(by), q = t ? bonkPos(t) : p, up = BONK.UP + (BONK.UP2 - BONK.UP) * clamp(((p && q ? emoD(p, q) : BONK.R) - 0.6) / (BONK.R - 0.6), 0, 1); BONK.on.set(by, { by, t, part, live, x: walk.x, z: walk.z, t0: performance.now(), up, at: up + BONK.DN, hit: false, side: null }); }
function bonkNet(d, from) {
  if (typeof d.id !== 'string' || typeof d.t !== 'string' || (from && d.id !== from)) return;
  if (!emoPos(d.id) || (d.t && !emoPos(d.t))) return; bonkStart(d.id, d.t || null, ['l', 'r', 'b'].includes(d.h) ? d.h : 'f', d.v === 1);
}
function bonkEnd(by) {
  const K = BONK.on.get(by); if (!K) return; BONK.on.delete(by);
  const a = emoAvOf(by), v = bonkAv(K.t), ai = VM.ai.get(K.t); if (a) a._bonk = null; if (ai && K.hold) ai.hi5To = null; if (v && ![...BONK.on.values()].some((q) => q.t === K.t)) v._bonkd = null;
  if (by === vmMe() && EMO.bonk) { EMO.bonk = 0; EMO.mine = null; }
}
// 被打的人的臉中間：頭骨往下 3 cm、往前 3 cm（量過照片：再高就打到頭頂）；沒有新角色就照身高估
function bonkFace(id, av) {
  const B = av && av.real && av.real.B;
  if (B && B.head && av.g.visible) { const ds = av.real.ds || 1; return B.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.03 * ds, 0.03 * ds).applyQuaternion(av.g.quaternion)); }
  const q = bonkPos(id); return q ? new THREE.Vector3(q.x, (av ? av.g.position.y : 0) + 1.6, q.z) : null;
}
// 揮空：拳頭往自己前面、臉的高度揮過去，跟著自己走
function bonkAir(by, a) {
  const p = bonkFace(by, a), q = emoPos(by); if (!p || !q) return null; const d = by === vmMe() ? new THREE.Vector3(-Math.sin(walk.yaw), 0, -Math.cos(walk.yaw)) : new THREE.Vector3(0, 0, 1).applyQuaternion(a ? a.g.quaternion : new THREE.Quaternion());
  return new THREE.Vector3(q.x, p.y, q.z).addScaledVector(d, BONK.GAP);
}
// 要打的部位在哪（世界座標）
function bonkAt(id, av, part) {
  const face = bonkFace(id, av), B = av && av.real && av.g.visible && av.real.B; if (part === 'f' || !face) return face;
  const ds = B ? av.real.ds || 1 : 1, q = av ? av.g.quaternion : new THREE.Quaternion();
  if (part === 'b') return B && B.spine_01 ? B.spine_01.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.06 * ds, 0.03 * ds).applyQuaternion(q)) : face.add(new THREE.Vector3(0, -0.5, 0));
  return B && B['upperarm_' + part] ? B['upperarm_' + part].getWorldPosition(new THREE.Vector3()) : face.add(new THREE.Vector3(part === 'l' ? 0.18 : -0.18, -0.24, 0).applyQuaternion(q));
}
// 畫面中心最靠近哪個部位（第一、第三人稱、手機都一樣；臉放寬一點，隨便按還是打臉）
function bonkAim(id) {
  const av = bonkAv(id), C = camera.getWorldPosition(new THREE.Vector3()), D = camera.getWorldDirection(new THREE.Vector3()); let best = 'f', bd = 0.7;   // 離畫面中心超過約 40 度＝沒在看他
  for (const h of ['f', 'l', 'r', 'b']) { const p = bonkAt(id, av, h); if (!p) continue; const a = p.sub(C).angleTo(D) * (h === 'f' ? 0.7 : 1); if (a < bd) { bd = a; best = h; } }
  return best;
}
// 打到那一下：part 臉＝清脆、往旁邊噴；肩膀＝悶、小小一團；肚子＝低沉、慢慢往外一圈
function bonkFeel(K, p, f, me) {
  const part = K.part, mine = K.t === me, buzz = (ms) => { if (navigator.vibrate && coarse()) try { navigator.vibrate(ms); } catch (e) { /* 不支援就算了 */ } };
  sfx(part === 'f' ? 'punchF' : part === 'b' ? 'punchB' : 'punchS', mine ? 1.2 : 0.8, p);
  if (part === 'f') { vbBurst(p, '#FFFFFF', 10, 2.8, 0.06); vbBurst(p, '#FFD84D', 12, 2); }
  else if (part === 'b') { vbBurst(p, '#FFFFFF', 8, 1.2, 0.07); if (MFX.on) for (const [r, dl] of [[0.55, 0], [0.38, 0.06]]) mfxAdd(1, p.x, p.y, p.z, { dx: f.x, dy: 0, dz: f.z, s0: 0.1, s1: r, life: 0.28, col: '#FFFFFF', al: 0.8, w: 0.07, delay: dl }); }
  else { vbBurst(p, '#FFFFFF', 7, 1.9, 0.06); vbBurst(p, '#FF9A3D', 6, 1.4); }
  if (mine || K.by === me) BONK.cam = { t0: performance.now(), part: mine ? part : 'me', d: K.d.clone() };
  if (mine) { buzz(part === 'b' ? 55 : part === 'f' ? 35 : 22); bonkEdge(part, K.d); } else if (K.by === me) buzz(15);
}
// 鏡頭的右邊、前面（水平）
function bonkAxes() { const r = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize(); return { r, f: new THREE.Vector3(r.z, 0, -r.x) }; }
// 被打的那一側畫面邊緣閃一下（中間不擋）
function bonkEdge(part, d) {
  let el = BONK.el; if (!el) { el = BONK.el = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:50;display:none'; document.body.appendChild(el); }
  const x = part === 'b' ? 50 : part === 'l' ? 0 : part === 'r' ? 100 : d.dot(bonkAxes().r) > 0 ? 0 : 100, y = part === 'b' ? 100 : part === 'f' ? 40 : 65;
  el.style.background = `radial-gradient(ellipse ${part === 'b' ? '75% 45%' : '38% 80%'} at ${x}% ${y}%,rgba(255,96,64,.85),rgba(255,96,64,0) 100%)`; fxFade(el, 0.6, 300, 30);
}
// 畫之前把鏡頭頂一下、畫完還原（renderScene，跟重扣的 smashCam 一樣）
function bonkCam(on) {
  const M = BONK.cam; if (!M) return;
  if (!on) { if (M.on) { M.on = false; camera.position.copy(M.p); camera.quaternion.copy(M.q); camera.updateMatrixWorld(); } return; }
  const t = performance.now() - M.t0, hit = M.part !== 'me', b = M.part === 'b', T1 = hit ? (b ? 65 : 45) : 30, T2 = hit ? (b ? 400 : 340) : 150; if (t >= T2) { BONK.cam = null; return; }
  if (reduceMotion || !walk.on) return;
  const s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, e = t < T1 ? s(t / T1) : 1 - s((t - T1) / (T2 - T1)), tp = tpActive() ? 0.45 : 1, A = bonkAxes(), r = M.d.dot(A.r), fw = M.d.dot(A.f);
  M.on = true; M.p = camera.position.clone(); M.q = camera.quaternion.clone();
  camera.position.addScaledVector(M.d, (hit ? 0.06 : 0.04) * e);
  if (M.part === 'f') { camera.rotateY(-0.24 * r * e * tp); camera.rotateX(-0.07 * fw * e * tp); camera.rotateZ(-0.17 * r * e * tp); }
  else if (b) { camera.position.y -= 0.1 * e; camera.rotateX(-0.2 * e * tp); }
  else if (hit) { const g = (M.part === 'l' ? -fw : fw) >= 0 ? 1 : -1; camera.rotateY(0.17 * g * e * tp); camera.rotateZ(0.06 * g * e * tp); }   // 那邊肩膀往後＝身體往那邊轉
  camera.updateMatrixWorld();
}
// 回合中：打人的、被打的只要要打球了就放掉；打到之前走太遠＝沒打到
function bonkFree(K, ts) {
  if (emoHot(K.by)) return true; if (!K.t) return false; if (emoHot(K.t)) K.soft = true;   // soft：他正在打球 → 只有頭甩一下，手和身體照樣打球
  const p = emoPos(K.by), q = emoPos(K.t); return !p || !q || (ts < K.at && emoD(p, q) > 2);
}
// 回合中靠過去：最多走 0.7 公尺、不轉鏡頭；自己在走就不帶
function bonkStep1(K, q, sec) {
  if (Math.hypot(...(walk.vel || [0, 0])) > 0.2) K.free = true; if (K.free) return;
  const d = Math.hypot(q.x - K.x, q.z - K.z), m = d > 0.7 ? 0.7 / d : 1, t = emoKeep(walk, { x: K.x + (q.x - K.x) * m, z: K.z + (q.z - K.z) * m }), k = Math.min(1, EMO.dt / Math.max(EMO.dt, sec));
  walk.x += (t.x - walk.x) * k; walk.z += (t.z - walk.z) * k;
}
function bonkStep() {
  if (!BONK.on.size) return;
  const now = performance.now(), me = vmMe(), s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
  for (const [by, K] of [...BONK.on]) {
    const ts = now - K.t0;
    if (ts > K.at + BONK.TAIL || (emoTossed() && !K.live) || (K.live && bonkFree(K, ts))) { bonkEnd(by); continue; }   // 球拋出去就馬上放手
    const a = emoAvOf(by), v = bonkAv(K.t), bp = emoPos(by), hp0 = K.t ? bonkAt(K.t, v, K.part) : bonkAir(by, a), fc = K.t ? bonkFace(K.t, v) : hp0; if (!hp0 || !bp) { bonkEnd(by); continue; }
    if (ts < K.at || !K.hp || !K.t) { K.hp = hp0; K.fc = fc; } const hp = K.hp, bd = K.fc, part = K.part, arm = part === 'l' || part === 'r';   // 打到之後拳頭照打到那一刻的位置揮過去，不跟著被打飛的頭
    // 兩肩中間：開始那一刻量好離站的位置差多少（量過：可以差 30 幾 cm），之後扭身體、往前壓就不會互相影響
    if (!K.off) { const AB = a && a.real && a.real.B && a.g.visible ? a.real.B : null; K.off = AB && AB.upperarm_l ? AB.upperarm_l.getWorldPosition(new THREE.Vector3()).add(AB.upperarm_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5).sub(a.g.position) : new THREE.Vector3(0, 1.4, 0); if (a) K.off.applyQuaternion(a.g.quaternion.clone().invert()); }
    const o = K.off.clone(); if (a) o.applyQuaternion(a.g.quaternion); const gx = by === me ? walk.x : a ? a.g.position.x : bp.x, gz = by === me ? walk.z : a ? a.g.position.z : bp.z;
    const sm = new THREE.Vector3(gx + o.x, (a ? a.g.position.y : 0) + o.y, gz + o.z), f = new THREE.Vector3(hp.x - sm.x, 0, hp.z - sm.z); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
    // 自己揮拳：打到之前走到他旁邊、轉向他（連線的人在他自己的畫面走，位置會傳過來）；從背後來的繞到側面，才打得到臉
    if (by === me && K.t && ts < K.at) {
      const gap = BONK.GAP + (part === 'b' ? 0.14 : 0);   // 打肚子站遠一點：對方會彎下來，第一人稱才不會看到他的頭穿過鏡頭
      let g = Math.atan2(-f.x, -f.z);
      const at = (g) => ({ x: bd.x + Math.sin(g) * gap - o.x, z: bd.z + Math.cos(g) * gap - o.z }), over = (g) => emoD(at(g), emoKeep(walk, at(g)));   // over＝那個位置超過網子多少
      if (v) {
        const vy = new THREE.Vector3(0, 0, 1).applyQuaternion(v.g.quaternion), va = Math.atan2(vy.x, vy.z), r = Math.atan2(Math.sin(g - va), Math.cos(g - va)), mx = part === 'f' ? 1.9 : 1.2, side = (sd) => va + sd * (r * sd > 0 ? Math.min(r * sd, mx) : mx);
        if (!K.sd) { K.sd = r < 0 ? -1 : 1; if (over(side(K.sd)) > 0.05 && over(side(-K.sd)) < over(side(K.sd))) { K.sd = -K.sd; K.turn = true; } }   // 那一側會踩到網子：改從另一側打，選定就不換
        g = K.turn ? side(K.sd) : side(r < 0 ? -1 : 1);
      }
      if (K.live) bonkStep1(K, at(g), Math.max(0.03, (K.up - 40 - ts) / 1000)); else emoMove(me, at(g), { x: hp.x - o.x, z: hp.z - o.z }, Math.max(0.03, (K.up - 40 - ts) / 1000));
    }
    // 被打的是電腦：死球時它會走回站位 → 打到之前先站住（電腦由主機／伺服器動，這裡只在自己這台跑電腦時有用）
    { const ai = VM.ai.get(K.t); if (ai && VM.host && !K.live) { if (ts < K.at + 120 && !(VM.phase === 'serve' && K.t === emoServer())) { if (!K.hold) K.hold = vmL(ai.av.g.position.x, ai.av.g.position.z); ai.hi5To = { x: K.hold[0], z: K.hold[1] }; } else if (K.hold) { ai.hi5To = null; K.hold = null; } } }
    if (!K.side) K.side = a && a.left ? 'l' : 'r';   // 用慣用手
    const out = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(K.side === 'l' ? 1 : -1);   // 出拳那一側
    const wind = s(ts / Math.min(170, K.up)), k = clamp((ts - K.up) / BONK.DN, 0, 1), go = k * k * (0.4 + 0.6 * k), aft = s((ts - K.at - BONK.STOP) / 110), back = s((ts - K.at - BONK.STOP - 110) / 300);
    // 拳頭：下巴旁邊往後拉 → 往外繞一個弧 → 臉頰 → 順勢揮過去
    const P0 = sm.clone().addScaledVector(out, 0.32).addScaledVector(f, -0.2); P0.y += 0.06;
    //   臉＝勾拳橫著揮過去；肩膀、肚子＝直拳打進去、停一下就收回來
    const P1 = part === 'f' ? hp.clone().addScaledVector(out, 0.1).addScaledVector(f, -0.03) : hp.clone().addScaledVector(f, arm ? -0.08 : -0.15), Pc = P0.clone().add(P1).multiplyScalar(0.5).addScaledVector(out, part === 'f' ? 0.22 : 0.08); if (part === 'b') Pc.y -= 0.08;
    const P2 = P1.clone(); if (part === 'f') { P2.addScaledVector(out, -0.42).addScaledVector(f, -0.06); P2.y -= 0.06; } else P2.addScaledVector(f, arm ? 0.1 : 0.05);
    const p = P0.clone().multiplyScalar((1 - go) * (1 - go)).addScaledVector(Pc, 2 * go * (1 - go)).addScaledVector(P1, go * go).lerp(P2, aft);
    const fd = part === 'f' ? f.clone().multiplyScalar(mix(0.95, 0.55, go)).addScaledVector(out, mix(0.1, -0.8, Math.max(go, aft))).normalize() : P1.clone().sub(sm).normalize();
    // 身體先轉、手才出去（使用者「揮拳只有轉手臂，沒有轉身體」）：骨盆早 70 ms 開始轉，兩肩從後面約 52 度轉到前面約 70 度，打到之後再順勢轉一點
    const hg = s((ts - K.up + 70) / (BONK.DN + 60)), un = 1 - back, w = wind * un, hip = (mix(-0.35 * wind, 0.6, hg) + 0.12 * aft) * un, tw = (mix(-0.55 * wind, 0.6, go) + 0.15 * aft) * un, dn = wind * (1 - hg), lg = hg * un, lo = part === 'b' ? wind * un : 0;
    if (a) a._bonk = { w, tw, hip, dn, lg, lo, c: (1 - go) * (1 - go), p, fd, f, side: K.side };
    if (!K.hit && ts >= K.at) {
      K.hit = true; K.th = now; K.d = part === 'f' ? out.clone().multiplyScalar(-0.85).addScaledVector(f, 0.5).normalize() : f.clone();
      if (K.t) bonkFeel(K, P1, f, me);   // 揮空：沒有聲音、沒有震動
    }
    // 被打的人：頭 0.05 秒甩過去，身體、手、腳晚一點跟上，OUCH 毫秒內全部回正（一下就好，不來回晃）
    if (v && K.hit && ![...BONK.on.values()].some((q) => q !== K && q.t === K.t && q.hit && q.th > K.th)) {
      const t = now - K.th, own = K.t === me && !tpActive() ? 0.25 : 1, c = (t1, t2) => own * (t < t1 ? s(t / t1) : 1 - s((t - t2) / (BONK.OUCH - t2)));   // own：自己第一人稱靠鏡頭感覺，身體只動一點（歪太多會擋在畫面下面）；別人看到的照舊
      v._bonkd = t >= BONK.OUCH ? null : { h: c(50, 120), b: K.soft ? 0 : c(100, 150), a: K.soft ? 0 : c(130, 170), s: K.soft ? 0 : c(120, 170), st: K.soft ? 0 : t < 120 ? Math.sin(Math.PI * t / 120) : t > 230 ? Math.sin(Math.PI * clamp((t - 230) / (BONK.OUCH - 230), 0, 1)) * 0.5 : 0, d: K.d, part: K.soft ? 'f' : part };
    }
    // 第一人稱（舊的手 ?fpb=0）也看得到自己的手；新的第一人稱直接看到自己的身體
    if (by === me && !tpActive() && !walk.hold) { EMO.bonk = 1; EMO.mine = { w, back: 0, one: 1, [K.side]: { p, n: new THREE.Vector3(0, -1, 0), f: fd } }; pose = 'hi5'; hands.visible = true; EMO.fp = 1; if (K.t && ts < K.at + 200 && !K.live) walk.pitch += ((part === 'f' ? -0.06 : clamp(Math.atan2(hp.y - camera.position.y, Math.max(0.5, Math.hypot(hp.x - camera.position.x, hp.z - camera.position.z))), -0.75, 0)) - walk.pitch) * Math.min(1, EMO.dt * 8); }
  }
}
