// ---------------------------------------------------------------- 顯示晶片來不及時，先不要再丟新的畫面給它
// 12-29 使用者「更順暢」：內建顯示晶片的電腦，載入時每一張要畫 0.1 秒，遊戲卻照每秒 60 張一直下 → 排隊排到 51 張、落後 1.4 秒；
//   載入畫面一收正好開打，畫面要等它把舊的都畫完，停 1.0＋0.9 秒（正式站電腦開局停頓最多的一種）。打到一半太重時也一樣：排越多，按了越晚看到。
//   → 每畫一張插一根旗子，最舊的那張等超過 0.1 秒還沒畫好，這一格就只更新、不畫，等它追上（來得及的電腦完全不會碰到）。
//   上限：最多 0.5 秒一定畫一張；連續 4 次都等不到任何一張畫好（那台瀏覽器不會回報）就關掉，照以前的畫法
//   手機只在開打前用（比賽中有自己的降畫質判斷）；iPhone 不用（問一次要等另一個行程，還沒量過划不划算）
const GPUQ = { q: [], n: 0, bad: 0, on: renderer.capabilities.isWebGL2 && (!/AppleWebKit/.test(navigator.userAgent) || /Chrome\//.test(navigator.userAgent)) };
function gpuLate(now) {
  const Q = GPUQ.q, gl = renderer.getContext(); if (!Q.length) return false;
  if (gl.isContextLost()) { Q.length = 0; return false; }
  while (Q.length && gl.clientWaitSync(Q[0].s, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(Q.shift().s); GPUQ.bad = 0; }
  if (Q.length < 2 || now - Q[0].t < 100) return false;
  if (now - Q[Q.length - 1].t > 500) { if (++GPUQ.bad >= 4) GPUQ.on = false; return false; }
  GPUQ.n++; return true;
}
function gpuMark(now) {
  if (!GPUQ.on || PHONE_VIEW && gameFast) { GPUQ.q.length = 0; return; }
  const gl = renderer.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) GPUQ.q.push({ s, t: now });
}
