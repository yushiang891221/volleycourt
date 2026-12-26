// 12-24 盃賽彈性安排的畫面（使用者「一場接一場 但是如果沒辦法在一天打完呢 又或著中間需要休息呢」「考慮各種比賽的可能性 且考慮到主辦方須顧慮的多種面向」）
//   循環／分組積分表、場次時間表、主辦現場面板（暫停、改時間、公告、取消、現在開打、重打、改判、退賽）、辦比賽表單的「賽程」頁。
//   只產生畫面文字；資料、按鈕動作在 js/cup.js，規則在 js/cup-rules.js（跟台北共用）
//   o＝{ c 盃賽, now 現在, TN 隊名, tc 隊色, mine 我的隊, armed 按過一次的鈕 }
import { PRE, THIRD, allMatches, standings, stageName, matchLabel, readyAt, forecast, bestOf, planAt, planRows, estimate, realFormat, groupCount, alive, isDone } from './cup-rules.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const FMT = { ko: '單淘汰', rr: '循環賽', gko: '分組循環＋淘汰' }, BO = { 1: '一局', 3: '三局兩勝', 5: '五局三勝' };
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const whenText = (ms, now) => (sameDay(ms, now) ? hm(ms) : `${new Date(ms).getMonth() + 1}/${new Date(ms).getDate()} ${hm(ms)}`);
export const localDt = (ms) => { const d = new Date(ms), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const opts = (list, v) => list.map(([val, txt]) => `<option value="${val}"${String(val) === String(v) ? ' selected' : ''}>${txt}</option>`).join('');
const REST = [1, 3, 5, 10, 15, 20, 30, 45, 60].map((x) => [x, `${x} 分鐘`]), COURTS = [[0, '不限'], [1, '1 場'], [2, '2 場'], [3, '3 場'], [4, '4 場']], WAITS = [3, 5, 10, 15, 20].map((x) => [x, `${x} 分鐘`]);

// ---------- 時間 ----------
// 還沒打的一場：知道兩隊就寫確定時間，不知道就寫預估；主辦暫停中（沒說幾點）寫暫停中
export function timeText(c, br, x, F, now, short = false) {
  const m = x.m; if (m.st === 'play') return m.ask ? '等主辦決定' : '比賽中'; if (m.st !== 'wait') return '';
  const at = readyAt(c, br, x); if (at === Infinity) return '暫停中';
  const base = short ? Date.parse(c.starts_at) : now, go = short ? '' : ' 開打';   // short＝賽程表上位子小：開賽那天只寫幾點、不寫「開打」
  const wt = (ms) => (short && ms - base < 12 * 36e5 ? hm(ms) : whenText(ms, base));   // 12-25 賽程表上跨過半夜：只寫幾點，日期會疊到獎盃
  if (at != null) return at > now ? wt(at) + go : '準備開打';
  if (x.s === 0 && !(c.courts > 0)) return whenText(Date.parse(c.starts_at), base) + go;
  const f = F.get(`${x.r}:${x.i}`)?.start; if (!Number.isFinite(f) || !(f > 0)) return br.hold ? '暫停中' : '';
  return f === planAt(c, br)[x.s] ? wt(f) + go : `約 ${wt(f)}`;   // 改天那輪：就是排定的時間
}
export const holdText = (br, now) => (br?.hold ? `賽程暫停${br.hold.why ? `・${esc(br.hold.why)}` : ''}${br.hold.until ? `・${whenText(br.hold.until, now)} 繼續` : ''}` : '');
export const held = (br, now) => !!br?.hold && (!br.hold.until || br.hold.until > now);
export const scoreText = (m, best) => {
  if (m.ff) return '不戰';
  const s = best > 1 && Array.isArray(m.sets) ? m.sets : m.sc;
  return Array.isArray(s) ? `${s[0]}:${s[1]}` : m.adj ? '判定' : '';
};

// ---------- 循環／分組積分表 ----------
export function tablesHtml(br, o) {
  const { c, TN, tc, mine } = o, sets = (c.best_of || 1) > 1, sg = (n) => (n > 0 ? `+${n}` : String(n));
  return `<div class="cx-tabs" data-pg="tables" style="--n:${1 + Math.max(...br.groups.map((g) => g.length))};--x:${br.groups.length > 2 ? 40 : 0}px">${br.groups.map((_, g) => `<table class="cx-tb"><thead><tr><th></th><th>${br.groups.length > 1 ? `第 ${g + 1} 組` : '隊伍'}</th><th>勝</th><th>敗</th>${sets ? '<th>得失局</th>' : ''}<th>得失分</th></tr></thead><tbody>`
    + standings(br, g).map((s, k) => `<tr class="${br.rounds.length && k < 2 ? 'up' : ''}${s.t === mine ? ' me' : ''}${s.out ? ' out' : ''}" data-team="${s.t}"><td>${k + 1}</td><td><i style="--tc:${tc(s.t)}"></i>${TN(c, s.t)}${s.out ? '<em>退賽</em>' : ''}</td><td>${s.w}</td><td>${s.l}</td>${sets ? `<td>${sg(s.sd)}</td>` : ''}<td>${sg(s.pd)}</td></tr>`).join('')
    + '</tbody></table>').join('')}</div>${br.rounds.length ? '<p class="cup-cap">每組前兩名晉級</p>' : ''}`;
}

// ---------- 場次時間表（主辦可以點一場） ----------
// 還不知道是誰：寫這個位子從哪來。side 0／1＝左右哪一隊，-1＝兩隊都還不知道
function fromText(br, x, side) {
  const R = br.rounds || [], prev = (r) => stageName(br, { r });
  if (x.r === THIRD) return `${prev(R.length - 2)}輸的兩隊`;
  if (x.r >= PRE || (x.r === 0 && !br.pre?.length)) return '抽籤後決定';
  if (x.r === 0) return '各組前兩名';
  const rd = R[x.r - 1], no = (i) => (rd[i].st === 'bye' ? 0 : rd.slice(0, i + 1).filter((m) => m.st !== 'bye').length), a = no(x.i * 2), b = no(x.i * 2 + 1);
  if (side < 0 && rd.length === 2) return `${prev(x.r - 1)}贏的兩隊`;
  if (side < 0) return a && b ? `${prev(x.r - 1)}第 ${a}、${b} 場贏的隊` : '抽籤後決定';
  return side ? (b ? `${prev(x.r - 1)}第 ${b} 場贏家` : '抽籤後決定') : a ? `${prev(x.r - 1)}第 ${a} 場贏家` : '抽籤後決定';
}
export function gamesHtml(br, o) {
  const { c, now, TN, tc, mine, host } = o, F = forecast(c, br, now), A = allMatches(br).filter((x) => x.m.st !== 'bye'), plan = planAt(c, br);
  // 還沒打的放前面（一打開就看到現在和下一場），打完的放後面、最近的在上
  const todo = A.filter((x) => x.m.st !== 'done'), past = A.filter((x) => x.m.st === 'done'), mix = todo.length > 0 && past.length > 0;
  // 12-25 使用者「看不懂這頁」：一輪一排，左邊寫哪一輪、右邊是那一輪的每一場（一排最多 4 場）；問號改寫這隊從哪來
  const rows = []; let cur = null;
  for (const x of mix ? [...todo, ...past.reverse()] : A) {
    const old = mix && x.m.st === 'done', st = old ? '已打完' : stageName(br, x);
    if (cur?.st !== st) rows.push(cur = { st, n: 0, li: [], small: !old && plan[x.s] > 0 && plan[x.s] !== plan[x.s - 1] ? `<small>${whenText(plan[x.s], now)} 起</small>` : '' });
    else if (cur.li.length === 4) rows.push(cur = { st, more: true, li: [], small: '' });
    const { m } = x, tm = (t) => `<b class="${m.st === 'done' ? (m.w === t ? 'w' : 'l') : ''}${t === mine ? ' me' : ''}"><i style="--tc:${tc(t)}"></i>${TN(c, t)}</b>`;
    const ka = m.a != null && m.a >= 0, kb = m.b != null && m.b >= 0, unk = (s) => `<b class="unk">${fromText(br, x, s)}</b>`;
    const who = ka || kb ? `${ka ? tm(m.a) : unk(0)}<em>對</em>${kb ? tm(m.b) : unk(1)}` : unk(-1);
    const right = m.st === 'done' ? `<span class="sc">${scoreText(m, bestOf(c, br, x.r))}</span>` : `<span class="${m.st === 'play' ? 'live' : 'tm'}">${timeText(c, br, x, F, now)}</span>`;
    const full = matchLabel(br, x.r, x.i), no = old ? full : x.r >= PRE && br.groups?.length > 1 ? `第 ${(m.g | 0) + 1} 組` : (full.match(/第 \d+ 場$/) || [''])[0];
    const can = host && ka && kb;
    cur.li.push(`<${can ? 'button type="button"' : 'div'} class="cg"${can ? ` data-game="${x.r}:${x.i}"` : ''}><span class="cg-t"><small>${no}</small>${right}</span><span class="vs2">${who}</span></${can ? 'button' : 'div'}>`);
  }
  const out = rows.map((r) => `<li class="cg-r${r.more ? ' more' : ''}"><h5>${r.st}${r.small}</h5><div>${r.li.join('')}</div></li>`).join('');
  return `<ol class="cg-list" data-pg="games">${out}</ol>`;
}

// ---------- 主辦：一場的處理 ----------
const btn = (o, op, label, sure, attr = '', k = 2) => `<button type="button" class="b${k}" data-op="${op}"${attr}>${o.armed === op + attr ? `再按一次：${sure || label}` : label}</button>`;
export function gameTool(br, x, o) {
  const { c, TN, now } = o, { m, r, i } = x, at = ` data-at="${r}:${i}"`, name = (t) => TN(c, t);
  const wait = m.st === 'wait', done = m.st === 'done', ask = m.st === 'play' ? m.ask | 0 : 0;   // ask：1＝a 隊沒人進場、2＝b 隊、3＝兩隊（server/shared/cup.mjs）
  return `<div class="cup-ros cx-run"><div class="rh"><button type="button" data-side="games" aria-label="回到時間表">‹</button><b>${matchLabel(br, r, i)}</b><span>${done ? scoreText(m, bestOf(c, br, r)) : m.st === 'play' ? (ask ? '等主辦決定' : '比賽中') : ''}</span></div>`
    + `<p class="cx-pair">${name(m.a)}<em>對</em>${name(m.b)}</p>${ask ? `<p class="ros-note cx-gone">${ask === 3 ? '兩隊都還沒有人進場' : `${name(ask === 1 ? m.a : m.b)}還沒有人進場`}</p>` : ''}<div class="cx-btns" data-pg="game">`
    + (wait && c.status === 'playing' ? btn(o, 'now', '現在開打', '不等休息時間，現在開打', at, 1) : '')
    + (ask && ask !== 3 ? btn(o, 'start', '直接開打', '沒來的位子電腦補，開打', at, 1) : '')
    + (done || m.st === 'play' ? btn(o, 'redo', ask ? '再等一次' : '這場重打', ask ? '重開房間，再叫大家進場' : '這場重打', at) : '')
    + [m.a, m.b].filter((t) => !(done && m.w === t)).map((t) => btn(o, 'win', `判 ${name(t)} 獲勝`, `判 ${name(t)} 獲勝`, `${at} data-t="${t}"`)).join('')
    + `</div>${wait && now < Date.parse(c.starts_at) ? '<p class="ros-note">開賽後才能提早開打</p>' : ''}</div>`;
}

// ---------- 主辦現場面板 ----------
const planInputs = (rows, plan, locked = () => false, pre = 'plan_') => rows.map(([k, name], n) => `<label>${name}<input type="datetime-local" name="${pre}${k}" value="${plan?.[k] ? localDt(Date.parse(plan[k])) : ''}"${locked(n + 1) ? ' disabled' : ''}></label>`).join('');
// 抽籤後照真的賽程表列輪，抽籤前照最多隊數
export function rowsOf(c, br) {
  if (!c.bracket?.rounds) return planRows(c.format, c.max_teams);
  return planRows(br.fmt || 'ko', br.fmt === 'rr' || br.fmt === 'gko' ? br.groups.flat().length : br.size);
}
export function runHtml(br, o) {
  const { c, now } = o, drawn = !!c.bracket?.rounds, going = drawn && ['drawn', 'playing'].includes(c.status), rows = rowsOf(c, br), started = (s) => drawn && allMatches(br).some((x) => x.s === s && (x.m.st === 'play' || x.m.st === 'done'));
  const hold = !going ? '' : `<section><h4>賽程</h4>${br.hold ? `<p class="cx-hold">${holdText(br, now)}</p><div class="cx-btns">${btn(o, 'resume', '繼續比賽', '', '', 1)}</div>`
    : `<div class="cx-row"><select name="hold_min" aria-label="暫停多久">${opts([[0, '暫停到我按繼續'], [10, '暫停 10 分鐘'], [20, '暫停 20 分鐘'], [30, '暫停 30 分鐘'], [60, '暫停 1 小時'], [120, '暫停 2 小時']], 0)}</select><input name="hold_why" maxlength="20" placeholder="原因（選填）" aria-label="原因"></div><div class="cx-btns">${btn(o, 'hold', '暫停賽程')}</div>`}</section>`;
  return `<div class="cx-run" data-pg="run"><section><h4>公告</h4><textarea name="notice" maxlength="100" rows="2" aria-label="公告" placeholder="給選手和觀眾看的一句話">${esc(c.notice || '')}</textarea><div class="cx-btns">${btn(o, 'notice', '發布公告', '', '', 1)}</div></section>`
    + hold
    + `<section><h4>取消比賽</h4><div class="cx-row"><input name="stop_why" maxlength="30" placeholder="原因（選填）" aria-label="取消原因"></div><div class="cx-btns">${btn(o, 'stop', '取消整場', '整場取消、報名費全退')}</div></section>`
    + `<section class="cx-time"><h4>時間</h4><div class="cx-grid"><label>兩場中間休息<select name="rest_min">${opts(REST, c.rest_min ?? 1)}</select></label><label>同時最多<select name="courts">${opts(COURTS, c.courts ?? 0)}</select></label><label>開房後等人<select name="wait_min">${opts(WAITS, c.wait_min ?? 10)}</select></label>${planInputs(rows, c.plan, started)}<div class="cx-btns">${btn(o, 'plansave', '儲存時間', '', '', 1)}</div></div></section></div>`;
}
// 名單下面：抽籤前移人、請出去、整隊退出；抽籤後判退賽
export function rosterTool(br, t, names, o) {
  const { c, TN } = o, real = names.filter((x) => !x.fake), open = c.status === 'open';
  if (!open) return c.bracket?.rounds && !isDone(br) && alive(br, t) ? `<div class="cx-btns">${btn(o, 'tout', '這隊退賽', '這隊退賽，對手直接贏', ` data-t="${t}"`)}</div>` : '';
  if (!names.length) return '';
  const to = c.mode === 'team' ? '' : `<select name="put_to" aria-label="移到哪一隊">${Array.from({ length: c.max_teams }, (_, i) => i).filter((i) => i !== t).map((i) => `<option value="${i}">${TN(c, i)}</option>`).join('')}</select>`;
  return `<div class="cx-put">${real.length ? `<div class="cx-row"><select name="put_who" aria-label="哪一位">${real.map((x) => `<option>${esc(x.name)}</option>`).join('')}</select>${to}</div>` : ''}<div class="cx-btns">${real.length && to ? btn(o, 'put', '移過去') : ''}${real.length ? btn(o, 'putout', '請出去', '請出去、退報名費') : ''}${btn(o, 'drop', '整隊退出', '整隊退出、退報名費', ` data-t="${t}"`)}</div></div>`;
}

// ---------- 辦比賽表單的「賽程」頁 ----------
export function planPane(v) {
  return `<label class="w2">比賽方式<select name="format">${opts(Object.entries(FMT), v.format || 'ko')}</select></label>
    <label>季軍戰<select name="third">${opts([[0, '不打（並列）'], [1, '要打']], v.third ? 1 : 0)}</select></label>
    <label>決賽局數<select name="best_final">${opts([['', '跟其他場一樣'], ...Object.entries(BO)], v.best_final ?? '')}</select></label>
    <label>兩場中間休息<select name="rest_min">${opts(REST, v.rest_min ?? 5)}</select></label>
    <label>同時最多<select name="courts">${opts(COURTS, v.courts ?? 0)}</select></label>
    <label>開房後等人<select name="wait_min">${opts(WAITS, v.wait_min ?? 10)}</select></label>
    <label>對戰排法<select name="draw">${opts([['rand', '抽籤'], ['order', '照隊伍順序']], v.draw || 'rand')}</select></label>
    <fieldset class="w4 cx-days"><legend>改天打（不填＝接著打）</legend><div class="cx-daygrid"></div></fieldset>`;
}
export function readForm(v) {   // 表單的字 → 081 的欄位
  const plan = {}; for (const [k, x] of Object.entries(v)) if (k.startsWith('plan_') && x && new Date(x) > 0) plan[k.slice(5)] = new Date(x).toISOString();
  return { format: FMT[v.format] ? v.format : 'ko', third: v.third === '1', best_final: v.best_final ? +v.best_final : null, rest_min: +v.rest_min || 1, courts: +v.courts || 0, wait_min: +v.wait_min || 10, draw: v.draw === 'order' ? 'order' : 'rand', plan };
}
// 改天的時間：一輪要比一輪晚、都要在開賽之後
export function planError(rows, plan, start) {
  let last = start; for (const [k, name] of rows) if (plan[k]) { const x = Date.parse(plan[k]); if (!(x > last)) return `${name}的時間要在前面的比賽之後`; if (x > start + 30 * 864e5) return '最多排到開賽後 30 天'; last = x; } return '';
}
export function syncForm(f, first) {   // 改了賽制、隊數、時間：改天的格子和預估跟著變（不重畫整張表單，打到一半不會跳掉）
  const box = f.querySelector('.cx-daygrid'), est = f.querySelector('.cx-est'); if (!box) return;
  const v = Object.fromEntries(new FormData(f)), n = Math.round(+v.max_teams) || 0, ok = n >= 2 && n <= 16, rows = ok && !(v.format === 'rr' && n > 6) ? planRows(v.format, n) : [];
  const old = first || Object.fromEntries([...box.querySelectorAll('input')].map((i) => [i.name.slice(5), i.value ? new Date(i.value).toISOString() : '']));
  const key = rows.map((r) => r[0]).join(); if (box.dataset.key !== key || first) { box.dataset.key = key; box.innerHTML = planInputs(rows, Object.fromEntries(Object.entries(old).filter(([, x]) => x))) || '<p>只有一場比賽</p>'; }
  for (const k of ['third', 'best_final']) { const s = f.querySelector(`[name="${k}"]`); if (s) s.disabled = v.format === 'rr' || n < 3; }
  if (est) est.innerHTML = estText({ ...v, n });
}
export function estText(v) {
  const n = v.n; if (!(n >= 2 && n <= 16)) return '';
  if (v.format === 'rr' && n > 6) return '<b class="bad">循環賽最多 6 隊</b>';
  const p = readForm(v), start = new Date(v.starts_at).getTime(); if (!(start > 0)) return '';
  if (planError(planRows(p.format, n), p.plan, start)) return `<b class="bad">${planError(planRows(p.format, n), p.plan, start)}</b>`;
  const e = estimate({ ...p, starts_at: new Date(start).toISOString(), score_to: +v.score_to || 25, best_of: +v.best_of || 3 }, n); if (!e) return '';
  const h = Math.round((e.end - start) / 6e5) / 6, days = sameDay(start, e.end) ? '' : ' ', long = !Object.keys(p.plan).length && h > 4;
  const dur = h >= 1 ? `${Math.floor(h)} 小時${Math.round((h % 1) * 60) ? ` ${Math.round((h % 1) * 60)} 分` : ''}` : `${Math.max(10, Math.round(h * 60))} 分鐘`;
  const note = p.format === 'gko' ? (realFormat(n, 'gko') === 'rr' ? '不到 6 隊會改成循環賽' : `分 ${groupCount(n)} 組`) : '';
  return `<span>報滿 ${n} 隊共 ${e.games} 場</span>${Object.keys(p.plan).length || days ? '' : `<span>約 ${dur}</span>`}<span>預計 ${whenText(Math.ceil(e.end / 6e5) * 6e5, start)} 打完</span>${note ? `<span>${note}</span>` : ''}${long ? '<b class="bad">一天打不完可以分天</b>' : ''}`;
}

export const CSS = `
#cup-panel .cs-tabs { display:flex; gap:6px; margin:0 0 10px; } #cup-panel .cs-tabs button { flex:1; min-height:40px; padding:0 10px; border:0; background:rgba(16,23,35,.85); color:#C9D3E6; font:900 15px 'Noto Sans TC', system-ui, sans-serif; cursor:pointer; clip-path:polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%); }
#cup-panel .cs-tabs button[aria-selected="true"] { background:#FFB81C; color:#101723; } #cup-panel .cs-tabs button:focus-visible, #cup-panel .cg:focus-visible { outline:2px solid #FFF4DF; outline-offset:-2px; }
#cup-panel .cup-br > .cs-tabs { max-width:320px; }
#cup-panel .cx-tabs { display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:16px 20px; align-content:start; } #cup-panel .cx-tabs > p { grid-column:1 / -1; margin:0; }
#cup-panel .cx-tb { width:100%; border-collapse:collapse; background:rgba(16,23,35,.86); font-size:15px; font-variant-numeric:tabular-nums; } #cup-panel .cx-tb caption { padding:0 0 8px; text-align:left; color:#FFB81C; font-weight:900; font-size:17px; }
#cup-panel .cx-tb th { padding:8px 10px; color:#A9B6D1; font-size:13px; font-weight:800; text-align:right; white-space:nowrap; } #cup-panel .cx-tb td { padding:9px 10px; border-top:1px solid rgba(255,244,223,.1); text-align:right; font-weight:800; }
#cup-panel .cx-tb th:nth-child(2), #cup-panel .cx-tb td:nth-child(2) { width:99%; text-align:left; } #cup-panel .cx-tb td:first-child { color:#A9B6D1; } #cup-panel .cx-tb td i, #cup-panel .cg b i { display:inline-block; width:10px; height:10px; margin-right:7px; background:var(--tc); } #cup-panel .cx-tb td em { margin-left:8px; color:#A9B6D1; font-size:12px; font-style:normal; }
#cup-panel .cx-tb tbody tr { cursor:pointer; } #cup-panel .cx-tb tbody tr:hover { background:rgba(255,184,28,.1); } #cup-panel .cx-tb tr.up td:first-child { color:#FFB81C; box-shadow:inset 4px 0 0 #FFB81C; } #cup-panel .cx-tb tr.me { background:rgba(216,88,58,.35); } #cup-panel .cx-tb tr.out { opacity:.5; }
#cup-panel .cg-list { margin:0; padding:0; list-style:none; } 
#cup-panel .cg { display:flex; align-items:center; justify-content:space-between; gap:10px; width:100%; min-height:40px; margin:0 0 4px; padding:6px 12px; border:0; background:rgba(16,23,35,.85); color:#FFF4DF; font:800 14px system-ui, sans-serif; text-align:left; } #cup-panel button.cg { cursor:pointer; } #cup-panel button.cg:hover { box-shadow:inset 0 0 0 2px #FFB81C; }
#cup-panel .cg .vs2 { display:flex; flex-wrap:wrap; align-items:center; gap:2px 8px; min-width:0; } #cup-panel .cg em { color:#A9B6D1; font-style:normal; font-size:12px; } #cup-panel .cg b { font-weight:800; } #cup-panel .cg b.w { color:#FFB81C; } #cup-panel .cg b.l { opacity:.5; } #cup-panel .cg b.unk { color:#6F7E9C; } #cup-panel .cg b.me { text-decoration:underline; text-underline-offset:4px; }
#cup-panel .cg .sc { flex:none; color:#FFB81C; font:400 17px Anton, 'Noto Sans TC', sans-serif; } #cup-panel .cg .tm { flex:none; color:#C9D3E6; font-size:13px; font-variant-numeric:tabular-nums; } #cup-panel .cg .live { flex:none; color:#FF6B5C; font-weight:900; }
#cup-panel .cx-run section { margin:0 0 16px; } #cup-panel .cx-run h4 { margin:0 0 8px; color:#FFB81C; font-size:15px; } #cup-panel .cx-run label { display:flex; flex-direction:column; gap:4px; color:#A9B6D1; font-size:13px; }
#cup-panel .cx-run select, #cup-panel .cx-run input, #cup-panel .cx-run textarea, #cup-panel .cx-put select, #cup-panel .cup-code input { box-sizing:border-box; width:100%; min-width:0; min-height:38px; padding:0 10px; border:0; border-radius:0; background:rgba(16,23,35,.86); box-shadow:inset 0 -3px 0 rgba(255,184,28,.7); color:#FFF4DF; font:700 14px system-ui, sans-serif; color-scheme:dark; } #cup-panel .cx-run textarea { padding:8px 10px; resize:none; } #cup-panel .cx-run :disabled { opacity:.5; }
#cup-panel .cx-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px; } #cup-panel .cx-row { display:flex; gap:8px; margin:0 0 8px; } #cup-panel .cx-btns { display:flex; flex-wrap:wrap; gap:8px; margin-top:8px; }
#cup-panel .cx-btns button { flex:1 1 auto; min-height:40px; padding:6px 14px; border:2px solid #101723; border-radius:7px; font:900 14px system-ui, sans-serif; cursor:pointer; } #cup-panel .cx-put { margin-top:10px; } #cup-panel .cx-hold { margin:0; color:#FFB81C; font-weight:800; }
#cup-panel .cx-pair { display:flex; justify-content:center; gap:12px; margin:8px 0; font-size:18px; font-weight:900; } #cup-panel .cx-pair em { color:#A9B6D1; font-style:normal; font-size:14px; align-self:center; }
#cup-panel .cup-notice { margin:0 0 10px; padding:10px 16px; background:rgba(255,184,28,.16); box-shadow:inset 4px 0 0 #FFB81C; color:#FFF4DF; font-weight:800; font-size:15px; overflow-wrap:anywhere; }
#cup-panel .cb3 { display:flex; justify-content:center; margin:6px auto 0; max-width:420px; } #cup-panel .cb3 .cg { justify-content:center; gap:16px; } #cup-panel .cb3 strong { color:#FFB81C; }
#cup-panel .cup-code { display:flex; flex-direction:column; gap:4px; margin:0 0 8px; color:#A9B6D1; font-size:13px; } #cup-panel .cup-code input { text-transform:uppercase; }
#cup-panel .cup-msg.ok { color:#7FE0C9; }
#cup-panel .cup-form { display:flex; flex-direction:column; gap:12px; } #cup-panel .cf-p { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:12px 14px; align-content:start; } #cup-panel .cf-p[hidden] { display:none; } #cup-panel .cup-form .cs-tabs { margin:0; } #cup-panel .cup-form .cs-tabs button { min-height:42px; border:0; border-radius:0; font-size:16px; }
#cup-panel .cup-form input, #cup-panel .cup-form select { color-scheme:dark; box-sizing:border-box; width:100%; min-width:0; }
#cup-panel .cx-days { margin:0; padding:0; border:0; min-width:0; } #cup-panel .cx-days legend { padding:0 0 8px; color:#A9B6D1; font-size:14px; } #cup-panel .cx-daygrid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:12px 14px; } #cup-panel .cx-daygrid p { margin:0; color:#A9B6D1; }
#cup-panel .cx-daygrid input { padding:0 8px !important; font-size:14px !important; }
#cup-panel .cx-est { display:flex; flex-wrap:wrap; gap:4px 18px; min-height:22px; margin:0; color:#FFF4DF; font-weight:800; font-size:15px; } #cup-panel .cx-est .bad { color:#FF8A70; }
html.m-touch #cup-panel .cs-tabs { gap:4px; margin-bottom:5px; } html.m-touch #cup-panel .cs-tabs button, html.m-touch #cup-panel .cup-form .cs-tabs button { min-height:30px !important; padding:0 6px !important; font-size:12px !important; }
html.m-touch #cup-panel .cx-tabs { grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:8px; } html.m-touch #cup-panel .cx-tb { font-size:12px; } html.m-touch #cup-panel .cx-tb th { padding:3px 5px; font-size:11px; } html.m-touch #cup-panel .cx-tb td { padding:4px 5px; } html.m-touch #cup-panel .cx-tb caption { padding-bottom:3px; font-size:13px; }
html.m-touch #cup-panel .cg { min-height:30px; padding:3px 8px; font-size:12px; } html.m-touch #cup-panel .cg .tm, html.m-touch #cup-panel .cg .sc { font-size:14px; } 
html.m-touch #cup-panel .cx-run section { margin-bottom:8px; } html.m-touch #cup-panel .cx-run h4 { margin-bottom:4px; font-size:13px; } html.m-touch #cup-panel .cx-run label { font-size:11px; } html.m-touch #cup-panel .cx-run select, html.m-touch #cup-panel .cx-run input, html.m-touch #cup-panel .cx-put select, html.m-touch #cup-panel .cup-code input { min-height:30px; padding:0 6px; font-size:12px; } html.m-touch #cup-panel .cx-grid { gap:6px; } html.m-touch #cup-panel .cx-btns { gap:5px; margin-top:5px; } html.m-touch #cup-panel .cx-btns button { min-height:32px; padding:4px 8px !important; font-size:12px !important; } html.m-touch #cup-panel .cx-pair { margin:4px 0; font-size:14px; }
html.m-touch #cup-panel .cup-notice { margin-bottom:5px; padding:4px 10px; font-size:12px; }
html.m-touch #cup-panel .cup-form { gap:6px; } html.m-touch #cup-panel .cf-p { gap:5px 10px; } html.m-touch #cup-panel .cx-days legend { padding-bottom:2px; font-size:11px; } html.m-touch #cup-panel .cx-daygrid { gap:5px 10px; } html.m-touch #cup-panel .cx-daygrid input { font-size:11px !important; } html.m-touch #cup-panel .cx-est { font-size:12px; min-height:16px; }
`;
