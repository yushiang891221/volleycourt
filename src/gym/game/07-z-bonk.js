// 12-16 使用者「死球的時候可以巴隊友頭」→ 12-23「把巴頭改成揮他一拳，被打到的動畫做得生動一點」：T 輪盤「揮拳」。只有好玩、不影響比賽
//   自己走到最近的隊友旁邊（2.5 m 內）→ 拳頭往後拉、上身扭開 → 從側面一記勾拳打在臉上 → 他頭甩過去、身體歪一邊、手甩開、踉蹌半步
//   12-23 使用者「晃一晃不用，被打的人被硬控太久了」：被打的反應 BONK.OUCH 毫秒就回正，而且整段都照常能走、能接球、不扣體力
//   12-23 使用者「可以選部位瞄準，打到的部分也會相應反映」：看哪裡就打哪裡（畫面中心最靠近的部位）h：f 臉、l／r 左右肩膀、b 肚子；沒在看他＝打臉
//   連線：送 emo { e: 'bonk', id: 打的人, t: 被打的人, h: 部位 }，每台照自己畫面上兩個人現在的位置畫（跟擊掌一樣），伺服器只轉送
//   畫面：打的人 av._bonk、被打的人 av._bonkd（js/avatar-real.js bonkOnHand／bonkedHead，欄位說明在那邊）
const BONK = { on: new Map(), R: 2.5, UP: 210, UP2: 370, DN: 100, STOP: 45, TAIL: 520, OUCH: 480, GAP: 0.7 };   // GAP＝自己兩肩中間離他頭多遠；UP＝站在旁邊時拳頭往後拉多久（ms）、UP2＝要走過去（2.5 m）時、DN＝揮出去多久、STOP＝打到時停一下、TAIL＝打到之後收手
function bonkDo() {
  const me = vmMe();
  if (VM.on && !emoHi5Ok()) { toast('死球的時候才能揮拳', 1300); return; }
  if (walk.hold) { toast('手上有球，先發球或放下球', 1300); return; }
  if (BONK.on.has(me) || walk.dive || walk.down > 0 || walk.air || walk.sit) return;
  const mp = emoPos(me); if (!mp) return;
  let best = null, bd = BONK.R;
  for (const id of [...(VM.on ? VM.ai.keys() : []), ...NET.peers.keys()]) {
    if (id === me || (VM.on && emoTeam(id) !== emoTeam(me))) continue;
    const p = emoPos(id), d = p ? emoD(p, mp) : 99; if (d < bd) { bd = d; best = id; }
  }
  if (!best) { toast('旁邊沒有隊友', 1300); return; }
  const h = bonkAim(best); bonkStart(me, best, h);
  if (NET.on) NET.tx.publish('emo', { e: 'bonk', id: me, t: best, h });
}
function bonkStart(by, t, part = 'f') { if (by === t) return; bonkEnd(by); const p = emoPos(by), q = emoPos(t), up = BONK.UP + (BONK.UP2 - BONK.UP) * clamp(((p && q ? emoD(p, q) : BONK.R) - 0.6) / (BONK.R - 0.6), 0, 1); BONK.on.set(by, { by, t, part, t0: performance.now(), up, at: up + BONK.DN, hit: false, side: null }); }
function bonkNet(d, from) {
  if (typeof d.id !== 'string' || typeof d.t !== 'string' || (from && d.id !== from)) return;
  if (!emoPos(d.id) || !emoPos(d.t)) return; bonkStart(d.id, d.t, ['l', 'r', 'b'].includes(d.h) ? d.h : 'f');
}
function bonkEnd(by) {
  const K = BONK.on.get(by); if (!K) return; BONK.on.delete(by);
  const a = emoAvOf(by), v = emoAvOf(K.t), ai = VM.ai.get(K.t); if (a) a._bonk = null; if (ai && K.hold) ai.hi5To = null; if (v && ![...BONK.on.values()].some((q) => q.t === K.t)) v._bonkd = null;
  if (by === vmMe() && EMO.bonk) { EMO.bonk = 0; EMO.mine = null; }
}
// 被打的人的臉中間：頭骨往下 3 cm、往前 3 cm（量過照片：再高就打到頭頂）；沒有新角色就照身高估
function bonkFace(id, av) {
  const B = av && av.real && av.real.B;
  if (B && B.head && av.g.visible) { const ds = av.real.ds || 1; return B.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, -0.03 * ds, 0.03 * ds).applyQuaternion(av.g.quaternion)); }
  const q = emoPos(id); return q ? new THREE.Vector3(q.x, (av ? av.g.position.y : 0) + 1.6, q.z) : null;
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
  const av = emoAvOf(id), C = camera.getWorldPosition(new THREE.Vector3()), D = camera.getWorldDirection(new THREE.Vector3()); let best = 'f', bd = 0.7;   // 離畫面中心超過約 40 度＝沒在看他
  for (const h of ['f', 'l', 'r', 'b']) { const p = bonkAt(id, av, h); if (!p) continue; const a = p.sub(C).angleTo(D) * (h === 'f' ? 0.7 : 1); if (a < bd) { bd = a; best = h; } }
  return best;
}
function bonkStep() {
  if (!BONK.on.size) return;
  const now = performance.now(), me = vmMe(), s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
  for (const [by, K] of [...BONK.on]) {
    const ts = now - K.t0;
    if (ts > K.at + BONK.TAIL || emoTossed()) { bonkEnd(by); continue; }   // 球拋出去就馬上放手
    const a = emoAvOf(by), v = emoAvOf(K.t), bp = emoPos(by), hp0 = bonkAt(K.t, v, K.part), fc = bonkFace(K.t, v); if (!hp0 || !bp) { bonkEnd(by); continue; }
    if (ts < K.at || !K.hp) { K.hp = hp0; K.fc = fc; } const hp = K.hp, bd = K.fc, part = K.part, arm = part === 'l' || part === 'r';   // 打到之後拳頭照打到那一刻的位置揮過去，不跟著被打飛的頭
    // 兩肩中間：開始那一刻量好離站的位置差多少（量過：可以差 30 幾 cm），之後扭身體、往前壓就不會互相影響
    if (!K.off) { const AB = a && a.real && a.real.B && a.g.visible ? a.real.B : null; K.off = AB && AB.upperarm_l ? AB.upperarm_l.getWorldPosition(new THREE.Vector3()).add(AB.upperarm_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5).sub(a.g.position) : new THREE.Vector3(0, 1.4, 0); if (a) K.off.applyQuaternion(a.g.quaternion.clone().invert()); }
    const o = K.off.clone(); if (a) o.applyQuaternion(a.g.quaternion); const gx = by === me ? walk.x : a ? a.g.position.x : bp.x, gz = by === me ? walk.z : a ? a.g.position.z : bp.z;
    const sm = new THREE.Vector3(gx + o.x, (a ? a.g.position.y : 0) + o.y, gz + o.z), f = new THREE.Vector3(hp.x - sm.x, 0, hp.z - sm.z); if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
    // 自己揮拳：打到之前走到他旁邊、轉向他（連線的人在他自己的畫面走，位置會傳過來）；從背後來的繞到側面，才打得到臉
    if (by === me && ts < K.at) {
      const gap = BONK.GAP + (part === 'b' ? 0.14 : 0);   // 打肚子站遠一點：對方會彎下來，第一人稱才不會看到他的頭穿過鏡頭
      let g = Math.atan2(-f.x, -f.z); if (v) { const vy = new THREE.Vector3(0, 0, 1).applyQuaternion(v.g.quaternion), va = Math.atan2(vy.x, vy.z), r = Math.atan2(Math.sin(g - va), Math.cos(g - va)); const mx = part === 'f' ? 1.9 : 1.2; if (Math.abs(r) > mx) g = va + Math.sign(r) * mx; }
      emoMove(me, { x: bd.x + Math.sin(g) * gap - o.x, z: bd.z + Math.cos(g) * gap - o.z }, { x: hp.x - o.x, z: hp.z - o.z }, Math.max(0.03, (K.up - 40 - ts) / 1000));
    }
    // 被打的是電腦：死球時它會走回站位 → 打到之前先站住（電腦由主機／伺服器動，這裡只在自己這台跑電腦時有用）
    { const ai = VM.ai.get(K.t); if (ai && VM.host) { if (ts < K.at + 120 && !(VM.phase === 'serve' && K.t === emoServer())) { if (!K.hold) K.hold = vmL(ai.av.g.position.x, ai.av.g.position.z); ai.hi5To = { x: K.hold[0], z: K.hold[1] }; } else if (K.hold) { ai.hi5To = null; K.hold = null; } } }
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
      sfx('block', 0.75, P1); vbBurst(P1, '#FFFFFF', 8, 2.6, 0.06); vbBurst(P1, '#FFD84D', 10, 1.8);
      if (K.t === me) vbShake(0.22, 0.07);
    }
    // 被打的人：頭 0.05 秒甩過去，身體、手、腳晚一點跟上，OUCH 毫秒內全部回正（一下就好，不來回晃）
    if (v && K.hit && ![...BONK.on.values()].some((q) => q !== K && q.t === K.t && q.hit && q.th > K.th)) {
      const t = now - K.th, c = (t1, t2) => (t < t1 ? s(t / t1) : 1 - s((t - t2) / (BONK.OUCH - t2)));
      v._bonkd = t >= BONK.OUCH ? null : { h: c(50, 120), b: c(100, 150), a: c(130, 170), s: c(120, 170), st: t < 120 ? Math.sin(Math.PI * t / 120) : t > 230 ? Math.sin(Math.PI * clamp((t - 230) / (BONK.OUCH - 230), 0, 1)) * 0.5 : 0, d: K.d, part };
    }
    // 第一人稱（舊的手 ?fpb=0）也看得到自己的手；新的第一人稱直接看到自己的身體
    if (by === me && !tpActive() && !walk.hold) { EMO.bonk = 1; EMO.mine = { w, back: 0, one: 1, [K.side]: { p, n: new THREE.Vector3(0, -1, 0), f: fd } }; pose = 'hi5'; hands.visible = true; EMO.fp = 1; if (ts < K.at + 200) walk.pitch += ((part === 'f' ? -0.06 : clamp(Math.atan2(hp.y - camera.position.y, Math.max(0.5, Math.hypot(hp.x - camera.position.x, hp.z - camera.position.z))), -0.75, 0)) - walk.pitch) * Math.min(1, EMO.dt * 8); }
  }
}
