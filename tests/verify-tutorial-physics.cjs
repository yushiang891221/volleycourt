const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');const {engine,Vector,source,Object3D}=require('./tutorial-engine.cjs');
const { blockBot } = require('./block-bot.cjs');
// Protocol-2 authority uses the actual swept-collision engine, not just the receiver sampler.
{
  const sync = require('../js/match-sync.js');
  for (const fps of [30, 60, 144]) {
    const { c } = engine(); c.state.items = []; c.vmTrailPush = () => {};
    const b = { m: c.newBallMesh(), v: new Vector(12, 4, -3), acc: new Vector(0, -4.5, 0), rest: 0, room: true };
    b.m.position.set(0, 8, 0); c.balls.push(b); Object.assign(c.VM, { on: true, host: true, wire: {}, ball: b });
    const steps = Math.round(fps * .4), dt = .4 / steps;
    for (let i = 0; i < steps; i++) c.updateBalls(dt);
    const expected = sync.sample({ p: [0,8,0], v: [12,4,-3], a: [0,-4.5,0] }, .4 * c.VB.ts);
    assert(b.m.position.distanceTo(new Vector(...expected.p)) < 1e-8, 'authority and receiver agree at ' + fps + ' FPS');
    b.m.position.set(0, .15, 0); b.v.set(1, -10, 0); c.updateBalls(.05);
    assert(b.floorHit); assert(Math.abs(b.floorHit[0]) < 0.2); assert(b.v.y > 0, '落地後照常彈起來，不再停在落點');   /* 2026-11-15 使用者要求 */
    { const first = b.floorHit.slice(); c.updateBalls(.1); c.updateBalls(.1); assert.deepEqual(b.floorHit, first, '彈跳之後，判分用的第一次落點不變'); }
  }
  const { c } = engine(); c.vmTrailPush = () => {}; c.VB.ts = 1;
  c.state.items = [{ id: 'net', type: 'vb', x: 0, z: 0, rot: 0 }];
  const b = { m: c.newBallMesh(), v: new Vector(-40, 0, 0), rest: 0, room: true, wireCatchup: .2 };
  b.m.position.set(1, 2, 0); c.balls.push(b); Object.assign(c.VM, { on: true, host: true, wire: {}, ball: b });
  c.NET.ownBall = true; c.updateBalls(1 / 60);
  assert(b.m.position.x > 0 && b.v.x >= 0, 'fast remote spike catch-up must sweep through net collision');
  console.log('PASS 新同步：實際主機物理與客戶端球路一致、落地停球、延遲快扣不穿網');
}

const game = engine(), { c, api, walk, tick, until, advance } = game;
{ // 12-27 使用者「練習模式專項挑戰的時候為什麼要先拋球再舉 直接舉啊」：攻擊挑戰一出手就是舉球，不先往上拋；球照樣到擊球點
  const src = require('fs').readFileSync(require('path').join(__dirname, '../src/gym/game/13-match-6v6.js'), 'utf8');
  assert(/if \(d\.ch\) \{ this\.drillSet\(ball, from, now\); return; \}/.test(src), '挑戰直接舉'); assert(/handSet\(\) \{ const d = this\.drill; return !!\(d && d\.ch && d\.mode === 'atk'\); \}/.test(src), '只有攻擊挑戰改，自由練習的一傳照舊');
  console.log('PASS 攻擊挑戰：舉球員直接舉');
}
for (const mode of ['atk', 'set', 'block', 'defense']) {
  const sim = engine(), env = sim.c, coach = env.coach;
  env.THREE.BoxGeometry = env.THREE.RingGeometry;
  env.THREE.MeshStandardMaterial = env.THREE.MeshBasicMaterial;
  env.makeAvatar = () => {
    const g = new Object3D(), hand = new Object3D();
    g.add(hand); hand.position.y = 1.2;
    hand.getWorldPosition = v => v.copy(hand.position).add(g.position);
    return { g, hands: [hand] };
  };
  assert(coach.startDrill(mode, '1-high', 3));
  sim.setTime(2000); coach.frame();
  const first = coach.ball;
  assert(first);
  if (mode === 'block' || mode === 'defense') {
    assert.equal(coach.drill.hitters.length, 3);
    for (let i = 0; i < 200 && first.lk !== 'spike'; i++) {
      sim.tick(); coach.frame();
    }
    assert.equal(first.lk, 'spike', mode);
  }
  if (mode === 'atk') {
    assert(coach.drill.feeder);
    assert.equal(first.lk, 'bump');
    assert.equal(coach.drill.awaitingSet, true);
    for (let i = 0; i < 200 && first.lk !== 'set'; i++) {
      sim.tick(); coach.frame();
    }
    assert.equal(first.lk, 'set', '後中拋球到舉球手才舉球');
    assert.equal(coach.drill.awaitingSet, false);
    first.floorHit = [0,0];
  }
  else coach.event(({ set: 'set', block: 'block', defense: 'recv' })[mode], {}, first);
  coach.frame();
  const due = coach.next; assert(Number.isFinite(due));
  sim.setTime(due-1); coach.frame(); assert.equal(coach.ball, first);
  sim.setTime(due+1); coach.frame(); assert.notEqual(coach.ball, first);
  assert.equal(env.balls.length, 1);
  if (mode === 'atk') {
    for (const lane of [-3.5, 0, 2]) {
      coach.stop();
      assert(coach.startDrill('atk', '2-quick', 3));
      sim.setTime(coach.next + 1); coach.frame();
      const quickBall = coach.ball;
      // Move after the back-row toss: choose the target at setter contact.
      const player = coach.world(1.2, lane);
      sim.walk.x = player.x; sim.walk.z = player.z;
      for (let i = 0; i < 200 && quickBall.lk !== 'set'; i++) { sim.tick(); coach.frame(); }
      assert.equal(quickBall.lk, 'set');
      const expected = coach.world(1.1, 0);
      assert(Math.abs(env.VB.setSpot.x - expected.x) < 1e-6);
      assert(Math.abs(env.VB.setSpot.z - expected.z) < 1e-6, '自由練習的固定球路：快攻固定在網前中間，人站哪都一樣（12-29 使用者「應該是要寫固定球路」）');
      // 挑戰照舊：快攻看玩家在哪就舉到哪
      const ch = coach.world(1.1, lane); coach.drill.ch = {}; coach.drillSet(quickBall, quickBall.m.position.clone(), 0); coach.drill.ch = null;
      assert(Math.abs(env.VB.setSpot.x - ch.x) < 1e-6 && Math.abs(env.VB.setSpot.z - ch.z) < 1e-6, '挑戰的快攻依觸球時玩家位置舉球');
    }
  }
  coach.stop(); assert.equal(env.balls.length, 0); assert.equal(coach.objects.length, 0);
}
console.log('PASS 四種專項餵球、攻擊手扣球、回合間隔與結束清場');
for (const speed of [.55, .7, 1]) for (const side of [-1, 1]) for (const rotation of [0, 37, 90]) {
  const test = engine(), g = test.c, w = test.walk;
  g.VB.ts = speed; g.state.items[0].rot = rotation;
  [w.x, w.z] = g.toWorldOf(g.state.items[0], side * 2, 0);
  test.api.start('block');
  const bot = blockBot(test);   // 12-28 教練真的助跑、跳起來扣；第一步停三次
  test.until(() => test.api.view().reps > 0, () => bot.step(null), 900); assert.deepEqual(bot.seen, ['go!', 'jump!', 'move!']);
  test.api.stop(); assert.equal(g.balls.length, 0);
}

console.log('PASS block contacts: three ball speeds, both court sides and three rotations');
