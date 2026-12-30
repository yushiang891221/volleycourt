// ---------------------------------------------------------------- 第一人稱自己的身體：畫法先在背景準備好
// 12-29 使用者「先做樣板一球」的「開場停一下」：打到一半第一次從第三人稱換成第一人稱，看自己身體的那套畫法（11-z-fp-body.js fpcMat，10 種）才臨時準備 →
//   正式站的紀錄都是「正好新增 10 種、停 0.3～2.9 秒」（常常在第一次發球前後），本機重現停 1.6 秒。以前開局的預先準備（vbWarmFx、vbWarmPeople）沒有這一套。
//   自己的人做好（多半載入畫面還蓋著）就一種一種準備，一種好了才做下一種，不會卡住畫面；人身上的材質馬上換回去，看起來完全沒變。
//   只編譯還不夠：顯示卡第一次真的畫才會備妥（量到還是停 0.5 秒）→ 再用同一個模型做分身，放在地板下 50 公尺各畫一格就拿掉
const FPWARM = { on: false };
function fpWarmTick() {
  if (FPWARM.on || FPBODY.lv !== 1) return;
  const av = !VM.on && WARM.me ? WARM.me.av : TP.av, R = av && av.real; if (!R || R.fpWarm || !R.root || !R.ready) return;
  R.fpWarm = 1; if (R.fpcOn) return;   // 已經在用第一人稱：不用準備
  FPWARM.on = true; fpWarm(av, R).catch((e) => console.warn('[預先準備] 第一人稱身體', e)).finally(() => { FPWARM.on = false; });
}
async function fpWarm(av, R) {
  await R.ready; if (R.dead || R.fpcOn || av.real !== R) return;
  if (!VM.on) { try { addHandDetail(R); } catch (e) { /* 第一次進第一人稱再做 */ } }   // 指甲、指節：第一次要算一下，開打後就不搶
  fpcSwap(av, true); const L = [], seen = new Set();
  R.root.parent.traverse((o) => { if (!o.isMesh) return; const lid = o.userData.fpcLidOf, m = lid ? o.material : R.fpcOn && o.userData.fpcM; if (m && o.material === m) L.push([o, m]); });
  fpcSwap(av, false);
  for (const [o, m] of L) {
    if (seen.has(m)) continue; seen.add(m);
    await realBreath(true); if (R.dead || av.real !== R || R.fpcOn || renderer.getContext().isContextLost()) return;   // 人換掉了、已經切過去了：不用再準備
    const jt = performance.now(), was = o.material, rt = renderer.getRenderTarget(); let p = null; o.material = m; renderer.setRenderTarget(vbWarmRT());
    try { p = renderer.compileAsync(o, camera, scene); } finally { renderer.setRenderTarget(rt); o.material = was; }
    globalThis.vbPerfJob?.('第一人稱先備', performance.now() - jt); await p; if (R.dead || av.real !== R || R.fpcOn) return;
    const g = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m);
    if (o.isSkinnedMesh) { g.bindMode = 'detached'; g.bind(o.skeleton, o.bindMatrix); }   // 共用同一副骨架，但是跟著分身自己的位置（才會在地板下面）
    g.position.set(0, -50, 0); g.scale.setScalar(0.001); g.frustumCulled = false; g.receiveShadow = o.receiveShadow; g.renderOrder = o.renderOrder; g.raycast = () => {}; scene.add(g);
    try { await vbWarmShown(VM.on ? 200 : 20); } finally { scene.remove(g); }   // 開打後就隔開一點，不要擠在一起
  }
}
