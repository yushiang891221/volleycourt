// 12-29 顯示晶片落後時先不畫（11-z-gpu-queue.js）：以前載入時排到 51 張，蓋子一收、剛開打就停 1～2 秒
const fs = require('fs'), path = require('path'); let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src/gym/game', f), 'utf8');
const make = (ua, phone, fast) => { const done = new Set(); let n = 0, lost = false;
  const gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, TIMEOUT_EXPIRED: 9, fenceSync: () => ++n, clientWaitSync: (s) => done.has(s) ? 1 : 9, deleteSync() {}, isContextLost: () => lost };
  const api = new Function('renderer', 'navigator', 'PHONE_VIEW', 'gameFast', src('11-z-gpu-queue.js') + ';return { GPUQ, gpuLate, gpuMark };')({ capabilities: { isWebGL2: true }, getContext: () => gl }, { userAgent: ua }, phone, fast);
  return { ...api, done, lose() { lost = true; } }; };
const PC = 'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36', IOS = 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile Safari/604.1';
{ const Q = make(PC, false, true); let skip = 0; for (let i = 0; i < 300; i++) { if (i >= 3) Q.done.add(i - 2); if (Q.gpuLate(i * 16)) skip++; else Q.gpuMark(i * 16); } ok(skip === 0, '來得及的電腦（慢 3 張）：一張都不少畫'); }
{ const Q = make(PC, false, false); let t = 0, drawn = 0, most = 0, fin = 0; for (; t < 5000; t += 16) { while (fin < drawn && (fin + 1) * 100 <= t) Q.done.add(++fin); if (!Q.gpuLate(t)) { Q.gpuMark(t); drawn++; } most = Math.max(most, drawn - fin); } ok(most <= 8 && drawn >= 45, `每張要 0.1 秒的電腦：最多排 ${most} 張、5 秒還是畫了 ${drawn} 張`); }
{ const Q = make(PC, false, true); let last = 0, most = 0, off = 0, after = 0; for (let t = 0; t < 6000; t += 16) { if (Q.gpuLate(t)) continue; Q.gpuMark(t); most = Math.max(most, t - last); last = t; if (!Q.GPUQ.on) { off ||= t; after++; } } ok(most <= 520 && off && off < 2500 && after > 200, `一直等不到「畫好了」：最多隔 ${most} 毫秒一定畫，${off} 毫秒後關掉、每格照畫`); }
{ const Q = make(PC, false, true); Q.gpuMark(0); Q.gpuMark(16); ok(Q.gpuLate(200), '落後 0.1 秒以上：這格不畫'); Q.lose(); ok(!Q.gpuLate(300) && Q.GPUQ.q.length === 0, '畫面被收回：清掉重來'); }
{ const A = make(PC, true, true), I = make(IOS, true, false); A.gpuMark(0); I.gpuMark(0); ok(!A.GPUQ.q.length && !I.GPUQ.q.length, '手機比賽中、iPhone：不用這套'); }
ok(/const late = !force && !RP\.on && gpuLate\(now\)/.test(src('14-loop.js')) && /const paint = !late && /.test(src('14-loop.js')), '強迫畫、重播照常畫；其他時候落後就先不畫');
process.exit(bad ? 1 : 0);
