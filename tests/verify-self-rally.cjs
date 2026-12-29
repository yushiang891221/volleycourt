// 12-29 使用者「自己發自己接」：接到的一定是自己剛剛發的那一顆（四種發球、張數不同、擦網都一樣），沒進的不算、不會卡住，打完有結果
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { engine, constSource, source } = require('./tutorial-engine.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
function make(side = 1, rot = 37) {
  const f = engine(), c = f.c; c.state.items[0].rot = rot; c.uid = 0;
  const mesh = c.newBallMesh; c.newBallMesh = () => Object.assign(mesh(), { uuid: 'b' + ++c.uid });
  c.AVP.spikeHit = c.AVP.ready = {}; c.looks = []; c.makeAvatar = (col, ch, team, tj) => { c.looks.push([ch, tj]); return { g: new c.THREE.Group(), body: new c.THREE.Group() }; };
  c.myChar = () => 'ME'; c.readWornJersey = () => 'SHIRT'; c.avSetPose = () => ({}); c._rpP = [0, 0, 0, 0, 0]; c.RPZ = { on: false }; c.rpzMark = () => {};
  // 錄影那一格：跟 recFrame 同樣的格式（球在手上＝第 5 欄 1）
  c.recFrame = (t, id) => { const b = c.balls.map((q) => [id(q.m), q.m.position.x, q.m.position.y, q.m.position.z, 0]); for (const s of [c.walk.serve, c.walk.jserve]) if (s && s.ball && !s.hit) b.push([id(s.ball), s.ball.position.x, s.ball.position.y, s.ball.position.z, 1]); return { t, b, p: [['me', c.walk.x, c.walk.z, c.camera.position.y - c.EYE, c.walk.yaw, 0, '', '', null, 0]] }; };
  for (const n of ['rpFrameIdx', 'rpManAt', 'vbMarkSet']) vm.runInContext(source(n), c);
  vm.runInContext('this.world_=BALL_WORLD;this.self_=SELF;', c);
  c.window.VBTutorial = { active: true, emit() {} };
  [c.walk.x, c.walk.z] = c.toWorldOf(c.state.items[0], side * 5, 0);
  const T = c.coach, step = (dt = 1 / 60, go) => f.tick(dt, () => { if (go) go(); T.frame(); vm.runInContext('selfRec', c)(c.performance.now()); });
  return { f, c, T, step };
}
const loc = (c, p) => c.toLocalOf(c.coach.court, p.x ?? p[0], p.z ?? p[1]);
// 發一顆：把真的 serveLaunch 叫起來（球種、飄、上旋都照遊戲），記這顆球每一刻在哪
function serve(g, type, to, track) {
  const { c, T, step } = g; let n = 0; while (!c.walk.hold && n++ < 900) step(); assert(c.walk.hold, '有給球');
  const m = c.walk.hold; c.camera.remove?.(m); c.walk.hold = null; const p = T.world(9.2, 0.4, type[0] === 'j' ? 3.2 : 2.5); m.position.copy(p); const t = T.world(-to[0], to[1]);
  c.walk.serve = { t: 0, type, ball: m, hit: true }; c.vbServeAim = () => ({ tx: t.x, tz: t.z, court: T.court, sg: T.sg });
  let fired = false; step(1 / 60, () => { if (!fired) { fired = true; c.serveLaunch(m, p, type, 0.9, { tx: t.x, tz: t.z, court: T.court, sg: T.sg }, 0.8); c.walk.serve = null; } });
  const b = T.ball; assert(b && b.m === m, '這一顆有記到'); if (track) { const o = fly(g, b, 1 / 60); track.push(...o); track.end = o.end; for (let i = 0; i < 10; i++) step(); } else for (let i = 0; i < 400 && !T.settled; i++) step();
}
// 每 0.025 秒記一次位置，記到落地
function fly(g, b, dt) { const out = [], t0 = g.c.performance.now(); let next = 25; for (let i = 0; i < 1200 && !b.floorHit; i++) { const q = b.m.position.clone(), a = g.c.performance.now(); g.step(dt); const e = g.c.performance.now(); while (next <= e - t0 && !b.floorHit) { const k = (t0 + next - a) / (e - a); out.push(q.clone().lerp(b.m.position, k)); next += 25; } } out.end = b.floorHit; return out; }
// 離原本那條路線多遠（不管早一格晚一格，只比球走過的地方）
function offLine(q, L) { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const d = L[i + 1].clone().sub(L[i]), l = d.lengthSq() || 1, r = q.clone().sub(L[i]), k = Math.max(-0.5, Math.min(1.5, (r.x * d.x + r.y * d.y + r.z * d.z) / l)); m = Math.min(m, q.distanceTo(L[i].clone().addScaledVector(d, k))); } return m; }
const toNet = (c, b) => Math.abs(loc(c, b.m.position)[0]) < 0.35;
const waitBall = (g, old, dt = 1 / 60) => { for (let i = 0; i < 2400; i++) { if (g.T.ball && g.T.ball !== old && g.T.drill.own.fly) return g.T.ball; g.step(dt); } assert.fail('對面沒有把球發過來'); };

// ---- 五顆都不同種：到對面接到的每一顆都是自己發的那一顆；張數變一半路線也一樣
for (const side of [1, -1]) for (const dt of [1 / 60, 1 / 30]) {
  const g = make(side), { c, T } = g; assert(T.startDrill('own')); const S = T.drill.own, kinds = ['std', 'float', 'jump', 'jfloat', 'float'], mine = [];
  assert.equal(T.drillInfo().k, '發球'); assert.equal(T.drillInfo().n, 1);
  for (let i = 0; i < 5; i++) { const tr = []; serve(g, kinds[i], [6 + (i % 3) * 0.7, (i - 2) * 1.2], tr); mine.push(tr); assert(tr.end, '有落地'); for (let k = 0; k < 5; k++) g.step(); }
  assert.equal(S.got[0].length, 5, '五顆都算'); assert(S.km > 40, '有記發球時速');
  for (let i = 0; i < 200 && S.st === 0; i++) g.step(); assert.equal(S.st, 1, '自動換到接球'); assert.equal(T.drillInfo().k, '接自己發的球'); assert.equal(T.drill.mode, 'srecv', '落點圈、接球鍵跟接發球一樣');
  assert(loc(c, c.walk)[0] * side < -5, '站到對面'); assert.deepEqual(c.looks.at(-1), ['ME', 'SHIRT'], '對面的人穿自己的造型和球衣');
  assert(loc(c, S.av.g.position)[0] * side > 5, '發球的人站在自己剛剛發球的地方');
  let last = null, worst = 0;
  for (let i = 0; i < 5; i++) {
    let held = false; for (let n = 0; n < 2400 && !(T.ball && T.ball !== last && S.fly); n++) { g.step(dt); held ||= S.hand.visible; }
    const b = last = T.ball; assert(b && S.fly, '第 ' + (i + 1) + ' 顆有發過來'); assert.equal(!!b.float, kinds[i].includes('float')); assert.equal(!!b.acc, kinds[i] === 'jump');
    assert(b.serve && !b.lk, '算發球（上手接、落點圈照比賽的規則）');
    const back = fly(g, b, dt); assert(Math.abs(back.length - mine[i].length) <= 2, '飛的時間一樣');
    for (const q of back.slice(0, -1)) worst = Math.max(worst, offLine(q, mine[i])); worst = Math.max(worst, Math.hypot(back.end[0] - mine[i].end[0], back.end[1] - mine[i].end[1]));
    T.event('recv', {}, b); /* 已經落地：不算 */ if (S.fly) S.fly.ok = true;   /* 讓它往下一顆走 */
  }
  assert(worst < 0.06, `路線一樣，最多差 ${(worst * 100).toFixed(1)} 公分`); g.worst = worst; console.log(`  場地 ${side > 0 ? '左' : '右'}、每秒 ${Math.round(1 / dt)} 張：路線最多差 ${(worst * 100).toFixed(1)} 公分`);
  for (let i = 0; i < 200 && S.st === 1; i++) g.step(); assert.equal(S.hits[1], 5);
  T.stop(); assert.equal(c.balls.length, 0); assert.equal(T.objects.length, 0); assert.equal(c.self_.S, null);
}
// ---- 擦網：第一次擲到幾，再打一次也是幾
{
  const g = make(1, 0), { c, T } = g; let k = 0; const dice = [0.9, 0.8, 0.1, 0.2]; c.vbNetRoll = () => dice[k++ % 4]; T.startDrill('own'); const S = T.drill.own;
  S.roll = { list: [] }; assert.deepEqual([c.world_.netRoll(1), c.world_.netRoll(2)], [0.9, 0.8]); const list = S.roll.list;
  S.roll = { play: true, list, i: 0 }; assert.deepEqual([c.world_.netRoll(1), c.world_.netRoll(2)], [0.9, 0.8]); assert.equal(k, 2, '重打時不再擲'); T.stop(); assert.equal(c.world_.netRoll(1), 0.1, '離開後照舊');
}
// ---- 沒進的不算；同一顆連三次沒進換下一顆；全部掛網也不會卡住，而且發得過來
{
  const g = make(), { c, T } = g; T.startDrill('own'); const S = T.drill.own;
  serve(g, 'std', [12, 0]); assert.equal(S.got[0].length, 0, '出界不算'); assert.equal(T.drillInfo().n, 1); serve(g, 'std', [6, 0]); assert.equal(S.got[0].length, 1); assert.equal(T.drillInfo().n, 2);
  for (let i = 0; i < 12; i++) serve(g, 'std', [12, 0]); assert.equal(S.i, 5); for (let i = 0; i < 200 && S.st === 0; i++) g.step();
  assert.equal(S.got[0].length, 5, '用自己發進的補滿'); assert(S.got[0].every((r) => r === S.got[0][0])); T.stop();
  const h = make(), H = h.T; H.startDrill('own'); const real = h.c.serveVel; h.c.serveVel = (p, x, z) => { const v = real(p, x, z, 13, 9.8, H.court, H.sg); return v.multiplyScalar(0.3); };
  for (let i = 0; i < 15; i++) serve(h, 'std', [6, 0]); h.c.serveVel = real; for (let i = 0; i < 300 && H.drill.own.st === 0; i++) h.step();
  const b = waitBall(h); fly(h, b, 1 / 60); assert(loc(h.c, b.floorHit)[0] < 0, '全部掛網：改一顆過得去的'); H.stop();
}
// ---- 接起來才往下；接飛的不算、同一顆再來一次；三次都沒接到換下一顆，最後結果照實
{
  const g = make(), { c, T } = g; T.startDrill('own'); const S = T.drill.own; for (let i = 0; i < 5; i++) serve(g, 'std', [6.5, 0]);
  let b = null; const hit = (v) => { b = waitBall(g, b); for (let i = 0; i < 400 && !(b.m.position.y < 1 && b.v.y < 0) && !b.floorHit; i++) g.step(); if (v) { const w = T.world(v[0], v[1]).sub(T.world(6, 0)); c.vbLaunch(b, b.m.position.clone(), w.setY(v[2]), 'bump'); T.event('recv', {}, b); } for (let i = 0; i < 400 && S.fly; i++) g.step(); };
  hit([5, 0, 7]); assert.equal(S.i, 1, '接得到、舉得到'); hit([25, 0, 5]); assert.equal(S.i, 1, '接飛了：不算'); assert.equal(S.tries, 1); hit([5, 0, 7]); assert.equal(S.i, 2, '同一顆再來一次就接起來了');
  for (let k = 0; k < 9; k++) hit(null); for (let i = 0; i < 200 && S.st === 1; i++) g.step(); assert.equal(S.hits[1], 2, '沒接到不會卡住、照實算'); assert.equal(S.got[1].length, 5, '舉的那段用接起來的兩顆補滿'); T.stop();
}
// ---- 五段走完：舉的是自己接的、扣的是自己舉的、攔的是自己扣的；每段站對邊；全部沒碰到也走得完
for (const side of [1, -1]) for (const lazy of [false, true]) {
  const g = make(side), { c, T } = g; T.startDrill('own'); const S = T.drill.own; for (let i = 0; i < 5; i++) serve(g, 'std', [6.5, i - 2]);
  const from = [], at = (x, z, y = 0) => T.world(x, z, y), arc = (p, to, s) => new c.THREE.Vector3((to.x - p.x) / s, (to.y - p.y) / s + 4.9 * s, (to.z - p.z) / s), names = [];
  let b = null; const NAME = ['', '接自己發的球', '舉自己接的球', '扣自己舉的球', '攔自己扣的球'], KIND = ['', 'bump', 'set', 'spike'], n0 = c.performance.now();
  while (!S.done) {
    assert(c.performance.now() - n0 < 900000, '走得完'); for (let i = 0; i < 2400 && !S.done && !(S.fly && T.ball !== b); i++) g.step(); if (S.done) break;
    b = T.ball; const k = S.st, r = S.got[k - 1][S.i]; if (!names.includes(k)) { names.push(k); assert.equal(T.drillInfo().k, NAME[k]); assert.equal(Math.sign(loc(c, c.walk)[0]), k === 4 ? side : -side, NAME[k] + '：站對邊'); assert.equal(T.sg, k === 4 ? side : -side); }
    if (k === 2 && S.i === 0) { const cx = c.walk.x + Math.sin(c.walk.yaw) * 3.5, cz = c.walk.z + Math.cos(c.walk.yaw) * 3.5, see = Math.atan2(cx - S.av.g.position.x, cz - S.av.g.position.z) - c.walk.yaw; assert(Math.cos(see) > 0.7, '舉球那段看得到接球的自己（鏡頭在背後 3.5 m）'); }
    assert(b.m.position.distanceTo(r.p) < 0.6 && !b.mine, '球從自己剛剛碰球的地方出來'); assert.equal(b.lk || '', ['', 'bump', 'set', 'spike'][k - 1]);
    if (k === 3) assert.equal(c.VB.setSpot?.b, b, '扣自己舉的：有黃圈');
    if (!lazy) {
      const want = k === 1 ? 0.9 : k === 2 ? 2.2 : k === 3 ? 3 : 0; for (let i = 0; i < 600 && !b.floorHit && !(k === 4 ? toNet(c, b) : b.v.y < 0 && b.m.position.y < want); i++) g.step(); assert(!b.floorHit, NAME[k] + '：來得及碰到');
      const p = b.m.position.clone();
      if (k === 4) { c.vbLaunch(b, p, arc(p, at(-3, 0, 0.1), 0.6), 'block'); T.event('block', { kind: S.i === 2 ? 'soft' : 'stuff' }, b); }
      else { const v = k === 1 ? arc(p, at(1.8, 0, 2.1), 1.7) : k === 2 ? arc(p, at(1, 3, 2.95), 1.3) : c.vbShotVel(p, at(-5.5, 1).x, at(-5.5, 1).z, 20); c.vbLaunch(b, p, v, KIND[k]); T.event(['', 'recv', 'set', 'atk'][k], { km: 88 }, b); from[k] = v.clone(); }
    }
    for (let i = 0; i < 700 && S.fly; i++) g.step();
  }
  assert.deepEqual(names, [1, 2, 3, 4]); assert.equal(S.done.recv, lazy ? 0 : 5); assert.equal(S.done.block, lazy ? 0 : 4, '攔死才算'); assert.equal(S.done.spk, lazy ? 0 : 88); assert(S.done.km > 40); T.stop(); assert.equal(c.balls.length, 0);
}
// ---- 吊球不算最快扣球
{ const g = make(), { T } = g; T.startDrill('own'); const S = T.drill.own, b = { m: g.c.newBallMesh(), v: new g.c.THREE.Vector3(3, 3, 0) }; Object.assign(S, { st: 3, fly: { hit: 0 } }); T.ball = b; T.event('atk', { tip: true, km: 0 }, b); assert.equal(S.now.km, 0); S.fly.hit = 0; T.event('atk', { km: 91 }, b); assert.equal(S.now.km, 91); T.stop(); }
// ---- 只在這台跑；選單、牌子、三種語言都接上
const own = read('src/gym/game/13-z-self-rally.js'), tut = read('js/tutorial.js');
assert(!/NET\.tx|fetch\(|\.rpc\(|gameAccount|localStorage/.test(own.replace(/\/\/.*$/gm, '')), '不連線、不讀資料庫');
assert(!/SELF_STAGE|selfLaunch/.test(read('server/match/game-core.mjs')), '只是練習，不進台北伺服器的程式');
assert(/own: \['自己發自己接', 'own'\]/.test(tut) && fs.existsSync(path.join(__dirname, '../assets/img/practice/own.webp')));
for (const l of ['en', 'ja']) for (const k of ['自己發自己接', '接自己發的球', '舉自己接的球', '扣自己舉的球', '攔自己扣的球', '發球', '最快發球', '最快扣球', '接起來', '攔死', '再挑戰', '換練習']) assert(read(`js/i18n/${l}.js`).includes(`"${k}":`), l + ' 少翻 ' + k);
console.log('PASS 自己發自己接：重打的是同一顆、沒進不算、不會卡住、打完有結果');
