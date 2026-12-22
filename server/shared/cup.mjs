// 12-17 辦比賽（盃賽）：台北伺服器這邊。資料在 Supabase（supabase/058_cups.sql），這裡只照時間推進：
//   籌備中（玩家辦、三位主辦還沒都同意）到了報到時間 → 取消
//   報到開放 → 提醒在線上、加入了隊伍還沒報到的人；開賽前 10 分鐘再提醒一次
//   報到截止（開賽前 5 分鐘）→ 每隊報到人數少於下限的棄權；其他隊抽籤排單淘汰賽程表（像春高：隊數不是 2 的次方，前面的籤輪空）
//   開賽 → 第一輪每場各開一間房（跟積分賽同一套：只有名單上的人進得去、伺服器當裁判、缺人電腦補、回來接回），把線上的人帶進場
//   一場打完 → 贏的隊進下一格；下一場兩隊都到了，等 1 分鐘（讓大家回大廳）就開 → 決賽打完：冠軍隊稱號＋獎盃、亞軍隊獎盃；不算天梯積分
// 省流量（12-17 使用者「這感覺會是一個很大的資料量 要盡量壓低」）：平常只讀盃賽清單（不含名單）；附近沒有比賽 5 分鐘讀一次；
//   名單只在提醒報到、抽籤、開房時讀（cup_server_entries），抽完籤名單就不會變，記在記憶裡
// 伺服器重開也接得下去：賽程表存在 Supabase，比賽中的房間不在記憶裡就重開那一場（重開本來就只在沒人比賽時做）
export const CLOSE_MIN = 5, REMIND_MIN = 10, NEXT_GAP = 60e3, LOST_MAX = 90 * 60e3, NO_SHOW = 10 * 60e3, STALE = 5 * 3600e3;
export const letter = i => String.fromCharCode(65 + i);   // 0 → A

// 春高那種籤位：第 1 籤跟最後一籤同一區、前面的籤輪空時剛好分散在整張表（8 籤：1 8 4 5 2 7 3 6）
export function seedOrder(size) {
  let s = [1];
  while (s.length < size) { const n = s.length * 2; s = s.flatMap(x => [x, n + 1 - x]); }
  return s;
}

// 第幾輪叫什麼（r 從 0 算、共 R 輪）：最後一輪決賽、倒數第二準決賽、第一輪預賽、中間的複賽（最多 16 隊＝4 輪，複賽只有一輪）
export function roundName(r, R) {
  const k = R - 1 - r;
  return k === 0 ? '決賽' : k === 1 ? '準決賽' : r === 0 ? '預賽' : '複賽';
}
// 12-20 使用者「沒有寫預賽第幾輪 或是複賽 決賽半決賽」：「預賽 第 2 場」（同一輪兩場以上才加第幾場，輪空不算；跟 js/cup-podium.js 一樣）
export function matchLabel(br, r, i) {
  const rd = br?.rounds?.[r]; if (!rd) return '';
  const name = roundName(r, br.rounds.length), real = rd.filter(m => m.st !== 'bye');
  if (real.length < 2) return name;
  return `${name} 第 ${rd.slice(0, i + 1).filter(m => m.st !== 'bye').length} 場`;
}
// 12-20 使用者「打完全確定名次的是不是要有頒獎畫面」：冠軍、亞軍、季軍（準決賽輸的兩隊並列）
export function podiumOf(br) {
  const R = br?.rounds?.length || 0, f = R ? br.rounds[R - 1][0] : null;
  if (!f || f.st !== 'done' || !(f.w >= 0)) return [];
  const lose = m => (m.w === m.a ? m.b : m.a), out = [{ p: 1, t: f.w }];
  if (lose(f) >= 0) out.push({ p: 2, t: lose(f) });
  if (R >= 2) for (const m of br.rounds[R - 2]) if (m.st === 'done' && lose(m) >= 0) out.push({ p: 3, t: lose(m) });
  return out;
}

// 抽籤：teams＝能比賽的隊伍代號（0＝A）；rand 給測試換掉。輪空的那場直接算那隊贏
export function drawBracket(teams, out = [], rand = Math.random) {
  const T = teams.slice();
  for (let i = T.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [T[i], T[j]] = [T[j], T[i]]; }
  let size = 2; while (size < T.length) size *= 2;
  const slot = seedOrder(size).map(seed => (seed <= T.length ? T[seed - 1] : null));
  const rounds = [];
  for (let n = size / 2, r = 0; n >= 1; n /= 2, r++) rounds.push(Array.from({ length: n }, (_, i) => (r ? { a: -1, b: -1, st: 'wait' } : { a: slot[i * 2], b: slot[i * 2 + 1], st: 'wait' })));
  for (const m of rounds[0]) if (m.a == null || m.b == null) { m.w = m.a ?? m.b; m.st = 'bye'; }
  advance({ rounds });
  return { size, out: out.slice().sort((a, b) => a - b), rounds };
}

// 贏的隊往下一格送
export function advance(br) {
  for (let r = 0; r < br.rounds.length - 1; r++) br.rounds[r].forEach((m, i) => { if (m.w != null && m.w >= 0) br.rounds[r + 1][i >> 1][i & 1 ? 'b' : 'a'] = m.w; });
  return br;
}

// 報到截止：每隊報到的人；夠人數的隊抽籤、不夠的棄權
export function closeSignup(c, rand, entries = c.entries || []) {
  const by = new Map();
  for (const e of entries) { if (!by.has(e.team)) by.set(e.team, []); if (e.checked) by.get(e.team).push(e); }
  const ok = [], out = [];
  for (const [t, list] of [...by].sort((a, b) => a[0] - b[0])) (list.length >= (c.min_humans || 1) ? ok : out).push(t);
  return { ok, out, bracket: ok.length >= 2 ? drawBracket(ok, out, rand) : null };
}

// deps：rpc(函式, 參數) → 結果、ratingsOf(帳號[], '6v6') → Map、openRoom(cup, teams, 第幾場) → { code, forPlayer }、
//   push(帳號, 訊息) 送給在線上的那個人、hasRoom(房號) 這台伺服器還有沒有那間、
//   roomIdle(房號) → 兩隊都沒人進過、也還沒開打（舊的，沒有 roomPresence 時用）、roomPresence(房號) → { started, side: [[該有幾個真人, 現在在幾個]×2] }、
//   closeRoom(房號, 原因) → 叫房間裡的人回大廳、now()、rand()、log
export function createCups(deps) {
  const now = deps.now || (() => Date.now()), log = deps.log || ((...a) => console.log('[盃賽]', ...a));
  const done = new Set();          // 已經提醒過的（盃賽編號:哪一次）
  const brk = new Map();           // 盃賽編號 → 賽程表（這台伺服器是唯一會改賽程表的，記憶裡的最新；重開才從 Supabase 讀回來）
  const dirty = new Map();         // 盃賽編號 → 還沒存成功的狀態（drawn／playing／done 的參數），下次讀盃賽時再存
  const came = new Map();          // 盃賽編號 → Map(隊伍 → Set(帳號))：真的有上場的人（拿獎盃用；伺服器重開後只剩決賽那場的）
  const cups = new Map();          // 盃賽編號 → 最近讀到的盃賽（名單、規則）
  let list = [], busy = false, lastAt = 0;
  const at = c => Date.parse(c.starts_at), mins = m => m * 60e3;
  const info = c => ({ id: c.id, name: c.name, starts_at: c.starts_at });
  const pushAll = (users, msg) => { for (const u of users) deps.push(u, msg); };
  const ents = new Map();          // 盃賽編號 → 名單（抽籤後固定；之前每次要用才重讀）
  const entries = async (c, fresh) => {
    if (!fresh && ents.has(c.id)) return ents.get(c.id);
    const e = (await deps.rpc('cup_server_entries', { p_id: c.id })) || []; ents.set(c.id, e); return e;
  };
  const users = list => list.map(e => e.u).filter(Boolean);
  // 12-22 每隊最多 6～8 人（supabase/071）：名單本來就照報名順序（球隊賽＝隊長勾的順序），有報到的前 6 位上場、後面有報到的是替補（使用者「前面報的人沒報到就會再開賽前遞補上去後面的人」）；
  //   假人排在真人後面、也佔位子（房間裡由電腦補）
  const lineup = (c, t) => { const ok = (ents.get(c.id) || []).filter(e => e.team === t && e.checked), on = ok.slice(0, 6); return { on: on.filter(e => e.u), bench: ok.slice(6).filter(e => e.u) }; };
  // 隊名：球隊賽寫球隊名字（名單的 sq），個人賽「A 隊」
  const tname = (c, t) => (ents.get(c.id) || []).find(e => e.team === t && e.sq)?.sq || `${letter(t)} 隊`;

  async function save(c, status) {
    const args = status === 'done' ? finishArgs(c) : { p_id: c.id, p_status: status, p_bracket: brk.get(c.id) };
    try { await deps.rpc(status === 'done' ? 'cup_finish' : 'cup_set_bracket', args); dirty.delete(c.id); if (status === 'done') { brk.delete(c.id); came.delete(c.id); ents.delete(c.id); } return true; }
    catch (e) { dirty.set(c.id, status); console.warn('[盃賽]', c.id, '存賽程表失敗，下次再存', e && e.message); return false; }
  }
  function finishArgs(c) {
    const br = brk.get(c.id), f = br.rounds[br.rounds.length - 1][0], lose = f.w === f.a ? f.b : f.a, cm = came.get(c.id) || new Map();
    const who = t => [...(cm.get(t) || [])];
    return { p_id: c.id, p_bracket: br, p_first: who(f.w), p_second: who(lose) };
  }

  async function openMatch(c, br, r, i, again) {
    const m = br.rounds[r][i], ln = [m.a, m.b].map(t => lineup(c, t)), teams = ln.map(x => x.on);
    // 12-18 測試員的假人（supabase/061）：兩隊都沒有真人＝只有假人 → 不開房間，隨機判一隊贏（開了也沒人來，要等 10 分鐘才會判不戰）
    if (!teams[0].length && !teams[1].length) {
      const w = (deps.rand || Math.random)() < 0.5 ? 0 : 1, t = now();
      Object.assign(m, { w: w ? m.b : m.a, st: 'done', fake: 1, at: t, end: t }); advance(br);
      log(c.id, '假人對假人，直接判', roundName(r, br.rounds.length), tname(c, m.a) + ' 對 ' + tname(c, m.b), '贏', tname(c, m.w));
      pushAll(users(ents.get(c.id) || []), { k: 'cup', e: 'update', cup: info(c) });
      return;
    }
    const rt = await deps.ratingsOf(teams.flat().map(e => e.u), '6v6');
    const room = deps.openRoom(c, teams.map(tm => tm.map(e => ({ player: e.u, name: e.name, rating: rt.get(e.u)?.rating ?? 500 }))),
      { r, i, round: matchLabel(br, r, i), teams: [m.a, m.b], tn: [tname(c, m.a), tname(c, m.b)], bench: ln.map(x => x.bench.map(e => ({ player: e.u, name: e.name }))) });
    Object.assign(m, { st: 'play', room: room.code, at: now() });
    log(c.id, again ? '比賽房間不見了（伺服器重開），重開' : '開打', roundName(r, br.rounds.length), tname(c, m.a) + ' 對 ' + tname(c, m.b), room.code, ln.some(x => x.bench.length) ? '替補 ' + ln.map(x => x.bench.length).join('/') : '');
    // 12-21 使用者「盃賽開始的時候也可發公告到大廳讓大家來觀賽」：開打推一則給大廳（上場的人不用），按「觀賽」進觀眾席
    if (!again) deps.onAir?.({ cup: info(c), round: matchLabel(br, r, i), a: m.a, b: m.b, tn: [tname(c, m.a), tname(c, m.b)], room: room.code, players: users(ln.flatMap(x => [...x.on, ...x.bench])) });   // 替補另外收 bench
    for (const e of teams.flat()) deps.push(e.u, { k: 'mm-found', ...room.forPlayer(e.u) });
    // 替補：帶進觀眾席看自己隊打（大廳 js/cup.js 收到 bench 就進觀眾席）
    const tn = [tname(c, m.a), tname(c, m.b)];
    for (const e of ln.flatMap(x => x.bench)) deps.push(e.u, { k: 'cup', e: 'bench', cup: info(c), room: room.code, round: matchLabel(br, r, i), a: m.a, b: m.b, tn });
  }

  async function step(c) {
    const t = now(), start = at(c);
    cups.set(c.id, c);
    if (dirty.has(c.id)) { if (!(await save(c, dirty.get(c.id)))) return; if (dirty.get(c.id) === 'done') return; }
    // 籌備中（玩家辦的、三位主辦還沒都同意）：到了報到時間還沒湊齊就取消（資料庫那邊會把開辦費退回去）
    // 12-19 使用者「這場已經結束很久了 這樣是什麼意思」：開房一直失敗（假人當房主那個錯）的盃賽卡在「已抽籤」，6 小時後伺服器清單不再列它 → 永遠停在那裡。
    //   開賽 5 小時還沒打完（正常最多 16 隊 4 輪也不到 3 小時）＝中斷：取消、報名費全退，面板顯示「已取消・比賽中斷」
    if ((c.status === 'drawn' || c.status === 'playing') && t - start > STALE) {
      await deps.rpc('cup_cancel', { p_id: c.id, p_why: '比賽中斷' }); brk.delete(c.id); log(c.id, '取消：開賽 5 小時還沒打完'); return;
    }
    if (c.status === 'draft') {
      if (t >= start - mins(c.checkin_min)) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '主辦沒湊齊三人' }); log(c.id, '取消：主辦沒湊齊三人'); }
      return;
    }
    if (c.status === 'open' && !brk.has(c.id)) {
      const remind = t < start - mins(CLOSE_MIN) && [[c.checkin_min, ':open'], [REMIND_MIN, ':ten']].filter(([m, k]) => t >= start - mins(m) && !done.has(c.id + k));
      if (remind && remind.length) {
        const notYet = users((await entries(c, true)).filter(e => !e.checked));
        for (const [m, k] of remind) { done.add(c.id + k); pushAll(notYet, { k: 'cup', e: 'checkin', cup: info(c), ...(m === REMIND_MIN ? { last: 1 } : {}) }); }
      }
      if (t < start - mins(CLOSE_MIN)) return;
      const list = await entries(c, true);
      const { ok, out, bracket } = closeSignup(c, deps.rand, list);
      if (!bracket) {
        await deps.rpc('cup_cancel', { p_id: c.id, p_why: '報到隊伍不夠' });
        log(c.id, '取消：報到隊伍不夠', ok.length);
        pushAll(users(list), { k: 'cup', e: 'update', cup: info(c) });
        return;
      }
      brk.set(c.id, bracket);
      log(c.id, '抽籤', ok.map(letter).join(''), '棄權', out.map(letter).join('') || '無');
      await save(c, 'drawn');
      pushAll(users(list), { k: 'cup', e: 'update', cup: info(c) });
      return;
    }
    if (!['open', 'drawn', 'playing'].includes(c.status)) return;
    if (!brk.has(c.id)) { if (!c.bracket?.rounds) return; brk.set(c.id, c.bracket); }
    const br = brk.get(c.id);
    if (t < start) return;
    if (!ents.has(c.id)) await entries(c, true);   // 伺服器重開：抽好的名單讀回來一次
    let changed = c.status !== 'playing';
    for (let r = 0; r < br.rounds.length; r++) {
      for (let i = 0; i < br.rounds[r].length; i++) {
        const m = br.rounds[r][i];
        if (m.st === 'play' && !deps.hasRoom(m.room)) {
          if (t - (m.at || 0) > LOST_MAX) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '比賽中斷' }); brk.delete(c.id); log(c.id, '取消：比賽中斷'); return; }
          await openMatch(c, br, r, i, true); changed = true; continue;
        }
        // 12-20 使用者「開賽時間開始後十分鐘比賽房如果還沒開始 就會看是誰還沒報到完成 如果都完成就直接開始 如果報到又不見了就是棄賽」：
        //   比賽房等所有人最多 10 分鐘（人到齊就開；10 分鐘到了，在房間裡的人照常開打、沒進來的位子電腦補——這段在比賽頁 07-net.js 和 server.mjs）。
        //   10 分鐘到了還沒開打，看現在誰在房間裡：有真人的隊一個都不在（沒進來、或進來又走了）＝棄賽，另一隊晉級（只有假人的隊不算缺席）；
        //   兩隊都缺席＝籤位前面的那隊晉級（ff＝不戰），賽程表才不會卡住
        //   12-21 主辦按了「不等了，直接開打」（roomGo）＝不用等滿 10 分鐘，現在就這樣判
        const late = m.st === 'play' && (t - (m.at || 0) > NO_SHOW || !!deps.roomGo?.(m.room)), pr = late ? deps.roomPresence?.(m.room) : null;
        if (pr && !pr.started) {
          const gone = pr.side.map(([want, here]) => want > 0 && here === 0);
          if (gone[0] !== gone[1]) {
            const w = gone[0] ? m.b : m.a, lose = gone[0] ? m.a : m.b;
            Object.assign(m, { w, st: 'done', ff: 1, end: t }); advance(br); changed = true;
            deps.closeRoom?.(m.room, `${tname(c, lose)}沒有進場，棄賽・${tname(c, w)}晉級`);
            log(c.id, t - (m.at || 0) > NO_SHOW ? '10 分鐘沒進場，棄賽' : '主辦不等了，沒進場的隊棄賽', tname(c, lose), '晉級', tname(c, w));
            if (r === br.rounds.length - 1) { await save(c, 'done'); return; }
            continue;
          }
        }
        if (late && (pr ? !pr.started && pr.side.every(([want, here]) => want > 0 && here === 0) : deps.roomIdle?.(m.room))) {
          Object.assign(m, { w: m.a, st: 'done', ff: 1, end: t }); advance(br); changed = true;
          log(c.id, '兩隊都沒人來，不打', tname(c, m.a), '晉級');
          if (r === br.rounds.length - 1) { await save(c, 'done'); return; }
          continue;
        }
        if (m.st !== 'wait' || m.a < 0 || m.b < 0) continue;
        const feed = r ? [br.rounds[r - 1][i * 2], br.rounds[r - 1][i * 2 + 1]].map(x => x.end || 0) : [0];
        if (t < Math.max(start, Math.max(...feed) + (r ? NEXT_GAP : 0))) continue;
        await openMatch(c, br, r, i, false); changed = true;
        if (m.fake && r === br.rounds.length - 1) { await save(c, 'done'); return; }   // 決賽是假人對假人：直接結束
      }
    }
    if (changed) await save(c, 'playing');
  }

  async function tick(force = false) {
    if (busy) return; const t = now();
    // 有盃賽快到關鍵時間（報到開放、提醒、截止、開賽）的前後、或有比賽在等下一場：每 15 秒；
    //   有比賽在打、或 45 分鐘內要開放報到：每分鐘；都沒有：5 分鐘（玩家辦的比賽最快 15 分鐘後開賽、報到前 30 分鐘開放，5 分鐘來得及）
    const near = list.some(c => [c.checkin_min, REMIND_MIN, CLOSE_MIN, 0].some(m => Math.abs(at(c) - mins(m) - t) < 90e3))
      || [...brk.values()].some(br => br.rounds.some(rd => rd.some(m => m.st === 'wait' && m.a >= 0 && m.b >= 0)));
    const soon = brk.size > 0 || list.some(c => (c.status !== 'open' && c.status !== 'draft') || at(c) - mins(c.checkin_min) - t < mins(45));
    if (!force && t - lastAt < (near ? 15e3 : soon ? 60e3 : 300e3)) return;
    busy = true; lastAt = t;
    try {
      list = await deps.rpc('cup_server_list', {}) || [];
      for (const id of ents.keys()) if (!list.some(c => c.id === id)) ents.delete(id);   // 取消、打完的不再記
      for (const c of list) { try { await step(c); } catch (e) { console.warn('[盃賽]', c.id, '處理失敗', e && e.message); } }
    } catch (e) { console.warn('[盃賽] 讀盃賽失敗', e && e.message); }
    finally { busy = false; }
  }

  // 一場打完（server.mjs 的 rankedResult 遇到盃賽房間時叫）：rk.cup＝{ id, name, title, m:{ r, i } }
  //   贏的隊進下一格；決賽就記冠亞軍。回傳給房間看的每人結果（第幾輪、贏輸、下一場、冠亞軍）
  async function finish(code, rk, d) {
    const cu = rk.cup, br = cu && brk.get(cu.id), c = cu && cups.get(cu.id); if (!br || !c) return null;
    const m = br.rounds[cu.m.r]?.[cu.m.i]; if (!m || m.room !== code || m.st !== 'play') return null;
    const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;
    if (!Array.isArray(A) || A.length !== 2 || A[0] === A[1]) return null;
    const win = A[0] > A[1] ? 0 : 1, n = rk.plan.count, side = id => (rk.plan.picks.indexOf(id) < n ? 0 : 1);
    // 12-19 使用者「沒辦法看最終比分 好幾局又該如何顯示」：每局比分（setLog，左＝a 隊）也存進賽程表，盃賽面板顯示「2：1」＋每局
    const sl = Array.isArray(d.setLog) ? d.setLog.filter(x => Array.isArray(x) && x.length === 2 && x.every(v => Number.isInteger(v) && v >= 0 && v < 100)).slice(0, 5) : [];
    Object.assign(m, { w: win ? m.b : m.a, st: 'done', end: now(), sets: Array.isArray(d.sets) ? d.sets : undefined, sc: Array.isArray(d.sc) ? d.sc : undefined, ...(sl.length ? { log: sl } : {}) });
    advance(br);
    if (!came.has(cu.id)) came.set(cu.id, new Map());
    const cm = came.get(cu.id);
    for (const id of rk.came || []) { const pl = rk.byId.get(id); if (!pl) continue; const tm = side(id) ? m.b : m.a; if (!cm.has(tm)) cm.set(tm, new Set()); cm.get(tm).add(pl); }
    const R = br.rounds.length, final = cu.m.r === R - 1;
    // 決賽打完：頒獎畫面要的名次＋每隊隊員（報到的人，含假人）；要在存檔前算（存成 done 會清掉名單）
    const pod = final ? podiumOf(br).map(x => { const es = (ents.get(cu.id) || []).filter(e => e.team === x.t && e.checked).slice(0, 6);   // 12-20 looks＝角色外觀（064；假人空字串＝電腦臉）
      return { ...x, tn: tname(c, x.t), names: es.map(e => e.name), looks: es.map(e => (typeof e.look === 'string' ? e.look : '')) }; }) : null;
    const saved = await save(c, final ? 'done' : 'playing');
    log(cu.id, '打完', roundName(cu.m.r, R), tname(c, m.a) + ' 對 ' + tname(c, m.b), '贏', tname(c, m.w), JSON.stringify(A));
    pushAll(users(ents.get(cu.id) || []), { k: 'cup', e: 'update', cup: info(c) });
    const res = {};
    for (const [id] of rk.byId) {
      const won = side(id) === win;
      res[id] = { cup: 1, name: cu.name, round: matchLabel(br, cu.m.r, cu.m.i), won, ...(final ? { place: won ? 1 : 2, title: won ? cu.title : '' } : won ? { next: roundName(cu.m.r + 1, R) } : {}) };
    }
    return { list: res, saved, cup: { id: cu.id, name: cu.name, ...(pod ? { title: cu.title, podium: pod, trophy: c.trophy === 'ball' ? 'ball' : 'cup' } : {}) } };
  }

  // 12-21 等候室隊內聊天：這個人在這場是哪一隊（名單裡找；抽籤前找不到才重讀，同一場 10 秒最多一次）
  //   這台伺服器還沒讀過這場（剛重開、剛建立）也查得到；很多人同時進等候室只讀一次（一起等同一個）
  const fresh = new Map(), reading = new Map();
  async function teamOf(id, player) {
    if (!player || !Number.isInteger(id) || id <= 0) return null;
    const c = cups.get(id); if (c && !['open', 'drawn', 'playing'].includes(c.status)) return null;
    let e = (ents.get(id) || []).find(x => x.u === player);
    if (!e && (!c || c.status === 'open' || !ents.has(id))) {
      if (!reading.has(id) && now() - (fresh.get(id) || 0) > 10e3) {
        fresh.set(id, now());
        reading.set(id, Promise.resolve(deps.rpc('cup_server_entries', { p_id: id })).then(l => { const list = Array.isArray(l) ? l : []; ents.set(id, list); return list; }).finally(() => reading.delete(id)));
      }
      e = ((await reading.get(id)) || ents.get(id) || []).find(x => x.u === player);
    }
    return e ? e.team : null;
  }
  return { tick, finish, teamOf, get list() { return list; }, bracketOf: id => brk.get(id) };
}
