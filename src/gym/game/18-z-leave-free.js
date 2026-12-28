// ---------------------------------------------------------------- 手機：離開球館時把記憶體還掉（12-28）
// 使用者「點按鍵當掉」。iPhone 真的閃退 615 次（12-25～12-28）裡 246 次在球館載入中，其中 160 次還停在 0%；
//   第 2～3 頁只有 10 次，第 4～5 頁突然 88 次＝第二次進球館（大廳 → 球館 → 大廳 → 球館）。
//   以前球館離開時什麼都沒還：iPhone 會把上一頁整頁留著，好讓「上一頁」馬上回來，貼圖約 95 MB、畫布約 70 MB 都還佔著，再進一次球館就爆掉。
//   離開時全部還掉；之後按「上一頁」回來就重新載入（房間網址還在）。電腦記憶體夠，不做
const leaveFree = () => {
  if (window.__pageFreed) return; window.__pageFreed = true;
  const no = () => 0, quiet = (f) => { try { f(); } catch (e) { /* 頁面都要關了，還得掉多少算多少 */ } };
  quiet(() => { window.requestAnimationFrame = no; renderer.setAnimationLoop(null); renderer.render = no; composer.render = no; });
  const seen = new Set(), tex = (t) => {
    if (!t?.isTexture || seen.has(t)) return; seen.add(t); t.dispose();
    for (const i of [].concat(t.image || [])) { if (i instanceof HTMLCanvasElement) i.width = i.height = 0; else i?.close?.(); }   // 2D 畫布也算 iPhone 的畫布記憶體
    if (t.mipmaps?.length) t.mipmaps = [];
  };
  const NONE = new Float32Array(0);
  quiet(() => scene.traverse((o) => quiet(() => {
    const g = o.geometry; if (g && !seen.has(g)) { seen.add(g); g.dispose(); for (const a of [...Object.values(g.attributes), g.index]) if (a?.array) a.array = NONE; }
    tex(o.skeleton?.boneTexture); if (o.isInstancedMesh) o.dispose(); o.shadow?.dispose?.();
    for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); for (const k in m) tex(m[k]); for (const k in m.uniforms || {}) tex(m.uniforms[k]?.value); m.dispose(); }
  })));
  quiet(() => { tex(scene.environment); tex(scene.background); tex(MAPX.env); tex(MAPX.sky); });
  quiet(() => { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); });
  quiet(() => { renderer.domElement.addEventListener('webglcontextlost', (e) => e.stopImmediatePropagation(), true); renderer.dispose(); renderer.forceContextLoss(); });   // 自己還的，不算「被收回」
  quiet(() => { for (const c of document.querySelectorAll('canvas')) if (c !== renderer.domElement) c.width = c.height = 0; });
  quiet(() => SFX.ctx?.close());
};
if (matchMedia('(pointer: coarse)').matches) {
  addEventListener('pagehide', leaveFree);   // 這個檔排在最後：斷線、存檔、送紀錄都先做完
  // 還完又回到這一頁（按上一頁；或有的手機切走再回來也送「離開」，回來卻沒說一聲）→ 一律重新載入，不能留一片黑。記一筆，看得出有沒有誤觸發：how＝back 是按上一頁（正常），其他的要查
  //   12-28 量過：按上一頁回來，瀏覽器先送「看得到了」、後送 pageshow → 等 0.15 秒看有沒有 pageshow 再記，不然正常的上一頁會被當成誤觸發。left＝是不是遊戲自己帶他離開的
  let again = false, shown = false, left = 0;
  const back = (how) => {
    if (!window.__pageFreed || again || document.hidden) return; again = true;
    const sec = Math.round((performance.now() - freedAt) / 1000);
    setTimeout(() => {
      window.errReport?.note('game', '還完記憶體又回到球館，重新載入', { how: shown ? 'back' : how, left, sec, ph: VM.on ? VM.phase : '' });
      window.__leavingOk = true; location.reload();   // 不要跳「確定離開？」
    }, 150);
  };
  let freedAt = 0; addEventListener('pagehide', () => { freedAt = performance.now(); left = window.__leavingOk ? 1 : 0; setTimeout(back, 1500, 'timer'); });   // 真的離開的頁面，計時器不會再跑
  addEventListener('pageshow', (e) => { shown ||= e.persisted; back('show'); });
  document.addEventListener('visibilitychange', () => back('visible')); addEventListener('focus', () => back('focus'));
}
