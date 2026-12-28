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
  const free = () => { timer = 0; if (busy || !r) return; const old = r; r = null; try { old._forget?.(); old.dispose(); old.forceContextLoss(); } catch (e) { /* 已經被收回 */ } };
  // 12-28 手機換頁：不等 8 秒，離開時馬上還（iPhone 會把上一頁留著，下一頁就不夠用）
  globalThis.addEventListener?.('pagehide', () => { if (matchMedia('(pointer: coarse)').matches) { clearTimeout(timer); busy = 0; free(); } });
  return {
    async use(fn) {
      busy++; clearTimeout(timer);
      try { return await fn(() => (r ||= make())); }
      finally { busy--; if (!busy) timer = setTimeout(free, idleMs); }
    },
  };
}

// 12-24 造型間「連開 10 次記憶體不能一直變多」：人物的模型、貼圖是大家共用的，每個 renderer 畫過就在上面掛一個「被丟掉時通知我」→
//   renderer 收掉以後那個通知還掛著，整個 renderer 就一直清不掉。收掉之前把它掛的通知拿下來。
// note(root)＝這個 renderer 畫過 root 裡的東西；r._forget()＝拿掉通知（idleRenderer 釋放時會自動叫，自己開的 renderer 在 dispose 前叫）
export function trackUses(THREE, r) {
  const used = new Set();
  r._forget = () => {
    if (!used.size) return;
    const geo = new THREE.BufferGeometry(), map = new THREE.DataTexture(new Uint8Array(4), 1, 1), mat = new THREE.MeshBasicMaterial({ map }), sc = new THREE.Scene(), m = new THREE.Mesh(geo, mat);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2)); map.needsUpdate = true; m.frustumCulled = false; sc.add(m);
    try { r.render(sc, new THREE.Camera()); } catch (e) { used.clear(); return; }   // 自己畫一個小東西，看這個 renderer 掛的是哪幾個通知
    const mine = [geo, map, mat].flatMap((x) => (x._listeners?.dispose || []).slice());
    for (const x of used) for (const f of mine) x.removeEventListener('dispose', f);
    geo.dispose(); map.dispose(); mat.dispose(); used.clear();
  };
  return (root) => root.traverse((o) => {
    if (o.geometry) used.add(o.geometry);
    for (const m of [].concat(o.material || [])) { used.add(m); for (const k in m) if (m[k]?.isTexture) used.add(m[k]); }
  });
}
