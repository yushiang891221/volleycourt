// B5：伺服器當房主。房間裡有人（房主，網址 &srv=1）送「srv-start」時，伺服器開一份比賽核心當房主，
// 用跟網頁房主一模一樣的訊息（vm 開賽／事件、st 狀態快照、match-frame 比賽畫格、match-ack）跟大家溝通；
// 所有真人都當加入者：照伺服器的結果顯示，自己擊球時先預測、再送 match-claim 給伺服器確認。
import fs from 'node:fs';
import * as THREE from 'three';
import { createGameCore } from './game-core.mjs';
const VENUE = fs.readFileSync(new URL('./venue-bs-shenjing.json', import.meta.url), 'utf8');
export const HOST_ID = 'srv';
const TICK = 1000 / 60;
const SUB_MS = 5000;   // 2026-12-10 使用者：積分賽有人斷線（沒回比賽畫格）5 秒就由電腦代打（以前 60 秒）；他連回來（重新整理、關掉網頁再從大廳回來）就換回自己打
// 12-22 使用者「伺服器斷線才自動暫停 某個人自己斷線不暫停」：只有幾個人沒回畫格 → 比賽照打、5 秒換電腦（盃賽先換替補）；
//   全部真人同時沒回（伺服器那邊斷線）才暫停：有人回來後最多再等其他人 10 秒、全部都沒回來最多等 60 秒，還沒回來的換電腦接手
const PART_MS = 10000, ALL_MS = 60000;
const BACK_WAIT = 12000;   // 來回打到一半不換人，最多等 12 秒（一球很少打這麼久）
const BACK_GRACE = 5000;   // 換回來後多給 5 秒載入（網頁還沒開好、還沒回畫格不會馬上又被電腦接手）
// 道具模式統計（2026-12-08 使用者：記錄每種道具用了幾次、有沒有真的影響得分，累積幾天真人資料再調強弱）：每場一行 JSON
const FUN_LOG = new URL('../../logs/fun-items.jsonl', import.meta.url);
const SOFT = { sta: '體力', net: '連線畫面', peer: '別人的畫面', emo: '表情' };   // 出錯只略過的步驟
const FUN_KINDS = ['water', 'banana', 'ice', 'smoke', 'shrink', 'shield', 'pan', 'dash', 'spring', 'magnet'];

// 位置裡要拿來算的欄位：手上的球 b 要三個有限數字、拋球 tp 要八個，不是就當沒有（12-24；以前 b:{} 會讓整台當掉）
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
function cleanSt(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return {};
  if ((d.b == null || nums(d.b, 3)) && (d.tp === undefined || nums(d.tp, 8))) return d;
  const o = { ...d }; if (o.b != null && !nums(o.b, 3)) o.b = null; if (!nums(o.tp, 8)) delete o.tp; return o;
}
export class MatchHost {
  // publish(t, d)：把訊息送給房間裡所有人（寄件人是 srv）
  // warn：出錯用的，預設 console.warn——台北的 err-log.mjs 會把它送進錯誤紀錄（log 只寫在主機上，看不到）
  constructor(publish, log = () => {}, warn = (...a) => console.warn(...a)) {
    this.warn = warn; this.softs = new Map(); this.soft = (k, e) => this.softFail(k, e);
    this.result = null; this.pointLog = [];
    this.frameTimes = new Map(); this.frameAcks = null; this.paused = false; this.away = new Map(); this.tells = new Set();
    this.publish = (t, d) => {
      if (t === 'vm' && d?.e === 'result') this.result = structuredClone(d);
      if (t === 'match-frame' && this.frameAcks) {
        this.frameTimes.set(d.frame, performance.now());
        while (this.frameTimes.size > 128) this.frameTimes.delete(this.frameTimes.keys().next().value);
        d = { ...d, paused: this.paused };
      }
      publish(t, d);
    };
    this.log = log; this.timer = null; this.last = 0;
    const g = this.g = createGameCore();
    g.setState(JSON.parse(VENUE));
    g.NET.on = true; g.NET.me = HOST_ID; g.NET.name = '伺服器裁判';
    g.NET.tx = { kind: 'cf', publish: (t, d) => this.publish(t, d) };
    g.walk.x = 40; g.walk.z = 40;   // 伺服器自己不在場上
  }
  // d：{ c: {id, x, z, rot}, sg, six, count, seats: [[id|null…],[…]], rules: {speed, …} }
  // 冰凍彈落地（2026-12-08）：VM.funIce 本地座標，t0～t1 用 VM.t，key＝哪一球（死球就不算）；一球最多 6 片
  iceAt(d) {
    const g = this.g, VM = g.VM, key = `${VM.setNo || 1}:${VM.sc}`, L = (VM.funIce || []).filter((p) => p.key === key); if (L.length >= 6) return;
    const [x, z] = g.vmL(d.t[0], d.t[2]), dur = Math.max(0.3, Math.min(3, +d.dur || 1));
    L.push({ x, z, r: 1.8, t0: VM.t + dur, t1: VM.t + dur + 10, key }); VM.funIce = L;
  }
  // 煙霧彈（12-25 使用者：電腦隔著布或煙看球，反應慢一點）：落地後沿著對面網前 0.9 m 一道煙，15 秒或球穿過去就散（engine/ai.js vmVeilStep）
  smokeAt(d) {
    const g = this.g, VM = g.VM, [x] = g.vmL(d.t[0], d.t[2]), dur = Math.max(0.3, Math.min(3, +d.dur || 1));
    VM.funSmoke = { x: (x < 0 ? -1 : 1) * 0.9, t0: VM.t + dur, t1: VM.t + dur + 15, key: `${VM.setNo || 1}:${VM.sc}`, s: 0 };
  }
  // 電腦用磁鐵（2026-12-08，跟網頁 07-z-fun-items2 itMagAi 同一套）：球在自己場地、9 m 內 → 吸到胸前原地打高到網前，算這個電腦碰一下
  aiMagnet(a) {
    const g = this.g, VM = g.VM, bl = VM.ball; if (!bl || !bl.m || !bl.v || VM.phase !== 'rally' || a.down > 0 || !g.vbLaunch || !g.vmOnTouch) return;
    const s = g.vmSide(a.team), p = bl.m.position, [blx] = g.vmL(p.x, p.z), [ax, az] = g.vmW(a.x, a.z), dx = p.x - ax, dz = p.z - az, dl = Math.hypot(dx, dz) || 1;
    if (dl > 9.5 || blx * s < 0.3 || p.y < 0.4 || p.y > 6 || (VM.touch.team === a.team && (VM.touch.last === a.id || VM.touch.n >= 3))) return;
    const V = p.constructor, H = new V(ax + (dx / dl) * 0.45, 1.1 * (a.smallT > VM.t ? 0.6 : 1), az + (dz / dl) * 0.45);
    const [tx, tz] = g.vmW(Math.max(1.5, Math.min(8.5, Math.abs(a.x) - 0.8)) * s, a.z), vy = Math.sqrt(2 * 9.8 * 3.4), Tt = vy / 9.8 + Math.sqrt((2 * (H.y + 3.4 - 1.0)) / 9.8);
    p.copy(H); VM.magNoSim = true; try { g.vbLaunch(bl, H, new V((tx - H.x) / Tt, vy, (tz - H.z) / Tt), 'bump', 0.9, false, a.id); g.vmOnTouch(bl, a.id, 'bump'); } finally { VM.magNoSim = false; }   // magNoSim：旁邊的隊友不算一起碰
    a.vx = 0; a.vz = 0; a.tx = a.x; a.tz = a.z;
  }
  start(d) {
    this.ownerAt = this.ownerStAt = performance.now(); this.ownerNext = null;
    this.result = null; this.fun = d && d.rules && typeof d.rules.fun === 'string' ? d.rules.fun : null;   // 娛樂模式（道具模式才收 fun-item）
    const g = this.g, st = g.state;
    if (!d || !d.c || !Array.isArray(d.seats) || d.seats.length !== 2) throw new Error('開賽資料不完整');
    // 場上只留這場比賽的球場。伺服器的場館檔是舊的（球場在別的位置、橫著放），網頁的球場編號又是每次載入隨機給的、一定對不到：
    //   以前只是「再加一座」，舊球場的網子還在，變成一面看不見的網子——扣球飛到一半沒人碰卻折一下（2026-11-30 使用者影片）
    const c = st.items.find(i => i.type === 'vb' && i.id === d.c.id) || { id: String(d.c.id), type: 'vb' };
    st.items = st.items.filter(i => i.type !== 'vb').concat(c);
    Object.assign(c, { x: +d.c.x || 0, z: +d.c.z || 0, rot: +d.c.rot || 0 });   // 用網頁那邊的球場位置
    if (g.BALL_OPEN) { g.BALL_OPEN.sand = d.rules?.map === 'beach' || d.rules?.map === 'snow' || d.rules?.map === 'paddy'; g.BALL_OPEN.wet = d.rules?.map === 'paddy';   /* 12-21 聖誕雪地：跟沙灘一樣，沒有牆、落地陷進雪裡不彈 */ g.BALL_OPEN.on = g.BALL_OPEN.sand || d.rules?.map === 'arena'; }   // 沙灘、大型體育館：沒有牆、沒有屋頂，球不會撞牆彈回來（2026-12-11）
    if (d.rules) { g.VB.ts = 0.7;   /* 12-16 全部模式（含道具）統一 70%（12-16 晚使用者「固定都70%就好」），跟網頁一樣 */ if (g.vmApplyRoomRules) g.vmApplyRoomRules(d.rules); }
    const seats = d.seats.map(t => t.map(id => (typeof id === 'string' && id ? id : null)));
    this.frameAcks = d.requireFrameAck ? new Map(seats.flat().filter(Boolean).map(id => [id, performance.now()])) : null;
    this.frameTimes.clear(); this.paused = false; this.missAt = new Map(); this.subbed = new Set(); this.subInfo = new Map(); this.wantBack = null; this.forfeitBy = null;
    this.away = new Map(); this.tells = new Set();   // 12-24 away：網頁說「我切走了」的人（id → hid 頁面藏起來／blur 點到別的視窗）；tells：網頁會說自己切走的人（沒說＝真的沒回應）
    this.itStat = this.fun === 'items' ? { at: Date.now(), six: !!d.six, k: {}, pend: [], last: null, done: false } : null;
    if (d.six) g.vm6Start(c, d.sg === 1 ? 1 : -1, {}, seats); else g.vmStart(c, d.sg === 1 ? 1 : -1, null, [], seats);
    g.VM.funCloth = this.fun === 'cloth'; g.VM.funSmoke = null;   // 黑布模式：電腦隔著布反應慢一點（engine/ai.js vmVeil）
    this.pointLog = g.VM.pointLog = []; g.VM.pSnap = null;   // 12-22 詳細對戰紀錄：每一分一筆（src/gym/game/12-match-2v2.js vmPLogPoint），只留在伺服器，server.mjs 結算時讀；棄權結束也留到當下
    // 2026-12-06：AI 帳號的能力卡（伺服器配對時給的；每項限制在 ±0.45，網頁送來的也不能超過）
    const bots = d.rules && d.rules.bots && typeof d.rules.bots === 'object' ? d.rules.bots : {};
    for (const [id, a] of g.VM.ai) { const p = bots[id] && bots[id].prof; if (!p || typeof p !== 'object' || !p.s || typeof p.s !== 'object') continue;
      const s = {}; for (const [k, v] of Object.entries(p.s)) if (Number.isFinite(v)) s[k] = Math.max(-0.45, Math.min(0.45, v));
      a.prof = { style: Number.isInteger(p.style) ? p.style : 0, s }; }
    const rkT = d.rules && Array.isArray(d.rules.rk) ? d.rules.rk : null;   // 菜鳥程度（積分很低時電腦更弱，0～1）
    this.rkT = d.rules && d.rules.weak === 1 ? null : rkT; this.weak = !!(d.rules && d.rules.weak === 1);   // 12-30 盃賽：沒來的位子最弱；打到一半斷線的代打不套（rkT 只給斷線代打用）
    if (rkT) for (const a of g.VM.ai.values()) { const v = +rkT[a.team]; if (v > 0) a.rk = Math.min(1, v); }
    // 真人暱稱（房主開賽時給的）：播報（例如「發球超過 8 秒（小明）」）、結算才不會寫「球友」
    const names = d.names && typeof d.names === 'object' ? d.names : {};
    for (const id of seats.flat()) if (id && typeof names[id] === 'string' && names[id].trim()) { const n = names[id].trim().slice(0, 24); g.VM.names[id] = n; if (g.VM.startData?.names) g.VM.startData.names[id] = n; }
    this.last = performance.now(); this.perf = null;
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), TICK);
    this.log('match start', JSON.stringify({ six: !!d.six, seats, ...(this.weak ? { ai: [...g.VM.ai.values()].map(a => [a.lv, a.rk || 0]) } : {}) }));   // ai（盃賽）：補的電腦多強，有人問得查得到
  }
  // 12-24 效能錯誤查到：暫停那段、收訊息那段沒有保護，一則怪資料就讓整台伺服器當掉、所有房間一起斷 → 出錯只收掉這一場
  tick() { try { this.tickOnce(); } catch (e) { this.fail(e); } }
  // 12-26 小錯不停整場（79ed446d：真人蹲著舉球，更新人形那步出錯，整場積分賽停掉不計分）：同一種錯第一次馬上寫紀錄，之後只計次，比賽停的時候寫總數
  softFail(k, e) {
    const key = k + '|' + (e && e.message || e), n = this.softs.get(key); if (n) { this.softs.set(key, n + 1); return; }
    if (this.softs.size >= 20) { this.softMore = (this.softMore || 0) + 1; return; }   // 一場最多記 20 種，免得訊息每次都不一樣時灌爆
    this.softs.set(key, 1); this.log('soft error', k, e && e.stack || e);
    this.warn(`[比賽] 小錯略過（${SOFT[k] || k}），比賽照打`, e instanceof Error ? e : new Error(String(e)), JSON.stringify({ six: !!this.g.VM.six, sc: this.g.VM.sc, phase: this.g.VM.phase }));
  }
  softFlush() {
    if (!this.softs.size) return;
    this.log('soft errors', JSON.stringify({ list: [...this.softs], more: this.softMore || 0 })); this.softs.clear(); this.softMore = 0;
  }
  fail(e) { this.warn('[比賽] 出錯停場，這場不計分', e instanceof Error ? e : new Error(String(e))); this.log('match error', e && e.stack || e); this.stop(); this.publish('srv-fail', { why: String(e && e.message || e).slice(0, 200) }); }   // 叫大家改回房主電腦裁判
  // 12-25 房裡暫時沒人（網路斷了，server.mjs 留 20 秒）：比賽停在原地；回來時跟暫停一樣，把用時鐘算的時間往後挪，接著打
  rest() { this.hold ||= performance.now(); }
  wake() {
    if (!this.hold) return; const ms = performance.now() - this.hold, V = this.g.VM; this.hold = 0;
    for (const key of ['whT', 'srvDl']) if (Number.isFinite(V[key])) V[key] += ms;
    this.last = performance.now(); if (V.wire) V.wire.dirty = true;
  }
  tickOnce() {
    const now = performance.now(); let dt = (now - this.last) / 1000; this.last = now;
    this.tickPerf(now, dt);
    if (this.hold) return;
    // 12-22 伺服器自己卡住（兩格隔超過 1 秒）：這段時間大家都不可能回畫格 → 回報時間往後挪，不算他們斷線
    if (dt > 1 && this.frameAcks) { const gap = dt * 1000 - TICK; for (const [id, at] of this.frameAcks) this.frameAcks.set(id, at + gap); for (const [id, at] of this.missAt || []) this.missAt.set(id, at + gap); }
    dt = Math.min(0.05, Math.max(0, dt));
    if (this.frameAcks && this.g.VM.on && this.g.VM.phase !== 'over') {
      for (const id of this.frameAcks.keys()) if (this.subbed.has(id)) this.frameAcks.delete(id);   // 12-22 已經電腦代打的人不算（不然會被當成「全部斷線」而暫停）
      let missing = [...this.frameAcks].filter(([, at]) => now - at > 3000).map(([id]) => id);
      for (const id of this.missAt.keys()) if (!missing.includes(id)) this.missAt.delete(id);   // 回來了：重新計時
      for (const id of missing) if (!this.missAt.has(id)) this.missAt.set(id, now - 3000);
      // 12-24 自己切走視窗的人不是斷線：時間到就換電腦，不算在「全部斷線」裡，也不讓還在打的人停下來等他（以前剛好另一個人慢 3 秒就整場暫停，最多等 10 秒）
      for (const id of missing) if (this.away.has(id) && now - this.missAt.get(id) >= SUB_MS) this.subAi(id);
      missing = missing.filter(id => !this.away.has(id) && !this.subbed.has(id));
      const here = [...this.frameAcks.keys()].filter(id => !this.away.has(id)).length, all = here >= 2 && missing.length === here;   // 全部真人一起沒回＝伺服器那邊斷線
      if (!this.paused && !all) {   // 只有幾個人斷線：不暫停，5 秒換電腦
        const late = missing.filter(id => now - this.missAt.get(id) >= SUB_MS);
        for (const id of late) this.subAi(id);
        missing = [];
      } else if (this.paused && missing.length) {
        if (all) this.partAt = 0; else this.partAt ||= now;
        // 有人回來了、其他人 10 秒還沒回；或全部 60 秒都沒回 → 還沒回來的換電腦，比賽繼續
        if ((this.partAt && now - this.partAt > PART_MS) || now - this.pauseAt > ALL_MS) { for (const id of missing) this.subAi(id); missing = []; }
      }
      if (missing.length) {
        if (!this.paused) { this.paused = true; this.pauseAt = now; this.partAt = 0; this.log('match paused', JSON.stringify({ missing, sc: this.g.VM.sc })); }
        // 暫停物理、AI 和比賽時間，但持續送畫格以確認玩家恢復接收。
        if (now - (this.pauseSent || 0) > 400) {
          this.pauseSent = now; this.g.NET.forceSt = true; this.g.VM.wire.dirty = true;
          this.g.hostNet(0, now, this.soft); this.g.vmWireTick();
        }
        return;
      }
      if (this.paused) {
        const elapsed = now - this.pauseAt;
        for (const key of ['whT', 'srvDl']) if (Number.isFinite(this.g.VM[key])) this.g.VM[key] += elapsed;
        this.paused = false; this.g.VM.wire.dirty = true;
        this.log('match resumed', JSON.stringify({ ms: Math.round(elapsed), sc: this.g.VM.sc }));
      }
    }
    if (this.itStat) this.itTrack();
    if (this.wantBack?.size) for (const [id, w] of [...this.wantBack]) {   // 等死球要回來的人：一死球就換回（等太久也換）
      if (this.g.VM.phase === 'rally' && now - w.t0 < BACK_WAIT) continue;
      if (!this.subbed.has(id) || now - w.at > (w.fresh ? 60000 : 5000)) { this.wantBack.delete(id); continue; }   // 網頁每 4 秒問一次；沒再問＝又離開了
      if (now - w.at > 4500) continue;   // 剛重開網頁的人只問一次：太久沒收到他任何消息就先不換（換了場上會空一個人），再收到才換（receive）
      this.receive('room-match-sync', { fresh: w.fresh }, id); if (this.subbed.has(id)) this.wantBack.delete(id);
    }
    const t0 = performance.now();
    const sg0 = this.g.VM.sg;
    try { this.g.hostStep(dt, this.soft); } catch (e) { this.fail(e); }   // 比賽途中出錯
    if (this.g.VM.sg !== sg0) this.log('swap sides', JSON.stringify({ sg: this.g.VM.sg, set: this.g.VM.setNo || 1, sc: this.g.VM.sc }));   // 12-26 換邊記一行（12-25 盃賽有人換邊後站在對面，紀錄裡查不到）
    if (this.g.VM.phase === 'over' || !this.g.VM.on) {
      // 2026-11-20：每一格是先送狀態、再更新比賽，打完那一格的「結束」以前沒送出去就停了 → 網頁以為伺服器斷線、房主電腦在背景自動開一局。停之前強制送最後一次
      try { const g = this.g; g.NET.forceSt = true; if (g.VM.wire) g.VM.wire.dirty = true; g.hostNet(0, performance.now(), this.soft); if (g.vmWireTick) g.vmWireTick(); } catch (e) { this.log('final state error', e && e.message); }
      this.stop();
    }
    this.tickPerf(null, 0, performance.now() - t0);
  }
  /* 12-22 使用者「6vs6真人 會稍微有點卡」→ 量伺服器每格：算一格花幾毫秒（cost）、兩格之間隔多久（gap，正常 16.7 ms，整台忙時會拉長）。
     只記數字，比賽結束寫一行到台北紀錄（tick perf），不多送任何訊息；以後卡頓可以分出是伺服器慢還是玩家網路 */
  tickPerf(now, dt, cost) {
    const P = this.perf || (this.perf = { n: 0, sum: 0, max: 0, c10: 0, c30: 0, gapMax: 0, g50: 0, g100: 0 });
    if (now != null) { const gap = dt * 1000; if (P.n) { P.gapMax = Math.max(P.gapMax, gap); if (gap > 50) P.g50++; if (gap > 100) P.g100++; } return; }
    P.n++; P.sum += cost; P.max = Math.max(P.max, cost); if (cost > 10) P.c10++; if (cost > 30) P.c30++;
  }
  perfFlush() {
    const P = this.perf; this.perf = null;
    if (!P || P.n < 60) return;
    const six = !!this.g.VM.six, real = [...(this.g.VM.team?.[0] || []), ...(this.g.VM.team?.[1] || [])].filter(id => id && !this.g.VM.ai.has(id)).length;
    this.log('tick perf', JSON.stringify({ six, real, n: P.n, avg: +(P.sum / P.n).toFixed(2), max: Math.round(P.max), c10: P.c10, c30: P.c30, gapMax: Math.round(P.gapMax), g50: P.g50, g100: P.g100 }));
  }
  // 12-25 房主斷線比賽照打（換下一位當房主），電腦的道具改由新房主那台算 → 這裡也要跟著換人，不然新房主送的都不收（電腦踩香蕉不倒、鞋子鍋子沒用）。只影響道具模式
  //   term＝這間房換過幾次房主（js/room-settings.js）。房間設定誰都能送，所以只有原房主真的不在了才換：
  //   1. term 比較大，而且原房主 1.5 秒沒送任何東西（在場的人每秒送十幾次位置）　2. 原房主 12 秒沒送房間設定（房主每 5 秒送一次；他回來但已經不是房主、或兩個人同時接手退掉的那個，都會停送）
  //   不看他有沒有座位：沒下場的人也會接到房主，電腦的道具一樣是他那台在算
  ownerSays(id, term) {
    const now = performance.now();
    if (id === this.owner) { this.ownerTerm = Math.max(this.ownerTerm ?? 0, term); this.ownerStAt = now; return; }
    if (!this.owner) return;
    if ((term > (this.ownerTerm ?? 0) && now - this.ownerAt > 1500) || now - this.ownerStAt > 12000) { this.owner = id; this.ownerTerm = term; this.ownerAt = this.ownerStAt = now; this.ownerNext = null; } else this.ownerNext = { id, term };
  }
  // 房裡的人送來的訊息（擊球請求、位置、量延遲…）
  receive(t, d, from) {   // 怪資料：那一則不算，比賽照打（12-24；紀錄 10 秒最多一行，免得被灌爆）
    try { this.receiveMsg(t, t === 'st' ? cleanSt(d) : d, from); } catch (e) { if (!(Date.now() - this.badAt < 10000)) { this.badAt = Date.now(); this.log('receive error', String(t).slice(0, 20), from, e && e.message); } }
  }
  receiveMsg(t, d, from) {
    if (from === HOST_ID || t === 'chat') return;   // 聊天跟裁判無關（server.mjs 已經轉給大家）；以前交給比賽核心會記「RoomChat is not defined」
    if (from === this.owner) this.ownerAt = performance.now();
    { const q = this.wantBack?.get(from); if (q) q.at = performance.now(); }   // 等著換回的人還在（tick）
    if (this.subbed?.has(from)) {   // 電腦代打中：他送來的擊球、位置都不算；他要比賽資料＝連回來了 → 換回他打
      if (t !== 'room-match-sync') return;
      if (this.result) { this.publish('vm', this.result); return; }   // 12-24 代打時比賽已經打完：他回來只補送結算（以前什麼都沒回，會停在空球場）
      if (!this.unsubAi(from, !!d?.fresh)) {
        // 12-11：還不能換回（剛換回又斷，要等久一點）→ 再告訴他一次「你現在是電腦代打」：網頁斷線時漏掉 e:'sub' 會以為自己還在打（擊球都不算），
        //   收到才會停下來、每 4 秒問一次（vmAskBack）。別人的網頁已經把他當電腦，收到不會怎樣
        const VM = this.g.VM; if (VM.on && VM.phase !== 'over' && VM.ai.has(from)) this.publish('vm', { e: 'sub', id: from, name: VM.names[from], team: VM.team?.[0]?.includes(from) ? 0 : 1, look: this.looks?.get(from) || null });
        return;
      }
    }
    if (t === 'st' && d && typeof d === 'object') this.noteLook(from, d);
    if (t === 'match-frame-ack') {
      if (d?.away) { if (this.frameAcks?.has(from)) this.away.set(from, d.away === 'hid' ? 'hid' : 'blur'); return; }   // 切走了：不算有回報
      this.away.delete(from); if (d?.w) this.tells.add(from);
      { const w = this.g.VM.wire; if (w && typeof d?.down === 'string' && d.down.length < 80 && d.session === w.session) (w.downs ||= new Map()).set(from, d.down); }   // 他畫面上球落地了、沒碰到（12-match vmJudge 不用再等他）
      const sent = this.frameTimes.get(d?.frame), now = performance.now();
      if (this.frameAcks?.has(from) && d?.session === this.g.VM.wire?.session && sent != null && now - sent < 2500) this.frameAcks.set(from, now);
      return;
    }
    if (t === 'room-match-sync') {
      if (d?.stalled && (!this.lastStallLog || Date.now() - this.lastStallLog > 10000)) {
        this.lastStallLog = Date.now();
        const w = this.g.VM.wire;
        this.log('client stalled', JSON.stringify({ from, running: this.running, sc: this.g.VM.sc, phase: this.g.VM.phase, serverFrame: w?.frame, sameSession: d.session === w?.session, clientFrame: d.frame, received: d.received, rejected: d.rejected, rxAge: d.rxAge }));
      }
      if (this.result) { this.publish('vm', this.result); return; }
      if (this.g.VM.on && this.g.VM.startData) { this.publish('vm', this.g.VM.startData); this.g.NET.forceSt = true; if (this.g.VM.wire) this.g.VM.wire.dirty = true; this.serveAgain(from); }
      return;
    }
    if (t === 'room-settings' && this.fun === 'items' && d?.e === 'state' && Array.isArray(d.order) && d.order[0] === from && Number.isInteger(d.term) && d.term >= 0 && d.term < 1e6) this.ownerSays(from, d.term);
    if (this.paused && !['st', 'ping', 'pong'].includes(t)) return;
    // 道具模式（2026-12-07 使用者：電腦踩到香蕉要真的滑倒）：房主那台判斷電腦踩到香蕉會送 fun-item slip →
    //   伺服器讓那個電腦躺 2.8 秒（engine/ai.js a.down：不能動、不能碰球）。只收開賽的房主送的、道具模式才收、同一個電腦 4 秒內只算一次
    if (t === 'fun-item') {
      if (from !== this.owner && this.ownerNext?.id === from) this.ownerSays(from, this.ownerNext.term);   // 剛接手時原房主才斷不久，還沒換：他用到道具時再看一次
      this.itNote(d, from);
      // 電腦被道具打到、電腦用磁鐵（2026-12-08 使用者：伺服器裁判時效果要跟單機一樣）：房主那台判斷／決定後送 by＝電腦的訊息，伺服器照著做
      const VM = this.g.VM, aiBy = this.fun === 'items' && d && typeof d.by === 'string' && VM.ai.has(d.by) && (!this.owner || from === this.owner) ? VM.ai.get(d.by) : null;
      if (aiBy && d.k === 'wet') { aiBy.kt = Math.max(aiBy.kt || 0, 0.6); return; }   // 水球打中：愣住 0.6 秒（engine/ai.js a.kt）
      if (aiBy && d.k === 'small') { aiBy.smallT = VM.t + 8; return; }   // 縮小光線：8 秒跳得低、碰球不準（engine/ai.js aiSmall）
      if (aiBy && d.k === 'mag' && d.off) { this.aiMagnet(aiBy); return; }
      // 冰凍彈：誰丟的都算（電腦的要房主送），照丟的目標點、飛行時間自己算什麼時候在哪裡結冰（engine/ai.js aiOnIce 讓電腦在上面滑）
      if (this.fun === 'items' && d && d.k === 'throw' && d.it === 'ice' && Array.isArray(d.t) && d.t.length === 3 && d.t.every(Number.isFinite) && (d.by === from || aiBy)) { this.iceAt(d); return; }
      if (this.fun === 'items' && d && d.k === 'throw' && d.it === 'smoke' && Array.isArray(d.t) && d.t.length === 3 && d.t.every(Number.isFinite) && (aiBy || (d.by === from && VM.team?.some((t) => t?.includes(from))))) { this.smokeAt(d); return; }
      // 磁鐵（2026-12-08）：玩家用磁鐵把球吸到手上 → 記下時間，接著那個擊球請求（帶 mag）裁判放寬檢查（game-core vmWireClaim）
      if (this.fun === 'items' && d && d.k === 'mag' && d.off && [...(this.g.VM.team?.[0] || []), ...(this.g.VM.team?.[1] || [])].includes(from)) { (this.g.VM.magAt || (this.g.VM.magAt = new Map())).set(from, performance.now()); return; }
      // 電腦用衝刺鞋／彈簧鞋／平底鍋（2026-12-08 使用者：電腦要會用全部道具）：房主那台決定、伺服器照著設在電腦身上（engine/ai.js a.dashT／a.springN、game-core vmBlockTest a.panT）
      if (this.fun === 'items' && d && ['dash', 'spring', 'pan'].includes(d.k) && !d.off && typeof d.by === 'string' && (!this.owner || from === this.owner)) {
        const a = this.g.VM.ai.get(d.by), t = this.g.VM.t; if (!a) return;
        if (d.k === 'dash') a.dashT = t + 8; else if (d.k === 'spring') a.springN = 1; else { a.panT = t + 8; a.panSeq = this.g.VM.srvSeq; } return;   // panSeq：只在這一球算（engine/ai.js aiPanBusy）
      }
      // 電腦收起平底鍋（2026-12-10：拿著鍋子不能碰球，房主那台在球過網到它那邊時替它收）
      if (this.fun === 'items' && d && d.k === 'pan' && d.off && typeof d.by === 'string' && (!this.owner || from === this.owner)) { const a = this.g.VM.ai.get(d.by); if (a) a.panT = 0; return; }
      if (this.fun !== 'items' || !d || d.k !== 'slip' || typeof d.by !== 'string' || (this.owner && from !== this.owner)) return;
      const a = this.g.VM.ai.get(d.by), now = performance.now(); if (!a || a.down > 0 || (a.slipAt != null && now - a.slipAt < 3500)) return;   // 2026-12-08 使用者：踩到香蕉還能扣球 → 房主畫面上踩到時伺服器這邊常常已經起跳（畫面慢一點），以前在空中就不算；現在一律倒（空中＝摔下來，扣不到）
      a.slipAt = now; a.down = 2.8; a.downPose = [10, 11, 12, 24].includes(d.pose) ? d.pose : 10; return;
    }
    if (t === 'match-claim' && process.env.DEBUG_CLAIM === '1') this.debugClaim(d, from);
    const seen = t === 'match-claim' && d && this.g.VM.wire ? this.g.VM.wire.seen.has(`${from}:${d.id}`) : true;
    try { this.g.netOnMessage(t, d, from); } catch (e) { this.log('receive error', t, e && e.message); }
    // 擊球被拒絕：一律記下原因（玩家回報「扣完球突然甩出去」時查得到）；同一個請求重送不重複記
    if (!seen && process.env.DEBUG_CLAIM !== '1' && this.g.VM.wire?.seen.get(`${from}:${d.id}`) === false) { this.log('claim rejected'); this.debugClaim(d, from); }
  }
  // 除錯：擊球請求為什麼被拒（DEBUG_CLAIM=1 時才印）
  debugClaim(d, from) {
    if (Date.now() - (this.clAt || 0) > 60000) { this.clAt = Date.now(); this.clN = 0; } if (++this.clN > 60) return;   // 一場一分鐘最多記 60 筆
    if (!Array.isArray(d?.ball?.p)) { this.log('claim', JSON.stringify({ from, bad: '沒有球的位置' })); return; }
    const g = this.g, w = g.VM.wire, now = performance.now(), peer = g.NET.peers.get(from)?.last;
    const ev = w?.event, end = g.VM.phase === 'dead' ? String(this.pointLog?.at(-1)?.why || '').split(/[（・]/)[0] : '';
    const at = Math.min(now, Math.max(now - 900, d.at));
    const hist = w ? w.history.filter(h => h.seq === d.base && Math.abs(h.at - at) < 150 && !h.floor) : [];
    const near = hist.length ? Math.min(...hist.map(h => Math.hypot(...h.p.map((n, i) => n - d.ball.p[i])))) : null;
    this.log('claim', JSON.stringify({ from, kind: d.kind, phase: g.VM.phase, session: d.session === w?.session, round: [d.round, w?.order.round], base: [d.base, w?.order.seq], atAge: Math.round(now - d.at), hist: hist.length, near, peer: peer ? Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]).toFixed(2) : null, team: g.VM.team[0].includes(from) ? 0 : g.VM.team[1].includes(from) ? 1 : -1,
      ...(ev && w.order.seq !== d.base ? { first: [ev.actor === from ? '自己' : ev.actor, ev.kind], gap: w.hitAt ? Math.round(d.at - w.hitAt) : null } : {}), ...(end ? { end } : {}) }));   // 12-26 first＝誰先碰到了；gap＝他比那一下晚幾毫秒（負的＝其實他先碰到）；end＝這分怎麼結束的（不含名字）
  }
  // 12-11 使用者：「接管應該是要接管我的角色繼續玩」→ 記下每個真人最後的外觀（角色代碼、球衣），電腦代打時大家的畫面用他自己的角色
  noteLook(id, d) {
    const L = (this.looks ||= new Map()), o = L.get(id) || {};
    if (d.ch != null && JSON.stringify(d.ch).length < 600) o.ch = d.ch;
    if ('tj' in d && (d.tj == null || JSON.stringify(d.tj).length < 1500)) o.tj = d.tj || null;
    L.set(id, o);
  }
  // 斷線太久的真人改由電腦接手（同一個代號、同一個位置，比賽繼續；他本人算中途離開）。網頁收到 vm／e:'sub' 就把他換成電腦
  // 為什麼換電腦（只寫紀錄）：切走視窗、真的沒回應；舊網頁不會說自己切走，分不出來
  subWhy(id) { const a = this.away.get(id); return a ? (a === 'hid' ? '切走（頁面藏起來）' : '切走（點到別的視窗）') : this.tells.has(id) ? '沒回應' : '沒回應或切走（舊網頁分不出）'; }
  subAi(id, why = this.subWhy(id), absent = false) {   // absent：開賽時就不在（盃賽用最弱的電腦代打）
    const g = this.g, VM = g.VM; this.frameAcks?.delete(id); this.missAt.delete(id);
    const team = VM.team?.[0]?.includes(id) ? 0 : VM.team?.[1]?.includes(id) ? 1 : -1; if (team < 0 || VM.ai.has(id)) return;
    const p = g.NET.peers.get(id), [x, z] = p && Number.isFinite(p.x) && Number.isFinite(p.z) ? g.vmL(p.x, p.z) : [g.vmSide(team) * 6, 0];
    const orig = String(VM.names[id] || '球友'), name = `${orig.slice(0, 12)}（電腦）`;
    this.subInfo.set(id, { name: orig, peer: g.NET.peers.get(id) || null, at: Date.now(), why }); this.away.delete(id);
    const av = { g: new THREE.Group(), body: new THREE.Group(), hands: [new THREE.Group(), new THREE.Group()], phase: 0, fall: null };
    const a = { id, team, name, color: '#8B8D98', ch: VM.chars?.[id] || null, av, tag: { position: { set() {} }, element: {} }, x, z, vx: 0, vz: 0, y: 0, vy: 0, pose: 0, swingT: 0, reactAt: 0, tx: x, tz: z };
    const rk = this.rkT ? +this.rkT[team] : 0; if (rk > 0) a.rk = Math.min(1, rk);
    if (absent && this.weak) { a.lv = 1; a.rk = 1; }
    VM.ai.set(id, a); VM.names[id] = name; g.NET.peers.delete(id); this.subbed.add(id);
    const look = this.looks?.get(id) || null;
    if (VM.startData) { VM.startData.subs = { ...(VM.startData.subs || {}), [id]: name }; if (look) VM.startData.subLooks = { ...(VM.startData.subLooks || {}), [id]: look }; }   // 重新整理、晚進來的人也知道他是電腦（用他的角色）
    if (VM.wire) VM.wire.dirty = true; g.NET.forceSt = true;
    this.publish('vm', { e: 'sub', id, name, team, look });
    this.log('ai takeover', JSON.stringify({ id, why, sc: VM.sc, sets: VM.sets }));
    try { this.onSub?.(id, why); } catch (e) { this.log('onSub error', e && e.message); }
  }
  // 12-22 盃賽替補（使用者「局間可換＋斷線先替補」）：這個座位換成替補（座位代號不變）。電腦代打中先記新名字，替補連進來換回時用他的名字、不用等換回冷卻
  renameSeat(id, name) { const i = this.subInfo.get(id); if (i) i.name = String(name || '球友').slice(0, 24); this.backs?.delete(id); }
  // 2026-12-10 使用者：斷線被電腦代打的人連回來可以拿回自己的位置（這場照常算）。電腦拿掉、真人放回同一個位置，網頁收到 vm／e:'unsub' 把電腦換回真人
  unsubAi(id, fresh = false) {   // fresh：剛打開網頁連回來（12-11 玩家回報重新登入回比賽卻上不了場），不用等換回冷卻
    const g = this.g, VM = g.VM, a = VM.ai.get(id), info = this.subInfo.get(id);
    if (!this.subbed.has(id) || !a || !VM.on || VM.phase === 'over' || this.forfeitBy) return false;
    // 網頁開著但一直回不了畫格（卡住）：換回去又被接手會一直來回、大家每次停 2 秒 → 第 2 次起要被代打夠久才換回（5、10、20、最多 30 秒）
    const n = (this.backs ||= new Map()).get(id) || 0, wait = n ? Math.min(30000, 5000 * 2 ** (n - 1)) : 0;
    if (!fresh && info && Date.now() - info.at < wait) return false;
    // 1/1 來回中不換：他的網頁還在載入，位置會空著，球直接掉。先記著，死球馬上換回（tick）
    if (VM.phase === 'rally') { const W = this.wantBack ||= new Map(), o = W.get(id), at = performance.now(); if (!o || at - o.t0 < BACK_WAIT) { W.set(id, { fresh: fresh || !!o?.fresh, t0: o?.t0 ?? at, at }); return false; } }
    this.wantBack?.delete(id);
    this.backs.set(id, n + 1);
    VM.ai.delete(id); this.subbed.delete(id); this.subInfo.delete(id);
    const name = info?.name || String(VM.names[id] || '球友').replace(/（電腦）$/, ''); VM.names[id] = name;
    if (info?.peer) { const [x, z] = g.vmW ? g.vmW(a.x, a.z) : [info.peer.x, info.peer.z]; Object.assign(info.peer, { x, z, vx: 0, vz: 0, buf: [] }); if (info.peer.last) Object.assign(info.peer.last, { x, z, y: 0 });   /* 位置、越線都看 last：不更新會用斷線前的舊位置（換過場就被判越線） */ g.NET.peers.set(id, info.peer); }
    if (VM.startData?.subs) { delete VM.startData.subs[id]; if (!Object.keys(VM.startData.subs).length) delete VM.startData.subs; }
    if (VM.startData?.subLooks) { delete VM.startData.subLooks[id]; if (!Object.keys(VM.startData.subLooks).length) delete VM.startData.subLooks; }
    this.frameAcks?.set(id, performance.now() + BACK_GRACE); this.missAt.delete(id);
    if (VM.wire) VM.wire.dirty = true; g.NET.forceSt = true;
    this.publish('vm', { e: 'unsub', id, name, p: [+a.x.toFixed(2), +a.z.toFixed(2)] });   // p：代打的電腦剛剛站的位置（球場座標），他的網頁重新開賽後站回那裡（12-11：以前沒放回場上）
    const sec = info ? Math.round((Date.now() - info.at) / 1000) : null; this.log('ai handback', JSON.stringify({ id, why: info?.why, sec, sc: VM.sc, sets: VM.sets }));
    try { this.onUnsub?.(id, info?.why, sec); } catch (e) { this.log('onUnsub error', e && e.message); }
    return true;
  }
  // 12-10 錯誤紀錄：iPhone 重新載入頁面連回比賽，剛好輪到他發球 →「換你發球」早就送過了、他沒收到，畫面上沒球（網頁 1.5 秒後才自己補）。
  //   重送開賽資料後，輪到他發球就馬上補送一次（again：手上已經有球的網頁不理）；發球期限從現在重新算
  serveAgain(id) {
    const g = this.g, VM = g.VM, t = VM.srvTeam;
    if (!VM.on || VM.phase !== 'serve' || VM.ai.has(id) || !(t === 0 || t === 1)) return;
    const srv = VM.six ? VM.rot?.[t]?.[0] : VM.team?.[t]?.[(VM.srvIdx?.[t] || 0) % 2];
    if (srv !== id) return;
    const p = g.NET.peers.get(id); if (p) Object.assign(p, { hasBall: false, tossing: false, tossAt: -1e9 });   // 換回來的人沿用舊的連線資料：別當成他手上還有球
    const now = performance.now();
    VM.srvWait = null; VM.srvResend = now; if (Number.isFinite(VM.srvDl)) VM.srvDl = Math.max(VM.srvDl, now + 8000);
    this.publish('vm', { e: 'serve', id, seq: VM.srvSeq, s: g.vmSide(t), again: 1 });
  }
  // 2026-12-10 使用者：積分賽有人主動按「回大廳」＝棄權：他那隊直接輸、馬上結算（他扣分；隊友不算輸贏，由 server.mjs 處理）。
  //   伺服器的比賽核心沒有「提早結束」：照比賽結果的格式自己組一份（比分補成對手贏；沒有評分，網頁不開評分面板）
  forfeit(by) {
    const g = this.g, VM = g.VM, M = g.MREC;
    if (!this.running || !VM.on || VM.phase === 'over' || this.forfeitBy) return null;
    const lose = VM.team?.[0]?.includes(by) ? 0 : VM.team?.[1]?.includes(by) ? 1 : -1; if (lose < 0) return null;
    const win = 1 - lose, multi = !!VM.six || (VM.bestOf || 1) > 1;
    this.forfeitBy = { id: by, team: lose };
    if (multi && Array.isArray(VM.sets)) { VM.sets = [...VM.sets]; VM.sets[win] = Math.max(VM.sets[win], Math.ceil((VM.bestOf || 3) / 2), VM.sets[lose] + 1); }
    else { VM.sc = [...VM.sc]; if (VM.sc[win] <= VM.sc[lose]) VM.sc[win] = VM.sc[lose] + 1; }
    const d = { e: 'result', forfeit: { id: by, team: lose, name: String(VM.names[by] || '').slice(0, 24) }, roles: {}, rate: {}, mvp: null, bestLoser: null, id: M?.id || '', six: !!VM.six, bo: VM.bestOf || 1,
      sets: VM.sets ? [...VM.sets] : null, setLog: Array.isArray(VM.setLog) ? VM.setLog.map(x => [...x]) : null, sc: [...VM.sc], team: VM.team, perf: M?.pf || {}, cb: [...(M?.cb || [])], human: VM.ai.size === 0, pts: VM.to, sec: M?.t0 ? Math.round((Date.now() - M.t0) / 1000) : 0 };
    VM.phase = 'over'; if (M) M.id = '';
    this.log('forfeit', JSON.stringify({ by, lose, sc: VM.sc, sets: VM.sets }));
    this.publish('vm', d);
    try { g.NET.forceSt = true; if (VM.wire) VM.wire.dirty = true; g.hostNet(0, performance.now(), this.soft); if (g.vmWireTick) g.vmWireTick(); } catch (e) { this.log('final state error', e && e.message); }
    this.stop();
    return d;
  }
  get running() { return !!this.timer; }
  stop() { clearInterval(this.timer); this.timer = null; this.itFlush(); this.perfFlush(); this.softFlush(); }
  // 道具統計：used＝用了幾次（ai＝其中電腦用的）、hit＝打中（水球噴到、香蕉滑倒、縮小、護盾擋掉）、won／lost＝用的那一球自己隊得分／失分
  itNote(d, from) {
    const S = this.itStat; if (!S || S.done || !d || typeof d.k !== 'string') return; const VM = this.g.VM;
    const by = typeof d.by === 'string' && VM.ai.has(d.by) ? d.by : from, team = (VM.team || []).findIndex((t) => (t || []).includes(by));
    const K = (k) => S.k[k] || (S.k[k] = { used: 0, ai: 0, hit: 0, won: 0, lost: 0 });
    const kind = d.k === 'throw' ? d.it : d.k === 'zap' ? 'shrink' : d.k === 'shield' ? (d.on ? 'shield' : null) : ['pan', 'dash', 'spring'].includes(d.k) ? (d.off ? null : d.k) : d.k === 'mag' ? (d.off ? 'magnet' : null) : null;
    if (kind && FUN_KINDS.includes(kind)) { const o = K(kind); o.used++; if (VM.ai.has(by)) o.ai++; if (team >= 0 && S.pend.length < 40) S.pend.push({ kind, team }); }
    else if (d.k === 'wet') K('water').hit++; else if (d.k === 'slip') K('banana').hit++; else if (d.k === 'small') K('shrink').hit++; else if (d.k === 'pop') K('shield').hit++;
  }
  itTrack() {   // 比分一變：這一球用過的道具算得分／失分；比賽打完寫檔
    const S = this.itStat, VM = this.g.VM; if (!S || S.done) return;
    const now = [VM.setNo || 1, ...(VM.sc || [0, 0]), ...(VM.sets || [0, 0])], L = S.last; S.last = now;
    if (L && now.join() !== L.join()) {
      const win = now[3] > L[3] || (now[0] === L[0] && now[1] > L[1]) ? 0 : 1;
      for (const u of S.pend) { const o = S.k[u.kind]; if (o) { if (u.team === win) o.won++; else o.lost++; } } S.pend = [];
    }
    if (VM.phase === 'over' || !VM.on) this.itFlush();
  }
  itFlush() {
    const S = this.itStat; if (!S || S.done) return; S.done = true; if (!Object.keys(S.k).length) return;
    const VM = this.g.VM, line = JSON.stringify({ t: new Date().toISOString(), six: S.six, sec: Math.round((Date.now() - S.at) / 1000), sc: VM.sc, sets: VM.sets, k: S.k }) + String.fromCharCode(10);
    try { fs.mkdirSync(new URL('.', FUN_LOG), { recursive: true }); fs.appendFileSync(FUN_LOG, line); } catch (e) { this.log('fun log error', e && e.message); }
  }
}
