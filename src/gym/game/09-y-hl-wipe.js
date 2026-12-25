// ---- 精華的轉場橫幕（12-26 使用者「Highlight 轉場的橫幕想重新設計」「好像都會有點卡 想要讓他流暢」）
//   以前：同一刻拍下畫面、建重播的人和球、編譯材質（先停住約 0.2 秒），再每張用程式算色帶位置（3D 一忙橫幕就跟著頓）。
//   現在：橫幕的移動一次交給瀏覽器自己跑（element.animate，只動 transform／opacity），程式再忙也照樣順；
//         重的準備排在橫幕蓋住之後，蓋住的時候 3D 不畫，準備好、真的畫過一張才掀開。
//   使用者看三種示範選「丙 彩帶切開」，「不能像現在一樣會卡卡的不流暢 可以放慢沒關係但是不能卡」：全程都有東西在動、彩帶在動時 3D 休息、開頭不多畫一次。
const HL_INK = '#101723', HL_ORG = '#D8583A', HL_TEAL = '#1E9489', HL_YEL = '#FFB81C', HL_CREAM = '#FFF4DF';
const HL_OUT = 'cubic-bezier(.6,0,.9,.35)';
function hlDiv(css, par, txt) { const d = document.createElement('div'); d.style.cssText = `position:absolute;will-change:transform;${css}`; if (txt) d.textContent = txt; if (par) par.append(d); return d; }
function hlMove(el, from, to, ms, ease = 'linear', delay = 0) { return el.animate([{ transform: from }, { transform: to }], { duration: ms, delay, easing: ease, fill: 'both' }); }
const HL_IN_MS = 340, HL_HOLD_MS = 440, HL_TR_OUT = 1.3;   // 彩帶甩滿要多久、最少停多久（毫秒）；HL_TR_OUT＝回到現場（hlEnd）之後還要幾秒才掀完
// 把剛畫好的那一張 3D 沿斜線剪成上下兩半（直接剪在圖上，不用瀏覽器每一張再剪）。k＝斜線左右差多高
function hlHalf(src, W, H, k, top) {
  const q = Math.abs(k) / 2, y0 = top ? 0 : H / 2 - q - 1, h = H / 2 + q + 1, S = src.width / W, c = document.createElement('canvas'); c.width = src.width; c.height = Math.ceil(h * S);
  c.style.cssText = `position:absolute;left:0;top:${y0}px;width:100%;height:${c.height / S}px`;
  const g = c.getContext('2d'), e = top ? 0 : -1, L = (H / 2 + k / 2 + e - y0) * S, R = (H / 2 - k / 2 + e - y0) * S, far = top ? 0 : c.height;
  g.beginPath(); g.moveTo(0, far); g.lineTo(c.width, far); g.lineTo(c.width, R); g.lineTo(0, L); g.closePath(); g.clip(); g.drawImage(src, 0, -y0 * S); return c;
}
// 斜彩帶甩過中間，把原本的畫面切成上下兩半：先在彩帶底下慢慢分開（畫面不會定格），再整個推開，新的畫面從中間露出來
function hlRibbon(el, src, W, H, word, enter) {
  const s = enter ? 1 : -1, k = 0.24 * H * s, h = 0.25 * H, px = h * 0.74, L = 1.3 * W, halves = [], rows = [];
  for (const top of [true, false]) { const o = hlDiv('inset:0', el), b = hlDiv('inset:0', o); try { b.append(hlHalf(src, W, H, k, top)); } catch (e) { /* 剪不到就只有彩帶 */ } halves.push([o, b, top ? -1 : 1]); }
  const tilt = hlDiv(`left:${-0.15 * W}px;top:${(H - h) / 2}px;width:${L}px;height:${h}px;will-change:auto;transform:rotate(${-Math.atan(k / W)}rad)`, el);
  const band = (y, hh, col, d) => { const b = hlDiv(`left:0;top:${y * h}px;width:100%;height:${hh * h}px;background:${col};overflow:hidden`, tilt); rows.push([b, d]); return b; };
  band(-0.17, 0.2, HL_YEL, 70); const m = band(0, 1, enter ? HL_ORG : HL_TEAL, 0); band(0.97, 0.2, enter ? HL_TEAL : HL_ORG, 130);
  const run = hlDiv(`left:0;top:${(h - px) / 2}px;color:${HL_CREAM};text-shadow:.05em .05em 0 ${HL_INK};font:400 ${Math.round(px)}px/1 Anton,'Noto Sans TC',sans-serif;letter-spacing:.04em;word-spacing:.35em;white-space:nowrap`, m, Array(14).fill(word).join(' '));
  return {
    go() {
      for (const [b, d] of rows) hlMove(b, `translateX(${-s * L}px)`, 'translateX(0)', HL_IN_MS, 'cubic-bezier(.25,.7,.25,1)', d);
      hlMove(run, `translateX(${enter ? -0.9 * W : -0.1 * W}px)`, `translateX(${enter ? 1.1 * W : -2.1 * W}px)`, 5000);
      for (const [, b, d] of halves) hlMove(b, 'none', `translateY(${d * 0.1 * H}px)`, 1500, 'cubic-bezier(.3,.5,.5,1)', 120);   // 縫最多 0.1 高，彩帶蓋得住
    },
    out() { return Promise.all([...halves.map(([o, , d]) => hlMove(o, 'none', `translateY(${d * (H * 0.56 + Math.abs(k))}px)`, 600, 'cubic-bezier(.5,0,.3,1)')), ...rows.map(([b, d]) => hlMove(b, 'translateX(0)', `translateX(${s * L}px)`, 400, HL_OUT, 140 + d / 2))].map((a) => a.finished)).catch(() => {}); },
  };
}
const hlCovered = () => !!(HL.tr && HL.tr.cover);   // 兩半和彩帶蓋著、底下看不到：3D 不用畫，力氣留給動畫（14-loop.js）
// 等下一格；分頁在背景時瀏覽器不跑下一格，最多等 120 毫秒
const hlFrame = () => new Promise((r) => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); });
const hlWaitTo = (t) => new Promise((r) => setTimeout(r, Math.max(0, t - performance.now())));
function hlWipe(swap, word = 'REPLAY') {
  hlCss();
  const T = HL.tr = { el: document.createElement('div'), enter: word === 'REPLAY', word, swap, go: false, cover: false, wait: true };
  setTimeout(() => { if (HL.tr !== T || !T.wait) return; let tp = false; try { tp = walk.on && tpBegin(0); renderScene(); hlShot(); } catch (e) { hlShot(); } finally { if (tp) tpEnd(); } }, 150);   // 主迴圈沒在畫（分頁在背景）：自己畫一張
}
// 主迴圈剛畫完 3D 就叫（14-loop.js）：拿那一張來剪，不用為了轉場多畫一次；鏡頭也一定跟玩家看到的一樣（12-02 以前另外拍會拍到自己的臉）
function hlShot() {
  const T = HL.tr; if (!T || !T.wait) return; T.wait = false;
  const src = renderer.domElement, r = src.getBoundingClientRect(); T.X = hlRibbon(T.el, src, r.width, r.height, T.word, T.enter);
  T.el.className = 'hl-wipe'; T.el.style.cssText += `;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; document.body.appendChild(T.el);
  T.cover = true; T.X.go();
  hlWipeRun(T).catch((e) => console.error('[得分精華] 轉場出錯', e)).finally(() => { T.el.remove(); if (HL.tr === T) HL.tr = null; });
}
async function hlWipeRun(T) {
  const on = () => HL.tr === T, t0 = performance.now();   // on：中途被收掉（hlAbort）就停
  await hlFrame(); await hlFrame(); if (!on()) return;   // 彩帶先真的動起來，才開始做重的
  try {
    T.swap(); if (!on()) return;
    if (T.enter && RP.on) {   // 重播的人、球、光帶：建好 → 編譯畫法（讓瀏覽器在旁邊編，不卡住）→ 才畫
      await hlFrame(); if (!on()) return;
      const rt = renderer.getRenderTarget(); let p = null; renderer.setRenderTarget(vbWarmRT());
      try { p = renderer.compileAsync({ traverse: (f) => scene.traverseVisible(f), traverseVisible() {} }, camera, scene); } catch (e) { /* 預先準備失敗就照常播 */ } finally { renderer.setRenderTarget(rt); }
      await Promise.race([p, new Promise((r) => setTimeout(r, 500))]);
    }
  } catch (e) { console.error(e); }
  await hlWaitTo(t0 + HL_IN_MS); if (!on()) return;   // 彩帶甩滿了才畫：甩進來時不搶力氣，縫裡也不會先露出新畫面
  T.cover = false; await hlFrame(); await hlFrame(); if (!on()) return;   // 在底下先畫兩張（第一張最重），再休息到要掀開
  T.cover = true; await hlWaitTo(t0 + HL_IN_MS + HL_HOLD_MS); if (!on()) return;
  T.cover = false; await hlFrame(); if (!on()) return;
  T.go = true; await Promise.race([T.X.out(), new Promise((r) => setTimeout(r, 1200))]);
}
