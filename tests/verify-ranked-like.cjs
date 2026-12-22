// 12-16 積分賽打完點讚：server/rt/server.mjs 的 rankedLike（抽出來配假的房間跑）＋比賽頁、結算畫面、大廳、個人檔案有接上
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = read('server/rt/server.mjs');
const body = src.slice(src.indexOf('function rankedLike('), src.indexOf('// 2026-12-10 使用者：積分賽主動按「回大廳」'));
assert(body.includes('function rankedLike') && src.includes("if (m.t === 'like') { rankedLike(name, set, ws, m.d); return; }"), '伺服器收 like、不轉送');
(async () => {
  const cast = [], gave = [], lobbySent = [], refreshed = [];
  const rankedRooms = new Map(), hosts = new Map(), HOST_ID = 'srv';
  const U = (c) => `${c.repeat(8)}-${c.repeat(4)}-${c.repeat(4)}-${c.repeat(4)}-${c.repeat(12)}`;   // 假帳號（伺服器只收 UUID）
  const [Pa, Pb, Px, Pc, Pd] = ['a', 'b', 'c', 'd', 'e'].map(U);
  const lobbyWs = { meta: { player: Pb } };
  const L = { sockets: () => [lobbyWs], send: (ws, m) => lobbySent.push([ws.meta.player, m]) };
  const parties = { refresh: (p) => refreshed.push(p) };
  // 假資料庫：同一天同一對只算一次（12-22 like_give_day）；fail＝資料庫壞掉
  const day = new Set(); let fail = false;
  const giveLikeDay = async (m, g, r) => { if (fail) return null; gave.push([m, g, r]); if (day.has(g + '>' + r)) return { ok: false, likes: 7 }; day.add(g + '>' + r); return { ok: true, likes: 7 }; };
  const cached = [], likeCacheSet = (p, n) => cached.push([p, n]);   // 12-16 讚數記 30 分鐘：有人點讚時伺服器直接更新那份
  const f = new Function('rankedRooms', 'hosts', 'cast', 'HOST_ID', 'giveLikeDay', 'L', 'parties', 'likeCacheSet', body + '; return rankedLike;')(rankedRooms, hosts, (set, ws, m) => cast.push(m.d), HOST_ID, giveLikeDay, L, parties, likeCacheSet);
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const sock = (id, player, w) => { const ws = { readyState: 1, meta: { id, player, w }, got: [], send: (s) => ws.got.push(JSON.parse(s).d) }; return ws; };
  const rk = { byId: new Map([['a', Pa], ['b', Pb], ['x', Px]]), started: 123 };
  rankedRooms.set('R', rk);
  const wa = sock('a', Pa), wx = sock('x', Px);
  f('R', new Set(), wa, { to: 'b' }); await tick();
  assert.equal(cast.length, 0, '還沒打完不能點');
  rk.result = { sc: [15, 9] };
  f('R', new Set(), wa, { to: 'b' }); await tick();
  assert.deepEqual(cast, [{ from: 'a', to: 'b' }], '資料庫說有算才告訴房間裡大家誰讚了誰');
  assert.deepEqual(gave, [['R:123', Pa, Pb]], '用帳號寫進資料庫（場次＝房號＋開賽時間）');
  assert.deepEqual(lobbySent, [[Pb, { k: 'likes', likes: 7 }]], '被讚的人如果在大廳：名條讚數更新');
  assert.deepEqual(cached, [[Pb, 7]], '讚數快取跟著更新（不用等 30 分鐘）');
  assert.deepEqual(refreshed, [Pb], '他的隊友看到的名條也更新');
  f('R', new Set(), wa, { to: 'b' }); await tick(); assert.equal(cast.length, 1, '同一場同一個人只能一次'); assert.equal(gave.length, 1, '同一場重按不再問資料庫');
  f('R', new Set(), wa, { to: 'a' }); f('R', new Set(), wa, { to: 'ai01' }); f('R', new Set(), sock('z', Pd), { to: 'b' }); await tick();
  assert.equal(cast.length, 1, '不能讚自己、電腦、不是這場的人不能讚');
  f('R', new Set(), wx, { to: 'a' }); await tick(); assert.equal(cast.length, 2, '對手也可以讚');
  f('NOPE', new Set(), wa, { to: 'x' }); await tick(); assert.equal(cast.length, 2, '沒有這場比賽不算');

  // 12-22 每個模式都能讚：自訂房間（沒有配對名單）打完照伺服器記的連線帳號、要在這場隊伍名單裡；同一個人一天一次
  const ra = sock('ra', Pa), rb = sock('rb', Pb), rc = sock('rc', Pc), rw = sock('rw', Pd, true), rg = sock('rg', 'guest-1');
  const roomSet = new Set([ra, rb, rc, rw, rg]), host = { result: null };
  hosts.set('ROOM', host); day.clear();   // 換到隔天（上面積分賽 Pa 已經讚過 Pb）
  f('ROOM', roomSet, ra, { to: 'rb' }); await tick(); assert.equal(cast.length, 2, '自訂房間還沒打完不能點');
  host.result = { id: 'M1', team: [['ra', 'rg'], ['rb', 'ai10']] };
  f('ROOM', roomSet, ra, { to: 'rb' }); await tick();
  assert.deepEqual(cast[2], { from: 'ra', to: 'rb' }, '自訂房間打完可以讚');
  assert.deepEqual(gave.at(-1), ['room:ROOM:M1', Pa, Pb], '自訂房間用伺服器記的帳號寫資料庫');
  f('ROOM', roomSet, ra, { to: 'rc' }); f('ROOM', roomSet, ra, { to: 'ai10' }); f('ROOM', roomSet, rw, { to: 'rb' }); await tick();
  assert.equal(cast.length, 3, '沒上場的人、電腦、觀眾都不算');
  f('ROOM', roomSet, rb, { to: 'rg' }); await tick();
  assert.equal(cast.length, 3, '對方沒登入不廣播'); assert.deepEqual(rb.got.at(-1), { from: 'rb', to: 'rg', no: 'login' }, '只回給按的人：沒登入');
  host.result = { id: 'M2', team: [['ra'], ['rb']] }; host.likes = undefined;   // 下一場（伺服器每場新開一份 host）
  f('ROOM', roomSet, ra, { to: 'rb' }); await tick();
  assert.equal(cast.length, 3, '同一天第二次讚同一個人不廣播'); assert.deepEqual(ra.got.at(-1), { from: 'ra', to: 'rb', no: 'today' }, '只回給按的人：今天讚過');
  fail = true; f('ROOM', roomSet, rb, { to: 'ra' }); await tick();
  assert.equal(cast.length, 3); assert.equal(rb.got.length, 1, '資料庫失敗不回（網頁 6 秒後說請再試一次）');
  fail = false; f('ROOM', roomSet, rb, { to: 'ra' }); await tick(); assert.deepEqual(cast.at(-1), { from: 'rb', to: 'ra' }, '失敗後可以再按');
  // 12-22 ranked-db.mjs giveLikeDay：資料庫有 like_give_day 照它；還沒建（404）退回舊的 like_give，台北先換也不會壞
  {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'; const calls = []; let missing = false;
    global.fetch = async (url, o) => { const fn = url.split('/rpc/')[1]; calls.push(fn);
      if (fn === 'like_give_day') return missing ? { ok: false, status: 404, text: async () => '{"code":"PGRST202","message":"Could not find the function"}' } : { ok: true, text: async () => JSON.stringify([{ ok: false, likes: 3 }]) };
      return { ok: true, text: async () => '5' }; };
    const db = await import(require('node:url').pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'ranked-db.mjs')).href);
    assert.deepEqual(await db.giveLikeDay('m', Pa, Pb), { ok: false, likes: 3 }, 'like_give_day 說今天讚過');
    missing = true; assert.deepEqual(await db.giveLikeDay('m', Pa, Pb), { ok: true, likes: 5 }, '函式還沒建：退回舊的 like_give');
    assert.deepEqual(calls, ['like_give_day', 'like_give_day', 'like_give']);
    assert.equal(await db.giveLikeDay('m', Pa, Pa), null, '自己讚自己不送');
  }
  // 網頁端有接上
  const net = read('src/gym/game/07-net.js'), mr = read('js/match-result.js');
  assert(net.includes("NET.tx.publish('like', { to: id })") && net.includes("mr.setLiked?.(d)"), '比賽頁送讚、收到 like-ok 轉給結算畫面');
  assert(mr.includes('export function setLiked') && /const LIKE_ALL = (true|false);/.test(mr) && /ranked=1/.test(mr.slice(mr.indexOf('const canLike'), mr.indexOf('const canLike') + 200)), '結算畫面：積分賽有讚；LIKE_ALL 打開後每個模式都有（12-22）');
  assert(mr.includes("x.no === 'today'") && mr.includes('if (x.no) return;'), '結算畫面：今天讚過同一個人會說明，不會跳「幫你點讚」（12-22）');
  assert(read('js/lobby.js').includes("m.k==='likes'") && read('js/lobby-ranked.js').includes('setLikes('), '大廳名條收讚數');
  assert(read('js/public-profile.js').includes("rpc('public_likes'"), '個人檔案查讚數');
  console.log('PASS 點讚：打完才能點、每個模式都收、同一個人一天一次、不能讚自己和電腦、先問資料庫再回、寫好更新大廳名條');
})().catch((e) => { console.error(e); process.exit(1); });
