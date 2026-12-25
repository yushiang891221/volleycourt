// 12-25 使用者「今天伺服器真的很不穩定一直發生斷線」：比賽中資料停住 2 秒以上、整房一起暫停，都要記一筆（只有次數和秒數）
//   真的從 14-loop.js 切出那兩段來跑：一格 16 毫秒、伺服器每 80 毫秒送一次畫面
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/gym/game/14-loop.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i > 0 && j > i, '找不到 ' + a); return src.slice(i, j); };
const code = cut('const MATCH_PERF = {', '\n') + '\n' + cut('function matchPerfTick(', 'let GPU_NAME');
function game() {
  const notes = [], VM = { on: true, phase: 'rally', host: false, hostId: 'srv', netPaused: false, team: [['a'], ['b']], ai: new Map(), wire: { rxAt: 1 } }, walk = { on: true }, RP = { on: false }, document = { visibilityState: 'visible' };
  const g = new Function('VM', 'walk', 'RP', 'document', 'NET', 'PHONE_VIEW', 'phoneCalm', 'batStart', 'globalThis', code + '\nreturn { tick: matchPerfTick, note: matchStopNote, M: MATCH_PERF };')(VM, walk, RP, document, { lat: new Map() }, false, () => false, () => {}, { errReport: { note: (k, m, x) => notes.push([k, m, x]) } });
  let now = 1000; const run = (sec, frames = true) => { for (const end = now + sec * 1000; now < end;) { now += 16; if (frames && now - VM.wire.rxAt >= 80) VM.wire.rxAt = now; g.tick(now); } };
  return { VM, RP, run, end: (why) => { g.note(why); return notes; } };
}
{ const g = game(); g.run(60); assert.equal(g.end('over').length, 0, '順的比賽不送'); }
{ const g = game(); g.run(5); g.run(1.2, false); g.run(5); assert.equal(g.end('over').length, 0, '停 1.2 秒不送（順暢度紀錄已經有）'); }
{ const g = game(); g.run(5); g.run(3, false); g.run(5); g.run(6, false); g.run(5); const [k, m, x] = g.end('over')[0];
  assert.deepEqual([k, m, x.d2[0], x.d5[0]], ['net', '比賽中停住', 1, 1]); assert.ok(Math.abs(x.d2[1] - 3) < 0.3 && Math.abs(x.d5[1] - 6) < 0.3, JSON.stringify(x)); assert.equal(x.ps, undefined); assert.equal(x.left, undefined); }
{ const g = game(); g.run(5); g.VM.netPaused = true; g.run(8); g.VM.netPaused = false; g.run(5); g.VM.netPaused = true; g.run(4); g.VM.netPaused = false; g.run(1); const x = g.end('over')[0][2];
  assert.equal(x.ps[0], 2, '整房暫停兩次'); assert.ok(Math.abs(x.ps[1] - 12) < 0.3); assert.equal(x.d2, undefined, '暫停中照樣收得到畫面，不算自己停住'); }
{ const g = game(); g.run(5); g.run(7, false); const x = g.end('leave')[0][2]; assert.ok(Math.abs(x.left - 7) < 0.3, '停著等不到就離開'); assert.equal(x.end, 'leave'); }
{ const g = game(); g.run(5); g.RP.on = true; g.run(6, false); assert.equal(g.end('leave').length, 0, '看精華時資料會停，不算'); g.RP.on = false; g.run(3); assert.equal(g.end('leave').length, 0); }
{ const g = game(); g.run(5); g.run(3, false); g.run(1); const x = g.end('over')[0][2]; assert.deepEqual(Object.keys(x).sort(), ['d2', 'end', 'min', 'six'], '只有次數、秒數、幾分鐘、2 打 2 或 6 打 6、怎麼結束'); }
{ const g = game(); g.VM.phase = 'over'; g.run(1); g.run(6, false); g.VM.phase = 'rally'; g.run(0.1, false); g.run(5); assert.equal(g.end('over').length, 0, '開始記之前就很久沒資料（剛切回來），不算停住'); }
console.log('PASS 停住 2 秒以上、整房暫停都有記，順的和看精華不記');
