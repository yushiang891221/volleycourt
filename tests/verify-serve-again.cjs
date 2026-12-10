// 12-10：連回比賽（重新載入）剛好輪到自己發球 → 伺服器重送開賽資料後要馬上補送「換你發球」（again）
const path = require('path'), { pathToFileURL } = require('url');
(async () => {
  const { MatchHost } = await import(pathToFileURL(path.join(__dirname, '../server/match/host.mjs')).href);
  const sent = [], peer = { hasBall: true, tossing: true, tossAt: 5 };
  const h = Object.create(MatchHost.prototype);
  h.publish = (t, d) => sent.push([t, d]);
  const VM = { on: true, phase: 'serve', srvTeam: 1, srvIdx: [0, 3], team: [['a', 'ai01'], ['ai11', 'p1']], ai: new Map([['ai01', {}], ['ai11', {}]]), srvSeq: 7, srvWait: 123, srvDl: 0, six: false };
  h.g = { VM, NET: { peers: new Map([['p1', peer]]) }, vmSide: t => (t ? 1 : -1) };
  const fail = m => { console.log('FAIL serve-again：' + m); process.exit(1); };
  h.serveAgain('a'); if (sent.length) fail('不是發球員也補送');
  h.serveAgain('p1');
  const s = sent[0]; if (!s || s[0] !== 'vm' || s[1].e !== 'serve' || s[1].id !== 'p1' || s[1].seq !== 7 || s[1].s !== 1 || !s[1].again) fail('發球員沒收到補送 ' + JSON.stringify(s));
  if (peer.hasBall || peer.tossing || VM.srvWait !== null || !(VM.srvDl > 0)) fail('舊的「手上有球」沒清掉／期限沒重算');
  VM.phase = 'rally'; h.serveAgain('p1'); if (sent.length !== 1) fail('不是發球階段也補送');
  VM.phase = 'serve'; VM.ai.set('p1', {}); h.serveAgain('p1'); if (sent.length !== 1) fail('電腦代打中也補送');
  console.log('PASS serve-again：連回來輪到自己發球會補送「換你發球」');
})().catch(e => { console.log('FAIL serve-again', e); process.exit(1); });
