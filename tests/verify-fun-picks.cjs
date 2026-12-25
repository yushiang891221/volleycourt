'use strict';
// 12-25 使用者在總表選的三件（不開瀏覽器）
//   1. 關燈：球的光帶、光圈電腦跟手機一樣亮（電腦先乘回變暗的倍數）；離開關燈就恢復
//   2. 黑布、煙：電腦隔著看，對面碰球後慢 0.35 秒才改跑去哪；高過網子的球不慢；一般模式同樣亂數種子的比賽一模一樣
//   3. 磁鐵：按一次就吸，不用拿出來、不用瞄準；吸不到就留著
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n'), url = (p) => pathToFileURL(path.join(root, p)).href;
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + a.length); assert(i >= 0 && j > i, '找不到 ' + a); return s.slice(i, j); };
(async () => {
  // ---- 1 光帶
  { const src = read('src/gym/game/07-z-fun-mode.js'), col = (r, g, b) => ({ r, g, b, copy(o) { Object.assign(this, { r: o.r, g: o.g, b: o.b }); return this; }, multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; }, setScalar(k) { this.r = this.g = this.b = k; return this; } });
    let phone = false; const c = vm.createContext({ FUN: { mode: 'dark' }, DARK: { k: 0.02 }, vbDirect: () => phone }); vm.runInContext(src.slice(src.indexOf('const TRAIL_LIT = ')), c);
    const C = col(1, 0.8, 0.2), ink = () => ({ uniforms: { C: { value: col(1, 0.8, 0.2) } } }), flat = () => ({ color: col(1, 1, 1) });
    const T = { glow: { material: ink(), userData: { xray: { material: ink() } } }, core: { material: flat(), userData: { xray: { material: flat() } } }, halo: { material: { color: col(1, 0.8, 0.2) }, userData: { xray: { material: { color: col(1, 0.8, 0.2) } } } } };
    const look = () => [T.glow.material.uniforms.C.value.r, T.glow.userData.xray.material.uniforms.C.value.r, T.core.material.color.r, T.core.userData.xray.material.color.r, T.halo.material.color.r, T.halo.userData.xray.material.color.r].map((v) => +(v * (c.FUN.mode === 'dark' && !phone ? 0.02 / 1.6 : 1)).toFixed(6));
    const same = [1, 1, 1, 1, 1, 1];
    c.funTrailGlow(T, C); c.funTrailGlow(T, C); assert.deepEqual(look(), same, '電腦關燈：乘回去後跟平常一樣亮，連叫兩次不會越來越亮');
    c.FUN.mode = 'none'; c.funTrailGlow(T, C); assert.deepEqual(look(), same, '離開關燈恢復'); c.FUN.mode = 'dark'; phone = true; c.funTrailGlow(T, C); assert.deepEqual(look(), same, '手機本來就亮，不動'); }

  // ---- 2 電腦隔著布、煙
  const { createGameCore } = await import(url('server/match/game-core.mjs')), VENUE = JSON.parse(read('server/match/venue-bs-shenjing.json')), rnd0 = Math.random;
  const play = (cloth, sec, each) => {
    let s = 77, clock = 100000; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    try {
      const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(structuredClone(VENUE)); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = 77;
      g.vmStart(g.state.items.find((i) => i.type === 'vb'), -1, null, [], [[null, null], [null, null]]); if (cloth !== undefined) g.VM.funCloth = cloth; const log = [];
      for (let i = 0; i < 60 * sec; i++) { clock += 1000 / 60; g.step(1 / 60); if (each) each(g, i); if (i % 10 === 0) log.push([g.VM.sc.join(':'), ...[...g.VM.ai.values()].map((a) => a.x.toFixed(4) + ',' + a.z.toFixed(4))].join('|')); }
      return log.join('\n');
    } finally { Math.random = rnd0; }
  };
  const base = play(undefined, 60); assert.equal(play(false, 60), base, '沒有布：比賽一模一樣');
  const watch = (cloth) => { let key = ''; const st = { low: 0, lowMoved: 0, high: 0, highWait: 0 }, wait = [];
    play(cloth, 240, (g) => { const V = g.VM, T = V.touch, b = V.ball; if (V.phase !== 'rally' || !b) { wait.length = 0; return; }
      for (const w of wait) if (Math.abs(w.a.tx - w.x) + Math.abs(w.a.tz - w.z) > 0.05) w.moved = true;
      while (wait.length && V.t > wait[0].until) { const w = wait.shift(); st[w.k]++; if (w.moved) st[w.k + 'Moved']++; }
      const k = V.srvSeq + '|' + T.team + '|' + T.n + '|' + T.last; if (k === key) return; key = k; wait.length = 0; const y = b.m.position.y;
      if (T.team >= 0 && T.n >= 1 && (y < 1.6 || (y > 2.9 && Math.abs(g.vmL(b.m.position.x, b.m.position.z)[0]) < 2.5))) for (const a of V.ai.values()) if (a.team !== T.team && a.y <= 0 && (y < 1.6 || Math.abs(a.x) > 3) && Math.abs(a.z) < 3.5 && !(a.down > 0)) { if (y > 2) { st.high++; st.highWait = Math.max(st.highWait, a.reactAt - V.t); } else wait.push({ a, x: a.tx, z: a.tz, until: V.t + 0.25, k: 'low' }); } });
    return st; };
  { let n = 0, moved = 0, key = '', wait = [];   // 攔網彈回來的球不加慢（煙比網子高，會擋到；黑布擋不到，攔網的球都高過網子）：打過去那邊一直放煙，被攔回來要馬上跟
    play(false, 400, (g) => { const V = g.VM, T = V.touch; if (V.phase !== 'rally') { wait = []; return; }
      for (const w of wait) if (Math.abs(w.a.tx - w.x) + Math.abs(w.a.tz - w.z) > 0.05) w.moved = true;
      while (wait.length && V.t > wait[0].until) { n++; if (wait.shift().moved) moved++; }
      const k = V.srvSeq + '|' + T.team + '|' + T.n + '|' + T.last;
      if (k !== key) { key = k; wait = []; if (T.blk) for (const a of V.ai.values()) if (a.team !== T.team && Math.abs(a.x) > 1.2 && a.y <= 0) wait.push({ a, x: a.tx, z: a.tz, until: V.t + 0.25 }); }
      if (T.team >= 0) V.funSmoke = { x: 0.9 * g.vmSide(T.blk ? 1 - T.team : T.team), t0: 0, t1: 1e9, key: `${V.setNo || 1}:${V.sc}` }; });
    assert(n > 5, '沒有量到攔網 ' + n); assert(moved / n > 0.3, '攔網彈回來的球不能變慢 ' + moved + '/' + n); }
  const on = watch(true), off = watch(false);
  assert(on.low > 8 && off.low > 8, '量到的次數太少 ' + JSON.stringify([on, off]));
  assert(on.lowMoved / on.low < 0.15, '隔著布看不到的低球：0.25 秒內不該改跑去哪 ' + JSON.stringify(on)); assert(off.lowMoved / off.low > 0.5, '沒有布：馬上就跟 ' + JSON.stringify(off));
  assert(on.high >= 5 && on.highWait < off.highWait + 0.05, '高過網子的扣球看得到，不能多等 ' + JSON.stringify([on, off]));

  // 伺服器：黑布模式、煙霧彈都要告訴電腦
  const { MatchHost } = await import(url('server/match/host.mjs'));
  const open = (fun) => { const h = new MatchHost(() => {}); h.owner = 'p1'; h.start({ c: { id: 'c', x: 0, z: 0, rot: 0 }, sg: -1, six: false, seats: [['p1', null], ['p2', null]], rules: { fun } }); clearInterval(h.timer); h.itStat = null; return h; };
  const smoke = (by, x = -0.9) => ({ k: 'throw', id: by + ':1', it: 'smoke', by, s: [3, 1, 0], t: [x, 2.9, 0], h: 1, dur: 0.5 });
  { const h = open('cloth'); try { assert.equal(h.g.VM.funCloth, true); } finally { h.stop(); } }
  { const h = open('none'); try { h.receive('fun-item', smoke('p1'), 'p1'); assert(!h.g.VM.funCloth && !h.g.VM.funSmoke, '一般模式什麼都不設'); } finally { h.stop(); } }
  { const h = open('items'), V = h.g.VM; try {
    assert(!V.funCloth); h.receive('fun-item', smoke('p9'), 'p9'); assert(!V.funSmoke, '沒下場的人丟的不算'); h.receive('fun-item', { ...smoke('p1'), t: ['x', 1, 2] }, 'p1'); assert(!V.funSmoke, '怪資料不算');
    h.receive('fun-item', smoke('p2', 0.9), 'p2'); assert.equal(V.funSmoke.x, 0.9); assert(V.funSmoke.t0 > V.t && V.funSmoke.t1 - V.funSmoke.t0 === 15, '落地才有、15 秒散'); const ai = [...V.ai.keys()][0]; h.receive('fun-item', smoke(ai), 'p1'); assert.equal(V.funSmoke.x, -0.9, '電腦丟的（房主送）也算');
  } finally { h.stop(); } }

  // ---- 3 磁鐵
  { const src = read('src/gym/game/07-z-fun-items2.js'), log = [], ball = { m: { position: { x: 4, y: 1, z: 3 } }, v: {}, rest: 0 };
    const c = vm.createContext({ Math, performance: { now: () => 1000 }, MAG_R: 9, VM: { phase: 'rally', ball }, walk: { x: 4, z: 0, yaw: 0 }, RP: {}, IT: { have: ['magnet', 'ice'], hold: null, pan: 0 }, IT2: { me: {} }, T: { team: 0, n: 1, last: 'mate' }, itOn: () => true, itMyTeam: () => 0, vmMe: () => 'me', vmL: (x, z) => [x, z], vmSide: () => 1, itTouch: () => c.T, itSfx: (k) => log.push(k), itMagHand: () => null, itUse: () => log.push('拿出來') });
    vm.runInContext(cut(src, 'function itMagOk()', 'function itMagUse(') + 'function itMagUse() { return !!itMagOk(); }\n' + cut(src, '{ const prev = itUse; itUse = function () {', '// 第三人稱拿磁鐵'), c);
    const use = (o = {}) => { Object.assign(c.IT, { have: ['magnet', 'ice'], hold: null }); c.T = { team: 0, n: 1, last: 'mate', ...o }; ball.m.position = { x: 4, y: 1, z: 3, ...o.p }; log.length = 0; c.itUse(); return c.IT.have.join() + (c.IT.hold || '') + '|' + log.join(); };
    assert.equal(use(), 'ice|', '隊友碰壞：按一次就吸、道具用掉'); assert.equal(use({ p: { z: -3 } }), 'ice|', '球在背後也吸（不用瞄準）'); assert.equal(use({ n: 0, blk: true, last: 'me' }), 'ice|', '攔網碰手飛走也可以');
    for (const [o, w] of [[{ last: 'me' }, '自己剛碰過'], [{ n: 2 }, '第三球'], [{ team: 1 }, '對面的球'], [{ serve: true }, '發球'], [{ p: { x: -3 } }, '球在對面'], [{ p: { x: 14 } }, '太遠']]) assert.equal(use(o), 'magnet,ice|tick', w + '：不能吸，道具留著');
    assert(!src.includes("IT.hold === 'magnet'"), '不再拿在手上'); }
  assert(read('gym.html').includes('function funTrailGlow('), 'gym.html 要重新 build');
  console.log('PASS 關燈光帶一樣亮、電腦隔著布和煙慢一點、磁鐵一按就吸 ' + JSON.stringify({ 有布: on, 沒布: off }));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
