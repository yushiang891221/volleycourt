import { authMode, getAccountService } from './auth.js';
import { formatOnline } from './online-time.js';
import { bindFriendAction } from './player-menu.js';

// 12-10 使用者：個人檔案分四個分頁（主頁＋套用稱號／對戰紀錄／能力分級表／成就系統）；樣式在 css/profile-panel.css
//   底下「個人檔案」鈕（js/lobby-more.js）、大廳點自己名字、「成就系統」鈕（直接開成就分頁）都開這個視窗
//   對戰紀錄只有自己看得到（match_records 只能讀自己的）→ 看別人的檔案沒有這個分頁
const pfCss = document.createElement('link'); pfCss.rel = 'stylesheet'; pfCss.href = new URL('../css/profile-panel.css?v=1210b', import.meta.url).href; document.head.append(pfCss);
const TABS = [['home', '主頁'], ['matches', '對戰紀錄'], ['mastery', '能力分級表'], ['ach', '成就系統']];
const FUN = { dark: '關燈', cloth: '黑布', items: '道具' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmtDay = (t) => { try { return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); } catch { return ''; } };
/* 本機測試用假資料（只在 localhost 有效）：globalThis.__vbProfileFake = { data, online, matches } */
const fakeData = () => (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && globalThis.__vbProfileFake) || null;

const grades = ['E','D','C','B','B+','A','A+','S','S+'];
// 門檻拉開（2026-11-19 使用者反映原本 0/1/10/30/100… 太快達成）；攔網本來就少，另用一組較低的門檻
const thresholds = [0, 1, 30, 150, 400, 1000, 2500, 5000, 10000];
const blockThresholds = [0, 1, 10, 40, 100, 250, 600, 1200, 2500];
// 四項技能專精：照「分級表」排（2026-11-18 使用者要求）——每項一張卡，E～S+ 九級一級一行，寫這一級要累積幾次和代表什麼程度；
//   已經達到的級數正常顯示、現在這一級標亮並附進度條、還沒到的變淡。上面是四個段位的顏色說明（評分說明 2026-11-18 使用者要求拿掉）
const tierOf = (g) => /^S/.test(g) ? 's' : /^A/.test(g) ? 'a' : /^B/.test(g) ? 'b' : 'ce';
const SKILLS = [
  ['攻擊', 'kills', '攻擊得分', ['還沒有攻擊得分，先練助跑和起跳時機', '拿下第一記攻擊得分', '舉到位的球能扣進場內', '攻擊成為隊上穩定的得分來源', '好球能打出威脅，偶爾打穿攔網', '會看攔網選線、變化落點', '高球、後排攻擊也能得分', '多數舉球都能轉成有威脅的攻擊', '關鍵分交給你的王牌攻擊手']],
  ['舉球', 'assists', '舉球助攻', ['還沒有助攻，先把球穩穩送高', '舉出第一次助攻', '能把球送到攻擊手打得到的位置', '隊友常靠你的舉球得分', '能配合不同攻擊手的習慣', '快攻、長攻都舉得出來', '球質穩定，助攻成為日常', '掌握進攻節奏的場上指揮', '讓每個攻擊手都變強的傳說舉球員']],
  ['攔網', 'blocks', '攔網得分', ['還沒攔到分，先抓起跳時機', '拿下第一次攔網得分', '能在對的時間跳起來封網', '攔網開始讓對手頭痛', '會跟隊友併步、一起攔', '會看舉球位置選擇攔哪條線', '預判攻擊方向，常常直接攔死', '網前的一道牆', '對手不敢正面硬打的攔網傳說']],
  ['接球', 'perfects', '完美接球', ['還沒有完美接球，先練好站位', '第一次完美接球', '一般發球大多能接到位', '強攻也碰得起來', '防守觀念成形，常常接到位', '重扣也能穩定接到位', '救球範圍大，能幫隊友補位', '後場的鐵壁', '什麼球都撈得起來的防守傳說']],
];
function masteryPanel(stats) {
  const section = document.createElement('section');
  section.className = 'profile-mastery';
  section.innerHTML = '<div class="pm-legend"><span class="pm-t-ce">C–E<small>入門</small></span><span class="pm-t-b">B<small>穩定</small></span><span class="pm-t-a">A<small>進階</small></span><span class="pm-t-s">S<small>頂尖</small></span></div><div class="pm-grid"></div>';
  const grid = section.querySelector('.pm-grid');
  for (const [name, key, metric, lines] of SKILLS) {
    const card = document.createElement('article'); card.className = 'pm-card';
    const steps = key === 'blocks' ? blockThresholds : thresholds;
    const has = stats && Number.isFinite(stats[key]), count = has ? stats[key] : 0, cur = has ? steps.findLastIndex((n) => count >= n) : -1;
    const head = document.createElement('header');
    head.innerHTML = `<i class="pm-big pm-t-${has ? tierOf(grades[cur]) : 'ce'}">${has ? grades[cur] : '–'}</i><b>${name}</b><span>${has ? `${metric} ${count} 次` : '等待戰績資料'}</span>`;
    card.append(head);
    const list = document.createElement('ol');
    grades.forEach((g, i) => {
      const li = document.createElement('li'); li.className = `pm-t-${tierOf(g)}` + (i === cur ? ' now' : i > cur ? ' todo' : '');
      li.innerHTML = `<i>${g}</i><span>${lines[i]}</span><em>${steps[i]} 次</em>`;
      if (i === cur) {
        const next = steps[i + 1], prev = steps[i], bar = document.createElement('div'); bar.className = 'pm-bar';
        bar.innerHTML = next ? `<s style="width:${Math.min(100, ((count - prev) / (next - prev)) * 100).toFixed(1)}%"></s><small>距 ${grades[i + 1]} 差 ${next - count} 次</small>` : '<s style="width:100%"></s><small>已經是最高級</small>';
        li.append(bar);
      }
      list.append(li);
    });
    card.append(list); grid.append(card);
  }
  return section;
}

export async function openPublicProfile(nickname, want = 'home') {
  document.getElementById('profile-panel')?.close();
  // 加好友按鈕放右上角、關閉鈕旁邊（2026-11-18 使用者要求）
  const dialog = el('dialog', 'public-profile'); dialog.id = 'profile-panel';
  dialog.setAttribute('aria-label', '個人檔案');
  const form = el('form', 'pf-wrap'); form.method = 'dialog';
  const top = el('header', 'pf-top'), tabs = el('nav', 'pf-tabs'), acts = el('div', 'pp-acts');
  const action = el('button'); action.type = 'button'; action.hidden = true; action.dataset.action = '';
  const x = el('button', 'pf-x', '✕'); x.setAttribute('aria-label', '關閉');
  tabs.setAttribute('role', 'tablist'); acts.append(action, x);
  const ttl = el('div', 'pf-ttl'); ttl.append(el('small', '', 'PLAYER PROFILE'), el('h2', '', '個人檔案')); top.append(ttl, acts);   // 12-19 海報風改版（使用者「網頁感太重」）：大標題＋斜切分頁，從左邊滑出
  form.append(top, tabs);
  const status = el('p', 'pf-status', '載入中…'); status.setAttribute('role', 'status');
  const body = el('div', 'pf-body');
  form.append(status, body); dialog.append(form);
  document.body.append(dialog); dialog.addEventListener('close', () => dialog.remove(), { once: true }); dialog.showModal();
  try {
    const fake = fakeData();
    let data, online, service = null;
    if (fake) ({ data, online } = fake);
    else {
      if (authMode() !== 'account') { status.textContent = '要登入才能看個人檔案'; return; }
      service = await getAccountService();
      if (!service || !(await service.signedIn())) { status.textContent = '要登入才能看個人檔案'; return; }
      /* 12-07 遊玩時數（supabase/037）：另外查，還沒執行 037 就不顯示這一行 */
      let likes, cups;   /* 12-16 積分賽點讚的總數（supabase/048）：還沒執行 048 就不顯示；12-17 盃賽獎盃（058）同樣 */
      [data, online, likes, cups] = await Promise.all([service.rpc('public_profile', { p_nickname: nickname }), service.rpc('public_online_time', { p_nickname: nickname }).catch(() => null), service.rpc('public_likes', { p_nickname: nickname }).catch(() => null), service.rpc('cup_trophies_of', { p_nickname: nickname }).catch(() => null)]);
      if (data && typeof data === 'object' && Number.isFinite(likes)) data = { ...data, likes };
      if (data && typeof data === 'object' && Array.isArray(cups) && cups.length) data = { ...data, cups };
    }
    if (!dialog.open) return;
    if (!data) { status.textContent = '找不到這個暱稱'; return; }
    const [P, character, avatars] = await Promise.all([import('./progress.js'), import('./character-panel.js'), import('./avatar-toy.js')]);
    await P.ensureCupTitles?.([...(data.achievements || []), data.title]);   // 12-17 盃賽冠軍稱號
    if (!dialog.open) return;
    const self = nickname === globalThis.VBSettings?.values.nickname;
    status.textContent = '';
    if (self) action.hidden = true;
    else { action.hidden = false; bindFriendAction(action, nickname, () => dialog.close()).catch((e) => { action.textContent = e.message; action.disabled = true; }); }
    const list = TABS.filter(([k]) => self || k !== 'matches');
    const pages = {}, make = {
      home: () => homePage(data, online, self, P, character, avatars),
      matches: () => matchesPage(fake, service),
      mastery: () => { const w = el('div', 'pf-mastery'); w.append(masteryPanel(data.mastery)); return w; },
      ach: () => {
        const w = el('div', 'ach-embed' + (document.documentElement.classList.contains('m-touch') ? ' m-full' : '')); w.id = 'ach-panel';
        w.innerHTML = character.ACH_COLS;   // 固定的版面，沒有玩家文字
        character.mountAchievements(w, self ? null : { nickname: data.nickname, exp: data.exp, title: data.title, achievements: data.achievements || [] }).catch(() => { w.textContent = '成就載入失敗'; });
        return w;
      },
    };
    const show = (k) => {
      for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.tab === k));
      for (const [key, page] of Object.entries(pages)) page.hidden = key !== k;
      if (!pages[k]) { pages[k] = make[k](); body.append(pages[k]); }
      dialog.dataset.tab = k; body.scrollTop = 0;
    };
    for (const [k, name] of list) { const b = el('button', '', name); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.tab = k; b.onclick = () => show(k); tabs.append(b); }
    show(list.some(([k]) => k === want) ? want : 'home');
  } catch (error) { status.textContent = error.message || '個人檔案載入失敗'; }
}

// 主頁：角色、等級、戰績；自己的檔案多一塊「玩家稱號」（12-10 從球衣與裝備搬過來）
function homePage(data, online, self, P, character, avatars) {
  const page = el('div', 'pf-home');
  const fig = el('div', 'pf-fig'), img = el('img'); img.alt = `${data.nickname} 的角色`; img.width = 330; img.height = 470; fig.append(img);
  const info = el('section', 'pf-info');
  const id = el('div', 'pf-id'), lv = el('span', 'pf-lv', 'Lv'); lv.append(el('b', '', String(P.levelOf(data.exp))));
  const badge = el('span', 'pf-badge'), setBadge = (k) => { const t = P.ACHIEVEMENTS[k]?.title; badge.textContent = t || '未套用稱號'; badge.classList.toggle('off', !t); };
  setBadge(data.title); id.append(lv, el('b', 'pf-nick', data.nickname), badge);
  const expv = P.expInLevel(data.exp || 0), exp = el('div', 'pf-exp'), track = el('span', 'pf-track'), fill = el('i');
  fig.prepend(el('span', 'pf-fig-band'));
  fill.style.width = Math.min(100, expv / P.EXP_PER_LEVEL * 100) + '%'; track.append(fill); exp.append(track, el('small', '', `${expv} / ${P.EXP_PER_LEVEL}`));
  const wins = data.wins || 0, losses = data.losses || 0, games = wins + losses;
  const unlocked = [...new Set(data.achievements || [])].filter((k) => P.ACHIEVEMENTS[k]).length;
  const big = el('div', 'pf-big');   // 12-19 勝／敗／勝率三個大數字，其他縮成一排小標籤
  for (const [k, v, c] of [['勝', wins, 'w'], ['敗', losses, 'l'], ['勝率', games ? Math.round(wins / games * 100) + '%' : '—', 'r']]) { const b = el('div', 'pf-big-' + c); b.append(el('b', '', String(v)), el('small', '', k)); big.append(b); }
  const stats = el('dl', 'pf-stats');
  for (const [k, v] of [['成就', `${unlocked} / ${Object.keys(P.ACHIEVEMENTS).length}`], ['球隊', data.team_name || '未加入'], ...(Number.isFinite(data.likes) ? [['讚', data.likes]] : []), ...(online == null ? [] : [['遊玩時數', `${formatOnline(online)} 小時`]])]) {
    const box = el('div'); box.append(el('dt', '', k), el('dd', '', String(v))); stats.append(box);
  }
  info.append(id, exp, big, stats);
  if (Array.isArray(data.cups) && data.cups.length) {   // 12-17 盃賽獎盃：盃名＋冠軍／亞軍
    const cupBox = el('section', 'pf-cups'); cupBox.append(el('h3', '', '獎盃'));
    for (const c of data.cups.slice(0, 6)) { const r = el('p', c.place === 1 ? 'pf-cup gold' : 'pf-cup'); r.append(el('span', '', c.place === 1 ? '冠軍' : '亞軍'), el('b', '', String(c.name || '盃賽'))); cupBox.append(r); }
    info.append(cupBox);
  }
  if (self) info.append(titlePicker(P, data, setBadge));
  page.append(fig, info);
  avatars.preloadAvatars().then(() => { if (img.isConnected) character.preview(img, data.appearance || '', { jersey: data.team_jersey || null, bg: 'clear', w: 462, h: 658 }); }).catch(() => { fig.textContent = '角色預覽載入失敗'; });
  return page;
}

function titlePicker(P, data, setBadge) {
  const box = el('section', 'pf-tt'), row = el('div', 'pf-tt-row'), mid = el('div', 'pf-tt-mid');
  const prev = el('button', 'pf-tt-arrow', '‹'), next = el('button', 'pf-tt-arrow', '›'), apply = el('button', 'pf-tt-apply'), err = el('p', 'pf-tt-err');
  prev.type = next.type = apply.type = 'button'; prev.setAttribute('aria-label', '上一個稱號'); next.setAttribute('aria-label', '下一個稱號'); err.setAttribute('role', 'status');
  const name = el('b'), desc = el('small');
  mid.append(name, desc); row.append(prev, mid, next); box.append(el('h3', '', '玩家稱號'), row, apply, err);
  const titles = () => [null, ...Object.keys(P.ACHIEVEMENTS).filter((k) => (data.achievements || []).includes(k)), ...(P.cupCodes ? P.cupCodes(data.achievements).filter((k) => P.ACHIEVEMENTS[k]) : [])];   // 12-17 盃賽冠軍稱號（不在成就表裡）
  let list = titles(), i = Math.max(0, list.indexOf(data.title || null));
  const draw = () => {
    const k = list[i], a = k && P.ACHIEVEMENTS[k], cur = (data.title || null) === k;
    name.textContent = a ? a.title : '不顯示稱號'; desc.textContent = a ? `${a.name}：${a.desc}` : `已解鎖 ${list.length - 1} 個稱號`;
    apply.textContent = cur ? '✓ 使用中' : '套用這個稱號'; apply.disabled = cur;
  };
  prev.onclick = () => { i = (i - 1 + list.length) % list.length; draw(); };
  next.onclick = () => { i = (i + 1) % list.length; draw(); };
  apply.onclick = async () => {
    apply.disabled = true; err.textContent = '';
    try { await P.setTitle(list[i]); data.title = list[i]; setBadge(data.title); }
    catch (x) { err.textContent = (x && x.message) || '套用稱號失敗'; }
    draw();
  };
  draw();
  return box;
}

// 對戰紀錄：自己最近 50 場（supabase/004 match_records；伺服器打完寫入）
function matchesPage(fake, service) {
  const page = el('div', 'pf-matches'), sum = el('div', 'pf-m-sum'), list = el('div', 'pf-m-list'), note = el('p', 'pf-empty', '載入中…');
  page.append(sum, list, note);
  (async () => {
    const all = fake ? (fake.matches || []) : await service.myMatches();
    // 12-10 使用者：伺服器開始記比分（perf.sc，台北更新後）之前的舊紀錄不完整 → 先顯示「待開放」，有新紀錄後才列出（只列第一筆新紀錄之後的場次）
    const first = all.filter((r) => Array.isArray(r.payload?.perf?.sc)).map((r) => Date.parse(r.created_at)).sort((a, b) => a - b)[0];
    const rows = first ? all.filter((r) => Date.parse(r.created_at) >= first) : [];
    if (!rows.length) { note.className = 'pf-soon'; note.replaceChildren(el('b', '', '待開放')); return; }
    note.remove();
    const full = rows.filter((r) => !r.payload?.partial), w = full.filter((r) => r.payload?.won).length, mvp = full.filter((r) => r.payload?.perf?.mvp).length;
    const rts = full.map((r) => r.payload?.perf?.rt).filter(Number.isFinite);
    for (const [k, v] of [['場數', rows.length], ['勝', w], ['敗', full.length - w], ['勝率', full.length ? Math.round(w / full.length * 100) + '%' : '—'], ['MVP', mvp], ['平均評分', rts.length ? Math.round(rts.reduce((a, b) => a + b, 0) / rts.length) : '—']]) {
      const c = el('div'); c.append(el('b', '', String(v)), el('small', '', k)); sum.append(c);
    }
    for (const r of rows) list.append(matchRow(r));
  })().catch((e) => { note.textContent = e.message || '對戰紀錄載入失敗'; });
  return page;
}

function matchRow(r) {
  const p = r.payload || {}, f = p.perf || {}, left = !!p.partial;
  const row = el('article', 'pf-m ' + (left ? 'left' : p.won ? 'won' : 'lost'));
  row.append(el('span', 'pf-m-res', left ? '離開' : p.won ? '勝' : '敗'));
  const main = el('div', 'pf-m-main'), line = el('div', 'pf-m-line');
  const sc = Array.isArray(f.sc) && f.sc.length === 2 ? `${f.sc[0]} : ${f.sc[1]}` : '';
  if (sc) line.append(el('b', 'pf-m-sc', sc));
  const tags = [];
  if (f.n) tags.push(`${f.n} 對 ${f.n}`); else if (f.role) tags.push('6 對 6');
  if (p.sets > 1) tags.push(`${p.sets} 局`);
  if (FUN[f.fun]) tags.push(FUN[f.fun]);
  if (f.vh) tags.push('對真人');
  for (const t of tags) line.append(el('span', 'pf-m-tag', t));
  if (f.mvp) line.append(el('span', 'pf-m-tag mvp', 'MVP'));
  main.append(line, el('small', 'pf-m-time', [fmtDay(r.created_at), p.sec ? `${Math.max(1, Math.round(p.sec / 60))} 分鐘` : ''].filter(Boolean).join('・')));
  const stats = el('ul', 'pf-m-stats');
  for (const [k, v] of [['扣球', f.k], ['攔網', f.b], ['發球', f.a], ['助攻', f.as], ['完美接球', p.extra?.p], ['失誤', f.e]]) {
    const li = el('li'); li.append(el('b', '', String(v | 0)), el('small', '', k)); stats.append(li);
  }
  const rt = el('div', 'pf-m-rt'); rt.append(el('b', '', Number.isFinite(f.rt) ? String(f.rt) : '—'), el('small', '', '評分'));
  const gain = el('div', 'pf-m-gain'); gain.append(el('span', '', `+${r.exp_gain | 0} 經驗`), el('span', '', `+${r.coin_gain | 0} 金幣`));
  row.append(main, stats, rt, gain);
  return row;
}
