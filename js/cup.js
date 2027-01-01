// 12-17 使用者「想要做一個招開比賽的介面 然後就是可以個人報名…要通知玩家在該時間上限若無該隊棄權…先試辦一個6打6真人的一場比賽」
//   12-17 使用者「應該是要多拉一個介面在球隊跟練習的中間」→ 大廳上方分頁列「練習」和「球隊」中間多一格「比賽」（要報名／要報到時亮紅點）
//   12-17 使用者「主要盃賽裡面會有類似春高這種賽程表 依據報名隊伍數量 然後每個隊伍可以點進去看參賽人員
//   如果是個人報名就以英文代號abcd 然後個人可以點進去加入隊伍 然後比賽主要介面上會可以選擇各個盃賽名稱,舉辦時間,報名隊伍數」
//   → 點「比賽」：盃賽清單（名稱、舉辦時間、報名隊伍數、狀態）→ 點一場：左邊春高那種兩邊往中間打的賽程表、右邊 A、B、C… 隊
//     → 點一隊看隊員、加入／換隊／退出；報到時間到了上面出現「報到」。
//   12-17 使用者「辦比賽的人可以收金幣 但同時他也要花金幣 然後會有辦比賽面板 要10等以上才可以辦比賽 5等才可以參加」
//   「辦比賽至少要三個人一起附屬才可以辦 所以主辦人會有三個」「主辦人如果有人退出 就全部費用還回去取消比賽」
//   → 清單上方「辦比賽」：填比賽＋另外兩位主辦的暱稱 → 籌備中（只有主辦看得到）→ 兩位在自己的比賽清單按同意 → 公開報名；
//     開辦費 1000 三人分攤；報名費 0～500 加入時付；任何主辦退出／拒絕就整場取消、全退。
//   資料在 Supabase（supabase/058_cups.sql）；抽籤、開房、帶人進場、記結果由台北伺服器做（server/shared/cup.mjs）。
//   省流量（12-17 使用者「這感覺會是一個很大的資料量 要盡量壓低」）：清單存在本機 3 分鐘（進大廳不重讀）；
//     視窗開著：清單每 60 秒、一場每 30 秒帶版本號檢查（沒變只回一行）；伺服器說「有更新」只在視窗開著才讀；到了報到開放／截止／開賽才再讀。
import { hasEmoji, EMOJI_NAME_MSG, badSlur, NAME_MSG } from './profanity.js';
import { podiumHtml, ensureCss as podiumCss, upgrade3d } from './cup-podium.js';   // 12-20 頒獎畫面
import { PRE, THIRD, STALE, podiumOf, matchLabel, matchAt, allMatches, drawBracket, realFormat, groupCount, roundName, alive, nextOf, readyAt, forecast, lastActivity, bestOf, planRows, isDone } from './cup-rules.js';   // 12-24 賽程規則：跟台北共用一份
import * as FX from './cup-flex.js';   // 12-24 休息、改天、循環／分組、主辦現場面板（supabase/081）
const CLOSE_MIN = 5, seatN = (c) => ([2, 4].includes(c?.size) ? c.size : 6), vsText = (c) => `${seatN(c)} 對 ${seatN(c)}`;   // seatN＝上場人數（12-30 主辦選 2、4、6 人制，supabase/097；沒有這一欄＝6）
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const L = (i) => String.fromCharCode(65 + i);   // 0 → A
// 12-22 使用者「用球隊名義報名、替補球員 要做 然後還有每隊可以報7-8個這種功能 然後如果前面報的人沒報到就會再開賽前遞補上去後面的人」（supabase/071）
//   cap＝一隊最多幾人（6～8，舊的比賽 6）；球隊賽（mode＝team）寫球隊名字，個人賽寫「A 隊」
const cupCap = (c) => { const n = seatN(c); return Math.max(n, Math.min(n + 2, c?.roster | 0 || n)); };
const isTeamCup = (c) => c?.mode === 'team';
const TN = (c, t) => { const n = c?.squads?.find?.((s) => s.t === t)?.name || (c?.cap && c.cap.slot === t ? c.cap.name : ''); return n ? esc(n) : `${L(t)} 隊`; };
const tnMap = (c) => new Map((c?.squads || []).map((s) => [s.t, s.name]));
// 這隊誰上場、誰替補：報到截止前照順序（前幾位上場、後面替補，6 對 6 就是前 6 位）；抽籤後照「有報到的前幾位」（台北 server/shared/cup.mjs lineup）
function roles(c, names) {
  const drawn = !!c.bracket?.rounds; let k = 0; const N = seatN(c);
  return names.map((x) => { if (drawn) { if (!x.checked) return 'no'; return k++ < N ? 'on' : 'sub'; } return k++ < N ? 'on' : 'sub'; });
}
// 我是不是替補（抽籤後）
function myBench(c) { const me = c?.me; if (!me || !c.bracket?.rounds) return false; const ns = teamsOf(c).get(me.team) || [], r = roles(c, ns), i = ns.findIndex((x) => x.me); return i >= 0 && r[i] === 'sub'; }
let cups = [], cur = null, view = 'list', roster = null, armed = '', skew = 0, dlg = null, tab = null, openTimer = 0, edgeTimer = 0, busy = false, msg = '';
let pick = null;   // 12-22 球隊報名勾人：{ team 球隊名, slot, members: [{ u, name, lv, role, pick, other }], sel: [帳號…照勾的順序] }

let trying = null;   // 測試站「盃賽試看」（js/cup-demo.js）：{ api, watch }，全部用假資料，不讀寫資料庫、不存本機
async function api(op, id, arg) {
  if (trying) return trying.api(op, id, arg);
  if (globalThis.__vbCupApi) return globalThis.__vbCupApi(op, id, arg);   // 開發預覽用的假資料
  const { authMode, getAccountService } = await import('./auth.js');
  if (authMode() !== 'account') return null;
  const s = await getAccountService(); if (!s || !(await s.signedIn()) || !s.cup) return null;
  return s.cup(op, id, arg);
}
const now = () => Date.now() + skew;
const t = (c, k) => Date.parse(c[k]);
const checkinAt = (c) => t(c, 'starts_at') - c.checkin_min * 60e3, closeAt = (c) => t(c, 'starts_at') - CLOSE_MIN * 60e3;
const hm = (ms) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const day = (ms) => { const d = new Date(ms), w = '日一二三四五六'[d.getDay()]; return `${d.getMonth() + 1}/${d.getDate()}（${w}）${hm(ms)}`; };
const fmt = (c) => `${c.score_to} 分・${c.best_of === 1 ? '一局' : c.best_of === 3 ? '三局兩勝' : '五局三勝'}`;
const live = (c) => ['draft', 'open', 'drawn', 'playing'].includes(c.status);
const coinsChanged = () => import('./progress.js').then((P) => P.loadProgress({ force: true })).catch(() => {});   // 付了／退了金幣：大廳金幣數字跟著變

// 現在玩家該做什麼（分頁紅點）
function todo(c) {
  if (c && c.status === 'draft' && c.host === 'ask') return 'host';
  if (c && (c.host === 'lead' || c.host === 'co') && asking(c)) return 'ask';   // 12-25 等我（主辦）決定
  if (c && c.status === 'playing' && Date.now() - (askRoom.get(c.id) || 0) < 150e3) return 'ask';   // 比賽房等不到人、等我決定（台北 15～60 秒送一次，沒再送就是處理好了）
  if (!c || c.status !== 'open') return '';
  const n = now(), me = c.me;
  if (!me) return n < t(c, 'signup_until') ? 'join' : '';
  if (!me.checked && n >= checkinAt(c) && canCheck(c, n)) return 'checkin';
  return '';
}
// 12-19 開賽 5 小時還沒打完＝中斷（台北會取消退費；台北還沒處理到之前畫面先當中斷，不再叫人進等候室）
//   12-24 可以分好幾天打 → 該打的時間過了 5 小時都沒動靜才算（跟台北同一條）；清單沒帶賽程表，分天打的多等一天
const stale = (c) => (c.status === 'drawn' || c.status === 'playing') && now() - lastActivity(c, c.bracket) > STALE + (c.bracket || !c.format ? 0 : 24 * 3600e3);
// 12-25 使用者「時間逾時沒到不要直接取消比賽」「讓主辦處理 讓主辦決定」：報到截止了還沒抽籤（台北 20 秒內會抽）＝有隊人數不夠，等主辦按
const askRoom = new Map(), askGame = new Map(), askPop = new Set(); let askDot = 0;   // askRoom＝比賽房在等我決定的盃賽 → 最近一次通知的時間；askPop＝已經跳出來給我看過的（同一次不再跳）
const asked = new Set(); let askDrawn = false;   // asked＝台北說在等我決定的（不用等 20 秒）
const asking = (c, n = now()) => c.status === 'open' && !!c.hosts?.length && n >= closeAt(c) + (asked.has(`${c.id}:${closeAt(c)}`) ? 0 : 20e3)
  && (!c.teams || asked.has(`${c.id}:${closeAt(c)}`) || shortTeams(c).length > 0 || [...teamsOf(c).values()].filter((l) => l.length).length < 2);   // 人都夠（主辦按了現在開始）＝只是還沒輪到抽籤
const canCheck = (c, n) => n < closeAt(c) || (late && !!c.hosts?.length);
function statusText(c) {
  const n = now();
  if (stale(c)) return '已中斷';
  if (c.status === 'open') return n < t(c, 'signup_until') && n < checkinAt(c) ? '報名中' : n < closeAt(c) ? '報到中' : asking(c, n) ? '等主辦決定' : '抽籤中';
  return { draft: '籌備中', drawn: '已抽籤', playing: '比賽中', done: '已結束', cancelled: '已取消' }[c.status] || '';
}

// ---------- 賽程表（跟伺服器 server/shared/cup.mjs 同一套籤位） ----------
// 還沒抽籤：照目前報名的隊數畫一張空的（隊伍寫「?」）
// 12-24 循環、分組也畫得出來（分組的淘汰賽那半邊）
function blankBracket(n, c) {
  const br = drawBracket(Array.from({ length: n }, (_, i) => i), [], () => 0, { order: true, format: c?.format, third: c?.third, bo: c?.best_of });
  for (const { m } of allMatches(br)) { for (const k of ['a', 'b']) if (m[k] >= 0 && m[k] != null) m[k] = -2; }
  return br;
}

// 線條小圖示（介面不用 emoji，12-16 使用者「不要用emoji」）
const IC = {
  cal: '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3"/>',
  team: '<circle cx="6" cy="5.5" r="2.4"/><path d="M1.6 14c0-2.4 2-4 4.4-4s4.4 1.6 4.4 4M10.6 3.3a2.3 2.3 0 0 1 0 4.4M12 10.3c1.6.5 2.5 1.8 2.5 3.7"/>',
  user: '<circle cx="8" cy="5.5" r="2.6"/><path d="M3 14c0-2.7 2.2-4.4 5-4.4s5 1.7 5 4.4"/>',
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.6V8l2.4 1.5"/>',
  coin: '<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="3"/>',
  tro: '<path d="M5 2.2h6v3.6a3 3 0 0 1-6 0zM5 3.6H2.6a2.4 2.4 0 0 0 2.6 3M11 3.6h2.4a2.4 2.4 0 0 1-2.6 3M8 8.8v3M5.6 14h4.8M6.4 11.8h3.2"/>',
  ball: '<circle cx="8" cy="8" r="6"/><path d="M8 2c-1 3 0 6 3 8M2.3 6.5c3 .3 5.5-1 7-3.8M4 12.5c1.8-2.4 5-3.3 8.2-2.6"/>',
  up: '<path d="M8 13V3M4 7l4-4 4 4"/>',
};
const ic = (k) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${IC[k]}</svg>`;
// 每隊一個顏色（隊伍卡上面那條、賽程表隊名旁邊那條）
const TC = ['#E4572E', '#2E86DE', '#17A589', '#F2B134', '#8E5BD8', '#E84393', '#20B2C9', '#7FB33A'];
const tc = (i) => TC[((i % TC.length) + TC.length) % TC.length];
// 12-20 使用者「都要 看情況使用 主辦可選」：寫實獎盃兩種（3D 引擎做的金屬，圖檔在 assets/img/cup），主辦辦比賽時選；沒選＝大獎盃
// 12-31 前 4 名獎品（使用者「獎品是球衣」「前4名有」；supabase/099）：打完自動發，造型間就能穿
const GIFT = { tee2027: '前 4 名：2027 球衣' };
const giftHtml = (c, cls) => (GIFT[c.gift] ? `<span class="${cls}"><img src="assets/img/cup/gift-${c.gift}.webp" alt="">${GIFT[c.gift]}</span>` : '');
// 12-31 第 1～4 名獎金（使用者「第一名-第四名獎金還沒地方設欸」「整隊平分」；supabase/100）：一個名次一筆，那隊真的進場打過的人平分（2027-01-01 使用者「真的進場打過的人才發」，supabase/101；以前是有報到的人）；沒打季軍戰＝第 3、4 名並列、各拿一半
const cashOf = (c) => (Array.isArray(c.prize) && c.prize.length === 4 && c.prize.some((x) => x > 0) ? c.prize : null);
function cashText(c) { const p = cashOf(c); if (!p) return ''; const tie = !c.third && (c.bracket?.fmt || c.format || 'ko') !== 'rr'; return `第 1 名 ${p[0]}・第 2 名 ${p[1]}・${tie ? `第 3、4 名各 ${Math.floor((p[2] + p[3]) / 2)}` : `第 3 名 ${p[2]}・第 4 名 ${p[3]}`}（有進場的人平分）`; }
// 12-31 使用者「在比賽上面寫說明 例如報名未報到將由電腦代替操控」「並扣除些許信譽分數 -10」：報名前就看得到。扣幾分看資料庫（100 才有 noshow；沒貼之前不寫數字）
const minus = () => (creditNeed ? `扣信譽${noshow ? ` ${noshow} 分` : '分數'}` : '');
// 12-31「用最爛的電腦補 不足2人報到直接棄權」：報到截止不夠人的隊直接棄權（server/shared/cup.mjs）
const noshowText = (c) => `每隊至少 ${c.min_humans || 1} 人報到，不夠直接棄權；沒報到的位子由${cupCap(c) > seatN(c) ? '替補或' : ''}最弱電腦代打${creditNeed ? `，本人${minus()}` : ''}`;
const TROPHY = (c) => `assets/img/cup/trophy-${c?.trophy === 'ball' ? 'ball' : 'cup'}.webp`;
const scoreOf = FX.scoreText;

const isPhone = () => document.documentElement.classList.contains('m-touch');
const isLow = () => document.documentElement.classList.contains('m-touch') || innerHeight < 640;
// 畫成 SVG：左半邊往右打、右半邊往左打、中間決賽（像春高的組合表）；贏的線變橘色發光、輸的隊變淡；決賽上面一座獎盃
function bracketSvg(br, mine, best, o = {}) {
  const R = br.rounds.length, P = br.size, half = Math.max(1, P / 2), low = isLow(), fin = br.rounds[R - 1][0].st === 'done';   // 12-25 low＝畫面矮（手機橫放）：上下少留白，整張縮進去字才不會太小
  const rowH = low ? 38 : 44, labW = o.tn?.size ? 112 : 96, colW = (R > 3 ? 46 : 64) + (o.wide ? 26 : 0), gap = 170, top = low ? Math.max(40, (fin ? 156 : 120) - half * rowH / 2) : Math.max(44, 130 - half * rowH / 2) + 40;   // 12-20 上面多留給寫實獎盃   // 隊少的時候上面留空間給獎盃、冠軍
  const sideW = labW + Math.max(0, R - 1) * colW, W = sideW * 2 + gap, H = top + half * rowH + (low ? 24 : 40), mid = W / 2;
  const X = (left, x) => (left ? x : W - x);
  const leafY = (j) => top + ((j % half) + 0.5) * rowH;
  const ny = (r, i) => (r === 0 ? (leafY(i * 2) + leafY(i * 2 + 1)) / 2 : (ny(r - 1, i * 2) + ny(r - 1, i * 2 + 1)) / 2);
  const nx = (r) => labW + (r + 1) * colW;
  const lines = [], labels = [], notes = [], heads = [];
  const label = (tm, left, y, lose) => {
    if (tm == null) return;
    const x = left ? 2 : W - labW + 4, w = labW - 6, known = tm >= 0, sq = 32, sx = left ? x : x + w - sq;   // 12-20 隊伍牌：深色斜切牌＋外側隊色方塊大字母
    const plate = left ? `M${x} ${y - 16}h${w}l-8 32H${x}z` : `M${x + 8} ${y - 16}H${x + w}v32H${x}z`;
    const nm = known ? o.tn?.get?.(tm) : '', short = nm ? esc(nm.length > 4 ? nm.slice(0, 4) + '…' : nm) : '隊';   // 12-22 球隊賽：牌子上寫隊名前 4 個字
    labels.push(`<g class="bt${tm === mine ? ' me' : ''}${known ? '' : ' unk'}${lose ? ' lose' : ''}"${known ? ` data-team="${tm}" style="--tc:${tc(tm)}" role="button" tabindex="0" aria-label="${nm ? esc(nm) : L(tm) + ' 隊'}"` : ''}>`
      + `<path class="bg" d="${plate}"/>${known ? `<rect class="tcs" x="${sx}" y="${y - 16}" width="${sq}" height="32"/>` : ''}`
      + `<text class="tl" x="${sx + sq / 2}" y="${y + 7}" text-anchor="middle">${known ? L(tm) : '?'}</text>${known ? `<text class="tn" x="${left ? sx + sq + 10 : sx - 10}" y="${y + 5}" text-anchor="${left ? 'start' : 'end'}"${nm ? ' style="font-size:12px"' : ''}>${short}</text>` : ''}</g>`);
  };
  const head = (x, text, fin) => { const w = fin ? 76 : Math.min(76, colW - 4), small = w < 56 ? ' style="font-size:11px;letter-spacing:0"' : '';   // 欄窄（隊多）時標籤跟著窄，不疊在一起
    heads.push(`<g${fin ? ' class="cb-final"' : ''}><rect x="${x - w / 2}" y="4" width="${w}" height="24" rx="12"/><text x="${x}" y="21" text-anchor="middle"${small}>${text}</text></g>`); };
  const note = (m, x, y, anchor, r, i) => {
    if (m.st === 'play') notes.push(`<text class="cb-live" x="${x}" y="${y}" text-anchor="${anchor}">比賽中</text>`);
    else if (m.st === 'wait' && o.time && r != null) notes.push(`<text class="cb-wait" x="${x}" y="${y}" text-anchor="${anchor}">${o.time(r, i)}</text>`);   // 12-20「每場開始的時間怎麼訂」；12-24 照休息、改天、暫停算（js/cup-flex.js timeText）
    else if (m.st === 'done') { const s = scoreOf(m, typeof best === 'function' ? best(r) : best); if (s) notes.push(`<text class="cb-sc" x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`); }
  };
  // 前面幾輪（兩邊各自往中間）
  for (let r = 0; r < R - 1; r++) {
    const n = br.rounds[r].length;
    br.rounds[r].forEach((m, i) => {
      const left = i < n / 2, xn = nx(r), yn = ny(r, i);
      for (const k of [0, 1]) {
        let xc, yc, tm;
        if (r === 0) {
          tm = k ? m.b : m.a; if (tm == null) continue;
          const lose = m.st === 'done' && tm >= 0 && m.w !== tm;
          if (m.st === 'bye') { xc = labW; yc = yn; label(tm, left, yn); }
          else { xc = labW; yc = leafY(i * 2 + k); label(tm, left, yc, lose); }
        } else { xc = nx(r - 1); yc = ny(r - 1, i * 2 + k); tm = k ? m.b : m.a; }
        const won = m.st === 'done' && tm != null && tm >= 0 && m.w === tm;
        lines.push(`<path class="${won ? 'w' : ''}" d="M${X(left, xc)} ${yc}H${X(left, xn)}V${yn}"/>`);
      }
      if (m.st !== 'bye') note(m, X(left, xn + 6), yn - 8, left ? 'start' : 'end', r, i);
    });
    { const nm = roundName(r, R), h = nm === '預賽' && br.pre?.length ? '複賽' : nm; head(labW + (r + 0.5) * colW, h); head(W - labW - (r + 0.5) * colW, h); }
  }
  // 決賽
  const f = br.rounds[R - 1][0], yF = R === 1 ? leafY(0) : ny(R - 2, 0), done = f.st === 'done' && f.w >= 0;
  for (const k of [0, 1]) {
    const left = k === 0, tm = k ? f.b : f.a, xc = R === 1 ? labW : nx(R - 2);
    if (R === 1) label(tm, left, yF, done && tm >= 0 && f.w !== tm);
    const won = done && tm >= 0 && f.w === tm;
    lines.push(`<path class="${won ? 'w' : ''}" d="M${X(left, xc)} ${yF}H${mid}"/>`);
  }
  head(mid, '決賽', 1);
  const th = Math.min(150, yF - 40 - (done ? 56 : 14)), tw = th * 0.62, ty = yF - (done ? 56 : 14) - th;   // 寫實獎盃（打完下面放冠軍牌）
  heads.push(`<defs><radialGradient id="cb-glow"><stop offset="0" stop-color="#FFC94A" stop-opacity=".5"/><stop offset=".55" stop-color="#FFB81C" stop-opacity=".12"/><stop offset="1" stop-color="#FFB81C" stop-opacity="0"/></radialGradient></defs>`
    + `<ellipse cx="${mid}" cy="${ty + th * 0.5}" rx="${gap * 0.62}" ry="${th * 0.75}" fill="url(#cb-glow)"/>`
    + (o.trophy ? `<image class="cb-trimg${done ? '' : ' dim'}" href="${o.trophy}" x="${mid - tw / 2}" y="${ty}" width="${tw}" height="${th}" preserveAspectRatio="xMidYMax meet"/>` : `<g class="cb-tro${done ? '' : ' dim'}" transform="translate(${mid - 20} ${yF - 98}) scale(2.5)">${IC.tro}</g>`));
  if (done) {
    lines.push(`<path class="w" d="M${mid} ${yF}V${yF - 20}"/>`);
    const cn = o.tn?.get?.(f.w), cw = cn ? esc(cn.length > 8 ? cn.slice(0, 8) + '…' : cn) : `${L(f.w)} 隊`;
    labels.push(`<g class="bt champ${f.w === mine ? ' me' : ''}" data-team="${f.w}" role="button" tabindex="0" aria-label="冠軍 ${cw}"><rect class="bg" x="${mid - (cn ? 78 : 58)}" y="${yF - 52}" width="${cn ? 156 : 116}" height="32" rx="6"/>`
      + `<text x="${mid}" y="${yF - 30}" text-anchor="middle">冠軍 ${cw}</text></g>`);
  }
  note(f, mid, yF + 24, 'middle', R - 1, 0);
  if (o.third) { const y = H - (low ? 21 : 26); notes.push(`<text class="cb-3" x="${mid}" y="${y}" text-anchor="middle"><tspan>季軍戰</tspan><tspan class="t" dx="8">${o.third[2]}</tspan></text><text class="cb-3t" x="${mid}" y="${y + 17}" text-anchor="middle">${o.third[0]}<tspan class="v" dx="6">對</tspan><tspan dx="6"></tspan>${o.third[1]}</text>`); }   // 12-25 從賽程表下面一格搬進中間空的地方
  return `<svg class="cup-svg" viewBox="0 0 ${W} ${H}" style="max-width:${Math.round(W * 2.2)}px" role="img" aria-label="賽程表"><g class="cb-h">${heads.join('')}</g><g class="cb-l">${lines.join('')}</g>${notes.join('')}${labels.join('')}</svg>`;
}

// 只有兩隊（一場就是決賽）：畫成對戰卡（左隊 VS 右隊，上面獎盃）
function vsHtml(c, br, mine) {
  const f = br.rounds[0][0], pre = !c.bracket?.rounds, T = teamsOf(c), done = f.st === 'done' && f.w >= 0;
  const side = (k) => {
    let tm = k ? f.b : f.a; if (pre && c.max_teams === 2) tm = k;   // 只開兩隊：不用等抽籤就知道是 A 對 B
    if (tm == null || tm < 0) return '<div class="vs-t unk"><b>?</b><small>抽籤後決定</small></div>';
    const win = done && f.w === tm;
    return `<button type="button" class="vs-t${tm === mine ? ' me' : ''}${done ? (win ? ' win' : ' lose') : ''}" data-team="${tm}" style="--tc:${tc(tm)}">${win ? '<span class="crown">冠軍</span>' : ''}`
      + `<b>${L(tm)}</b><small>${TN(c, tm)}・${(T.get(tm) || []).length}/${cupCap(c)} 人</small></button>`;
  };
  const s = f.st === 'play' ? '<span class="live">比賽中</span>' : f.st === 'done' ? '' : `<span>${FX.timeText(c, br, { r: 0, i: 0, m: f, s: 0 }, forecast(c, br, now()), now())}</span>`;
  // 12-19 使用者「沒辦法看最終比分 好幾局又該如何顯示」：打完 → 中間「VS」換成最終比分大字（三局兩勝＝局數 2：1，一局＝分數 25：18），下面每局比分（贏的那邊亮）
  const big = done ? (f.ff ? '不戰' : scoreOf(f, c.best_of).replace(':', '：')) : 'VS';
  const sets = done && !f.ff && Array.isArray(f.log) && (c.best_of > 1 || f.log.length > 1)
    ? `<ol class="vs-sets">${f.log.map((x, k) => `<li><small>第 ${k + 1} 局</small><i class="${x[0] > x[1] ? 'w' : ''}">${x[0]}</i>：<i class="${x[1] > x[0] ? 'w' : ''}">${x[1]}</i></li>`).join('')}</ol>` : '';
  return `<div class="vs"><div class="vs-top"><img class="vs-trimg${done ? '' : ' dim'}" src="${TROPHY(c)}" alt="">FINAL</div>`
    + `<div class="vs-row">${side(0)}<div class="vs-mid${done ? ' fin' : ''}"><b>${big}</b>${done ? '<span>最終比分</span>' : ''}${s}${sets}</div>${side(1)}</div></div>`;
}

// ---------- 畫面 ----------
// 12-18 使用者「太陽春不好看 沒有像實際的盃賽網 可以參考實際的網站 然後做得更好看」「這整個面板都可以大一點」
//   → 面板幾乎全螢幕；清單像盃賽網（左邊日期方塊、名稱大字、下面一排線條小圖示）；賽程表加大、隊伍有顏色、決賽獎盃；兩隊的比賽畫成對戰卡
const CSS = `
#tab-cup:disabled { cursor: default; color: rgba(255,244,223,.6); } #tab-cup .cup-soon { margin-left: .25em; padding: .1em .35em; border-radius: .2em; background: rgba(16,23,35,.55); color: #FFF4DF; font-size: .58em; font-weight: 800; letter-spacing: 0; vertical-align: .15em; white-space: nowrap; }
#tab-cup .cup-dot { display: inline-block; width: 8px; height: 8px; margin-left: 5px; vertical-align: 3px; border-radius: 50%; background: #F2545B; box-shadow: 0 0 0 2px rgba(16,23,35,.6); animation: cup-blink 1.2s ease-in-out infinite; }
@keyframes cup-blink { 50% { opacity: .3; } }
#cup-panel { width: min(1440px, calc(100vw / var(--bz, 1) - 32px)); height: calc(100dvh / var(--bz, 1) - 32px); max-height: none; padding: 0; border: 2px solid #101723; border-radius: 10px; background: #0B1B3A; color: #FFF4DF;
  box-shadow: 8px 8px 0 rgba(16,23,35,.6); font: 16px/1.5 system-ui, sans-serif; overflow: hidden; }
#cup-panel[open] { display: flex; flex-direction: column; }
#cup-panel::backdrop { background: rgba(5,10,20,.7); }
#cup-panel header { flex: none; display: flex; align-items: center; gap: 12px; padding: 12px 18px; background: #FFB81C; color: #101723; }
#cup-panel header h2 { flex: 1; min-width: 0; margin: 0; font-size: 22px; font-weight: 900; color: #101723; -webkit-text-fill-color: #101723; background: none; text-shadow: none; letter-spacing: .04em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#cup-panel header button { flex: none; width: 38px; height: 38px; min-height: 0; padding: 0; border: 0; border-radius: 7px; background: #101723; color: #FFB81C; font: 900 19px/38px system-ui, sans-serif; cursor: pointer; }
#cup-panel header button[hidden] { display: none; }
#cup-panel .cup-in { flex: 1; min-height: 0; overflow: auto; padding: 16px 22px 22px; }
#cup-panel .cup-pod { margin: 0 0 14px; } html.m-touch #cup-panel .cup-pod { margin-bottom: 6px; }
#cup-panel .cup-empty { margin: 40px 0; text-align: center; color: #A9B6D1; }
#cup-panel .ic { display: inline-block; width: 1.05em; height: 1.05em; flex: none; vertical-align: -.16em; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
/* 清單 */
#cup-panel .cl-top { display: flex; align-items: center; gap: 12px; margin: 0 0 16px; } #cup-panel .cl-top span { font-size: 14px; color: #A9B6D1; }
#cup-panel .cl-top button { min-height: 44px; padding: 0 26px; border: 2px solid #101723; border-radius: 7px; font: 900 17px system-ui, sans-serif; cursor: pointer; }
#cup-panel .cl-sec { display: flex; align-items: center; gap: 12px; margin: 18px 0 10px; color: #A9B6D1; font-size: 14px; font-weight: 800; letter-spacing: .12em; }
#cup-panel .cl-sec::after { content: ''; flex: 1; height: 1px; background: rgba(255,244,223,.14); }
#cup-panel .cl-sec:first-of-type { margin-top: 0; }
#cup-panel .cl { position: relative; display: flex; align-items: center; gap: 18px; width: 100%; margin: 0 0 10px; padding: 12px 18px 12px 12px; border: 2px solid rgba(255,244,223,.1); border-radius: 9px;
  background: linear-gradient(90deg, rgba(255,244,223,.07), rgba(255,244,223,.025)); color: #FFF4DF; font: 700 15px/1.35 system-ui, sans-serif; text-align: left; cursor: pointer; overflow: hidden; transition: border-color .12s, transform .12s; }
#cup-panel .cl::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 5px; background: var(--sc, #6F7E9C); }
#cup-panel .cl:hover { border-color: #FFB81C; transform: translateX(3px); }
#cup-panel .cl.past { opacity: .62; } #cup-panel .cl.past:hover { opacity: 1; }
#cup-panel .cl-date { flex: none; display: flex; flex-direction: column; align-items: center; justify-content: center; width: 70px; height: 74px; margin-left: 4px; border-radius: 7px; background: #101723; line-height: 1.1; }
#cup-panel .cl-date small { font-size: 12px; color: #A9B6D1; font-weight: 800; } #cup-panel .cl-date b { font: 900 32px/1 system-ui, sans-serif; color: #FFF4DF; margin: 2px 0; }
#cup-panel .cl-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
#cup-panel .cl-name { display: flex; align-items: center; gap: 8px; min-width: 0; font: 900 21px/1.2 system-ui, sans-serif; color: #FFF4DF; }
#cup-panel .cl-name > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#cup-panel .cl:hover .cl-name { color: #FFB81C; }
#cup-panel .tag { flex: none; padding: 2px 8px; border-radius: 4px; background: #D8583A; color: #FFF4DF; font-size: 12px; font-weight: 900; } #cup-panel .tag.ask { background: #7A5BB5; }
#cup-panel .cl-meta { display: flex; flex-wrap: wrap; gap: 6px 20px; color: #C9D3E6; font-size: 14px; font-weight: 700; }
#cup-panel .cl-meta > span { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; } #cup-panel .cl-meta .gold { color: #FFB81C; }
#cup-panel .cl-st { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; min-width: 110px; }
#cup-panel .st { padding: 4px 12px; border-radius: 5px; font-size: 14px; font-weight: 900; background: var(--sc, rgba(255,244,223,.12)); color: #FFF4DF; white-space: nowrap; }
#cup-panel .st.live::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 6px; vertical-align: 1px; border-radius: 50%; background: #FFF4DF; animation: cup-blink 1s ease-in-out infinite; }
#cup-panel .cl-st small { color: #A9B6D1; font-size: 13px; font-weight: 700; white-space: nowrap; }
#cup-panel .cup-dot { display: inline-block; flex: none; width: 9px; height: 9px; border-radius: 50%; background: #F2545B; animation: cup-blink 1.2s ease-in-out infinite; }
#cup-panel .cup-hosts { font-size: 14px; color: #C9D3E6; }
#cup-panel .cd-about { margin: 0 0 10px; padding: 8px 12px; border-left: 3px solid var(--sun, #FFB81C); background: rgba(16,23,35,.72); color: #FFF4DF; font-size: 15px; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; }   /* 069 比賽說明 */
html.m-touch #cup-panel .cd-about { margin-bottom: 5px; padding: 4px 8px; font-size: 12px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
/* 辦比賽表單 */
#cup-panel .cup-form { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px 14px; align-content: start; max-width: 820px; margin: 0 auto; }
#cup-panel .cup-form .w2 { grid-column: span 2; } #cup-panel .cup-form .w4 { grid-column: 1 / -1; } #cup-panel .cup-form p.w2, #cup-panel .cup-form button.w2 { grid-column: 1 / -1; }
#cup-panel .cup-form label { display: flex; flex-direction: column; gap: 5px; margin: 0; font-size: 14px; color: #A9B6D1; }
#cup-panel .cup-form textarea { padding: 8px 12px; border: 0; border-radius: 0; background: rgba(16,23,35,.86); box-shadow: inset 0 -3px 0 rgba(255,184,28,.7); color: #FFF4DF; font: 700 15px/1.5 system-ui, sans-serif; resize: none; } #cup-panel .cup-form textarea::placeholder { color: rgba(255,244,223,.4); font-weight: 500; }
#cup-panel .cup-form input, #cup-panel .cup-form select { min-height: 42px; padding: 0 12px; border: 1px solid rgba(255,244,223,.25); border-radius: 6px; background: #10264d; color: #FFF4DF; font: 700 16px system-ui, sans-serif; }
#cup-panel .cup-form button { min-height: 48px; border: 2px solid #101723; border-radius: 7px; font: 900 17px system-ui, sans-serif; cursor: pointer; } #cup-panel .cup-form button:disabled { opacity: .5; cursor: default; }
#cup-panel .cup-note { margin: 0; font-size: 14px; color: #A9B6D1; }
/* 一場：上面的大標 */
#cup-panel .cd-hero { display: flex; flex-wrap: wrap; align-items: center; gap: 14px 22px; margin: 0 0 14px; padding: 16px 20px; border-radius: 10px;
  background: linear-gradient(110deg, #16326B 0%, #102654 55%, #0B1B3A 100%); border: 1px solid rgba(255,244,223,.12); }
#cup-panel .cd-when { display: flex; flex-direction: column; gap: 2px; padding-right: 22px; border-right: 1px solid rgba(255,244,223,.16); }
#cup-panel .cd-when b { font: 900 26px/1.15 system-ui, sans-serif; } #cup-panel .cd-when span { color: #FFB81C; font-size: 15px; font-weight: 800; }
#cup-panel .cd-info { flex: 1; min-width: 260px; display: flex; flex-direction: column; gap: 8px; }
#cup-panel .cup-facts { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
#cup-panel .cup-facts li { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border: 1px solid rgba(255,244,223,.22); border-radius: 5px; font-size: 14px; color: #DCE3F0; background: rgba(0,0,0,.15); }
#cup-panel .cup-facts li.gold { border-color: #FFB81C; color: #FFB81C; }
#cup-panel .cup-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 0 0 14px; padding: 10px 14px; border-radius: 8px; background: rgba(255,244,223,.07); }
#cup-panel .cup-state { flex: 1; min-width: 180px; font-size: 17px; font-weight: 800; }
#cup-panel .cup-bar button, #cup-panel .cup-ros button.go { min-height: 42px; padding: 0 22px; border: 2px solid #101723; border-radius: 7px; font: 900 16px system-ui, sans-serif; cursor: pointer; }
#cup-panel .b1 { background: #D8583A; color: #FFF4DF; } #cup-panel .b2 { background: #1B3366; color: #C9D3E6; }
#cup-panel .b0 { background: transparent; border-color: rgba(255,244,223,.25) !important; color: #A9B6D1; cursor: default !important; }
#cup-panel .cup-msg { margin: -4px 0 10px; color: #FF8A80; font-size: 14px; }
#cup-panel .cup-body { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 16px; align-items: start; }
#cup-panel .cup-br { min-width: 0; overflow-x: auto; padding: 14px 10px 10px; border-radius: 10px; background: radial-gradient(ellipse at 50% 30%, rgba(255,184,28,.08), transparent 60%), rgba(0,0,0,.22); border: 1px solid rgba(255,244,223,.08); }
#cup-panel .cup-svg { display: block; width: 100%; height: auto; min-width: 520px; margin: 0 auto; }
#cup-panel .cup-cap { margin: 8px 6px 0; font-size: 14px; color: #A9B6D1; text-align: center; }
/* 賽程表 */
#cup-panel .cb-h rect { fill: rgba(255,244,223,.08); } #cup-panel .cb-h text { fill: #A9B6D1; font: 800 13px system-ui, sans-serif; letter-spacing: .1em; }
#cup-panel .cb-h .cb-final rect { fill: #FFB81C; } #cup-panel .cb-h .cb-final text { fill: #101723; font-weight: 900; }
#cup-panel .cb-l path { fill: none; stroke: rgba(255,244,223,.3); stroke-width: 2.5; } #cup-panel .cb-l path.w { stroke: #F28C38; stroke-width: 4.5; filter: drop-shadow(0 0 4px rgba(242,140,56,.8)); }
#cup-panel .cb-sc { fill: #FFF4DF; font: 900 13px system-ui, sans-serif; } #cup-panel .cb-live { fill: #FF6B5C; font: 900 13px system-ui, sans-serif; }
#cup-panel .cb-tro { fill: none; stroke: #FFB81C; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; } #cup-panel .cb-tro.dim { stroke: rgba(255,184,28,.45); }
#cup-panel .bt rect.bg { fill: #1B3366; stroke: rgba(255,244,223,.28); stroke-width: 1.5; } #cup-panel .bt rect.tcs { fill: var(--tc); stroke: none; }
#cup-panel .bt text { fill: #FFF4DF; font: 900 16px system-ui, sans-serif; pointer-events: none; }
#cup-panel .bt[data-team] { cursor: pointer; } #cup-panel .bt[data-team]:hover rect.bg { stroke: #FFB81C; stroke-width: 2.5; }
#cup-panel .bt.me rect.bg { fill: #D8583A; } #cup-panel .bt.unk rect.bg { fill: rgba(255,244,223,.05); stroke-dasharray: 4 4; } #cup-panel .bt.unk text { fill: #6F7E9C; }
#cup-panel .bt.lose { opacity: .5; }
#cup-panel .bt.champ rect.bg { fill: #FFB81C; stroke: #101723; } #cup-panel .bt.champ text { fill: #101723; }
/* 兩隊：對戰卡 */
#cup-panel .vs { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 18px 10px 12px; }
#cup-panel .vs-top { display: flex; flex-direction: column; align-items: center; gap: 4px; color: #FFB81C; font: 900 18px system-ui, sans-serif; letter-spacing: .3em; }
#cup-panel .vs-top svg { width: 64px; height: 64px; }
#cup-panel .vs-row { display: flex; align-items: center; justify-content: center; gap: 28px; width: 100%; }
#cup-panel .vs-t { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: min(260px, 36%); min-height: 150px; padding: 14px; border: 2px solid rgba(255,244,223,.18); border-radius: 12px;
  background: linear-gradient(160deg, color-mix(in srgb, var(--tc) 38%, #102654), #0E2148 70%); color: #FFF4DF; font: 700 15px system-ui, sans-serif; cursor: pointer; overflow: hidden; }
#cup-panel .vs-t::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 6px; background: var(--tc); }
#cup-panel .vs-t:hover { border-color: #FFB81C; } #cup-panel .vs-t b { font: 900 56px/1 system-ui, sans-serif; } #cup-panel .vs-t small { color: #C9D3E6; font-size: 14px; }
#cup-panel .vs-t.me { border-color: #D8583A; box-shadow: 0 0 0 3px rgba(216,88,58,.45); } #cup-panel .vs-t.unk { cursor: default; border-style: dashed; background: rgba(255,244,223,.04); } #cup-panel .vs-t.unk b { color: #6F7E9C; }
#cup-panel .vs-t.win { border-color: #FFB81C; box-shadow: 0 0 22px rgba(255,184,28,.45); } #cup-panel .vs-t.lose { opacity: .55; }
#cup-panel .vs-t .crown { position: absolute; top: 12px; right: 12px; padding: 2px 8px; border-radius: 4px; background: #FFB81C; color: #101723; font-size: 13px; font-weight: 900; }
#cup-panel .vs-mid { display: flex; flex-direction: column; align-items: center; gap: 6px; }
#cup-panel .vs-mid b { font: italic 900 44px/1 system-ui, sans-serif; color: #FFB81C; letter-spacing: .04em; text-shadow: 3px 3px 0 #101723; }
#cup-panel .vs-mid.fin b { font-style: normal; font-variant-numeric: tabular-nums; color: #FFF4DF; } #cup-panel .vs-sets { display: flex; flex-direction: column; gap: 3px; margin: 6px 0 0; padding: 0; list-style: none; }
#cup-panel .vs-sets li { display: flex; align-items: baseline; gap: 6px; color: #8A93A8; font: 800 15px/1.2 system-ui, sans-serif; font-variant-numeric: tabular-nums; } #cup-panel .vs-sets li small { font-size: 12px; } #cup-panel .vs-sets i { font-style: normal; } #cup-panel .vs-sets i.w { color: #FFB81C; }
#cup-panel .vs-mid span { color: #C9D3E6; font-size: 15px; font-weight: 900; } #cup-panel .vs-mid span.live { color: #FF6B5C; }
/* 右邊：隊伍、名單 */
#cup-panel .cup-side h3 { margin: 0 0 8px; font-size: 15px; color: #A9B6D1; }
#cup-panel .ct-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }
#cup-panel .ct { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-height: 82px; padding: 10px 4px 6px; border: 2px solid rgba(255,244,223,.14); border-radius: 8px; background: rgba(255,244,223,.06); color: #FFF4DF; font: 700 13px/1.3 system-ui, sans-serif; cursor: pointer; overflow: hidden; }
#cup-panel .ct::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 4px; background: var(--tc); }
#cup-panel .ct:hover { border-color: #FFB81C; } #cup-panel .ct b { display: block; font: 900 30px/1.1 system-ui, sans-serif; }
#cup-panel .ct.me { background: #D8583A; border-color: #101723; } #cup-panel .ct.full { opacity: .78; } #cup-panel .ct.out { opacity: .42; }
#cup-panel .ct small { display: block; color: #C9D3E6; } #cup-panel .ct.me small { color: #FFF4DF; }
#cup-panel .cup-ros { padding: 12px; border: 2px solid #FFB81C; border-radius: 9px; background: #10264d; }
#cup-panel .cup-ros .rh { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; }
#cup-panel .cup-ros .rh button { width: 34px; height: 34px; min-height: 0; padding: 0; border: 0; border-radius: 6px; background: rgba(255,244,223,.12); color: #FFF4DF; font: 900 17px system-ui, sans-serif; cursor: pointer; }
#cup-panel .cup-ros .rh i { width: 14px; height: 14px; border-radius: 3px; background: var(--tc); } #cup-panel .cup-ros .rh b { font-size: 22px; } #cup-panel .cup-ros .rh span { color: #A9B6D1; font-size: 14px; }
#cup-panel .cup-ros ol { margin: 0 0 12px; padding: 0; list-style: none; }
#cup-panel .cup-ros li { display: flex; justify-content: space-between; gap: 6px; padding: 7px 10px; border-bottom: 1px solid rgba(255,244,223,.08); font-size: 15px; }
#cup-panel .cup-ros li.sl0 { color: #6F7E9C; } #cup-panel .cup-ros li.fk span { color: #A9B6D1; } #cup-panel .cup-ros li em { margin-left: 8px; padding: 1px 6px; border-radius: 4px; background: rgba(255,244,223,.1); color: #A9B6D1; font-size: 12px; font-style: normal; }
#cup-panel .fk-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } #cup-panel .fk-row button { flex: 1; min-height: 34px; border: 2px solid #101723; border-radius: 7px; font: 800 13px system-ui, sans-serif; cursor: pointer; } #cup-panel .cup-ros li i.no { color: #8A93A8; } #cup-panel .cup-ros li i { font-style: normal; font-size: 13px; color: #7FE0C9; } #cup-panel .cup-ros li.me { color: #FFB81C; font-weight: 900; }
#cup-panel .cup-ros button.go { width: 100%; }
/* 12-22 替補、球隊報名（supabase/071） */
#cup-panel small.sub { margin-left: 8px; padding: 1px 6px; border-radius: 4px; background: rgba(46,134,222,.35); color: #DCE9FF; font-size: 11px; font-weight: 900; }
#cup-panel .cup-ros li.sub span { color: #C9D3E6; } #cup-panel .ros-note { margin: 0 0 10px; color: #A9B6D1; font-size: 12px; line-height: 1.5; }
#cup-panel .ct.empty { opacity: .45; cursor: default; } #cup-panel .tc-bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 10px; }
#cup-panel .tc-bar button { flex: 1; min-height: 40px; padding: 0 16px; border: 2px solid #101723; border-radius: 7px; font: 900 15px system-ui, sans-serif; cursor: pointer; }
#cup-panel .pk-list { max-height: 46vh; overflow: auto; } #cup-panel .pk-list li { padding: 0; border: 0; }
#cup-panel .pk { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 40px; margin: 0 0 4px; padding: 6px 10px; border: 1px solid rgba(255,244,223,.14); border-radius: 7px; background: rgba(255,255,255,.04); color: #FFF4DF; font: 800 15px system-ui, sans-serif; text-align: left; cursor: pointer; }
#cup-panel .pk em { margin-left: 8px; padding: 1px 6px; border-radius: 4px; background: rgba(255,184,28,.2); color: #FFB81C; font-size: 11px; font-style: normal; }
#cup-panel .pk.on { background: rgba(255,184,28,.16); border-color: #FFB81C; } #cup-panel .pk:disabled { opacity: .45; cursor: default; }
#cup-panel .pk > b, #cup-panel .pk > small { margin-left: auto; } #cup-panel .pk small { color: #A9B6D1; font-size: 12px; }
#cup-panel .pk-n { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: #FFB81C; color: #101723; font: 900 14px system-ui, sans-serif; } #cup-panel .pk-n.off { background: none; box-shadow: inset 0 0 0 2px rgba(255,244,223,.3); }
#cup-panel .pk.on small { margin-left: 6px; }
html.m-touch #cup-panel .pk { min-height: 30px; padding: 3px 8px; font-size: 12px; } html.m-touch #cup-panel .pk-n { width: 20px; height: 20px; font-size: 11px; } html.m-touch #cup-panel .tc-bar button { min-height: 30px; font-size: 12px; } html.m-touch #cup-panel .ros-note { margin: 0 0 4px; font-size: 10px; }
/* 等候室／觀眾席 */
#cup-panel .wr { position: relative; display: flex; flex-direction: column; gap: 18px; min-height: 100%; padding: 6px 4px 4px; }
#cup-panel .wr::before { content: ''; position: absolute; inset: -16px -22px -22px; z-index: -1; pointer-events: none; background: radial-gradient(ellipse 60% 45% at 50% 22%, rgba(255,184,28,.16), transparent 70%), radial-gradient(ellipse 40% 60% at 10% 100%, rgba(46,134,222,.14), transparent 70%), radial-gradient(ellipse 40% 60% at 90% 100%, rgba(228,87,46,.14), transparent 70%); animation: wr-glow 6s ease-in-out infinite alternate; }
@keyframes wr-glow { to { opacity: .55; } }
#cup-panel .wr-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
#cup-panel .wr-tag { display: inline-flex; align-items: center; gap: 8px; padding: 5px 14px; border-radius: 6px; background: #D8583A; font-weight: 900; letter-spacing: .12em; }
#cup-panel .wr.w .wr-tag { background: #E5484D; } #cup-panel .wr-tag i { width: 9px; height: 9px; border-radius: 50%; background: #FFF4DF; animation: cup-blink 1s ease-in-out infinite; }
#cup-panel .wr-eye { display: inline-flex; align-items: center; gap: 7px; color: #C9D3E6; font-weight: 800; }
#cup-panel .wr-clock { display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
#cup-panel .wr-clock small { color: #A9B6D1; font-size: 15px; font-weight: 800; letter-spacing: .3em; }
#cup-panel .wr-clock b { font: 900 clamp(56px, 11vh, 104px)/1.05 system-ui, sans-serif; font-variant-numeric: tabular-nums; color: #FFF4DF; text-shadow: 0 0 28px rgba(255,184,28,.45), 4px 4px 0 #101723; letter-spacing: .04em; }
#cup-panel .wr-clock.go b { color: #FFB81C; animation: cup-blink 1s ease-in-out infinite; }
#cup-panel .wr-clock span { color: #FFB81C; font-size: 15px; font-weight: 800; }
#cup-panel .wr-live { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
#cup-panel .wr-live button { min-height: 46px; padding: 0 22px; border: 2px solid #101723; border-radius: 8px; font: 900 16px system-ui, sans-serif; cursor: pointer; }
#cup-panel .wr-vs { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: stretch; gap: 22px; max-width: 980px; width: 100%; margin: 0 auto; }
#cup-panel .wr-team { position: relative; padding: 16px 16px 12px; border: 2px solid rgba(255,244,223,.14); border-radius: 12px; background: linear-gradient(170deg, color-mix(in srgb, var(--tc, #6F7E9C) 26%, #102654), #0E2148 60%); overflow: hidden; }
#cup-panel .wr-team::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 6px; background: var(--tc, #6F7E9C); }
#cup-panel .wr-team.me { border-color: #D8583A; } #cup-panel .wr-team.unk { display: flex; flex-direction: column; align-items: center; justify-content: center; border-style: dashed; background: rgba(255,244,223,.04); color: #6F7E9C; }
#cup-panel .wr-team h4 { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font: 900 24px/1.2 system-ui, sans-serif; color: #FFF4DF; }
#cup-panel .wr-team h4 i { width: 16px; height: 16px; border-radius: 4px; background: var(--tc, #6F7E9C); } #cup-panel .wr-team h4 small { margin-left: auto; color: #A9B6D1; font-size: 14px; }
#cup-panel .wr-team ol { margin: 0; padding: 0; list-style: none; }
#cup-panel .wr-team li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; margin: 0 0 6px; border-radius: 7px; background: rgba(0,0,0,.18); color: #8A93A8; font-size: 16px; font-weight: 800; transition: background .3s, color .3s; }
#cup-panel .wr-team li.on { background: rgba(23,165,137,.22); color: #FFF4DF; box-shadow: inset 3px 0 0 #2BD9A8; }
#cup-panel .wr-team li.you { outline: 2px solid rgba(255,184,28,.5); } #cup-panel .wr-team li.none { justify-content: center; }
#cup-panel .wr-team li em { padding: 1px 8px; border-radius: 4px; background: #2BD9A8; color: #101723; font-size: 12px; font-style: normal; font-weight: 900; }
#cup-panel .wr-mid { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
#cup-panel .wr-mid b { font: italic 900 52px/1 system-ui, sans-serif; color: #FFB81C; text-shadow: 3px 3px 0 #101723; } #cup-panel .wr-mid small { color: #C9D3E6; font-weight: 900; letter-spacing: .2em; }
#cup-panel .wr-games { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
#cup-panel .wr-games span { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 8px; background: rgba(255,244,223,.08); font-weight: 900; }
#cup-panel .wr-games i { width: 12px; height: 12px; border-radius: 3px; background: var(--tc); }
#cup-panel .wr-ask { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 0 8px; } #cup-panel .wr-ask .cup-msg { flex-basis:100%; margin:0; }
#cup-panel .wr-foot { display: flex; justify-content: center; gap: 10px; margin-top: auto; }
#cup-panel .wr-chat { display: flex; flex-direction: column; gap: 6px; max-width: 980px; width: 100%; margin: 0 auto; padding: 10px 12px; border: 2px solid rgba(255,244,223,.14); border-radius: 10px; background: rgba(5,10,22,.55); }   /* 12-21 等候室隊內聊天 */
#cup-panel .wr-chat h5 { display: flex; align-items: baseline; gap: 10px; margin: 0; color: #FFF4DF; font: 900 15px system-ui, sans-serif; } #cup-panel .wr-chat h5 small { color: #A9B6D1; font-size: 12px; font-weight: 800; }
#cup-panel .wr-chat ol { display: flex; flex-direction: column; gap: 3px; height: 96px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
#cup-panel .wr-chat li { display: flex; gap: 8px; color: #DCE3F0; font-size: 14px; line-height: 1.35; } #cup-panel .wr-chat li b { flex: none; color: #8FC1F5; } #cup-panel .wr-chat li.me b { color: #FFB81C; } #cup-panel .wr-chat li span { min-width: 0; overflow-wrap: anywhere; }
#cup-panel .wr-chat li.none { color: #6F7E9C; }
#cup-panel .wr-chat form { display: flex; gap: 8px; } #cup-panel .wr-chat input { flex: 1; min-width: 0; min-height: 36px; padding: 0 10px; border: 2px solid rgba(255,244,223,.2); border-radius: 7px; background: #0B1B3A; color: #FFF4DF; font: 700 15px system-ui, sans-serif; }
#cup-panel .wr-chat button { min-height: 36px; padding: 0 18px; border: 2px solid #101723; border-radius: 7px; font: 900 14px system-ui, sans-serif; cursor: pointer; }
html.m-touch #cup-panel .wr-chat { gap: 4px; padding: 6px 8px; } html.m-touch #cup-panel .wr-chat ol { height: 54px; } html.m-touch #cup-panel .wr-chat li { font-size: 13px; }
#cup-onair { position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 12px); z-index: 2147482000; display: flex; align-items: center; gap: 12px; max-width: min(94vw, 860px); padding: 8px 10px 8px 8px; transform: translateX(-50%); border: 2px solid #101723; border-radius: 10px;
  background: #0E2148; color: #FFF4DF; box-shadow: 0 0 0 2px #FFB81C, 0 12px 30px rgba(0,0,0,.5); font: 800 15px system-ui, 'Noto Sans TC', sans-serif; animation: oa-in .45s cubic-bezier(.2,.8,.3,1.2) both; transition: opacity .45s, transform .45s; }   /* 12-21 盃賽開打直播橫幅 */
#cup-onair.out { opacity: 0; transform: translateX(-50%) translateY(-20px); }
#cup-onair .oa-tag { display: inline-flex; align-items: center; gap: 7px; flex: none; padding: 5px 10px; border-radius: 6px; background: #E5484D; font-weight: 900; letter-spacing: .1em; } #cup-onair .oa-tag i { width: 8px; height: 8px; border-radius: 50%; background: #FFF4DF; animation: cup-blink 1s ease-in-out infinite; }
#cup-onair .oa-txt { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; } #cup-onair .oa-txt b { color: #FFB81C; font-weight: 900; } #cup-onair .oa-txt small { color: #C9D3E6; font-size: 13px; font-weight: 900; }
#cup-onair .oa-txt i { display: inline-block; width: 11px; height: 11px; margin-right: 2px; border-radius: 3px; background: var(--tc); } #cup-onair .oa-txt em { color: #A9B6D1; font-style: normal; } #cup-onair .oa-txt u { text-decoration: none; font-weight: 900; }
#cup-onair button { flex: none; min-height: 34px; border: 2px solid #101723; border-radius: 7px; font: 900 15px system-ui, sans-serif; cursor: pointer; } #cup-onair .oa-go { padding: 0 20px; background: #FFB81C; color: #101723; } #cup-onair .oa-x { width: 34px; padding: 0; background: transparent; border-color: transparent; color: #A9B6D1; }
@keyframes oa-in { from { opacity: 0; transform: translateX(-50%) translateY(-30px); } to { opacity: 1; transform: translateX(-50%); } }
@media (prefers-reduced-motion: reduce) { #cup-onair, #cup-onair .oa-tag i { animation: none; } }
#cup-panel .wr-foot button { min-height: 42px; padding: 0 26px; border: 2px solid #101723; border-radius: 7px; font: 900 15px system-ui, sans-serif; cursor: pointer; }
html.m-touch #cup-panel .wr { gap: 8px; } html.m-touch #cup-panel .wr-clock b { font-size: 44px; } html.m-touch #cup-panel .wr-team { padding: 10px 10px 6px; } html.m-touch #cup-panel .wr-team li { padding: 4px 8px; margin-bottom: 3px; font-size: 14px; } html.m-touch #cup-panel .wr-team h4 { font-size: 18px; margin-bottom: 6px; }
html.m-touch #cup-panel { width: calc(100vw / var(--bz, 1) - 12px); height: calc(100dvh / var(--bz, 1) - 12px); font-size: 14px; }
html.m-touch #cup-panel header { padding: 6px 12px; } html.m-touch #cup-panel header h2 { font-size: 18px; }
html.m-touch #cup-panel .cup-in { padding: 8px 10px 10px; }
html.m-touch #cup-panel .cup-body { grid-template-columns: minmax(0, 1fr) 220px; gap: 8px; }
html.m-touch #cup-panel .cup-svg { min-width: 0; max-height: calc(100dvh - 170px); }   /* 手機橫放：整張賽程表看得到，不用上下捲 */
html.m-touch #cup-panel .cd-hero { margin-bottom: 6px; padding: 8px 12px; gap: 6px 14px; } html.m-touch #cup-panel .cd-when b { font-size: 18px; }
html.m-touch #cup-panel .cup-bar { margin-bottom: 6px; padding: 4px 8px; } html.m-touch #cup-panel .cup-state { font-size: 15px; }
html.m-touch #cup-panel .cl { padding: 8px 10px 8px 8px; gap: 10px; } html.m-touch #cup-panel .cl-date { width: 54px; height: 58px; } html.m-touch #cup-panel .cl-date b { font-size: 24px; }
html.m-touch #cup-panel .cl-name { font-size: 17px; } html.m-touch #cup-panel .cl-meta { font-size: 13px; gap: 4px 12px; }
html.m-touch #cup-panel .vs { padding: 4px; gap: 8px; } html.m-touch #cup-panel .vs-top svg { width: 40px; height: 40px; } html.m-touch #cup-panel .vs-t { min-height: 100px; } html.m-touch #cup-panel .vs-t b { font-size: 40px; }
/* 12-18 使用者（iPhone 橫放截圖）「面板太大」：手機整頁 600px 高、只放得下 327px → 每一區縮小，一個畫面看完不用捲 */
html.m-touch #cup-panel header { padding: 4px 8px; gap: 8px; } html.m-touch #cup-panel header h2 { font-size: 16px; } html.m-touch #cup-panel header button { width: 30px; height: 30px; font-size: 15px; line-height: 30px; }
html.m-touch #cup-panel .cup-in { padding: 6px 8px 8px; }
html.m-touch #cup-panel .cd-hero { flex-wrap: nowrap; gap: 10px; margin-bottom: 5px; padding: 5px 10px; }
html.m-touch #cup-panel .cd-when { flex: none; flex-direction: row; align-items: baseline; gap: 8px; padding-right: 10px; } html.m-touch #cup-panel .cd-when b { font-size: 15px; } html.m-touch #cup-panel .cd-when span { font-size: 12px; }
html.m-touch #cup-panel .cd-info { min-width: 0; } html.m-touch #cup-panel .cup-facts { flex-wrap: nowrap; gap: 4px; overflow-x: auto; scrollbar-width: none; } html.m-touch #cup-panel .cup-facts li { flex: none; padding: 1px 6px; font-size: 11px; gap: 4px; } html.m-touch #cup-panel .cup-hosts { display: none; }
html.m-touch #cup-panel .cup-bar { margin-bottom: 5px; padding: 3px 6px; gap: 6px; } html.m-touch #cup-panel .cup-state { min-width: 0; font-size: 13px; }
html.m-touch #cup-panel .cup-bar button, html.m-touch #cup-panel .cup-ros button.go { min-height: 30px; padding: 0 12px; font-size: 13px; }
html.m-touch #cup-panel .cup-msg { margin: 0 0 4px; font-size: 12px; }
html.m-touch #cup-panel .cup-body { grid-template-columns: minmax(0, 1fr) 230px; gap: 6px; }
html.m-touch #cup-panel .vs { padding: 2px; gap: 6px; } html.m-touch #cup-panel .vs-top { font-size: 12px; gap: 0; } html.m-touch #cup-panel .vs-top svg { width: 26px; height: 26px; }
html.m-touch #cup-panel .vs-row { gap: 12px; } html.m-touch #cup-panel .vs-t { min-height: 70px; padding: 8px 6px 6px; gap: 2px; } html.m-touch #cup-panel .vs-t b { font-size: 30px; } html.m-touch #cup-panel .vs-t small { font-size: 11px; }
html.m-touch #cup-panel .vs-mid b { font-size: 26px; } html.m-touch #cup-panel .vs-mid span { font-size: 12px; }
html.m-touch #cup-panel .ct-grid { grid-template-columns: repeat(auto-fill, minmax(64px, 1fr)); gap: 5px; } html.m-touch #cup-panel .ct { min-height: 50px; padding: 6px 2px 3px; font-size: 11px; } html.m-touch #cup-panel .ct b { font-size: 20px; }
html.m-touch #cup-panel .cup-ros { padding: 5px 7px; border-width: 1.5px; } html.m-touch #cup-panel .cup-ros .rh { margin: 0 0 3px; gap: 6px; } html.m-touch #cup-panel .cup-ros .rh button { width: 24px; height: 24px; font-size: 13px; } html.m-touch #cup-panel .cup-ros .rh b { font-size: 15px; } html.m-touch #cup-panel .cup-ros .rh span { font-size: 12px; }
html.m-touch #cup-panel .cup-ros ol { margin: 0 0 5px; } html.m-touch #cup-panel .cup-ros li { padding: 2px 6px; font-size: 12px; line-height: 1.3; } html.m-touch #cup-panel .cup-ros li em { margin-left: 4px; padding: 0 4px; font-size: 10px; }
html.m-touch #cup-panel .fk-row { gap: 4px; margin-top: 4px; } html.m-touch #cup-panel .fk-row button { min-height: 26px; font-size: 11px; }
/* 12-19 使用者 iPhone 橫放等候室截圖：第 6 個人被切掉 → 手機等候室再縮（倒數、名單一列 20px） */
html.m-touch #cup-panel .wr { gap: 4px; padding: 0; } html.m-touch #cup-panel .wr-tag { padding: 2px 8px; font-size: 12px; } html.m-touch #cup-panel .wr-eye { font-size: 12px; }
html.m-touch #cup-panel .wr-clock small { font-size: 11px; } html.m-touch #cup-panel .wr-clock b { font-size: 30px; } html.m-touch #cup-panel .wr-clock span { font-size: 12px; }
html.m-touch #cup-panel .wr-vs { gap: 8px; } html.m-touch #cup-panel .wr-mid b { font-size: 28px; } html.m-touch #cup-panel .wr-team { padding: 6px 8px 4px; border-width: 1.5px; } html.m-touch #cup-panel .wr-team::before { height: 4px; }
html.m-touch #cup-panel .wr-team h4 { margin: 0 0 4px; font-size: 14px; gap: 6px; } html.m-touch #cup-panel .wr-team h4 i { width: 10px; height: 10px; } html.m-touch #cup-panel .wr-team h4 small { font-size: 11px; }
html.m-touch #cup-panel .wr-team li { padding: 1px 6px; margin: 0 0 2px; font-size: 12px; line-height: 1.4; } html.m-touch #cup-panel .wr-team li em { padding: 0 5px; font-size: 10px; }
html.m-touch #cup-panel .wr-foot button { min-height: 30px; padding: 6px 18px !important; font-size: 13px !important; }   /* 手機大廳的 .b1 有自己的大按鈕樣式（padding 14px 40px、18px） */
@media (max-width: 720px) { #cup-panel .cup-body { grid-template-columns: 1fr; } #cup-panel .cl-st small { display: none; } #cup-panel .cl-st { min-width: 0; } }
/* ===== 12-20 整頁比賽（使用者「我不想要是像設定一樣左邊側拉出來的感覺 我想要他自己是完整頁面」「比賽感覺沒有比較盛重的感覺」）=====
   電腦：蓋過大廳共用的「左邊滑出＋斜切」→ 整個畫面；背景＝遊戲裡有觀眾、燈光的體育館（assets/img/cup/arena.jpg），上面打一道光；寫實獎盃（主辦選） */
html body dialog#cup-panel { --ink:#101723; --sun:#FFB81C; --clay:#D8583A; --teal:#1E9489; --cream:#FFF4DF;
  background:radial-gradient(ellipse 60% 50% at 50% 0%, rgba(255,200,90,.24), transparent 70%), linear-gradient(180deg, rgba(5,8,15,.6), rgba(5,8,15,.38) 40%, rgba(5,8,15,.92)), url(assets/img/cup/arena.jpg) center 35% / cover #05080f !important; }
html body dialog#cup-panel:not([data-view="list"]) { background:radial-gradient(ellipse 60% 50% at 50% 0%, rgba(255,200,90,.18), transparent 70%), linear-gradient(180deg, rgba(5,8,15,.82), rgba(5,8,15,.66) 40%, rgba(5,8,15,.95)), url(assets/img/cup/arena.jpg) center 35% / cover #05080f !important; }
html body dialog#cup-panel::backdrop { background:#05080f !important; }
html:not(.m-touch) body dialog#cup-panel { inset:0 !important; width:calc(100vw / var(--bz, 1)) !important; max-width:none !important; height:calc(100dvh / var(--bz, 1)) !important; clip-path:none !important; padding:24px 44px 22px !important; }
html:not(.m-touch) body dialog#cup-panel[open] { animation:cupPageIn .3s ease-out; }
@keyframes cupPageIn { from { opacity:0; transform:scale(1.025); } }
#cup-panel[data-view="list"] > header h2::after { content:'TOURNAMENT'; margin-left:16px; font:400 15px/1 Anton, sans-serif; letter-spacing:.34em; color:var(--sun); -webkit-text-fill-color:var(--sun); text-shadow:none; vertical-align:.5em; }
#cup-panel[data-view="list"] .cup-in { overflow:hidden; padding:4px 0 0; }
/* 清單：左大卡＋右邊其他場 */
#cup-panel .cpl { display:grid; grid-template-columns:minmax(0, 1.35fr) minmax(0, 1fr); gap:28px; height:100%; min-height:0; }
#cup-panel .cpl.cpl-none { grid-template-columns:minmax(0, 1fr); } #cup-panel .cph.cph-none { cursor:default; } #cup-panel .cph.cph-none .cph-tro { filter:grayscale(1) brightness(.55); opacity:.7; }
#cup-panel .cph { position:relative; display:flex; flex-direction:column; align-items:flex-start; justify-content:flex-end; gap:0; min-height:0; padding:30px 34px; border:0; overflow:hidden; text-align:left; color:var(--cream); cursor:pointer;
  background:linear-gradient(115deg, rgba(11,27,58,.95) 0%, rgba(11,27,58,.84) 55%, rgba(216,88,58,.5) 100%); clip-path:polygon(0 0, 100% 0, 100% calc(100% - 26px), calc(100% - 26px) 100%, 0 100%); box-shadow:inset 0 0 0 2px rgba(242,193,78,.55); font:inherit; transition:box-shadow .15s; }
#cup-panel .cph:hover { box-shadow:inset 0 0 0 3px var(--sun); }
#cup-panel .cph-tro { position:absolute; right:clamp(18px, 4%, 60px); top:clamp(12px, 5%, 40px); height:min(62%, 420px); width:auto; filter:drop-shadow(0 0 36px rgba(255,190,70,.5)); pointer-events:none; transition:transform .3s; }
#cup-panel .cph:hover .cph-tro { transform:translateY(-6px) scale(1.02); }
#cup-panel .cph-tags { position:relative; display:flex; align-items:center; gap:10px; }
#cup-panel .cph .st { padding:7px 14px; border-radius:0; font-size:16px; clip-path:polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
#cup-panel .cph .st.live { background:#E23B3B; }
#cup-panel .cph .tag { padding:5px 10px; border-radius:0; font-size:14px; }
#cup-panel .cph-when { position:relative; margin-top:14px; font:400 22px/1 Anton, 'Noto Sans TC', sans-serif; letter-spacing:.05em; color:var(--sun); }
#cup-panel .cph-when small { margin-left:12px; font:800 14px 'Noto Sans TC', sans-serif; color:rgba(255,244,223,.75); letter-spacing:0; }
#cup-panel .cph-name { position:relative; max-width:100%; margin:10px 0 4px; font:900 clamp(34px, 3.6vw, 56px)/1.08 'Noto Sans TC', sans-serif; text-shadow:3px 3px 0 var(--clay), 0 6px 24px rgba(0,0,0,.5); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
#cup-panel .cph-about { position:relative; display:-webkit-box; max-width:100%; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; color:#E6EBF5; font-size:15px; line-height:1.5; text-align:left; }
html.m-touch #cup-panel .cph-about { -webkit-line-clamp:1; font-size:12px; }
#cup-panel .cph-chips { position:relative; display:flex; flex-wrap:wrap; gap:8px; margin:12px 0 14px; }
#cup-panel .cph-chips span { padding:5px 12px; background:rgba(255,244,223,.1); border-left:3px solid var(--sun); font-weight:800; font-size:14px; }
#cup-panel .cph-prize { position:relative; display:flex; align-items:center; gap:8px; margin-bottom:18px; color:#F2C14E; font-weight:900; font-size:16px; }
#cup-panel .cph-gift { margin-top:-8px; } #cup-panel .cph-gift img { height:104px; width:auto; } #cup-panel .cph .cph-cash { margin-top:-8px; max-width:60%; box-sizing:border-box; line-height:1.3; white-space:normal; overflow-wrap:anywhere; } #cup-panel .cup-ns { margin:0; color:#FFD9A0; font-size:14px; font-weight:700; line-height:1.4; } html.m-touch #cup-panel .cup-ns { font-size:11.5px; line-height:1.3; }
#cup-panel .cup-form.cup-form .cup-cash { grid-column:1 / -1; display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:6px 14px; margin:0; padding:0; border:0; min-width:0; } #cup-panel .cup-cash legend { padding:0 0 4px; font-size:14px; color:#A9B6D1; } html.m-touch #cup-panel .cup-cash legend { padding-bottom:1px; font-size:11px; } html.m-touch #cup-panel .cph .cph-cash { margin-top:-4px; }
html.m-touch #cup-panel .cph-gift { margin-top:-4px; } html.m-touch #cup-panel .cph-gift img { height:66px; }
#cup-panel .cph-go { position:relative; padding:13px 34px; background:var(--sun); color:var(--ink); font-weight:900; font-size:19px; letter-spacing:.08em; clip-path:polygon(13px 0, 100% 0, calc(100% - 13px) 100%, 0 100%); box-shadow:0 0 30px rgba(255,184,28,.45); }
#cup-panel .cpl-side { min-height:0; overflow-y:auto; scrollbar-width:thin; padding-right:4px; }
#cup-panel .cpl-side .cl-top { margin-bottom:12px; }
#cup-panel .cpl-side .cl-sec { color:rgba(255,244,223,.85); font-weight:900; }
#cup-panel .cpl-side .cl-sec::after { height:2px; background:linear-gradient(90deg, rgba(255,244,223,.35), transparent); }
#cup-panel .cpl-side .cl { gap:14px; padding:0 16px 0 0; border:0; border-radius:0; background:rgba(16,23,35,.84); clip-path:polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); align-items:stretch; }
#cup-panel .cpl-side .cl::before { display:none; }
#cup-panel .cpl-side .cl:hover { transform:translateX(4px); box-shadow:inset 0 0 0 2px var(--sun); }
#cup-panel .cpl-side .cl-date { width:76px; height:auto; min-height:72px; margin:0; border-radius:0; background:var(--sc, var(--teal)); }
#cup-panel .cpl-side .cl-date b { font:400 32px/1 Anton, sans-serif; } #cup-panel .cpl-side .cl-date small { color:rgba(255,244,223,.85); }
#cup-panel .cpl-side .cl-main { justify-content:center; gap:4px; padding:10px 0; }
#cup-panel .cpl-side .cl-name { font-size:19px; } #cup-panel .cpl-side .cl-meta { gap:4px 14px; font-size:13px; } #cup-panel .cpl-side .cl-meta > span:nth-child(n+4) { display:none; }
#cup-panel .cpl-side .cl-st { justify-content:center; min-width:0; } #cup-panel .cpl-side .st { border-radius:0; }
/* 一場 */
#cup-panel .cd-hero { margin:0 0 10px; padding:0; border:0; border-radius:0; background:none; }
#cup-panel .cd-when { border-right-color:rgba(255,244,223,.25); } #cup-panel .cd-when b { font-family:Anton, 'Noto Sans TC', sans-serif; font-weight:400; letter-spacing:.04em; color:var(--sun); }
#cup-panel .cup-facts li { border:0; border-left:3px solid var(--sun); border-radius:0; background:rgba(16,23,35,.72); color:var(--cream); font-weight:700; }
#cup-panel .cup-facts li.gold { border-left-color:#F2C14E; color:#F2C14E; }
#cup-panel .cup-bar { padding:10px 16px; border-radius:0; background:rgba(16,23,35,.86); clip-path:polygon(0 0, 100% 0, calc(100% - 12px) 100%, 0 100%); box-shadow:inset 4px 0 0 var(--sun); }
#cup-panel .cup-br { padding:6px 4px; border:0; border-radius:0; background:none; }
#cup-panel .cb-h rect { fill:none; } #cup-panel .cb-h text { fill:rgba(255,244,223,.72); font:900 13px 'Noto Sans TC', sans-serif; letter-spacing:.2em; }
#cup-panel .cb-h .cb-final rect { fill:none; } #cup-panel .cb-h .cb-final text { fill:var(--sun); font:400 18px Anton, 'Noto Sans TC', sans-serif; letter-spacing:.3em; }
#cup-panel .cb-l path { stroke:rgba(255,244,223,.3); stroke-width:2.5; } #cup-panel .cb-l path.w { stroke:var(--sun); stroke-width:3.5; filter:drop-shadow(0 0 5px rgba(255,184,28,.85)); }
#cup-panel .cb-sc { fill:var(--sun); font:400 15px Anton, sans-serif; } #cup-panel .cb-live { fill:#FF6B5C; font:900 13px 'Noto Sans TC', sans-serif; } #cup-panel .cb-wait { fill:#A9B6D1; font:800 12px 'Noto Sans TC', sans-serif; }
#cup-panel .cb-trimg { filter:drop-shadow(0 0 14px rgba(255,190,70,.55)); }
#cup-panel .bt path.bg { fill:rgba(16,23,35,.92); stroke:none; } #cup-panel .bt rect.tcs { fill:var(--tc); }
#cup-panel .bt .tl { fill:var(--cream); font:400 22px Anton, sans-serif; } #cup-panel .bt .tn { fill:rgba(255,244,223,.75); font:800 13px 'Noto Sans TC', sans-serif; }
#cup-panel .bt[data-team]:hover path.bg { stroke:var(--sun); stroke-width:2; } #cup-panel .bt.me path.bg { fill:rgba(16,23,35,.92); stroke:var(--sun); stroke-width:2.5; }
#cup-panel .bt.unk path.bg { fill:rgba(16,23,35,.5); stroke:rgba(255,244,223,.28); stroke-width:1.5; stroke-dasharray:4 4; } #cup-panel .bt.unk .tl { fill:#6F7E9C; }
#cup-panel .bt.lose { opacity:.42; }
#cup-panel .bt.champ rect.bg { fill:var(--sun); stroke:var(--ink); rx:0; } #cup-panel .bt.champ text { fill:var(--ink); font:900 16px 'Noto Sans TC', sans-serif; }
#cup-panel .ct { border:0; border-radius:0; background:rgba(16,23,35,.85); } #cup-panel .ct:hover { box-shadow:inset 0 0 0 2px var(--sun); } #cup-panel .ct b { font:400 30px/1.1 Anton, sans-serif; }
#cup-panel .ct.me { background:var(--clay); }
#cup-panel .cup-side h3 { color:rgba(255,244,223,.85); letter-spacing:.12em; }
#cup-panel .cup-ros { border:0; border-radius:0; background:rgba(16,23,35,.92); box-shadow:inset 0 0 0 2px var(--sun); }
#cup-panel .vs-trimg { height:130px; width:auto; filter:drop-shadow(0 0 22px rgba(255,190,70,.55)); } #cup-panel .vs-top { font-family:Anton, sans-serif; font-weight:400; }
#cup-panel .vs-t { border-radius:0; border:0; box-shadow:inset 0 0 0 2px rgba(255,244,223,.16); } #cup-panel .vs-t b { font:400 60px/1 Anton, sans-serif; }
#cup-panel .vs-t.me { box-shadow:inset 0 0 0 3px var(--sun); } #cup-panel .vs-t.win { box-shadow:inset 0 0 0 3px var(--sun), 0 0 26px rgba(255,184,28,.5); }
#cup-panel .wr-team { border-radius:0; } #cup-panel .wr-team li { border-radius:0; }
/* 辦比賽：獎盃二選一 */
#cup-panel .cup-form input, #cup-panel .cup-form select { border:0; border-radius:0; background:rgba(16,23,35,.86); box-shadow:inset 0 -3px 0 rgba(255,184,28,.7); }
#cup-panel .cup-tro { display:flex; gap:12px; margin:0; padding:0; border:0; min-width:0; }
#cup-panel .cup-tro legend { padding:0 0 6px; font-size:14px; color:#A9B6D1; }
#cup-panel .cup-tro label { position:relative; flex:1; flex-direction:row !important; align-items:center; gap:14px !important; padding:8px 14px; background:rgba(16,23,35,.86); color:var(--cream) !important; font-weight:900; font-size:16px !important; cursor:pointer; clip-path:polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }
#cup-panel .cup-tro input { position:absolute; opacity:0; pointer-events:none; }
#cup-panel .cup-tro img { height:78px; width:auto; filter:drop-shadow(0 0 10px rgba(255,190,70,.35)); }
#cup-panel .cup-tro label:has(input:checked) { box-shadow:inset 0 0 0 3px var(--sun); background:rgba(255,184,28,.16); }
#cup-panel .cup-tro label:has(input:focus-visible) { outline:2px solid var(--cream); }
/* 手機橫放 */
html.m-touch #cup-panel[data-view="list"] > header h2::after { font-size:11px; margin-left:10px; }
html.m-touch #cup-panel .cpl { gap:10px; }
html.m-touch #cup-panel .cph { padding:12px 16px; clip-path:polygon(0 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%); }
html.m-touch #cup-panel .cph-tro { height:min(58%, 200px); right:12px; top:10px; }
html.m-touch #cup-panel .cph .st { padding:4px 9px; font-size:12px; } html.m-touch #cup-panel .cph .tag { font-size:11px; padding:3px 7px; }
html.m-touch #cup-panel .cph-when { margin-top:6px; font-size:15px; } html.m-touch #cup-panel .cph-when small { font-size:11px; }
html.m-touch #cup-panel .cph-name { margin:5px 0 2px; font-size:26px; text-shadow:2px 2px 0 var(--clay); }
html.m-touch #cup-panel .cph-chips { gap:4px; margin:6px 0 8px; } html.m-touch #cup-panel .cph-chips span { padding:2px 7px; font-size:11px; }
html.m-touch #cup-panel .cph-prize { margin-bottom:8px; font-size:12px; } html.m-touch #cup-panel .cph-go { padding:8px 20px; font-size:14px; }
html.m-touch #cup-panel .cpl-side .cl { gap:8px; padding-right:10px; } html.m-touch #cup-panel .cpl-side .cl-date { width:54px; min-height:52px; } html.m-touch #cup-panel .cpl-side .cl-date b { font-size:22px; }
html.m-touch #cup-panel .cpl-side .cl-main { padding:6px 0; } html.m-touch #cup-panel .cpl-side .cl-name { font-size:14px; } html.m-touch #cup-panel .cpl-side .cl-meta { font-size:11px; } html.m-touch #cup-panel .cpl-side .cl-meta > span:nth-child(n+3) { display:none; }
html.m-touch #cup-panel .cpl-side .cl-sec { margin:8px 0 6px; font-size:12px; }
html.m-touch #cup-panel .vs-trimg { height:60px; } html.m-touch #cup-panel .cup-tro img { height:50px; }
html.m-touch #cup-panel .bt .tl { font-size:20px; }
html.m-touch #cup-panel .cup-form { gap:5px 10px; } html.m-touch #cup-panel .cup-form label { gap:2px; font-size:11px; } html.m-touch #cup-panel .cup-form input, html.m-touch #cup-panel .cup-form select { min-height:30px; font-size:13px; padding:0 8px; } html.m-touch #cup-panel .cup-form .cup-about > span { display:none; } html.m-touch #cup-panel .cup-form textarea { height:30px; padding:5px 8px; font-size:13px; line-height:20px; }   /* 手機：說明一行高，打字時往下捲 */   /* 手機辦比賽：一個畫面放得下（使用者不要捲動） */
html.m-touch #cup-panel .cup-tro legend { padding-bottom:2px; font-size:11px; } html.m-touch #cup-panel .cup-tro label { padding:2px 10px; gap:8px !important; font-size:13px !important; } html.m-touch #cup-panel .cup-tro img { height:34px; }
html.m-touch #cup-panel .cup-form .cup-note { font-size:11px; } html.m-touch #cup-panel .cup-form button { min-height:34px; padding:8px 20px !important; font-size:14px !important; }`;

// 12-17 使用者「可以上正式站 但是要小標寫尚未開放(所有人不管幾等都沒辦法點進去)」「我測試站就是可以暢通無阻進去試用各種功能也可以加很多個自己當主辦」
//   → 正式站：分頁顯示「比賽 尚未開放」、點不進去、也不讀資料；測試站照常（測試員帳號在資料庫 059 放寬）
// 12-20 使用者「比賽開放讓所有人可以點進去看 但是舉辦一樣只有測試帳號可以」→ 正式站也開；辦比賽照舊只給測試員（按鈕只畫給 tester，資料庫 063／065 cup_host 擋 testers only）
const CUP_OPEN = true;
// 12-21 這場能不能用主辦工具（主辦、或測試員）；看過的記在 sessionStorage，比賽頁才畫「不等了，直接開打」（src/gym/game/07-z-cup-go.js，伺服器會再查一次）
// 12-25 使用者「不想要會捲動到頁面」：一場的頁面＝一個畫面。.cd.cd 只是讓優先順序贏過上面舊的手機規則
const FIT_CSS = `
html body dialog#cup-panel:is([data-view="cup"], [data-view="list"], [data-view="wait"]) .cup-in { overflow:hidden !important; }
/* 等候室：上面一排（身分、倒數、離開），下面兩隊名單各兩欄＋右邊隊伍聊天，一個畫面放完 */
#cup-panel .wr.wr { display:flex; flex-direction:column; gap:12px; height:100%; min-height:0; padding:0; } #cup-panel .wr.wr > * { flex:none; margin:0; }
#cup-panel .wr.wr .wr-top { display:grid; grid-template-columns:minmax(0, 1fr) auto minmax(0, 1fr); align-items:center; gap:14px; } #cup-panel .wr.wr .wr-l { display:flex; flex-wrap:wrap; align-items:center; gap:6px 16px; } #cup-panel .wr.wr .wr-eye { white-space:nowrap; }
#cup-panel .wr.wr .wr-clock { gap:0; } #cup-panel .wr.wr .wr-clock b { font-size:clamp(40px, 7vh, 72px); line-height:1.05; } #cup-panel .wr.wr .wr-clock span { font-size:14px; }
#cup-panel .wr.wr .wr-foot { justify-content:flex-end; margin:0; } #cup-panel .wr.wr .wr-foot button { white-space:nowrap; }
#cup-panel .wr.wr > .wr-body { flex:1 1 0; display:flex; gap:20px; min-height:0; } #cup-panel .wr.wr .wr-vs { flex:1 1 0; grid-template-rows:minmax(0, 1fr); gap:16px; min-width:0; min-height:0; max-width:none; margin:0; }
#cup-panel .wr.wr .wr-team { display:flex; flex-direction:column; min-width:0; min-height:0; padding:14px 14px 10px; } #cup-panel .wr.wr .wr-team h4 { flex:none; margin:0 0 8px; font-size:20px; white-space:nowrap; }
#cup-panel .wr.wr .wr-team ol { flex:1 1 0; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); grid-template-rows:repeat(4, minmax(24px, 46px)); grid-auto-rows:minmax(24px, 46px); gap:6px; min-height:0; } #cup-panel .wr.wr .wr-team li { min-width:0; min-height:0; margin:0; padding:0 10px; font-size:15px; line-height:1.2; } #cup-panel .wr.wr .wr-team li > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } #cup-panel .wr.wr .wr-team li em { flex:none; }
#cup-panel .wr.wr .wr-live { flex:1; display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); align-content:center; } #cup-panel .wr.wr .wr-games { flex:1; align-content:center; }
#cup-panel .wr.wr .wr-chat { flex:0 0 290px; box-sizing:border-box; width:auto; min-height:0; margin:0; } #cup-panel .wr.wr .wr-chat ol { flex:1 1 0; height:auto; min-height:0; }
.m-touch #cup-panel .wr.wr { gap:5px; } .m-touch #cup-panel .wr.wr .wr-l { flex-direction:column; align-items:flex-start; gap:3px; } .m-touch #cup-panel .wr.wr .wr-clock b { font-size:28px; } .m-touch #cup-panel .wr.wr .wr-clock :is(small, span) { font-size:11px; line-height:1.25; } .m-touch #cup-panel .wr.wr .cup-notice { padding:2px 10px; font-size:11.5px; }
.m-touch #cup-panel .wr.wr > .wr-body { gap:8px; } .m-touch #cup-panel .wr.wr .wr-vs { gap:6px; } .m-touch #cup-panel .wr.wr .wr-mid b { font-size:20px; } .m-touch #cup-panel .wr.wr .wr-mid small { font-size:10px; letter-spacing:0; } .m-touch #cup-panel .wr.wr .wr-team { padding:6px 6px 4px; } .m-touch #cup-panel .wr.wr .wr-team h4 { margin:0 0 3px; font-size:13px; }
.m-touch #cup-panel .wr.wr .wr-team ol { grid-template-rows:repeat(4, minmax(16px, 28px)); grid-auto-rows:minmax(16px, 28px); gap:2px 3px; } .m-touch #cup-panel .wr.wr .wr-team li { padding:0 5px; font-size:11px; } .m-touch #cup-panel .wr.wr .wr-team li em { display:none; } .m-touch #cup-panel .wr.wr .wr-chat { flex-basis:180px; gap:3px; padding:4px 6px; } .m-touch #cup-panel .wr.wr .wr-chat h5 { font-size:12px; } .m-touch #cup-panel .wr.wr .wr-chat h5 small { display:none; } .m-touch #cup-panel .wr.wr .wr-chat :is(input, button) { min-height:28px; height:28px; padding:0 8px !important; font-size:12px !important; }
.m-touch #cup-panel .wr.wr .wr-live { grid-template-columns:repeat(2, minmax(0, 1fr)); gap:5px; } .m-touch #cup-panel .wr.wr .wr-live button { min-height:32px; padding:2px 8px !important; font-size:12px !important; }
#cup-panel .wr.wr::before { inset:0; } #cup-panel .wr.wr .wr-team li .sub { flex:none; margin-left:0; margin-right:auto; }
/* 辦比賽、編輯：用滿整個寬度，分頁、預估時間、發起鈕同一排，每一頁兩三排放完 */
#cup-panel .cup-form.cup-form { display:grid; grid-template:"t e b" auto "m m m" auto "p p p" auto / 360px minmax(0, 1fr) auto; gap:12px 20px; align-content:start; align-items:center; width:100%; max-width:none; margin:0; }
#cup-panel .cup-form.cup-form > .cs-tabs { grid-area:t; } #cup-panel .cup-form.cup-form > .cx-est { grid-area:e; min-height:0; gap:2px 16px; } #cup-panel .cup-form.cup-form > .cup-msg { grid-area:m; margin:0; } #cup-panel .cup-form.cup-form > .b1 { grid-area:b; min-height:42px; padding:4px 30px; white-space:nowrap; }
#cup-panel .cup-form.cup-form > .cf-p { grid-area:p; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:12px 14px; align-items:start; } #cup-panel .cup-form.cup-form .cf-p label { min-width:0; } #cup-panel .cup-form.cup-form .cup-about { grid-column:span 2; } #cup-panel .cup-form.cup-form .cup-about textarea { box-sizing:border-box; width:100%; height:42px; padding:9px 12px; resize:none; }
#cup-panel .cup-form.cup-form .cup-tro { order:1; grid-column:1 / 3; grid-row:span 3; margin:0; } #cup-panel .cup-form.cup-form .cf-p > p.w2 { order:2; grid-column:3 / -1; margin:0; } #cup-panel .cup-form.cup-form .cx-days { grid-column:1 / -1; } #cup-panel .cup-form.cup-form .cx-daygrid { grid-template-columns:repeat(5, minmax(0, 1fr)); }
.m-touch #cup-panel .cup-form.cup-form { grid-template-columns:240px minmax(0, 1fr) auto; gap:3px 10px; } .m-touch #cup-panel .cup-form.cup-form > .cs-tabs { margin:0; } .m-touch #cup-panel .cup-form.cup-form > .cf-p { gap:5px 8px; } .m-touch #cup-panel .cup-form.cup-form > .cx-est { gap:0 10px; font-size:11px; line-height:1.3; } .m-touch #cup-panel .cup-form.cup-form > .b1 { min-height:30px; padding:3px 14px !important; font-size:12.5px !important; } .m-touch #cup-panel .cup-form.cup-form .cup-about textarea { height:30px; padding:5px 8px; }
.m-touch #cup-panel .cup-form.cup-form .cup-note { font-size:11px; line-height:1.35; } .m-touch #cup-panel .cup-form.cup-form .cup-about > span { display:inline; } .m-touch #cup-panel .cup-form.cup-form .cx-days legend { padding:0; line-height:1.2; } .m-touch #cup-panel .cup-form.cup-form .cf-p label { gap:1px; line-height:1.25; } .m-touch #cup-panel .cup-form.cup-form .cx-daygrid { gap:5px 6px; } .m-touch #cup-panel .cup-form.cup-form .cx-daygrid input { padding:0 4px !important; }
#cup-panel .cup-in [hidden] { display:none !important; }
#cup-panel .cd.cd { display:flex; flex-direction:column; gap:12px; height:100%; min-height:0; }
#cup-panel .cd.cd > * { flex:none; margin:0; }
#cup-panel .cd.cd .cd-hero { display:flex; flex-wrap:nowrap; align-items:center; gap:22px; padding:0; }
#cup-panel .cd.cd .cd-when { flex:none; flex-direction:column; align-items:flex-start; gap:2px; padding:0; border:0; } #cup-panel .cd.cd .cd-when b, #cup-panel .cd.cd .cd-when span { white-space:nowrap; }
#cup-panel .cd.cd .cup-bar { flex:1; min-width:0; min-height:56px; margin:0; padding:6px 20px 6px 16px; }
#cup-panel .cd.cd .cup-facts { display:flex; flex-wrap:wrap; gap:6px 8px; overflow:visible; } #cup-panel .cd.cd .cup-facts li { padding:3px 8px; font-size:13px; } #cup-panel .cd.cd .cup-facts li.cup-hosts { border:0; background:none; color:#C9D3E6; }
#cup-panel .cd.cd .cup-state small { display:inline-block; white-space:nowrap; margin-left:16px; color:#FFB81C; font-size:.86em; }
#cup-panel .cd.cd .cup-facts li.cd-about { display:block; flex:0 0 100%; box-sizing:border-box; margin:0; padding:8px 12px; white-space:normal; line-height:1.5; } #cup-panel .cd.cd .cup-facts[data-pg] { align-content:flex-start; }
#cup-panel .cd.cd .cup-body { flex:1 1 0; min-height:0; display:grid; grid-template-columns:minmax(0, 1fr) 320px; grid-template-rows:minmax(0, 1fr); gap:20px; align-items:stretch; }
#cup-panel .cd.cd .cup-body.m { grid-template-columns:minmax(0, 1fr) 360px; } #cup-panel .cd.cd .cup-body.w { grid-template-columns:minmax(0, 1fr) 420px; }
#cup-panel .cd.cd .cup-body.full { grid-template-columns:minmax(0, 1fr); } #cup-panel .cd.cd .cup-body.full > .cup-br { display:none; } #cup-panel .cd.cd .cup-body.full .cs-tabs { width:360px; max-width:100%; }
#cup-panel .cd.cd :is(.cup-br, .cup-side, .cup-ros), #cup-panel .cpl-r { display:flex; flex-direction:column; min-width:0; min-height:0; overflow:hidden; }
#cup-panel .cd.cd :is(.cup-br, .cup-side) { padding:0; container-type:size; } #cup-panel .cd.cd :is(.cup-br, .cup-side, .cup-ros) > * { flex:none; } #cup-panel .cd.cd .cup-side > .cup-ros { flex:1 1 0; }
#cup-panel .cd.cd .cup-br > .cup-svg { flex:1 1 0; min-width:0; min-height:0; width:100%; height:0; max-height:none; } #cup-panel .cd.cd .cup-cap { margin:4px 0 0; } #cup-panel .cd.cd .cup-br > .cup-empty { margin:auto; }
#cup-panel .cb-3 { fill:#FFB81C; font:900 13px 'Noto Sans TC', sans-serif; } #cup-panel .cb-3 .t { fill:#C9D3E6; } #cup-panel .cb-3t { fill:#FFF4DF; font:800 13px 'Noto Sans TC', sans-serif; } #cup-panel .cb-3t .v { fill:#A9B6D1; } #cup-panel .cb-3t .w { fill:#FFB81C; }
#cup-panel .cd.cd .cx-tb tr { height:clamp(17px, calc((100cqh - 90px - var(--x)) / var(--n)), 40px); line-height:1.1; } #cup-panel .cd.cd .cx-tabs { grid-template-columns:repeat(auto-fit, minmax(205px, 1fr)); gap:8px 12px; } #cup-panel .cd.cd .cx-tb :is(th, td) { padding:0 5px; } #cup-panel .cd.cd .cx-tb th:nth-child(2) { color:#FFB81C; font-weight:900; }
#cup-panel [data-pg]:not(.tall) { overflow:hidden !important; } #cup-panel [data-pg].tall { overflow:hidden auto !important; } #cup-panel [data-pg] { position:relative; flex:1 1 0 !important; min-height:0; max-height:none !important; }
#cup-panel .cup-pg { flex:none; display:flex; align-items:center; justify-content:center; gap:14px; padding-top:6px; } #cup-panel .cup-pg b { min-width:44px; text-align:center; font:400 16px Anton, sans-serif; color:#FFF4DF; }
#cup-panel .cup-pg button { width:52px; height:34px; min-height:0; padding:0; border:0; background:#FFB81C; color:#101723; font:900 20px/1 sans-serif; cursor:pointer; clip-path:polygon(7px 0, 100% 0, calc(100% - 7px) 100%, 0 100%); } #cup-panel .cup-pg button:disabled { background:rgba(16,23,35,.85); color:#6F7E9C; cursor:default; }
#cup-panel .cpl { grid-template-rows:minmax(0, 1fr); } #cup-panel .cpl-side > .cl:hover { transform:none; }
/* 隊伍格 */
#cup-panel .cd.cd .cup-side > .cs-tabs + h3 { display:none; } #cup-panel .cd.cd .cup-side > h3 { margin:0 0 8px; }
#cup-panel .cd.cd .ct-grid { flex:1 1 0; min-height:0; display:grid; grid-template-columns:repeat(var(--c), minmax(0, 1fr)); grid-template-rows:repeat(var(--r), minmax(0, 110px)); gap:8px; align-content:start; }
#cup-panel .cd.cd .ct { --h:calc((100cqh - 60px) / var(--r)); min-width:0; min-height:0; padding:5px 4px 2px; gap:0 5px; } #cup-panel .cd.cd .ct b { font-size:clamp(14px, calc(var(--h) * .42), 30px); line-height:1.1; } #cup-panel .cd.cd .ct small { font-size:clamp(10.5px, calc(var(--h) * .24), 13px); line-height:1.2; } #cup-panel .cd.cd .ct small { display:flex; justify-content:center; max-width:100%; white-space:nowrap; } #cup-panel .cd.cd .ct small em { min-width:0; margin-right:5px; overflow:hidden; text-overflow:ellipsis; font-style:normal; } #cup-panel .cd.cd .ct small span { flex:none; } #cup-panel .ct .ck { margin-left:6px; font-style:normal; color:#7FE0C9; } #cup-panel .ct.me .ck { color:#FFF4DF; } #cup-panel .ct .ck svg { width:.85em; height:.85em; margin-right:1px; vertical-align:-.06em; fill:none; stroke:currentColor; stroke-width:2; }
@container (max-height:200px) { #cup-panel .cd.cd .ct-grid[data-r="4"] { gap:3px; } #cup-panel .cd.cd .ct-grid[data-r="4"] .ct { flex-direction:row; } #cup-panel .cd.cd .ct-grid[data-r="4"] .ct small em { display:none; } }
/* 時間表：一輪一排，左邊是哪一輪 */
#cup-panel .cd.cd .cg-list { display:flex; flex-direction:column; gap:8px; } #cup-panel .cd.cd .cg-r { flex:none; display:grid; grid-template-columns:120px minmax(0, 1fr); gap:12px; } #cup-panel .cd.cd .cg-r[hidden] { display:none; } #cup-panel .cd.cd .cg-r h5 { display:flex; flex-direction:column; justify-content:center; margin:0; color:#FFB81C; font:900 17px/1.2 system-ui, sans-serif; text-wrap:balance; } #cup-panel .cd.cd .cg-r h5 small { color:#C9D3E6; font-size:12px; } #cup-panel .cd.cd .cg-r.more:not(.pg-top) h5 { visibility:hidden; } #cup-panel .cd.cd .cg-r > div { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; }
#cup-panel .cd.cd .cg { flex-direction:column; align-items:stretch; justify-content:center; gap:3px; min-width:0; min-height:54px; margin:0; padding:5px 12px; } #cup-panel .cd.cd .cg-t { display:flex; align-items:baseline; justify-content:space-between; gap:8px; white-space:nowrap; } #cup-panel .cd.cd .cg-t small { color:#A9B6D1; font-size:12px; } #cup-panel .cd.cd .cg .tm { color:#FFB81C; font-size:14px; } #cup-panel .cd.cd .cg .vs2 { flex-wrap:nowrap; } #cup-panel .cd.cd .cg .vs2 em { flex:none; } #cup-panel .cd.cd .cg .vs2 b { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } #cup-panel .cd.cd .cg b.unk { color:#C9D3E6; font-weight:700; }
/* 名單：兩欄 */
#cup-panel .cd.cd .rb { flex:1 1 0 !important; display:flex; flex-direction:column; gap:8px; min-height:0; } #cup-panel .cd.cd .rm { display:flex; flex-direction:column; flex:1 1 0; min-width:0; min-height:0; } #cup-panel .cd.cd .rm.rx { flex:none; } #cup-panel .cd.cd .rm.rx > [data-pg] { flex:none !important; } #cup-panel .cd.cd .rm.rx [data-pg] > * + * { margin-top:6px; }
/* 旁邊放不下整隊：賽程表先收起來，名單用滿整排（四欄），按鈕放右邊（fitPages 加 full） */
#cup-panel .cd.cd.lean > .cup-facts { display:none; } #cup-panel .cd.cd .cup-body.full .rb { display:grid; grid-template-columns:minmax(0, 1fr); grid-template-rows:minmax(0, 1fr); gap:16px; } #cup-panel .cd.cd .cup-body.full .rb:has(.rx) { grid-template-columns:minmax(0, 1fr) 340px; } #cup-panel .cd.cd .cup-body.full .rm.rx > [data-pg] { flex:1 1 0 !important; } #cup-panel .cd.cd .cup-body.full .cup-ros :is(ol, .pk-list) { grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); }
.m-touch #cup-panel .cd.cd .cup-body.full .rb { gap:8px; } .m-touch #cup-panel .cd.cd .cup-body.full .rb:has(.rx) { grid-template-columns:minmax(0, 1fr) 230px; } .m-touch #cup-panel .cd.cd .cup-body.full .cup-ros :is(ol, .pk-list) { grid-template-columns:repeat(auto-fill, minmax(128px, 1fr)); }
#cup-panel .cd.cd .jn { display:flex; align-items:flex-end; gap:8px; } #cup-panel .cd.cd .jn .cup-code { flex:0 0 40%; margin:0; } #cup-panel .cd.cd .jn .go { flex:1; width:auto; min-width:0; padding:0 8px; }
#cup-panel .cd.cd .cup-ros ol { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:4px 8px; align-content:start; margin:0 0 10px; } #cup-panel .cd.cd .cup-ros li { min-width:0; align-items:center; } #cup-panel .cd.cd .cup-ros li:not(:has(.pk)) { padding:6px 8px; background:rgba(255,244,223,.05); border:0; } #cup-panel .cd.cd .cup-ros li > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } #cup-panel .cd.cd .cup-ros li > i { flex:none; } #cup-panel .cd.cd .pk { margin:0; min-width:0; } #cup-panel .cd.cd .pk > span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
/* 對戰卡：照位子高度縮 */
#cup-panel .cd.cd .vs { flex:1 1 0; min-height:0; justify-content:center; gap:3cqh; padding:0; } #cup-panel .cd.cd .vs-trimg { height:min(150px, 26cqh); } #cup-panel .cd.cd .vs-t { min-height:0; height:min(190px, 50cqh); padding:8px 6px; } #cup-panel .cd.cd .vs-t b { font-size:min(60px, 20cqh); } #cup-panel .cd.cd .vs-mid b { font-size:min(48px, 17cqh); }
@container (max-height:420px) { #cup-panel .cd.cd .vs-sets { flex-flow:row wrap; justify-content:center; gap:0 14px; margin:0; } #cup-panel .cd.cd .vs { gap:2cqh; } #cup-panel .cd.cd .vs-trimg { height:18cqh; } #cup-panel .cd.cd .vs-top { line-height:1.1; } #cup-panel .cd.cd .vs-t { height:44cqh; } }
@container (max-height:240px) { #cup-panel .cd.cd .vs-top { display:none; } #cup-panel .cd.cd .vs-t { height:min(130px, 78cqh); } #cup-panel .cd.cd .vs-sets { flex-flow:row wrap; justify-content:center; gap:0 12px; margin:0; } #cup-panel .cd.cd .vs-mid { gap:2px; } }
/* 頒獎台：左邊圖、右邊名次（分頁已經寫「頒獎典禮」，標題不重複） */
#cup-panel .cd.cd .cup-pod { flex:1 1 0; min-height:0; margin:0; } #cup-panel .cd.cd .cup-pod .pd { display:flex; flex-direction:column; height:100%; box-sizing:border-box; padding:0; border:0; } #cup-panel .cd.cd .pd-head { display:none; }
#cup-panel .cd.cd .pd-3d:not([hidden]) { flex:1 1 0; min-height:0; display:flex; align-items:center; gap:18px; } #cup-panel .cd.cd .pd-3d img { flex:1 1 0; min-width:0; width:0; height:100%; max-width:none; max-height:none; aspect-ratio:auto; } #cup-panel .cd.cd .pd-names { flex:none; flex-direction:column; flex-wrap:nowrap; margin:0; padding:0; }
#cup-panel .cd.cd .pd-stage:not([hidden]) { flex:1 1 0; min-height:0; margin:0; overflow:hidden; } .m-touch #cup-panel .cd.cd .pd-who ol { display:none; } .m-touch #cup-panel .cd.cd .pd-step { height:46px; } .m-touch #cup-panel .cd.cd .p1 .pd-step { height:64px; }
/* 主辦面板：整排，三格並排、時間在下面一整排 */
#cup-panel .cd.cd .cup-body.full .cx-run { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px 24px; align-content:start; } #cup-panel .cd.cd .cup-body.full .cx-run section { margin:0; min-width:0; } #cup-panel .cd.cd .cup-body.full .cx-time { grid-column:1 / -1; } #cup-panel .cd.cd .cup-body.full .cx-grid { grid-template-columns:repeat(5, minmax(0, 1fr)); align-items:end; } #cup-panel .cd.cd .cup-body.full .cx-grid .cx-btns { margin:0; } #cup-panel .cd.cd .cx-run label { margin:0; } #cup-panel .cd.cd .cup-body.full .cx-time h4 { display:none; } #cup-panel .cd.cd .cup-body.full .cx-grid :is(input, select) { min-height:32px; height:32px; padding:0 8px; } #cup-panel .cd.cd .cup-body.full .cx-grid .cx-btns button { min-height:32px; padding:2px 8px; }
/* 手機橫放 */
.m-touch #cup-panel .cd.cd { gap:6px; } .m-touch #cup-panel .cd.cd .cd-hero { gap:12px; } .m-touch #cup-panel .cd.cd .cd-when { gap:0; } .m-touch #cup-panel .cd.cd .cd-when b { font-size:16px; } .m-touch #cup-panel .cd.cd .cd-when span { font-size:11px; }
.m-touch #cup-panel .cd.cd .cup-bar { min-height:36px; padding:3px 12px 3px 10px; gap:6px; } .m-touch #cup-panel .cd.cd .cup-state { min-width:0; font-size:14px; line-height:1.25; }
.m-touch #cup-panel .cd.cd .cup-facts { gap:4px 5px; } .m-touch #cup-panel .cd.cd .cup-facts li { padding:1px 6px; font-size:12px; } .m-touch #cup-panel .cd.cd .cup-facts li.cd-about { padding:3px 8px; font-size:11px; line-height:1.35; } .m-touch #cup-panel .cd.cd .cup-notice { padding:3px 10px; }
.m-touch #cup-panel .cd.cd .cup-body { grid-template-columns:minmax(0, 1fr) 220px; gap:10px; } .m-touch #cup-panel .cd.cd .cup-body.m { grid-template-columns:minmax(0, 1fr) 310px; } .m-touch #cup-panel .cd.cd .cup-body.w { grid-template-columns:minmax(0, 1fr) 330px; } .m-touch #cup-panel .cd.cd .cup-body.full { grid-template-columns:minmax(0, 1fr); }
.m-touch #cup-panel .cd.cd .ct-grid { gap:4px; } .m-touch #cup-panel .cd.cd .ct { --h:calc((100cqh - 46px) / var(--r)); padding:4px 2px 0; gap:0 3px; }
.m-touch #cup-panel .cd.cd .cup-ros { padding:5px 8px; } .m-touch #cup-panel .cd.cd .cup-ros ol { gap:2px 6px; margin:0 0 5px; } .m-touch #cup-panel .cd.cd .cup-ros li:not(:has(.pk)) { padding:1px 6px; } .m-touch #cup-panel .cd.cd .ros-note { margin:0 0 4px; font-size:11px; line-height:1.3; } .m-touch #cup-panel .cd.cd .cup-ros:not(.pick) ol { margin:0; } .m-touch #cup-panel .cd.cd .jn .cup-code { flex-direction:row; align-items:center; white-space:nowrap; } .m-touch #cup-panel .cd.cd .cg-list { gap:4px; } .m-touch #cup-panel .cd.cd .cg-r { grid-template-columns:62px minmax(0, 1fr); gap:6px; } .m-touch #cup-panel .cd.cd .cg-r h5 { font-size:13px; } .m-touch #cup-panel .cd.cd .cg-r h5 small { font-size:10px; } .m-touch #cup-panel .cd.cd .cg-r > div { gap:5px; } .m-touch #cup-panel .cd.cd .cg { min-height:36px; padding:2px 7px; gap:0; line-height:1.3; } .m-touch #cup-panel .cd.cd .cg-t small { font-size:10.5px; } .m-touch #cup-panel .cd.cd .cg .tm { font-size:12px; } .m-touch #cup-panel .cd.cd .cg .vs2 { gap:4px; } .m-touch #cup-panel .cd.cd .cg .unk:not(:only-child) { font-size:11px; } .m-touch #cup-panel .cd.cd .cx-tb { font-size:11.5px; } .m-touch #cup-panel .cd.cd .cx-tb tr { height:clamp(14px, calc((100cqh - 44px - var(--x)) / var(--n)), 26px); } .m-touch #cup-panel .cd.cd .cx-tb td { line-height:1; }
.m-touch #cup-panel .cd.cd .cs-tabs { margin-bottom:5px; } .m-touch #cup-panel .cup-pg { gap:10px; padding-top:3px; } .m-touch #cup-panel .cup-pg button { width:52px; height:28px; font-size:17px; } .m-touch #cup-panel .cup-pg b { font-size:14px; }
.m-touch #cup-panel .cd.cd .pd-names { gap:5px; } .m-touch #cup-panel .cd.cd .pd-names li { padding:3px 8px; font-size:12px; } .m-touch #cup-panel .cpl-side > .cl { margin-bottom:5px; } .m-touch #cup-panel .cpl-side > .cl-sec { margin:2px 0 4px; } .m-touch #cup-panel .cpl-side .cl .cl-date { min-height:46px; line-height:1; } .m-touch #cup-panel .cpl-side .cl .cl-date b { margin:0; font-size:19px; } .m-touch #cup-panel .cpl-side .cl .cl-main { gap:1px; padding:2px 0; }
.m-touch #cup-panel .cd.cd .cup-body.full .cx-run { gap:6px 14px; } .m-touch #cup-panel .cd.cd .cup-body.full .cx-grid { gap:3px 8px; } .m-touch #cup-panel .cd.cd .cup-body.full .cx-grid :is(input, select) { height:28px; min-height:28px; } .m-touch #cup-panel .cd.cd .cx-tabs + .cup-cap, .m-touch #cup-panel .cd.cd .cx-tabs + .cup-pg + .cup-cap { display:none; } .m-touch #cup-panel .cd.cd .cx-run textarea { height:30px; min-height:30px; padding:5px 8px; } .m-touch #cup-panel .cd.cd .cx-run h4 { margin:0 0 2px; line-height:1.2; } .m-touch #cup-panel .cd.cd .cx-run :is(input, select) { min-height:28px; } .m-touch #cup-panel .cd.cd .cx-run label { gap:1px; line-height:1.2; } .m-touch #cup-panel .cd.cd .cx-btns { margin-top:4px; } .m-touch #cup-panel .cd.cd .cx-row { margin:0 0 3px; } .m-touch #cup-panel .cd.cd .cx-btns button { min-height:28px; padding:2px 8px; }`;

function runner(c) {
  const ok = !!c && (tester || c.host === 'lead' || c.host === 'co');
  if (ok && c.id && !trying) try { const s = JSON.parse(sessionStorage.getItem('vb.cup.run') || '[]').filter((x) => x !== c.id); s.push(c.id); sessionStorage.setItem('vb.cup.run', JSON.stringify(s.slice(-20))); } catch {}
  return ok;
}
let late = false;   // 12-25 資料庫有 089：報到截止後還沒抽籤也能報到、主辦能延長報到
let cashOn = false /* 資料庫有 100、而且是測試帳號：可以設獎金 */, noshow = 0 /* 沒報到扣幾分（100） */;
let gifts = false /* 資料庫有 099：可以選前 4 名獎品 */, sizes = false /* 資料庫有 097：可以選幾人制 */, sched = false, copyFrom = null, side = '', mainTab = '', game = '', formTab = 'base', code = '';   // 12-24 sched＝資料庫有 081（沒有就不畫新的設定）；side 右邊看哪一頁（teams／games／run）、game 主辦點的那一場、code 打的邀請碼
let credit = null, creditNeed = 0;   // 12-26 信譽分數（supabase/091）：不夠就不能報名；沒貼、測試帳號＝null，照舊
const gotMe = (r) => { tester = !!r?.tester; sched = !!r?.sched; late = !!r?.late; sizes = !!r?.size; gifts = !!r?.gift; cashOn = !!r?.prize; noshow = r?.noshow || 0; credit = Number.isFinite(r?.credit) ? r.credit : null; creditNeed = r?.need || 0; };
let tester = false, testerAsked = false, benchWant = 0;   // benchWant：替補按了「看隊友比賽」（伺服器回 bench 就直接進觀眾席）   // 測試員（supabase/059）：辦比賽不限等級、主辦可以只有自己

// 分頁列「練習」和「球隊」中間的「比賽」（分頁列在 index.html：nav.lobby-tabs；手機版會被搬進上方列，按鈕跟著走）
function drawTab() {
  if (!document.getElementById('cup-css')) { const st = document.createElement('style'); st.id = 'cup-css'; st.textContent = CSS + FX.CSS + FIT_CSS; document.head.append(st); }
  if (!tab || !tab.isConnected) {
    const nav = document.querySelector('nav.lobby-tabs'); if (!nav) return;
    tab = document.getElementById('tab-cup') || document.createElement('button'); tab.id = 'tab-cup'; tab.type = 'button'; tab.onclick = () => openCup();
    nav.insertBefore(tab, document.getElementById('tab-team') || null);
  }
  if (!CUP_OPEN) { tab.disabled = true; tab.innerHTML = '比賽<small class="cup-soon">尚未開放</small>'; tab.setAttribute('aria-label', '比賽（尚未開放）'); return; }
  const all = cups.map(todo), need = ['ask', 'checkin', 'host', 'join'].find((k) => all.includes(k)) || '';   // 報到最急、再來是邀你主辦
  tab.innerHTML = `比賽${need ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}`;
  { const n = now(), up = cups.filter((c) => live(c) && c.status !== 'draft' && t(c, 'starts_at') > n - 3 * 3600e3).sort((a, b) => t(a, 'starts_at') - t(b, 'starts_at'));   // 12-24 新大廳的「比賽」海報：最近一場時間、紅點
    dispatchEvent(new CustomEvent('vb-cup-tab', { detail: { need, live: cups.some((c) => c.status === 'playing'), next: up.length ? t(up[0], 'starts_at') : 0 } })); }
  tab.setAttribute('aria-label', need === 'ask' ? '比賽（等你決定）' : need === 'checkin' ? '比賽（要報到）' : need === 'host' ? '比賽（有人邀你一起主辦）' : need === 'join' ? '比賽（可以報名）' : '比賽');
  myBoard();
}
// 12-26 盃賽戰術板（js/cup-room.js）：報名後、還沒打完的那一場，大廳多一顆按鈕；換隊也重新交一次。只有新大廳、台北有這個功能（VBPartyBridge.cr）才看得到
const canBoard = (c) => !!window.VBLobbyNew && !!window.VBPartyBridge?.cr && Number.isInteger(c.me?.team) && ['open', 'drawn', 'playing'].includes(c.status) && !stale(c);
let boardKey = '';
function myBoard() {
  if (!window.VBLobbyNew) return;
  const c = cups.filter((x) => Number.isInteger(x.me?.team) && ['open', 'drawn', 'playing'].includes(x.status) && !stale(x)).sort((a, b) => (b.status === 'playing') - (a.status === 'playing') || t(a, 'starts_at') - t(b, 'starts_at'))[0], k = c ? `${c.id}:${c.me.team}` : '';
  if (k === boardKey) return; boardKey = k;
  import('./cup-room.js').then((M) => M.setMyCup(c ? { id: c.id } : null)).catch(() => { boardKey = '?'; });
}

// 狀態標籤的顏色
const ST_COLOR = { 已中斷: '#3A4560', 報名中: '#1E9489', 報到中: '#2E86DE', 抽籤中: '#2B57A8', 等主辦決定: '#C2571A', 籌備中: '#7A5BB5', 已抽籤: '#2B57A8', 比賽中: '#E5484D', 已結束: '#4A5878', 已取消: '#3A4560' };
// 還有多久（清單、大標用）
function until(ms) {
  const d = ms - now(); if (d <= 0) return '';
  const D = Math.floor(d / 864e5), H = Math.floor(d / 36e5) % 24, M = Math.ceil(d / 6e4) % 60;
  return D ? `還有 ${D} 天${H ? ` ${H} 小時` : ''}` : H ? `還有 ${H} 小時${M ? ` ${M} 分` : ''}` : `還有 ${Math.max(1, Math.ceil(d / 6e4))} 分鐘`;
}
// 報名費：個人賽「報名費 100」、球隊賽「球隊報名費 500」（隊長付）
function feeText(c, pre = '') { return isTeamCup(c) ? `${pre}${c.team_fee > 0 ? `球隊報名費 ${c.team_fee}` : '免報名費'}` : `${pre}${c.fee > 0 ? `報名費 ${c.fee}` : '免報名費'}`; }
const lvText = (c) => (c.max_lv ? `Lv${c.min_lv}～${c.max_lv}` : c.min_lv > 1 ? `Lv${c.min_lv} 以上` : '');
// 分好幾天打的：比賽中寫下一段幾點接著打
function nextDay(c) { if (c.status !== 'playing') return ''; const n = now(), x = Object.values(c.plan || {}).map((v) => Date.parse(v)).filter((v) => v > n).sort((a, b) => a - b)[0]; return x ? `${FX.whenText(x, n)} 續賽` : ''; }
function cardHtml(c, past) {
  const ms = t(c, 'starts_at'), d = new Date(ms), st = statusText(c), col = ST_COLOR[st] || '#4A5878';
  const tags = (c.host === 'ask' && c.status === 'draft' ? '<span class="tag ask">邀你主辦</span>' : c.host ? '<span class="tag">主辦</span>' : '') + (c.me ? `<span class="tag" style="background:${tc(c.me.team)}">${TN(c, c.me.team)}</span>` : '') + (isTeamCup(c) ? '<span class="tag">球隊賽</span>' : '');
  const meta = [`${ic('clock')}${hm(ms)} 開賽`, `${ic('team')}隊伍 ${c.nteams || 0}/${c.max_teams}`, `${ic('user')}報名 ${c.n || 0} 人`, `${ic('ball')}${vsText(c)}`, fmt(c),
    feeText(c, ic('coin'))].map((x) => `<span>${x}</span>`).join('') + `<span class="gold">${ic('tro')}${esc(c.title)}</span>`;
  const sub = live(c) && c.status !== 'playing' ? until(ms) : nextDay(c);
  return `<button type="button" class="cl${past ? ' past' : ''}" data-cup="${c.id}" style="--sc:${col}">`
    + `<span class="cl-date"><small>${d.getMonth() + 1} 月</small><b>${d.getDate()}</b><small>週${'日一二三四五六'[d.getDay()]}</small></span>`
    + `<span class="cl-main"><span class="cl-name">${todo(c) ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}<span>${esc(c.name)}</span>${tags}</span>`
    + `<span class="cl-meta">${meta}</span></span>`
    + `<span class="cl-st"><span class="st${c.status === 'playing' ? ' live' : ''}">${st}</span>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}
// 12-20 使用者「比賽頁面我不想要是像設定一樣左邊側拉出來的感覺 我想要他自己是完整頁面」「比賽模式的比賽感覺沒有比較盛重的感覺」
//   → 整頁、體育館背景；最重要的那場（你報名的進行中 → 比賽中 → 最快開打）放左邊大卡＋寫實獎盃，其他場放右邊
function heroHtml(c) {
  const ms = t(c, 'starts_at'), d = new Date(ms), st = statusText(c), sub = live(c) && c.status !== 'playing' ? until(ms) : nextDay(c);
  const chips = [vsText(c), c.format && c.format !== 'ko' ? FX.FMT[c.format] : '', isTeamCup(c) ? '球隊賽' : '', `隊伍 ${c.nteams || 0}/${c.max_teams}`, fmt(c), lvText(c), c.locked ? '要邀請碼' : '', feeText(c)].filter(Boolean).map((x) => `<span>${x}</span>`).join('');
  return `<button type="button" class="cph" data-cup="${c.id}" style="--sc:${ST_COLOR[st] || '#4A5878'}"><img class="cph-tro" src="${TROPHY(c)}" alt="">`
    + `<span class="cph-tags"><span class="st${c.status === 'playing' ? ' live' : ''}">${st}</span>${c.me ? `<span class="tag" style="background:${tc(c.me.team)}">你在 ${TN(c, c.me.team)}</span>` : ''}${todo(c) ? '<i class="cup-dot" aria-hidden="true"></i>' : ''}</span>`
    + `<span class="cph-when">${d.getMonth() + 1} / ${d.getDate()} 週${'日一二三四五六'[d.getDay()]}・${hm(ms)}${sub ? `<small>${sub}</small>` : ''}</span>`
    + `<b class="cph-name">${esc(c.name)}</b>${c.about ? `<span class="cph-about">${esc(c.about)}</span>` : ''}<span class="cph-chips">${chips}</span><span class="cph-prize">${ic('tro')}冠軍稱號「${esc(c.title)}」</span>${cashOf(c) ? `<span class="cph-prize cph-cash">${ic('coin')}${cashText(c)}</span>` : ''}${giftHtml(c, 'cph-prize cph-gift')}<span class="cph-go">查看賽程 ›</span></button>`;
}
function listHtml() {
  const top = tester ? '<div class="cl-top"><button type="button" class="b1" data-go="host">辦比賽</button><span>目前只開放測試帳號</span></div>' : '';   // 12-19 使用者「目前都先只能給測試帳號開比賽」（資料庫 063 也擋）
  // 12-30 使用者看到取消的那場還佔一大張「先把這個刪掉」：沒人報名過就取消的不列；取消的不當大卡片（有人報名過的留在右邊，讓他知道取消、錢退了）
  const all = cups.filter((c) => c.status !== 'cancelled' || c.n > 0 || c.nteams > 0 || c.me);
  const up = all.filter(live).sort((a, b) => t(a, 'starts_at') - t(b, 'starts_at')), past = all.filter((c) => !live(c)).sort((a, b) => t(b, 'starts_at') - t(a, 'starts_at'));
  const hero = up.find((c) => c.me && c.status === 'playing') || up.find((c) => c.status === 'playing') || up.find((c) => c.me) || up[0] || past.find((c) => c.status !== 'cancelled');
  const rest = (l) => l.filter((c) => c !== hero);
  const side = (rest(up).length ? '<h3 class="cl-sec">即將開打</h3>' + rest(up).map((c) => cardHtml(c)).join('') : '')
    + (rest(past).length ? '<h3 class="cl-sec">過去的比賽</h3>' + rest(past).map((c) => cardHtml(c, 1)).join('') : '');
  if (!hero) return `<div class="cpl${top || side ? '' : ' cpl-none'}"><div class="cph cph-none"><img class="cph-tro" src="assets/img/cup/trophy-cup.webp" alt=""><b class="cph-name">目前沒有比賽</b></div>${top || side ? `<div class="cpl-r"><div class="cpl-side" data-pg="list">${top}${side}</div></div>` : ''}</div>`;
  return `<div class="cpl">${heroHtml(hero)}<div class="cpl-r"><div class="cpl-side" data-pg="list">${top}${side || '<p class="cup-empty">沒有其他比賽</p>'}</div></div></div>`;
}

// 自己的隊還在比（回到比賽鈕）
function myAlive(c) { return !!c.me && alive(c.bracket, c.me.team); }
function stateLine(c) {
  const n = now(), me = c.me, br = c.bracket;
  if (c.status === 'draft') { const wait = (c.hosts || []).filter((h) => !h.ok).length; return c.host === 'ask' ? '邀你一起主辦' : `籌備中・等 ${wait} 位主辦同意`; }
  if (c.status === 'cancelled') return `已取消${c.why ? '・' + esc(c.why) : ''}`;
  if (c.status === 'done') { const f = br?.rounds ? podiumOf(br)[0] : null; return f ? `${TN(c, f.t)}奪冠${me && me.team === f.t ? '・恭喜！' : ''}` : '已結束'; }
  if (stale(c)) return '比賽中斷・系統會取消並退報名費';
  if (c.status === 'drawn' || c.status === 'playing') {
    if (me && br?.out?.includes(me.team)) return `${TN(c, me.team)}報到不足，棄權`;
    if (me && !me.checked) return '你沒有報到';
    const head = FX.held(br, n) ? FX.holdText(br, n) : c.status === 'drawn' ? `已抽籤・${FX.whenText(t(c, 'starts_at'), n)} 開賽` : '比賽中';
    if (!me) return head;
    if (!myAlive(c)) return `${head}・${TN(c, me.team)}${br?.wd?.includes(me.team) ? '退賽' : br?.fmt === 'rr' ? '打完了' : '止步'}`;
    const mi = br?.rounds ? nextOf(br, me.team) : null, at = mi ? FX.timeText(c, br, mi, forecast(c, br, n), n) : '';
    return `${head}・你在 ${TN(c, me.team)}${myBench(c) ? '（替補）' : ''}${mi ? `・${mi.m.st === 'play' ? '' : '下一場：'}${matchLabel(br, mi.r, mi.i)}${at ? ` ${at}` : ''}` : ''}`;   // 12-20 使用者「沒有寫預賽第幾輪 或是複賽 決賽半決賽」
  }
  if (asking(c, n)) { const s = shortTeams(c); return me && !me.checked && late ? '你還沒報到' : runner(c) && s.length ? `${s.map((x) => TN(c, x)).join('、')}報到不到 ${c.min_humans} 人・由你決定` : '報到人數不夠・等主辦決定'; }
  if (!me) return n < t(c, 'signup_until') ? (isTeamCup(c) ? (c.cap ? (c.cap.slot != null ? `${esc(c.cap.name)}已報名` : '球隊賽・可以幫球隊報名') : '球隊賽・請隊長或副隊長幫球隊報名') : '點一隊加入') : '報名已截止';
  if (n < checkinAt(c)) return `你在 ${TN(c, me.team)}・${FX.whenText(checkinAt(c), n)} 開放報到`;
  if (n < closeAt(c)) return `你在 ${TN(c, me.team)}・報到到 ${hm(closeAt(c))}`;
  return '抽籤中';
}
// 報到人數不夠的隊（一個都沒報到的也算）
const shortTeams = (c) => [...teamsOf(c)].filter(([, l]) => l.length && l.filter((x) => x.checked).length < (c.min_humans || 1)).map(([k]) => k);
// 等主辦決定時主辦的鈕：缺人電腦補／不夠的隊棄權／延長報到（取消整場在「主辦」分頁）
function askButtons(c) {
  if (!runner(c) || !asking(c)) return [];
  const all = [...teamsOf(c).values()], some = all.filter((l) => l.some((x) => x.checked)).length, full = all.filter((l) => l.length).length - shortTeams(c).length;
  return [...(some >= 2 ? [['draw1', armed === 'draw1' ? '再按一次：缺人電腦補，開打' : '缺人電腦補，開打', 1]] : []), ...(full >= 2 ? [['draw0', armed === 'draw0' ? '再按一次：不夠的隊棄權，開打' : '不夠的隊棄權', 2]] : []),
    ...(late ? [['delay', armed === 'delay' ? '再按一次：報到延長 10 分鐘' : '報到延長 10 分鐘', 2]] : [])];
}
function barButtons(c) {
  const n = now(), me = c.me, out = [];
  if (c.status === 'draft' && c.host === 'ask') return [['yes', '同意主辦（付 333 金幣）', 1], ['no', '拒絕', 2]];
  if ((c.host === 'lead' || c.host === 'co') && ['draft', 'open'].includes(c.status) && n < closeAt(c)) out.push(['edit', '編輯', 2], ['quit', armed === 'quit' ? '再按一次：整場取消、全退' : '退出主辦', 2]);
  if (c.status === 'open' && me && n >= checkinAt(c) && canCheck(c, n)) out.push(me.checked ? ['', '已報到', 0] : ['checkin', '報到', 1]);
  // 12-21 主辦工具（supabase/070）：報到時間內踢掉還沒報到的人（退報名費）；報到夠人的隊有兩隊以上就能「現在開始」（報到馬上截止、1 分鐘後開打）
  //   使用者「你現在來得及做一個可以讓測試帳號把沒報到的人踢掉的功能嗎」「我要利馬開打的」；按兩次才做
  if (runner(c) && c.status === 'open' && n >= checkinAt(c) && n < closeAt(c)) {
    const all = [...teamsOf(c).values()], unchecked = all.flat().filter((x) => !x.checked && !x.fake).length;
    const ready = all.filter((l) => l.filter((x) => x.checked).length >= (c.min_humans || 1)).length;
    if (unchecked) out.push(['kick', armed === 'kick' ? `再按一次：踢掉 ${unchecked} 位沒報到的` : '踢掉沒報到的人', 2]);
    if (ready >= 2) out.push(['go', armed === 'go' ? '再按一次：報到截止、1 分鐘後開打' : '人到齊了，現在開始', 2]);
  }
  out.push(...askButtons(c));
  if (['done', 'cancelled'].includes(c.status) && sched && tester) out.push(['copy', '照這場再辦一場', 2]);   // 12-24 設定全部帶過來，只要改時間
  if (canBoard(c) && !askButtons(c).length) out.push(['board', '戰術板', 2]);
  if (stale(c)) return out;   // 12-19 中斷的比賽：不再叫人進等候室／觀眾席
  // 等候室（報到過、隊伍還在比的選手）／觀眾席（其他人）：開賽前 30 分鐘起
  const soon = n >= t(c, 'starts_at') - WAIT_OPEN, player = !!me?.checked && !c.bracket?.out?.includes(me.team) && (c.status !== 'playing' || myAlive(c));
  if (c.status === 'playing' && player) out.push(myPlaying(c) ? ['enter', myBench(c) ? '看隊友比賽（替補）' : '回到比賽', 1] : ['wait', '進入等候室', 1]);
  else if (['open', 'drawn'].includes(c.status) && player && soon) out.push(['wait', '進入等候室', 1]);
  if (['open', 'drawn', 'playing'].includes(c.status) && !player && soon && !(me && c.status === 'open')) out.push(['watch', c.status === 'playing' ? '觀看比賽' : '進入觀眾席', 1]);
  return out;
}
// 自己的隊現在在場上（那一場開打中）
function myPlaying(c) { const me = c.me; return !!me && (c.bracket?.rounds ? allMatches(c.bracket) : []).some(({ m }) => m.st === 'play' && (m.a === me.team || m.b === me.team)); }

// ---------- 等候室（選手）／觀眾席（觀眾） ----------
// 12-18 使用者「如果有停在這個頁面才是準備要進去比賽的人 如果有停在這個畫面才是準備要當觀眾的人」「最有讓玩家準備要比賽的感覺 讓觀眾像在YT等比賽開始直播的感覺」「要耗最少流量」
//   → 開賽前 30 分鐘起，報到的選手可以進「等候室」、其他人可以進「觀眾席」：大大的倒數、兩隊名單（進來的選手亮「就位」）、幾位觀眾在等。
//   流量：進出各送一則給台北（cup-wait），有人進出台北才合併送一則；倒數用自己的時鐘跑；開打時台北直接告訴觀眾房號（不讀 Supabase）。
//   選手照舊：開賽時人在大廳就被帶進場（不在等候室也會，免得逛別的分頁被電腦代打）；觀眾收到房號自動進觀眾席
const WAIT_OPEN = 30 * 60e3;
let wait = null, waitInfo = { ready: [], watch: 0 }, waitTick = 0, going = false, waitPoll = 0, waitEnter = 0;
let talk = [], talkEl = null;   // 12-21 等候室隊內聊天：這場這隊的訊息、聊天框（畫面重畫時搬過去，打到一半的字不會不見）
function waitSend(on) { window.__cupWait = !!(on && wait);   /* 12-23 在等候室：切到背景不算離線（js/lobby.js） */ if (wait) window.VBPartyBridge?.send?.({ k: 'cup-wait', id: wait.id, on: on ? 1 : 0, role: wait.role }); }
function enterWait(role) {
  if (!cur) return;
  if (wait && wait.id !== cur.id) waitSend(false);
  if (!wait || wait.id !== cur.id) { talk = []; lives.clear(); }
  wait = { id: cur.id, role }; waitInfo = { ready: [], watch: 0 }; going = false; waitPoll = waitEnter = 0; view = 'wait'; msg = '';
  waitSend(true); drawDlg();
  clearInterval(waitTick); waitTick = setInterval(waitClock, 1000);
}
function leaveWait(back = true) {
  if (!wait) return;
  waitSend(false); wait = null; clearInterval(waitTick); waitTick = 0;
  if (back && view === 'wait') { view = 'cup'; drawDlg(); }
}
const two = (x) => String(x).padStart(2, '0');
function clockText(ms) {
  if (ms <= 0) return '00:00';
  const S = Math.ceil(ms / 1000), h = Math.floor(S / 3600), m = Math.floor(S / 60) % 60, sec = S % 60;
  return h ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}
// 每秒只改倒數那幾個字（不重畫整個畫面）
function waitClock() {
  if (!dlg?.open || view !== 'wait' || !cur) return;
  const box = dlg.querySelector('.wr-clock'), el = box?.querySelector('b'), left = t(cur, 'starts_at') - now(), tgt = +box?.dataset.at || 0;
  if (el && tgt > now()) el.textContent = clockText(tgt - now()); else if (tgt && !box.dataset.end) { drawDlg(); const b2 = dlg.querySelector('.wr-clock'); if (b2) b2.dataset.end = '1'; }   // 數完重畫一次
  // 12-19 使用者「沒有開賽」：台北 23:00 重開，開房的「帶你進場」推播送出時玩家大廳還沒連回來 → 等候室一直「帶你進場中…」、也沒有鍵可以按。
  //   選手過了開賽 15 秒：每 30 秒讀一次這場（版本沒變只回一行），看到自己這場開打了就請伺服器帶進場（cup-enter，跟「回到比賽」同一個）
  if (wait?.role === 'p' && left <= -15e3 && Date.now() - waitPoll > 30e3) {
    waitPoll = Date.now();
    loadCur().then(() => { if (view === 'wait' && cur && myPlaying(cur) && Date.now() - waitEnter > 25e3) { waitEnter = Date.now(); window.VBPartyBridge?.send?.({ k: 'cup-enter' }); } });
  }
}
// 這個畫面要列哪兩隊：選手＝自己這場（還沒抽籤就只有自己隊）；觀眾＝只有兩隊的比賽列兩隊，隊多的列對戰
function waitMatch(c) {
  const br = c.bracket?.rounds ? c.bracket : null, me = wait?.role === 'p' ? c.me : null;
  if (me) {
    const m = br ? nextOf(br, me.team)?.m : null; return m ? [m.a, m.b] : [me.team, -1];
  }
  if (c.max_teams === 2 || (br?.rounds.length === 1 && !br.pre?.length)) return br ? [br.rounds[0][0].a, br.rounds[0][0].b] : [0, 1];
  return null;
}
// 12-24 倒數到什麼時候：開賽前＝開賽；比賽中的選手＝自己下一場（休息完、改天那天）；還不知道幾點＝0
function waitAt(c) {
  const start = t(c, 'starts_at'), br = c.bracket?.rounds ? c.bracket : null; if (now() < start && !FX.held(br, now())) return start;
  if (!br) return start;
  const x = wait?.role === 'p' && c.me ? nextOf(br, c.me.team) : wait?.role === 'w' && !allMatches(br).some((y) => y.m.st === 'play') ? allMatches(br).filter((y) => readyAt(c, br, y) != null).sort((a, b) => readyAt(c, br, a) - readyAt(c, br, b))[0] : null;
  const at = x && x.m.st === 'wait' ? readyAt(c, br, x) : null; return at === Infinity ? 0 : at || (c.status === 'playing' ? 0 : start);
}
// 觀眾席沒有比賽在打時列哪幾場：最近要打的那一輪
function nextGames(br) { const A = allMatches(br).filter((x) => x.m.st !== 'bye'), f = A.find((x) => x.m.st !== 'done') || A[0]; return A.filter((x) => x.s === f.s && x.m.st !== 'done').map((x) => x.m); }
function waitHtml(c) {
  const n = now(), start = t(c, 'starts_at'), tgt = waitAt(c), left = tgt - n, more = tgt > n && tgt !== start, P = wait.role === 'p', T = teamsOf(c), ready = new Set(waitInfo.ready);
  const pair = waitMatch(c), br = c.bracket?.rounds ? c.bracket : null;
  const col = (tm) => {
    if (tm == null || tm < 0) return '<div class="wr-team unk"><h4><i></i>對手</h4><p>抽籤後決定</p></div>';
    const names = T.get(tm) || [], inN = names.filter((x) => ready.has(x.name) || x.fake).length;
    const rr = roles(c, names);
    return `<div class="wr-team${c.me?.team === tm && P ? ' me' : ''}" style="--tc:${tc(tm)}"><h4><i></i>${TN(c, tm)}<small>就位 ${inN}/${names.length}</small></h4>`
      + `<ol data-pg="wr${tm}">${names.map((x, k) => { const on = ready.has(x.name) || x.fake; return `<li class="${on ? 'on' : ''}${x.me ? ' you' : ''}"><span>${esc(x.name)}${x.me ? '（你）' : ''}</span>${rr[k] === 'sub' ? '<small class="sub">替補</small>' : ''}${on ? '<em>就位</em>' : ''}</li>`; }).join('') || '<li class="none">還沒有人</li>'}</ol></div>`;
  };
  // 比賽開打中（觀眾）：列出正在打的每一場，點了進去看
  const liveList = P ? [] : liveGames(c), on = c.status === 'playing' || liveList.length > 0;   // on：台北說開打了、這頁還沒讀到新的賽程表也算
  const hd = FX.held(br, n) && !liveList.length && !(P && myPlaying(c)), ask = asking(c, n);
  const label = hd ? '賽程暫停' : ask ? '報到人數不夠' : more ? (P ? '距離你的下一場' : '距離下一場') : on ? '比賽進行中' : left > 0 ? '距離開賽' : P ? '比賽開始' : '等第一場開打';
  const sub = hd ? (FX.holdText(br, n).replace(/^賽程暫停・?/, '') || '等主辦繼續') : ask ? '等主辦決定' : on ? (P ? (myPlaying(c) ? (myBench(c) ? '你是替補：按下面的鍵進觀眾席看隊友打' : '你這場開打了，馬上帶你進場') : '你的下一場一開打就會帶你進場') : liveList.length ? '點一場進觀眾席' : '下一場準備中') : left > 0 ? (P ? '開賽時人在大廳就會直接帶你進場' : '開打時自動帶你進觀眾席') : (P ? '帶你進場中…' : '比賽房間開好就帶你進觀眾席');
  const mx = br && pair ? (P && c.me ? nextOf(br, c.me.team) : allMatches(br).find((x) => x.m.a === pair[0] && x.m.b === pair[1])) : null;
  const vs = pair ? `<div class="wr-vs">${col(pair[0])}<div class="wr-mid"><b>VS</b>${mx ? `<small>${matchLabel(br, mx.r, mx.i)}</small>` : ''}</div>${col(pair[1])}</div>`
    : `<div class="wr-games">${(br ? nextGames(br) : []).map((m) => `<span><i style="--tc:${tc(m.a)}"></i>${m.a >= 0 ? TN(c, m.a) : '等上一輪'} 對 ${m.b >= 0 ? TN(c, m.b) : '等上一輪'}<i style="--tc:${tc(m.b)}"></i></span>`).join('') || `<span>${c.nteams || 0} 隊報名・${hm(closeAt(c))} 抽籤</span>`}</div>`;
  const need = todo(c) === 'ask' && c.status === 'playing' ? askGame.get(c.id) : '';   // 比賽房等不到人、等我決定：回去看過又進等候室，這裡留一顆鈕
  return `<div class="wr${P ? ' p' : ' w'}">
    <div class="wr-top"><div class="wr-l"><span class="wr-tag">${P ? '選手等候室' : '<i></i>觀眾席'}</span><span class="wr-eye">${ic('user')}${waitInfo.watch} 位觀眾在等</span></div>
    <div class="wr-clock${left <= 0 && !on ? ' go' : ''}" data-at="${hd || ask ? 0 : tgt}"><small>${label}</small><b>${hd ? '暫停中' : ask ? '等待中' : more ? clockText(left) : on ? (P && !myPlaying(c) ? '等待中' : liveList.length || myPlaying(c) ? '直播中' : '準備中') : clockText(left)}</b><span>${sub}</span></div>
    <div class="wr-foot">${P && myPlaying(c) ? `<button type="button" class="b1" data-op="enter">${myBench(c) ? '看隊友比賽' : '進入比賽'}</button>` : P && canBoard(c) ? '<button type="button" class="b2" data-op="board">戰術板</button>' : ''}<button type="button" class="b2" data-op="leave-wait">離開${P ? '等候室' : '觀眾席'}</button></div></div>
    ${c.notice ? `<p class="cup-notice">${esc(c.notice)}</p>` : ''}
    ${ask && (msg || askButtons(c).length) ? `<div class="wr-ask">${msg ? `<p class="cup-msg${msg === good ? ' ok' : ''}" role="status">${esc(msg)}</p>` : ''}${askButtons(c).map(([op, txt, k]) => `<button type="button" class="b${k}" data-op="${op}"${busy ? ' disabled' : ''}>${txt}</button>`).join('')}</div>` : ''}
    ${need ? '<div class="wr-ask"><button type="button" class="b1" data-op="ask-go">有一場等你決定</button></div>' : ''}
    <div class="wr-body">${liveList.length ? `<div class="wr-live">${liveList.map((x) => `<button type="button" class="b1" data-go-watch="${esc(x.room)}">${br ? matchLabel(br, x.r, x.i) : esc(x.round)}　${TN(c, x.a)} 對 ${TN(c, x.b)}・進觀眾席</button>`).join('')}</div>` : vs}
    ${P && c.me && Number.isInteger(c.me.team) ? '<div class="wr-chat-slot"></div>' : ''}</div></div>`;
}
// 觀眾進場：比賽頁網址帶 watch=1（js 端 07-net.js 照觀眾進房、坐觀眾席）
function goWatch(room) { if (wait) watchRoom(wait.id, room); }
// 12-26 使用者「要」（同時打兩場時讓觀眾自己選看哪一場）：以前第一個房號一到就帶進去，另一場看不到
//   → 收到開打等幾秒湊齊：只有一場照舊帶進去，兩場以上留在觀眾席列出來讓他點
const lives = new Map(); let liveTimer = 0;   // 台北說開打的：'r:i' → { room, r, i, a, b, round, at }（賽程表還沒讀到也列得出來）
function liveGames(c) {
  const br = c.bracket?.rounds ? c.bracket : null, out = new Map();
  if (br) for (const { m, r, i } of allMatches(br)) if (m.st === 'play' && m.room) out.set(`${r}:${i}`, { room: m.room, r, i, a: m.a, b: m.b });
  if (wait?.id === c.id) for (const [k, x] of lives) if (!(br && allMatches(br).some((y) => y.r === x.r && y.i === x.i && y.m.st === 'done')) && (!out.has(k) || Date.now() - x.at < 20e3)) out.set(k, x);   // 剛收到的比賽程表新（重打會換房間）
  return [...out.values()];
}
function gotLive(m) {
  const room = String(m.room || ''), [a, b] = Array.isArray(m.teams) ? m.teams : []; if (!/^[A-Za-z0-9]{3,64}$/.test(room)) return;
  lives.set(`${m.r}:${m.i}`, { room, r: m.r, i: m.i, a, b, round: String(m.round || '').slice(0, 24), at: Date.now() });
  if (!liveTimer) liveTimer = setTimeout(liveGo, 3000 + Math.random() * 1500);   // 加亂數：大家不要同一秒一起讀
}
async function liveGo() {
  const seat = () => wait?.role === 'w' && view === 'wait' && dlg?.open && cur?.id === wait.id; liveTimer = 0; if (!seat()) return;
  if (liveGames(cur).length > 1) await loadCur();   // 兩場以上才讀一次賽程表：前一場可能剛打完
  if (!seat()) return;
  const g = liveGames(cur); if (g.length === 1) goWatch(g[0].room); else drawDlg();
}
function watchRoom(id, room, size) {   // size：模式要跟選手一樣，隨機的場地才會是同一個
  if (going || !(id > 0) || !/^[A-Za-z0-9]{3,64}$/.test(room || '')) return;
  if (trying) { trying.watch(id, room); return; }
  going = true; const N = seatN({ size: size ?? (cur?.id === id ? cur : cups.find((x) => x.id === id))?.size });
  const me = 'wch' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  const q = new URLSearchParams({ site: 'bs-shenjing', room, mode: `${N}v${N}`, ranked: '1', watch: '1', cup: String(id | 0), me });
  if (wait) { waitSend(false); clearInterval(waitTick); }
  window.VBLobby?.carry?.(q); { const u = `gym.html?${q}`; if (globalThis.VBGo) VBGo(u); else location.href = u; }
}
// 12-21 等候室隊內聊天：聊天框只做一次，等候室每次重畫就搬進新的位置（focus、打到一半的字都留著）
function chatLines() {
  const ol = talkEl?.querySelector('ol'); if (!ol) return;
  ol.innerHTML = talk.length ? talk.map((x) => `<li class="${x.me ? 'me' : ''}"><b>${esc(x.name)}</b><span>${esc(x.text)}</span></li>`).join('') : '<li class="none">還沒有人說話</li>';
  ol.scrollTop = ol.scrollHeight;
}
function chatFocus() { const i = talkEl?.querySelector('input'); return i && document.activeElement === i ? [i.selectionStart, i.selectionEnd] : null; }   // 重畫前記住游標（拿掉就失焦了）
function mountChat(box, f) {
  const slot = box.querySelector('.wr-chat-slot'); if (!slot) return;
  if (!talkEl) {
    talkEl = document.createElement('div'); talkEl.className = 'wr-chat';
    talkEl.innerHTML = '<h5>隊伍聊天<small>只有隊友看得到</small></h5><ol></ol><form><input name="t" maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="跟隊友說…" aria-label="跟隊友說"><button type="submit" class="b1">送出</button></form>';
    talkEl.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); const inp = e.currentTarget.t, text = inp.value.trim();
      if (!text || !wait) return;
      if (window.VBPartyBridge?.send?.({ k: 'cup-chat', id: wait.id, text })) inp.value = '';
    });
  }
  slot.replaceWith(talkEl); chatLines();
  if (f) { const inp = talkEl.querySelector('input'); inp.focus(); try { inp.setSelectionRange(f[0], f[1]); } catch {} }
}
function cupCss() { if (!document.getElementById('cup-css')) { const st = document.createElement('style'); st.id = 'cup-css'; st.textContent = CSS + FX.CSS + FIT_CSS; document.head.append(st); } }
// 12-21 使用者「盃賽開始的時候也可發公告到大廳讓大家來觀賽」：開打時台北推給大廳（上場的人不會收到），上方橫幅＋「觀賽」
function onAir(m) {
  const id = m.cup?.id | 0, room = String(m.room || ''); if (!id || !/^[A-Za-z0-9]{3,64}$/.test(room)) return;
  if (wait && wait.id === id && wait.role === 'w' || document.querySelector('#cup-onair[data-over], #cup-onair[data-signed]')) return;   // 觀眾席的人會自己被帶進場；正在告訴他自己那場怎麼結束的、隊長幫他報名了，不蓋掉
  const old = document.getElementById('cup-onair'), rooms = new Set(m.e !== 'bench' && old?.dataset.air === String(id) ? old.dataset.rooms.split(' ') : []).add(room), many = m.e !== 'bench' && rooms.size > 1;   // 12-26 同一場盃賽兩場一起開打：合成一條，按了到觀眾席自己選
  old?.remove();
  cupCss();
  const el = document.createElement('div'); el.id = 'cup-onair'; el.setAttribute('role', 'status');
  const tn = Array.isArray(m.tn) ? m.tn : [], nm = (t, k) => (typeof tn[k] === 'string' && tn[k].trim() ? esc(tn[k].trim().slice(0, 12)) : `${L(t)} 隊`);   // 12-22 球隊賽寫隊名
  const team = (t, k) => (Number.isInteger(t) && t >= 0 && t < 16 ? `<i style="--tc:${tc(t)}"></i>${nm(t, k)}` : '?');
  el.innerHTML = `<span class="oa-tag"><i></i>${m.e === 'bench' ? '你是替補' : '盃賽直播'}</span><span class="oa-txt"><b>${esc(String(m.cup?.name || '盃賽').slice(0, 20))}</b>${many ? `${rooms.size} 場同時開打` : `<small>${esc(String(m.round || '').slice(0, 16))}</small>${team(m.a, 0)}<em>對</em>${team(m.b, 1)}`}</span>`
    + `<button type="button" class="oa-go">${many ? '選一場看' : '觀賽'}</button>` + '<button type="button" class="oa-x" aria-label="關掉">✕</button>';
  if (m.e !== 'bench') { el.dataset.air = id; el.dataset.rooms = [...rooms].join(' '); }
  el.querySelector('.oa-go').onclick = () => { el.remove(); if (many) pickSeat(id); else watchRoom(id, room, m.cup?.size); };
  el.querySelector('.oa-x').onclick = () => el.remove();
  document.documentElement.append(el);   // 掛在 html：大廳 body 有 zoom
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 30e3);
}
// 橫幅「選一場看」：打開這場盃賽的觀眾席，列出正在打的每一場
async function pickSeat(id) {
  if (!cups.some((x) => x.id === id)) await load(true);
  await openCup(id); if (cur?.id !== id) return;
  enterWait('w'); setTimeout(() => { if (view === 'wait' && cur?.id === id && !liveGames(cur).length) loadCur(); }, 4000);   // 剛開打那幾秒賽程表可能還沒存好：再讀一次
}
// 12-24 休息或改天之後，自己隊下一場快開打：開打前 30、5 分鐘橫幅提醒
function soonBar(m) {
  const id = m.cup?.id | 0, at = +m.at || 0; if (!id || !(at > 0) || (wait && wait.id === id)) return;
  if (signedBarEl()) signedLater(); document.getElementById('cup-onair')?.remove(); cupCss();
  const el = document.createElement('div'); el.id = 'cup-onair'; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="oa-tag">快開打了</span><span class="oa-txt"><b>${esc(String(m.cup?.name || '盃賽').slice(0, 20))}</b><small>${esc(String(m.round || '').slice(0, 24))}</small>${FX.whenText(at, now())} 開打</span><button type="button" class="oa-go">查看</button><button type="button" class="oa-x" aria-label="關掉">✕</button>`;
  el.querySelector('.oa-go').onclick = () => { el.remove(); openCup(id); }; el.querySelector('.oa-x').onclick = () => el.remove();
  document.documentElement.append(el); setTimeout(() => el.remove(), 60e3);
}
// 12-26 主辦判定、棄賽、取消的那一刻不在比賽裡（斷線、關掉網頁）：回到大廳跟他說那場怎麼結束的。台北每次連上大廳都會送，比賽頁看過、這裡跳過的就不再跳
function overBar(m) {
  const id = m.cup?.id | 0, room = String(m.room || ''), why = String(m.why || '').slice(0, 80).replace('，回大廳等開打', ''); if (!id || !room || !why) return;
  try { if (localStorage.getItem('vb.cup.over') === room) return; localStorage.setItem('vb.cup.over', room); } catch { /* 存不了：照樣說 */ }
  if (signedBarEl()) signedLater(); document.getElementById('cup-onair')?.remove(); cupCss();
  const el = document.createElement('div'); el.id = 'cup-onair'; el.dataset.over = room; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="oa-tag">比賽結束</span><span class="oa-txt"><b>${esc(String(m.cup?.name || '盃賽').slice(0, 20))}</b><small>${esc(String(m.round || '').slice(0, 24))}</small><span>${esc(why)}</span></span><button type="button" class="oa-go">查看</button><button type="button" class="oa-x" aria-label="關掉">✕</button>`;
  el.querySelector('.oa-go').onclick = () => { el.remove(); openCup(id); }; el.querySelector('.oa-x').onclick = () => el.remove();
  const put = () => (dlg?.open ? dlg : document.documentElement).append(el); put(); dlg?.addEventListener('close', () => { if (el.isConnected) put(); }, { once: true });   // 盃賽頁開著會蓋住大廳：放進那一頁，關掉再移出來
  setTimeout(() => el.remove(), 60e3);
}
// 12-28 使用者「要」：隊長幫隊員報名球隊賽，隊員要收到通知。大廳本來就會讀的清單裡有「我在哪一隊」→ 每場跳一次，等他按（漏看會被扣信譽分數，所以不自己消失；按了才算看過，被別條橫幅蓋掉的之後再跳）；
//   要說的時候才讀那一場一次（拿隊名，順便確認他現在還在名單上）。被換掉、退出報名、取消：還在畫面上的收掉。當下就在大廳的人由台北轉告（cup-team → e:'team'）
//   說過的記在這台裝置（帳號:盃賽編號），換帳號分開算
const SIGNED = 'vb.cup.signed'; let signing = false, signedWait = 0;
const store = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const toldKey = (id) => `${store('vb.account.owner') || ''}:${id}`, toldMem = new Set();
const told = (id) => { if (toldMem.has(toldKey(id))) return true; try { return JSON.parse(store(SIGNED) || '[]').includes(toldKey(id)); } catch { return false; } };
function setTold(id, on) {
  if (trying || told(id) === on) return; const k = toldKey(id); toldMem[on ? 'add' : 'delete'](k);
  try { const a = JSON.parse(store(SIGNED) || '[]').filter((x) => x !== k); if (on) a.push(k); localStorage.setItem(SIGNED, JSON.stringify(a.slice(-40))); } catch { /* 存不了：這次開著的時候不重複就好 */ }
}
const signedUp = (c) => !!c && isTeamCup(c) && c.status === 'open' && Number.isInteger(c.me?.team) && !c.me.checked && now() < closeAt(c);   // 報到過、報到截止了就不用說
const signedBarEl = () => document.querySelector('#cup-onair[data-signed]');
function signedCheck() {
  if (trying) return;
  const bar = signedBarEl(); if (bar && !signedUp(cups.find((c) => c.id === +bar.dataset.signed))) bar.remove();
  for (const c of cups) if (isTeamCup(c) && !c.me) setTold(c.id, false);   // 不在名單上了：之後又被報名要再說一次
  const c = cups.find((x) => signedUp(x) && !told(x.id)); if (!c || signing || document.hidden || signedBarEl()) return;
  if (document.getElementById('cup-onair') || document.querySelector('dialog[open]')) { signedLater(); return; }   // 別的橫幅先講完、面板關掉再說（只看畫面，不連線）
  signing = true;
  api('get', c.id, null).then((v) => { signing = false; if (trying || !v?.id) return; take(v); if (signedUp(v)) signedBar(v); else signedCheck(); }, () => { signing = false; });
}
function signedLater() { clearTimeout(signedWait); signedWait = setTimeout(signedCheck, 15e3); }
document.addEventListener('close', (e) => { if (e.target?.tagName === 'DIALOG') setTimeout(signedCheck, 300); }, true);
function signedBar(c) {
  if (told(c.id)) return; if (document.getElementById('cup-onair') || document.querySelector('dialog[open]')) { signedLater(); return; }
  cupCss();
  const el = document.createElement('div'), tn = c.squads?.find?.((s) => s.t === c.me.team)?.name; el.id = 'cup-onair'; el.dataset.signed = c.id; el.setAttribute('role', 'status');
  el.innerHTML = `<span class="oa-tag">盃賽報名</span><span class="oa-txt"><b data-raw>${esc(String(c.name || '盃賽').slice(0, 20))}</b><span>${tn ? `<u data-raw>${esc(tn)}</u> ` : ''}<span>幫你報名了</span></span><small>${FX.whenText(t(c, 'starts_at'), now())} 開打，沒報到由替補或電腦代打${minus() ? `，${minus()}` : '，扣信譽分數'}</small></span><button type="button" class="oa-go">查看</button><button type="button" class="oa-x" aria-label="關掉">✕</button>`;
  const done = () => { setTold(c.id, true); el.remove(); signedCheck(); };
  el.querySelector('.oa-go').onclick = () => { done(); openCup(c.id); }; el.querySelector('.oa-x').onclick = done;
  document.documentElement.append(el); underTop(el); const iv = setInterval(() => (el.isConnected ? underTop(el) : clearInterval(iv)), 400);   // 跳出來時大廳可能還沒排好，之後鈕才出現、變大小：還在的時候一直跟著
}
// 會一直停著：放在右上那排功能鈕下面，不擋到（大廳介面 12-28 提醒）
function underTop(el) { const b = document.querySelector('.l2-top')?.getBoundingClientRect(); const y = b?.height ? `${Math.round(b.bottom + 8)}px` : ''; if (y && el.style.top !== y) el.style.top = y; }
document.addEventListener('visibilitychange', () => { if (!document.hidden) signedCheck(); });
const teamsOf = (c) => new Map((c.teams || []).map((x) => [x.t, x.names || []]));
function teamsHtml(c) {
  const T = teamsOf(c), out = new Set(c.bracket?.out || []), open = c.status === 'open' || c.status === 'draft', showCheck = open ? now() >= checkinAt(c) : true;
  const idx = open ? Array.from({ length: c.max_teams }, (_, i) => i) : [...T.keys()].sort((a, b) => a - b);
  if (!idx.length) return '<p class="cup-empty">沒有隊伍</p>';
  const sq = tnMap(c);
  const cols = idx.length <= 4 ? 2 : idx.length <= 9 ? 3 : 4, rows = Math.ceil(idx.length / cols);   // 12-25 不捲：最多 16 隊，格子跟著高度縮
  return `<h3>${window.VBI18n && VBI18n.lang !== 'zh' ? VBI18n.t('參賽隊伍') : '隊伍'}</h3>${teamCupBar(c)}<div class="ct-grid" data-r="${rows}" style="--c:${cols};--r:${rows}">${idx.map((i) => {
    const names = T.get(i) || [], ok = names.filter((x) => x.checked).length, nm = sq.get(i);
    if (isTeamCup(c) && !nm && !names.length) return `<div class="ct empty" style="--tc:${tc(i)}"><b>${L(i)}</b><small>空位</small></div>`;   // 球隊賽：還沒有球隊報的位子
    const sub = out.has(i) ? '棄權' : `${nm ? `<em data-raw>${esc(nm.slice(0, 8))}</em>` : ''}<span>${names.length}/${cupCap(c)}${showCheck && names.length ? `<i class="ck" title="報到 ${ok}"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.5l2.6 2.6L10 3.4"/></svg>${ok}</i>` : ''}</span>`;
    return `<button type="button" class="ct${c.me?.team === i ? ' me' : ''}${names.length >= cupCap(c) ? ' full' : ''}${out.has(i) ? ' out' : ''}" data-team="${i}" style="--tc:${tc(i)}"><b>${L(i)}</b><small>${sub}</small></button>`;
  }).join('')}</div>`;
}
// 12-24 畫面用的小包：盃賽、時間、隊名…（js/cup-flex.js）；brOf＝賽程表，還沒抽籤就畫一張空的
const fxo = (c) => ({ c, now: now(), TN, tc, mine: c.me?.checked || c.status === 'open' ? c.me?.team : undefined, armed, host: sched && runner(c) && ['drawn', 'playing'].includes(c.status) });
const brOf = (c) => (c.bracket?.rounds ? c.bracket : blankBracket(Math.max(2, c.nteams || 0), c));
const codeBox = () => `<label class="cup-code">邀請碼<input name="code" maxlength="12" autocomplete="off" value="${esc(code)}"></label>`;
function rosterHtml(c, i) {
  const SEAT = seatN(c);
  const names = teamsOf(c).get(i) || [], me = c.me, n = now(), canJoin = c.status === 'open' && n < t(c, 'signup_until');
  // 12-22 每隊最多 6～8 人：前 6 位上場、後面替補（抽籤前照報名順序；沒報到的由後面的人遞補）
  const rr = roles(c, names), drawn = !!c.bracket?.rounds, onN = rr.filter((r) => r === 'on').length;
  const rows = names.map((x, k) => `<li class="${x.me ? 'me' : ''}${x.fake ? ' fk' : ''}${rr[k] === 'sub' ? ' sub' : ''}"><span>${esc(x.name)}${x.me ? '（你）' : ''}${x.fake ? '<em>電腦代打</em>' : ''}${rr[k] === 'sub' ? '<small class="sub">替補</small>' : ''}</span>${x.checked ? '<i>已報到</i>' : c.status !== 'open' ? '<i class="no">沒報到</i>' : ''}</li>`).join('')
    + Array.from({ length: drawn ? Math.max(0, SEAT - onN) : Math.max(0, cupCap(c) - names.length) }, (_, k) => `<li class="sl0"><span>${c.status === 'open' ? (names.length + k >= SEAT ? '替補空位' : '空位') : '電腦補上'}</span></li>`).join('');
  let btn = '', tool = '';
  if (c.status === 'open' && me?.team === i && n < closeAt(c)) btn = '<button type="button" class="go b2" data-op="leave">退出比賽</button>';
  else if (isTeamCup(c)) btn = '';   // 球隊賽：隊長在上面幫球隊報名
  else if (canJoin && !me && credit != null && credit < creditNeed) btn = `<button type="button" class="go b0" disabled>信譽 ${credit}，要 ${creditNeed} 才能報名</button>`;
  else if (canJoin && names.length < cupCap(c)) btn = `<button type="button" class="go b1" data-op="join" data-t="${i}">${me ? '換到這隊' : c.fee > 0 ? `加入這隊（${c.fee} 金幣）` : '加入這隊'}${names.length >= SEAT ? '・替補' : ''}</button>`;
  else if (canJoin) btn = '<button type="button" class="go b0" disabled>這隊滿了</button>';
  if (sched && c.locked && !me && canJoin && !isTeamCup(c) && !(credit != null && credit < creditNeed)) btn = `<div class="jn">${codeBox()}${btn}</div>`;
  if (sched && runner(c) && n < (c.status === 'open' ? closeAt(c) : Infinity) && ['open', 'drawn', 'playing'].includes(c.status)) tool += FX.rosterTool(brOf(c), i, names, fxo(c));   // 12-24 主辦：移人、請出去、整隊退出、判退賽
  // 12-18 使用者「測試站要怎麼模擬加入人物」→「做加假人」：測試員在報到截止前可以加假人（一律算已報到，比賽時電腦代打）、清掉這隊的假人（supabase/061）
  const fk = names.filter((x) => x.fake).length;
  if (tester && c.status === 'open' && n < closeAt(c)) tool += `<div class="fk-row">${names.length < cupCap(c) ? `<button type="button" class="b2" data-op="fake" data-t="${i}" data-n="1">加 1 個假人</button><button type="button" class="b2" data-op="fake" data-t="${i}" data-n="${Math.max(1, SEAT - names.length)}">${names.length < SEAT ? '補滿假人' : '加 1 個假人'}</button>` : ''}${fk ? `<button type="button" class="b0" data-op="fake" data-t="${i}" data-n="0">清掉假人</button>` : ''}</div>`;
  return `<div class="cup-ros" style="--tc:${tc(i)}"><div class="rh"><button type="button" data-ros="x" aria-label="回到隊伍">‹</button><i></i><b>${TN(c, i)}</b><span>${names.length}/${cupCap(c)}</span></div><div class="rb"><div class="rm"><ol data-pg="ros">${rows}</ol></div>${btn || tool ? `<div class="rm rx"><div data-pg="rosx">${btn ? `<div>${btn}</div>` : ''}${tool}</div></div>` : ''}</div></div>`;
}
function heroSub(c) {
  if (stale(c)) return '比賽中斷';
  if (c.status === 'playing') return nextDay(c) || '比賽進行中';
  if (c.status === 'done') return '已結束';
  if (c.status === 'cancelled') return '已取消';
  const u = until(t(c, 'starts_at')); return u ? `${u}開賽` : '';
}
function factsHtml(c, br) {
  const early = t(c, 'starts_at') - t(c, 'signup_until') > 6 * 60e3;
  return [`${ic('ball')}${vsText(c)}${isTeamCup(c) ? '・球隊賽' : ''}`, c.format ? `${ic('tro')}${FX.FMT[br.fmt && c.bracket ? br.fmt : c.format]}${c.third && c.format !== 'rr' ? '・有季軍戰' : ''}` : '', `${ic('clock')}${fmt(c)}${c.best_final && c.best_final !== c.best_of ? `・決賽${FX.BO[c.best_final]}` : ''}`, c.rest_min > 1 ? `${ic('clock')}兩場中間休息 ${c.rest_min} 分鐘` : '',
    c.status === 'open' && early ? `${ic('cal')}${FX.whenText(t(c, 'signup_until'), now())} 報名截止` : '', c.locked ? `${ic('user')}${c.code ? `邀請碼 ${esc(c.code)}` : '要邀請碼'}` : '', lvText(c) ? `${ic('up')}${lvText(c)}` : '', ['draft', 'open'].includes(c.status) ? '' : `${ic('team')}每隊至少 ${c.min_humans} 人報到`,
    cupCap(c) > seatN(c) ? `${ic('user')}每隊最多 ${cupCap(c)} 人（${cupCap(c) - seatN(c)} 位替補）` : '', `${ic('coin')}${feeText(c)}${(isTeamCup(c) ? c.team_fee : c.fee) > 0 ? ' 金幣' : ''}`]
    .filter(Boolean).map((x) => `<li>${x}</li>`).join('') + `<li class="gold">${ic('tro')}冠軍稱號「${esc(c.title)}」</li>${c.gift ? `<li class="gold">${ic('tro')}${GIFT[c.gift] || ''}</li>` : ''}${cashOf(c) ? `<li class="gold">${ic('coin')}${cashText(c)}</li>` : ''}${c.won > 0 ? `<li class="gold">${ic('coin')}你分到 ${c.won} 金幣</li>` : ''}`
    + ((c.hosts || []).length ? `<li class="cup-hosts">主辦　${c.hosts.map((h) => esc(h.name) + (h.ok ? '' : '（待同意）')).join('・')}</li>` : '');
}
const rulesHtml = (c, br) => `<ul class="cup-facts" data-pg="rules">${c.about ? `<li class="cd-about">${esc(c.about)}</li>` : ''}${isPhone() ? factsHtml(c, br) : ''}</ul>`;
function detailHtml(c) {
  const br = brOf(c), o = fxo(c);
  const btn = barButtons(c), out = c.bracket?.out || [], mine = c.me?.checked || c.status === 'open' ? c.me?.team : undefined;
  const cap = asking(c) ? '' : !c.bracket?.rounds ? (c.status === 'open' ? (c.draw === 'order' ? '照隊伍順序排對戰' : `${FX.whenText(closeAt(c), now())} 抽籤`) : '') : out.length ? `棄權　${out.map((x) => TN(c, x)).join('、')}` : '';
  const facts = isPhone() ? '' : factsHtml(c, br);   // 手機：規則收進右邊的分頁，高度留給賽程表
  const sub = heroSub(c), wide = sideKind(c, br, o);
  // 12-25 使用者「不想要會捲動到頁面」：一場的頁面固定一個畫面高。上面兩行（時間＋狀態＋按鈕、規則），剩下的高度全給賽程表和右邊，賽程表整張縮進去；
  //   右邊放不下的清單分頁（fitPages）；打完的頒獎台從最上面搬進左邊的分頁
  return `<div class="cd"><div class="cd-hero"><div class="cd-when"><b>${day(t(c, 'starts_at'))}</b>${sub ? `<span>${sub}</span>` : ''}</div>
      <div class="cup-bar"><span class="cup-state">${stateLine(c)}${cap ? `<small>${cap}</small>` : ''}</span>${btn.map(([op, label, k]) => `<button type="button" class="b${k}"${op ? ` data-op="${op}"` : ' disabled'}${busy ? ' disabled' : ''}>${label}</button>`).join('')}</div></div>
    ${['draft', 'open'].includes(c.status) ? `<p class="cup-ns">${noshowText(c)}</p>` : ''}
    ${facts ? `<ul class="cup-facts">${facts}</ul>` : ''}
    ${c.notice && live(c) ? `<p class="cup-notice">${esc(c.notice)}</p>` : ''}
    ${msg ? `<p class="cup-msg${msg === good ? ' ok' : ''}" role="status">${esc(msg)}</p>` : ''}
    <div class="cup-body${wide ? ' ' + wide : ''}"><div class="cup-br">${mainHtml(c, br, mine, o)}</div>
      <div class="cup-side">${sideHtml(c, br, o)}</div></div></div>`;
}
// 左邊：兩隊畫對戰卡、單淘汰畫賽程表、循環賽畫積分表；分組＋淘汰可以切換
function mainHtml(c, br, mine, o) {
  const drawn = !!c.bracket?.rounds, F = forecast(c, br, o.now), R = br.rounds.length;
  const pod = c.status === 'done' && drawn && podOf(c).length > 0, vs = R === 1 && !br.pre?.length;
  const table = () => (drawn ? FX.tablesHtml(br, o) : `<p class="cup-empty">${br.groups.length > 1 ? `${c.nteams} 隊分 ${br.groups.length} 組，組內每隊都打一場，每組前兩名進淘汰賽` : '每隊都跟其他隊打一場，照勝場排名'}</p>`);
  const x3 = br.third && br.third.st !== 'bye' ? allMatches(br).find((x) => x.r === THIRD) : null, nm = (t) => { if (!(t >= 0) || t == null) return '<tspan>？</tspan>'; const n = tnMap(c).get(t); return `<tspan class="${br.third.w === t ? 'w' : ''}">${n ? esc(n.length > 5 ? n.slice(0, 5) + '…' : n) : TN(c, t)}</tspan>`; };
  const ko = () => (vs ? vsHtml(c, br, mine) : !R ? table() : bracketSvg(br, mine, (r) => bestOf(c, br, r), { trophy: TROPHY(c), tn: tnMap(c), wide: Object.keys(c.plan || {}).length > 0, time: (r, i) => FX.timeText(c, br, allMatches(br).find((x) => x.r === r && x.i === i), F, o.now, true),
    third: x3 && [nm(br.third.a), nm(br.third.b), br.third.st === 'done' ? FX.scoreText(br.third, c.best_of) : FX.timeText(c, br, x3, F, o.now, true)] }));
  const tabs = [...(pod ? [['pod', '頒獎典禮']] : []), ...(br.pre?.length && R ? [['pre', '分組賽'], ['ko', '淘汰賽']] : pod ? [['ko', '賽程']] : [])];
  if (!tabs.length) return ko();
  const cur2 = tabs.some(([k]) => k === mainTab) ? mainTab : pod ? 'pod' : drawn && br.pre.flat().every((m) => m.st === 'done') ? 'ko' : 'pre';
  return `<div class="cs-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${cur2 === k}" data-main="${k}">${l}</button>`).join('')}</div>${cur2 === 'pod' ? podiumBlock(c) : cur2 === 'ko' ? ko() : table()}`;
}
// 右邊：隊伍、場次時間表、主辦現場面板
const gameOf = (br, o) => { if (!game || !o.host) return null; const [r, i] = game.split(':').map(Number), x = allMatches(br).find((y) => y.r === r && y.i === i); return x && x.m.a >= 0 && x.m.b >= 0 ? x : null; };
function sideTabs(c, br) {
  const many = allMatches(br).filter((x) => x.m.st !== 'bye').length > 1, run = sched && runner(c) && ['open', 'drawn', 'playing'].includes(c.status);
  const tabs = [['teams', '隊伍'], ...(many ? [['games', '時間表']] : []), ...(c.about || isPhone() ? [['rules', '規則']] : []), ...(run ? [['run', '主辦']] : [])];
  return { tabs, on: tabs.some(([k]) => k === side) ? side : 'teams' };   // 12-25 場次改成整排一次看完；一打開先看賽程表＋隊伍
}
// 右邊要多寬：名單、一場的工具寬一點；場次、主辦面板整排（賽程表先收起來）
function sideKind(c, br, o) {
  if (pick || roster != null || gameOf(br, o)) return 'w';
  const { on } = sideTabs(c, br); return on === 'run' || on === 'games' || (on === 'rules' && isPhone()) ? 'full' : on === 'rules' || (c.max_teams || 0) > 9 ? 'm' : '';
}
function sideHtml(c, br, o) {
  if (pick) return pickHtml(c); if (roster != null) return rosterHtml(c, roster);
  const x = gameOf(br, o); if (x) return FX.gameTool(br, x, o);
  const { tabs, on } = sideTabs(c, br);
  const bar = tabs.length > 1 ? `<div class="cs-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${on === k}" data-side="${k}">${l}</button>`).join('')}</div>` : '';
  return bar + (on === 'games' ? FX.gamesHtml(br, o) : on === 'run' ? FX.runHtml(br, o) : on === 'rules' ? rulesHtml(c, br) : teamsHtml(c));
}
// 12-25 不捲：標了 data-pg 的清單放不下就分頁（‹ 1／2 ›）；重畫、轉方向、改視窗大小都重算
const pgAt = {};
function fitPages() {
  if (!dlg?.open) return;
  const all = [...dlg.querySelectorAll('.cup-in [data-pg]')];
  for (const el of all) { if (el.nextElementSibling?.matches('.cup-pg')) el.nextElementSibling.remove(); el.classList.remove('tall'); for (const k of el.children) { k.hidden = false; k.classList.remove('pg-top'); } }
  // 12-25 使用者「這個是怎樣 被壓縮成這樣」：整隊的名單要一次看完——旁邊那一欄放不下就換成整排
  const ros = all.find((el) => /^(ros|pick)$/.test(el.dataset.pg)), bd = ros?.closest('.cup-body'); if (bd) {
    const cd = bd.parentElement, over = () => [...bd.querySelectorAll('.cup-ros [data-pg]')].some((x) => x.scrollHeight > x.clientHeight + 1);
    cd.classList.remove('lean'); bd.classList.remove('full'); if (over()) { bd.classList.add('full'); if (over()) cd.classList.add('lean'); }   // 整排還放不下（視窗很矮）：看名單時先不寫那排規則
  }
  for (const el of all) {
    const kids = [...el.children];
    if (!el.clientHeight || el.scrollHeight <= el.clientHeight + 1) continue;
    const nav = document.createElement('div'); nav.className = 'cup-pg'; nav.innerHTML = '<button type="button" data-pgn="-1" aria-label="上一頁">‹</button><b></b><button type="button" data-pgn="1" aria-label="下一頁">›</button>'; el.after(nav);
    const max = el.clientHeight, at = [0];
    if (kids.some((k) => k.offsetHeight > max)) { nav.remove(); el.classList.add('tall'); continue; }   // 視窗矮到連一塊都放不下：這一格自己捲，不要切掉一半
    const head = (k) => k.matches('.cl-sec');
    for (let s = 0; s < kids.length;) {
      const top = kids[s].offsetTop; let i = s + 1; while (i < kids.length && kids[i].offsetTop + kids[i].offsetHeight - top <= max) i++;
      if (i < kids.length && i - 1 > s && head(kids[i - 1])) i--;
      if (i < kids.length) at.push(i); for (let k = s; k < i; k++) kids[k].hidden = true; s = i;
    }
    const p = pgAt[el.dataset.pg] = Math.max(0, Math.min(at.length - 1, pgAt[el.dataset.pg] || 0));
    kids.forEach((k, i) => { k.classList.toggle('pg-top', i === at[p]); k.hidden = i < at[p] || i >= (at[p + 1] ?? kids.length); });
    nav.querySelector('b').textContent = `${p + 1}／${at.length}`; nav.firstChild.disabled = p === 0; nav.lastChild.disabled = p === at.length - 1;
  }
}

// 12-20 使用者「打完全確定名次的是不是要有頒獎畫面」：比賽結束的盃賽，最上面放頒獎台（冠軍、亞軍、季軍＋隊員、冠軍稱號）
//   頒獎台只放有報到的人（真人在前、假人在後；真人帶帳號外觀 look，064）
const podTeams = (c) => new Map([...teamsOf(c)].map(([t, ns]) => [t, ns.filter((n) => n.checked).map((n) => ({ name: n.name, look: typeof n.look === 'string' ? n.look : '' }))]));
const podOf = (c) => { const sq = tnMap(c); return podiumOf(c.bracket).map((x) => (sq.has(x.t) ? { ...x, tn: sq.get(x.t) } : x)); };   // 12-22 隊名（3D 台子的牌子也寫）
function podiumBlock(c) { podiumCss(); return `<div class="cup-pod">${podiumHtml(podOf(c), podTeams(c), { name: c.name, title: c.title, mine: c.me?.team, tn: tnMap(c) })}</div>`; }

// ---------- 12-22 球隊賽：隊長／副隊長幫球隊報名（supabase/071 cup_team_pick／cup_team_join／cup_team_leave） ----------
function teamCupBar(c) {
  if (!isTeamCup(c)) return '';
  const n = now(), open = c.status === 'open' && n < t(c, 'signup_until'), mine = c.cap;
  if (!mine) return c.status === 'open' && !c.me ? '<p class="ros-note">球隊賽：請你的隊長或副隊長幫球隊報名</p>' : '';
  if (mine.slot == null) return open ? `<div class="tc-bar"><button type="button" class="b1" data-op="tpick">幫「${esc(mine.name)}」報名${c.team_fee > 0 && !tester ? `（${c.team_fee} 金幣）` : ''}</button></div>` : '';
  if (!(c.status === 'open' && n < closeAt(c))) return '';
  return `<div class="tc-bar">${open ? '<button type="button" class="b2" data-op="tpick">改名單</button>' : ''}<button type="button" class="b0" data-op="tleave">${armed === 'tleave' ? '再按一次：退出報名、拿回報名費' : '球隊退出報名'}</button></div>`;
}
function pickHtml(c) {
  const SEAT = seatN(c);
  const P = pick, sel = P.sel, full = sel.length >= cupCap(c), first = P.slot == null;
  const rows = P.members.map((m) => {
    const k = sel.indexOf(m.u), low = !tester && m.lv < (c.min_lv || 1), poor = m.cr != null && m.cr < P.need && m.pick == null, off = m.other || ((low || poor) && k < 0);
    const tag = k >= 0 ? `<b class="pk-n">${k + 1}</b><small>${k < SEAT ? '上場' : '替補'}</small>` : m.other ? '<small>已在別隊</small>' : poor ? `<small>信譽 ${m.cr}</small>` : low ? `<small>Lv${m.lv} 不夠</small>` : '<b class="pk-n off"></b>';
    return `<li><button type="button" class="pk${k >= 0 ? ' on' : ''}" data-pk="${esc(m.u)}"${off || (k < 0 && full) ? ' disabled' : ''}><span>${esc(m.name)}${m.role === 'owner' ? '<em>隊長</em>' : m.role === 'vice' ? '<em>副隊長</em>' : ''}</span>${tag}</button></li>`;
  }).join('');
  return `<div class="cup-ros pick"><div class="rh"><button type="button" data-op="tcancel" aria-label="取消">‹</button><i></i><b>${esc(P.team)}</b><span>${sel.length}/${cupCap(c)}</span></div>`
    + `<p class="ros-note">照點的順序排：前 ${SEAT} 位上場${cupCap(c) > SEAT ? `、第 ${SEAT + 1}～${cupCap(c)} 位替補` : ''}；被勾的人自己還是要報到</p><ol class="pk-list" data-pg="pick">${rows}</ol>`
    + `${sched && c.locked && first ? codeBox() : ''}<button type="button" class="go b1" data-op="tsave"${sel.length ? '' : ' disabled'}>${first ? `報名${c.team_fee > 0 && !tester ? `（付 ${c.team_fee} 金幣）` : ''}` : '儲存名單'}</button></div>`;
}
async function openPick(c) {
  busy = true; msg = ''; drawDlg();
  try { const r = await api('tpick', c.id); if (r && Array.isArray(r.members)) { pick = { team: r.team || '我的球隊', slot: r.slot ?? null, need: r.need || 0, members: r.members, sel: r.members.filter((m) => m.pick != null).sort((a, b) => a.pick - b.pick).map((m) => m.u) }; roster = null; } }
  catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; drawDlg();
}
function togglePick(u) {
  if (!pick || !cur) return;
  const k = pick.sel.indexOf(u);
  if (k >= 0) pick.sel.splice(k, 1); else if (pick.sel.length < cupCap(cur)) pick.sel.push(u);
  drawDlg();
}

// 辦比賽表單（10 等以上）
function nextEight() { const d = new Date(now() + 24 * 3600e3); d.setHours(20, 0, 0, 0); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }
let myLv = 0;
// 辦比賽表單；e＝要修改的那場（12-17 使用者「按辦了就不能編輯了這不對」→ 主辦報名截止前都能改，supabase/060）
const localDt = (ms) => { const d = new Date(ms), p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const opts = (list, v) => list.map(([val, txt]) => `<option value="${val}"${String(val) === String(v) ? ' selected' : ''}>${txt}</option>`).join('');
const sizeMoved = (keep) => !!keep?.size && !!keep.sizeWas && keep.size !== keep.sizeWas;   // 剛換幾人制：每隊人數、至少報到重新給
function hostHtml(e, keep) {
  const src = e || copyFrom, low = !e && !tester && myLv && myLv < 10, feeLock = e && e.n > 0, modeLock = e && (e.n > 0 || e.nteams > 0);   // copyFrom＝照哪一場再辦一場
  const md = (keep?.mode || (src ? src.mode : 'team')) === 'team' ? 'team' : 'solo';   // 12-31 使用者「個人報名也可以好了」：主辦選（蓋過 12-30 只能球隊報名），新辦的先選球隊賽；換了就重畫：報名費欄跟著換
  const top = e ? '' : low ? '<p class="w2 cup-msg">10 等以上才能辦比賽</p>' : tester ? '<p class="w2 cup-note">測試員：不限等級、不收錢、主辦可以留空（只有自己）</p>' : '';
  const canSize = sizes && !!window.VBPartyBridge?.cz, N = canSize && keep?.size ? seatN({ size: +keep.size }) : seatN(src), subs = sizeMoved(keep) ? Math.max(0, Math.min(2, +keep.roster - +keep.sizeWas)) : src ? cupCap(src) - seatN(src) : 2, least = Math.min(N, src?.min_humans ?? (N === 6 ? 3 : N === 4 ? 2 : 1));   // canSize：資料庫和台北都換好才出現；subs＝幾位替補
  const flex = sched, close = src ? Math.round((t(src, 'starts_at') - t(src, 'signup_until')) / 60e3) : 5, tabs = [['base', '基本'], ...(flex ? [['plan', '賽程']] : []), ['join', '報名']];
  if (!tabs.some(([k]) => k === formTab)) formTab = 'base';
  const mins = (list, v, zero) => opts((list.includes(v) ? list : [...list, v].sort((a, b) => a - b)).map((x) => [x, `${zero}${x >= 1440 ? `${x / 1440} 天` : x >= 60 ? `${x / 60} 小時` : `${x} 分鐘`}`]), v);
  // 12-24 設定變多 → 分成三頁：基本、賽程、報名（手機一頁放得下一個畫面）
  return `<form class="cup-form" autocomplete="off" novalidate><div class="cs-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === formTab}" data-ft="${k}">${l}</button>`).join('')}</div>
    <div class="cf-p" data-p="base"${formTab === 'base' ? '' : ' hidden'}>${top}
    <label class="w2">比賽名稱<input name="cupname" maxlength="20" required autocomplete="off" placeholder="例：週末友誼盃" value="${src ? esc(src.name) : ''}"></label>
    <label class="w2">開賽時間<input name="starts_at" type="datetime-local" required value="${e ? localDt(t(e, 'starts_at')) : nextEight()}"></label>
    ${canSize ? `<label class="w2">幾人制<select name="size"${modeLock ? ' disabled title="已經有人報名，不能改"' : ''}>${opts([[2, '2 對 2'], [4, '4 對 4'], [6, '6 對 6']], N)}</select></label><input type="hidden" name="sizeWas" value="${N}">` : ''}
    <label class="w4 cup-about"><span>比賽說明</span><textarea name="about" maxlength="200" rows="2" placeholder="可留空">${src ? esc(src.about || '') : ''}</textarea></label>
    <label>每局<select name="score_to">${opts([[25, 25], [21, 21], [15, 15]], src?.score_to ?? 25)}</select></label>
    <label>局數<select name="best_of">${opts([[3, '三局兩勝'], [1, '一局'], [5, '五局三勝']], src?.best_of ?? 3)}</select></label>
    <label>最多幾隊<input name="max_teams" type="number" min="2" max="16" step="1" required value="${src?.max_teams ?? 8}"></label>
    <label>冠軍稱號<input name="cuptitle" maxlength="12" autocomplete="off" placeholder="不填＝名稱＋冠軍" value="${src ? esc(src.title) : ''}"></label>
    ${gifts ? `<label>前 4 名獎品<select name="gift">${opts([['', '沒有'], ['tee2027', '2027 球衣']], src?.gift || '')}</select></label>` : ''}
    <fieldset class="w2 cup-tro"><legend>獎盃</legend>${[['cup', '大獎盃'], ['ball', '金色排球']].map(([k, txt]) => `<label><input type="radio" name="trophy" value="${k}"${(src?.trophy === 'ball' ? 'ball' : 'cup') === k ? ' checked' : ''}><img src="assets/img/cup/trophy-${k}.webp" alt=""><span>${txt}</span></label>`).join('')}</fieldset>
    ${e ? '' : `<label>一起主辦<input name="co1" maxlength="20"${tester ? ' placeholder="可留空"' : ' required placeholder="暱稱"'}></label>
    <label>一起主辦<input name="co2" maxlength="20"${tester ? ' placeholder="可留空"' : ' required placeholder="暱稱"'}></label>
    <p class="w2 cup-note">開辦費 1000 三人分攤・兩位同意後公開・有主辦退出就取消全退・報名費打完三人平分（最多 3000）${md === 'team' ? '・球隊報名費由隊長付' : ''}</p>`}
    ${cashOn ? `<fieldset class="cup-cash"><legend>整隊獎金（有進場的人平分）</legend>${[1, 2, 3, 4].map((k) => `<label>第 ${k} 名<input name="cash${k}" type="number" min="0" max="10000" step="100" value="${src?.prize?.[k - 1] || 0}"></label>`).join('')}</fieldset>` : ''}</div>
    ${flex ? `<div class="cf-p" data-p="plan"${formTab === 'plan' ? '' : ' hidden'}>${FX.planPane(src || {})}</div>` : ''}
    <div class="cf-p" data-p="join"${formTab === 'join' ? '' : ' hidden'}>
    <label class="w2">報名方式<select name="mode"${modeLock ? ' disabled title="已經有人報名，不能改"' : ''}>${opts([['team', '球隊賽（球隊報名）'], ['solo', '個人賽（點隊伍加入）']], md)}</select></label>
    <label>每隊最多<select name="roster">${opts([[N, `${N} 人（沒有替補）`], [N + 1, `${N + 1} 人（1 位替補）`], [N + 2, `${N + 2} 人（2 位替補）`]], N + subs)}</select></label>
    <label>每隊至少報到<select name="min_humans">${opts(Array.from({ length: N }, (_, k) => [k + 1, k + 1]), least)}</select></label>
    ${md === 'team' ? `<label>球隊報名費<input name="team_fee" type="number" min="0" max="3000" step="50" value="${src ? src.team_fee || 0 : 500}"${e && e.nteams > 0 ? ' disabled title="已經有球隊報名，不能改"' : ''}></label>`
      : `<label>報名費<input name="fee" type="number" min="0" max="500" step="10" value="${src ? src.fee : 100}"${feeLock ? ' disabled title="已經有人報名，不能改"' : ''}></label>`}
    <label>參加等級<select name="min_lv"${feeLock && !tester ? ' disabled title="已經有人報名，不能改"' : ''}>${opts([1, 3, 5, 10, 15, 20, 30, 50].map((x) => [x, x === 1 ? '不限等級' : `Lv${x} 以上`]), src?.min_lv ?? 5)}</select></label>
    ${flex ? `<label>最高等級<select name="max_lv">${opts([['', '不限等級'], ...[5, 10, 15, 20, 30, 50].map((x) => [x, `Lv${x} 以下`])], src?.max_lv ?? '')}</select></label>
    <label>邀請碼<input name="code" maxlength="12" autocomplete="off" placeholder="不填＝公開" value="${esc(src?.code || '')}"></label>
    <label class="w2">報名截止<select name="close_min">${mins([5, 30, 60, 180, 720, 1440, 2880, 4320], close, '開賽前 ')}</select></label>
    <label class="w2">開放報到<select name="checkin_min">${mins([10, 15, 30, 60, 120, 180], src?.checkin_min ?? 30, '開賽前 ')}</select></label>` : ''}</div>
    ${flex ? '<p class="cx-est" role="status"></p>' : ''}
    ${msg ? `<p class="cup-msg" role="status">${esc(msg)}</p>` : ''}
    <button type="submit" class="b1"${busy || low ? ' disabled' : ''}>${e ? '儲存' : tester ? '發起' : '發起（付 334 金幣）'}</button></form>`;
}
async function submitHost(f) {
  if (busy) return;
  const v = Object.fromEntries(new FormData(f)), at = new Date(v.starts_at), mt = Math.round(+v.max_teams), bad = (m, tab = 'base') => { msg = m; formTab = tab; drawDlg(); };
  if (!String(v.cupname || '').trim()) return bad('要填比賽名稱');
  if (!(at > 0)) return bad('開賽時間不對');
  if (!(mt >= 2 && mt <= 16)) return bad('隊伍數 2～16');
  if (hasEmoji(v.cupname) || hasEmoji(v.cuptitle)) { msg = EMOJI_NAME_MSG; drawDlg(); return; }
  if (badSlur(v.cupname) || badSlur(v.cuptitle)) { msg = NAME_MSG; drawDlg(); return; }
  const edit = view === 'edit' && cur, fx = sched ? FX.readForm(v) : null;
  if (!edit && !tester && !(v.co1 && v.co2)) return bad('要再找兩位一起主辦');
  if (fx?.format === 'rr' && mt > 6) return bad('循環賽最多 6 隊', 'plan');
  if (fx) { const rows = planRows(fx.format, mt), e1 = FX.planError(rows, fx.plan, +at); if (e1) return bad(e1, 'plan'); }
  const inv = String(v.code || '').trim().toUpperCase(); if (inv && !/^[A-Z0-9]{4,12}$/.test(inv)) return bad('邀請碼 4～12 個英文或數字', 'join');
  busy = true; msg = ''; drawDlg();
  try {
    const p = { name: v.cupname, score_to: +v.score_to, best_of: +v.best_of, max_teams: mt, min_humans: +v.min_humans, title: v.cuptitle, min_lv: +v.min_lv || (edit ? edit.min_lv : 5) || 5, trophy: v.trophy === 'ball' ? 'ball' : 'cup', about: String(v.about || '').trim().slice(0, 200) };   // 12-20 參加等級、獎盃（使用者「主辦可選 然後主辦也可以選參加的等級」）
    if (v.fee != null) p.fee = Math.max(0, Math.min(500, Math.round(+v.fee || 0)));   // 有人報名後報名費欄是鎖的（不送）
    if (v.mode != null) p.mode = v.mode === 'team' ? 'team' : 'solo';   // 12-22 報名方式、每隊人數、球隊報名費（071）
    if (v.roster != null) p.roster = Math.round(+v.roster || 8);
    if (v.size != null) p.size = seatN({ size: +v.size });   // 12-30 幾人制（097）；有人報名後那格鎖住、不送
    if (v.team_fee != null) p.team_fee = Math.max(0, Math.min(3000, Math.round(+v.team_fee || 0)));
    if (fx) Object.assign(p, fx, { code: inv, max_lv: v.max_lv ? +v.max_lv : null, close_min: +v.close_min || 5, checkin_min: +v.checkin_min || 30 });   // 12-24 休息、改天、賽制、報名截止（081）
    if (!edit || Math.abs(at - t(cur, 'starts_at')) >= 60e3) p.starts_at = at.toISOString();   // 開賽時間沒動就不送（不然會被「至少 15 分鐘後」擋）
    const r = edit ? await api('edit', cur.id, p) : await api('host', null, { ...p, co: [v.co1, v.co2] }); let giftBad = '';
    if (r && r.id && v.gift != null && v.gift !== (r.gift || '')) { try { await api('gift', r.id, v.gift); r.gift = v.gift || null; } catch (e) { giftBad = e?.message || '獎品沒存到，請到「編輯」再選一次'; } }   // 比賽已經存好了：獎品沒存到只提醒，不能讓他重按又辦一場
    if (r && r.id && v.cash1 != null) { const g = [1, 2, 3, 4].map((k) => Math.max(0, Math.min(10000, Math.round(+v['cash' + k] || 0)))); if (g.some((x, k) => x !== (r.prize?.[k] || 0))) try { await api('prize', r.id, g); r.prize = g.some(Boolean) ? g : null; } catch (e) { giftBad = e?.message || '獎金沒存到，請到「編輯」再填一次'; } }
    if (r && r.id) { take(r); cur = r; view = 'cup'; roster = null; copyFrom = null; if (!edit) coinsChanged(); }
    if (giftBad) msg = giftBad;
  } catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; drawDlg();
}

function drawDlg() {
  if (!dlg?.open) return;
  try { drawIn(); } finally { fitPages(); requestAnimationFrame(fitPages); }   // 第二次：英文、日文換好字以後
}
function drawIn() {
  askDrawn = !!cur && asking(cur);
  const h2 = dlg.querySelector('h2'), back = dlg.querySelector('.cup-back'), box = dlg.querySelector('.cup-in');
  dlg.dataset.view = view === 'cup' && !cur ? 'list' : view;   // 整頁樣式照現在哪一頁換（清單／一場／辦比賽／等候室）
  if (view === 'host' || view === 'edit') { const e = view === 'edit' ? cur : null; h2.textContent = e ? '修改比賽' : '辦比賽'; back.hidden = false; const keep = box.querySelector('form') ? Object.fromEntries([...box.querySelectorAll('form [name]')].filter((i) => i.type !== 'radio' || i.checked).map((i) => [i.name, i.value])) : null;   // 鎖住的欄位也留（循環賽時的季軍戰）
    box.innerHTML = hostHtml(e, keep); if (sizeMoved(keep)) { delete keep.roster; delete keep.min_humans; } if (keep) delete keep.sizeWas; if (keep) for (const [k, val] of Object.entries(keep)) { const el = box.querySelector(`[name="${k}"]`); if (el?.type === 'radio') { const rd = box.querySelector(`[name="${k}"][value="${val}"]`); if (rd) rd.checked = true; } else if (el) el.value = val; }
    const f = box.querySelector('form'); if (f) FX.syncForm(f, keep ? Object.fromEntries(Object.entries(keep).filter(([k, x]) => k.startsWith('plan_') && new Date(x) > 0).map(([k, x]) => [k.slice(5), new Date(x).toISOString()])) : (e || copyFrom)?.plan && e ? e.plan : {}); return; }
  if (view === 'wait' && cur && wait) { h2.textContent = cur.name; back.hidden = false; const f = chatFocus(); if (talkEl) talkEl.remove(); box.innerHTML = waitHtml(cur); mountChat(box, f); return; }
  if (view === 'cup' && cur) { h2.textContent = cur.name; back.hidden = false; const y = box.scrollTop, sig = `${cur.id}:${side}:${game}:${roster}`, kv = sig === sideSig ? [...box.querySelectorAll('.cup-side [name]')].map((i) => [i.name, i.value, i === document.activeElement]) : []; sideSig = sig;
    box.innerHTML = detailHtml(cur); box.scrollTop = y;
    for (const [k, v, f] of kv) { const i = box.querySelector(`.cup-side [name="${k}"]`); if (i) { i.value = v; if (f) i.focus(); } }   // 12-24 打到一半重畫（別人報到、再按一次）：字留著
    const pd = box.querySelector('.cup-pod .pd'); if (pd) upgrade3d(pd, podOf(cur), podTeams(cur), { trophy: cur.trophy }); }   // 12-20 角色頒獎台（比賽結束後每次點進來都看得到）
  else { h2.textContent = '大型盃賽'; back.hidden = true; box.innerHTML = listHtml(); }
}

let sideSig = '';
async function showCup(id) {
  view = 'cup'; roster = null; pick = null; msg = ''; side = mainTab = game = code = ''; for (const k in pgAt) if (k !== 'list') delete pgAt[k];
  const c = cups.find((x) => x.id === id);
  cur = cur && cur.id === id ? cur : c ? { ...c } : null; drawDlg();
  await loadCur(id);
}
async function loadCur(id = cur?.id) {
  if (!id) return;
  try {
    const v = await api('get', id, cur && cur.id === id && cur.teams ? cur.ver : null);
    if (v && v.same) { skew = Date.parse(v.now) - Date.now() || skew; if (asking(cur) !== askDrawn) drawDlg(); return; }   // 沒變：不重畫（變成等主辦決定才畫）
    if (v && v.id) { take(v); cur = v; }
  } catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  drawDlg();
}
function take(v) {   // 一場的最新資料也更新到清單（紅點、隊伍數）
  skew = Date.parse(v.now) - Date.now() || skew;
  const { teams, bracket, ...card } = v;
  cups = cups.some((x) => x.id === v.id) ? cups.map((x) => (x.id === v.id ? { ...x, ...card } : x)) : cups.concat(card);
  if (!trying) try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), skew, list: cups })); } catch {}
  drawTab();
}

// 12-24 主辦工具：改設定走資料庫（cup_plan／cup_stop／cup_put／cup_drop_team），改賽程走台北（cup-run：只有台北會寫賽程表）
let runWait = null, good = '';   // good＝做成功的那句（不用紅字）
function cupRun(id, op, x = {}) {
  if (!window.VBPartyBridge?.send?.({ k: 'cup-run', id, op, ...x })) return Promise.reject(new Error('大廳還沒連上，等一下再按'));
  return new Promise((ok, no) => { clearTimeout(runWait?.t); runWait = { id, op, ok, no, t: setTimeout(() => { runWait = null; no(new Error('伺服器沒有回應，等一下再按')); }, 12e3) }; });
}
const SURE = ['delay', 'draw1', 'draw0', 'start', 'stop', 'now', 'redo', 'win', 'tout', 'putout', 'drop'], RUN = [...SURE, 'hold', 'resume', 'notice', 'plansave', 'put'];
async function runAct(op, el) {
  const c = cur; if (!c || busy) return;
  const key = op + (el.dataset.at != null ? ` data-at="${el.dataset.at}"` : '') + (el.dataset.t != null ? ` data-t="${el.dataset.t}"` : '');
  if (SURE.includes(op) && armed !== key) { armed = key; drawDlg(); setTimeout(() => { if (armed === key) { armed = ''; drawDlg(); } }, 4000); return; }
  const val = (n) => dlg.querySelector(`.cup-side [name="${n}"]`)?.value ?? '', [r, i] = (el.dataset.at || '').split(':').map(Number), T = Number(el.dataset.t);
  armed = ''; busy = true; msg = '';
  try {
    let v = null, say = '';
    if (op === 'notice') { v = await api('plan', c.id, { notice: val('notice').trim() }); say = '公告發布了'; }
    else if (op === 'plansave') {
      const br = brOf(c), rows = FX.rowsOf(c, br), plan = Object.fromEntries(Object.entries(c.plan || {}).filter(([k]) => rows.some((x) => x[0] === k)));   // 12-31 隊伍比預期少、沒有那一輪：那格的時間拿掉（16 隊的「複賽 18:00」留著，只來 8 隊時準決賽改 18:00 會被當成時間重複、存不進去）
      for (const [k] of rows) { const i2 = dlg.querySelector(`.cup-side [name="plan_${k}"]`); if (!i2 || i2.disabled) continue; if (!i2.value) delete plan[k]; else if (!plan[k] || i2.value !== FX.localDt(Date.parse(plan[k]))) plan[k] = new Date(i2.value).toISOString(); }
      const e1 = FX.planError(rows, plan, t(c, 'starts_at')); if (e1) throw new Error(e1);
      v = await api('plan', c.id, { rest_min: +val('rest_min'), courts: +val('courts'), plan }); say = '時間存好了';
    } else if (op === 'stop') { v = await api('stop', c.id, val('stop_why').trim()); say = '比賽取消了，報名費都退了'; }
    else if (op === 'put' || op === 'putout') { v = await api('put', c.id, { name: val('put_who'), t: op === 'put' ? Number(val('put_to')) : null }); if (isTeamCup(c)) tellTeam(c.id); say = op === 'put' ? '移過去了' : '請出去了'; }
    else if (op === 'drop') { v = await api('drop', c.id, T); if (isTeamCup(c)) tellTeam(c.id); say = '整隊退出了'; roster = null; }
    else if (op === 'draw1' || op === 'draw0') { await cupRun(c.id, 'draw', { t: op === 'draw1' ? 1 : 0 }); say = '抽好籤了'; }
    else if (op === 'delay') { v = await api('delay', c.id, 10); say = '報到延長 10 分鐘'; cupRun(c.id, 'sync').catch(() => {}); }
    else if (op === 'hold') { await cupRun(c.id, 'hold', { min: +val('hold_min') || 0, why: val('hold_why').trim() }); say = '賽程暫停了'; }
    else if (op === 'resume') { await cupRun(c.id, 'resume'); say = '比賽繼續'; }
    else if (op === 'tout') { await cupRun(c.id, 'out', { t: T }); say = '這隊退賽了'; }
    else { await cupRun(c.id, op, { r, i, ...(op === 'win' ? { w: T } : {}) }); say = { now: '開打了', start: '沒來的位子電腦補，馬上開打', redo: '這場會重打', win: '判定好了' }[op]; game = ''; }
    if (v && v.id) { take(v); cur = v; if (['notice', 'plansave', 'stop'].includes(op) && c.bracket?.rounds) cupRun(c.id, 'sync').catch(() => {}); }   // 改了設定：請台北馬上讀一次
    else await loadCur();
    msg = good = say;
  } catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; draw();
}
// 12-28 球隊名單變了：請台北轉告正在大廳的隊員（只送盃賽編號，誰變了由台北自己比對）。舊的台北不認得就不送，隊員下次進大廳才看到
const tellTeam = (id) => { if (!trying && window.VBPartyBridge?.ct) window.VBPartyBridge.send?.({ k: 'cup-team', id }); };
async function act(op, team) {
  const c = cur; if (!c || busy) return;
  if (op === 'copy') { copyFrom = c; view = 'host'; formTab = 'base'; msg = ''; drawDlg(); return; }   // 12-24 照這場再辦一場
  if (op === 'tpick') { openPick(c); return; }   // 12-22 球隊報名：勾人
  if (op === 'tcancel') { pick = null; msg = ''; drawDlg(); return; }
  if (op === 'tsave') { if (!pick?.sel.length) return; op = 'team'; team = pick.sel.slice(); }
  if (['quit', 'kick', 'go', 'tleave'].includes(op) && armed !== op) { armed = op; drawDlg(); setTimeout(() => { if (armed === op) { armed = ''; drawDlg(); } }, 4000); return; }   // 退出主辦會取消整場、踢人、提早開打：按兩次
  armed = '';
  if (op === 'join') team = { t: team, code: c.me ? '' : code.trim() };   // 12-24 有邀請碼的比賽：第一次加入要帶
  if (op === 'team') team = { users: team, code: c.cap?.slot == null ? code.trim() : '' };
  if (op === 'edit') { view = 'edit'; formTab = 'base'; msg = ''; drawDlg(); return; }
  if (op === 'enter') { benchWant = c.id; window.VBPartyBridge?.send?.({ k: 'cup-enter' }); msg = myBench(c) ? '帶你進觀眾席…' : '帶你回到比賽…'; drawDlg(); return; }
  if (op === 'wait' || op === 'watch') { enterWait(op === 'wait' ? 'p' : 'w'); return; }
  if (op === 'leave-wait') { leaveWait(); return; }
  if (op === 'board') { import('./cup-room.js').then((M) => M.openCupRoom(c.id)).catch(() => {}); return; }
  if (op === 'ask-go') { leaveWait(false); view = 'cup'; side = 'games'; game = askGame.get(c.id) || ''; drawDlg(); loadCur(); return; }
  busy = true; msg = ''; drawDlg();
  try { const v = await api(op, c.id, team); if (v && v.id) { take(v); cur = v; if (op === 'leave') roster = null; if (op === 'team') { setTold(c.id, true); pick = null; msg = '球隊報名好了：被勾的人記得自己報到'; } if (op === 'tleave') msg = '球隊退出報名了'; if (op === 'team' || op === 'tleave') tellTeam(c.id); if (op !== 'checkin' && op !== 'go') coinsChanged(); if (op === 'go') msg = '報到截止了，1 分鐘後開打'; } }
  catch (e) { msg = e?.message || '比賽暫時連不上，請稍後再試'; }
  busy = false; draw();
}

// 大廳整頁有縮放（body zoom，電腦版 16:9 介面）：面板照縮放後的大小算，才不會比畫面高
function fitDlg() { dlg?.style.setProperty('--bz', String(parseFloat(getComputedStyle(document.body).zoom) || 1)); }
addEventListener('resize', () => { if (dlg?.open) fitDlg(); });
export async function openCup(id) {
  if (!CUP_OPEN) return;
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'cup-panel'; dlg.setAttribute('aria-label', '大型盃賽');
    dlg.innerHTML = '<header><button type="button" class="cup-back" aria-label="回到比賽清單" hidden>‹</button><h2></h2><button type="button" class="cup-x" aria-label="關閉">✕</button></header><div class="cup-in"></div>';
    dlg.addEventListener('click', (e) => {
      const el = e.target;
      if (el === dlg || el.closest('.cup-x')) { dlg.close(); return; }
      if (el.closest('.cup-back') && view === 'wait') { leaveWait(); return; }
      const gw = el.closest('[data-go-watch]'); if (gw) { goWatch(gw.dataset.goWatch); return; }
      if (el.closest('.cup-back') && view === 'edit') { view = 'cup'; msg = ''; drawDlg(); return; }   // 修改比賽：返回那一場
      if (el.closest('.cup-back')) { view = 'list'; cur = null; roster = null; pick = null; msg = ''; armed = ''; drawDlg(); return; }
      if (el.closest('[data-go="host"]')) { view = 'host'; msg = ''; copyFrom = null; formTab = 'base'; api('me').then((r) => { gotMe(r); if (view === 'host') drawDlg(); }, () => {}); import('./progress.js').then((P) => { const p = P.cachedProgress?.(); myLv = p ? P.levelOf(p.exp) : 0; if (view === 'host') drawDlg(); }).catch(() => {}); drawDlg(); return; }
      const row = el.closest('[data-cup]'); if (row) { showCup(Number(row.dataset.cup)); return; }
      if (el.closest('[data-ros]')) { roster = null; drawDlg(); return; }
      const pk = el.closest('[data-pk]'); if (pk && !pk.disabled) { togglePick(pk.dataset.pk); return; }   // 12-22 球隊報名勾人
      const sd = el.closest('[data-side]'); if (sd) { side = sd.dataset.side; game = ''; roster = null; armed = ''; drawDlg(); return; }
      const pn = el.closest('[data-pgn]'); if (pn) { const k = pn.parentElement.previousElementSibling?.dataset.pg; if (k) { pgAt[k] = (pgAt[k] || 0) + Number(pn.dataset.pgn); fitPages(); } return; }
      const mt = el.closest('[data-main]'); if (mt) { mainTab = mt.dataset.main; drawDlg(); return; }
      const gm = el.closest('[data-game]'); if (gm) { game = gm.dataset.game; armed = msg = ''; drawDlg(); return; }
      const ft = el.closest('[data-ft]'); if (ft) { formTab = ft.dataset.ft; const f = ft.closest('form'); f.querySelectorAll('[data-ft]').forEach((x) => x.setAttribute('aria-selected', String(x === ft))); f.querySelectorAll('.cf-p').forEach((x) => { x.hidden = x.dataset.p !== formTab; }); return; }
      const b = el.closest('[data-op]'); if (b && !b.disabled && RUN.includes(b.dataset.op)) { runAct(b.dataset.op, b); return; }
      if (b && !b.disabled) { const T = b.dataset.t != null ? Number(b.dataset.t) : undefined; act(b.dataset.op, b.dataset.op === 'fake' ? { t: T, n: Number(b.dataset.n) } : T); return; }
      const tm = el.closest('[data-team]'); if (tm && /^\d+$/.test(tm.dataset.team)) { roster = Number(tm.dataset.team); msg = ''; drawDlg(); }   // 12-18 隊伍卡少一個引號時讀到「0 style=」→ 名單變成沒有字母的「隊」：只收數字
    });
    dlg.addEventListener('change', (e) => { if (e.target.matches?.('.cup-form select[name="size"], .cup-form select[name="mode"]')) drawDlg(); });   // 換報名方式：報名費欄跟著換；12-30 換幾人制：每隊人數、至少報到跟著換
    dlg.addEventListener('input', (e) => { const f = e.target.closest?.('.cup-form'); if (f && e.target.name !== 'mode') FX.syncForm(f); else if (e.target.name === 'code') code = e.target.value; });   // 12-24 預估時間、改天的格子跟著變
    dlg.addEventListener('submit', (e) => { const f = e.target.closest('.cup-form'); if (f) { e.preventDefault(); submitHost(f); } });
    dlg.addEventListener('keydown', (e) => { const tm = e.target.closest?.('g[data-team]'); if (tm && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); roster = Number(tm.dataset.team); drawDlg(); } });
    dlg.addEventListener('close', () => { clearInterval(openTimer); openTimer = 0; msg = ''; leaveWait(false); if (view === 'wait') view = 'cup'; });
    document.body.append(dlg); new ResizeObserver(() => fitPages()).observe(dlg.querySelector('.cup-in'));
  }
  fitDlg(); if (!dlg.open) dlg.showModal();
  if (!testerAsked) { testerAsked = true; api('me').then((r) => { gotMe(r); if ((tester || sched) && dlg?.open) drawDlg(); }, () => { testerAsked = false; }); }   // 測試員才看得到「加假人」（一個網頁只問一次）
  if (id != null) showCup(id); else { view = 'list'; cur = null; roster = null; drawDlg(); load(true); }   // 點開比賽：讀最新的一次
  // 視窗開著才定時檢查：一場 30 秒（帶版本號，沒變只回一行）、清單 60 秒
  clearInterval(openTimer); let k = 0;
  openTimer = setInterval(() => { if (document.visibilityState !== 'visible') return; k++; if (view === 'cup' || (view === 'wait' && k % 2 === 0)) loadCur(); else if (view === 'list' && k % 2 === 0) load(true); }, 30e3);
}

function draw() {
  for (const c of cups) if (c.host === 'lead' || c.host === 'co') runner(c);   // 12-25 沒點開過比賽頁就被帶進場的主辦，比賽房裡也要有鈕
  drawTab(); drawDlg(); signedCheck();
  // 下一個時間點（報到開放、報到截止、開賽）過 5 秒再讀一次：紅點、按鈕跟著變
  clearTimeout(edgeTimer);
  const n = now(), next = cups.filter((c) => c.status === 'open' || c.status === 'drawn').flatMap((c) => [checkinAt(c), closeAt(c), closeAt(c) + 21e3, t(c, 'starts_at')]).filter((x) => x > n).sort((a, b) => a - b)[0];
  edgeTimer = setTimeout(() => { load(true); if ((view === 'cup' || view === 'wait') && dlg?.open) loadCur(); }, next ? Math.min(next - n + 5000 + Math.random() * 20e3, 6 * 3600e3) : 60 * 60e3);   // 加亂數：大家不要同一秒一起讀
}

const CACHE = 'vb.cups', CACHE_MS = 3 * 60e3;
export async function load(force = false) {
  if (!CUP_OPEN) { draw(); return; }   // 正式站還沒開放：不讀
  if (!force && !trying) {   // 3 分鐘內讀過就用本機存的（回大廳、換頁不重讀）
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && Date.now() - c.at < CACHE_MS && Array.isArray(c.list)) { cups = c.list; skew = c.skew || 0; draw(); return; } } catch {}
  }
  try {
    const list = await api('list');
    if (!Array.isArray(list)) return;
    cups = list; const s = list[0] && Date.parse(list[0].now); if (s) skew = s - Date.now();
    if (!trying) try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), skew, list })); } catch {}
  } catch (e) { if (e?.notReady) cups = []; }
  draw();
}

// 伺服器提醒（大廳連線 k:'cup'）：報到開放、開賽前 10 分鐘還沒報到、抽好籤、一場打完
addEventListener('vb-cup', (e) => {
  if (!CUP_OPEN) return;
  const m = e.detail || {}, id = m.cup?.id;
  if (m.e === 'wait') { if (wait && wait.id === id) { waitInfo = { ready: Array.isArray(m.ready) ? m.ready : [], watch: m.watch | 0 }; if (view === 'wait') drawDlg(); } return; }   // 12-18 等候室：誰就位、幾位觀眾
  if (m.e === 'live') { if (wait && wait.id === id && wait.role === 'w' && view === 'wait' && dlg?.open) gotLive(m); return; }   // 12-18 開打：觀眾席的人帶進場（兩場以上自己選）
  if (m.e === 'chat') {   // 12-21 等候室隊內聊天（同一則不重複）
    if (!wait || wait.id !== id || !Array.isArray(m.list)) return;
    for (const x of m.list.slice(-20)) { const line = { name: String(x?.name || '球友').slice(0, 20), text: String(x?.text || '').slice(0, 80), at: +x?.at || 0, me: x?.me ? 1 : 0 }; if (line.text && !talk.some((y) => y.at === line.at && y.name === line.name && y.text === line.text)) talk.push(line); }
    talk = talk.sort((a, b) => a.at - b.at).slice(-30); chatLines(); return;
  }
  if (m.e === 'onair') { onAir(m); return; }
  if (m.e === 'run' && !m.err && ['start', 'redo', 'win', 'out'].includes(m.op) && askRoom.delete(id)) drawTab();   // 剛處理好：紅點先收，還有別場在等台北會再送
  if (m.e === 'run') { const w = runWait; if (w && w.id === id && w.op === m.op) { runWait = null; clearTimeout(w.t); if (m.err) w.no(new Error(String(m.err).slice(0, 60))); else w.ok(); } return; }   // 12-24 主辦工具的結果
  if (m.e === 'soon') { soonBar(m); return; }
  if (m.e === 'over') overBar(m);   // 不 return：盃賽頁開著就順便更新
  // 12-22 替補（071 每隊 6～8 人）：自己隊開打 → 在等候室、或剛按了「看隊友比賽」就直接進觀眾席；不然跳橫幅（按觀賽進去）
  if (m.e === 'bench') { const room = String(m.room || ''); if ((wait && wait.id === id) || benchWant === id) { benchWant = 0; watchRoom(id, room, m.cup?.size); } else onAir(m); return; }
  if (m.e === 'ask') {   // 12-25 有隊沒到，等我（主辦）決定：在等候室就更新按鈕，不然打開那一場（r、i＝比賽房等不到人的那場）
    const c0 = cups.find((x) => x.id === id); if (c0 && !Number.isInteger(m.r)) asked.add(`${id}:${closeAt(c0)}`);
    const room = Number.isInteger(m.r), k = [id, m.r, m.i, m.n].join(':');
    if (room) { askRoom.set(id, Date.now()); askGame.set(id, `${m.r}:${m.i}`); clearTimeout(askDot); askDot = setTimeout(drawTab, 151e3); }
    if (askPop.has(k)) { drawTab(); if (room && dlg?.open && cur?.id === id) { if (view === 'cup') loadCur(); else if (view === 'wait') drawDlg(); } return; }   // 台北還在等就一直送：跳出來過的只亮紅點
    askPop.add(k);
    if (!room && view === 'wait' && wait?.id === id && dlg?.open) { drawTab(); drawDlg(); loadCur(); return; }
    if (room && wait) leaveWait(false);   // 在選手等候室、觀眾席：離開，打開要決定的那一場（輪到自己照樣會帶進場）
    load(true).then(async () => { await openCup(id); if (room) { side = 'games'; game = `${m.r}:${m.i}`; drawDlg(); } }); return;
  }
  if (m.e === 'team') { setTimeout(() => { load(true); if (dlg?.open && view === 'cup' && cur?.id === id) loadCur(); }, Math.random() * 2000); return; }   // 12-28 隊長把我報進去、或換掉我
  if (m.e === 'checkin') { load(true).then(() => { if (id != null && !(dlg?.open && view === 'cup' && cur?.id === id)) openCup(id); }); return; }
  if (!dlg?.open) return;   // 「有更新」（抽籤、一場打完）：視窗沒開就不讀，開的時候再讀
  setTimeout(() => { if (view === 'cup' && cur?.id === id) loadCur(); else if (view === 'list') load(true); }, Math.random() * 8000);   // 錯開：幾十個人不要同一秒一起讀
});
// 測試站「盃賽試看」開始／結束：換資料來源、忘掉前一份的狀態（真的比賽回來會重新讀）
async function tryCup(t) {
  leaveWait(false); trying = t; cur = null; cups = []; roster = pick = null; view = 'list'; msg = armed = side = game = mainTab = ''; testerAsked = going = false; gotMe({});
  for (const x of [lives, askRoom, askGame, askPop, asked]) x.clear();
  await load(true);
}

window.VBCup = { load, open: openCup, tryCup, pickSeat };
// 大廳的「盃賽試看」鈕：12-28 使用者「為什麼這個還要一直在測試站」→ 東西都上正式了，測試站也收起來；測試站、本機要看時自己打開（localStorage vb.cup.try=1）
if (/^(localhost|127\.0\.0\.1|private-test\.volleycourt-static\.pages\.dev)$/.test(location.hostname) && localStorage.getItem('vb.cup.try') === '1') import('./cup-demo.js').catch(() => {});
drawTab();
if (globalThis.VBIntro && !globalThis.VBIntro.entered) addEventListener('vb-lobby-enter', () => load(), { once: true }); else load();   // 12-28 還在開場畫面看不到比賽卡：等進大廳再讀，跟進度、任務、心跳合成一次（js/auth.js lobbyReader）
