// 碰球的震動：往下一沉、彈回來（11-volley-control.js camShake）。2027-01-02 使用者「玩家視角更舒服」：以前每格各抽亂數，扣到那一下畫面一格上、一格下跳 5～18 公分
const fs = require('fs'), path = require('path'), G = (f) => fs.readFileSync(path.join(__dirname, '../src/gym/game/' + f), 'utf8'), s = G('11-volley-control.js');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? 'ok  ' : 'FAIL ') + m); };
const a = s.indexOf('function vbShake(t, amp) {'), src = s.slice(a, s.indexOf('\n}\n', s.indexOf('function camShake(dt) {')) + 3), S = new Function('return ' + /const VB_HIT_SHAKE = (\{.*?\});/.exec(s)[1])();
const mk = () => { const VB = {}; return { VB, ...new Function('VB', 'fxRandom', src + 'return { vbShake, camShake };')(VB, () => 0.9) }; };
function hit(fps, [t, amp], again) { const w = mk(); w.vbShake(t, amp); const y = [0]; for (let k = 0; k < fps * 1.5; k++) { if (again && k === Math.round(fps * 0.1)) w.vbShake(t, amp); w.camShake(1 / fps); y.push(w.VB.sy); } let jag = 0, step = 0; for (let k = 2; k < y.length; k++) { const p = y[k - 1] - y[k - 2], q = y[k] - y[k - 1]; if (p * q < 0) jag = Math.max(jag, Math.min(Math.abs(p), Math.abs(q))); step = Math.max(step, Math.abs(q)); } return { y, jag, step, low: -Math.min(...y), end: y.at(-1) }; }
for (const fps of [30, 60, 144]) { const r = hit(fps, S.spike); ok(r.low > S.spike[1] * 0.6, `${fps} 張：扣到還是有力道（往下沉 ${(r.low * 100).toFixed(1)} 公分）`); ok(r.jag < 0.025, `${fps} 張：不會一格上一格下（${(r.jag * 100).toFixed(1)} 公分）`); ok(r.y[1] < -0.005, `${fps} 張：第一格就有感覺，不會停住`); ok(r.end === 0, `${fps} 張：晃完回到原位`); }
{ const r = hit(60, S.spike, true); ok(r.step < 0.05 && r.low < S.spike[1] * 1.3, '還在晃又碰到球：接著晃，不疊加、不跳一下'); }
ok(/VB\.sy\) \{ camShake\(dt\)/.test(G('05-walk.js')) && /sh = VB\.sy \|\| 0/.test(G('11-y-phone-feel.js')), '第一人稱、第三人稱、手機都用同一個');
console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
