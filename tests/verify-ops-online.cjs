// 監控頁：線上人數＝線上玩家名單長度；伺服器會清掉沒回應的連線、不會誤切正常的人
const assert = require('assert'), path = require('path'), crypto = require('crypto');
const { pathToFileURL } = require('url'), root = path.join(__dirname, '..');
(async () => {
  // 1. 殘留連線
  const { WebSocketServer, WebSocket } = await import(pathToFileURL(path.join(root, 'server/node_modules/ws/wrapper.mjs')).href);
  const { keepAlive } = await import('../server/shared/heartbeat.mjs');
  const wss = new WebSocketServer({ port: 0 }); await new Promise((r) => wss.on('listening', r));
  let closed = 0; wss.on('connection', (ws) => ws.on('close', () => closed++));
  const stop = keepAlive(wss, { every: 40, dead: 200, log: () => {} }), url = 'ws://127.0.0.1:' + wss.address().port;
  const good = new WebSocket(url), ghost = new WebSocket(url, { autoPong: false });
  for (const w of [good, ghost]) w.on('error', () => {});
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(good.readyState, 1, '正常的人（只回 pong、沒送訊息）不能被切'); assert.notEqual(ghost.readyState, 1, '沒回應的要切掉');
  assert.equal(closed, 1); assert.equal(wss.clients.size, 1);
  stop(); good.terminate(); wss.close();
  // 2. 人數＝名單
  const ID = (n) => `00000000-0000-4000-8000-00000000000${n}`, A = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const t = e({ alg: 'RS256', kid: 'k' }) + '.' + e({ iss: 'https://volleycourt-static-pages.cloudflareaccess.com', exp: Date.now() / 1000 + 600 });
  const jwt = t + '.' + crypto.sign('RSA-SHA256', Buffer.from(t), A.privateKey).toString('base64url');
  let old = false, sent;
  globalThis.fetch = async (u, o = {}) => {
    const x = new URL(u), j = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-range': '0-0/1' } });
    if (x.pathname.endsWith('/certs')) return j({ keys: [{ ...A.publicKey.export({ format: 'jwk' }), kid: 'k' }] });
    if (x.pathname === '/status') return j({ ok: true, players: 4, rooms: 1 });
    if (x.pathname === '/ops') { sent = o.headers['X-Ops-Jwt']; return old ? j({}, 403) : j({ players: [], rooms: [], matches: 1, chats: [], on: [{ id: ID(1), status: '大廳中' }, { id: ID(2), status: '比賽中' }, { id: ID(3), status: '大廳中' }, { id: 'dev-壞的', status: '' }] }); }
    if (x.pathname.endsWith('/player_progress') && x.searchParams.get('select')?.includes('online_at')) {
      if (x.searchParams.get('user_id')) { assert.ok(!x.search.includes(ID(1))); return j([{ user_id: ID(2), exp: 600, online_seconds: 3600 }]); }
      return j([{ user_id: ID(1), exp: 0, online_seconds: 0 }, { user_id: ID(4), exp: 0, online_seconds: 0 }]);
    }
    if (x.pathname.endsWith('/profiles') && x.searchParams.get('id')) return j([1, 2, 4].map((n) => ({ id: ID(n), nickname: '玩家' + n })));
    return j([]);
  };
  const { onRequestGet } = await import('../functions/api/ops.js');
  const ask = async () => (await onRequestGet({ request: new Request('https://playone.fyi/api/ops', { headers: { 'Cf-Access-Jwt-Assertion': jwt } }), env: { SUPABASE_SERVICE_ROLE_KEY: 'x' } })).text();
  const raw = await ask(), d = JSON.parse(raw);
  assert.equal(sent, jwt); assert.equal(d.online.count, 4); assert.equal(d.online.list.length, 4); assert.equal(d.online.full, true);
  const by = Object.fromEntries(d.online.list.map((p) => [p.name, p.st]));
  assert.deepEqual(by, { 玩家1: '大廳中', 玩家2: '比賽中・切到背景', '（還沒取名）': '大廳中・切到背景', 玩家4: '' });
  assert.ok(!raw.includes('00000000-0000'), '帳號編號不能送到網頁');
  old = true; const o = JSON.parse(await ask()); assert.equal(o.online.count, 2); assert.equal(o.online.full, false); assert.match(o.lobby.error, /還沒更新/);
  console.log('PASS 線上人數與名單一致、殘留連線會清掉');
})().catch((x) => { console.error(x); process.exit(1); });
