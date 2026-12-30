'use strict';
// 攔網動作（12-26）：起跳手從臉前往上推、每一跳都一樣順；攔到球後身體不能被上一次接球、舉球留下的「補高」拉上去（以前最多浮起來 32 公分）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(process.env.NET_SRC || path.join(__dirname, '../src/gym/game/07-net.js'), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return src.slice(i, j); };
const pose = (n) => { const m = src.match(new RegExp(`\\n  ${n}: (\\{.*?\\}),`)); assert(m, '找不到姿勢 ' + n); return new Function('return ' + m[1])(); };
const AVP = Object.fromEntries(['blockReady', 'block', 'blkRise', 'blkDown', 'blkLand'].map((n) => [n, pose(n)])); AVP.block.touch = 'block'; AVP.idle = { sh: [[-0.08, 0.1], [-0.08, 0.1]], el: [0.3, 0.3], hip: [0, 0], kn: [0.05, 0.05], sp: 0, tw: 0 };
let now = 1e5; const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const { blkPose } = new Function('AVP', 'clamp', 'THREE', 'performance', 'RP', `const rcvClock = () => performance.now(); ${cut('function rcvFix(', '\n')}\n${cut('function avMix(', '\n}')}\n}\n${cut('const blkState = ', '// 球再幾秒到手上')}\nreturn { blkPose };`)(AVP, clamp, { Vector3: class {} }, { now: () => now }, { on: false });
const copy = (P) => ({ ...P, sh: P.sh.map((q) => [...q]), el: [...P.el] });
for (const start of ['idle', 'blockReady']) {
  const av = { real: {}, body: { position: { y: 0 } }, _b: copy(AVP[start]) };
  for (let jump = 0; jump < 3; jump++) {
    av._b = copy(AVP[start]); let vy = 4.3, y = 0, most = 0, top = 0, landed = 0;
    for (let i = 0; i < 110; i++) {
      now += 1000 / 60; const on = i > 0 && (y > 0 || vy > 0); if (on) { y = Math.max(0, y + vy / 60); vy -= 9 / 60; } av.body.position.y = y;
      const P = on ? AVP.block : AVP[start], Q = blkPose(av, P, y > 0.05), b = av._b, k = Q.kf ? 0.75 : 0.55, d = Math.abs((Q.sh[0][0] - b.sh[0][0]) * k);
      if (i < 40) most = Math.max(most, d); b.sh = b.sh.map((q, j) => q.map((v, n) => v + (Q.sh[j][n] - v) * k)); b.el = b.el.map((v, j) => v + (Q.el[j] - v) * k);
      if (y > 0.9) top = Math.min(top, b.sh[0][0]); if (!on && i > 30) { landed++; assert(Q.touch !== 'block', '落地了還在攔網'); }
    }
    assert(most < 0.5, `${start} 第 ${jump + 1} 跳：手臂一格轉 ${(most * 57.3).toFixed(0)} 度，像瞬間移動`); assert(top < -2.7, '最高點手沒有舉直'); assert(landed > 5, '沒有落地');
  }
}
const now0 = now, late = { real: {}, body: { position: { y: 0 } }, _b: copy(AVP.idle) }; blkPose(late, AVP.block, false); Object.assign(late._blk, { on: true, t: 0 }); late.body.position.y = 0.3; now += 17;
assert(blkPose(late, AVP.block, true).sh[0][0] < -2.7, '球已經到了手還沒到位'); assert(now > now0);
assert(/av\._bodyKeep && !noBody && kind !== 'block'/.test(src) && /\|\| av\._tk === 'block'\) \? null : av\._bodyT/.test(src), '攔網又會沿用上一次接球、舉球的身體補高');
// 12-30 使用者「只改照片，比賽裡維持原本的高度」：比賽、重播、第一人稱都不降；只有分享圖專用的人（_shotLow）跳六成、高球手往上迎、空中不會彈一下
{ const dir = path.join(__dirname, '..'), R0 = fs.readFileSync(path.join(dir, 'js/avatar-real.js'), 'utf8'), i = R0.indexOf('const BLK_JUMP ='), blkLow = new Function(R0.slice(i, R0.indexOf('\n}', i) + 2) + '\nreturn blkLow;')();
  const fly = (ball, shot, end = 9, v = 4.3) => { const av = { _tk: 'block', _shotLow: shot, _blk: { on: false, push: -1, p: { y: ball } } }, R = {}; let y = 0, top = 0, last = 0, jerk = 0, palm = 0, cut = 0; for (let n = 0; n < 62; n++) { const t = n / 60; y = Math.max(0, v * t - 4.2 * t * t); if (t > end) av._tk = null; av._blk.on = ball > 0 && t > 0.22 && t < 0.5; const low = blkLow(av, R, 1 / 60, y), h = y - low; cut = Math.max(cut, Math.abs(low)); top = Math.max(top, h); jerk = Math.max(jerk, Math.abs(h - last)); last = h; if (n === 30) palm = h + 2.2; } return { top, jerk, palm, cut }; };
  for (const b of [2.5, 2.8, 3.1, 3.4]) { const g = fly(b, undefined); assert(g.cut === 0, '比賽中的攔網被降低了'); }
  const lo = fly(2.8, 2.63), hi = fly(3.1, 2.63), off = fly(2.8, 2.63, 0.55); assert(Math.abs(lo.top - 0.66) < 0.03, '照片裡的攔網沒有降到六成：' + lo.top); assert(Math.abs(hi.palm - 3.1) < 0.05, '照片裡高球手沒有往上迎：' + hi.palm);
  for (const v of [1.8, 2.25, 2.6, 3.2]) { const top = v * v / 16.8, g = fly(2.5, 2.63, 9, v); assert(Math.abs(g.top + 2.2 - Math.max(Math.min(top + 2.2, 2.63), top * 0.6 + 2.2)) < 0.03, '跳得矮的照片：手掌要留在網子上面，現在 ' + (g.top + 2.2)); }   // 09-z-share.js 手掌低於網子的照片會被丟掉
  assert(lo.jerk < 0.08 && hi.jerk < 0.08 && off.jerk < 0.08, '空中彈了一下'); assert(/jy - blkLow\(av, R, dt, jy\)/.test(R0), 'driveReal 沒接上');
  const set = []; for (const d of ['js', 'src/gym/game']) for (const f of fs.readdirSync(path.join(dir, d))) if (f.endsWith('.js') && /_shotLow\s*=[^=]/.test(fs.readFileSync(path.join(dir, d, f), 'utf8'))) set.push(f);
  assert.deepEqual(set, ['09-z-share.js'], '只有拍分享圖可以把人標成跳低一點，現在有：' + set.join('、')); }
console.log('PASS 攔網：每一跳手都從臉前推上去、不閃、落地收手、身體不會被舊資料拉高');
