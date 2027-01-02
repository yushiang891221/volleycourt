"use strict";
// 連線比賽（伺服器當裁判）時，電腦舉球也要先舉手、轉向（12-25 使用者「打 22 我接球他舉球 他就沒有先把手舉起來 也是球快到手上了才做」）
//   加入者的 VM.touch 永遠停在開局的值、沒有 VM.poss，只有同步來的 VM.tc、VM.remoteSetters。以前的檢查拿本機比賽的資料來量，沒發現連線時完全沒作用
//   不開比賽：放一顆傳球，照真的函式一格一格算。很輕，隨時可以跑
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const rd = (f) => fs.readFileSync(path.resolve(__dirname, '../src/gym/game', f), 'utf8'), cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
const six = rd('13-match-6v6.js'), look = rd('07-z-ai-look.js');
const src = (cut(six, 'const ANTIC = {', '/* 電腦在某個時間點') + cut(look, 'function ailSetFace(', 'function vmMindOf(') + cut(look, 'const AIS = {', '\n')).replace(/^const /gm, 'var ');
assert(/ps = js \? 20 : a\.pose/.test(six) && /a\.antic = js \? 20 : 0/.test(six), '跳起來舉沒有照舉手等球畫');
// 球場座標＝世界座標；隊 0 在 x>0。me＝真人，剛接完球；mate＝隊友電腦；team 多人時 S 是裁判說的舉球員
function world(team, setter, T, host) {
  let clock = 1000; const ais = new Map();
  const VM = { host: !!host, on: true, six: team.length > 2, phase: 'rally', srvSeq: 0, srvId: 'op', touch: host ? T : { team: -1, n: 0, last: null }, tc: host ? null : T.serve ? null : [T.team, T.n, T.last, T.blk ? 1 : 0], poss: host ? [{ stage: T.n, passer: T.last, setter }, null] : [null, null], remoteSetters: null, team: [team, ['op', 'op2']], ai: ais };
  if (!host && team.length > 2) { VM.remoteSetters = [setter, null]; VM.remoteSetters.key = [T.team, T.n, T.last].join('|'); }
  const pos = { me: { x: 5, z: 1 } }, X = vm.createContext({ Math, performance: { now: () => clock }, AIL: { on: true }, VM, VB: { ts: 0.7 }, vmSide: (t) => t ? -1 : 1, vmL: (x, z) => [x, z], vmW: (x, z) => [x, z], clamp: (v, a, b) => Math.max(a, Math.min(b, v)), vmTeamOf: (id) => VM.team[0].includes(id) ? 0 : VM.team[1].includes(id) ? 1 : -1, vmSmallCount: () => { const n = VM.six && team.length; return [1, 3, 4, 5].includes(n) ? n : 0; }, vmPredL: (B, y) => { const d = B.vy * B.vy + 19.6 * (B.y - y); if (d < 0) return null; const t = (B.vy + Math.sqrt(d)) / 9.8; return { x: B.x + B.vx * t, z: B.z + B.vz * t, t }; }, vmPos: (id) => ais.has(id) ? host ? ais.get(id) : ais.get(id).av.g.position : pos[id] });   // 真的 vmPos 也是這樣（verify-ghost-mate）
  vm.runInContext(src, X);
  const add = (id, x, z, t = 0) => ais.set(id, { id, team: t, x, z, y: 0, pose: 0, swingT: 0, av: { g: { position: { x, z } } } });
  return { X, VM, add, ais, tick: (ms) => { clock += ms; } };
}
// 一顆從 (5,1) 傳到 (1.8,0)、最高 top 公尺的球：回傳手舉到一半以上時離碰球還有幾秒（真實秒數）、最後面向哪
function pass(W, id, top) {
  const vy = Math.sqrt(19.6 * (top - 0.9)), Tf = vy / 9.8 + Math.sqrt(2 * (top - 2.3) / 9.8), b = { v: { x: -3.2 / Tf, y: vy, z: -1 / Tf }, m: { position: { x: 5, y: 0.9, z: 1 } } }; W.VM.ball = b;
  const a = W.ais.get(id), DT = 1 / 60; let up = null, low = 0, sf = null, t = 0, yaw = Math.atan2(5 - a.x, 1 - a.z);   // yaw＝畫面上的身體，照 vmRenderAi 慢慢轉
  for (; t < Tf / 0.7; t += DT) {
    const s = DT * 0.7, p = b.m.position; p.x += b.v.x * s; p.y += b.v.y * s - 4.9 * s * s; p.z += b.v.z * s; b.v.y -= 9.8 * s; W.tick(DT * 1000);
    const Bl = { x: p.x, y: p.y, z: p.z, vx: b.v.x, vy: b.v.y, vz: b.v.z }, Pa = W.VM.poss[0], role = W.X.vmAnticRole(a, Pa, Bl), w = role === 'set' ? W.X.vmAnticW(b, a.av.g.position, role) : 0;
    if (w > 0.5) { if (up == null) up = t; } else if (up != null) low++; sf = W.X.ailSetFace(a, a.x, a.z, b, Pa, Bl, DT);
    const on = sf && sf.ry != null, ry = on ? sf.ry : Math.atan2(p.x - a.x, p.z - a.z), d = Math.atan2(Math.sin(ry - yaw), Math.cos(ry - yaw)); yaw += d * Math.min(1, DT * (on ? 7 : 8));
  }
  return { up: up == null ? 0 : t - up, low, off: (to) => { const d = Math.atan2(to.x - a.x, to.z - a.z) - yaw; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI; } };
}
const S1 = { team: 0, n: 1, last: 'me' };
// 2 對 2：舉給剛接球的真人（往網前跑）；6 對 6：舉 4 號位
for (const [n, team, set, to] of [[2, ['me', 'mate'], 'mate', { x: 1, z: 1 }], [6, ['me', 'S', 'mb', 'oh', 'op1', 'l'], 'S', { x: 1, z: 3.3 }]]) for (const top of [3.2, 3.6, 4.2, 5]) {
  const go = (host) => { const W = world(team, set, S1, host); W.add(set, 1.9, -0.6); if (n === 6) W.add('mb', 1.7, 0.2); return pass(W, set, top); }, r = go(false), h = go(true), off = r.off(to);
  console.log(`${n} 對 ${n} 連線，真人接球傳 ${top} m 高、電腦舉：手舉好到球到手 ${r.up.toFixed(2)} 秒（本機比賽 ${h.up.toFixed(2)}），球到手時身體跟要舉的方向差 ${off.toFixed(0)} 度（本機比賽 ${h.off(to).toFixed(0)}）`);
  if (process.env.SHOW) continue; assert(r.up >= 0.7, '連線時電腦舉球太晚舉手'); assert.equal(r.low, 0, '舉起來又放下'); assert(off <= 45, `連線時電腦沒有面向要舉的方向，差 ${off.toFixed(0)} 度`); assert(Math.abs(r.up - h.up) < 0.05 && Math.abs(off - h.off(to)) < 5, '連線和本機不一樣');
}
{ // 6 對 6：裁判說 S 舉，就算別的電腦離球比較近也不能換人舉手；真人要舉時電腦都不舉手
  const T = ['me', 'S', 'mb', 'oh', 'op1', 'l'], W = world(T, 'S', S1); W.add('S', 2.4, 0.6); W.add('mb', 1.8, 0.1); assert(pass(W, 'S', 4).up >= 0.7, '6 對 6 舉球員沒先舉手'); assert.equal(pass(W, 'mb', 4).up, 0, '不是舉球員的電腦舉了手');
  const Q = world(T, 'me', { team: 0, n: 1, last: 'mb' }); Q.add('S', 1.9, 0.1); assert.equal(pass(Q, 'S', 4).up, 0, '真人要舉，電腦也舉了手'); }
{ // 跳起來舉：上一個動作是撲救（10）、發球（4）也要照舉手畫；自己碰過、輪到別人舉都不算
  const W = world(['me', 'mate'], 'mate', S1), Bl = { vx: -2 }; W.add('mate', 1.9, 0.1); const a = W.ais.get('mate'); W.VM.ball = { v: { x: -2, y: 0, z: 0 }, m: { position: { x: 2, y: 3, z: 0 } } }; a.y = 0.2;
  for (const p of [0, 2, 4, 9, 10]) { a.pose = p; assert(W.X.vmJumpSet(a, null, Bl), '跳起來舉還照上一個動作畫 ' + p); } a.pose = 5; assert(!W.X.vmJumpSet(a, null, Bl)); a.pose = 9; W.VM.tc = [1, 2, 'op', 0]; assert(!W.X.vmJumpSet(a, null, Bl), '攔網被當成舉球'); }
{ // 對面打過來、發球還在飛＝接球，不是舉球
  const W = world(['me', 'mate'], 'mate', { team: 1, n: 3, last: 'op', serve: true }); W.add('mate', 4, 0); W.VM.ball = { v: { x: 5, y: 0, z: 0 }, m: { position: { x: -3, y: 2.6, z: 0 } } }; assert.equal(W.X.vmAnticRole(W.ais.get('mate'), null, { vx: 5 }), 'bump'); }
const ballAt = (W, x, y, z, vx, vy) => { W.VM.ball = { v: { x: vx, y: vy, z: 0 }, m: { position: { x, y, z } } }; return { x, y, z, vx, vy, vz: 0 }; };
{ // 等接球先蹲：對面打過來，離落點最近的電腦蹲，別人不蹲；真人比較近＝他接，電腦不蹲
  const W = world(['me', 'S', 'mb', 'oh', 'op1', 'l'], 'S', { team: 1, n: 3, last: 'op' }), B = ballAt(W, -1, 3, -2, 9, 0); W.add('l', 6, -2); W.add('oh', 5, 2); const e = (id) => W.X.vmGuestExpect(W.ais.get(id), B);
  assert(e('l'), '等接球沒先蹲'); assert(!e('oh'), '不是他接也蹲了'); W.add('l', 9, -4); W.add('oh', 9, 4); W.X.vmPos = (id) => id === 'me' ? { x: 6, z: -2 } : W.ais.get(id); assert(!e('l') && !e('oh'), '真人要接，電腦也蹲');
  assert(/expect = [^;]*\|\| vmGuestExpect\(a, Bl\)/.test(six) && /netR \|\| blkG \? AVP\.blockReady/.test(six), '沒有接到畫面上'); }
{ // 6 對 6 隊友要攻擊：攻擊手、舉球員不蹲，其他人蹲低準備救球
  const W = world(['me', 'S', 'mb', 'oh', 'op1', 'l'], 'S', { team: 0, n: 2, last: 'S' }), B = ballAt(W, 1.5, 3, 3.3, 0, 4); W.add('S', 1.5, 0); W.add('oh', 3, 3.5); W.add('l', 5, 2); const e = (id) => W.X.vmGuestExpect(W.ais.get(id), B);
  assert(e('l') && !e('oh') && !e('S'), '保護攻擊手的人不對'); }
{ // 攔網前舉手：2 對 2、4 對 4 網前的人，對面舉出去才舉；離網遠、對面剛接起來、球已經過來都不舉。6 對 6 走原本那套
  for (const [team, ok] of [[['me', 'mate'], true], [['me', 'mate', 'c', 'd'], true], [['me', 'mate', 'c', 'd', 'e', 'f'], false]]) { const W = world(team, 'mate', { team: 1, n: 2, last: 'op' }), B = ballAt(W, -1.5, 3, 1, 0, 3); W.add('mate', 0.8, 1); const a = W.ais.get('mate');
    assert.equal(W.X.vmGuestBlk(a, 0.8, 1, B), ok, team.length + ' 人攔網前舉手不對'); if (!ok) continue; assert(!W.X.vmGuestBlk(a, 4, 1, B)); assert(!W.X.vmGuestBlk(a, 0.8, 1, { ...B, x: 1 })); W.VM.tc = [1, 1, 'op', 0]; assert(!W.X.vmGuestBlk(a, 0.8, 1, { ...B, x: -4 })); W.VM.host = true; assert(!W.X.vmGuestBlk(a, 0.8, 1, B)); } }
{ // 12-26 使用者「電腦本來想舉球 他就在網子上卡住然後閃爍」：連線時每一格都從挪過的位置再往球挪 → 一路被拉到網子上，再被擋網子的檢查推回來
  assert(/vmAiPlayback\(a, dt, vmWireNow\(\), av\.g\.position\.x - \(a\._sfx \|\| 0\) - \(a\._dvl \? a\._dvl\.x : 0\), av\.g\.position\.z - \(a\._sfz \|\| 0\) - \(a\._dvl \? a\._dvl\.z : 0\)\)/.test(six) && /a\._sfx = sf \? sf\.x - x : 0; a\._sfz = sf \? sf\.z - z : 0;/.test(six), '沒有扣掉上一格挪的那一點');
  for (const base of [1.5, 0.7]) for (const land of [1.9, 0.6, 0.2, 0, -0.05]) { const W = world(['me', 'mate'], 'mate', S1); W.add('mate', base, 0); const a = W.ais.get('mate'), T = Math.sqrt(19.6 * 2.7) / 9.8 + Math.sqrt(2 * 1.3 / 9.8), b = W.VM.ball = { v: { x: (land - 5) / T, y: Math.sqrt(19.6 * 2.7), z: 0 }, m: { position: { x: 5, y: 0.9, z: 0 } } }; let dx = 0, disp = base, prev = 0, turn = 0, far = 0, near = 9;
    for (let t = 0; t < T / 0.7; t += 1 / 60) { const s = 0.7 / 60, p = b.m.position; p.x += b.v.x * s; p.y += b.v.y * s - 4.9 * s * s; b.v.y -= 9.8 * s; W.tick(1000 / 60); const ox = disp - dx, x = ox + (base - ox) * (1 - Math.exp(-0.5)), sf = W.X.ailSetFace(a, x, 0, b, null, { x: p.x, y: p.y, z: 0, vx: b.v.x, vy: b.v.y, vz: 0 }, 1 / 60), q = sf ? sf.x : x; dx = q - x; const v = q - disp; if (v * prev < -1e-6) turn++; if (Math.abs(v) > 1e-4) prev = v; disp = q; a.av.g.position.x = q; far = Math.max(far, Math.abs(q - base)); near = Math.min(near, q); }
    assert(far <= 0.47, `球落在離網 ${land} m：人被拉離真正位置 ${far.toFixed(2)} m`); assert(near >= 0.4, `球落在離網 ${land} m：人被拉到網子上（離網 ${near.toFixed(2)} m）`); assert(turn <= 1, '來回閃 ' + turn); }
  const W = world(['me', 'mate'], 'mate', S1); W.add('mate', 1.2, 0); W.VM.ball = { v: { x: -4, y: 0, z: 0 }, m: { position: { x: 1.2, y: 4, z: 0 } } }; assert.equal(W.X.vmAnticRole(W.ais.get('mate'), null, { vx: -4 }), null, '球會先飛過網，不是要舉的球'); }
{ // 12-26 連線時電腦的 a.x、a.z 停在開場那一點：兩個電腦互舉要照畫面上的人朝隊友，不能照舊位置朝到另一邊
  const W = world(['ai1', 'mate'], 'mate', { team: 0, n: 1, last: 'ai1' }); W.add('mate', 1.9, -0.6); W.add('ai1', 5, -3); W.ais.get('ai1').av.g.position = { x: 4, z: 3 }; const r = pass(W, 'mate', 4); assert(r.off({ x: 1, z: 3 }) <= 45, '兩個電腦互舉朝錯邊，差 ' + r.off({ x: 1, z: 3 }).toFixed(0) + ' 度');
  assert(!/vmPos\(/.test(cut(look, 'function ailFace(', 'function vmMindOf(')) && !/vmPos\(/.test(cut(look, 'function ailSetHold(', '\n}')), '畫面用的地方要用 vmPosNow'); }
{ // 1/2 裁判說誰要接（畫格的 rp）：照他，不挑最近的；派給真人或還沒派好，電腦都不伸手、不先蹲；舊伺服器沒送才自己挑
  const W = world(['me', 'S', 'mb', 'oh', 'op1', 'l'], 'S', { team: 1, n: 3, last: 'op' }), B = ballAt(W, -1, 3, -2, 9, 0); W.add('l', 6, -2); W.add('oh', 5, 2); W.X.vmPos = (id) => id === 'me' ? { x: 9, z: 4 } : W.ais.get(id);
  const r = (id) => W.X.vmAnticRole(W.ais.get(id), null, B), e = (id) => W.X.vmGuestExpect(W.ais.get(id), B); assert(r('l') === 'bump' && !r('oh'), '舊伺服器：照舊挑最近的');
  W.VM.rp = 'oh'; assert(r('oh') === 'bump' && e('oh') && !r('l') && !e('l'), '沒有照裁判說的人'); for (const q of ['me', null]) { W.VM.rp = q; assert(!r('l') && !r('oh') && !e('l') && !e('oh'), '派給 ' + q + ' 電腦還伸手'); }
  W.VM.tc = [0, 1, 'me', 0]; W.VM.remoteSetters = ['S', null]; W.VM.remoteSetters.key = '0|1|me'; W.add('S', 1.9, 0); assert.equal(W.X.vmAnticRole(W.ais.get('S'), null, { vx: -2 }), 'set', '舉球不能被影響'); }
(async () => { // 真的比賽核心送的畫格：對打中一定有 rp，第一下碰球的人就是碰之前最後送的那個；沒在對打不送
  const g0 = console.log; console.log = console.info = () => {}; let clock = 1e5; const { createGameCore } = await import(require('node:url').pathToFileURL(path.resolve(__dirname, '../server/match/game-core.mjs')).href), g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, F = [];
  g.setState(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../server/match/venue-bs-shenjing.json'), 'utf8'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = 101; g.NET.on = true; g.NET.me = 'srv'; g.NET.tx = { kind: 'cf', publish: (t, d) => { if (t === 'match-frame') F.push(JSON.parse(JSON.stringify(d))); } };
  g.vmApplyRoomRules({ lv: 3, to: 25, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]); for (let i = 0; i < 60 * 240; i++) { clock += 1000 / 60; g.step(1 / 60); g.vmWireTick(); } console.log = g0;
  const R = F.filter((d) => d.phase === 'rally'); assert(R.length > 300 && R.every((d) => 'rp' in d) && F.every((d) => d.phase === 'rally' || !('rp' in d)), 'rp 只在對打中送，而且每一張都要有');
  let n = 0, ok = 0; for (let i = 1; i < F.length; i++) { const d = F[i], p = F[i - 1]; if (d.phase !== 'rally' || p.phase !== 'rally' || d.round !== p.round || !d.tc || d.tc[1] !== 1 || d.tc[3] || p.tc && p.tc[0] === d.tc[0] && !p.tc[3]) continue; n++; if (p.rp === d.tc[2]) ok++; }
  assert(n >= 20 && ok / n >= 0.9, `第一下 ${n} 次，只有 ${ok} 次是裁判先說的那個人`);
  console.log('PASS 連線比賽：電腦舉球先舉好手等球、會轉向，跳起來舉手不會掉下去；等接球先蹲、攔網前先舉手；接球照裁判說的人');
})().catch((e) => { console.error(e); process.exit(1); });
