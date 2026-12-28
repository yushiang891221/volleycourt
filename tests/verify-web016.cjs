require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
// WEB-016 大廳玩家名單：只列在線的人（12-24 使用者「只列在線的就好」）、自己第一、換頁、一頁人數照欄數算、上線心跳、SQL 權限
//   心跳呼叫 touch_seen_dev、045 沒執行才用舊的 touch_seen（631c297），分頁在背景／合併心跳時不回報（5f938db）。
//   用假畫面真的跑 renderPlayers／fitPlayerPage
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const lobby = read('js/lobby.js'), sql = read('supabase/013_last_seen.sql'), pageSql = read('supabase/034_lobby_accounts_pagination.sql');
const grab = (a, b) => { const i = lobby.indexOf(a), j = lobby.indexOf(b, i); assert(i >= 0 && j > i, `js/lobby.js 找不到 ${a}`); return lobby.slice(i, j); };

// 假畫面：只要 renderPlayers 用到的部分
const mkEl = () => { const parts = {}; return { textContent: '', title: '', hidden: false, disabled: false, dataset: {}, children: [], innerHTML: '', className: '',
  classList: { toggle() {} }, replaceChildren() { this.children = []; }, append(x) { this.children.push(x); }, querySelector(q) { return parts[q] ||= mkEl(); }, querySelectorAll: () => [] }; };
function lobbyBox(online) {
  const els = {}, rpc = [], heartbeat = [];
  const c = {
    document: { getElementById: id => els[id] ||= mkEl(), createElement: () => mkEl() },
    VBLobby: { id: 'me' }, getComputedStyle: el => el.css,
    getAccountService: async () => ({ rpc: async name => { rpc.push(name); return []; } }),
    lastSeenModule: { startLastSeen: () => heartbeat.push(1) },
  };
  vm.createContext(c);
  vm.runInContext('const $ = id => document.getElementById(id); const icon = () => ""; let players=[],playerPage=0,connected=true;\n' + grab('function page(', 'function startPresence(')
    + grab('function startPresence(', 'let playersPerPage=').replace("import('./last-seen.js')", 'Promise.resolve(lastSeenModule)')
    + grab('let playersPerPage=', 'if(typeof ResizeObserver') + '\nthis.setPlayers = (p, pg, per) => { players = p; playerPage = pg; if (per) playersPerPage = per; }; this.perPage = () => playersPerPage;', c);
  c.setPlayers(online, 0);
  const names = () => els.players.children.map(r => r.querySelector('strong').textContent);
  return { c, els, rpc, heartbeat, names, row: name => els.players.children.find(r => r.querySelector('strong').dataset.player === name) };
}

(async () => {
  // ---- 只列在線的：自己第一、其他照名字；不向資料庫要離線名單
  const online = [{ id: 'b', name: 'B', status: '比賽中' }, { id: 'me', name: 'Z', status: '大廳中' }, { id: 'a', name: 'A', status: '練習中' }];
  const L = lobbyBox(online);
  L.c.startPresence(); L.c.renderPlayers(); await new Promise(r => setImmediate(r));
  assert.equal(L.names().join(','), 'Z（你）,A,B');
  assert.equal(L.row('B').querySelector('.state').textContent, '比賽中');
  assert(L.row('Z').className.includes('self') && L.row('A').querySelector('strong').dataset.player === 'A', '名字都帶 data-player（自己也能點）');
  assert.equal(L.els['player-count'].textContent, '在線 3 人'); assert.equal(L.els['players-page'].textContent, '1 / 1');
  assert.equal(L.heartbeat.length, 1, '上線心跳照樣開'); assert.equal(L.rpc.length, 0);
  assert.doesNotMatch(lobby, /lobby_accounts/, '大廳不再讀離線帳號名單');
  // 換頁：一頁 2 人 → 第 2 頁是 B；人變少、停在的那頁沒了 → 退回最後一頁
  L.c.setPlayers(online, 1, 2); L.c.renderPlayers(); assert.equal(L.names().join(','), 'B'); assert.equal(L.els['players-page'].textContent, '2 / 2');
  L.c.setPlayers(online.slice(0, 2), 1, 2); L.c.renderPlayers(); assert.equal(L.names().join(','), 'Z（你）,B');
  console.log('PASS 只列在線、自己第一、換頁、人變少退回最後一頁');

  // ---- 一頁幾人：列數 × 欄數（12-24 使用者「怎麼一頁3個人」）
  for (const [css, want] of [[{ display: 'grid', gridTemplateColumns: '370px 370px' }, 8], [{ display: 'flex', gridTemplateColumns: 'none' }, 4]]) {
    const many = lobbyBox(Array.from({ length: 24 }, (_, i) => ({ id: 'p' + i, name: 'N' + i, status: '大廳中' }))), list = many.c.document.getElementById('players');
    Object.assign(list, { clientHeight: 171, css: { ...css, rowGap: '0px', paddingTop: '0px', paddingBottom: '0px' }, querySelectorAll: () => list.children.map(() => ({ offsetHeight: 42 })) });
    many.c.renderPlayers(); assert.equal(many.c.perPage(), want); assert.equal(many.names().length, want);
  }
  console.log('PASS 一頁人數照欄數算');

  // ---- 上線心跳（js/last-seen.js）
  const calls = []; let signedIn = true;
  const hb = { timers: [], sessionStorage: { getItem: () => '0' }, matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 }, document: { hidden: false },
    getAccountService: async () => ({ signedIn: async () => signedIn, rpc: async name => { calls.push(name); throw Error(name === 'touch_seen_dev' ? '還沒開通' : 'missing 013'); } }) };
  hb.setInterval = (fn, ms) => { hb.timers.push({ fn, ms }); return hb.timers.length; };
  vm.createContext(hb);
  vm.runInContext(read('js/last-seen.js').replace(/^import .*;\r?\n/m, '').replace('export function', 'function'), hb);
  hb.startLastSeen(); hb.startLastSeen();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['touch_seen_dev', 'touch_seen'], '045 還沒執行：改用舊的 touch_seen；失敗也不會丟錯');
  assert.equal(hb.timers.length, 1); assert.equal(hb.timers[0].ms, 300000);
  await hb.timers[0].fn(); assert.deepEqual(calls.slice(2), ['touch_seen']);
  signedIn = false; await hb.timers[0].fn(); assert.equal(calls.length, 3, '沒登入不回報');
  signedIn = true; hb.document.hidden = true; await hb.timers[0].fn(); assert.equal(calls.length, 3, '分頁在背景不回報');
  console.log('PASS 上線心跳：只開一次、5 分鐘、沒登入／背景不回報、舊函式退回');

  // 12-28 剛進大廳：等第一次心跳，心跳帶回來就不另外回報；8 秒沒等到才自己回報
  for (const beat of [true, false]) {
    const got = [], w = { mark: null, sessionStorage: { getItem: () => w.mark }, matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 }, document: { hidden: false }, setInterval: () => 1, clearTimeout() {},
      setTimeout: (f, ms) => { assert.equal(ms, 8000); w.late = f; }, addEventListener: (k, f) => { assert.equal(k, 'vb-beat'); w.onbeat = f; }, getAccountService: async () => ({ signedIn: async () => true, rpc: async name => { got.push(name); } }) };
    vm.createContext(w); vm.runInContext(read('js/last-seen.js').replace(/^import .*;\r?\n/m, '').replace('export function', 'function'), w);
    w.startLastSeen(); await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(got, [], '先等心跳');
    if (beat) { w.mark = '1'; w.onbeat(); } else w.late();
    await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(got, beat ? [] : ['touch_seen_dev']);
  }
  console.log('PASS 剛進大廳先等心跳：等到就不重複回報，等不到照舊自己回報');

  // ---- 其他接線
  assert.match(lobby, /openFriendsPanel\(\(\) => players\.map\(p => p\.name\)\)/);
  assert.match(lobby, /function connectLobby\(\)\{if\(client\|\|guest\(\)\)return;startPresence\(\)/);
  assert.match(read('gym.html'), /import \{ startLastSeen \} from '.\/js\/last-seen.js'; startLastSeen\(\)/);

  // ---- SQL 權限：013（最後上線）＋034（分批名單）
  assert.match(sql, /add column if not exists last_seen_at timestamptz/i);
  assert.match(sql, /revoke insert \(last_seen_at\), update \(last_seen_at\).*from public, anon, authenticated/i);
  for (const name of ['touch_seen', 'lobby_accounts']) {
    assert.match(sql, new RegExp(`function public\\.${name}\\(\\)[\\s\\S]*?security definer set search_path = ''`, 'i'));
    assert.match(sql, new RegExp(`revoke all on function public\\.${name}\\(\\) from public, anon, authenticated`, 'i'));
  }
  assert.equal((sql.match(/grant execute/g) || []).length, 2);
  assert.equal((sql.match(/to authenticated;/g) || []).length, 2);
  assert.match(sql, /where id = auth.uid\(\)/);
  assert.match(sql, /interval '60 seconds'/);
  const accountSql = sql.slice(sql.indexOf('create or replace function public.lobby_accounts'), sql.indexOf('revoke all'));
  assert.match(accountSql, /returns table \(nickname text, last_seen_at timestamptz\)/);
  assert.doesNotMatch(accountSql, /\b(id|email)\b/i);
  assert.match(accountSql, /order by p.last_seen_at desc nulls last/);
  assert.match(pageSql, /function public\.lobby_accounts_page\([\s\S]*?security definer set search_path = ''/i);
  assert.match(pageSql, /returns table \(nickname text, last_seen_at timestamptz, total_count bigint\)/);
  assert.doesNotMatch(pageSql.slice(pageSql.indexOf('returns table'), pageSql.indexOf('revoke all')), /\b(id|email)\b/i);
  assert.match(pageSql, /auth\.uid\(\) is not null/);
  assert.match(pageSql, /order by e\.last_seen_at desc nulls last/);
  assert.match(pageSql, /limit least\(greatest\(coalesce\(p_limit, 100\), 1\), 100\)/);
  assert.match(pageSql, /revoke all on function public\.lobby_accounts_page\(integer, integer\) from public, anon, authenticated/i);
  assert.match(pageSql, /grant execute on function public\.lobby_accounts_page\(integer, integer\) to authenticated;/);
  console.log('WEB-016 PASS：只列在線、換頁、一頁人數、好友在線、心跳與 SQL 權限。');
})().catch(error => { console.error(error); process.exitCode = 1; });
