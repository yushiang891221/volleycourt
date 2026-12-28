// ---------------------------------------------------------------- 新手教學最後「打一球」（交接/新手教學重做_1227.md 第 6 項；12-28 使用者「要做」）
// 12-27 使用者：「玩完一趟 不用很強 至少要知道什麼時候要去舉球 怎麼去 什麼時候要籃網 怎麼轉籃網手 什麼時候要助跑按扣 跳起來打」
//   六段練完 → gym.html?…&vsai=2v2&lv=1&one=1：跟電腦打新手級，前面先把兩種球各連著打一次，全程不停、沒有信號，發球前只說一句這球要做什麼
//   一：自己接 → 自己助跑扣；二：自己舉 → 自己攔。都做到才記「打一球」過了；同一場從 0：0 接著打
//   球的安排、有沒有做到，都用第一場那一套（trialSteer、spk／sett／blkt／rect 的 stage 2），這裡只管順序
const ONE_TRY = 4;   // 一種球最多試幾次；一直沒做到就先讓他打比賽，不記過關
function oneStart() {
  teachStart(); const T = TEACH; T.one = { ok: [false, false], k: 0, n: 0, a: false, seq: -1 }; T.srv = 2; T.served = true;
  VM.srvTeam = VM.firstSrv = 1; vmDropHeld(); vmSetupServe();   // 一律對面發球
}
function oneNext(ok) {   // 這一球打完了（有沒有連著做到）
  const O = TEACH.one; if (ok) O.ok[O.k] = true; else if (++O.n < ONE_TRY) return; O.k++; O.n = 0;
}
// 每格一次（teachTick）；正在打的那幾下由 spkTick、settTick、blktTick、rectTick 管
function oneTick() {
  const T = TEACH, O = T.one; T.mv = null; if (!T.seen && $('game-loading').hidden) T.seen = performance.now();
  if (!VM.on || VM.phase === 'over') { oneEnd(); return false; }
  if (VM.phase === 'rally') { O.live = true; teachUi(''); if (T.ace > VM.t) teachAce(); return false; }
  if (O.live) { O.live = false; oneNext(O.hit); O.a = O.hit = false; T.ace = -1; }
  if (O.k > 1) { oneEnd(); return false; }
  if (VM.phase !== 'serve') { VM.srvTeam = 1; teachUi(''); return false; }
  if (RP.on) return false;
  if (O.seq !== VM.srvSeq) { O.seq = VM.srvSeq; VM.serveAt = Math.max(VM.serveAt, VM.t + 2.5); }   // 看得完那一句
  teachUi(O.k ? 'oneB' : 'oneA'); return false;
}
// 有人碰球了（trialSteer）
function oneSteer(b, id, kind) {
  const T = TEACH, O = T.one, team = vmTeamOf(id), s = vmSide(team), tc = VM.touch, n = kind === 'serve' ? 0 : tc.team === team && !tc.serve ? tc.n + 1 : 1, over = kind === 'serve' || n >= 3 || ['spike', 'tip', 'hit'].includes(kind); if (id === vmMe()) return;
  if (!O.k) {
    if (team && over) teachRecvBall(b, kind, { stage: 2, done: (r) => { O.a = r.ok; } });
    else if (!team && !over && O.a) teachSpikeBall(b, { stage: 2, glide: false, done: (r) => { T.plan = null; O.hit = r.ok; } });
  } else if (team && over) teachToMate(b, kind);
  else if (team) teachBlockBall(b, n, { stage: 2, done: (r) => { O.hit = O.a && r.ok; if (r.ok) T.ace = VM.t + 2.5; } });
  else if (!over && n === 1) teachSetBall(b, { stage: 2, done: (r) => { O.a = r.ok && r.mate; } });
  else if (over && O.a) teachFly(b, -s * 6, 0, BALL_R, 1.1);   // 隊友扣過去：對面接得起來，才有下一下可以攔
}
function oneEnd() {   // 打完了、按跳過、或試太多次：放手，同一場從 0：0 接著打
  const T = TEACH, O = T.one, ok = O.ok[0] && O.ok[1]; T.on = false; T.skip = true; T.plan = null; T.mv = null; VM.noScore = false; VM.steer = null; spkStop(); settStop(); blktStop(); rectStop(); T.clock.go(); teachRing(false); teachUi('');
  for (const [a, lv] of T.lv) if (lv == null) delete a.lv; else a.lv = lv;
  document.documentElement.classList.remove('tc-on'); if (window.__gym) window.__gym.one = [...O.ok];
  if (ok) { try { localStorage.setItem('vb.tutorial.one', '1'); } catch { /* 不能存就算了 */ } }
  if (VM.on && VM.phase !== 'over') { teachUi(ok ? 'oneOk' : 'oneGo'); T.endAt = performance.now() + 5000; }
}
