// 動作撐到拋球、拋球全部停、不拖發球（使用者 12-23）
//   「撐到拋球」「所有動作球拋出去就只能強制暫停，因為比賽還是優先」「不會因為要做動作而強制影響發球時間節奏，
//     下一個要發球的人不會因為做動作而被拉在原地或是閃現過去、不能發球」
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), url = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { createGameCore } = await import(url.pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href);
  const venue = fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8');
  function game({ me = false, seed = 11 } = {}) {   // me：自己也上場（0 隊）
    const G = { clock: 100000, said: [] }, g = createGameCore({ env: { performance: { now: () => G.clock } }, vmSay: (t) => G.said.push(t) });
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    const c = g.state.items.find((i) => i.type === 'vb'), slots = [Array(6).fill(null), Array(6).fill(null)]; if (me) slots[0][3] = g.vmMe();
    g.vm6Start(c, -1, {}, slots);
    return Object.assign(G, { g, V: g.VM, ms: g.vmMe(), srv: () => g.VM.rot[g.VM.srvTeam][0], tick: () => { G.clock += 1000 / 60; g.hostStep(1 / 60); },
      until: (f, sec, why) => { for (let i = 0; i < 60 * sec; i++) { if (f()) return; G.tick(); } assert.fail('等不到：' + why); } });
  }
  const live = (g) => [...g.EMO.hi5.values()].filter((H) => H.stage !== 'off');
  const pass = (s) => console.log('PASS ' + s);

  // 1. 節奏：死球時一直擊掌，從得分到吹哨的時間跟沒人做動作一樣
  const beat = (hi5) => {
    const G = game(), { g, V } = G; G.until(() => V.phase === 'rally', 30, '第一球'); G.until(() => V.phase === 'dead', 60, '得分');
    const t0 = G.clock, n = V.srvSeq; let clapped = 0;
    while (!(V.phase === 'serve' && V.srvSeq > n && G.clock >= V.whT)) {
      if (hi5 && !live(g).length) { const by = V.team[0].find((id) => V.ai.has(id) && id !== G.srv()); g.netOnMessage('emo', { e: 'hi5', s: by, id: by, tm: 0 }, by); }
      clapped += live(g).length; G.tick(); assert(G.clock - t0 < 30000);
    }
    if (hi5) assert(clapped > 60, '要真的有人在擊掌');
    return G.clock - t0;
  };
  const a = beat(false), b = beat(true); assert(Math.abs(a - b) < 40, `得分到吹哨：沒動作 ${a}、一直擊掌 ${b}`); pass(`發球節奏不等動作（得分到吹哨都是 ${(b / 1000).toFixed(1)} 秒）`);

  // 2. 吹哨後、拋球前還能擊掌；球一離手全部停；要發球的電腦不參加、準時發
  {
    const G = game(), { g, V } = G; G.until(() => V.phase === 'serve' && G.clock >= V.whT, 30, '吹哨');
    const t = 1 - V.srvTeam, by = V.team[t][2]; g.netOnMessage('emo', { e: 'hi5', s: by, id: by, tm: t }, by); G.tick();
    assert.equal(live(g).length, 1, '吹哨後還沒拋球：可以擊掌');
    const s = V.team[V.srvTeam].find((id) => id !== G.srv()); g.netOnMessage('emo', { e: 'hi5', s, id: s, tm: V.srvTeam }, s); g.netOnMessage('emo', { e: 'hi5', s, id: G.srv(), tm: V.srvTeam }, G.srv());
    assert(!g.EMO.hi5.get(s).members.has(G.srv()), '要發球的人不參加擊掌');
    let kept = 0; while (V.phase === 'serve') { const p = V.ai.get(G.srv()).srvPlan, e = p ? V.t - p.t0 : -1; if (e < 0.2) kept = live(g).length ? 1 : kept; if (e > 0.33) assert.equal(live(g).length, 0, '球離手後還在擊掌'); G.tick(); if (!live(g).length && e < 0.2) g.netOnMessage('emo', { e: 'hi5', s: by, id: by, tm: t }, by); }
    assert(kept); assert(![...V.ai.values()].some((q) => [14, 15, 17].includes(q.pose)), '電腦的手要放下'); pass('擊掌撐到拋球，球離手全部停');
  }
  // 3. 圍圈擊掌時輪到其中一個電腦發球：他離開去發球，其他人照樣拍
  {
    const G = game(), { g, V } = G; G.until(() => V.phase === 'serve' && G.clock > V.whT - 2400, 30, '擺位'); const srv = G.srv(), T = V.team[V.srvTeam], by = T.find((id) => id !== srv);
    V.phase = 'dead'; for (const id of T.slice(0, 6)) g.netOnMessage('emo', { e: 'hi5', s: by, id, tm: V.srvTeam }, id);
    const H = g.EMO.hi5.get(by); g.netOnMessage('emo', { e: 'hi5go', s: by, id: by, m: [...H.members] }, by); assert.equal(H.stage, 'gather'); assert(H.ring.includes(srv) && H.ring.length > 3); V.phase = 'serve'; G.tick(); assert(!H.members.has(srv) && !H.ring.includes(srv), '發球的人離開'); assert.notEqual(H.stage, 'off', '其他人繼續'); assert.equal(V.ai.get(srv).hi5To, null);
    G.until(() => H.stage === 'slap', 3, '其他人拍到'); G.until(() => V.phase === 'rally', 20, '發球'); assert(V.t < V.serveAt || V.serveAt === 1e9); pass('輪到發球的電腦離開擊掌去發球，其他人照樣拍');
  }
  // 4. 輪到自己發球：正在跳的動作收掉、站在發球區、手上有球；5. 不是發球的人：做完再回站位，拋球前沒做完就停
  {
    const G = game({ me: true }), { g, V, ms } = G, w = g.walk, dance = (sec) => { w.emote = { k: 'gouxiong', keyframes: true, t0: G.clock, until: G.clock + sec * 1000, dir: 1, x: w.x, z: w.z, yaw: 0, match: true }; };
    G.until(() => V.phase === 'serve', 30, '開局'); for (let i = 0; i < 30; i++) G.tick();
    const spot = () => g.vmL(w.x, w.z), k0 = V.rot[0].indexOf(ms);
    // 不是發球的人
    V.srvTeam = 1; [w.x, w.z] = g.vmW(-1, 0); dance(1); w.x += 0; const at = spot(); g.vmSetupServe(); G.tick(); assert(Math.hypot(spot()[0] - at[0], spot()[1] - at[1]) < 0.01, '動作做到一半不拉走');
    for (let i = 0; i < 70; i++) { G.tick(); if (w.emote && G.clock > w.emote.until) w.emote = null; } assert(Math.hypot(spot()[0] - at[0], spot()[1] - at[1]) > 0.5, '做完要回站位'); pass('不是發球的人：動作做完才回站位');
    [w.x, w.z] = g.vmW(-1, 0); g.vmSetupServe(); w.emote = null; [w.x, w.z] = g.vmW(-1, 0); dance(60); g.vmSetupServe(); G.until(() => !w.emote, 20, '拋球強制停'); const pl = V.ai.get(G.srv()).srvPlan; assert(pl && V.t - pl.t0 < 0.35 && V.t - pl.t0 > 0.2, '停在球離手那一刻'); assert(Math.hypot(spot()[0] - at[0], spot()[1] - at[1]) > 0.5, '停了就回站位');
    const n = G.said.length; G.until(() => V.phase !== 'serve', 5, '發出去'); assert(!G.said.slice(n).some((s) => /越位/.test(s)), '被球拋出去打斷的人不判越位'); pass('動作做到拋球：強制停、回站位、不判越位');
    // 發球的人
    V.next = null; V.phase = 'dead'; V.srvTeam = 0; V.rot[0] = [ms, ...V.rot[0].filter((id) => id !== ms)]; [w.x, w.z] = g.vmW(-1, 0); dance(60); g.vmSetupServe();
    assert.equal(w.emote, null, '動作收掉'); assert(w.hold, '手上有球'); assert(Math.abs(spot()[0]) > 9.5, '在發球區'); const s0 = spot(); for (let i = 0; i < 60; i++) G.tick(); assert(Math.hypot(spot()[0] - s0[0], spot()[1] - s0[1]) < 0.01, '不會被拉回去'); pass('輪到自己發球：動作收掉、站好拿到球、不被拉回去'); void k0;
  }
  console.log('動作與發球：全部通過');
})().catch((e) => { console.error(e); process.exitCode = 1; });
