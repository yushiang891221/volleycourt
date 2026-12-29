// 12-27 匿名建議的公開議題（使用者「像是公投議題的感覺 有人提了 就可以有人給這個議題覆議 或是有異議 在下面提出回覆」「覆議不用理由吧」）
//   附議按一下就算；異議要寫理由才算；留言不用先投票。發的人一律匿名，作者的回覆固定排最前面。只在新大廳有，由 js/feedback.js 打開。
//   資料走 /api/issues（functions/api/issues.js → supabase/092），打開才抓，不連台北、不自動更新。訪客能看，要寫才請他登入。
//   作者（資料庫 issue_makers 裡的帳號）多了：改狀態、藏起來、停發言、「檢舉」那一頁。
import { getAccountService } from './auth.js';
import { LIMIT, STATUS, clean } from './issue-rules.js';

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, go) => { const b = mk('button', cls, text); b.type = 'button'; if (go) b.onclick = go; return b; };
const IC = { rep: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>', ar: '<path d="M9 5l7 7-7 7"/>', bk: '<path d="M15 5l-7 7 7 7"/>', fl: '<path d="M6 21V4h12l-3 4.5 3 4.5H6"/>', ck: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', x: '<path d="M7 7l10 10M17 7L7 17"/>', lk: '<path d="M5 11h14v9H5zM8 11V7.5a4 4 0 0 1 8 0V11"/>' };
const ic = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'iq-i ' + k); s.setAttribute('aria-hidden', 'true'); s.innerHTML = IC[k]; return s; };
const said = (tag, cls, text) => { const e = mk(tag, cls, text); e.dataset.raw = ''; return e; };   // 玩家打的字：不翻譯
const toast = (t) => window.VBPartyBridge?.notify(t);
const guest = () => !!window.VBGuest?.on;
const ago = (ms) => { const m = Math.max(0, Date.now() - ms) / 60e3; return m < 1 ? '剛剛' : m < 60 ? `${Math.floor(m)} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : m < 43200 ? `${Math.floor(m / 1440)} 天前` : new Date(ms).toLocaleDateString('en-CA').replaceAll('-', '/'); };

let d, wrap, back, view = 'list', sort = 'top', rows = [], page = 0, more = false, cur = null, seq = 0, listAt = 0, stale = false, busy = false, kept = 0;
const me = { v: {}, mine: new Set(), maker: false, flags: 0 }, draft = { title: '', text: '', moved: '', why: {}, say: {} };

// ---------- 連線 ----------
const token = async () => { try { return guest() ? '' : await (await getAccountService()).accessToken(); } catch { return ''; } };
async function ask(init, query = '') {
  let r, j; try { r = await fetch('/api/issues' + query, { ...init, signal: AbortSignal.timeout(12000) }); j = await r.json(); } catch { throw new Error('連不上，請再試一次'); }
  if (!r.ok) throw Object.assign(new Error(j?.error || '連不上，請再試一次'), { status: r.status });
  if (j?.off) throw Object.assign(new Error('off'), { off: true });
  return j;
}
const look = async (query) => { const t = stale ? await token() : ''; return ask(t ? { headers: { Authorization: 'Bearer ' + t } } : {}, `?${query}${t ? '&fresh=1' : ''}`); };
const post = async (op, o = {}) => ask({ method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify({ op, ...o }) });
async function mine(ids) {
  if (guest()) return; const r = await post('me', { ids }).catch(() => null); if (!r) return;
  for (const id of ids) delete me.v[id]; Object.assign(me.v, r.v); r.mine.forEach((x) => me.mine.add(x)); me.maker = !!r.maker; me.flags = Number(r.flags) || 0; flagTab();
}
// 送出：一次一件；失敗說原因
async function send(op, o) {
  if (busy) return null; busy = true; d.classList.add('iq-busy');
  try { const r = await post(op, o); stale = true; return r; } catch (e) { toast(e.off ? '連不上，請再試一次' : e.message); return null; } finally { busy = false; d.classList.remove('iq-busy'); }
}
const needLogin = () => !!window.VBGuest?.ask('feedback');   // 訪客：帶去登入，回來再打開這裡
const patch = (r) => { for (const x of [cur, ...rows]) if (x && x.id === r.id) Object.assign(x, { y: r.y, n: r.n, r: r.r, s: r.s }); };

// ---------- 零件 ----------
const state = (s) => mk('span', 'iq-st ' + s, STATUS[s] || '');
const bar = (y, n) => { const b = mk('span', 'iq-bar' + (y + n ? '' : ' none')), p = mk('i'), q = mk('i'); p.style.flexGrow = y || 0.0001; q.style.flexGrow = n || 0.0001; p.hidden = !y; q.hidden = !n; b.append(p, q); return b; };
const wait = (text) => mk('p', 'iq-wait', text);
const again = (go) => { const w = mk('div', 'iq-wait'); w.append(mk('b', '', '連不上，請再試一次'), btn('k-bt', '再試一次', go)); return w; };
function show(...nodes) { wrap.replaceChildren(...nodes); }
function go(v) {
  if (!pick(v !== 'box')) return;   // 信正在寄：先不換
  view = v; seq++; d.dataset.iq = v; const write = v === 'new' || v === 'box', P = d.querySelector('.iq-pick');
  back.hidden = v === 'list' || v === 'flags'; d.querySelector('.iq-tabs').hidden = !back.hidden || !me.maker; d.querySelector('.iq-new').hidden = v !== 'list'; P.hidden = !write;
  for (const b of P.children) b.setAttribute('aria-checked', String((b.dataset.to === 'box') === (v === 'box')));
  for (const b of d.querySelectorAll('.iq-tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === (v === 'flags' ? 'flags' : 'pub')));
}
// 按一下先問（檢舉、收回、藏起來）：蓋在那一則上面，不跳視窗
function sure(host, acts) {
  host.querySelector(':scope > .iq-ask')?.remove(); const w = mk('div', 'iq-ask');
  for (const [t, f, cls] of acts) w.append(btn('k-bt ' + (cls || ''), t, () => { w.remove(); f(); })); w.append(btn('k-bt gy', '取消', () => w.remove())); host.append(w); w.firstChild.focus({ preventScroll: true });
}

// ---------- 清單 ----------
function row(x) {
  const b = btn('iq-r', null, () => open(x.id)), v = me.v[x.id] || 0, side = (cls, name, n, on) => { const s = mk('span', cls + (on ? ' me' : '')); if (on) s.append(ic('ck')); s.append(mk('span', '', name), mk('i', 'iq-n', n)); return s; };
  const V = mk('span', 'iq-v'); V.append(side('y', '附議', x.y, v > 0), side('n', '異議', x.n, v < 0), bar(x.y, x.n));
  const r = mk('span', 'iq-rp'); r.append(ic('rep'), mk('span', '', x.r)); b.append(state(x.s), said('b', '', x.t), V, r, ic('ar')); return b;
}
function drawList(loading = false) {
  if (!rows.length && !loading) {   // 一個都沒有：中間一顆大的「寫建議」，右上那顆和排序先收起來
    const w = mk('div', 'iq-wait iq-none'); w.append(ic('rep'), mk('b', '', '還沒有議題'), btn('k-bt', '寫建議', propose)); d.querySelector('.iq-new').hidden = true; show(w); return;
  }
  const top = mk('div', 'iq-tool'), seg = mk('div', 'k-seg'), list = mk('div', 'iq-list'); seg.setAttribute('role', 'radiogroup');
  for (const [k, t] of [['top', '最多附議'], ['new', '最新']]) { const b = btn('', t, () => { if (k !== sort) { sort = k; load(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(k === sort)); seg.append(b); }
  top.append(seg); list.append(...(loading ? [wait('讀取中…')] : rows.map(row)));
  list.onscroll = () => { kept = list.scrollTop; if (more && list.scrollHeight - list.scrollTop - list.clientHeight < 200) next(); };
  show(top, list); list.scrollTop = kept;
}
async function load() {
  go('list'); const n = seq; rows = []; page = 0; more = false; kept = 0; drawList(true);
  try {
    const r = await look(`sort=${sort}&page=0`); if (n !== seq) return; rows = r.list; more = r.more; listAt = Date.now(); drawList();
    if (!guest()) mine(rows.map((x) => x.id)).then(() => { if (n === seq) drawList(); });
  } catch (e) { if (n !== seq) return; if (e.off) throw e; wrap.lastChild.replaceChildren(again(() => load().catch(() => {}))); }
}
let nexting = false;
async function next() {
  if (nexting) return; nexting = true; const n = seq;
  try {
    const r = await look(`sort=${sort}&page=${page + 1}`); if (n !== seq) return; page++; more = r.more;
    const got = r.list.filter((x) => !rows.some((y) => y.id === x.id)); rows.push(...got); await mine(got.map((x) => x.id)); if (n === seq) drawList();
  } catch { more = false; } finally { nexting = false; }
}

// ---------- 一個議題 ----------
async function open(id) {
  cur = { ...(rows.find((x) => x.id === id) || { id }) }; go('one'); const n = seq; if (cur.t) drawOne(); else show(wait('讀取中…'));
  try { const [r] = await Promise.all([look('id=' + id), mine([id])]); if (n !== seq) return; cur = r; cur.more = r.posts.length === 20; patch(r); drawOne(); }
  catch (e) { if (n !== seq) return; if (e.status === 404) { rows = rows.filter((x) => x.id !== id); toast(e.message); home(); } else show(again(() => open(id))); }
}
function left() {
  const L = mk('div', 'iq-L'), m = mk('div', 'iq-mt'), v = me.v[cur.id] || 0;
  if (me.maker) { const seg = mk('div', 'k-seg'); for (const k in STATUS) { const b = btn('', STATUS[k], () => k !== cur.s && manage('status', 'issue', cur.id, k)); b.setAttribute('aria-checked', String(k === cur.s)); seg.append(b); } L.append(seg); } else m.append(state(cur.s));
  m.append(mk('span', '', '匿名'), mk('span', '', ago(cur.at)), flag('issue', cur.id, L)); L.append(m, said('h3', '', cur.t), said('p', 'iq-b', cur.b || ''));
  const V = mk('div', 'iq-vote'), s = mk('div', 'iq-sc'), two = mk('div', 'iq-two'), why = view === 'why';
  const y = btn('y', null, () => yes()), no = btn('n', null, () => (v < 0 ? sure(V, [['收回異議', () => vote(0)]]) : objection()));
  y.setAttribute('aria-pressed', String(v > 0 && !why)); no.setAttribute('aria-pressed', String(v < 0 || why));
  if (v > 0 && !why) y.append(ic('ck')); if (v < 0) no.append(ic('ck')); y.append('附議'); no.append('異議');
  s.append(mk('span', 'iq-n y', cur.y), mk('span', 'iq-n n', cur.n)); two.append(y, no); V.append(s, bar(cur.y, cur.n), two); L.append(V); return L;
}
function flag(kind, ref, host) {
  const own = kind === 'post' && me.mine.has(ref), p = own && [...cur.posts, ...cur.maker].find((x) => x.id === ref); if (own && p?.k === 'no') return mk('span');   // 自己的理由：改票就會拿掉
  const b = btn('iq-fl', null, () => {
    if (needLogin()) return;
    if (own) sure(host, [['收回', async () => { const r = await send('unsay', { post: ref }); if (r) { gone(ref); patch(r); drawOne(); } }]]);
    else if (me.maker) sure(host, [['藏起來', () => manage('hide', kind, ref)], ['停他發言', () => manage('mute', kind, ref), 'red']]);
    else sure(host, [['檢舉', async () => { if (await send('report', { kind, ref })) toast('已檢舉'); }]]);
  }); b.setAttribute('aria-label', own ? '收回' : me.maker ? '藏起來' : '檢舉'); b.append(ic(own ? 'x' : 'fl')); return b;
}
const gone = (id) => { cur.posts = cur.posts.filter((p) => p.id !== id); cur.maker = cur.maker.filter((p) => p.id !== id); };
function talk(p) {
  const c = mk('div', 'iq-c ' + p.k), h = mk('small');
  if (p.k === 'maker') h.append(ic('pin'), mk('b', '', '作者')); else h.append(mk('b', '', p.k === 'no' ? '異議' : '留言'), mk('span', '', me.mine.has(p.id) ? '你' : '匿名'));
  h.append(mk('span', '', ago(p.at))); c.append(h, said('p', '', p.b)); if (p.k !== 'maker' || me.mine.has(p.id)) c.append(flag('post', p.id, c)); return c;
}
function drawOne() {
  const one = mk('div', 'iq-one'), R = mk('div', 'iq-R'), box = mk('div', 'iq-mix'), top = view === 'one' ? wrap.querySelector('.iq-mix')?.scrollTop || 0 : 0; if (view !== 'one') go('one');
  if (!cur.posts) box.append(wait('讀取中…')); else { box.append(...cur.maker.map(talk), ...cur.posts.map(talk)); if (!box.children.length) box.append(wait('還沒有人留言')); }
  box.onscroll = () => { if (cur.more && box.scrollHeight - box.scrollTop - box.clientHeight < 200) older(); };
  const f = mk('form', 'iq-in'), i = mk('input'); i.placeholder = me.maker ? '用作者身分回覆' : '留言'; i.maxLength = (me.maker ? LIMIT.maker : LIMIT.say)[1]; i.autocomplete = 'off'; i.value = draft.say[cur.id] || ''; i.oninput = () => { draft.say[cur.id] = i.value; }; i.setAttribute('aria-label', '留言');
  const s = btn('k-bt', '送出'); s.type = 'submit'; f.append(i, s); f.onsubmit = (e) => { e.preventDefault(); say(i.value); }; i.onfocus = () => { if (needLogin()) i.blur(); };
  R.append(box, f); one.append(left(), R); show(one); box.scrollTop = top;
}
async function older() {
  if (nexting) return; nexting = true; const n = seq, it = cur, last = it.posts.at(-1)?.id;
  try { const r = await look(`id=${it.id}&before=${last}`); it.posts.push(...r.posts.filter((p) => !it.posts.some((q) => q.id === p.id))); it.more = r.posts.length === 20; if (n === seq) drawOne(); } catch { it.more = false; } finally { nexting = false; }
}
async function vote(side, text) {
  const id = cur.id, r = await send('vote', { id, side, text }); if (!r) return false;
  if (side) me.v[id] = side; else delete me.v[id]; patch(r); if (cur?.id !== id) return true;
  if (cur.posts) { for (const p of cur.posts.filter((p) => p.k === 'no' && me.mine.has(p.id))) gone(p.id); if (r.post) { me.mine.add(r.post); cur.posts.unshift({ id: r.post, k: 'no', b: clean(text, true), at: Date.now() }); } }
  if (view === 'one' || view === 'why') drawOne(); return true;
}
const yes = () => { if (needLogin()) return; view === 'why' ? (go('one'), vote(1)) : vote(me.v[cur.id] > 0 ? 0 : 1); };
async function say(text) {
  if (needLogin()) return; const id = cur.id, t = clean(text, true), max = (me.maker ? LIMIT.maker : LIMIT.say)[1]; if ([...t].length < 2) return toast(`留言要 2～${max} 字`);
  const r = await send('say', { id, text: t }); if (!r) return; delete draft.say[id]; me.mine.add(r.post.id); patch(r); if (cur?.id !== id || !cur.posts) return;
  (r.post.k === 'maker' ? cur.maker : cur.posts).unshift(r.post); if (view === 'one') { drawOne(); wrap.querySelector('.iq-mix').scrollTop = 0; }
}
async function manage(op, kind, ref, val) {
  const r = await send('manage', { do: op, kind, ref, val }); if (!r) return; patch(r);
  if (op === 'status') return drawOne(); toast(op === 'ok' ? '放回來了' : op === 'mute' ? '已藏起來，他不能再發言' : '已藏起來');
  if (view === 'flags') return flags(); if (kind === 'issue') { rows = rows.filter((x) => x.id !== ref); home(); } else { gone(ref); drawOne(); }
}

// ---------- 寫字 ----------
function field(name, [min, max], value, keep, lines) {
  const l = mk('label', 'iq-f'), h = mk('span', 'iq-fh'), i = mk(lines ? 'textarea' : 'input'), c = mk('small'); i.maxLength = max * 2; i.value = value; i.autocomplete = 'off';
  const draw = () => { const n = [...clean(i.value, lines)].length; c.textContent = n > max ? `多了 ${n - max} 字` : `${n} / ${max}`; c.classList.toggle('bad', n > max); l.ok = n >= min && n <= max; };
  i.oninput = () => { keep(i.value); draw(); l._on?.(); }; draw(); h.append(mk('b', '', name), c); l.append(h, i); l.input = i; return l;
}
function acts(text, fields, submit, cancel) {
  const w = mk('div', 'iq-wf'), ok = btn('k-bt', text, submit), on = () => { ok.disabled = !fields.every((f) => f.ok); }; fields.forEach((f) => { f._on = on; }); ok.dataset.why = '還沒寫完'; on(); w.append(btn('k-bt gy', '取消', cancel), ok); return w;
}
function objection() {
  if (needLogin()) return; const id = cur.id; go('why');
  const one = mk('div', 'iq-one'), R = mk('div', 'iq-R why'), f = field('為什麼異議', LIMIT.say, draft.why[id] || '', (v) => { draft.why[id] = v; }, true);
  R.append(f, acts('送出異議', [f], async () => { if (await vote(-1, f.input.value)) delete draft.why[id]; }, drawOne)); one.append(left(), R); show(one); f.input.focus({ preventScroll: true });
}
// 12-28 使用者「要變成議題嗎還是要匿名寄給作者的選項 可以去點選」：最上面兩顆選要給誰看，打好的字帶著走
//   寄給作者那邊只有一格：標題放第一行，換回來再拆開。寫到一半的私訊離開再回來，還是停在寄給作者，不會變成公開
const note = () => d.querySelector('#feedback-body');
const fill = (v) => { const n = note(); n.value = v; n.dispatchEvent(new Event('input')); };
function turn(to) {
  if (busy || (to === 'box') === (view === 'box')) return;
  if (to === 'box') { draft.moved = draft.title.trim(); fill([draft.moved, draft.text.trim() ? draft.text : ''].filter(Boolean).join('\n')); draft.title = draft.text = ''; go('box'); show(); return; }
  if (!pick(true)) return; const v = note().value, m = draft.moved, own = m && (v === m || v.startsWith(m + '\n'));
  draft.title = own ? m : ''; draft.text = own ? v.slice(m.length + 1) : v; draft.moved = ''; fill(''); write();
}
const propose = () => { if (needLogin()) return; if (note().value.trim()) { go('box'); show(); } else write(); };
function write() {
  go('new');
  const w = mk('div', 'iq-form'), t = field('標題', LIMIT.title, draft.title, (v) => { draft.title = v; }), b = field('內容', LIMIT.body, draft.text, (v) => { draft.text = v; }, true);
  w.append(t, b, acts('公開送出', [t, b], async () => {
    const title = clean(draft.title), text = clean(draft.text, true), r = await send('new', { title, text }); if (!r) return;
    draft.title = draft.text = ''; me.v[r.id] = 1; rows.unshift(r); listAt = 0; cur = { ...r, b: text, maker: [], posts: [] }; if (view === 'new') drawOne();
  }, home)); show(w); t.input.focus({ preventScroll: true });
}

// ---------- 作者：被檢舉的 ----------
function flagTab() {
  const nav = d.querySelector('.iq-tabs'); let b = nav.querySelector('[data-tab=flags]'); if (!me.maker) { b?.remove(); nav.hidden = true; return; }
  if (!b) { b = btn('', '檢舉', () => flags()); b.dataset.tab = 'flags'; b.setAttribute('aria-pressed', 'false'); b.append(mk('span', 'k-n')); nav.append(b); } nav.hidden = !back.hidden; b.querySelector('.k-n').textContent = me.flags || '';
}
async function flags() {
  go('flags'); const n = seq; show(wait('讀取中…'));
  try {
    const r = await post('flags'); if (n !== seq) return; me.flags = r.length; flagTab(); const l = mk('div', 'iq-list'); if (!r.length) l.append(wait('沒有被檢舉的'));
    for (const x of r) {
      const c = mk('div', 'iq-c say'), h = mk('small'), a = mk('div', 'iq-fa'); h.append(mk('b', '', x.kind === 'issue' ? '議題' : '留言'), mk('span', '', `${x.c} 人檢舉`)); if (x.hidden) h.append(mk('span', '', '已藏起來'));
      a.append(btn('k-bt', '沒問題', () => manage('ok', x.kind, x.ref)), btn('k-bt gy', '藏起來', () => manage('hide', x.kind, x.ref)), btn('k-bt red', '停他發言', () => manage('mute', x.kind, x.ref))); c.append(h, said('p', '', x.kind === 'issue' ? `${x.t}\n${x.b}` : x.b), a); l.append(c);
    }
    show(l);
  } catch { if (n === seq) show(again(flags)); }
}

// ---------- 開關 ----------
const home = () => { if (!rows.length || !listAt) load().catch(() => {}); else { go('list'); drawList(); } };
let pick = () => true;
// panel＝匿名建議那個視窗、box(on)＝顯示議題（true）或信箱（false），正在寄信時回 false。回傳 false＝還沒開放，照舊只有信箱
export async function openIssues(panel, box) {
  if (!d) {
    d = panel; pick = box; wrap = d.querySelector('.iq-wrap');
    if (!document.getElementById('iq-css')) await new Promise((r) => { const l = mk('link'); l.id = 'iq-css'; l.rel = 'stylesheet'; l.href = 'css/issues.css?v=1228b'; l.onload = l.onerror = r; document.head.append(l); setTimeout(r, 3000); });
    back = btn('iq-back', null, () => (view === 'why' ? drawOne() : home())); back.setAttribute('aria-label', '返回'); back.append(ic('bk')); back.hidden = true; d.querySelector('.k-h h2').before(back);
    for (const [to, k, t, s] of [['pub', 'rep', '公開成議題', '大家可以附議'], ['box', 'lk', '只寄給作者', '別人看不到']]) { const b = btn('', null, () => turn(to)); b.dataset.to = to; b.setAttribute('role', 'radio'); b.append(ic(k), mk('b', '', t), mk('small', '', s)); d.querySelector('.iq-pick').append(b); }
    d.querySelector('.iq-tabs [data-tab=pub]').onclick = () => home(); d.querySelector('.iq-new').onclick = propose;
  }
  if (Date.now() - listAt < 60e3 && rows.length) { home(); return true; }
  try { await load(); return true; } catch { listAt = 0; return false; }
}
