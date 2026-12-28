'use strict';
// 6 對 6 防守：攔直線、守斜線（使用者 12-23「後中的人要守ONE TOUCH後場的所有球」「電腦也改」；12-24 看過四張圖「好了完美」；中間打「只做三摳跟單摳的版本」）
//   1 對面打的那一刻，沒攔網的人都在圖上的位置附近：左邊打、右邊打、中間打（單摳、三摳）
//   3 中間打只有一個人攔或三個人攔，不會是兩個；「高球或對方後排打用三摳」
//   2 落在後場的球，要由後中去接（以前後中常跑到離網 3.9 m，後場沒人）
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), E = { 沒攔網的前排: [3.0, -3.7], 斜線後排: [5.1, -3.3], 後中: [7.6, -1.55], 直線後排: [4.3, 3.35] }, REF = { 左: E, 右: E, 單摳: { 後中: [8.0, 0], 左後: [5.2, 3.3], 右後: [5.2, -3.3] }, 三摳: { 後中: [8.0, 0], 左後: [4.4, 3.3], 右後: [4.4, -3.3] } };   // [離網, 左右]，攻擊那一側是正的
const front = (V, id) => { const k = Math.max(V.rot[0].indexOf(id), V.rot[1].indexOf(id)); return k >= 1 && k <= 3; };   // 2、3、4 號位＝前排
const gap = (p, q, step) => {   // 離圖上位置多遠；斜線後排、後中看到對方起跳會往攔網線邊（離網 4.6、左右 -0.5）靠一步 1.4 m（使用者「用起跳才靠一步那種」），那一步上都算對
  let dx = 4.6 - q[0], dy = -0.5 - q[1]; const L = Math.hypot(dx, dy), t = step ? Math.max(0, Math.min(1.4, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / L)) / L : 0; return Math.hypot(p[0] - q[0] - dx * t, p[1] - q[1] - dy * t); };
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  const off = { 左: {}, 右: {}, 單摳: {}, 三摳: {} }, n = { 左: 0, 右: 0, 單摳: 0, 三摳: 0 }, two = { all: 0, n: 0 }, back = { all: 0, ok: 0 }, deep = { all: 0, ok: 0 };
  for (const seed of [311, 8230, 16149, 24068, 31987]) {
    let clock = 1e5, ph = '', last = '', setAt = 0, wait = null;
    const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' }); g.vm6Start(g.state.items.find((i) => i.type === 'vb'), -1, {}, [Array(6).fill(null), Array(6).fill(null)]);
    for (let i = 0; i < 60 * 600 && V.phase !== 'over'; i++) {
      clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; g.step(1 / 60);
      const b = V.ball, T = V.touch; if (!b || V.phase !== 'rally') { last = ''; wait = null; continue; }
      const key = [V.srvSeq, T.team, T.n, T.last, T.serve].join('|');
      if (key !== last) { if (T.n === 2) setAt = V.t;
        if (T.n === 3 && !T.serve && b.lk === 'spike' ) {
          const t = 1 - T.team, sd = g.vmSide(t), h = g.vmL(b.m.position.x, b.m.position.z)[1] / sd, side = Math.abs(h) > 1.8 ? Math.sign(h) : 0, mid = Math.abs(h) < 1, wall = V.team[t].filter((id) => V.ai.get(id).blk).length;
          if (mid) { two.all++; if (wall === 2) two.n++; if (!front(V, T.last)) { back.all++; if (wall === 3) back.ok++; } }
          if (side ? V.t - setAt > .7 : mid && (wall === 1 || (wall === 3 && V.t - setAt > .7))) { const k = side > 0 ? '左' : side < 0 ? '右' : wall === 3 ? '三摳' : '單摳', at = V.team[t].map((id) => V.ai.get(id)).map((a) => [a.x * sd, a.z / sd * (side || 1)]); n[k]++; for (const r in REF[k]) (off[k][r] ||= []).push(Math.min(...at.map((p) => gap(p, REF[k][r], side && /斜線|後中/.test(r))))); wait = { t, sd, side: side || 1 }; }
        } else wait = null;
        last = key; }
      if (wait && T.team !== wait.t && V.poss[wait.t]) { const q = b.m.position, tt = (b.v.y + Math.sqrt(Math.max(0, b.v.y ** 2 + 19.6 * (q.y - .1)))) / 9.8, l = g.vmL(q.x + b.v.x * tt, q.z + b.v.z * tt), p = { x: l[0], z: l[1] }; { const d = p.x * wait.sd, a = p.z / wait.sd * wait.side; if (d > 7.3 && d < 9.1 && Math.abs(a) < 2.5) { deep.all++; const id = V.poss[wait.t].passer; if (!front(V, id) && V.ai.get(id).x * wait.sd > 6) deep.ok++; } } wait = null; }
    }
  }
  const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const k in REF) console.log(`${k === '左' || k === '右' ? '對面從我們' + k + '邊打' : '中間打' + k} ${n[k]} 次，離圖上位置（中位數，公尺）：` + Object.keys(off[k]).map((r) => `${r} ${mid(off[k][r]).toFixed(2)}`).join('、'));
  console.log(`中間打 ${two.all} 次，兩個人攔 ${two.n}；其中對方後排打 ${back.all} 次，三個人攔 ${back.ok}`);
  console.log(`落在後場的扣球 ${deep.all} 球，站在後場的人去接 ${deep.ok}`);
  if (process.env.SHOW) return;   // 單摳時兩邊後排不檢查：快攻舉出來 0.5 秒內就打，還在路上
  for (const k in REF) { assert(n[k] >= (k === '左' || k === '右' ? 15 : 5), `${k}扣球太少 ${n[k]}`); for (const r in off[k]) if (k !== '單摳' || r === '後中') assert(mid(off[k][r]) < 1.2, `${k}：${r}離圖上位置 ${mid(off[k][r]).toFixed(2)} m`); }
  assert(back.all >= 5 && back.ok / back.all >= 0.8, `對方後排從中間打，沒有三個人攔 ${back.ok}/${back.all}`);
  assert(two.n / two.all < 0.1, `中間打兩個人攔 ${two.n}/${two.all}`);
  assert(deep.all >= 5 && deep.ok / deep.all >= 0.8, `後場的球沒人守 ${deep.ok}/${deep.all}`);
  console.log('PASS 6 對 6 攔直線、守斜線');
})().catch((e) => { console.error(e); process.exit(1); });
