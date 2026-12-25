'use strict';
// 電腦在網前接重扣、舉球要面向球（12-25 使用者「很誇張地站在一米直接不攔網把我們扣在三米內的球接起來」「電腦舉球的時候都不用像我們玩家要面向球」）
//   1 真人從網前扣球，從站在離網 0.8 公尺的電腦身邊飛過：0.6 秒內接不起來（以前 0.2 秒內就背舉起來）；擦到網子變慢的球，1 秒後接到是正常的
//   2 同一球換成電腦站在離網 6 公尺、球往他那邊打：照樣接得到（後排防守不能一起變不見）
//   3 對面真人在網前亂跳（球沒有要給他）：不跟著跳；真的跳起來打才跳（12-25 使用者「玩家隨便去前面跳一下電腦就被騙走了」）
//   4 沒面向球、邊跑邊舉：舉得比較散；站好面向球：跟以前一樣準
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), os = require('node:os'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), DT = 1 / 60, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-dig-')), OLD = process.env.OLD_AI;   // OLD_AI＝舊的 ai.js：確認這支檢查抓得到以前的問題
(async () => {
  const url = (q) => pathToFileURL(path.join(root, q)).href, src = fs.readFileSync(OLD || path.join(root, 'engine/ai.js'), 'utf8'), hook = '  return { vmProSetter, vmAiServe'; assert.equal(src.split(hook).length, 2);
  fs.writeFileSync(path.join(tmp, 'ai.mjs'), src.replace(hook, `  globalThis.__t = { ${OLD ? '' : 'rush: vmSetRush, yaw: AI_YAW, '}touch: vmAiTouch };\n` + hook).replace(/from '\.\//g, `from '${url('engine')}/`));
  const three = ['server/node_modules', 'node_modules'].map((d) => d + '/three/build/three.module.js').find((q) => fs.existsSync(path.join(root, q))), core = fs.readFileSync(path.join(root, 'server/match/game-core.mjs'), 'utf8');
  fs.writeFileSync(path.join(tmp, 'core.mjs'), core.replace("from 'three'", `from '${url(three)}'`).replace("'../../engine/ai.js'", "'./ai.mjs'").replace(/from '\.\.\/\.\.\//g, `from '${url('')}/`).replace(/new URL\('\.\.\/\.\.\/([^']+)', import\.meta\.url\)/g, (m, q) => `new URL('${url(q)}')`).replace('return { GAME_RNG,', 'return { X: { newBallMesh, ballsGroup, vmLv }, GAME_RNG,'));
  const { createGameCore } = await import(pathToFileURL(path.join(tmp, 'core.mjs')).href), THREE = await import(url(three)), venue = fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8');
  // 真人在第 0 隊，第三下從離網 0.8 公尺、2.95 公尺高扣過去；電腦（第 1 隊第一個）先擺在 at 公尺
  function spike(seed, lv, at, land, spd, side) {
    let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.NET.peers.set('hum', { x: 0, z: 0, y: 0, ball: null, pose: 0 }); g.vmApplyRoomRules({ lv, to: 15, bestOf: 1 });
    g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [['hum', null], [null, null]]); const V = g.VM, s0 = g.vmSide(0), s1 = g.vmSide(1), P = g.NET.peers.get('hum');
    [P.x, P.z] = g.vmW(s0 * 1.2, 0); P.last = { x: P.x, z: P.z }; const [d, e] = V.team[1].map((id) => V.ai.get(id));
    for (let i = 0; i < 5; i++) { clock += 1000 / 60; g.step(DT); }
    const m = g.X.newBallMesh(), b = { m, v: new THREE.Vector3(), rest: 0 }; m.userData.ball = b; g.X.ballsGroup.add(m); g.balls.length = 0; g.balls.push(b);
    const [bx, bz] = g.vmW(s0 * 0.8, 0); m.position.set(bx, 2.95, bz); V.phase = 'rally'; V.ball = b; V.touch = { team: 0, n: 2, last: V.team[0][1] }; V.poss = [null, null];
    for (const [a, x, z] of [[d, at, side], [e, 6.5, 3.5]]) { a.x = a.tx = s1 * x; a.z = a.tz = z; a.vx = a.vz = a.y = a.vy = 0; a.blk = null; a.srvPlan = null; a.reactAt = V.t + g.X.vmLv(a).react; }   // 球過來以前一直是「現在＋反應時間」
    const [tx, tz] = g.vmW(s1 * land, 0), D = Math.hypot(tx - bx, tz - bz), T = D / spd, v = new THREE.Vector3((tx - bx) / T, (0.1 - 2.95) / T + 4.9 * T, (tz - bz) / T);
    g.vbLaunch(b, m.position.clone(), v, 'spike', 0.9, false, 'hum'); g.vmOnTouch(b, 'hum', 'spike'); const T0 = V.touch; assert(T0.team === 0 && T0.n === 3, '真人那一下沒算到');
    for (let i = 0; i < 120 && V.phase === 'rally'; i++) { clock += 1000 / 60; g.step(DT); if (V.touch !== T0) return V.touch.team === 1 && V.touch.last === d.id ? (i + 1) * DT : -1; }
    return 0;   // 落地了
  }
  const rate = (lv, at, land, spd, side = 0, max = 9) => { let n = 0; for (let s = 1; s <= 12; s++) { const t = spike(s * 7919, lv, at, land, spd, side); if (t > 0 && t < max) n++; } return n; };
  for (const lv of [1, 3, 5]) { const near = [2.9, 4, 5].reduce((q, l) => q + [12, 20].reduce((w, v) => w + rate(lv, 0.8, l, v, 0.6, 0.6), 0), 0), far = rate(lv, 6, 6.2, 20); console.log(`強度 ${lv}：離網 0.8 公尺接起從身邊飛過的扣球 ${near}/72、離網 6 公尺接起打向他的球 ${far}/12`); if (!process.env.SHOW) { assert.equal(near, 0, `強度 ${lv} 的電腦站在網前，不該接得起從身邊飛過的扣球`); assert(far >= 8, `強度 ${lv} 的電腦在後排接不到打向他的球（${far}/12）`); } }
  // ---- 3 對面真人亂跳：球沒有要給他，網前的電腦不能跟著跳；真的跳起來打，電腦要跳
  //   kind：pass＝隊友剛接起來、球往舉球員飛，真人在 3 公尺外的網前跳；other＝球舉去另一邊，真人在中間跳；early＝球要給他，但他一舉就跳、球到的時候早就落地；real＝球真的到他手上
  function fake(seed, lv, kind) {
    let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.NET.peers.set('hum', { x: 0, z: 0, y: 0, ball: null, pose: 0 }); g.vmApplyRoomRules({ lv, to: 15, bestOf: 1 });
    g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [['hum', null], [null, null]]); const V = g.VM, s0 = g.vmSide(0), s1 = g.vmSide(1), P = g.NET.peers.get('hum'), mate = V.team[0][1], hz = kind === 'pass' ? 3 : kind === 'other' ? 0.3 : 3;
    [P.x, P.z] = g.vmW(s0 * 0.9, hz); P.last = { x: P.x, z: P.z }; for (let i = 0; i < 5; i++) { clock += 1000 / 60; g.step(DT); }
    const m = g.X.newBallMesh(), b = { m, v: new THREE.Vector3(), rest: 0 }; m.userData.ball = b; g.X.ballsGroup.add(m); g.balls.length = 0; g.balls.push(b); V.phase = 'rally'; V.ball = b;
    const [d, e] = V.team[1].map((id) => V.ai.get(id)), q = V.ai.get(mate), from = kind === 'pass' ? [4, 0, 2.6] : [1.2, 0, 2.3], to = kind === 'pass' ? [1.2, 0] : [0.9, 3], T = 1.1;   // 1.1 秒後到 2.9 公尺高
    for (const [a, x, z] of [[d, 0.6, kind === 'other' ? 0.3 : hz], [e, 6, 0]]) { a.x = a.tx = s1 * x; a.z = a.tz = z; a.vx = a.vz = a.y = a.vy = 0; a.blk = null; } q.x = s0 * (kind === 'pass' ? 4 : 1.2); q.z = 0;
    const [bx, bz] = g.vmW(s0 * from[0], from[1]), [tx, tz] = g.vmW(s0 * to[0], to[1]); m.position.set(bx, from[2], bz); b.v.set((tx - bx) / T, (2.9 - from[2]) / T + 4.9 * T, (tz - bz) / T);
    V.touch = { team: 0, n: kind === 'pass' ? 1 : 2, last: mate }; V.poss = [{ stage: kind === 'pass' ? 1 : 2, passer: mate, setter: mate, attacker: 'hum' }, null]; const T0 = V.touch;
    const up = kind === 'real' ? 0.68 : kind === 'pass' ? 0.6 : kind === 'early' ? 0.05 : 0.25;   // 真人起跳的時間：真的要打＝碰球前 0.42 秒
    for (let i = 0; i < 84 && V.phase === 'rally' && V.touch === T0; i++) { const t = i * DT - up; P.y = t > 0 ? Math.max(0, 4 * t - 4.9 * t * t) : 0; clock += 1000 / 60; g.step(DT); if ([d, e].some((a) => a.y > 0.05 && a.pose === 9)) return 1; }
    return 0;
  }
  for (const lv of [1, 3, 5]) { const n = (k) => { let c = 0; for (let s = 1; s <= 12; s++) c += fake(s * 7919, lv, k); return c; }, f1 = n('pass'), f2 = n('other'), f3 = n('early'), r = n('real'); console.log(`強度 ${lv}：接球時真人在網前亂跳，電腦跟著跳 ${f1}/12；球舉去別邊、真人在中間跳，電腦跟著跳 ${f2}/12；太早跳，電腦跟著跳 ${f3}/12；真的要打，電腦起跳 ${r}/12`);
    if (!process.env.SHOW) { assert.equal(f1 + f2 + f3, 0, `強度 ${lv} 的電腦被真人亂跳騙走`); assert(r >= 10, `強度 ${lv} 的電腦真的有人打也不跳（${r}/12）`); } }
  if (OLD) return;
  // ---- 4 舉球：同一組亂數，站好／背對／邊跑，落點散多少
  function setErr(turn, run) {
    let sum = 0; const N = 40;
    for (let k = 1; k <= N; k++) {
      let clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1 });
      g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [[null, null], [null, null]]); const V = g.VM, a = V.ai.get(V.team[0][0]), sd = g.vmSide(0); g.step(DT);
      const m = g.X.newBallMesh(), b = { m, v: new THREE.Vector3(0, -4, 0), rest: 0 }; m.userData.ball = b; g.X.ballsGroup.add(m); g.balls.length = 0; g.balls.push(b); V.phase = 'rally'; V.ball = b; V.touch = { team: 0, n: 1, last: V.team[0][1] }; V.poss = [{ stage: 1, setter: a.id, passer: V.team[0][1], attacker: V.team[0][1] }, null];
      a.x = sd * 1.4; a.z = 0; a.y = 0; a.vx = run; a.vz = 0; const [bx, bz] = g.vmW(sd * 1.65, 0); m.position.set(bx, 2.15, bz); __t.yaw.set(a, Math.atan2(sd, 0) + turn); g.GAME_RNG.s = 7 + k * 104729;
      const r = __t.rush(a); if (!turn && !run) assert.equal(r, 0, '站好、面向球不能扣分'); __t.touch(a, sd * 1, 3, 2.95, 1.2, 0.085, 'set', 2);
      const p = m.position, v = b.v, d = v.y * v.y - 19.6 * (2.95 - p.y), t = (v.y + Math.sqrt(d)) / 9.8, [lx, lz] = g.vmL(p.x + v.x * t, p.z + v.z * t); sum += Math.hypot(lx - sd, lz - 3);
    }
    return sum / N;
  }
  const good = setErr(0, 0), side = setErr(Math.PI * 0.75, 0), run = setErr(0, 4); console.log(`舉球平均偏：站好 ${good.toFixed(2)}、背對球 ${side.toFixed(2)}、邊跑 ${run.toFixed(2)} 公尺`);
  assert(good < 0.15, '站好面向球的舉球變差了'); assert(side > good * 2, '背對球舉還是一樣準'); assert(run > good * 1.4, '邊跑邊舉還是一樣準');
  console.log('PASS 電腦在網前接不起從身邊飛過的扣球、後排照樣接；不會被亂跳騙走；沒面向球就舉不準');
})().catch((e) => { console.error(e); process.exit(1); }).finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
