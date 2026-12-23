/* 12-23 日文、英文介面（使用者「要做日文英文介面」）
   程式照樣寫中文。選外文時才載對照表（js/i18n/en.js、ja.js，由 tools/build-i18n.cjs 從 tools/i18n/*.txt 產生），
   畫面上一出現中文就換掉（MutationObserver 在畫出來之前跑，不會閃）；對照表沒有的留中文。
   中文玩家：不載對照表、不監看畫面，字完全不變。
   玩家自己打的字（暱稱、房名、聊天）不翻：看 RAW。新的名字元素加 data-raw 就不會被翻。 */
(() => {
  'use strict';
  const KEY = 'po.lang', LANGS = { zh: '中文', en: 'English', ja: '日本語' };
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  // 沒選過：瀏覽器清單裡有中文、或人在台灣 → 中文；有日文 → 日文；其他 → 英文
  function guess(langs, zone) {
    const L = (langs || []).map(x => String(x).toLowerCase());
    if (!L.length || L.some(x => x.startsWith('zh')) || zone === 'Asia/Taipei') return 'zh';
    return (L.find(x => /^(ja|en)/.test(x)) || 'en').slice(0, 2);
  }
  const saved = read(); let zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
  const lang = Object.hasOwn(LANGS, saved || '') ? saved : guess(navigator.languages || [navigator.language], zone);
  const api = window.VBI18n = { lang, LANGS, guess, t: s => s, set(v) { if (!Object.hasOwn(LANGS, v)) return; try { localStorage.setItem(KEY, v); } catch {} location.reload(); } };

  // 開始畫面右上角的語言選單（三種語言都有，不然看不懂中文的人切不過去）
  document.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('intro-content'); if (!box) return;
    const s = document.createElement('select'); s.id = 'ts-lang'; s.setAttribute('aria-label', 'Language'); s.dataset.raw = '';
    for (const k in LANGS) s.add(new Option(LANGS[k], k, k === lang, k === lang));
    s.onchange = () => api.set(s.value); box.append(s);
  });
  if (lang === 'zh') return;

  document.documentElement.lang = lang;
  const HAN = /[\u3400-\u9fff]/, ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const RAW = '[data-raw],script,style,textarea,.room-name,.pi-name,.sq,.party-label>b,.ms-name,[data-player],.fr-card-who>b,.fr-row b,.chat-line b,.tk-track b';
  const exact = new Map(), rules = [], cache = new Map(), done = new WeakMap(), doneAttr = new WeakMap();
  const norm = s => s.replace(/\s+/g, ' ').trim();
  // 樣板：{} 任何字、{n} 只有數字；譯文的 {0}{1}… 照順序放回去，{0*} 表示放回去的字也要翻（段位、模式這類）
  api.add = dict => {
    for (const [zh, out] of Object.entries(dict)) {
      if (!/\{n?\}/.test(zh)) { exact.set(zh, out); continue; }
      const re = zh.split(/(\{n?\})/).map(p => p === '{}' ? '([\\s\\S]*?)' : p === '{n}' ? '(\\d[\\d,.:]*)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('');
      rules.push([new RegExp(`^${re}$`), out, zh.replace(/\{n?\}/g, '').length + (zh.includes('{n}') ? .5 : 0)]);
    }
    rules.sort((a, b) => b[2] - a[2]); cache.clear();
  };
  let ready = false;   // 網頁還在讀的時候文字可能只到一半：先只換整句相同的，讀完再換樣板
  function look(s) {
    if (exact.has(s)) return exact.get(s);
    if (!ready) return null;
    for (const [re, out] of rules) { const m = re.exec(s); if (m) return out.replace(/\{(\d)(\*?)\}/g, (_, i, tr) => { const v = m[+i + 1]; return tr && HAN.test(v) ? look(norm(v)) ?? v : v; }); }
    return null;
  }
  function tr(s) {
    if (!s || !HAN.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const k = norm(s); let r = look(k);
    if (r == null && ready) { let hit = false; const p = k.split(/(\s*[·・｜]\s*)/); if (p.length > 1) { const q = p.map(x => { const y = HAN.test(x) ? look(x) : null; if (y != null) hit = true; return y ?? x; }); if (hit) r = q.join(''); } }
    const v = r == null ? s : s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
    if (ready) { if (cache.size > 3000) cache.clear(); cache.set(s, v); }
    return v;
  }
  api.t = tr;
  // 玩家打的字：只換固定的頭尾
  const raw = s => exact.has(norm(s)) && /^(球友|玩家)$/.test(norm(s)) ? exact.get(norm(s)) : s.replace(/^電腦(?= · )/, () => exact.get('電腦')).replace(/（你）$/, () => (lang === 'en' ? ' ' : '') + (exact.get('（你）') || '（你）'));
  const chat = s => s.replace(/^(📢 公告：|\[大廳\]|\[隊伍\])/, m => exact.get(m) || m);
  function text(n) {
    const s = n.data; if (!HAN.test(s) || done.get(n) === s) return;
    const el = n.parentElement; if (!el) return;
    const v = el.closest(RAW) ? raw(s) : el.closest('.chat-line') ? chat(s) : tr(s);
    if (v !== s) { done.set(n, v); n.data = v; }
  }
  function attr(el, a) {
    const s = el.getAttribute(a); if (!s || !HAN.test(s)) return;
    const seen = doneAttr.get(el) || {}; if (seen[a] === s) return;
    const v = el.matches(RAW) && a !== 'title' ? s : tr(s); if (v !== s) { seen[a] = v; doneAttr.set(el, seen); el.setAttribute(a, v); }
  }
  function walk(root) {
    if (root.nodeType === 3) return text(root);
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, 5); let n = root;
    do { if (n.nodeType === 3) text(n); else for (const a of ATTRS) if (n.hasAttribute(a)) attr(n, a); } while ((n = w.nextNode()));
  }
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') text(m.target);
      else attr(m.target, m.attributeName);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.addEventListener('DOMContentLoaded', () => { ready = true; walk(document.documentElement); });
  for (const f of ['alert', 'confirm', 'prompt']) { const old = window[f]; if (typeof old === 'function') window[f] = (m, ...a) => old.call(window, tr(String(m ?? '')), ...a); }

  document.write(`<script src="js/i18n/${lang}.js"><\/script><link rel="stylesheet" href="css/i18n.css">`);   // 同步載：畫面出現前就要有對照表
  // 日文漢字的寫法跟繁體字型不同：把 Noto Sans JP 掛在同一個字型名稱下，全部樣式不用改
  if (lang === 'ja') fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap').then(r => r.ok ? r.text() : '').then(c => {
    if (!c) return; const s = document.createElement('style'); s.textContent = c.replaceAll('Noto Sans JP', 'Noto Sans TC'); const put = () => document.body.append(s); document.body ? put() : addEventListener('DOMContentLoaded', put);
  }).catch(() => {});
})();
