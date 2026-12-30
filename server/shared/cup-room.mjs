// 12-25 盃賽隊伍空間（使用者「戰術板 語音 預選位置  沒在裡面都也能用 這些都可以做 可以清空戰術板畫畫 等等」）
//   報名同一隊的人在大廳任何地方打開：一起畫戰術板、拖球員、先選位置、講話、打字。格式：交接\盃賽隊伍空間_格式.md，網頁：js/cup-room-net.js
//   只有同隊看得到：隊伍只信這裡讀的名單，不信網頁說的；有人開著時每 30 秒重讀，被移走、退出的人馬上關掉（cup.mjs 的 teamOf 報名期間會記著舊名單，不能用）
//   省台北：畫線 0.25 秒合成一則（有比賽在打 0.5 秒）、每隊有上限、聲音玩家之間直連不經過這裡
//   存檔：自己一個小檔（跟 lobby.json 分開），10 秒最多寫一次；聊天只放記憶體；盃賽結束就刪
import crypto from 'node:crypto';
import { cleanSignal } from './voice.mjs';
import { sizeOf } from './cup.mjs';

export const LIMIT = { strokes: 60, points: 3000, stroke: 400, seg: 40, chat: 20, chatMs: 2 * 3600e3, teams: 200, keepMs: 14 * 86400e3 };
export const FLUSH_MS = 250, FLUSH_BUSY_MS = 500, ROSTER_MS = 30e3, HINT_MS = 60e3, SAVE_MS = 10e3;
const HOMES = { 2: [[750, 600], [250, 600]], 4: [[750, 750], [250, 750], [250, 250], [750, 250]], 6: [[820, 780], [820, 260], [500, 220], [180, 260], [180, 780], [500, 800]] }, homeOf = T => HOMES[T.tokens.length];   // 幾人制的站位（跟 js/cup-room-net.js 一樣；2、4 人照比賽的座位順序：右、左／後排右、後排左、前排左、前排右）
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// deps：send(連線, 訊息)、sockets() 大廳全部連線、roster(編號) → 名單、active(編號) → 盃賽或 null（結束、取消、沒這場）、
//   text(字) → 清乾淨、過濾髒話後的字（不合格＝''）、allow(鍵, 每分鐘幾次)、ice(帳號)、busy() 有沒有比賽在打、load()／store(字串) 存檔、onChat(編號, 隊, 一則, 連線) 給等候室
export function createCupRooms(deps) {
  const now = deps.now || Date.now, later = deps.setTimer || setTimeout, log = deps.log || ((...a) => console.log('[隊伍空間]', ...a));
  let disk = {}; try { disk = JSON.parse(deps.load?.() || '{}') || {}; } catch { disk = {}; }
  const secret = typeof disk.secret === 'string' && disk.secret.length > 20 ? disk.secret : crypto.randomBytes(24).toString('hex');
  const teams = new Map();     // '編號:隊' → { id, team, strokes, tokens, pos（帳號）, chat, open:Set(連線), voice:Map(連線 → 麥克風開沒開), q, timer, at }
  const cups = new Map();      // 編號 → { at, list, cup, p }：名單
  const where = new WeakMap(); // 連線 → { T, u, m, rate }
  let saveT = 0, dirty = false, sweepT = 0;
  const mid = (id, u) => crypto.createHmac('sha256', secret).update(id + ':' + u).digest('base64url').slice(0, 9);   // 給別人看的代號：不送帳號

  for (const [k, x] of Object.entries(disk.t || {})) {
    const [id, team] = k.split(':').map(Number); if (!int(id, 1, 1e12) || !int(team, 0, 99) || !x || now() - x.at > LIMIT.keepMs) continue;
    try { const T = blank(id, team, x.at); T.strokes = x.s.map(([sid, m, c, p]) => ({ sid, m, c, p, z: 1 })); T.tokens = x.k; T.pos = x.p; if (HOMES[T.tokens.length] && T.pos.length === T.tokens.length) teams.set(k, T); } catch { /* 壞掉的那隊不要 */ }
  }
  function blank(id, team, at = now(), n = sizeOf(cups.get(id)?.cup)) { return { id, team, strokes: [], tokens: HOMES[n].map(p => p.slice()), pos: Array(n).fill(null), chat: [], open: new Set(), voice: new Map(), q: [], last: new Map(), timer: 0, at, hintAt: 0 }; }
  function teamAt(id, team) {
    const k = id + ':' + team; let T = teams.get(k); const C = cups.get(id);
    if (T && C?.cup && T.tokens.length !== sizeOf(C.cup)) { const n = sizeOf(C.cup); T.tokens = HOMES[n].map(p => p.slice()); T.pos = Array(n).fill(null); }   // 主辦改了幾人制（或名單還沒讀到時先開的）
    if (!T) {
      if (teams.size >= LIMIT.teams) { const old = [...teams].filter(([, x]) => !x.open.size).sort((a, b) => a[1].at - b[1].at)[0]; if (old) teams.delete(old[0]); }
      T = blank(id, team); teams.set(k, T);
    }
    return T;
  }
  // ── 存檔 ──
  function touch(T) { T.at = now(); dirty = true; if (!saveT) { saveT = later(save, SAVE_MS); saveT?.unref?.(); } }
  function dump() { return JSON.stringify({ secret, t: Object.fromEntries([...teams].filter(([, T]) => T.strokes.length || T.pos.some(Boolean) || !same(T.tokens, homeOf(T))).map(([k, T]) => [k, { at: T.at, s: T.strokes.map(s => [s.sid, s.m, s.c, s.p]), k: T.tokens, p: T.pos }])) }); }
  function save(sync) { clearTimeout(saveT); saveT = 0; if (!dirty) return; dirty = false; try { deps.store?.(dump(), !!sync); } catch (e) { log('存檔失敗', e && e.message); } }

  // ── 名單 ──
  async function read(id, maxAge) {
    let C = cups.get(id); if (C?.p) return C.p;
    if (C && now() - C.at < maxAge) return C;
    if (!C) cups.set(id, C = { at: 0, list: null, cup: null, p: null });
    C.p = (async () => {
      try {
        const cup = await deps.active(id), list = cup ? await deps.roster(id) : null;
        C.cup = cup; if (cup && Array.isArray(list)) C.list = list; C.at = now(); C.bad = false;
      } catch (e) { C.bad = true; C.at = now() - ROSTER_MS + 5000; log('讀名單失敗', id, e && e.message); }   // 讀不到先照舊名單，5 秒後可以再讀
      C.p = null; return C;
    })();
    return C.p;
  }
  const teamOf = (C, u) => { const e = (C.list || []).find(x => x.u && x.u === u); return e ? e.team : null; };
  function members(C, T) {   // 這隊的人；抽籤後：有報到的前幾位（幾人制就幾位）上場，其他是替補（跟 cup.mjs 的 lineup 一樣）
    const all = (C.list || []).filter(e => e.team === T.team), ok = all.filter(e => e.checked).slice(0, sizeOf(C.cup)), set = C.cup && C.cup.status !== 'open' && C.cup.status !== 'draft';
    let f = 0; return all.map(e => ({ u: e.u || null, m: e.u ? mid(T.id, e.u) : 'f' + f++, n: String(e.name || '球友').slice(0, 20), bench: !!(set && e.u && !ok.includes(e)), fake: !e.u }));
  }
  const card = (T, list) => list.map(e => ({ m: e.m, n: e.n, ...(e.u && [...T.open].some(ws => where.get(ws)?.u === e.u) ? { on: 1 } : {}), ...(e.bench ? { bench: 1 } : {}), ...(e.fake ? { fake: 1 } : {}) }));
  const posOut = T => T.pos.map(u => (u ? mid(T.id, u) : null)), voiceOut = T => [...T.voice].map(([ws, mic]) => [where.get(ws)?.m, mic ? 1 : 0]).filter(x => x[0]);
  // 名單變了：不在這隊的人佔的位置放掉；抽籤後替補佔的也放掉（使用者那邊：先選先贏，抽籤後讓給上場的人）
  function tidy(C, T) {
    const list = members(C, T), can = new Set(list.filter(e => e.u && !e.bench).map(e => e.u)), before = T.pos.slice();
    T.pos = T.pos.map(u => (u && can.has(u) ? u : null)); if (!same(before, T.pos)) { touch(T); push(T, ['p', posOut(T)]); }
    const c = card(T, list), key = JSON.stringify(c); if (key !== T.card) { T.card = key; push(T, ['w', c]); }
    return list;
  }

  // ── 合併著送 ──
  function push(T, op) {
    if (!T.open.size) return;
    if (op[0] === 't' || op[0] === 'p' || op[0] === 'w' || op[0] === 'v') { const key = op[0] === 't' ? 't' + op[1] : op[0], i = T.last.get(key); if (i != null) T.q[i] = null; T.last.set(key, T.q.length); }   // 只送最新的
    T.q.push(op); if (!T.timer) T.timer = later(() => flush(T), deps.busy?.() ? FLUSH_BUSY_MS : FLUSH_MS);
  }
  function flush(T) {
    clearTimeout(T.timer); T.timer = 0; const o = T.q.filter(Boolean); T.q = []; T.last.clear(); if (!o.length) return;
    const msg = { k: 'cr', e: 'b', id: T.id, o }; for (const ws of T.open) deps.send(ws, msg);
  }
  function hint(T) {   // 同隊有人在用、你沒開：一分鐘最多一次
    if (now() - T.hintAt < HINT_MS) return; T.hintAt = now();
    const C = cups.get(T.id), us = new Set((C?.list || []).filter(e => e.u && e.team === T.team).map(e => e.u)), here = new Set([...T.open].map(ws => where.get(ws)?.u));
    for (const ws of deps.sockets()) { const u = ws.meta?.player; if (u && us.has(u) && !here.has(u) && !where.has(ws)) deps.send(ws, { k: 'cr', e: 'hint', id: T.id }); }
  }

  // ── 進出 ──
  function leave(ws, why) {
    const w = where.get(ws); if (!w) return; where.delete(ws); const T = w.T;
    T.open.delete(ws); if (T.voice.delete(ws)) push(T, ['v', voiceOut(T)]);
    if (why) deps.send(ws, { k: 'cr', e: 'gone', id: T.id, why });
    if (T.open.size) { const C = cups.get(T.id); if (C) tidy(C, T); } else { clearTimeout(T.timer); T.timer = 0; T.q = []; T.last.clear(); T.card = ''; }
  }
  function enter(ws, C, id, team, u) {
    const T = teamAt(id, team), old = where.get(ws); if (old) leave(ws);
    flush(T);   // 先把還沒送的送給原本的人，不然新進來的會收到兩次
    const m = mid(id, u); where.set(ws, { T, u, m, at: 0, n: 0 }); T.open.add(ws);
    const list = tidy(C, T), me = list.find(e => e.u === u); flushOthers(T, ws);
    T.chat = T.chat.filter(x => now() - x.at < LIMIT.chatMs);
    deps.send(ws, { k: 'cr', e: 'all', id, me: m, bench: me?.bench ? 1 : 0, team: card(T, list), strokes: T.strokes.map(s => [s.sid, s.c, s.p]), tokens: T.tokens, pos: posOut(T), chat: T.chat, voice: voiceOut(T) });
    if (!sweepT) { sweepT = later(sweep, ROSTER_MS); sweepT?.unref?.(); }
  }
  function flushOthers(T, ws) { T.open.delete(ws); flush(T); T.open.add(ws); }
  async function open(ws, id, u) {
    let C = await read(id, ROSTER_MS), t = C.cup ? teamOf(C, u) : null;
    if (t == null && !C.bad && now() - C.at > 3000) { C = await read(id, 3000); t = C.cup ? teamOf(C, u) : null; }   // 剛報名：名單可能是幾秒前讀的
    if (ws.readyState !== 1) return;
    if (t == null) { leave(ws); deps.send(ws, { k: 'cr', e: 'gone', id, why: C.bad ? 'offline' : C.cup ? 'not-member' : 'ended' }); return; }
    enter(ws, C, id, t, u);
  }
  async function sweep() {   // 有人開著才跑：重讀名單，換隊的換過去、不在的關掉、結束的刪掉
    sweepT = 0; const ids = new Set([...teams.values()].filter(T => T.open.size).map(T => T.id));
    for (const id of ids) {
      const C = await read(id, ROSTER_MS - 1000); if (C.bad) continue;
      if (!C.cup) { end(id); continue; }
      for (const T of [...teams.values()]) { if (T.id !== id) continue; for (const ws of [...T.open]) { const w = where.get(ws), t = w && teamOf(C, w.u); if (t === T.team) continue; if (t == null) leave(ws, 'not-member'); else enter(ws, C, id, t, w.u); } if (T.open.size) tidy(C, T); }
    }
    if (!sweepT && [...teams.values()].some(T => T.open.size)) { sweepT = later(sweep, ROSTER_MS); sweepT?.unref?.(); }
  }
  function end(id) { for (const [k, T] of teams) if (T.id === id) { for (const ws of [...T.open]) leave(ws, 'ended'); teams.delete(k); dirty = true; } cups.delete(id); if (dirty) touchDisk(); }
  const touchDisk = () => { if (!saveT) { saveT = later(save, SAVE_MS); saveT?.unref?.(); } };

  // ── 收 ──
  function ink(T, w, a) {   // 線的一段 [線號, 顏色, [x,y…], 畫完]：只能接自己的、還沒畫完的那條
    if (!Array.isArray(a) || !int(a[0], 0, 2 ** 40) || !int(a[1], 0, 3) || !Array.isArray(a[2]) || a[2].length % 2 || a[2].length > LIMIT.seg * 2 || !a[2].every(v => int(v, 0, 1000))) return;
    const sid = w.m + '.' + a[0]; let s = T.strokes.find(x => x.sid === sid);
    if (!s) { if (!a[2].length) return; s = { sid, m: w.m, c: a[1], p: [], z: 0 }; T.strokes.push(s); }
    if (s.z) return;
    const p = a[2].slice(0, Math.max(0, LIMIT.stroke * 2 - s.p.length)); s.p.push(...p); if (a[3]) s.z = 1;
    if (p.length) { const q = T.q.findLast?.(x => x) || null; if (q && q[0] === 'd' && q[1] === sid) q[3].push(...p); else push(T, ['d', sid, s.c, p.slice()]); }
    let n = T.strokes.reduce((v, x) => v + x.p.length / 2, 0);
    while (T.strokes.length > 1 && (T.strokes.length > LIMIT.strokes || n > LIMIT.points)) { const o = T.strokes.shift(); n -= o.p.length / 2; push(T, ['u', o.sid]); }
  }
  function message(ws, m) {
    const u = ws.meta?.player, id = m.id; if (!u || !int(id, 1, 1e12)) return;
    if (m.e === 'open') { if (deps.allow('cro:' + u, 20)) open(ws, id, u).catch(e => log('打開失敗', id, e && e.message)); return; }
    const w = where.get(ws); if (!w || w.T.id !== id) return; const T = w.T;
    if (m.e === 'close') { leave(ws); return; }
    const t = now(); if (t - w.at >= 1000) { w.at = t; w.n = 0; }
    if (++w.n > 10) return;   // 一秒最多 10 則（網頁最多 8）
    if (m.e === 'w') {   // 0.25 秒內畫的、拖的
      if (Array.isArray(m.d)) for (const a of m.d.slice(0, 4)) ink(T, w, a);
      if (Array.isArray(m.t)) for (const a of m.t.slice(0, 6)) if (Array.isArray(a) && int(a[0], 0, T.tokens.length - 1) && int(a[1], 0, 1000) && int(a[2], 0, 1000)) { T.tokens[a[0]] = [a[1], a[2]]; push(T, ['t', a[0], a[1], a[2], w.m]); }
      touch(T); hint(T); return;
    }
    if (m.e === 'u') { if (!int(m.s, 0, 2 ** 40) || !deps.allow('cru:' + u, 60)) return; const sid = w.m + '.' + m.s, i = T.strokes.findIndex(s => s.sid === sid); if (i >= 0) { T.strokes.splice(i, 1); push(T, ['u', sid]); touch(T); } return; }
    if (m.e === 'x') { if (!deps.allow('crx:' + u, 6)) { flush(T); deps.send(ws, { k: 'cr', e: 'b', id, o: [['s', T.strokes.map(s => [s.sid, s.c, s.p]), T.tokens]] }); return; } T.strokes = []; T.tokens = homeOf(T).map(p => p.slice()); push(T, ['x', w.m]); touch(T); return; }
    if (m.e === 'p') {
      const C = cups.get(id), me = members(C, T).find(e => e.u === u), k = m.n;
      if (deps.allow('crp:' + u, 40) && me && !me.bench && int(m.s, -1, T.pos.length - 1) && !(m.s >= 0 && T.pos[m.s] && T.pos[m.s] !== u)) { const next = T.pos.map(x => (x === u ? null : x)); if (m.s >= 0) next[m.s] = u; if (!same(next, T.pos)) { T.pos = next; push(T, ['p', posOut(T)]); touch(T); hint(T); } }
      deps.send(ws, { k: 'cr', e: 'pa', id, n: int(k, 0, 1e9) ? k : 0, pos: posOut(T) }); return;   // 選不到也回，網頁才會改回來
    }
    if (m.e === 'c') { const s = deps.text(m.t); if (!s || t - (ws.meta.crSay || 0) < 800 || !deps.allow('cupc:' + u, 20)) return; ws.meta.crSay = t; const line = say(T, u, String(ws.meta.name || '球友').slice(0, 20), s); deps.onChat?.(id, T.team, { name: line.n, text: s, at: line.at }, ws); return; }
    if (m.e === 'v') voice(ws, w, T, m);
  }
  function say(T, u, n, s) { const line = { m: mid(T.id, u), n, t: s, at: now() }; T.chat.push(line); T.chat = T.chat.slice(-LIMIT.chat); push(T, ['c', line]); hint(T); return line; }
  // 等候室裡打的字：開著隊伍空間的人也看得到
  function heard(id, team, u, name, s) { if (Number.isInteger(team)) say(teamAt(id, team), u, String(name || '球友').slice(0, 20), s); }

  // ── 語音：只牽線。一個帳號一條（後開的算），只轉給同隊、也開著語音的那一個人 ──
  function voice(ws, w, T, m) {
    if (m.on === 0) { if (T.voice.delete(ws)) push(T, ['v', voiceOut(T)]); return; }
    if (m.on === 1) {
      for (const o of [...T.voice.keys()]) if (o !== ws && where.get(o)?.u === w.u) { T.voice.delete(o); deps.send(o, { k: 'cr', e: 'voff', id: T.id }); }
      T.voice.set(ws, m.mic === 1); push(T, ['v', voiceOut(T)]); hint(T);
      if (m.ice === 1) { if (deps.allow('cri:' + w.u, 12)) Promise.resolve(deps.ice(w.u)).then(r => { if (T.voice.has(ws)) deps.send(ws, { k: 'cr', e: 'ice', id: T.id, ice: r.ice, relay: r.relay ? 1 : 0 }); }).catch(() => {}); }
      return;
    }
    if (!T.voice.has(ws) || !Array.isArray(m.v) || !deps.allow('crv:' + w.u, 240)) return;
    for (const a of m.v.slice(0, 24)) { const sg = Array.isArray(a) && cleanSignal({ to: a[0], s: a[1] }); if (!sg) continue; for (const o of T.voice.keys()) if (o !== ws && where.get(o)?.m === sg.to) deps.send(o, { k: 'cr', e: 'v', id: T.id, f: w.m, s: sg.s }); }
  }

  // 開房用：這隊選好的位置（1～6 號位各是哪個帳號）；users＝這場真的上場的人
  function positions(id, team, users, n = 6) { const T = teams.get(id + ':' + team), ok = new Set(users); return T && T.pos.length === n ? T.pos.map(u => (u && ok.has(u) ? u : null)) : Array(n).fill(null); }
  return { message, bye: ws => leave(ws), heard, positions, end, save, sweep, size: () => [...teams.values()].reduce((n, T) => n + T.open.size, 0), get teams() { return teams; } };
}
