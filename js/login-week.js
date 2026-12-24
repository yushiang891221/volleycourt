// 12-06 七天任務：大廳右上角（上方資訊列下面）的圖示按鈕，點開是七天任務面板（資料在 supabase/036_login_week.sql）
// 第一次進大廳開始，第 N 天的任務在第 N 天打開；每天 5 個任務全部完成就能領當天禮物（第 3 天＝紅白藍球）
// 任務只算伺服器記的連線比賽，所以這裡只顯示和送「領取」；換球在裝備面板（js/character-panel.js 的排球分頁），數字都由資料庫算
import { weekApi } from './progress.js';
import { uiIcon } from './ui-icons.js';
import { SPRAYS, drawSpray, setOwnedSprays, addOwnedSpray, setMySpray } from './spray.js';
import { BALLS, TEST_SITE, WEEK_ON, WEEK_GOT_KEY, WEEK_END, WEEK_END_TEXT as END_TEXT, WEEK_FOREVER, myBall, setMyBall } from './ball-look.js';
import { readEquip, saveEquip, readTee, wearTee, TEE_KEY, readOwnTee, setOwnTee } from './appearance.js';
import { LIMITED_TEES } from './jersey-limited.js';

const TASK = {
  login: () => '進入大廳', play: (n) => `打完 ${n} 場比賽`, win: (n) => `贏 ${n} 場比賽`, kill: (n) => `扣球得 ${n} 分`,
  block: (n) => `攔網得 ${n} 分`, ace: (n) => `發球得 ${n} 分`, assist: (n) => `助攻 ${n} 次`, perfect: (n) => `完美接球 ${n} 次`, mvp: (n) => `拿到 ${n} 次 MVP`,
  fun: (n) => `玩 ${n} 場娛樂模式`, pvp: (n) => `跟真人玩家對戰 ${n} 場`,   // 12-09 第 4～7 天（supabase/041）
};
// 12-07 第 1 天多送耳罩式耳機（6 色）、第 7 天多送限量黑 T（4 款字）：領過的天數記在本機，裝備面板照這個決定要不要出現（js/ball-look.js 的 weekGot）
// 12-24 每日任務（supabase/084，使用者選「三個都開始」）：跟七天任務同一個面板、同一次讀回來；七天都領完的人只剩每日
const EXTRA = { 1: { name: '耳罩式耳機', icon: 'phones' }, 7: { name: '限量 T 恤', icon: 'shirt' } };
const icB = (k, tag = 'b', cls = '') => { const e = mk(tag, cls); e.innerHTML = uiIcon(k); return e; };   // 圖示
const giftText = (g, day) => (EXTRA[day] ? `${EXTRA[day].name}＋` : '') + giftOnly(g);
const giftOnly = (g) => [g?.ball && (BALLS[g.ball]?.name || '新球'), g?.spray && `噴漆「${SPRAYS[g.spray]?.name || '新噴漆'}」`, (g?.coins || !(g?.ball || g?.spray)) && `${g?.coins || 0} 金幣`].filter(Boolean).join('＋');   // 12-08 管理平台可以一天送好幾樣
const sprayImg = {}, sprayUrl = (k) => (sprayImg[k] ||= drawSpray(k, 128).toDataURL());
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let state = null, pick = 0, btn, dlg, busy = false, tab = '';
// 12-24 使用者選「新手固定有」：沒有期限，每個人從第一次進大廳開始算七天，領過的不能重領，七天都領完按鈕就收起來。
//   ball-look.js 的 WEEK_END 改回真的日期＝又變成限時活動（當天還能領，隔天起不顯示；資料庫的 week_end() 也要一起改）。測試站不擋，方便看流程
const taipeiToday = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date()); } catch { return new Date().toISOString().slice(0, 10); } };
const eventOver = () => !TEST_SITE && (state?.today || taipeiToday()) > WEEK_END;
// 測試站：跟正式站同一個資料庫、同一個帳號 → 只用只讀模式，領獎只記在這台電腦（不加金幣、不寫進正式帳號）
const TEST_KEY = 'vb.week.test.claimed';
const DAILY_TEST_KEY = 'vb.daily.test';
const testDaily = (day) => { try { const v = JSON.parse(localStorage.getItem(DAILY_TEST_KEY) || 'null'); return v?.day === day ? v.slots : []; } catch { return []; } };
const testClaimed = () => { try { return JSON.parse(localStorage.getItem(TEST_KEY) || '[]'); } catch { return []; } };

function css() {
  if (document.getElementById('login-week-css')) return;
  const l = document.createElement('link'); l.id = 'login-week-css'; l.rel = 'stylesheet'; l.href = 'css/login-week.css?v=4'; document.head.append(l);
}

const weekShown = () => !!state?.days && !eventOver() && !(WEEK_FOREVER && !TEST_SITE && state.days.every((d) => d.claimed));   // 七天那頁還要不要出現
const weekReady = () => weekShown() && state.days.some((d) => d.open && d.done && !d.claimed);
const dailyDone = (t) => t.have >= t.need, dailyReady = () => (state?.daily?.tasks || []).filter((t) => dailyDone(t) && !t.claimed);
const claimable = () => weekReady() || dailyReady().length > 0;
function refreshButton() {
  if (!btn) return;
  btn.hidden = !state || (!state.daily && !weekShown());
  btn.querySelector('.lw7-dot').hidden = !claimable();
  btn.classList.toggle('lw7-finished', !weekShown() && (state?.daily?.tasks || []).every((t) => t.claimed));
}

async function load() {
  try { const s = await weekApi('week', TEST_SITE); if (!s) return; state = s; } catch { return; }
  if (TEST_SITE) { const got = testClaimed(); for (const d of state.days) d.claimed = got.includes(d.day); const dg = testDaily(state.daily?.day); state.daily?.tasks.forEach((t, i) => { t.claimed = dg.includes(i + 1); }); }
  else { try { localStorage.setItem(WEEK_GOT_KEY, JSON.stringify(state.days.filter((d) => d.claimed).map((d) => d.day))); } catch {} }   // 裝備面板看這個決定耳機、限量 T 恤要不要出現
  if (!TEST_SITE && Array.isArray(state.sprays)) setOwnedSprays(state.sprays);   // 噴漆：照帳號裡有的
  if (!TEST_SITE && state.ball && state.ball !== myBall()) setMyBall(state.ball);   // 換電腦時照帳號裡的球（測試站以本機選的為準）
  if (!TEST_SITE && state.days[6]?.claimed) syncTee();
  if (pick === 0) { const first = state.days.findIndex((d) => d.open && !d.claimed); pick = first >= 0 ? first : state.days.filter((d) => d.open).length - 1; }
  refreshButton(); if (dlg?.open) render();
}

function render() {
  const s = state; if (!s || !dlg) return;
  const body = dlg.querySelector('.lw7-body'), week = weekShown(), daily = !!s.daily; body.replaceChildren();
  if (!tab || (tab === 'daily' ? !daily : !week)) tab = daily && !(week && weekReady() && !dailyReady().length) ? 'daily' : 'week';
  dlg.querySelector('#lw7-title').textContent = daily ? '任務' : '七天任務'; dlg.querySelector('.eyebrow').textContent = tab === 'daily' ? 'DAILY MISSIONS' : '7-DAY MISSIONS';
  // 說明只在限時活動時出現；分頁在外面（新大廳會把它搬到標題旁，js/lobby-kit.js）
  const sub = tab === 'week' && !WEEK_FOREVER ? `限量活動，到 ${END_TEXT} 結束` : ''; dlg.querySelector('.lw7-sub').textContent = sub; dlg.classList.toggle('lw7-nosub', !sub);
  const tabs = dlg.querySelector('.lw7-tabs'); tabs.hidden = !(daily && week);
  for (const [k, dot] of [['daily', dailyReady().length > 0], ['week', weekReady()]]) { const b = tabs.querySelector(`[data-k=${k}]`); b.setAttribute('aria-selected', String(tab === k)); b.lastChild.hidden = !dot; }
  if (tab === 'daily') { body.append(dailyBox(s.daily)); return; }
  // 七天的格子
  const row = mk('div', 'lw7-days');
  s.days.forEach((d, i) => {
    const b = mk('button', 'lw7-day'); b.type = 'button';
    b.classList.toggle('on', i === pick); b.classList.toggle('locked', !d.open); b.classList.toggle('ready', d.open && d.done && !d.claimed); b.classList.toggle('claimed', d.claimed);
    b.append(mk('span', 'lw7-dn', `第 ${d.day} 天`));
    const g = mk('span', 'lw7-gift');
    if (EXTRA[d.day]) g.append(icB(EXTRA[d.day].icon), mk('em', '', `＋${d.gift?.coins || 0}`));
    else if (d.gift?.ball || (d.gift?.spray && SPRAYS[d.gift.spray])) { const im = mk('img'); im.src = d.gift.ball ? BALLS[d.gift.ball]?.img || '' : sprayUrl(d.gift.spray); im.alt = ''; g.append(im); } else g.append(icB('coin'), mk('em', '', String(d.gift?.coins || 0)));
    b.append(g, mk('span', 'lw7-st', d.claimed ? '已領取' : !d.open ? '未開放' : d.done ? '可以領' : `${d.tasks.filter((t) => t.have >= t.need).length} / ${d.tasks.length}`));
    if (d.gift?.ball || d.gift?.spray || EXTRA[d.day]) b.classList.add('big');
    b.onclick = () => { pick = i; render(); };
    row.append(b);
  });
  body.append(row);
  // 選到那一天的任務
  const d = s.days[pick], box = mk('div', 'lw7-tasks');
  const head = mk('div', 'lw7-th'); head.append(mk('h3', '', `第 ${d.day} 天任務`), mk('span', 'lw7-tg', `禮物：${giftText(d.gift, d.day)}`)); box.append(head);
  if (!d.open) box.append(mk('p', 'lw7-lock', String(d.opens) > WEEK_END ? `活動 ${END_TEXT} 結束，這一天來不及打開` : `${String(d.opens).slice(5).replace('-', '/')} 開放（開始後第 ${d.day} 天）`));
  const ul = mk('ul');
  for (const t of d.tasks) {
    const li = mk('li', t.have >= t.need ? 'ok' : ''), bar = mk('i'); bar.style.width = `${Math.round(Math.min(1, t.have / t.need) * 100)}%`;
    const track = mk('span', 'lw7-bar'); track.append(bar);
    li.append(mk('span', 'lw7-tick', t.have >= t.need ? '✓' : ''), mk('span', 'lw7-tn', (TASK[t.k] || (() => t.k))(t.need)), track, mk('span', 'lw7-tc', `${t.have} / ${t.need}`));
    ul.append(li);
  }
  box.append(ul);
  // 測試站（使用者 12-07）：任務沒做完、還沒開放也能直接領，方便看整個領取流程
  const claim = mk('button', 'orange lw7-claim', d.claimed ? '已領取' : d.done ? `領取 ${giftText(d.gift, d.day)}` : TEST_SITE ? `（測試站）直接領 ${giftText(d.gift, d.day)}` : `完成 ${d.tasks.length} 個任務就能領`);
  claim.type = 'button'; claim.disabled = TEST_SITE ? d.claimed || busy : !d.open || !d.done || d.claimed || busy || eventOver();
  claim.onclick = async () => {
    busy = true; claim.disabled = true;
    try {
      if (TEST_SITE) {   // 只記本機
        try { localStorage.setItem(TEST_KEY, JSON.stringify([...new Set([...testClaimed(), d.day])])); } catch {}
        toast(`（測試站）領到「${giftText(d.gift, d.day)}」——只記在這台電腦，不會進正式帳號${extraTip(d.day)}`); busy = false; await load(); if (d.day === 7) pickTee(); return;
      }
      const r = await weekApi('claim', d.day);
      if (r?.gift?.ball) { await weekApi('ball', r.gift.ball).catch(() => {}); setMyBall(r.gift.ball); toast(`拿到「${BALLS[r.gift.ball]?.name}」！已經換上，可以到「球衣與裝備 → 排球」換球`); }
      else if (r?.gift?.spray) { addOwnedSpray(r.gift.spray); setMySpray(r.gift.spray); toast(`拿到${giftText(r.gift)}！遊戲中按 T（手機「炫技」）噴，可到「球衣與裝備 → 噴漆」換`); }
      else if (r?.gift?.coins) toast(`領到 ${giftText(r.gift, d.day)}${extraTip(d.day)}`);
      if (d.day === 7) setTimeout(pickTee, 0);
      if (EXTRA[d.day]) { try { localStorage.setItem(WEEK_GOT_KEY, JSON.stringify([...new Set([...JSON.parse(localStorage.getItem(WEEK_GOT_KEY) || '[]'), d.day])])); } catch {} }
      import('./progress.js').then((P) => P.loadProgress({ force: true })).catch(() => {});   // 剛領完：一定重讀
    } catch (e) { toast(e.message || '領取失敗'); }
    busy = false; await load();
  };
  box.append(claim);
  if (TEST_SITE && testClaimed().length) {   // 測試站：清掉領取紀錄（連耳機、限量 T 恤一起脫掉），可以重看一次流程
    const reset = mk('button', 'lw7-reset', '（測試站）重置領取紀錄'); reset.type = 'button';
    reset.onclick = () => { try { localStorage.removeItem(TEST_KEY); } catch {} const eq = readEquip(); if (eq.phones) { eq.phones = 0; saveEquip(eq); } if (readTee() >= 0) { try { localStorage.removeItem(TEE_KEY); dispatchEvent(new Event('vb-look-change')); } catch {} } setOwnTee(-1); pick = 0; toast('已重置，可以從第 1 天重新領'); load(); };
    box.append(reset);
  }
  body.append(box);
}

// 每日任務：做完幾個領幾個，一次全領
function dailyBox(D) {
  const box = mk('div', 'lw7-tasks lw7-daily'), head = mk('div', 'lw7-th'), ul = mk('ul'); head.append(mk('h3', '', '今天的任務'));
  for (const t of D.tasks) {
    const ok = dailyDone(t), li = mk('li', (ok ? 'ok' : '') + (t.claimed ? ' got' : '')), bar = mk('i'), track = mk('span', 'lw7-bar'), coin = mk('span', 'lw7-dc'); bar.style.width = `${Math.round(Math.min(1, t.have / t.need) * 100)}%`; track.append(bar);
    coin.append(icB('coin', 'span'), mk('b', '', t.claimed ? '已領' : String(t.coins)));
    li.append(mk('span', 'lw7-tick', ok ? '✓' : ''), mk('span', 'lw7-tn', (TASK[t.k] || (() => t.k))(t.need)), track, mk('span', 'lw7-tc', `${t.have} / ${t.need}`), coin); ul.append(li);
  }
  const left = D.tasks.filter((t) => !t.claimed), get = TEST_SITE && !dailyReady().length ? left : dailyReady(), sum = get.reduce((a, t) => a + t.coins, 0);
  const b = mk('button', 'orange lw7-claim', !left.length ? '今天的都領完了' : !sum ? '做完就能領' : `${TEST_SITE ? '（測試站）' : ''}領取 ${sum} 金幣`); b.type = 'button'; b.disabled = busy || !sum;
  b.onclick = async () => {
    busy = true; b.disabled = true;
    try {
      if (TEST_SITE) { try { localStorage.setItem(DAILY_TEST_KEY, JSON.stringify({ day: D.day, slots: D.tasks.map((t, i) => (t.claimed || get.includes(t) ? i + 1 : 0)).filter(Boolean) })); } catch {} toast(`（測試站）領到 ${sum} 金幣，只記在這台電腦`); }
      else { const r = await weekApi('daily'); toast(r?.coins ? `領到 ${r.coins} 金幣` : '已經領過了'); import('./progress.js').then((P) => P.loadProgress({ force: true })).catch(() => {}); }   // 金幣數字跟著更新
    } catch (e) { toast(e.message || '領取失敗'); }
    busy = false; await load(); render();
  };
  box.append(head, ul, b); return box;
}

// 領到耳機就先戴上霧白（音樂跟著換）；T 恤四款讓玩家自己挑
function extraTip(day) {
  if (day === 1) { const eq = readEquip(); if (!eq.phones) { eq.phones = 1; saveEquip(eq); } return '。耳機已經戴上'; }
  if (day === 7) return '。挑一款限量 T 恤';
  return '';
}
// 12-11 四款只能選一款：帳號裡記的那款（supabase/044）。以前四款都能穿的人：照現在穿的那款定下來
async function syncTee() {
  try {
    let t = await weekApi('tee', null);
    if (typeof t !== 'number') return;
    if (t < 0 && readTee() >= 0) t = await weekApi('tee', readTee());
    if (t >= 0 && t !== readOwnTee()) { setOwnTee(t); dispatchEvent(new Event('vb-look-change')); }
  } catch {}
}
// 第 7 天領完：跳出「選一款限量 T 恤」，四款都用自己的角色穿上給你看（正面＋背面），按下面的鍵才定下來（選了就不能換）
export async function pickTee(pre = -1) {
  if (readOwnTee() >= 0) return;
  const p = mk('dialog', 'lw7-dialog lw7-pick'); p.setAttribute('aria-label', '選一款限量 T 恤');
  const top = mk('div', 'lw7-top'), x = mk('button', 'lw7-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '關閉'); x.onclick = () => p.close();
  top.append(mk('span', 'eyebrow', 'DAY 7 · LIMITED 2026'), mk('h2', '', '選一款限量 T 恤'), mk('p', 'lw7-sub', '四款選一款，選了就不能換。'), x);
  const grid = mk('div', 'lw7-tees'), done = mk('button', 'orange lw7-claim', '先選一款'); done.type = 'button'; done.disabled = true;
  let sel = -1;
  done.onclick = async () => {
    if (sel < 0) return; done.disabled = true;
    try {
      const t = TEST_SITE ? sel : await weekApi('tee', sel);   // 測試站：只記在這台電腦
      if (typeof t !== 'number' || t < 0) throw new Error();
      setOwnTee(t); wearTee(t); p.close();
      if (t !== sel) toast(`你之前已經選了「${LIMITED_TEES[t].text}」`);
    } catch { done.disabled = false; done.textContent = '沒選成功，再按一次'; }
  };
  const cards = LIMITED_TEES.map((t, n) => {
    const c = mk('button', 'lw7-tee'); c.type = 'button';
    const pics = mk('span', 'lw7-tee-pics'), f = mk('img'), b = mk('img'); f.alt = `${t.text} 正面`; b.alt = `${t.text} 背面`; pics.append(f, b);
    c.append(pics, mk('b', '', t.text), mk('small', '', t.role));
    c.onclick = () => { sel = n; for (const o of cards) o.classList.toggle('on', o === c); done.disabled = false; done.textContent = `就選「${t.text}」`; };
    grid.append(c); return Object.assign(c, { _imgs: [f, b] });
  });
  const body = mk('div', 'lw7-body'); body.append(grid, done); p.append(top, body);
  p.addEventListener('close', () => p.remove()); document.body.append(p); p.showModal();
  if (pre >= 0) cards[pre]?.click();
  try { const { teeShots } = await import('./character-panel.js'); for (let n = 0; n < cards.length; n++) { const [f, b] = await teeShots(n); if (!p.isConnected) return; cards[n]._imgs[0].src = f; cards[n]._imgs[1].src = b; } } catch (e) { console.warn('[限量 T 恤] 縮圖畫不出來', e); }
}
function toast(text) {
  const m = dlg?.open && dlg.querySelector('.lw7-msg');   // 面板開著時寫在面板裡（外面的提示會被面板蓋住）
  if (m) { m.textContent = text; m.hidden = false; clearTimeout(toast.m); toast.m = setTimeout(() => { m.hidden = true; }, 4000); return; }
  const t = document.getElementById('toast');
  if (!t) return alert(text);
  t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200);
}

function open() {
  if (!dlg) {
    dlg = mk('dialog', 'lw7-dialog'); dlg.id = 'login-week'; dlg.setAttribute('aria-labelledby', 'lw7-title');
    const top = mk('div', 'lw7-top'); const h = mk('h2', '', '七天任務'); h.id = 'lw7-title';
    const x = mk('button', 'lw7-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', '關閉'); x.onclick = () => dlg.close();
    top.append(mk('span', 'eyebrow', '7-DAY MISSIONS'), h, mk('p', 'lw7-sub', ''), x);
    const msg = mk('p', 'lw7-msg'); msg.hidden = true; msg.setAttribute('role', 'status');
    const tabs = mk('nav', 'lw7-tabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, name] of [['daily', '每日'], ['week', '新手七天']]) { const b = mk('button', '', name); b.type = 'button'; b.dataset.k = k; b.setAttribute('role', 'tab'); b.append(mk('i')); b.onclick = () => { tab = k; render(); }; tabs.append(b); }
    dlg.append(top, tabs, msg, mk('div', 'lw7-body'));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }
  tab = ''; render(); dlg.showModal(); load();
}

function mount() {
  if (btn || window.VBGuest?.on) return;   // 訪客（沒登入）不讀任務；大廳的任務鍵由 js/guest-lobby.js 上鎖
  css();
  btn = mk('button', 'lw7-btn'); btn.type = 'button'; btn.id = 'login-week-open'; btn.hidden = true; btn.title = '任務';
  btn.append(icB('gift', 'span', 'lw7-ico'), mk('span', 'lw7-lbl', '任務'), mk('i', 'lw7-dot'));
  btn.setAttribute('aria-label', '任務');
  btn.onclick = open;
  document.body.append(btn);
  load();
  addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (!WEEK_ON || eventOver()) { /* 正式站還沒開放七天任務：不顯示按鈕、也不呼叫資料庫（不會開始算天數） */ } else if (globalThis.VBIntro?.entered) mount(); else addEventListener('vb-lobby-enter', mount, { once: true });
