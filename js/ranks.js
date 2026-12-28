// 積分段位（使用者 2026-11-18 定）：網頁和台北伺服器共用這一份。前幾場是「定級賽」（新玩家從 500 分開始），先不顯示段位。
// 2026-12-28 使用者「5場就好」「一場100」「五場全贏進階到1000」、輸一場扣「40」：10 場改 5 場；定級賽固定贏 +100、輸 -40（不看對手、不看表現），定級完照舊 15～35。
//   五場全贏＝1000 分，補 1 分直接進「新手」（1001）。贏 5～0 場：1001／860／720／580／440／300
export const PLACEMENT_GAMES = 5, PLACEMENT_WIN = 100, PLACEMENT_LOSS = 40;
export function placementChange(c, games) {   // c：rankedChanges 的一筆；games：這場之前打過幾場。定級完的人原封不動
  if (!(games < PLACEMENT_GAMES)) return c;
  let after = Math.max(0, c.before + (c.won ? PLACEMENT_WIN : -PLACEMENT_LOSS));
  if (c.won && games + 1 >= PLACEMENT_GAMES && after === TIERS[1].min - 1) after++;
  return { ...c, delta: after - c.before, after, base: null, perf: 0, mb: 0 };   // base＝null：結算畫面不拆開寫「基本×表現」
}
export const TIERS = [
  { name: '菜雞', min: 0 },
  { name: '新手', min: 1001 },
  { name: '野場小白', min: 2001 },
  { name: '野場NPC', min: 3001 },
  { name: '系隊支柱', min: 5001 },
  { name: '系隊先發', min: 6001 },
  { name: '校隊撿球', min: 8001 },
  { name: '校隊先發', min: 9001 },
  { name: '職業隊', min: 10000 },
];
export function tierOf(rating) {
  let t = TIERS[0]; for (const x of TIERS) if (rating >= x.min) t = x;
  return t.name;
}
export const tierFloor = rating => { let m = 0; for (const x of TIERS) if (rating >= x.min) m = x.min; return m; };

// 天梯球速：12-07 起照分數分 70%／100%；12-16 使用者改成全部模式統一 70%（RANKED_FAST 留著給舊程式參考）
export const RANKED_FAST = 5001;
export const rankedSpeed = () => 0.7;   // 12-16 使用者「統一80%的速度」→ 晚上改「固定都70%就好」：天梯不再照分數分 70%／100%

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
