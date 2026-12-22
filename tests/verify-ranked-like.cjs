// 12-16 積分賽打完點讚：server/rt/server.mjs 的 rankedLike（抽出來配假的房間跑）＋比賽頁、結算畫面、大廳、個人檔案有接上
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = read('server/rt/server.mjs');
const body = src.slice(src.indexOf('function rankedLike('), src.indexOf('// 2026-12-10 使用者：積分賽主動按「回大廳」'));
assert(body.includes('function rankedLike') && src.includes("if (m.t === 'like') { rankedLike(name, set, me, m.d); return; }"), '伺服器收 like、不轉送');
(async () => {
  const cast = [], gave = [], lobbySent = [], refreshed = [];
  const rankedRooms = new Map(), HOST_ID = 'srv';
  const lobbyWs = { meta: { player: 'Pb' } };
  const L = { sockets: () => [lobbyWs], send: (ws, m) => lobbySent.push([ws.meta.player, m]) };
  const parties = { refresh: (p) => refreshed.push(p) };
  const giveLike = async (m, g, r) => { gave.push([m, g, r]); return 7; };
  const cached = [], likeCacheSet = (p, n) => cached.push([p, n]);   // 12-16 讚數記 30 分鐘：有人點讚時伺服器直接更新那份
  const f = new Function('rankedRooms', 'cast', 'HOST_ID', 'giveLike', 'L', 'parties', 'likeCacheSet', body + '; return rankedLike;')(rankedRooms, (set, ws, m) => cast.push(m.d), HOST_ID, giveLike, L, parties, likeCacheSet);
  const rk = { byId: new Map([['a', 'Pa'], ['b', 'Pb'], ['x', 'Px']]), started: 123 };
  rankedRooms.set('R', rk);
  const me = (id) => ({ id });
  f('R', new Set(), me('a'), { to: 'b' });
  assert.equal(cast.length, 0, '還沒打完不能點');
  rk.result = { sc: [15, 9] };
  f('R', new Set(), me('a'), { to: 'b' }); await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(cast, [{ from: 'a', to: 'b' }], '告訴房間裡大家誰讚了誰');
  assert.deepEqual(gave, [['R:123', 'Pa', 'Pb']], '用帳號寫進資料庫（場次＝房號＋開賽時間）');
  assert.deepEqual(lobbySent, [['Pb', { k: 'likes', likes: 7 }]], '被讚的人如果在大廳：名條讚數更新');
  assert.deepEqual(cached, [['Pb', 7]], '讚數快取跟著更新（不用等 30 分鐘）');
  assert.deepEqual(refreshed, ['Pb'], '他的隊友看到的名條也更新');
  f('R', new Set(), me('a'), { to: 'b' }); assert.equal(cast.length, 1, '同一場同一個人只能一次');
  f('R', new Set(), me('a'), { to: 'a' }); assert.equal(cast.length, 1, '不能讚自己');
  f('R', new Set(), me('a'), { to: 'ai01' }); assert.equal(cast.length, 1, '電腦不能讚');
  f('R', new Set(), me('z'), { to: 'b' }); assert.equal(cast.length, 1, '不是這場的人不能讚');
  f('NOPE', new Set(), me('a'), { to: 'x' }); assert.equal(cast.length, 1, '不是積分賽（自訂房間）不算');
  f('R', new Set(), me('x'), { to: 'a' }); assert.equal(cast.length, 2, '對手也可以讚');
  // 網頁端有接上
  const net = read('src/gym/game/07-net.js'), mr = read('js/match-result.js');
  assert(net.includes("NET.tx.publish('like', { to: id })") && net.includes("mr.setLiked?.(d)"), '比賽頁送讚、收到 like-ok 轉給結算畫面');
  assert(mr.includes('export function setLiked') && /const LIKE_ALL = (true|false);/.test(mr) && /ranked=1/.test(mr.slice(mr.indexOf('const canLike'), mr.indexOf('const canLike') + 200)), '結算畫面：積分賽有讚；LIKE_ALL 打開後每個模式都有（12-22）');
  assert(mr.includes("x.no === 'today'") && mr.includes('if (x.no) return;'), '結算畫面：今天讚過同一個人會說明，不會跳「幫你點讚」（12-22）');
  assert(read('js/lobby.js').includes("m.k==='likes'") && read('js/lobby-ranked.js').includes('setLikes('), '大廳名條收讚數');
  assert(read('js/public-profile.js').includes("rpc('public_likes'"), '個人檔案查讚數');
  console.log('PASS 積分賽點讚：打完才能點、同場同人一次、不能讚自己和電腦、自訂房間不算、寫資料庫後更新大廳名條');
})().catch((e) => { console.error(e); process.exit(1); });
