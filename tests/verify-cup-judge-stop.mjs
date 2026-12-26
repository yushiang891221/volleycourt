// 12-26 主辦在比賽進行中判定勝負：真的開 server/rt/server.mjs 打一場盃賽，判下去 → 場上的人馬上收到原因、比賽馬上停、不記成打完的戰績；
//   判的那一刻剛好斷線的人連回來也收到原因（以前會留在那場跟電腦打）
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 17900 + process.pid % 500, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cupjudge-')), wait = ms => new Promise(r => setTimeout(r, ms));
let WS; try { WS = createRequire(path.join(root, 'server/x.js'))('ws'); } catch { console.log('（沒有 server 的套件，略過）'); process.exit(process.env.CI ? 1 : 0); }
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = f(); if (v) return v; await wait(30); } throw new Error('等不到：' + what); };
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), tok = n => 'a.' + Buffer.from(JSON.stringify({ sub: uid(n), exp: Math.floor(Date.now() / 1000) + 3000 })).toString('base64url') + '.b';
// 四隊、每隊一個人（其他電腦補），主辦是 9 號，一分鐘前就該開賽
const cup = { id: 7, name: '測試盃', status: 'open', host: uid(9), starts_at: new Date(Date.now() - 60e3).toISOString(), checkin_min: 30, min_humans: 1, max_teams: 4, best_of: 1, score_to: 15, rest_min: 1 };
const ents = [1, 2, 3, 4].map(n => ({ u: uid(n), name: '球員' + n, team: n - 1, checked: true, at: new Date(Date.now() - 9e6 + n).toISOString() }));
fs.writeFileSync(path.join(tmp, 'pre.mjs'), `const J = d => ({ ok: true, status: 200, json: async () => d, text: async () => JSON.stringify(d) }); let C = ${JSON.stringify([cup])};
globalThis.fetch = async (u, o) => { u = String(u); if (u.includes('/auth/v1/user')) { const p = JSON.parse(Buffer.from(o.headers.Authorization.split('.')[1], 'base64url')); return J({ id: p.sub, identities: [{ provider: 'google' }] }); }
  if (u.includes('ranked_bots?')) return J(Array.from({ length: 30 }, (_, i) => ({ id: 'bot' + i, name: '電腦' + i, skill: 2 })));
  const fn = u.split('/rpc/')[1], a = o?.body ? JSON.parse(o.body) : {}; if (fn) console.log('[假資料庫]', fn);
  if (fn === 'cup_server_list') return J(C); if (fn === 'cup_server_entries') return J(${JSON.stringify(ents)}); if (fn === 'cup_can_run') return J(a.p_user === '${uid(9)}');
  if (fn === 'cup_set_bracket') { C = C.map(c => ({ ...c, status: a.p_status, bracket: a.p_bracket })); console.log('[賽程表]' + JSON.stringify(a.p_bracket)); return J(true); } return J([]); };`);
let log = ''; const env = { ...process.env, PORT, LOBBY_FILE: path.join(tmp, 'l.json'), GUEST_FILE: path.join(tmp, 'g.json'), MAINT_FILE: path.join(tmp, 'none.json'), SUPABASE_URL: 'http://fake.test', SUPABASE_SERVICE_ROLE_KEY: 'fake', SUPABASE_ANON_KEY: 'fake' }; for (const k of ['CUPROOM_FILE', 'CF_TURN_KEY_ID', 'CF_TURN_TOKEN', 'ALLOW_DEV_TOKEN']) delete env[k];
const srv = spawn(process.execPath, ['--import', pathToFileURL(path.join(tmp, 'pre.mjs')).href, 'server/rt/server.mjs'], { cwd: root, env }); for (const s of [srv.stdout, srv.stderr]) s.on('data', b => { log += b; });
const all = [], open = (url, n) => new Promise((ok, no) => { const ws = new WS(`ws://127.0.0.1:${PORT}/${url}`, ['volleycourt', tok(n)], { origin: 'http://localhost' }), c = { ws, got: [], code: 0, send: m => ws.send(JSON.stringify(m)) }; all.push(ws); ws.on('error', no); ws.on('open', () => ok(c)); ws.on('close', x => { c.code = x; }); ws.on('message', b => { b = String(b); if (b[0] === '{') c.got.push(JSON.parse(b)); }); });
const lobby = async n => { const c = await open(`lobby?id=lobby-user-${n}&token=token-000000000000000000-${n}&pd=1`, n); await until(() => c.got.some(m => m.k === 'state'), '大廳', 5000); c.send({ k: 'hello', name: '球員' + n, status: '大廳中' }); await wait(100); return c; };
const told = c => c.got.filter(m => m.t === 'rk-cancel').map(m => m.d.why), frames = c => c.got.filter(m => m.t === 'match-frame' || m.t === 'st' || m.k === 'mb').length;
try {
  await until(() => log.includes('listening'), '伺服器開好');
  const host = await lobby(9), P = await Promise.all([1, 2, 3, 4].map(lobby));
  host.send({ k: 'cup-run', id: 7, op: 'sync' }); await wait(600); host.send({ k: 'cup-run', id: 7, op: 'sync' });
  const inv = await Promise.all(P.map((c, k) => until(() => c.got.find(m => m.k === 'mm-found'), '帶進場 ' + k)));
  const room = inv[0].room, pair = inv.map((m, k) => (m.room === room ? k : -1)).filter(k => k >= 0); assert.equal(pair.length, 2, '第一場兩個人');
  const enter = k => open(`room/${room}?id=${inv[k].me}`, k + 1), [a, b] = [await enter(pair[0]), await enter(pair[1])], plan = inv[pair[0]].plan, n = plan.count;
  for (const c of [a, b]) c.send({ k: 'p', a: 'enter', d: { n: '球員' } });
  a.send({ k: 'm', t: 'srv-start', d: { c: { id: 'c1', x: 0, z: 0, rot: 0 }, sg: -1, six: true, count: n, seats: [plan.picks.slice(0, n), plan.picks.slice(n)], names: {}, frameAck: 1, rules: { count: n } } });
  await until(() => log.includes('match start'), '開打'); await until(() => frames(a) > 3, '收到比賽資料');
  const acks = setInterval(() => { for (const c of [a, b]) if (c.ws.readyState === 1) c.send({ k: 'm', t: 'match-frame-ack', d: {} }); }, 300);
  b.ws.terminate(); await wait(300);   // 判的時候 b 剛好斷線
  const br = JSON.parse(log.split('[賽程表]').at(-1).split('\n')[0]), i = br.rounds[0].findIndex(m => m.room === room), w = br.rounds[0][i].a; assert.ok(i >= 0, '賽程表找得到這場');
  host.send({ k: 'cup-run', id: 7, op: 'win', r: 0, i, w });
  const ans = await until(() => host.got.find(m => m.e === 'run' && m.op === 'win'), '主辦的回覆'); assert.equal(ans.ok, 1, JSON.stringify(ans));
  assert.match((await until(() => told(a)[0], '場上的人收到原因', 1500)), /^主辦判定.+獲勝$/); await wait(400);
  const f = frames(a); await wait(1200); assert.equal(frames(a), f, '判完比賽馬上停，不再送比賽資料'); console.log('通過 場上的人馬上收到原因、比賽馬上停');
  const b2 = await enter(pair[1]); assert.match((await until(() => told(b2)[0], '斷線的人連回來也收到原因', 1500)), /^主辦判定.+獲勝$/);
  b2.send({ k: 'm', t: 'srv-start', d: { c: { id: 'c1', x: 0, z: 0, rot: 0 }, six: true, count: n, seats: [plan.picks.slice(0, n), plan.picks.slice(n)], frameAck: 1, rules: { count: n } } }); await wait(500);
  assert.equal(log.match(/match start/g).length, 1, '判完的那場不能再開'); console.log('通過 判的時候斷線的人連回來也知道，不會繼續打');
  // 沒連回比賽、直接回大廳的人（關掉網頁、斷太久）：大廳跟他說那場怎麼結束的；別場的人不會收到
  const over = c => c.got.filter(m => m.k === 'cup' && m.e === 'over'), right = m => { assert.deepEqual(m.cup, { id: 7, name: '測試盃' }); assert.equal(m.room, room); assert.match(m.why, /^主辦判定.+獲勝$/); };
  assert.equal(over(P[pair[1]]).length, 1, '判的時候人已經在大廳：馬上說'); right(over(P[pair[1]])[0]); assert.equal(over(P[pair[0]]).length, 0, '人在比賽裡的，比賽頁已經說了');
  const again = await lobby(pair[1] + 1); right(await until(() => over(again)[0], '晚一點才開大廳也收到', 2000));
  const other = [0, 1, 2, 3].find(k => !pair.includes(k)), o2 = await lobby(other + 1); await wait(300); assert.equal(over(P[other]).length + over(o2).length + over(host).length, 0, '別場的人、主辦不會收到'); console.log('通過 回到大廳的人也知道那場怎麼結束的');
  assert.ok(!/\[假資料庫\] (record_match_for|match_board_save)/.test(log), '沒有記成打完的戰績');
  clearInterval(acks); a.ws.close(1000); b2.ws.close(1000); await wait(400); assert.ok(!/TypeError|ReferenceError/.test(log), log.slice(-800)); assert.ok(!log.includes('打到一半人都走光'), '不會又回頭等主辦決定');
  console.log('PASS cup-judge-stop');
} catch (e) { console.error(e && e.stack || e, '\n', log.slice(-2500)); process.exitCode = 1; } finally { all.forEach(w => w.terminate()); srv.kill(); await wait(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 忽略 */ } process.exit(); }
