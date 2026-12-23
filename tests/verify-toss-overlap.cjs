// 越位看球拋離手那一刻（使用者 12-23「球拋離手就可以跑了，因為現在我常常一拋就跑然後就被吹越位」）
//   用伺服器的比賽核心跑：離手前站對、離手後亂跑 → 不吹；離手那一刻站錯 → 吹；蓄力中（球還在手上）不算離手；沒看到拋球 → 照打出去那一刻
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), url = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { createGameCore } = await import(url.pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href);
  const venue = fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8');
  require(path.join(root, 'js/court-formations.js'));
  const REL = { ai: 0.28, man: 0.42 };
  // n：每隊幾人；server：'ai'｜'man'；at(e)：拋球 e 秒時接發球的真人站對（true）還是站錯；toss：false＝拋球資料沒送到
  function play({ n = 6, server, at, toss = true, hitAt = 1.5, rounds = 1 }) {
    let clock = 100000; const said = [], g = createGameCore({ env: { performance: { now: () => clock } }, vmSay: (t) => said.push(t) });
    g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 7;
    const c = g.state.items.find((i) => i.type === 'vb');
    g.vm6Start(c, -1, {}, [Array(n).fill(null), Array(n).fill(null)]);
    const V = g.VM, tick = () => { clock += 1000 / 60; g.step(1 / 60); }, ov = () => said.filter((s) => /越位/.test(s)).length;
    let out = null;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < 60 * 90 && !(V.phase === 'serve' && V.t < V.serveAt); i++) tick();
      assert.equal(V.phase, 'serve');
      const t = 1 - V.srvTeam, rel = n === 6 ? { low: 1, high: 0 } : globalThis.CourtFormations.relations(n).find((q) => q.axis === 'd'), id = V.rot[t][rel.low], a = V.ai.get(id), low = V.ai.get(V.rot[t][rel.high]), sd = Math.sign(a.tx), srv = V.rot[V.srvTeam][0];
      const good = g.vmW(a.tx, a.tz), bad = g.vmW(sd * 8.95, a.tz), P = { x: good[0], z: good[1], ball: null };   // 前排的人跑到底線邊＝在後排的人後面
      assert(Math.abs(low.tx) < 8.7); V.ai.delete(id); g.NET.peers.set(id, P);
      const put = (ok) => { [P.x, P.z] = ok ? good : bad; };
      let S = null; if (server === 'man') { const q = V.ai.get(srv); V.ai.delete(srv); const [x, z] = g.vmW(q.tx, q.tz); S = { x, z, ball: null, hasBall: true, tossing: false }; g.NET.peers.set(srv, S); }
      put(true); const before = ov(), sc = V.sc.join();
      if (S) {
        while (clock < V.whT + 300) tick();
        S.tossing = true; put(at(-1)); for (let i = 0; i < 40; i++) tick();   // 蓄力：球還在手上
        if (toss) S.tossP = { t0: clock, end: 0 }; const t0 = clock;
        while (clock - t0 < hitAt * 1000) { put(at((clock - t0) / 1000 + 1 / 60 - REL.man)); tick(); }
        const m = { position: { x: S.x, y: 3, z: S.z }, userData: {} }, b = { m, v: { length: () => 15 }, rest: 0 };
        put(at(hitAt)); V.phase === 'serve' && g.vmOnTouch(b, srv, 'serve');
      } else for (let i = 0; i < 60 * 25 && V.phase === 'serve'; i++) { const p = V.ai.get(srv).srvPlan; put(at(p ? V.t - p.t0 + 1 / 60 - REL.ai : -1)); tick(); }
      assert.notEqual(V.phase, 'serve', '球要真的發出去');
      out = { fault: ov() - before, moved: V.sc.join() !== sc };
    }
    return out;
  }
  let k = 0; const ok = (name, o, want) => { const r = play(o); assert.equal(r.fault > 0, want, `${name}：${JSON.stringify(r)}`); if (want) assert(r.moved, name + '：要給對方分'); k++; console.log('PASS ' + name); };
  for (const server of ['ai', 'man']) {
    const w = server === 'ai' ? '電腦發球' : '真人發球';
    ok(w + '：球離手後馬上跑，不吹', { server, at: (e) => e < 0.05 }, false);
    ok(w + '：從頭到尾站對，不吹', { server, at: () => true }, false);
    ok(w + '：離手那一刻站錯，後來跑回去也吹', { server, at: (e) => e > 0.3 }, true);
    ok(w + '：離手前先跑，吹', { server, at: (e) => e < -0.1 }, true);
    ok(w + '：離手前走回來站好，不吹', { server, at: (e) => e >= -0.1 && e < 0.05 }, false);
  }
  ok('蓄力中站錯、離手前站好，不吹', { server: 'man', at: (e) => e > -0.2 }, false);
  ok('沒收到拋球資料：照打出去那一刻，站錯吹', { server: 'man', toss: false, at: (e) => e < 0.05 }, true);
  for (const n of [3, 4, 5]) { ok(`${n} 對 ${n}：離手後跑，不吹`, { n, server: 'man', at: (e) => e < 0.05 }, false); ok(`${n} 對 ${n}：離手時站錯，吹`, { n, server: 'man', at: () => false }, true); }
  console.log(`越位看離手：${k} 項通過`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
