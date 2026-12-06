// 12-06 七天任務：大廳右上角的小按鈕，點開是七天任務面板（資料在 supabase/036_login_week.sql）
// 第一次進大廳開始，第 N 天的任務在第 N 天打開；每天 5 個任務全部完成就能領當天禮物（第 3 天＝紅白藍球）
// 任務只算伺服器記的連線比賽，所以這裡只顯示和送「領取」「換球」，數字都由資料庫算
import { weekApi } from './progress.js';
import { BALL_KEY, myBall } from './ball-look.js';

const TASK = {
  login: () => '進入大廳', play: (n) => `打完 ${n} 場比賽`, win: (n) => `贏 ${n} 場比賽`, kill: (n) => `扣球得 ${n} 分`,
  block: (n) => `攔網得 ${n} 分`, ace: (n) => `發球得 ${n} 分`, assist: (n) => `助攻 ${n} 次`, perfect: (n) => `完美接球 ${n} 次`, mvp: (n) => `拿到 ${n} 次 MVP`,
};
const BALLS = { classic: { name: '經典黃藍球', img: 'assets/img/brand/ball-512.webp' }, tricolor: { name: '紅白藍膠面球', img: 'assets/img/ball/tricolor/icon.webp' }, molten: { name: '紅綠白旋風球', img: 'assets/img/ball/molten/icon.webp' } };
// 測試站（private-test、每次部署的網址、本機）：全部的球都能直接換來試，只存在這台電腦；任務、領獎照常走資料庫
const TEST_SITE = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const giftText = (g) => g?.ball ? BALLS[g.ball]?.name || '新球' : `${g?.coins || 0} 金幣`;
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let state = null, pick = 0, btn, dlg, busy = false;

function css() {
  if (document.getElementById('login-week-css')) return;
  const l = document.createElement('link'); l.id = 'login-week-css'; l.rel = 'stylesheet'; l.href = 'css/login-week.css?v=1'; document.head.append(l);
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
  try { const s = await weekApi('week'); if (!s) return; state = s; } catch { return; }
  if (!TEST_SITE && state.ball && state.ball !== myBall()) { try { localStorage.setItem(BALL_KEY, state.ball); } catch {} }   // 換電腦時照帳號裡的球（測試站以本機選的為準）
  if (TEST_SITE) state.ball = myBall();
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
    if (d.gift?.ball) { const im = mk('img'); im.src = BALLS[d.gift.ball]?.img || ''; im.alt = ''; g.append(im); } else g.append(mk('b', '', '🪙'), mk('em', '', String(d.gift?.coins || 0)));
    b.append(g, mk('span', 'lw7-st', d.claimed ? '已領取' : !d.open ? '未開放' : d.done ? '可以領' : `${d.tasks.filter((t) => t.have >= t.need).length} / ${d.tasks.length}`));
    if (d.gift?.ball) b.classList.add('big');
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
      const r = await weekApi('claim', d.day);
      if (r?.gift?.ball) { await weekApi('ball', r.gift.ball).catch(() => {}); try { localStorage.setItem(BALL_KEY, r.gift.ball); } catch {} toast(`拿到「${BALLS[r.gift.ball]?.name}」！已經換上，下一場比賽就會用這顆球`); }
      else if (r?.gift?.coins) toast(`領到 ${r.gift.coins} 金幣`);
      import('./progress.js').then((P) => P.loadProgress()).catch(() => {});
    } catch (e) { toast(e.message || '領取失敗'); }
    busy = false; await load();
  };
  box.append(claim);
  body.append(box);
  // 我的球
  const own = mk('div', 'lw7-balls'); own.append(mk('h3', '', '我的球'));
  const list = mk('div', 'lw7-blist');
  for (const k of TEST_SITE ? Object.keys(BALLS) : s.balls || ['classic']) {
    const b = mk('button', 'lw7-ball'); b.type = 'button'; b.classList.toggle('on', k === (s.ball || 'classic'));
    const im = mk('img'); im.src = BALLS[k]?.img || ''; im.alt = ''; b.append(im, mk('span', '', BALLS[k]?.name || k));
    b.onclick = async () => {
      if (busy || k === s.ball) return; busy = true;
      try {
        if (TEST_SITE && !(s.balls || []).includes(k)) await weekApi('ball', k).catch(() => {}); else await weekApi('ball', k);   /* 測試站：還沒拿到的球只換本機 */
        s.ball = k; try { localStorage.setItem(BALL_KEY, k); } catch {} toast('已換球，下一場比賽就會用這顆');
      } catch (e) { toast(e.message || '換球失敗'); }
      busy = false; render();
    };
    list.append(b);
  }
  own.append(list, mk('p', 'lw7-note', `任務只算連線比賽（積分賽、開房），練習模式不算。換球只會改你自己畫面上的球。${TEST_SITE ? '（測試站：全部的球都先給你試用）' : ''}`));
  body.append(own);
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
    top.append(mk('span', 'eyebrow', '7-DAY MISSIONS'), h, mk('p', 'lw7-sub', '每天 5 個任務全部完成，就能領當天的禮物。第 3 天送紅白藍膠面球、第 5 天送紅綠白旋風球！'), x);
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
  btn.onclick = open;
  document.body.append(btn);
  load();
  addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
}

if (globalThis.VBIntro?.entered) mount(); else addEventListener('vb-lobby-enter', mount, { once: true });
