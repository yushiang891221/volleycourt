'use strict';
// 12-30 使用者選「改」：接球課的球要落在玩家前面，黃圈才會整個在畫面裡（以前常掉在身後，圈只看得到上半部）
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const s = fs.readFileSync(path.join(__dirname, '../src/gym/game/13-match-6v6.js'), 'utf8'), i = s.indexOf('  recvTarget(index) {'), body = s.slice(i, s.indexOf('  tossStep(now) {', i)), X = +/const TUT_RECV_X = ([\d.]+)/.exec(s)[1];
const walk = {}, mk = new Function('walk', 'clamp', 'toLocalOf', `return ({ ${body.replace(/\s*\/\/[^\n]*/g, '')} })`)(walk, (v, a, b) => Math.min(b, Math.max(a, v)), (c, x, z) => [x, z]);
for (const sg of [1, -1]) for (const index of [0, 1, 2, 3]) for (let n = 0; n < 400; n++) {
  const rep = index === 1 || index === 2 ? n % 2 : 0, px = X, z0 = index === 1 || index === 2 ? 0 : (n % 9 - 4) * 0.2; Object.assign(walk, { x: px * sg, z: z0 }); Object.assign(mk, { court: {}, sg, rep, world: (x, z) => ({ x: x * sg, z }) });
  const T = mk.recvTarget(index), tx = T.x * sg, d = Math.hypot(tx - px, T.z - z0), say = `第 ${index + 1} 步 rep ${rep}：站 ${px},${z0} 落 ${tx.toFixed(1)},${T.z.toFixed(1)}`;
  assert(px - tx >= (index === 2 ? 0.79 : 1.1), say + '：要落在前面'); assert(tx >= 2 && Math.abs(T.z) <= 4, say + '：要在自己場內'); assert(d > 0.8 && d < (index === 3 ? 3.7 : 3), say + `：離 ${d.toFixed(1)} 公尺`);
  if (index === 2) { const t = 0.32 * 1.25 / (1.25 + tx), y = 3.25 + ((0.1 - 3.25) / 0.32 + 4.9 * 0.32) * t - 4.9 * t * t; assert(y > 2.43 + 0.11, say + `：扣過來會碰到網子 ${y.toFixed(2)}`); }
}
assert(s.includes("id === 'recv' ? TUT_RECV_X : id === 'serve'"), '起點要用 TUT_RECV_X'); assert(s.includes("if(id==='recv'){this.back=0;this.place(TUT_RECV_X,0);}") && s.includes("this.id === 'recv') { this.back = 0; this.place(TUT_RECV_X, 0); }"), '每一顆都要回到起點');
// 重扣那一步：拋起來就要預測得到扣下來的地方（按住「接」才會提早跑），算出來要跟真的飛出去一樣
{ const j = s.indexOf('function tossNext('), next = new Function('VB', s.slice(j, s.indexOf('\n}', j) + 2) + ';return tossNext')({ ts: 0.8 });
  const T = { x: 5.6, y: 0.1, z: 1.5 }, b = { v: { y: Math.sqrt(19.6 * 0.4) }, m: { position: { x: -1.25, y: 3.15, z: 0 } } }, got = next(b, T, 0.32, 0.8), h = 1 / 20000; let y = 3.15, vy = b.v.y, t = 0;
  while (vy > 0 || y > 3.25) { vy -= 9.8 * h; y += vy * h; t += h; } let x = -1.25; const w = (0.1 - 3.25) / 0.32 + 4.9 * 0.32; vy = w; while (y > 0.8) { vy -= 9.8 * h; y += vy * h; x += (5.6 + 1.25) / 0.32 * h; t += h; }
  assert(Math.abs(got.x - x) < 0.03 && Math.abs(got.t - t / 0.8) < 0.01, `預測 ${got.x.toFixed(2)}/${got.t.toFixed(2)}，真的 ${x.toFixed(2)}/${(t / 0.8).toFixed(2)}`); assert(s.includes('if(b.tutorialHeavy&&!b.next&&b.v.y<0)b.next=') && s.includes("b.next=null;vbLaunch(b,cp,v,'spike')"), '拋起來掛上、扣出去拿掉'); }
console.log('PASS 接球課：球都落在玩家前面、在場內、過得了網');
