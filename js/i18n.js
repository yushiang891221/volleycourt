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
  const RAW = '[data-raw],script,style,textarea,.room-name,.pi-name,.sq,.party-label>b,.ms-name,[data-player],.fr-card-who>b,.fr-row b,.chat-line b,.tk-track b,.mp-tag:not(.mp-shout),.room-chat-line,.rc-peek p,.tb-n,.pf-nick,.pf-md-team td.n>span,.pf-cup b,.pick-person,.pick-avatar,.ml-plate b,.mr-box .row .n,.rb-who strong,.rb-pod strong,.cl-name>span:not([class]),.cph-name,.cph-about,.cd-about,.wr-team li>span,.cup-ros li:not(.sl0)>span,.wr-chat li>*,.pk>span:first-child,.pd-who li';
  const exact = new Map(), rules = [], cache = new Map(), done = new WeakMap(), doneAttr = new WeakMap();
  const norm = s => s.replace(/[^\S　]+/g, ' ').trim();   // 全形空格留著：程式拿它分段
  // 樣板：{} 任何字、{n} 只有數字；譯文的 {0}{1}… 照順序放回去，{0*} 表示放回去的字也要翻（段位、模式這類）
  api.add = dict => {
    for (const [zh, out] of Object.entries(dict)) {
      if (!/\{n?\}/.test(zh)) { exact.set(zh, out); continue; }
      const re = zh.split(/(\{n?\})/).map(p => p === '{}' ? '([\\s\\S]*?)' : p === '{n}' ? '(\\d[\\d,.:]*)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')).join('');
      rules.push([new RegExp(`^${re}$`), out, zh.replace(/\{n?\}/g, '').length + (zh.includes('{n}') ? .5 : 0)]);
    }
    rules.sort((a, b) => b[2] - a[2]); cache.clear();
  };
  // 英文：1 aces → 1 ace（12-27 不用「往前看」的比對寫法：iOS 16.4 以前的 Safari 看不懂，整支檔都載不進來）
  const one = s => lang !== 'en' ? s : s.replace(/、/g, ', ').replace(/(^|[^\d.,:–/])1 ((?:pass|touch)es|(?:ace|error|dig|kill|serve|assist|point|player|team|title|shield|coin|attack|set|day|co-host|achievement)s)\b/g, (_, a, w) => a + '1 ' + w.replace(/(pass|touch)es$|s$/, '$1'));
  function look(s) {
    const flat = s.replace(/\s+/g, ' ');
    if (exact.has(flat)) return exact.get(flat);
    for (const [re, out] of rules) {   // 空格裡還有「・」＝好幾段接在一起，不算對到，留給 part 拆開
      const m = re.exec(s); if (!m || m.slice(1).some(v => /[・　]/.test(v.replace(/AI[・　]/g, '')))) continue;
      return one(out.replace(/\{(\d)(\*?)\}/g, (_, i, tr) => { const v = m[+i + 1]; return tr && HAN.test(v) ? part(norm(v)) ?? v : raw(v); }));
    }
    return null;
  }
  // 程式把幾段字接起來的（「接噴了（沒蹲低）」「白隊・第 2 局」）：整句找不到就拆開，一段一段找
  function part(k) {
    const w = look(k); if (w != null) return w;
    const e = /^(\p{Extended_Pictographic}\uFE0F? )(.+)$/u.exec(k); if (e) { const v = part(e[2]); return v == null ? null : e[1] + v; }   // 「圖示 段位」
    for (const cut of [/(\s*[·・｜]\s*|\s*　\s*)/, /(：)/, /(，|（|）|！(?=.))/, /(、)/]) {
      const p = k.split(cut); if (p.length < 2) continue;
      let hit = false; const q = p.map((x, i) => { if (i % 2) return lang === 'en' ? EN_CUT[x.trim() || x] ?? x : x; const y = HAN.test(x) ? part(x.trim()) : null; if (y != null) hit = true; return y ?? x; });
      if (hit) return lang === 'en' ? q.join('').replace(/\)(?=\w)/g, ') ').replace(/ {2,}/g, ' ') : q.join('');
    }
    return null;
  }
  const EN_CUT = { '，': ', ', '、': ', ', '　': '  ', '：': ': ', '（': ' (', '）': ')', '！': '! ', '・': ' · ', '｜': ' | ' };
  function tr(s) {
    if (!s || !HAN.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const r = part(norm(s));
    if (r == null && api.miss.size < 800) api.miss.add(norm(s));
    const v = r == null ? s : s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
    if (cache.size > 3000) cache.clear(); cache.set(s, v);
    return v;
  }
  api.t = tr; api.miss = new Set();   // miss＝沒翻到的（檢查用）
  // 玩家打的字：只換固定的頭尾
  const RAWOK = /^(球友|玩家|你|隊友|球員|電腦球員|敗方最佳|公告|還沒有人說話|盃賽|未加入|替補|電腦代打|隊長|副隊長)$/;
  const raw = s => exact.has(norm(s)) && RAWOK.test(norm(s)) ? exact.get(norm(s)) : s.replace(/^電腦(?= · )/, () => exact.get('電腦')).replace(/^(AI・)(.+)$/, (m, a, b) => a + (exact.get(b === '舉球' ? '舉球員' : b) || b)).replace(/（電腦）$/, () => (exact.get('（電腦）') || '（電腦）')).replace(/（你）$/, () => (lang === 'en' ? ' ' : '') + (exact.get('（你）') || '（你）'));
  const chat = s => s.replace(/^(公告：|\[大廳\]|\[隊伍\])/, m => exact.get(m) || m);
  function text(n) {
    let s = n.data; const d = done.get(n); if (d && d[1] === s) return;
    if (d && document.readyState === 'loading' && s.startsWith(d[1])) s = d[0] + s.slice(d[1].length);   // 網頁分段讀進來：上次只拿到半句，接回原文重翻
    if (!HAN.test(s)) return;
    const el = n.parentElement; if (!el) return;
    const v = el.closest(RAW) ? raw(s) : el.closest('.chat-line') ? chat(s) : tr(s);
    if (v !== n.data) { done.set(n, [s, v]); n.data = v; }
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
  document.addEventListener('DOMContentLoaded', () => walk(document.documentElement));
  for (const f of ['alert', 'confirm', 'prompt']) { const old = window[f]; if (typeof old === 'function') window[f] = (m, ...a) => old.call(window, tr(String(m ?? '')), ...a); }

  document.write(`<script src="js/i18n/${lang}.js"><\/script><link rel="stylesheet" href="css/i18n.css">`);   // 同步載：畫面出現前就要有對照表
  // 日文漢字的寫法跟繁體字型不同：把 Noto Sans JP 掛在同一個字型名稱下，全部樣式不用改
  if (lang === 'ja') fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap').then(r => r.ok ? r.text() : '').then(c => {
    if (!c) return; const s = document.createElement('style'); s.textContent = c.replaceAll('Noto Sans JP', 'Noto Sans TC'); const put = () => document.body.append(s); document.body ? put() : addEventListener('DOMContentLoaded', put);
  }).catch(() => {});
})();
