// 12-06 七天任務：大廳右上角（上方資訊列下面）的圖示按鈕，點開是七天任務面板（資料在 supabase/036_login_week.sql）
// 第一次進大廳開始，第 N 天的任務在第 N 天打開；每天 5 個任務全部完成就能領當天禮物（第 3 天＝紅白藍球）
// 任務只算伺服器記的連線比賽，所以這裡只顯示和送「領取」；換球在裝備面板（js/character-panel.js 的排球分頁），數字都由資料庫算
import { weekApi } from './progress.js';
import { SPRAYS, drawSpray, setOwnedSprays, addOwnedSpray, setMySpray } from './spray.js';
import { BALLS, TEST_SITE, WEEK_ON, myBall, setMyBall } from './ball-look.js';

const TASK = {
  login: () => '進入大廳', play: (n) => `打完 ${n} 場比賽`, win: (n) => `贏 ${n} 場比賽`, kill: (n) => `扣球得 ${n} 分`,
  block: (n) => `攔網得 ${n} 分`, ace: (n) => `發球得 ${n} 分`, assist: (n) => `助攻 ${n} 次`, perfect: (n) => `完美接球 ${n} 次`, mvp: (n) => `拿到 ${n} 次 MVP`,
};
const giftText = (g) => g?.ball ? BALLS[g.ball]?.name || '新球' : g?.spray ? `噴漆「${SPRAYS[g.spray]?.name || '新噴漆'}」` : `${g?.coins || 0} 金幣`;
const sprayImg = {}, sprayUrl = (k) => (sprayImg[k] ||= drawSpray(k, 128).toDataURL());
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let state = null, pick = 0, btn, dlg, busy = false;
// 測試站：跟正式站同一個資料庫、同一個帳號 → 只用只讀模式，領獎只記在這台電腦（不加金幣、不寫進正式帳號）
const TEST_KEY = 'vb.week.test.claimed';
const testClaimed = () => { try { return JSON.parse(localStorage.getItem(TEST_KEY) || '[]'); } catch { return []; } };

function css() {
  if (document.getElementById('login-week-css')) return;
  const l = document.createElement('link'); l.id = 'login-week-css'; l.rel = 'stylesheet'; l.href = 'css/login-week.css?v=2'; document.head.append(l);
}

function claimable(s = state) { return !!s?.days?.some((d) => d.open && d.done && !d.claimed); }
function refreshButton() {
  if (!btn) return;
  btn.hidden = !state;
  btn.querySelector('.lw7-dot').hidden = !claimable();
  const all = state?.days?.every((d) => d.claimed);
  btn.classList.toggle('lw7-finished', !!all);
}

async function load() {
  try { const s = await weekApi('week', TEST_SITE); if (!s) return; state = s; } catch { return; }
  if (TEST_SITE) { const got = testClaimed(); for (const d of state.days) d.claimed = got.includes(d.day); }
  if (!TEST_SITE && Array.isArray(state.sprays)) setOwnedSprays(state.sprays);   // 噴漆：照帳號裡有的
  if (!TEST_SITE && state.ball && state.ball !== myBall()) setMyBall(state.ball);   // 換電腦時照帳號裡的球（測試站以本機選的為準）
  if (pick === 0) { const first = state.days.findIndex((d) => d.open && !d.claimed); pick = first >= 0 ? first : state.days.filter((d) => d.open).length - 1; }
  refreshButton(); if (dlg?.open) render();
}

function render() {
  const s = state; if (!s || !dlg) return;
  const body = dlg.querySelector('.lw7-body'); body.replaceChildren();
  // 七天的格子
  const row = mk('div', 'lw7-days');
  s.days.forEach((d, i) => {
    const b = mk('button', 'lw7-day'); b.type = 'button';
    b.classList.toggle('on', i === pick); b.classList.toggle('locked', !d.open); b.classList.toggle('ready', d.open && d.done && !d.claimed); b.classList.toggle('claimed', d.claimed);
    b.append(mk('span', 'lw7-dn', `第 ${d.day} 天`));
    const g = mk('span', 'lw7-gift');
    if (d.gift?.ball || (d.gift?.spray && SPRAYS[d.gift.spray])) { const im = mk('img'); im.src = d.gift.ball ? BALLS[d.gift.ball]?.img || '' : sprayUrl(d.gift.spray); im.alt = ''; g.append(im); } else g.append(mk('b', '', '🪙'), mk('em', '', String(d.gift?.coins || 0)));
    b.append(g, mk('span', 'lw7-st', d.claimed ? '已領取' : !d.open ? '未開放' : d.done ? '可以領' : `${d.tasks.filter((t) => t.have >= t.need).length} / ${d.tasks.length}`));
    if (d.gift?.ball || d.gift?.spray) b.classList.add('big');
    b.onclick = () => { pick = i; render(); };
    row.append(b);
  });
  body.append(row);
  // 選到那一天的任務
  const d = s.days[pick], box = mk('div', 'lw7-tasks');
  const head = mk('div', 'lw7-th'); head.append(mk('h3', '', `第 ${d.day} 天任務`), mk('span', 'lw7-tg', `禮物：${giftText(d.gift)}`)); box.append(head);
  if (!d.open) box.append(mk('p', 'lw7-lock', `${String(d.opens).slice(5).replace('-', '/')} 開放（開始後第 ${d.day} 天）`));
  const ul = mk('ul');
  for (const t of d.tasks) {
    const li = mk('li', t.have >= t.need ? 'ok' : ''), bar = mk('i'); bar.style.width = `${Math.round(Math.min(1, t.have / t.need) * 100)}%`;
    const track = mk('span', 'lw7-bar'); track.append(bar);
    li.append(mk('span', 'lw7-tick', t.have >= t.need ? '✓' : ''), mk('span', 'lw7-tn', (TASK[t.k] || (() => t.k))(t.need)), track, mk('span', 'lw7-tc', `${t.have} / ${t.need}`));
    ul.append(li);
  }
  box.append(ul);
  const claim = mk('button', 'orange lw7-claim', d.claimed ? '已領取' : d.done ? `領取 ${giftText(d.gift)}` : '完成 5 個任務就能領');
  claim.type = 'button'; claim.disabled = !d.open || !d.done || d.claimed || busy;
  claim.onclick = async () => {
    busy = true; claim.disabled = true;
    try {
      if (TEST_SITE) {   // 只記本機
        try { localStorage.setItem(TEST_KEY, JSON.stringify([...new Set([...testClaimed(), d.day])])); } catch {}
        toast(`（測試站）領到「${giftText(d.gift)}」——只記在這台電腦，不會進正式帳號`); busy = false; await load(); return;
      }
      const r = await weekApi('claim', d.day);
      if (r?.gift?.ball) { await weekApi('ball', r.gift.ball).catch(() => {}); setMyBall(r.gift.ball); toast(`拿到「${BALLS[r.gift.ball]?.name}」！已經換上，可以到「球衣與裝備 → 排球」換球`); }
      else if (r?.gift?.spray) { addOwnedSpray(r.gift.spray); setMySpray(r.gift.spray); toast(`拿到${giftText(r.gift)}！遊戲中按 Z（手機右上 🎨）噴，可到「球衣與裝備 → 噴漆」換`); }
      else if (r?.gift?.coins) toast(`領到 ${r.gift.coins} 金幣`);
      import('./progress.js').then((P) => P.loadProgress()).catch(() => {});
    } catch (e) { toast(e.message || '領取失敗'); }
    busy = false; await load();
  };
  box.append(claim);
  body.append(box);
  body.append(mk('p', 'lw7-note', '任務只算連線比賽（積分賽、開房），練習模式不算。拿到的球在「球衣與裝備 → 排球」換。'));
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
    top.append(mk('span', 'eyebrow', '7-DAY MISSIONS'), h, mk('p', 'lw7-sub', `每天 5 個任務全部完成，就能領當天的禮物。第 2、4、6 天送噴漆，第 3 天送紅白藍膠面球、第 5 天送紅綠白旋風球！${TEST_SITE ? '（測試站：只顯示進度，領取只記在這台電腦）' : ''}`), x);
    const msg = mk('p', 'lw7-msg'); msg.hidden = true; msg.setAttribute('role', 'status');
    dlg.append(top, msg, mk('div', 'lw7-body'));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
  }
  render(); dlg.showModal(); load();
}

function mount() {
  if (btn) return;
  css();
  btn = mk('button', 'lw7-btn'); btn.type = 'button'; btn.id = 'login-week-open'; btn.hidden = true; btn.title = '七天任務';
  btn.append(mk('span', 'lw7-ico', '🎁'), mk('span', 'lw7-lbl', '七天任務'), mk('i', 'lw7-dot'));
  btn.setAttribute('aria-label', '七天任務');
  btn.onclick = open;
  document.body.append(btn);
  load();
  addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (!WEEK_ON) { /* 正式站還沒開放七天任務：不顯示按鈕、也不呼叫資料庫（不會開始算天數） */ } else if (globalThis.VBIntro?.entered) mount(); else addEventListener('vb-lobby-enter', mount, { once: true });
