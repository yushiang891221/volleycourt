// WEB-031 天梯排行榜：大廳底下「天梯排行榜」按鈕打開。2 對 2、6 對 6 兩個榜，各分全服／好友／球隊。
// 12-16 使用者「排行榜照草案做」：三個分頁——天梯（2v2／6v6 分數）、本週紀錄（最快扣球、最高打點、ACE，週一 00:00 歸零）、生涯（勝場、最長連勝、等級）
//   本週／生涯走 supabase/051 的 leaderboard_board；本週只算伺服器記的比賽（防作弊）
// 每列只顯示：名次、頭像、名稱、段位、分數（使用者 2026-11-18 定）；右鍵（手機長按）打開個人檔案。
import { tierOf } from './ranks.js';
import { artIcon } from './art-icons.js';
import { uiIcon } from './ui-icons.js';
import { getAccountService, authMode } from './auth.js';
import { myLookCode } from './appearance.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SCOPES = [['all', '全服'], ['friends', '好友'], ['team', '球隊']];
// 12-16 使用者「照草圖做」：左邊直排選榜（天梯／本週／生涯，選到的那個底下展開項目）、右上切全服／好友／球隊；圖示用線條（不用 emoji）
const SVG = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = { ladder: SVG('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3"/>'), week: SVG('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3"/>'), career: SVG('<circle cx="12" cy="15" r="5"/><path d="M8.5 11.5 6 3h4l2 5 2-5h4l-2.5 8.5"/>'), clock: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>') , chal: SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>')};
const TABS = [['ladder', '天梯'], ['week', '本週'], ['career', '生涯'], ['chal', '挑戰']];   // 12-19 挑戰：練習的一分鐘挑戰模式（supabase/062 challenge_board），本週／歷史
const KINDS = { ladder: [['2v2', '2 對 2'], ['6v6', '6 對 6']], week: [['km', '扣球'], ['hh', '打點'], ['ace', 'ACE']], career: [['wins', '勝場'], ['streak', '連勝'], ['level', '等級']], chal: [['atk', '攻擊'], ['block', '攔網'], ['set', '舉球'], ['recv', '接球']] };
// 本週／生涯的數字怎麼寫（v＝資料庫的值；打點存公分）
const FMT = { km: (v) => [v, 'km/h'], hh: (v) => [(v / 100).toFixed(2), 'm'], ace: (v) => [v, 'ACE'], wins: (v) => [v, '勝'], streak: (v) => [v, '連勝'], level: (v) => ['Lv' + v, ''], atk: (v) => [v, '支寶特瓶'], block: (v) => [v, '顆 Monster Block'], set: (v) => [v, '顆進籃框'], recv: (v) => [v, '顆接起'] };
const stat = (kind, v) => { const x = Number(v) || 0, [n, u] = (FMT[kind] || ((y) => [y, '']))(x); return { n: x > 0 ? n : '—', u }; };   // 還沒紀錄寫 —，不寫 0.00
let avatarQueue = Promise.resolve();

// 每列要顯示的：天梯＝段位＋分數；其他＝單位＋數字
function cells(r, kind) {
  if (!FMT[kind]) { const tier = tierOf(r.rating); return { sub: `<span class="rb-ti">${artIcon('tier', tier)} </span>${esc(tier)}`, score: r.rating ?? '—' }; }
  const s = stat(kind, r.v); return { sub: esc(s.u), score: esc(s.n) };
}
function row(r, me, kind) {
  const c = cells(r, kind), top = r.rank <= 3 ? ` top${r.rank}` : '';
  return `<li class="rb-row${me ? ' me' : ''}${top}" data-name="${esc(r.name)}" tabindex="0" title="右鍵看個人檔案">
    <b class="rb-rank">${r.rank ?? '—'}</b>
    ${av(r)}
    <span class="rb-who"><strong>${esc(r.name || '球友')}</strong><small>${c.sub}</small></span>
    <em class="rb-score">${c.score}</em></li>`;
}
// 12-09 使用者：排行榜做得更好看 → 前三名放頒獎台（2、1、3），第 4 名起照列
const av = r => `<span class="rb-av" data-i="${esc([...String(r.name || '球')][0])}"><img class="rb-avatar" alt="" data-look="${esc(r.look || '')}"></span>`;
function podium(r, kind) {
  const c = cells(r, kind);
  return `<li class="rb-pod p${r.rank}" data-name="${esc(r.name)}" tabindex="0" title="右鍵看個人檔案">
    <b class="rb-medal">${r.rank}</b>${av(r)}
    <strong>${esc(r.name || '球友')}</strong><small>${c.sub}</small><em class="rb-score">${c.score}</em></li>`;
}

function avatars(box) {
  const imgs = [...box.querySelectorAll('img.rb-avatar[data-look]')].filter(i => i.dataset.look).slice(0, 30);   // 只畫前 30 個（每個頭像要開一次 3D）
  avatarQueue = avatarQueue.then(async () => {
    const { preview } = await import('./character-panel.js');
    for (const img of imgs) { if (!img.isConnected) continue; try { preview(img, img.dataset.look, { w: 96, h: 96, head: true, jersey: 'orange' }); } catch (_) { /* 畫不出來就留預設頭像 */ } await new Promise(r => setTimeout(r, 0)); }
  }).catch(() => {});
}

function profileOn(list) {
  const open = el => { const name = el?.closest('[data-name]')?.dataset.name; if (name) import('./public-profile.js').then(m => m.openPublicProfile(name)); };
  list.addEventListener('contextmenu', e => { if (e.target.closest('[data-name]')) { e.preventDefault(); open(e.target); } });
  let timer = 0;   // 手機長按 0.5 秒
  list.addEventListener('touchstart', e => { const t = e.target; clearTimeout(timer); timer = setTimeout(() => open(t), 500); }, { passive: true });
  for (const ev of ['touchend', 'touchmove', 'touchcancel']) list.addEventListener(ev, () => clearTimeout(timer), { passive: true });
}

export async function openLeaderboard(mode = '2v2') {
  let d = document.getElementById('rank-board');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'rank-board'; d.className = 'po-rb'; d.setAttribute('aria-label', '排行榜');   // 12-19 海報風（跟設定、個人檔案、好友同一套）
    d.innerHTML = `<header><div class="rb-ttl"><small>LEADERBOARD</small><h2>排行榜</h2></div><nav class="rb-scopes">${SCOPES.map(([k, t]) => `<button type="button" data-scope="${k}">${t}</button>`).join('')}</nav>
      <form method="dialog"><button aria-label="關閉">✕</button></form></header>
      <nav class="rb-side"></nav>
      <div class="rb-body"><ol class="rb-podium"></ol><ol class="rb-list" aria-live="polite"></ol></div><div class="rb-me"></div>`;
    document.body.append(d);
    profileOn(d.querySelector('.rb-body')); profileOn(d.querySelector('.rb-me'));
    d.addEventListener('click', e => {
      const tb = e.target.closest('button[data-tab]'), m = e.target.closest('button[data-kind]'), s = e.target.closest('button[data-scope]'), per = e.target.closest('button[data-per]');   /* 只認按鈕 */
      if (per) { d.dataset.per = per.dataset.per; load(d); return; }
      if (tb) { d.dataset.tab = tb.dataset.tab; d.dataset.kind = (d.dataset['k' + tb.dataset.tab]) || KINDS[tb.dataset.tab][0][0]; load(d); }
      else if (m) { d.dataset.kind = m.dataset.kind; d.dataset['k' + d.dataset.tab] = m.dataset.kind; load(d); }
      else if (s) { d.dataset.scope = s.dataset.scope; load(d); }
    });
  }
  d.dataset.tab = 'ladder'; d.dataset.kind = ['2v2', '6v6'].includes(mode) ? mode : '2v2'; d.dataset.kladder = d.dataset.kind; d.dataset.scope = d.dataset.scope || 'all';
  if (!d.open) d.showModal();
  load(d);
}

// 本週紀錄：離週一 00:00（台灣時間）還有幾天
function resetLeft() {
  const tw = new Date(Date.now() + 8 * 3600e3), dow = (tw.getUTCDay() + 6) % 7;   // 0＝週一
  const next = Date.UTC(tw.getUTCFullYear(), tw.getUTCMonth(), tw.getUTCDate() + 7 - dow) - 8 * 3600e3, ms = next - Date.now();
  return ms > 86400e3 ? `${Math.ceil(ms / 86400e3)} 天` : `${Math.max(1, Math.ceil(ms / 3600e3))} 小時`;
}

async function load(d) {
  const tab = d.dataset.tab, kind = d.dataset.kind, scope = d.dataset.scope, per = d.dataset.per || 'week', list = d.querySelector('.rb-list'), pod = d.querySelector('.rb-podium'), me = d.querySelector('.rb-me');
  d.querySelector('.rb-side').innerHTML = TABS.map(([k, t]) => `<button type="button" class="rb-tab" data-tab="${k}" aria-pressed="${k === tab}">${ICON[k]}<span>${t}</span></button>`
    + (k === tab ? `<div class="rb-kinds">${KINDS[k].map(([kk, tt]) => `<button type="button" data-kind="${kk}" aria-pressed="${kk === kind}">${tt}</button>`).join('')}</div>` : '')).join('')
    + (tab === 'chal' ? `<div class="rb-per">${[['week', '本週'], ['all', '歷史']].map(([k, t]) => `<button type="button" data-per="${k}" aria-pressed="${k === per}">${t}</button>`).join('')}</div>` : '')
    + (tab === 'week' || (tab === 'chal' && per === 'week') ? `<p class="rb-reset">${ICON.clock}<span>${resetLeft()}後歸零</span></p>` : '');
  d.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === scope)));
  list.innerHTML = '<li class="rb-empty">載入中…</li>'; pod.innerHTML = ''; me.innerHTML = ''; d.querySelector('.rb-body').scrollTop = 0;
  const key = tab + kind + scope + (tab === 'chal' ? per : ''); d.dataset.loading = key;
  try {
    let data;
    if (globalThis.__vbLeaderboardData) data = await globalThis.__vbLeaderboardData(tab === 'ladder' ? kind : tab === 'chal' ? `chal:${kind}:${per}` : `${tab}:${kind}`, scope);   /* 開發預覽用的假資料（跟 __vbTeamApi 一樣） */
    else {
      if (authMode() !== 'account') throw new Error('要登入才能看排行榜');
      const service = await getAccountService();
      if (!service || !(await service.signedIn())) throw new Error('要登入才能看排行榜');
      data = tab === 'ladder' ? await service.rpc('ranked_leaderboard', { p_mode: kind, p_scope: scope })
        : tab === 'chal' ? await service.rpc('challenge_board', { p_kind: kind, p_period: per, p_scope: scope })
        : await service.rpc('leaderboard_board', { p_tab: tab, p_kind: kind, p_scope: scope });
    }
    if (d.dataset.loading !== key) return;
    const rows = data?.rows || [], mine = data?.me || {};
    const top = rows.filter(r => r.rank <= 3).slice(0, 3), rest = rows.filter(r => !top.includes(r));
    pod.innerHTML = top.map(r => podium(r, kind)).join('');
    const empty = scope === 'team' ? '加入球隊後，這裡會列出隊友的排名'
      : tab === 'ladder' ? '還沒有人上榜：打滿 10 場積分賽就會出現在這裡'
      : tab === 'chal' ? (per === 'week' ? '這週還沒有人挑戰：練習 → 挑戰模式' : '還沒有人挑戰：練習 → 挑戰模式')
      : (kind === 'km' || kind === 'hh') ? '準備中' : tab === 'week' ? '這週還沒有紀錄' : '還沒有人上榜';
    list.innerHTML = rest.map(r => row(r, false, kind)).join('') || (rows.length ? '' : `<li class="rb-empty">${empty}</li>`);
    d.querySelectorAll('.rb-body [data-name]').forEach(el => { if (rows.find(r => r.name === el.dataset.name)?.rank === mine.rank && mine.rank) el.classList.add('me'); });
    if (tab === 'ladder') {
      me.innerHTML = mine.rank ? `<ul>${row({ rank: mine.rank, name: '你', rating: mine.rating, look: myLookCode() }, true, kind)}</ul>`
        : `<ul>${row({ rank: '—', name: '你', rating: mine.rating ?? 500, look: myLookCode() }, true, kind).replace('</strong>', `</strong><i class="rb-need">${mine.need > 0 ? `再 ${mine.need} 場上榜` : '打一場回榜'}</i>`)}</ul>`;
    } else me.innerHTML = `<ul>${row({ rank: mine.rank ?? '—', name: '你', v: mine.v ?? 0, look: myLookCode() }, true, kind)}</ul>`;
    avatars(d.querySelector('.rb-body'));
    avatars(me);
  } catch (e) {
    if (d.dataset.loading !== key) return;
    const msg = String(e.message || '');
    pod.innerHTML = ''; list.innerHTML = `<li class="rb-empty">${esc(/PGRST202|ranked_leaderboard|leaderboard_board|challenge_board/.test(msg) ? '排行榜還沒開通' : msg || '讀取排行榜失敗')}</li>`;
  }
}
