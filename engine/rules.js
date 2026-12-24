// 比賽引擎：排球規則（B2）。網頁和台北伺服器共用。
// 只做「判定」：輸入比賽狀態和事實，輸出判定結果（犯規代碼、下一步）。不碰畫面、位置計算、AI、提示文字、時間。
// 犯規的提示文字由遊戲那邊照代碼組出來（FAULT 代碼見下方）。
//
// 比賽狀態 M（遊戲裡就是 VM）會用到的欄位：
//   phase 'serve'｜'rally'｜'dead'｜'over'；touch {team, n, last, blk, serve}；sc [0,0]；srvTeam；
//   ext 救球中（球從標誌桿外側飛到對面、還能救）：null｜{ team 救球的隊, out 哪一側（球場 z 的正負號） }；
//   six 是否照 6 人制規則（含 3～5 人的小人數輪轉）；to 每局幾分；bestOf 幾局制；sets [0,0]；swap8 決勝局 8 分換場了沒
export const FAULT = {
  BACK_BLOCK: 'backBlock',     // 後排攔網
  BACK_ATTACK: 'backAttack',   // 後排在 3 公尺線前起跳攻擊
  SERVE_BLOCK: 'serveBlock',   // 攔網發球
  SERVE_ATTACK: 'serveAttack', // 在前區把高過網的發球直接打回去
  DOUBLE: 'double',            // 同一人連續碰兩次
  FOUR: 'four',                // 一隊碰四次
  HELD: 'held',                // 舉球持球
  SET_DOUBLE: 'setDouble',     // 舉球兩手沒同時碰到
  UNDER: 'under',              // 球從網子下面過去
  OUTSIDE: 'outside',          // 球從標誌桿外側過網（不能救的）
  EXT_BACK: 'extBack',         // 救球時球沒有從同一側的標誌桿外側回來
  EXT_TOUCH: 'extTouch',       // 對方救球時去碰球
  NET_RETURN: 'netReturn',     // 對方攻擊過來（扣、吊）、第一下就直接扣回去（當攔網用）＝觸網：攻擊過來的球只能攔網（2026-11-18 使用者要求：扣球判定寬，扣回去太好用）
};
const ATTACK = new Set(['spike', 'tip', 'hit']), HARD = new Set(['spike', 'hit']);   // HARD＝扣球（跳扣、站著扣）

// 這一下觸球要不要算進比賽：發球階段只認輪到的人發出去的那一下
export function touchCounts(M, id, kind, server) {
  return !(M.phase === 'serve' && (kind !== 'serve' || id !== server));
}

// 判一次觸球（呼叫前遊戲已經確認 touchCounts、而且是比賽球）。會更新 M.phase／M.touch。
// t：{ team, id, kind,
//      back（6 人制：這個人在後排）, aboveNet（擊球點整顆高過網子上緣）, jumpX（起跳點離中線多遠，不知道時 null）, exactJump（jumpX 是真的起跳點）,
//      ballX（球離中線多遠）, setFault（這顆球帶著的舉球犯規 'held'｜'double'｜null） }
// 回傳：{ serveStart: true }｜{ fault: 代碼, loser: 輸掉的隊 }｜{ ok: true, block, first（這隊的第一下）}
export function judgeTouch(M, t) {
  const { team, id, kind } = t;
  const prevKind = M.touchKind; M.touchKind = kind;   // 上一下是什麼（扣球扣回去要用）；放在 touch 外面，touch 的格式不變
  if (M.phase === 'serve') { M.phase = 'rally'; M.touch = { team, n: 3, last: id, serve: true }; return { serveStart: true }; }
  if (M.phase !== 'rally') return { ignored: true };
  if (M.ext) {
    if (team !== M.ext.team) return { fault: FAULT.EXT_TOUCH, loser: team };
    if (t.ownSide) M.ext = null;   // 連線：其實在球過網之前就碰到了，只是訊息晚到（裁判把球退回自己這邊）→ 不算救球
  }
  if (M.six && t.back) {
    if (kind === 'block') return { fault: FAULT.BACK_BLOCK, loser: team };
    if (ATTACK.has(kind) && t.aboveNet && t.jumpX != null && Math.abs(t.jumpX) < (t.exactJump ? 3 : 2.6)) return { fault: FAULT.BACK_ATTACK, loser: team };
  }
  if (M.touch.serve && team !== M.touch.team) {
    if (kind === 'block') return { fault: FAULT.SERVE_BLOCK, loser: team };
    if (ATTACK.has(kind) && t.aboveNet && Math.abs(t.ballX) < 3) return { fault: FAULT.SERVE_ATTACK, loser: team };
  }
  // 連擊、四次擊球；攔網不算一次，攔網的人也可以再碰下一球
  const block = kind === 'block';
  // 2026-12-06 使用者：隊友同時碰球算兩下（攔網除外）→ 2026-12-17 使用者「算一顆」：改成只算一下（球照樣噴，在 11-volley-control）
  // 2026-12-11 使用者：以前偷偷排先後（id 算前一下、t.with 算後一下、t.with 不能接下一球），畫面看不出誰先誰後 → 不分先後：
  //   兩個人都不算「上一個碰的」（last＝null），下一球誰接都可以；同一對人接著再碰（另一個還在旁邊）只算一下，不會又變同時碰球
  const pairAgain = M.touch.team === team && Array.isArray(M.touch.pair) && M.touch.pair.includes(id) && M.touch.pair.includes(t.with);
  const sim = !block && t.with != null && t.with !== id && !pairAgain, n0 = 1, last = sim ? null : id, pair = sim ? [id, t.with] : null;
  if (team === M.touch.team) {
    if (block) { M.touch.last = id; M.touch.blk = true; return { ok: true, block: true, sameTeamBlock: true }; }
    // 2026-12-11 使用者：1 打 1（隊上只有一個人）可以自己連續碰，接→舉給自己→扣；一樣最多 3 下
    if (M.touch.last === id && !M.touch.blk && !(M.team && M.team[team] && M.team[team].length === 1)) return { fault: FAULT.DOUBLE, loser: team };
    M.touch.n += n0; M.touch.last = last; M.touch.blk = false; M.touch.pair = pair;
    if (M.touch.n > 3) return { fault: FAULT.FOUR, loser: team };
  } else {
    // 球從對面過來：對面最後一下是攻擊（扣、吊）、這邊沒攔網直接扣回去
    if (!block && HARD.has(kind) && !M.touch.serve && ATTACK.has(prevKind)) return { fault: FAULT.NET_RETURN, loser: team };
    M.touch = { team, n: block ? 0 : n0, last, blk: block, pair };
  }
  if (t.setFault && kind === 'set') return { fault: t.setFault === 'held' ? FAULT.HELD : FAULT.SET_DOUBLE, loser: team, setFaultUsed: true };
  return { ok: true, block, sim, first: !block && M.touch.team === team && M.touch.n === n0, setFaultUsed: !!t.setFault };
}

// 球越過網子那個平面（沒有碰到網子、標誌桿）。會更新 M.ext。
// c：{ from 球從哪一隊那邊過去, out 0＝兩根標誌桿中間｜1、-1＝哪一側的標誌桿外面, under 從網子下面, canSave 有沒有隊友可以救 }
// 正式規則：第一球（攔網不算一次）從標誌桿外側飛到對面，隊友可以追過去，從「同一側」的標誌桿外側打回來，再用第三球打過網。
//   第二球才飛出去：第三球打回自己這邊就沒有球可以過網了，所以直接算失分；發球也不行。
// 回傳：{ fault, loser }｜{ ext: true }（開始救球）｜{ back: true }（救回來了）｜{}
export function judgeCross(M, c) {
  const e = M.ext;
  if (e) {
    if (c.from !== e.team && !c.under && c.out === e.out) { M.ext = null; return { back: true }; }
    return { fault: c.under ? FAULT.UNDER : FAULT.EXT_BACK, loser: e.team };
  }
  if (c.under) return { fault: FAULT.UNDER, loser: c.from };
  if (!c.out) return {};
  const T = M.touch;
  if (c.canSave && !T.serve && T.team === c.from && T.n <= 1) { M.ext = { team: c.from, out: c.out }; return { ext: true }; }
  return { fault: FAULT.OUTSIDE, loser: c.from };
}

// 得一分。會更新 M.sc、M.srvTeam、M.sets、M.swap8、M.phase。
// 回傳：{ sideOut（換發球權：6 人制要輪轉、2 人要換發球員）, next: 'serve'｜'nextSet'｜'over'｜'swap', setWon }
export function scorePoint(M, win) {
  M.phase = 'dead'; M.ext = null; M.sc[win]++;
  const sideOut = win !== M.srvTeam; if (sideOut) M.srvTeam = win;
  const a = M.sc[0], b = M.sc[1], hi = Math.max(a, b);
  if (M.six) {
    const deciding = M.bestOf > 1 && M.sets[0] + M.sets[1] === M.bestOf - 1, to = deciding ? 15 : M.to;
    if (hi >= to && Math.abs(a - b) >= 2) { M.sets[win]++; return { sideOut, setWon: true, next: M.sets[win] >= Math.ceil(M.bestOf / 2) ? 'over' : 'nextSet' }; }
    if (deciding && !M.swap8 && hi === 8) { M.swap8 = true; return { sideOut, next: 'swap' }; }
    return { sideOut, next: 'serve' };
  }
  // 2 對 2：一局（舊的）或多局（M.bestOf 3／5，決勝局先到 15 分）；跟 6 對 6 一樣 Deuce 到贏 2 分為止
  //   （12-18 使用者「加一個比賽 DUECE 到贏為止 所以不會中途 17 結束」：以前打到 to＋2 分直接拿下，15 分的局 17:16 就結束）
  const multi = M.bestOf > 1, deciding2 = multi && M.sets[0] + M.sets[1] === M.bestOf - 1, to2 = deciding2 ? Math.min(15, M.to) : M.to;
  const won2 = hi >= to2 && Math.abs(a - b) >= 2;
  if (!multi) return { sideOut, next: won2 ? 'over' : 'serve' };
  if (won2) { M.sets[win]++; return { sideOut, setWon: true, next: M.sets[win] >= Math.ceil(M.bestOf / 2) ? 'over' : 'nextSet' }; }
  return { sideOut, next: 'serve' };
}

// 球落地：x、z 是落點在球場座標（x 離中線、z 離中心線），sg 是 0 隊在哪一邊（-1／1），touchTeam 最後碰球的隊（沒有人碰過是 -1）
// 回傳：{ inside, winner, out }
export function judgeLanding(x, z, sg, touchTeam, R) {
  const inside = Math.abs(x) <= 9 + R && Math.abs(z) <= 4.5 + R, sideTeam = Math.sign(x) === sg ? 0 : 1;
  if (inside) return { inside, winner: 1 - sideTeam, out: false };
  const lose = touchTeam < 0 ? sideTeam : touchTeam;
  return { inside, winner: 1 - lose, out: true };
}

// 發球：裁判在換發球後 2.5 秒吹哨，吹哨後 8 秒內要發出去（連線的人多給 1.5 秒傳送時間）
export const SERVE_WHISTLE_MS = 2500, SERVE_LIMIT_MS = 8000, SERVE_NET_GRACE_MS = 1500;

// 12-25 使用者「常常會發生人穿過網子的問題 我覺得這個要嚴查」：不管哪個功能挪人（走路、撞人、跳、撲、擊掌、補間），最後都過這一關
//   nets＝[[x1, z1, x2, z2], …] 每面網子在地上的線（兩根柱子之間）；柱子外側繞過去是合法的，不擋
export function netCross(x0, z0, x1, z1, nets) {   // 這一步有沒有從網子中間穿過去
  for (const [ax, az, bx, bz] of nets) {
    const L = Math.hypot(bx - ax, bz - az); if (!(L > 0)) continue; const ux = (bx - ax) / L, uz = (bz - az) / L;
    const s0 = (z0 - az) * ux - (x0 - ax) * uz, s1 = (z1 - az) * ux - (x1 - ax) * uz; if (!(s0 * s1 < 0)) continue;
    const t0 = (x0 - ax) * ux + (z0 - az) * uz, t1 = (x1 - ax) * ux + (z1 - az) * uz, t = t0 + (t1 - t0) * s0 / (s0 - s1);
    if (t > 0 && t < L) return true;
  }
  return false;
}
// 穿過去了、或貼得比 gap 還近 → 停在原來那一側、離網 gap（沿著網子還能走）；沒事回 null
export function netGate(x0, z0, x1, z1, nets, gap) {
  let hit = false;
  for (const N of nets) {
    const [ax, az, bx, bz] = N, L = Math.hypot(bx - ax, bz - az); if (!(L > 0)) continue; const ux = (bx - ax) / L, uz = (bz - az) / L;
    const s0 = (z0 - az) * ux - (x0 - ax) * uz, s1 = (z1 - az) * ux - (x1 - ax) * uz, t1 = (x1 - ax) * ux + (z1 - az) * uz, over = netCross(x0, z0, x1, z1, [N]);
    if (!over && !(t1 > 0 && t1 < L && Math.abs(s1) < gap - 1e-6)) continue;
    const side = (over ? Math.sign(s0) : Math.sign(s1) || Math.sign(s0)) || 1;
    x1 = ax + ux * t1 - uz * side * gap; z1 = az + uz * t1 + ux * side * gap; hit = true;
  }
  return hit ? [x1, z1] : null;
}
