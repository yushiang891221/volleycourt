// WEB-031 天梯排行榜：大廳底下「天梯排行榜」按鈕打開。2 對 2、6 對 6 兩個榜，各分全服／好友／球隊。
// 每列只顯示：名次、頭像、名稱、段位、分數（使用者 2026-11-18 定）；右鍵（手機長按）打開個人檔案。
import { tierOf, tierIcon } from './ranks.js';
import { getAccountService, authMode } from './auth.js';
import { myLookCode } from './appearance.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SCOPES = [['all', '全服'], ['friends', '好友'], ['team', '球隊']];
let avatarQueue = Promise.resolve();

function row(r, me) {
  const tier = tierOf(r.rating), top = r.rank <= 3 ? ` top${r.rank}` : '';
  return `<li class="rb-row${me ? ' me' : ''}${top}" data-name="${esc(r.name)}" tabindex="0" title="右鍵看個人檔案">
    <b class="rb-rank">${r.rank ?? '—'}</b>
    ${av(r)}
    <span class="rb-who"><strong>${esc(r.name || '球友')}</strong><small>${tierIcon(tier)} ${esc(tier)}</small></span>
    <em class="rb-score">${r.rating ?? '—'}</em></li>`;
}
// 12-09 使用者：排行榜做得更好看 → 前三名放頒獎台（2、1、3），第 4 名起照列
const av = r => `<span class="rb-av" data-i="${esc([...String(r.name || '球')][0])}"><img class="rb-avatar" alt="" data-look="${esc(r.look || '')}"></span>`;
function podium(r) {
  const tier = tierOf(r.rating);
  return `<li class="rb-pod p${r.rank}" data-name="${esc(r.name)}" tabindex="0" title="右鍵看個人檔案">
    <b class="rb-medal">${r.rank}</b>${av(r)}
    <strong>${esc(r.name || '球友')}</strong><small>${tierIcon(tier)} ${esc(tier)}</small><em class="rb-score">${r.rating}</em></li>`;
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
    d = document.createElement('dialog'); d.id = 'rank-board'; d.setAttribute('aria-label', '天梯排行榜');
    d.innerHTML = `<header><h2>天梯排行榜</h2><nav class="rb-modes"><button type="button" data-mode="2v2">2 對 2</button><button type="button" data-mode="6v6">6 對 6</button></nav>
      <form method="dialog"><button aria-label="關閉">✕</button></form></header>
      <nav class="rb-scopes">${SCOPES.map(([k, t]) => `<button type="button" data-scope="${k}">${t}</button>`).join('')}</nav>
      <div class="rb-body"><ol class="rb-podium"></ol><ol class="rb-list" aria-live="polite"></ol></div><div class="rb-me"></div>`;
    document.body.append(d);
    profileOn(d.querySelector('.rb-body')); profileOn(d.querySelector('.rb-me'));
    d.addEventListener('click', e => {
      const m = e.target.closest('button[data-mode]'), s = e.target.closest('button[data-scope]');   /* 面板本身也有 data-mode：只認按鈕，不然點哪裡都當成切模式（全服／好友／球隊切不過去） */
      if (m) { d.dataset.mode = m.dataset.mode; load(d); } else if (s) { d.dataset.scope = s.dataset.scope; load(d); }
    });
  }
  d.dataset.mode = ['2v2', '6v6'].includes(mode) ? mode : '2v2'; d.dataset.scope = d.dataset.scope || 'all';
  if (!d.open) d.showModal();
  load(d);
}

async function load(d) {
  const mode = d.dataset.mode, scope = d.dataset.scope, list = d.querySelector('.rb-list'), pod = d.querySelector('.rb-podium'), me = d.querySelector('.rb-me');
  d.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  d.querySelectorAll('[data-scope]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scope === scope)));
  list.innerHTML = '<li class="rb-empty">載入中…</li>'; pod.innerHTML = ''; me.innerHTML = ''; d.querySelector('.rb-body').scrollTop = 0;
  const key = mode + scope; d.dataset.loading = key;
  try {
    let data;
    if (globalThis.__vbLeaderboardData) data = await globalThis.__vbLeaderboardData(mode, scope);   /* 開發預覽用的假資料（跟 __vbTeamApi 一樣） */
    else {
      if (authMode() !== 'account') throw new Error('要登入才能看排行榜');
      const service = await getAccountService();
      if (!service || !(await service.signedIn())) throw new Error('要登入才能看排行榜');
      data = await service.rpc('ranked_leaderboard', { p_mode: mode, p_scope: scope });
    }
    if (d.dataset.loading !== key) return;
    const rows = data?.rows || [], mine = data?.me || {};
    const top = rows.filter(r => r.rank <= 3).slice(0, 3), rest = rows.filter(r => !top.includes(r));
    pod.innerHTML = top.map(podium).join('');
    list.innerHTML = rest.map(r => row(r, false)).join('') || (rows.length ? '' : `<li class="rb-empty">${scope === 'team' ? '加入球隊後，這裡會列出隊友的排名' : '還沒有人上榜：打滿 10 場積分賽就會出現在這裡'}</li>`);
    d.querySelectorAll('.rb-body [data-name]').forEach(el => { if (rows.find(r => r.name === el.dataset.name)?.rank === mine.rank && mine.rank) el.classList.add('me'); });
    me.innerHTML = mine.rank ? `<ul>${row({ rank: mine.rank, name: '你', rating: mine.rating, look: myLookCode() }, true)}</ul>`
      : `<ul>${row({ rank: '—', name: '你', rating: mine.rating ?? 1000, look: myLookCode() }, true).replace('</strong>', `</strong><i class="rb-need">${mine.need > 0 ? `再 ${mine.need} 場上榜` : '打一場回榜'}</i>`)}</ul>`;
    avatars(d.querySelector('.rb-body'));
    avatars(me);
  } catch (e) {
    if (d.dataset.loading !== key) return;
    pod.innerHTML = ''; list.innerHTML = `<li class="rb-empty">${esc(String(e.message || '').includes('PGRST202') || String(e.message || '').includes('ranked_leaderboard') ? '排行榜還沒開通' : e.message || '讀取排行榜失敗')}</li>`;
  }
}
