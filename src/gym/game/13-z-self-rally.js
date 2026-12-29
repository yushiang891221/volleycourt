// ---------------------------------------------------------------- 自由練習「自己發自己接」（使用者 2026-12-29）
// 「現實生活中其實一直很想接接看自己扣出去的球是怎麼樣的 但是沒辦法做到 但遊戲就可以了」
//   先發 5 顆，再站到對面接自己剛剛發的那 5 顆。飛過來的是同一顆：出手的位置、速度、旋轉、飄的亂數、擦網的亂數都記下來，照同一套物理再打一次。
//   對面出手的也是自己：發球那幾秒的走位、姿勢（整副骨架，09-y-replay-pose.js）和手上的球一起錄，照著播，播到碰球那一刻真的把球打出來。
// 沒進的不算、再打一次；同一顆連三次沒成就換下一顆，少的用自己成功的補滿，不會卡住。
// 只在自己這台跑：不連線、不讀資料庫。其他程式只各接一行：13-match-6v6.js（TUT_COACH）、14-loop.js（錄）、07-net.js（擺骨架）、js/tutorial.js（選單）
const SELF_N = 5, SELF_TRY = 3, SELF_STAGE = [['serve', '發球'], ['srecv', '接自己發的球']];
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
  const S = SELF.S = { st: 0, i: 0, tries: 0, sg: T.sg, got: [[], []], km: 0, buf: [], done: null };
  T.drill = { mode: 'serve', own: S, delay: 3000, hitters: [], handBalls: [], hitter: null, target: null, strike: false, poseUntil: 0, zone: 0, srv: null, n: 0, ok: 0, note: '' };
  T.paused = false; selfStage(T, 0); return true;
}
function selfStage(T, k) {
  const S = T.drill.own, now = performance.now(); T.clearStep();
  Object.assign(S, { st: k, i: 0, tries: 0, now: null, roll: null, play: null, fly: null, av: null, toss: 0, buf: [], last: now });
  T.drill.mode = SELF_STAGE[k][0]; T.sg = k === 1 ? -S.sg : S.sg; T.settled = true;
  T.place(k ? 6.5 : 11.5, 0); T.next = now + 900;
  if (k) { selfAvatar(T, S); S.at = now + 1800; }
}
// 對面那個人＝自己：外觀、裝備、球衣都跟自己一樣
function selfAvatar(T, S) {
  const av = S.av = makeAvatar(NET.color || '#F2B705', myChar(), -1, typeof readWornJersey === 'function' ? readWornJersey() : null), ball = S.hand = new THREE.Group();
  av.g.userData.cast = true; const at = selfFrom(S.got[S.st - 1][0]); if (at) { av.g.position.set(at.x, 0, at.z); av.g.rotation.y = at.ry; }
  ball.add(newBallMesh()); ball.visible = false; scene.add(av.g, ball); T.objects.push(av.g, ball);
  T.casts = (T.casts || []).filter((q) => q.g.parent); T.casts.push(av);
}
function selfFrom(r) { const m = r && r.F[0] && selfMe(r.F[0]); return m ? { x: m[1], z: m[2], ry: m[4] + Math.PI } : null; }

// ---- 錄：出手前（拋球前 0.7 秒起）到出手後 0.9 秒。一秒 30 格，碰球那一格一定錄（跟得分精華一樣）；球飛出去之後就不錄，手機不多算
function selfRec(t) {
  const S = SELF.S; if (!S || S.st !== 0 || S.done || RP.on) return; const s = t / 1000, N = S.now;
  if (N && !N.fresh && s > N.tc + 0.9 || !N && !walk.hold && !walk.serve && !walk.jserve || !(N && N.fresh) && t - (S.recT || 0) < 33) return;
  S.recT = t; const f = recFrame(s, selfId); if (typeof rpzMark === 'function') rpzMark(f, selfId);
  if (N && N.fresh) { N.fresh = false; N.tc = s; const t0 = (S.toss || s - 1.5) - 0.7; N.F = S.buf.filter((q) => q.t >= t0); S.buf = []; }
  if (N) { N.F.push(f); return; }
  S.buf.push(f); while (S.buf[0].t < s - 7) S.buf.shift();
  if (!S.toss && (walk.tossChg || walk.serve || walk.jserve)) S.toss = s; else if (walk.hold && !walk.tossChg) S.toss = 0;
}
// 這一顆的出手：之後照這些數字再打一次
function selfShot(b, type) {
  return { p: b.m.position.clone(), v: b.v.clone(), acc: b.acc ? b.acc.clone() : null, float: b.float ? { ...b.float } : null, spin: b.spinW ? b.spinW.clone() : null, type, roll: [], F: [], tc: 0, fresh: true };
}
function selfLaunch(T, r) {
  T.dropBall(); const mesh = newBallMesh(); mesh.position.copy(r.p);
  const b = { m: mesh, v: r.v.clone(), rest: 0, serve: true }; if (r.acc) b.acc = r.acc.clone(); if (r.float) b.float = { ...r.float }; if (r.spin) b.spinW = r.spin.clone();
  mesh.userData.ball = b; ballsGroup.add(mesh); balls.push(b); T.owned.add(b); T.ball = b; T.settled = false;
  T.drill.own.roll = { play: true, list: r.roll, i: 0 }; vbImpact(b, r.type === 'jump' ? 'spike' : 'serve', 0.9); return b;
}

function selfEvent(T, name, data, ball) {
  const S = T.drill.own; if (!ball || S.done) return;
  if (S.st === 0) {
    if (name !== 'serve') return;
    T.owned.add(ball); T.ball = ball; T.settled = false; T.next = Infinity; T.held = null;
    S.now = selfShot(ball, data.type); S.roll = { list: S.now.roll }; return;
  }
  if ((name === 'recv' || name === 'set') && ball === T.ball && S.fly && !S.fly.hit) { S.fly.hit = performance.now(); S.fly.ok = selfCanSet(T, ball); }
}
// 接起來的球舉得到嗎：掉到手的高度時在自己這邊、離場不遠、來得及跑過去
function selfCanSet(T, b) {
  const q = vbPredict(b.m.position, b.v, 2.1, b); if (!q || q.t < 0.6) return false;
  const [x, z] = toLocalOf(T.court, q.x, q.z), d = x * T.sg; return d > 0.1 && d < 11 && Math.abs(z) < 6.5;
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
    if (ok) S.km = Math.max(S.km, Math.round(r.v.length() * 3.6)); else { S.miss = r; if (b.floorHit && toLocalOf(T.court, ...b.floorHit)[0] * T.sg < 0) S.near = r; }
    selfMark(S, r, ok);
  }
  if (T.settled && idle && T.next === Infinity) T.next = now + 1200;   // 拋了沒打到：再給一顆
  if (!T.settled || !idle || now < T.next) return;
  if (S.i < SELF_N) { T.give(); return; }
  const L = S.got[0]; if (!L.length) L.push(S.near || selfFix(T, S.miss));
  for (let i = 0; L.length < SELF_N; i++) L.push(L[i]);
  selfStage(T, 1);
}
// 十五顆都沒過網：把最後那一顆改成過得去的，才接得下去
function selfFix(T, r) { const t = T.world(-6.5, 0); return { ...r, v: serveVel(r.p, t.x, t.z, 13, 9.8, T.court, T.sg, 0.22), acc: null, float: null, type: 'std', roll: [] }; }

function selfBack(T, S, now, dt, ready) {
  const r = S.got[S.st - 1][S.i];
  if (S.fly && !T.settled && (selfOver(T.ball) || S.fly.hit && now - S.fly.hit > 1800)) {
    const ok = !!S.fly.ok; T.settled = true; S.fly = S.roll = null; S.at = now + 900; selfMark(S, S.play ? S.play.r : S.lastR, ok);
  }
  if (S.play) {
    const P = S.play; if (!ready && !P.out) return;   // 滑鼠放開（暫停）：還沒出手就停著等
    P.t += dt; selfPose(S, P, dt);
    if (!P.out && P.t >= P.r.tc) { P.out = true; S.hand.visible = false; selfLaunch(T, P.r); S.fly = { hit: 0, ok: false }; S.lastR = P.r; }
    if (P.t >= P.end) { S.play = null; S.av._rpz = null; S.av._self = false; S.av._srvBall = S.av._toB = null; S.av.fall = null; S.av.g.position.y = S.av.body ? S.av.body.position.y = 0 : 0; }
    return;
  }
  const there = selfWalk(S, r, dt); if (!T.settled || now < S.at) return;
  if (S.i >= SELF_N) { S.done = { recv: S.got[1].length, km: S.km }; return; }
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
  const ba = a.b.find((o) => o[4] === 1), bb = b.b.find((o) => o[4] === 1) || (b.t >= P.r.tc - 1e-6 ? [0, P.r.p.x, P.r.p.y, P.r.p.z] : ba), H = S.hand; H.visible = !P.out && !!ba;
  if (H.visible) H.position.set(ba[1] + (bb[1] - ba[1]) * k, ba[2] + (bb[2] - ba[2]) * k, ba[3] + (bb[3] - ba[3]) * k);
  if (!av.rig) return;   // 沒有骨架（測試）
  const c = p0[5]; if (P.c !== c) { P.c = c; P.ct = 0; } P.ct += dt;
  av.fall = c >= 10 && c <= 12 ? { a: 1, d: DIVE_D[c - 10], t: P.ct } : null; av._srvBall = H.visible ? H : null;
  avDrive(av, avSetPose(c, P.ct / 0.45, p0[9]), 0.4, M[4], M[2] > 0.08);
  const K = P.K; let j = -1; while (j + 1 < K.length && K[j + 1].t <= t) j++;
  const h1 = K[j] || K[0], h2 = K[j + 1] || h1; av._self = !!h1;
  av._rpz = h1 ? { h0: K[j - 1] || h1, h1, h2, h3: K[j + 2] || h2, t } : null;
}
// 上方那條牌子：現在這一段、第幾顆；打完＝結果
function selfInfo(T) { const S = T.drill.own; return { own: true, k: SELF_STAGE[S.st][1], n: Math.min(S.i + 1, SELF_N), of: SELF_N, paused: !locked() && !coarse(), done: S.done }; }
function selfStop() { SELF.S = null; }
