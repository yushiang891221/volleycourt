// 手機發球（使用者 12-28「我發現手機發球好像都會失誤 因為手機只能自動跑自動跳…用走的又飛不遠 所以球拋在場內就打不到」）
//   拋球後自動跑、自動跳：不管站發球區哪裡、朝哪、拋多高、有沒有推搖桿，照著做（空中按住「扣」、放開）都要打得到；起跳一定在線後；站得夠遠時拋的跟以前一樣
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { phoneServe } = require('./phone-serve-sim.cjs');
const run = (o) => { const r = phoneServe({ face: 'mid', lz: -1, chg: 0.75, ...o }), say = JSON.stringify([o, r]); assert(r.ok, '照著做要打得到 ' + say); assert(r.hit.d < 0.6, '手要真的碰得到 ' + say); if (o.match !== false) { assert(r.take[0] >= 9.09, '起跳要在線後 ' + say); assert(!r.says.some((t) => t.includes('底線後面')), '自動跑不能踩線 ' + say); } assert(r.take[1] <= 2.31 && r.maxV <= 5.01, '跑、飛不能太快 ' + say); return r; };
const far = { 0.3: 1.1 + 0.7 * 0.6, 0.45: 1.1 + 0.7 * 0.9, 0.55: 2.1, 0.75: 2.5, 1: 3 };
let n = 0; for (const back of [0.1, 0.5, 1, 1.5, 2.4]) for (const chg of [0.3, 0.45, 0.55, 0.75, 1]) for (const [face, lz] of [['mid', -1], ['L', 4], ['R', -4]]) {
  const r = run({ back, chg, face, lz, fps: n++ % 2 ? 30 : 60 }), d = Math.hypot(r.v0[0], r.v0[2]) * 2 * r.v0[1] / 9.8; if (back === 2.4 && face === 'mid') { if (chg < 0.5) assert(Math.abs(d - far[chg]) < 0.02, `站在預設位置：矮拋的遠近不能變 ${d} ${far[chg]}`); else assert(d > far[chg] - 0.02, `高拋不能變近 ${d}`); } assert(d <= (chg < 0.5 ? far[chg] : 3.2) + 0.02, `拋太遠 ${d}`);
}
for (const v of [{ press: 0, hold: 0.2 }, { press: 0.25, hold: 0.3 }, { press: 0, hold: 0.55 }, { turn: 0.6 }, { turn: -0.6 }, { left: true }, { team: 1 }, { match: false }, { fps: 15 }]) for (const back of [0.1, 2.4]) run({ back, fps: 30, ...v });
// 12-29 使用者「跳發的時候怎麼不是衝刺啊」：高拋先看球再起跑、越跑越快到衝刺、起跳帶速度往前飛；矮拋（跳飄）短一點、慢一點
for (const fps of [20, 30, 60]) for (const chg of [0.55, 0.75, 1]) { const r = run({ back: 2.4, chg, fps }), v = r.run.map((q) => q[1]).filter((q) => q > 0), say = JSON.stringify([fps, chg, r.run.map((q) => q.map((x) => +x.toFixed(2)))]);
  assert(r.maxV > 4.3, '最後要衝刺 ' + say); assert(v.every((q, i) => !i || q > v[i - 1] - 0.05), '要越跑越快 ' + say); assert(v[0] < 0.35 * r.maxV + 0.6, '從站著開始加速 ' + say); assert(r.take[1] > 1.8, '起跳要帶速度 ' + say); if (chg > 0.7) assert(r.auto.go - 0.42 > 0.2, '拋完先看球 ' + say); }
{ const r = run({ back: 2.4, chg: 0.45 }); assert(r.maxV > 2.3 && r.maxV < 3.6, '跳飄助跑短、慢一點 ' + r.maxV); }
// 站太靠底線：按住蓄力時自己退幾步，才有距離衝；瞄的地方不變；推著搖桿就聽玩家的；站夠遠不退
for (const [face, lz] of [['mid', -1], ['L', 4], ['R', -4], ['mid', 4.4]]) for (const team of [0, 1]) for (const chg of [0.75, 1]) { const o = { back: 0.2, back2: true, chg, face, lz: team ? -lz : lz, team, fps: 30 }, r = run(o), say = JSON.stringify([o, r.from, r.maxV]);
  assert(r.from > 0.9 && r.from < 2.6, '要退出距離 ' + say); assert(r.backV < 2.4, '慢慢退、不能瞬移 ' + say); assert(r.maxV > 2.4, '退完要跑得起來 ' + say); if (face === 'mid') assert(r.aimOff < 0.05, '瞄的地方不能跑掉 ' + say); }
{ const a = run({ back: 0.2, back2: true, stick: true }), b = run({ back: 2.4, back2: true }); assert(Math.abs(a.from - 0.2) < 0.01, '推著搖桿不自己退'); assert(Math.abs(b.from - 2.4) < 0.01, '站夠遠不退'); }
{ // 搖桿：拋球後不另外加（不然會跑過頭）；電腦版沒有 auto，不受影響
  const rd = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game', f), 'utf8'); assert.match(rd('05-walk.js'), /f \+= -walk\.joy\.y; s \+= walk\.joy\.x;\r?\n  if \(walk\.jserve && walk\.jserve\.auto && !walk\.jserve\.hit\) f = s = 0;/); assert.match(rd('06-interact.js'), /else if \(coarse\(\)\) \{ vbTossAuto\(walk\.jserve\)/);
  assert.match(rd('06-interact.js'), /arms: true \}; staPay\('jserve'\);[^\n]*\n\s*if \(NET\.on\) \{ NET\.jp = /, '連線：起跳要送出去，別人才看得到跳的弧線');
}
console.log('verify-phone-serve：全部通過');
