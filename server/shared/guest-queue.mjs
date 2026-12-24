// 12-24 訪客模式：訪客專用的 2 對 2 配對（規則：交接/訪客模式規則.md）
//   使用者 12-24「還是要變成不登入也能玩但就是只有only訪客之間自己配對 不會去影響到有帳號玩家」
//   這條佇列只收訪客連線（server.mjs 的訪客入口過了名額、同一網路位址上限才呼叫 join），跟積分賽的 matchmaker.mjs 完全分開，
//   兩邊沒有共用任何資料，所以訪客配不到有帳號的人、有帳號的人也配不到訪客。不算積分、不讀寫資料庫。
//   湊到 2 個以上就開打，空位補電腦；一個人等滿 GUEST_WAIT 秒、維修鎖或訪客開關關著、開房失敗 → 叫他那台自己跟電腦打（不跳錯誤）
import crypto from 'node:crypto';

export const GUEST_WAIT = 15;                                  // 秒（總機訂的）
export const GUEST_RULES = { to: 5, bestOf: 1, lv: 1, mateLv: 2 };   // 照體驗場 src/gym/game/13-z-trial.js 的 TRIAL_RULES：先到 5 分、對手新手、隊友強一級
const N = 2, MAX_MSG = 200, BYE_MS = 5000;

// 這一輪怎麼分組（人數）：一場最多 4 人；剩 5 人時拆 3＋2，不要 4＋1 讓最後一個落單
export function guestGroups(count) {
  const out = [];
  while (count >= 2) { const k = count === 5 ? 3 : Math.min(2 * N, count); out.push(k); count -= k; }
  return out;
}
// 兩邊真人數盡量一樣（先來的在左、第二個在右…）：2 人各一邊、3 人 2 對 1、4 人 2 對 2
export function guestTeams(players) {
  const teams = [[], []];
  players.forEach((p, i) => teams[i % 2].push(p));
  return teams;
}

// openRoom(match)：server.mjs 開訪客房，回 { code, forPlayer(player) → 進場資料 }，開不了就丟錯誤
// locked()：維修鎖或訪客配對開關，回原因字串＝不配對
export function createGuestQueue({ openRoom, locked = () => null, now = Date.now, log = (...a) => console.log(...a), every = 1000, later = (f, ms) => setTimeout(f, ms).unref?.() }) {
  const queue = new Map();   // ws → { player, name, since }（照進來的順序）
  const send = (ws, obj) => { if (ws.readyState === 1) try { ws.send(JSON.stringify(obj)); } catch (_) { /* 斷了就算了 */ } };
  const bye = ws => later(() => { try { ws.close(1000, 'done'); } catch (_) { /* 已經關了 */ } }, BYE_MS);   // 網頁收到後會自己關；沒關的替他關，不佔訪客名額
  function newName() {   // 名字由伺服器取，網頁不能自己帶；同時在排的人不重號
    const used = new Set([...queue.values()].map(e => e.name));
    for (;;) { const name = '訪客' + crypto.randomInt(1000, 10000); if (!used.has(name)) return name; }
  }
  const status = (ws, e) => send(ws, { k: 'gq', state: 'wait', name: e.name, left: Math.max(0, Math.ceil(GUEST_WAIT - (now() - e.since) / 1000)), n: queue.size });
  function toBots(ws, why) { queue.delete(ws); send(ws, { k: 'gq-bots', why }); bye(ws); }   // why：none 沒湊到人、off 維修或關著、fail 開房失敗

  function join(ws) {
    if (locked()) { toBots(ws, 'off'); return; }
    const e = { player: 'guest-' + crypto.randomBytes(9).toString('hex'), name: newName(), since: now() };
    queue.set(ws, e);
    ws.on('close', () => queue.delete(ws));
    ws.on('error', () => queue.delete(ws));
    ws.on('message', (raw, binary) => {
      if (binary || raw.length > MAX_MSG) return;
      const s = raw.toString(); if (s === 'ping') { if (ws.readyState === 1) ws.send('pong'); return; }
      let m; try { m = JSON.parse(s); } catch (_) { return; }
      if (m?.k === 'gq-cancel' && queue.delete(ws)) try { ws.close(1000, 'cancel'); } catch (_) { /* 已經關了 */ }
    });
    status(ws, e);
  }

  function tick() {
    for (const ws of [...queue.keys()]) if (ws.readyState !== 1) queue.delete(ws);
    if (!queue.size) return;
    if (locked()) { for (const ws of [...queue.keys()]) toBots(ws, 'off'); return; }
    const waiting = [...queue];
    for (const k of guestGroups(waiting.length)) {
      const group = waiting.splice(0, k), teams = guestTeams(group.map(([, e]) => ({ player: e.player, name: e.name })));
      let found;
      try {
        const room = openRoom({ mode: '2v2', n: N, teams, ai: teams.map(t => N - t.length), keys: [], guest: true, ...GUEST_RULES });
        found = group.map(([, e]) => room.forPlayer(e.player));
        log('[訪客] 配對', room.code, JSON.stringify({ humans: teams.map(t => t.length) }));
      } catch (err) { log('[訪客] 開房失敗', err && err.message); for (const [ws] of group) toBots(ws, 'fail'); continue; }
      group.forEach(([ws], i) => { queue.delete(ws); send(ws, { ...found[i], k: 'gq-found' }); bye(ws); });
    }
    for (const [ws, e] of [...queue]) if (now() - e.since >= GUEST_WAIT * 1000) toBots(ws, 'none'); else status(ws, e);
  }
  const timer = every ? setInterval(tick, every) : null; timer?.unref?.();
  return { join, tick, size: () => queue.size, stop: () => clearInterval(timer) };
}
