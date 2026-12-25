// 12-18 盃賽等候室＋觀眾（使用者「如果有停在這個頁面才是準備要進去比賽的人 如果有停在這個畫面才是準備要當觀眾的人」
//   「要耗最少流量 然後可以最有讓玩家準備要比賽的感覺 讓觀眾像在YT等比賽開始直播的感覺 但是觀眾也可以進到比賽場地去看」「讓觀眾只能進到一個現在觀眾席的位置」）
// 大廳這邊：
//   玩家打開某場盃賽的等候室（選手）或觀看畫面（觀眾）→ 大廳連線送 { k:'cup-wait', id, on:1, role:'p'|'w' }，關掉送 on:0；斷線自動拿掉
//   有人進出 → 0.8 秒後（合併同一陣子的進出）告訴同一場等候室裡的人：誰就位（名字）、幾位觀眾。只在有人進出時送，倒數用各自的時鐘跑
//   一場開打（cup.mjs 開房）→ 告訴這場的觀眾房號（{ k:'cup', e:'live', ... }），觀看畫面自動帶進場
// 房間這邊（server.mjs roomJoin）：盃賽房間多收最多 WATCH_MAX 位觀眾（代號 wch 開頭、不在名單上的人）；
//   觀眾只收、不送：他送來的任何東西都不轉給別人（別人看不到觀眾、不多吃流量），只回他自己要的開賽資料
// 12-21 使用者「等候室也要可以傳訊息 跟隊友傳 其他人看不到」：選手進等候室時伺服器查他是哪一隊（setTeam），
//   cup-chat 只轉給同一場、同一隊、正在等候室的選手（觀眾、對手收不到）；每隊留最近 20 則（2 小時內），後進來的人看得到
export const WATCH_MAX = 30, WATCH_ID = /^wch[A-Za-z0-9_-]{4,30}$/, WAIT_FLUSH_MS = 800;

export const TALK_KEEP = 20, TALK_MS = 2 * 3600e3, TALK_LEN = 80;
export function createCupWait({ send, setTimer = setTimeout, now = Date.now }) {
  const cups = new Map();     // 盃賽編號 → Map(大廳連線 → { name, role, team })
  const timers = new Map();   // 盃賽編號 → 等著合併送出的計時器
  const talk = new Map();     // '盃賽編號:隊伍' → [{ name, text, at }]
  const recent = (id, team) => {
    const k = id + ':' + team, a = (talk.get(k) || []).filter((x) => now() - x.at < TALK_MS);
    if (a.length) talk.set(k, a); else talk.delete(k);
    return a;
  };
  function flush(id) {
    timers.delete(id);
    const m = cups.get(id); if (!m) return;
    const vals = [...m.values()], ready = [...new Set(vals.filter((v) => v.role === 'p').map((v) => v.name))].slice(0, 120), watch = vals.filter((v) => v.role === 'w').length;
    const msg = { k: 'cup', e: 'wait', cup: { id }, ready, watch };
    for (const ws of m.keys()) send(ws, msg);
  }
  const touch = (id) => { if (!timers.has(id)) timers.set(id, setTimer(() => flush(id), WAIT_FLUSH_MS)); };
  function drop(ws, keep) {   // 從所有盃賽拿掉這條連線（keep＝等一下要加進去的那場，不用另外通知）
    for (const [id, m] of cups) if (m.delete(ws)) { if (!m.size) cups.delete(id); if (id !== keep) touch(id); }
  }
  // 進／出等候室；一條大廳連線同時只在一場
  function set(ws, id, on, role, name) {
    if (!Number.isInteger(id) || id <= 0) return false;
    drop(ws, on ? id : undefined);
    if (on) { if (!cups.has(id)) cups.set(id, new Map()); cups.get(id).set(ws, { name: String(name || '球友').slice(0, 20), role: role === 'p' ? 'p' : 'w' }); }
    touch(id); return true;
  }
  // 選手是哪一隊（伺服器查名單）：查到就記著，並送這隊最近的聊天
  function setTeam(ws, id, team) {
    const v = cups.get(id)?.get(ws); if (!v || v.role !== 'p' || !Number.isInteger(team) || team < 0) return false;
    v.team = team;
    const list = recent(id, team); if (list.length) send(ws, { k: 'cup', e: 'chat', cup: { id }, list });
    return true;
  }
  function chat(ws, id, text) {
    const m = cups.get(id), me = m?.get(ws); if (!me || me.role !== 'p' || !Number.isInteger(me.team)) return false;
    const line = { name: me.name, text: String(text).slice(0, TALK_LEN), at: now() }, a = recent(id, me.team);
    a.push(line); talk.set(id + ':' + me.team, a.slice(-TALK_KEEP));
    for (const [o, v] of m) if (v.role === 'p' && v.team === me.team) send(o, { k: 'cup', e: 'chat', cup: { id }, list: [o === ws ? { ...line, me: 1 } : line] });
    return true;
  }
  // 12-25 隊伍空間（cup-room.mjs）打的字：等候室裡的隊友也看得到
  function relay(id, team, line, from) {
    const a = recent(id, team); a.push(line); talk.set(id + ':' + team, a.slice(-TALK_KEEP));
    for (const [o, v] of cups.get(id) || []) if (v.role === 'p' && v.team === team) send(o, { k: 'cup', e: 'chat', cup: { id }, list: [o === from ? { ...line, me: 1 } : line] });
  }
  return {
    set, setTeam, chat, relay, teamOf: (ws, id) => cups.get(id)?.get(ws)?.team,
    bye: (ws) => drop(ws),
    watchers: (id) => [...(cups.get(id) || new Map())].filter(([, v]) => v.role === 'w').map(([ws]) => ws),
    size: (id) => cups.get(id)?.size || 0,
  };
}
