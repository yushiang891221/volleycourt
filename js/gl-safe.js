// 12-11 錯誤紀錄（iPad「undefined is not an object (evaluating 'info.autoReset')」，跟「WebGL 被收回（顯示記憶體不足）」同一秒）：
//   顯示記憶體不夠時 new THREE.WebGLRenderer() 建不起來，但 three.js 已經在畫布上掛了「畫面還回來」的監聽 →
//   之後還回來，那個沒建好的 renderer 讀不到 info 就丟錯。
// safeRenderer：自己開一張畫布、比 three.js 先掛監聽；沒建成功就把「還回來」擋掉（只擋這張畫布，主畫面不受影響）。
export function safeRenderer(THREE, opts = {}) {
  const canvas = document.createElement('canvas');
  let ok = false;
  canvas.addEventListener('webglcontextrestored', (e) => { if (!ok) e.stopImmediatePropagation(); }, true);
  const r = new THREE.WebGLRenderer({ ...opts, canvas });
  ok = true;
  return r;
}

// 只拿來畫小圖（頭像、置物櫃縮圖）的 renderer：以前畫完一直留著，整場比賽多佔一份角色模型、貼圖的顯示記憶體（iPad 最吃緊）。
// idleRenderer(make)：use(fn) 時才建、fn 跑完閒置 8 秒就整個釋放；正在畫（還在等模型載入）時不會被釋放。
export function idleRenderer(make, idleMs = 8000) {
  let r = null, busy = 0, timer = 0;
  const free = () => { timer = 0; if (busy || !r) return; const old = r; r = null; try { old.dispose(); old.forceContextLoss(); } catch (e) { /* 已經被收回 */ } };
  return {
    async use(fn) {
      busy++; clearTimeout(timer);
      try { return await fn(() => (r ||= make())); }
      finally { busy--; if (!busy) timer = setTimeout(free, idleMs); }
    },
  };
}
