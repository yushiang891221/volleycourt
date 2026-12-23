// ---------------------------------------------------------------- 排球小教室第二到五課的場景（12-23 使用者「可以，照這樣做後面四課」）
//   位置、防守範圍、球路、規則。角色、球、鏡頭的底子在 13-z-classroom.js；字和按鈕在 js/classroom.js。
//   站位、接發球誰去接、誰攔網都問電腦球員那一套（clsForm、clsWho、clsWalls → engine/ai.js），防守範圍照使用者 12-23 教的（clsZone），舉球點用 vbSpot，落點用 judgeLanding，不另外寫規則。
const CLS_TINT = ['#1D3FB0', '#E5484D', '#30A46C', '#D8583A', '#1E9489', '#FFB81C'];   // 誰守哪一塊的顏色：照角色在隊裡的編號
function clsMarks2() {   // 守備範圍的著色、人腳下的圈、落點
  const M = CLS.marks, c = document.createElement('canvas'); c.width = c.height = 72; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...FLOOR_PO, ...o });
  M.map = clsFlat(new THREE.PlaneGeometry(9, 9), mat({ map: t, opacity: 0 }), 4.5, 0, 0.026); M.mapC = c; M.mapOn = false;
  M.ring = CLS.P.map(() => { const m = clsFlat(new THREE.RingGeometry(0.42, 0.56, 36), mat({ color: '#E5484D', opacity: 0.95 }), 0, 0, 0.044); m.visible = false; return m; });
  M.spot = clsFlat(new THREE.RingGeometry(0.16, 0.34, 36), mat({ color: '#FFB81C', opacity: 1 }), 0, 0, 0.05); M.spot.visible = false; CLS.trails = [];
}
function clsRingStep(now) {
  const M = CLS.marks; CLS.P.forEach((p, i) => { const m = M.ring[i]; if (m.visible) m.position.set(p.at.x, m.position.y, p.at.z); });
  if (M.spot.visible) M.spot.scale.setScalar(1 + 0.12 * Math.sin(now / 160)); M.map.material.opacity += ((M.mapOn ? 0.42 : 0) - M.map.material.opacity) * 0.12; M.map.visible = M.map.material.opacity > 0.01;
}
// 球路：畫一條跟著球長出來的線。keep＝留著前一條（兩種球比一比）
function clsTrail(A, idx = [], color = '#FFB81C', keep = false) {
  if (!keep) { for (const q of CLS.trails || []) { q.m.removeFromParent(); q.m.geometry.dispose(); q.m.material.dispose(); } CLS.trails = []; }
  if (!A) return;
  for (const i of idx) {
    const s = A.segs[i], n = 48, T = (s.t1 - s.t0) * (VB.ts || 1), pts = []; for (let k = 0; k <= n; k++) pts.push(clsSegAt(s, (T * k) / n, new THREE.Vector3()));
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, 0.035, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    m.geometry.setDrawRange(0, 0); scene.add(m); CLS.trails.push({ m, s, n, A });
  }
}
function clsTrailStep(t) { for (const q of CLS.trails || []) { const mine = CLS.act && CLS.act.A === q.A; q.m.geometry.setDrawRange(0, mine ? Math.floor(clamp((t - q.s.t0) / (q.s.t1 - q.s.t0), 0, 1) * q.n) * 36 : Infinity); } }

// 同一個人做第二個動作：接在前一個後面
function clsJoin(A, p, b) {
  const a = A.plan.get(p); if (!a) { A.plan.set(p, b); return; }
  const cut = (x, y) => { y = y.slice(1); return x.filter((q) => q[0] < y[0][0]).concat(y); };
  A.plan.set(p, { path: cut(a.path, b.path), face: b.face.length > 1 ? cut(a.face, b.face) : a.face, poses: cut(a.poses, b.poses), jump: b.jump || a.jump, air: b.air ?? a.air });
}
// 一串碰球：from 球從哪來、list＝[{ p 誰, at [離網, 往左, 高], T 球飛多久, how }]、end 最後飛到哪
//   how：bump 接、set 舉、back 背舉、hit 扣、tip 吊、block 攔。T 是比賽的秒數，實際照 VB.ts 放慢
function clsChain(from, list, end, T, o = {}) {
  const A = { segs: [], snd: [], plan: new Map(), hits: [], cue: [] }, W = list.map((q) => clsW(...q.at)), SN = { bump: 'bump', set: 'set', back: 'set', hit: 'spike', tip: 'tip', block: 'block' }, E = clsW(...end);
  let t = o.t0 ?? 0.35, a = clsW(...from), s = o.snd || null;
  list.forEach((q, i) => { t = clsArc(A, t, a, W[i], q.T, s); A.hits.push(t); a = W[i]; s = SN[q.how]; });
  const te = clsArc(A, t, a, E, T, s);
  list.forEach((q, i) => {
    const X = { plan: new Map() }, C = W[i], to = W[i + 1] || E, tc = A.hits[i], net = clsFace(q.p), g = Math.sign(q.at[0]) || 1;
    if (q.how === 'bump') clsPlanBump(X, q.p, tc, C, to);
    else if (q.how === 'set' || q.how === 'back') clsPlanSet(X, q.p, Math.max(0.05, (A.hits[i - 1] ?? 0.2) - 0.1), tc, C, to, q.how === 'back');
    else if (q.how === 'block') X.plan.set(q.p, { path: [[0, q.p.at.clone()], [Math.max(0.1, tc - 1.1), clsW(g * 0.62, q.at[1])], [tc + 0.7, clsW(g * 0.62, q.at[1])]], face: [[0, net]], jump: [tc - 0.36, tc + 0.36, 0.72], poses: [[0, 'blockReady'], [tc - 0.34, 'block'], [tc + 0.45, 'blockReady']] });
    else clsPlanHit(X, q.p, tc, C, clsW(...(q.from || [q.at[0] + g * 2.7, q.at[1] * 1.12])), q.high);
    clsJoin(A, q.p, X.plan.get(q.p)); if (q.p === CLS.opp) A.opp = true; if (q.how === 'hit' || q.how === 'tip') A.t3 = tc;
  });
  A.end = te; A.dur = te + (o.tail ?? 0.6); return A;
}
const clsOpp = (d, L) => { CLS.opp.at.copy(clsW(d, L)); CLS.opp.av.g.position.copy(CLS.opp.at); CLS.opp.av.g.rotation.y = clsNet() + Math.PI; return CLS.opp; };
// 其他人一起攔：跟主攔的人同時跳
function clsAlso(A, p, L, tc) { clsJoin(A, p, { path: [[0, p.at.clone()], [Math.max(0.1, tc - 1.1), clsW(0.62, L)], [tc + 0.7, clsW(0.62, L)]], face: [[0, clsNet()]], jump: [tc - 0.36, tc + 0.36, 0.72], poses: [[0, 'blockReady'], [tc - 0.34, 'block'], [tc + 0.45, 'blockReady']] }); }
const clsGo = (A, p, spot) => clsJoin(A, p, { path: [[0, p.at.clone()], [0.9, clsW(...spot)]], face: [[0, clsNet()]], poses: [[0, 'ready'], [0.9, 'ready']] });

// ---- 站位、誰去接、補位：另外開一份同樣的電腦球員程式（engine/ai.js），餵它教室裡的站位，問它會怎麼做；不碰比賽的 VM
let CLS_AI = null;
function clsAsk(spots, o = {}) {   // spots＝六個號位的人站哪；o.serve 對方發的球、o.busy 正在攔網的人
  if (!CLS_AI) {
    const G = Object.create(AI_GAME), put = (k, v) => Object.defineProperty(G, k, { value: v, writable: true });
    put('vmSide', (t) => (t === 0 ? 1 : -1)); put('vm6P', (t, d, L) => { const s = t === 0 ? 1 : -1; return { x: s * d, z: s * L }; }); put('vmSmallCount', () => 0); put('vmPro', () => false); put('vmProLv', () => false); put('vmLv', () => VM_LEVELS[4] || VM_LEVELS[2]);
    put('vm6Idx', (id) => G.VM.rot[0].indexOf(id)); put('vm6Front', (id) => { const k = G.vm6Idx(id); return k >= 1 && k <= 3; }); put('vmTeamOf', (id) => (id === 'op' ? 1 : 0)); put('vmMe', () => ''); put('vmClaim', () => false);
    put('vmPos', (id) => { const a = G.VM.ai.get(id); return a ? { x: a.x, z: a.z } : null; }); put('vmBallL', () => G.B); put('vmPredL', (B) => (B.at ? { t: 0.5, ...B.at } : null)); put('B', null); put('VM', null);
    CLS_AI = { G, E: createAi(G) };
  }
  const { G, E } = CLS_AI, ids = CLS.rot.map((p, k) => 'c' + k), ai = new Map();
  ids.forEach((id, k) => { const [d, L] = spots[k]; ai.set(id, { id, team: 0, x: d, z: L, tx: d, tz: L, y: 0, vy: 0, blk: (o.busy || []).includes(k) ? { until: 99, jumped: true } : null }); });
  if (o.hitL != null) ai.set('op', { id: 'op', team: 1, x: -1.1, z: o.hitL, y: 0.4, vy: 0 });
  G.VM = { on: true, six: true, host: true, sg: 1, t: 1, phase: 'rally', srvTeam: o.serve ? 1 : 0, srvSeq: 1, srvBk: 1, tactics: 'roles', rot: [ids, []], team: [ids, o.hitL != null ? ['op'] : []], role: Object.fromEntries(CLS.rot.map((p, k) => [ids[k], p.role])), ai, ball: {}, touch: { team: 1, n: 2, last: null, serve: !!o.serve }, poss: [null, { attacker: 'op', stage: 2 }] };
  G.B = o.at ? { x: -2, y: 3, z: 0, vx: 8, vy: 0, vz: 0, at: { x: o.at[0], z: o.at[1] } } : { x: -1.1, y: 3.1, z: o.hitL || 0, vx: 0, vy: 0, vz: 0 };
  return { G, E, ids, ai };
}
const clsForm = (kind) => {   // 六個號位的人站哪：recv 接發球、defense 防守、attack 進攻
  const { G, E, ids } = clsAsk(V6_BASE, { serve: kind === 'recv' }); if (kind === 'attack') G.VM.poss[0] = { setter: ids[CLS.rot.findIndex((p) => p.role === 'S')] };
  return ids.map((id) => { const q = E.vm6Spot(0, id, kind === 'recv' ? 'serve' : kind); return [q.x, q.z]; });
};
const clsWalls = (L) => {   // 對方從 L 打：誰去攔、攔在哪 [[第幾個, 左右]]
  const { E, ids, ai } = clsAsk(clsForm('defense'), { hitL: L }), th = { x: -1.1, z: L, id: 'op' };
  return ids.map((id, k) => (k >= 1 && k <= 3 && E.vm6BlockPick(ai.get(id), th) ? [k, L + E.vmBlockLane(ai.get(id), th)] : null)).filter(Boolean);
};
// 防守範圍（使用者 12-23：「後中的人要守ONE TOUCH後場的所有球　兩邊後排要守中間吊球及各自後排的位置　會把這個場地覆蓋完」）
//   電腦球員現在的補位（vmDefPlan）會把後中往前帶、後場空著，跟這個不一樣，所以這裡不問它
const clsBack = () => { const D = clsForm('defense'); return [0, 4, 5].sort((p, q) => D[p][1] - D[q][1]); };   // 後排由右到左是第幾個：右後、後中、左後
const clsZone = (d, L, [r, m, l] = clsBack()) => (d > 6 + 0.35 * Math.abs(L) ? m : L > 0 ? l : r);
function clsDefend(L) {   // 攔網的人上去；後中留在後場，兩邊後排往前顧中間吊球（扣球那一側站得比較前面）
  const walls = clsWalls(L), out = clsForm('defense'), [r, m, l] = clsBack(), s = Math.sign(L);
  for (const [k, wl] of walls) out[k] = [0.62, wl];
  out[m] = [8.0, -0.3 * s]; out[l] = [s > 0 ? 4.4 : s < 0 ? 5.4 : 4.8, 3.1]; out[r] = [s < 0 ? 4.4 : s > 0 ? 5.4 : 4.8, -3.1];
  return { walls, out };
}
const clsWho = (spots, d, L) => { const { G, E, ids } = clsAsk(spots, { at: [d, L], serve: true }); return ids.indexOf(E.vm6Possession(0, G.B).passer); };   // 接發球：這個落點誰去接（0～5）
function clsPaint(only = null) {   // 三個後排各守哪一塊，把自己半場塗滿
  const M = CLS.marks, x = M.mapC.getContext('2d'), n = 72, s = 9 / n, own = clsBack(), tint = (k) => CLS_TINT[CLS.P.indexOf(CLS.rot[k])]; x.clearRect(0, 0, n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = clsZone((j + 0.5) * s, 4.5 - (i + 0.5) * s, own); if (only != null && k !== only) continue; x.fillStyle = tint(k); x.fillRect(i, j, 1, 1); }
  M.map.material.map.needsUpdate = true; M.mapOn = true;
}
const clsNow = () => CLS.rot.map((p) => p.home);

// ---- 每一課的動作
const CLS_ACT = {
  // 位置：對方發球 → 接 → 舉 → 打，走完一整球
  recvBall() {
    const sp = clsNow(), k = clsWho(sp, 6.6, 0.6), D = CLS.rot[k], S = clsRole('S'), H = clsRole('OH', true), Q = clsSet('high', [0.95, -1.0]);
    const A = clsChain([-8.6, 1.6, 2.5], [{ p: D, at: [6.4, 0.6, 0.78], T: 1.25, how: 'bump' }, { p: S, at: [0.95, -1.0, 2.6], T: 1.35, how: 'set' }, { p: H === D ? clsRole('OPP') : H, ...Q, how: 'hit' }], [-6.2, -2.2, BALL_R], 0.5, { snd: 'serve' });
    return ['wide', A];
  },
  // 防守：對面從 hitL 打到 [d, L]，該接的人去接
  dig(d, L, hitL = 0, walls = []) {
    const k = clsZone(d, L), p = CLS.rot[k], o = clsOpp(-3.8, hitL * 1.1), near = d < 4.6;
    const A = clsChain([-1.2, hitL > 0 ? hitL - 2.6 : hitL + 2.6, 2.5], [{ p: o, at: [-1.1, hitL, 3.05], T: 1.15, how: near ? 'tip' : 'hit' }, { p, at: [Math.max(0.9, d - 0.25), L, 0.72], T: near ? 0.95 : 0.55, how: 'bump' }], [1.0, -1.0, 2.6], 1.35, { snd: 'set', tail: 0.2 });
    for (const [i, wl] of walls) clsAlso(A, CLS.rot[i], wl, A.hits[0] + 0.05);
    const at = clsW(d, L); A.cue.push([A.hits[0] - 0.9, () => { CLS.marks.spot.visible = true; CLS.marks.spot.position.set(at.x, 0.05, at.z); }], [A.hits[1], () => { CLS.marks.spot.visible = false; }]);
    A.who = k; return [null, A];
  },
  // 防守：扣球打到攔網的手（ONE TOUCH）、往後場飛，後中去接
  touch(hitL, walls) {
    const m = clsBack()[1], p = CLS.rot[m], o = clsOpp(-3.8, hitL * 1.1), W = walls.slice().sort((a, b) => Math.abs(a[1] - hitL) - Math.abs(b[1] - hitL))[0], end = hitL ? -Math.sign(hitL) * 1.3 : 1.2;
    const A = clsChain([-1.2, hitL > 0 ? hitL - 2.6 : hitL + 2.6, 2.5], [{ p: o, at: [-1.1, hitL, 3.05], T: 1.15, how: 'hit' }, { p: CLS.rot[W[0]], at: [0.1, W[1], 2.95], T: 0.09, how: 'block' }, { p, at: [8.2, end, 0.72], T: 1.2, how: 'bump' }], [1.0, -1.0, 2.6], 1.5, { snd: 'set', tail: 0.2 });
    for (const [i, wl] of walls) if (i !== W[0]) clsAlso(A, CLS.rot[i], wl, A.hits[1]);
    const at = clsW(8.45, end); A.cue.push([A.hits[1], () => { CLS.marks.spot.visible = true; CLS.marks.spot.position.set(at.x, 0.05, at.z); }], [A.hits[2], () => { CLS.marks.spot.visible = false; }]); clsTrail(A, [2]);
    A.who = m; return [null, A];
  },
  // 球路：舉球
  set(v) {
    const back = v === 'back', hit = { high: ['OH', true], flat: ['OH', true], quick: ['MB', true], back: ['OPP', null], pipe: ['OH', false] }[v], H = clsRole(...hit), D = v === 'pipe' ? clsRole('MB', false) : clsRole('OH', false), S = clsRole('S');
    const A = clsChain([-5.5, 1, 2.4], [{ p: D, at: [D.home[0] - 0.4, D.home[1], 0.78], T: 0.9, how: 'bump' }, { p: S, at: [0.95, -1.0, 2.6], T: 1.25, how: back ? 'back' : 'set' }, { p: H, ...clsSet(v, [0.95, -1.0]), how: 'hit' }], [-6.4, v === 'high' || v === 'flat' ? -2 : 1.8, BALL_R], 0.5);
    clsTrail(A, [2]); A.fly = A.hits[2] - A.hits[1]; return ['wide', A];
  },
  // 拉桿：同一個舉球，高低不同（v 0～1＝低到高）
  height(v) {
    const S = clsRole('S'), H = clsRole('OH', true), T = 0.62 + v * 1.0, A = clsChain([2.6, -0.6, 2.2], [{ p: S, at: [0.95, -1.0, 2.6], T: 0.9, how: 'set' }, { p: H, at: [1, 3.3, 2.95], T, how: 'hit', from: [3.7, 3.7] }], [-6.4, -2, BALL_R], 0.5);
    clsTrail(A, [1]); A.fly = A.hits[1] - A.hits[0]; return ['wide', A];
  },
  // 球路：扣球。對面一個人攔住中間
  hit(v) {
    const S = clsRole('S'), H = clsRole('OH', true), o = clsOpp(-0.9, 2.6), E = { line: [-7.6, 3.9, BALL_R], cross: [-6.4, -3.3, BALL_R], tip: [-2.6, 1.6, BALL_R] }[v];
    const A = clsChain([2.6, -0.6, 2.2], [{ p: S, at: [0.95, -1.0, 2.6], T: 0.9, how: 'set' }, { p: H, ...clsSet('high', [0.95, -1.0]), how: v === 'tip' ? 'tip' : 'hit' }], E, v === 'tip' ? 1.05 : 0.5);
    clsJoin(A, o, { path: [[0, o.at.clone()], [0.5, clsW(-0.62, 2.75)], [A.end, clsW(-0.62, 2.75)]], face: [[0, clsNet() + Math.PI]], jump: [A.t3 - 0.26, A.t3 + 0.46, 0.72], poses: [[0, 'blockReady'], [A.t3 - 0.24, 'block'], [A.t3 + 0.5, 'blockReady']] });
    A.opp = true; clsTrail(A, [2]); return ['path', A];
  },
  // 球路：發球。飄球不轉會晃；跳發轉得快、掉得快
  serve(v) {
    const A = clsServe(CLS.rot[0]), s = A.segs[A.segs.length - 1], ts = VB.ts || 1;
    if (v === 'float') { s.wob = 0.42; clsTrail(A, [A.segs.length - 1]); return ['behind', A]; }
    const p = CLS.rot[0], far = p.at.distanceTo(clsW(11.6, -2.2)), t = 0.3 + far / 2.8 + 0.5, h0 = clsW(11.1, -2.2, 1.6), C = clsW(9.1, -2.2, 3.0), B = { segs: [], snd: [], plan: new Map(), cue: [] }, X = { plan: new Map() };
    clsHold(B, 0, t, h0); B.held = [p, t]; const tc = clsArc(B, t, h0, C, 1.25), te = clsArc(B, tc, C, clsW(-7.2, 1.4, BALL_R), 0.86, 'spike'); B.segs[2].spin = 26;
    clsPlanHit(X, p, tc, C, clsW(11.6, -2.2)); const q = X.plan.get(p); q.path = [[0, p.at.clone()], [0.3 + far / 2.8, clsW(11.6, -2.2)], [tc - 1.1, clsW(11.6, -2.2)]].concat(q.path.slice(3)); q.poses = [[0, 'hold'], [t - 0.1, 'jsToss'], [t + 0.25, 'jsWatch']].concat(q.poses.slice(1)); q.face = [[0, clsYaw(p.at, clsW(11.6, -2.2))], [0.1 + far / 2.8, clsNet()]];
    B.plan.set(p, q); B.t3 = tc; B.dur = te + 0.6; clsTrail(B, [2]); return ['behind', B];
  },
  // 規則：最多三下
  three(n) {
    const D = CLS.rot[5], S = clsRole('S'), H = clsRole('OH', true), F = CLS.rot[4];
    if (n === 3) return ['wide', clsChain([-5.5, 1, 2.4], [{ p: D, at: [7.0, 0, 0.78], T: 1.0, how: 'bump' }, { p: S, at: [0.95, -1.0, 2.6], T: 1.3, how: 'set' }, { p: H, ...clsSet('high', [0.95, -1.0]), how: 'hit' }], [-6.4, -2, BALL_R], 0.5)];
    return ['wide', clsChain([-5.5, 1, 2.4], [{ p: D, at: [7.0, 0, 0.78], T: 1.0, how: 'bump' }, { p: S, at: [2.4, -1.2, 2.3], T: 1.2, how: 'set' }, { p: H, at: [3.2, 2.4, 0.8], T: 1.1, how: 'bump' }, { p: F, at: [5.6, 2.4, 0.8], T: 1.1, how: 'bump' }], [2.6, 0.4, BALL_R], 1.2)];
  },
  // 規則：不能連碰；攔網碰到不算
  twice() { const D = CLS.rot[5]; return ['digM', clsChain([-5.5, 1, 2.4], [{ p: D, at: [7.0, 0, 0.78], T: 1.0, how: 'bump' }, { p: D, at: [6.2, 0.5, 0.8], T: 1.15, how: 'bump' }], [3.4, 0, BALL_R], 1.15)]; },
  blockTwice() {
    const B = CLS.rot[2], o = clsOpp(-3.8, 0);
    return ['net', clsChain([-1.1, -2.6, 2.4], [{ p: o, at: [-0.95, 0, 3.1], T: 1.15, how: 'hit' }, { p: B, at: [0.1, 0, 2.95], T: 0.09, how: 'block' }, { p: B, at: [1.7, 0.2, 0.75], T: 1.0, how: 'bump' }], [1.2, -1.2, 2.5], 1.2)];
  },
  // 規則：球落在對面 [d, L]，界內還是出界
  land(d, L) {
    const S = clsRole('S'), H = clsRole('OH', true), A = clsChain([2.6, -0.6, 2.2], [{ p: S, at: [0.95, -1.0, 2.6], T: 0.8, how: 'set' }, { p: H, ...clsSet('high', [0.95, -1.0]), how: d > -4.5 ? 'tip' : 'hit' }], [d, L, BALL_R], d > -4.5 ? 0.95 : 0.55, { tail: 1.6 });
    const at = clsW(d, L); clsHold(A, A.end, A.dur, clsW(d, L, BALL_R)); A.cue.push([A.end, () => { CLS.marks.spot.visible = true; CLS.marks.spot.position.set(at.x, 0.05, at.z); }]); clsTrail(A, [2]);
    A.inside = judgeLanding(d, L, 1, 0, BALL_R).inside; return ['far', A];
  },
  // 規則：後排（6 號位）的人攔網、線前起跳、線後起跳
  backBlock() {
    const B = CLS.rot[5], o = clsOpp(-3.8, 0), A = clsChain([-1.1, -2.6, 2.4], [{ p: o, at: [-0.95, 0, 3.1], T: 1.35, how: 'hit' }, { p: B, at: [0.1, 0, 2.95], T: 0.09, how: 'block' }], [-2.4, 0.5, BALL_R], 0.55);
    clsGo(A, CLS.rot[2], [2.6, 1.7]); return ['net', A];
  },
  backHit(ok) {
    const B = CLS.rot[5], S = clsRole('S'), d = ok ? 2.75 : 1.4, A = clsChain([2.6, -1.6, 2.2], [{ p: S, at: [0.95, -1.4, 2.6], T: 0.9, how: 'set' }, { p: B, at: [d, 0, 3.05], T: 1.2, how: 'hit', from: [ok ? 6.4 : 5.0, 0.2] }], [-6.2, 1.4, BALL_R], 0.55);
    clsGo(A, CLS.rot[2], [2.4, 1.9]); return ['line', A];
  },
};
// 舉球點和飛多久：直接用比賽的 vbSpot（跟自己舉球同一組數字）
function clsSet(v, [d, L]) { const q = { high: [1, null], flat: [1, 'flat'], quick: [2, null], back: [3, null], pipe: [4, 'line3'] }[v], s = vbSpot({ lx: CLS.sg }, q[0], d * CLS.sg, L * CLS.sg, q[1]), at = [s.lx * CLS.sg, s.lz * CLS.sg, s.y]; return { at, T: s.T, from: v === 'pipe' ? [6.8, 0.3] : [v === 'quick' ? 3.2 : 3.8, at[1] ? at[1] * 1.12 : 0.7] }; }

Object.assign(globalThis.VBClassStage, {
  form(kind, now) { CLS.mode = clsForm(kind); clsHome(now); },
  place(list, now) { CLS.mode = list; clsHome(now); },   // 指定六個號位的人站哪
  // 播一段：name＝CLS_ACT 的名字；cue＝第幾下碰到球時叫；回傳這段的資料（who 誰接、fly 飛幾秒、inside 界內）
  play(name, args = [], { done, touch, cam, lead } = {}) {
    clsEnd(); CLS.marks.spot.visible = false; clsTrail(null); const [shot, A] = CLS_ACT[name](...args); if (cam !== null && (cam || shot)) clsShot(cam || shot); if (lead) clsTags(lead);
    if (touch) A.hits.forEach((t, i) => A.cue.push([t, () => touch(i + 1)])); if (A.cue) A.cue.sort((a, b) => a[0] - b[0]); clsPlay(A, done); return { who: A.who, fly: A.fly, inside: A.inside, dur: A.dur };
  },
  wipe() { clsEnd(); clsTrail(null); clsTags(); const M = CLS.marks; M.spot.visible = false; M.mapOn = false; M.ring.forEach((m) => { m.visible = false; }); },
  rings(ks, color = '#E5484D') { CLS.P.forEach((p, i) => { const m = CLS.marks.ring[i]; m.visible = ks.includes(CLS.rot.indexOf(p) + 1); m.material.color.set(color); }); },
  paint(only) { clsPaint(only == null ? null : only - 1); },
  unpaint() { CLS.marks.mapOn = false; },
  // 對面從左、中、右打：前排去攔、後排補位、重畫範圍
  threat(side) {
    clsEnd(); const L = side * 3, { walls, out: sp } = clsDefend(L);
    CLS.mode = sp; clsHome(false); clsPaint(); CLS.threat = { L, walls }; return CLS.threat;
  },
  touchBall: () => [CLS.threat.L, CLS.threat.walls],
  tipBall: () => { const { L, walls } = CLS.threat; return [3.4, L ? Math.sign(L) * 0.7 : -0.9, L, walls]; },   // 吊到中間，扣球那一側的後排往前接
  who: (d, L) => clsZone(d, L) + 1,
  role: (n) => CLS.rot[n - 1].role,
  at(d, L) { const M = CLS.marks; M.spot.visible = d != null; if (d != null) { const p = clsW(d, L); M.spot.position.set(p.x, 0.05, p.z); } },
  blow() { sfx('whistle', 0.8); },
  // 點到地上哪裡：[離網, 往左]，對面是負的；點到場外太遠＝null
  spotAt(x, y) {
    const r = renderer.domElement.getBoundingClientRect(), R = new THREE.Raycaster(); R.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const p = R.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return null;
    const [lx, lz] = toLocalOf(CLS.c, p.x, p.z), d = lx * CLS.sg, L = lz * CLS.sg; return Math.abs(d) < 11 && Math.abs(L) < 6.2 ? [d, L] : null;
  },
});
