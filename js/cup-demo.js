// 12-26 使用者看測試站清單時說盃賽那幾項「這個沒盃賽所以看不到」→ 測試站大廳多一顆「盃賽試看」：戰術板、自動導播、選場次、主辦判定。
//   只有測試站會載入（js/cup.js 最後一行看網址）。畫面和按鈕都是真的那一份，只把「跟台北、資料庫講話」換成這裡的假資料：
//     盃賽頁 → VBCup.tryCup({ api, watch })；大廳連線 → 試看的時候 VBPartyBridge 的 cup-*、cr 不送出去，由 reply() 回答
//   不寫資料庫、不建盃賽、不連台北；關掉就換回真的資料。
import { drawBracket, allMatches, matchAt, advance } from './cup-rules.js';

const ID = 900000000, el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NAMES = ['北投飛鷹', '海風', '山頂', '晨曦', '老街', '雷霆', '木棉花', '白浪'], MATES = ['阿哲', '小晴', 'Momo', '大熊', '阿凱'];
const later = (f, ms = 80) => setTimeout(f, ms), fire = (name, detail) => dispatchEvent(new CustomEvent(name, { detail }));

// ---------- 一場假的盃賽：8 隊打到一半 ----------
let cup = null;
function makeCup(judge) {
  const at = Date.now() - 40 * 6e4, iso = (ms) => new Date(ms).toISOString(), T = [...NAMES.keys()], br = drawBracket(T, [], () => 0, { order: true, format: 'ko', bo: 3 });
  const go = allMatches(br).filter(({ m }) => m.a >= 0 && m.b >= 0);
  go.forEach(({ m }, k) => { if (k === (judge ? 1 : 0)) Object.assign(m, { st: 'done', w: m.a, at, end: at + 33 * 6e4, sets: [2, 0], log: [[25, 20], [25, 18]] }); else Object.assign(m, { st: 'play', room: 'TRY' + k, at: Date.now() - 6 * 6e4 }); });
  if (judge) Object.assign(go[0].m, { ask: 2, aa: Date.now() - 6e4 });   // 右邊那隊還沒有人進場
  advance(br);
  cup = { id: ID + (judge ? 2 : 1), name: '試看盃', starts_at: iso(at), signup_until: iso(at - 3e5), checkin_min: 30, score_to: 25, best_of: 3, min_lv: 1, max_teams: 8, min_humans: 1, title: '試看盃冠軍', fee: 0, trophy: 'cup', about: '', status: 'playing', ver: 1, roster: 8, mode: 'team', team_fee: 0,
    format: 'ko', third: false, best_final: null, draw: 'rand', courts: 0, rest_min: 10, wait_min: 10, plan: {}, notice: '', max_lv: null, locked: false, code: null, ended_at: null, n: 48, nteams: 8, hosts: [{ name: '你', ok: true, lead: true }], host: judge ? 'lead' : null, me: null, cap: null,
    squads: T.map((t) => ({ t, name: NAMES[t] })), teams: T.map((t) => ({ t, names: Array.from({ length: 6 }, (_, k) => ({ name: `球員 ${t * 6 + k + 1}`, checked: true })) })), bracket: br };
}
const api = async (op) => {
  const now = new Date().toISOString();
  if (op === 'me') return { tester: false, sched: true, late: true };
  if (!cup) return op === 'list' ? [] : null;
  if (op === 'list') { const { teams, bracket, ...x } = cup; return [{ ...x, now }]; }
  return structuredClone({ ...cup, now });
};

// ---------- 假的台北：只回答試看用得到的 ----------
const HOME = [[820, 780], [820, 260], [500, 220], [180, 260], [180, 780], [500, 800]];
let pos = [], lineId = 0;
const cr = (m) => later(() => fire('vb-cr', { k: 'cr', id: ID, ...m }));
function board(m) {
  if (m.e === 'open') {
    pos = ['b', null, 'c', null, 'd', null];
    cr({ e: 'all', me: 'a', team: [{ m: 'a', n: '你', on: true }, ...MATES.map((n, k) => ({ m: 'bcdef'[k], n, on: k < 3 }))], pos, tokens: HOME.map((p) => p.slice()), chat: [{ m: 'b', n: MATES[0], t: '這球給大砲打' }], voice: [],
      strokes: [['b.1', 1, [500, 780, 470, 640, 400, 480, 300, 340, 200, 220]]] });
  }
  if (m.e === 'w' && m.t) cr({ e: 'b', o: m.t.map(([k, x, y]) => ['t', k, x, y, 'a']) });
  if (m.e === 'x') cr({ e: 'b', o: [['x', 'a']] });
  if (m.e === 'c') cr({ e: 'b', o: [['c', { m: 'a', n: '你', t: m.t }]] });
  if (m.e === 'p') { if (m.s < 0 || !pos[m.s] || pos[m.s] === 'a') { pos = pos.map((x) => (x === 'a' ? null : x)); if (m.s >= 0) pos[m.s] = 'a'; } cr({ e: 'pa', n: m.n, pos: pos.slice() }); }
}
function run(m) {
  const x = matchAt(cup.bracket, m.r, m.i), name = NAMES[m.w]; if (!x) return;
  if (m.op === 'win') { Object.assign(x, { st: 'done', w: m.w, adj: 1, end: Date.now() }); delete x.ask; advance(cup.bracket); } else delete x.ask;
  cup.ver++; later(() => fire('vb-cup', { k: 'cup', e: 'run', op: m.op, ok: 1, cup: { id: cup.id } }), 250);
  // 主辦按完，帶他去看場上的人看到什麼（gym.html?cast=1，07-z-cup-z-cast.js 讀 vb.cup.why）
  const why = m.op === 'win' ? `主辦判定${name}獲勝` : m.op === 'redo' ? '主辦決定這場重打，回大廳等開打' : '';
  if (why || m.op === 'start') later(() => { if (now === 'judge') play(why); }, 1900);
}
function reply(m) {
  if (m.k === 'cr') board(m);
  else if (m.k === 'cup-wait' && m.on) later(() => fire('vb-cup', { k: 'cup', e: 'wait', cup: { id: m.id }, ready: [], watch: 12 }));
  else if (m.k === 'cup-run' && cup) { if (Number.isInteger(m.r)) run(m); else later(() => fire('vb-cup', { k: 'cup', e: 'run', op: m.op, ok: 1, cup: { id: cup.id } })); }
  return true;
}
let keep = null;
function wire(on) {
  const B = window.VBPartyBridge; if (!B || on === !!keep) return;
  if (!on) { Object.defineProperties(B, keep); keep = null; return; }
  const own = (k, v) => Object.getOwnPropertyDescriptor(B, k) || { value: v, writable: true, enumerable: true, configurable: true }, send = B.send;
  keep = { send: own('send'), online: own('online', false), cr: own('cr', false) };
  Object.defineProperties(B, { send: { value: (m) => (/^(cr|cup)/.test(m?.k) ? reply(m) : send.call(B, m)), writable: true, configurable: true }, online: { get: () => true, configurable: true }, cr: { get: () => true, set: (v) => { keep.cr = { value: v, writable: true, enumerable: true, configurable: true }; }, configurable: true } });
}

// ---------- 四個按鈕 ----------
let now = '';
function play(why = '') { try { if (why) sessionStorage.setItem('vb.cup.why', why); else sessionStorage.removeItem('vb.cup.why'); } catch { /* 不能存 */ } const q = new URLSearchParams({ site: 'bs-shenjing', cast: '1' }); window.VBLobby?.carry?.(q); location.href = `gym.html?${q}`; }
async function stop() { if (!now) return; now = ''; window.VBCupRoom?.close(); await window.VBCup.tryCup(null); cup = null; wire(false); bar.hidden = false; }
const closeEnds = (id) => { const d = document.getElementById(id); if (d && !d.dataset.try) { d.dataset.try = '1'; d.addEventListener('close', () => { if (now) stop(); }); } };
async function start(what) {
  show(false); if (now) await stop();
  if (what === 'cast') { play(); return; }
  now = what; wire(true); bar.hidden = true;   // 開著的時候收起來，關掉再出現
  if (what === 'board') { await (await import('./cup-room.js')).openCupRoom(ID); closeEnds('cup-room'); return; }
  makeCup(what === 'judge'); await window.VBCup.tryCup({ api, watch: () => play() });
  if (what === 'pick') await window.VBCup.pickSeat(cup.id);
  else { const x = allMatches(cup.bracket).find(({ m }) => m.ask); await window.VBCup.open(cup.id); fire('vb-cup', { k: 'cup', e: 'ask', cup: { id: cup.id }, r: x.r, i: x.i, n: Date.now() }); }
  closeEnds('cup-panel');
}

// ---------- 入口 ----------
const CSS = `#cup-try { position: fixed; z-index: 60; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 14px); transform: translateX(-50%); display: flex; gap: 8px; padding: 6px; background: #101723; font-family: 'Noto Sans TC', sans-serif; }
#cup-try button { all: unset !important; box-sizing: border-box !important; min-height: 44px !important; padding: 0 16px !important; background: #1E9489 !important; color: #FFF4DF !important; font: 900 16px/44px 'Noto Sans TC', sans-serif !important; white-space: nowrap !important; cursor: pointer !important; }
#cup-try button:hover { filter: brightness(1.12) !important; } #cup-try button:focus-visible { box-shadow: inset 0 0 0 3px #FFF4DF !important; } #cup-try > button { background: #FFB81C !important; color: #101723 !important; }
#cup-try div { display: flex; gap: 8px; } html.l2-teaming #cup-try, #cup-try[hidden], #cup-try div[hidden] { display: none; }`;
let bar = null;
function show(v) { bar.querySelector('div').hidden = !v; bar.firstChild.setAttribute('aria-expanded', String(v)); }
function build() {
  const st = el('style'); st.textContent = CSS; document.head.append(st);
  bar = el('section'); bar.id = 'cup-try'; bar.setAttribute('aria-label', '盃賽試看'); const b = el('button', '', '盃賽試看'), four = el('div'); b.type = 'button'; four.hidden = true; b.onclick = () => show(four.hidden);
  for (const [k, t] of [['board', '戰術板'], ['cast', '自動導播'], ['pick', '選場次'], ['judge', '主辦判定']]) { const x = el('button', '', t); x.type = 'button'; x.dataset.try = k; x.onclick = () => start(k); four.append(x); }
  bar.append(b, four); document.documentElement.append(bar);   // 掛在 html：大廳 body 有 zoom
}
build();
