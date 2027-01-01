// 台北版的省計算（12-29 使用者「今天晚上延遲超重」）：台北一顆核心要同時算二十幾場，每格重算「比賽中不會變的東西」最浪費。
// 只換 server/match/game-core.mjs 裡的幾個函式，網頁完全不變；算式、順序、亂數跟原本一樣，結果要逐位相同（tests/verify-srv-fast.cjs、tools/srv-cost.mjs 比對）。
// 保護：HASH 記住原本函式的指紋（不含註解、空白）。有人改了 src/gym 那個函式，指紋對不上就自動改用新的原版（只是比較慢），不會留著舊邏輯。
//   看到「省計算沒套用」：對照新的原版改這裡的寫法，跑 node tools/build-headless.cjs --hash 換指紋，再跑比對
const { createHash } = require('node:crypto');
// 比賽中球館、家具、球場都不會動：清單換了（開賽）或換場地才重算
const HELPERS = `  // 省計算用（tools/headless-fast.cjs）
  const FAST_ROT = { r: NaN, c: 1, s: 0 };
  function fastRot(deg) { const r = (deg * Math.PI) / 180; FAST_ROT.r = deg; FAST_ROT.c = Math.cos(r); FAST_ROT.s = Math.sin(r); return FAST_ROT; }
  const FAST_ROOM = { items: null, n: -1, on: null, sand: null, b: null, list: null, B: null }, FAST_NETS = { items: null, n: -1, v: null }, FAST_SEGS = { items: null, n: -1, stow: -1, v: null }, FAST_ST = { skip: false };
  function fastRoom() {
    const F = FAST_ROOM, items = state.items;
    if (F.items === items && F.n === items.length && F.on === BALL_OPEN.on && F.sand === BALL_OPEN.sand && F.b === state.building) return F;
    F.items = items; F.n = items.length; F.on = BALL_OPEN.on; F.sand = BALL_OPEN.sand; F.b = state.building; F.list = []; F.B = hallBounds();
    for (const it of items) {
      const def = CAT[it.type]; if (!def || def.court || def.wall || def.ceiling || it.type === 'referee' || it.type === 'netwall' || mapHidden(it.type) || (it.h || def.h || 0) < 0.35) continue;
      const { w, d } = sizeOf(it), r = (it.rot * Math.PI) / 180; F.list.push({ it, x: it.x, z: it.z, c: Math.cos(r), s: Math.sin(r), hx: w / 2 + 0.26, hz: d / 2 + 0.26 });
    }
    return F;
  }
`;
const FAST = {
  toWorldOf: `function toWorldOf(it, lx, lz) { const R = it.rot === FAST_ROT.r ? FAST_ROT : fastRot(it.rot); return [it.x + lx * R.c + lz * R.s, it.z - lx * R.s + lz * R.c]; }`,
  toLocalOf: `function toLocalOf(it, x, z) { const R = it.rot === FAST_ROT.r ? FAST_ROT : fastRot(it.rot), dx = x - it.x, dz = z - it.z; return [dx * R.c - dz * R.s, dx * R.s + dz * R.c]; }`,
  vmBallL: `function vmBallL(b) { const p = b.m.position, v = b.v, [lx, lz] = vmL(p.x, p.z), R = VM.c.rot === FAST_ROT.r ? FAST_ROT : fastRot(VM.c.rot); return { x: lx, y: p.y, z: lz, vx: v.x * R.c - v.z * R.s, vy: v.y, vz: v.x * R.s + v.z * R.c, g: 9.8 - (b.acc ? b.acc.y : 0) }; }`,
  vmRoomClamp: `function vmRoomClamp(lx, lz) {
    const C = VM.c, F = fastRoom(), L = F.list, R = C.rot === FAST_ROT.r ? FAST_ROT : fastRot(C.rot), cc = R.c, cs = R.s;
    let x = C.x + lx * cc + lz * cs, z = C.z - lx * cs + lz * cc;
    for (let i = 0; i < L.length; i++) {
      const o = L[i], dx = x - o.x, dz = z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c;
      if (Math.abs(u) < o.hx && Math.abs(v) < o.hz) [x, z] = o.hx - Math.abs(u) < o.hz - Math.abs(v) ? toWorldOf(o.it, Math.sign(u || 1) * o.hx, v) : toWorldOf(o.it, u, Math.sign(v || 1) * o.hz);
    }
    if (BALL_OPEN.on) {
      if (BALL_OPEN.wet) { x = clamp(x, -17, 17); z = clamp(z, -12, 12); } else if (BALL_OPEN.sand) { x = clamp(x, -19, 19); z = clamp(z, -15.5, 13.8); } else [x, z] = arenaClamp(x, z, 0.5);
    } else { const B = F.B; x = clamp(x, B.x0 + 0.4, B.x1 - 0.4); z = clamp(z, B.z0 + 0.4, B.z1 - 0.4); }
    const dx = x - C.x, dz = z - C.z; return [dx * cc - dz * cs, dx * cs + dz * cc];
  }`,
  vbNetCourts: src => `${src.replace('function vbNetCourts(', 'function vbNetCourtsFull(')}
  function vbNetCourts() { const F = FAST_NETS, items = state.items; if (F.items !== items || F.n !== items.length) { F.v = vbNetCourtsFull(); F.items = items; F.n = items.length; } return F.v; }`,
  solidSegs: src => `${src.replace('function solidSegs(', 'function solidSegsFull(')}
  function solidSegs(ballOnly) { if (!ballOnly) return solidSegsFull(ballOnly); const F = FAST_SEGS, items = state.items; if (F.items !== items || F.n !== items.length || F.stow !== STOW.size) { F.v = solidSegsFull(true); F.items = items; F.n = items.length; F.stow = STOW.size; } return F.v; }`,
  // 體力條的畫面：台北沒有畫面，只留數值
  staTick: `function staTick(dt) {
    if (!(staGame() && !RP.on && !staFree())) { STA.v = 1; STA.lock = false; return; }
    if (performance.now() - STA.useT > 800) {
      const live = window.__rkOn ? RK.phase === 'rally' : VM.on ? VM.phase === 'rally' : true, still = Math.hypot(...(walk.vel || [0, 0])) < 0.5;
      const c = staCfg(), recovery = live ? (still ? c.regStill : c.regMove) : c.regDead;
      STA.v = Math.min(1, STA.v + recovery / 100 * dt * (vmIsPractice() ? 5 : 1));
    }
    if (STA.lock && STA.v >= 0.25) STA.lock = false;
  }`,
  // 第一人稱的手臂模型：台北不畫，開一場就要做幾十個 3D 零件（開賽那一下佔一半時間，全部比賽都要等）→ 不做形狀，只留骨架
  //   12-30 GitHub 抓到：自己坐在位子上、輪到發球時還是會擺手、把球掛到手上（applyPose、grabBall）→ 名字、掛在誰底下、位置都要跟原本一樣，只是沒有形狀
  mkArm: `function mkArm(side) {
    const G = (up) => { const g = new THREE.Group(); up.add(g); return g; }, fore = G(hands), upper = G(hands), elbow = G(hands), hand = G(hands), parts = { fm: G(fore), foreSl: G(fore), cuff: G(fore), band: G(fore), um: G(upper), upSl: G(upper), upCuff: G(upper), elbow }, th = G(hand), thj = G(th);
    th.position.set(-side * 0.04, 0.004, 0.026); th.rotation.y = -side * 0.85; thj.position.z = 0.034; th.userData.j = thj;
    return { side, fore, upper, hand, fingers: [], th, parts, meshes: [], cur: null };
  }`,
  vmAiStep: `function vmAiStep(a, dt) { return aiEngine().vmAiStep(a, dt); }`,
  vmStatePayload: src => src.replace('const ai = [...VM.ai.values()].map(', 'const ai = FAST_ST.skip ? [] : [...VM.ai.values()].map('),
  // 每格都把整份狀態組好再決定要不要送，一秒 60 次只送十幾次 → 這一格確定不送，就只做「不送也會發生」的那幾件事；要送的那格照原版
  netTick: src => `${src.replace('function netTick(', 'function netTickFull(')}
  function netTick(dt, now) {
    if (!NET.on) return;
    const L = NET.lastSent, host = VM.on && VM.host && VM.wire;
    if (!host || !L || NET.forceSt || walk.hold || walk.serve || walk.jserve || walk.tossChg || walk.setAim || walk.setQ || document.hidden || !netFast() || L.p !== myPoseCode() || L.ts || L.qb || L.qw !== undefined || now - NET.lastSt > (VM.phase === 'rally' ? 66 : 100) || (NET.peers.size && now - NET.pingT > 5000)) {
      FAST_ST.skip = !!host && !(now - (NET.aiFullAt || 0) > 2000);   // 這次狀態不帶電腦位置（組了也會被清掉）
      try { netTickFull(dt, now); } finally { FAST_ST.skip = false; }
      return;
    }
    const kv = 1 - Math.exp(-dt * 10); NET.vx = (NET.vx || 0) + (((walk.x - (NET.px ?? walk.x)) / Math.max(dt, 1e-3)) - (NET.vx || 0)) * kv; NET.vz = (NET.vz || 0) + (((walk.z - (NET.pz ?? walk.z)) / Math.max(dt, 1e-3)) - (NET.vz || 0)) * kv; NET.px = walk.x; NET.pz = walk.z;
    NET.vmPend = null; if (now - (NET.aiFullAt || 0) > 2000) NET.aiFullAt = now;
    const k = 1 - Math.exp(-dt * 14);
    for (const p2 of NET.peers.values()) {
      if (!NET.softErr) { netPeerTick(p2, dt, now, k); continue; }
      try { netPeerTick(p2, dt, now, k); } catch (e) { netPeerFail(p2, now, e); }
    }
  }`,
  // 電腦思考用到的遊戲東西：以前每用一次就多叫一個小函式（一格幾千次）。不會換掉的直接放進去，會換的（let）照舊每次去拿
  aiEngine: (src, ctx) => ctx.aiGame ? src.replace('createAi(AI_GAME)', `createAi({ ${ctx.aiGame} })`) : src,
};
const HASH = { mkArm: '9a7f87c1adaa', solidSegs: 'ab1ab5ccd6bb', toWorldOf: '3f058711e200', toLocalOf: '82fcefb4f10a', vbNetCourts: '3ba81b6e1e8e', netTick: 'a1626646e397', staTick: 'aad1521c547a', vmBallL: '7d8415d31913', vmRoomClamp: '01425e94700e', vmAiStep: '073c12c8e935', vmStatePayload: 'c95dfecc3ce9', aiEngine: 'd85582230b21' };
function hashOf(src, acorn) { const t = []; for (const k of acorn.tokenizer(src, { ecmaVersion: 'latest', sourceType: 'module' })) t.push(src.slice(k.start, k.end)); return createHash('sha256').update(t.join(' ')).digest('hex').slice(0, 12); }
const seen = new Map(), missed = [];
function fast(name, src, acorn, ctx = {}) {
  if (!Object.hasOwn(FAST, name) || process.argv.includes('--plain')) return src;
  const h = hashOf(src, acorn); seen.set(name, h);
  const f = FAST[name], text = h !== HASH[name] ? src : typeof f === 'function' ? f(src, ctx) : f;
  if (text === src) missed.push(name);
  return text;
}
module.exports = { fast, HELPERS, seen, missed, names: Object.keys(FAST) };
