// 12-24 訪客模式：訪客專用的 2 對 2 配對（規則：交接/訪客模式規則.md）
//   使用者 12-24「還是要變成不登入也能玩但就是只有only訪客之間自己配對 不會去影響到有帳號玩家」
//   這條佇列只收訪客連線，跟積分賽的 matchmaker.mjs 完全分開，兩邊沒有共用任何資料，所以訪客配不到有帳號的人、有帳號的人也配不到訪客。
//   湊到 2 個以上就開打，空位補電腦；一個人等滿 GUEST_WAIT 秒、開不了房、訪客配對關掉或維修 → 叫他那台自己跟電腦打（不跳錯誤）
//   入口（來源、名額、同位址上限、開關、維修鎖、限速、取名字）和訪客房都在 server.mjs（比賽核心）：
//     join(ws) 進來排（ws.meta.name＝伺服器取的「訪客1234」）、message(ws, m) 已解析的訊息、leave(ws) 斷線、close(why) 關掉或維修：全部改跟電腦打
//     openRoom([[ws, ws], [ws]])：兩隊的真人 → { room, seats: Map(ws → { me, key }), plan }；名額滿或關掉回 null
export const GUEST_WAIT = 15;   // 秒（總機訂的）
const TEAM = 2, BYE_MS = 5000;

// 這一輪怎麼分組（人數）：一場最多 4 人；剩 5 人時拆 3＋2，不要 4＋1 讓最後一個落單
export function guestGroups(count) {
  const out = [];
  while (count >= 2) { const k = count === 5 ? 3 : Math.min(2 * TEAM, count); out.push(k); count -= k; }
  return out;
}
// 兩邊真人數盡量一樣（照先後輪流分邊）：2 人各一邊、3 人 2 對 1、4 人 2 對 2
export function guestTeams(players) {
  const teams = [[], []];
  players.forEach((p, i) => teams[i % 2].push(p));
  return teams;
}

export function createGuestQueue({ send, openRoom, log = (...a) => console.log(...a), now = Date.now, every = 1000, later = (f, ms) => setTimeout(f, ms).unref?.() }) {
  const queue = new Map();   // ws → 開始排的時間（照進來的順序）
  const bye = ws => later(() => { try { ws.close(1000, 'done'); } catch (_) { /* 已經關了 */ } }, BYE_MS);   // 網頁收到後會自己關；沒關的替他關，不佔訪客名額
  const status = (ws, since) => send(ws, { k: 'gq', state: 'wait', name: ws.meta?.name || '', left: Math.max(0, Math.ceil(GUEST_WAIT - (now() - since) / 1000)), n: queue.size });
  function toBots(ws, why) { queue.delete(ws); send(ws, { k: 'gq-bots', why }); bye(ws); }   // why：none 沒湊到人、off 維修或關著、full 開不了訪客房

  function open(group) {
    const teams = guestTeams(group);
    try {
      const r = openRoom(teams); if (!r) return null;
      const out = group.map(ws => { const s = r.seats.get(ws); if (!s) throw new Error('有人沒有座位'); return { k: 'gq-found', room: r.room, me: s.me, key: s.key, plan: r.plan }; });
      log('[訪客] 配對', r.room, JSON.stringify({ humans: teams.map(t => t.length) }));
      return out;
    } catch (err) { log('[訪客] 開房失敗', err && err.message); return null; }
  }

  function tick() {
    for (const ws of [...queue.keys()]) if (ws.readyState !== 1) queue.delete(ws);
    const waiting = [...queue.keys()];
    for (const k of guestGroups(waiting.length)) {
      const group = waiting.splice(0, k), found = open(group);
      group.forEach((ws, i) => { if (!found) { toBots(ws, 'full'); return; } queue.delete(ws); send(ws, found[i]); bye(ws); });
    }
    for (const [ws, since] of [...queue]) if (now() - since >= GUEST_WAIT * 1000) toBots(ws, 'none'); else status(ws, since);
  }
  const timer = every ? setInterval(tick, every) : null; timer?.unref?.();
  return {
    join(ws) { if (queue.has(ws)) return; const t = now(); queue.set(ws, t); status(ws, t); },
    message(ws, m) { if (m?.k === 'gq-cancel' && queue.delete(ws)) try { ws.close(1000, 'cancel'); } catch (_) { /* 已經關了 */ } },
    leave(ws) { queue.delete(ws); },
    close(why = 'off') { for (const ws of [...queue.keys()]) toBots(ws, why); },
    size: () => queue.size, tick, stop: () => clearInterval(timer),
  };
}
