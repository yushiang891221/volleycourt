// B5：伺服器當房主。房間裡有人（房主，網址 &srv=1）送「srv-start」時，伺服器開一份比賽核心當房主，
// 用跟網頁房主一模一樣的訊息（vm 開賽／事件、st 狀態快照、match-frame 比賽畫格、match-ack）跟大家溝通；
// 所有真人都當加入者：照伺服器的結果顯示，自己擊球時先預測、再送 match-claim 給伺服器確認。
import fs from 'node:fs';
import { createGameCore } from './game-core.mjs';
const VENUE = fs.readFileSync(new URL('./venue-bs-shenjing.json', import.meta.url), 'utf8');
export const HOST_ID = 'srv';
const TICK = 1000 / 60;

export class MatchHost {
  // publish(t, d)：把訊息送給房間裡所有人（寄件人是 srv）
  constructor(publish, log = () => {}) {
    this.result = null;
    this.frameTimes = new Map(); this.frameAcks = null; this.paused = false;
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
  start(d) {
    this.result = null; this.fun = d && d.rules && typeof d.rules.fun === 'string' ? d.rules.fun : null;   // 娛樂模式（道具模式才收 fun-item）
    const g = this.g, st = g.state;
    if (!d || !d.c || !Array.isArray(d.seats) || d.seats.length !== 2) throw new Error('開賽資料不完整');
    // 場上只留這場比賽的球場。伺服器的場館檔是舊的（球場在別的位置、橫著放），網頁的球場編號又是每次載入隨機給的、一定對不到：
    //   以前只是「再加一座」，舊球場的網子還在，變成一面看不見的網子——扣球飛到一半沒人碰卻折一下（2026-11-30 使用者影片）
    const c = st.items.find(i => i.type === 'vb' && i.id === d.c.id) || { id: String(d.c.id), type: 'vb' };
    st.items = st.items.filter(i => i.type !== 'vb').concat(c);
    Object.assign(c, { x: +d.c.x || 0, z: +d.c.z || 0, rot: +d.c.rot || 0 });   // 用網頁那邊的球場位置
    if (d.rules) { if (Number.isFinite(d.rules.speed)) g.VB.ts = d.rules.speed; if (d.rules.fun === 'items') g.VB.ts = 0.55;   /* 道具模式一律最慢，跟網頁 IT_TS 一樣 */ if (g.vmApplyRoomRules) g.vmApplyRoomRules(d.rules); }
    const seats = d.seats.map(t => t.map(id => (typeof id === 'string' && id ? id : null)));
    this.frameAcks = d.requireFrameAck ? new Map(seats.flat().filter(Boolean).map(id => [id, performance.now()])) : null;
    this.frameTimes.clear(); this.paused = false;
    if (d.six) g.vm6Start(c, d.sg === 1 ? 1 : -1, {}, seats); else g.vmStart(c, d.sg === 1 ? 1 : -1, null, [], seats);
    // 2026-12-06：AI 帳號的能力卡（伺服器配對時給的；每項限制在 ±0.45，網頁送來的也不能超過）
    const bots = d.rules && d.rules.bots && typeof d.rules.bots === 'object' ? d.rules.bots : {};
    for (const [id, a] of g.VM.ai) { const p = bots[id] && bots[id].prof; if (!p || typeof p !== 'object' || !p.s || typeof p.s !== 'object') continue;
      const s = {}; for (const [k, v] of Object.entries(p.s)) if (Number.isFinite(v)) s[k] = Math.max(-0.45, Math.min(0.45, v));
      a.prof = { style: Number.isInteger(p.style) ? p.style : 0, s }; }
    const rkT = d.rules && Array.isArray(d.rules.rk) ? d.rules.rk : null;   // 菜鳥程度（積分很低時電腦更弱，0～1）
    if (rkT) for (const a of g.VM.ai.values()) { const v = +rkT[a.team]; if (v > 0) a.rk = Math.min(1, v); }
    // 真人暱稱（房主開賽時給的）：播報（例如「發球超過 8 秒（小明）」）、結算才不會寫「球友」
    const names = d.names && typeof d.names === 'object' ? d.names : {};
    for (const id of seats.flat()) if (id && typeof names[id] === 'string' && names[id].trim()) { const n = names[id].trim().slice(0, 24); g.VM.names[id] = n; if (g.VM.startData?.names) g.VM.startData.names[id] = n; }
    this.last = performance.now();
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), TICK);
    this.log('match start', JSON.stringify({ six: !!d.six, seats }));
  }
  tick() {
    const now = performance.now(); let dt = (now - this.last) / 1000; this.last = now;
    dt = Math.min(0.05, Math.max(0, dt));
    if (this.frameAcks && this.g.VM.on && this.g.VM.phase !== 'over') {
      const missing = [...this.frameAcks].filter(([, at]) => now - at > 3000).map(([id]) => id);
      if (missing.length) {
        if (!this.paused) { this.paused = true; this.pauseAt = now; this.log('match paused', JSON.stringify({ missing, sc: this.g.VM.sc })); }
        // 暫停物理、AI 和比賽時間，但持續送畫格以確認玩家恢復接收。
        if (now - (this.pauseSent || 0) > 400) {
          this.pauseSent = now; this.g.NET.forceSt = true; this.g.VM.wire.dirty = true;
          this.g.netTick(0, now); this.g.vmWireTick();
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
    try { this.g.hostStep(dt); } catch (e) { this.log('match error', e && e.stack || e); this.stop(); this.publish('srv-fail', { why: String(e && e.message || e).slice(0, 200) }); }   // 比賽途中出錯：叫大家改回房主電腦裁判
    if (this.g.VM.phase === 'over' || !this.g.VM.on) {
      // 2026-11-20：每一格是先送狀態、再更新比賽，打完那一格的「結束」以前沒送出去就停了 → 網頁以為伺服器斷線、房主電腦在背景自動開一局。停之前強制送最後一次
      try { const g = this.g; g.NET.forceSt = true; if (g.VM.wire) g.VM.wire.dirty = true; g.netTick(0, performance.now()); if (g.vmWireTick) g.vmWireTick(); } catch (e) { this.log('final state error', e && e.message); }
      this.stop();
    }
  }
  // 房裡的人送來的訊息（擊球請求、位置、量延遲…）
  receive(t, d, from) {
    if (from === HOST_ID) return;
    if (t === 'match-frame-ack') {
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
      if (this.g.VM.on && this.g.VM.startData) { this.publish('vm', this.g.VM.startData); this.g.NET.forceSt = true; if (this.g.VM.wire) this.g.VM.wire.dirty = true; }
      return;
    }
    if (this.paused && !['st', 'ping', 'pong'].includes(t)) return;
    // 道具模式（2026-12-07 使用者：電腦踩到香蕉要真的滑倒）：房主那台判斷電腦踩到香蕉會送 fun-item slip →
    //   伺服器讓那個電腦躺 2.8 秒（engine/ai.js a.down：不能動、不能碰球）。只收開賽的房主送的、道具模式才收、同一個電腦 4 秒內只算一次
    if (t === 'fun-item') {
      // 磁鐵（2026-12-08）：玩家用磁鐵把球吸到手上 → 記下時間，接著那個擊球請求（帶 mag）裁判放寬檢查（game-core vmWireClaim）
      if (this.fun === 'items' && d && d.k === 'mag' && d.off && [...(this.g.VM.team?.[0] || []), ...(this.g.VM.team?.[1] || [])].includes(from)) { (this.g.VM.magAt || (this.g.VM.magAt = new Map())).set(from, performance.now()); return; }
      // 電腦用衝刺鞋／彈簧鞋／平底鍋（2026-12-08 使用者：電腦要會用全部道具）：房主那台決定、伺服器照著設在電腦身上（engine/ai.js a.dashT／a.springN、game-core vmBlockTest a.panT）
      if (this.fun === 'items' && d && ['dash', 'spring', 'pan'].includes(d.k) && !d.off && typeof d.by === 'string' && (!this.owner || from === this.owner)) {
        const a = this.g.VM.ai.get(d.by), t = this.g.VM.t; if (!a) return;
        if (d.k === 'dash') a.dashT = t + 8; else if (d.k === 'spring') a.springN = 1; else a.panT = t + 8; return;
      }
      if (this.fun !== 'items' || !d || d.k !== 'slip' || typeof d.by !== 'string' || (this.owner && from !== this.owner)) return;
      const a = this.g.VM.ai.get(d.by), now = performance.now(); if (!a || a.down > 0 || a.y > 0.05 || (a.slipAt != null && now - a.slipAt < 4000)) return;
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
    const g = this.g, w = g.VM.wire, now = performance.now(), peer = g.NET.peers.get(from)?.last;
    const at = Math.min(now, Math.max(now - 900, d.at));
    const hist = w ? w.history.filter(h => h.seq === d.base && Math.abs(h.at - at) < 150 && !h.floor) : [];
    const near = hist.length ? Math.min(...hist.map(h => Math.hypot(...h.p.map((n, i) => n - d.ball.p[i])))) : null;
    this.log('claim', JSON.stringify({ from, kind: d.kind, phase: g.VM.phase, session: d.session === w?.session, round: [d.round, w?.order.round], base: [d.base, w?.order.seq], atAge: Math.round(now - d.at), hist: hist.length, near, peer: peer ? Math.hypot(peer.x - d.ball.p[0], peer.z - d.ball.p[2]).toFixed(2) : null, team: g.VM.team[0].includes(from) ? 0 : g.VM.team[1].includes(from) ? 1 : -1 }));
  }
  get running() { return !!this.timer; }
  stop() { clearInterval(this.timer); this.timer = null; }
}
