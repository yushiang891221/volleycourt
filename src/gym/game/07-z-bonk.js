// 12-16 使用者「死球的時候可以巴隊友頭」：T 輪盤「巴頭 🤚」。只有好玩、不影響比賽（使用者選的：被巴的人照常能動、能接球、不扣體力）
//   自己走到最近的隊友旁邊（2.5 m 內）→ 一隻手舉起來、往他頭頂拍下去 → 他頭往下點一下、頭上冒 😵、啪一聲；被巴的是自己：畫面晃一下（不跳字）
//   連線：送 emo { e: 'bonk', id: 巴的人, t: 被巴的人 }，每台照自己畫面上兩個人現在的位置畫（跟擊掌一樣），伺服器只轉送
//   畫面：巴的人 av._bonk＝{ w, p 頭頂那一點, f 手指朝哪, n 掌心朝哪, side 哪隻手 }、被巴的人 av._bonkd＝頭往下點的程度 0～1（js/avatar-real.js bonkOnHand／bonkedHead）
const BONK = { on: new Map(), R: 2.5, UP: 190, UP2: 360, DN: 80, TAIL: 780, GAP: 0.47 };   // GAP＝自己兩肩中間離他頭多遠；UP＝站在旁邊時舉手多久就拍（ms）、UP2＝要走過去（2.5 m）時、DN＝拍下去多久、TAIL＝拍到之後收手（12-23 使用者「前搖有點太長」：以前不管多近都 470 才拍到，現在 270～440）
function bonkDo() {
  const me = vmMe();
  if (VM.on && !emoHi5Ok()) { toast('死球的時候才能巴頭', 1300); return; }
  if (walk.hold) { toast('手上有球，先發球或放下球', 1300); return; }
  if (BONK.on.has(me) || walk.dive || walk.down > 0 || walk.air || walk.sit) return;
  const mp = emoPos(me); if (!mp) return;
  let best = null, bd = BONK.R;
  for (const id of [...(VM.on ? VM.ai.keys() : []), ...NET.peers.keys()]) {
    if (id === me || (VM.on && emoTeam(id) !== emoTeam(me))) continue;
    const p = emoPos(id), d = p ? emoD(p, mp) : 99; if (d < bd) { bd = d; best = id; }
  }
  if (!best) { toast('旁邊沒有隊友可以巴 🤚', 1300); return; }
  bonkStart(me, best);
  if (NET.on) NET.tx.publish('emo', { e: 'bonk', id: me, t: best });
}
function bonkStart(by, t) { if (by === t) return; bonkEnd(by); const p = emoPos(by), q = emoPos(t), up = BONK.UP + (BONK.UP2 - BONK.UP) * clamp(((p && q ? emoD(p, q) : BONK.R) - 0.6) / (BONK.R - 0.6), 0, 1); BONK.on.set(by, { by, t, t0: performance.now(), up, at: up + BONK.DN, hit: false, side: null }); }
function bonkNet(d, from) {
  if (typeof d.id !== 'string' || typeof d.t !== 'string' || (from && d.id !== from)) return;
  if (!emoPos(d.id) || !emoPos(d.t)) return; bonkStart(d.id, d.t);
}
function bonkEnd(by) {
  const K = BONK.on.get(by); if (!K) return; BONK.on.delete(by);
  const a = emoAvOf(by), v = emoAvOf(K.t), ai = VM.ai.get(K.t); if (a) a._bonk = null; if (ai && K.hold) ai.hi5To = null; if (v && ![...BONK.on.values()].some((q) => q.t === K.t)) v._bonkd = 0;
  if (by === vmMe() && EMO.bonk) { EMO.bonk = 0; EMO.mine = null; }
}
// 被巴的人頭頂：頭骨往上 13 cm（量過：頭骨在後腦勺下面）；沒有新角色就照身高估
function bonkHead(id, av) {
  const B = av && av.real && av.real.B;
  if (B && B.head && av.g.visible) { const p = B.head.getWorldPosition(new THREE.Vector3()), n = B.neck_01 ? p.clone().sub(B.neck_01.getWorldPosition(new THREE.Vector3())).normalize() : new THREE.Vector3(0, 1, 0); return p.addScaledVector(n, 0.13 * (av.real.ds || 1)); }
  const q = emoPos(id); return q ? new THREE.Vector3(q.x, (av ? av.g.position.y : 0) + 1.78, q.z) : null;
}
function bonkStep() {
  if (!BONK.on.size) return;
  const now = performance.now(), me = vmMe(), s = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  for (const [by, K] of [...BONK.on]) {
    const ts = now - K.t0;
    if (ts > K.at + BONK.TAIL || emoTossed()) { bonkEnd(by); continue; }   // 球拋出去就馬上放手
    const a = emoAvOf(by), v = emoAvOf(K.t), hp = bonkHead(K.t, v), bp = emoPos(by); if (!hp || !bp) { bonkEnd(by); continue; }
    // 用畫面上的肩膀算（量過：畫面上的身體跟記錄的位置可以差 30 幾 cm，照位置算會站太遠、手搆不到頭）
    const AB = a && a.real && a.real.B && a.g.visible ? a.real.B : null, sm = AB && AB.upperarm_l ? AB.upperarm_l.getWorldPosition(new THREE.Vector3()).add(AB.upperarm_r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5) : bp;
    const dx = hp.x - sm.x, dz = hp.z - sm.z, dl = Math.hypot(dx, dz) || 1, f = new THREE.Vector3(dx / dl, 0, dz / dl);
    // 自己巴人：拍下去之前走到他旁邊、轉向他，拍下去之前一直跟著（連線的人在他自己的畫面走，位置會傳過來）
    if (by === me && ts < K.at) emoMove(me, { x: hp.x - f.x * BONK.GAP - (sm.x - walk.x), z: hp.z - f.z * BONK.GAP - (sm.z - walk.z) }, { x: hp.x - (sm.x - walk.x), z: hp.z - (sm.z - walk.z) }, Math.max(0.03, (K.up - 40 - ts) / 1000));
    // 被巴的是電腦：死球時它會走回站位 → 拍完之前先站住（電腦由主機／伺服器動，這裡只在自己這台跑電腦時有用）
    { const ai = VM.ai.get(K.t); if (ai && VM.host) { if (ts < K.at + 150 && !(VM.phase === 'serve' && K.t === emoServer())) { if (!K.hold) K.hold = vmL(ai.av.g.position.x, ai.av.g.position.z); ai.hi5To = { x: K.hold[0], z: K.hold[1] }; } else if (K.hold) { ai.hi5To = null; K.hold = null; } } }
    if (!K.side && a && a.real && a.real.B && a.real.B.hand_r) { const B = a.real.B; K.side = B.hand_r.getWorldPosition(new THREE.Vector3()).distanceTo(hp) <= B.hand_l.getWorldPosition(new THREE.Vector3()).distanceTo(hp) + 0.05 ? 'r' : 'l'; }
    // 手：舉到他頭上 35 cm（偏自己這邊）→ 0.08 秒拍下去 → 貼著跟頭一起往下 0.12 秒 → 放開
    const lift = ts < K.up ? 0.35 : ts < K.at ? 0.35 * (1 - s((ts - K.up) / BONK.DN)) : 0.03 * s((ts - K.at - 120) / 200);
    const back = ts < K.at ? 0.12 * (1 - s((ts - K.up) / BONK.DN)) : 0;
    const w = s(ts / 150) * (1 - s((ts - K.at - 150) / 320));
    const p = hp.clone().addScaledVector(f, -back); p.y += lift;
    const fd = f.clone().add(new THREE.Vector3(0, -0.3, 0)).normalize(), pn = new THREE.Vector3(0, -1, 0).addScaledVector(fd, fd.y).normalize();   // 手指往前、稍微往下；掌心朝下
    if (a) a._bonk = { w, p, f: fd, n: pn, side: K.side || 'r' };
    if (!K.hit && ts >= K.at) {
      K.hit = true;
      emoBubble(K.t, '😵'); sfx('tip', 0.9, hp); vbBurst(hp.clone().add(new THREE.Vector3(0, 0.08, 0)), '#FFD84D', 7, 1.4);
      if (K.t === me) vbShake(0.22, 0.05);   // 12-16 使用者「不用跳這個字」：巴到／被巴不跳提示字
    }
    // 被巴的人：0.07 秒點下去、0.6 秒慢慢抬回來
    const hk = ts < K.at ? 0 : ts < K.at + 70 ? s((ts - K.at) / 70) : 1 - s((ts - K.at - 70) / 600);
    if (v) v._bonkd = Math.max(hk, [...BONK.on.values()].some((q) => q !== K && q.t === K.t && q.hit) ? v._bonkd || 0 : 0);
    // 第一人稱：自己巴人時看得到自己的手（06-interact.js 的 hi5 手型，掌心朝下）
    if (by === me && !tpActive() && !walk.hold) { const sd = K.side || 'r'; EMO.bonk = 1; EMO.mine = { w, back: 0, one: 1, [sd]: { p, n: pn, f: fd } }; pose = 'hi5'; hands.visible = true; EMO.fp = 1; if (ts < K.at + 200) walk.pitch += (-0.3 - walk.pitch) * Math.min(1, EMO.dt * 8); }   // 第一人稱稍微低頭看他頭頂
  }
}
