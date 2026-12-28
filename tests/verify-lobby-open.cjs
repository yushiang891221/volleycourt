'use strict';
// 12-28 進大廳的讀取合成一次（supabase/094_lobby_open.sql、js/auth.js lobbyReader）。不開瀏覽器
//   1. 真的資料庫（PGlite）：合起來讀回來的跟一個一個讀一模一樣；沒登入不能叫；一個壞了不影響別的
//   2. 帳號服務：登入那一步四樣一包、進大廳那一刻一包；沒貼 094、少一樣、斷線都照舊能用
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const { makeDb } = require('./supabase-db.cjs');
const root = path.join(__dirname, '..'), sl = (ms) => new Promise((r) => setTimeout(r, ms));

async function database() {
  const db = await makeDb(); if (!db) { console.log('SKIP 沒有 PGlite（cd server && npm install）：資料庫那段沒跑'); return; }
  const a = await db.player('小明', { exp: 90000, coins: 20000 }), b = await db.player('小華');
  await db.as(a, "select public.create_team('測試隊')"); await db.as(a, "select public.send_team_chat('大家好')"); await db.as(b, "select public.friend_request('小明')");
  const open = async (u, p) => (await db.as(u, 'select public.lobby_open($1::jsonb) as r', [JSON.stringify(p)]))[0].r;
  const alone = async (u, s) => (await db.as(u, `select to_jsonb(x) as r from (select ${s} as v) x`))[0].r.v;
  const WANT = { my_looks: 'public.my_looks()', my_team: 'public.my_team()', my_team_wear: 'public.my_team_wear()', my_missions: 'public.my_missions(false)', cup_list: 'public.cup_list()', team_chat_since: 'public.team_chat_since(0)' };
  const ask = { profile: {}, my_progress: {}, ...Object.fromEntries(Object.keys(WANT).map((k) => [k, k === 'my_missions' ? { p_dry: false } : k === 'team_chat_since' ? { p_after: 0 } : {}])) };
  for (const [u, who] of [[a, '有球隊的'], [b, '沒球隊的']]) {
    if (u === b) { delete ask.team_chat_since; delete WANT.team_chat_since; }   // 沒球隊的人網頁不會讀球隊聊天
    await open(u, ask);   // 第一次會建立當天的資料，第二次才拿來比
    const r = await open(u, ask); assert.deepEqual(Object.keys(r).sort(), Object.keys(ask).sort(), who + '：要的都要回');
    const skip = (k, v) => (k === 'now' || k === 'at' ? undefined : v), same = (x) => JSON.parse(JSON.stringify(x, skip) ?? 'null');
    for (const k in WANT) assert.deepEqual(same(r[k]), same(await alone(u, WANT[k])), `${who}：${k} 要跟單獨讀一樣`);
    assert.deepEqual(same(r.my_progress), same((await db.as(u, 'select to_jsonb(x) as r from public.my_progress() x'))[0].r), who + '：進度要一樣');
    assert.equal(r.profile.id, u, '名字外觀是自己的'); assert.deepEqual(Object.keys(r.profile).sort(), ['appearance', 'id', 'nickname']);
  }
  const h = await open(a, { heartbeat: { p_dev: 'phone' } }); assert.equal(h.heartbeat.b.incoming, 1, '心跳也能一起：好友邀請 1');
  assert.deepEqual(await open(a, { delete_my_account: {}, shop_buy: {} }), {}, '名單外的不會被叫到');
  const bad = await open(a, { my_team: {}, my_missions: { p_dry: '不是真假' } }); assert.ok('my_team' in bad && !('my_missions' in bad), '一個壞了：那個不放進來，別的照常');
  await assert.rejects(db.as(null, "select public.lobby_open('{}')"), /not signed in|permission denied/); await assert.rejects(open(a, []), /bad request/);
  console.log('PASS 資料庫：合起來跟一個一個讀一樣、名單外不能叫、一個壞了不影響別的、沒登入不能叫');
}

async function service() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lobby-open-'));
  try {
    for (const f of ['auth', 'auth-config', 'profanity']) fs.copyFileSync(path.join(root, `js/${f}.js`), path.join(dir, f + '.js'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    const M = await import('file:///' + path.join(dir, 'auth.js').replace(/\\/g, '/'));
    const DATA = { profile: { id: 'u1', nickname: '小明', appearance: null }, my_looks: { m: null, f: null }, my_team: { id: 7, name: '測試隊' }, my_team_wear: 2, my_progress: { exp: 5 }, my_missions: { days: [] }, cup_list: [], heartbeat: { t: 1, s: 'x', b: null }, team_chat_since: [] };
    const make = (mode) => {
      const store = new Map(), on = {}, calls = [];
      globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), get length() { return store.size; }, key: (i) => [...store.keys()][i] };
      globalThis.addEventListener = (k, f) => (on[k] ||= []).push(f);
      const row = { select: () => row, eq: () => row, single: async () => { calls.push('profiles'); return mode === 'down' ? { data: null, error: { message: 'Failed to fetch', code: '' } } : { data: DATA.profile, error: null }; } };
      const client = { auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } }, error: null }) }, from: () => row,
        rpc: async (n, a) => { calls.push(n === 'lobby_open' ? 'lobby_open:' + Object.keys(a.p).sort().join() : n);
          if (mode === 'hang') return { data: null, error: { message: 'TimeoutError: The operation was aborted due to timeout', code: '23' } };
          if (mode === 'down') return { data: null, error: { message: 'Failed to fetch', code: '' } };
          if (n !== 'lobby_open') return { data: DATA[n] ?? null, error: null };
          if (mode === 'missing') return { data: null, error: { code: 'PGRST202', message: 'x' } };
          if (mode === 'slow') return { data: null, error: { code: '57014', message: 'timeout' } };
          const d = Object.fromEntries(Object.keys(a.p).map((k) => [k, DATA[k]])); if (mode === 'part') { delete d.my_progress; delete d.my_looks; if (d.profile) d.profile = { ...d.profile, id: '別人' }; } return { data: d, error: null }; } };
      return { s: M.createAccountService(client), calls, enter: () => (on['vb-lobby-enter'] || []).forEach((f) => f()) };
    };
    const login = async (k) => { k.s.openGate(); return [await k.s.read(), await k.s.myLooks(), await k.s.team('mine'), await k.s.team('myWear')]; };
    const enter = (k) => { k.enter(); return Promise.all([k.s.progress(), k.s.week('week', false), k.s.rpc('heartbeat', { p_dev: 'pc' }), k.s.team('chat', 0)]); };
    const WL = [DATA.profile, DATA.my_looks, DATA.my_team, 2], WE = [DATA.my_progress, DATA.my_missions, DATA.heartbeat, []];

    let k = make('ok'); assert.deepEqual(await login(k), WL); assert.deepEqual(k.calls, ['lobby_open:my_looks,my_team,my_team_wear,profile'], '登入那一步只打一次');
    k.calls.length = 0; assert.deepEqual(await enter(k), WE); assert.deepEqual(k.calls, ['lobby_open:heartbeat,my_missions,my_progress,team_chat_since'], '進大廳那一刻只打一次');
    k.calls.length = 0; k.enter(); await k.s.progress(); assert.deepEqual(k.calls, ['my_progress'], '只有一個就不用包');
    k = make('ok'); k.s.progress(); await k.s.week('week', false); assert.deepEqual(k.calls, ['my_progress', 'my_missions'], '不是剛進大廳：馬上送，不等');
    k = make('ok'); await login(k); k.calls.length = 0; await k.s.read(); await k.s.myLooks(); assert.deepEqual(k.calls, ['profiles', 'my_looks'], '登入那一包各用一次，之後一定重讀');
    k = make('ok'); k.s.openGate(); await k.s.read(); await k.s.team('leave'); k.calls.length = 0; await k.s.team('mine'); assert.deepEqual(k.calls, ['my_team'], '球隊剛變過：不用舊的');
    k = make('ok'); k.enter(); const two = await Promise.all([k.s.progress(), k.s.progress(), k.s.week('week', true)]); assert.deepEqual(two[0], two[1]); assert.equal(k.calls.filter((x) => x === 'my_progress').length, 1, '同一個叫兩次：第二次自己讀');

    k = make('missing'); assert.deepEqual(await login(k), WL); assert.deepEqual(await enter(k), WE); assert.equal(k.calls.filter((x) => x.startsWith('lobby_open')).length, 1, '沒貼 094：試一次就不再試');
    for (const m of ['part', 'slow']) { k = make(m); assert.deepEqual(await login(k), WL, m); assert.deepEqual(await enter(k), WE, m); }
    k = make('down'); k.s.openGate(); await assert.rejects(k.s.read()); assert.equal(k.calls.length, 1, '斷線：不要再等一輪');
    k = make('hang'); k.s.openGate(); await assert.rejects(k.s.read()); assert.deepEqual(k.calls, ['lobby_open:my_looks,my_team,my_team_wear,profile'], '15 秒沒回應：直接讓玩家重試，不要再等 15 秒');
    console.log('PASS 帳號服務：登入一包、進大廳一包、平常不等；沒貼、少一樣、逾時、斷線都照舊');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
(async () => { await database(); await service(); process.exit(0); })().catch((e) => { console.error('FAIL', e); process.exit(1); });
