// ---------------------------------------------------------------- 我的得分精華：挑哪一球（12-25 使用者「精華沒辦法挑要看哪一球，這樣每次要下載都要從頭到尾看一遍」）
//   清單一球一行：按「看」只播那一球，播完回到清單；打勾的才做成影片。
//   看的時候順便錄好存著（hlKeep）：看完只勾這一球 → 按下載馬上存檔，不用再播一次
const HLP = { el: null, sel: new Set(), after: null, open: false };
function hlCanRec() { return !!renderer.domElement.captureStream && typeof MediaRecorder !== 'undefined'; }
const hlSec = (c) => c.frames[c.frames.length - 1].t + (c.by && c.hit != null ? 2.6 : 0);   // 播一球約幾秒：慢動作、最後換第一人稱再看一次約多 2.6 秒
const HL_KEEP = 4;   // 錄好的影片最多留幾球（一球最多約 15 MB）
function hlKeep(c, blob) {
  c.blob = blob; c.blobAt = performance.now();
  for (const o of HL.mine.filter((q) => q.blob).sort((a, b) => b.blobAt - a.blobAt).slice(HL_KEEP)) o.blob = null;
}
function hlSave(blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `我的得分精華-${new Date().toLocaleDateString('zh-TW').replace(/\//g, '')}.webm`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000); toast('得分精華存好了（WebM，可以用瀏覽器或 VLC 播）', 4000);
}
function hlBusy() { if (RP.on || (VM.on && VM.phase !== 'over')) { toast('比賽中不能做精華，打完再按'); return true; } return false; }   // 打完了（結算中）就可以
function hlPickCss() {
  if (document.getElementById('hlp-css')) return;
  const st = document.createElement('style'); st.id = 'hlp-css';
  st.textContent = `#hl-pick{position:fixed;inset:0;z-index:80;display:grid;grid-template-rows:minmax(0,1fr);place-items:center;padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:rgba(6,12,26,.28);font-family:inherit}
#hl-pick[hidden]{display:none}
.hlp-box{position:relative;width:min(660px,calc(100% - 24px));max-height:min(640px,100%);display:flex;flex-direction:column;box-sizing:border-box;padding:0 var(--u-s4) var(--u-s3);isolation:isolate;color:var(--u-cream);animation:hlpIn var(--u-open) var(--u-ease)}
.hlp-box::before{content:'';position:absolute;z-index:-1;inset:38px 0 0;background:rgba(12,20,42,.9);box-shadow:var(--u-sh-panel)}
@keyframes hlpIn{from{opacity:0;transform:translateY(10px)}}
.hlp-head{position:relative;isolation:isolate;flex:none;display:flex;align-items:center;gap:var(--u-s2);height:56px;margin:0 calc(var(--u-s4)*-1);padding:0 var(--u-s4)}.hlp-head::before{content:'';position:absolute;z-index:-1;inset:-4px -12px 0;background:var(--u-ink);clip-path:polygon(18px 0,100% 0,calc(100% - 18px) 100%,0 100%)}
.hlp-head h3{margin:0;flex:1;min-width:0;font-size:var(--u-f6);font-weight:900;letter-spacing:.03em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hlp-box button{min-height:0;margin:0;border:0;border-radius:0;clip-path:var(--po-cut);background:rgba(255,244,223,.16);color:var(--u-cream);font:inherit;font-weight:900;cursor:pointer;white-space:nowrap;transition:transform var(--u-press),filter var(--u-press)}.hlp-box button:hover{filter:brightness(1.12)}.hlp-box button:active{transform:scale(.94);filter:brightness(1.3)}.hlp-box button[hidden]{display:none}
.hlp-head button{height:38px;padding:0 18px;font-size:var(--u-f3)}
.hlp-list{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;scrollbar-color:rgba(255,244,223,.35) transparent}
.hlp-list h4{margin:var(--u-s2) 0 0;font-size:var(--u-f2);font-weight:700;color:var(--u-sub)}
.hlp-row{display:flex;align-items:center;gap:var(--u-s3);min-height:54px;padding:0 4px;border-bottom:var(--u-line);cursor:pointer}
.hlp-row:hover{background:rgba(255,244,223,.06)}
.hlp-row input{flex:none;width:22px;height:22px;margin:0;accent-color:var(--u-sun);cursor:pointer}
.hlp-row b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:var(--u-f4);font-weight:900}
.hlp-row span{flex:none;font-size:var(--u-f2);color:var(--u-sub);font-variant-numeric:tabular-nums}
.hlp-row span.sc{min-width:52px;text-align:right;font:400 var(--u-f4)/1 Anton,sans-serif;color:var(--u-cream)}
.hlp-row button{flex:none;height:38px;padding:0 22px;font-size:var(--u-f3)}
.hlp-foot{display:flex;justify-content:flex-end;padding-top:var(--u-s3)}
.hlp-foot button{height:44px;padding:0 24px;font-size:var(--u-f4);background:var(--u-sun);color:var(--u-ink)}.hlp-foot button:disabled{background:rgba(255,244,223,.12);color:var(--u-sub);cursor:default;transform:none;filter:none}
@media (max-height:480px){.hlp-head{height:42px}.hlp-head h3{font-size:20px}.hlp-head button{height:32px;font-size:var(--u-f2)}.hlp-row{min-height:42px}.hlp-row b{font-size:var(--u-f3)}.hlp-row span{font-size:var(--u-f1)}.hlp-row span.sc{font-size:var(--u-f3)}.hlp-row button{height:32px;font-size:var(--u-f2)}.hlp-box{padding-bottom:8px}.hlp-foot{padding-top:8px}.hlp-foot button{height:36px;font-size:var(--u-f3)}}`;
  document.head.appendChild(st);
}
function hlPickDraw() {
  const L = HL.mine, box = HLP.el.querySelector('.hlp-list'), top = box.scrollTop, more = L.some((c) => c.m !== L[L.length - 1].m); let m = null;
  for (const c of HLP.sel) if (!L.includes(c)) HLP.sel.delete(c);
  box.textContent = '';
  // 最新的一場放上面；同一場照得分順序
  for (const c of L.map((q, i) => ({ q, i })).sort((a, b) => b.q.m - a.q.m || a.i - b.i).map((e) => e.q)) {
    if (more && c.m !== m) { const h = document.createElement('h4'); h.textContent = m == null ? '最近一場' : '之前的比賽'; if (m == null || !box.dataset.old) box.append(h); box.dataset.old = m == null ? '' : '1'; m = c.m; }
    const r = document.createElement('label'); r.className = 'hlp-row';
    r.innerHTML = '<input type="checkbox"><b></b><span class="v"></span><span class="sc"></span><button type="button">看</button>';
    const ck = r.querySelector('input'); ck.checked = HLP.sel.has(c); ck.disabled = !hlCanRec();
    r.querySelector('b').textContent = String(c.title || '').replace(/^你\s*/, ''); r.querySelector('.v').textContent = c.kmh ? `${c.kmh} km/h` : ''; r.querySelector('.sc').textContent = c.sc ? `${c.sc[0]}：${c.sc[1]}` : '';
    ck.addEventListener('change', () => { if (ck.checked) HLP.sel.add(c); else HLP.sel.delete(c); hlPickFoot(); });
    r.querySelector('button').addEventListener('click', (e) => { e.preventDefault(); hlPickPlay([c], true); });
    box.append(r);
  }
  delete box.dataset.old; box.scrollTop = top; hlPickFoot();
}
function hlPickFoot() {
  const S = HL.mine.filter((c) => HLP.sel.has(c)), b = HLP.el.querySelector('.hlp-foot button'), all = HLP.el.querySelector('[data-k="all"]'), ready = S.length === 1 && S[0].blob;
  b.disabled = !S.length; b.textContent = !hlCanRec() ? '這個瀏覽器不能存影片' : !S.length ? '勾選要下載的球' : ready ? '下載這一球' : `下載 ${S.length} 球（約 ${Math.round(S.reduce((n, c) => n + hlSec(c), 0))} 秒）`;
  all.hidden = !hlCanRec(); all.textContent = S.length === HL.mine.length ? '全部不選' : '全選';
}
// after：關掉清單之後要做的事（結算面板：把面板叫回來）；回傳 true＝開了
function hlPickOpen(after) {
  if (!HL.mine.length || hlBusy()) return false;
  hlPickCss();
  if (!HLP.el) {
    const d = HLP.el = document.createElement('div'); d.id = 'hl-pick'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', '我的得分精華');
    d.innerHTML = '<div class="hlp-box"><div class="hlp-head"><h3>我的得分精華</h3><button type="button" data-k="all"></button><button type="button" data-k="x">關閉</button></div><div class="hlp-list"></div><div class="hlp-foot"><button type="button" data-k="dl"></button></div></div>';
    d.addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (e.target === d || k === 'x') hlPickClose();
      else if (k === 'all') { const on = HLP.sel.size < HL.mine.length; HLP.sel.clear(); if (on) for (const c of HL.mine) HLP.sel.add(c); hlPickDraw(); }
      else if (k === 'dl') { const S = HL.mine.filter((c) => HLP.sel.has(c)); if (S.length === 1 && S[0].blob) { hlSave(S[0].blob); S[0].saved = true; } else if (S.length) hlPickPlay(S, false); }
    });
    addEventListener('keydown', (e) => { if (!HLP.open || e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); hlPickClose(); }, true);
    document.body.appendChild(d);
  }
  HLP.after = typeof after === 'function' ? after : null; HLP.sel.clear(); if (HL.mine.length === 1 && hlCanRec()) HLP.sel.add(HL.mine[0]);
  hlButton(false); unlockMouse(); HLP.open = true; HLP.el.hidden = false; hlPickDraw(); return true;
}
// 播（watch＝只看這一球；不然就是做成影片下載），播完回到清單
function hlPickPlay(clips, watch) {
  if (hlBusy()) return;
  HL.after = () => { if (!HLP.back) return; if (VM.on && VM.phase !== 'over') { hlPickClose(true); return; } HLP.open = true; HLP.el.hidden = false; hlPickDraw(); };
  HLP.back = true; HLP.open = false; HLP.el.hidden = true;
  if (!hlOpen(clips, true, watch)) { HL.after = null; HLP.open = true; HLP.el.hidden = false; }
}
// drop＝新的比賽開始：直接收掉，不叫回結算面板
function hlPickClose(drop) {
  const was = HLP.open || HLP.back, after = HLP.after; HLP.open = HLP.back = false; HLP.after = null; if (HLP.el) HLP.el.hidden = true;
  if (drop || !was) return;
  if (after) after(); else hlButton(true);
}
