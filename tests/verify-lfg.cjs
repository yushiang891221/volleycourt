// 12-16 揪團卡：server/shared/party.mjs 的 lfg（開隊伍、拿代碼）＋別人用代碼加入；server.mjs 有 lfg 訊息、state 帶 lfg:1；網頁有揪團鈕和卡
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const { createParties } = await import(pathToFileURL(path.join(__dirname, '..', 'server', 'shared', 'party.mjs')).href);
  let t = 0; const socks = [], inbox = new Map();
  const sock = (id, player, name) => { const ws = { meta: { id, player, name } }; socks.push(ws); inbox.set(id, []); return ws; };
  const P = createParties({ send: (ws, o) => inbox.get(ws.meta.id).push(o), sockets: () => socks, now: () => t });
  const a = sock('ca', 'A', '阿明'), b = sock('cb', 'B', '小晴'), c = sock('cc', 'C', '阿哲');
  const r = P.lfg(a, '2v2'); assert.equal(r.mode, '2v2'); assert.equal(r.need, 1); assert.match(r.code, /^[0-9A-F]{10}$/);
  assert.deepEqual(P.partyOf('A').players, ['A'], '沒隊伍就開一隊');
  P.handle(b, { k: 'party-join-code', code: r.code }); assert.deepEqual(P.partyOf('A').players, ['A', 'B'], '按加入就進隊伍');
  assert.equal(P.lfg(a, '2v2').error, '隊伍已經滿了');
  P.handle(c, { k: 'party-join-code', code: r.code }); assert.equal(inbox.get('cc').at(-1).reason, '隊伍已滿');
  assert.equal(P.lfg(b, '2v2').error, '只有隊長可以揪團');
  t += 11 * 60e3; P.handle(b, { k: 'party-leave' }); assert.equal(P.lfg(a, '2v2').need, 1, '過期後再揪：換新代碼');
  const r6 = P.lfg(c, '6v6'); assert.equal(r6.need, 5);
  P.stop();
  const srv = fs.readFileSync(path.join(__dirname, '..', 'server', 'rt', 'server.mjs'), 'utf8');
  assert.ok(srv.includes("m.k === 'lfg'") && srv.includes('parties.lfg(ws, m.mode)') && srv.includes("'剛揪過團，30 秒後再試'"));
  assert.equal((srv.match(/dm: 1, lfg: 1(, cr: 1)? \}/g) || []).length, 3, '三個 state 都帶 lfg:1');
  const lobby = fs.readFileSync(path.join(__dirname, '..', 'js', 'lobby.js'), 'utf8');
  assert.ok(lobby.includes('if(c.lfg)return lfgLine(c,play);') && lobby.includes('lfgButton(!!m.lfg)'));
  console.log('PASS 揪團：開隊伍拿代碼、按加入進隊、滿了／不是隊長不能揪、過期換新、網頁有鈕有卡');
})().catch(e => { console.error(e); process.exit(1); });
