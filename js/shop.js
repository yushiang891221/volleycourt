// 金幣商店（supabase/087）：左邊是自己的角色，點一件就直接穿上看；右邊是商品和買、穿上。大廳右上的「商店」打開（js/lobby-new.js）
//   正式站：價格、有沒有買過、扣金幣都由資料庫決定。測試站跟正式站同一個帳號 → 假裝買，只記在這台，不扣金幣
import * as P from './progress.js';
import { EQUIP } from './avatar-toy.js';
import { readEquip, saveEquip, wearEquip } from './appearance.js';
import { TEST_SITE } from './ball-look.js';
import { SHOP, canWear, ownsShop, shopOwned, saveShopOwned, readTestShop, saveTestShop } from './shop-own.js';
import { spec, specDye, shotUrl, diskLoad, lazyShots } from './look-shot.js';
import { makeStage, openLookRoom } from './look-room.js';
import { dyeOk, dyeYaw, dyeDemo, REAL_DEFAULTS } from './real-look.js';
import * as T from './look-draft.js';
import { svg } from './lobby-art.js';

const VIEW = { band: ['head', 'top'], deco: ['head', 'deco'], glasses: ['head', 'near'], shoe: ['leg', 'shoe'], dye: ['hair', 'hair'] };   // 格子 → 左邊看哪裡、小圖拍哪裡
const TABS = [['頭上', ['band', 'deco']], ['眼鏡', ['glasses']], ['球鞋', ['shoe']], ['染髮', ['dye']]], tabOf = (id) => Math.max(0, TABS.findIndex(([, s]) => s.includes(SHOP[id]?.slot)));   // 12-25 商品變多：分頁，一頁一種
const drawable = (id) => !!SHOP[id] && (SHOP[id].slot === 'dye' || !!EQUIP[SHOP[id].slot].items[SHOP[id].n]);   // 這一版畫得出來的才賣
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, go) => { const b = mk('button', cls, text); b.type = 'button'; b.onclick = go; return b; };
const coin = (n, tag = 'span', cls = 'sp-coin') => { const e = mk(tag, cls); e.innerHTML = svg('coin'); e.append(Number(n || 0).toLocaleString('en-US')); return e; };

// 讀商店、買一件。測試站的金幣＝帳號真的金幣減掉假裝花掉的
const testState = () => { const t = readTestShop(); return { coins: Math.max(0, ((P.cachedProgress() || {}).coins || 0) - t.spent), items: Object.entries(SHOP).map(([id, x]) => ({ id, price: x.price })) }; };
async function buyTest(id, price) {
  const t = readTestShop(); if (testState().coins < price) throw new Error('金幣不夠');
  if (!ownsShop(id)) saveTestShop([...t.list, id], t.spent + price);
}

export async function shopState() {
  const r = TEST_SITE ? testState() : await P.shopApi('open'); if (!r) throw new Error('請先登入');
  if (!TEST_SITE) saveShopOwned(r.own); return r;
}
export async function shopBuy(id, price) {   // 回傳剩下的金幣
  if (TEST_SITE) { await buyTest(id, price); return testState().coins; }
  const r = await P.shopApi('buy', id, price); saveShopOwned(r.own); P.loadProgress({ force: true }).catch(() => {}); return r.coins;   // 大廳的金幣跟著變
}
// 染髮示範：小圖固定用染得最清楚的髮型；左邊的人用自己的髮型染，染不了才換示範的那款。男生的臉旁、內層沒有髮型能染 → 用女生示範、不賣給他（12-25 使用者「看不出哪裡變了」）
const dyeShot = (L, n) => { const { sex, ...m } = dyeDemo(L.sex, n); return specDye({ ...REAL_DEFAULTS[sex], skin: L.skin, num: L.num }, { ...m, hairColor: 1 }); };
const dyeNever = (L, n) => dyeDemo(L.sex, n).sex !== L.sex;
function dyeTry(D, n) {   // 顏色跟小圖一樣；跟自己的髮色太像就換一色；帽子、頭帶先拿掉才看得到
  const m = dyeDemo(D.L.sex, n), L = D.L; T.setEq(D, 'top', 0); if (m.sex !== L.sex) T.setSex(D, m.sex);
  if (!dyeOk(D.L.sex, D.L.hair, n)) D.L.hair = m.hair;
  D.L.hairColor = L.hairColor; D.L.dyeColor = m.dyeColor === 9 ? (L.hairColor === 9 || L.hairColor === 7 ? 5 : 9) : L.hairColor > 3 && L.hairColor < 7 ? 9 : 5; T.setPart(D, 'dye', n);
}

let d = null, cssP = null;
const loadCss = () => cssP ||= new Promise((res) => { const l = mk('link'); l.rel = 'stylesheet'; l.href = 'css/shop.css?v=1225c'; l.onload = l.onerror = () => res(); document.head.append(l); setTimeout(res, 2500); });

export async function openShop() {
  if (d?.open) return;
  await loadCss(); await Promise.race([diskLoad(), new Promise((r) => setTimeout(r, 400))]);
  if (!d) {
    d = mk('dialog'); d.id = 'shop-panel'; d.setAttribute('aria-label', '商店');
    d.append(mk('span', 'sp-coins'), Object.assign(mk('div', 'sp'), { innerHTML: '<div class="sp-dots"></div><div class="sp-st" aria-label="你的角色"></div><section class="sp-r"><div class="sp-t" role="tablist"></div><div class="sp-g"></div><div class="sp-b"></div></section>' }));
    document.body.append(d); await new Promise((r) => setTimeout(r, 0));   // 標題列是大廳外框加的（js/lobby-kit.js），等它加好
  }
  run(d);
}

function run(d) {
  const $q = (s) => d.querySelector(s), stage = makeStage($q('.sp-st'));
  let S = null, sel = '', tab = 0, sure = false, busy = false, msg = '', bad = false, stop = null;
  const worn = (id) => SHOP[id].slot !== 'dye' && (readEquip()[SHOP[id].slot] | 0) === SHOP[id].n, alive = () => d.open && !stage.dead;
  const say = (t, b = false) => { msg = t; bad = b; };
  const tryOn = () => { const D = T.readDraft(), x = SHOP[sel]; if (x.slot === 'dye') dyeTry(D, x.n); else T.setEq(D, x.slot, x.n); stage.look(VIEW[x.slot][0], x.slot === 'dye' ? dyeYaw(D.L.sex, D.L.hair, x.n) : null); return stage.wear(D); };
  async function load() {
    try {
      const r = await shopState();
      S = { coins: r.coins, next: r.next, items: r.items.filter((x) => drawable(x.id)) };
    } catch (e) { S ||= { coins: null, items: [] }; say(e.message || '商店打不開，請稍後再試', true); }
    if (!alive()) return; if (!S.items.some((x) => x.id === sel)) { sel = (S.items.find((x) => !ownsShop(x.id)) || S.items[0])?.id || ''; if (sel) { tab = tabOf(sel); tryOn(); } }
    draw();
  }
  async function buy(it) {
    if (busy) return; busy = true; sure = false; say('購買中…'); draw();
    try {
      S.coins = await shopBuy(it.id, it.price);
      say('買到了');
    } catch (e) { await load(); if (ownsShop(it.id)) say('買到了'); else say(e.message || '沒有買成，請再試一次', true); }   // 斷線時不知道有沒有買到：重讀一次，照真的寫
    busy = false; if (alive()) draw();
  }
  function wear(id, on) { const x = SHOP[id]; saveEquip(wearEquip(readEquip(), x.slot, on ? x.n : 0)); say(on ? '穿上了' : '脫下了'); if (on) tryOn(); else stage.wear(T.readDraft()); draw(); }   // 存進帳號由 js/account-flow.js 聽 vb-look-change
  function draw() {
    stop?.(); stop = null; const g = $q('.sp-g'), L = T.readDraft().L, coins = $q('.sp-coins');
    coins.replaceChildren(...(S.coins == null ? [] : [coin(S.coins, 'b')]));
    const live = TABS.map((t, i) => i).filter((i) => S.items.some((x) => tabOf(x.id) === i)), list = S.items.filter((x) => tabOf(x.id) === tab);
    $q('.sp-t').replaceChildren(...live.map((i) => { const b = btn('sp-tb' + (i === tab ? ' on' : ''), TABS[i][0], () => { if (busy || i === tab) return; tab = i; const l = S.items.filter((x) => tabOf(x.id) === i); sel = (l.find((x) => !ownsShop(x.id)) || l[0]).id; sure = false; say(''); tryOn(); g.scrollTop = 0; draw(); }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(i === tab)); return b; }));
    const shots = new Map(), top = g.scrollTop; g.toggleAttribute('data-many', list.length > 4); g.toggleAttribute('data-roll', list.length > 8);
    g.replaceChildren(...list.map((it) => {
      const x = SHOP[it.id], own = ownsShop(it.id), c = btn('sp-c' + (it.id === sel ? ' on' : ''), null, () => { if (busy || sel === it.id) return; sel = it.id; sure = false; say(''); tryOn(); draw(); }), im = mk('img');
      const s = x.slot === 'dye' ? dyeShot(L, x.n) : spec(VIEW[x.slot][1], L, x.slot === 'shoe' ? { sock: L.sock, sockColor: L.sockColor } : { hair: L.hair, hairColor: L.hairColor }, { [x.slot]: x.n }), u = shotUrl(s);
      im.alt = ''; if (u) im.src = u; else { im.hidden = true; c.dataset.shot = it.id; shots.set(it.id, s); }
      c.dataset.id = it.id; c.setAttribute('aria-pressed', String(it.id === sel)); c.append(im, mk('b', '', x.name), own ? mk('em', '', worn(it.id) ? '穿著' : '有了') : coin(it.price, 'em', 'sp-coin')); return c;
    }));
    g.scrollTop = top; stop = lazyShots(g, (el) => shots.get(el.dataset.shot));
    const bar = $q('.sp-b'), it = S.items.find((x) => x.id === sel), p = mk('p', bad ? 'bad' : '', msg || (S.next ? `${+S.next.slice(5, 7)}/${+S.next.slice(8)} 換一批` : '')); p.setAttribute('role', 'status'); bar.replaceChildren(p);
    if (!it) { if (!msg) p.textContent = '目前沒有商品'; return; }
    const x = SHOP[it.id], never = x.slot === 'dye' && dyeNever(L, x.n); if (!msg && x.slot === 'dye' && !dyeOk(L.sex, L.hair, x.n)) p.textContent = never ? '女生髮型才能染' : '換這款髮型才看得到';
    if (never) { /* 買了也看不到：不賣 */ } else if (x.slot === 'dye' && ownsShop(it.id)) bar.append(btn('sp-bt go', '選顏色', () => { d.close(); openLookRoom({ at: ['hair', 'dye'] }); }));
    else if (ownsShop(it.id)) { const on = worn(it.id); bar.append(btn('sp-bt' + (on ? '' : ' go'), on ? '脫下' : '穿上', () => wear(it.id, !on))); }
    else if (sure) bar.append(btn('sp-bt', '取消', () => { sure = false; draw(); }), btn('sp-bt go', `確定花 ${it.price} 金幣`, () => buy(it)));
    else { const less = it.price - S.coins, b = btn('sp-bt go', less > 0 ? `還差 ${less} 金幣` : '購買', () => { sure = true; say(''); draw(); }); b.disabled = busy || less > 0; bar.append(b); }
    if (TEST_SITE) { if (!msg && !p.textContent) p.textContent = '測試站不會扣金幣'; if (readTestShop().list.length && !sure) bar.insertBefore(btn('sp-bt', '重新試', () => { const q = readEquip(); for (const id of readTestShop().list) if (!shopOwned().includes(id) && (q[SHOP[id].slot] | 0) === SHOP[id].n) q[SHOP[id].slot] = 0; saveTestShop([], 0); saveEquip(q); { const X = T.readDraft(); for (const l of [X.L, X.O]) if (l && !canWear('dye', l.dye)) l.dye = l.dyeColor = 0; T.writeDraft(X); } S.coins = testState().coins; say(''); draw(); }), p.nextSibling); }
  }
  d.addEventListener('close', () => { stop?.(); stage.dispose(); stage.dead = true; $q('.sp-g').textContent = ''; }, { once: true });
  S = { coins: null, items: [] }; say('讀取中…'); d.showModal(); draw(); say(''); load();
}
