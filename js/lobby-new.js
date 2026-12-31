// 12-24 使用者核准的新大廳（「照這版做，先上測試站」）：背景輪播影片（js/lobby-bg.js）、左邊四條海報、右邊三張貼紙、右上一排功能（12-26 使用者「全部拆出來不要選單了」）、下面隊伍、右下聊天。
//   舊的 3D 大廳還在（js/lobby-ranked.js、js/lobby-hud.js、js/lobby-mobile.js），網址 ?ui=old 切回去（js/lobby-pick.js）。
//   跟其他程式的約定不變：window.PlayOneLobby（js/lobby-party.js、js/lobby.js 用）、原本的 *-open 按鈕（藏起來、由這裡代按）、
//   #messages／#chat／#players 直接搬進新的框。樣式 css/lobby-new.css；十五個功能介面的共用樣子 css/lobby-kit.css＋js/lobby-kit.js。
import './profanity.js';   // 要比 lobby.js、settings.js 先載
import { myLookCode, aiLook, readWornJersey, readBasicKit, wornForNet } from './appearance.js';
import { decodeLook, EQUIP } from './avatar-toy.js';
import * as P from './progress.js';
import { devIcon, devKind } from './device-icon.js';
import { installParty } from './lobby-party.js';
import { tierOf, TIERS, PLACEMENT_GAMES } from './ranks.js';
import './login-week.js';
import './lobby-news.js?v=1230';
import { svg, jersey, STICKERS } from './lobby-art.js';
import { shut, shutAll, soon, unwait, loading, drop } from './lobby-kit.js';
import { THREADS_URL, goFollow } from './follow-gift.js';
import { SHOP, shopOpen } from './shop-own.js';
import { TEST_SITE } from './ball-look.js';

const $ = id => document.getElementById(id), de = document.documentElement;
const read = (k, f) => { try { return localStorage.getItem(k) || f; } catch { return f; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text) => { const b = mk('button', cls, text); b.type = 'button'; return b; };
const phone = de.classList.contains('m-touch');
const NAME = { '2v2': '2 對 2', '4v4': '4 對 4', '6v6': '6 對 6' }, SIZE = { '2v2': 2, '4v4': 4, '6v6': 6 };
// 12-28 使用者「還是只做4VS4的一般模式」「就是不是積分但也是用匹配的方式」：分數、段位、護盾都不顯示
//   12-29 使用者「第一次載入都不會出現…關掉公告才出現」：一開始就放著，不等台北連上；台北說關掉（state 的 c4＝false）才拿掉
const casual = () => mode === '4v4', has4 = () => !guest() && window.VBPartyBridge?.c4 !== false;
const guest = () => !!window.VBGuest?.on, locked = k => !!k && !!window.VBGuest?.blocked(k);   // 訪客（js/guest.js）；按鈕上的 data-g＝功能代號，鎖住的由 js/guest-lobby.js 攔點擊
const nick = () => (guest() ? window.VBGuest.name : window.VBSettings?.values.nickname || '球友');
const toast = t => window.VBPartyBridge?.notify(t);
const num = n => Number(n || 0).toLocaleString('en-US');
const DEMO = /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname) ? +new URLSearchParams(location.search).get('lobbydemo') || 0 : 0;   // 本機看版面用：?lobbydemo=2／6 假隊友

// ── 骨架 ───────────────────────────────────────────────
const root = mk('div'); root.id = 'l2';
const me = btn('l2-me'); me.id = 'l2-me'; me.setAttribute('aria-label', '個人檔案');
const top = mk('nav', 'l2-top'); top.setAttribute('aria-label', '功能');
const modes = mk('div', 'l2-modes'), rank = mk('div', 'l2-rank'), prac = mk('div', 'l2-prac'), side = mk('div', 'l2-side'), squad = mk('div', 'l2-squad'), bar = mk('div', 'l2-bar'), chat = mk('section', 'l2-chat');
rank.hidden = true; chat.setAttribute('aria-label', '聊天');
const who = mk('div', 'l2-who'), live = mk('div', 'l2-live'), shade = mk('div', 'l2-shade'), shell = $('lobby-shell') || document.body;
who.append(me, live); root.append(who, modes, rank, prac, side, squad, bar, chat, top); shell.append(shade, root);
// 名條旁邊：幾個人在線、延遲幾毫秒（12-24 使用者「名條旁邊放幾個人幾ping」；數字是 js/servers.js 的 #lobby-net，15 秒量一次）
{ const take = () => { const n = $('lobby-net'); if (n) live.append(n); return !!n; }; if (!take()) { const o = new MutationObserver(() => { if (take()) o.disconnect(); }); o.observe(shell, { childList: true }); o.observe(document.body, { childList: true }); } }
// 點介面按鈕：沒開就開、已經開著就關（上下兩排一直都在，同一顆再按一次＝收起來）
//   12-29 第一次按要下載：手指碰到就開始載（LOAD），0.06 秒還沒打開就先出外框（js/lobby-kit.js 的 soon）
const LOAD = { '#equip-panel': () => import('./look-room.js'), '#team-hub': () => import('./team-panel.js'), '#shop-panel': () => import('./shop.js'), '#profile-panel': () => import('./public-profile.js'), '#l2-rooms': () => import('./lobby-panels.js?v=1224e'), '#rank-board': () => import('./leaderboard.js?v=1229') };
const opener = []; const flip = (b, sels, go) => {
  const sel = sels.split(',')[0]; opener.push([b, sels]); b.addEventListener('pointerdown', () => { if (!locked(b.dataset.g)) LOAD[sel]?.().catch(() => {}); });
  return () => { const d = [...document.querySelectorAll(sels)].find(x => x.open); if (d) return shutAll(); if (loading(sel)) return drop(); soon(sel); LOAD[sel]?.().catch(() => unwait(sel)); go(); };
};
addEventListener('vb-kit', e => { for (const [b, sel] of opener) (e.detail?._for ? sel.split(',')[0] === e.detail._for : e.detail?.matches(sel)) ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
shade.onclick = () => { const d = document.querySelector('dialog[data-kit][open]:not(.k-under)'); if (d && !document.querySelector('dialog:modal')) shut(d); };

// ── 狀態 ───────────────────────────────────────────────
let mode = DEMO === 6 ? '6v6' : read('po.lobby.mode', '2v2'); if (!SIZE[mode] || mode === '4v4') mode = '2v2';   // 4 對 4 不記：下次進來台北不一定支援
let away = false;   // 隊長按了「換模式」，暫時回到左邊
let partyId = null, members = [], rating = { placed: 0 }, ratings = null, myLikes = null, match = { state: 'idle' };
let aiCount = 0, aiSeed = 0, aiOn = false, aiAsk = -1, aiReal = null;
const searching = () => match.state === 'searching';
const canLead = () => !partyId || !!members[0]?.isLeader;
const placed = m => m.rating !== null && (Number(m.placed) >= PLACEMENT_GAMES || m.placed === true);
const none = () => {};

// js/lobby-party.js 會把 onStartMatch、openInvite… 換成真的；第一筆隊員是自己
const api = window.PlayOneLobby = {
  getStance: () => '', setRemoteYaw: none, playRemoteEmote: none, onSelfPose: none, onSelfEmote: none, onSelfStance: none,   // 站姿、炫技只有舊的 3D 大廳有
  getTitle: () => P.ACHIEVEMENTS[(P.cachedProgress() || {}).title]?.title || '',
  onStartMatch: none, onCancelMatch: none, openInvite: () => $('party-invite').showModal(),
  setParty(v) {
    const had = members.length > 1; members = Array.isArray(v) ? v.filter(Boolean).map(m => ({ ...m })) : [];
    if (had && members.length < 2) joined = !!partyId;   // 隊友走了只剩自己：留在隊伍畫面；被請出隊伍：回到左邊的面板
    if (away && (!canLead() || (!partyId && members.length < 2))) setAway(false);   // 隊伍散了、隊長換人：不停在換模式
    settle(); drawParty(); drawRank();
  },
  setPartyInfo(v) { partyId = v.id; if (v.id) setMode(v.mode); },
  getMode: () => mode, canLead, onMode: v => setMode(v),
  setMates(m) { if (!m || !Array.isArray(m.mates) || m.mode !== mode || !aiOn) return; aiReal = { seed: aiSeed, list: m.mates.slice(0, 5) }; if (aiCount) drawParty(); },
  setMyRating(v) { rating = { ...rating, ...v }; drawMe(); drawParty(); },
  setLikes(n) { myLikes = Number.isFinite(n) ? n : null; drawMe(); drawParty(); },
  setRatings(map) { ratings = map && typeof map === 'object' ? map : null; if (ratings?.[mode]) api.setMyRating(ratings[mode]); drawRank(); },
  setMatchState(v) {
    const was = searching(); match = { ...v, state: v?.state === 'searching' ? 'searching' : 'idle' };
    if (searching() && SIZE[match.mode] && !partyId) setMode(match.mode);
    $('start-match').classList.toggle('mm-on', searching());   // js/lobby-party.js「跟隊友繼續」看這個
    const why = match.note || match.reason || ''; note(searching() || (members.length < 2 && why.startsWith(nick())) ? '' : why);   // 自己一個人取消的不用再寫一次
    if (searching() && !was && casual()) four(true);
    if (was && !searching()) drop4(); if (searching() && away) setAway(false);
    if (searching() && !leaving) joined = true; settle();   // 剛按退出、伺服器還沒收到前的那一秒不算
    drawRank(was !== searching()); aiJoin(Math.max(0, Math.floor(Number(match.seconds) || 0)));
  },
};
function setMode(v) { if (!SIZE[v]) return; mode = v; if (v !== '4v4') save('po.lobby.mode', v); if (ratings?.[v]) rating = { ...rating, ...ratings[v] }; drawMe(); drawParty(); drawRank(); }

// ── 左邊四條海報 ─────────────────────────────────────────
function strip(key, title, cl, fg, cut) {
  const b = btn('l2-card'); b.dataset.k = key; b.style.cssText = `--cl:${cl};--fg:${fg};--cut:${cut}`;
  const o = mk('span', 'o'), n = mk('span', 'n'), pw = mk('span', 'pw'); pw.append(mk('i')); n.append(pw); o.append(n);
  const tx = mk('span', 'tx'); tx.append(mk('b', '', title), mk('small')); const dot = mk('i', 'l2-dot'); dot.hidden = true;
  b.append(o, tx, dot); return b;
}
const INK = '#101723', CR = '#FFF4DF';
const S = {
  rank: strip('rank', '積分賽', '#D8583A', CR, .5), four: strip('four', NAME['4v4'], '#4A2D8C', CR, .47), room: strip('room', '自訂房間', '#1E9489', CR, .47),
  cup: strip('cup', '大型盃賽', '#22345E', CR, .44), free: strip('free', '練習', '#2D55D0', CR, .42),
};
for (const [k, g] of [['rank', 'ranked'], ['four', 'ranked'], ['room', 'room'], ['cup', 'cup']]) S[k].dataset.g = g;
S.back = strip('back', '返回隊伍', '#22345E', CR, .44);   // 有隊伍的隊長按「換模式」回到左邊時才有
const fast = strip('quick', '快速 2 對 2', '#FFB81C', INK, .5); fast.dataset.gquick = ''; fast.querySelector('small').textContent = '不用登入，馬上打';   // 訪客才有
function arrange() {   // 訪客：能玩的兩條放最上面，其他三條變暗、寫「登入後開放」
  const l = away ? [S.rank, ...(has4() ? [S.four] : []), S.back] : guest() ? [fast, S.free, S.rank, S.room, S.cup] : [S.rank, ...(has4() ? [S.four] : []), S.room, S.cup, S.free]; if (!guest()) fast.remove(); if (!has4()) S.four.remove(); if (away) for (const k of ['room', 'cup', 'free']) S[k].remove(); else S.back.remove(); de.classList.toggle('l2-c4', has4()); modes.classList.toggle('lead', !guest());
  l.forEach((b, i) => { b.style.setProperty('--i', l.length - 1 - i); modes.append(b); });
}
arrange(); S.four.querySelector('small').textContent = '一般模式';
const open = (panel, ...a) => import('./lobby-panels.js?v=1224e').then(m => m[panel](...a)).catch(() => toast('暫時無法開啟，請稍後再試'));
const slide = k => function go() { if (shutAll(go) === false) return; pick = pick === k ? '' : k; focus = null; drawRank(true); };   // 點了那條留在最上面，其他收走、項目從左邊滑出來；再點一次＝返回
S.rank.onclick = slide('rank'); const slideFree = slide('free'); S.free.onclick = () => { if (pick === 'free' && vsai) { vsai = false; drawRank(true); } else { vsai = false; slideFree(); } };   // 在選強度那一層：先回到練習的五條
// 4 對 4：不用再選幾對幾，直接到隊伍畫面（邀請、揪團、開始配對都在那裡）
S.four.onclick = function four() { if (shutAll(four) === false) return; pick = ''; focus = null; if (!canLead()) return toast('只有隊長可以換'); if (members.length > SIZE['4v4']) return toast(`隊伍有 ${members.length} 人，4 對 4 最多 4 人`); if (mode !== '4v4') { api.onMode('4v4'); if (!partyId) setMode('4v4'); } joined = true; setAway(false); };
S.back.onclick = () => setAway(false);
S.room.onclick = flip(S.room, '#l2-rooms, #room-dialog', () => open('openRooms'));
S.cup.onclick = flip(S.cup, '#cup-panel', () => (window.VBCup ? window.VBCup.open() : toast('大型盃賽還在載入，請稍後再試')));
const sub = (k, t) => lockSub(S[k], t);
function lockSub(b, t) {   // 海報下面的小字；鎖住的換成鎖頭＋「登入後開放」
  const s = b.querySelector('small'), lk = locked(b.dataset.g); b.classList.toggle('lk', lk);
  if (lk) { if (!s.firstElementChild) { s.innerHTML = window.VBGuest.LOCK_ICON; s.append(mk('span', '', window.VBGuest.LOCK_TEXT)); } } else if (s.textContent !== t || s.firstElementChild) s.textContent = t;
}
// 幾間房在等人（js/lobby.js renderRooms 發的）
let rooms = [];
addEventListener('vb-rooms', e => { rooms = e.detail.rooms; if (de.classList.contains('l2-c4') !== has4()) { arrange(); drawRank(); } drop4(); setTimeout(resume, 400); const n = rooms.filter(r => r.status !== 'playing' && r.count < r.max).length; sub('room', n ? `${n} 間在等人` : ''); });
// 最近一場比賽、要不要報名／報到（js/cup.js drawTab 發的）
addEventListener('vb-cup-tab', e => {
  const { next, need, live } = e.detail; S.cup.querySelector('.l2-dot').hidden = !need || guest();
  sub('cup', need === 'checkin' ? '報到中' : live ? '比賽中' : next ? when(next) : '');
});
function when(ms) {   // 今天 20:00／明天 20:00／週六 20:00／1/10 19:30
  const d = new Date(ms), n = new Date(), day = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return day <= 0 ? `今天 ${hm}` : day === 1 ? `明天 ${hm}` : day < 7 ? `週${'日一二三四五六'[d.getDay()]} ${hm}` : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

// ── 積分賽：在左邊原地滑出 2 對 2、6 對 6 → 點哪個放大哪個 → 開始配對；配對中換成倒數（12-24 使用者定的順序）────────
let pick = '', focus = null;
const big = Object.fromEntries(['2v2', '6v6'].map(k => { const b = strip(k, NAME[k], k === '2v2' ? '#D8583A' : '#FFB81C', k === '2v2' ? CR : INK, .47); b.classList.add('big'); b.onclick = () => zoom(k); return [k, b]; }));
const go = btn('l2-btn l2-go', '開始配對'), ask = btn('l2-btn l2-ask', '邀請'), goBox = mk('div', 'l2-gob'); go.onclick = () => start(focus); goBox.append(go, ask);
// 12-24 使用者（圈選 2 對 2 這張卡）「這裡也要有揪團吧」：跟邀請一樣換到隊伍畫面，順便在揪團頁發一張卡
const lfg1 = btn('l2-btn l2-lfg', '揪團'); lfg1.hidden = true; goBox.append(lfg1); lfg1.onclick = () => { joined = true; drawRank(); $('lfg-post')?.click(); };
ask.onclick = () => { if (!canLead()) return toast('只有隊長可以邀請'); joined = true; drawRank(); api.openInvite(); };   // 先找朋友再配對：直接換到隊伍畫面
rank.append(big['2v2'], big['6v6'], goBox);
function zoom(k) {
  if (searching()) return;
  if (canLead() && members.length > SIZE[k]) return tooMany();
  if (firstAsk(k)) import('./first-ask.js').catch(none);   // 等一下按開始配對會問：先下載
  focus = k; if (canLead() && k !== mode) { api.onMode(k); if (!partyId) setMode(k); }
  if (away) return setAway(false);   // 有隊伍的隊長來換模式：選好就回隊伍畫面
  drawRank();
}
const tooMany = () => { const n = members.length; return toast(`隊伍有 ${n} 人，請選 6 對 6`); };
// 台北把 4 對 4 關掉：一個人的話換回 2 對 2（還在排隊的等取消了再換）
const drop4 = () => { if (!has4() && casual() && !partyId && !searching()) { if (joined) toast('4 對 4 暫時沒開'); pend = ''; joined = false; setMode('2v2'); } };
// 新手教學重做第 7、8 項：第一次按開始配對問一次（js/first-ask.js）。戰績還沒讀到、有隊友、打過的人都不問；問過就記住，不再問
const flag = k => { try { return localStorage.getItem(k) === '1'; } catch { return true; } };   // 不能存的瀏覽器：不問，免得每次都問
const games = k => Number(ratings?.[k]?.placed) || 0;
function firstAsk(k) {
  if (!ratings || members.length > 1 || partyId) return '';
  if (k === '6v6' && !games('6v6') && !flag('vb.ask.six') && !flag('vb.class.position')) return 'six';
  return casual() || k === '4v4' || games('2v2') + games('6v6') || flag('vb.spiked') || flag('vb.ask.atk') ? '' : 'atk';
}
let asking = false;
function start(k) {
  const q = searching() || asking || !canLead() ? '' : firstAsk(k); if (!q) return asking || begin(k);
  asking = true;   // 小視窗 1.2 秒還沒下載好（網路卡住）：不問，直接配對，下次再問
  Promise.race([import('./first-ask.js'), new Promise(r => setTimeout(r, 1200))]).then(m => { if (!m) return 'play'; const r = m.ask(q); save('vb.ask.' + q, '1'); return r; }).catch(() => 'play').then(r => { asking = false; if (r === 'play') begin(k); else if (r === 'learn') gym({ tutorial: q }); });
}
function gym(q) { const p = new URLSearchParams({ site: 'bs-shenjing', practice: '1', ...q }), u = () => 'gym.html?' + p; window.VBLobby?.carry?.(p); if (globalThis.VBGo) VBGo(u()); else location.href = u(); }
function begin(k) {
  if (searching()) return;
  if (!canLead()) return toast('等隊長開始配對');
  if (members.length > SIZE[k]) return tooMany();
  if (k !== mode) { api.onMode(k); if (!partyId) setMode(k); }
  if (!online()) { pend = k; joined = true; return drawRank(); }
  api.onStartMatch(k);
}
// 12-29 還沒連上台北就按開始配對：先寫「連線中」（可以取消），連上自動繼續
let pend = '';
const online = () => !!window.VBPartyBridge?.ready && window.VBPartyBridge.c4 !== undefined;   // 台北回了第一包才算
function resume() { if (!pend || !online()) return; const k = pend; pend = ''; if (k === '4v4' && !has4()) toast('4 對 4 暫時沒開'); else if (canLead() && !searching()) begin(k); drawRank(); }
addEventListener('vb-party-ready', () => setTimeout(resume, 400));   // 斷線又連上：等隊伍的資料先回來
function drawRank(moved) {
  root.dataset.pick = pick; rank.dataset.f = focus || '';
  rank.hidden = pick !== 'rank'; prac.hidden = pick !== 'free'; goBox.hidden = !focus; go.disabled = !canLead(); go.textContent = canLead() ? '開始配對' : '等隊長開始';
  sub('rank', pick === 'rank' ? '返回' : '2 對 2、6 對 6'); sub('free', pick === 'free' ? '返回' : '');
  for (const k of ['2v2', '6v6']) {
    const b = big[k], r = ratings?.[k]; b.setAttribute('aria-pressed', String(focus === k));
    b.classList.toggle('dim', canLead() && members.length > SIZE[k]);
    b.querySelector('small').textContent = r && placed(r) ? `${num(r.rating)} 分` : r ? '定級賽' : '';
  }
  if (moved && pick) { if (pick === 'free') drawPrac(); const el = pick === 'free' ? prac : rank; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }
  drawBar();
}

// ── 練習：跟積分賽一樣在左邊滑出五條，點了直接進球館（12-24 使用者「點練習也要像積分賽滑出來顯示的方式」）──────────
const PRAC = [['tut', '新手教學', '六個基本動作', '#D8583A', CR, { tutorial: 1 }], ['drill', '自由練習', '一直打同一種球', '#2D55D0', CR, { tutorial: 'free' }], ['atk', '挑戰模式', '一分鐘比分數', '#FFB81C', INK, { tutorial: 'drill' }], ['class', '排球小教室', '輪轉、站位、規則', '#1E9489', CR, { tutorial: 'class' }]];
// 12-26 玩家建議「希望有一個跟電腦的 2v2 可以練習」、使用者「加，不算戰績」：按了換成五種強度，點強度直接開打（在自己這台打，不用台北）
const LV = [['新手', '#1E9489', CR], ['球友', '#2D55D0', CR], ['高手', '#FFB81C', INK], ['校隊', '#D8583A', CR], ['企聯', '#22345E', CR]];
let vsai = false;
function drawPrac() {
  prac.style.setProperty('--c', vsai ? LV.length : PRAC.length + 1);
  if (vsai) { prac.replaceChildren(...LV.map(([t, cl, fg], i) => {
    const b = strip('p-lv', t, cl, fg, .52), pips = mk('span', 'l2-pip'); b.style.setProperty('--n', i); b.dataset.lv = i + 1; for (let k = 0; k < 5; k++) pips.append(mk('i', k <= i ? 'on' : '')); b.querySelector('small').replaceWith(pips);
    b.onclick = () => { b.disabled = true; import('./guest.js').then(m => { const u = m.vsAiUrl(i + 1); if (globalThis.VBGo) VBGo(u); else location.href = u; }); }; return b;
  })); return; }
  let done = 0; try { done = Object.values(JSON.parse(localStorage.getItem('vb.tutorial') || 'null')?.done || {}).filter(Boolean).length; } catch {}
  const ai = strip('p-ai', '跟電腦打', '#22345E', CR, .52); ai.style.setProperty('--n', PRAC.length); ai.dataset.g = 'vsai'; lockSub(ai, '2 對 2，選強度'); ai.onclick = () => { vsai = true; drawRank(true); };
  prac.replaceChildren(...PRAC.map(([im, t, s, cl, fg, q], i) => {
    const b = strip('p-' + im, t, cl, fg, .52); b.style.setProperty('--n', i); if (im === 'atk') b.dataset.g = 'challenge'; lockSub(b, im === 'tut' && done ? (done >= 6 ? '完成' : `${done} / 6`) : s);
    b.onclick = () => { b.disabled = true; gym(q); }; return b;
  }), ai);
}
addEventListener('pageshow', e => e.persisted && drawPrac());   // 從球館按上一頁回來，剛剛按的那條要能再按

// ── 隊伍畫面（12-24 使用者「一開始都不要顯示，按開始配對後把左邊的面板收起來，顯示自己跟隊友，六個就上面三個下面三個，按退出隊伍再把面板拉回來」）──
//   joined＝按過開始配對或邀請；有隊友時也是這個畫面（隊長的模式、開始配對都在下面那排）
let joined = false, leaving = 0;
const teaming = () => !leaving && (searching() || (!away && (joined || members.length > 1)));
// 12-28 使用者（看到隊伍畫面「2 對 2｜4 對 4｜6 對 6」一排）「這個不要放一起 他們是不同模式的」：積分賽那排只有 2 對 2、6 對 6；4 對 4 只寫名字。
//   有隊伍的隊長要換到另一種：按「換模式」→ 左邊滑回積分賽、4 對 4（隊伍還在），選好就回來
function setAway(v) { if (away !== v) { away = v; pick = ''; focus = null; arrange(); } drawRank(); }
const settle = () => { if (leaving && !searching() && members.length < 2) { clearTimeout(leaving); leaving = 0; } };
const mmN = mk('span', 'l2-mm-n'), mmT = mk('b', 'l2-mm-t'), seg = mk('div', 'l2-sg'), go2 = btn('l2-btn', '開始配對'), cancel = btn('l2-btn gy', '取消配對'), quit = btn('l2-btn red', '退出隊伍');
const tag4 = mk('span', 'l2-4t', NAME['4v4']); tag4.append(mk('small', '', '一般模式'));
const swap = btn('l2-btn gy l2-sw', '換模式'); swap.onclick = () => setAway(true);
const segs = ['2v2', '6v6'].map(k => { const b = btn('', NAME[k]); b.dataset.m = k; b.onclick = () => { if (k === mode) return; if (!canLead()) return toast('只有隊長可以換'); if (members.length > SIZE[k]) return tooMany(); api.onMode(k); if (!partyId) setMode(k); }; seg.append(b); return b; });
go2.onclick = () => start(mode); cancel.onclick = () => { if (pend) { pend = ''; return drawRank(); } api.onCancelMatch(mode); };
quit.onclick = () => {
  leaving = setTimeout(() => { leaving = 0; drawRank(); }, 4000);   // 先把面板拉回來，不等伺服器回；4 秒還沒離開就照實際的顯示
  if (away) setAway(false); if (searching()) api.onCancelMatch(mode); if (partyId) api.leaveParty(); pend = ''; joined = false; pick = ''; focus = null; note(''); settle(); drawRank();
};
// 12-28 使用者「第一次玩一般模式4VS4時要有一個站位表」：內容在 js/four-guide.js（比賽管理做），第一次開始排自動打開，之後按這顆
const guide = btn('l2-btn gy l2-gd', '站位表'), four = (first) => import('./four-guide.js').then(m => { if (!first || !m.seenFourGuide()) m.openFourGuide(); }).catch(() => { if (!first) toast('暫時無法開啟，請稍後再試'); });
guide.onclick = () => four(false);
bar.append(mmN, mmT, tag4, seg, go2, cancel, guide, swap, quit);
// 揪團：js/lobby.js 連上伺服器後把按鈕放進聊天框 → 搬到「開始配對」和「退出隊伍」中間（12-24 使用者）；不是隊長、滿了、配對中不顯示
function drawLfg() {
  const b = $('lfg-post'); lfg1.hidden = !b || searching() || pend || !canLead() || !focus || members.length >= SIZE[focus]; if (!b) return;
  if (b.parentNode !== bar) { b.className = 'l2-btn l2-lfg'; go2.after(b); b.addEventListener('click', () => { setCh('lfg'); }); }   // 揪團卡出現在聊天的揪團那頁
  b.hidden = searching() || pend || !canLead() || members.length >= SIZE[mode];
}
new MutationObserver(drawLfg).observe($('chat'), { childList: true });
function drawBar() {
  const t = teaming(), on = searching(), sec = Math.max(0, Math.floor(Number(match.seconds) || 0)), was = root.classList.contains('teaming');
  if (t !== was) {
    root.classList.toggle('teaming', t); de.classList.toggle('l2-teaming', t); modes.inert = rank.inert = prac.inert = t; squad.inert = bar.inert = !t; closeMate();
    if (t && root.querySelector('.l2-chat.big') && document.activeElement !== input) setBig(false);   // 從揪團那頁按「加入」：聊天收起來，才看得到隊友（正在打字就不收）
    if (t) { bodyReady = true; drawParty(); squad.classList.remove('in'); void squad.offsetWidth; squad.classList.add('in'); clearTimeout(drawBar.t); drawBar.t = setTimeout(() => squad.classList.remove('in'), 900); }
  }
  if (on) pend = ''; const wt = !!pend, hid = on || wt;
  guide.hidden = !casual() || !on;   // 沒在排時下面那排還有揪團和換模式，放不下：配對中才放站位表
  mmN.hidden = cancel.hidden = !hid; mmT.hidden = !on; go2.hidden = hid; seg.hidden = hid || casual(); tag4.hidden = on || !casual(); swap.hidden = hid || !canLead() || !(partyId || members.length > 1) || !(has4() || casual()); go2.disabled = !canLead(); go2.textContent = canLead() ? '開始配對' : '等隊長開始';
  for (const b of segs) b.setAttribute('aria-pressed', String(b.dataset.m === mode));
  drawLfg(); if (wt) mmN.textContent = '連線中…';
  if (on) { mmN.textContent = `${NAME[mode]} 配對中`; mmT.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
}
const noteEl = $('match-note'); noteEl.className = 'l2-note'; bar.append(noteEl);
function note(t) { noteEl.textContent = t; }

// ── 右邊三張貼紙 ─────────────────────────────────────────
const openEquip = btn('l2-stk'), openTeam = btn('l2-stk'), openRank = btn('l2-stk');
for (const [b, t, id, r, g] of [[openEquip, '造型', 'equip-open', -6, 'equip'], [openTeam, '球隊', 'team-open', 5, 'team'], [openRank, '排行', '', 4, 'board']]) {
  b.dataset.g = g;
  b.style.setProperty('--r', `${r}deg`); b.append(mk('span', 'art'), mk('b', '', t)); b.onclick = flip(b, { 'equip-open': '#equip-panel', 'team-open': '#team-hub' }[id] || '#rank-board', () => (id === 'team-open' ? import('./team-panel.js').then(m => m.openTeamHub()).catch(() => { unwait('#team-hub'); toast('球隊載入失敗，請稍後重試'); }) : $(id || 'rank-open').click())); side.append(b);   // 球隊直接開，不繞 js/character-panel.js（會多載整套 3D 角色）
}
$('rank-open').onclick = () => import('./leaderboard.js?v=1229').then(m => m.openLeaderboard(casual() ? '2v2' : mode)).catch(() => toast('排行榜載入失敗，請重新整理'));
openTeam.firstChild.innerHTML = STICKERS.team; openRank.firstChild.innerHTML = STICKERS.rank;
async function drawJersey() {   // 貼紙用自己現在穿的顏色和號碼
  let c = { body: '#F07A3A', trim: '#101723', ink: '#101723' }, n = 10;
  try { n = decodeLook(myLookCode()).num ?? 10; } catch {}
  try { const w = readWornJersey(); if (w?.design) { const J = await import('./jersey.js'), k = J.jerseyColors(J.decodeJersey(w.design)); c = { body: k.body, trim: k.trim, ink: k.ink }; } else if (w && w.tee === 4) c = { body: '#FBFAF6', trim: '#E8A317', ink: '#0B1B3A' }; else if (w && w.tee != null) c = { body: '#24262c', trim: '#101114', ink: '#F4F1EA' }; else if (readBasicKit() === 'blue') c = { body: '#F3F5F8', trim: '#4F9FDB', ink: '#3A86C8' }; } catch {}
  openEquip.firstChild.innerHTML = jersey(c, n);
}

// ── 左上：等級、名字、金幣、段位、積分、護盾、讚 ─────────────────────
const badge = (k, n, cls) => { const s = mk('span', 'l2-st ' + cls); s.innerHTML = svg(k); s.append(num(n)); return s; };
function drawMe() {
  if (guest()) {   // 訪客：名字＋登入（點下去就是登入）
    const lv = mk('span', 'l2-lv g'), a = mk('span', 'l2-r1'), b = mk('span', 'l2-r2'), nm = mk('b', 'l2-name', nick()), box = mk('span', 'l2-rows'); lv.innerHTML = svg('one'); nm.dataset.raw = '';
    a.append(nm); b.append(mk('span', 'l2-in', '登入')); box.append(a, b); me.title = window.VBGuest.LOGIN_TIP; me.replaceChildren(lv, box); return;
  }
  const p = P.cachedProgress() || {}, exp = P.expInLevel(p.exp || 0), lv = mk('span', 'l2-lv', String(P.levelOf(p.exp || 0)));
  lv.style.setProperty('--p', Math.round(exp / P.EXP_PER_LEVEL * 100) + '%'); me.title = `經驗 ${exp} / ${P.EXP_PER_LEVEL}`;
  const a = mk('span', 'l2-r1'), b = mk('span', 'l2-r2'), nm = mk('b', 'l2-name', nick()); nm.dataset.raw = '';
  a.append(nm, badge('coin', p.coins || 0, 'coin'));
  if (placed(rating)) { b.append(mk('span', 'l2-tier', rating.tier || tierOf(rating.rating) || ''), mk('strong', '', `${num(rating.rating)} 分`)); if (rating.shields > 0) b.append(badge('shield', rating.shields, 'shield')); }
  else b.append(mk('span', 'l2-tier', '定級賽'), mk('strong', '', `${Math.max(0, Math.min(PLACEMENT_GAMES - 1, Number(rating.placed) || 0))} / ${PLACEMENT_GAMES}`));
  const lk = myLikes ?? 0; if (lk > 0) b.append(badge('like', lk, 'like'));
  const box = mk('span', 'l2-rows'); box.append(a, b); me.replaceChildren(lv, box);
}
me.dataset.g = 'profile'; me.onclick = flip(me, '#profile-panel', () => $('profile-open').click());

// ── 右上一排：任務第一顆，其他有紅點的往前排；再來全螢幕、個人檔案；一條線；關於遊戲、匿名建議、LINE、Threads ──
const seenStory = () => read('po.seen.story', '') === '1';
// 商店：資料庫開好了（supabase/087）、這一版也畫得出商品才出現；測試站先給看，買是假裝的
const shopOn = () => (TEST_SITE || shopOpen()) && Object.values(SHOP).some(x => EQUIP[x.slot].items[x.n]);
const T = [
  ['task', '任務', 'login-week-open', b => !!b && !b.querySelector('.lw7-dot')?.hidden],
  ['shop', '商店', '', () => false],
  ['mail', '郵件', 'mail-open', () => !$('mail-unread-badge')?.hidden],
  ['fr', '好友', 'friends-open', () => !$('friends-badge')?.hidden],
  ['news', '公告', 'news-open', b => b?.classList.contains('news-has-unread')],
  ['set', '設定', 'system-settings', () => false],
].map(([k, name, id, dot], i) => {
  const b = btn('l2-ic'); b.dataset.l2 = k; b.dataset.g = { task: 'missions', shop: 'shop', mail: 'mail', fr: 'friends', news: 'news', set: 'settings' }[k]; b.innerHTML = svg(k); b.append(mk('span', '', name), mk('i', 'l2-dot')); b.lastChild.hidden = true;
  const f = flip(b, { task: '#login-week', shop: '#shop-panel', mail: '#system-mail', fr: '#friends-panel', news: '#lobby-news', set: '.vb-settings' }[k], () => (k === 'shop' ? import('./shop.js').then(m => m.openShop()).catch(() => toast('商店打不開，請稍後再試')) : $(id)?.click())); b.onclick = f; return { b, id, i, dot };
});
// 12-26 使用者「全部拆出來不要選單了」「把LINE跟THREADS也都放在上面那一排 選相同風格的ICON」：原本收在選單裡的也排出來；手機、英日文用短字才放得下（長按、報讀還是全名）
const LINE_GROUP = 'https://line.me/ti/g2/CdxbsO3Ci1huLrYHM_twWUVyFrNpxQ4ceb4NZA';   // 舊大廳 js/lobby-hud.js、js/lobby-mobile.js 也有一份，要一起改
const brief = phone || (window.VBI18n?.lang || 'zh') !== 'zh', icon = (e, k, name, short) => { e.dataset.l2 = k; e.innerHTML = svg(k === 'pen' ? 'idea' : k); e.append(mk('span', '', brief ? short || name : name)); if (short) { e.title = name; e.setAttribute('aria-label', name); } return e; };
const link = (k, name, url, title) => { const a = icon(mk('a', 'l2-ic'), k, name); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = title; return a; };
const panel = (k, name, short, sel, id) => { const b = icon(btn('l2-ic'), k, name, short); b.onclick = flip(b, sel, () => $(id).click()); return b; };
const mine = panel('me', '個人檔案', '檔案', '#profile-panel', 'profile-open'), about = panel('info', '關於遊戲', '關於', '#about-game', 'about-open'), pen = panel('pen', '匿名建議', '建議', '#feedback-panel', 'feedback-open'), X = [about, pen];   // 12-26 使用者「中間用一條線切開來」「跟遊戲本身有關的一邊 跟social media或是其他東西有關的一邊」：X＝線右邊
about.classList.add('l2-cut'); const game = [mine];
mine.dataset.g = 'profile'; pen.dataset.g = 'issues';   // 訪客鎖住的；議題可以看，信箱在裡面自己鎖（js/feedback.js）
const aboutDot = mk('i', 'l2-dot'); about.append(aboutDot);   // 還沒看過創作想法
X.push(link('line', 'LINE', LINE_GROUP, 'LINE 社群'));
{ const a = link('threads', 'Threads', THREADS_URL, '追蹤送「問號」噴漆，到系統郵件領'); a.addEventListener('click', () => goFollow()); X.push(a); }   // 點了再回到遊戲，郵件裡的噴漆才能領（js/follow-gift.js）
if (de.requestFullscreen) { const b = icon(btn('l2-ic'), 'full', '全螢幕'); b.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : de.requestFullscreen({ navigationUI: 'hide' }))?.catch?.(none); game.unshift(b); }   // iPhone 不能全螢幕，沒有這顆
top.append(...T.map(t => t.b), ...game, ...X);
{ const p = $('server-pick'); if (p) live.append(p); }   // 換伺服器：兩台以上才出現（js/servers.js）
document.addEventListener('pointerdown', e => {
  if (mate && !e.target.closest('.l2-mate')) closeMate(e.target.closest('.l2-m'));
}, true);
let shownOrder = '';
function dots() {   // 只更新紅點，不換位置（看著的時候不要跳）
  for (const t of T) { const el = $(t.id); const lk = locked(t.b.dataset.g); t.b.hidden = t.b.dataset.l2 === 'shop' ? !shopOn() : !lk && t.id === 'login-week-open' && (!el || el.hidden); t.b.querySelector('.l2-dot').hidden = lk || !t.dot(el); }
  aboutDot.hidden = seenStory();
}
function sortTop() {   // 回到大廳（進來、關掉介面、切回分頁）才重排
  dots(); const on = t => (t.i === 0 ? -1 : t.b.querySelector('.l2-dot').hidden ? 1 : 0), list = [...T].sort((a, b) => on(a) - on(b) || a.i - b.i), key = list.map(t => t.i).join('');
  if (key === shownOrder) return; shownOrder = key; top.prepend(...list.map(t => t.b));
}
{
  const o = new MutationObserver(dots), opt = { attributes: true, attributeFilter: ['hidden', 'class'], subtree: true };
  for (const id of ['mail-open', 'friends-open', 'news-open']) if ($(id)) o.observe($(id), opt);
  const w = new MutationObserver(() => { const b = $('login-week-open'); if (b) { w.disconnect(); o.observe(b, opt); sortTop(); } }); w.observe(document.body, { childList: true });
}
document.addEventListener('close', e => { if (e.target.tagName !== 'DIALOG') return; if (!document.querySelector('dialog[open]')) sortTop();   /* 換到另一個介面時不重排，全部關掉才排 */ if (e.target.id === 'equip-panel' || e.target.id === 'shop-panel') { drawMe(); drawParty(); drawJersey(); } }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.querySelector('dialog[open]')) sortTop(); });

// ── 隊伍畫面的卡：自己＋隊友＋空位 ──────────────────────────────
const COLORS = ['#D8583A', '#1E9489', '#2D55D0', '#FFB81C', '#D8583A', '#1E9489'];
function stats(m, i, tier) {   // 段位＋分數、護盾＋讚
  const r = mk('span', 'l2-r2'), r3 = mk('span', 'l2-r3');
  if (m.online === false) { r.append(mk('span', 'off', '斷線中')); return [r]; }
  if (casual()) { if (m.ai) r.append(mk('small', 'l2-pr', '電腦')); const n = i ? m.likes : myLikes ?? m.likes; if (!m.ai && n > 0) r.append(badge('like', n, 'like')); return r.childNodes.length ? [r] : []; }   // 一般模式沒有分數、段位、護盾
  if (tier) r.append(mk('small', 'l2-pr', tier));
  const ok = i ? m.rating != null && !!m.tier : placed(m);
  r.append(mk('strong', '', ok ? `${num(m.rating)} 分` : '定級賽'));
  if (ok && m.shields > 0) r3.append(badge('shield', m.shields, 'shield'));
  const lk = i ? m.likes : myLikes ?? m.likes; if (!m.ai && lk > 0) r3.append(badge('like', lk, 'like'));
  return r3.childNodes.length ? [r, r3] : [r];
}
let list = [];
function drawParty() {
  if (!root.isConnected) return; closeMate();
  const cap = SIZE[mode], self = { id: 'self', isLeader: !members.length, ...rating, ...members[0], name: nick() };
  list = [self, ...members.slice(1, 6)]; for (let k = 0; k < aiCount && list.length < cap; k++) list.push(aiMate(k));
  const need = Math.max(cap, list.length), n = need > 4 ? 6 : need > 2 ? 4 : 2, col = n === 6 ? 3 : 2, on = searching(); squad.dataset.n = n; squad.replaceChildren();
  for (let i = 0; i < n; i++) {
    const m = list[i], b = btn('l2-m'), o = mk('span', 'o'), nn = mk('span', 'n'), bd = mk('span', 'bd'); o.append(nn); nn.append(bd); b.append(o);
    b.style.cssText = `--c:${i % col};--r:${i >= col ? 0 : 1};--t:${i >= col ? 1 : 0};--i:${i};--cl:${COLORS[i]};--fg:${COLORS[i] === '#FFB81C' ? INK : CR}`;
    if (!m) {
      b.classList.add('e'); b.append(...(on ? [mk('b', 'fd', '尋找中')] : [mk('i', '', '＋'), mk('b', '', '邀請')])); b.disabled = on; b.classList.toggle('dim', !on && !canLead());
      b.onclick = () => { if (!canLead()) return toast('只有隊長可以邀請'); api.openInvite(); }; squad.append(b); continue;
    }
    const t = mk('span', 'l2-pt'), r1 = mk('span', 'l2-r1'), nm = mk('b', 'l2-name', m.name || '球友'); nm.dataset.raw = ''; if (m.online === false) b.classList.add('gone');
    if (m.isLeader && list.length > 1 && !m.ai) { const c = mk('i', 'l2-crown'); c.innerHTML = svg('crown'); c.title = '隊長'; r1.append(c); }
    body3(bd, i ? m.look : myLookCode(), i ? m.tj : undefined, !i, m.ai);
    r1.append(nm); if (!m.ai) { const ic = devIcon(i ? m.dv : devKind()); if (ic) r1.append(ic); }
    const tier = m.ai ? '電腦' : i ? m.tier : placed(m) && (m.tier || tierOf(m.rating)); t.append(r1, ...stats(m, i, tier)); b.append(t); b.onclick = () => (mate?.i === i ? closeMate() : openMate(b, m, i)); squad.append(b);
  }
}
// 點隊友：小卡（段位、護盾、讚、個人檔案、請出隊伍）；點自己：個人檔案
let mate = null;
function closeMate(keep) { if (!mate || (keep && keep === mate.b)) return; mate.el.remove(); mate = null; }
function openMate(b, m, i) {
  closeMate(); if (m.ai) return;
  const el = mk('div', 'l2-mate'), n = mk('b', 'l2-name', m.name || '球友'); n.dataset.raw = '';
  el.append(n); const tier = i ? m.tier : placed(m) && (m.tier || tierOf(m.rating)); if (tier && !casual()) el.append(mk('span', 'l2-tier', tier)); el.append(...stats(m, i));
  if (!i && !casual() && placed(m)) { const k = TIERS.reduce((j, t, x) => (m.rating >= t.min ? x : j), 0), nx = TIERS[k + 1]; if (nx) el.append(mk('small', 'l2-next', `再 ${nx.min - m.rating} 分升「${nx.name}」`)); }
  const pf = btn('l2-btn gy', '個人檔案'); pf.onclick = () => { closeMate(); import('./public-profile.js').then(x => x.openPublicProfile(i ? m.name : nick())); }; el.append(pf);
  if (partyId && i && canLead()) { const k = btn('l2-btn red', '請出隊伍'); k.onclick = () => { closeMate(); api.kickMember(m.id); }; el.append(k); }
  squad.append(el); mate = { el, b, i };
  el.style.left = `${b.offsetLeft + (b.offsetWidth - el.offsetWidth) / 2}px`; el.style.top = `${Math.max(0, Math.min(b.offsetTop + (b.offsetHeight - el.offsetHeight) / 2, squad.offsetHeight - el.offsetHeight))}px`;
}
// 電腦隊友：補人前 10 秒一個一個出現（真正跟誰打以伺服器配到的為準），名字跟伺服器要
const BOT_NAMES = ['椅子', '小柚子', '排球菜鳥', '羅解', '晴天', '小胖', '摳PP', '米粒', '來一克', '咖啡', 'Jolin', '潔西卡', '布丁', 'Andy', '你多惠', '小雨', '熊大', '牛奶糖', '札克', 'Joe曼', '跳跳', '小魚', '來陰的', 'Thomas'];
function aiMate(k) {
  const r = aiReal?.seed === aiSeed ? aiReal.list[k] : null;
  if (r) return { id: `ai-${aiSeed}-${k}`, ai: true, name: r.name, look: aiLook(r.bid), rating: r.rating, tier: Number(r.placed) >= PLACEMENT_GAMES ? tierOf(r.rating) : null };
  const v = Math.max(0, Math.round((Number(rating.rating) || 500) + (((aiSeed * 9301 + k * 49297) % 233280) / 233280 - .5) * 600));
  return { id: `ai-${aiSeed}-${k}`, ai: true, name: BOT_NAMES[(aiSeed + k * 7) % BOT_NAMES.length], rating: v, tier: tierOf(v) };
}
function aiJoin(sec) {
  const on = searching(); if (on && !aiOn) { aiOn = true; aiSeed = Math.floor(Math.random() * 1e6); }
  const go = (Number(match.aiAt) || (mode === '6v6' && members.length >= 4 ? 90 : 60)) - 10, room = SIZE[mode] - Math.max(1, members.length), n = on && sec >= go ? Math.max(0, Math.min(room, sec - go + 1)) : 0;
  if (on && sec >= go - 5 && aiAsk !== aiSeed && room > 0) { aiAsk = aiSeed; window.VBPartyBridge?.send?.({ k: 'mm-mates', mode, n: room }); }
  if (!on) aiOn = false;
  if (n !== aiCount || on !== aiJoin.on) { aiCount = n; aiJoin.on = on; drawParty(); }
}
// 半身照：先放剪影；進大廳幾秒、電腦閒下來才用 3D 畫一次，畫好存在這台（不拖慢進大廳）。手機上電腦隊友只放剪影：快開打了，別再多載五個人的模型
const BODIES = 'po.bodies.v2', PX = phone ? 340 : 480; let bodies = {}, bodyReady = false; const waiting = new Map(), WHO = '<svg viewBox="0 0 100 100"><path d="M50 14c12 0 19 9 19 21 0 9-4 17-10 21 0 5 3 7 10 9 14 4 21 12 21 35H10c0-23 7-31 21-35 7-2 10-4 10-9-6-4-10-12-10-21 0-12 7-21 19-21z"/></svg>';
try { bodies = JSON.parse(localStorage.getItem(BODIES) || '{}') || {}; localStorage.removeItem('po.heads'); localStorage.removeItem('po.bodies.v1'); } catch { bodies = {}; }
function body3(bd, look, tj, mine, bot) {
  bd.innerHTML = WHO; if (!look || (bot && phone)) return; const key = look + '|' + JSON.stringify(mine ? wornForNet() : tj || 0), put = src => { const im = new Image(); im.alt = ''; im.src = src; bd.replaceChildren(im); };
  if (bodies[key]) return put(bodies[key]);
  waiting.set(bd, { key, look, tj, mine, put }); if (bodyReady) drawBodies();
}
let bodyBusy = false, touched = 0; addEventListener('pointerdown', () => { touched = performance.now(); }, { capture: true, passive: true });
async function drawBodies() {
  if (bodyBusy) return; bodyBusy = true;
  // 12-29 放慢 4 倍量到停 2 秒：玩家正在按、面板開著時先不拍（隊伍畫面要看，照拍）；soft＝在背景準備好再畫（js/character-panel.js 的 warmDraw）
  const calm = async () => { while (root.classList.contains('teaming') ? false : performance.now() - touched < 3000 || document.querySelector('dialog[open]')) await new Promise(r => setTimeout(r, 500)); };
  try {
    await calm();
    const [{ preview }, { wornFromNet }] = await Promise.all([import('./character-panel.js'), import('./appearance.js')]);
    while (waiting.size && !document.hidden) {
      await calm(); if (!waiting.size) break; const [bd, h] = waiting.entries().next().value; waiting.delete(bd); if (!bd.isConnected) continue;
      if (!bodies[h.key]) {
        const im = new Image(); await (await import('./gl-safe.js')).lane(() => preview(im, h.look, { w: PX, h: PX, bust: true, bg: 'clear', offscreen: true, soft: () => true, ...(h.mine ? {} : { jersey: wornFromNet(h.tj) || 'orange' }) }));
        if (!im.src) continue; await im.decode().catch(none);
        const c = document.createElement('canvas'); c.width = c.height = PX; c.getContext('2d').drawImage(im, 0, 0, PX, PX);
        const keys = Object.keys(bodies); while (keys.length > 8) delete bodies[keys.shift()];
        bodies[h.key] = c.toDataURL('image/webp', .85); save(BODIES, JSON.stringify(bodies));
      }
      h.put(bodies[h.key]);
    }
  } catch (e) { console.warn('[大廳半身照]', e); } finally { bodyBusy = false; }
}

// ── 右下聊天：大廳／房間（＝現在的隊伍）／球隊 ─────────────────────────
const CH = [['lobby', '大廳'], ['lfg', '揪團'], ['party', '房間'], ['team', '球隊']], tabs = mk('div', 'l2-ct'), box = $('messages'), form = $('chat'), input = $('message'), sel = () => form.querySelector('select');
tabs.setAttribute('role', 'tablist'); let ch = 'lobby'; const teamBox = mk('div', 'l2-team'); teamBox.setAttribute('role', 'log');
for (const [k, name] of CH) { const b = btn('', name); b.dataset.ch = k; b.setAttribute('role', 'tab'); b.append(mk('i', 'l2-dot')); b.lastChild.hidden = true; b.onclick = e => { e.stopPropagation(); setCh(k); if (small()) setBig(true); }; tabs.append(b); }
const hint = mk('p', 'l2-hint'), cx = btn('l2-cx'); cx.innerHTML = phone ? svg('x') : '<svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg>'; cx.setAttribute('aria-label', phone ? '收起來' : '展開聊天'); cx.onclick = e => { e.stopPropagation(); setBig(!chat.classList.contains('big')); };
const small = () => phone || de.classList.contains('kit-on') || root.classList.contains('teaming');   // 這時聊天平常只有一句
const body = mk('div', 'l2-cb'); body.append(box, teamBox, hint); chat.append(tabs, body, form, cx); chat.dataset.g = 'chat';
input.placeholder = phone ? '輸入訊息' : '按 Enter 打字'; form.querySelector('button.orange').innerHTML = svg('send'); form.querySelector('button.orange').setAttribute('aria-label', '送出');
const inParty = () => !!partyId && members.length > 1;
let btm = 0; const bottom = () => { btm ||= requestAnimationFrame(() => { btm = 0; for (const x of [box, teamBox]) if (x.offsetParent) x.scrollTop = x.scrollHeight; }); };   // 一格只捲一次：剛打開時一則一則捲會一直重算版面（12-29 停 0.15 秒）
function setCh(k) {
  ch = k; chat.dataset.ch = k; tabs.querySelectorAll('button').forEach(b => { const on = b.dataset.ch === k; b.setAttribute('aria-selected', String(on)); if (on) b.lastChild.hidden = true; });
  const s = sel(); if (s) s.value = k === 'party' && inParty() ? 'party' : 'lobby';
  const no = k === 'party' ? !inParty() && '跟隊友組隊後，可以在這裡聊天' : k === 'team' && team.on === false && '加入球隊後，可以在這裡聊天'; hint.textContent = no || ''; hint.hidden = !no; input.disabled = !!no;
  if (k === 'team') pullTeam(); drawPosts(); bottom(); last();
}
// 揪團自己一頁（12-24 使用者「揪團的訊息要單獨一個，有未讀的新訊息就會跳紅色圈」）：過期（10 分鐘）的不顯示；看過哪一則記在裝置，自己發的不算未讀
let lfgRead = +read('po.lfg.read', 0) || 0;
function drawPosts() {
  let open = 0, newest = 0; for (const p of box.querySelectorAll('p.lfg')) { const at = +p.dataset.at || 0; p.hidden = Date.now() - at >= 600e3; if (p.hidden) continue; open++; if (!p.dataset.mine) newest = Math.max(newest, at); }
  if (ch === 'lfg') { if (newest > lfgRead && !document.hidden) save('po.lfg.read', String(lfgRead = newest)); hint.textContent = open ? '' : '現在沒有人揪團'; hint.hidden = !!open; }
  tabs.querySelector('[data-ch=lfg]').lastChild.hidden = newest <= lfgRead;
}
setInterval(() => { if (!document.hidden) { drawPosts(); last(); } }, 15e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) drawPosts(); });
const kindOf = p => (p.classList.contains('lfg') ? 'lfg' : p.classList.contains('party') ? 'party' : 'lobby');
const mark = k => { if (k !== ch) tabs.querySelector(`[data-ch=${k}]`).lastChild.hidden = false; last(); };
const lastLine = mk('p', 'l2-last'); body.append(lastLine);
function last() { const src = ch === 'team' ? teamBox.lastElementChild : [...box.children].filter(p => p.classList.contains('chat-line') && !p.hidden && kindOf(p) === ch).pop() || (ch === 'lobby' ? box.querySelector('p.gm, p.notice') : null); lastLine.replaceChildren(...(src ? [...src.childNodes].filter(n => n.nodeName !== 'BUTTON').map(n => n.cloneNode(true)) : [])); if (!src && !hint.hidden) lastLine.textContent = hint.textContent; }
function setBig(on) { chat.classList.toggle('big', on); if (!phone) { cx.setAttribute('aria-expanded', String(on)); cx.setAttribute('aria-label', on ? '收起來' : '展開聊天'); } if (on) bottom(); else input.blur(); last(); }
chat.addEventListener('click', e => { if (small() && !chat.classList.contains('big') && !e.target.closest('button')) setBig(true); });
input.addEventListener('focus', () => { if (small() && !chat.classList.contains('big')) setBig(true); });   // 按 Enter 打字
if (!phone) addEventListener('vb-kit', e => { if (e.detail) setBig(false); });   // 開別的介面時先收起來，不蓋住剛打開的
document.addEventListener('pointerdown', e => { if (phone && chat.classList.contains('big') && !chat.contains(e.target)) setBig(false); }, true);
new MutationObserver(recs => { for (const r of recs) for (const n of r.addedNodes) if (n.classList?.contains('chat-line') && globalThis.VBIntro?.entered && chatLive && kindOf(n) !== 'lfg') mark(kindOf(n)); drawPosts(); bottom(); last(); }).observe(box, { childList: true });
new ResizeObserver(bottom).observe(body);   // 開介面時聊天縮成一行，要停在最新那句
let chatLive = false; setTimeout(() => { chatLive = true; }, 6000);   // 剛進來補的舊留言不算新訊息
form.addEventListener('submit', e => {
  if (ch === 'party' && !inParty()) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (ch !== 'team') { const s = sel(); if (s) s.value = ch; return; }   // 大廳、房間：js/lobby.js 送
  e.preventDefault(); e.stopImmediatePropagation(); const t = input.value.trim(); if (!t) return;
  input.value = ''; P.teamApi('say', t).then(() => pullTeam(true)).catch(x => { if (ch === 'team' && !input.value) input.value = t; toast(x?.message || '球隊聊天送出失敗'); });
}, true);
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeMate(); if (document.activeElement === input) input.blur(); setBig(false); return; }
  if (e.key === 'Enter' && !e.isComposing && !root.closest('[inert]') && !document.querySelector('dialog:modal') && !e.target.closest?.('input, textarea, select, button, [contenteditable]')) { e.preventDefault(); if (ch === 'lfg') setCh('lobby'); input.focus(); }
});
addEventListener('vb-party-message', e => { if (e.detail.k !== 'party') return; const now = !!e.detail.id && (e.detail.members || []).length > 1; if (now !== setCh.was) { setCh.was = now; queueMicrotask(() => setCh(now ? 'party' : ch === 'party' ? 'lobby' : ch)); } });
// 球隊聊天（跟比賽裡 js/room-chat.js 同一個頻道）：開著那頁 4 秒看一次、平常 90 秒，切到背景不讀
const team = { on: null, last: 0, busy: false, at: 0 };
async function pullTeam(force) {
  if (guest() || team.busy || document.hidden || (team.on === false && !force)) return; team.busy = true; team.at = Date.now();
  try {
    if (team.on === null) { team.on = !!await P.teamApi('mine'); if (!team.on) { if (ch === 'team') setCh('team'); return; } }
    const rows = await P.teamApi('chat', team.last), first = !team.last, mask = window.VBProfanity?.maskText || (s => s);
    for (const r of rows || []) {
      if (r.id <= team.last) continue; team.last = r.id; const mine = !!r.mine, p = mk('p', 'chat-line' + (mine ? ' self' : '')), b = mk('b', '', mine ? '你' : mask(r.name || '球友')); b.dataset.raw = '';
      const t = mk('span', '', mask(r.body || '')); t.dataset.raw = ''; p.append(b, t); teamBox.append(p); while (teamBox.children.length > 50) teamBox.firstChild.remove();
      if (!first && !mine) mark('team');
    }
    bottom(); last();
  } catch {} finally { team.busy = false; }
}
setInterval(() => { if (globalThis.VBIntro?.entered && Date.now() - team.at > (ch === 'team' ? 3900 : 89e3)) pullTeam(); }, 1000);
addEventListener('vb-team-change', () => { team.on = null; team.last = 0; teamBox.replaceChildren(); pullTeam(true); });

// ── 開始 ───────────────────────────────────────────────
document.body.dataset.lobbyPage = 'home';
if (DEMO) { members = Array.from({ length: Math.min(6, DEMO) }, (_, i) => ({ id: `demo-${i}`, name: i ? ['小晴', '阿哲', '小宇', 'Momo', '阿凱'][i - 1] : nick(), rating: 6480 - i * 650, tier: tierOf(6480 - i * 650), placed: 10, shields: 2 - i % 3, likes: 36 + i, isLeader: i === 0, look: myLookCode() })); rating = members[0]; myLikes = 36; partyId = 'demo'; }
drawMe(); drawParty(); drawRank(); drawJersey(); setCh('lobby'); sortTop();
// 訪客狀態變了（剛開網頁、帳號服務回來）：整個重畫一次
function drawGuest() {
  const g = guest(); arrange(); drawMe(); drawRank(); for (const k of ['room', 'cup']) if (g || S[k].classList.contains('lk')) sub(k, ''); sortTop(); side.querySelector('.l2-slk')?.remove(); if (g) side.append(mk('small', 'l2-slk', window.VBGuest.LOCK_TEXT));
  let c = chat.querySelector('.l2-gchat'); if (!g) { c?.remove(); return; }
  if (!c) { c = mk('span', 'l2-gchat'); const s = mk('small'); s.innerHTML = window.VBGuest.LOCK_ICON; s.append(mk('span', '', window.VBGuest.LOCK_TEXT)); c.append(mk('b', '', '聊天'), s); chat.append(c); }
}
if (guest()) drawGuest(); addEventListener('vb-guest', drawGuest);
addEventListener('vb-settings-change', () => { drawMe(); drawParty(); });
addEventListener('vb-look-change', () => { drawParty(); drawJersey(); });
addEventListener('vb-progress-change', () => { drawMe(); drawParty(); });
addEventListener('vb-shop-own', dots);
function entered() {
  if (guest()) { sortTop(); return; }   // 訪客不讀帳號資料
  drawMe(); drawParty(); P.loadProgress({ fresh: 5 * 60e3 }).then(drawMe, none); sortTop(); pullTeam(true);
  setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { bodyReady = true; drawBodies(); }), phone ? 6000 : 3000);
}
if (globalThis.VBIntro?.entered) entered(); else addEventListener('vb-lobby-enter', entered, { once: true });
installParty(api, { myLookCode, setMode });
// 小教室看完站位按「去配對」回來（js/tutorial.js 寫的 vb.next）：停在 6 對 6 那張卡
function nextUp() { let k; try { k = sessionStorage.getItem('vb.next'); sessionStorage.removeItem('vb.next'); } catch {} if (k !== '6v6' || guest() || searching() || partyId) return; setMode(k); pick = 'rank'; focus = k; joined = false; drawRank(true); }
nextUp(); addEventListener('pageshow', e => e.persisted && nextUp());
