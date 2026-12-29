// 自己也坐在位子上（練習、檢查會這樣用；台北的裁判不坐位子）：輪到自己發球會站好、把球拿在手上。給 tests/verify-srv-fast.cjs 比原版和省計算版（12-30 GitHub 抓到省計算少了手肘，當場出錯）
// 用法：node tools/srv-me.mjs <game-core 檔> <人數> <秒數> <種子>
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [, , core, n0, sec, seed] = process.argv, n = +n0;
let T = 100000, rs = +seed; Math.random = () => (rs = (rs * 16807) % 2147483647) / 2147483647; Date.now = () => 1.8e12 + Math.round(T); performance.now = () => T;
const { createGameCore } = await import(pathToFileURL(path.resolve(core)).href), g = createGameCore({ env: { performance: { now: () => T } }, vmSay() {} });
rs = +seed * 77 + 1; g.setState(JSON.parse(fs.readFileSync(path.join(root, 'server/match/venue-bs-shenjing.json'), 'utf8'))); g.walk.x = g.walk.z = 40; g.GAME_RNG.s = +seed;
const c = g.state.items.find(i => i.type === 'vb'), slots = [Array(n).fill(null), Array(n).fill(null)], me = g.vmMe(); slots[0][0] = me; g[n === 2 ? 'vmStart' : 'vm6Start'](c, -1, {}, slots);
const h = createHash('sha256'); let held = 0, serves = 0, was = false;
for (let i = 0; i < +sec * 60; i++) {
  T += 1000 / 60; if (!g.walk.hold) { const [x, z] = g.vmW(-4 + Math.sin(i / 60) * 2, Math.cos(i / 45) * 3); g.walk.x = x; g.walk.z = z; } g.walk.yaw += Math.sin(i / 50) * 0.01;
  g.hostStep(1 / 60); const V = g.VM, b = V.ball, H = g.walk.hold; let s = '';
  if (H) { held++; if (!was) serves++; H.updateWorldMatrix(true, false); s = H.matrixWorld.elements.join() + H.position.toArray(); } was = !!H;
  for (const a of V.ai.values()) s += `${a.id},${a.x},${a.z},${a.y},${a.vx},${a.vz},${a.pose};`;
  h.update(s + (b ? [...b.m.position.toArray(), ...b.v.toArray()] : '') + V.phase + V.sc + V.rot + g.walk.x + g.walk.z + g.walk.yaw + g.walk.pitch + g.GAME_RNG.s + ',' + rs);
}
console.log(JSON.stringify({ hash: h.digest('hex').slice(0, 16), sc: g.VM.sc, held, serves }));
