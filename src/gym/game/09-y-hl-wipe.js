// ---- 精華的轉場橫幕（12-26 使用者「Highlight 轉場的橫幕想重新設計」「好像都會有點卡 想要讓他流暢」）
//   以前：同一刻拍下畫面、建重播的人和球、編譯材質（先停住約 0.2 秒），再每張用程式算色帶位置（3D 一忙橫幕就跟著頓）。
//   現在：橫幕的移動一次交給瀏覽器自己跑（element.animate，只動 transform／opacity），程式再忙也照樣順；
//         重的準備排在橫幕蓋住之後，蓋住的時候 3D 不畫，準備好、真的畫過一張才掀開。
//   HL_WIPES 每一種：make(W, H, word, enter, snap) 回傳 { el, inMs 蓋住要多久, hold 最少停多久, go() 開始, out() 掀開（回傳 Promise） }
const HL_INK = '#101723', HL_NAVY = '#0B1B3A', HL_ORG = '#D8583A', HL_TEAL = '#1E9489', HL_YEL = '#FFB81C', HL_CREAM = '#FFF4DF';
const HL_IN = 'cubic-bezier(.16,.9,.3,1)', HL_OUT = 'cubic-bezier(.6,0,.9,.35)';
function hlDiv(css, par, txt) { const d = document.createElement('div'); d.style.cssText = `position:absolute;will-change:transform;${css}`; if (txt) d.textContent = txt; if (par) par.append(d); return d; }
function hlMove(el, from, to, ms, ease = 'linear', delay = 0) { return el.animate([{ transform: from }, { transform: to }], { duration: ms, delay, easing: ease, fill: 'both' }); }
const hlFont = (px, more = '') => `font:400 ${Math.round(px)}px/1 Anton,'Noto Sans TC',sans-serif;letter-spacing:.04em;white-space:nowrap;${more}`;
const hlDone = (...A) => Promise.all(A.map((a) => a.finished)).catch(() => {});
const HL_WIPES = {
  // 甲：兩塊斜的海報從兩邊撞在一起，大字被切成上下兩半、撞上才合起來；掀開時沿著斜線往兩邊滑走
  slam: { make(W, H, word, enter) {
    const el = document.createElement('div'), s = enter ? 1 : -1, k = 0.2 * H, px = Math.min(H * 0.36, W * 0.2), D = W + k, up = [], T = 9;
    const half = (top) => {   // 上半塊／下半塊：中間那條邊是斜的
      const col = top === enter ? HL_ORG : HL_TEAL, box = hlDiv('inset:0', el), p = top ? `polygon(0 0,100% 0,100% calc(50% - ${k / 2}px),0 calc(50% + ${k / 2}px))` : `polygon(0 calc(50% + ${k / 2}px),100% calc(50% - ${k / 2}px),100% 100%,0 100%)`;
      const pl = hlDiv(`inset:0;will-change:auto;clip-path:${p};background:radial-gradient(rgba(255,244,223,.16) 1.7px,transparent 2.2px) 0 0/14px 14px,${col}`, box);
      hlDiv(`left:50%;top:50%;will-change:auto;transform:translate(-50%,-50%) rotate(${-Math.atan(k / W)}rad);color:${HL_CREAM};text-shadow:.05em .05em 0 ${HL_INK};${hlFont(px)}`, pl, word);
      up.push([box, top ? -1 : 1]); return box;
    };
    half(true); half(false);
    const ln = hlDiv(`left:-10%;top:calc(50% - ${T / 2}px);width:120%;height:${T}px;background:${HL_YEL}`, el), rot = `rotate(${-Math.atan(k / W)}rad)`;
    return { el, inMs: 240, hold: 330,
      go() { for (const [b, d] of up) hlMove(b, `translate(${d * s * D}px,${-d * s * k}px)`, 'translate(0,0)', 240, 'cubic-bezier(.5,0,.8,.5)'); hlMove(ln, `${rot} scaleX(0)`, `${rot} scaleX(1)`, 150, HL_IN, 220); el.animate([{ transform: 'none' }, { transform: `translate(${0.008 * W}px,${-0.014 * H}px)` }, { transform: `translate(${-0.005 * W}px,${0.008 * H}px)` }, { transform: 'none' }], { duration: 170, delay: 240 }); },
      out() { return hlDone(hlMove(ln, `${rot} scaleX(1)`, `${rot} scaleX(0)`, 120), ...up.map(([b, d]) => hlMove(b, 'translate(0,0)', `translate(${-d * s * D}px,${d * s * k}px)`, 300, HL_OUT))); } };
  } },
  // 乙：球從場上砸向鏡頭，整顆蓋住畫面，再彈出去；回到現場時反過來，球從上面掉下來、越飛越遠
  ball: { make(W, H, word, enter) {
    const el = document.createElement('div'), R = Math.hypot(W, H) * 1.12, px = Math.min(H * 0.34, W * 0.19);
    const box = hlDiv(`left:${(W - R) / 2}px;top:${(H - R) / 2}px;width:${R}px;height:${R}px`, el), sp = hlDiv('inset:0', box), I = 512;
    sp.innerHTML = `<svg viewBox="0 0 ${I} ${I}" width="100%" height="100%" style="display:block"><clipPath id="hlb"><circle cx="256" cy="256" r="254"/></clipPath><g clip-path="url(#hlb)"><rect width="512" height="512" fill="${HL_YEL}"/><g fill="#2347A8"><path d="M-20 150Q150 60 270 256Q120 210-20 300Z"/><path d="M362-20Q452 150 256 270Q302 120 212-20Z"/><path d="M532 362Q362 452 242 256Q392 302 532 212Z"/><path d="M150 532Q60 362 256 242Q210 392 300 532Z"/></g><g fill="none" stroke="${HL_INK}" stroke-width="4" opacity=".55"><path d="M-20 225Q140 140 262 256M288-20Q372 140 256 262M532 288Q372 372 250 256M225 532Q140 372 256 250"/></g></g><circle cx="256" cy="256" r="252" fill="none" stroke="${HL_INK}" stroke-width="5"/></svg>`;
    const w = hlDiv(`left:0;top:50%;width:100%;margin-top:${-px / 2}px;text-align:center;color:${HL_CREAM};-webkit-text-stroke:.16em ${HL_INK};paint-order:stroke fill;${hlFont(px)}`, el, word);
    const small = 'translate(0px,' + 0.18 * H + 'px) scale(.05)', full = 'none', off = `translate(${0.25 * W}px,${-(R + H) / 2 - 20}px)`;
    return { el, inMs: 270, hold: 330,
      go() { box.animate(enter ? [{ transform: small }, { transform: full }] : [{ transform: off }, { transform: full }], { duration: 270, easing: enter ? 'cubic-bezier(.6,0,.9,.6)' : HL_IN, fill: 'both' }); hlMove(sp, `rotate(${enter ? -150 : 80}deg)`, 'rotate(24deg)', 900, HL_IN); hlMove(w, 'scale(0)', 'scale(1)', 190, 'cubic-bezier(.2,1.7,.4,1)', 210); },
      out() { return hlDone(hlMove(w, 'scale(1)', 'scale(0)', 130, 'ease-in'), enter ? hlMove(box, full, off, 320, HL_OUT, 40) : hlMove(box, full, small, 320, 'cubic-bezier(.3,.6,.4,1)', 40), ...(enter ? [] : [box.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 320, delay: 40, fill: 'both' })])); } };
  } },
  // 丙：不蓋滿。一條斜彩帶甩過中間，把原本的畫面切成上下兩半推開，新的畫面從中間露出來（要先拍下原本的畫面：snap＝兩張一樣的圖）
  cut: { snap: true, make(W, H, word, enter, snap) {
    const el = document.createElement('div'), s = enter ? 1 : -1, k = 0.24 * H * s, h = 0.25 * H, px = h * 0.74, a = Math.atan(k / W), parts = [];
    [true, false].forEach((top, i) => { const b = hlDiv('inset:0', el), p = hlDiv(`inset:0;will-change:auto;clip-path:${top ? `polygon(0 0,100% 0,100% calc(50% - ${k / 2}px),0 calc(50% + ${k / 2}px))` : `polygon(0 calc(50% + ${k / 2 - 1}px),100% calc(50% - ${k / 2 + 1}px),100% 100%,0 100%)`}`, b); if (snap && snap[i]) { snap[i].style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; p.append(snap[i]); } parts.push([b, top ? -1 : 1]); });
    const L = 1.3 * W, tilt = hlDiv(`left:${-0.15 * W}px;top:${(H - h) / 2}px;width:${L}px;height:${h}px;will-change:auto;transform:rotate(${-a}rad)`, el), rows = [];
    const band = (y, hh, col, d) => { const b = hlDiv(`left:0;top:${y * h}px;width:100%;height:${hh * h}px;background:${col};overflow:hidden`, tilt); rows.push([b, d]); return b; };
    band(-0.17, 0.2, HL_YEL, 50); const m = band(0, 1, enter ? HL_ORG : HL_TEAL, 0); band(0.97, 0.2, enter ? HL_TEAL : HL_ORG, 90);
    const run = hlDiv(`left:0;top:${(h - px) / 2}px;color:${HL_CREAM};text-shadow:.05em .05em 0 ${HL_INK};${hlFont(px, 'word-spacing:.35em')}`, m, Array(14).fill(word).join(' '));
    return { el, inMs: 200, hold: 420, cover: 0,
      go() { for (const [b, d] of rows) hlMove(b, `translateX(${-s * L}px)`, 'translateX(0)', 200, HL_IN, d); hlMove(run, `translateX(${enter ? -0.9 * W : -0.1 * W}px)`, `translateX(${enter ? 1.1 * W : -2.1 * W}px)`, 5000); },
      out() { return hlDone(...parts.map(([b, d]) => hlMove(b, 'none', `translateY(${d * (H * 0.64 + Math.abs(k))}px)`, 340, 'cubic-bezier(.55,0,.35,1)')), ...rows.map(([b, d]) => hlMove(b, 'translateX(0)', `translateX(${s * L}px)`, 230, HL_OUT, 130 + d / 2))); } };
  } },
};
const HL_WIPE = (() => { const q = typeof location !== 'undefined' && /[?&]debug\b/.test(location.search) && new URLSearchParams(location.search).get('wipe'); return q && Object.hasOwn(HL_WIPES, q) ? q : 'slam'; })();
const HL_TR_OUT = 0.6;   // 回到現場（hlEnd）之後，橫幕還要多久才掀完
const hlCovered = () => !!(HL.tr && HL.tr.cover);   // 橫幕蓋滿了：3D 不用畫（14-loop.js）
// 等下一格；分頁在背景時瀏覽器不跑下一格，最多等 120 毫秒
const hlFrame = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); });
const hlWaitTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
function hlWipe(swap, word = 'REPLAY') {
  hlCss();
  const src = renderer.domElement, r = src.getBoundingClientRect(), K = HL_WIPES[HL_WIPE], enter = word === 'REPLAY'; let snap = null;
  if (K.snap) {
    snap = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; return c; });
    // 2026-12-02 使用者：轉場出現穿模的臉——以前在主迴圈外拍，第三人稱的鏡頭沒移過去（鏡頭在自己頭裡）；照主迴圈一樣先 tpBegin 再拍
    let tp = false; try { tp = walk.on && tpBegin(0); renderScene(); for (const c of snap) c.getContext('2d').drawImage(src, 0, 0); } catch (e) { /* 拍不到就只有彩帶 */ } finally { if (tp) tpEnd(); }
  }
  const X = K.make(r.width, r.height, word, enter, snap); X.el.className = 'hl-wipe'; X.el.style.cssText += `;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  document.body.appendChild(X.el);
  const T = HL.tr = { el: X.el, X, enter, go: false, cover: false };
  X.go();
  hlWipeRun(T, swap).catch((e) => console.error('[得分精華] 轉場出錯', e)).finally(() => { T.el.remove(); if (HL.tr === T) HL.tr = null; });
}
async function hlWipeRun(T, swap) {
  const X = T.X, on = () => HL.tr === T, t0 = performance.now();   // on：中途被收掉（hlAbort）就停
  await hlFrame(); await hlFrame();   // 橫幕先真的動起來，才開始做重的
  await hlWaitTo(t0 + (X.cover ?? X.inMs) + 20); if (!on()) return;
  T.cover = true;
  try {
    swap(); if (!on()) return;
    if (T.enter && RP.on) {   // 重播的人、球、光帶：建好 → 編譯畫法（讓瀏覽器在旁邊編，不卡住）→ 才畫
      await hlFrame(); if (!on()) return;
      const rt = renderer.getRenderTarget(); let p = null; renderer.setRenderTarget(vbWarmRT());
      try { p = renderer.compileAsync({ traverse: (f) => scene.traverseVisible(f), traverseVisible() {} }, camera, scene); } catch (e) { /* 預先準備失敗就照常播 */ } finally { renderer.setRenderTarget(rt); }
      await Promise.race([p, new Promise((r) => setTimeout(r, 500))]);
    }
  } catch (e) { console.error(e); } finally { T.cover = false; }   // 放開之後先在橫幕底下畫兩張，再掀開
  await hlFrame(); await hlFrame();
  await hlWaitTo(t0 + X.inMs + X.hold); if (!on()) return;
  T.go = true; await Promise.race([X.out(), new Promise((r) => setTimeout(r, 900))]);
}
