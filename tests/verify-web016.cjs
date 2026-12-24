require('./engine-for-tests.cjs').installAi(require('node:vm'));   /* B3：AI 引擎 */
// WEB-016 大廳玩家名單：在線＋離線帳號合併排序、離線多久文字、讀不到名單退回只列在線、上線心跳、SQL 權限
// 12-17 修檢查：名單 12-07 改成分批載入（提交 06d1664，lobby_accounts_page／034 SQL；在線的排前面、自己第一，再列離線、照最後上線排），
//   排序從 mergePlayers 搬到 renderPlayers；名單 10 分鐘更新一次（1e9ff4a）；點自己也能看個人檔案（ef04fc0）；
//   心跳改呼叫 touch_seen_dev、045 沒執行才用舊的 touch_seen（631c297），分頁在背景／合併心跳時不回報（5f938db）。
//   以前抽 mergePlayers／async refreshAccounts 的寫法對不上了 → 改成用假畫面真的跑 renderPlayers／refreshAccounts，檢查一樣的事
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const lobby = read('js/lobby.js'), sql = read('supabase/013_last_seen.sql'), pageSql = read('supabase/034_lobby_accounts_pagination.sql');
const grab = (a, b) => { const i = lobby.indexOf(a), j = lobby.indexOf(b, i); assert(i >= 0 && j > i, `js/lobby.js 找不到 ${a}`); return lobby.slice(i, j); };

const now = Date.now(), ago = minutes => new Date(now - minutes * 60000).toISOString();
// 假畫面：只要 renderPlayers 用到的部分
const mkEl = () => { const parts = {}; return { textContent: '', title: '', hidden: false, disabled: false, dataset: {}, children: [], innerHTML: '', className: '',
  classList: { toggle() {} }, replaceChildren() { this.children = []; }, append(x) { this.children.push(x); }, querySelector(q) { return parts[q] ||= mkEl(); }, querySelectorAll: () => [] }; };
function lobbyBox({ online, db }) {
  const els = {}, timers = [], rpc = [], heartbeat = [];
  const c = {
    Date, Map, Set, Math, Number, JSON, Promise, Array, Object, Error,
    document: { getElementById: id => els[id] ||= mkEl(), createElement: () => mkEl(), hidden: false, addEventListener() {}, querySelectorAll: () => [] },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    VBSettings: { values: { nickname: 'Z' } }, VBLobby: { id: 'me' },
    setInterval: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, fitPlayerPage() {},
    getAccountService: async () => ({ rpc: async (name, args) => { rpc.push({ name, args }); if (db.fail) throw Error('missing 034'); return db.rows; } }),
    lastSeenModule: { startLastSeen: () => heartbeat.push(1) },
  };
  vm.createContext(c);
  vm.runInContext('const $ = id => document.getElementById(id); const icon = () => "";\n' + grab('let nickname=', 'let sound=') + grab('function page(', 'function offlineStatus(')
    + (grab('function offlineStatus(', 'let playersPerPage=').replace("const {getAccountService}=await import('./auth.js');", '').replace("import('./last-seen.js')", 'Promise.resolve(lastSeenModule)'))
    + 'let playersPerPage=8;\n' + grab('function renderPlayers(', 'if(typeof ResizeObserver') + '\nthis.setPlayers = (p, pg, per) => { players = p; playerPage = pg; if (per) playersPerPage = per; };', c);
  c.setPlayers(online, 0);
  const names = () => els.players.children.map(r => r.querySelector('strong').textContent);
  return { c, els, timers, rpc, heartbeat, names, row: name => els.players.children.find(r => r.querySelector('strong').dataset.player === name) };
}

// ---- 離線多久的文字
const plain = lobbyBox({ online: [], db: { rows: [] } }).c;
for (const [minutes, expected] of [[0,'剛剛'],[4,'剛剛'],[5,'5 分鐘前'],[12,'12 分鐘前'],[59,'59 分鐘前'],[60,'1 小時前'],[180,'3 小時前'],[1439,'23 小時前'],[1440,'1 天前'],[2880,'2 天前']]) {
  assert.equal(plain.offlineStatus(ago(minutes), now), `離線・${expected}`);
}
assert.equal(plain.offlineStatus(null, now), '離線');
assert.equal(plain.offlineStatus('invalid', now), '離線');
console.log('PASS 離線多久的文字');

(async () => {
  // ---- 合併排序：自己第一、在線的照名字、再列離線（照資料庫的最後上線順序）；在線的人不會在離線名單再出現一次
  const online = [{ id: 'b', name: 'B', status: '比賽中' }, { id: 'me', name: 'Z', status: '大廳中' }, { id: 'a', name: 'A', status: '練習中' }];
  const rows = [{ nickname: 'Z', last_seen_at: ago(0) }, { nickname: 'B', last_seen_at: ago(1) }, { nickname: 'New', last_seen_at: ago(12) }, { nickname: 'Old', last_seen_at: ago(3000) }, { nickname: 'Never', last_seen_at: null }]
    .map(r => ({ ...r, total_count: 5 }));
  const L = lobbyBox({ online, db: { rows } });
  L.c.startAccountList(); await new Promise(r => setImmediate(r));
  assert.deepEqual(L.rpc.map(x => x.name), ['lobby_accounts_page']);
  assert.equal(L.rpc[0].args.p_offset, 0); assert(L.rpc[0].args.p_limit >= 8 && L.rpc[0].args.p_limit <= 100, '一批人數在資料庫上限內');
  assert.equal(L.names().join(','), 'Z（你）,A,B,New,Old,Never');
  assert.equal(L.row('B').querySelector('.state').textContent, '比賽中');
  assert(!L.row('A').className.includes('offline') && L.row('New').className.includes('offline'));
  assert.equal(L.row('New').querySelector('.state').textContent, '離線・12 分鐘前');
  assert.equal(L.row('Never').querySelector('.state').textContent, '離線');
  assert(L.row('Z').className.includes('self') && L.row('A').querySelector('strong').dataset.player === 'A', '名字都帶 data-player（自己也能點）');
  assert.equal(L.els['player-count'].textContent, '在線 3 人・共 5 人');
  // 換頁：一頁 2 人 → 第 2 頁是 B、New
  L.c.setPlayers(online, 1, 2); L.c.renderPlayers(); assert.equal(L.names().join(','), 'B,New');
  L.c.setPlayers(online, 2, 2); L.c.renderPlayers(); assert.equal(L.names().join(','), 'Old,Never');
  // 啟動時：上線心跳一起開、名單 10 分鐘更新一次、離線文字每分鐘重畫
  assert.equal(L.heartbeat.length, 1);
  assert.deepEqual(L.timers.map(t => t.ms).sort((a, b) => a - b), [60 * 1000, 10 * 60 * 1000]);
  console.log('PASS 合併排序、在線不重複、離線文字、換頁、啟動心跳與定時更新');

  // ---- 讀不到名單（034 沒執行、網路斷）：不會壞，只列在線的人
  const F = lobbyBox({ online, db: { rows: [], fail: true } });
  F.c.startAccountList(); await new Promise(r => setImmediate(r));
  assert.equal(F.names().join(','), 'Z（你）,A,B');
  assert.equal(F.els['player-count'].textContent, '在線 3 人');
  assert.equal(F.els['player-note'].textContent, '名單載入失敗，請點重新整理重試');
  // 已經讀到過、這次重新整理失敗：留著上次的名單
  L.c.setPlayers(online, 0, 8); L.c.getAccountService = async () => ({ rpc: async () => { throw Error('net'); } });
  await L.c.refreshAccounts(); assert.equal(vm.runInContext('accountUnavailable', L.c), true); assert.equal(L.names().join(','), 'Z（你）,A,B,New,Old,Never');
  console.log('PASS 讀不到名單退回只列在線、讀過的留著');

  // ---- 上線心跳（js/last-seen.js）
  const calls = []; let signedIn = true;
  const hb = { timers: [], sessionStorage: { getItem: () => null }, matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 }, document: { hidden: false },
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

  // ---- 其他接線
  assert.match(lobby, /openFriendsPanel\(\(\) => players\.map\(p => p\.name\)\)/);
  assert.match(read('css/lobby.css'), /\.player\.offline \.state/);
  assert.match(lobby, /function connectLobby\(\)\{if\(client\|\|guest\(\)\)return;startAccountList\(\)/);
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
  console.log('WEB-016 PASS：合併排序、離線文字、失敗退回、好友在線、心跳與 SQL 權限。');
})().catch(error => { console.error(error); process.exitCode = 1; });
