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

// 要用顯示卡準備、讀圖的一個一個來（12-29 商店左邊的人和右邊的小圖同時準備，互相等，一次停 1 秒）
let line = Promise.resolve();
export const lane = (fn) => { const p = line.then(fn); line = p.catch(() => {}); return p; };
/* 12-28 比賽中補拍隊友頭像（小地圖、Tab 看板）會停一下：新開的畫面第一次畫要編譯著色程式、送貼圖，直接畫的話整個遊戲停著等（慢 4 倍模擬停 1.1 秒）
   → 先交給顯示卡在背景編譯，貼圖一張一張送，都好了才畫。最多等 4 秒（畫面被收回時永遠不會好），等不到就照以前直接畫。
   每張會晚約 1 秒才好，所以比賽中（opt.soft）、商店和造型間的小圖這樣做；排行榜照舊 */
// root＝還沒放進 scene 的人物，先準備好再放進去
export async function warmDraw(r, scene, camera, root = scene) {
  const t0 = performance.now(), rest = () => new Promise((ok) => setTimeout(ok, 16)), tex = new Set();
  try {
    r.extensions?.has('EXT_texture_filter_anisotropic'); r.capabilities?.getMaxAnisotropy();   // three 第一次送貼圖會問顯示卡這兩件：正在編譯時問會停著等 0.4～0.8 秒，所以先問好（問過會記住）
    const L = []; root.traverseVisible((o) => { if (o.material) L.push(o); });   // 只準備看得到的
    for (const o of L) { const t = performance.now(); r.compile({ traverse: (f) => f(o), traverseVisible() {} }, camera, scene); if (performance.now() - t > 3) await rest(); }   // 一件一件交出去，中間讓遊戲先畫
    L.forEach((o) => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture && m[k].image) tex.add(m[k]); });
    for (const x of tex) { await rest(); r.initTexture(x); }
    while (performance.now() - t0 < 4000 && !r.info.programs.every((p) => p.isReady())) await rest();
    for (const p of r.info.programs) { if (!p.isReady()) break; const t = performance.now(); p.getUniforms(); p.getAttributes(); if (performance.now() - t > 4) await rest(); }
  } catch (e) { /* 照以前直接畫 */ }
}
// 畫完馬上取圖，程式會停著等顯示卡畫好（上面那種模擬 0.2 秒）→ 先等顯示卡說好了再取；最多等 1 秒
export async function drawn(r) {
  try {
    const gl = r.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    for (const t = performance.now(); performance.now() - t < 1000 && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED;) await new Promise((ok) => setTimeout(ok, 16));
    gl.deleteSync(s);
  } catch (e) { /* 照以前直接取 */ }
}
