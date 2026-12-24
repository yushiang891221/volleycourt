// 12-16 使用者「Supabase 有辦法減少用量嗎」→「三招都做」：合併心跳 heartbeat（supabase/050）
//   ① 有 050：一次 heartbeat 帶回時數、登記裝置、好友紅點，記號 vb.beat='1'，舊的 online_ping 不打
//   ② 還沒執行 050（找不到函式）：記號 '0'，改用舊的 online_ping，之後這個分頁不再試
//   ③ 網路暫時失敗：不記號、這次跳過
//   另外檢查 session-guard、friends、last-seen 看到記號就不自己查；台北積分快取、球隊暫存、換裝合併存檔都在
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const root = path.join(__dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beat-'));
fs.copyFileSync(path.join(root, 'js/online-time.js'), path.join(dir, 'online-time.mjs'));
fs.writeFileSync(path.join(dir, 'auth.js'), `export const authMode = () => 'account'; export const getAccountService = async () => globalThis.__svc;`);
const store = new Map(), events = [];
Object.assign(globalThis, {
  sessionStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
  document: { visibilityState: 'visible', addEventListener() {} }, matchMedia: () => ({ matches: false }), screen: { width: 1920, height: 1080 },
  dispatchEvent: e => events.push(e), CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o?.detail; } },
  setInterval: () => 1,
});
const calls = [];
const svc = (mode) => ({ signedIn: async () => 'u1', onlinePing: async () => { calls.push('online_ping'); return 99; },
  rpc: async (name, args) => { calls.push(name + ':' + args.p_dev); if (mode === 'missing') throw new Error('好友功能還沒開通'); if (mode === 'down') throw new Error('網路錯誤'); return { t: 120, s: 'sid-A', b: { incoming: 1, total: 3 } }; } });
(async () => {
  const url = 'file:///' + path.join(dir, 'online-time.mjs').replace(/\\/g, '/');
  let M = await import(url + '?a');
  globalThis.__svc = svc('ok'); M.startOnlineTime(); await new Promise(r => setTimeout(r, 30));
  assert.deepStrictEqual(calls, ['heartbeat:pc'], '有 050：只打一次 heartbeat');
  assert.strictEqual(store.get('vb.beat'), '1'); assert.ok(M.beatOn());
  assert.strictEqual(events.find(e => e.type === 'vb-online-time')?.detail, 120, '時數照舊發出');
  assert.deepStrictEqual(events.find(e => e.type === 'vb-beat')?.detail, { s: 'sid-A', b: { incoming: 1, total: 3 } }, '登記裝置、紅點一起帶回');
  assert.strictEqual(store.get('vb.c.badge'), JSON.stringify({ incoming: 1, total: 3 }), '紅點存在分頁給換頁用');
  console.log('PASS 有 050：一次心跳帶回時數、登記裝置、好友紅點');

  store.clear(); calls.length = 0; events.length = 0;
  M = await import(url + '?b'); globalThis.__svc = svc('missing'); M.startOnlineTime(); await new Promise(r => setTimeout(r, 30));
  assert.deepStrictEqual(calls, ['heartbeat:pc', 'online_ping'], '還沒 050：退回舊的 online_ping');
  assert.strictEqual(store.get('vb.beat'), '0'); assert.ok(!M.beatOn(), '其他檔照舊自己查');
  console.log('PASS 還沒執行 050：自動用舊的，不會壞');

  store.clear(); calls.length = 0;
  M = await import(url + '?c'); globalThis.__svc = svc('down'); M.startOnlineTime(); await new Promise(r => setTimeout(r, 30));
  assert.deepStrictEqual(calls, ['heartbeat:pc'], '網路失敗：這次跳過'); assert.ok(!store.has('vb.beat'), '不記號，下次再試');
  console.log('PASS 網路暫時失敗：這次跳過、不記號');

  const read = f => fs.readFileSync(path.join(root, f), 'utf8');
  const sg = read('js/session-guard.js'), fr = read('js/friends.js'), ls = read('js/last-seen.js');
  for (const [n, s] of [['session-guard', sg], ['friends', fr], ['last-seen', ls]]) {
    assert.ok(/const beatOn = \(\) => \{ try \{ return sessionStorage\.getItem\('vb\.beat'\) === '1'/.test(s), n + '：讀分頁記號（不 import online-time）');
    assert.ok(!/from '\.\/online-time\.js'/.test(s), n + '：不靜態 import online-time（開著的舊分頁不會對不上）');
  }
  assert.ok(/busy \|\| document\.hidden \|\| beatOn\(\)\) return;/.test(sg) && /addEventListener\('vb-beat'[^\n]*cur !== mine\) kicked\(\)/.test(sg), '同帳號：心跳帶回別的裝置就踢');
  assert.ok(/!document\.hidden && !beatOn\(\)\) refreshBadge\(\)/.test(fr) && /addEventListener\('vb-beat'/.test(fr), '好友紅點：心跳時不自己查、用心跳的');
  assert.ok(/document\.hidden \|\| beatOn\(\)\) return;/.test(ls), '最後上線：心跳時不自己記');
  const sql = read('supabase/050_heartbeat.sql');
  for (const k of ['public.online_ping()', 'public.touch_seen_dev(p_dev)', 'public.active_sessions', 'public.friend_badge(true)', 'grant execute on function public.heartbeat(text) to authenticated']) assert.ok(sql.includes(k), 'SQL 有 ' + k);
  const srv = read('server/rt/server.mjs'), db = read('server/shared/ranked-db.mjs');
  assert.ok(/RATING_CACHE\.get\(p\.player\)/.test(srv) && /if \(!a\.failed && !b\.failed\) RATING_CACHE\.set/.test(srv) && /const hc = RATING_CACHE\.get\(c\.player\); if \(hc\) hc\.ratings\[r\.mode\]/.test(srv) && /out\.failed = true/.test(db), '台北：積分記憶 30 分鐘、失敗不記、打完更新');
  const au = read('js/auth.js');
  assert.ok(/cacheable = op === 'mine' \|\| op === 'myWear'/.test(au) && /addEventListener\('vb-team-change', clearTeamCache\)/.test(au), '球隊暫存＋有變動清掉');
  assert.ok(/call\('mine', 'fresh'\)/.test(read('js/team-panel.js')), '球隊頁打開一定重讀');
  assert.ok(/syncT = setTimeout\(/.test(read('js/look-room.js')) && !/syncAppearance/.test(read('js/look-draft.js')), '造型間按儲存才存一次');
  console.log('PASS 其他檔看到心跳就不自己查；台北積分快取、球隊暫存、換裝合併存檔都在');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.error('FAIL', e); process.exit(1); });
