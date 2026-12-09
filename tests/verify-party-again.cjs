// 2026-12-09 積分賽打完「跟隊友繼續配對」：server/shared/party.mjs 的 formTeam／drop／party-back
const assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
(async () => {
  const { createParties } = await import(pathToFileURL(path.join(root, 'server/shared/party.mjs')).href);
  const got = new Map(), socks = [];
  const mkWs = (player, id, name) => { const ws = { meta: { player, id, name } }; socks.push(ws); return ws; };
  const P = createParties({ send: (ws, m) => { const k = ws.meta.player; got.set(k, [...(got.get(k) || []), m]); }, sockets: () => socks });
  P.stop();
  const A = mkWs('pa', 'ida', '小明'), B = mkWs('pb', 'idb', '小華'); mkWs('pc', 'idc', '小美');
  // 1. 隨機配到的兩個隊友 → 新隊伍，第一個是隊長
  const p1 = P.formTeam([{ player: 'pa', id: 'ra', name: 'x' }, { player: 'pb', id: 'rb', name: 'y' }], '2v2');
  assert(p1 && p1.leader === 'pa' && p1.mode === '2v2', '組成新隊伍');
  assert.deepEqual(P.partyOf('pb').players.sort(), ['pa', 'pb'], '兩人同一隊');
  assert.equal(p1.members[0].id, 'ida', '用大廳連線的 id（大廳看得到）');
  const view = got.get('pb').at(-1); assert(view.k === 'party' && view.members.length === 2 && view.members.every(m => m.online), '通知隊友隊伍畫面');
  // 2. party-back 轉給其他隊友
  got.clear(); P.handle(B, { k: 'party-back' });
  assert.deepEqual(got.get('pa')?.map(m => m.k), ['party-back'], '隊長收到隊友回來了'); assert.equal(got.get('pa')[0].id, 'idb');
  assert(!got.get('pb'), '自己不會收到');
  // 3. 本來就是同一隊（三人 6v6）、其中一人沒選繼續 → 沿用原本的隊伍、隊長不變、沒選的人移出
  const p2 = P.formTeam([{ player: 'pa' }, { player: 'pc' }], '6v6');
  P.formTeam([{ player: 'pa' }, { player: 'pb' }, { player: 'pc' }], '6v6');
  const id3 = P.partyOf('pa').id;
  const p4 = P.formTeam([{ player: 'pb' }, { player: 'pa' }], '6v6');
  assert.equal(p4.id, id3, '沿用原本的隊伍'); assert.equal(p4.leader, 'pa', '原本的隊長留著');
  assert.equal(P.partyOf('pc'), null, '沒選繼續的移出');
  assert(p2, 'formTeam 回傳隊伍');
  // 4. 按「離開隊伍」
  P.drop('pb'); assert.equal(P.partyOf('pb'), null, 'drop 移出隊伍');
  assert.equal(P.formTeam([{ player: 'pa' }], '2v2'), null, '只剩一個人不組隊');
  // 5. 還在比賽頁、沒有大廳連線的人：先標斷線中（60 秒內回來就好）
  const p5 = P.formTeam([{ player: 'pa', id: 'ra' }, { player: 'pz', id: 'rz', name: '路人' }], '2v2');
  const z = p5.members.find(m => m.player === 'pz'); assert(z.gone > 0 && z.id === 'rz' && z.name === '路人', '不在大廳的人用房間 id、暱稱，先算斷線中');
  console.log('PASS party-again：組隊、沿用原隊伍、移出沒選的人、離開隊伍、回到大廳通知');
})().catch(e => { console.error('FAIL party-again', e); process.exit(1); });
