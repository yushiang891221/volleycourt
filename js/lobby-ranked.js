// WEB-027 畫面與 WEB-028B 組隊；配對保留後續工作單的回呼。
import './profanity.js';   // 12-11 髒話過濾：要比 lobby.js、settings.js 先載（掛在 window.VBProfanity）
import { lobbyCourt, LOBBY_VENUES } from './lobby-court.js';
import { spotLayout, assignStances, ZOOM, SPOTS, coverView, project, SIT_TYPES } from './lobby-spots.js';
import { preloadAvatars, hasAvatarAsset, decodeLook } from './avatar-toy.js';
import { preloadHeadsFor } from './avatar-real.js';
import { myLookCode, aiLook } from './appearance.js';
import * as P from './progress.js';
import { emoIcon, WHEEL_RING, WHEEL_MOUSE } from './emote-icons.js';   // 炫技輪盤的圖示、底圖
import { drawSpray } from './spray.js';
import { devIcon, devKind } from './device-icon.js';   // 12-18 組隊名牌旁的裝置圖示
import { installParty } from './lobby-party.js';
import { tierOf, TIERS } from './ranks.js';
import { mountLobbyGym } from './lobby-gym.js';
import './login-week.js';   // 12-06 右上角七天任務
import './lobby-news.js?v=1218';   // 12-07 大廳公告分則（像信箱）
const $ = id => document.getElementById(id);
const read = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const mobile = matchMedia('(pointer: coarse), (max-width: 819px)');
// 12-11 使用者要手機也改成電腦版那種大廳（隊友站到場上、名牌在頭上）→ 手機大廳（js/lobby-mobile.js 加 html.po-hud-m）也照電腦版畫全隊；slim()＝舊的只畫自己＋右邊隊友卡片
//   12-11 使用者：手機 2v2 要畫隊友；6v6 不要畫（只畫自己），隊友在右邊列一排有誰就好
const slim = () => mobile.matches && (!document.documentElement.classList.contains('po-hud-m') || mode === '6v6');
const demo = new URLSearchParams(location.search).get('lobbydemo');
// 2026-11-30 使用者：等待畫面改回不能走動的，角色站在球網前等配對（背景照片 assets/img/lobby-net.jpg）。可以走動的球館（js/lobby-gym.js）留著，網址 ?lobbygym=1 才開
const gymMode = window.top === window && !matchMedia('(pointer: coarse)').matches && new URLSearchParams(location.search).get('lobbygym') === '1';   /* 手機先不用：2026-11-24 手機同時跑大廳＋整座球館會卡死（球館卡在 20%、整頁不能點），等做輕量版再開 */   /* 被放在框框裡時不要再放球館（不會一層套一層） */
let mode = demo === '6' ? '6v6' : demo === '2' ? '2v2' : read('po.lobby.mode', '2v2');
if (!['2v2', '6v6'].includes(mode)) mode = '2v2';
let partyId = null;
const canLead = () => !partyId || !!members[0]?.isLeader;
let aiCount = 0, aiSeed = 0, aiOn = false, aiReady = -1, aiAsk = -1, aiReal = null, stances = []; const stanceOf = new Map();   // 電腦隊友、每個人的等待姿勢
// 2026-12-11 使用者「新增一個按鍵可以換位置」（選了換待機姿勢）：按一下換下一個，記在這台裝置；組隊時經台北伺服器轉給隊友（js/lobby-party.js、server/shared/party.mjs）
const STANCES = ['stand', 'ball', 'cross', 'hug', 'wide', 'arm'];
let myStance = read('po.lobby.stance', ''); if (!STANCES.includes(myStance)) myStance = '';
if (myStance) stanceOf.set('self', myStance);
function nextStance() {
  const alone = slim() || (shown?.length || 1) < 2;   /* 搭肩要旁邊有人 */
  let i = STANCES.indexOf(myStance || stances[0]?.type);
  do i = (i + 1) % STANCES.length; while (alone && STANCES[i] === 'arm');
  myStance = STANCES[i]; stanceOf.set('self', myStance); save('po.lobby.stance', myStance); renderParty(); api.onSelfStance?.(myStance);
}
let members = [], rating = { placed: 0 }, match = { state: 'idle' }, preview, avatarModelsEnabled = false;
const nick = () => window.VBSettings?.values.nickname || '球友';
const notice = text => { $('match-note').textContent = text; };
// setParty 的第一筆是自己，其餘依序放入隊友位置；空陣列回復單人。
const api = window.PlayOneLobby = {
  getStance: () => myStance,
  getTitle: () => { const prog = P.cachedProgress() || {}; return P.ACHIEVEMENTS[prog.title]?.title || ''; },
  onStartMatch: () => notice('配對功能即將開放'),
  onCancelMatch: () => notice('配對功能即將開放'),
  onStartAI: () => notice('配對功能即將開放'),
  openInvite: () => $('party-invite').showModal(),
  setParty(value) { members = Array.isArray(value) ? value.filter(Boolean).map(m => ({ ...m })) : []; renderParty(); },
  setPartyInfo(value) { partyId = value.id; if (value.id) setMode(value.mode); },
  getMode: () => mode,
  canLead,
  onMode: value => setMode(value),
  setMates(m) { if (!m || !Array.isArray(m.mates) || m.mode !== mode || !aiOn) return; aiReal = { seed: aiSeed, list: m.mates.slice(0, 5) }; if (aiCount) renderParty(); },
  setMyRating(value) { rating = { ...rating, ...value }; renderParty(); },
  setLikes(n) { myLikes = Number.isFinite(n) ? n : null; renderParty(); },   // 12-16 積分賽點讚：名條上顯示 👍
  setRatings(map) { ratings = map && typeof map === 'object' ? map : null; if (ratings?.[mode]) api.setMyRating(ratings[mode]); },   // WEB-030：伺服器給的兩個模式分數，切模式時換顯示
  setMatchState(value) {
    match = { ...value, state: value?.state === 'searching' ? 'searching' : 'idle' };
    const sec = Math.max(0, Math.floor(Number(match.seconds) || 0));
    $('start-match').textContent = match.state === 'searching' ? `配對中 ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} · 取消` : '開始配對';
    $('start-match').classList.toggle('mm-on', match.state === 'searching');   // 12-11 手機「配對中 0:05 · 取消」字比按鈕寬 → css/lobby-mobile.css 配對中縮小
    notice(match.note || match.reason || ''); $('match-ai').hidden = match.state !== 'searching' || !match.canAI;
    updateControls(); aiJoin(sec);
  }
};
function selectPage(page) {
  if (!['home', 'custom'].includes(page)) page = 'home';
  for (const name of ['home', 'custom']) $(name + '-page').hidden = name !== page;
  document.querySelectorAll('[data-page]').forEach(b => b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'));
  document.body.dataset.lobbyPage = page; save('po.lobby.page', page); preview?.redraw();
}
document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => selectPage(b.dataset.page));
$('tab-team').onclick = () => $('team-open').click();
$('rank-open').onclick = () => import('./leaderboard.js?v=1216l').then(m => m.openLeaderboard(mode)).catch(() => notice('排行榜載入失敗，請重新整理'));   // WEB-031   // 球隊放上方分頁；底下的球隊鈕藏起來，沿用它的開啟程式
$('start-match').onclick = () => match.state === 'searching' ? api.onCancelMatch(mode) : canLead() && api.onStartMatch(mode);
$('match-ai').onclick = () => canLead() && api.onStartAI(mode);
let ratings = null, myLikes = null;   // 12-16 自己的讚數（伺服器進大廳時送 likes）
function setMode(value) {
  mode = value; save('po.lobby.mode', mode);
  if (ratings?.[mode]) rating = { ...rating, ...ratings[mode] };
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  renderParty();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { if (canLead() && match.state !== 'searching') api.onMode(b.dataset.mode); });
function rankText(m) { return Number(m.placed) >= 10 || (m.placed === true) ? `${m.rating ?? 500} 分 · ${m.tier || '未定段位'}` : `開啟天梯模式 ${Math.max(0, Math.min(9, Number(m.placed) || 0))}/10`; }
// 12-22 使用者「這個看板現在很醜」：名牌不用 emoji（♛ 🤖 🛡 👍）→ 線條圖示；離開／請出隊伍改成名牌下面的小按鈕
const PL_ICON = {
  crown: '<path d="M3 17h18l1-10-5.5 4L12 4 7.5 11 2 7z" fill="currentColor"/>',
  shield: '<path d="M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
  like: '<path d="M7 21V10l5-7c1.4 0 2.3 1.1 2 2.5L13.3 9H19a2 2 0 0 1 2 2.3l-1.3 7.6A2.5 2.5 0 0 1 17.2 21zM3 10h2.5v11H3z" fill="currentColor"/>',
};
function plIcon(k, cls) { const i = document.createElement('i'); i.className = 'pl-ic ' + (cls || ''); i.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${PL_ICON[k]}</svg>`; return i; }
function plStat(k, n) { const s = document.createElement('span'); s.className = 'pl-stat'; s.append(plIcon(k), String(n)); return s; }
function updateControls() {
  const leader = canLead();
  document.querySelectorAll('[data-mode]').forEach(b => { b.disabled = !leader || match.state === 'searching'; });
  const fun = document.querySelector('.match-card .hud-fun'); if (fun) fun.disabled = match.state === 'searching';   // 12-16 配對中不能點娛樂（會跳去開房），變暗
  $('start-match').disabled = !leader && match.state !== 'searching';
  if (!leader && match.state !== 'searching') $('start-match').textContent = '等隊長開始';
  else if (match.state !== 'searching') $('start-match').textContent = '開始配對';
  $('match-ai').disabled = !leader;
  $('party-link').disabled = !leader;
}
function renderParty() {
  updateControls();
  const count = mode === '6v6' ? 6 : 2;
  const me = { id: 'self', name: nick(), look: myLookCode(), isLeader: !members.length, ...rating, ...members[0] };
  const party = [me, ...members.slice(1, count)];   // 電腦隊友名字前面加 🤖（2026-12-09 使用者：要顯示是電腦）
  for (let k = 0; k < aiCount && party.length < count; k++) party.push(aiMate(k));
  if (location.hostname === 'localhost' && globalThis.__vbStance) stanceOf.set('self', globalThis.__vbStance);   // 本機測試用：指定自己的等待姿勢
  // 自己選的姿勢（隊友的由伺服器轉來）優先；選了別的姿勢的人，旁邊的人抽到搭肩也不拉著他（另一個改拿球）
  const picks = party.map((m, i) => (i ? (STANCES.includes(m.stance) ? m.stance : '') : myStance));
  picks.forEach((s, i) => { if (s && i) stanceOf.set(party[i].id, s); });
  stances = assignStances(party.map((m, i) => (i ? m.id : 'self')), stanceOf, mode);
  stances = stances.map((s, i) => { const j = s.mate; if (j == null || !((picks[i] && picks[i] !== 'arm') || (picks[j] && picks[j] !== 'arm'))) return s; return { type: picks[i] && picks[i] !== 'arm' ? picks[i] : 'ball' }; });
  if (slim()) renderMine(null);
  const slots = $('party-slots'); slots.replaceChildren(); slots.dataset.mode = mode; slots.classList.toggle('mobile-party', slim());
  for (let i = 0; i < count; i++) {
    const m = party[i], el = document.createElement('div'); el.className = `party-slot slot-${i}${i === 0 ? ' is-self' : ''}`;
    if (m) {
      const label = document.createElement('div'); label.className = 'party-label';
      const name = document.createElement('b'); name.textContent = `${m.ai ? '電腦 · ' : ''}${m.name || '球友'}`; if (m.isLeader) { name.prepend(plIcon('crown', 'pl-crown')); name.title = '隊長'; }
      const rank = document.createElement('small'); rank.textContent = m.rating === null ? '開啟天梯模式' : i === 0 ? rankText(m) : m.rating != null ? `${m.rating} 分 · ${m.tier || '開啟天梯模式'}` : '開啟天梯模式 0/10';
      if (i === 0 && m.rating !== null && (Number(m.placed) >= 10 || m.placed === true) && m.shields > 0) rank.append(plStat('shield', '×' + m.shields));   // 保段盾牌
      { const lk = i === 0 ? (myLikes ?? m.likes) : m.likes; if (!m.ai && lk > 0) rank.append(plStat('like', lk)); }   // 12-16 讚數（人氣），0 個不顯示
      if (!m.ai) { const ic = devIcon(i === 0 ? devKind() : m.dv); if (ic) name.append(ic); }   /* 12-18 使用者：名牌旁邊顯示用什麼裝置（電腦隊友不顯示；隊友的要台北新伺服器才有） */
      const kick = partyId && !m.ai && (i === 0 || canLead()) ? document.createElement('button') : null;
      if (kick) { kick.className = 'party-action'; kick.textContent = i === 0 ? '離開隊伍' : '請出隊伍'; kick.onclick = () => i === 0 ? api.leaveParty() : api.kickMember(m.id); }
      // 12-22 使用者「分數 盾牌 讚 離開隊伍按鍵 都可以拆開不要在名牌上吧」：電腦版名牌只留名字；
      //   自己的分數／盾牌／讚／離開隊伍搬到積分賽卡片（renderMine），隊友的滑鼠移到名牌上才跳小卡片（手機照舊）
      if (slim()) { label.append(name, rank); if (kick) label.append(kick); }
      else {
        // 12-22 使用者「名字下面還是要加牌位」：名字下面一行只寫段位（分數、盾牌、讚還是分開放）；斷線中就寫斷線中
        const tier = document.createElement('small'); tier.className = 'pl-tier'; tier.textContent = m.online === false ? '斷線中' : (i === 0 ? (Number(m.placed) >= 10 || m.placed === true) && m.tier : m.tier) || '開啟天梯模式';
        label.append(name, tier);
        if (i === 0) {
          renderMine({ ...m, likes: myLikes ?? m.likes }, kick);
          // 12-22 使用者「護盾可以放在人的頭上 名牌上面」
          if (m.rating !== null && (Number(m.placed) >= 10 || m.placed === true) && m.shields > 0) { const sh = document.createElement('div'); sh.className = 'pl-shields'; sh.title = '保段盾牌：會掉段時擋一次'; for (let k = 0; k < m.shields; k++) sh.append(plIcon('shield')); el.append(sh); }
        }
        else { const pop = document.createElement('div'); pop.className = 'pl-pop'; const card = document.createElement('div'); card.append(rank); if (kick) card.append(kick); pop.append(card); el.append(pop); label.classList.add('has-pop'); label.onclick = () => el.classList.toggle('pop-open'); }   /* 手機沒有滑鼠：點名牌打開小卡片 */
      }
      if (slim() && m.online === false) { const status = document.createElement('small'); status.textContent = '斷線中'; label.append(status); }
      el.append(label); squeezeLater(name);
      if (slim() && i > 0) { el.classList.add('avatar-card'); const icon = document.createElement('span'); icon.className = 'party-avatar'; icon.textContent = (m.name || '球')[0]; el.prepend(icon); }
    } else {
      el.classList.add('empty-slot'); const button = document.createElement('button'); button.textContent = '＋'; button.setAttribute('aria-label', `邀請隊友到位置 ${i + 1}`); button.disabled = !canLead(); button.onclick = () => api.openInvite(); el.append(button);
    }
    slots.append(el);
  }
  syncMobileInvite(slots);
  zoomFor(party.length);
  placeParty();
  preview?.setParty(slim() ? party.slice(0, 1) : party);
  shown = party;
  if (avatarModelsEnabled) {
    const visible = slim() ? party.slice(0, 1) : party, sexes = new Set();
    for (const m of visible) { try { sexes.add(decodeLook(m.look).sex); } catch {} }
    const missing = [...sexes].filter(sex => !hasAvatarAsset(sex));
    if (missing.length) preloadAvatars(missing).then(() => { if (missing.some(hasAvatarAsset)) renderParty(); }, () => {});
  }
}
// 12-22 積分賽卡片標題旁：自己這個模式的分數／段位、盾牌、讚，下面一顆小的「離開隊伍」（電腦版；手機還在名牌上）
function renderMine(m, kick) {
  // 12-22 使用者「全部都可以分開 … 數字可以用進度條 離下一個段位幾分現在幾分」：段位＋進度條、讚各自一塊；離開隊伍放卡片右上角
  const card = document.querySelector('.match-card'), h2 = card?.querySelector('h2'); if (!h2) return;
  let box = $('mc-mine'); if (!box) { box = document.createElement('div'); box.id = 'mc-mine'; h2.after(box); }
  let leave = $('mc-leave'); if (!leave) { leave = document.createElement('div'); leave.id = 'mc-leave'; (document.documentElement.classList.contains('m-touch') ? h2 : card).append(leave); }   /* 手機卡片最上面是「邀請隊友」→ 離開隊伍放標題那行右邊 */
  leave.replaceChildren(...(kick ? [kick] : []));
  box.hidden = !m; if (!m) return box.replaceChildren();
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const placed = m.rating !== null && (Number(m.placed) >= 10 || m.placed === true), r = Number(m.rating) || 0;
  let tier, pct, now, goal, hint;
  if (!placed) {
    const g = m.rating === null ? 0 : Math.max(0, Math.min(9, Number(m.placed) || 0));
    tier = '天梯'; pct = g / 10; now = `${g} / 10 場`; goal = ''; hint = `再打 ${10 - g} 場就有段位`;
  } else {
    const k = TIERS.reduce((j, t, x) => (r >= t.min ? x : j), 0), cur = TIERS[k], next = TIERS[k + 1];
    tier = cur.name; now = `${r} 分`;
    if (next) { pct = (r - cur.min) / (next.min - cur.min); goal = `${next.min}`; hint = `再 ${next.min - r} 分升「${next.name}」`; }
    else { pct = 1; goal = ''; hint = '已經是最高段位'; }
  }
  const rank = mk('div', 'mm-rank'), bar = mk('div', 'mm-bar'), fill = mk('i');
  fill.style.width = `${Math.round(Math.max(0.03, Math.min(1, pct)) * 100)}%`;
  bar.append(fill, mk('span', 'mm-now', now), mk('span', 'mm-goal', goal));
  const body = mk('div', 'mm-body'); body.append(bar, mk('small', 'mm-hint', hint));
  rank.append(mk('b', 'mm-tier', tier), body);
  const parts = [rank];
  if (!m.ai && m.likes > 0) { const like = mk('div', 'mm-like'); like.title = '收到的讚'; like.append(plIcon('like'), String(m.likes)); parts.push(like); }
  box.replaceChildren(...parts);
}
// 12-05 使用者：手機右上角的「＋」空位看不懂 → 手機藏起空位（css/lobby-mobile.css），改在配對面板上方放「邀請隊友」；隊伍滿了就不顯示
function syncMobileInvite(slots) {
  if (!document.documentElement.classList.contains('m-touch')) return;
  const card = document.querySelector('.match-card'); if (!card) return;
  let b = $('m-invite');
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'm-invite'; b.onclick = () => api.openInvite(); card.prepend(b); }
  const empty = slots.querySelectorAll('.empty-slot').length;
  b.hidden = !empty; b.disabled = !canLead(); b.textContent = '＋ 邀請隊友';
  b.title = canLead() ? '' : '只有隊長可以邀請';
}
// 2026-12-10 使用者：大廳改成自己很大的特寫，有隊友就把鏡頭拉遠（團體照）：1 人特寫、2 人並排、3 人以上原本的 V 字隊形
//   放大的是照片＋3D 一起（js/lobby-spots.js 的 ZOOM），換人數時 0.65 秒慢慢拉近拉遠；手機先不改
let zoomKey = '', zoomRaf = 0, zoomGoalZ = 1;
function zoomGoal(n, W) {
  if (slim() || gymMode) return { z: 1 };
  const touch = document.documentElement.classList.contains('m-touch'), cw = document.querySelector('.match-card')?.offsetWidth || 0, right = touch ? 0 : cw, left = touch ? cw + 10 : 0;   /* 手機開始區在左下 */
  const mid = W ? (W + left - right) / 2 / W : 0.5, H = $('party-stage').clientHeight;
  // 實際站位（搭肩時隊友會走到旁邊）用沒放大時算：對準的是兩個人真正的中間
  const keep = { ...ZOOM }; ZOOM.z = 1; const sp = W && H ? spotLayout(mode, W, H, { right, left, stances, noBack: n <= 2 }) : []; Object.assign(ZOOM, keep);
  const S = sp.length ? sp.map(p => [p.x, p.z]) : SPOTS[mode] || SPOTS['2v2'];
  // 2026-12-10 修正：矮又寬的視窗（筆電、瀏覽器放大）照片是照寬度鋪滿，人本來就比較大，再放大 2.7 倍頭會被切到上面去
  //   → 放大倍數最多到「頭頂還在上方資料列＋名牌下面」
  // 2026-12-11 使用者截圖：自己抽到坐地上時鏡頭還對準站著的胸口 → 頭掉到畫面最下面 → 坐著的人對準坐著的高度
  const sit = (i) => SIT_TYPES.includes(stances[i]?.type), low = n <= 1 ? sit(0) : sit(0) && sit(1), top0 = low ? 1.2 : 1.92;   /* 頭髮頂：坐著約 1.2 m、站著 1.92 m */
  const cap = (fx, fy, fz, sy, z) => {
    if (!W || !H) return z;
    const keep = { ...ZOOM }; ZOOM.z = 1; const d = project(fx, fy, fz, W, H).y - project(fx, top0, fz, W, H).y; Object.assign(ZOOM, keep);
    const bar = barBottom($('party-stage'));
    const top = bar + (document.querySelector('#party-slots .party-label')?.offsetHeight || 34) + (touch ? 12 : 4);   /* 12-23 手機名牌跟上方列、頭頂都留一點空 */
    return d > 0 ? Math.max(1, Math.min(z, (sy * H - top) / d)) : z;
  };
  if (n <= 1) { const fy = low ? 0.62 : 1.3; return { z: cap(S[0][0], fy, S[0][1], 0.5, 2.7), fx: S[0][0], fy, fz: S[0][1], sx: mid, sy: 0.5 }; }   /* 膝蓋以上的特寫（坐著＝整個人） */
  if (n === 2) { const one = !low && (sit(0) || sit(1)), fx = (S[0][0] + S[1][0]) / 2, fz = (S[0][1] + S[1][1]) / 2, fy = low ? 0.62 : one ? 0.85 : 1.05; return { z: cap(fx, fy, fz, 0.53, one ? 1.45 : 1.75), fx, fy, fz, sx: mid, sy: 0.53 }; }   /* 12-11 一站一坐：對準兩人中間的高度、少放大一點，坐著的人才不會掉到畫面最下面 */
  return { z: 1 };
}
function zoomFor(n, now = false) {
  const W = $('party-stage').clientWidth, key = `${n}|${mode}|${slim()}|${stances.slice(0, 2).map(t => t?.type).join()}`; if (key === zoomKey && !now) return;
  const goal = zoomGoal(n, W), from = { ...ZOOM }; zoomKey = key; zoomGoalZ = goal.z; cancelAnimationFrame(zoomRaf);
  if (goal.z === 1) Object.assign(goal, { fx: ZOOM.fx, fy: ZOOM.fy, fz: ZOOM.fz, sx: ZOOM.sx, sy: ZOOM.sy });
  if (now || matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(ZOOM, goal); return; }
  const t0 = performance.now(), step = () => {
    const k = Math.min(1, (performance.now() - t0) / 650), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    for (const q of Object.keys(goal)) ZOOM[q] = from[q] + (goal[q] - from[q]) * e;
    placeParty(); preview?.redraw(); if (k < 1) zoomRaf = requestAnimationFrame(step);
  };
  zoomRaf = requestAnimationFrame(step);
}
// 把名牌放到每個人頭上、「＋」放到空位上，3D 的人站在同一組位置（js/lobby-spots.js）
function placeParty() {
  if (gymMode) return;
  const stage = $('party-stage'), slots = $('party-slots'), W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return;
  { const v = coverView(W, H), home = $('home-page').style;   /* 背景照片跟著放大；放越大越糊一點（像景深），人才跳出來 */
    home.setProperty('--bg-size', `${v.pw.toFixed(1)}px ${v.ph.toFixed(1)}px`); home.setProperty('--bg-pos', `${(-v.x).toFixed(1)}px ${(-v.y).toFixed(1)}px`); home.setProperty('--bg-blur', `${Math.max(0, (ZOOM.z - 1) * 3).toFixed(2)}px`); }
  const card = document.querySelector('.match-card'), right = card?.offsetWidth || 0, cards = [...slots.querySelectorAll('.party-slot:not(.slot-0)')].filter(c => c.offsetParent);   /* 藏起來的空位（手機）不算 */
  // 2026-12-05 手機（css/lobby-mobile.css）：開始配對在左下、隊友卡片在右邊 → 自己站兩者中間
  const touchUI = document.documentElement.classList.contains('m-touch');
  const sideL = touchUI ? (card ? card.offsetLeft + card.offsetWidth : 0) : Math.max(0, ...cards.map(c => c.offsetLeft + c.offsetWidth));
  const sideR = touchUI ? (cards.length ? Math.max(0, W - Math.min(...cards.map(c => c.offsetLeft))) : 0) : right;
  const spots = spotLayout(mode, W, H, slim()
    ? { count: 1, center: true, right: sideR, left: sideL, bottom: 18, stances: stances.slice(0, 1).map(s => (s.mate != null ? { type: 'ball' } : s)) }
    : touchUI ? { left: sideL + 10, stances, noBack: zoomGoalZ > 1.3 } : { right, stances, noBack: zoomGoalZ > 1.3 });
  [...slots.children].forEach((el, i) => {
    const p = spots[i]; if (!p) { el.style.left = el.style.top = ''; return; }
    const empty = el.classList.contains('empty-slot');
    el.style.left = `${Math.round(empty ? p.chestX : p.px)}px`; el.style.top = `${Math.round(empty ? p.chestY : p.headY)}px`;
  });
  // 2026-12-06 使用者：名牌高高低低、搭肩那個被往上疊到上方資料列後面 → 全部排在同一個高度（最高的頭頂上），靠太近就左右推開；不會高過上方的資料列
  if (!slim()) levelLabels(stage, slots, spots);
  // 2026-12-10 特寫（鏡頭拉近）時空位不在畫面裡：「＋」改成名牌右邊一排小鈕（邀請隊友）
  const near = !slim() && ZOOM.z > 1.2;
  slots.classList.toggle('zoomed', near);
  if (near) {
    const tags = [...slots.children].filter(el => !el.classList.contains('empty-slot') && el.style.left), last = tags.sort((a, b) => parseFloat(b.style.left) - parseFloat(a.style.left))[0];
    const lab = last?.querySelector('.party-label'), x0 = last ? parseFloat(last.style.left) + (lab?.offsetWidth || 120) / 2 + 26 : W / 2, y0 = last ? parseFloat(last.style.top) - (lab?.offsetHeight || 34) / 2 : 40;
    [...slots.querySelectorAll('.empty-slot')].forEach((el, k) => { el.style.left = `${Math.round(x0 + k * 40)}px`; el.style.top = `${Math.round(y0)}px`; });
  }
  if (spots[0]) stage.style.setProperty('--self-x', `${Math.round(spots[0].px)}px`);
  preview?.setSpots(spots, slim() ? stances.slice(0, 1).map(s => (s.mate != null ? { type: 'ball' } : s)) : stances);   // 手機只畫自己：沒有隊友可以搭肩就拿球
}
// 2026-12-06 使用者：名牌固定長度；放不下的（以前取的 9～12 字暱稱）把字壓窄塞進去，不截字
function squeeze(el) {
  if (!el.isConnected || !el.clientWidth) return;
  let s = el.querySelector(':scope > .sq'); if (!s) { s = document.createElement('span'); s.className = 'sq'; s.append(...el.childNodes); el.append(s); }
  s.style.cssText = 'display:inline-block;white-space:nowrap'; el.style.textOverflow = '';
  const w = s.offsetWidth, room = el.clientWidth; if (w <= room) { s.style.cssText = ''; return; }
  s.style.cssText = `display:inline-block;white-space:nowrap;transform:scaleX(${room / w});transform-origin:left center`; el.style.textOverflow = 'clip';
}
// 12-11 手機回報「隊長・系統管理員（…」：名條畫出來時大廳還被開場畫面蓋著（寬度 0）就不會壓，之後一直是「…」→ 大小變了（顯示出來、轉向）再壓一次
const squeezeRO = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((e) => { if (e.target.isConnected) squeeze(e.target); else squeezeRO.unobserve(e.target); })) : null;
function squeezeLater(el) { requestAnimationFrame(() => squeeze(el)); squeezeRO?.observe(el); }
// 頭上名牌、特寫鏡頭不能蓋到的上方東西（12-11 電腦版換姿勢鍵移到名牌下面 → 也算）
const barIds = () => ['my-summary', 'm-topbar', 'po-ticker'].concat(document.documentElement.classList.contains('po-hud') ? ['stage-btns'] : []);
// 上面那些東西的最下緣，換成舞台自己的座標（CSS zoom、電腦版 16:9 安全區縮放時，螢幕上的 px 跟舞台的 px 不一樣大）
function barBottom(stage) {
  const sr = stage.getBoundingClientRect(), k = sr.height / (stage.clientHeight || sr.height || 1) || 1;
  return Math.max(0, ...barIds().map(id => document.getElementById(id)).filter(e => e && (e.offsetParent || e.getClientRects().length)).map(e => (e.getBoundingClientRect().bottom - sr.top) / k));
}
function levelLabels(stage, slots, spots) {
  const items = [...slots.children].map((el, i) => ({ el, i, label: el.querySelector('.party-label') })).filter(o => o.label && spots[o.i] && !o.el.classList.contains('empty-slot'));
  if (!items.length) return;
  const h = Math.max(...items.map(o => o.label.offsetHeight || 34));
  const bar = barBottom(stage);
  const top = Math.max(bar + h + 6, Math.min(...items.map(o => spots[o.i].headY)));
  const box = items.map(o => ({ o, x: spots[o.i].px, w: o.label.offsetWidth || 80 })).sort((a, b) => a.x - b.x);
  for (let pass = 0; pass < 6; pass++) for (let k = 1; k < box.length; k++) {   /* 重疊就左右推開，兩邊各讓一半 */
    const a = box[k - 1], b = box[k], d = (a.x + a.w / 2 + 4) - (b.x - b.w / 2); if (d > 0) { a.x -= d / 2; b.x += d / 2; }
  }
  { const W = stage.clientWidth, lo = box[0].x - box[0].w / 2 - 6, hi = box[box.length - 1].x + box[box.length - 1].w / 2 + 6 - W;   /* 2026-12-10 最左／最右的名牌超出畫面：整排往內移 */
    const dx = lo < 0 ? -lo : hi > 0 ? -hi : 0; if (dx) for (const b of box) b.x += dx; }
  for (const b of box) { b.o.el.style.top = `${Math.round(top)}px`; b.o.el.style.left = `${Math.round(b.x)}px`; }
}
// 2026-11-30 使用者：配對滿 10 秒（12-16 改成補 AI 前 10 秒），電腦隊友一個一個進場（每秒一個，各自隨機搭肩、盤腿坐、拿球）；取消配對就離開
//   只是等待時的畫面：真正跟誰打以伺服器配到的為準，畫面上標明是電腦隊友
// 2026-12-06 使用者：等待時的電腦隊友用 AI 帳號的名字（supabase/031、032 的 ranked_bots），分數、段位在自己附近，名牌跟真人一樣
const BOT_NAMES = ['椅子', '小柚子', '排球菜鳥', '羅解', '晴天', '小胖', '摳PP', '米粒', '來一克', '咖啡', 'Jolin', '潔西卡', '布丁', 'Andy', '你多惠', '小雨', '熊大', '牛奶糖', '札克', 'Joe曼', '跳跳', '小魚', '來陰的', 'Thomas', '清水盧廣仲', '超派', '王妃天崩開局穿越來', '傑哥', '8菲特', '黃CEO'];
// 2026-12-09 使用者：排隊看到的電腦隊友進場卻不是他 → 改成跟伺服器要（mm-mates，伺服器記住、配到時同一隊先用他們）；外觀照 AI 帳號，跟進場後一樣（gym vmMkAi）
function aiMate(k) {
  const r = aiReal && aiReal.seed === aiSeed ? aiReal.list[k] : null;
  if (r) return { id: `ai-${aiSeed}-${k}`, ai: true, name: r.name, look: aiLook(r.bid), rating: r.rating, tier: Number(r.placed) >= 10 ? tierOf(r.rating) : null, placed: r.placed };
  const id = `ai-${aiSeed}-${k}`, jitter = ((aiSeed * 9301 + k * 49297) % 233280) / 233280;
  const value = Math.max(0, Math.round((Number(rating?.rating) || 500) + (jitter - 0.5) * 600));
  return { id, ai: true, name: BOT_NAMES[(aiSeed + k * 7) % BOT_NAMES.length], look: aiLook(id), rating: value, tier: tierOf(value), placed: 10 };
}
function aiJoin(sec) {
  const on = match.state === 'searching';
  if (on && !aiOn) { aiOn = true; aiSeed = Math.floor(Math.random() * 1e6); }
  // 2026-12-16 配對改成等 60 秒（6 對 6 有 4 個真人以上 90 秒）才補 AI（server/shared/matchmaker.mjs AI_AFTER）：電腦隊友改成補 AI 前 10 秒才進場，以前 10 秒就進場
  //   12-22 等多久看時段（晚上 8～11 點 60 秒、其他時間 25 秒）：照伺服器送的 aiAt，舊伺服器沒送才用 60／90
  const go = (Number(match.aiAt) || (mode === '6v6' && members.length >= 4 ? 90 : 60)) - 10;
  const room = (mode === '6v6' ? 6 : 2) - Math.max(1, members.length), n = on && sec >= go ? Math.min(room, sec - go + 1) : 0;
  if (on && sec >= go - 5 && aiAsk !== aiSeed && room > 0) { aiAsk = aiSeed; window.VBPartyBridge?.send?.({ k: 'mm-mates', mode, n: room }); }
  if (on && sec >= go - 4 && aiReady !== aiSeed && !gymMode && !slim()) { aiReady = aiSeed; for (let k = 0; k < room; k++) preloadHeadsFor(decodeLook(aiMate(k).look), 'orange'); }   // 先下載好，進場時不用等
  if (!on) aiOn = false;
  if (n !== aiCount) { aiCount = n; renderParty(); }
}
// 電腦隊友偶爾也炫技（做完回到原本的姿勢）
setInterval(() => {
  if (!aiCount || document.hidden || slim()) return;
  const list = shown.map((m, i) => (m.ai ? i : 0)).filter(Boolean), pick = list[Math.floor(Math.random() * list.length)];
  if (pick && Math.random() < 0.6) playEmote(pick, Math.random() < 0.5 ? 'taunt' : 'hi5');
}, 4000);
// 大廳炫技：跟遊戲一樣按住 T 開輪盤、滑鼠往左／右／上／下選、放開就做（動作也是遊戲那一份，js/emote-keys.js）；隊友看得到
let shown = [];
function bubble(i, e) {
  const label = document.querySelector(`.party-slot.slot-${i} .party-label`); const em = P.EMOTES[e]; if (!label || !em) return;
  const b = document.createElement('span'); b.className = 'party-emo'; b.textContent = `${em.icon} ${em.name}`; label.append(b); setTimeout(() => b.remove(), 1600);
}
function playEmote(i, e) { if (!P.EMOTES[e]) return; preview?.playEmote(i, e, 1); bubble(i, e); }
api.setRemoteYaw = (id, yaw) => { const i = shown.findIndex((m, n) => n > 0 && m.id === id); if (i > 0) preview?.setYaw(i, yaw); };
api.playRemoteEmote = (id, e) => { const i = shown.findIndex((m, n) => n > 0 && m.id === id); if (i > 0) playEmote(i, e); };
// 12-24 使用者：輪盤 8 格＝兩頁。放開 T 時有指到就做、沒指到就留著，再按 T（或滾輪）換頁；只有一頁時跟以前一樣放開就關
const wheel = { el: null, open: null, t: 0 };
function wheelOpen() {
  if (wheel.open) { if (wheel.open.pages > 1) wheelPage(); else wheelClose(false); return; }
  if (gymMode || mobile.matches || $('home-page')?.hidden || document.querySelector('dialog[open]') || !shown.length) return;
  const all = P.myWheel(); if (!all.length) return;
  if (!wheel.el) { wheel.el = document.createElement('div'); wheel.el.id = 'lobby-wheel'; wheel.el.setAttribute('aria-label', '炫技輪盤');
    wheel.ring = document.createElement('div'); wheel.ring.innerHTML = WHEEL_RING; wheel.tip = document.createElement('p'); wheel.tip.className = 'ew-x'; wheel.tip.innerHTML = '<kbd>右鍵</kbd><span>取消</span>'; $('party-stage').append(wheel.el); }
  wheel.open = { all, pages: P.wheelPages(all), page: all.slice(0, 4).some(Boolean) ? 0 : 1 }; wheel.el.hidden = false; wheelFill();
}
function wheelFill() {
  const m = wheel.open; clearTimeout(wheel.t); Object.assign(m, { dx: 0, dy: 0, pick: null, stay: false, keys: m.all.slice(m.page * 4, m.page * 4 + 4) });
  // 12-24 使用者「大廳也改」：跟比賽一樣的四格扇形圓輪盤。噴漆要在球館裡才能噴 → 這裡顯示成灰的、選不到
  wheel.el.replaceChildren(wheel.ring, ...m.keys.flatMap((k, i) => { if (!k) return []; const w = P.wheelInfo(k), c = document.createElement('span'); c.dataset.emo = k; c.dataset.slot = i; c.className = w.spray ? 'ew-c spr' : 'ew-c'; if (w.spray) c.append(wheelPic(w.spray)); else c.innerHTML = `${emoIcon(k)}<b>${w.name}</b>`; return [c]; }),
    ...(m.pages > 1 ? [Object.assign(document.createElement('span'), { className: 'lw-pg', innerHTML: `${WHEEL_MOUSE}<span>${m.page + 1}/2</span>` })] : []), wheel.tip);
  wheel.el.dataset.empty = [0, 1, 2, 3].filter(i => !m.keys[i] || P.sprayOfWheel(m.keys[i])).join(' ');
  wheelDraw();
}
const wheelPics = new Map(); function wheelPic(id) { let c = wheelPics.get(id); if (!c) wheelPics.set(id, c = drawSpray(id, 160)); return c; }   // 噴漆縮圖畫一次就留著
function wheelPage() { wheel.open.page = 1 - wheel.open.page; wheelFill(); }
function wheelMove(dx, dy) {   // 跟遊戲 emoMenuMove 一樣：離中心 25 以內不選，看左右／上下哪個移比較多
  const m = wheel.open; if (!m) return; m.dx += dx; m.dy += dy; const far = Math.hypot(m.dx, m.dy) / 56; if (far > 1) { m.dx /= far; m.dy /= far; }
  const ax = Math.abs(m.dx), ay = Math.abs(m.dy), slot = Math.max(ax, ay) < 25 ? -1 : ax >= ay ? (m.dx < 0 ? 0 : 1) : (m.dy < 0 ? 2 : 3);
  const k = slot >= 0 ? m.keys[slot] : null; m.pick = k && !P.sprayOfWheel(k) ? k : null; wheelDraw();
}
function wheelDraw() { const m = wheel.open; if (!m) return; wheel.el.dataset.pick = m.pick ? m.keys.indexOf(m.pick) : ''; for (const b of wheel.el.querySelectorAll('[data-emo]')) b.classList.toggle('on', b.dataset.emo === m.pick); }
function wheelClose(ok) { const m = wheel.open; if (!m) return; clearTimeout(wheel.t); wheel.open = null; wheel.el.hidden = true; if (ok && m.pick) { playEmote(0, m.pick); api.onSelfEmote?.(m.pick); } }
function wheelUp() { const m = wheel.open; if (!m) return; if (m.pick || m.pages < 2) { wheelClose(true); return; } m.stay = true; clearTimeout(wheel.t); wheel.t = setTimeout(() => wheelClose(false), 4000); }
const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
addEventListener('keydown', e => { if (e.code !== 'KeyT' || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return; e.preventDefault(); if (!e.repeat) wheelOpen(); });
addEventListener('keyup', e => { if (e.code === 'KeyT') wheelUp(); });
addEventListener('pointerdown', e => { if (!wheel.open) return; e.preventDefault(); e.stopPropagation(); wheelClose(e.button !== 2); if (e.button === 2) addEventListener('contextmenu', x => { x.preventDefault(); x.stopPropagation(); }, { capture: true, once: true }); }, true);   // 點一下＝做指到的那個（沒指到就關掉）；右鍵＝取消（那一下不跳選單）
let wheelRoll = 0; addEventListener('wheel', e => { if (!wheel.open || wheel.open.pages < 2 || !e.deltaY) return; e.preventDefault(); e.stopPropagation(); if (performance.now() - wheelRoll < 180) return; wheelRoll = performance.now(); const stay = wheel.open.stay; wheelPage(); if (stay) wheelUp(); /* T 已經放開：換頁後照樣 4 秒自己收 */ }, { passive: false, capture: true });
addEventListener('mousemove', e => { if (wheel.open) wheelMove(e.movementX, e.movementY); });
addEventListener('blur', () => wheelClose(false));
function summary(prog = P.cachedProgress() || {}) {
  const title = P.ACHIEVEMENTS[prog.title]?.title || '未套用稱號';
  // 12-05 拆成小塊（手機做成名牌：等級徽章＋名字稱號＋經驗條＋金幣；電腦版 CSS 排回一行）；用 DOM 建，暱稱不會被當 HTML
  const el = $('my-summary'), mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const exp = P.expInLevel(prog.exp || 0), lv = mk('span', 'ms-lv', 'Lv'), main = mk('span', 'ms-main'), bar = mk('span', 'ms-exp'), fill = mk('i');
  lv.append(mk('b', '', String(P.levelOf(prog.exp || 0)))); fill.style.width = Math.min(100, exp / P.EXP_PER_LEVEL * 100) + '%';
  const track = mk('span', 'ms-bar'); track.append(fill); bar.append(track, mk('em', '', `經驗 ${exp} / ${P.EXP_PER_LEVEL}`));
  main.append(mk('span', 'ms-name', nick()), mk('span', 'ms-title', title), bar);
  el.replaceChildren(lv, main, mk('span', 'ms-coin', `🪙 ${prog.coins || 0}`));
  // 12-11 使用者：經驗、金幣增加時數字跳上去（從上一次的數字數上來，經驗條也慢慢長）
  const was = summary.last; summary.last = { exp, coins: prog.coins || 0, lv: P.levelOf(prog.exp || 0) };
  if (was && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const count = (node, from, to, fmt) => { if (!(to > from)) return; const t0 = performance.now(), D = 900; node.classList.add('hud-pop');
      const step = (t) => { const k = Math.min(1, (t - t0) / D), e = 1 - (1 - k) ** 3; node.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1) requestAnimationFrame(step); else node.classList.remove('hud-pop'); }; requestAnimationFrame(step); };
    if (was.lv === summary.last.lv) { count(bar.querySelector('em'), was.exp, exp, (v) => `經驗 ${v} / ${P.EXP_PER_LEVEL}`); if (exp > was.exp) { fill.style.width = Math.min(100, was.exp / P.EXP_PER_LEVEL * 100) + '%'; requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = Math.min(100, exp / P.EXP_PER_LEVEL * 100) + '%'; })); } }
    count(el.querySelector('.ms-coin'), was.coins, summary.last.coins, (v) => `🪙 ${v}`);
  }
}
if (demo === '2' || demo === '6') members = Array.from({ length: Number(demo) }, (_, i) => ({ id: `demo-${i}`, name: i ? ['小晴', '阿哲', '小宇', '可可', '阿凱'][i - 1] : nick(), rating: 1000 + i * 650, tier: ['新手', '新手', '野場小白', '野場小白', '野場NPC', '野場NPC'][i], isLeader: i === 0, look: myLookCode() }));
setMode(mode); selectPage(location.hash === '#lobby' ? 'home' : read('po.lobby.page', 'home')); summary();
if (gymMode) { document.body.classList.add('lobby-gym'); const mountGym = () => mountLobbyGym(document.body); if (globalThis.VBIntro?.entered) mountGym(); else addEventListener('vb-lobby-enter', mountGym, { once: true });   /* 登入進大廳後才載球館 */ const h = $('party-stage').querySelector('.stage-hint'); if (h) h.textContent = '點一下球館就能走動：WASD 移動 · 滑鼠拖曳轉視角 · 走到沙發、飲水機按 F 互動 · 按住 T 炫技'; renderParty(); }
else try {
  preview = lobbyCourt($('party-stage').querySelector('canvas')); preview.onSelfYaw = (yaw, final) => api.onSelfPose?.(yaw, final);
  const b = document.createElement('button'); b.type = 'button'; b.id = 'stance-next'; b.title = '換姿勢'; b.setAttribute('aria-label', '換姿勢');
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.2" r="2"/><path d="M12 9.6v4.6M9.2 11.6h5.6M10.2 18.6l1.8-4.4 1.8 4.4"/><path d="M4.6 9.4A8 8 0 0 1 17.6 5.6M19.4 14.6a8 8 0 0 1-13 3.8"/><path d="M17.9 2.6v3.2h-3.2M6.1 21.4v-3.2h3.2"/></svg><span>換姿勢</span>';
  b.onclick = nextStance;
  // 12-12 的換場地鍵 12-22 拿掉（使用者「拿掉，一律抽」）：每次進大廳隨機抽（js/lobby-court.js LOBBY_VENUE）
  const wrap = document.createElement('div'); wrap.id = 'stage-btns'; wrap.append(b); $('party-stage').append(wrap);
  renderParty();
} catch { notice('角色預覽載入失敗，請重新整理'); }
const loadLobbyAvatars = () => { avatarModelsEnabled = true; renderParty(); };
if (globalThis.VBIntro?.entered) loadLobbyAvatars();
else addEventListener('vb-lobby-enter', loadLobbyAvatars, { once: true });
new ResizeObserver(() => { const zn = shown?.length || 1; if (ZOOM.z > 1 || (zoomKey && zn <= 2)) zoomFor(zn, true);   /* 視窗變大：被限制的特寫也要重算 */ placeParty(); preview?.redraw(); }).observe($('party-stage'));
mobile.addEventListener('change', renderParty);
addEventListener('vb-look-change', renderParty);
addEventListener('vb-settings-change', () => { summary(); renderParty(); });
addEventListener('vb-progress-change', () => summary());
addEventListener('visibilitychange', () => preview?.redraw());
addEventListener('pagehide', () => preview?.dispose(), { once: true });
document.addEventListener('close', e => { if (e.target.id === 'equip-panel') { summary(); renderParty(); } }, true);
function entered() { P.loadProgress({ fresh: 5 * 60e3 }).then(p => summary(p || undefined), () => {}); }   /* 12-16 省 Supabase 流量：打完比賽回大廳，比賽頁記完戰績已經讀過最新的，5 分鐘內用那份 */
if (globalThis.VBIntro?.entered) entered(); else addEventListener('vb-lobby-enter', entered, { once: true });
installParty(api, { myLookCode, setMode });

