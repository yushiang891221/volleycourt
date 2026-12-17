// ---------------------------------------------------------------- 第一人稱看到自己真正的身體（12-17）
// 使用者 12-17「第一人稱的手現在感覺不是自己真正的手」「能把它變成每個玩家自己的手」：
//   以前第一人稱是另外一雙照姿勢表擺的手臂（06-interact.js hands、js/fp-arms.js），長度、粗細、動作都跟第三人稱的自己不一樣
//   → 第一人稱也畫自己的角色（TP.av，跟第三人稱、別人看到的同一個人、同一套動作），頭藏起來，整個人挪到「眼睛剛好在鏡頭上」
//   只改畫面：鏡頭、判定、連線都照舊。測試站左邊按鈕「手 新／舊」切換（存在這台裝置，網址 ?fpb=0／1 也可以）；正式站先維持舊的
var FPB_FOV = 0;   // 新的手：第一人稱視角加寬幾度（09-replay.js walkFov；用 var，別的檔一開始就讀也不會出錯）
const FPBODY = { lv: 0, act: false, fresh: true, o: new THREE.Vector3(), r: new THREE.Vector3(), e: new THREE.Vector3(), up: new THREE.Vector3(), c: new THREE.Vector3(), app: new THREE.Vector3(), h: new THREE.Vector3(), h2: new THREE.Vector3(), tilt: 0, t: 0, el: null };
(function fpbInit() {
  let test = false, v = null;
  try {
    test = /^(private-test\.|[0-9a-f]{8}\.)volleycourt-static\.pages\.dev$|^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    const u = new URLSearchParams(location.search).get('fpb') ?? localStorage.getItem('vbFpBody'); if (/^[01]$/.test(u || '')) v = +u;
  } catch (e) { /* 沒有 localStorage 就用預設 */ }
  if (!test) return; FPBODY.lv = v ?? 1; FPB_FOV = FPBODY.lv ? 5 : 0; if (/[?&]debug\b/.test(location.search)) window.__fpb = FPBODY;
  if (typeof document === 'undefined' || /[?&]lobby=1/.test(location.search)) return;
  const make = () => {
    const el = document.createElement('button'); el.type = 'button'; FPBODY.el = el;
    el.style.cssText = 'position:fixed;left:max(8px,calc(env(safe-area-inset-left,0px) + 8px));top:calc(42% + 76px);z-index:60;padding:5px 9px;border-radius:8px;border:1px solid #ffffff55;background:#1B2638cc;color:#F2B705;font:700 13px system-ui,sans-serif;cursor:pointer';
    const show = () => { el.textContent = '手 ' + ['舊', '新'][FPBODY.lv]; };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); FPBODY.lv = 1 - FPBODY.lv; FPB_FOV = FPBODY.lv ? 5 : 0; try { localStorage.setItem('vbFpBody', String(FPBODY.lv)); } catch (er) { /* ignore */ } show(); });
    el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
    show(); document.body.appendChild(el);
  };
  if (document.body) make(); else addEventListener('DOMContentLoaded', make);
})();
// 這一格第一人稱要不要畫自己的身體（tpBegin 呼叫）
function fpbWant() {
  return FPBODY.lv === 1 && REAL_ON && walk.on && !RP.on && !walk.sit && !(typeof LOBBY_MODE !== 'undefined' && LOBBY_MODE) && !(typeof okCam === 'function' && okCam());
}
function fpbBefore(av) { const B = av.real && av.real.B, nk = B && (B.neck_01 || B.head); if (nk && nk.scale.x !== 1) nk.scale.setScalar(1); }
// 自己的人擺好動作之後（07-net.js realSync，driveReal 之後、畫之前）：藏頭、這一格畫面的鏡頭放到自己眼睛的位置
//   人不挪：人照第三人稱、別人看到的位置畫，接球、扣球時手去找球的計算才對得上（挪人會讓手碰不到球）
//   鏡頭跟著頭：接球蹲低前傾時頭會往前、往下 30～60 cm，鏡頭跟著過去才看得到自己的前臂；跟接球前傾 walk.blApp 一樣只畫這一格、畫完移回來，判定、瞄準照原本的鏡頭
function fpbAfter(av) {
  const B = av.real && av.real.B; if (!B || !B.head) return;
  const now = performance.now(), dt = Math.min(0.1, Math.max(0.001, (now - (FPBODY.t || now)) / 1000)); FPBODY.t = now;
  if (!FPBODY.act) { FPBODY.o.set(0, 0, 0); FPBODY.tilt = 0; FPBODY.fresh = true; return; }
  // 眼睛：頭的關節（脖子上端）往頭頂方向 7.5 cm、往臉的方向 8.5 cm
  const E = FPBODY.e, cam0 = FPBODY.c.copy(camera.position);
  if (walk.blApp) cam0.sub(walk.blApp);   // 接球、舉球前傾那一下：新的手改由身體自己前傾，不另外移鏡頭
  E.setFromMatrixPosition(B.head.matrixWorld);   // 頭的骨頭：+Y 往頭頂、+Z 往臉的方向（抬頭、低頭時眼睛跟著轉）
  E.addScaledVector(FPBODY.up.setFromMatrixColumn(B.head.matrixWorld, 1).normalize(), 0.075).addScaledVector(FPBODY.r.setFromMatrixColumn(B.head.matrixWorld, 2).normalize(), 0.085);
  const tgt = FPBODY.r.copy(E).sub(cam0); tgt.y = clamp(tgt.y, -1.3, 0.3);
  // 前後左右只在手比眼睛低的時候跟（接球、撲救：頭往前探才看得到前臂）；手舉到頭上（舉球、扣球、攔網）時頭在球的正下方，跟過去球就跑到頭頂看不到 → 鏡頭留在原本的位置
  const hy = B.hand_l && B.hand_r ? (FPBODY.h.setFromMatrixPosition(B.hand_l.matrixWorld).y + FPBODY.h2.setFromMatrixPosition(B.hand_r.matrixWorld).y) / 2 : 0;
  const fol = walk.dive ? 1 : clamp((E.y - hy - 0.25) / 0.35, 0, 1);   // 撲救：原本的鏡頭會往前栽、跑到身體前面，一定跟頭 tgt.x *= fol; tgt.z *= fol;
  const hz = Math.hypot(tgt.x, tgt.z); if (hz > 0.7) { tgt.x *= 0.7 / hz; tgt.z *= 0.7 / hz; }
  if (FPBODY.fresh) { FPBODY.o.copy(tgt); FPBODY.fresh = false; } else FPBODY.o.lerp(tgt, 1 - Math.exp(-dt * 14));   // 平滑一點：跑步時頭的小起伏不會讓畫面抖
  if (av.real.handDetail === undefined) { const t0 = performance.now(); try { addHandDetail(av.real); } catch (e) { av.real.handDetail = null; console.warn('[第一人稱的手]', e); } FPBODY.detailMs = performance.now() - t0; }   // 指甲、指節（js/fp-arms.js）
  const nk = B.neck_01 || B.head; nk.scale.setScalar(0.001);   // 脖子連頭（臉、頭髮、帽子、耳機都掛在頭上）縮到看不見：只縮頭的話，鏡頭在眼睛時往下看得到脖子
  av.g.updateMatrixWorld(true);
  const app = FPBODY.app.copy(FPBODY.o);
  camera.position.copy(cam0).add(app); walk.blApp = app;   // 畫完那一格 02-render-setup.js 會減回去
  // 接、舉、扣、攔、撲、發球時，自己的兩隻手一定要在畫面裡：手跑出畫面上下緣就把這一格的畫面往那邊轉一點（只畫面；每格 05-walk.js 會照視線重設鏡頭方向）
  let want = 0;
  if ((walk.recv || walk.setQ || walk.ohQ || skill.mode || walk.swing || walk.dive || (walk.air && walk.air.block) || walk.jserve) && B.hand_l && B.hand_r) {
    const H = FPBODY.h.setFromMatrixPosition(B.hand_l.matrixWorld).add(FPBODY.h2.setFromMatrixPosition(B.hand_r.matrixWorld)).multiplyScalar(0.5);
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), fwd = (H.x - camera.position.x) * fx + (H.z - camera.position.z) * fz;   // 手在鏡頭後面（fwd < 0）時 elev 會超過 90 度 → 轉到上限
    const elev = Math.atan2(H.y - camera.position.y, fwd), p = camera.rotation.x, half = (camera.fov * Math.PI) / 360;
    if (fwd < 0.1) want = 0;   // 手在鏡頭旁邊或後面：轉畫面也看不到
    else if (elev < p - half * 0.72) want = elev + half * 0.72 - p; else if (elev > p + half * 0.8) want = elev - half * 0.8 - p;
    want = clamp(want, -0.55, 0.4);
  }
  FPBODY.tilt += (want - FPBODY.tilt) * (1 - Math.exp(-dt * 10));
  if (Math.abs(FPBODY.tilt) > 0.001) camera.rotation.x += FPBODY.tilt;
  camera.updateMatrixWorld(true);
}
