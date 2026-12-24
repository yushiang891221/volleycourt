// 12-24 任務面板（js/login-week.js）不開瀏覽器的檢查：假頁面跑真的程式，按分頁、按領取。看得到的樣子由使用者在測試站看（tests/verify-daily-panel.cjs 可以另外量排版）
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
class El {
  constructor(tag) { Object.assign(this, { tag, kids: [], parent: null, className: '', id: '', dataset: {}, attrs: {}, style: {}, hidden: false, disabled: false, open: false, own: '' }); const me = this, list = () => me.className.split(' ').filter(Boolean);
    this.classList = { contains: (c) => list().includes(c), add(c) { this.toggle(c, true); }, toggle(c, on = !list().includes(c)) { me.className = [...list().filter((x) => x !== c), ...(on ? [c] : [])].join(' '); } }; }
  set textContent(v) { this.kids = []; this.own = String(v); } get textContent() { return this.own + this.kids.map((k) => k.textContent).join(''); }
  set innerHTML(v) { this.kids = []; } get lastChild() { return this.kids.at(-1); }
  append(...a) { for (const k of a) { k.parent = this; this.kids.push(k); } } replaceChildren(...a) { this.kids = []; this.append(...a); }
  setAttribute(k, v) { this.attrs[k] = String(v); } addEventListener() {} showModal() { this.open = true; } close() { this.open = false; }
  all(s) { const m = s.match(/^\[data-k=(\w+)\]$/), ok = (e) => (m ? e.dataset.k === m[1] : s[0] === '#' ? e.id === s.slice(1) : s[0] === '.' ? e.classList.contains(s.slice(1)) : e.tag === s), out = []; const go = (e) => { for (const k of e.kids) { if (ok(k)) out.push(k); go(k); } }; go(this); return out; }
  querySelector(s) { return this.all(s)[0] || null; }
}
const src = readFileSync(new URL('../js/login-week.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '').replace(/import\('\.\/progress\.js'\)/g, 'progress()');
const wait = () => new Promise((r) => setTimeout(r, 5));
async function page({ test = false, daily = true, claimed = [1], api = {}, ls = {} } = {}) {
  const body = new El('body'), calls = []; let reloads = 0;
  const S = { daily: { day: '2027-03-01', tasks: [{ k: 'play', need: 2, coins: 10, have: 2, claimed: false }, { k: 'perfect', need: 3, coins: 15, have: 3, claimed: false }, { k: 'fun', need: 1, coins: 15, have: 0, claimed: false }] },
    days: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ day: n, open: n < 4, opens: '2027-03-0' + n, done: n === 1, claimed: claimed.includes(n), gift: { coins: 50 }, tasks: [{ k: 'login', need: 1, have: 1 }, { k: 'win', need: 2, have: n === 1 ? 2 : 0 }] })) };
  const weekApi = async (op, arg) => { calls.push([op, arg]); if (api[op]) return api[op](S); if (op === 'daily') { let c = 0; for (const t of S.daily.tasks) if (!t.claimed && t.have >= t.need) { t.claimed = true; c += t.coins; } return { coins: c }; } if (op === 'tee') return 0; return structuredClone({ today: '2027-03-01', ...(daily && { daily: S.daily }), days: S.days }); };
  const env = { weekApi, progress: async () => ({ loadProgress: async () => { reloads++; } }), uiIcon: () => '', SPRAYS: {}, drawSpray: () => ({ toDataURL: () => '' }), setOwnedSprays() {}, addOwnedSpray() {}, setMySpray() {}, BALLS: {}, TEST_SITE: test, WEEK_ON: true, WEEK_GOT_KEY: 'got', WEEK_END: '9999-12-31', END_TEXT: '', WEEK_FOREVER: true, myBall: () => '', setMyBall() {}, readEquip: () => ({ phones: 1 }), saveEquip() {}, readTee: () => -1, wearTee() {}, TEE_KEY: 't', readOwnTee: () => 0, setOwnTee() {}, LIMITED_TEES: [],
    document: { createElement: (t) => new El(t), head: new El('head'), body, getElementById: (id) => body.querySelector('#' + id), hidden: false }, window: {}, globalThis: { VBIntro: { entered: true } }, localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; }, removeItem: (k) => delete ls[k] }, addEventListener() {}, dispatchEvent() {}, alert: (t) => { throw Error('跳出視窗：' + t); } };
  new Function(...Object.keys(env), src)(...Object.values(env)); await wait();
  const btn = body.querySelector('#login-week-open'), q = (s) => body.querySelector('#login-week').all(s), one = (s) => q(s)[0];
  return { S, ls, calls, btn, q, one, dot: () => !btn.querySelector('.lw7-dot').hidden, open: async () => { btn.onclick(); await wait(); }, tab: (k) => one(`[data-k=${k}]`).onclick(), claim: async () => { const c = one('.lw7-claim'); if (!c.disabled) c.onclick(); await wait(); }, msg: () => one('.lw7-msg').textContent, reloads: () => reloads, times: (op) => calls.filter((c) => c[0] === op).length };
}
{ // 正式站：做完兩個 → 一次領 25，只送一次；沒做完的領不到
  const p = await page({ claimed: [] }); assert.equal(p.btn.hidden, false); assert.equal(p.dot(), true); await p.open();
  assert.equal(p.one('.lw7-tabs').hidden, false); assert.equal(p.one('[data-k=daily]').attrs['aria-selected'], 'true', '兩邊都能領時先看每日'); assert.deepEqual(p.q('.lw7-tn').map((x) => x.textContent), ['打完 2 場比賽', '完美接球 3 次', '玩 1 場娛樂模式']);
  assert.equal(p.one('.lw7-claim').textContent, '領取 25 金幣'); const c = p.one('.lw7-claim'); c.onclick(); assert.equal(c.disabled, true, '按下去馬上鎖住，不能連按'); await wait();
  assert.equal(p.times('daily'), 1); assert.equal(p.msg(), '領到 25 金幣'); assert.equal(p.reloads(), 1, '金幣數字要重讀'); assert.equal(p.one('.lw7-claim').textContent, '做完就能領'); assert.equal(p.one('.lw7-claim').disabled, true); assert.deepEqual(p.q('.lw7-dc').map((x) => x.textContent), ['已領', '已領', '15']);
  p.S.daily.tasks[2].have = 1; await p.open(); p.tab('daily'); assert.equal(p.one('.lw7-claim').textContent, '領取 15 金幣'); await p.claim(); assert.equal(p.one('.lw7-claim').textContent, '今天的都領完了');
  p.tab('week'); assert.equal(p.q('.lw7-day').length, 7); assert.equal(p.q('.lw7-daily').length, 0); assert.match(p.one('.lw7-claim').textContent, /^領取 .*50 金幣$/);
}
{ // 別台已經領過、斷線：說清楚、不當掉、還能再按
  const a = await page({ api: { daily: () => ({ coins: 0 }) } }); await a.open(); await a.claim(); assert.equal(a.msg(), '已經領過了');
  const b = await page({ api: { daily: () => { throw Error('連不上，再試一次'); } } }); await b.open(); await b.claim(); assert.equal(b.msg(), '連不上，再試一次'); assert.equal(b.one('.lw7-claim').disabled, false);
}
{ // 七天領完只剩每日；資料庫沒有每日就照舊只有七天；兩個都沒有就收起來
  const all = [1, 2, 3, 4, 5, 6, 7], a = await page({ claimed: all }); await a.open(); assert.equal(a.btn.hidden, false); assert.equal(a.one('.lw7-tabs').hidden, true); assert.equal(a.q('.lw7-daily').length, 1);
  const b = await page({ daily: false }); await b.open(); assert.equal(b.one('.lw7-tabs').hidden, true); assert.equal(b.q('.lw7-day').length, 7);
  assert.equal((await page({ daily: false, claimed: all })).btn.hidden, true);
}
{ // 測試站：只記在這台，不送到正式帳號；重新整理還記得
  const ls = {}, a = await page({ test: true, ls }); await a.open(); a.tab('daily'); await a.claim(); assert.equal(a.times('daily'), 0, '測試站不能動到正式帳號的金幣'); assert.match(a.msg(), /測試站.*25 金幣/);
  const b = await page({ test: true, ls }); await b.open(); b.tab('daily'); assert.deepEqual(b.q('.lw7-dc').map((x) => x.textContent), ['已領', '已領', '15']);
}
console.log('PASS 任務面板：分頁、領取一次、領過、斷線、七天領完、沒有每日、測試站只記本機');
