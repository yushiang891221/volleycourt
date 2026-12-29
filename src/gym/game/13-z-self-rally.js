// ---------------------------------------------------------------- 自由練習「自己發自己接」（使用者 2026-12-29）
// 「現實生活中其實一直很想接接看自己扣出去的球是怎麼樣的 但是沒辦法做到 但遊戲就可以了」
//   發 5 顆 → 到對面接自己發的 → 舉自己接的 → 扣自己舉的 → 到對面攔自己扣的。飛過來的是同一顆：
//   出手的位置、速度、旋轉、飄的亂數、擦網的亂數都記下來，照同一套物理再打一次。
//   出手的也是自己：那幾秒的走位、姿勢（整副骨架，09-y-replay-pose.js）和球一起錄，照著播，播到碰球那一刻真的把球打出來。
// 不能用的（出界、接飛、舉歪）不算、再打一次；同一顆連三次沒成就換下一顆，少的用自己成功的補滿，不會卡住。
// 只在自己這台跑：不連線、不讀資料庫。其他程式只各接一行：13-match-6v6.js（TUT_COACH）、14-loop.js（錄）、07-net.js（擺骨架）、js/tutorial.js（選單）
const SELF_N = 5, SELF_TRY = 3;
// mode＝借用哪一種練習的規則（落點圈、按鍵）；far＝站在發球的對面；ev＝哪些動作算打到；x＝站離網多遠
const SELF_STAGE = [
  { k: '發球', mode: 'serve', x: 11.5, ev: ['serve'] }, { k: '接自己發的球', mode: 'srecv', far: true, x: 6.5, ev: ['recv', 'set'] },
  { k: '舉自己接的球', mode: 'fset', far: true, x: 1.6, ev: ['set', 'recv'] }, { k: '扣自己舉的球', mode: 'atk', far: true, x: 4.2, ev: ['atk'] }, { k: '攔自己扣的球', mode: 'block', x: 1, ev: ['block'] },
], SELF_LK = [null, 'bump', 'set', 'spike'];
const SELF = { S: null, hooked: false };
const selfId = (o) => o.uuid, selfMe = (f) => f.p.find((r) => r[0] === 'me');
// 擦網彈到哪一邊是亂數：第一次打的時候記，再打一次時照記的
function selfRoll(k, real) {
  const R = SELF.S && SELF.S.roll; if (!R) return real(k);
  if (R.play) return R.list[R.i++] ?? real(k);
  const v = real(k); R.list.push(v); return v;
}
function selfStart(T) {
  if (!T.start('drill')) return false;
  if (!SELF.hooked) { const real = BALL_WORLD.netRoll; BALL_WORLD.netRoll = (k) => selfRoll(k, real); SELF.hooked = true; }
  const S = SELF.S = { st: 0, i: 0, tries: 0, sg: T.sg, got: [[], [], [], [], []], hits: [], km: 0, spk: 0, buf: [], done: null };
  T.drill = { mode: 'serve', own: S, delay: 3000, hitters: [], handBalls: [], hitter: null, target: null, strike: false, poseUntil: 0, zone: 0, srv: null, n: 0, ok: 0, note: '' };
  T.paused = false; selfStage(T, 0); return true;
}
function selfStage(T, k) {
  const S = T.drill.own, now = performance.now(); T.clearStep();
  Object.assign(S, { st: k, i: 0, tries: 0, now: null, roll: null, play: null, fly: null, av: null, toss: 0, out: 0, buf: [], miss: null, near: null, last: now });
  const G = SELF_STAGE[k], r = k > 2 && S.got[k - 1][0]; T.drill.mode = G.mode; T.sg = G.far ? -S.sg : S.sg; T.settled = true;
  T.place(G.x, r ? selfLane(T, k, r) : k === 2 ? -2.4 * T.sg : 0); T.next = now + 900;
  if (k) { selfAvatar(T, S); selfFace(T, k, S.av.g.position); S.at = now + 1800; }
}
// 換好位置那一下面向哪裡（之後都自己轉）：舉球＝站網前右邊、面向 4 號位，接球的自己在左前方；扣球＝面網，往舉球的自己偏一點，不會被手機按鍵擋住
function selfFace(T, k, p) {
  if (k !== 2 && k !== 3) return;
  const to = (q) => Math.atan2(walk.x - q.x, walk.z - q.z), a = k === 2 ? to(T.world(1.6, 3.3 * T.sg)) : walk.yaw, m = k === 2 ? 0.15 : 0.6, d = to(p) - a;
  walk.yaw = a + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -m, m); camera.rotation.set(0, walk.yaw, 0, 'YXZ');
  if (typeof pfCam === 'function' && pfCam()) { pfCut(); PF.off = okAng(walk.yaw - PF.net); PF.yaw = walk.yaw; }   // 手機新手感的畫面自己記方向：先照換邊擺好，再轉過去
}
// 扣、攔一開始站在第一顆會到的那一路
function selfLane(T, k, r) { const q = k === 3 ? vbPredict(r.p, r.v, 2.9, r) || r.p : r.p; return clamp(toLocalOf(T.court, q.x, q.z)[1], -3.8, 3.8); }
// 出手的那個人＝自己：外觀、裝備、球衣都跟自己一樣
function selfAvatar(T, S) {
  const av = S.av = makeAvatar(NET.color || '#F2B705', myChar(), -1, typeof readWornJersey === 'function' ? readWornJersey() : null), ball = S.hand = new THREE.Group();
  av.g.userData.cast = true; const at = selfFrom(S.got[S.st - 1][0]); if (at) { av.g.position.set(at.x, 0, at.z); av.g.rotation.y = at.ry; }
  ball.add(newBallMesh()); ball.visible = false; scene.add(av.g, ball); T.objects.push(av.g, ball);
  T.casts = (T.casts || []).filter((q) => q.g.parent); T.casts.push(av);
}
function selfFrom(r) { const m = r && r.F[0] && selfMe(r.F[0]); return m ? { x: m[1], z: m[2], ry: m[4] + Math.PI } : r ? { x: r.p.x, z: r.p.z, ry: Math.atan2(r.v.x, r.v.z) } : null; }

// ---- 錄：出手前（發球＝拋球前 0.7 秒起，其他＝那顆球飛過來的整段）到出手後 0.9 秒。一秒 30 格，碰球那一格一定錄（跟得分精華一樣）；球飛出去之後就不錄，手機不多算
function selfRec(t) {
  const S = SELF.S; if (!S || S.st > 3 || S.done || RP.on) return; const s = t / 1000, N = S.now;
  if (N && !N.fresh && s > N.tc + 0.9 || !N && (S.st ? !S.fly : !walk.hold && !walk.serve && !walk.jserve) || !(N && N.fresh) && t - (S.recT || 0) < 33) return;
  S.recT = t; const f = recFrame(s, selfId); if (typeof rpzMark === 'function') rpzMark(f, selfId);
  if (N && N.fresh) { N.fresh = false; N.tc = s; const t0 = S.st ? Math.max(S.out, s - 4) : (S.toss || s - 1.5) - 0.7; N.F = S.buf.filter((q) => q.t >= t0); S.buf = []; }
  if (N) { N.F.push(f); return; }
  S.buf.push(f); while (S.buf[0].t < s - 7) S.buf.shift();
  if (S.st) return;
  if (!S.toss && (walk.tossChg || walk.serve || walk.jserve)) S.toss = s; else if (walk.hold && !walk.tossChg) S.toss = 0;
}
// 這一顆的出手：之後照這些數字再打一次
function selfShot(b, type) {
  return { id: selfId(b.m), p: b.m.position.clone(), v: b.v.clone(), acc: b.acc ? b.acc.clone() : null, float: b.float ? { ...b.float } : null, spin: b.spinW ? b.spinW.clone() : null, type, roll: [], F: [], tc: 0, fresh: true };
}
function selfLaunch(T, r) {
  T.dropBall(); const S = T.drill.own, k = S.st - 1, mesh = newBallMesh(); mesh.position.copy(r.p);
  const b = { m: mesh, v: r.v.clone(), rest: 0 }; if (r.acc) b.acc = r.acc.clone(); if (r.float) b.float = { ...r.float }; if (r.spin) b.spinW = r.spin.clone();
  if (k) b.lk = SELF_LK[k]; else b.serve = true;
  mesh.userData.ball = b; ballsGroup.add(mesh); balls.push(b); T.owned.add(b); T.ball = b; T.settled = false;
  S.roll = { play: true, list: r.roll, i: 0 }; S.out = performance.now() / 1000; S.buf = []; S.now = null;
  if (k === 2) vbMarkSet(b);   // 黃圈：跟比賽裡別人舉過來的一樣
  vbImpact(b, k ? b.lk : r.type === 'jump' ? 'spike' : 'serve', 0.9); return b;
}

function selfEvent(T, name, data, ball) {
  const S = T.drill.own; if (!ball || S.done || !SELF_STAGE[S.st].ev.includes(name)) return;
  if (S.st === 0) { T.owned.add(ball); T.ball = ball; T.settled = false; T.next = Infinity; T.held = null; }
  else if (ball !== T.ball || !S.fly || S.fly.hit) return;
  else { S.fly.hit = performance.now(); S.fly.ok = S.st === 1 ? selfCanSet(T, ball) : S.st === 2 ? selfCanHit(T, ball) : S.st === 4 && data.kind === 'stuff'; if (S.st === 4) return; }
  S.now = selfShot(ball, data.type || name); S.now.km = data.tip ? 0 : data.km || Math.round(ball.v.length() * 3.6); S.roll = { list: S.now.roll };
}
// 接起來的球舉得到嗎：掉到手的高度時在自己這邊、離場不遠、來得及跑過去
function selfCanSet(T, b) {
  const q = vbPredict(b.m.position, b.v, 2.1, b); if (!q || q.t < 0.6) return false;
  const [x, z] = toLocalOf(T.court, q.x, q.z), d = x * T.sg; return d > 0.1 && d < 11 && Math.abs(z) < 6.5;
}
// 舉起來的球扣得到嗎：掉到攻擊高度時還在自己這邊、離網不遠、沒飛出邊線
function selfCanHit(T, b) {
  const q = vbPredict(b.m.position, b.v, 2.65, b); if (!q) return false;
  const [x, z] = toLocalOf(T.court, q.x, q.z), d = x * T.sg; return d > 0.1 && d < 5 && Math.abs(z) < 5;
}
function selfMark(S, r, ok) { if (ok) { S.got[S.st].push(r); S.i++; S.tries = 0; } else if (++S.tries >= SELF_TRY) { S.i++; S.tries = 0; } }
const selfOver = (b) => !!b.floorHit || b.rest > 0.3 || !balls.includes(b);

function selfFrame(T, now) {
  const S = T.drill.own, dt = clamp((now - S.last) / 1000, 0, 0.1); S.last = now; if (S.done) return;
  if (S.st === 0) selfServe(T, S, now); else selfBack(T, S, now, dt, locked() || coarse());
}
function selfServe(T, S, now) {
  const b = T.ball, idle = !walk.hold && !walk.serve && !walk.jserve;
  if (b && !T.settled && selfOver(b)) {
    const r = S.now, ok = T.landZone(b.floorHit) > 0; S.now = S.roll = null; T.settled = true; T.next = now + 1300;
    if (ok) S.km = Math.max(S.km, r.km); else { S.miss = r; if (b.floorHit && toLocalOf(T.court, ...b.floorHit)[0] * T.sg < 0) S.near = r; }
    selfMark(S, r, ok);
  }
  if (T.settled && idle && T.next === Infinity) T.next = now + 1200;   // 拋了沒打到：再給一顆
  if (!T.settled || !idle || now < T.next) return;
  if (S.i < SELF_N) { T.give(); return; }
  selfNext(T, S);
}
// 下一段：不夠 5 顆就用自己成功的重複補滿；一顆都沒成功＝拿最後碰到的那一顆，改成過得去的
function selfNext(T, S) {
  const L = S.got[S.st], n = S.hits[S.st] = L.length; if (S.st === 4) { S.done = { recv: S.hits[1], block: n, km: S.km, spk: S.spk }; return; }
  if (!n) L.push(S.near || selfFix(T, S.st, S.miss));
  for (let i = 0; L.length < SELF_N; i++) L.push(L[i]);
  selfStage(T, S.st + 1);
}
function selfFix(T, k, r) {
  const lane = r ? clamp(toLocalOf(T.court, r.p.x, r.p.z)[1], -3, 3) : 0, p = k === 0 ? r.p.clone() : k === 1 ? T.world(6, lane, 0.9) : k === 2 ? T.world(1.4, 0, 2.2) : T.world(1, lane, 3.05);
  const to = (x, z, y, s) => { const t = T.world(x, z, y); return new THREE.Vector3((t.x - p.x) / s, (t.y - p.y) / s + 4.9 * s, (t.z - p.z) / s); }, t = T.world(-6.5, 0);
  const v = k === 0 ? serveVel(p, t.x, t.z, 13, 9.8, T.court, T.sg, 0.22) : k === 1 ? to(1.6, 0, 2.1, 1.7) : k === 2 ? to(1, 3 * T.sg, 2.95, 1.3) : (() => { const e = T.world(-5.5, lane); return vbShotVel(p, e.x, e.z, 17); })();
  return { id: '', F: [], tc: 0, spin: null, ...r, p, v, acc: null, float: null, type: 'std', roll: [], km: 0 };
}

function selfBack(T, S, now, dt, ready) {
  const r = S.got[S.st - 1][S.i], over = S.fly && !T.settled && selfOver(T.ball);
  if (over || S.fly && !T.settled && S.st !== 3 && S.fly.hit && now - S.fly.hit > 1800) {   // 扣球要等落地才知道進不進
    const N = S.now, ok = S.st === 3 ? !!N && T.landZone(T.ball.floorHit) > 0 : !!S.fly.ok; if (S.st === 3 && ok) S.spk = Math.max(S.spk, N.km); if (N && !ok) S.miss = N;
    T.settled = true; S.fly = S.roll = S.now = null; S.at = now + 900; selfMark(S, N || r, ok);
  }
  if (S.play) {
    const P = S.play; if (!ready && !P.out) return;   // 滑鼠放開（暫停）：還沒出手就停著等
    P.t += dt; selfPose(S, P, dt);
    if (!P.out && P.t >= P.r.tc) { P.out = true; S.hand.visible = false; selfLaunch(T, P.r); S.fly = { hit: 0, ok: false }; }
    if (P.t >= P.end) { S.play = null; S.av._rpz = null; S.av._self = false; S.av._srvBall = S.av._toB = null; S.av.fall = null; S.av.g.position.y = S.av.body ? S.av.body.position.y = 0 : 0; }
    return;
  }
  const there = selfWalk(S, r, dt); if (!T.settled || now < S.at) return;
  if (S.i >= SELF_N) { selfNext(T, S); return; }
  if (ready && there) { const F = r.F, t0 = F.length ? F[0].t : r.tc - 0.5; S.play = { r, t: t0, end: Math.max(r.tc + 0.05, F.length ? F[F.length - 1].t : 0), out: false, K: selfKeys(F), c: -1, ct: 0 }; }
}
// 等下一顆：走回發這一顆的地方
function selfWalk(S, r, dt) {
  const av = S.av, at = selfFrom(r); let sp = 0, there = true;
  if (at) { const g = av.g, dx = at.x - g.position.x, dz = at.z - g.position.z, d = Math.hypot(dx, dz); if (d > 0.03) { there = false; sp = 3; const k = Math.min(1, sp * dt / d); g.position.x += dx * k; g.position.z += dz * k; g.rotation.y = d > 0.4 ? Math.atan2(dx, dz) : at.ry; } else g.rotation.y = at.ry; }
  if (av.rig) avDrive(av, AVP.ready, 0.3, sp, false); return there;
}
const selfKeys = (F) => F.map((f) => { const p = selfMe(f), s = p && p[12]; return s ? { t: f.t + (s.d || 0), p, s } : null; }).filter(Boolean);
// 播：走位、姿勢、手上的球都照錄的（骨架沒錄到就照動作代號擺，跟得分精華一樣）
function selfPose(S, P, dt) {
  const av = S.av, F = P.r.F, t = P.t; if (F.length < 2) { S.hand.visible = false; return; }
  const i = rpFrameIdx(F, t), a = F[i], b = F[i + 1] || a, k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0, p0 = selfMe(a), q = selfMe(b), M = rpManAt(F, i, k, p0, q);
  av.g.position.set(M[0], 0, M[1]); av.g.rotation.y = M[3] + Math.PI; if (av.body) av.body.position.y = M[2];
  const my = (o) => o[0] === P.r.id || S.st === 1 && o[4] === 1, ba = a.b.find(my), bb = b.b.find(my) || (b.t >= P.r.tc - 1e-6 ? [0, P.r.p.x, P.r.p.y, P.r.p.z] : ba), H = S.hand; H.visible = !P.out && !!ba;
  if (H.visible) H.position.set(ba[1] + (bb[1] - ba[1]) * k, ba[2] + (bb[2] - ba[2]) * k, ba[3] + (bb[3] - ba[3]) * k);
  if (!av.rig) return;   // 沒有骨架（測試）
  const c = p0[5]; if (P.c !== c) { P.c = c; P.ct = 0; } P.ct += dt;
  av.fall = c >= 10 && c <= 12 ? { a: 1, d: DIVE_D[c - 10], t: P.ct } : null; av._srvBall = H.visible && S.st === 1 ? H : null;
  avDrive(av, avSetPose(c, P.ct / 0.45, p0[9]), 0.4, M[4], M[2] > 0.08);
  const K = P.K; let j = -1; while (j + 1 < K.length && K[j + 1].t <= t) j++;
  const h1 = K[j] || K[0], h2 = K[j + 1] || h1; av._self = !!h1;
  av._rpz = h1 ? { h0: K[j - 1] || h1, h1, h2, h3: K[j + 2] || h2, t } : null;
}
// 上方那條牌子：現在這一段、第幾顆；打完＝結果
function selfInfo(T) { const S = T.drill.own; return { own: true, k: SELF_STAGE[S.st].k, n: Math.min(S.i + 1, SELF_N), of: SELF_N, paused: !locked() && !coarse(), done: S.done }; }
const selfNoPick = () => !!TUT_COACH.drill?.own;   // 這裡的球不能撿起來（不然下一段手上還拿著球），也不跳撿球的提示
function selfStop() { SELF.S = null; }
