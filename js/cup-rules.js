// 盃賽的賽程規則：台北伺服器（server/shared/cup.mjs）和大廳盃賽頁（js/cup.js）、頒獎台（js/cup-podium.js）共用這一份，兩邊算出來才會一樣。只有算法，不碰畫面、不連線。
//   12-24 使用者「一場接一場 但是如果沒辦法在一天打完呢 又或著中間需要休息呢」「考慮各種比賽的可能性 且考慮到主辦方須顧慮的多種面向」
//   → 比賽方式：ko 單淘汰、rr 循環賽（每隊都打過一次）、gko 分組循環＋淘汰（每組前兩名進淘汰賽）；ko／gko 可以加季軍戰
//   → 開打時間：兩隊都打完上一場＋場間休息、到了那一輪排定的時間、沒有被主辦暫停、同時場數沒滿 → 才開
// 賽程表 br：{ fmt, size, out:[報到不夠棄權的隊], wd:[中途退賽的隊], bo, hold?:{ until, why, at },
//   groups?:[[隊…]…], pre?:[[場…]…]（循環賽／分組賽，一輪一輪）, rounds:[[場…]…]（淘汰賽，循環賽是空的）, third?:場 }
//   一場：{ a, b, w, st:'wait|play|done|bye', at, end, sets, sc, log, room, ff 不戰, adj 主辦判定, go 主辦按了現在開打, g 第幾組 }；隊伍代號 0＝A，-1＝還不知道，null＝沒有這隊
//   位置 (r, i)：淘汰賽 r＝0…；季軍戰 r＝THIRD；循環／分組第 p 輪 r＝PRE＋p
export const PRE = 100, THIRD = -1, MIN = 60e3;
export const letter = (i) => String.fromCharCode(65 + i);   // 0 → A

// 春高那種籤位：第 1 籤跟最後一籤同一區、前面的籤輪空時剛好分散在整張表（8 籤：1 8 4 5 2 7 3 6）
export function seedOrder(size) {
  let s = [1];
  while (s.length < size) { const n = s.length * 2; s = s.flatMap((x) => [x, n + 1 - x]); }
  return s;
}

// ---------- 位置、名稱 ----------
export function matchAt(br, r, i) { return r >= PRE ? br?.pre?.[r - PRE]?.[i] : r === THIRD ? (i === 0 ? br?.third : undefined) : br?.rounds?.[r]?.[i]; }
// 全部的場次照打的順序：[{ r, i, m, s }]；s＝第幾階段（排時間用）。季軍戰跟決賽同一階段、同時開打（12-25 使用者「季軍戰跟冠軍戰同時打啊」）；同時只能打一場時季軍戰先打
export function allMatches(br) {
  const P = br?.pre?.length || 0, R = br?.rounds?.length || 0, out = [];
  (br?.pre || []).forEach((rd, p) => rd.forEach((m, i) => out.push({ r: PRE + p, i, m, s: p })));
  (br?.rounds || []).forEach((rd, r) => {
    if (r === R - 1 && br.third) out.push({ r: THIRD, i: 0, m: br.third, s: P + R - 1 });
    rd.forEach((m, i) => out.push({ r, i, m, s: P + r }));
  });
  return out;
}
// 第幾輪叫什麼（r 從 0 算、共 R 輪）：最後一輪決賽、倒數第二準決賽、第一輪預賽、中間的複賽
export function roundName(r, R) { const k = R - 1 - r; return k === 0 ? '決賽' : k === 1 ? '準決賽' : r === 0 ? '預賽' : '複賽'; }
// 分組賽後面的淘汰賽第一輪不叫預賽
const koName = (br, r) => { const n = roundName(r, br.rounds.length); return n === '預賽' && br.pre?.length ? '複賽' : n; };
// 「預賽 第 2 場」（12-20 使用者「沒有寫預賽第幾輪 或是複賽 決賽半決賽」）：同一輪兩場以上才加第幾場，輪空不算
export function matchLabel(br, r, i) {
  const m = matchAt(br, r, i); if (!m) return '';
  if (r === THIRD) return '季軍戰';
  if (r >= PRE) {
    const g = m.g | 0, same = br.pre.flat().filter((x) => (x.g | 0) === g), k = same.indexOf(m) + 1;
    return br.groups?.length > 1 ? `分組賽 第 ${g + 1} 組 第 ${k} 場` : `循環賽 第 ${k} 場`;
  }
  const rd = br.rounds[r], name = koName(br, r);
  if (rd.filter((x) => x.st !== 'bye').length < 2) return name;
  return `${name} 第 ${rd.slice(0, i + 1).filter((x) => x.st !== 'bye').length} 場`;
}
export function stageName(br, x) { return x.r === THIRD ? '季軍戰' : x.r >= PRE ? `${br.groups?.length > 1 ? '分組賽' : '循環賽'} 第 ${x.r - PRE + 1} 輪` : koName(br, x.r); }

// ---------- 抽籤 ----------
const wait = () => ({ a: -1, b: -1, st: 'wait' });
function koRounds(slot) {
  const rounds = [];
  for (let n = slot.length / 2, r = 0; n >= 1; n /= 2, r++) rounds.push(Array.from({ length: n }, (_, i) => (r ? wait() : { a: slot[i * 2], b: slot[i * 2 + 1], st: 'wait' })));
  return rounds;
}
// 循環賽排法（輪轉法）：每輪每隊最多一場，單數隊每輪一隊休息
export function circle(teams) {
  const T = teams.length % 2 ? [...teams, null] : teams.slice(), n = T.length, out = [];
  for (let k = 0; k < n - 1; k++) {
    const rd = [];
    for (let j = 0; j < n / 2; j++) { const a = T[j], b = T[n - 1 - j]; if (a != null && b != null) rd.push(k % 2 ? [b, a] : [a, b]); }
    out.push(rd); T.splice(1, 0, T.pop());
  }
  return out;
}
// 真的會用哪一種：2 隊只能打一場決賽；分組賽要 6 隊以上，不到就全部一起循環
export const realFormat = (n, f) => (n < 3 ? 'ko' : f === 'gko' ? (n >= 6 ? 'gko' : 'rr') : f === 'rr' ? 'rr' : 'ko');
export const groupCount = (n) => (n >= 12 ? 4 : 2);
// teams＝能比賽的隊伍代號；rand 給測試換掉；opts：{ format, third 季軍戰, order 照隊伍順序當種子（不抽籤）, bo 局數 }
export function drawBracket(teams, out = [], rand = Math.random, opts = {}) {
  const T = teams.slice();
  if (!opts.order) for (let i = T.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [T[i], T[j]] = [T[j], T[i]]; }
  const fmt = realFormat(T.length, opts.format), base = { fmt, out: out.slice().sort((a, b) => a - b), bo: opts.bo || 1 };
  if (fmt === 'ko') {
    let size = 2; while (size < T.length) size *= 2;
    const rounds = koRounds(seedOrder(size).map((seed) => (seed <= T.length ? T[seed - 1] : null)));
    for (const m of rounds[0]) if (m.a == null || m.b == null) { m.w = m.a ?? m.b; m.st = 'bye'; }
    return advance({ ...base, size, rounds, ...(opts.third && rounds.length > 1 ? { third: wait() } : {}) });
  }
  const G = fmt === 'rr' ? 1 : groupCount(T.length), groups = Array.from({ length: G }, () => []);
  T.forEach((t, k) => { const row = Math.floor(k / G), c = k % G; groups[row % 2 ? G - 1 - c : c].push(t); });   // 蛇形分組：照順序當種子時強隊分開
  const pre = [];
  groups.forEach((g, gi) => circle(g).forEach((rd, p) => { (pre[p] ||= []).push(...rd.map(([a, b]) => ({ g: gi, a, b, st: 'wait' }))); }));
  if (fmt === 'rr') return { ...base, size: T.length, groups, pre, rounds: [] };
  const rounds = koRounds(Array(G * 2).fill(-1));
  return { ...base, size: G * 2, groups, pre, rounds, ...(opts.third ? { third: wait() } : {}) };
}
// 分組第一名對別組第二名；同一組的兩隊分在兩邊，最快決賽才會再碰到
const KO_FROM = { 2: [[0, 1], [1, 0]], 4: [[0, 1], [2, 3], [1, 0], [3, 2]] };

const over = (m) => m.st === 'done' || m.st === 'bye';
export const loserOf = (m) => (m.w === m.a ? m.b : m.a);
// 打完的結果往後送：分組名次 → 淘汰賽、贏的隊 → 下一格、準決賽輸的隊 → 季軍戰。還沒開打的格子才會改
export function advance(br) {
  const put = (m, k, t) => { if (m && m.st === 'wait') m[k] = t; }, R = br.rounds.length;
  if (br.pre?.length && R && br.pre.flat().every(over)) {
    const S = br.groups.map((_, g) => standings(br, g).map((x) => x.t));
    KO_FROM[br.groups.length].forEach(([x, y], i) => { put(br.rounds[0][i], 'a', S[x][0]); put(br.rounds[0][i], 'b', S[y][1]); });
  }
  for (let r = 0; r < R - 1; r++) br.rounds[r].forEach((m, i) => { if (m.w != null && m.w >= 0) put(br.rounds[r + 1][i >> 1], i & 1 ? 'b' : 'a', m.w); });
  if (br.third && R > 1 && br.third.st === 'wait') {
    const semi = br.rounds[R - 2], lose = semi.map((m) => (m.st === 'done' ? loserOf(m) : m.st === 'bye' ? null : -1));
    br.third.a = lose[0]; br.third.b = lose[1];
    if (lose.every((x) => x !== -1) && lose.some((x) => x == null)) Object.assign(br.third, { w: lose.find((x) => x != null) ?? null, st: 'bye' });   // 3 隊：準決賽只有一隊輸，直接季軍
  }
  return br;
}

// ---------- 名次 ----------
// 循環／分組名次：勝場 → 得失局 → 得失分 → 兩隊對戰 → 抽籤順序；退賽的隊排最後
export function standings(br, g = 0) {
  const T = br.groups?.[g] || [], S = new Map(T.map((t, k) => [t, { t, k, n: 0, w: 0, l: 0, sd: 0, pd: 0, out: br.wd?.includes(t) ? 1 : 0 }])), beat = new Set(), need = ((br.bo || 1) + 1) / 2;
  for (const m of (br.pre || []).flat()) {
    if ((m.g | 0) !== g || m.st !== 'done' || !S.has(m.a) || !S.has(m.b)) continue;
    const A = S.get(m.a), B = S.get(m.b), aw = m.w === m.a; A.n++; B.n++;
    (aw ? A : B).w++; (aw ? B : A).l++; beat.add(aw ? `${m.a}>${m.b}` : `${m.b}>${m.a}`);
    let sd = aw ? 1 : -1, pd = 0;
    if (m.ff || (m.adj && !Array.isArray(m.sets))) sd *= need;   // 不戰、直接判定：當作直落
    else if (Array.isArray(m.sets) && m.sets[0] !== m.sets[1]) sd = m.sets[0] - m.sets[1];
    if (Array.isArray(m.log) && m.log.length) pd = m.log.reduce((v, x) => v + x[0] - x[1], 0); else if (Array.isArray(m.sc) && !(br.bo > 1)) pd = m.sc[0] - m.sc[1];
    A.sd += sd; B.sd -= sd; A.pd += pd; B.pd -= pd;
  }
  return [...S.values()].sort((x, y) => x.out - y.out || y.w - x.w || y.sd - x.sd || y.pd - x.pd || (beat.has(`${x.t}>${y.t}`) ? -1 : beat.has(`${y.t}>${x.t}`) ? 1 : 0) || x.k - y.k);
}
export const isDone = (br) => { const A = allMatches(br); return A.length > 0 && A.every((x) => over(x.m)); };
// 名次：[{ p: 1|2|3, t }]。單淘汰沒有季軍戰＝準決賽輸的兩隊並列季軍；循環賽照名次表
export function podiumOf(br) {
  const R = br?.rounds?.length || 0;
  if (!R) return br?.pre?.length && isDone(br) ? standings(br, 0).slice(0, 3).map((x, k) => ({ p: k + 1, t: x.t })) : [];
  const f = br.rounds[R - 1][0]; if (!f || f.st !== 'done' || !(f.w >= 0)) return [];
  const out = [{ p: 1, t: f.w }]; if (loserOf(f) >= 0) out.push({ p: 2, t: loserOf(f) });
  if (br.third) { if (over(br.third) && br.third.w >= 0 && br.third.w != null) out.push({ p: 3, t: br.third.w }); }
  else if (R >= 2) for (const m of br.rounds[R - 2]) if (m.st === 'done' && loserOf(m) >= 0) out.push({ p: 3, t: loserOf(m) });
  return out;
}
// 這隊還有沒有比賽要打
export function alive(br, t) {
  if (!br?.rounds || t == null || br.wd?.includes(t) || br.out?.includes(t)) return false;
  if (allMatches(br).some(({ m }) => (m.a === t || m.b === t) && (m.st === 'wait' || m.st === 'play'))) return true;
  return !!(br.rounds.length && br.groups?.some((g) => g.includes(t)) && br.pre.flat().some((m) => !over(m)));   // 分組賽還沒打完：可能晉級
}
export const nextOf = (br, t) => allMatches(br).find(({ m }) => (m.a === t || m.b === t) && (m.st === 'play' || m.st === 'wait')) || null;

// ---------- 時間 ----------
// 某一輪起改天打：盃賽的 plan＝{ 'k0': 決賽, 'k1': 準決賽, 'k2': 剩 8 隊那輪, 'ko': 分組賽後的淘汰賽, 'p2'～'p5': 循環／分組第幾輪 → 時間 }
//   第一輪一律是開賽時間；隊伍比預期少、沒有那一輪就不管它；後面的輪不會比前面的早
export const PLAN_KEYS = ['p2', 'p3', 'p4', 'p5', 'ko', 'k2', 'k1', 'k0'];
export function planAt(c, br) {
  const P = br?.pre?.length || 0, R = br?.rounds?.length || 0, at = Array(P + R).fill(0);
  for (const [k, v] of Object.entries(c?.plan || {})) {
    const s = k === 'ko' ? (P && R ? P : -1) : k[0] === 'p' ? (+k[1] <= P ? +k[1] - 1 : -1) : R ? P + R - 1 - +k[1] : -1, ms = Date.parse(v);
    if (s > 0 && s < at.length && s >= (k[0] === 'k' ? P : 0) && ms > 0) at[s] = Math.max(at[s], ms);
  }
  for (let s = 1; s < at.length; s++) at[s] = Math.max(at[s], at[s - 1]);
  return at;
}
export const restMs = (c) => (Number.isInteger(c?.rest_min) ? c.rest_min : 1) * MIN;
export const bestOf = (c, br, r) => (c?.best_final && br?.rounds?.length && r === br.rounds.length - 1 ? c.best_final : c?.best_of || 1);
const holdMs = (br) => (br?.hold ? br.hold.until || Infinity : 0);
const lastEnd = (br, t) => allMatches(br).reduce((v, { m }) => ((m.a === t || m.b === t) && m.st === 'done' ? Math.max(v, m.end || 0) : v), 0);
// 這場最早幾點開（毫秒）：null＝前面還沒打完；Infinity＝主辦暫停中（沒說到幾點）
export function readyAt(c, br, x) {
  const { m, r } = x; if (m.st !== 'wait' || !(m.a >= 0) || !(m.b >= 0) || m.a == null || m.b == null) return null;
  if (r >= PRE && allMatches(br).some((y) => y.r >= PRE && y.r < r && !over(y.m) && [m.a, m.b].some((t) => y.m.a === t || y.m.b === t))) return null;
  if (m.go) return m.go;   // 主辦按了「現在開打」
  const ends = [m.a, m.b].map((t) => lastEnd(br, t)), semi = br.rounds.length - 2;
  if (br.third && semi >= 0 && (r === THIRD || r === semi + 1)) { if (!br.rounds[semi].every(over)) return null; ends.push(...br.rounds[semi].map((y) => y.end || 0)); }   // 季軍戰、決賽：兩場準決賽都打完一起開
  const e = Math.max(...ends);
  return Math.max(Date.parse(c.starts_at), planAt(c, br)[x.s] || 0, holdMs(br), e ? e + restMs(c) : 0);
}
// 一場大概多久（12-25 真人盃賽：25 分兩局 31～32 分鐘、三局 53 分鐘；以前照 12-21 估一局 11 分太短。15、21 分照比例，還沒量過）
const SET_MIN = { 15: 9, 21: 12.5, 25: 15 }, SETS = { 1: 1, 3: 2.5, 5: 4 };
export const matchMs = (c, best) => ((SET_MIN[c?.score_to] || SET_MIN[25]) * (SETS[best] || 1) + 3) * MIN;
// 每一場預估幾點開打：Map「r:i」→ { start, end }；暫停中（沒說到幾點）後面的都沒有時間
export function forecast(c, br, now) {
  const A = allMatches(br), out = new Map(), key = (x) => `${x.r}:${x.i}`, rest = restMs(c), plan = planAt(c, br), start = Date.parse(c.starts_at), hold = holdMs(br), P = br.pre?.length || 0, R = br.rounds.length;
  const court = c.courts > 0 ? Array(c.courts).fill(0) : null, take = (from, end) => { if (court) { const k = court.indexOf(Math.min(...court)); court[k] = Math.max(end, from); } };
  const end = (r, i) => { const v = out.get(`${r}:${i}`); return v ? v.end : Infinity; };
  const teamEnd = new Map();   // 循環賽：這隊上一場預估打完
  for (const x of A) if (x.m.st === 'play') take(0, Math.max((x.m.at || now) + matchMs(c, bestOf(c, br, x.r)), now + 2 * MIN));
  for (const x of A) {
    const { m, r, i, s } = x, dur = matchMs(c, bestOf(c, br, r));
    if (m.st === 'bye') { out.set(key(x), { start: 0, end: 0 }); continue; }
    if (m.st === 'done') { out.set(key(x), { start: m.at || m.end || 0, end: m.end || 0 }); if (r >= PRE) for (const t of [m.a, m.b]) teamEnd.set(t, Math.max(teamEnd.get(t) || 0, m.end || 0)); continue; }
    let st, en;
    if (m.st === 'play') { st = m.at || now; en = Math.max(st + dur, now + 2 * MIN); }
    else {
      const feeds = r >= PRE ? [m.a, m.b].map((t) => teamEnd.get(t) || 0) : r === THIRD ? [end(R - 2, 0), end(R - 2, 1)] : r > 0 ? [end(r - 1, i * 2), end(r - 1, i * 2 + 1)] : P ? br.pre.flatMap((rd, p) => rd.map((_, k) => end(PRE + p, k))) : [0];
      const f = Math.max(0, ...feeds);
      st = m.go || Math.max(start, plan[s] || 0, hold, f ? f + rest : 0, now); if (court) st = Math.max(st, Math.min(...court));
      en = st + dur; if (Number.isFinite(st)) take(st, en);
    }
    if (r >= PRE) for (const t of [m.a, m.b]) teamEnd.set(t, en);
    out.set(key(x), { start: st, end: en });
  }
  return out;
}
// 辦比賽表單上的預估：n 隊報滿 → { games 幾場, end 幾點打完, last 決賽幾點 }
export function estimate(c, n) {
  const start = Date.parse(c.starts_at); if (!(start > 0) || !(n >= 2)) return null;
  const br = drawBracket(Array.from({ length: n }, (_, i) => i), [], () => 0, { format: c.format, third: c.third, order: true, bo: c.best_of }), F = [...forecast(c, br, start).values()];
  return { br, games: allMatches(br).filter((x) => x.m.st !== 'bye').length, end: Math.max(...F.map((x) => x.end)), last: Math.max(...F.map((x) => x.start)) };
}
// 最後一次有進度、或下一場該打的時間：過了這個時間 5 小時都沒動靜＝中斷（台北會取消退費，畫面顯示已中斷）。主辦暫停沒說到幾點的，最多等 24 小時
export const STALE = 5 * 3600e3, HOLD_MAX = 24 * 3600e3;
export function lastActivity(c, br) {
  let v = Date.parse(c.starts_at);
  if (!br?.rounds) return Math.max(v, ...Object.values(c.plan || {}).map((x) => Date.parse(x) || 0));
  const A = allMatches(br), plan = planAt(c, br), first = A.find((x) => x.m.st === 'wait' || x.m.st === 'play');
  for (const { m } of A) v = Math.max(v, m.at || 0, m.end || 0);
  if (first) v = Math.max(v, plan[first.s] || 0);
  if (br.hold) v = Math.max(v, br.hold.until || (br.hold.at || 0) + HOLD_MAX - STALE);
  return v;
}
// 表單「哪一輪起改天打」可以選的輪：[[代號, 名稱]…]，照順序（第一輪一律照開賽時間）
export function planRows(format, n) {
  const f = realFormat(n, format);
  if (f === 'ko') { const R = Math.ceil(Math.log2(Math.max(2, n))); return Array.from({ length: R - 1 }, (_, k) => [`k${R - 2 - k}`, roundName(k + 1, R)]); }
  const big = f === 'rr' ? n : Math.ceil(n / groupCount(n)), P = big % 2 ? big : big - 1, out = Array.from({ length: P - 1 }, (_, k) => [`p${k + 2}`, `${f === 'rr' ? '' : '分組賽'}第 ${k + 2} 輪`]);
  if (f === 'rr') return out;
  return groupCount(n) === 2 ? [...out, ['ko', '準決賽'], ['k0', '決賽']] : [...out, ['ko', '複賽'], ['k1', '準決賽'], ['k0', '決賽']];
}
