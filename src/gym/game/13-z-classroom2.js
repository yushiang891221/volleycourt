// ---------------------------------------------------------------- 排球小教室第二到五課的場景（12-23 使用者「可以，照這樣做後面四課」）
//   位置、防守範圍、球路、規則。角色、球、鏡頭的底子在 13-z-classroom.js；字和按鈕在 js/classroom.js。
//   站位、接發球誰去接、誰攔網都問電腦球員那一套（clsForm、clsWho、clsWalls → engine/ai.js），防守範圍照使用者 12-23 教的（clsZone），舉球點用 vbSpot，落點用 judgeLanding，不另外寫規則。
const CLS_TINT = ['#1D3FB0', '#E5484D', '#30A46C', '#D8583A', '#1E9489', '#FFB81C'];   // 誰守哪一塊的顏色：照角色在隊裡的編號
function clsMarks2() {   // 守備範圍的著色、人腳下的圈、落點
  const M = CLS.marks, c = document.createElement('canvas'); c.width = c.height = 576; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const mat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...FLOOR_PO, ...o });
  M.map = clsFlat(new THREE.PlaneGeometry(9, 9), mat({ map: t, opacity: 0 }), 4.5, 0, 0.026); M.mapC = c; M.mapOn = false;
  M.ring = CLS.P.map(() => { const m = clsFlat(new THREE.RingGeometry(0.42, 0.56, 36), mat({ color: '#E5484D', opacity: 0.95 }), 0, 0, 0.044); m.visible = false; return m; });
  M.spot = clsFlat(new THREE.RingGeometry(0.16, 0.34, 36), mat({ color: '#FFB81C', opacity: 1 }), 0, 0, 0.05); M.spot.visible = false; CLS.trails = [];
}
function clsRingStep(now) {
  const M = CLS.marks; CLS.P.forEach((p, i) => { const m = M.ring[i]; if (m.visible) m.position.set(p.at.x, m.position.y, p.at.z); });
  const flat = []; for (const p of CLS.P) {   // 手機畫面小：站在一起的人（攔網）名牌會疊住，隔一個往上抬
    const up = innerWidth < 900 && !p.el.hidden && flat.some((o) => Math.abs(o.at.x - p.at.x) < 0.9 && Math.abs(o.at.z - p.at.z) < 1.2), y = p.el.lab.position; if (!up && !p.el.hidden) flat.push(p); y.y += ((up ? 2.62 : 2.12) - y.y) * 0.15;
  }
  if (M.spot.visible) M.spot.scale.setScalar(1 + 0.12 * Math.sin(now / 160)); M.map.material.opacity += ((M.mapOn ? 0.62 : 0) - M.map.material.opacity) * 0.12; M.map.visible = M.map.material.opacity > 0.01;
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
// 防守範圍：攔直線、守斜線（使用者 12-23 給的參考圖「你參考這個」，對方 4 號位打；2 號位打＝左右相反）
//   雙人攔網封住直線到 6 號位；前排大砲守小斜線和 3、4 號位小球；後排攔中守 4、5 號位斜線和中間；後排大砲守大斜線和後方 touch；後排舉球（舉對）守 1、2 號位小球和右側 touch
//   電腦球員現在的補位（vmDefPlan）不一樣，所以這裡不問它；攔網派誰、攔在哪還是問它（clsWalls）
//   a＝往攻擊那一側是正的；own：b 攔網、f 沒攔網的前排、c 斜線那邊的後排、m 後中、n 直線那邊的後排
function clsDefend(s, n = 1) {   // n＝中間打時幾個人攔（1 或 3）；s＝1 對方從我們左邊打（對方 2 號位）、0 中間（對方 3 號位）、-1 從右邊打（對方 4 號位）
  const L = s * 3.35, D = clsForm('defense'), out = D.map((q) => q.slice()), [r, m, l] = [0, 4, 5].sort((p, q) => D[p][1] - D[q][1]), F = [1, 2, 3].sort((p, q) => D[p][1] - D[q][1]);
  const walls = s ? clsWalls(L) : n === 3 ? F.map((k, i) => [k, (i - 1) * 0.85]) : [[F[1], 0]], f = F.find((k) => !walls.some((w) => w[0] === k)), nr = s > 0 ? l : r, c = s > 0 ? r : l;
  for (const [k, wl] of walls) out[k] = [0.62, wl];
  if (!s) {   // 中間打：使用者 12-24「對面中間打只做三摳跟單摳的版本」。單摳＝中間手一個人攔，兩邊前排退下來守自己那邊的小球；三摳＝前排都去攔，小球也由兩邊後排守
    const free = n === 3 ? [] : [F[2], F[0]], d = n === 3 ? 4.4 : 5.2; free.forEach((k, i) => { out[k] = [2.7, i ? -3.3 : 3.3]; }); out[l] = [d, 3.3]; out[r] = [d, -3.3]; out[m] = [8.0, 0];
    return { L, s, n, walls, out, own: { b: walls.map((w) => w[0]), f: free, c: [l], m: [m], n: [r] } };
  }
  out[f] = [3.0, -3.7 * s]; out[c] = [5.1, -3.3 * s]; out[m] = [7.6, -1.55 * s]; out[nr] = [4.3, 3.35 * s];
  return { L, s, walls, out, own: { b: walls.map((w) => w[0]), f: [f], c: [c], m: [m], n: [nr] } };
}
const clsCone = (d) => 2.3 - 0.45 * d;   // 攔網封住的範圍：從這條線到直線那邊的邊線（a 比它大）
// 球落在 [離網 d, 往左 q] 是誰的。攔網那條線是界線（使用者 12-23：「斜線都畫出來了但是你的覆蓋範圍卻依然畫錯」）：
//   線外＝扣得過來的斜線，前排、斜線那邊的後排、後中照球飛的方向由近到遠各守一塊；線內＝攔網封住的，直線那邊的後排撿小球和右側 touch、後中撿後方 touch
//   兩條界線是照使用者 12-24 在圖上畫的黑線量的；後中「剛好貼到那條斜線」。有一版黃色凸進線內，使用者看過選了這一版（「用這個好了」）
const clsGap = (Z, d, q) => (Z.s ? q * Z.s - clsCone(d) : (Z.n === 3 ? 1.35 + 0.2 * d : 0.5 + 0.07 * d) - Math.abs(q));   // 大於 0＝在攔網封住的範圍裡
const clsZone = (Z, d, q) => {
  const w = Math.abs(q), a = q * Z.s, x = Math.max(0, 1.05 - a), y = -0.25 - a;
  if (!Z.s) return d > 5.9 + 0.46 * w ? 'm' : Z.n !== 3 && clsGap(Z, d, q) < 0 && d < 2.9 + 0.16 * w ? 'f' : q > 0 ? 'c' : 'n';
  return d > 5.7 + (y > 0 ? 0.4 * y + 0.036 * y * y : -0.46 * y) ? 'm' : clsGap(Z, d, q) > 0 ? 'n' : d < 2.7 + 0.1 * x + 0.016 * x * x ? 'f' : 'c';
};
const clsOwner = (Z, d, q) => { const o = Z.own[clsZone(Z, d, q)]; return o[o.length > 1 && q < 0 ? 1 : 0]; };   // 這一塊是第幾個人；單摳時藍色有左右兩個人
const CLS_ZONE = { b: '#E5484D', f: '#2F6BFF', c: '#FFB81C', m: '#1E9489', n: '#8E4EC6' };
const clsWho = (spots, d, L) => { const { G, E, ids } = clsAsk(spots, { at: [d, L], serve: true }); return ids.indexOf(E.vm6Possession(0, G.B).passer); };   // 接發球：這個落點誰去接（0～5）
function clsPaint(only = null) {   // 線外：誰守就塗誰的顏色；線內：紅色＝攔網封住，上面的斜紋＝漏過來的小球和 touch 由誰撿。only＝只畫一塊
  const M = CLS.marks, N = M.mapC.width, x = M.mapC.getContext('2d'), Z = CLS.threat, I = x.createImageData(N, N), rgb = {}; for (const k in CLS_ZONE) rgb[k] = [1, 3, 5].map((i) => parseInt(CLS_ZONE[k].slice(i, i + 2), 16));
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
    const d = ((j + 0.5) / N) * 9, q = 4.5 - ((i + 0.5) / N) * 9, a = Z.s ? q * Z.s : Math.abs(q), k = clsZone(Z, d, q), gap = clsGap(Z, d, q), line = Math.abs(gap) < 0.07;
    const c = gap > 0 && (!only || only === 'b') ? (!only && (d + a * 0.5 + 20) % 0.9 < 0.32 ? k : 'b') : k; if (only && only !== c && !line) continue;
    const v = line ? [255, 244, 223] : rgb[c]; I.data[o] = v[0]; I.data[o + 1] = v[1]; I.data[o + 2] = v[2]; I.data[o + 3] = 255;
  }
  x.putImageData(I, 0, 0); M.map.material.map.needsUpdate = true; M.mapOn = true;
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
  // 防守：對面從 CLS.threat.L 打，球落在 [d, q]：這一塊是誰的就誰去接。攔網封住的範圍扣不過來：近的是吊過攔網，後場是 ONE TOUCH 往後飛
  ball(d, q) {
    const Z = CLS.threat, { L, s, walls } = Z, key = clsZone(Z, d, q), p = CLS.rot[clsOwner(Z, d, q)], o = clsOpp(-3.8, L * 1.1), from = [-1.2, L - 2.6 * (s || 1), 2.5], at = [-1.1, L, 3.05], shut = clsGap(Z, d, q) > 0, touch = shut && key === 'm';
    const W = walls.slice().sort((a, b) => Math.abs(a[1] - L) - Math.abs(b[1] - L))[0], soft = shut || d < 3.5, dig = (T) => ({ p, at: [Math.max(0.9, d - 0.25), q, 0.72], T, how: 'bump' });
    const A = clsChain(from, touch ? [{ p: o, at, T: 1.15, how: 'hit' }, { p: CLS.rot[W[0]], at: [0.1, W[1], 2.95], T: 0.09, how: 'block' }, dig(1.2)] : [{ p: o, at, T: 1.15, how: soft ? 'tip' : 'hit' }, dig(soft ? 0.95 : 0.6)], [1.0, -1.0, 2.6], 1.35, { snd: 'set', tail: 0.2 });
    const tb = touch ? A.hits[1] : A.hits[0] + 0.05; for (const [i, wl] of walls) if (!touch || i !== W[0]) clsAlso(A, CLS.rot[i], wl, tb);
    const g = clsW(d, q); A.cue.push([touch ? tb : A.hits[0] - 0.9, () => { CLS.marks.spot.visible = true; CLS.marks.spot.position.set(g.x, 0.05, g.z); }], [A.hits.at(-1), () => { CLS.marks.spot.visible = false; }]);
    clsTrail(A, [touch ? 2 : 1]); return [null, A];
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
  paint(key) { clsPaint(key || null); return key ? CLS.threat.own[key].map((k) => k + 1) : []; },   // 只塗一塊時回傳是幾號的人
  unpaint() { CLS.marks.mapOn = false; },
  // 對面從左 1、中 0（n＝1 單摳、3 三摳）、右 -1 打：前排去攔、其他人站到自己那一塊
  threat(side, now, n) { clsEnd(); CLS.threat = clsDefend(side, n); CLS.mode = CLS.threat.out; clsHome(!!now); },
  demo: (n) => { const { s, n: w } = CLS.threat; return (s ? { cross: [5.3, -2.7 * s], small: [2.3, -2.7 * s], tip: [3.6, 2.6 * s], touch: [8.2, -0.5 * s] } : w === 3 ? { cross: [5.0, 3.7], tip: [3.2, -1.2], touch: [8.3, 1.4] } : { cross: [5.6, 2.8], small: [2.2, -2.9], tip: [3.4, -0.5], touch: [8.3, 0.6] })[n]; },   // 四種示範球落在哪
  zone: (d, q) => clsZone(CLS.threat, d, q),
  shut: (d, q) => clsGap(CLS.threat, d, q) > 0,
  who: (d, q) => { const Z = CLS.threat; return CLS.rot[clsOwner(Z, d, q)].role; },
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
