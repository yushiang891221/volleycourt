// ---------------------------------------------------------------- 排球小教室的 3D 場景（12-23 使用者）
//   「做一個排球小教室 讓大家可以點進去上課 從輪轉開始介紹 搭配點選按鈕以及動畫」
//   「人物可以做的好看一點嗎 然後也要帶進去動畫轉場帶去每個位置每個角色會做什麼事」
//   → 不另外畫小人：用遊戲自己的角色站在真的球場上，鏡頭從高處看全場，再飛到每個人身邊看他做一次。
//   這裡只管「場上的人、球、鏡頭、地上的記號」；字和按鈕在 js/classroom.js（點進去才下載）。
//   站位、分工、輪轉直接用比賽的 V6_BASE、V6_ROLES，換位後的站位照 engine/ai.js vm6Spot 的防守站位（tests/verify-classroom.cjs 對過）。
//   不連線、不動比賽資料（VM、balls 都沒碰），關掉就全部收乾淨。
const CLS = { on: false, c: null, sg: 1, P: [], rot: [], opp: null, ball: null, segs: [], marks: null, cam: null, shot: null, act: null, tags: '', off: 0, vo: '' };
const CLS_WORK = { S: [6.6, -2.6], OPP: [2, -3], OH: [[2, 3], [7.6, 0]], MB: [[1.2, 0], [6.9, 2.8]] };   // 換到拿手的位置：[離網, 往左]；大砲、中間手各兩個人＝[前排的, 後排的]
const CLS_SERVE = [9.8, -2.2];   // 發球的人站的地方（跟電腦發球同一點）
// 鏡頭：[站哪裡 離網, 往左, 高], [看哪裡 離網, 往左, 高], 視角
const CLS_SHOT = {
  top: [[15.2, 0, 9.6], [4.1, 0, 0], 46],
  serve: [[13.4, -5.2, 2.5], [6.4, -1.2, 1.7], 50],
  left: [[6.4, 6.3, 2.5], [1.1, 2.3, 2.0], 50],
  right: [[6.4, -6.3, 2.5], [1.1, -2.3, 2.0], 50],
  quick: [[5.4, 4.2, 2.3], [0.8, -0.3, 1.9], 50],
  block: [[6.2, 1.3, 2.9], [0.2, 0, 2.0], 48],
  set: [[4.9, 2.6, 1.9], [0.8, -1.0, 2.0], 50],
  digL: [[2.6, 0.4, 2.1], [6.9, 2.9, 0.9], 52],
  digM: [[2.8, 2.6, 2.1], [7.5, 0, 0.9], 52],
  wide: [[12.9, 1.2, 3.5], [1.0, 0.5, 2.5], 48],    // 從後面看整片網子：接、舉、打，球飛多高
  behind: [[13.2, -3.0, 3.7], [-2.0, 0.1, 1.5], 46],   // 發球的人後面：球往哪飛、有沒有晃
  path: [[7.4, 5.0, 4.7], [-3.5, 1.0, 0.7], 50],    // 攻擊的人後上方看對面：扣球落在哪
  far: [[3.6, 5.2, 4.8], [-6.6, -0.6, 0.2], 44],    // 對面場地：界內、出界
  net: [[5.6, -2.4, 2.5], [0.5, 0.3, 1.8], 50],
  line: [[4.4, -8.6, 3.1], [2.1, 0, 1.4], 44],      // 從旁邊沿著三米線看：在線前還是線後起跳
};
const clsW = (d, L, y = 0) => { const [x, z] = toWorldOf(CLS.c, d * CLS.sg, L * CLS.sg); return new THREE.Vector3(x, y, z); };
const clsYaw = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);   // 角色朝向：rotation.y 的 sin、cos 方向
const clsNet = () => clsYaw(clsW(5, 0), clsW(0, 0));

function clsNumTex(n) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.font = '400 220px Anton, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  x.lineWidth = 22; x.strokeStyle = '#101723'; x.strokeText(n, 128, 138); x.fillStyle = '#FFF4DF'; x.fillText(n, 128, 138);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function clsFlat(geo, mat, d, L, y) { const m = new THREE.Mesh(geo, mat), p = clsW(d, L, y); m.position.copy(p); m.rotation.set(-Math.PI / 2, clsNet() + Math.PI, 0, 'YXZ'); m.userData.noPick = true; CLS.marks.g.add(m); return m; }
function clsMarks() {
  const M = CLS.marks = { g: new THREE.Group(), cell: [], num: [], arrow: [], hi: new Set(), bad: -1, showN: true, showA: false };
  const mat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide, toneMapped: false, ...FLOOR_PO, ...o });
  V6_BASE.forEach(([, L], k) => {
    const front = clsFront(k), d0 = front ? 0 : 3, d1 = front ? 3 : 9;
    M.cell.push(clsFlat(new THREE.PlaneGeometry(2.86, d1 - d0 - 0.14), mat({ color: '#FFB81C' }), (d0 + d1) / 2, L, 0.03));
    M.num.push(clsFlat(new THREE.PlaneGeometry(1.25, 1.25), mat({ map: clsNumTex(k + 1) }), front ? 2.25 : 5.0, L + 0.95, 0.036));
  });
  const s = new THREE.Shape(); for (const [i, [x, y]] of [[-0.26, -0.22], [0.02, -0.22], [0.02, -0.46], [0.5, 0], [0.02, 0.46], [0.02, 0.22], [-0.26, 0.22]].entries()) i ? s.lineTo(x, y) : s.moveTo(x, y);
  const geo = new THREE.ShapeGeometry(s);
  V6_BASE.forEach((a, k) => {   // k 號位的人要去的下一格：k＋1 號位 → k 號位（1 號位去 6 號位）
    const b = V6_BASE[(k + 5) % 6], m = clsFlat(geo, mat({ color: '#FFB81C' }), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.04);
    m.rotation.z = Math.atan2(a[0] - b[0], a[1] - b[1]); M.arrow.push(m);   // 平放後：＋x＝往右（L 變小）、＋y＝往網子（離網變小）
  });
  scene.add(M.g);
}
const clsFront = (k) => k >= 1 && k <= 3;   // 2、3、4 號位是前排（同 vm6Front）
function clsMarkStep(dt, now) {
  const M = CLS.marks, e = 1 - Math.exp(-dt * 9), to = (m, v) => { m.material.opacity += (v - m.material.opacity) * e; m.visible = m.material.opacity > 0.01; };
  M.cell.forEach((m, k) => { const bad = M.bad === k; m.material.color.set(bad ? '#E5484D' : '#FFB81C'); to(m, bad ? 0.6 : M.hi.has(k) ? 0.5 + 0.08 * Math.sin(now / 260) : 0); });
  M.num.forEach((m) => to(m, M.showN ? 0.95 : 0));
  M.arrow.forEach((m, k) => to(m, M.showA ? 0.45 + 0.5 * Math.max(0, Math.sin(now / 300 + k * 1.05)) : 0));
}

function clsPerson(role, look, team, me) {
  const av = makeAvatar(team ? '#22A99B' : '#F28A3D', look, team), el = document.createElement('div'); el.className = 'cls-tag'; el.hidden = true;
  const lab = new CSS2DObject(el); lab.position.set(0, 2.12, 0); el.lab = lab; av.g.add(lab); scene.add(av.g);
  return { av, el, role, me, at: new THREE.Vector3(), to: new THREE.Vector3(), v: 0, plan: null };
}
function clsPut(p, d, L, now = false) { p.home = [d, L]; p.to.copy(clsW(d, L)); if (now) { p.at.copy(p.to); p.av.g.position.copy(p.at); p.av.g.rotation.y = clsNet(); p.plan = null; } }
function clsSpot(p) {   // 這個人現在該站哪：base＝照號位、work＝換到拿手的位置
  const k = CLS.rot.indexOf(p); if (Array.isArray(CLS.mode)) return CLS.mode[k]; if (CLS.mode !== 'work') return V6_BASE[k];
  const s = CLS_WORK[p.role]; return Array.isArray(s[0]) ? s[clsFront(k) ? 0 : 1] : s;
}
function clsHome(now) { for (const p of CLS.rot) clsPut(p, ...clsSpot(p), now); }

// 一段動作：segs＝球的每一段、plan＝每個人什麼時候在哪、什麼姿勢。t 是真的秒數；球路照比賽的速度 VB.ts
const clsAim = (a, b, T) => new THREE.Vector3((b.x - a.x) / T, (b.y - a.y) / T + 4.9 * T, (b.z - a.z) / T);
function clsArc(A, t, a, b, T, snd) { const ts = VB.ts || 1; A.segs.push({ t0: t, t1: t + T / ts, p: a.clone(), v: clsAim(a, b, T), k: snd }); if (snd) A.snd.push([t, snd, a.clone()]); return t + T / ts; }
function clsSegAt(s, T, out) {   // 這一段飛了 T 秒的位置；wob＝飄球左右晃多少
  out.copy(s.p); if (!s.v) return out; out.addScaledVector(s.v, T); out.y -= 4.9 * T * T;
  if (s.wob) { const u = clamp(T / ((s.t1 - s.t0) * (VB.ts || 1)), 0, 1), k = s.wob * Math.sin(u * Math.PI * 5) * Math.sin(u * Math.PI), n = clsNet(); out.x += Math.cos(n) * k; out.z -= Math.sin(n) * k; }
  return out;
}
function clsHold(A, t0, t1, a) { A.segs.push({ t0, t1, p: a.clone(), v: null }); }
function clsPlanBump(A, p, tc, C, to) {   // 接球：站到球後面、蹲低、平台碰球
  const at = C.clone().addScaledVector(new THREE.Vector3(Math.sin(clsYaw(C, to)), 0, Math.cos(clsYaw(C, to))), -0.42); at.y = 0;
  A.plan.set(p, { path: [[0, p.at.clone()], [Math.max(0.05, tc - 0.45), at], [tc + 0.6, at]], face: [[0, clsNet()], [tc - 0.45, clsYaw(at, to)], [tc + 0.7, clsNet()]], poses: [[0, 'ready'], [tc - 0.4, 'bump'], [tc, 'bumpHit'], [tc + 0.5, 'ready']] });
}
function clsPlanSet(A, p, t0, tc, C, to, back) {   // 舉球：第一下碰到球就跑到網前，面向要舉的那邊
  const f = clsYaw(C, to) + (back ? Math.PI : 0), at = C.clone().addScaledVector(new THREE.Vector3(Math.sin(f), 0, Math.cos(f)), -0.25); at.y = 0;
  A.plan.set(p, { path: [[0, p.at.clone()], [t0, p.at.clone()], [Math.max(t0 + 0.2, tc - 0.4), at], [tc + 0.7, at]], face: [[0, clsNet()], [tc - 0.6, f], [tc + 0.9, clsNet()]], jump: [tc - 0.3, tc + 0.3, 0.35],
    poses: [[0, 'idle'], [tc - 0.65, back ? 'setBackReady' : 'setReady'], [tc - 0.1, back ? 'setBack' : 'setPush'], [tc + 0.5, 'idle']] });
}
const clsFace = (p) => clsNet() + (p === CLS.opp ? Math.PI : 0);   // 面向網子（對面的人相反）
function clsPlanHit(A, p, tc, S, from, high = 1.15) {   // 攻擊：先退開、助跑、起跳、在最高點打
  const net = clsFace(p), F = new THREE.Vector3(Math.sin(net), 0, Math.cos(net)), hit = S.clone().addScaledVector(F, -0.35); hit.y = 0;
  const take = hit.clone().addScaledVector(F, -0.3), tTake = tc - 0.42, tRun = tTake - 0.8;
  A.plan.set(p, { path: [[0, p.at.clone()], [Math.max(0.05, tRun - 0.9), from], [tRun, from], [tTake, take], [tc, hit], [tc + 0.42, hit.clone().addScaledVector(F, 0.15)]], face: [[0, net]], jump: [tTake, tc + 0.42, high],
    poses: [[0, 'ready'], [tRun, 'approach'], [tTake - 0.06, 'swUp'], [tTake, 'air'], [tc - 0.14, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']], air: tTake });
}
// 三下一組：接球 → 舉球員跑到網前舉 → 攻擊。to＝打哪裡（left／mid／right）、hitter＝誰打、digger＝誰接
function clsRally(to, hitter, digger) {
  const A = { segs: [], snd: [], plan: new Map(), dur: 0 }, S = CLS.rot.find((p) => p.role === 'S'), y0 = BALL_R;
  const [dd, dl] = digger.home, C = clsW(dd - 0.35, dl, 0.78), Z = clsW(0.95, -1.0, 2.6);
  const t1 = clsArc(A, 0.35, clsW(-5.5, -dl * 0.4, 2.4), C, 1.15), t2 = clsArc(A, t1, C, Z, 1.35, 'bump');
  const spot = to === 'left' ? [1.1, 3.1, 3.05] : to === 'right' ? [1.1, -3.4, 3.05] : [0.95, 0.15, 3.05], Q = clsW(...spot), back = to === 'right';
  const t3 = clsArc(A, t2, Z, Q, to === 'mid' ? 0.52 : 1.15, 'set');
  const E = clsW(-6.2, to === 'left' ? -2.2 : 2.0, y0), t4 = clsArc(A, t3, Q, E, 0.5, 'spike');
  clsPlanBump(A, digger, t1, C, Z); clsPlanSet(A, S, t1 - 0.1, t2, Z, Q, back);
  clsPlanHit(A, hitter, t3, Q, clsW(to === 'mid' ? 3.2 : 3.8, to === 'left' ? 3.7 : to === 'right' ? -3.7 : 0.7));
  Object.assign(A, { t1, t2, t3, dur: t4 + 0.7 }); return A;
}
function clsServe(p) {
  const A = { segs: [], snd: [], plan: new Map() }, st = clsW(...CLS_SERVE), net = clsNet(), F = new THREE.Vector3(Math.sin(net), 0, Math.cos(net)), far = p.at.distanceTo(st), t = 0.2 + far / 2.6 + 0.35;
  const h0 = st.clone().addScaledVector(F, 0.42); h0.y = 1.55; const ts = VB.ts || 1, up = Math.sqrt(19.6 * (3.0 - h0.y)), Tt = (up + Math.sqrt(up * up + 19.6 * (h0.y - 2.35))) / 9.8, C = h0.clone(); C.y = 2.35;
  clsHold(A, 0, t, h0); A.held = [p, t]; const tc = clsArc(A, t, h0, C, Tt), G = clsW(-6.4, 1.6, BALL_R), v = solveShot(C, G.x, G.z, CLS.c, -CLS.sg, 1.05), T = (v.y + Math.sqrt(v.y * v.y + 19.6 * (C.y - BALL_R))) / 9.8;
  A.segs.push({ t0: tc, t1: tc + T / ts, p: C.clone(), v }); A.snd.push([tc, 'serve', C.clone()]);
  A.plan.set(p, { path: [[0, p.at.clone()], [0.2 + far / 2.6, st], [tc + 0.4, st]], face: [[0, clsYaw(p.at, st)], [0.05 + far / 2.6, net]], poses: [[0, 'hold'], [t - 0.15, 'serveToss'], [tc - 0.07, 'spikeHit'], [tc + 0.4, 'idle']] });
  A.dur = tc + T / ts + 0.4; return A;
}
function clsBlock(p) {   // 對面攻擊手扣過來，攔網的人同時跳、球彈回去
  const A = { segs: [], snd: [], plan: new Map(), opp: true }, dl = p.home[1], cp = clsW(-0.95, dl, 3.1), H = clsW(0.05, dl, 2.95);
  const tc = clsArc(A, 0.4, clsW(-1.0, dl - 2.6, 2.4), cp, 1.15, 'set'), tb = clsArc(A, tc, cp, H, 0.09, 'spike'), te = clsArc(A, tb, H, clsW(-2.4, dl + 0.5, BALL_R), 0.55, 'block');
  const net = clsNet(), g = clsW(0.62, dl);
  A.plan.set(p, { path: [[0, p.at.clone()], [0.6, g], [te, g]], face: [[0, net]], jump: [tb - 0.36, tb + 0.36, 0.72], poses: [[0, 'blockReady'], [tb - 0.34, 'block'], [tb + 0.45, 'blockReady']] });
  const o = CLS.opp, hit = clsW(-1.3, dl), run = clsW(-4, dl + 0.4), tTake = tc - 0.42;
  A.plan.set(o, { path: [[0, run], [tTake - 0.8, run], [tTake, clsW(-1.6, dl)], [tc, hit], [tc + 0.45, clsW(-1.15, dl)]], face: [[0, net + Math.PI]], jump: [tTake, tc + 0.42, 1.15], air: tTake,
    poses: [[0, 'ready'], [tTake - 0.8, 'approach'], [tTake - 0.06, 'swUp'], [tTake, 'air'], [tc - 0.14, 'spikeHit'], [tc + 0.3, 'spikeFollow'], [tc + 0.6, 'ready']] });
  A.dur = te + 0.6; return A;
}
const clsTags = (lead) => { if (CLS.tags === 'role') for (const p of CLS.P) p.el.hidden = !!lead && p !== lead; };   // 示範時只留主角的名牌，不然疊在一起
const clsRole = (r, front) => CLS.rot.find((p, k) => p.role === r && (front == null || clsFront(k) === front));
// 要看誰做什麼：[鏡頭, 動作, 主角]
function clsScene(key) {
  const R = CLS.rot, six = R[5], S = clsRole('S');
  if (key === 1) return ['serve', clsServe(R[0]), R[0]];
  if (key === 2) return ['right', clsRally('right', R[1], six), R[1]];
  if (key === 3) return ['block', clsBlock(R[2]), R[2]];
  if (key === 4) return ['left', clsRally('left', R[3], six), R[3]];
  const dig = (p) => { const A = clsRally('left', R[3], p); A.dur = A.t2 + 0.25; return A; };   // 看接球：球送到舉球員就換下一位，不等後面的攻擊
  if (key === 5) return ['digL', dig(R[4]), R[4]];
  if (key === 6) return ['digM', dig(six), six];
  const back = clsRole('OH', false), lead = { S, OH: clsRole('OH', true), MB: clsRole('MB', true), OPP: clsRole('OPP') }[key];
  if (key === 'S') return ['set', clsRally('left', clsRole('OH', true), back), S];
  return [{ OH: 'left', MB: 'quick', OPP: 'right' }[key], clsRally({ OH: 'left', MB: 'mid', OPP: 'right' }[key], lead, back), lead];
}
function clsPlay(A, done) { CLS.act = { A, t: 0, done, n: 0, cue: 0 }; for (const [p, q] of A.plan) p.plan = q; if (A.opp) CLS.opp.av.g.visible = true; return A.dur; }
function clsEnd() {
  const act = CLS.act; CLS.act = null; CLS.ball.visible = false; CLS.opp.av.g.visible = false;
  for (const p of [...CLS.rot, CLS.opp]) { if (p.plan) p.at.set(p.av.g.position.x, 0, p.av.g.position.z); p.plan = null; p.av._held = null; }
  return act;
}

function clsPersonStep(p, t, dt) {
  const g = p.av.g, q = p.plan; let y = 0, sp = 0, pose = AVP.idle, face = clsNet(), k = 0.3;
  if (q) {
    const i = q.path.findIndex(([pt]) => pt > t), b = q.path[i < 0 ? q.path.length - 1 : i], a = i < 0 ? b : q.path[Math.max(0, i - 1)], u = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 1;
    p.at.lerpVectors(a[1], b[1], u); sp = b[0] > a[0] ? a[1].distanceTo(b[1]) / (b[0] - a[0]) : 0;
    let n = q.poses[0][1]; for (const [pt, nm] of q.poses) if (t >= pt) n = nm;
    pose = n === 'air' ? avAirPose(t - q.air) : AVP[n] || AVP.idle; k = n === 'spikeHit' ? 0.5 : 0.35;
    for (const [ft, f] of q.face) if (t >= ft) face = f;
    if (q.jump && t > q.jump[0] && t < q.jump[1]) { y = q.jump[2] * Math.sin(Math.PI * (t - q.jump[0]) / (q.jump[1] - q.jump[0])); sp = 0; }
  } else {
    const d = p.at.distanceTo(p.to), want = d < 0.02 ? 0 : Math.min(3.1, d * 2.6 + 0.25); p.v += (want - p.v) * (1 - Math.exp(-dt * 7));
    if (d > 0.02) p.at.lerp(p.to, Math.min(1, (p.v * dt) / d)); sp = d > 0.02 ? p.v : 0;
  }
  g.position.set(p.at.x, y, p.at.z);
  let dr = face - g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); g.rotation.y += dr * (1 - Math.exp(-dt * 9));
  avDrive(p.av, pose, k, sp, y > 0.03);
}
// 主迴圈每格叫一次（14-loop.js drawFrame，換掉走路和第三人稱的鏡頭）
function clsFrame(dt) {
  const now = performance.now(), act = CLS.act;
  if (act) {
    const t = (act.t += dt), A = act.A, s = A.segs.find((q) => t >= q.t0 && t < q.t1), ts = VB.ts || 1;
    for (; act.cue < (A.cue || []).length && t >= A.cue[act.cue][0]; act.cue++) A.cue[act.cue][1]();
    if (CLS.act !== act) return clsFrame(0);   // 提示裡換了場景
    for (; act.n < A.snd.length && t >= A.snd[act.n][0]; act.n++) sfx(A.snd[act.n][1], 0.8, A.snd[act.n][2]);
    const inHand = A.held && t < A.held[1]; if (A.held) A.held[0].av._held = inHand ? CLS.ball : null;
    CLS.ball.visible = !!s; CLS.ball.userData.lk = s && s.k; /* 這一段是哪一種碰球打出來的（吊球的手要停在高處） */ if (s && !inHand) { clsSegAt(s, (t - s.t0) * ts, CLS.ball.position); if (s.v && !s.wob) CLS.ball.rotation.x += dt * (s.spin || 7); }
    if (!inHand) CLS.ball.userData.held = false;
    if (t >= A.dur) { const f = clsEnd().done; f && f(); }
  }
  const t = CLS.act ? CLS.act.t : 0;
  clsTrailStep(CLS.act ? t : Infinity); clsRingStep(now);
  for (const p of CLS.rot) clsPersonStep(p, t, dt);
  if (CLS.opp.av.g.visible) clsPersonStep(CLS.opp, t, dt);
  clsMarkStep(dt, now); clsCam(dt);
}
function clsShot(name, now = false) {
  const [p, l, f] = CLS_SHOT[name], C = CLS.cam, to = { p: clsW(...p.slice(0, 2), p[2]), l: clsW(...l.slice(0, 2), l[2]), f };
  if (now || !C) { CLS.cam = { ...to, a: to, b: to, t: 1, T: 1 }; } else Object.assign(C, { a: { p: C.p.clone(), l: C.l.clone(), f: C.f }, b: to, t: 0, T: clamp(0.7 + C.p.distanceTo(to.p) * 0.06, 0.9, 1.7) });
  CLS.shot = name; return now ? 0 : CLS.cam.T;
}
function clsCam(dt) {
  const C = CLS.cam; C.t = Math.min(1, C.t + dt / C.T); const u = C.t * C.t * C.t * (C.t * (C.t * 6 - 15) + 10);
  C.p = C.a.p.clone().lerp(C.b.p, u); C.l = C.a.l.clone().lerp(C.b.l, u); C.f = C.a.f + (C.b.f - C.a.f) * u;
  camera.position.copy(C.p); camera.lookAt(C.l);
  const w = renderer.domElement.clientWidth || innerWidth, h = renderer.domElement.clientHeight || innerHeight, ox = Math.round(-w * CLS.off), key = [w, h, ox].join();   // 左邊放字：畫面主角往右移
  const narrow = clamp(1.6 / (w / h), 1, 1.5); camera.fov = clamp(C.f * narrow, 30, 78);
  if (CLS.vo !== key) { CLS.vo = key; camera.setViewOffset(w, h, ox, 0, w, h); }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
}

globalThis.VBClassStage = {
  get on() { return CLS.on; },
  open(off = 0.15) {
    if (CLS.on) return true;
    if (!walk.on || VM.on || NET.on || window.__rkOn || RP.on) return false;
    const cur = vbCourt(); CLS.c = cur?.c || state.items.find((c) => CAT[c.type].court === 'vb' && c.mode !== 'lines' && !c.use); if (!CLS.c) return false;
    CLS.sg = cur ? Math.sign(cur.lx) || 1 : 1; CLS.off = off; CLS.vo = ''; CLS.mode = 'base';
    if (VB.npc) vbNpcToggle(); if (walk.hold) { walk.hold.removeFromParent(); walk.hold = null; }
    const me = myChar(); let n = 0;
    CLS.P = V6_ROLES.map((r, k) => clsPerson(r, k === 3 ? me : practiceLook(n++, me), 0, k === 3));   // 玩家自己的角色從 4 號位開始
    CLS.rot = CLS.P.slice(); CLS.opp = clsPerson('OH', practiceLook(n, me), 1, false); CLS.opp.av.g.visible = false;
    CLS.ball = newBallMesh(); CLS.ball.visible = false; scene.add(CLS.ball);
    clsMarks(); clsMarks2(); clsHome(true); CLS.hid = [hands, ballsGroup].map((o) => [o, o.visible]); for (const [o] of CLS.hid) o.visible = false;
    CLS.fov = camera.fov; CLS.on = true; walk.paused = true; walk.keys.clear(); unlockMouse(); clsShot('top', true); return true;
  },
  close() {
    if (!CLS.on) return; clsEnd(); CLS.on = false;
    for (const p of [...CLS.P, CLS.opp]) { p.el.remove(); REAL_AVS.delete(p.av); LIVE_AVS.delete(p.av); fxDrop(p.av.g); }
    clsTrail(null); CLS.ball.removeFromParent(); LIVE_BALLS.delete(CLS.ball);
    CLS.marks.g.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }); CLS.marks.g.removeFromParent();
    for (const [o, v] of CLS.hid) o.visible = v;
    camera.clearViewOffset(); camera.fov = CLS.fov; camera.updateProjectionMatrix(); Object.assign(CLS, { P: [], rot: [], cam: null, marks: null }); walk.paused = walkPauseWant();
  },
  off(v) { CLS.off = v; },   // 其他課用的在 13-z-classroom2.js
  shot: (name, now) => clsShot(name, now),
  marks({ hi = [], nums = true, arrows = false, bad = -1 } = {}) { const M = CLS.marks; M.hi = new Set(hi); M.showN = nums; M.showA = arrows; M.bad = bad; },
  tags(kind, names) { CLS.tags = kind; for (const p of CLS.P) { p.el.textContent = kind === 'role' ? names[p.role] : names.me; p.el.className = 'cls-tag' + (p.me ? ' me' : ''); p.el.hidden = !(kind === 'role' || (kind === 'me' && p.me)); } },
  spots(mode, now) { CLS.mode = mode; clsHome(now); },
  reset(n = 0) { clsEnd(); CLS.rot = CLS.P.slice(n).concat(CLS.P.slice(0, n)); clsHome(true); },   // 從轉了 n 次的站位開始
  // 順時針轉一格：跟比賽的 vm6Rotate 同一個算法（2 號位的人到 1 號位）
  turn() { clsEnd(); CLS.rot = CLS.rot.slice(1).concat(CLS.rot[0]); clsHome(false); return 2.1; },
  myPos: () => CLS.rot.findIndex((p) => p.me) + 1,
  show(key, done) { clsEnd(); const [shot, A, lead] = clsScene(key), T = clsShot(shot); clsTags(lead); clsPlay(A, done); return Math.max(T, A.dur); },
  serve(done) { clsEnd(); return clsPlay(clsServe(CLS.rot[0]), done); },
  stop() { clsEnd(); clsTags(); clsHome(false); },
  get busy() { return !!CLS.act; },
  get hit() { const a = CLS.act; return !!a && !!a.A.t3 && a.t >= a.A.t3 - 0.03; },   // 檢查用：攻擊的人正好打到球
  pick(x, y) {   // 點到地上哪一格（1～6，沒點到 0）
    const r = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), R = new THREE.Raycaster(); R.setFromCamera(v, camera);
    const p = R.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return 0;
    const [lx, lz] = toLocalOf(CLS.c, p.x, p.z), d = lx * CLS.sg, L = lz * CLS.sg; if (d < 0 || d > 9.6 || Math.abs(L) > 4.9) return 0;
    const col = L < -1.5 ? 0 : L > 1.5 ? 2 : 1; return d < 3 ? [2, 3, 4][col] : [1, 6, 5][col];
  },
};
