'use strict';
// 12-30 使用者「這個攔網的圖也太怪了吧」：分享圖把一段錄影在一瞬間重播完，動作卻照真的時鐘走 → 攔網的手還沒舉起來就拍了，球也跟著跑到肚子前
//   檢查：重建時整段照錄影的時間走、走完一定收回；攔網那張直接擺成手打直壓過網子；手比網子低的不拿來拍；最好那項拍不出來會換下一項；比分自己的在前
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), net = rd('src/gym/game/07-net.js'), sh = rd('src/gym/game/09-z-share.js'), mr = rd('js/match-result.js');
const cut = (s, a, z) => { const i = s.indexOf(a); assert(i >= 0, '找不到 ' + a); return s.slice(i, s.indexOf(z, i) + z.length); };
let now = 1e6; const RP = { on: false, t: 3 }, c = vm.createContext({ performance: { now: () => now }, RP, clamp: (v, a, b) => Math.min(b, Math.max(a, v)) });
vm.runInContext(cut(net, 'let SHARE_CLK = null;', '\n') + cut(net, 'const rcvClock = ', '\n') + ';globalThis.T = (v) => { SHARE_CLK = v; return rcvClock(); };', c);
assert.equal(c.T(null), 1e6, '平常照真的時間'); assert.equal(c.T(4200), 4200, '分享圖照錄影的時間'); assert.equal(c.T(0), 0, '時間 0 也算'); RP.on = true; assert.equal(c.T(4200), 3000, '重播照重播的時間');
// 真的跑一次攔網姿勢：起跳到碰球 0.3 秒的錄影，在一瞬間重播完，手要是直的
{ const P = cut(net, 'const blkState = ', '// 球再幾秒到手上'), AV = vm.createContext({ performance: { now: () => now }, RP: { on: false }, clamp: c.clamp, rcvFix() {}, THREE: { Vector3: class {} } });
  vm.runInContext(cut(net, 'let SHARE_CLK = null;', '\n') + cut(net, 'const rcvClock = ', '\n') + `
    const mk = (sh) => ({ sh: [[sh, 0], [sh, 0]] }), AVP = { blkRise: mk(-1.2), blkDown: mk(-1.2), blkLand: mk(-0.6), idle: mk(0) }, avMix = (a, b, k) => ({ ...b, sh: a.sh.map((q, i) => q.map((v, j) => v + (b.sh[i][j] - v) * k)) });
    ${P}
    globalThis.run = (clk) => { const av = { real: {}, body: { position: { y: 0 } }, _b: mk(0) }; let q; for (let i = 0; i <= 10; i++) { SHARE_CLK = clk ? i * 33 : null; av.body.position.y = Math.min(0.5, i * 0.06); q = blkPose(av, { sh: [[-2.78, 0], [-2.78, 0]], bk: 1 }, i > 1); } SHARE_CLK = null; return q.sh[0][0]; };`, AV);
  assert(AV.run(true) < -2.6, '照錄影的時間：手要打直，實際 ' + AV.run(true)); assert(AV.run(false) > -1.3, '（證明檢查有用）照真的時鐘：手還在下面'); }
const shot = cut(sh, 'async function shareShot(', '\n// ---- 疊上數據');
assert(/SHARE_CLK = f\.t \* 1000;/.test(shot)); assert.equal((shot.match(/SHARE_CLK = null;/g) || []).length, 2, '擺完和出錯都要收回'); assert(/finally \{\s*SHARE_CLK = null;/.test(shot));
{ const i = shot.indexOf('SHARE_CLK = f.t'), body = shot.slice(i, shot.indexOf('SHARE_CLK = null;', i)); assert(!/\bawait\b/.test(body), '中間不能停下來等，不然比賽裡的人會用到錄影的時間'); }
assert(/c === 'blk' \? \[9, 0\] : null;/.test(shot), '攔網也要直接擺成碰到球的樣子'); assert(/palm\.y < NETS\[state\.net\]\.h\) return null;/.test(shot), '手比網子低的不拿來拍');
assert(/for \(const \[c\] of has\) \{ const r = await shareCards\(info, c\); if \(r\) return r; \}/.test(sh), '拍不出來就換下一項');
{ const m = /\.replace\((\/\^\(\\d\+\)：\(\\d\+\)\$\/), myTeam === 1 \? '\$2：\$1' : '\$1：\$2'\)/.exec(mr); assert(m, '比分要自己的在前'); assert.equal('14：16'.replace(/^(\d+)：(\d+)$/, '$2：$1'), '16：14'); }
console.log('PASS 分享圖：照錄影的時間擺姿勢、攔網手打直、手沒過網不拍、比分自己的在前');
