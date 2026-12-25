// ---------------------------------------------------------------- 電腦等球時的站姿和看哪裡（12-24）
// 使用者 12-24「電腦在場上很生硬」「不會死板的站著」：以前沒輪到接球就直直站著、球在對面時身體固定朝正前方。
//   站姿：站著和蹲低之間，球越快要過來蹲越低；每個人習慣的高低不一樣。看哪裡：身體朝著球，最多往旁邊轉 50 度（不會背對網子）
// 只動畫面、每台自己算，連線資料不變；先只做 2 對 2。墊步、轉身追球、得分反應在 07-z-life.js
const AIL = { on: !/[?&]noailook\b/.test(location.search), side: 0.87 };   // noailook＝拍前後對照用
const ailBend = (a) => a._ailB ?? (a._ailB = 0.8 + 0.4 * ((String(a.id).split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) * 2654435761 >>> 0) / 4294967296));
function ailOn() { return AIL.on && VM.on && !VM.six && (VM.phase === 'rally' || VM.phase === 'serve'); }
// 要蹲多低（0＝站著、1＝接球準備那麼低）
function ailLow(a, B, dt) {
  const sd = vmSide(a.team), T = VM.touch || {}; let w = 0.22;
  const srv = VM.host ? vmServer() : VM.srvId, fly = VM.host ? T.serve : !VM.tc;
  if (VM.phase === 'serve') w = !srv || vmTeamOf(srv) === a.team ? 0.24 : emoTossed() ? 0.72 : 0.42;
  else if (B) w = fly && T.team !== a.team ? 0.75 : T.team !== a.team ? (T.n >= 2 ? 0.7 : T.n === 1 ? 0.45 : 0.36) : T.n >= 3 || Math.sign(B.x) !== sd ? 0.36 : T.last === a.id ? 0.24 : 0.4;
  w = clamp(w * ailBend(a), 0, 0.85); a._ailW = (a._ailW ?? w) + (w - (a._ailW ?? w)) * Math.min(1, dt * 5); return a._ailW;
}
function ailPose(a, B, dt) { return { ...avMix(AVP.idle, AVP.ready, ailLow(a, B, dt)), rest: true }; }
// 球在對面時臉朝哪：朝球（發球前看發球的人），最多往旁邊轉 50 度
function ailFace(net, x, z, b) {
  let px, pz; if (b) { px = b.m.position.x; pz = b.m.position.z; } else { const srv = VM.host ? vmServer() : VM.srvId, q = srv && vmPos(srv); if (!q) return net; [px, pz] = vmW(q.x, q.z); }
  const to = Math.atan2(px - x, pz - z), d = Math.atan2(Math.sin(to - net), Math.cos(to - net));
  return Math.abs(d) > 2.2 ? net : net + clamp(d, -AIL.side, AIL.side);   // 在正後面（自己隊發球）：看對面就好，不扭著脖子
}
function vmMindOf(...a) { return aiEngine().vmMindOf(...a); }   /* 電腦自己決定在做什麼（engine/ai.js） */
if (/[?&]debug\b/.test(location.search)) window.__aiMind = (id) => { const a = VM.ai.get(id); return a ? vmMindOf(a) : null; };   // 檢查、錄影用：這個電腦現在在做什麼、為什麼
// 12-25 使用者「電腦舉球手接觸到球的時間都很短」：以前碰到的那一格球就飛走了 → 球在手上停 0.07 秒，再用 0.14 秒順順地接回真正的球路
//   只停畫面（跟擊中停頓 HSTOP 同一套，11-volley-control.js hsSwap）；判定、球路、連線都不變。只管電腦舉的，真人舉的照舊
function ailSetHold(b, kind, x, z) {
  if (!AIL.on || !b || !b.m || !VM.on || RP.on || reduceMotion) return;
  HSTOP.list = HSTOP.list.filter((h) => h.b !== b || !h.soft);   // 球又被碰到：上一次的停頓馬上結束
  if (kind !== 'set' || HSTOP.ft > 40) return;   // 每秒不到 25 張就不停
  const [lx, lz] = vmL(x, z); let who = null, bd = 1.4;
  for (const id of [...VM.team[0], ...VM.team[1]]) { const q = id && vmPos(id); if (!q) continue; const d = Math.hypot(q.x - lx, q.z - lz); if (d < bd) { bd = d; who = id; } }
  if (who && VM.ai.has(who)) HSTOP.list.push({ b, p: b.m.position.clone(), t0: performance.now(), hold: 70, cu: 140, soft: true });
}
