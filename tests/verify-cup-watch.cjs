// 12-18 盃賽等候室＋觀眾（server/shared/cup-watch.mjs、server/rt/server.mjs roomJoin／watchSync／roomGone）
// - 等候室：進出 0.8 秒合併成一則、只送給同一場等候室裡的人；誰就位（選手名字）、幾位觀眾；換到別場會從舊的那場拿掉；斷線拿掉
// - 房間：盃賽房間收觀眾（wch 代號、不在名單上），不佔球員位子；觀眾送來的位置、聊天、擊球都不轉給別人；觀眾要開賽資料只回給他一個人
//   不是盃賽、已經打完、名單上的人用觀眾代號 → 不收；觀眾最多 WATCH_MAX 位；球員都走了 → 觀眾也請出去
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { createCupWait, WATCH_MAX, WATCH_ID } = await import(pathToFileURL(path.join(root, 'server/shared/cup-watch.mjs')).href);
  // ---- 等候室
  {
    const sent = [], timers = [];
    const W = createCupWait({ send: (ws, m) => sent.push([ws.n, m]), setTimer: (f) => { timers.push(f); return timers.length; } });
    const flush = () => { while (timers.length) timers.shift()(); };
    const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' }, d = { n: 'd' };
    W.set(a, 7, true, 'p', '阿凱'); W.set(b, 7, true, 'p', '小魚'); W.set(c, 7, true, 'w', '路人'); W.set(d, 9, true, 'w', '別場');
    assert.equal(timers.length, 2, '同一場一陣子的進出只排一次送出');
    flush();
    const to = (n) => sent.filter(([x]) => x === n).map(([, m]) => m);
    assert.deepEqual(to('a').at(-1), { k: 'cup', e: 'wait', cup: { id: 7 }, ready: ['阿凱', '小魚'], watch: 1 });
    assert.equal(to('c').length, 1, '觀眾也收到'); assert.deepEqual(to('d').at(-1).ready, [], '別場的人只收別場的');
    assert.deepEqual(W.watchers(7), [c]); assert.equal(W.size(7), 3);
    sent.length = 0; W.set(b, 9, true, 'w', '小魚'); flush();
    assert.deepEqual(to('a').at(-1).ready, ['阿凱'], '換到別場：舊的那場拿掉'); assert.equal(to('d').at(-1).watch, 2);
    sent.length = 0; W.bye(a); flush(); assert.equal(to('c').at(-1).ready.length, 0, '斷線拿掉'); assert.equal(to('a').length, 0, '斷線的人不再送');
    W.set(c, 7, false); flush(); assert.equal(W.size(7), 0); assert.equal(W.set(c, 'x', true, 'w'), false, '編號不對不收');
    assert(WATCH_ID.test('wchAb12cd') && !WATCH_ID.test('pAb12cd') && !WATCH_ID.test('wch'));
  }
  // ---- 12-21 等候室隊內聊天：只給同一場、同一隊、在等候室的選手；觀眾、對手、別場收不到；後進來的人看得到最近的
  {
    const sent = []; let t = 1000;
    const W = createCupWait({ send: (ws, m) => sent.push([ws.n, m]), setTimer: () => 0, now: () => t });
    const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' }, w = { n: 'w' }, o = { n: 'o' }, late = { n: 'late' };
    W.set(a, 7, true, 'p', '阿凱'); W.set(b, 7, true, 'p', '小魚'); W.set(c, 7, true, 'p', '對手'); W.set(w, 7, true, 'w', '路人'); W.set(o, 8, true, 'p', '別場');
    assert.equal(W.chat(a, 7, '還不知道隊伍'), false, '還沒查到隊伍不能說');
    W.setTeam(a, 7, 0); W.setTeam(b, 7, 0); W.setTeam(c, 7, 1); W.setTeam(o, 8, 0);
    assert.equal(W.setTeam(w, 7, 0), false, '觀眾不給隊伍');
    sent.length = 0; assert.equal(W.chat(a, 7, '等一下快攻'), true);
    const got = (n) => sent.filter(([x]) => x === n).map(([, m]) => m);
    assert.deepEqual(got('a'), [{ k: 'cup', e: 'chat', cup: { id: 7 }, list: [{ name: '阿凱', text: '等一下快攻', at: 1000, me: 1 }] }], '自己的標 me');
    assert.deepEqual(got('b'), [{ k: 'cup', e: 'chat', cup: { id: 7 }, list: [{ name: '阿凱', text: '等一下快攻', at: 1000 }] }], '隊友收到');
    assert.equal(got('c').length + got('w').length + got('o').length, 0, '對手、觀眾、別場的同一隊都收不到');
    assert.equal(W.chat(w, 7, '我是觀眾'), false, '觀眾不能說');
    W.chat(c, 7, '對手講的'); assert.equal(got('a').length, 1, '對手說的我們收不到');
    for (let i = 0; i < 25; i++) { t += 1; W.chat(b, 7, '第' + i + '句'); }
    sent.length = 0; W.set(late, 7, true, 'p', '晚到'); W.setTeam(late, 7, 0);
    const hist = got('late')[0]; assert.equal(hist.e, 'chat'); assert.equal(hist.list.length, 20, '後進來的看得到最近 20 則'); assert.equal(hist.list.at(-1).text, '第24句');
    t += 3 * 3600e3; sent.length = 0; const late2 = { n: 'l2' }; W.set(late2, 7, true, 'p', '更晚'); W.setTeam(late2, 7, 0); assert.equal(got('l2').length, 0, '2 小時前的不再送');
    W.bye(a); assert.equal(W.chat(a, 7, '斷線了'), false, '離開等候室不能說');
  }
  // ---- 房間
  const src = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
  const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert(i >= 0 && j > i, '找不到 ' + a); return src.slice(i, j); };
  // 12-24 收訊息的保護（safeMsg、pong）切伺服器真的那段進來；它會把錯誤接住只寫一行紀錄 → 這裡看到紀錄就算沒過，不然缺東西會被蓋掉
  const code = cut('let badMsgAt = 0;', 'const DEFLATE') + cut('function roomJoin(', '// 使用者 2026-11-19：比賽打到一半離開');
  const { alive } = await import(pathToFileURL(path.join(root, 'server/rt/guest-rooms.mjs')).href), warned = [];
  const relayed = [], hostGot = [];
  const env = {
    HOST_ID: 'srv', MAX_PEOPLE: 32, MAX_BYTES: 16384, MAX_RATE: 80, ST_BATCH_MIN: 5, WATCH_MAX, WATCH_ID, alive, console: { log() {}, warn: (...a) => warned.push(a.join(' ')) },
    rooms: new Map(), rankedRooms: new Map(), hosts: new Map(),
    cast: (set, from, obj) => { for (const ws of set) if (ws !== from) relayed.push([ws.meta.id, from?.meta?.id, obj.t || obj.a || obj.k]); },
    cleanPeer: (d) => d, relaySt() {}, rankedTeamChat() {}, leftMidMatch() {}, againCheck() {}, againTeam() {}, againVote() {}, rankedLike() {}, rankedQuit() {}, rankedResult() {}, serverRecord() {},
    rankedSeatAll() {}, roomLock() { return false; }, canWrite: () => false, cardFor: () => ({}), matchDecided: () => false, MatchHost: function () {},
  };
  const fn = new Function(...Object.keys(env), code + '\nreturn { roomJoin, hasPlayers, roomGone, watchSync };');
  const S = fn(...Object.values(env));
  let seq = 0;
  const mkWs = () => { const h = {}, ws = { n: ++seq, readyState: 1, out: [], closed: null, on: (k, f) => { h[k] = f; }, send: (s) => ws.out.push(s), close: (c) => { ws.closed = c; h.close?.(c); }, say: (o) => h.message(Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)), false) }; return ws; };
  const U = (n) => `00000000-0000-0000-0000-00000000000${n}`;
  const rk = { cup: { id: 7 }, byId: new Map([['qa', U(1)], ['qb', U(2)]]), plan: { picks: ['qa', 'qb'], count: 1 } };
  env.rankedRooms.set('CUP1', rk);
  const startData = { e: 'start', id: 'M1' }, host = { running: true, receive: (t, d, from) => hostGot.push([t, from]), g: { VM: { on: true, startData, wire: { dirty: false } }, NET: { forceSt: false } } };
  env.hosts.set('CUP1', host);
  const pa = mkWs(); S.roomJoin(pa, 'CUP1', 'qa', U(1)); assert.equal(pa.closed, null, '名單上的球員進得來');
  const w1 = mkWs(); S.roomJoin(w1, 'CUP1', 'wchAAAA11', U(8)); assert.equal(w1.closed, null, '觀眾進得來');
  assert.equal(JSON.parse(w1.out[0]).k, 'hello');
  const bad = mkWs(); S.roomJoin(bad, 'CUP1', 'wchBBBB22', U(1)); assert.equal(bad.closed, 4003, '名單上的人不能用觀眾代號');
  const stranger = mkWs(); S.roomJoin(stranger, 'CUP1', 'zz', U(9)); assert.equal(stranger.closed, 4003, '不在名單、不是觀眾代號：照舊擋');
  // 觀眾送東西：不轉給別人、不給比賽主機
  relayed.length = 0; hostGot.length = 0;
  w1.say({ k: 'enter', d: { n: '路人' } }); w1.say({ k: 'm', t: 'st', d: { p: [1, 2, 3] } }); w1.say({ k: 'm', t: 'chat', d: { s: 'hi' } }); w1.say({ k: 'm', t: 'match-claim', d: { id: 1 } });
  assert.equal(relayed.length, 0, '觀眾送的都不轉'); assert.equal(hostGot.length, 0, '比賽主機收不到觀眾的東西');
  // 觀眾要開賽資料：只回給他
  w1.say({ k: 'm', t: 'room-match-sync', d: {} });
  assert.deepEqual(JSON.parse(w1.out.at(-1)), { k: 'm', t: 'vm', d: startData, f: 'srv' }); assert.equal(hostGot.length, 0, '不叫主機重送給全房'); assert.equal(host.g.NET.forceSt, true);
  const n = w1.out.length; w1.say({ k: 'm', t: 'room-match-sync', d: {} }); assert.equal(w1.out.length, n, '2 秒內只回一次');
  // 球員的東西照常轉給觀眾
  relayed.length = 0; pa.say({ k: 'm', t: 'emote', d: { s: 'x' } }); assert(relayed.some(([to]) => to === 'wchAAAA11'), '球員的訊息觀眾收得到');
  // 12-24 收訊息的保護：null 不理、照樣回 ping；處理時出錯只記一行，不往外丟
  { const k = pa.out.length; pa.say('null'); pa.say('ping'); assert.deepEqual(pa.out.slice(k), ['pong'], 'null 不理、ping 照回'); }
  hostGot.length = 0; pa.say({ k: 'm', t: 'st', d: { x: 1 } }); assert.deepEqual(hostGot, [['st', 'qa']], '球員的位置有交給比賽主機'); hostGot.length = 0;
  assert.deepEqual(warned, [], '前面每一則都要正常處理，不能是出錯被接住');
  { const old = host.receive; host.receive = () => { throw new Error('壞掉'); }; assert.doesNotThrow(() => pa.say({ k: 'm', t: 'st', d: {} })); host.receive = old; const w = warned.splice(0); assert(w.length === 1 && w[0].includes('壞掉'), '出錯記一行：' + w); }
  // 觀眾不佔球員位子；最多 WATCH_MAX 位
  const ws2 = []; for (let i = 0; i < WATCH_MAX - 1; i++) { const w = mkWs(); S.roomJoin(w, 'CUP1', 'wchW' + String(i).padStart(4, '0'), 'viewer-' + i); ws2.push(w); }
  assert(ws2.every((w) => w.closed == null), `觀眾 ${WATCH_MAX} 位都進得來`);
  const over = mkWs(); S.roomJoin(over, 'CUP1', 'wchOVER99', 'viewer-x'); assert.equal(over.closed, 4029, '超過上限不收');
  const pb = mkWs(); S.roomJoin(pb, 'CUP1', 'qb', U(2)); assert.equal(pb.closed, null, '觀眾多也不擋球員');
  // 不是盃賽、打完了：觀眾不收
  env.rankedRooms.set('RK2', { byId: new Map([['qa', U(1)]]), plan: {} });
  const w3 = mkWs(); S.roomJoin(w3, 'RK2', 'wchCCCC33', U(5)); assert.equal(w3.closed, 4003, '一般積分賽不能看');
  const w4 = mkWs(); S.roomJoin(w4, 'NONE', 'wchDDDD44', U(5)); assert.equal(w4.closed, 4003, '沒這間不能拿觀眾代號開房'); assert(!env.rooms.has('NONE'));
  rk.result = { e: 'result' }; const w5 = mkWs(); S.roomJoin(w5, 'CUP1', 'wchEEEE55', U(6)); assert.equal(w5.closed, 4003, '打完了不收'); delete rk.result;
  // 球員都走了：觀眾也請出去、房間收掉（比賽沒在跑＝馬上收）
  host.running = false; host.stop = () => { host.stopped = true; };
  pa.close(1000); assert(!w1.closed, '還有球員：觀眾留著');
  pb.close(1000); assert(!w1.closed && env.rooms.has('CUP1'), '12-25 還沒開打、球員都走了：主辦在看，觀眾留著');
  const goOf = (w) => w.out.map((s) => { try { return JSON.parse(s); } catch { return s; } }).find((m) => m?.t === 'cup-go')?.d;
  const pb2 = mkWs(); S.roomJoin(pb2, 'CUP1', 'qb', U(2)); assert.equal(goOf(pb2), undefined, '從沒開打過：不用說要重新開');
  rk.started = 5; pb2.close(1000); assert.equal(w1.closed, 4004, '開打後球員都走了：觀眾請出去'); assert(!env.rooms.has('CUP1')); assert(host.stopped);
  assert.equal(rk.started, 0, '12-25 打到一半人走光、沒有結果：當作沒開打（盃賽會問主辦）'); assert.equal(rk.go, 0);
  const pb3 = mkWs(); S.roomJoin(pb3, 'CUP1', 'qb', U(2)); assert.deepEqual(goOf(pb3), { fresh: 1 }, '回來的人：跟網頁說這場要重新開'); { const wb = mkWs(); S.roomJoin(wb, 'CUP1', 'wchHOST77', U(8)); assert.deepEqual(goOf(wb), { fresh: 1 }, '12-26 觀眾席連回來也要說（主辦的按鈕才會再出來）'); wb.close(1000); } assert.deepEqual([...rk.fresh], ['qb'], '重新開之後進來過的記下來（其他人回大廳照樣帶進場）'); assert(rk.came.has('qa'), '上場過的不清，拿獎盃要算'); pb3.close(1000); assert(!env.rooms.has('CUP1'));
  assert.deepEqual(warned, [], '沒有被接住的錯誤');
  console.log('PASS cup-watch：等候室合併送出、只送同場；觀眾進得來、不佔位子、送的不轉、開賽資料只回自己；不是盃賽／打完不收；球員走光觀眾請出去');
  // 比賽頁（src/gym）：觀眾只收不送、被請出不重連、兩種場地各 3 個位子、看得到的介面
  const rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8'), net = rd('07-net.js'), cw = rd('07-z-cup-watch.js');
  assert(net.includes('if (!CUP_WATCH) await tx.enter('), '觀眾不送自己的樣子（別人看不到觀眾）');
  assert(/if \(CUP_WATCH\) \{ cwStart\(\);[^\n]*return; \}/.test(net), '觀眾不跑積分賽選位、開賽流程');
  assert(/mainNet && CUP_WATCH && \(e\.code === 4003 \|\| e\.code === 4004 \|\| e\.code === 4029\)\) \{ closed = true;/.test(net), '被請出不重連');
  assert(rd('05-walk.js').includes('if (CW.on) { cwStep(dt); return; }'), '觀眾每一格只轉頭，不走路、不碰球');
  const seatsSrc = cw.slice(cw.indexOf('function cwSeats()'), cw.indexOf('function cwSit('));
  for (const kind of ['beach', 'snow', 'arena']) {   /* 雪地（12-21）看台跟沙灘同一個位置 */
    const AR = rd('03-z-map-arena.js').match(/const ARENA_X = ([\d.]+), ARENA_Z = ([\d.]+)/).slice(1).map(Number);   // 體育館座位照場邊擋板算
    const list = new Function('MAPX', 'mapSoft', 'ARENA_X', 'ARENA_Z', seatsSrc + '; return cwSeats();')({ kind }, () => kind === 'beach' || kind === 'snow', ...AR);
    assert.equal(list.length, 3, kind + ' 有 3 個位子');
    for (const [name, x, eye, z, fov] of list) assert(name && Math.hypot(x, z) > 14 && eye > 2 && fov >= 30 && fov <= 70, kind + ' 位子在場邊看得到整個場：' + name);
  }
  { // 12-20 盃賽比賽房等所有人最多 10 分鐘：比賽頁（等人、提早不請伺服器開、先站上場）＋伺服器擋提早開賽、給 at＋wait
    const g = fs.readFileSync(path.join(root, 'gym.html'), 'utf8'), sv = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
    assert.ok(g.includes('function cupWaitUntil(plan)') && g.includes('plan.cup ? cupHold(plan) : Date.now() - since < 30000') && g.includes("cupHold(plan) && !plan.picks.every"), '比賽頁盃賽等 10 分鐘');
    assert.ok(sv.includes('rk?.cup && !rk.started && !(rk.go && !rk.goFf) && Date.now() - rk.at < (rk.cup.wait || CUP_WAIT)') && sv.includes('at: Date.now(), wait: m.wait || CUP_WAIT') && sv.includes('roomPresence:') && sv.includes('closeRoom:'), '伺服器擋提早開賽＋棄賽判斷');
  }
  { // 12-18 大廳隊伍卡少一個引號（data-team="${i} style=…）→ 點了名單沒有隊名、加入／加假人送出壞的隊伍：每個 data-team 都要是「"${…}"」
    const cup = fs.readFileSync(path.join(root, "js/cup.js"), "utf8"), all = cup.match(/data-team="/g) || [], ok = cup.match(/data-team="\$\{[^}"]+\}"/g) || [];
    assert.ok(all.length >= 4); assert.equal(ok.length, all.length, '大廳 data-team 屬性都有關好引號');
  }
  { // 12-20 輪名＋頒獎畫面：大廳用 cup-podium.js；比賽頁進場畫面寫盃名＋場次、開打提示、決賽打完蓋頒獎畫面
    const cup = fs.readFileSync(path.join(root, 'js/cup.js'), 'utf8'), gym = fs.readFileSync(path.join(root, 'gym.html'), 'utf8'), net = fs.readFileSync(path.join(root, 'src/gym/game/07-net.js'), 'utf8');
    assert.match(cup, /from '\.\/cup-podium\.js'/); assert.match(cup, /podiumBlock\(c\)/); assert.match(cup, /'下一場：'\}\$\{matchLabel/);
    assert.match(net, /import\('\.\/js\/cup-podium\.js'\)\.then\(m => m\.showPodium/); assert.match(gym, /cup-podium\.js/); assert.match(gym, /plan\.cup\.round/);
    const pd = fs.readFileSync(path.join(root, 'js/cup-podium.js'), 'utf8'); assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(pd), '頒獎畫面不用 emoji');
    // 12-20 角色頒獎台：大廳結束的盃賽每次點進來都畫（upgrade3d）、只放報到的人、帶外觀；比賽頁的頒獎畫面也接 3D；3D 只拍一張圖、畫完釋放
    assert.match(cup, /upgrade3d\(pd, podOf\(cur\), podTeams\(cur\), \{ trophy: cur\.trophy \}\)/); assert.match(cup, /const podOf = \(c\) => \{ const sq = tnMap\(c\); return podiumOf\(c\.bracket\)/);   // 12-22 球隊賽：台子牌子寫隊名 assert.match(cup, /filter\(\(n\) => n\.checked\)/);
    assert.match(pd, /import\('\.\/cup-podium3d\.js'\)/);
    // 12-21 使用者「頒獎我覺得要一隊一隊頒」：比賽頁頒獎先空台子，再季軍 → 亞軍 → 冠軍（每一步一張 3D 圖，show＝已經頒到的名次）；大廳照舊整張
    assert.match(pd, /order = \[3, 2, 1\]\.filter/); assert.match(pd, /shot3d\(root, pod, members, \{ trophy: data\.trophy, show \}\)/); assert.match(pd, /seq: true/);
    assert.doesNotMatch(cup, /seq: true/, '大廳結束的盃賽不用一隊一隊頒');
    // 12-21 盃賽開打推大廳（同一場只推一次：伺服器重開「重開」那次不推；上場的人不推）＋大廳橫幅「觀賽」直接進觀眾席；等候室聊天框
    const cm = fs.readFileSync(path.join(root, 'server/shared/cup.mjs'), 'utf8'), sv = fs.readFileSync(path.join(root, 'server/rt/server.mjs'), 'utf8');
    assert.match(cm, /if \(!again && \(r < PRE \|\| .*\)\) deps\.onAir\?\.\(/); assert.match(sv, /onAir: x => \{ const skip = new Set\(x\.players\)/);
    assert.match(sv, /m\.k === 'cup-chat'/); assert.match(sv, /cupWait\.chat\(ws, Number\(m\.id\), maskText\(text\)\)/); assert.match(sv, /cups\.teamOf\(id, p\.player\)\.then\(t => \{ if \(t != null\) cupWait\.setTeam\(ws, id, t\)/);
    assert.match(cup, /if \(m\.e === 'onair'\) \{ onAir\(m\); return; \}/); assert.match(cup, /\.oa-go'\)\.onclick = \(\) => \{ el\.remove\(\); if \(many\) pickSeat\(id\); else watchRoom\(id, room, m\.cup\?\.size\); \}/);
    assert.match(cup, /k: 'cup-chat', id: wait\.id, text/); assert.match(cup, /if \(m\.e === 'chat'\)/);
    // 12-24 主辦重打、改判關掉的房間（cancelled）：按「回到比賽」、重新整理大廳都不能帶回舊房間；定時處理出錯不能讓伺服器結束
    { const cut = (n) => { const i = sv.indexOf('function ' + n + '('); assert.ok(i > 0); return sv.slice(i, sv.indexOf('\n}\n', i) + 2); }, sent = [], mkRk = (o) => ({ cup: { id: 5 }, byId: new Map([['a', 'P1']]), plan: { picks: ['a'], count: 6, host: 'a', ids: [] }, at: 0, ...o });
      const rooms5 = new Map([['OLD', mkRk({ cancelled: true })], ['NEW', mkRk({})]]), hosts5 = new Map([['OLD', { running: true, g: { VM: { on: true, phase: 'rally' } } }], ['NEW', { running: true, g: { VM: { on: true, phase: 'rally' } } }]]);
      const F = new Function('rankedRooms', 'hosts', 'rooms', 'L', 'console', cut('cupEnter') + cut('rankedActiveFor') + 'return { cupEnter, rankedActiveFor };')(rooms5, hosts5, new Map(), { send: (w, m) => sent.push(m.room || m.reason) }, { log() {} }), ws5 = { meta: { player: 'P1' } };
      F.cupEnter(ws5); F.rankedActiveFor(ws5); assert.deepEqual(sent, ['NEW', 'NEW']); rooms5.delete('NEW'); F.cupEnter(ws5); F.rankedActiveFor(ws5); assert.deepEqual(sent.slice(2), ['比賽已經結束']); assert.match(sv, /setInterval\(\(\) => cups\.tick\(\)\.catch\(/); }
    // 12-21 主辦「不等了，直接開打」：選手、觀眾都能送（伺服器查 cup_can_run）；有隊整隊沒來＝不放行開賽、等判棄賽；比賽頁收到就不再等
    const net7 = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-net.js'), 'utf8'), go = fs.readFileSync(path.join(__dirname, '../src/gym/game/07-z-cup-go.js'), 'utf8');
    assert.ok(sv.indexOf("m.t === 'cup-go') { cupGo(name, set, ws, m.d)") > 0 && sv.indexOf("m.t === 'cup-go') { cupGo(name, set, ws, m.d)") < sv.indexOf('if (me.w) {'), '觀眾也能按（在觀眾只收那行前面）');
    assert.match(sv, /cupRpc\('cup_can_run', \{ p_id: rk\.cup\.id, p_user: me\.player \}\)/); assert.match(sv, /!rk\.started && !\(rk\.go && !rk\.goFf\) && Date\.now\(\) - rk\.at < \(rk\.cup\.wait \|\| CUP_WAIT\)/);
    assert.match(sv, /roomGo: code => \{ const rk = rankedRooms\.get\(code\); return rk\?\.go \? \(rk\.goFf \? 'ff' : 'go'\) : ''; \}/); assert.match(cm, /deps\.roomGo\?\.\(m\.room\)/);
    assert.match(net7, /function cupWaitUntil\(plan\) \{ return plan\?\.cup && !NET\.cupGo \?/); assert.match(net7, /if \(t === 'cup-go'\) \{ if \(from === 'srv'\) cupGoMsg\(d\); return; \}/);
    { // 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦決定」：時間到有一隊整隊沒來，比賽頁繼續等；主辦按了、或那隊有人進來才開
      const cutN = (s) => { const i = net7.indexOf(s); return net7.slice(i, net7.indexOf('\n}', i) + 2); };
      const mk = new Function('NET', cutN('function cupWaitUntil').split('\n')[0] + '\n' + cutN('function cupGone') + '\n' + net7.match(/const cupHold = .*/)[0] + '\nreturn { cupGone, cupHold };');
      const NET = { me: 'a1', peers: new Map([['a2', 1]]), cupGo: 0 }, plan = (at, hosted) => ({ count: 2, picks: ['a1', 'a2', 'b1', null], cup: { at, wait: 600000, ...(hosted ? { hosted: 1 } : {}) } }), F = mk(NET), old = Date.now() - 700000;
      assert.deepEqual(F.cupGone(plan(old, 1)), [1]); assert.equal(F.cupHold(plan(old, 1)), true, '時間到、對面整隊沒來：等主辦'); assert.equal(F.cupHold(plan(old, 0)), false, '沒有主辦的官方比賽照舊');
      NET.peers.set('b1', 1); assert.equal(F.cupHold(plan(old, 1)), false, '有人進來就開'); assert.equal(F.cupHold(plan(Date.now(), 1)), true, '時間還沒到還在等'); NET.peers.delete('b1'); NET.cupGo = 1; assert.equal(F.cupHold(plan(old, 1)), false, '主辦按了就開'); }
    { // 台北：主辦按「直接開打」整隊沒來也放行；「判沒來的隊棄賽」才判；時間到沒人按就直接開打（2027-01-01）
      const cutF = (n) => { const i = sv.indexOf('function ' + n + '('); return sv.slice(i, sv.indexOf('\n}', i) + 2); }, mkR = () => ({ cup: { id: 7, hosted: true }, byId: new Map(), started: 0, plan: { count: 1, picks: ['a1', 'b1'], cup: { teams: [0, 1], tn: ['紅隊', '藍隊'] } } });
      const run = async (here, d) => { const rk = mkR(), out = [], all = [], ws = { readyState: 1, meta: { id: 'wchx', player: 'H', w: 1 }, send: (s) => out.push(JSON.parse(s).d) }, set = new Set([ws, ...here.map((id) => ({ readyState: 1, meta: { id } }))]); let ticks = 0;
        const F2 = new Function('rankedRooms', 'rooms', 'hosts', 'allow', 'cupRpc', 'HOST_ID', 'letter', 'cast', 'cups', 'console', cutF('cupPresence') + cutF('cupGo') + cutF('cupStart') + 'return { cupGo, cupStart };')(new Map([['R', rk]]), new Map([['R', set]]), new Map(), () => true, async () => true, 'srv', (t) => 'AB'[t], (s, w, m) => all.push(m), { tick: async () => { ticks++; } }, { log() {}, warn() {} });
        if (d === 'start') return { err: F2.cupStart('R'), rk, all }; F2.cupGo('R', set, ws, d); for (const t = Date.now(); !((out.length || all.length) && (!rk.goFf || ticks)) && Date.now() - t < 5000;) await new Promise((r) => setTimeout(r, 1)); return { rk, out, all, ticks }; };   // 等結果真的出來，不要只等固定幾毫秒（電腦忙會誤報）
      let r = await run(['a1'], {}); assert.ok(r.rk.go && !r.rk.goFf && r.all.length === 1, '直接開打：放行');
      r = await run(['a1'], { ff: 1 }); assert.equal(r.rk.goFf, 'B'); assert.equal(r.out[0].ffn, '藍隊'); assert.equal(r.ticks, 1, '馬上判'); assert.equal(r.all.length, 0);
      r = await run(['a1', 'b1'], { ff: 1 }); assert.deepEqual(r.out, [{ no: 3 }]); assert.ok(!r.rk.go); r = await run([], { ff: 1 }); assert.deepEqual(r.out, [{ no: 3 }]);
      r = await run([], 'start'); assert.equal(r.err, '房間裡還沒有球員'); r = await run(['b1'], 'start'); assert.equal(r.err, ''); assert.ok(r.rk.go);
      assert.match(sv, /rk\?\.cup && !rk\.started && rk\.goFf && cupPresence\(name\)\?\.side\.some/); assert.ok(!/hosted: ?1|hosted:/.test(sv), '2027-01-01 整隊沒來直接開打：不再叫比賽頁等主辦'); }
    { // 12-25 網頁沒重新整理就連回來（切去別的 App、斷網）：舊的那場還開著 → 收到當下就停掉、鈕和等待的字重來；伺服器接著送的「主辦按過了」照樣算
      { // 12-26 主辦在觀眾席：還沒開打有鈕 → 開打收掉 → 打完不再出來；伺服器說要重新開才再出來
        const src = cw.match(/let played = false;\r?\n[^\n]*CW\.goT = setInterval[^\n]*/)[0], VM = { on: false }, NET = {}, out = []; let tick;
        new Function('cupCanRun', 'URLSearchParams', 'location', 'CW', 'setInterval', 'VM', 'NET', 'cupGoBtn', src)(() => true, URLSearchParams, { search: '?cup=7' }, {}, (f) => { tick = f; }, VM, NET, (on) => out.push(on));
        tick(); VM.on = true; tick(); VM.on = false; tick(); NET.cupFresh = 1; tick(); tick(); assert.deepEqual(out, [true, false, false, true, true]); assert.equal(NET.cupFresh, 0); VM.on = true; tick(); assert.equal(out.at(-1), false); }
      const i = go.indexOf('function cupGoMsg'), mk = (on) => { const s = { stop: 0 }, NET = { cupGo: 1, cupWaitTxt: '舊的', srvStalled: true }, CUPGO = { done: true, ff: '舊', sent: 9 }, VM = { on };
        const f = new Function('NET', 'CUPGO', 'VM', 'vmStop', 'toast', 'cupGoBtn', 'cupGoText', 'netStatus', go.slice(i, go.indexOf('\n}', i) + 2) + 'return cupGoMsg;')(NET, CUPGO, VM, (q) => { s.stop += q === true; VM.on = false; }, () => {}, () => {}, () => {}, () => {}); return { s, NET, CUPGO, VM, f }; };
      let m = mk(true); m.f({ fresh: 1 }); assert.equal(m.s.stop, 1, '舊的那場停掉'); assert.deepEqual([m.VM.on, m.NET.cupFresh, m.NET.cupGo, m.NET.cupWaitTxt, m.NET.srvStalled, m.CUPGO.done, m.CUPGO.ff], [false, 1, 0, '', false, false, '']);
      m.f({}); assert.equal(m.NET.cupGo, 1); assert.equal(m.CUPGO.done, true, '主辦已經按過：照開'); m = mk(false); m.f({ fresh: 1 }); assert.equal(m.s.stop, 0); assert.equal(m.NET.cupFresh, 1); }
    assert.match(go, /sessionStorage\.getItem\('vb\.cup\.run'\)/); assert.match(cup, /sessionStorage\.setItem\('vb\.cup\.run'/);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(go), '不用 emoji');
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(cup), '大廳盃賽不用 emoji');
    const p3 = fs.readFileSync(path.join(root, 'js/cup-podium3d.js'), 'utf8');
    assert.match(p3, /idleRenderer\(/); assert.match(p3, /disposeReal\(av\.real\)/); assert.match(p3, /aiLook\('cup:' \+ m\.name\)/); assert.match(p3, /MAX = \{ 1: 6, 2: 6, 3: 3 \}/);
    assert.ok(!/requestAnimationFrame|setAnimationLoop/.test(p3), '3D 頒獎台只拍一張圖、不一直畫');
  }
  console.log('PASS cup-watch 比賽頁：只收不送、被請出不重連、兩種場地各 3 個看台位子');
  process.exit(0);
})().catch((e) => { console.error('FAIL cup-watch', e); process.exit(1); });
