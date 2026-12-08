/* 介面調整「新增的物件」：Play One 管理平台產生的，不要手改（下次存檔會被蓋掉）。設定原檔在 css/ui-tune.css 開頭 */
(function () {
  var ITEMS = [];
  if (!ITEMS.length) return;
  var renderItems = function(doc, items) {
  for (const e of doc.querySelectorAll('[data-ut-item]')) e.remove();
  const hasIntro = !!doc.getElementById('intro');
  const st = doc.createElement('style'); st.setAttribute('data-ut-item', 'css');
  st.textContent = ':root.m-touch [data-ut-dev=desktop], :root:not(.m-touch) [data-ut-dev=mobile] { display: none !important; }';
  doc.head.append(st);
  for (const it of items || []) {
    const parent = it.page === 'game' ? (hasIntro ? null : doc.body) : !hasIntro ? null : it.page === 'intro' ? doc.getElementById('intro') : (doc.getElementById('lobby-shell') || doc.body);
    if (!parent) continue;
    let el;
    if (it.kind === 'img') { el = doc.createElement('img'); el.src = it.src; el.alt = ''; el.draggable = false; el.style.width = it.w + 'px'; el.style.height = 'auto'; }
    else {
      el = doc.createElement('div'); el.textContent = it.text;
      Object.assign(el.style, { fontSize: it.size + 'px', color: it.color, fontWeight: it.bold ? '800' : '500', whiteSpace: 'pre', lineHeight: '1.2', textAlign: 'center',
        textShadow: it.bg ? 'none' : '0 2px 6px rgba(0,0,0,.45)', background: it.bg || 'transparent', padding: it.bg ? '.25em .6em' : '0', borderRadius: it.bg ? '.3em' : '0' });
    }
    let box = el;
    if (it.link) { box = doc.createElement('a'); box.href = it.link; box.target = '_blank'; box.rel = 'noopener'; box.append(el); }
    box.setAttribute('data-ut-item', it.id); box.setAttribute('data-ut-dev', it.dev);
    Object.assign(box.style, { position: 'fixed', left: it.x + '%', top: it.y + '%', translate: '-50% -50%', rotate: (it.rot || 0) + 'deg', opacity: String(it.o ?? 1),
      zIndex: '60', pointerEvents: it.link ? 'auto' : 'none', margin: '0', display: 'block' });
    parent.append(box);
  }
};
  function go() { try { renderItems(document, ITEMS); } catch (e) { console.warn('[介面調整] 物件畫不出來', e); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
