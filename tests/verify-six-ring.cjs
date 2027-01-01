'use strict';
// 12-28 新手教學第 8 項：6 對 6 的黃圈只在球是舉給你時才出現（舉給隊友、你自己舉出去：都不出現；對面送過來的在 vbMarkSet 就不標，見下面 1/1 那段）；看的是同步過來的碰球，自己開房和加入別人的房間一樣
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8'), fn = (s, n) => { const i = s.indexOf('function ' + n + '('); assert(i >= 0, n); let d = 0, k = s.indexOf('{', i); for (let j = k; ; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) return s.slice(i, j + 1); } };
for (const side of [-1, 1]) for (const by of ['me', 'mate', 'far']) for (const [where, x, z] of [['我這邊、離我近', side * 1, 1], ['離隊友近', side * 1, -3.5], ['對面', -side * 1, 1]]) {
  const pos = { me: [side * 3, 1], mate: [side * 2, -1], far: [side * 3, -3.5], foe: [-side * 2, 0] };
  const c = { Math, walk: { x: pos.me[0], z: pos.me[1] }, VM: { team: [['me', 'mate', 'far'], ['foe']] }, vmMe: () => 'me', vmTeamOf: (i) => (i === 'foe' ? 1 : 0), vmTouchNow: () => ({ last: by }), vmSide: (t) => (t ? -side : side), vmL: (a, b) => [a, b], vmW: (a, b) => [a, b], vmPosNow: (i) => ({ x: pos[i][0], z: pos[i][1] }) };
  vm.createContext(c); vm.runInContext(fn(rd('11-y-phone-feel.js'), 'pfOther') + fn(rd('11-volley-control.js'), 'vbForMe'), c);
  const want = by !== 'me' && where === '我這邊、離我近';
  assert.equal(c.vbForMe({ x, z }), want, `${by} 舉、球在${where}`);
}
// 12-30 黃圈什麼時候畫（vbSetRing）：2 對 2 只畫自己這邊、練習照舊；正在教攔網時地上只留要站的那個圈；有人碰過、掉到打不到就收；「是不是給我的」來回變不會一直閃
{ const S = rd('11-volley-control.js'), line = S.slice(S.indexOf('const vbDown = ')).split('\n')[0].replace('const', 'var'); let mine = true, now = 1000;
  const b = { lk: 'set', setT: 900, m: { position: { y: 4 } }, v: { y: -1 } }, c = { Math, BLKT: null, VB: { setSpot: { x: 2, z: 0, until: 9000, b } }, VM: { on: true, six: true }, balls: [b], vmMe: () => 'me', vmTeamOf: () => 0, vmSide: () => 1, vmL: (x, z) => [x, z], vbForMe: () => mine, vbTouchKey: () => who }; let who = 'a'; vm.createContext(c); vm.runInContext(line + '\n' + fn(S, 'vbSetRing'), c);
  const on = (t = 1000) => c.vbSetRing(now += t); assert.equal(on(), true, '舉給你：有黃圈'); let flips = 0, last = true; for (let i = 0; i < 60; i++) { mine = i % 4 < 2; const v = on(16); if (v !== last) flips++; last = v; } assert.equal(flips, 0, '來回變不會閃'); mine = false; on(300); assert.equal(on(300), false, '真的不是給你的就收');
  const re = () => { c.VB.setSeen = null; }; re(); c.VM.six = false; assert.equal(on(), true, '2 對 2 自己這邊照舊'); re(); c.VB.setSpot.x = -2; assert.equal(on(300), false, '2 對 2 對面舉的不畫黃圈'); re(); c.VM.on = false; assert.equal(on(), true, '練習照舊');
  c.BLKT = { stage: 0 }; assert.equal(on(), false, '正在教攔網：只留要站的那個圈'); c.BLKT = null; b.m.position.y = 2; assert.equal(on(), false, '掉到打不到：換成落點圈'); b.m.position.y = 4; re(); assert.equal(on(), true); b.lk = 'spike'; assert.equal(on(), false, '扣出去了就收');
  /* 1/2 不亂閃：一顆舉球最多換一次；換人碰了（都用接的也算）、掉下去又彈起來都不再亮；自己舉的裁判回覆不算換人 */
  b.lk = 'set'; c.VM.on = true; c.VM.six = true; c.VB.setSpot.until = 1e9; mine = true; re(); assert.equal(on(), true); for (const w of [false, true, false, true]) { mine = w; on(300); on(300); } assert.equal(on(), false, '一顆舉球只換一次');
  mine = false; re(); assert.equal(on(), false); mine = true; b.m.position.y = 3; on(300); assert.equal(on(300), false, '快掉下來才輪到你：不要閃一下'); b.m.position.y = 4; on(300); assert.equal(on(300), true, '還早就輪到你：換成攻擊點');
  re(); assert.equal(on(), true); who = 'b'; assert.equal(on(), false, '換人碰了就收'); assert.equal(on(), false); who = 'a'; b.mine = true; b.mineT = 5; re(); assert.equal(on(), true); who = 'b'; assert.equal(on(), true, '自己舉的，裁判回覆了不算換人'); b.mine = false; who = 'a';
  re(); assert.equal(on(), true); b.m.position.y = 0.12; b.v.y = 0; assert.equal(on(), false, '碰地等判分：不再亮'); b.v.y = 2; b.m.position.y = 0.4; assert.equal(on(), false, '低低彈起來也不再亮');
  assert.match(S, /VB\.ringSet\.visible = set; if \(set\)/); }
// 1/1 玩家「第三球送嗆的接球圓圈提示有時候會變扣球點提示 會踩錯距離接不到」：對面真人用上手（lk＝set）把第三球送過來，不能當成舉給我們扣的。
//   2 對 2、4 對 4、6 對 6，自己開房和加入別人的房間（消息晚到，球可能已經過網、誰碰的還是舊的）都要是落點圈、接球照常；自己隊友舉的照舊有黃圈。SRC=資料夾 可以拿舊版來比
{ const dir = process.env.SRC || path.join(__dirname, '../src/gym/game'), rs = (f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r/g, ''), S = rs('11-volley-control.js'), P = rs('11-y-phone-feel.js'), H = rs('17-touch.js');
  const cn = (n) => S.slice(S.indexOf('\nconst ' + n + ' = ')).split('\n')[1].replace('const', 'var'), has = (n) => S.includes('function ' + n + '(');
  const code = [...['vbPredict', 'vbTruePos', 'vbNetStop', 'vbNetArc', 'vbMarkSet', 'vbSentOver', 'vbSentNow', 'vbFoeUp', 'vbFoeBall', 'vbMatePass', 'vbSetOff', 'vbAssist', 'vbFlying', 'vbDropAt', 'vbFlyRing', 'vbSetRing', 'vbForMe'].filter((n) => !/^vb(Sent|FoeUp|DropAt)/.test(n) || has(n)).map((n) => fn(S, n)), S.includes('const vbSkid = ') ? cn('vbSkid') : '', cn('vbTouchKey'), cn('vbDown'), fn(S, 'vbRingKey'), fn(P, 'pfOther'), fn(P, 'pfMine'), fn(H, 'setToMe')].join('\n');
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = 9.8, V3 = (x, y, z) => ({ x, y, z, clone() { return V3(this.x, this.y, this.z); }, length() { return Math.hypot(this.x, this.y, this.z); } });
  const SPOT = { 2: [[5.5, 2.2], [5.5, -2.2]], 4: [[2.5, 2.2], [2.5, -2.2], [6.2, 2.2], [6.2, -2.2]], 6: [[2, 3], [2, 0], [2, -3], [6.5, 3], [6.5, 0], [6.5, -3]] };
  function ball(n, side, join, plan) {   // plan(c)＝碰球點和球速；side＝我在哪一邊；join＝加入別人的房間
    let now = 1e5; const A = SPOT[n].map((_, i) => 'a' + i), me = A[Math.floor(rnd() * n)], pos = {}, team = [A, SPOT[n].map((_, i) => 'b' + i)], sd = (t) => (t ? -side : side); SPOT[n].forEach(([x, z], i) => { pos['a' + i] = { x: side * x, z }; pos['b' + i] = { x: -side * x, z }; });
    const { by, p, v, team: tt, lk = 'set', nth = 3, hit = 0 /* 幾秒後被扣 */, hold = false, jump = false /* 對面有人跳起來要扣 */ } = plan(A, me, side), late = join ? 0.05 + rnd() * (hit ? 0.1 : 0.75) : 0, h = late * 0.7, b = { rest: 0, lk, mine: false, m: { position: V3(p[0] + v[0] * h, p[1] + v[1] * h - G / 2 * h * h, p[2] + v[2] * h) }, v: V3(v[0], v[1] - G * h, v[2]), oppT: tt ? now : 0 };
    const old = { team: tt, n: nth - 1, last: tt ? 'b1' : 'a1' }, c = { Math, Number, performance: { now: () => now }, BLKT: null, TUT_COACH: {}, BALL_R: 0.105, OVER_TOP: 4.8, NETS: { n: { h: 2.43 } }, state: { net: 'n' }, balls: [b], walk: { x: pos[me].x, z: pos[me].z, recv: null }, clamp: (q, a, d) => Math.max(a, Math.min(d, q)), VB: { ts: 0.7, assistM: 5, setSpot: { x: side * 2, z: 0, until: now + 3000, b } /* 上一次自己隊舉球留下來的 */ },
      NET: { peers: new Map(jump ? [['b1', { y: 0.5, pose: 0 }]] : []) }, VM: { ai: new Map(), on: true, host: !join, six: n > 2, phase: 'rally', ball: b, c: {}, team }, vmMe: () => me, vmTeamOf: (i) => (team[0].includes(i) ? 0 : team[1].includes(i) ? 1 : -1), vmSide: sd, vmL: (x, z) => [x, z], vmW: (x, z) => [x, z], toLocalOf: (_, x, z) => [x, z], toWorldOf: (_, x, z) => [x, z], vmPosNow: (i) => pos[i], vbCourt: () => ({ c: {}, lx: pos[me].x, lz: pos[me].z }), pfCt: () => ({ c: {}, sg: side }), vbFeedRecv: () => false, vbDrillFeed: () => false };
    let touch = old; c.vmTouchNow = () => touch; if (join) { b.wireRemote = true; b.wireFrame = { event: { kind: lk, actor: by, p } }; } vm.createContext(c); vm.runInContext(code, c);
    if (lk === 'set') c.vbMarkSet(b); touch = { team: tt, n: tt ? nth : 2, last: by }; if (hold) c.vbRcvHold = () => true; if (jump) pos.b1 = { x: -side * 1.2, z: 0 }; let el = h; const tf = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * (p[1] - 0.105))) / G, R = { deep: side * (p[0] + v[0] * tf) /* 照球路落在我們這邊離網多遠 */, first: null, pre: 0, wrong: 0, ring: 0, land: 0, recv: 0, mine: 0, t: 0, left: 1 - late, set: c.VB.setSpot };
    while (b.m.position.y > 0.2) { const on = c.vbSetRing(now); c.vbAssist(0, 1 / 60); if (on) R.ring++; if (!on && (c.VB.target || c.VB.land || c.vbFlyRing())) R.land++; if (c.VB.target) { R.recv++; R.first ??= (now - 1e5) / 1000; if (el < hit) R.pre++; if (nth < 3 && side * b.m.position.x < 0 && (R.deep < 5 || now - 1e5 < 150)) R.wrong++; } if (c.pfMine() || c.setToMe()) R.mine++; R.t++; now += 1000 / 60; const k = 0.7 / 60; el += k; const q = b.m.position; q.x += b.v.x * k; q.y += b.v.y * k - G / 2 * k * k; q.z += b.v.z * k; b.v.y -= G * k; }
    return R;
  }
  const arc = (from, to, y0, T, tt, by, lk) => ({ by, team: tt, lk, p: from, v: [(to[0] - from[0]) / T, (y0 - from[1]) / T + G / 2 * T, (to[1] - from[2]) / T] });
  const over = (lk) => (A, me, s) => arc([-s * (0.5 + rnd() * 5), 2.3, (rnd() - 0.5) * 6], [s * (4 + rnd() * 4.4), (rnd() - 0.5) * 8], 0.105, 1.3 + rnd() * 0.25, 1, 'b0', lk), N = 200, say = [];
  for (const n of [2, 4, 6]) for (const join of [false, true]) { const tag = `${n} 對 ${n}${join ? '加入別人的房間' : '自己開房'}`, run = (plan) => Array.from({ length: N }, (_, i) => ball(n, i % 2 ? 1 : -1, join, plan)), share = (L, k) => L.filter((r) => r[k] > 3).length / N;
    const A = run(over('set')), B = run(over('bump')), C = run((A2, me, s) => { const by = A2.find((i) => i !== me), z = (rnd() - 0.5) * 7; return arc([s * 0.8, 2.3, 0], [s * 1.2, z], 2.9, 1.2, 0, by); }), D = run((_, me, s) => arc([-s * 0.8, 2.3, 0], [-s * 1, (rnd() - 0.5) * 7], 2.9, 1.2, 1, 'b0'));
    say.push(`${tag}：上手送過來 ${N} 顆，出現扣球圈 ${(share(A, 'ring') * 100).toFixed(0)}%、當成舉給我 ${(share(A, 'mine') * 100).toFixed(0)}%、有落點圈 ${(share(A, 'land') * 100).toFixed(0)}%、接球會亮 ${(share(A, 'recv') * 100).toFixed(0)}%（下手送 ${(share(B, 'recv') * 100).toFixed(0)}%）；隊友舉球有黃圈 ${(share(C, 'ring') * 100).toFixed(0)}%`);
    /* 1/2 對面第二下：快攻（離網 1.5～2 公尺舉到 0.7～1 公尺，約 0.24 秒就被扣）在被扣之前不能亮接球、按住接球也不能帶人跑；真的第二下就送過來的，過網後要能接 */
    const quick = (hold) => (_, me, s) => { const z = (rnd() - 0.5) * 4; return { ...arc([-s * (1.5 + rnd() * 0.5), 2.45, z], [-s * (0.7 + rnd() * 0.3), z + (rnd() - 0.5) * 2], 2.95, 0.24, 1, 'b0'), nth: 2, hit: 0.24, hold }; };
    const E = run(quick(false)), F = run(quick(true)), H2 = run((...a) => ({ ...over('set')(...a), nth: 2 }));
    /* 1/2 真人離網 3～4 公尺舉快攻（0.28 秒送到已經跳起來的隊友手上）：照球路算會飛到我們後場，還是不能亮 */
    const far = run((_, me, s) => ({ ...arc([-s * (3 + rnd()), 2.45, (rnd() - 0.5) * 4], [-s * (0.8 + rnd() * 0.4), (rnd() - 0.5) * 3], 3.05, 0.28, 1, 'b0'), nth: 2, hit: 0.28, hold: true, jump: true })), deep = H2.filter((r) => r.deep > 5.1), avg = (L) => { const q = L.filter((r) => r.first != null); return q.reduce((a, r) => a + r.first, 0) / q.length; };
    const Q = run((A2, me, s) => { const o = quick(false)(A2, me, -s); return { ...o, team: 0, by: A2.find((i) => i !== me) }; }), Z = run((A2, me, s) => ({ ...over('set')(A2, me, -s), team: 0, by: A2.find((i) => i !== me) }));
    say.push(`${tag}：對面舉快攻、還沒扣就亮接球 ${(share(E, 'pre') * 100).toFixed(0)}%（按住接球 ${(share(F, 'pre') * 100).toFixed(0)}%）；第二下就送過來的，接球會亮 ${(share(H2, 'recv') * 100).toFixed(0)}%、送深的幾秒後亮 ${avg(deep).toFixed(2)}（下手送 ${avg(B).toFixed(2)}）；真人離網遠舉的快攻（${far.filter((r) => r.deep > 5).length} 顆算起來超過 5 公尺）還沒扣就亮 ${far.filter((r) => r.pre).length}；隊友舉快攻有攻擊點 ${(Q.filter((r) => r.set).length / N * 100).toFixed(0)}%、隊友送過去還有攻擊點 ${(Z.filter((r) => r.set).length / N * 100).toFixed(0)}%`);
    if (process.env.SRC) continue;
    assert(far.filter((r) => r.deep > 5).length > N * 0.3 && far.every((r) => !r.pre), tag + '：對面有人跳起來要扣，不能叫你接'); assert(avg(deep) < avg(B) + 0.2, tag + '：第二下就送深的，不用等過網才能接');
    for (const r of [...E, ...F, ...H2]) { assert(!r.pre && !r.wrong, tag + '：對面第二下的球還在對面、落得淺，不能叫你接'); assert(!r.ring && !r.mine, tag + '：對面第二下的球不能變成扣球點'); }
    assert(Q.every((r) => r.set), tag + '：隊友舉的快攻要有攻擊點'); assert(Z.every((r) => !r.ring && !r.mine) && Z.filter((r) => r.set).length < N * 0.1, tag + '：隊友送過去的不是給你扣的');
    assert(share(H2, 'recv') > share(B, 'recv') - 0.15, tag + '：第二下就送過來的，過網後要能接');
    for (const r of A) { assert(!r.ring && !r.mine && !r.set, tag + '：對面送過來的球不能變成扣球點'); assert(r.land === r.t, tag + '：送過來的球每一格都要有落點圈'); }
    assert(Math.abs(share(A, 'recv') - share(B, 'recv')) < 0.15, tag + '：上手送過來的，接球要跟下手送的一樣會亮'); assert(share(C, 'ring') > (n === 2 ? 0.99 : n === 4 ? 0.2 : 0.1), tag + '：隊友舉給你的還是要有黃圈'); assert(D.every((r) => !r.ring), tag + '：對面自己舉的不畫黃圈'); }
  console.log(say.join('\n'));
  if (!process.env.SRC) { const W = rd('07-net.js'), at = (q) => { const i = W.indexOf(q); assert(i > 0, '07-net.js 找不到：' + q); return i; }; assert(at('b.wireFrame = d;') < at('b.mine = event.actor === NET.me') && at('b.mine = event.actor === NET.me') < at("if (event.kind === 'set') vbMarkSet(b)"), '連線：要先記好是誰碰的，才標攻擊點'); }
}
console.log('PASS 黃圈只給要打的人，對面送過來的球是落點圈');
