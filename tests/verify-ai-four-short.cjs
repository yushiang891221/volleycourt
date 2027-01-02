'use strict';
// 4 對 4：攔網後面的短球、吊球（離網 2.5～4.5 公尺）要有人顧。以前一定叫前排接，剛跳完攔網的來不及、另一個前排站在原位，低強度的短扣全漏
//   12-28 改成：只有一個人攔時，另一個前排退下來；後排明顯比較快到就往前補。電腦自己很少吊，所以把一部分扣球換成真人會打的吊球
// TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(process.env.TREE || path.resolve(__dirname, '..')), D = path.join(root, 'server/match/');
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'), R = { spk: [0, 0], tip: [0, 0], back: 0 };
  let rs = 4242; const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  for (let gi = 0; gi < 40; gi++) {   // 01-02 24 場只有約 130 顆吊球，接到率 92～94% 會碰運氣超過 97% → 40 場
    let clock = 1e5, last = '', w = null; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = 501 + gi * 977;
    g.vmApplyRoomRules({ lv: 2, to: 15, bestOf: 1 }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(4).fill(null), Array(4).fill(null)]); for (const a of V.ai.values()) a.lv = 2;
    const o = g.vmL(0, 0), ex = g.vmL(1, 0), ez = g.vmL(0, 1), m = [ex[0] - o[0], ez[0] - o[0], ex[1] - o[1], ez[1] - o[1]], det = m[0] * m[3] - m[1] * m[2], toW = (x, z) => [((x - o[0]) * m[3] - (z - o[1]) * m[1]) / det, ((z - o[1]) * m[0] - (x - o[0]) * m[2]) / det];
    const end = (id) => { if (!w) return; const r = R[w.k]; r[0]++; if (id) { r[1]++; if (V.rot[w.t].indexOf(id) < 2) R.back++; } w = null; };
    for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; g.step(1 / 60); const T = V.touch, b = V.ball; if (V.phase !== 'rally' || !b) { end(null); last = ''; continue; }
      const k = `${V.srvSeq}|${T.team}|${T.n}|${T.last}|${!!T.blk}`; if (k === last) continue; last = k; if (T.blk) { w = null; continue; } if (w && T.team === w.t) end(T.last);
      if (T.serve || b.lk !== 'spike') continue; const t = 1 - T.team, sd = g.vmSide(t), q = b.m.position; let kind = 'spk';
      if (rnd() < .35) {   // 越過攔網、落在離網 1.3～4 公尺的吊球
        const l0 = g.vmL(q.x, q.z), d = 1.3 + rnd() * 2.7, z = Math.max(-4, Math.min(4, l0[1] + (rnd() - .5) * 5)), f = Math.abs(l0[0]) / (Math.abs(l0[0]) + d), y0 = q.y, W = toW(sd * d, z); let tt = .75;
        while (tt < 1.4 && y0 + (.12 - y0) * f + 4.9 * f * (1 - f) * tt * tt < 3) tt += .02; b.v.set((W[0] - q.x) / tt, (.12 - y0 + 4.9 * tt * tt) / tt, (W[1] - q.z) / tt); b.w?.set?.(0, 0, 0); b.lk = 'tip'; kind = 'tip'; }
      const v = b.v, tt = (v.y + Math.sqrt(Math.max(0, v.y ** 2 + 19.6 * (q.y - .12)))) / 9.8, l = g.vmL(q.x + v.x * tt, q.z + v.z * tt), d = l[0] * sd;
      if (d > 2.5 && d < 4.5 && Math.abs(l[1]) < 4.5 && V.team[t].some((id) => { const a = V.ai.get(id); return a.blk && Math.abs(a.x) < 1.6; })) w = { t, k: kind };
    }
  }
  const pc = (r) => `${r[1]}/${r[0]}（${(100 * r[1] / Math.max(1, r[0])).toFixed(0)}%）`;
  console.log(`4 對 4 有人攔網時，落在離網 2.5～4.5 公尺：扣球接到 ${pc(R.spk)}、吊球接到 ${pc(R.tip)}，其中後排往前補 ${R.back}`);
  if (process.env.SHOW) return; assert(R.spk[0] >= 20 && R.tip[0] >= 20, '球太少'); assert(R.spk[1] / R.spk[0] >= .2, '攔網後面的短扣又沒人顧'); assert(R.tip[1] / R.tip[0] >= .5, '攔網後面的吊球又沒人顧'); assert(R.tip[1] / R.tip[0] <= .97, '吊球一球都不會落地也不對');
  console.log('PASS 4 對 4 攔網後面有人顧');
})().catch((e) => { console.error(e); process.exit(1); });
