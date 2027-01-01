// 12-17 辦比賽（盃賽）：台北伺服器這邊。資料在 Supabase（supabase/058_cups.sql），這裡只照時間推進：
//   籌備中（玩家辦、三位主辦還沒都同意）到了報到時間 → 取消
//   報到開放 → 提醒在線上、加入了隊伍還沒報到的人；開賽前 10 分鐘再提醒一次
//   報到截止（開賽前 5 分鐘）→ 每隊報到人數少於下限的棄權；其他隊抽籤排單淘汰賽程表（像春高：隊數不是 2 的次方，前面的籤輪空）
//   開賽 → 第一輪每場各開一間房（跟積分賽同一套：只有名單上的人進得去、伺服器當裁判、缺人電腦補、回來接回），把線上的人帶進場
//   一場打完 → 贏的隊進下一格；下一場兩隊都到了，等 1 分鐘（讓大家回大廳）就開 → 決賽打完：冠軍隊稱號＋獎盃、亞軍隊獎盃；不算天梯積分
// 省流量（12-17 使用者「這感覺會是一個很大的資料量 要盡量壓低」）：平常只讀盃賽清單（不含名單）；附近沒有比賽 5 分鐘讀一次；
//   名單只在提醒報到、抽籤、開房時讀（cup_server_entries），抽完籤名單就不會變，記在記憶裡
// 伺服器重開也接得下去：賽程表存在 Supabase，比賽中的房間不在記憶裡就重開那一場（重開本來就只在沒人比賽時做）
// 12-24 使用者「一場接一場 但是如果沒辦法在一天打完呢 又或著中間需要休息呢」「考慮各種比賽的可能性 且考慮到主辦方須顧慮的多種面向 來把盃賽系統完善」：
//   循環賽、分組循環＋淘汰、季軍戰、場間休息、某一輪起改天打、同時最多幾場（規則都在 js/cup-rules.js，跟網頁共用）；
//   比賽中主辦可以暫停／繼續、現在開打、重打、改判、判退賽（下面 run，大廳連線 cup-run）；設定放 supabase/081（沒貼＝跟以前一樣）
import { PRE, THIRD, letter, seedOrder, drawBracket, advance, matchAt, allMatches, matchLabel, stageName, podiumOf, isDone, lastActivity, STALE, readyAt, bestOf, nextOf, alive, roundName } from '../../js/cup-rules.js';
export { letter, seedOrder, drawBracket, advance, matchLabel, podiumOf, roundName };
export const CLOSE_MIN = 5, REMIND_MIN = 10, NEXT_GAP = 60e3, LOST_MAX = 90 * 60e3, NO_SHOW = 60e3;
// 開房後等人等多久：2027-01-01 使用者「現在改只等1分鐘」「強制之後就是改1分鐘」→ 一律 1 分鐘，不看資料庫的 wait_min（以前主辦可以設 3～20 分鐘，預設 10）
export const waitMs = () => NO_SHOW;
// 時間到、有一隊整隊沒人進場：另一隊的網頁會自己開打（選位約 30 秒）。有人在等、卻這麼久還沒開成 → 才問主辦
export const SLOW_START = 3 * 60e3;
export const sizeOf = c => ([2, 4].includes(c?.size) ? c.size : 6);   // 12-30 幾人制（supabase/097；沒有這一欄＝6 對 6）
export const HOST_MAX = 60 * 60e3;   // 等主辦決定最多等 1 小時（使用者 12-25「改短一點」，本來 5 小時）：都沒人按就取消、報名費全退
export const SOON = [30, 5];   // 隔了一段時間才打的場次（改天、休息、暫停後）：開打前幾分鐘提醒

// 報到截止：每隊報到的人；夠人數的隊抽籤、不夠的棄權
//   fill＝主辦按了「缺人電腦補，開打」：12-25 使用者「要，整隊電腦補」——報名過、可是一個都沒報到的隊，整隊電腦上場，不要少一隊害別隊輪空乾等。
//   只補到剛好沒人輪空（淘汰賽補到 2、4、8、16 隊；循環、分組補成雙數）：四隊有來、第五隊沒來就不補，補了反而有人輪空；
//   至少要有兩隊有人報到才補，不然一隊真人打三隊電腦就拿冠軍
export function closeSignup(c, rand, entries = c.entries || [], fill = false) {
  const by = new Map();
  for (const e of entries) { if (!by.has(e.team)) by.set(e.team, []); if (e.checked) by.get(e.team).push(e); }
  const ok = [], out = [];
  for (const [t, list] of [...by].sort((a, b) => a[0] - b[0])) (list.length >= (c.min_humans || 1) ? ok : out).push(t);
  if (fill && ok.length >= 2) {
    let size = 2; while (size < ok.length) size *= 2;
    const add = !c.format || c.format === 'ko' ? size - ok.length : ok.length % 2;
    ok.push(...out.splice(0, add)); ok.sort((a, b) => a - b);
  }
  return { ok, out, bracket: ok.length >= 2 ? drawBracket(ok, out, rand, { format: c.format, third: c.third, order: c.draw === 'order', bo: c.best_of }) : null };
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
  const came = new Map();          // 盃賽編號 → Map(隊伍 → Set(帳號))：真的有上場的人（拿獎盃用）。12-24 分好幾天打，中間伺服器會重開 → 也存進賽程表 br.came（隊伍 → 那隊名單第幾個，不放帳號：賽程表玩家看得到）
  const cups = new Map();          // 盃賽編號 → 最近讀到的盃賽（名單、規則）
  const ended = new Set();         // 已經存成打完的：讀清單途中決賽剛好打完，手上那份舊清單還寫著比賽中，不能照它把賽程表裝回來
  const lone = new Map();          // 房號 → 從什麼時候開始只有一隊有人在等（等他們的網頁開打，太久沒開成才問主辦）
  const say = new Map();           // 盃賽編號 → 報到人數不夠時主辦選的：1＝有人報到的隊都上場（缺人電腦補）、0＝不夠的隊棄權
  let list = [], busy = false, lastAt = 0;
  const at = c => Date.parse(c.starts_at), mins = m => m * 60e3;
  const info = c => ({ id: c.id, name: c.name, starts_at: c.starts_at, ...(sizeOf(c) !== 6 ? { size: sizeOf(c) } : {}) });   // size：觀眾要用一樣的模式進場，場地才會一樣
  // 等主辦決定：還在等就每次檢查（15～60 秒）都送。比賽頁也連著大廳但不看這則，只送一次會被它吃掉；大廳那邊同一次（n）只跳出來一次，其他只亮紅點
  const askHost = (c, x) => deps.push(c.host, { k: 'cup', e: 'ask', cup: info(c), ...x });
  const pushAll = (users, msg) => { for (const u of users) deps.push(u, msg); };
  const ents = new Map();          // 盃賽編號 → 名單（抽籤後固定；之前每次要用才重讀）
  const entries = async (c, fresh) => {
    if (!fresh && ents.has(c.id)) return ents.get(c.id);
    const e = (await deps.rpc('cup_server_entries', { p_id: c.id })) || []; ents.set(c.id, e); return e;
  };
  const teamList = (id, t) => (ents.get(id) || []).filter(e => e.team === t && e.u);
  const users = list => list.map(e => e.u).filter(Boolean);
  // 2027-01-01 使用者「真的進場打過的人才發」：誰真的進場打了，記進賽程表 br.came（隊伍 → 那隊名單第幾個），跟著存進資料庫。獎盃、獎金、球衣（supabase/101）都照這份
  //   打的時候就記、不等打完：打到一半伺服器重開、主辦判定或重打，也不會漏掉打過的人。回 true＝有新的人，要存
  const note = (c, br, m, list) => { let n = 0; for (const [pl, s] of list || []) { const t = s ? m.b : m.a, k = teamList(c.id, t).findIndex(e => e.u === pl); if (k < 0) continue; const L = ((br.came ||= {})[t] ||= []); if (!L.includes(k)) { L.push(k); n++; } } return n > 0; };
  const seen = (c, br, m) => m.st === 'play' && note(c, br, m, deps.roomCame?.(m.room));
  // 12-22 每隊最多 6～8 人（supabase/071）：名單本來就照報名順序（球隊賽＝隊長勾的順序），有報到的前幾位（幾人制就幾位）上場、後面有報到的是替補（使用者「前面報的人沒報到就會再開賽前遞補上去後面的人」）；
  //   假人排在真人後面、也佔位子（房間裡由電腦補）
  const lineup = (c, t) => { const ok = (ents.get(c.id) || []).filter(e => e.team === t && e.checked), on = ok.slice(0, sizeOf(c)); return { on: on.filter(e => e.u), bench: ok.slice(sizeOf(c)).filter(e => e.u) }; };
  // 隊名：球隊賽寫球隊名字（名單的 sq），個人賽「A 隊」
  const tname = (c, t) => (ents.get(c.id) || []).find(e => e.team === t && e.sq)?.sq || `${letter(t)} 隊`;

  async function save(c, status) {
    if (ended.has(c.id)) return true;
    const args = status === 'done' ? finishArgs(c) : { p_id: c.id, p_status: status, p_bracket: brk.get(c.id) };
    try { await deps.rpc(status === 'done' ? 'cup_finish' : 'cup_set_bracket', args); dirty.delete(c.id); if (status === 'done') { ended.add(c.id); brk.delete(c.id); came.delete(c.id); ents.delete(c.id); } return true; }
    catch (e) { dirty.set(c.id, status); console.warn('[盃賽]', c.id, '存賽程表失敗，下次再存', e && e.message); return false; }
  }
  function finishArgs(c) {
    const br = brk.get(c.id), pod = podiumOf(br), third = pod.filter(x => x.p === 3), cm = came.get(c.id) || new Map();
    const who = t => { const E = teamList(c.id, t); return [...new Set([...(cm.get(t) || []), ...(br.came?.[t] || []).map(k => E[k]?.u).filter(Boolean)])]; }, at = p => pod.filter(x => x.p === p).flatMap(x => who(x.t));   // 季軍獎盃只在真的分出一隊季軍時給（季軍戰、循環賽）
    return { p_id: c.id, p_bracket: br, p_first: at(1), p_second: at(2), ...(third.length === 1 && (br.third || !br.rounds.length) ? { p_third: who(third[0].t) } : {}) };
  }

  const champDone = br => !!br.rounds.length && br.rounds[br.rounds.length - 1][0].st === 'done';   // 決賽打完了
  // 一場回到還沒打的樣子（重打、伺服器中斷）
  const reset = m => { for (const k of Object.keys(m)) if (!['a', 'b', 'g'].includes(k)) delete m[k]; m.st = 'wait'; };
  // 這場盃賽不辦了（取消、主辦停掉）：還在打的房間請大家回大廳、記憶清掉
  const drop = (id, why) => { const br = brk.get(id); if (br) for (const { m } of allMatches(br)) if (m.st === 'play') deps.closeRoom?.(m.room, why); brk.delete(id); came.delete(id); ents.delete(id); dirty.delete(id); };
  // 隔了一段時間才打的（改天、長休息、暫停後）：開打前 30、5 分鐘提醒兩隊
  function soon(c, br, x, when, t) {
    if (!Number.isFinite(when) || when <= at(c)) return;
    const last = Math.max(at(c), ...allMatches(br).filter(y => [x.m.a, x.m.b].some(k => y.m.a === k || y.m.b === k)).map(y => y.m.end || 0));
    for (const n of SOON) {
      if (when - t > mins(n) || when - last < mins(n + 5)) continue;
      const k = `${c.id}:${x.r}:${x.i}:${when}:`; if (done.has(k + n)) continue;
      for (const y of SOON) if (y >= n) done.add(k + y);
      pushAll(users((ents.get(c.id) || []).filter(e => e.checked && (e.team === x.m.a || e.team === x.m.b))), { k: 'cup', e: 'soon', cup: info(c), at: when, round: matchLabel(br, x.r, x.i) });
    }
  }

  async function openMatch(c, br, r, i, again) {
    const m = matchAt(br, r, i), ln = [m.a, m.b].map(t => lineup(c, t)), teams = ln.map(x => x.on);
    // 12-18 測試員的假人（supabase/061）：兩隊都沒有真人＝只有假人 → 不開房間，隨機判一隊贏（開了也沒人來，要等 10 分鐘才會判不戰）
    if (!teams[0].length && !teams[1].length) {
      const w = (deps.rand || Math.random)() < 0.5 ? 0 : 1, t = now();
      Object.assign(m, { w: w ? m.b : m.a, st: 'done', fake: 1, at: t, end: t }); advance(br);
      log(c.id, '假人對假人，直接判', matchLabel(br, r, i), tname(c, m.a) + ' 對 ' + tname(c, m.b), '贏', tname(c, m.w));
      pushAll(users(ents.get(c.id) || []), { k: 'cup', e: 'update', cup: info(c) });
      return;
    }
    const rt = await deps.ratingsOf(teams.flat().map(e => e.u), sizeOf(c) === 2 ? '2v2' : '6v6');
    if (br.wd?.length && br.wd.some(t => t === m.a || t === m.b)) return;
    const room = deps.openRoom(c, teams.map(tm => tm.map(e => ({ player: e.u, name: e.name, rating: rt.get(e.u)?.rating ?? 500 }))),
      { r, i, bo: bestOf(c, br, r), wait: waitMs(c), round: matchLabel(br, r, i), teams: [m.a, m.b], tn: [tname(c, m.a), tname(c, m.b)], bench: ln.map(x => x.bench.map(e => ({ player: e.u, name: e.name }))) });
    delete m.go; delete m.ask; delete m.aa; Object.assign(m, { st: 'play', room: room.code, at: now() });
    log(c.id, again ? '比賽房間不見了（伺服器重開），重開' : '開打', matchLabel(br, r, i), tname(c, m.a) + ' 對 ' + tname(c, m.b), room.code, ln.some(x => x.bench.length) ? '替補 ' + ln.map(x => x.bench.length).join('/') : '');
    // 12-21 使用者「盃賽開始的時候也可發公告到大廳讓大家來觀賽」：開打推一則給大廳（上場的人不用），按「觀賽」進觀眾席
    //   12-24 循環／分組賽場次多：只有整場盃賽的第一場推，不要一直跳橫幅
    if (!again && (r < PRE || !allMatches(br).some(y => y.m !== m && y.m.at))) deps.onAir?.({ cup: info(c), round: matchLabel(br, r, i), a: m.a, b: m.b, tn: [tname(c, m.a), tname(c, m.b)], room: room.code, players: users(ln.flatMap(x => [...x.on, ...x.bench])) });   // 替補另外收 bench
    for (const e of teams.flat()) deps.push(e.u, { k: 'mm-found', ...room.forPlayer(e.u) });
    // 替補：帶進觀眾席看自己隊打（大廳 js/cup.js 收到 bench 就進觀眾席）
    const tn = [tname(c, m.a), tname(c, m.b)];
    for (const e of ln.flatMap(x => x.bench)) deps.push(e.u, { k: 'cup', e: 'bench', cup: info(c), room: room.code, round: matchLabel(br, r, i), a: m.a, b: m.b, tn });
  }

  async function step(c) {
    if (ended.has(c.id)) return;
    const t = now(), start = at(c);
    cups.set(c.id, c);
    if (dirty.has(c.id)) { const d = dirty.get(c.id); if (!(await save(c, d)) || d === 'done') return; }   // 補記完就結束（12-24：以前會接著往下做，決賽房間已經收掉的話會重開決賽）
    // 籌備中（玩家辦的、三位主辦還沒都同意）：到了報到時間還沒湊齊就取消（資料庫那邊會把開辦費退回去）
    // 12-19 使用者「這場已經結束很久了 這樣是什麼意思」：開房一直失敗（假人當房主那個錯）的盃賽卡在「已抽籤」，6 小時後伺服器清單不再列它 → 永遠停在那裡。
    //   開賽 5 小時還沒打完（正常最多 16 隊 4 輪也不到 3 小時）＝中斷：取消、報名費全退，面板顯示「已取消・比賽中斷」
    //   12-24 可以分好幾天打 → 改成「該打的時間過了 5 小時都沒有動靜」；主辦暫停沒說到幾點的，最多等 24 小時
    if ((c.status === 'drawn' || c.status === 'playing') && t - lastActivity(c, brk.get(c.id) || c.bracket) > STALE) {
      await deps.rpc('cup_cancel', { p_id: c.id, p_why: '比賽中斷' }); drop(c.id, '比賽中斷，這場盃賽取消了'); log(c.id, '取消：5 小時沒有進度'); return;
    }
    if (c.status === 'draft') {
      if (t >= start - mins(c.checkin_min)) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '主辦沒湊齊三人' }); log(c.id, '取消：主辦沒湊齊三人'); }
      return;
    }
    if (c.status === 'open' && !brk.has(c.id)) {
      const remind = t < start - mins(CLOSE_MIN) && [[c.checkin_min, ':open'], [REMIND_MIN, ':ten']].filter(([m, k]) => t >= start - mins(m) && !done.has(`${c.id}${k}:${start}`));   // 帶開賽時間：主辦延長報到就再提醒一次
      if (remind && remind.length) {
        const notYet = users((await entries(c, true)).filter(e => !e.checked));
        for (const [m, k] of remind) { done.add(`${c.id}${k}:${start}`); pushAll(notYet, { k: 'cup', e: 'checkin', cup: info(c), ...(m === REMIND_MIN ? { last: 1 } : {}) }); }
      }
      if (t < start - mins(CLOSE_MIN)) { say.delete(c.id); return; }
      const list = await entries(c, true), how = say.get(c.id);
      const { ok, out, bracket } = closeSignup(how === 1 ? { ...c, min_humans: 1 } : c, deps.rand, list, how === 1);
      // 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：報到夠的不到兩隊 → 不抽籤、不取消，等主辦按（run 的 draw、資料庫的 cup_delay／cup_stop）；
      //   12-31 使用者「用最爛的電腦補 不足2人報到直接棄權」：有兩隊以上夠人就直接抽籤，不到 min_humans 的隊棄權、不停下來問主辦
      //   等的時候人補齊了就自動抽籤。開賽時間過 1 小時都沒人處理才取消退費（報名費不能一直卡著）。沒有主辦的官方比賽照舊
      if (c.host && !bracket) {
        say.delete(c.id);
        if (t - start > HOST_MAX) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '主辦沒有處理' }); log(c.id, '取消：報到不夠，1 小時沒人處理'); return; }
        const k = `${c.id}:ask:${start}`;
        if (!done.has(k)) { done.add(k); log(c.id, '報到夠的不到兩隊，等主辦決定', '夠', ok.map(letter).join('') || '無', '不夠', out.map(letter).join('') || '無'); pushAll(users(list), { k: 'cup', e: 'update', cup: info(c) }); }
        askHost(c, { n: start });
        return;
      }
      if (!bracket) {
        await deps.rpc('cup_cancel', { p_id: c.id, p_why: '報到隊伍不夠' });
        log(c.id, '取消：報到隊伍不夠', ok.length);
        pushAll(users(list), { k: 'cup', e: 'update', cup: info(c) });
        return;
      }
      brk.set(c.id, bracket); say.delete(c.id);
      log(c.id, '抽籤', ok.map(letter).join(''), '棄權', out.map(letter).join('') || '無');
      await save(c, 'drawn');
      if (t > start - mins(CLOSE_MIN) + 60e3) await entries(c, true).catch(() => {});   // 等主辦的時候還能報到：抽籤那一瞬間才報到的也算
      pushAll(users(list), { k: 'cup', e: 'update', cup: info(c) });
      return;
    }
    if (!['open', 'drawn', 'playing'].includes(c.status)) return;
    if (!brk.has(c.id)) { if (!c.bracket?.rounds) return; brk.set(c.id, c.bracket); }
    const br = brk.get(c.id);
    if (t < start) return;
    if (!ents.has(c.id)) await entries(c, true);   // 伺服器重開：抽好的名單讀回來一次
    let changed = c.status !== 'playing';
    // 12-24 不管哪一種比賽，都照「打的順序」一場一場看（js/cup-rules.js allMatches）；多一場打完、判定就重新看能不能結束
    const court = c.courts > 0 ? c.courts : Infinity;
    for (const x of allMatches(br)) {
      const { r, i, m } = x;
      if (m.st === 'play' && !deps.hasRoom(m.room)) {
        // 房間不見（伺服器重開）：剛開不久就重開；停了很久（隊員多半走了）→ 有主辦的先暫停等主辦按繼續，不要半夜開打全部算棄賽
        //   沒貼 081 的資料庫（沒有 rest_min）主辦沒有「繼續」可以按 → 照以前整場取消、退報名費，不要停在那裡
        if (t - (m.at || 0) > LOST_MAX && c.rest_min == null) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '比賽中斷' }); drop(c.id, '比賽中斷，這場盃賽取消了'); log(c.id, '取消：比賽中斷'); return; }
        if (t - (m.at || 0) > LOST_MAX && c.host) {
          reset(m); if (!br.hold) br.hold = { until: 0, why: '伺服器中斷過', at: t }; changed = true;
          log(c.id, '伺服器中斷過，暫停等主辦', matchLabel(br, r, i)); continue;
        }
        await openMatch(c, br, r, i, true); changed = true; continue;
      }
      if (seen(c, br, m)) changed = true;
      // 12-20 使用者「開賽時間開始後十分鐘比賽房如果還沒開始 就會看是誰還沒報到完成 如果都完成就直接開始 如果報到又不見了就是棄賽」：
      //   比賽房等所有人最多 1 分鐘（2027-01-01 起，以前 10 分鐘；人到齊就開；時間到了，在房間裡的人照常開打、沒進來的位子電腦補——這段在比賽頁 07-net.js 和 server.mjs）
      //   時間到了還沒開打，看現在誰在房間裡：有真人的隊一個都不在（沒進來、或進來又走了）＝棄賽，另一隊贏（只有假人的隊不算缺席）；
      //   兩隊都缺席＝前面那隊贏（ff＝不戰），賽程表才不會卡住
      //   12-21 主辦按了「不等了，直接開打」（roomGo）＝不用等滿，現在就這樣判
      //   12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：有主辦的比賽時間到不自動判，標成等主辦（m.ask）、通知主辦；
      //   主辦在比賽房按「直接開打」（go）＝整隊沒來也由電腦補，按「判沒來的隊棄賽」（ff）才判；比賽頁也可以判定、重開、直接開打
      //   決賽已經打完（只剩季軍戰）：不等主辦，照舊規則自動判，冠軍才拿得到獎。開打後真人全走光、房間收掉的那場也算沒人（server.mjs roomGone）
      const over = m.st === 'play' && t - (m.at || 0) > waitMs(c); let go = m.st === 'play' ? deps.roomGo?.(m.room) || '' : '';
      const pr = over || go ? deps.roomPresence?.(m.room) : null, gone = pr && !pr.started ? pr.side.map(([want, here]) => want > 0 && here === 0) : [false, false];
      if (go === 'go' && gone[0] && gone[1] && t - (pr.goAt || 0) > 60e3) { deps.roomReset?.(m.room); go = ''; }   // 按了直接開打，還沒開打人又全走光：當作沒按過，重新問
      // 2027-01-01 使用者選「直接開打，整隊由電腦補」：時間到，一隊整隊沒人進場、另一隊有人 → 不問主辦、不判棄賽，有人的那隊直接開打，沒來的整隊電腦補（晚到的人進場換回本人）。
      //   兩隊都沒有人（沒有人的網頁可以開賽）→ 照舊問主辦；有一個人進來就直接開打。主辦按「判棄賽」照舊
      const one = !!pr && !pr.started && gone[0] !== gone[1] && pr.side.some(s => s[1] > 0);
      if (!one) lone.delete(m.room);
      else if (!lone.has(m.room)) { lone.set(m.room, t); log(c.id, '整隊沒進場，電腦補上直接開打', matchLabel(br, r, i), tname(c, gone[0] ? m.a : m.b)); }
      const slow = one && go !== 'ff' && t - lone.get(m.room) < SLOW_START;
      const late = over || !!go, judge = go ? go !== 'go' : !c.host || champDone(br), lack = go === 'go' || slow ? 0 : (gone[0] ? 1 : 0) + (gone[1] ? 2 : 0);   // lack／m.ask：1＝a 隊沒來、2＝b 隊、3＝兩隊
      if (m.ask && !lack) { delete m.ask; delete m.aa; changed = true; }
      if (late && !judge) {
        if (lack && m.ask !== lack) {
          if (!m.ask) m.aa = t;   // aa＝從什麼時候開始等主辦
          m.ask = lack; changed = true;
          log(c.id, '時間到有隊沒人進場，等主辦決定', matchLabel(br, r, i), [m.a, m.b].filter((_, k) => gone[k]).map(k => tname(c, k)).join('、'));
        }
        if (lack) askHost(c, { r, i, n: m.aa });
        continue;
      }
      if (slow) continue;
      if (pr && !pr.started) {
        if (gone[0] !== gone[1]) {
          const w = gone[0] ? m.b : m.a, lose = gone[0] ? m.a : m.b;
          delete m.ask; delete m.aa; Object.assign(m, { w, st: 'done', ff: 1, end: t }); advance(br); changed = true;
          deps.closeRoom?.(m.room, `${tname(c, lose)}沒有進場，棄賽・${tname(c, w)}${r >= PRE || r === THIRD || r === br.rounds.length - 1 ? '獲勝' : '晉級'}`);
          log(c.id, go === 'ff' ? '主辦判棄賽' : '一直沒開成，沒進場的隊棄賽', tname(c, lose), '贏', tname(c, w));
          continue;
        }
      }
      if (late && (pr ? !pr.started && pr.side.every(([want, here]) => want > 0 && here === 0) : deps.roomIdle?.(m.room))) {
        delete m.ask; delete m.aa; Object.assign(m, { w: m.a, st: 'done', ff: 1, end: t }); advance(br); changed = true; deps.closeRoom?.(m.room, '兩隊都沒有人進場，這場不打');
        log(c.id, '兩隊都沒人來，不打', tname(c, m.a), '算贏');
        continue;
      }
      if (m.st !== 'wait' || !(m.a >= 0) || !(m.b >= 0) || m.a == null || m.b == null) continue;
      if (br.wd?.length && [m.a, m.b].some(k => br.wd.includes(k))) {   // 有一隊退賽了：不用開房，另一隊直接贏
        Object.assign(m, { w: br.wd.includes(m.a) ? m.b : m.a, st: 'done', ff: 1, end: t }); advance(br); changed = true;
        log(c.id, '有隊退賽，不打', matchLabel(br, r, i), '贏', tname(c, m.w)); continue;
      }
      const at = readyAt(c, br, x); if (at == null) continue;
      if (t < at) { soon(c, br, x, at, t); continue; }
      if (allMatches(br).filter(y => y.m.st === 'play').length >= court) continue;   // 主辦設了同時最多幾場
      await openMatch(c, br, r, i, false); changed = true;
    }
    { const on = allMatches(br).filter(x => x.m.st === 'play');   // 比賽房都在等主辦、沒有別場在打：從開始等、最後一場打完、主辦最後一次操作算起，滿 1 小時沒人處理就取消退費（上面剛看過房間，開打了、人到了的不算）；決賽打完就不會走到這裡
      if (!champDone(br) && on.length && on.every(x => x.m.ask) && t - Math.max(lastActivity(c, br), br.op || 0, ...on.map(x => x.m.aa || 0)) > HOST_MAX) { await deps.rpc('cup_cancel', { p_id: c.id, p_why: '主辦沒有處理' }); drop(c.id, '主辦沒有處理，這場盃賽取消了'); log(c.id, '取消：比賽房等不到人，1 小時沒人處理'); return; } }
    if (isDone(br)) { await save(c, 'done'); return; }   // 不戰、判定、假人對假人打到最後一場
    if (changed) await save(c, 'playing');
  }

  async function tick(force = false) {
    if (busy) return; const t = now(); let near = false, soon = true;
    try {   // 算「多久讀一次」出錯（某一場的資料怪怪的）不能讓全部盃賽停住：照每分鐘讀
    // 有盃賽快到關鍵時間（報到開放、提醒、截止、開賽）的前後、或有比賽在等下一場：每 15 秒；
    //   有比賽在打、或 45 分鐘內要開放報到：每分鐘；都沒有：5 分鐘（玩家辦的比賽最快 15 分鐘後開賽、報到前 30 分鐘開放，5 分鐘來得及）
    //   12-24 分好幾天打的：下一場還很久就 5 分鐘讀一次
    const nexts = [...brk].flatMap(([id, br]) => { const c = cups.get(id); return c ? allMatches(br).map(x => readyAt(c, br, x)).filter(v => v != null && v !== Infinity) : []; });
    near = list.some(c => [c.checkin_min, REMIND_MIN, CLOSE_MIN, 0].some(m => Math.abs(at(c) - mins(m) - t) < 90e3))
      || nexts.some(v => v - t < 90e3 || SOON.some(n => Math.abs(v - mins(n) - t) < 45e3));
    soon = [...brk.values()].some(br => allMatches(br).some(x => x.m.st === 'play')) || nexts.some(v => v - t < mins(45)) || list.some(c => ((c.status === 'open' || c.status === 'draft') && !brk.has(c.id) || at(c) > t) && at(c) - mins(c.checkin_min) - t < mins(45));
    } catch (e) { console.warn('[盃賽] 算下次讀的時間失敗', e && e.message); }
    if (!force && t - lastAt < (near ? 15e3 : soon ? 60e3 : 300e3)) return;
    busy = true; lastAt = t;
    try {
      const got = await deps.rpc('cup_server_list', {});
      if (!Array.isArray(got)) throw new Error('清單格式不對');   // 沒讀到清單 ≠ 全部取消：這次不做，下次再讀
      list = got.filter(c => c && Number.isInteger(c.id) && !ended.has(c.id));
      // 清單上不見了（主辦取消）：還在打的房間請大家回大廳。只看 081 之後的清單——舊的清單開賽 6 小時後就不列，不能當作取消
      for (const id of [...brk.keys()]) if (!list.some(c => c.id === id) && !dirty.has(id) && cups.get(id)?.rest_min != null) { log(id, '主辦取消了'); drop(id, '主辦取消了這場盃賽'); }
      for (const id of ents.keys()) if (!list.some(c => c.id === id)) ents.delete(id);   // 取消、打完的不再記
      for (const c of list) { try { await step(c); } catch (e) { console.warn('[盃賽]', c.id, '處理失敗', e && e.message); } }
    } catch (e) { console.warn('[盃賽] 讀盃賽失敗', e && e.message); }
    finally { busy = false; }
  }

  // 一場打完（server.mjs 的 rankedResult 遇到盃賽房間時叫）：rk.cup＝{ id, name, title, m:{ r, i } }
  //   贏的隊進下一格；決賽就記冠亞軍。回傳給房間看的每人結果（第幾輪、贏輸、下一場、冠亞軍）
  async function finish(code, rk, d) {
    const cu = rk.cup, br = cu && brk.get(cu.id), c = cu && cups.get(cu.id); if (!br || !c) return null;
    const m = matchAt(br, cu.m.r, cu.m.i); if (!m || m.room !== code || m.st !== 'play') return null;
    const multi = (d.six || d.bo > 1) && Array.isArray(d.sets), A = multi ? d.sets : d.sc;
    if (!Array.isArray(A) || A.length !== 2 || A[0] === A[1]) return null;
    const win = A[0] > A[1] ? 0 : 1, n = rk.plan.count, side = id => (rk.plan.picks.indexOf(id) < n ? 0 : 1);
    delete m.ask; delete m.aa;
    // 12-19 使用者「沒辦法看最終比分 好幾局又該如何顯示」：每局比分（setLog，左＝a 隊）也存進賽程表，盃賽面板顯示「2：1」＋每局
    const sl = Array.isArray(d.setLog) ? d.setLog.filter(x => Array.isArray(x) && x.length === 2 && x.every(v => Number.isInteger(v) && v >= 0 && v < 100)).slice(0, 5) : [];
    Object.assign(m, { w: win ? m.b : m.a, st: 'done', end: now(), sets: Array.isArray(d.sets) ? d.sets : undefined, sc: Array.isArray(d.sc) ? d.sc : undefined, ...(sl.length ? { log: sl } : {}) });
    advance(br);
    if (!came.has(cu.id)) came.set(cu.id, new Map());
    const cm = came.get(cu.id);
    for (const id of rk.came || []) { const pl = rk.byId.get(id); if (!pl) continue; const tm = side(id) ? m.b : m.a; if (!cm.has(tm)) cm.set(tm, new Set()); cm.get(tm).add(pl); }
    note(c, br, m, [...(rk.cameP || [])].map(([pl, id]) => [pl, side(id)]));   // 被替補換下場的人：座位已經是別人的，照帳號記
    br.came ||= {}; for (const t of [m.a, m.b]) br.came[t] = [...new Set([...(br.came[t] || []), ...teamList(cu.id, t).map((e, k) => (cm.get(t)?.has(e.u) ? k : -1)).filter(k => k >= 0)])];
    const final = isDone(br), champ = cu.m.r === br.rounds.length - 1, pods = podiumOf(br), place = t => pods.find(x => x.t === t)?.p;
    // 決賽打完：頒獎畫面要的名次＋每隊隊員（報到的人，含假人）；要在存檔前算（存成 done 會清掉名單）
    //   12-25 季軍戰跟決賽同時打：決賽先打完就先頒冠亞軍；季軍戰比較晚打完，季軍戰那間房看完整的三名
    const pod = final || champ ? pods.map(x => { const es = (ents.get(cu.id) || []).filter(e => e.team === x.t && e.checked).slice(0, sizeOf(cu));   // 12-20 looks＝角色外觀（064；假人空字串＝電腦臉）
      return { ...x, tn: tname(c, x.t), names: es.map(e => e.name), looks: es.map(e => (typeof e.look === 'string' ? e.look : '')) }; }) : null;
    const saved = await save(c, final ? 'done' : 'playing');
    log(cu.id, '打完', matchLabel(br, cu.m.r, cu.m.i), tname(c, m.a) + ' 對 ' + tname(c, m.b), '贏', tname(c, m.w), JSON.stringify(A));
    pushAll(users(ents.get(cu.id) || []), { k: 'cup', e: 'update', cup: info(c) });
    const res = {};
    for (const [id] of rk.byId) {
      const won = side(id) === win, tm = side(id) ? m.b : m.a, nx = final ? null : nextOf(br, tm), p = cu.m.r === THIRD ? (won ? 3 : 0) : final || champ ? place(tm) : 0;
      // 還有比賽：贏了進淘汰賽下一輪＝晉級；循環／分組、準決賽輸了打季軍戰＝還沒結束（stay），不寫「止步」
      res[id] = { cup: 1, name: cu.name, round: matchLabel(br, cu.m.r, cu.m.i), won, ...(p ? { place: p, title: p === 1 ? cu.title : '' } : {}),
        ...(nx ? { next: nx.r === THIRD ? '季軍戰' : stageName(br, nx) } : {}), ...(!p && alive(br, tm) && (cu.m.r >= PRE || !won) ? { stay: 1 } : {}) };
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
  // 12-28 使用者「要」（隊長幫隊員報名盃賽，隊員要收到通知）：隊長報名、換人、退出後網頁送來盃賽編號 → 重讀名單，跟上次比，只叫有變的人重讀清單（js/cup.js signedCheck）
  //   不看是誰送的：名單沒變就不會有人收到。同一場 3 秒內只讀一次（後面的合併），報名中的球隊賽才做；重開後第一次沒得比，就跟現在名單上的人都說
  const teamAt = new Map(), teamSoon = new Map(), roll = new Map(); let newAt = 0;
  function teamNews(id) {
    if (!Number.isInteger(id) || id <= 0) return Promise.resolve(0);
    if (teamSoon.has(id)) return teamSoon.get(id);
    const p = (async () => {
      const wait = (teamAt.get(id) || 0) + 3000 - now(); if (wait > 0) await (deps.sleep || (ms => new Promise(r => setTimeout(r, ms))))(wait);
      teamSoon.delete(id); teamAt.set(id, now());
      if (!list.some(x => x.id === id) && now() - newAt > 15e3) { newAt = now(); await tick(true); }   // 剛辦的盃賽：清單最久 5 分鐘才讀一次，先讀
      const c = list.find(x => x.id === id); if (!c || c.mode !== 'team' || c.status !== 'open') { roll.delete(id); return 0; }
      const cur = new Set(users(await entries(c, true))), old = roll.get(id) || new Set(); roll.set(id, cur);
      const diff = [...cur].filter(u => !old.has(u)).concat([...old].filter(u => !cur.has(u)));
      pushAll(diff, { k: 'cup', e: 'team', cup: info(c) }); return diff.length;
    })().finally(() => { if (teamSoon.get(id) === p) teamSoon.delete(id); });
    teamSoon.set(id, p); return p;
  }
  // 12-24 主辦在大廳按的（server.mjs 已經用 cup_can_run 查過是主辦或測試員）。x：{ r, i } 哪一場、w 判誰贏、t 哪一隊、min／until 暫停到什麼時候、why
  //   回 { ok:1 } 或 { err:'…' }；伺服器是唯一會改賽程表的，所以都在這裡做，不走資料庫
  async function run(id, op, x = {}) {
    if (op === 'sync') { await tick(true); return { ok: 1 }; }   // 主辦剛在資料庫改了設定（休息、改天、公告、取消）：馬上讀一次
    for (let k = 0; busy && k < 60; k++) await new Promise(r => setTimeout(r, 100));
    if (busy) return { err: '伺服器忙，再按一次' };
    if (op === 'draw') {   // 12-25 報到人數不夠，主辦決定怎麼打：t＝1 有人報到的隊都上場（缺人電腦補），少一隊會有人輪空就整隊電腦補、0 不夠的隊棄權
      await tick(true);
      const c = cups.get(id); if (brk.has(id) || !c || c.status !== 'open') return { err: '這場已經抽籤或結束了' };
      if (now() < at(c) - mins(CLOSE_MIN)) return { err: '報到還沒截止' };
      if (closeSignup(x.t === 1 ? { ...c, min_humans: 1 } : c, deps.rand, await entries(c, true), x.t === 1).ok.length < 2) return { err: x.t === 1 ? '有人報到的隊伍不到兩隊' : '人數夠的隊伍不到兩隊' };
      say.set(id, x.t === 1 ? 1 : 0); log(id, '主辦決定', x.t === 1 ? '缺人電腦補' : '不夠的隊棄權');
      await tick(true); if (now() >= at(c)) await tick(true);   // 第一次抽籤，過了開賽時間就接著開打
      return brk.has(id) ? { ok: 1 } : { err: '伺服器忙，再按一次' };
    }
    if (!brk.has(id)) await tick(true);   // 伺服器剛重開：先把賽程表讀回來
    const c = cups.get(id), br = brk.get(id); if (!c || !br) return { err: '這場還沒抽籤或已經結束' };
    busy = true;
    try {
      const t = now(), m = x.r != null ? matchAt(br, x.r, x.i) : null, known = m && m.a >= 0 && m.b >= 0 && m.a != null && m.b != null, st = t < at(c) && c.status === 'drawn' ? 'drawn' : 'playing';
      if (op === 'hold') {
        const until = x.until > t ? Math.min(x.until, t + 14 * 86400e3) : x.min > 0 ? t + mins(Math.min(x.min, 1440)) : 0;
        br.hold = { until, why: String(x.why || '').slice(0, 20), at: t };
      } else if (op === 'resume') delete br.hold;
      else if (op === 'now') {
        if (!known || m.st !== 'wait') return { err: '這場現在不能開打' };
        if (t < at(c)) return { err: '還沒到開賽時間' };
        if (br.hold) return { err: '賽程暫停中，先按繼續' };
        if (readyAt(c, br, { r: x.r, i: x.i, m, s: allMatches(br).find(y => y.m === m).s }) == null) return { err: '這兩隊前面還有比賽沒打完' };
        if (c.courts > 0 && allMatches(br).filter(y => y.m.st === 'play').length >= c.courts) return { err: '同時場數滿了，等一場打完' };
        m.go = t;
      } else if (op === 'start') {   // 12-25 等主辦決定的那場：不等了，沒來的位子電腦補
        if (!m || m.st !== 'play') return { err: '這場現在不能這樣做' };
        const e = deps.roomStart?.(m.room); if (e) return { err: e };
        delete m.ask; delete m.aa;
      } else if (op === 'win' || op === 'redo') {
        if (!known) return { err: '這場還不知道是哪兩隊' };
        if (op === 'win' && x.w !== m.a && x.w !== m.b) return { err: '沒有這一隊' };
        if (m.st === 'done' || op === 'redo') {
          if (m.st !== 'done' && m.st !== 'play') return { err: '這場還沒打' };
          if (!undo(br, x.r, x.i)) return { err: '後面的比賽已經開打，不能改了' };
        }
        seen(c, br, m);
        if (m.st === 'play') deps.closeRoom?.(m.room, op === 'redo' ? '主辦決定這場重打，回大廳等開打' : `主辦判定${tname(c, x.w)}獲勝`);
        if (op === 'redo') reset(m);
        else { const at0 = m.at; delete m.ff; delete m.go; delete m.ask; delete m.aa; delete m.fake; Object.assign(m, { w: x.w, st: 'done', adj: 1, at: at0 || t, end: t }); }
        advance(br);
      } else if (op === 'out') {
        const T = x.t; if (!(Number.isInteger(T) && T >= 0) || !allMatches(br).some(y => y.m.a === T || y.m.b === T)) return { err: '沒有這一隊' };
        if (!alive(br, T)) return { err: '這隊已經沒有比賽了' };
        (br.wd ||= []).push(T);
        for (const y of allMatches(br)) if (y.m.st === 'play' && (y.m.a === T || y.m.b === T)) {
          seen(c, br, y.m);
          deps.closeRoom?.(y.m.room, `${tname(c, T)}退賽`); delete y.m.ask; delete y.m.aa; Object.assign(y.m, { w: y.m.a === T ? y.m.b : y.m.a, st: 'done', ff: 1, end: t });
        }
        advance(br);
      } else return { err: '不認得的操作' };
      br.op = t;   // 主辦剛處理過：等主辦的 1 小時重新算
      log(id, '主辦', op, JSON.stringify(x));
      await save(c, isDone(br) ? 'done' : st);
      pushAll(users(ents.get(id) || []), { k: 'cup', e: 'update', cup: info(c) });
    } finally { busy = false; }
    await tick(true);
    return { ok: 1 };
  }
  // 重打、改判前：後面靠這場結果排的比賽都還沒開打才行，把那些格子清回「還不知道」
  function undo(br, r, i) {
    const R = br.rounds.length, dep = [], blank = m => { m.a = -1; m.b = -1; delete m.w; m.st = 'wait'; delete m.go; };
    if (r === THIRD) return true;   // 跟決賽同時打，後面沒有別場靠它
    if (r >= PRE) { if (R) dep.push(...br.rounds.flat(), ...(br.third ? [br.third] : [])); }
    else { if (r < R - 1) dep.push(br.rounds[r + 1][i >> 1]); if (r === R - 2 && br.third) dep.push(br.third); }
    if (dep.some(m => m.st === 'play' || (m.st === 'done'))) return false;
    if (r >= PRE) dep.forEach(blank);
    else { if (r < R - 1) { const n = br.rounds[r + 1][i >> 1]; n[i & 1 ? 'b' : 'a'] = -1; delete n.go; } if (r === R - 2 && br.third) { const h = br.third; blank(h); } }
    return true;
  }
  return { tick, finish, teamOf, teamNews, run, get list() { return list; }, bracketOf: id => brk.get(id) };
}
