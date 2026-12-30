// 12-31 使用者「應該先坐起來再站起來，卻直接從躺的然後站起來」：躺平起身一定是 坐起來（手撐地）→ 腳踩回來 → 屁股離地時重心在腳上 → 站直；做到一半被打斷也一樣
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const A = 0.29, B = 0.27;   // 公仔的大腿、膝到腳踝（js/avatar-toy.js）；站著髖高 0.62
(async () => {
  const M = await import('../js/emote-keys.js'), end = M.emoKeyDuration('lie');
  const at = (t) => { const p = M.emoKeySample('lie', t, 1).pose, L = p.lie, feet = [0, 1].map((i) => { const a = p.hip[i] - L.pitch, b = a - p.kn[i]; return [L.d + A * Math.sin(a) + B * Math.sin(b), L.y - A * Math.cos(a) - B * Math.cos(b), L.d + A / 2 * Math.sin(a)]; });
    const tr = L.pitch + p.sp * 0.6, com = 0.66 * (L.d + 0.24 * Math.sin(tr)) + 0.1 * (feet[0][2] + feet[1][2]) + 0.07 * (feet[0][0] + feet[1][0]); return { t, d: L.d, y: L.y, pitch: L.pitch, feet, com, sh: p.sh[0][0] + tr }; };
  const S = []; for (let t = 1.62; t < end - 0.02; t += 1 / 60) S.push(at(t));
  assert(end <= 3.3, `整套不能拖（${end.toFixed(2)} 秒）`);
  const sit = S.find((q) => q.pitch > -0.5), off = S.find((q) => q.y > 0.13), up = S.find((q) => q.y > 0.3);
  assert(sit && sit.y < 0.1 && sit.sh > 0.2, '先坐起來：上身起來時屁股還在地上、手撐在身體後面'); assert(off.t - sit.t > 0.2, '坐著把腳收回來才離地');
  for (const q of S) { if (q.pitch < -0.35) assert(q.y < 0.125, `上身還往後倒時屁股不能離地（${q.t.toFixed(2)} 秒，髖高 ${q.y.toFixed(2)}）：那就是像木板一樣立起來`);
    for (const f of q.feet) assert(f[1] > 0.03 && f[1] < 0.13, `腳要在地上或只抬一點（${q.t.toFixed(2)} 秒，腳踝高 ${f[1].toFixed(2)}）`);
    if (q.y > 0.17) for (const f of q.feet) assert(Math.abs(f[0]) < 0.035, `屁股離地以後腳踩住不滑（${q.t.toFixed(2)} 秒，${f[0].toFixed(3)}）`);
    if (q.y > 0.2) assert(q.com > -0.075 && q.com < 0.13, `站起來時重心要在腳上（${q.t.toFixed(2)} 秒，${q.com.toFixed(3)}）`); }
  assert(up, '最後要站起來');
  // 被打斷：emoLieUp 從任何一刻接著做，不能木板立起來、有時限
  const net = src('src/gym/game/07-net.js'), i = net.indexOf('const LIE_UP ='), j = net.indexOf('\nfunction emoKeyPosition(', i); assert(i > 0 && j > i);
  const up1 = new Function('emoKeyDuration', 'emoKeySample', net.slice(i, j) + '\nreturn emoLieUp;')(M.emoKeyDuration, M.emoKeySample); let worst = 0;
  for (const hurry of [false, true]) for (let c = 0.05; c < end; c += 0.05) { const av = { _lieT: c }, dt = 1 / 60; let n = 0, k, last = M.emoKeySample('lie', c, 1).pose.lie.pitch; while ((k = up1(av, dt, hurry))) { n++; assert(n < 90, '打斷後 1.5 秒內要站好'); if (av._lieT > 1.61) assert(k.pitch > -0.35 || k.y < 0.125, '打斷時也要先坐起來'); assert(Math.abs(k.pitch - last) < 0.45, `打斷時身體不能跳（第 ${c.toFixed(2)} 秒打斷）`); last = k.pitch; } worst = Math.max(worst, n * dt); }
  assert(/emoLieUp\(av, dt/.test(net) && /emoLieCam\(time\)/.test(net), '沒接上'); assert(/!keyMoving && !\(typeof emoLieCam === 'function' && emoLieCam\(\)\)/.test(src('src/gym/game/05-walk.js')), '第一人稱被打斷時鏡頭要一直跟著頭（以前一格跳 24 公分）');
  assert(/DK\.ga === 3 \|\| DK\.gb === 3\) return/.test(net), '起身這段不能用公仔的軀幹貼地（腿會被推到空中）');
  console.log(`PASS 躺平起身：先坐起來 ${sit.t.toFixed(2)} 秒、屁股離地 ${off.t.toFixed(2)} 秒、站好 ${end.toFixed(2)} 秒；任何一刻被打斷最久 ${worst.toFixed(2)} 秒站好`);
})().catch((e) => { console.error(e); process.exit(1); });
