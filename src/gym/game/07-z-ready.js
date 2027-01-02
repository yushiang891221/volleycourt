// ---------------------------------------------------------------- 樣板一球第一段：旁邊的人準備好、落地有重量（12-29）
// 使用者 12-28「先做樣板一球」：以前沒輪到的人直直站著、手垂著，落地膝蓋彎一點就走
// 只有樣板開關開著才有 LIFE.ready（js/settings.js sample，正式站關）；關著時 lifePose 完全照舊。擺姿勢在 js/avatar-ready.js
// 每格算給一個人：av._rd＝{ w 預備姿勢幾成, s 時間快慢（重播慢動作）, sp 走多快, look 看哪裡, n 第幾次落地, k 落地多重, r 這個人的習慣 0～1 }
//   12-29 省計算：站姿和預備之間只看壓低幾成 → 分 512 段，每段算一次存著大家共用（一段不到 0.1 度，下一步還會再順過；拿到的人只能讀、不能改）
if (typeof VBSettings !== 'undefined' && VBSettings.sample) LIFE.ready = (av, P, sp, air) => {
  if (!av.real || av._fpv || (av === TP.av && FPBODY.act)) { av._rd = null; av._stand = false; if (av.real && av.real.std) av.real.std.w = 0; /* 切回來不會閃一下剛剛的扠腰 */ return P; }   // 第一人稱看自己：不動，鏡頭不能跟著晃
  const now = performance.now(), X = av._rd || (av._rd = { w: 0, lo: 0, s: 1, sp: 0, look: null, n: 0, k: 0, r: (LIFE.rn = ((LIFE.rn || 0.31) + 0.618034) % 1), at: now, cAt: now, sAt: now, up: 0 });
  X.s = RP.on ? (RP.playing ? RP.speed : 0) : 1; const dt = Math.min(0.1, (now - X.at) / 1000) * X.s; X.at = now; X.sp = sp;
  // 落地：在空中多久＝多重
  if (air && !av.fall) X.up += dt; else { if (X.up > 0.12 && !av.fall) { X.n++; X.k = clamp(0.35 + (X.up - 0.2) * 1.5, 0.35, 1); } X.up = 0; }
  // 球在哪、現在要不要準備
  let b = null, lo = 0;
  if (RP.on) { for (const q of RP.ballsM.values()) if (q.visible) { b = q.position; break; } if (b) lo = b.y > 0.3 ? 0.78 : 0; }
  else if (VM.on) {
    if (!(now - LIFE.rT < 300)) { LIFE.rT = now; LIFE.rS = new Set([0, 1].flatMap((t) => VM.team[t]).map((id) => id && emoAvOf(id))); }   // 只有場上的人，場邊看球的照舊
    const q = VM.ball && balls.includes(VM.ball) ? VM.ball : null; b = q ? q.m.position : null;
    if (VM.phase === 'rally' && b) lo = Math.sign(vmL(av.g.position.x, av.g.position.z)[0]) === LIFE.bs ? 0.84 : 0.72;
    else if (VM.phase === 'serve') lo = emoTossed() ? 0.8 : 0.42;
    else b = null;
    if (!LIFE.rS.has(av)) { lo = 0; b = null; }
  } else if (P === AVP.ready || P === AVP.idle) {   // 練習：最近的那顆球；球正朝這個人飛過來就先壓低
    let m = 14, n = null; for (const q of balls) { const r = q.m.visible ? Math.hypot(q.m.position.x - av.g.position.x, q.m.position.z - av.g.position.z) : 99; if (r < m) { m = r; n = q; } }
    if (n) { const h = Math.hypot(n.v.x, n.v.z), to = (av.g.position.x - n.m.position.x) * n.v.x + (av.g.position.z - n.m.position.z) * n.v.z; if (P === AVP.ready) b = n.m.position; else if (h > 2.5 && n.m.position.y > 0.4 && to > 0.7 * m * h) { b = n.m.position; lo = 0.84; } }
  }
  if (av._held && av._held.visible || av.fall || av.realSeat != null) lo = 0;   // 拿著球要發球的人照舊
  // 裝置已經慢到自動降畫質：離鏡頭 8 公尺外、離球又遠的人只蹲低，不擺真人動作、頭不追球（落地照舊）；進出差 1 公尺，不會閃來閃去
  if (typeof gameLite === 'number' && gameLite >= 1) { const g = av.g.position, m = X.far ? 0 : 1, dc = Math.hypot(camera.position.x - g.x, camera.position.z - g.z), db = b ? Math.hypot(b.x - g.x, b.z - g.z) : 99; X.far = dc > 7 + m && db > 4 + m; } else X.far = false;
  X.look = X.far ? null : b;
  lo *= (0.93 + 0.14 * X.r) * (1 - lifeEase((sp - 1) / 1.2));   // 跑起來就放開，照原本的跑步
  X.lo += (lo - X.lo) * Math.min(1, dt * (lo > X.lo ? 5 : 8));
  const idle = !air && !av.fall && (P === AVP.idle || P.rest);
  if (!idle || sp > 0.3 || av._rx || av._spl || Math.abs(av._turn || 0) > 0.6 || av._ges || av._hi5 || av._bonk || av._bonkd) X.cAt = now;   // 有在動：等一下 LIFE.calm 照舊每張算
  X.w = X.far ? 0 : P === AVP.ready ? 1 : idle && !av._rx ? clamp(X.lo / 0.6, 0, 1) : 0;
  // 27-01-02 死球、等發球：站得像真人（js/avatar-ready.js STAND）。球一拋起來、自己一動、要做動作就馬上放掉；吹哨前後陸續壓低，不會全場一起蹲
  if (LIFE.sp !== VM.phase) { LIFE.sp = VM.phase; LIFE.st = now; }
  const wh = VM.on && VM.phase === 'serve' && !emoTossed(), t9 = VM.whT > LIFE.st - 300 && VM.whT < Infinity ? VM.whT - 700 : LIFE.st + (VM.sc && !(VM.sc[0] + VM.sc[1]) ? 9800 : 1800) /* 連線：哨音時間只有主機每球重設，加入的人拿到的是上一球的 → 從換成等發球那一刻自己算 */, me = av === TP.av;
  const can = idle && !RP.on && !X.far && !(av._held && av._held.visible) && av.realSeat == null && !av._rx && sp < 0.3 && (VM.on ? LIFE.rS.has(av) && (VM.phase === 'dead' || wh && now < t9 + 900 * X.r) : lo === 0);
  if (!can) { X.sAt = now; X.dn = wh && sp < 0.3 && idle ? 5 : 16; }
  const on = can && now - X.sAt > (me ? 900 : 120 + 300 * X.r);
  if (!on) X.sd = null;
  else if (!X.sd || now > X.sN) {   // 每 3～5.5 秒換一次：多半只換重心在哪隻腳，偶爾換站法；每個人不一樣
    const z = X.sz = ((X.sz ?? X.r) + 0.381966) % 1, o = X.sd, k = o && z < 0.55 ? o.k : z < 0.42 ? 0 : z < 0.66 ? 1 : z < 0.86 || me || !VM.on ? 2 : 3, s = o ? -o.s : z * 7 % 1 < 0.5 ? 1 : -1;
    X.sd = { k, s, n: (X.sc = (X.sc || 0) + 1) }; X.sN = now + 3000 + 2500 * ((z * 13) % 1); if (!o || o.k !== k) { const f = s > 0 ? 0 : 1, h = k === 3 ? 0.14 : 0.05 + 0.03 * X.r, q = k === 3 ? 0 : 0.15; X.sP = { ...AVP.idle, hab: [h, h], hip: [0.02, 0.02], kn: [0.04, 0.04], rest: true }; X.sP.hip[f] += q; X.sP.kn[f] += q; }
  }
  if (av._stand = !!X.sd) { X.lo = 0; return X.sP; }
  return idle && X.lo > 0.02 ? (LIFE.rm ||= [])[X.i = Math.round(X.lo * 512)] || (LIFE.rm[X.i] = { ...avMix(AVP.idle, AVP.ready, X.i / 512), rest: true }) : P;
};
// 手機省計算（12-29 使用者「等改輕一點再上正式站」）：站著沒事、離球遠的人，手腳三張算一次（一秒不到 30 張時兩張一次），中間平均接過去（07-net.js realSync、rsMid、rsNext），每張照樣都在動
//   照舊每張算：自己、電腦、重播、練習；跑、轉身、跳、撲救、墊步、炫技、擊掌、被打、得失分反應和這些事過後 0.6 秒內；球現在或 0.6 秒後在 4.5 公尺內
if (LIFE.ready) LIFE.calm = (av) => {
  const X = av._rd; if (!PHONE_VIEW || !VM.on || !X || av === TP.av || !(performance.now() - X.cAt > 600)) return false;
  const b = VM.ball, g = av.g.position; if (!b || !b.m) return true;
  const x = b.m.position.x - g.x, z = b.m.position.z - g.z, v = b.v; return Math.hypot(x, z) > 4.5 && !(v && Math.hypot(x + v.x * 0.6, z + v.z * 0.6) < 4.5);
};
