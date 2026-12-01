// 第一球從標誌桿外側飛到對面：可以追過去，從同一側的標誌桿外側救回來（2026-12-01 使用者要求，照正式規則）
// 1. 規則：engine/rules.js 的 judgeCross／judgeTouch 每一種情況
// 2. 實際比賽（伺服器用的比賽核心）：把第一球打到標誌桿外側，電腦要追過去、合法救回來，而且不踩進對方球場
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), url = require('node:url');
const root = path.resolve(__dirname, '..'), load = (f) => import(url.pathToFileURL(path.join(root, f)).href);
(async () => {
  const { FAULT, judgeCross, judgeTouch, scorePoint } = await load('engine/rules.js');
  const M = (touch, ext = null) => ({ phase: 'rally', six: true, sc: [0, 0], sets: [0, 0], to: 25, bestOf: 1, srvTeam: 0, touch, ext });
  const cross = (m, o) => judgeCross(m, { from: 0, out: 1, under: false, canSave: true, ...o }), first = () => ({ team: 0, n: 1, last: 'a' });
  let m = M(first());
  assert.deepEqual(cross(m), { ext: true }); assert.deepEqual(m.ext, { team: 0, out: 1 });
  assert.deepEqual(cross(M({ team: 0, n: 0, last: 'a', blk: true })), { ext: true }, '攔網不算一次擊球：可以救');
  assert.equal(cross(M({ team: 0, n: 2, last: 'a' })).fault, FAULT.OUTSIDE, '第二球飛出去：第三球只能打回自己這邊，直接失分');
  assert.equal(cross(M({ team: 0, n: 3, last: 'a' })).fault, FAULT.OUTSIDE, '第三球');
  assert.equal(cross(M({ team: 0, n: 3, last: 'a', serve: true })).fault, FAULT.OUTSIDE, '發球');
  assert.equal(cross(M(first()), { canSave: false }).fault, FAULT.OUTSIDE, '沒有隊友可以救');
  assert.equal(cross(M(first()), { from: 1 }).loser, 1, '最後碰球的不是這一隊');
  assert.equal(cross(M(first()), { under: true }).fault, FAULT.UNDER);
  assert.deepEqual(cross(M(first()), { out: 0 }), {}, '兩根標誌桿中間：正常過網');
  // 回來
  assert.deepEqual(cross(m, { from: 1 }), { back: true }); assert.equal(m.ext, null);
  for (const out of [0, -1]) { const r = cross(M(first(), { team: 0, out: 1 }), { from: 1, out }); assert.equal(r.fault, FAULT.EXT_BACK); assert.equal(r.loser, 0); }
  assert.deepEqual(cross(M(first(), { team: 0, out: 1 }), { from: 1, under: true }), { fault: FAULT.UNDER, loser: 0 });
  // 碰球
  m = M(first(), { team: 0, out: 1 });
  assert.deepEqual(judgeTouch(m, { team: 1, id: 'x', kind: 'bump' }), { fault: FAULT.EXT_TOUCH, loser: 1 });
  m = M(first(), { team: 0, out: 1 });
  assert.equal(judgeTouch(m, { team: 0, id: 'a', kind: 'bump' }).fault, FAULT.DOUBLE, '同一個人不能連續碰');
  m = M(first(), { team: 0, out: 1 });
  assert.equal(judgeTouch(m, { team: 0, id: 'b', kind: 'bump' }).ok, true); assert.equal(m.touch.n, 2); assert(m.ext, '碰到還不算救回來，要過網');
  assert.deepEqual(cross(m, { from: 1 }), { back: true });
  assert.equal(judgeTouch(m, { team: 0, id: 'c', kind: 'spike' }).ok, true, '救回來還有第三球'); assert.equal(m.touch.n, 3);
  assert.equal(cross(m).fault, FAULT.OUTSIDE, '第三球又從外側過去');
  m = M(first(), { team: 0, out: 1 });
  judgeTouch(m, { team: 0, id: 'b', kind: 'bump', ownSide: true }); assert.equal(m.ext, null, '連線晚到：球過網前就碰到了，不算救球');
  m = M(first(), { team: 0, out: 1 }); scorePoint(m, 1); assert.equal(m.ext, null, '死球要清掉');
  console.log('PASS 救標誌桿外側的球：規則');

  // ---- 比賽核心
  const { createGameCore } = await load('server/match/game-core.mjs');
  const venue = fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8');
  const realRandom = Math.random;
  function play({ six, seed, side, hit, mate = false }) {
    let s = seed, clock = 100000; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const said = [], g = createGameCore({ env: { performance: { now: () => clock } }, vmSay: (t) => said.push(t) });
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    const c = g.state.items.find(i => i.type === 'vb');
    if (six) g.vm6Start(c, -1, {}, [Array(6).fill(null), Array(6).fill(null)]); else g.vmStart(c, -1, null, [], [[null, null], [null, null]]);
    const V = g.VM, a = (c.rot * Math.PI) / 180, C = Math.cos(a), S = Math.sin(a);
    const toL = (x, z) => [(x - c.x) * C - (z - c.z) * S, (x - c.x) * S + (z - c.z) * C], dirW = (x, z) => [x * C + z * S, -x * S + z * C];
    const tick = () => { clock += 1000 / 60; g.step(1 / 60); };
    for (let i = 0; i < 60 * 60 && !(V.phase === 'rally' && V.touch.n === 1 && !V.touch.serve); i++) tick();
    assert(V.phase === 'rally' && V.touch.n === 1, '要先打到第一球');
    // 把第一球換成接歪的球：從自己這邊 hit.x、hit.z 飛到對面 hit.tx、hit.tz
    const team = V.touch.team, sd = team === 0 ? V.sg : -V.sg, b = V.ball, T = hit.T;
    const [px, pz] = dirW(sd * hit.x, side * hit.z), [vx, vz] = dirW((-sd * hit.tx - sd * hit.x) / T, (side * hit.tz - side * hit.z) / T);
    b.m.position.set(c.x + px, 1, c.z + pz); b.v.set(vx, 4.9 * T, vz); b.acc = b.float = null;
    const R = { team, ext: false, touched: false, saved: false, foul: 0, home: true, maxJump: 0, said };
    const prev = new Map([...V.ai.values()].map(q => [q.id, [q.x, q.z]]));
    for (let i = 0; i < 60 * 9 && V.phase === 'rally' && !(R.saved && V.touch.n >= 3); i++) {
      const was = V.ext;
      if (mate && V.ext && V.touch.n === 1 && b.v.y < 0 && b.m.position.y < 1.9) {   // 真人隊友也追過去，比電腦早一步把球墊回來（電腦就在旁邊，不能在對面又打一下）
        const ch = V.extCh.id, other = V.team[team].find(id => id !== ch && id !== V.touch.last) || V.touch.last;
        const [lx, lz] = toL(b.m.position.x, b.m.position.z), [ux, uz] = dirW((sd * 1.5 - lx) / 1.6, (side * 6.2 - lz) / 1.6);
        R.chaserOver = V.ai.get(ch).x * sd < 0; V.touch.n = 2; V.touch.last = other; V.poss[team] = { stage: 2, passer: other, setter: other, attacker: ch };
        b.v.set(ux, 4.9 * 1.6 + 0.4, uz);
      }
      tick();
      if (V.ext) R.ext = true;
      if (R.ext && V.touch.team === team && V.touch.n === 2) R.touched = true;
      if (was && !V.ext && V.phase === 'rally') { R.saved = true; const [lx, lz] = toL(b.m.position.x, b.m.position.z); assert(lx * sd > 0 && lz * side > 4.5, '要從同一側的標誌桿外側回來'); }
      for (const q of V.ai.values()) {
        const p = prev.get(q.id), qs = (q.team === 0 ? V.sg : -V.sg); R.maxJump = Math.max(R.maxJump, Math.hypot(q.x - p[0], q.z - p[1])); prev.set(q.id, [q.x, q.z]);
        if (q.x * qs < -0.2 && Math.abs(q.z) < 4.5 && Math.abs(q.x) < 9) R.foul++;
      }
    }
    R.third = V.touch.team === team && V.touch.n >= 3; R.why = said.at(-1);
    for (let i = 0; i < 60 * 8; i++) tick();
    R.home = [...V.ai.values()].every(q => q.x * (q.team === 0 ? V.sg : -V.sg) > 0);
    return R;
  }
  try {
    for (const six of [true, false]) {
      let n = 0, ext = 0, touched = 0, saved = 0, third = 0; const whys = {};
      for (const side of [1, -1]) for (let k = 0; k < 10; k++) {
        const r = play({ six, seed: 1000 + k * 37, side, hit: { x: 3, z: 4, tx: 2 + (k % 3) * 0.6, tz: 6.4 + (k % 2) * 0.5, T: 2.2 } });
        n++; ext += r.ext; touched += r.touched; saved += r.saved; third += r.third; whys[r.why] = (whys[r.why] || 0) + 1;
        assert.equal(r.foul, 0, '追球的電腦不能踩進對方球場'); assert(r.maxJump < 0.45, `電腦不能瞬間移動（一格最多 ${r.maxJump.toFixed(2)} m）`); assert(r.home, '救完要回到自己這邊');
      }
      if (process.argv.includes('-v')) console.log({ six, n, ext, touched, saved, third, whys });
      assert.equal(ext, n, '第一球從標誌桿外側過去：要開始救球，不能直接判失分');
      assert(saved >= n * 0.5, `慢的高球，電腦至少要救回一半（${saved}／${n}）`);
      // 真人和電腦一起追過去：真人先碰到第二球，電腦要等球回來才能打第三球
      let over = 0; for (const side of [1, -1]) for (let k = 0; k < 5; k++) {
        const r = play({ six, seed: 300 + k * 41, side, mate: true, hit: { x: 3, z: 4, tx: 2, tz: 6.4, T: 2.2 } });
        over += !!r.chaserOver; assert(r.saved, `真人救起來後，電腦不能在對面把第三球打掉（第 ${k} 次，側 ${side}）`);
      }
      assert(over >= 3, `電腦也要真的追到對面才測得到（${over}）`);
      // 追不到的球：照樣失分，而且是沒救到的那一隊輸
      const far = play({ six, seed: 5, side: 1, hit: { x: 3, z: 6, tx: 8, tz: 7.4, T: 0.9 } });
      assert(far.ext && !far.saved, '又遠又快的球追不到'); assert(far.said.some(t => t.includes('沒救回來')), '要說明是沒救回來：' + far.said.slice(-3).join('／'));
      console.log(`PASS ${six ? '6 對 6' : '2 對 2'} 電腦救標誌桿外側的球：${n} 次救回 ${saved} 次，有打出第三球 ${third} 次`);
    }
  } finally { Math.random = realRandom; }
})().catch(e => { console.error(e); process.exit(1); });
