// 積分段位（使用者 2026-11-18 定）：網頁和台北伺服器共用這一份。前 10 場是「開啟天梯模式」（2026-12-10 使用者：原本叫定級；新玩家從 500 分開始，才會先遇到比較弱的電腦），先不顯示段位。
export const PLACEMENT_GAMES = 10;
export const TIERS = [
  { name: '菜雞', min: 0, icon: '🐣' },
  { name: '新手', min: 1001, icon: '🌱' },
  { name: '野場小白', min: 2001, icon: '🏐' },
  { name: '野場NPC', min: 3001, icon: '🤖' },
  { name: '系隊支柱', min: 5001, icon: '🧱' },
  { name: '系隊先發', min: 6001, icon: '⭐' },
  { name: '校隊撿球', min: 8001, icon: '🎽' },
  { name: '校隊先發', min: 9001, icon: '🏅' },
  { name: '職業隊', min: 10000, icon: '👑' },
];
export const tierIcon = name => TIERS.find(t => t.name === name)?.icon || '';
export function tierOf(rating) {
  let t = TIERS[0]; for (const x of TIERS) if (rating >= x.min) t = x;
  return t.name;
}
export const tierFloor = rating => { let m = 0; for (const x of TIERS) if (rating >= x.min) m = x.min; return m; };

// 天梯球速（2026-12-07 使用者）：兩隊真人的平均分數到「系隊支柱」以上打 100%，以下打 70%；一場所有人一樣。只有自訂房間和練習能自己選
export const RANKED_FAST = 5001;
export const rankedSpeed = avg => (Number.isFinite(avg) && avg >= RANKED_FAST ? 1 : 0.7);

// 保段盾牌（2026-12-07 使用者）：新手以上每升到一個新段位（含定級完成）拿 2 個；在段位底分再輸、會掉段時用掉 1 個、分數停在底分；
//   分數後來往上不會補；盾牌用完再掉到底分以下就掉段（盾牌歸零）。中途離開的人不擋
// prev：這場之前 { rating, games, shields, floor（盾牌屬於哪個段位的底分）}；c：rankedChanges 的一筆 { before, delta, after, … }
export const SHIELDS = 2;
export function applyShields(c, prev, left = false) {
  const g0 = Number.isFinite(prev?.games) ? prev.games : 0, placed = g0 >= PLACEMENT_GAMES, done = g0 + 1 >= PLACEMENT_GAMES;
  const f0 = tierFloor(c.before);
  let s = Number.isFinite(prev?.shields) && prev.floor === f0 ? Math.max(0, Math.min(SHIELDS, prev.shields)) : 0, after = c.after, used = false, got = false;
  if (placed && !left && c.delta < 0 && f0 >= TIERS[1].min && after < f0 && s > 0) { after = f0; s--; used = true; }
  const f1 = tierFloor(after);
  if (done && f1 >= TIERS[1].min && (f1 > f0 || !placed)) { s = SHIELDS; got = true; }
  else if (f1 !== f0) s = 0;
  return { ...c, after, delta: after - c.before, shields: s, floor: f1, shieldUsed: used, shieldGot: got };
}

// 給畫面用：{ rating, tier（定級中是 null）, placed（已打場數）, shields（保段盾牌，定級中／菜雞是 0）}
export function rankView(r) {
  const rating = Number.isFinite(r?.rating) ? r.rating : 500, games = Number.isFinite(r?.games) ? r.games : 0, placed = games >= PLACEMENT_GAMES;
  const shields = placed && Number.isFinite(r?.shields) && r.floor === tierFloor(rating) && rating >= TIERS[1].min ? r.shields : 0;
  return { rating, placed: games, tier: placed ? tierOf(rating) : null, shields };
}
