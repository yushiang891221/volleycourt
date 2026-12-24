// 12-24 訪客模式（使用者「不登入也能玩，但就是只有訪客之間自己配對，不會去影響到有帳號玩家」）：誰可以連、名額、開關
//   訪客沒有登入通行證，所以走自己的網址（server.mjs：/guest 排隊、/guest-room/房號 比賽），verify-player.mjs 的登入檢查完全不放寬
//   開關：/etc/volleycourt/guest.json（環境變數 GUEST_FILE 可改），15 秒內生效、不用重開
//     { "on": false }＝關掉（排隊的人改跟電腦打，打到一半的打完）；沒有檔案＝開著；檔案壞掉＝當作關掉
//     名額也可以改：{ "on": true, "rooms": 6, "total": 12, "people": 60, "perIp": 6 }
//   名額怎麼訂的（台北 1 核，12-21～12-24 紀錄）：一場 2 對 2 約吃 2% 處理器，15 場同時打（其中 5～6 場 6 對 6）約 42%
//     → 訪客最多 6 場（約 12%）；全台已經有 12 場在打就不再開訪客場，把力氣留給有帳號的人
import fs from 'node:fs';

const DEF = { rooms: 6, total: 12, people: 60, perIp: 6 }, MAX = { rooms: 20, total: 30, people: 300, perIp: 50 };
export const TRY_MIN = 20, IP_ROOMS = 2, IP_OPEN = 6, OPEN_MS = 600e3;   // 同位址：一分鐘最多連 20 次、同時 2 間房、10 分鐘開 6 間

// 同一個家用 IPv6 可以換無限多個位址：照前 64 位元算同一個
export function ipKey(ip) {
  const s = String(ip || '').trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (!s.includes(':')) return s || '?';
  const [a, b] = s.split('::'), h = a ? a.split(':') : [], t = b ? b.split(':') : [];
  const full = s.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return full.slice(0, 4).map(x => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
// 前面只有 Caddy 會加這個欄位，最後一個才是它看到的位址（前面的可能是對方自己寫的）
export const guestIp = req => ipKey(String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket?.remoteAddress);

export function createGuestGate({ file = process.env.GUEST_FILE || '/etc/volleycourt/guest.json', now = Date.now, read = f => fs.readFileSync(f, 'utf8'), every = 15000, locked = () => null, load = () => ({ matches: 0, busy: false }), log = () => {} } = {}) {
  let on = true, cfg = { ...DEF, skipBusy: false }, wasClosed = null;
  const live = new Map(), tries = new Map(), opened = new Map();   // 位址 → 連線數／{ t, n }／開房時間
  function check() {
    let raw = null; on = true; cfg = { ...DEF, skipBusy: false };
    try { raw = read(file); } catch (e) { if (e && e.code && e.code !== 'ENOENT') on = false; }
    if (raw != null) try {
      const j = JSON.parse(raw.replace(/^\uFEFF/, '')); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('格式');
      on = !('on' in j) || j.on === true;
      cfg.skipBusy = j.skipBusy === true;   // 測試用：慢的機器（GitHub）不看忙不忙
      for (const k of Object.keys(DEF)) if (Number.isInteger(j[k]) && j[k] >= 0) cfg[k] = Math.min(MAX[k], j[k]);
    } catch (_) { on = false; }
    const t = now();
    for (const [k, b] of tries) if (t - b.t > 60e3) tries.delete(k);
    for (const [k, a] of opened) { const v = a.filter(x => t - x < OPEN_MS); if (v.length) opened.set(k, v); else opened.delete(k); }
    const why = closed(); if (why !== wasClosed) { if (wasClosed !== null || why) log(why ? '訪客配對關掉：' + why : '訪客配對開著'); wasClosed = why; }
  }
  function closed() { return !on ? 'off' : locked() ? 'maint' : null; }
  const people = () => { let n = 0; for (const v of live.values()) n += v; return n; };
  // 連進來之前問：null＝可以，不然是原因
  function admit(ip) {
    const t = now(), b = tries.get(ip); if (b && t - b.t <= 60e3) b.n++; else tries.set(ip, { t, n: 1 });
    if (tries.get(ip).n > TRY_MIN) return 'rate';
    if ((live.get(ip) || 0) >= cfg.perIp) return 'ip';
    if (people() >= cfg.people) return 'full';
    return null;
  }
  const enter = ip => { live.set(ip, (live.get(ip) || 0) + 1); };
  const leave = ip => { const n = (live.get(ip) || 0) - 1; if (n > 0) live.set(ip, n); else live.delete(ip); };
  // 開房之前問。rooms＝現在的訪客房 [{ ips: Set }]
  function roomWhy(rooms, ips) {
    const c = closed(), L = load(); if (c) return c;
    if (rooms.length >= cfg.rooms || L.matches + rooms.length >= cfg.total) return 'full';
    if (L.busy && !cfg.skipBusy) return 'busy';
    for (const ip of new Set(ips)) { if (rooms.filter(r => r.ips.has(ip)).length >= IP_ROOMS || (opened.get(ip) || []).filter(x => now() - x < OPEN_MS).length >= IP_OPEN) return 'ip'; }
    return null;
  }
  const opening = ips => { for (const ip of new Set(ips)) opened.set(ip, [...(opened.get(ip) || []), now()]); };
  check();
  const timer = every ? setInterval(check, every) : null; timer?.unref?.();
  return { admit, enter, leave, roomWhy, opening, closed, check, people, limits: () => ({ ...cfg }), stop: () => clearInterval(timer) };
}
