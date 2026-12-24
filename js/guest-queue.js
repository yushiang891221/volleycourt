// 12-24 訪客模式：沒登入的人按「快速 2 對 2」→ 找別的訪客，最多等 15 秒（伺服器 server/shared/guest-queue.mjs；規則 交接/訪客模式規則.md）
//   這裡只管連線和結果，不畫畫面。找不到人、連不上、名額滿、維修、關掉訪客配對 → 一律走 onBots，讓訪客直接在自己這台跟電腦打，不跳錯誤。
//   用法：
//     const q = startGuestQueue({
//       onState: ({ left, n, name }) => 更新倒數（left 剩幾秒、n 目前幾個訪客在找、name 這次的訪客名字）,
//       onFound: (url) => location.href = url（進場資料已經存好 vb.guest，直接換頁）,
//       onBots: (why) => 跟電腦打（why：none 沒湊到人、off 維修或關著、full 訪客房滿了、fail 進場資料存不起來、offline 連不上、skip 自己按的）,
//     });
//     q.playBots()：按「跟電腦打」；q.cancel()：不玩了（返回）。onFound／onBots 只會叫一次，cancel 之後都不叫。
import { serverList } from './servers.js';

export const GUEST_WAIT = 15;                    // 跟伺服器一樣
const OPEN_MS = 5000, GRACE_MS = 4000;           // 連線最多等 5 秒；連上後伺服器沒消息，15 秒再多等 4 秒就不等了
const local = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// 進場資料（座位的票）存在這個分頁，不放網址；比賽頁看到 gr 就讀它（比賽核心的 src/gym）。不能存檔的瀏覽器回 null → 改跟電腦打
export function guestRoomUrl({ room, me, key, plan }) {
  try { sessionStorage.setItem('vb.guest', JSON.stringify({ room, me, key, plan })); } catch { return null; }
  const q = new URLSearchParams({ site: 'bs-shenjing', trial: '1', gr: room }), cf = local() && new URLSearchParams(location.search).get('cf');
  if (cf) q.set('cf', cf);
  return 'gym.html?' + q;
}

// 訪客一律連清單第一台：人少，分散到不同台就湊不到人。本機測試用 ?cf=ws://localhost:8791
export async function guestQueueUrl() {
  const base = (local() && new URLSearchParams(location.search).get('cf')) || (await serverList())[0]?.url;
  if (!base) throw new Error('沒有伺服器');
  const u = new URL(base); if (!['ws:', 'wss:'].includes(u.protocol)) throw new Error('protocol');
  u.pathname = u.pathname.replace(/\/(room|lobby)(\/.*)?$/, '').replace(/\/$/, '') + '/guest';
  u.search = ''; u.searchParams.set('id', 'g' + crypto.randomUUID().replace(/-/g, '').slice(0, 20));
  return u.href;
}

export function startGuestQueue({ onState = () => {}, onFound, onBots, name = globalThis.VBGuest?.name, url = guestQueueUrl, Socket = globalThis.WebSocket }) {
  let ws = null, over = false, timer = 0;
  const end = (fn) => {
    if (over) return; over = true; clearTimeout(timer);
    try { if (ws?.readyState === 1) ws.send('{"k":"gq-cancel"}'); } catch { /* 已經斷了 */ }
    try { ws?.close(1000); } catch { /* 已經斷了 */ }
    fn?.();
  };
  const bots = (why) => end(() => onBots(why));
  timer = setTimeout(() => bots('offline'), OPEN_MS);
  onState({ left: GUEST_WAIT, n: 1, name: '' });
  Promise.resolve().then(url).then((href) => {
    if (over) return;
    ws = new Socket(href, ['volleycourt', 'guest']);
    ws.onopen = () => { if (over) { ws.close(1000); return; } clearTimeout(timer); timer = setTimeout(() => bots('none'), GUEST_WAIT * 1000 + GRACE_MS);
      const no = /^訪客(\d{4})$/.exec(name || '')?.[1]; if (no) ws.send(JSON.stringify({ k: 'gq-no', no })); };   // 大廳上的號碼跟比賽裡一樣（js/guest.js）；伺服器會再檢查
    ws.onmessage = (ev) => {
      if (over) return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m?.k === 'gq') onState({ left: m.left, n: m.n, name: m.name });
      else if (m?.k === 'gq-found' && m.room && m.me && m.key) end(() => { const to = guestRoomUrl(m); if (to) onFound(to); else onBots('fail'); });
      else if (m?.k === 'gq-bots') bots(m.why || 'none');
    };
    ws.onclose = ws.onerror = () => bots('offline');
  }).catch(() => bots('offline'));
  return { cancel: () => end(), playBots: () => bots('skip') };
}
