// 12-18 再一起打一場：有一邊按了再打的人一個都沒進來 → 伺服器取消這場（不計分），進來的人回大廳
//   （使用者「人都走光了…我就會被帶進一個2 VS 2全都是AI的賽局裡」，選「取消這場回大廳」）
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
const a = src.indexOf('        if (rk && rk.rematch) {'), b = src.indexOf("f: HOST_ID }); return; } }\n", a);
assert(a > 0 && b > a, '找得到再一起打的檢查');
const block = src.slice(a, b + "f: HOST_ID }); return; } }".length);
const run = (rk, present) => {
  const sent = [], set = new Set(present.map(id => ({ readyState: 1, meta: { id } })));
  const f = new Function('rk', 'set', 'cast', 'HOST_ID', 'name', 'console', block + '\n return "start";');
  const r = f(rk, set, (s, from, m) => sent.push(m), 'srv', 'ROOM', { log() {} });
  return { r: r === 'start' ? 'start' : 'cancel', sent };
};
const rk = (picks, count = 2) => ({ rematch: true, started: 0, plan: { count, picks } });
{ const k = rk(['qa', null, 'qb', null]), x = run(k, ['qa']); assert.equal(x.r, 'cancel', '1 對 1 再打、對面沒來：取消');
  assert.equal(k.cancelled, true); assert.ok(k.started > 0, '標成已處理，之後再請開賽也不開');
  assert.deepEqual(x.sent, [{ k: 'm', t: 'rk-cancel', d: { why: '對面沒有進來，這場取消（不計分）' }, f: 'srv' }], '通知房間裡的人'); }
assert.equal(run(rk(['qa', null, 'qb', null]), ['qa', 'qb']).r, 'start', '兩邊都到：照開');
assert.equal(run(rk(['qa', 'qc', 'qb', null]), ['qc', 'qb']).r, 'start', '每邊至少一個人到：照開（沒到的照舊電腦代打）');
assert.equal(run(rk(['qa', 'qc', 'qb', null]), ['qa', 'qc']).r, 'cancel', '對面唯一的人沒到：取消');
assert.equal(run({ started: 0, plan: { count: 2, picks: ['qa', null, 'qb', null] } }, ['qa']).r, 'start', '一般配對（不是再一起打）不受影響');
{ const six = Array(12).fill(null); six[2] = 'qa'; six[8] = 'qb'; six[9] = 'qd'; assert.equal(run(rk(six, 6), ['qa', 'qd']).r, 'start', '6 對 6 對面到一個就開'); assert.equal(run(rk(six, 6), ['qb', 'qd']).r, 'cancel', '6 對 6 我們這邊沒人：取消'); }
// 接線：再一起打開的房間帶 rematch、取消後不再補送進場、srv-start 先看 rk.cancelled、網頁收到 rk-cancel 回大廳
assert.ok(src.includes('ai: [n - teams[0].length, n - teams[1].length], rematch: true });'), '再一起打開的房間標 rematch');
assert.ok(src.includes('...(match.rematch ? { rematch: true } : {}) });'), '房間記下 rematch');
assert.ok(src.includes('if (rk.result || rk.cancelled || t - rk.at < NUDGE_WAIT'), '取消的不再補送進場通知');
assert.ok(src.indexOf('if (rk && rk.cancelled) return;') < a && src.indexOf('if (rk && rk.cancelled) return;') > src.indexOf("if (m.t === 'srv-start')"), '取消後再請開賽也不開');
const net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
assert.ok(/if \(t === 'rk-cancel'\) \{ if \(from === 'srv'\) \{ NET\.srvFailed = true; clearInterval\(NET\.rankedTimer\);[^\n]*__leavingOk = true; location\.href = window\.VBLobby\?\.home\(\)/.test(net), '網頁收到取消：顯示原因、回大廳（不跳確定離開）');
console.log('verify-rematch-cancel：通過');
