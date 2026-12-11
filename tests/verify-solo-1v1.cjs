// 2026-12-11 使用者「1vs1 要怎麼玩，一個人不是只能碰 1 球」：1 打 1 可以自己連碰最多 3 下（接 → 舉給自己 → 扣）
// 1. 規則（engine/rules.js）：隊上只有一個人不判連擊，第 4 下照樣犯規；2 打 2 自己連碰還是連擊
// 2. 電腦（engine/ai.js vmSoloBrain）：全電腦 1 打 1 打 90 秒，要真的出現同一隊「接、舉、扣」，而且沒有連擊犯規
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { judgeTouch: jt } = await import(pathToFileURL(path.join(root, 'engine/rules.js')).href);
  let M = { six: true, team: [['a0'], ['b0']], phase: 'rally', touch: { team: 1, n: 3, last: 'b0' } };
  assert(jt(M, { team: 0, id: 'a0', kind: 'bump' }).ok); assert(jt(M, { team: 0, id: 'a0', kind: 'set' }).ok); assert(jt(M, { team: 0, id: 'a0', kind: 'spike' }).ok);
  assert.equal(jt(M, { team: 0, id: 'a0', kind: 'bump' }).fault, 'four', '第 4 下照樣犯規');
  M = { six: false, team: [['a0', 'a1'], ['b0', 'b1']], phase: 'rally', touch: { team: 1, n: 3, last: 'b0' } };
  assert(jt(M, { team: 0, id: 'a0', kind: 'bump' }).ok); assert.equal(jt(M, { team: 0, id: 'a0', kind: 'set' }).fault, 'double', '2 打 2 自己連碰＝連擊');

  const { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')).href);
  let s = 4242; const rr = Math.random; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let clock = 100000; const why = [];
  try {
    const g = createGameCore({ env: { performance: { now: () => clock } }, hlOnPoint: (w, y) => why.push(String(y)) });
    g.setState(JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'))); g.walk.x = 40; g.walk.z = 40;
    const c = g.state.items.find(i => i.type === 'vb'); g.GAME_RNG.s = s;
    g.vmApplyRoomRules({ lv: 3, to: 25, bestOf: 1, bots: { ai00: { name: 'A', lv: 3 }, ai10: { name: 'B', lv: 3 } } });
    g.vm6Start(c, -1, {}, [[null], [null]]);   // 房間 1 打 1 走的是小人數這條（07-net.js：count !== 2 → vm6Start）
    const V = g.VM; let ev = '', run = [], full = 0;
    for (let i = 0; i < 60 * 90; i++) {
      clock += 1000 / 60; g.step(1 / 60);
      const tk = V.touch ? `${V.touch.team}|${V.touch.n}|${V.touch.last}` : '';
      if (tk !== ev && V.phase === 'rally' && V.touch && !V.touch.serve) { run.push(`${V.touch.team}${V.ball && V.ball.lk}`); const r = run.slice(-3).join(' '); if (/^(\d)bump \1set \1(spike|tip)$/.test(r)) full++; }
      if (V.phase !== 'rally') run = [];
      ev = tk;
    }
    assert(full >= 5, `接、舉、扣只出現 ${full} 次`);
    assert(!why.some(y => /連擊/.test(y)), '不該有連擊：' + why.join('、'));
    console.log(`PASS 1 打 1：自己連碰 3 下合法、第 4 下犯規；2 打 2 照樣連擊；電腦 90 秒內接舉扣 ${full} 次、${why.length} 分`);
  } finally { Math.random = rr; }
})().catch(e => { console.error(e); process.exit(1); });
