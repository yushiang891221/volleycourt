// 台北伺服器（LightNode）：多人連線的房間＋大廳。協定跟 rt-worker/（Cloudflare 版）完全一樣，網頁不用分兩套。
// 跑在 127.0.0.1:8787，外面由 Caddy 加上 https（wss://130-94-37-34.sslip.io）轉進來。
// 跟 Cloudflare 版的差別：不按則數收費，所以每條連線每秒上限放寬到 80 則（遊戲在這條線上會送得比較密，畫面比較順）。
import '../shared/err-log.mjs';   // 12-10 錯誤紀錄：要第一個載入（之後的 console.warn／當機都會回報到管理平台）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import { verifiedPlayer } from '../shared/verify-player.mjs';
import { MatchHost, HOST_ID } from '../match/host.mjs';
import { createParties } from '../shared/party.mjs';
import { isCasual, casualRating, casualAfter, createRanked, planFor, rookieFor, mateLevelFor, aiRatingFor, aiLevelFor, botSeats, easyFoes, lossRunAfter, placementFoe } from '../shared/matchmaker.mjs';
import { settleRanked } from '../shared/ranked-result.mjs';
import { ratingsOf, reportMatch, recordPartial, recordMatchFor, canWrite, giveLikeDay, likesOf, playerCard, cupRpc, saveMatchBoard } from '../shared/ranked-db.mjs';
import { createCups, NO_SHOW as CUP_WAIT, letter, sizeOf } from '../shared/cup.mjs';   // CUP_WAIT：盃賽比賽房等所有人最多 1 分鐘
import { createCupRooms } from '../shared/cup-room.mjs';   // 12-25 盃賽隊伍空間（戰術板、語音、預選位置）
import { createCupWait, WATCH_MAX, WATCH_ID } from '../shared/cup-watch.mjs';   // 12-18 盃賽等候室＋觀眾
import { recordFor, boardFor } from '../shared/match-record.mjs';
import { pruneChats, nextChatWeek } from '../shared/chat-week.mjs';
import { rankView, tierOf, PLACEMENT_GAMES, rankedSpeed } from '../../js/ranks.js';
import { maskText, maskName, stripEmoji } from '../../js/profanity.js';   // 12-11 髒話過濾：大廳留言、房名打星號（網頁收到也會再過一次）
import { createBotLadder } from '../shared/bot-ladder.mjs';
import { createMaint } from '../shared/maint.mjs';
import { accessJwtOk } from '../shared/ops-auth.mjs';
import { SUPABASE_URL } from '../../js/auth-config.js';
import { keepAlive } from '../shared/heartbeat.mjs';
import { installSyncZlib } from '../shared/ws-sync-zlib.mjs';
import { PerformanceObserver } from 'node:perf_hooks';
import { createGuestGate, guestIp } from '../shared/guest-gate.mjs';   // 12-24 訪客模式：不登入的人走自己的網址、自己的房間，跟下面的 rooms、hosts、rankedRooms 完全分開
import { createGuestRooms, GUEST_CODE, alive } from './guest-rooms.mjs';
import { createGuestQueue } from '../shared/guest-queue.mjs';
import { cardFor, STYLES } from '../../engine/ai-brain.js';
import { voiceAllowed, voiceMates, voiceGroups, createIce, cleanSignal } from '../shared/voice.mjs';   // 12-21 比賽語音：只牽線＋發轉接通行證，聲音不經過台北

installSyncZlib();   // 12-29 訊息壓縮當場做，不丟給另一條執行緒（單核來回切換比壓縮本身還貴）
const PORT = Number(process.env.PORT || 8787);
// 12-21 語音轉接通行證（Cloudflare TURN）：沒設金鑰就只給直連；一天最多 VOICE_TURN_DAY 張（預設 3000）
const voiceIce = createIce({ keyId: process.env.CF_TURN_KEY_ID || '', token: process.env.CF_TURN_TOKEN || '', dayCap: Number(process.env.VOICE_TURN_DAY) || 3000, log: (...a) => console.log('[語音]', ...a) });
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'https://volleycourts.vercel.app,https://playone.fyi,https://www.playone.fyi').split(',').map(s => s.trim()).filter(Boolean);
const DATA = process.env.LOBBY_FILE || new URL('./lobby.json', import.meta.url).pathname;
const MAX_PEOPLE = 32, MAX_BYTES = 16384, MAX_RATE = 80;

// ---- 簡單限流（跟 Cloudflare 版一樣：每個 IP 每分鐘 120 次連線、每個帳號 30 次）
const buckets = new Map();
function allow(key, limit) {
  const now = Date.now(), b = buckets.get(key) || { t: now, n: 0 };
  if (now - b.t > 60000) { b.t = now; b.n = 0; }
  b.n++; buckets.set(key, b); return b.n <= limit;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > 60000) buckets.delete(k); }, 60000).unref();

// ---- 房間：誰送的訊息就轉給同房其他人；有人進出通知大家
const rooms = new Map();   // 房號 → Set(ws)
// WEB-029 積分賽房間：房號 → { plan（座位表）, byId: 房間 id → 帳號, at }；只有配到這場的人進得去，開賽座位以伺服器為準
const rankedRooms = new Map();
setInterval(() => { const t = Date.now(); for (const [k, r] of rankedRooms) if (t - r.at > 3 * 3600000) rankedRooms.delete(k); }, 600000).unref();
const hosts = new Map();
/* 12-22 使用者「6vs6真人 會稍微有點卡」→ 整台伺服器忙不忙：每 50 毫秒看一次「該到的時間晚了多久」（整台卡住時每場比賽都會一起慢）。
   有比賽在跑時每 5 分鐘寫一行到台北紀錄：同時幾場（其中幾場 6v6）、最晚幾毫秒、晚超過 20／50／100 毫秒各幾次、這 5 分鐘 CPU 用了幾 %（含背景電腦天梯）。只記數字，不送任何訊息 */
// 12-29 使用者「今天晚上延遲超重」：再記停頓是誰造成的——清記憶體幾次、最久幾毫秒（gc＝全部、big＝大掃除）；主機被別的客戶搶走幾 %（steal，Linux 才有）；單件工作超過 20 毫秒的名字、次數、最久
const GCS = { n: 0, ms: 0, max: 0, big: 0, bigMax: 0 }, SLOW = new Map(), steal = () => { try { const v = fs.readFileSync('/proc/stat', 'utf8').split('\n', 1)[0].trim().split(/\s+/).slice(1, 9).map(Number); return [v[7], v.reduce((a, b) => a + b, 0)]; } catch (_) { return null; } };
new PerformanceObserver(l => { for (const e of l.getEntries()) { GCS.n++; GCS.ms += e.duration; GCS.max = Math.max(GCS.max, e.duration); if (e.detail?.kind !== 1) { GCS.big++; GCS.bigMax = Math.max(GCS.bigMax, e.duration); } } }).observe({ entryTypes: ['gc'] });
let steal0 = steal();
function timed(k, f) { const t = performance.now(); try { return f(); } finally { const ms = performance.now() - t; if (ms > 20) { const q = SLOW.get(k) || [0, 0]; q[0]++; q[1] = Math.max(q[1], Math.round(ms)); SLOW.set(k, q); } } }
const LAG = { at: performance.now(), max: 0, l20: 0, l50: 0, l100: 0, cpu: process.cpuUsage(), t0: Date.now() };
setInterval(() => {
  const now = performance.now(), late = now - LAG.at - 50; LAG.at = now;
  if (late > LAG.max) LAG.max = late; if (late > 20) LAG.l20++; if (late > 50) LAG.l50++; if (late > 100) { LAG.l100++; LAG.busyAt = Date.now(); }   // busyAt：剛卡過就先不開訪客場
}, 50).unref();
setInterval(() => {
  const run = [...hosts.values()].filter(h => h.running), cpu = process.cpuUsage(LAG.cpu), ms = Date.now() - LAG.t0;
  const guests = guestRooms.playing();
  if (run.length || guests) console.log('[效能]', JSON.stringify({ matches: run.length, ...(guests ? { guests } : {}), six: run.filter(h => h.g?.VM?.six).length, max: Math.round(LAG.max), l20: LAG.l20, l50: LAG.l50, l100: LAG.l100, cpu: Math.round((cpu.user + cpu.system) / 10 / ms), gc: [GCS.n, Math.round(GCS.ms), Math.round(GCS.max)], big: [GCS.big, Math.round(GCS.bigMax)], ...(() => { const s = steal(), a = steal0; steal0 = s; return s && a && s[1] > a[1] ? { steal: +((s[0] - a[0]) / (s[1] - a[1]) * 100).toFixed(1) } : {}; })(), ...(SLOW.size ? { slow: Object.fromEntries(SLOW) } : {}), heap: Math.round(process.memoryUsage().heapUsed / 1e6) }));
  Object.assign(GCS, { n: 0, ms: 0, max: 0, big: 0, bigMax: 0 }); SLOW.clear();
  Object.assign(LAG, { max: 0, l20: 0, l50: 0, l100: 0, cpu: process.cpuUsage(), t0: Date.now() });
}, 300e3).unref();
// AI 天梯（2026-12-02）：有比賽在打就不在背景模擬
const ladder = createBotLadder({ busy: () => hosts.size > 0 || guestRooms.playing() > 0 }); ladder.start();   // 房號 → MatchHost（B5：伺服器當房主，網頁加 &srv=1 才會用到）
// 12-05 資安：玩家送來的名字、顏色、稱號先清乾淨再轉給別人（網頁也會再檢查一次）：顏色只收 #RRGGBB，文字去掉控制字元與 < >、限長度
const CTRL = /[\u0000-\u001f\u007f<>]/g;
function cleanPeer(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return d;
  if ('n' in d) d.n = typeof d.n === 'string' ? [...d.n.replace(CTRL, '')].slice(0, 24).join('') : '';
  if ('c' in d && !(typeof d.c === 'string' && /^#[0-9a-f]{6}$/i.test(d.c))) d.c = '#3E63DD';
  if ('tt' in d) d.tt = typeof d.tt === 'string' ? [...d.tt.replace(CTRL, '')].slice(0, 12).join('') : '';
  return d;
}
// 12-16 使用者「匹配模式隊友之間可以打字 但沒辦法全頻」：積分賽房間的聊天只轉給同隊的人（隊伍照配對時的座位：picks 前 n 個＝A 隊）
function rankedTeamChat(name, set, from, me, d) {
  const plan = rankedRooms.get(name)?.plan; if (!plan || !d) return;
  const side = id => { const i = plan.picks.indexOf(id); return i < 0 ? -1 : Math.floor(i / plan.count); }, mine = side(me.id);
  if (mine < 0) return;
  const s = JSON.stringify({ k: 'm', t: 'chat', d: { ...d, tm: 1 }, f: me.id });
  for (const ws of set) if (ws !== from && ws.readyState === 1 && side(ws.meta?.id) === mine) { try { ws.send(s); } catch (_) { /* ignore */ } }
}
function cast(set, from, obj) {
  const s = JSON.stringify(obj);
  for (const ws of set) if (ws !== from && ws.readyState === 1) { try { ws.send(s); } catch (_) { /* ignore */ } }
}
// 12-07 容量（6 打 6）：每人每秒送十幾次自己的位置，以前每一則都分別轉給同房每個人（12 人一場每秒約 1,600 則）。
//   房間 5 人以上時，新版網頁（連線帶 b=1）改成每 0.04 秒收一包「這段時間大家的最新位置」：則數少約 5 倍，最多晚 0.04 秒
//   （網頁的播放緩衝本來就留 0.1 秒，看起來一樣順）。動作變了（起跳、擊球、換姿勢、拋球）不等，馬上轉。舊版網頁照舊一則一則收
const ST_BATCH_MS = 40, ST_BATCH_MIN = 5;
function relaySt(set, from, d) {
  const me = from.meta, key = JSON.stringify([d && d.p, d && d.jp && d.jp.s, d && d.ts]);
  const urgent = key !== me.stKey; me.stKey = key;
  const one = JSON.stringify({ k: 'm', t: 'st', d, f: me.id }), B = set.bund || (set.bund = { q: new Map(), t: 0 });
  if (urgent) { B.q.delete(me.id); for (const ws of set) if (ws !== from && ws.readyState === 1) { try { ws.send(one); } catch (_) { /* ignore */ } } return; }
  for (const ws of set) if (ws !== from && ws.readyState === 1 && !ws.meta.b) { try { ws.send(one); } catch (_) { /* ignore */ } }
  B.q.set(me.id, JSON.stringify([me.id, d]));
  if (!B.t) B.t = setTimeout(() => flushSt(set), ST_BATCH_MS);
}
function flushSt(set) {
  const B = set.bund; B.t = 0; if (!B.q.size) return;
  const items = [...B.q]; B.q.clear();
  for (const ws of set) {
    if (ws.readyState !== 1 || !ws.meta.b) continue;
    const parts = items.filter(([id]) => id !== ws.meta.id).map(x => x[1]);
    if (parts.length) { try { ws.send(`{"k":"mb","m":[${parts.join(',')}]}`); } catch (_) { /* ignore */ } }
  }
}
// 12-24 使用者「還有玩家當掉然後跑出兩個」：網路突然斷、網頁當掉時舊連線不會關，重新打開網頁又是新的代號 → 場上站兩個他
//   → 自訂房間同一個帳號再進來時，先敲一下他的舊連線（瀏覽器自己會回，切到背景也會回）：有回＝真的開兩個分頁，照舊；沒回＝斷了，換成新的
//   → 新版網頁（re=1）把原本的代號還給他，座位跟著回來。積分賽、盃賽代號固定，本來就會頂掉舊的，不走這裡
const KNOCK_MS = 2500;   // 網頁等進房最多 6 秒
function answers(ws, ms = KNOCK_MS) {
  return new Promise(ok => {
    if (ws.readyState !== 1) return ok(false);
    const end = v => { clearTimeout(t); ws.off('pong', yes); ws.off('message', yes); ok(v); }, yes = () => end(true), t = setTimeout(() => end(false), ms);
    ws.on('pong', yes); ws.on('message', yes); try { ws.ping(); } catch (_) { end(false); }
  });
}
async function roomEnter(ws, name, id, player, b = false, re = false) {
  const plain = () => !rankedRooms.has(name) && !WATCH_ID.test(id), mine = plain() ? [...(rooms.get(name) || [])].filter(o => o.meta.player === player && o.meta.id !== id) : [];
  if (mine.length) {
    const alive = await Promise.all(mine.map(o => answers(o)));
    if (ws.readyState !== 1) return;   // 等的時候他又走了
    mine.splice(0, mine.length, ...mine.filter((o, i) => !alive[i] && rooms.get(name)?.has(o)));
  }
  if (plain()) {
    const h = hosts.get(name), used = x => [...(rooms.get(name) || [])].some(o => o.meta.id === x && !mine.includes(o)), seated = x => !!h?.running && !!h.g.VM.team?.some(t => t.includes(x));
    // 還哪個代號：這場有座位的先（包含網頁正常關掉、位子空著的），沒有就用斷掉那條的
    const old = re && !seated(id) ? [...(h?.seatOf || [])].filter(([x, p]) => p === player && seated(x)).map(([x]) => x).concat(mine.map(o => o.meta.id)).find(x => !used(x)) : null;
    for (const o of mine) {
      const set = rooms.get(name), me = o.meta; set.delete(o);
      if (me.id !== old) leftMidMatch(name, set, me);
      me.replaced = true; if (me.d) cast(set, null, { k: 'p', a: 'leave', id: me.id, d: {} });
      console.log('[房間]', name, '舊連線沒有回應，換成剛進來的', me.id, old ? '座位還他' : ''); try { o.terminate(); } catch (_) { /* ignore */ }
    }
    if (old) {   // rs：房裡沒別人能告訴他這場的設定和座位時，由伺服器給（房主最後一次送的），網頁才接得回同一場
      const set = rooms.get(name), alone = !hasPlayers(set || []), rs = h?.running && alone && set?.rs?.flow?.phase === 'playing' ? set.rs : undefined;
      ws.send(JSON.stringify({ k: 'as', id: old, rs })); id = old;
    }
  }
  roomJoin(ws, name, id, player, b);
}
function roomJoin(ws, name, id, player, b = false) {
  const set = rooms.get(name) || new Set(); rooms.set(name, set);
  const rk = rankedRooms.get(name);
  // 12-18 盃賽觀眾：代號 wch 開頭、不在名單上的人，最多 WATCH_MAX 位；比賽不在了（打完、沒這間）就不進（不能拿這個代號開一般房間）
  const watch = WATCH_ID.test(id);
  if (watch && (!rk?.cup || rk.result || rk.cancelled || [...rk.byId.values()].includes(player))) { if (!set.size) rooms.delete(name); return ws.close(4003, 'not a cup match'); }
  if (watch && [...set].filter(o => o.meta?.w).length >= WATCH_MAX) return ws.close(4029, 'watchers full');
  if (rk && !watch && (!rk.byId.has(id) || (rk.byId.get(id) !== player && process.env.ALLOW_DEV_TOKEN !== '1'))) {
    if (rk.cup?.bench?.some(t => t.some(x => x.player === player))) try { ws.send(JSON.stringify({ k: 'm', t: 'cup-bench', d: { room: name }, f: HOST_ID })); } catch (_) { /* ignore */ }   // 12-22 被替補換下、用舊的比賽頁連回來：改成觀眾
    if (!set.size) rooms.delete(name); return ws.close(4003, 'not in this match');
  }   /* 積分賽：不是這場的人不能進（本機開發的測試帳號不比對帳號） */
  const duplicate = [...set].find(o => o.meta.id === id);
  if (duplicate && duplicate.meta.player !== player) return ws.close(4009, 'identity in use');
  const others = [...set].filter(o => o !== duplicate && !o.meta?.w);   // 觀眾不佔球員的位子
  if (!watch && others.length >= MAX_PEOPLE || others.filter(o => o.meta.player === player).length >= 2) return ws.close(4029, 'room full');
  if (duplicate) { duplicate.meta.replaced = true; set.delete(duplicate); duplicate.close(4001, 'replaced'); }
  ws.meta = { id, player, b, d: null, t: 0, n: 0, ...(watch ? { w: 1 } : {}) }; set.add(ws);
  { const h = hosts.get(name); if (set.goneT && !watch && (rk || h?.g.VM.team?.some(t => t.includes(id)))) { clearTimeout(set.goneT); set.goneT = null; if (h?.hold) { h.wake(); console.log('[房間]', name, '打球的人回來了，比賽繼續'); } } }   // 只認這場有座位的人；別人進來不會把沒人打的比賽一直留著
  if (rk && !watch) { (rk.came || (rk.came = new Set())).add(id); if (rk.cup) (rk.cameP ||= new Map()).set(player, id); rk.fresh?.add?.(id); }   // 12-16：進過這場（補送進場通知 rankedNudge 就不再送給他）
  if (rk && hosts.get(name)?.running) { const g = hosts.get(name).g; console.log('[積分]', name, '比賽中重新連線', id, JSON.stringify({ at: new Date().toISOString(), sc: g.VM.sc, ph: g.VM.phase })); }
  ws.send(JSON.stringify({ k: 'hello', members: others.map(o => o.meta).filter(a => a.d).map(a => ({ id: a.id, ...a.d })) }));
  if (rk?.cup && rk.result && !watch && !hosts.get(name)) ws.send(JSON.stringify({ k: 'm', t: 'rk-over', d: {}, f: HOST_ID }));   // 12-26 盃賽斷線很久才連回來、那場早就打完收掉了：跟他說（網頁還停在比賽畫面才會理）
  if (rk?.cancelled) ws.send(JSON.stringify({ k: 'm', t: 'rk-cancel', d: { why: rk.why || '這場取消（不計分）' }, f: HOST_ID }));   // 12-26 判定的那一刻剛好斷線的人：連回來再跟他說一次、帶他回大廳
  if (rk?.fresh && !rk.started && !rk.cancelled) ws.send(JSON.stringify({ k: 'm', t: 'cup-go', d: { fresh: 1 }, f: HOST_ID }));   // 12-25 打到一半人走光、當作沒開打：回來的人網頁記得「這場打過了」不會再開，跟他說要重新開（12-26 觀眾席也說：主辦的按鈕才會再出來、舊的那場才會收掉）
  if (rk?.go && !rk.goFf && !rk.started) ws.send(JSON.stringify({ k: 'm', t: 'cup-go', d: {}, f: HOST_ID }));   // 主辦按過不等了：晚進來、重新整理的人也不用再等
  if (watch && rk?.cup?.bench?.some(t => t.some(x => x.player === player))) setTimeout(() => { cupBenchFill(name); cupBenchList(name); }, 0);   // 12-22 替補進觀眾席：有斷線的座位就換他上、場上的人看得到他
  ws.on('message', safeMsg((raw, binary) => {
    if (binary) return;
    const msg = raw.toString();
    if (msg === 'ping') { pong(ws); return; }
    if (msg.length > MAX_BYTES) return;
    const now = Date.now(), me = ws.meta;
    if (now - me.t > 1000) { me.t = now; me.n = 0; }
    if (++me.n > MAX_RATE * 2) { ws.close(1008, 'rate limit'); return; }
    if (me.n > MAX_RATE) return;
    let m; try { m = JSON.parse(msg); } catch (_) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.k === 'm' && m.t === 'cup-go') { cupGo(name, set, ws, m.d); return; }   // 12-21 盃賽主辦「不等了，直接開打」（選手、觀眾都可以按，伺服器查是不是主辦）
    if (me.w) { if (m.k === 'm' && m.t === 'room-match-sync') watchSync(name, ws); return; }   // 觀眾只收：送來的都不轉給別人，只回他要的開賽資料
    if (m.k === 'm' && m.t === 'cup-sub') { cupSubMsg(name, ws, m.d); return; }   // 12-22 盃賽替補：局間休息、暫停中「換某某上場」
    if (m.k === 'm' && m.t === 'cup-bl') { if (allow('cupbl:' + me.player, 12)) cupBenchList(name, ws); return; }   // 替補名單（誰在觀眾席）
    if (m.k === 'enter') { me.d = m.d && typeof m.d === 'object' && !Array.isArray(m.d) ? cleanPeer(m.d) : {}; cast(set, ws, { k: 'p', a: 'enter', id: me.id, d: me.d }); return; }
    if (m.k === 'm' && typeof m.t === 'string') {
      // 12-21 比賽語音：牽線訊息只轉給那一個隊友（裡面有網路位址，不廣播）；通行證只回給要的人
      if (m.t === 'vc') { const vrk = rankedRooms.get(name), sg = cleanSignal(m.d); if (!sg || !allow('vc:' + me.id, 300) || !voiceAllowed(vrk, me.id, sg.to)) return; const out = JSON.stringify({ k: 'm', t: 'vc', d: { s: sg.s }, f: me.id }); for (const o of set) if (o !== ws && o.readyState === 1 && !o.meta?.w && o.meta?.id === sg.to) { try { o.send(out); } catch (_) { /* ignore */ } } return; }
      if (m.t === 'vc-ice') { if (!allow('vci:' + me.id, 12)) return; const vrk = rankedRooms.get(name); (m.d?.ice === 1 ? voiceIce.get(me.player) : Promise.resolve({ ice: null, relay: false })).then(r => {   /* 沒打開語音只問能跟誰講，不發通行證 */ if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'm', t: 'vc-ice', d: { ice: r.ice, relay: r.relay ? 1 : 0, mates: voiceMates(vrk, me.id) }, f: HOST_ID })); }); return; }
      if (m.t === 'srv-start') {   // B5：房主請伺服器開賽（伺服器當房主）
        const rk = rankedRooms.get(name);
        if (rk && rk.started) { const h = hosts.get(name); if (!afterAsk(ws, h)) h?.receive('room-match-sync', {}, me.id); return; }
        if (rk && rk.cancelled) return;
        // 12-20 盃賽：等所有人進場最多 1 分鐘（2027-01-01 起，以前 10 分鐘；人到齊就開；比賽頁也會等，這裡擋掉提早的開賽請求）
        if (rk?.cup && !rk.started && !(rk.go && !rk.goFf) && Date.now() - rk.at < (rk.cup.wait || CUP_WAIT) && !rk.plan.picks.every(id => !id || [...set].some(o => o.readyState === 1 && o.meta?.id === id && !o.meta.w))) return;
        if (rk?.cup && !rk.started && rk.goFf && cupPresence(name)?.side.some(([want, here]) => want > 0 && here === 0)) return;   // 主辦剛判沒來的隊棄賽：不開打。2027-01-01 使用者選「直接開打，整隊由電腦補」：沒判就照開，整隊沒來也由電腦補（12-25～12-31 是等主辦決定）
        // 12-18 使用者「人都走光了…我就會被帶進一個2 VS 2全都是AI的賽局裡」（選「取消這場回大廳」）：再一起打一場，有一邊按了再打的人一個都沒進來
        //   → 開打後他們由電腦代打，剩下的人變成自己打全電腦、還照算分（12-15～12-18 140 場有 11 場）→ 這場取消、不計分，進來的人回大廳
        if (rk && rk.rematch) { const here = id => [...set].some(o => o.readyState === 1 && o.meta.id === id), n = rk.plan.count, side = [0, 1].map(t => rk.plan.picks.slice(t * n, (t + 1) * n).filter(Boolean));
          if (side.some(ids => ids.length && !ids.some(here))) { rk.cancelled = true; rk.why = '對面沒有進來，這場取消（不計分）'; rk.started = Date.now(); console.log('[積分]', name, '再一起打取消：有一邊沒人進來', JSON.stringify(side.map(ids => ids.filter(here).length + '/' + ids.length)));
            cast(set, null, { k: 'm', t: 'rk-cancel', d: { why: '對面沒有進來，這場取消（不計分）' }, f: HOST_ID }); return; } }
        if (rk && m.d && typeof m.d === 'object') {   // 積分賽：座位、人數、AI 強度、規則一律用伺服器配好的，不信網頁送來的
          const pl = rk.plan, n = pl.count, planT = [pl.picks.slice(0, n), pl.picks.slice(n)];
          // 2026-11-20：積分賽可以選位置——網頁送來的座位，每一隊的真人都還在配對分好的那一隊、沒有重複，就照它（隊伍不能換）；不合規則才用配對時的座位
          const cs = m.d.seats, okSeats = Array.isArray(cs) && cs.length === 2 && cs.every((t, k) => Array.isArray(t) && t.length === n && t.every(x => x === null || (typeof x === 'string' && planT[k].includes(x)))) && new Set(cs.flat().filter(Boolean)).size === cs.flat().filter(Boolean).length;
          m.d = { ...m.d, six: n !== 2, count: n, seats: okSeats ? cs.map(t => t.slice()) : planT, names: { ...pl.names }, rules: { ...(m.d.rules && typeof m.d.rules === 'object' ? m.d.rules : {}), count: n, lv: pl.lv, to: pl.to, bestOf: pl.bestOf, speed: rk.speed ?? 0.7 } };   /* 2026-12-07：球速照真人平均分數，不信網頁送來的 */
          rankedSeatAll(planT, m.d.seats);   // 12-12：配對名單上的真人一律有座位（選位時先跳出去的人以前沒座位，回來只能看、還被扣分）
          // AI 座位由配對時挑好的 AI 帳號坐（照空位順序）：名字；記下 AI 代號 → 帳號，結算時加減分
          // 2026-12-06 使用者：AI 沒照積分該有的強度——以前用帳號固定的隱藏實力（0.6～5 隨機），現在照那一隊真人的積分換算（AI_CURVE）
          const bots = {}; rk.aiBots = new Map();
          m.d.seats.forEach((row, t) => { let j = 0; row.forEach((x, k) => { const b = x === null ? (rk.bots?.[t] || [])[j++] : null; if (b) { bots[`ai${t}${k}`] = { name: b.name, bid: b.id, lv: rk.cup ? 1 : rk.botInfo?.get(b.id)?.lv ?? pl.lv, rk: rk.botRk?.[t] || 0, prof: rk.cup ? null : cardFor(b.id) };   /* 12-30 盃賽一律最低強度，也不給長處 */   /* 2026-12-06：每個 AI 帳號有自己的能力卡（長處短處，總和不變）*/ rk.aiBots.set(`ai${t}${k}`, b.id); } }); });
          m.d.rules.bots = bots; if (rk.botRk) m.d.rules.rk = rk.botRk.slice(); m.d.rules.weak = rk.cup ? 1 : 0;   // weak（盃賽）：最弱只給沒來的位子，打到一半斷線的代打照舊（host.mjs）
          m.d.rules.cup = rk.cup ? 1 : 0;   // 12-22 盃賽才有暫停（每隊每局 2 次、15 秒）：只信伺服器   // 菜鳥程度（每隊，沒有 AI 帳號的電腦也套）
          rk.started = Date.now();
        }
        if (!rk && m.d?.rules && typeof m.d.rules === 'object' && m.d.rules.cup) m.d.rules = { ...m.d.rules, cup: 0 };   // 12-22 自訂房間不能自己開盃賽暫停
        if (!rk && !hosts.get(name)?.running) { const why = maint.roomLock(m.d && m.d.rules); if (why) { console.log('[維修]', name, '不開新的一場', why); cast(set, null, { k: 'm', t: 'srv-maint', d: { why }, f: HOST_ID }); return; } }   // 12-18 維修前打不完：不開（網頁收到 srv-maint 退回等待，不改由房主電腦裁判）
        hosts.get(name)?.stop();   // 每次開賽都用全新的一份比賽，不沿用上一場（或上一次失敗）的殘留
        const boardMap = typeof m.d?.rules?.map === 'string' ? m.d.rules.map : null;   // 12-22 詳細對戰紀錄：計分板記地圖
        const h = timed('準備比賽', () => new MatchHost((t, d) => { if (t === 'vm' && d && d.e === 'result' && canWrite()) d = { ...d, rec: 'srv' }; cast(set, null, { k: 'm', t, d, f: HOST_ID }); if (d && d.rec === 'srv') serverRecord(name, d, set, { fun: h.fun, ai: [...(h.g?.VM?.ai?.keys?.() || [])], late: h.lateLeft, subbed: h.subbed, forfeit: h.forfeitBy, byId: rk?.byId, names: h.g?.VM?.names, map: boardMap, rk: rk && !rk.cup && !rk.plan.casual ? name : null, cup: !!rk?.cup, pointLog: h.pointLog }); if (rk && !rk.reported && t === 'vm' && d && d.e === 'result') { console.log('[積分]', name, '比賽結束', JSON.stringify({ at: new Date().toISOString(), reason: h.forfeitBy ? 'forfeit' : 'score-limit', forfeit: h.forfeitBy, sc: d.sc, sets: d.sets, sec: Math.round((Date.now() - rk.started) / 1000), inRoom: [...set].filter(o => o.readyState === 1).map(o => o.meta.id), late: [...(h.lateLeft?.keys() || [])], subbed: [...(h.subbed || [])] })); rankedResult(name, rk, d, set, h.lateLeft, h.subbed, h.forfeitBy); } }, (...a) => console.log('[比賽]', name, ...a))); hosts.set(name, h);
        if (!rk) h.seatOf = new Map([...set].map(o => [o.meta.id, o.meta.player]));   // 12-24 斷線、當掉再進來時，靠帳號找回原本的代號（roomEnter）
        h.owner = me.id;   // 開賽的房主（道具模式的電腦滑倒只收他送的）
        h.onSub = (id, why) => { console.log('[積分]', name, '斷線 5 秒，電腦代打', id, why, [...set].some(o => o.readyState === 1 && o.meta.id === id) ? '連線還在' : '連線斷了'); if (rk?.cup) setTimeout(() => cupBenchFill(name), 0); };   // 12-22 盃賽：同隊有替補在觀眾席就換他上   // 中途離開怎麼記：打完時還是電腦代打才算（serverRecord），連回來就照常算
        h.onUnsub = (id, why, sec) => console.log('[積分]', name, '連回來了，換回本人', id, why, `代打 ${sec} 秒`);
        try {
          timed('開賽', () => h.start({ ...m.d, requireFrameAck: !!rk && m.d?.frameAck === 1 }));
          if (rk) for (const id of m.d.seats.flat()) if (id && ![...set].some(o => o.meta.id === id)) h.subAi(id, '開賽時不在', true);   // 開賽時不在房間的真人：先由電腦代打（不用等 5 秒暫停），回來照常換回本人
        } catch (e) {
          console.warn('[比賽] 開賽失敗', name, e && e.stack || e); h.stop(); hosts.delete(name);
          if (rk) rk.started = 0;   // 12-16：積分賽開賽失敗要能再開（以前標記留著，之後再請開賽都當成「已經開了」，比賽永遠不開）
          cast(set, null, { k: 'm', t: 'srv-fail', d: { why: String(e && e.message || e).slice(0, 200) }, f: HOST_ID });   // 叫大家這一場改回房主電腦裁判
        }
        return;
      }
      // 12-10 使用者：積分賽有人按「結束比賽」整個動不了——房主的網頁把房間退回等待，伺服器那場照打（不收 srv-stop）→ 大家卡住。
      //   還沒打完的積分賽不轉送「退回等待」（舊版網頁還有那個按鈕）；打完（rk.result）之後照常
      if (m.t === 'room-settings' && m.d?.e === 'state' && m.d.flow?.phase === 'waiting' && rankedRooms.get(name) && !rankedRooms.get(name).result && hosts.get(name)?.running) { console.log('[積分]', name, '比賽還沒打完，不理會退回等待', me.id); return; }
      if (m.t === 'room-settings' && m.d?.e === 'state') set.rs = m.d;   // 12-25 記住房主最後一次送的房間設定：只有他一個真人、當掉重開時還給他（roomEnter）
      if (m.t === 'srv-stop') {
        // 2026-11-20：積分賽只認伺服器的結果——網頁以為伺服器斷線送來的停止一律不理（以前會被停掉、網頁改在自己電腦打，比分就對不上）
        if (rankedRooms.has(name)) { console.log('[積分]', name, '不理會網頁送來的 srv-stop', me.id); return; }
        hosts.get(name)?.stop(); hosts.delete(name); return;
      }
      if (m.t === 'team-again') { againVote(name, set, ws, m.d); return; }   // 積分賽打完：跟隊友繼續／離開隊伍
      if (m.t === 'rk-quit') { rankedQuit(name, me); return; }   // 積分賽主動按「回大廳」＝棄權
      if (m.t === 'like') { rankedLike(name, set, ws, m.d); return; }
      if (m.t === 'chat' && rankedRooms.has(name)) { rankedTeamChat(name, set, ws, me, m.d); return; }   // 12-16 積分賽聊天只給隊友   // 12-16 積分賽打完點讚（只收不轉送）
      if (hosts.get(name)?.running && hosts.get(name).subbed?.has(me.id) && m.t !== 'room-match-sync') return;   /* 要比賽資料＝連回來了：交給 host.receive 換回本人 */   // 已經由電腦接手：他的位置、動作不再轉給別人（別人畫面上是電腦）
      if (m.t === 'room-match-sync' && rankedRooms.get(name)?.plan.casual && rankedRooms.get(name).quit?.has(me.id)) return;   // 12-28 一般模式自己按離開的：網頁斷線前還會要資料，不換回本人（場上會空 2 秒）
      if (m.t === 'room-match-sync' && afterAsk(ws, hosts.get(name))) return;
      if (m.t === 'st' && set.size >= ST_BATCH_MIN) relaySt(set, ws, cleanPeer(m.d));
      else if (m.t !== 'match-frame-ack') cast(set, ws, { k: 'm', t: m.t, d: m.t === 'st' ? cleanPeer(m.d) : m.d, f: me.id });
      const h = hosts.get(name); if (h && (h.running || m.t === 'room-match-sync')) h.receive(m.t, m.d, me.id);
      if (m.t === 'room-match-sync' && m.d?.stalled && h?.running && ws.bufferedAmount > 0) console.log('[比賽]', name, '收不到資料時伺服器還沒送出去的量', me.id, ws.bufferedAmount);   // 12-10 查手機下行卡住：是伺服器塞住還是路上掉包
    }
  }));
  ws.on('close', (code) => {
    set.delete(ws);
    const me = ws.meta;
    if (!me.w && !me.replaced && code !== 1000) set.dropAt = Date.now();   // 不是自己按離開（1000）：網路斷了、當掉、重新整理或關掉網頁（4010）
    if (me.w) { if (!hasPlayers(set)) roomGone(name, set, rk); else if (rk?.cup?.bench?.some(t => t.some(x => x.player === me.player))) cupBenchList(name); return; }   // 觀眾走了：不用通知誰（替補離開觀眾席：更新替補名單）
    if (rankedRooms.get(name) && hosts.get(name)?.running && !me.replaced) { const g = hosts.get(name).g; console.log('[積分]', name, '比賽中斷線', me.id, code, JSON.stringify({ at: new Date().toISOString(), sc: g.VM.sc, ph: g.VM.phase, buf: ws.bufferedAmount })); }   // buf：還卡在伺服器沒送出去的資料（查手機下行卡住）
    leftMidMatch(name, set, me);
    { const rk2 = rankedRooms.get(name); if (rk2?.result && me.id) againCheck(name, set, rk2, againTeam(rk2, me.id)); }   // 還沒選就離開：同隊其他人都選好了就不用再等
    if (me.d && !me.replaced && ![...set].some(o => o.meta.id === me.id)) cast(set, ws, { k: 'p', a: 'leave', id: me.id, d: {} });
    if (!me.replaced && hosts.get(name)?.frameAcks?.has(me.id)) hosts.get(name).frameAcks.set(me.id, -Infinity);
    if (!hasPlayers(set)) roomGone(name, set, rk);
  });
}
// 12-26 打完了還來問「這場在嗎」（剛回來的人、藏在背景一直問的網頁）：結算只給問的人；同一條連線前 3 次馬上回，之後 30 秒最多一次。
//   以前每問一次就整間房都重送一份、寫一行紀錄（12-25 有網頁每 2 秒問一次、問了一個多小時），超過一小時還會再去資料庫記一次戰績。回 true＝已經處理
function afterAsk(ws, h) {
  if (!h || h.running || !h.result) return false;
  const me = ws.meta, now = Date.now(), A = me.after?.h === h ? me.after : (me.after = { h, n: 0, at: 0 });
  if (A.n >= 3 && now - A.at < 30000) return true;
  A.n++; A.at = now;
  const rec = canWrite(), say = (t, d) => { try { ws.send(JSON.stringify({ k: 'm', t, d, f: HOST_ID })); } catch (_) { /* ignore */ } };
  say('vm', rec ? { ...h.result, rec: 'srv' } : h.result);
  if (rec) say('match-reward', { id: h.result.id, ok: true, r: { dup: true } });   // 告訴網頁這場已經記過
  return true;
}
// 房裡還有沒有球員（觀眾不算）
const hasPlayers = set => [...set].some(o => !o.meta?.w);
// 球員都走了：積分賽、盃賽還在跑等 1 分鐘（可能連回來）再收；收的時候觀眾也請出去
// 12-25 自訂房間打到一半，最後一個人是網路斷了、當掉（不是自己按離開）→ 比賽停在原地留 20 秒，回來接著打；沒回來就收掉
const GONE_MS = 20000;
function roomGone(name, set, rk) {
  const h = hosts.get(name);
  if (rooms.get(name) !== set) return;
  if (rk?.cup && !rk.started && !rk.cancelled && !rk.result && set.size) return;   // 12-25 盃賽還沒開打、只剩觀眾（主辦在看）：房間留著等人，不把觀眾請出去
  const cleanup = () => {
    set.goneT = null;
    if (rooms.get(name) !== set || hosts.get(name) !== h) return;
    if (hasPlayers(set)) { if (h?.hold) { h.stop(); hosts.delete(name); console.log('[房間]', name, '打球的人沒回來，收掉那場'); } return; }   // 這段時間進來的是別人：房間留著，只收比賽
    for (const o of [...set]) { try { o.close(4004, 'match closed'); } catch (_) { /* ignore */ } }
    if (rk?.plan.casual && !rk.result && h?.g?.MREC?.id) { const M = h.g.MREC, done = new Set(); for (const [id, player] of rk.byId) partialFromResult(name, { id: M.id, sec: Math.round((Date.now() - M.t0) / 1000), perf: M.pf }, id, player, done, '一般模式人都走光'); }   // 12-28 沒打完也記已經做到的成就
    rooms.delete(name); h?.stop(); hosts.delete(name);
    if (rk?.cup && rk.started && !rk.result && !rk.cancelled) { rk.started = 0; rk.go = 0; rk.goFf = ''; rk.fresh = new Set(rk.quit || []); console.log('[盃賽]', name, '打到一半人都走光，收掉那場，等主辦決定'); }   // 12-25 當作沒開打：主辦會收到通知，回來的人也能重新開打
  };
  const keep = !h?.running ? 0 : rk ? (h.frameAcks ? 60000 : 0) : Math.max(0, (set.dropAt || 0) + GONE_MS - Date.now());
  clearTimeout(set.goneT); set.goneT = null;   // 斷、回、又斷：只認最後一次，不讓前一次的時間到提早收掉
  if (!keep) return cleanup();
  if (!rk && !h.hold && !matchDecided(h.g.VM)) { h.rest(); console.log('[房間]', name, '沒有人了，比賽先停住，最多留', Math.ceil(keep / 1000), '秒'); }
  set.goneT = setTimeout(cleanup, keep); set.goneT.unref();
}
// 12-18 盃賽觀眾要開賽資料（剛進來、或收不到畫面）：只回給他一個人（不像球員的同步要求會讓伺服器重送給全房），2 秒最多一次
function watchSync(name, ws) {
  const now = Date.now(), me = ws.meta; if (now - (me.syncAt || 0) < 2000) return; me.syncAt = now;
  const h = hosts.get(name), VM = h?.g?.VM, out = d => { try { ws.send(JSON.stringify({ k: 'm', t: 'vm', d, f: HOST_ID })); } catch (_) { /* ignore */ } };
  if (h?.result) { out(h.result); return; }
  if (VM?.on && VM.startData) { out(VM.startData); h.g.NET.forceSt = true; if (VM.wire) VM.wire.dirty = true; }   // 下一格送完整狀態（全房一格，很小）
}

// 使用者 2026-11-19：比賽打到一半離開（伺服器裁判的比賽），這場已經做到的成就照算（不給經驗、金幣、勝敗）
function leftMidMatch(name, set, me) {
  const h = hosts.get(name); if (!h || !h.running || !me || me.replaced || !me.player) return;
  if ([...set].some(o => o.meta.id === me.id)) return;   /* 同一個人還有別的連線在房間裡 */
  if (h.subbed?.has(me.id)) return;   /* 已經由電腦接手，那時就記過了 */
  const g = h.g, M = g.MREC;
  if (!M || !M.id || g.VM.phase === 'over' || !g.VM.team?.some(t => t.includes(me.id))) return;
  // 2026-12-09 使用者：最後一分打完、結算還沒送出（等 3 秒多、播精華）就離開的人沒有結算 → 比賽已經分出勝負就不算中離，送結算時照樣替他記（serverRecord／rankedResult 的 late）
  if (matchDecided(g.VM)) { (h.lateLeft ||= new Map()).set(me.id, me.player); console.log('[戰績] 分出勝負後離開，結算照記', name, me.id); return; }
  if (h.frameAcks) return;   /* 2026-12-10 積分賽：斷線可以連回來（5 秒電腦代打）→ 打完時還是電腦代打才記中途離開（serverRecord） */
  const perf = M.pf[me.id]; if (!perf) return;
  h.leftDone = h.leftDone || new Set(); if (h.leftDone.has(me.id)) return; h.leftDone.add(me.id);
  recordPartial(me.player, (M.id + ':left').slice(-64), Math.round((Date.now() - M.t0) / 1000), { ...perf })
    .then(r => { if (r) console.log('[成就] 中途離開照算', name, JSON.stringify(r)); }).catch(e => console.warn('[成就] 中途離開記錄失敗', e.message));
}

// 中途離開的人只記已經做到的成就（不給經驗、金幣、勝敗）：打完時還是電腦代打的人、積分賽棄權那一隊（棄權的人和他的隊友）
// 12-12 使用者「提前跳 game、對方繼續打、被電腦接管，回來卻不能接手只能站旁邊看，電腦輸了還被扣分」：
//   選位時先離開房間的人，房主送來的座位沒有他 → 那格直接給電腦，伺服器不知道那是他的位置（不能換回本人），結算卻照配對名單算他輸
//   → 配對名單（planT）上的真人沒在座位裡，就放回自己隊上（優先配對時的位置，被占就第一個空位）
function rankedSeatAll(planT, seats) {
  const seated = new Set(seats.flat().filter(Boolean));
  planT.forEach((row, t) => row.forEach((id, k) => {
    if (!id || seated.has(id)) return;
    const j = seats[t][k] === null ? k : seats[t].indexOf(null);
    if (j >= 0) { seats[t][j] = id; seated.add(id); }
  }));
  return seats;
}
function partialFromResult(name, d, id, player, done, why) {
  if (!player || !/^[0-9a-f-]{36}$/i.test(player) || done.has(player) || !d.id) return; done.add(player);
  const perf = d.perf?.[id]; if (!perf) return;
  recordPartial(player, (d.id + ':left').slice(-64), Math.max(0, d.sec | 0), { ...perf })
    .then(r => { if (r) console.log('[成就]', why, '照算', name, id, JSON.stringify(r)); }).catch(e => console.warn('[成就]', why, '記錄失敗', e.message));
}

// 2026-12-09 使用者：積分賽打完可以跟上一場的隊友繼續配對、或離開隊伍。
//   結算面板按「跟隊友繼續」／「離開隊伍」送 team-again { go }；同隊還在房間的真人都選好（或結算後 30 秒）就決定：
//   選繼續的 2 人以上組成一隊（隊長是原本的隊長或第一個按的），通知他們回大廳（隊長那邊自動開始配對）；按離開的移出隊伍
const AGAIN_MS = 30000;
const modeOf = rk => rk.plan.casual ? '4v4' : rk.plan.count === 2 ? '2v2' : '6v6';   // 盃賽的 3、4 人制照舊用 6 對 6 的隊伍
function againTeam(rk, id) { const i = rk.plan.picks.indexOf(id); return i < 0 ? -1 : i < rk.plan.count ? 0 : 1; }
function againHumans(rk, t) { return rk.plan.picks.slice(t * rk.plan.count, (t + 1) * rk.plan.count).filter(Boolean); }
function againVote(name, set, ws, d) {
  const rk = rankedRooms.get(name), id = ws.meta?.id; if (!rk || !id || rk.cup) return;   // 盃賽打完沒有「再一起打」
  const t = againTeam(rk, id); if (t < 0) return;
  const A = rk.again ||= { votes: new Map(), done: [false, false] };
  if (A.done[t]) { if (d && d.go && !A.votes.has(id)) ws.send(JSON.stringify({ k: 'm', t: 'team-again-go', d: { party: false, leader: false, late: true, mode: modeOf(rk) }, f: HOST_ID })); return; }   // 12-11：已經決定了才選（或重送）→ 馬上回他，不讓他一直等
  if (A.votes.has(id)) { ws.send(JSON.stringify({ k: 'm', t: 'team-again', d: { votes: Object.fromEntries(A.votes) }, f: HOST_ID })); return; }   // 重送的：再告訴他一次大家的選擇（他那邊沒收到）
  A.votes.set(id, !!(d && d.go));
  cast(set, null, { k: 'm', t: 'team-again', d: { votes: Object.fromEntries(A.votes) }, f: HOST_ID });
  againCheck(name, set, rk, t);
}
function againCheck(name, set, rk, t) {
  if (t < 0 || !rk.result) return;
  const A = rk.again ||= { votes: new Map(), done: [false, false] }; if (A.done[t]) return;
  const subbed = hosts.get(name)?.subbed, here = id => !subbed?.has(id) && [...set].some(o => o.readyState === 1 && o.meta.id === id);
  if (againBoth(rk)) { if ([0, 1].every(k => againHumans(rk, k).filter(here).every(id => A.votes.has(id)))) againFinish(name, set, rk); return; }   // 兩邊都有真人：等全部真人都選好
  if (againHumans(rk, t).filter(here).every(id => A.votes.has(id))) againResolve(name, set, rk, t);
}
// 2026-12-16 使用者「常有人問有沒有人要一起玩卻找不到人」→ 跟真人打完可以「再一起打一場」：
//   兩邊都有真人時，按鈕改成「再一起打一場」，兩邊都有人按 → 直接開一場新的積分賽、原班人馬原本那邊（沒按的位置補電腦），不用重新排隊；
//   只有一邊有人按 → 跟以前一樣「跟隊友繼續配對」（2 人以上組隊回大廳排隊）
// 12-18 使用者「對手是真人也不會要跟對手再一場」：只看隊友要不要繼續，兩邊各自決定；開新的一場（againFinish 下半段、rk.rematch）的程式先留著，不會再走到
const againBoth = () => false;
function againFinish(name, set, rk) {
  if (!againBoth(rk)) { for (const t of [0, 1]) againResolve(name, set, rk, t); return; }
  const A = rk.again ||= { votes: new Map(), done: [false, false] }; if (A.done[0] && A.done[1]) return;
  const subbed = hosts.get(name)?.subbed, wsOf = id => [...set].find(o => o.readyState === 1 && o.meta.id === id);
  const yes = [0, 1].map(t => againHumans(rk, t).filter(id => A.votes.get(id) && !subbed?.has(id) && wsOf(id)));
  if (!yes[0].length || !yes[1].length || A.done[0] || A.done[1]) { for (const t of [0, 1]) againResolve(name, set, rk, t); return; }
  A.done = [true, true];
  const n = rk.plan.count, mode = modeOf(rk);
  for (const t of [0, 1]) for (const id of againHumans(rk, t)) if (A.votes.get(id) === false) { const pl = rk.byId.get(id); if (pl) parties.drop(pl); }
  const teams = yes.map(ids => ids.map(id => {
    const player = rk.byId.get(id), ws = wsOf(id), was = rk.plan.roster?.[rk.plan.picks.indexOf(id)] || {}, rv = ratingOf(player, mode) || was;   // 積分用這場打完的（大廳連線記著）
    return { player, name: rk.plan.names?.[id] || ws?.meta.name || '球友', title: was.title || '', rating: Number.isFinite(rv.rating) ? rv.rating : 500, placed: rv.placed || 0, wins: rv.wins || 0, tier: rv.tier || null };
  }));
  const all = teams.flat(), avg = all.reduce((v, p) => v + p.rating, 0) / all.length;
  let room = null;
  try { room = openRankedRoom({ mode, n, teams, keys: [], lv: aiLevelFor(avg), ai: [n - teams[0].length, n - teams[1].length], rematch: true }); } catch (e) { console.warn('[積分] 再一起打開房失敗', name, e && e.message); }
  console.log('[積分]', name, '再一起打一場', JSON.stringify({ yes: yes.map(x => x.length), ok: !!room }));
  for (const [t, ids] of yes.entries()) ids.forEach((id, i) => { const ws = wsOf(id), player = teams[t][i].player; if (ws) ws.send(JSON.stringify({ k: 'm', t: 'team-again-go', d: room ? { mode, rematch: room.forPlayer(player) } : { party: false, leader: false, mode, fail: 1 }, f: HOST_ID })); });
}
function againResolve(name, set, rk, t) {
  const A = rk.again ||= { votes: new Map(), done: [false, false] }; if (A.done[t]) return; A.done[t] = true;
  const humans = againHumans(rk, t), mode = modeOf(rk), subbed = hosts.get(name)?.subbed;
  const wsOf = id => [...set].find(o => o.readyState === 1 && o.meta.id === id);
  const go = [...A.votes].filter(([id, v]) => v && humans.includes(id) && !subbed?.has(id) && wsOf(id)).map(([id]) => id);
  for (const id of humans) if (A.votes.get(id) === false) { const pl = rk.byId.get(id); if (pl) parties.drop(pl); }   // 只有按「離開隊伍」的才移出；沒選就關掉的照原本
  const list = go.map(id => ({ player: rk.byId.get(id), id, name: rk.plan.names?.[id] || wsOf(id)?.meta.name || '球友' })).filter(x => x.player);
  const lead = list.find(x => parties.partyOf(x.player)?.leader === x.player);   // 原本就是隊長的留著當隊長
  if (lead) list.splice(list.indexOf(lead), 1), list.unshift(lead);
  const party = list.length >= 2 ? parties.formTeam(list, mode) : null;
  console.log('[積分]', name, '跟隊友繼續', t, JSON.stringify({ go, party: !!party }));
  for (const x of list) { const ws = wsOf(x.id); if (ws) ws.send(JSON.stringify({ k: 'm', t: 'team-again-go', d: { party: !!party, leader: !!party && party.leader === x.player, mode }, f: HOST_ID })); }
}

// 2026-12-10 使用者：關掉網頁還回來要可以連回比賽 → 進大廳時，他還有沒打完的積分賽（而且人不在場上），把進場資料給大廳（跟配對成功 mm-found 一樣）
function rankedActiveFor(ws) {
  const pl = ws.meta?.player; if (!pl) return;
  for (const [code, rk] of rankedRooms) {
    if (rk.cancelled) continue;   // 12-24 主辦重打、改判關掉的房間：不要帶回去
    const h = hosts.get(code); if (!h?.running || h.forfeitBy || !h.g?.VM?.on || h.g.VM.phase === 'over') continue;
    const id = [...rk.byId].find(([, p]) => p === pl)?.[0]; if (!id) continue;
    if (rk.quit?.has(id)) continue;   // 12-17 盃賽自己按離開的：不硬拉回去（大廳比賽卡按「回到比賽」才回去，cupEnter）
    if ([...(rooms.get(code) || [])].some(o => o.readyState === 1 && o.meta?.id === id && !o.meta.replaced)) continue;   // 已經在比賽裡
    const { ids, ...pub } = rk.plan, n = rk.plan.count;
    console.log('[積分]', code, '大廳帶回比賽', id);
    L.send(ws, { k: 'rk-active', room: code, mode: `${n}v${n}`, me: id, plan: pub });
    return;
  }
}

// 12-26 主辦判定、棄賽、取消的那一刻不在比賽裡的人（斷線、關掉網頁、已經回大廳）：在大廳跟他說那場怎麼結束的（js/cup.js overBar）。
//   剛斷線的人伺服器會以為他還在，所以每次連上大廳都送，看過的由網頁記住不再跳；只說他在這場盃賽最近的那一場（已經有下一場就不說），一小時內
const OVER_MAX = 60 * 60e3;
function cupOverFor(ws) {
  const pl = ws.meta?.player; if (!pl) return;
  let x = null; for (const [code, rk] of rankedRooms) if (rk.cup && [...rk.byId.values()].includes(pl)) x = [code, rk];
  if (!x?.[1].cancelled || Date.now() - x[1].started > OVER_MAX) return;
  L.send(ws, { k: 'cup', e: 'over', cup: { id: x[1].cup.id, name: x[1].cup.name }, room: x[0], round: x[1].plan.cup?.round, why: x[1].why });
}

// 12-16 使用者「有人最後五分才進到遊戲裡面」「是配對畫面」：配對成功 mm-found 只送一次，那一刻大廳連線不穩就漏收，畫面一直停在配對中、電腦一直代打；
//   rk-active 也只在連上大廳時問一次、而且要已經開打 → 每 3 秒補送：還沒打完的積分賽、配到了卻從來沒進過房間的真人、人在大廳
//   （還沒開打送 mm-found、開打了送 rk-active）。配到後 6 秒才開始（正常換頁的時間）、15 分鐘內；進過場又自己離開的不硬拉，照舊連上大廳時問一次
const NUDGE_WAIT = 6000, NUDGE_MAX = 15 * 60e3;
function rankedNudge(t = Date.now()) {
  for (const [code, rk] of rankedRooms) {
    if (rk.result || rk.cancelled || t - rk.at < NUDGE_WAIT || (t - rk.at > NUDGE_MAX && !(rk.cup && !rk.started))) continue;   // 12-25 盃賽還沒開打會一直等主辦決定：晚回大廳的人照樣帶進場；cancelled：12-18 再一起打取消的不再拉人進去
    const h = hosts.get(code), run = !!(h?.running && h.g?.VM?.on);
    if (h?.forfeitBy || (run && h.g.VM.phase === 'over')) continue;
    const { ids, ...pub } = rk.plan, n = pub.count, mode = `${n}v${n}`;
    for (const [id, pl] of rk.byId) {
      if ((rk.fresh || rk.came)?.has(id)) continue;   // 12-25 fresh＝盃賽打到一半人走光、重新開之後又進來過的（和自己按離開的）：其他人回到大廳照樣帶進場；came 不清，拿獎盃要算上場過的人
      const lob = L.sockets().filter(ws => ws.meta.player === pl && ws.meta.name); if (!lob.length) continue;
      const nd = rk.nudge || (rk.nudge = new Map()), c = (nd.get(id) || 0) + 1; nd.set(id, c);
      if (c === 1 || c % 20 === 0) console.log('[積分]', code, '補送進場通知', id, run ? '開打中' : '還沒開打', c);
      for (const ws of lob) L.send(ws, run ? { k: 'rk-active', room: code, mode, me: id, plan: pub } : { k: 'mm-found', room: code, mode, me: id, host: id === rk.plan.host, plan: pub });
    }
  }
}
setInterval(() => { try { rankedNudge(); } catch (e) { console.warn('[積分] 補送進場通知失敗', e && e.message); } }, 3000).unref();

// 12-16 使用者「要，加自動寄信通知」（21:42～21:59 正式站比賽頁壞掉，積分賽配到了全部卡 0%、17 分鐘沒人發現）：
//   最近 10 分鐘配到、已經超過 2 分鐘的積分賽，至少 2 場沒開打、而且沒開打的比開打的多 → console.error 一則警報
//   → err-log.mjs 送到 /api/log → 新的一種錯誤會寄信給管理員。訊息帶「幾時」，同一小時算同一種（不會每 30 秒一封），換小時再壞會再寄
const STUCK_AFTER = 120e3, STUCK_WINDOW = 10 * 60e3, STUCK_GAP = 30 * 60e3;
let stuckAlertAt = 0;
function rankedStuckCheck(t = Date.now(), alert = (msg, info) => console.error(msg, info)) {
  if (t - stuckAlertAt < STUCK_GAP) return null;
  const stuck = [], ok = [];
  for (const [code, rk] of rankedRooms) {
    const age = t - rk.at;
    if (age < STUCK_AFTER || age > STUCK_WINDOW || rk.result) continue;
    const h = hosts.get(code);
    (h?.running || h?.forfeitBy ? ok : stuck).push(code);
  }
  if (stuck.length < 2 || stuck.length <= ok.length) return null;
  stuckAlertAt = t;
  const hr = new Date(t + 8 * 3600e3).getUTCHours();
  const info = { stuck: stuck.length, started: ok.length, rooms: stuck.slice(0, 6) };
  alert(`[警報] 積分賽配到了卻沒開打（${hr} 時）`, JSON.stringify(info));
  return info;
}
setInterval(() => { try { rankedStuckCheck(); } catch (e) { console.warn('[積分] 沒開打檢查失敗', e && e.message); } }, 30e3).unref();

// 12-16 使用者「結束後可以幫隊友或對手點讚、累積讚數看人氣」：打完以後、不能點自己、電腦不能點；寫 Supabase 後更新他在大廳的讚數（名條）
// 12-22 使用者「讚是每個模式都可以按但是 一天只能對一個人按一次」「對同一個人只能按一次」：積分賽、盃賽、自訂房間、娛樂打完都收；同一個人一天一次（資料庫 like_give_day）
//   先問資料庫再回：有算才廣播 like-ok；今天讚過（no:'today'）、有一方沒登入（no:'login'）只回給按的人（舊網頁不認得 no，所以不廣播）；資料庫失敗不回（網頁 6 秒後叫他再按）
//   自訂房間沒有配對名單：兩個人都要在這場的隊伍名單（result.team）裡，帳號一律用伺服器自己記的連線帳號（meta.player），不信網頁送來的
function rankedLike(name, set, ws, d) {
  const me = ws.meta, rk = rankedRooms.get(name), to = d && typeof d.to === 'string' ? d.to.slice(0, 40) : '';
  if (!me || !to || to === me.id) return;
  let room, giver, receiver, match;
  if (rk) {
    if (!rk.result) return;
    room = rk; giver = rk.byId.get(me.id); receiver = rk.byId.get(to); match = name + ':' + rk.started;
    if (!giver || !receiver) return;   // 不是這場的人、電腦
  } else {
    const h = hosts.get(name), res = h?.result;
    if (!res || me.w) return;
    const played = new Set((Array.isArray(res.team) ? res.team.flat() : []).filter(x => typeof x === 'string'));
    const peer = [...set].find(o => o.readyState === 1 && o.meta?.id === to && !o.meta.w);
    if (!played.has(me.id) || !played.has(to) || !peer) return;   // 沒上場、電腦、已經離開房間
    room = h; giver = me.player; receiver = peer.meta.player; match = ('room:' + name + ':' + (res.id || '')).slice(0, 80);
  }
  const reply = no => { try { ws.send(JSON.stringify({ k: 'm', t: 'like-ok', d: { from: me.id, to, no }, f: HOST_ID })); } catch (_) { /* ignore */ } };
  if (!LIKE_UUID.test(giver || '') || !LIKE_UUID.test(receiver || '')) { reply('login'); return; }
  if (giver === receiver) return;
  const likes = room.likes || (room.likes = new Set()), key = me.id + '>' + to;
  if (likes.has(key) || likes.size >= 200) return; likes.add(key);
  giveLikeDay(match, giver, receiver).then(r => {
    if (!r) { likes.delete(key); return; }   // 資料庫失敗：可以再按
    if (!r.ok) { reply('today'); return; }
    cast(set, null, { k: 'm', t: 'like-ok', d: { from: me.id, to }, f: HOST_ID });
    const n = r.likes; if (!Number.isFinite(n)) return;
    likeCacheSet(receiver, n);
    for (const o of L.sockets()) if (o.meta.player === receiver) { o.meta.likes = n; L.send(o, { k: 'likes', likes: n }); }
    parties.refresh(receiver);
  }).catch(e => { likes.delete(key); console.warn('[點讚] 寫入失敗', name, e && e.message); });
}
const LIKE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 2026-12-10 使用者：積分賽主動按「回大廳」提早離開＝棄權：他那隊直接輸、比賽馬上結束結算；他扣分（算中離），隊友不算輸贏、積分不動，對手算贏
function rankedQuit(name, me) {
  const rk = rankedRooms.get(name), h = hosts.get(name);
  if (!rk || !h?.running || !me?.id || !rk.byId.has(me.id) || h.subbed?.has(me.id) || matchDecided(h.g.VM)) return;
  if (rk.cup) { console.log('[盃賽]', name, '主動離開，電腦代打', me.id); (rk.quit ||= new Set()).add(me.id); h.subAi(me.id, '自己離開'); return; }   // 12-17 盃賽：一個人離開不害整隊輸，電腦代打；從大廳比賽卡可以回來
  if (rk.plan.casual) { console.log('[一般]', name, '主動離開，電腦代打', me.id); (rk.quit ||= new Set()).add(me.id); h.subAi(me.id, '自己離開'); return; }   // 12-28 一般模式：一個人離開，其他人照打
  console.log('[積分]', name, '主動離開＝棄權', me.id);
  h.forfeit(me.id);
}

// 比賽是不是已經分出勝負（最後一分打完、還沒送結算的那幾秒）：照 engine/rules.js scorePoint 判斷結束的規則
function matchDecided(VM) {
  if (!VM || VM.phase === 'rally' || !Array.isArray(VM.sc)) return false;
  if (VM.six || VM.bestOf > 1) return Array.isArray(VM.sets) && Math.max(...VM.sets) >= Math.ceil((VM.bestOf || 1) / 2);
  const [a, b] = VM.sc, hi = Math.max(a, b), to = VM.to || 25;
  return hi >= to && Math.abs(a - b) >= 2;   // 12-21 跟 engine/rules.js 一致：Deuce 打到贏 2 分（424cf0c 漏改這裡，以前 17:16 有人離開會被當成已分出勝負）
}

// 12-05 資安：伺服器裁判打完，由伺服器替房間裡每位真人記戰績（經驗、金幣），結果只私下傳給本人（網頁收到 rec:'srv' 就不自己記）
const recorded = new Map();   // 比賽 id → 時間：同一場重播結算時不要再記一次
setInterval(() => { const t = Date.now(); for (const [k, at] of recorded) if (t - at > 3600000) recorded.delete(k); }, 600000).unref();
function serverRecord(name, d, set, ctx = null) {
  if (recorded.has(d.id)) { for (const ws of set) if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'm', t: 'match-reward', d: { id: d.id, ok: true, r: { dup: true } }, f: HOST_ID })); return; }   /* 重播結算：告訴網頁這場已經記過 */
  recorded.set(d.id, Date.now());
  saveMatchBoard(d.id, boardFor(d, ctx || {}));   // 12-22 詳細對戰紀錄：一場存一份全場計分板＋逐分紀錄（supabase/072；失敗不影響戰績）
  const partial = new Set();
  for (const ws of set) {
    const me = ws.meta; if (!me || me.w || me.replaced || !/^[0-9a-f-]{36}$/i.test(me.player || '')) continue;
    if (ctx?.subbed?.has(me.id)) continue;   // 打完時還是電腦代打＝中途離開（下面記）
    if (ctx?.forfeit && Array.isArray(d.team?.[ctx.forfeit.team]) && d.team[ctx.forfeit.team].includes(me.id)) { partialFromResult(name, d, me.id, me.player, partial, me.id === ctx.forfeit.id ? '棄權' : '隊友棄權'); continue; }   // 棄權那一隊：不算輸贏
    const args = recordFor(d, me.id, ctx); if (!args) continue;
    recordMatchFor(me.player, args)
      .then(r => { if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'm', t: 'match-reward', d: { id: d.id, ok: true, r }, f: HOST_ID })); })
      .catch(e => { console.warn('[戰績] 記錄失敗', name, e.message); if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'm', t: 'match-reward', d: { id: d.id, ok: false, why: /daily/.test(e.message) ? 'daily' : 'fail' }, f: HOST_ID })); });
  }
  const here = new Set([...set].filter(ws => !ws.meta?.w).map(ws => ws.meta?.player).filter(Boolean));
  for (const id of ctx?.subbed || []) if (!(ctx.late?.has(id) && !here.has(ctx.late.get(id)))) /* 分出勝負後才離開的下面整場記，不要同一秒送兩筆（資料庫來不及合併，次數會多算一次） */ partialFromResult(name, d, id, [...set].find(o => o.meta?.id === id)?.meta.player || ctx.byId?.get(id), partial, '電腦代打到最後');
  // 分出勝負後、結算送出前離開的人（leftMidMatch 記下的）：人不在也照記，下次進遊戲看得到經驗、金幣、勝場
  for (const [id, player] of ctx?.late || []) {
    if (here.has(player) || !/^[0-9a-f-]{36}$/i.test(player || '')) continue; here.add(player);
    const args = recordFor(d, id, ctx); if (!args) continue;
    recordMatchFor(player, args).then(() => console.log('[戰績] 先離開的玩家已記', name, id)).catch(e => console.warn('[戰績] 先離開的玩家記錄失敗', name, e.message));
  }
}

// ---- 大廳：照 rt-worker/src/lobby.js 搬過來（資料存在 lobby.json）
const TTL = 30000;
const STATES = ['大廳中', '房間中', '比賽中', '練習中', '匹配中'];   // 匹配中：2026-12-02 使用者要求，配對時名單顯示
const clean = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/g, '').trim() : '';
const random = () => crypto.randomBytes(16).toString('hex').toUpperCase();
// 12-11 使用者「我這隻帳號發的訊息要比較顯眼」：管理員帳號（Supabase 使用者編號，/etc/volleycourt/secrets.env 的 VOLLEY_ADMINS，逗號分隔）
//   發的大廳留言帶 gm:1，網頁畫成顯眼樣式；看的是驗證過的帳號（不是暱稱），別人改一樣的暱稱也冒充不了
const ADMINS = new Set(String(process.env.VOLLEY_ADMINS || '').split(',').map(s => s.trim()).filter(Boolean));
// 12-18 維修鎖：/etc/volleycourt/maint.json {"at":"…+08:00"}（每 15 秒重讀；時間過了自動失效）。積分賽前 20 分鐘停、自訂房照設定算打不打得完；大廳倒數跟著伺服器的時間
const maint = createMaint({ onChange: m => { console.log('[維修]', JSON.stringify(m)); L.cast({ k: 'maint', maint: m }); } });
// 12-28 4 對 4 一般模式的開關：/etc/volleycourt/four.json {"on":false}＝關（每 15 秒重讀，不用重開；沒有這個檔＝開；檔案寫壞＝關，會留紀錄）。關掉：大廳入口收起來、排隊中的取消、不開新場；打到一半的照樣打完
const four = { on: true }, FOUR_FILE = process.env.FOUR_FILE || '/etc/volleycourt/four.json', fourOff = mode => isCasual(mode) && !four.on ? '4 對 4 暫時關閉' : null;
function loadFour() {
  let on = true, bad = ''; try { on = JSON.parse(fs.readFileSync(FOUR_FILE, 'utf8')).on !== false; } catch (e) { if (e.code !== 'ENOENT') { on = false; bad = e.message; } }
  if (bad && bad !== four.bad) console.warn('[一般] four.json 讀不懂，先當作關', bad); four.bad = bad;
  if (on === four.on) return; four.on = on; console.log('[一般] 4 對 4', on ? '開' : '關');
  L.castState();
}
setTimeout(loadFour, 0); setInterval(loadFour, 15e3).unref();
const hash = (salt, password) => crypto.createHash('sha256').update(salt + ':' + password).digest('hex');
const L = {
  data: (() => { try { return JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (_) { return { next: 101, rooms: [], chats: [] }; } })(),
  socks: new Set(), alarm: 0,
  sockets() { return [...this.socks].filter(ws => ws.readyState === 1 && !ws.meta.closed); },
  send(ws, data) { try { ws.send(JSON.stringify(data)); } catch (_) { /* ignore */ } },
  raw(ws, s) { try { ws.send(s); } catch (_) { /* ignore */ } },
  cast(data) { const s = JSON.stringify(data); for (const ws of this.sockets()) this.raw(ws, s); },   /* 12-07 容量：同一則只轉一次文字，不是每人各轉一次 */
  // 2026-12-02 使用者：大廳看大家一直上線下線——換頁（大廳↔比賽）時舊連線先斷、新連線後到。斷線後 10 秒內仍列在名單（同一個人只列一次）
  players() {
    const now = Date.now(), by = new Map();
    for (const p of this.sockets().map(ws => ws.meta)) if (p.name) by.set(p.player || p.id, p);
    for (const [k, g] of this.gone || []) { if (g.until < now) this.gone.delete(k); else if (!by.has(k)) by.set(k, g.meta); }
    return [...by.values()].map(({ id, name, status, no }) => ({ id, name, status, no }));
  },
  ownerOnline(r) { return this.sockets().some(ws => { const p = ws.meta; return p.id === r.host && p.token === r.hostToken && p.no === r.no; }); },
  publicRooms() {
    return this.data.rooms.filter(r => !r.hidden && Date.now() - r.lastBeat < TTL).map(r => ({
      no: r.no, name: r.name, mode: r.mode, locked: !!r.passwordHash, count: r.count, max: 20,
      status: r.status, hostName: r.hostName, latency: r.latency,   /* 12-07：lastBeat 網頁沒用到，拿掉後房主每 10 秒回報不會讓房間列表整份重送 */
    }));
  },
  // 12-15 手機監控頁回留言（/ops/chat）：跟管理員在遊戲裡打字一樣，一般留言照常過濾、「/公告 內容」發全模式公告；每秒最多一則
  opsChat(text, name, now) {
    if (!text || [...text].length > 200) return { error: '留言需為 1～200 字' };
    if (now - (this.opsAt || 0) < 1000) return { error: '留言太頻繁，每秒最多一則' };
    this.opsAt = now; this.freshWeek(now);
    const nt = text.match(/^[\/／]公告\s*([\s\S]*)$/);
    if (nt) {
      const body = nt[1].trim(); if (!body || [...body].length > 120) return { error: '公告需為 1～120 字' };
      this.data.notice = { text: body, at: now };
      const chat = { id: 'ops', name, text: '【公告】' + body, at: now, gm: 1 }; this.data.chats.push(chat); this.data.chats = this.data.chats.slice(-50);
      this.save(); this.cast({ k: 'chat', chat }); this.cast({ k: 'notice', notice: this.data.notice }); return { ok: true, notice: true };
    }
    const chat = { id: 'ops', name, text: maskText(text), at: now, gm: 1 }; this.data.chats.push(chat); this.data.chats = this.data.chats.slice(-50);
    this.save(); this.cast({ k: 'chat', chat }); return { ok: true };
  },
  // 大廳聊天每週清空（台灣時間禮拜日 00:00）：跨週就丟掉上週留言，在線玩家重送一次 state 讓列表也清空
  castState() { this.cast({ k: 'state', players: this.players(), rooms: this.publicRooms(), chats: this.data.chats, dm: 1, lfg: 1, cr: 1, ct: 1, cz: 1, c4: four.on ? 1 : 0 }); },
  freshWeek(now = Date.now()) {
    if (!pruneChats(this.data, now)) return false;
    this.save(); this.castState();
    return true;
  },
  weekly() {
    clearTimeout(this.weekT);
    this.weekT = setTimeout(() => this.weekly(), Math.max(1000, nextChatWeek(Date.now()) - Date.now() + 50));
    this.freshWeek();
  },
  // 12-07 容量（500 人）：以前每有人動一下，整份名單＋房間就送給大廳每個人（人數平方）。
  //   現在 0.25 秒內的變動合併成一次；新版網頁（連線帶 pd=1）只收有變的那幾筆（pl／rl），舊版網頁照舊收整份
  publish() { if (!this.pubT) this.pubT = setTimeout(() => timed('大廳名單', () => this.flush()), 250); },
  flush() {
    this.pubT = 0;
    const socks = this.sockets(), diff = (list, key, last) => {
      const now = new Map(list.map(x => [x[key], JSON.stringify(x)])), up = [], rm = [];
      for (const [k, s] of now) if (last.get(k) !== s) up.push(s);
      for (const k of last.keys()) if (!now.has(k)) rm.push(k);
      return { now, up, rm };
    };
    const P = this.players(), pd = diff(P, 'id', this.lastPl || new Map());
    if (pd.up.length || pd.rm.length) {
      this.lastPl = pd.now;
      const full = JSON.stringify({ k: 'players', players: P }), part = `{"k":"pl","up":[${pd.up.join(',')}],"rm":${JSON.stringify(pd.rm)}}`;
      for (const ws of socks) this.raw(ws, ws.meta.pd ? part : full);
    }
    const R = this.publicRooms(), rd = diff(R, 'no', this.lastRm || new Map());
    if (rd.up.length || rd.rm.length) {
      this.lastRm = rd.now;
      const full = JSON.stringify({ k: 'rooms', rooms: R }), part = `{"k":"rl","up":[${rd.up.join(',')}],"rm":${JSON.stringify(rd.rm)}}`;
      for (const ws of socks) this.raw(ws, ws.meta.pd ? part : full);
    }
  },
  // 12-07 容量：以前每則大廳訊息都同步寫一次硬碟（會卡住整台伺服器）；現在最多 2 秒寫一次，關機前補寫
  writeNow() {
    clearTimeout(this.saveT); this.saveT = 0;
    try { fs.writeFileSync(DATA + '.tmp', JSON.stringify(this.data)); fs.renameSync(DATA + '.tmp', DATA); } catch (e) { console.warn('lobby save failed', e.message); }
  },
  save() {
    if (!this.saveT) this.saveT = setTimeout(() => timed('存檔', () => this.writeNow()), 2000);
    clearTimeout(this.alarm);
    if (this.data.rooms.length) this.alarm = setTimeout(() => { this.expire(); this.save(); this.publish(); }, Math.max(1, Math.min(...this.data.rooms.map(r => r.lastBeat + TTL)) - Date.now()));
  },
  expire() {
    const now = Date.now();
    this.data.rooms = this.data.rooms.filter(r => now - r.lastBeat < TTL);
    const on = new Set(this.sockets().map(ws => ws.meta.id + '|' + ws.meta.token + '|' + ws.meta.no));   /* 12-07：先列好在線的人，不用每個房間成員都掃一遍全部連線 */
    for (const r of this.data.rooms) r.members = r.members.filter(m => m.until > now || on.has(m.id + '|' + m.token + '|' + r.no));
    for (const ws of this.sockets()) { const p = ws.meta; if (p.no && !this.data.rooms.some(r => r.no === p.no)) { p.no = null; p.status = '大廳中'; } }
  },
  admit(ws, p, r, reply) {
    if (!r.members.some(x => x.id === p.id && x.token === p.token)) r.members.push({ id: p.id, token: p.token, until: Date.now() + TTL });
    r.count = Math.max(r.count, r.members.length); p.no = r.no; p.status = '房間中';
    if (reply) this.send(ws, { k: 'joined', no: r.no, code: r.code, mode: r.mode, host: r.host === p.id && r.hostToken === p.token });
  },
  join(ws, id, token, player, pd = false) {
    const active = this.sockets();
    const others = active.filter(o => o.meta.id !== id);
    if (others.length >= 3000 ||   /* 12-07：以前 250 人就說大廳已滿；500 人同時在線要進得來 */ others.filter(o => o.meta.player === player).length >= 2) return ws.close(4029, 'lobby full');
    for (const o of active) if (o.meta.id === id) {
      if (o.meta.player !== player || o.meta.token !== token) return ws.close(4009, 'identity in use');
      o.meta.closed = true; o.close(4001, 'replaced');
    }
    ws.meta = { id, token, player, pd, name: '', status: '大廳中', no: null, rateAt: 0, rateN: 0, chatAt: 0, createAt: 0 };
    this.socks.add(ws); this.expire(); this.freshWeek();
    this.send(ws, { k: 'state', players: this.players(), rooms: this.publicRooms(), chats: this.data.chats, dm: 1, lfg: 1, cr: 1, ct: 1, cz: 1, c4: four.on ? 1 : 0 });   // dm:1＝支援好友私訊通知（dm-ping），舊版沒有、網頁就不送
    if (this.data.notice && Date.now() - this.data.notice.at < 180e3) this.send(ws, { k: 'notice', notice: this.data.notice });   // 12-11 3 分鐘內的公告補給剛連上的人
    { const mi = maint.info(); if (mi) this.send(ws, { k: 'maint', maint: mi }); }   // 12-18 維修倒數（大廳右上）
    ws.on('message', safeMsg((raw, binary) => { const s = raw.toString(); if (s === 'ping') { pong(ws); return; } this.message(ws, binary ? null : s); }));
    ws.on('close', () => { this.socks.delete(ws); parties.bye(ws); this.bye(ws); cupWait.bye(ws); cupRooms.bye(ws); });
  },
  message(ws, raw) {
    const fail = reason => this.send(ws, { k: 'error', reason });
    const p = ws.meta; if (p.closed) return;
    const now = Date.now();
    if (now - p.rateAt >= 1000) { p.rateAt = now; p.rateN = 0; }
    p.rateN++;
    if (p.rateN > 24) { ws.close(1008, 'rate limit'); return; }
    if (p.rateN > 12) return fail('操作太頻繁，請稍後再試');
    if (typeof raw !== 'string' || raw.length > (raw.startsWith('{"k":"cr"') ? MAX_BYTES : 4096)) return fail('訊息太長');   // 12-25 隊伍空間的語音牽線一則好幾 KB
    let m; try { m = JSON.parse(raw); } catch (_) { return fail('訊息格式錯誤'); }
    if (!m || typeof m !== 'object') return fail('訊息格式錯誤');
    this.expire();
    if (m.k === 'hello') {
      const name = clean(m.name); if (!name || [...name].length > 12) return fail('暱稱需為 1～12 字');
      p.name = name; if (m.v4) p.v4 = 1; p.title = clean(m.title).slice(0, 24); loadRatings(ws).catch(() => {});
      if (!p.rkAsked) { p.rkAsked = true; rankedActiveFor(ws); cupOverFor(ws); }   // 積分賽還在打、他不在場上（關掉網頁、當機）→ 叫大廳帶他回比賽
    } else if (!p.name) return fail('請先設定暱稱');
    if (m.k === 'mm-mates') {   /* 2026-12-09 使用者：排隊時看到的電腦隊友，進場卻是別人 → 排隊畫面要顯示誰由伺服器先挑好、記在這個連線上，配到時同一隊優先用這幾個 */
      const mode = ['4v4', '6v6'].includes(m.mode) ? m.mode : '2v2', casual = isCasual(mode), bm = casual ? '2v2' : mode, n = Math.max(0, Math.min(5, Math.floor(Number(m.n) || 0))), r = Number(casual ? ratingOf(p.player, mode).rating : p.ratings?.[mode]?.rating);
      const pt = parties.partyOf(p.player), friend = pt && L.sockets().find(o => o !== ws && pt.players.includes(o.meta.player) && o.meta.mates?.mode === mode);   // 組隊：隊員看到的跟隊長同一批
      const src = friend ? friend.meta.mates : p.mates && p.mates.mode === mode ? p.mates : null, keep = src ? src.ids.map(id => ladder.bots.get(id)).filter(Boolean) : [];
      const list = [...keep.slice(0, n), ...ladder.pick(bm, Number.isFinite(r) ? r : 1000, Math.max(0, n - keep.length), new Set(keep.map(b => b.id)))];
      p.mates = { mode, ids: list.map(b => b.id) };
      const team = pt ? pt.players.map(x => Number(ratingOf(x, mode)?.rating)).filter(Number.isFinite) : [], mine = team.length ? team.reduce((s, v) => s + v, 0) / team.length : Number.isFinite(r) ? r : 500, info = botSeats(mine, true, list.map(b => ladder.ratingOf(b, bm)));   // 2026-12-13：排隊看到的分數跟進場一樣＝實際強度（先當對手全是電腦；對面配到真人時隊友改跟真人同強度，以進場名單為準）
      return this.send(ws, { k: 'mm-mates', mode, mates: list.map((b, i) => { const rating = info[i].rating, placed = b.r[mode]?.games || 0; return { bid: b.id, name: b.name, ...(casual ? {} : { rating, placed }), title: `電腦球員・${STYLES[cardFor(b.id).style].name}` }; }) });
    }
    if (m.k === 'dm-ping') {   // 12-16 好友私訊：傳完由這裡通知對方「有新訊息」，對方開著聊天才去 Supabase 讀（不用一直問）；只送誰傳的，不送內容
      if (typeof m.to !== 'string' || !/^[0-9a-f-]{36}$/i.test(m.to) || m.to === p.player || !allow('dm:' + p.player, 40)) return;
      for (const o of this.sockets()) if (o.meta.player === m.to) this.send(o, { k: 'dm-new', from: p.player });
      return;
    }
    if (m.k === 'cup-wait') {   // 12-18 盃賽等候室／觀看畫面：進出；12-21 選手查是哪一隊（隊內聊天）
      if (!allow('cupw:' + p.player, 30)) return;
      const id = Number(m.id); cupWait.set(ws, id, !!m.on, m.role, p.name);
      if (m.on && m.role === 'p' && p.player) {   // 查不到（剛報名、名單 10 秒內讀過）12 秒後再查一次
        const ask = again => cups.teamOf(id, p.player).then(t => { if (t != null) cupWait.setTeam(ws, id, t); else if (again && ws.readyState === 1) setTimeout(() => ask(false), 12e3); }).catch(() => {});
        ask(true);
      }
      return;
    }
    if (m.k === 'cup-chat') {   // 12-21 盃賽等候室隊內聊天（只轉給同一隊在等候室的人）
      const text = clean(m.text);
      if (!text || [...text].length > 80) return fail('訊息需為 1～80 字');
      if (!allow('cupc:' + p.player, 20) || now - (p.cupChatAt || 0) < 800) return fail('說太快了，等一下再說');
      p.cupChatAt = now; if (cupWait.chat(ws, Number(m.id), maskText(text))) cupRooms.heard(Number(m.id), cupWait.teamOf(ws, Number(m.id)), p.player, p.name, maskText(text)); return;
    }
    if (m.k === 'cr') { cupRooms.message(ws, m); return; }   // 12-25 盃賽隊伍空間
    if (m.k === 'cup-team') { if (p.player && allow('cupt:' + p.player, 10)) cups.teamNews(Number(m.id)).catch(e => console.warn('[盃賽] 轉告隊員失敗', e && e.message)); return; }   // 12-28 隊長幫隊員報名、換人、退出：轉告正在大廳的隊員
    if (m.k === 'cup-run') { if (allow('cuprun:' + p.player, 20)) cupRun(ws, m); return; }   // 12-24 盃賽主辦工具：暫停／繼續、現在開打、重打、改判、判退賽
    if (m.k === 'cup-enter') { if (allow('cup:' + p.player, 20)) cupEnter(ws); return; }   // 12-17 盃賽：從大廳比賽卡回到比賽
    if (typeof m.k === 'string' && m.k.startsWith('mm-')) {   // WEB-029 快速配對（server/shared/matchmaker.mjs）
      if (!allow('mm:' + p.player, 60)) return this.send(ws, { k: 'mm-error', reason: '操作太頻繁，請稍後再試' });
      ranked.handle(ws, m); return;
    }
    if (typeof m.k === 'string' && m.k.startsWith('party-')) {   // WEB-028 組隊（server/shared/party.mjs）
      if (m.k !== 'party-pose' && m.k !== 'party-emote' && m.k !== 'party-walk' && m.k !== 'party-stance' && !allow('party:' + p.player, 60)) return this.send(ws, { k: 'party-error', reason: '操作太頻繁，請稍後再試' });   /* 轉角色、炫技、換姿勢在 party.mjs 自己節流 */
      parties.handle(ws, m); return;
    }
    const room = () => this.data.rooms.find(r => r.no === Number(m.no || p.no));
    const member = r => r.members.find(x => x.id === p.id && x.token === p.token);
    if (m.k === 'hello' || m.k === 'status') {
      if (!STATES.includes(m.status)) return fail('狀態不正確');
      if (m.code) {
        const r = this.data.rooms.find(r => r.code === m.code);
        if (!r) return fail('房間公告已過期，遊戲連線不受影響');
        if (!member(r) && Math.max(r.count, r.members.length) >= 20) return fail('房間已滿');
        this.admit(ws, p, r, false);
      } else if (m.status === '大廳中' || m.status === '練習中' || m.status === '匹配中') {
        for (const r of this.data.rooms) r.members = r.members.filter(x => x.id !== p.id || x.token !== p.token);
        p.no = null;
      } else if (!p.no || (m.no && Number(m.no) !== p.no)) return fail('請先加入房間');
      p.status = m.status;
    } else if (m.k === 'refresh') {
      this.freshWeek(now);
      this.send(ws, { k: 'state', players: this.players(), rooms: this.publicRooms(), chats: this.data.chats, dm: 1, lfg: 1, cr: 1, ct: 1, cz: 1, c4: four.on ? 1 : 0 }); return;
    } else if (m.k === 'chat') {
      const text = clean(m.text);
      if (!text || [...text].length > 200) return fail('留言需為 1～200 字');
      // 12-11 使用者「我可以發公告，各個模式（包含積分賽）的人畫面上都看得到、幾秒後消失」：管理員在大廳留言打「/公告 內容」
      //   → 每個大廳連線（大廳、練習、自訂房、積分賽的比賽頁都連著）收到 notice；留言區也留一則管理員留言。3 分鐘內新連進來的人也會收到
      const nt = text.match(/^[\/／]公告\s*([\s\S]*)$/);
      if (nt) {
        if (!ADMINS.has(p.player)) return fail('只有管理員可以發公告');
        const body = nt[1].trim(); if (!body || [...body].length > 120) return fail('公告需為 1～120 字');
        this.data.notice = { text: body, at: now };
        const chat = { id: p.id, name: p.name, text: '【公告】' + body, at: now, gm: 1 }; this.data.chats.push(chat); this.data.chats = this.data.chats.slice(-50);
        this.save(); this.cast({ k: 'chat', chat }); this.cast({ k: 'notice', notice: this.data.notice }); return;
      }
      this.data.chatRates = (this.data.chatRates || []).filter(r => now - r.at < 1000);
      if (now - p.chatAt < 1000 || this.data.chatRates.some(r => r.player === p.player)) return fail('留言太頻繁，每秒最多一則');
      this.data.chatRates.push({ player: p.player, at: now });
      p.chatAt = now; this.freshWeek(now);
      const chat = { id: p.id, name: p.name, text: maskText(text), at: now, ...(ADMINS.has(p.player) ? { gm: 1 } : {}) }; this.data.chats.push(chat); this.data.chats = this.data.chats.slice(-50);
      this.save(); this.cast({ k: 'chat', chat }); return;
    } else if (m.k === 'lfg') {   // 12-16 使用者「常有人在頻道問有沒有人要一起玩，但都找不到人」：留言板「揪團」→ 沒隊伍就開一隊，留言板出現可以直接按「加入」的卡（加入走 party-join-code）
      if (!p.player) return fail('登入後才能揪團');
      if (now - (p.lfgAt || 0) < 30000) return fail('剛揪過團，30 秒後再試');
      const r = parties.lfg(ws, m.mode); if (r.error) return fail(r.error);
      p.lfgAt = now; this.freshWeek(now);
      const chat = { id: p.id, name: p.name, text: `揪團：${r.mode[0]} 對 ${r.mode[0]} 還缺 ${r.need} 人`, at: now, lfg: { code: r.code, mode: r.mode, need: r.need } }; this.data.chats.push(chat); this.data.chats = this.data.chats.slice(-50);
      this.save(); this.cast({ k: 'chat', chat }); return;
    } else if (m.k === 'create') {
      if (this.data.rooms.some(r => r.hostPlayer === p.player && !r.hidden) || now - p.createAt < 3000) return fail('開房太頻繁，請稍後再試');
      if (p.no) return fail('你已經加入房間');
      const name = clean(m.name);
      if (!name || [...name].length > 30 || !/^([1-6])v\1$/.test(m.mode)) return fail('請確認房名與模式');
      if (m.password != null && (typeof m.password !== 'string' || [...m.password].length > 30)) return fail('密碼最多 30 字');
      p.createAt = now;
      const salt = random(), passwordHash = m.password ? hash(salt, m.password) : '';
      const r = { no: this.data.next++, name: maskName(stripEmoji(name)) || '球友的房間', mode: m.mode, code: random(), salt, passwordHash, count: 1, status: 'waiting', host: p.id, hostToken: p.token, hostPlayer: p.player, hostName: p.name, latency: null, lastBeat: now, hidden: false, members: [] };
      this.data.rooms.push(r); this.admit(ws, p, r, true);
    } else if (m.k === 'join' || m.k === 'quick') {
      const r = m.k === 'quick' ? this.data.rooms.filter(r => !r.hidden && r.status === 'waiting' && !r.passwordHash && Math.max(r.count, r.members.length) < 20 && (!m.mode || m.mode === 'all' || r.mode === m.mode)).sort((a, b) => b.count - a.count || a.no - b.no)[0] : room();
      if (!r || r.hidden) return fail(m.k === 'quick' ? '目前沒有可加入的房間，要不要自己開一間？' : '房間不存在或正在交接，請稍後再試');
      if (p.no && p.no !== r.no) return fail('你已經加入其他房間');
      if (!member(r) && Math.max(r.count, r.members.length) >= 20) return fail('房間已滿');
      if (r.passwordHash && !((r.invited || {})[p.player] > now) && (typeof m.password !== 'string' || [...m.password].length > 30 || hash(r.salt, m.password) !== r.passwordHash)) return fail('房間密碼錯誤');
      this.admit(ws, p, r, true);
    } else if (m.k === 'room-invite') {   // 12-19 使用者「自訂房間邀請好友」：房間裡的人邀大廳裡的好友 → 對方大廳跳邀請卡，按加入直接進房（密碼房也免密碼，10 分鐘內有效）
      const r = room(), target = this.sockets().find(o => o.meta && o.meta.id === m.to && o.meta.name);
      if (!r || r.hidden || p.no !== r.no || !member(r)) return fail('你不在這個房間');
      if (!target || !target.meta.player) return fail('對方已經不在線上');
      if (target.meta.player === p.player) return fail('不能邀請自己');
      if (target.meta.no) return fail('對方已經在別的房間');
      if (Math.max(r.count, r.members.length) >= 20) return fail('房間已滿');
      if (!allow('rinv:' + p.player + '>' + target.meta.player, 2) || !allow('rinv:' + p.player, 20)) return fail('剛邀請過對方，等一下再邀');
      const inv = {}; for (const [k, t] of Object.entries(r.invited || {})) if (t > now) inv[k] = t;
      inv[target.meta.player] = now + 10 * 60e3; r.invited = inv;
      for (const o of this.sockets()) if (o.meta.player === target.meta.player && o.meta.name && !o.meta.no) this.send(o, { k: 'room-invited', no: r.no, name: r.name, mode: r.mode, from: p.name });
      return this.send(ws, { k: 'room-invite-sent', to: m.to, name: target.meta.name });
    } else if (m.k === 'room-update') {
      const r = room();
      if (!r || p.no !== r.no || !member(r)) return fail('你不是這個房間的成員');
      if ((r.host !== p.id || r.hostToken !== p.token) && this.ownerOnline(r)) return fail('只有房主可以更新房間');
      if (!Number.isInteger(m.count) || m.count < 1 || m.count > 20 || !['waiting', 'playing'].includes(m.status) || (m.latency !== null && (!Number.isFinite(m.latency) || m.latency < 0 || m.latency > 60000))) return fail('房間資料不正確');
      if (m.mode !== undefined && (!/^([1-6])v\1$/.test(m.mode) || (r.status === 'playing' && m.status === 'playing' && m.mode !== r.mode))) return fail('比賽模式不正確或比賽尚未結束');
      Object.assign(r, { host: p.id, hostToken: p.token, hostPlayer: p.player, hostName: p.name, count: m.count, status: m.status, latency: m.latency, lastBeat: now, hidden: !!r.ranked, ...(m.mode && !r.ranked ? { mode: m.mode } : {}) });   /* 積分賽房間一直隱藏、模式不能改 */
    } else if (m.k === 'room-close') {
      const r = room(); if (!r || r.host !== p.id || r.hostToken !== p.token || p.no !== r.no) return fail('只有房主可以關閉房間');
      r.hidden = true; r.members = r.members.filter(x => x.id !== p.id || x.token !== p.token); p.no = null; p.status = '大廳中';
    } else return fail('不支援的訊息');
    this.save(); this.publish();
  },
  bye(ws) {
    const p = ws.meta; if (p.closed) return; p.closed = true;
    if (p.name) { (this.gone ||= new Map()).set(p.player || p.id, { meta: { ...p }, until: Date.now() + 10000 }); clearTimeout(this.goneT); this.goneT = setTimeout(() => this.publish(), 10100); }
    for (const r of this.data.rooms) if (r.host === p.id && r.hostToken === p.token) r.hidden = true;
    this.save(); this.publish();
  },
};

L.weekly();   // 開機先照週界線清一次（重開不會留上週、也不會清掉本週），再排好下個禮拜日 00:00
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { L.writeNow(); cupRooms.save(true); process.exit(0); });   // 12-07：存檔改成延後寫，重開（部署）前先把最後 2 秒的聊天、房間寫進去

// WEB-030 每個連線記著自己兩個模式的分數（進大廳時查一次；打完積分賽會更新）
//   12-28 一般模式（4 對 4）：從兩個模式的分數和一般模式的輸贏算出實力，只拿來挑對手（matchmaker.mjs casualRating）
const ratingOf = (player, mode) => { const ws = L.sockets().find(o => o.meta.player === player && o.meta.ratings); if (isCasual(mode)) return casualRating(ws?.meta.ratings['2v2'], ws?.meta.ratings['6v6'], L.data.casual?.[player]); return ws ? { ...rankView(ws.meta.ratings[mode]), wins: ws.meta.ratings[mode]?.wins || 0 } : null; };   // wins：12-28 定級賽照勝敗配對手
const likesNow = player => L.sockets().find(o => o.meta.player === player && Number.isFinite(o.meta.likes))?.meta.likes;   // 12-16 讚數：進大廳時查好記在連線上
const parties = createParties({ send: (ws, obj) => L.send(ws, obj), sockets: () => L.sockets(), ratingOf: (player, mode) => { const r = isCasual(mode) ? null : ratingOf(player, mode), lk = likesNow(player); return Number.isFinite(lk) ? { ...(r || { rating: null }), likes: lk } : r; } });
// WEB-030 積分賽打完（伺服器裁判送出結果那一刻）：算加減分、寫進 Supabase、告訴房間裡每個人。一間積分賽房間只算一次
async function rankedResult(code, rk, d, set, late = null, subbed = null, forfeit = null) {
  if (rk.reported) return; rk.reported = true;
  if (rk.cup) {   // 12-17 盃賽：不算天梯積分，記冠亞軍（稱號、獎盃）
    rk.result = d;
    try { const r = await cups.finish(code, rk, d); if (r) cast(set, null, { k: 'm', t: 'ranked-result', d: { mode: `${rk.plan.count}v${rk.plan.count}`, saved: r.saved, list: r.list, cup: r.cup }, f: HOST_ID }); } catch (e) { console.warn('[盃賽] 結算失敗', code, e && e.message); }
    return;
  }
  rk.result = d; setTimeout(() => againFinish(code, set, rk), AGAIN_MS).unref();   // 跟隊友繼續／再一起打：最多等 30 秒
  for (const t of [0, 1]) againCheck(code, set, rk, t);
  if (rk.plan.casual) { try { casualResult(code, rk, d, subbed, late); } catch (e) { console.warn('[一般] 結算失敗', code, e && e.message); } return; }
  try {
    const present = new Set([...set].filter(ws => ws.readyState === 1 && !ws.meta?.w && !subbed?.has(ws.meta.id) && ws.meta.id !== forfeit?.id).map(ws => ws.meta.id).concat([...(late?.keys() || [])]));   // 棄權的人算中離（輸、不減輕、不能用盾牌）
    const skip = new Set(forfeit ? (d.team?.[forfeit.team] || []).filter(id => id !== forfeit.id).map(id => rk.byId.get(id)).filter(Boolean) : []);   // 2026-12-10 使用者：隊友棄權不是他的錯 → 積分不動   // 分出勝負後才離開的不算中離；斷線由電腦接手的算中離
    const r = await settleRanked({ code, rk, d, present, skip, ratingsOf, reportMatch, botRating: id => rk.botInfo?.get(rk.aiBots?.get(id))?.calc ?? null });   /* 電腦照配對時定的分數算（matchmaker.mjs 的 botSeats），不是 AI 帳號自己天梯上的分數 */ if (!r) return;
    if (r.botChanges?.length) ladder.apply(r.mode, r.botChanges).catch(() => {});   // AI 帳號也加減分
    L.data.lossRun = lossRunAfter(L.data.lossRun || {}, r.changes, skip); L.save();   // 12-22 新手連輸 3 場配最弱電腦：記連輸幾場（存 lobby.json，重開不會歸零）
    cast(set, null, { k: 'm', t: 'ranked-result', d: { mode: r.mode, saved: r.saved, list: r.list, forfeit: forfeit ? { id: forfeit.id, team: forfeit.team } : undefined }, f: HOST_ID });
    console.log('[積分]', code, r.saved ? '已記錄' : '未寫入', JSON.stringify(r.changes.map(c => [c.before, c.delta])), r.zero?.length ? `斷線但隊伍贏＝0 分 ${r.zero.length} 人` : '');
    for (const c of r.changes) { const v = { rating: c.after, games: r.games(c.player), wins: r.wins(c), shields: c.shields, floor: c.floor }; for (const ws of L.sockets()) if (ws.meta.player === c.player && ws.meta.ratings) ws.meta.ratings[r.mode] = { ...v }; const hc = RATING_CACHE.get(c.player); if (hc) hc.ratings[r.mode] = { ...v }; }   // 12-16：記憶裡的積分也跟著更新
  } catch (e) { console.warn('[積分] 結算失敗', code, e && e.message); }
}

// 12-28 一般模式打完：不加減分、不動盾牌、不算連輸，電腦帳號也不加減分；只記輸贏，下次挑差不多的對手（中途離開、打完還是電腦代打的不記；分出勝負後才離開的照記）
function casualResult(code, rk, d, subbed, late) {
  const A = (d.six || d.bo > 1) && Array.isArray(d.sets) ? d.sets : d.sc; if (!Array.isArray(A) || !(A[0] !== A[1])) return;
  const book = L.data.casual ||= {}, win = A[0] > A[1] ? 0 : 1; let n = 0;
  for (const [id, player] of rk.byId) { const t = againTeam(rk, id); if (t < 0 || (subbed?.has(id) && !late?.has(id))) continue; casualAfter(book, player, t === win); n++; }
  L.save(); console.log('[一般]', code, '打完', JSON.stringify({ sc: d.sc, humans: rk.byId.size, counted: n, left: subbed?.size || 0, min: +((Date.now() - rk.at) / 6e4).toFixed(1) }));
}

// 配到一場：開一間隱藏的積分賽房間（大廳清單看不到），回傳每個人要用的房號、房間 id、座位表
function openRankedRoom(match, extra = null) {   // extra（12-17 盃賽）：{ plan: 蓋過規則（分數、局數、cup）, cup: 盃賽 }
  if (!extra?.cup) { const why = maint.rankedLock(); if (why) throw new Error(why); }   // 12-18 維修鎖（配對、再一起打一場都走這裡；盃賽不擋）
  if (!extra?.cup) { const why = fourOff(match.mode); if (why) throw new Error(why); }   // 12-30 盃賽也有 4 對 4：關掉一般模式不影響盃賽
  const casual = !extra?.cup && isCasual(match.mode), botMode = isCasual(match.mode) ? '2v2' : match.mode;   // 12-28 一般模式：電腦帳號沒有 4 對 4 的分數，用 2 對 2 的挑
  const plan = Object.assign(planFor(match), extra?.plan || {}); if (extra?.pre) plan.pre = extra.pre(plan.ids);   // 12-25 pre＝開賽前選好的位置（12 格代號）
  const code = crypto.randomBytes(10).toString('hex').toUpperCase(), now = Date.now();
  const hAvg = t => match.teams[t].length ? match.teams[t].reduce((s, p) => s + (Number.isFinite(p.rating) ? p.rating : 500), 0) / match.teams[t].length : null;
  const tg = [hAvg(0) ?? hAvg(1) ?? 500, hAvg(1) ?? hAvg(0) ?? 500];
  // 12-22 新手（1000 分以下）連輸 3 場：對面全是電腦時當作 0 分配（強度最弱、結算也當 0 分），規則在 matchmaker.mjs easyFoes
  const easy = extra?.cup ? [false, false] : easyFoes(match.teams, p => (casual ? L.data.casual?.[p]?.l : L.data.lossRun?.[p]));
  easy.forEach((on, t) => { if (on) tg[1 - t] = 0; });
  // 12-28 定級賽：對手全是電腦時照勝敗給弱電腦（matchmaker.mjs placementFoe）；連輸 3 場的優先
  const place = [0, 1].map(t => extra?.cup || easy[t] || match.teams[1 - t].length ? null : placementFoe(match.teams[t], match.mode));
  place.forEach((x, t) => { if (x) tg[1 - t] = x.rating; });
  // 12-30 使用者「盃賽就是沒來都是用最弱球速最慢的來做」：盃賽的電腦（沒報名、沒報到、開賽時不在）一律最弱，不看分數。蓋過 12-23「盃賽的電腦不變弱」
  if (extra?.cup) tg.fill(0);
  if (easy.some(Boolean)) console.log('[配對] 新手連輸，對面電腦用最弱', match.mode, JSON.stringify(match.teams.map(tm => tm.map(p => [p.name, p.rating, L.data.lossRun?.[p.player] || 0]))));
  // 2026-12-11 使用者：真人的電腦隊友高一階（新手以下／新手→球友、球友→高手、高手→校隊、校隊、企聯同級；表在 matchmaker.mjs 的 AI_MATE_UP），只限對手全是電腦；
  //   對手有真人：電腦隊友跟真人同強度（公平）。取代 12-10 的「1000 分以下＋300」。算分時隊友當作跟真人同分（12-13，以前照隊友實際強度算，贏 +4 輸 -95）
  // 2026-12-12 使用者「隊友都 2000 多分、對手 3000 多分」：實際強度本來就對，但隊友帳號是照真人分數挑的、名單顯示帳號自己的分數 → 隊友改挑接近高一階分數的帳號，名單顯示實際強度
  // 12-19 使用者（玩家匿名建議「AI 強度差很多」＝常配到很爛的電腦隊友）選「隊友最低球友＋一律高一階」：對面有真人也高一階（以前只限對手全是電腦），最低球友在 botSeats
  const mateUp = [0, 1].map(t => !extra?.cup && match.teams[t].length > 0);
  const botRk = tg.map((r, t) => extra?.cup ? 1 : mateUp[t] ? 0 : place[1 - t]?.rk ?? rookieFor(r, easy[1 - t])), botR = tg.map((r, t) => mateUp[t] ? aiRatingFor(mateLevelFor(r)) : Math.round(r));   // botR＝挑帳號時找幾分的
  const bots = ladder.fill(botMode, match.ai, botR, [0, 1].map(t => { for (const pl of match.teams[t]) { const ws = L.sockets().find(o => o.meta.player === pl.player && o.meta.mates?.mode === match.mode); if (ws) return ws.meta.mates.ids; } return []; }));   /* 排隊畫面上的電腦隊友優先 */   // 補位的 AI 帳號：分數接近那一隊（全 AI 的隊伍看對面）
  if (bots.some((team, t) => team.length !== match.ai[t])) throw new Error('AI 名單尚未完整載入，請稍後再配對');
  // 2026-12-13：名單上的分數＝實際強度＝結算用的分數（botSeats）；以前名單寫帳號自己的天梯分數，跟這場的強度沒關係
  const botInfo = new Map(); bots.forEach((team, t) => botSeats(tg[t], mateUp[t], team.map(b => ladder.ratingOf(b, botMode))).forEach((x, i) => botInfo.set(team[i].id, x)));
  for (let t = 0; t < 2; t++) { let j = 0; for (let k = 0; k < match.n; k++) { const slot = t * match.n + k; if (plan.picks[slot]) continue; const b = bots[t][j++], mode = match.mode, rating = botInfo.get(b.id).rating, placed = b.r[mode]?.games || 0; plan.roster[slot] = casual ? { bid: b.id, name: b.name, title: `電腦球員・${STYLES[cardFor(b.id).style].name}`, bot: true } : { bid: b.id, /* 12-14：載入畫面、選位時先做好的電腦球員，外觀照帳號（跟進場後一樣） */ name: b.name, title: `電腦球員・${STYLES[cardFor(b.id).style].name}`, rating, placed, tier: placed >= PLACEMENT_GAMES ? tierOf(rating) : null, bot: true }; } }
  console.log('[配對] AI 名單', match.mode, JSON.stringify(bots.map(team => team.map(b => ({ id: b.id, name: b.name })))));
  const hum = match.teams.flat(), hAll = hum.length ? hum.reduce((s, p) => s + (Number.isFinite(p.rating) ? p.rating : 500), 0) / hum.length : 500;
  rankedRooms.set(code, { ...(extra?.cup ? { cup: extra.cup } : {}), vg: voiceGroups(plan, p => parties.partyOf(p)),   /* 12-21 語音：開賽時誰跟誰同一個組隊 */ speed: rankedSpeed(hAll), bots, botInfo, botRk, plan, byId: new Map([...plan.ids].map(([player, id]) => [id, player])), at: now, started: 0, ...(match.rematch ? { rematch: true } : {}) });
  L.data.rooms.push({ no: L.data.next++, name: casual ? '一般 4v4' : `積分賽 ${match.mode}`, mode: match.mode, code, salt: '', passwordHash: '', count: match.teams.flat().length, status: 'waiting', host: '', hostToken: '', hostPlayer: '', hostName: '', latency: null, lastBeat: now, hidden: true, ranked: true, members: [] });
  L.save();
  console.log('[配對]', match.mode, code, JSON.stringify({ humans: match.teams.map(t => t.length), lv: match.lv }));
  const { ids, ...pub } = plan;
  return { code, forPlayer: player => ({ room: code, mode: match.mode, me: ids.get(player), host: ids.get(player) === plan.host, plan: pub }) };
}
// 12-17 辦比賽（server/shared/cup.mjs）：賽程表上每一場由伺服器自己開 6 對 6 房間，名單是兩隊報到的人，缺人電腦補（跟積分賽同一套進場、選位、代打）
//   m＝{ r, i, round: '預賽'…, teams: [隊伍代號, 隊伍代號] }：比賽頁顯示「盃名・輪名」，打完照 r、i 把贏的隊送進下一格
function openCupRoom(cup, teams, m) {
  const all = teams.flat(), avg = all.length ? all.reduce((v, p) => v + p.rating, 0) / all.length : 500;
  const n = sizeOf(cup), room = openRankedRoom({ mode: `${n}v${n}`, n, cup: 1, teams, keys: [], lv: aiLevelFor(avg), ai: [n - teams[0].length, n - teams[1].length] },   // 12-30 幾人制（supabase/097）
    { pre: ids => [0, 1].flatMap(t => cupRooms.positions(cup.id, m.teams[t], teams[t].map(p => p.player), n).map(u => ids.get(u) || null)),   // 隊伍空間裡先選好的位置（替補不在 teams 裡，不佔）
      plan: { to: cup.score_to, bestOf: m.bo || cup.best_of, cup: { id: cup.id, name: cup.name, round: m.round, teams: m.teams, ...(Array.isArray(m.tn) ? { tn: m.tn } : {}), at: Date.now(), wait: m.wait || CUP_WAIT } },   // 不再送 hosted（12-25：時間到有隊沒來、比賽頁停下來等主辦）：沒有它，新舊網頁時間到都會自己開打；at＋wait：比賽頁等人最多到這時候；tn＝隊名（12-22 球隊賽寫球隊名字）
      cup: { id: cup.id, name: cup.name, title: cup.title, wait: m.wait || CUP_WAIT, m: { r: m.r, i: m.i }, bench: Array.isArray(m.bench) ? m.bench : [[], []] } });   // bench：兩隊的替補（12-22，071 每隊 6～8 人）
  // 12-18 觀看畫面開著的人：告訴他房號（他自己決定要不要進去，同時好幾場就進第一場、之後可以在賽程表換）
  const live = { k: 'cup', e: 'live', cup: { id: cup.id, name: cup.name, ...(n !== 6 ? { size: n } : {}) }, room: room.code, r: m.r, i: m.i, round: m.round, teams: m.teams };
  for (const ws of cupWait.watchers(cup.id)) L.send(ws, live);
  return room;
}
const cupWait = createCupWait({ send: (ws, msg) => L.send(ws, msg) });
// 12-25 盃賽隊伍空間（server/shared/cup-room.mjs）：存在自己的小檔，跟 lobby.json 同一個資料夾
const CUPROOM = process.env.CUPROOM_FILE || path.join(path.dirname(DATA), 'cup-room.json');
let cupRoomBusy = null, cupActive = { at: 0, p: null };
const cupRooms = createCupRooms({
  send: (ws, msg) => L.send(ws, msg), sockets: () => L.sockets(), allow, ice: player => voiceIce.get(player), text: s => { const t = clean(s); return t && [...t].length <= 80 ? maskText(t) : ''; },
  roster: id => cupRpc('cup_server_entries', { p_id: id }),
  active: id => {   // 剛辦、剛結束的：再讀一次清單（10 秒最多一次）
    const c = cups.list.find(x => x.id === id); if (c) return c;
    if (!cupActive.p || Date.now() - cupActive.at > 10e3) { const p = Promise.resolve(cupRpc('cup_server_list', {})); p.catch(() => { cupActive.p = null; }); cupActive = { at: Date.now(), p }; }
    return cupActive.p.then(l => (l || []).find(x => x.id === id) || null);
  },
  busy: () => { for (const h of hosts.values()) if (h.running) return true; return false; },
  onChat: (id, team, line, ws) => cupWait.relay(id, team, line, ws),
  load: () => { try { return fs.readFileSync(CUPROOM, 'utf8'); } catch (_) { return ''; } },
  store: (s, sync) => {
    if (sync) { fs.writeFileSync(CUPROOM + '.tmp2', s); fs.renameSync(CUPROOM + '.tmp2', CUPROOM); return; }
    cupRoomBusy = (cupRoomBusy || Promise.resolve()).then(() => fs.promises.writeFile(CUPROOM + '.tmp', s)).then(() => fs.promises.rename(CUPROOM + '.tmp', CUPROOM)).catch(e => console.warn('[隊伍空間] 存檔失敗', e.message));
  },
});
// 12-20：誰在盃賽比賽房裡（棄賽判斷、主辦按不等了）：{ started, side: [[該有幾個真人, 現在在幾個]×2] }
function cupPresence(code) {
  const rk = rankedRooms.get(code); if (!rk) return null;
  const n = rk.plan.count, ws = [...(rooms.get(code) || [])].filter(o => o.readyState === 1 && !o.meta?.w);
  return { started: !!rk.started || !!hosts.get(code)?.running, goAt: rk.go || 0, side: [0, 1].map(t => { const ids = rk.plan.picks.slice(t * n, (t + 1) * n).filter(Boolean); return [ids.length, ids.filter(id => ws.some(o => o.meta?.id === id)).length]; }) };
}
const cupCame = rk => [...(rk.cameP || [])].map(([pl, id]) => [pl, rk.plan.picks.indexOf(id) < rk.plan.count ? 0 : 1]);
// 12-21 使用者「已經在比賽裡面了 但有一個沒來現在大家都在那邊等」：盃賽比賽房最多等 1 分鐘，主辦（或測試員）可以按「不等了，直接開打」
//   資料庫查 cup_can_run（這場的主辦、或測試員；supabase/070）→ 記 go（上面擋提早開賽那行放行）、告訴房間每個人不用再等：比賽頁收到 cup-go 就開選位，沒到的位子電腦補
//   12-25 使用者「讓主辦處理 讓主辦決定」：整隊沒來也照樣開打（全部電腦補）；按「判沒來的隊棄賽」（d.ff）才記 goFf，盃賽下一次檢查（15 秒內）判那隊棄賽
function cupGo(name, set, ws, d) {
  const rk = rankedRooms.get(name), me = ws.meta, reply = d => { if (ws.readyState === 1) ws.send(JSON.stringify({ k: 'm', t: 'cup-go', d, f: HOST_ID })); };
  if (!rk?.cup || rk.cancelled || rk.result || rk.started || hosts.get(name)?.running || !me?.player || !allow('cupgo:' + me.player, 6)) return;
  if (rk.go) return reply(rk.goFf ? { ff: rk.goFf, ffn: rk.goFfn } : {});
  Promise.resolve(cupRpc('cup_can_run', { p_id: rk.cup.id, p_user: me.player })).then(ok => {
    if (ok !== true) return reply({ no: 1 });
    if (rk.go || rk.started || rk.cancelled) return reply(rk.goFf ? { ff: rk.goFf, ffn: rk.goFfn } : {});
    const pr = cupPresence(name), teams = rk.plan.cup?.teams || [0, 1];
    const gone = pr ? pr.side.map(([want, here]) => want > 0 && here === 0) : [false, false];
    if (d?.ff === 1 && gone[0] === gone[1]) return reply({ no: 3 });   // 兩隊都有人、或兩隊都沒人：不能判
    if (d?.ff !== 1 && !pr?.side.some(s => s[1] > 0)) return reply({ no: 4 });   // 房間裡沒有球員：沒人能開賽，不記
    rk.go = Date.now();
    if (d?.ff === 1) { rk.goFf = gone.map((g, t) => g ? letter(teams[t]) : '').filter(Boolean).join('、'); rk.goFfn = gone.map((g, t) => g ? rk.plan.cup?.tn?.[t] || letter(teams[t]) + ' 隊' : '').filter(Boolean).join('、'); console.log('[盃賽]', name, '主辦判沒來的隊棄賽', rk.goFfn); setTimeout(() => cups.tick(true).catch(() => {}), 0); return reply({ ff: rk.goFf, ffn: rk.goFfn }); }
    cast(set, null, { k: 'm', t: 'cup-go', d: {}, f: HOST_ID });
    console.log('[盃賽]', name, '主辦按不等了，直接開打', JSON.stringify(pr?.side));
  }).catch(e => { console.warn('[盃賽] 查主辦失敗', e && e.message); reply({ no: 2 }); });
}
// 主辦在大廳比賽頁按「直接開打」：跟房間裡按一樣。回錯誤字，成功回空的
function cupStart(name) {
  const rk = rankedRooms.get(name), pr = cupPresence(name); if (!rk?.cup || !pr) return '找不到那間房間';
  if (pr.started || rk.go) return rk.goFf ? '已經判棄賽了' : '';
  if (!pr.side.some(s => s[1] > 0)) return '房間裡還沒有球員';
  rk.go = Date.now(); cast(rooms.get(name) || new Set(), null, { k: 'm', t: 'cup-go', d: {}, f: HOST_ID });
  console.log('[盃賽]', name, '主辦在比賽頁按直接開打', JSON.stringify(pr.side)); return '';
}
const cups = createCups({
  rpc: cupRpc, ratingsOf, openRoom: openCupRoom, hasRoom: code => !!code && rankedRooms.has(code),
  onAir: x => { const skip = new Set(x.players), msg = { k: 'cup', e: 'onair', cup: x.cup, round: x.round, a: x.a, b: x.b, ...(Array.isArray(x.tn) ? { tn: x.tn } : {}), room: x.room }; for (const ws of L.sockets()) if (!skip.has(ws.meta?.player)) L.send(ws, msg); },   // 12-21 盃賽開打推大廳
  // 12-20：時間到了誰在房間裡；判棄賽時房間裡的人收到 rk-cancel 回大廳
  roomPresence: cupPresence,
  roomGo: code => { const rk = rankedRooms.get(code); return rk?.go ? (rk.goFf ? 'ff' : 'go') : ''; }, roomStart: cupStart, roomReset: code => { const rk = rankedRooms.get(code); if (rk && !rk.started) { rk.go = 0; rk.goFf = ''; } },   // 12-21 主辦按了不等了；12-25 ff＝判沒來的隊棄賽、go＝直接開打（電腦補）
  closeRoom: (code, why) => { const rk = rankedRooms.get(code); if (!rk) return; rk.cancelled = true; rk.why = why; rk.started = Date.now(); cast(rooms.get(code) || new Set(), null, { k: 'm', t: 'rk-cancel', d: { why }, f: HOST_ID }); const h = hosts.get(code); if (h) { h.stop(); hosts.delete(code); console.log('[盃賽]', code, '主辦處理了，打到一半的這場停掉'); }
    const inside = new Set([...(rooms.get(code) || [])].filter(o => o.readyState === 1).map(o => o.meta.player)); for (const ws of L.sockets()) if (ws.meta.name && [...rk.byId.values()].includes(ws.meta.player) && !inside.has(ws.meta.player)) cupOverFor(ws); },   // 12-26 主辦在比賽中判定、重打、判退賽：那場馬上停（以前對著空房間再打一分鐘，還可能打完記成戰績）
  // 2027-01-01 真的進場打的人（獎盃、獎金、球衣都照這份）：[帳號, 0 左隊／1 右隊]。開打後才算；記帳號不記座位，被替補換下場的人也還在
  roomCame: code => { const rk = rankedRooms.get(code); return rk?.started && !rk.cancelled ? cupCame(rk) : []; },
  roomIdle: code => { const rk = rankedRooms.get(code); return !!rk && !rk.started && !rk.came?.size && !hosts.get(code)?.running; },
  push: (player, msg) => { let n = 0; for (const ws of L.sockets()) if (ws.meta.player === player && ws.readyState === 1) { L.send(ws, msg); n++; } return n; },   // 回送到幾個連線（主辦不在大廳＝0，盃賽下次再送）
});
if (canWrite()) setInterval(() => cups.tick().catch(e => console.warn('[盃賽] 定時處理失敗', e && e.message)), 15e3).unref();
// 12-24 使用者「考慮到主辦方須顧慮的多種面向 來把盃賽系統完善」：大廳盃賽頁的主辦工具（js/cup.js）→ 查 cup_can_run（這場的主辦、或測試員）→ cup.mjs 的 run 改賽程表 → 回一行結果
function cupRun(ws, m) {
  const pl = ws.meta?.player, id = Number(m.id), op = String(m.op || '').slice(0, 10), int = v => (Number.isInteger(v) ? v : undefined);
  const reply = d => { if (ws.readyState === 1) L.send(ws, { k: 'cup', e: 'run', cup: { id }, op, ...d }); };
  if (!pl || !Number.isInteger(id) || id <= 0) return;
  Promise.resolve(cupRpc('cup_can_run', { p_id: id, p_user: pl })).then(ok => (ok === true
    ? cups.run(id, op, { r: int(m.r), i: int(m.i), w: int(m.w), t: int(m.t), min: int(m.min), until: int(m.until), why: maskText(clean(m.why || '')) }) : { err: '只有這場的主辦可以按' }))
    .then(reply).catch(e => { console.warn('[盃賽] 主辦工具失敗', id, op, e && e.message); reply({ err: '現在連不上，等一下再按' }); });
}
// ---------------------------------------------------------------- 12-22 盃賽替補（supabase/071 每隊 6～8 人；使用者「局間可換＋斷線先替補」）
//   rk.cup.bench[t]＝第 t 隊（房間裡的隊伍 0／1）的替補 [{ player, name }]；替補要在觀眾席（wch 觀眾、帳號在替補名單上）才能上場
//   換人＝座位代號不變、換成替補的帳號：電腦先接手（subAi）→ rk.byId 改成替補 → 叫替補的觀眾頁用這個座位代號重新進房（網頁送 fresh → unsubAi 交給他）
//   換下來的人進替補名單：比賽頁還開著就收到 cup-bench 改成觀眾（之後局間、暫停再換回來）
const seatTeam = (rk, id) => { const k = rk.plan.picks.indexOf(id), n = rk.plan.count; return k < 0 ? -1 : k < n ? 0 : 1; };
const benchWs = (set, pl) => [...set].find(o => o.readyState === 1 && o.meta?.w && o.meta.player === pl);
function cupBenchList(name, to) {
  const rk = rankedRooms.get(name), set = rooms.get(name); if (!rk?.cup?.bench || !set) return;
  const msg = JSON.stringify({ k: 'm', t: 'cup-bl', d: { bl: rk.cup.bench.map(b => b.map((x, k) => ({ k, n: String(x.name || '球友').slice(0, 20), in: benchWs(set, x.player) ? 1 : 0 }))) }, f: HOST_ID });
  for (const o of to ? [to] : set) if (o.readyState === 1 && !o.meta?.w) o.send(msg);
}
function cupBenchSwap(name, A, b, why) {
  const rk = rankedRooms.get(name), set = rooms.get(name), h = hosts.get(name);
  if (!rk?.cup?.bench || rk.result || !set || !h?.running || h.g.VM.phase === 'over') return false;
  const t = seatTeam(rk, A), bl = rk.cup.bench[t], x = bl?.[b]; if (!x) return false;
  const bw = benchWs(set, x.player); if (!bw) return false;
  const aPl = rk.byId.get(A), aName = rk.plan.names?.[A] || '球友';
  if (!h.subbed.has(A)) h.subAi(A, '換替補');   // 電腦先接手，替補連進來再交給他
  h.renameSeat?.(A, x.name);
  rk.byId.set(A, x.player); if (rk.plan.names) rk.plan.names[A] = x.name; rk.quit?.delete(A);
  bl.splice(b, 1); if (aPl) bl.push({ player: aPl, name: aName });
  const { ids, ...pub } = rk.plan;
  bw.send(JSON.stringify({ k: 'm', t: 'cup-in', d: { room: name, me: A, mode: `${pub.count}v${pub.count}`, plan: pub }, f: HOST_ID }));
  for (const o of [...set]) if (o !== bw && o.meta?.id === A && !o.meta.w) {   // 換下來的人還連著：改成觀眾；先移出房間（替補才進得來），3 秒後再關
    if (o.readyState === 1) o.send(JSON.stringify({ k: 'm', t: 'cup-bench', d: { room: name }, f: HOST_ID }));
    o.meta.replaced = true; set.delete(o); setTimeout(() => { try { o.close(4001, 'benched'); } catch (_) { /* ignore */ } }, 3000);
  }
  console.log('[盃賽]', name, '替補上場', JSON.stringify({ seat: A, out: aPl, in: x.player, why }));
  setTimeout(() => cupBenchList(name), 0);
  return true;
}
// 斷線被電腦代打的座位（本人沒連著）：同隊有替補在觀眾席就換他上
function cupBenchFill(name) {
  const rk = rankedRooms.get(name), set = rooms.get(name), h = hosts.get(name); if (!rk?.cup?.bench || !set || !h?.running) return;
  for (const A of [...h.subbed]) {
    if ([...set].some(o => o.readyState === 1 && o.meta?.id === A && !o.meta.w)) continue;   // 本人還連著（正在換回）
    const t = seatTeam(rk, A), b = (rk.cup.bench[t] || []).findIndex(x => benchWs(set, x.player));
    if (t >= 0 && b >= 0) cupBenchSwap(name, A, b, 'drop');
  }
}
// 局間休息、暫停中，場上的真人按「換某某上場」：自己下場、那位替補上場（k＋名字對得上才換，名單變了就回最新的）
function cupSubMsg(name, ws, d) {
  const rk = rankedRooms.get(name), h = hosts.get(name), me = ws.meta;
  if (!rk?.cup || !h?.running || !h.g.VM.brk || !me?.player || rk.byId.get(me.id) !== me.player || !allow('cupsub:' + me.player, 6)) return;
  const t = seatTeam(rk, me.id), b = d?.k, x = t >= 0 && Number.isInteger(b) ? rk.cup.bench?.[t]?.[b] : null;
  if (!x || String(x.name || '球友').slice(0, 20) !== String(d?.n || '')) { cupBenchList(name, ws); return; }
  if (!cupBenchSwap(name, me.id, b, 'swap')) cupBenchList(name, ws);
}
// 盃賽開打中、自己離開（或關掉網頁）的人：大廳比賽卡按「回到比賽」→ 送 cup-enter → 帶回去（跟 rk-active 一樣）
function cupEnter(ws) {
  const pl = ws.meta?.player; if (!pl) return;
  for (const [code, rk] of rankedRooms) {
    if (!rk.cup || rk.result || rk.cancelled) continue;   // cancelled：主辦重打、判棄賽關掉的房間，不能再帶人回去（要去的是新開的那間）
    const id = [...rk.byId].find(([, p]) => p === pl)?.[0];
    // 12-22 替補（071 每隊 6～8 人）：帶進觀眾席看隊友打（大廳收到 bench 就進觀眾席）
    if (!id && rk.cup.bench?.some(t => t.some(b => b.player === pl))) { const pc = rk.plan.cup || {}; L.send(ws, { k: 'cup', e: 'bench', cup: { id: rk.cup.id, name: rk.cup.name }, room: code, round: pc.round, a: pc.teams?.[0], b: pc.teams?.[1], ...(Array.isArray(pc.tn) ? { tn: pc.tn } : {}) }); return; }
    if (!id) continue;
    rk.quit?.delete(id);
    const { ids, ...pub } = rk.plan, run = !!hosts.get(code)?.running;
    L.send(ws, run ? { k: 'rk-active', room: code, mode: '6v6', me: id, plan: pub } : { k: 'mm-found', room: code, mode: '6v6', me: id, host: id === rk.plan.host, plan: pub });
    return;
  }
  L.send(ws, { k: 'error', reason: '比賽已經結束' });
}
const ranked = createRanked({ send: (ws, obj) => L.send(ws, obj), sockets: () => L.sockets(), parties, openRoom: openRankedRoom, ratingOf, locked: () => maint.rankedLock(), closed: fourOff });
// 12-16 使用者「Supabase 有辦法減少用量嗎」：每次連上大廳（打完一場回大廳、換頁）都讀兩次積分，是 Supabase 最多的一種查詢（6 小時 6000 多次）
//   → 記在記憶裡 30 分鐘；打完積分賽（rankedResult）同步改記憶裡的；伺服器重開就清空
const RATING_CACHE = new Map(), RATING_TTL = 30 * 60e3;
const LIKE_CACHE = new Map(), LIKE_TTL = 30 * 60e3;   // 12-16 讚數記 30 分鐘（帳號 → { at, n }）
const likeCacheSet = (player, n) => { if (LIKE_CACHE.size > 5000) { const old = Date.now() - LIKE_TTL; for (const [k, v] of LIKE_CACHE) if (v.at < old) LIKE_CACHE.delete(k); } LIKE_CACHE.set(player, { at: Date.now(), n }); };
async function loadRatings(ws) {
  const p = ws.meta; if (!p || !p.player || p.ratingsAt) return; p.ratingsAt = Date.now();
  const hit = RATING_CACHE.get(p.player);
  if (hit && Date.now() - hit.at < RATING_TTL) p.ratings = { '2v2': hit.ratings['2v2'] && { ...hit.ratings['2v2'] }, '6v6': hit.ratings['6v6'] && { ...hit.ratings['6v6'] } };
  else {
    const card = await playerCard(p.player);   // 12-28 兩種積分＋讚數一次（supabase/095）；null＝還沒貼，照舊
    const [a, b] = card ? [card, card] : await Promise.all([ratingsOf([p.player], '2v2'), ratingsOf([p.player], '6v6')]);
    p.ratings = card ? card.ratings : { '2v2': a.get(p.player), '6v6': b.get(p.player) };
    if (card && !card.failed) likeCacheSet(p.player, card.likes);
    if (RATING_CACHE.size > 5000) { const old = Date.now() - RATING_TTL; for (const [k, v] of RATING_CACHE) if (v.at < old) RATING_CACHE.delete(k); }
    if (!a.failed && !b.failed) RATING_CACHE.set(p.player, { at: Date.now(), ratings: { '2v2': p.ratings['2v2'] && { ...p.ratings['2v2'] }, '6v6': p.ratings['6v6'] && { ...p.ratings['6v6'] } } });
  }
  L.send(ws, { k: 'rating', ratings: { '2v2': rankView(p.ratings['2v2']), '6v6': rankView(p.ratings['6v6']) } });
  // 12-16 讚數（名條）：記 30 分鐘（以前每次連大廳都查一次，2 小時 1781 次＝Supabase 第二多）；積分賽有人點讚時伺服器直接更新這份
  try {
    const hk = LIKE_CACHE.get(p.player);
    const lk = hk && Date.now() - hk.at < LIKE_TTL ? hk.n : (await likesOf([p.player])).get(p.player);
    if (Number.isFinite(lk)) { if (!hk || hk.n !== lk || Date.now() - hk.at >= LIKE_TTL) likeCacheSet(p.player, lk); p.likes = lk; L.send(ws, { k: 'likes', likes: lk }); }
  } catch (e) { /* 048 還沒執行：不顯示讚數 */ }
  parties.refresh(p.player);
}

// ---- HTTP／WebSocket 入口
const OPS_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ? crypto.createHash('sha256').update('ops:' + process.env.SUPABASE_SERVICE_ROLE_KEY).digest('hex') : '';
// 現在連著的帳號 → 在做什麼（大廳＋房間，同一個人只算一次）。/status 的人數和監控頁的名單都用這一份，兩邊才會一致
function onlineNow() {
  const who = new Map();
  for (const ws of L.sockets()) if (ws.meta && ws.meta.player) who.set(ws.meta.player, ws.meta.status || '大廳中');
  for (const set of rooms.values()) for (const ws of set) if (ws.readyState === 1 && ws.meta && ws.meta.player) who.set(ws.meta.player, ws.meta.w ? '觀戰中' : '比賽中');
  return who;
}
// 12-15 監控頁回留言用的名字：VOLLEY_ADMINS 第一個帳號的遊戲暱稱（每 10 分鐘重查一次），查不到就寫「管理員」
let opsNameCache = { name: '', at: 0 };
async function opsName() {
  const id = [...ADMINS][0], key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (opsNameCache.name && Date.now() - opsNameCache.at < 600e3) return opsNameCache.name;
  if (id && key && /^[0-9a-f-]{36}$/i.test(id)) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=nickname&id=eq.${id}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
      const n = r.ok ? clean(((await r.json())[0] || {}).nickname) : '';
      if (n) { opsNameCache = { name: n, at: Date.now() }; return n; }
    } catch (_) {}
  }
  return opsNameCache.name || '管理員';
}
const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok ' + rooms.size + ' rooms'); return; }
  // 選伺服器頁面用：目前人數（大廳＋房間裡的帳號，同一個人只算一次）、房間數；網頁從別的網域來問，所以開放跨網域讀取（只有數字）
  if (req.url === '/status') {
    const who = onlineNow();
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: true, players: who.size, rooms: rooms.size, guests: { people: guestGate.people(), rooms: guestRooms.size(), off: guestGate.closed() }, t: Date.now() })); return;
  }
  // 12-15 使用者「可以讓手機監控也可以回訊息嗎」：監控頁送 POST /ops/chat { text }（網站函式轉過來，驗法跟 /ops 一樣）
  //   → 用管理員自己的遊戲暱稱發到大廳留言，跟在遊戲裡打字一樣；開頭打「/公告 內容」就是全模式公告
  if (req.url === '/ops/chat' && req.method === 'POST') {
    const parts = []; let size = 0;
    req.on('data', (c) => { parts.push(c); size += c.length; if (size > 4000) req.destroy(); });
    req.on('end', async () => {
      const out = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
      try {
        const want = OPS_KEY && Buffer.from(OPS_KEY), got = Buffer.from(String(req.headers['x-ops-key'] || ''));
        const ok = (!!want && got.length === want.length && crypto.timingSafeEqual(got, want)) || await accessJwtOk(req.headers['x-ops-jwt']);
        if (!ok) return out(403, { error: 'forbidden' });
        let text = ''; try { text = JSON.parse(Buffer.concat(parts).toString('utf8')).text; } catch (_) {}
        const r = L.opsChat(clean(text), await opsName(), Date.now());
        out(r.error ? 400 : 200, r);
      } catch (e) { console.warn('ops chat failed', e.message); out(500, { error: '伺服器錯誤' }); }
    });
    return;
  }
  // 12-10 手機監控頁（functions/api/ops.js）：誰在線上、在做什麼、房間、大廳留言。只讀；
  //   要帶 X-Ops-Key＝sha256("ops:" + SUPABASE_SERVICE_ROLE_KEY)（網站函式和這台都有服務金鑰，不用另外設；金鑰本身不會被送出去）
  //   12-12 網站那把金鑰跟這台不同（一直 403）→ 也收監控頁的登入憑證 X-Ops-Jwt（shared/ops-auth.mjs 驗簽章）
  if (req.url === '/ops') {
    const want = OPS_KEY && Buffer.from(OPS_KEY), got = Buffer.from(String(req.headers['x-ops-key'] || ''));
    const keyOk = !!want && got.length === want.length && crypto.timingSafeEqual(got, want);
    const reply = (ok) => {
      if (!ok) { res.writeHead(403, { 'content-type': 'text/plain' }); res.end('forbidden'); return; }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      res.end(JSON.stringify({
        players: L.players().map(({ name, status }) => ({ name, status })),
        rooms: L.publicRooms().map(({ no, name, mode, count }) => ({ no, name, mode, count })),
        matches: rooms.size,
        on: [...onlineNow()].map(([id, status]) => ({ id, status })),   /* 帳號編號只給網站函式查暱稱，函式不會往外送 */
        chats: (L.data.chats || []).slice(-50).map(({ name, text, at, gm }) => ({ name, text, at, gm: gm ? 1 : 0 }))
      }));
    };
    if (keyOk) reply(true); else accessJwtOk(req.headers['x-ops-jwt']).then(reply).catch(() => res.destroy());
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' }); res.end('volleycourt rt');
});
// 12-24 效能錯誤：一條連線的怪資料只能影響他自己，不能讓整台當掉
//   safeMsg：處理訊息時出錯 → 那一則不算（紀錄 10 秒最多一行）；pong：網頁幾秒才送一次 ping，一秒超過 10 次不回、超過 200 次或不收回覆就斷
let badMsgAt = 0;
const safeMsg = f => (raw, binary) => { try { f(raw, binary); } catch (e) { if (Date.now() - badMsgAt > 10000) { badMsgAt = Date.now(); console.warn('[連線] 看不懂的訊息', e && e.stack || e); } } };
function pong(ws) {
  const now = Date.now(); if (now - (ws.pingAt || 0) > 1000) { ws.pingAt = now; ws.pingN = 0; }
  if (++ws.pingN > 200) { ws.terminate(); return; }
  if (ws.pingN <= 10 && ws.readyState === 1 && alive(ws)) ws.send('pong');
}
const DEFLATE = { threshold: 512, serverMaxWindowBits: 13, zlibDeflateOptions: { level: 6, memLevel: 7 }, serverNoContextTakeover: false };   /* 12-05：比賽畫面是 JSON，壓縮後流量少一半以上；訊息數不變。12-20 視窗 2KB→8KB、壓縮 3→6 級（使用者「好」，台北照流量扣錢）：本機 6 對 6 比賽資料少一半，每條連線多約 24KB 記憶體。不可設 clientMaxWindowBits：iPhone Safari／Firefox 沒帶這個參數會被回 400、整個大廳連不上 */
// 12-29 使用者「今天晚上延遲超重」：台北一顆核心忙的時候，比賽訊息全擠在壓縮那條隊伍裡等（一次只壓 10 則），來回延遲跳到半秒，連 pong 也排在後面 → 比賽（/room、訪客房）送出的不壓縮，大廳照舊壓
//   流量約 3 倍。想改回壓縮不用重開：/etc/volleycourt/deflate.json 寫 {"room":1}（可加 "min":2048＝這個大小以上才壓），20 秒內生效；刪掉檔案＝不壓
const ZIP_FILE = process.env.DEFLATE_FILE || '/etc/volleycourt/deflate.json', ZIP = { room: false, min: 512 };
function readZip() { let j = {}; try { j = JSON.parse(fs.readFileSync(ZIP_FILE, 'utf8')) || {}; } catch (_) { /* 沒有檔、寫壞了＝不壓 */ } const room = j.room === 1 || j.room === true, min = Number.isFinite(j.min) ? j.min : 512; if (room !== ZIP.room || min !== ZIP.min) { Object.assign(ZIP, { room, min }); console.log('[連線] 比賽訊息', room ? `壓縮（${min} 以上）` : '不壓縮'); } }
readZip(); setInterval(readZip, 20000).unref();
const roomWs = ws => { const f = ws.send; ws.send = function (data, o, cb) { if (typeof o === 'function') { cb = o; o = undefined; } return f.call(this, data, { compress: ZIP.room && data.length >= ZIP.min, ...o }, cb); }; return ws; };
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES * 2, perMessageDeflate: DEFLATE, autoPong: false, handleProtocols: () => 'volleycourt' });
// ---- 12-24 訪客模式：/guest（排隊，server/shared/guest-queue.mjs）、/guest-room/房號（比賽，要有那個座位的票）。
//   訪客沒有登入通行證，所以不經過 verifiedPlayer；/lobby、/room 照舊一定要登入，訪客進不去。有帳號的人也進不了訪客房（/room/ 遇到訪客房號直接擋）
const gwss = new WebSocketServer({ noServer: true, maxPayload: MAX_BYTES, perMessageDeflate: DEFLATE, autoPong: false /* 網頁不會送內建 ping，不回 */, handleProtocols: () => 'volleycourt' });
const guestLog = (...a) => console.log('[訪客]', ...a.map(x => typeof x === 'string' ? x.replace(/^\[訪客\] ?/, '') : x));
const guestGate = createGuestGate({ log: guestLog, locked: () => maint.rankedLock(),
  load: () => ({ matches: [...hosts.values()].filter(h => h.running).length, busy: Date.now() - (LAG.busyAt || 0) < 60e3 }) });
const guestRooms = createGuestRooms({ gate: guestGate, log: guestLog });
const guestQueue = createGuestQueue({ openRoom: m => guestRooms.open(m.teams), locked: () => guestGate.closed(), log: guestLog });
function guestUpgrade(req, socket, head, url, reject) {
  const origin = req.headers.origin || '', ip = guestIp(req), room = url.pathname !== '/guest';
  if (ALLOWED.length && !ALLOWED.includes(origin) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return reject(403, 'Forbidden');
  const [protocol, key] = String(req.headers['sec-websocket-protocol'] || '').split(',').map(v => v.trim());
  if (protocol !== 'volleycourt') return reject(400, 'Bad Request');
  const code = url.pathname.slice('/guest-room/'.length), me = url.searchParams.get('id') || '';
  const why = guestGate.admit(ip) || (room ? null : guestGate.closed()); if (why) return reject(why === 'off' || why === 'maint' ? 503 : 429, 'Unavailable');
  if (room && !guestRooms.seatOk(code, me, key)) return reject(403, 'Forbidden');   // 房間不在、不是這個座位、票不對
  gwss.handleUpgrade(req, socket, head, ws => { roomWs(ws);
    guestGate.enter(ip); ws.on('close', () => guestGate.leave(ip)); ws.on('error', () => {});
    if (room) { guestRooms.join(ws, code, me); return; }
    ws.meta = { ip }; let t = 0, n = 0; const count = () => { const now = Date.now(); if (now - t > 10000) { t = now; n = 0; } if (++n > 30) ws.terminate(); };   // 排隊用不到幾則
    for (const e of ['message', 'ping', 'pong']) ws.on(e, count);
    guestQueue.join(ws);
  });
}
server.on('upgrade', async (req, socket, head) => {
  socket.on('error', () => {});   // 12-24 握手中途（例如正在查登入）對方斷線：沒接住會讓整台當掉
  const reject = (code, text) => { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/guest' || url.pathname.startsWith('/guest-room/')) return guestUpgrade(req, socket, head, url, reject);
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9_-]{1,64})$/), lobby = url.pathname === '/lobby';
    if (!m && !lobby) return reject(404, 'Not Found');
    if (m && GUEST_CODE.test(m[1])) return reject(403, 'Forbidden');   // 訪客房號不能當一般房間用
    const origin = req.headers.origin || '';
    if (ALLOWED.length && !ALLOWED.includes(origin) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return reject(403, 'Forbidden');
    const id = (url.searchParams.get('id') || '').replace(/[^\w-]/g, '').slice(0, 40);
    if (!id || id === HOST_ID) return reject(400, 'Bad Request');   /* srv 是伺服器裁判的代號，任何人都不能用 */
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (!allow('ip:' + ip, 120)) return reject(429, 'Too Many Requests');
    const [protocol, token] = String(req.headers['sec-websocket-protocol'] || '').split(',').map(v => v.trim());
    let player;
    try { player = protocol === 'volleycourt' && (process.env.ALLOW_DEV_TOKEN === '1' && token === 'dev.local.token' ? 'dev-' + id : await verifiedPlayer(token)); }   /* 測試通行證只在本機開發時開 ALLOW_DEV_TOKEN=1 才收 */
    catch (e) { console.warn('auth unavailable', e.name); return reject(503, 'Service Unavailable'); }
    if (!player) return reject(401, 'Unauthorized');
    if (!allow('acct:' + player, 30)) return reject(429, 'Too Many Requests');
    if (lobby) {
      const t = url.searchParams.get('token');
      if (!/^[\w-]{8,40}$/.test(id) || !/^[\w-]{24,80}$/.test(t || '')) return reject(400, 'Bad Request');
      wss.handleUpgrade(req, socket, head, ws => { ws.on('error', () => {}); L.join(ws, id, t, player, url.searchParams.get('pd') === '1'); });   // 超大訊息、斷線的錯誤要接住
    } else wss.handleUpgrade(req, socket, head, ws => { ws.on('error', () => {}); roomEnter(roomWs(ws), m[1], id, player, url.searchParams.get('b') === '1', url.searchParams.get('re') === '1').catch(e => { console.warn('[房間] 進房失敗', e && e.message); ws.close(1011, 'join failed'); }); });
  } catch (e) { console.warn('upgrade failed', e.message); reject(500, 'Internal Server Error'); }
});
keepAlive(wss); keepAlive(gwss);
server.listen(PORT, '127.0.0.1', () => console.log('volleycourt rt listening on', PORT));
