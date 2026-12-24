// 12-22 詳細對戰紀錄畫面（使用者「像特戰英豪那種可以看每一局的對戰紀錄…不耗多於流量」；規則與資料見 docs/企劃-詳細對戰紀錄.md）
//   個人檔案「對戰紀錄」分頁：自己的和好友的都看得到（對方可關掉）。列表一次 10 場、捲到底再讀，最多 20 場；
//   點一場才下載那場計分板（auth.js matchBoard，讀過存裝置）→ 兩隊計分板、每局比分、每一分一行字＋小球場戰術版（最後一擊、落點、全場站位）。
//   自己的分頁上面有「對戰紀錄給好友看」開關（放這裡不放設定頁：開關的現況跟著列表一起拿到，不用為了設定頁多下載一次）。
//   資料函式歸帳號經濟（js/auth.js、js/match-board.js），這裡只管畫面；樣式在 css/profile-panel.css「12-22 詳細對戰紀錄」
import { decodeBoard } from './match-board.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const FUN = { dark: '關燈', cloth: '黑布', items: '道具' };
const MAP = { beach: '沙灘', snow: '雪地', paddy: '水田' };   // 沒寫或其他＝室內
const fmtDay = (t) => { try { return new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); } catch { return ''; } };
const TEAM = ['橘隊', '白隊'];

// fake：本機測試假資料（globalThis.__vbProfileFake.list(nick, before)／board(id)）；nick 空＝自己
export function matchesPage({ service, nick = null, self = true, fake = null }) {
  const page = el('div', 'pf-matches'), head = el('div', 'pf-m-head'), sum = el('div', 'pf-m-sum'), list = el('div', 'pf-m-list'), note = el('p', 'pf-empty', '載入中…'), more = el('button', 'pf-m-more', '再看 10 場');
  more.type = 'button'; more.hidden = true;
  head.append(sum); page.append(head, list, note, more);
  const getList = (before) => (fake?.list ? Promise.resolve(fake.list(nick, before)) : service.matchList(nick, before));
  const getBoard = (id) => (fake?.board ? Promise.resolve(fake.board(id)) : service.matchBoard(id, nick));
  let last = null, busy = false, ended = false;
  const addRows = (rows) => { for (const r of rows) list.append(matchRow(r, getBoard, self)); last = rows.length ? rows[rows.length - 1].at : last; };
  const loadMore = async () => {
    if (busy || ended || !last) return; busy = true; more.disabled = true; more.textContent = '載入中…';
    try { const d = await getList(last); addRows(d.rows || []); ended = !d.more || !(d.rows || []).length; }
    catch (e) { more.textContent = e.message || '載入失敗，點這裡重試'; more.disabled = false; busy = false; return; }
    busy = false; more.disabled = false; more.textContent = '再看 10 場'; more.hidden = ended;
    if (ended) page.append(el('p', 'pf-m-end', '只保留最近 20 場'));
  };
  more.onclick = loadMore;
  // 捲到底自動讀下一批（看得到「再看 10 場」就讀）
  const io = 'IntersectionObserver' in globalThis ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) loadMore(); }) : null;
  io?.observe(more);
  (async () => {
    let d;
    try { d = await getList(null); }
    catch (e) {
      if (e?.notReady && self && service?.myMatches) { await legacy(service, sum, list, note); return; }   // SQL 072 還沒貼：先用舊的 50 場（不能點開）
      throw e;
    }
    if (self) head.append(privacyToggle(service, !d.hidden, fake));
    if (!self && d.hidden) { note.className = 'pf-soon'; note.replaceChildren(el('b', '', '不公開'), el('small', '', '對方沒有公開對戰紀錄')); return; }
    const rows = d.rows || [];
    if (!rows.length) { note.className = 'pf-soon'; note.replaceChildren(el('b', '', '還沒有紀錄'), el('small', '', '打完一場就會出現在這裡')); return; }
    note.remove();
    if (d.stats) fillSum(sum, d.stats);
    addRows(rows); ended = !d.more; more.hidden = ended;
  })().catch((e) => { note.textContent = e.message || '對戰紀錄載入失敗'; });
  return page;
}

function fillSum(sum, s) {
  const full = (s.w | 0) + (s.l | 0);
  for (const [k, v] of [['場數', s.n | 0], ['勝', s.w | 0], ['敗', s.l | 0], ['勝率', full ? Math.round((s.w / full) * 100) + '%' : '—'], ['MVP', s.mvp | 0], ['平均評分', Number.isFinite(+s.rt) && s.rt !== null ? Math.round(s.rt) : '—']]) {
    const c = el('div'); c.append(el('b', '', String(v)), el('small', '', k)); sum.append(c);
  }
}

function privacyToggle(service, on, fake) {
  const box = el('label', 'pf-m-priv'), input = el('input'), txt = el('span', '', '對戰紀錄給好友看'), state = el('b');
  input.type = 'checkbox'; input.checked = on; input.setAttribute('role', 'switch');
  const draw = () => { state.textContent = input.checked ? '開' : '關'; box.classList.toggle('on', input.checked); };
  input.onchange = async () => {
    const want = input.checked; input.disabled = true;
    try { if (!fake) await service.setMatchesPublic(want); }
    catch (e) { input.checked = !want; txt.textContent = e.message || '設定沒有存成功'; setTimeout(() => { txt.textContent = '對戰紀錄給好友看'; }, 3000); }
    input.disabled = false; draw();
  };
  draw(); box.append(txt, input, state);
  return box;
}

function matchRow(r, getBoard, self) {
  const p = r.p || {}, f = p.perf || {}, left = !!p.partial;
  const wrap = el('div', 'pf-m-item'), row = el(r.b ? 'button' : 'article', 'pf-m ' + (left ? 'left' : p.won ? 'won' : 'lost'));
  if (r.b) { row.type = 'button'; row.setAttribute('aria-expanded', 'false'); } else row.title = '這場沒有詳細紀錄';
  row.append(el('span', 'pf-m-res', left ? '離開' : p.won ? '勝' : '敗'));
  const main = el('div', 'pf-m-main'), line = el('div', 'pf-m-line');
  if (Array.isArray(f.sc) && f.sc.length === 2) line.append(el('b', 'pf-m-sc', `${f.sc[0]} : ${f.sc[1]}`));
  const tags = [];
  if (f.n) tags.push(`${f.n} 對 ${f.n}`); else if (f.role) tags.push('6 對 6');
  if (p.sets > 1) tags.push(`${p.sets} 局`);
  tags.push(MAP[r.map] || '室內');
  if (FUN[f.fun]) tags.push(FUN[f.fun]);
  if (f.vh) tags.push('對真人');
  for (const t of tags) line.append(el('span', 'pf-m-tag', t));
  if (f.mvp) line.append(el('span', 'pf-m-tag mvp', 'MVP'));
  main.append(line, el('small', 'pf-m-time', [fmtDay(r.at), p.sec ? `${Math.max(1, Math.round(p.sec / 60))} 分鐘` : ''].filter(Boolean).join('・')));
  const stats = el('ul', 'pf-m-stats');
  for (const [k, v] of [['扣球', f.k], ['攔網', f.b], ['發球', f.a], ['助攻', f.as], ['完美接球', p.extra?.p], ['失誤', f.e]]) {
    const li = el('li'); li.append(el('b', '', String(v | 0)), el('small', '', k)); stats.append(li);
  }
  const rt = el('div', 'pf-m-rt'); rt.append(el('b', '', Number.isFinite(f.rt) ? String(f.rt) : '—'), el('small', '', '評分'));
  const gain = el('div', 'pf-m-gain');
  if (Number.isFinite(r.rd)) gain.append(el('span', 'pf-m-rd ' + (r.rd >= 0 ? 'up' : 'down'), `${r.rd >= 0 ? '+' : ''}${r.rd} 積分`));
  if (self && r.exp != null) gain.append(el('span', '', `+${r.exp | 0} 經驗`), el('span', '', `+${r.coin | 0} 金幣`));
  row.append(main, stats, rt, gain);
  if (r.b) row.append(el('i', 'pf-m-open', '›'));
  wrap.append(row);
  if (r.b) {
    let box = null;
    row.onclick = () => {
      const open = row.getAttribute('aria-expanded') !== 'true';
      row.setAttribute('aria-expanded', String(open)); wrap.classList.toggle('open', open);
      if (!open) { if (box) box.hidden = true; return; }
      if (box) { box.hidden = false; return; }
      box = el('div', 'pf-md'); box.append(el('p', 'pf-md-load', '下載這場紀錄…')); wrap.append(box);
      getBoard(r.id).then((raw) => {
        const b = decodeBoard(raw);
        box.replaceChildren(b ? boardView(b) : el('p', 'pf-md-load', '這場沒有詳細紀錄'));
      }).catch((e) => { box.replaceChildren(el('p', 'pf-md-load', e.message || '這場的紀錄載入失敗')); });
    };
  }
  return wrap;
}

// ---- 點開後：每局比分＋兩隊計分板＋每一分 ----
function boardView(b) {
  const v = el('div', 'pf-md-in');
  // 每局比分（多局制才有）
  if (b.sl.length > 1 || b.bo > 1) {
    const sets = el('div', 'pf-md-sets');
    b.sl.forEach((s, k) => { const c = el('span', s[0] > s[1] ? 'a' : 'b'); c.append(el('small', '', `第 ${k + 1} 局`), el('b', '', `${s[0]} : ${s[1]}`)); sets.append(c); });
    v.append(sets);
  }
  const teams = el('div', 'pf-md-teams');
  for (const t of [0, 1]) teams.append(teamTable(b, t));
  v.append(teams);
  v.append(pointsView(b));
  return v;
}

const COLS = [['k', '扣球'], ['b', '攔網'], ['a', '發球'], ['as', '助攻'], ['p', '完美接球'], ['e', '失誤']];
function teamTable(b, t) {
  const box = el('section', 'pf-md-team t' + t), won = b.sets ? b.sets[t] > b.sets[1 - t] : b.sc ? b.sc[t] > b.sc[1 - t] : false;
  const h = el('header'); h.append(el('b', '', TEAM[t]), el('span', won ? 'w' : 'l', won ? '勝' : '敗'));
  const tb = el('table'), thead = el('tr');
  thead.append(el('th', 'n', '球員'), ...COLS.map(([, n]) => el('th', '', n)), el('th', 'rt', '評分'));
  tb.append(thead);
  for (const p of b.players.filter((x) => x.t === t).sort((x, y) => (y.rt ?? -1) - (x.rt ?? -1))) {
    const tr = el('tr', p.mvp ? 'mvp' : ''), name = el('td', 'n');
    name.append(el('span', '', p.n));
    if (p.ai) name.append(el('em', '', '電腦')); else if (p.sub) name.append(el('em', '', '電腦代打'));
    if (p.mvp) name.append(el('em', 'mvp', 'MVP'));
    tr.append(name, ...COLS.map(([k]) => el('td', '', String(p[k] | 0))), el('td', 'rt', p.rt == null ? '—' : String(p.rt)));
    tb.append(tr);
  }
  box.append(h, tb);
  return box;
}

// 每一分：左邊一行一分（比分＋怎麼得分），右邊小球場畫選中的那一分
function pointsView(b) {
  const box = el('section', 'pf-md-pts');
  box.append(el('h4', '', '每一分'));
  if (!b.points.length) { box.append(el('p', 'pf-md-load', '這場沒有逐分紀錄')); return box; }
  const grid = el('div', 'pf-md-pgrid'), ul = el('ol', 'pf-md-plist'), court = el('div', 'pf-md-court');
  let set = -1, cur = null;
  const pick = (k, li) => {
    cur?.classList.remove('on'); cur = li; li.classList.add('on');
    court.replaceChildren(courtSvg(b, b.points[k]), courtLegend(b, b.points[k]));
  };
  b.points.forEach((pt, k) => {
    if (pt.set !== set && (b.bo > 1 || b.sl.length > 1)) { set = pt.set; ul.append(el('li', 'pf-md-set', `第 ${pt.set + 1} 局`)); }
    const li = el('li', 'pf-md-p w' + pt.w), btn = el('button');
    btn.type = 'button'; btn.append(el('b', '', `${pt.sc[0]} : ${pt.sc[1]}`), el('span', '', pt.text));
    btn.onclick = () => pick(k, li); btn.onmouseenter = () => pick(k, li);
    li.append(btn); ul.append(li);
  });
  grid.append(ul, court); box.append(grid);
  pick(0, ul.querySelector('.pf-md-p'));
  return box;
}

// 小球場（從上面看）：x 沿長邊 ±9、z 沿短邊 ±4.5；人照隊伍上色、得分的人加圈；擊球點→落點畫線
function courtSvg(b, pt) {
  const W = 220, H = 120, M = 10, sx = (W - 2 * M) / 18, sz = (H - 2 * M) / 9;
  const X = (x) => (M + (x + 9) * sx).toFixed(1), Z = (z) => (M + (z + 4.5) * sz).toFixed(1);
  const parts = [`<rect x="${M}" y="${M}" width="${W - 2 * M}" height="${H - 2 * M}" class="cf"/>`,
    `<line x1="${X(0)}" y1="${M - 4}" x2="${X(0)}" y2="${H - M + 4}" class="net"/>`,
    `<line x1="${X(-3)}" y1="${M}" x2="${X(-3)}" y2="${H - M}" class="l3"/><line x1="${X(3)}" y1="${M}" x2="${X(3)}" y2="${H - M}" class="l3"/>`];
  if (pt.hit && pt.land) parts.push(`<line x1="${X(pt.hit[0])}" y1="${Z(pt.hit[1])}" x2="${X(pt.land[0])}" y2="${Z(pt.land[1])}" class="path"/>`);
  pt.pos.forEach((p, k) => {
    if (!p) return; const pl = b.players[k]; if (!pl) return;
    const me = k === pt.by || k === pt.who || k === pt.atk;   // atk＝攔網得分時被攔下的攻擊手（紅圈，跟犯規一樣）
    parts.push(`<circle cx="${X(p[0])}" cy="${Z(p[1])}" r="${me ? 5.2 : 4}" class="p t${pl.t}${me ? ' me' : ''}${(k === pt.who || k === pt.atk) && k !== pt.by ? ' foul' : ''}"/>`);
  });
  if (pt.hit) parts.push(`<circle cx="${X(pt.hit[0])}" cy="${Z(pt.hit[1])}" r="2.6" class="hit"/>`);
  if (pt.land) parts.push(`<g class="land" transform="translate(${X(pt.land[0])} ${Z(pt.land[1])})"><line x1="-4" y1="-4" x2="4" y2="4"/><line x1="-4" y1="4" x2="4" y2="-4"/></g>`);
  const wrap = el('div', 'pf-md-svg');
  wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="這一分的站位">${parts.join('')}</svg>`;   // 只有數字座標，沒有玩家文字
  return wrap;
}
function courtLegend(b, pt) {
  const lg = el('p', 'pf-md-lg');
  lg.append(el('b', 'w' + pt.w, `${TEAM[pt.w]}得分`), el('span', '', pt.text));
  const keys = el('small'); keys.append(el('i', 'k-hit'), '最後一擊 ', el('i', 'k-land'), '落點 ', el('i', 'k-t0'), TEAM[0] + ' ', el('i', 'k-t1'), TEAM[1]);
  lg.append(keys);
  return lg;
}

// SQL 072 還沒貼：照舊列自己最近 50 場（不能點開）
async function legacy(service, sum, list, note) {
  const all = await service.myMatches();
  const first = all.filter((r) => Array.isArray(r.payload?.perf?.sc)).map((r) => Date.parse(r.created_at)).sort((a, b) => a - b)[0];
  const rows = first ? all.filter((r) => Date.parse(r.created_at) >= first) : [];
  if (!rows.length) { note.className = 'pf-soon'; note.replaceChildren(el('b', '', '待開放')); return; }
  note.remove();
  const full = rows.filter((r) => !r.payload?.partial), w = full.filter((r) => r.payload?.won).length, rts = full.map((r) => r.payload?.perf?.rt).filter(Number.isFinite);
  fillSum(sum, { n: rows.length, w, l: full.length - w, mvp: full.filter((r) => r.payload?.perf?.mvp).length, rt: rts.length ? rts.reduce((a, b) => a + b, 0) / rts.length : null });
  for (const r of rows) list.append(matchRow({ id: r.match_id, at: r.created_at, p: r.payload, exp: r.exp_gain, coin: r.coin_gain, b: false }, null, true));
}
