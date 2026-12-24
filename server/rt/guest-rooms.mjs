// 12-24 訪客模式：訪客的比賽房（規則在 交接/訪客模式規則.md）。跟有帳號的房間（server.mjs 的 rooms、hosts、rankedRooms）完全分開：
//   - 房間只能由伺服器配對後開（open），每個座位一張票（key）；沒有票、票不對、房間不在都進不來。訪客不能自己取房號開房
//   - 伺服器自己開賽、當裁判。沒有房主、房間設定、聊天、語音、觀戰、點讚；只收比賽要用的幾種訊息（PASS），其他一律丟掉
//   - 不寫資料庫、不算積分：這個檔沒有引入任何存檔的程式。名字由伺服器給，網頁送來的名字、稱號、球衣都換掉
//   - 有人中途走：5 秒後電腦接手（MatchHost 本來就會），連回來就換回本人；全部走光就收掉
import crypto from 'node:crypto';
import { MatchHost, HOST_ID } from '../match/host.mjs';

export const GUEST_CODE = /^G[0-9A-F]{20}$/;
// 跟體驗場一樣（src/gym/game/13-z-trial.js TRIAL_RULES）：先到 5 分、對手新手、隊友強一級；球場位置是 bs-shenjing 的球場（tests/verify-guest-net 會核對）
export const GUEST_RULES = { to: 5, lv: 1, mate: 2, count: 2, map: 'arena' };
export const GUEST_COURT = { id: 'guest', x: 0, z: 0, rot: 180 };
const WAIT_MS = 40e3, EMPTY_MS = 15e3, OVER_MS = 60e3, MAX_MS = 15 * 60e3, MAX_BYTES = 3072;
// 流量上限（12-24 效能錯誤：以前每秒 80 則、每則 6 KB，24 個人能灌出每秒 30 MB，台北照流量扣錢）
//   真的打球最多：位置每秒 17 則、每則約 300 字（每 4 秒一則帶球衣，球衣不轉），其他每秒幾則。超過的不收、不轉；一直灌就斷線：額度 CUT 則、每秒補 REFILL 則（手機卡幾秒再一次補送不會被誤斷）
//   每種 [每秒幾則, 轉出去最長幾個字]；一個人一秒最多轉出 OUT 個字
const CUT = 300, REFILL = 60, OUT = 12000, CAP = { st: [24, 800], ball: [12, 500], 'ball-sound': [8, 300], emo: [8, 400], 'hl-skip': [2, 40], ping: [5, 60], pong: [5, 120],
  'match-claim': [12, 1500], 'match-frame-ack': [5, 200], 'room-match-sync': [4, 400], vm: [4, 600] };
export const SLOW_BYTES = 1 << 20;   // 對方不收資料、伺服器替他堆了 1 MB → 直接斷（不然記憶體一直長）
export function alive(ws) { if (!(ws.bufferedAmount > SLOW_BYTES)) return true; ws.terminate(); return false; }
const PASS = new Set(['st', 'ball', 'ball-sound', 'emo', 'hl-skip', 'ping', 'pong']);                      // 轉給同房的人，也給裁判
const HOST_ONLY = new Set(['match-claim', 'match-frame-ack', 'room-match-sync']), VM_OK = new Set(['srvMiss', 'noBall']);   // 只給裁判
const obj = d => !!d && typeof d === 'object' && !Array.isArray(d);

export function createGuestRooms({ gate, log = () => {}, now = Date.now, waitMs = WAIT_MS, emptyMs = EMPTY_MS } = {}) {
  const rooms = new Map();   // 房號 → { code, seats: Map(座位代號 → { key, name, team }), set, ips, h, st: 'wait'|'play'|'over' }
  const raw = (set, from, s) => { for (const ws of set) if (ws !== from && ws.readyState === 1 && alive(ws)) { try { ws.send(s); } catch (_) { /* 已斷 */ } } };
  const cast = (r, from, t, d, f) => raw(r.set, from, JSON.stringify({ k: 'm', t, d, f }));

  // teams＝[[{ player, name, ip }…], […]]（兩隊的真人，各最多 2 個，guest-queue.mjs 給的）。回 { code, forPlayer(player) → 進場資料 }；名額滿、關掉就丟錯誤
  function open(teams) {
    const all = teams.flat(), n = GUEST_RULES.count;
    if (teams.length !== 2 || !all.length || teams.some(t => t.length > n)) throw new Error('名單不對');
    const ips = all.map(p => p.ip).filter(Boolean), why = gate.roomWhy([...rooms.values()].filter(r => r.st !== 'over'), ips);
    if (why) throw new Error('不開訪客房：' + why);
    gate.opening(ips);
    const code = 'G' + crypto.randomBytes(10).toString('hex').toUpperCase(), seats = new Map(), names = {}, picks = [], mine = new Map();
    teams.forEach((t, k) => { for (let i = 0; i < n; i++) {
      const p = t[i]; if (!p) { picks.push(null); continue; }
      const me = 'g' + crypto.randomBytes(6).toString('hex'), key = crypto.randomBytes(24).toString('base64url');
      seats.set(me, { key, name: p.name, team: k }); names[me] = p.name; picks.push(me); mine.set(p.player, { me, key });
    } });
    const r = { code, seats, picks, names, set: new Set(), ips: new Set(ips), h: null, st: 'wait', at: now(), timers: [] };
    rooms.set(code, r);
    later(r, waitMs, () => { if (r.st === 'wait') lateStart(r); }); later(r, MAX_MS, () => close(r, 'too long'));
    log('開訪客房', code, JSON.stringify({ humans: teams.map(t => t.length), rooms: rooms.size }));
    const plan = { picks, count: n, names, to: GUEST_RULES.to };
    return { code, forPlayer: player => ({ room: code, ...mine.get(player), plan }) };
  }
  function later(r, ms, f) { const t = setTimeout(f, ms); t.unref?.(); r.timers.push(t); return t; }
  const here = r => [...r.set].filter(o => o.readyState === 1).map(o => o.meta.id);
  // 等 40 秒還有人沒來：兩個人以上就先開（沒來的先由電腦打）；只剩一個人就請他在自己那台跟電腦打，把名額讓出來
  function lateStart(r) { if (here(r).length >= 2) start(r); else { cast(r, null, 'guest-solo', {}, HOST_ID); close(r, 'nobody came'); } }

  function start(r) {
    if (r.st !== 'wait') return; r.st = 'play';
    const n = GUEST_RULES.count, seats = [r.picks.slice(0, n), r.picks.slice(n)];
    const h = r.h = new MatchHost((t, d) => {
      if (t === 'vm' && d?.e === 'start') { d.to = GUEST_RULES.to; d.names = { ...d.names, ...r.names }; }   // 開賽資料是同一份物件：晚進來的人拿到的也一樣
      cast(r, null, t, d, HOST_ID);
      if (t === 'vm' && d?.e === 'result' || t === 'srv-fail') over(r);
    }, (...a) => log(r.code, ...a));
    h.onSub = h.onUnsub = () => ease(h);
    try {
      h.start({ c: { ...GUEST_COURT }, sg: -1, six: false, count: n, seats, names: { ...r.names }, requireFrameAck: true, rules: { count: n, lv: 3, to: 15, bestOf: 1, map: GUEST_RULES.map } });   // lv 3＝不用自訂房間「新手」那一套；真正的強度在 ease()
      h.g.VM.to = GUEST_RULES.to; ease(h);
      for (const k of ['whT', 'srvDl']) if (Number.isFinite(h.g.VM[k])) h.g.VM[k] += 2000;   // 開賽時大家的載入畫面才剛收起來：第一球晚 2 秒吹哨
      const on = new Set(here(r)); for (const id of r.seats.keys()) if (!on.has(id)) h.subAi(id);
    } catch (e) { log(r.code, '開賽失敗', e && e.stack || e); cast(r, null, 'srv-fail', { why: 'start' }, HOST_ID); over(r); }
  }
  // 電腦強度照體驗場：對面沒有真人的那隊是新手、球速最慢；有真人的那隊，電腦隊友強一級。有人走、有人回來都重算
  function ease(h) {
    const VM = h.g.VM, man = VM.team.map(T => T.some(id => id && !VM.ai.has(id)));
    for (const a of VM.ai.values()) { const easy = !man[a.team] && man[1 - a.team]; a.lv = easy ? GUEST_RULES.lv : GUEST_RULES.mate; a.slow = easy; }
  }
  function over(r) { if (r.st === 'over') return; r.st = 'over'; later(r, OVER_MS, () => close(r, 'over')); }
  function close(r, why) {
    if (rooms.get(r.code) !== r) return; rooms.delete(r.code); r.st = 'over';
    for (const t of r.timers) clearTimeout(t); r.h?.stop();
    for (const o of r.set) try { o.close(4004, 'match closed'); } catch (_) { /* 已斷 */ }
    log('收訪客房', r.code, why, rooms.size);
  }

  // 進門檢查（還沒接受連線之前就擋）
  function seatOk(code, me, key) {
    const s = rooms.get(code)?.seats.get(me); if (!s || typeof key !== 'string') return false;
    const a = Buffer.from(key), b = Buffer.from(s.key); return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  function join(ws, code, me) {
    const r = rooms.get(code), seat = r?.seats.get(me); if (!seat) return ws.close(4003, 'no seat');
    const old = [...r.set].find(o => o.meta.id === me); if (old) { old.meta.replaced = true; r.set.delete(old); old.close(4001, 'replaced'); }
    const m0 = ws.meta = { id: me, name: seat.name, d: null, t: 0, left: CUT, lt: now(), out: 0, by: {} }, others = [...r.set]; r.set.add(ws);
    ws.send(JSON.stringify({ k: 'hello', members: others.filter(o => o.meta.d).map(o => ({ id: o.meta.id, ...o.meta.d })) }));
    // 先算次數再處理：什麼都算（文字、二進位、內建的 ping），灌太多馬上斷，不等對方說好
    const count = () => { const t = now(); if (t - m0.t > 1000) { m0.t = t; m0.out = 0; m0.by = {}; } m0.left = Math.min(CUT, m0.left + (t - m0.lt) * REFILL / 1000) - 1; m0.lt = t; if (m0.left < 0) { ws.terminate(); return false; } return ws.readyState === 1; };
    ws.on('ping', count); ws.on('pong', count);
    ws.on('message', (data, binary) => {
      if (!count() || binary || data.length > MAX_BYTES) return;
      const msg = data.toString(); if (msg === 'ping') { if ((m0.by._ = (m0.by._ || 0) + 1) <= 5 && alive(ws)) ws.send('pong'); return; }
      let m; try { m = JSON.parse(msg); } catch (_) { return; }
      if (!obj(m)) return;
      if (m.k === 'enter') {
        if (m0.d && now() - m0.at < 1000) return; m0.at = now();
        m0.d = { n: seat.name, c: seat.team ? '#E5484D' : '#3E63DD', dv: ['phone', 'tablet', 'pc'].includes(m.d?.dv) ? m.d.dv : 'pc' };
        raw(r.set, ws, JSON.stringify({ k: 'p', a: 'enter', id: me, d: m0.d }));
        if (r.st === 'wait' && [...r.seats.keys()].every(id => [...r.set].some(o => o.meta.id === id && o.meta.d))) start(r);
        return;
      }
      if (m.k !== 'm' || typeof m.t !== 'string' || !obj(m.d)) return;
      if (m.t === 'vm' ? !VM_OK.has(m.d.e) : !PASS.has(m.t) && !HOST_ONLY.has(m.t)) return;
      const cap = CAP[m.t]; if ((m0.by[m.t] = (m0.by[m.t] || 0) + 1) > cap[0]) return;
      let d = m.d;
      if (m.t === 'st') { d = { ...d, n: seat.name, c: m0.d?.c }; delete d.tj; delete d.tt; delete d.vm; }
      const len = JSON.stringify(d).length; if (len > cap[1]) return;
      const h = r.h, sub = h?.running && h.subbed?.has(me);
      if (PASS.has(m.t) && !sub && (m0.out += len) <= OUT) cast(r, ws, m.t, d, me);   // 電腦代打中：他的動作不轉給別人
      if (h && (h.running || m.t === 'room-match-sync')) h.receive(m.t, d, me);
    });
    ws.on('close', () => {
      r.set.delete(ws); if (m0.replaced) return;
      if (m0.d) raw(r.set, ws, JSON.stringify({ k: 'p', a: 'leave', id: me, d: {} }));
      if (r.h?.frameAcks?.has(me)) r.h.frameAcks.set(me, -Infinity);
      if (!r.set.size) later(r, emptyMs, () => { if (!r.set.size && r.st !== 'wait') close(r, 'empty'); });
    });
  }
  return { open, seatOk, join, has: code => rooms.has(code), size: () => rooms.size, playing: () => [...rooms.values()].filter(r => r.h?.running).length, people: () => [...rooms.values()].reduce((s, r) => s + r.set.size, 0), get: code => rooms.get(code) };
}
