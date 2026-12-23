// 2026-12-15 使用者：「6vs6 的時候讓前排電腦一開始就會去靠網準備攔網（我方發球時）；電腦舉球如果在後排會守好 1 號位的防守區域」
// 12-24 使用者定案的防守圖：後排舉球往前到離網 4.3～5.2 m 守右邊的小球（12-15 定的是 6.8 m）→ 改看有沒有守在右邊自己那一區（離網 3.6～7.4 m、中線右邊 1.5 m 以外）
// 伺服器核心跑全電腦 6 對 6，量發球方前排離網多遠、對面攻擊時後排舉球員離 1 號位多遠
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { createGameCore } = await import(pathToFileURL(path.join(root, 'server/match/game-core.mjs')));
  const venue = JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'));
  const q = (a, p) => { a.sort((x, y) => x - y); return a[Math.floor((a.length - 1) * p)]; }, rr = Math.random;
  for (const tactics of ['roles', 'rotation']) {
    const at = [], set = [], zone = []; let recv = 9;
    for (let n = 0; n < 2; n++) {
      let s = 301 + n * 7919, clock = 1e5; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const g = createGameCore({ env: { performance: { now: () => clock } } }); g.setState(structuredClone(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 301 + n;
      const bots = {}; for (const t of [0, 1]) for (let k = 0; k < 6; k++) bots[`ai${t}${k}`] = { name: `A${t}${k}`, lv: 3 };
      g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, bots, tactics }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
      const V = g.VM, front = (t) => V.rot[t].slice(1, 4).map((id) => V.ai.get(id)); for (const a of V.ai.values()) a.lv = 3;
      let ph = '', own = false, ev = '';
      for (let i = 0; i < 60 * 900 && V.on && V.phase !== 'over'; i++) {
        const st = V.srvTeam; clock += 1000 / 60; g.step(1 / 60);
        if (V.phase === 'rally' && ph === 'serve') { own = false; for (const a of front(st)) at.push(Math.abs(a.x)); }
        ph = V.phase; if (ph !== 'rally') continue;
        if (V.touch.team === V.srvTeam && !V.touch.serve) own = true;
        const e = `${V.srvSeq}|${V.touch.team}|${V.touch.n}|${V.touch.last}`; if (e === ev) continue; ev = e;
        if (!own && V.touch.team !== V.srvTeam && V.touch.n === 2) for (const a of front(V.srvTeam)) set.push(Math.abs(a.x));
        if (V.touch.n && V.ball && (V.ball.lk === 'spike' || V.ball.lk === 'tip')) { const d = 1 - V.touch.team, id = V.rot[d].find((x) => V.role[x] === 'S'), k = V.rot[d].indexOf(id), a = V.ai.get(id), sd = g.vmSide(d); if (a && (k === 0 || k >= 4)) zone.push(Math.max(0, 3.6 - a.x * sd, a.x * sd - 7.4, a.z / sd + 1.5)); }
      }
    }
    Math.random = rr;
    console.log(`${tactics}：發球時前排離網 中位 ${q(at, 0.5).toFixed(2)}、最遠 ${q(at, 1).toFixed(2)} m｜對面舉球時 ${q(set, 0.5).toFixed(2)} m${tactics === 'roles' ? `｜對面攻擊時後排舉球員離右邊自己那一區 中位 ${q(zone, 0.5).toFixed(2)}、九成 ${q(zone, 0.9).toFixed(2)} m` : ''}`);
    assert(at.length > 60 && q(at, 0.95) < 1.1, '我方發球時前排電腦沒有貼網'); assert(q(set, 0.5) < 1.1, '發完球前排電腦又退開了');
    if (tactics === 'roles') assert(zone.length > 40 && q(zone, 0.9) < 0.4, '後排舉球員沒有守在右邊自己那一區');
  }
  console.log('PASS 發球時前排貼網、後排舉球員守 1 號位');
})().catch((e) => { console.error(e); process.exit(1); });
