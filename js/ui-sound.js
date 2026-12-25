'use strict';
// 大廳和它開出來的面板、選單、分頁：按了就有短短的按鍵聲（使用者 12-25「我覺得按大廳介面的每個按鈕都可以有聲音」）
//   整頁只在這裡聽一次點擊，新加的按鈕不用另外接。聲音當場算出來，不下載檔案。
//   三種：tap 一般、go 開打／確認（重一點）、back 關閉／返回（輕一點）。要指定就在按鈕加 data-snd="tap|go|back|off"
//   音量＝主音量 × 擊球等音效，靜音不出聲。聽 click：手機滑動捲畫面不會響，按不下去的按鈕不會響
(() => {
  const PRESS = 'button, a[href], summary, select, label, input:not([type="range"]), [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="radio"]';
  const TYPING = 'textarea, [contenteditable="true"], input:not([type]), input:is([type="text"], [type="search"], [type="email"], [type="password"], [type="number"], [type="tel"], [type="url"], [type="date"], [type="time"], [type="datetime-local"])';
  const GO = '#start, #start-match, .orange, .go, .main, .primary, .l2-card, .hud-card, [class$="-go"], [class*="-go "], [type="submit"]:not(#chat *)';
  const BACK = /^(✕|×|關閉|關掉|返回|取消|離開|回大廳|上一步|上一頁|close|back|cancel|leave|閉じる|戻る|キャンセル|退出)|[·・]\s*(取消|cancel|キャンセル)$/i;
  // 已經有自己聲音的，不要響兩次：大廳留言送出去，留言出現時會叮一聲（隊伍、球隊的留言不會叮，照樣有按鍵聲）
  const own = (el) => el.matches('#chat [type="submit"], #chat button.orange') && !/^(party|team)$/.test(document.querySelector('.l2-chat')?.dataset.ch || el.form?.querySelector('select')?.value || '');

  const vol = () => {
    const s = globalThis.VBSettings?.values || {}, p = (v) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 100)) / 100;
    return s.mute ? 0 : p(s.volume) * p(s.sfx);
  };
  const isBack = (el) => {
    const t = (el.getAttribute?.('aria-label') || el.textContent || '').trim();
    return (t.length <= 24 && BACK.test(t)) || /(^|[\s-])(x|close|back)($|\s)/.test(el.getAttribute?.('class') || '');
  };
  // 按到什麼：回傳 tap／go／back；不該出聲就 null
  function kind(e) {
    const at = e.composedPath?.()[0] || e.target; if (!(at instanceof Element)) return null;
    if (at.closest(TYPING)) return null;
    let el = at.closest(PRESS);
    if (el?.matches('label') && !(el.control && !el.control.matches(TYPING))) el = null;
    if (!el) { if (getComputedStyle(at).cursor !== 'pointer') return null; el = at; }   // 不是按鈕標籤、但做成可以按的卡片
    if (el.closest(':disabled, [aria-disabled="true"]') || el.control?.disabled) return null;
    const set = el.closest('[data-snd]')?.dataset.snd; if (set) return set === 'off' ? null : set;
    if (own(el)) return null;
    return isBack(el) ? 'back' : el.matches(GO) ? 'go' : 'tap';
  }

  // 像手指敲在木頭上：很短的「喀」（濾過的雜音）＋很快收掉的「嗒」
  //   click [頻率, 大小]、body [開始音高, 結束音高, 大小, 多快收掉（秒）]
  const TONE = {
    tap: { click: [2600, 0.30], body: [[820, 600, 0.13, 0.014]] },
    go: { click: [2100, 0.32], body: [[430, 300, 0.15, 0.034], [860, 640, 0.075, 0.018]] },
    back: { click: [1700, 0.14], body: [[560, 400, 0.08, 0.013]] },
  };
  const noises = new WeakMap();
  function noise(c) {
    let b = noises.get(c); if (b) return b;
    b = c.createBuffer(1, Math.round(c.sampleRate * 0.03), c.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(c, b); return b;
  }
  function play(c, name, v, t = c.currentTime + 0.002) {
    const T = TONE[name] || TONE.tap, env = (g, peak, tau) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * v, t + 0.0015); g.gain.setTargetAtTime(0, t + 0.0015, tau); };
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise(c); f.type = 'bandpass'; f.frequency.value = T.click[0]; f.Q.value = 0.9; env(g, T.click[1], 0.0035); s.connect(f).connect(g).connect(c.destination); s.start(t);
    for (const [a, b, peak, tau] of T.body) { const o = c.createOscillator(), h = c.createGain(); o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + tau * 2); env(h, peak, tau); o.connect(h).connect(c.destination); o.start(t); o.stop(t + tau * 8); }
  }

  let last = -1e9, spare = null; const count = { tap: 0, go: 0, back: 0 };
  const ctx = () => { if (globalThis.VBVol?.ctx) return globalThis.VBVol.ctx(); const C = window.AudioContext || window.webkitAudioContext; spare ||= C ? new C() : null; if (spare && spare.state !== 'running') spare.resume().catch(() => {}); return spare; };
  function hit(name) {
    const v = vol(), now = performance.now(); if (!v || now - last < 40) return; last = now;   // 40 毫秒內只響一次：點標籤會連帶點到裡面的勾選框
    try {
      const c = ctx(); if (!c) return; count[name] = (count[name] || 0) + 1;
      if (c.state === 'running') { play(c, name, v); return; }
      const wake = () => { if (c.state !== 'running') return; c.removeEventListener('statechange', wake); if (performance.now() - now < 400) play(c, name, v); };   // 第一下：等聲音開關醒來再響，太晚就算了
      c.addEventListener('statechange', wake); setTimeout(() => c.removeEventListener('statechange', wake), 500);
    } catch { /* 不支援就安靜 */ }
  }
  // isTrusted：程式自己代按的（新大廳很多按鈕會去按舊按鈕）不算，不然一下響兩次
  addEventListener('click', (e) => { if (!e.isTrusted) return; const k = kind(e); if (k) hit(k); }, { capture: true, passive: true });
  globalThis.VBUiSound = { count, kind, play };   // 檢查用
})();
