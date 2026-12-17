// 12-18 維修鎖（使用者在總機：「以後流程是評估一場大概打多久 那個時間範圍內就要把排位鎖起來」；00:00 照時間重開，17 間房比賽全斷）
//   設定檔（預設 /etc/volleycourt/maint.json，環境變數 MAINT_FILE 可改）：{ "at": "2026-12-18T19:00:00+08:00" }
//   - 積分賽：維修前 20 分鐘起不再配對、不開新場，排隊中的人取消並看到「HH:MM 伺服器維修，暫停排位」
//     （台北 12-11～12-18 共 5080 場打完的積分賽：2v2 九成 9 分鐘、最長 15.5 分；6v6 九成 10 分鐘、最長 17.5 分。使用者選 20 分鐘）
//   - 自訂房（含娛樂模式）：照房主設定的分數、局數算最長要打多久，維修前打不完就不開這一場（使用者選「照設定算來不來得及」）
//   - 進行中的比賽照打；盃賽不擋（時間由主辦排）
//   - 到時間後重開；檔案裡的時間過了就當沒設定（新伺服器起來自動恢復，不用刪檔）
import fs from 'node:fs';

export const RANKED_LOCK_MS = 20 * 60e3;
const SEC_PER_POINT = 24;   // 積分賽（15 分一局）每一分平均 16.5 秒、九成的場 22 秒；估「最長」用 24 秒

// 一場最長大概要多久：每局打到延長（2×分數＋2 分）、局數打滿，再加 2 分鐘（選位、精華、局間）
export function maxMatchMs(rules) {
  const to = [15, 20, 25].includes(rules?.to) ? rules.to : 25, best = [1, 3, 5].includes(rules?.bestOf) ? rules.bestOf : 1;
  return (best * (2 * to + 2) * SEC_PER_POINT + 120) * 1000;
}

export const hhmm = t => new Date(t).toLocaleTimeString('zh-TW', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false });

export function createMaint({ file = process.env.MAINT_FILE || '/etc/volleycourt/maint.json', now = Date.now, read = f => fs.readFileSync(f, 'utf8'), onChange = null, every = 15000 } = {}) {
  let at = null, last = null;
  function load() {
    let t = null;
    try { const j = JSON.parse(read(file)); const v = Date.parse(j && j.at); if (Number.isFinite(v)) t = v; } catch (_) { /* 沒有檔案＝沒有維修 */ }
    at = t; const s = JSON.stringify(info()); if (s !== last) { const first = last === null; last = s; if (!first) onChange?.(info()); }   // 第一次讀不通知（伺服器剛起來，大家連上時會收到）
  }
  // 時間過了就當沒設定
  function info() { return at != null && now() < at ? { at, lock: at - RANKED_LOCK_MS } : null; }
  function rankedLock() { const m = info(); return m && now() >= m.lock ? `${hhmm(m.at)} 伺服器維修，暫停排位` : null; }
  function roomLock(rules) {
    const m = info(); if (!m) return null;
    const left = m.at - now(); if (now() + maxMatchMs(rules) <= m.at) return null;
    if (left < maxMatchMs({ to: 15, bestOf: 1 })) return `${hhmm(m.at)} 伺服器維修，維修前打不完一場，維修後再開`;
    return `${hhmm(m.at)} 伺服器維修，這個設定打不完（最長約 ${Math.ceil(maxMatchMs(rules) / 60e3)} 分鐘），請改少一點分數或局數`;
  }
  load();
  const timer = every ? setInterval(load, every) : null; if (timer?.unref) timer.unref();
  return { info, rankedLock, roomLock, load, stop: () => clearInterval(timer) };
}
