import * as THREE from 'three';
import { makeToyAvatar, decodeLook, preloadAvatars, EQUIP, OPTIONS } from './avatar-toy.js';
import { openCreator } from './creator.js';
import { makePlayer, syncReal, realReadyOf, realFontsOf, preloadReal } from './avatar-real.js';   // 2026-11-24 起畫面上都是新角色（看不見的公仔骨架＋新角色跟著它）
import { HEAD_ONE, LONG_ARM_OFF, wearEquip, fitEquip } from './appearance.js';
import { readLook, saveLook, readSexLooks, keepSexLook, myLookCode, readEquip, saveEquip, readTeamJersey, saveTeamJersey, readWornJersey, BASIC_JERSEYS, wearBasicJersey, readTeamWear, wearTeamJersey, readTee, wearTee, readOwnTee } from './appearance.js';
import { decodeJersey, PALETTE, CUTS } from './jersey.js';
import { BALLS, TEST_SITE, WEEK_ON, myBall, setMyBall, weekGot } from './ball-look.js';
import { LIMITED_TEES } from './jersey-limited.js';
import { SPRAYS, drawSpray, mySpray, setMySpray, ownedSprays } from './spray.js';
import { safeRenderer, idleRenderer } from './gl-safe.js';

let editing = false;
export function editAppearance(mode = 'edit') {
  if (editing || !document.getElementById('lobby-shell')) return Promise.resolve(false);
  editing = true;
  return new Promise((resolve, reject) => {
    const shell = document.getElementById('lobby-shell'), wasInert = shell.inert;
    let close;
    shell.inert = true;
    const cleanup = () => { removeEventListener('pagehide', close); editing = false; shell.inert = wasInert; };
    const finish = result => { cleanup(); resolve(result); };
    try {
      close = openCreator({ mode, look: decodeLook(readLook()), looks: readSexLooks(),
        async onDone(look, other) {
          try {
            if (other) keepSexLook(other);   // 另一個性別的樣子也留著
            saveLook(look);
            const { syncAppearance } = await import('./account-flow.js'); await syncAppearance();   // 登入模式：存進帳號
            finish(true);
          } catch (error) { cleanup(); reject(error); }
        },
        onCancel() { finish(false); }
      });
      addEventListener('pagehide', close, { once: true });
    } catch (error) { cleanup(); reject(error); }
  });
}

let previewQ = Promise.resolve();
export function preview(img, code = myLookCode(), opt = {}) {   // opt：ang＝轉幾度（弧度）、w／h＝圖片大小
  previewQ = previewQ.then(() => previewNow(img, code, opt)).catch((e) => console.warn('[角色預覽]', e));
  return previewQ;
}
// 預覽畫面的燈：跟建角色畫面一樣（AgX＋柔和燈）。新角色材質本身有補亮（REAL_LIGHT，給較暗的球館用），用原本的強燈會過曝成一片白
const toneOf = (r) => { r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; };
// 12-11 iPad 顯示記憶體：畫小圖的 renderer 用到才建、閒置 8 秒釋放；建失敗不會在畫面還回來時丟錯（js/gl-safe.js）
const smallR = (size, alpha = false) => idleRenderer(() => { const r = safeRenderer(THREE, { antialias: true, preserveDrawingBuffer: true, alpha }); if (size) r.setSize(size, size); r.outputColorSpace = THREE.SRGBColorSpace; toneOf(r); return r; });
const PREVIEW_R = smallR(0, true), SHOT_R = smallR(200);   // 12-19 預覽可以透明底（opt.bg='clear'，個人檔案站在色帶上）
function previewLights(scene) {
  scene.add(new THREE.HemisphereLight('#FFF6EA', '#A98458', 1.5));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.3); sun.position.set(2.5, 6, 4); scene.add(sun);
  const fill = new THREE.DirectionalLight('#FFE6CC', 0.8); fill.position.set(-3, 2, 3); scene.add(fill);
}
const previewNow = (img, code, opt) => PREVIEW_R.use((getR) => previewDraw(img, code, opt, getR));
async function previewDraw(img, code, opt, getR) {
  if (!img.isConnected && !opt.offscreen) return;
  await Promise.all([preloadAvatars(), preloadReal()]).catch(() => {});
  const W = opt.w || 240, H = opt.h || 300;
  const previewR = getR();
  previewR.setSize(W, H);
  const scene = new THREE.Scene(); if (opt.bg === 'clear') previewR.setClearColor(0x000000, 0); else scene.background = new THREE.Color(opt.bg || '#0B362B');   /* Play One 風格：深綠底；clear＝透明 */
  previewLights(scene);
  const av = makePlayer(decodeLook(code), opt.jersey === undefined ? readWornJersey() || 'orange' : opt.jersey || 'orange'); av.g.rotation.y = opt.ang || 0; scene.add(av.g);   // 含裝備、穿著的球隊球衣
  syncReal(av); await realReadyOf(av); await realFontsOf(av); syncReal(av);
  const camera = new THREE.PerspectiveCamera(32, W / H, .05, 20);
  if (opt.head) {
    const target = av.real?.B?.head?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(0, 1.3, 0);
    target.y += 0.015;
    camera.position.set(target.x, target.y + 0.02, target.z + 0.52);
    camera.lookAt(target);
  }
  else if (opt.bust) {   // 12-24 新大廳隊伍畫面：腰以上，跟著頭的高度（高矮不同都在同一個位置）
    const y = (av.real?.B?.head?.getWorldPosition(new THREE.Vector3()).y || 1.3) - .2; camera.position.set(.3, y + .03, 1.5); camera.lookAt(0, y, 0);
  }
  else if (opt.tight) { camera.position.set(.25, 1.0, 2.65); camera.lookAt(0, .8, 0); } else { camera.position.set(.35, 1.0, 2.95); camera.lookAt(0, .78, 0); }   // tight＝裝備面板的大預覽；head＝天梯用大頭照
  previewR.render(scene, camera); img.src = previewR.domElement.toDataURL();
}

// 置物櫃格子的縮圖：用自己的角色實際穿戴那件東西拍一張（不是圖示）。共用一個畫布，一張一張畫，畫過的記起來。
// shot：{ at: 'torso'|'hat'|'glasses'|'neck'|'wrist'|'knee', top?, design?, item?, value? }
const SHOT_CAM = {   // [相機位置, 看的點]（角色站在原點、面向 +z）
  torso: [[0.25, 1.05, 1.7], [0, 0.98, 0]], torsoBack: [[-0.25, 1.05, -1.7], [0, 0.98, 0]], hat: [[0.3, 1.62, 1.15], [0, 1.5, 0]], phones: [[0.55, 1.56, 0.85], [0, 1.5, 0]], glasses: [[0.15, 1.46, 0.75], [0, 1.44, 0]],
  neck: [[0.2, 1.35, 0.9], [0, 1.27, 0]], wrist: [[0.85, 0.72, 0.95], [0.3, 0.6, 0]], knee: [[0.3, 0.45, 1.2], [0, 0.38, 0]],
  band: [[0.35, 1.6, 0.95], [0, 1.52, 0]], sleeve: [[-1.1, 1.0, 1.3], [-0.2, 0.92, 0]], tape: [[-0.5, 0.72, 0.6], [-0.22, 0.66, 0]], elbow: [[-1.0, 1.05, 1.0], [-0.22, 1.0, 0]], shoe: [[0.55, 0.3, 0.75], [0.05, 0.08, 0.05]], ankle: [[0.35, 0.22, 0.95], [0, 0.12, 0]],   // 12-15 新配件
};
const SHOT_CACHE = new Map();
// 12-22 使用者「改善每次載入都會延遲顯示的問題」：
//   ① 以前縮圖照「身上正穿著的全部東西」拍，換任何一樣，全部格子的鑰匙都變 → 每點一下整頁重拍、格子先空再一張張冒出來；
//      改成縮圖只穿要看的那一樣（其他配件拿掉、非球衣的格子一律穿橘色），換裝不會讓其他格子重拍
//   ② 拍好的存在這台裝置（IndexedDB，14 天），下次開面板直接拿；③ 有快取的格子畫面一出來就有圖（不先藏起來再補）
const SHOT_VER = 'v1|' + (window.PLAYONE_VER || '');   // 上新版就重拍（人物模型可能改了）
function shotSpec(shot) {
  const look = decodeLook(myLookCode()); let kit = 'orange';
  look.eq = {}; if (shot.item !== 'knee') look.knee = 2;   // 2＝不穿護膝（OPTIONS.knee）
  if (shot.at === 'torso' || shot.at === 'torsoBack') { if (shot.tee != null) kit = { tee: shot.tee }; else if (shot.design) kit = { design: shot.design }; else look.top = shot.top; }
  else if (shot.item === 'knee') look.knee = shot.value;
  else look.eq = wearEquip({}, shot.item, shot.value);
  return { look, kit, key: SHOT_VER + JSON.stringify([shot, look, kit]) };
}
const shotCached = (shot) => { try { return (shot && SHOT_CACHE.get(shotSpec(shot).key)) || ''; } catch { return ''; } };
let shotDb = null;
const SHOT_DB = () => shotDb ||= new Promise((res) => { try { const r = indexedDB.open('po-shots', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch { res(null); } });
let shotDiskP = null;
const shotDiskLoad = () => shotDiskP ||= SHOT_DB().then((db) => db && new Promise((res) => {
  try {
    const tx = db.transaction('s', 'readwrite'), rq = tx.objectStore('s').openCursor(), now = Date.now();
    rq.onsuccess = () => { const c = rq.result; if (!c) return; const v = c.value; if (!v || now - v.t > 14 * 864e5 || !String(c.key).startsWith(SHOT_VER)) c.delete(); else if (!SHOT_CACHE.has(c.key)) SHOT_CACHE.set(c.key, v.u); c.continue(); };
    tx.oncomplete = tx.onerror = tx.onabort = () => res();
  } catch { res(); }
})).catch(() => {});
const shotDiskSave = (key, u) => SHOT_DB().then((db) => { try { db?.transaction('s', 'readwrite').objectStore('s').put({ u, t: Date.now() }, key); } catch { /* 存不下就下次再拍 */ } });
const renderShot = (shot) => { const u = shotCached(shot); return u ? Promise.resolve(u) : SHOT_R.use((getR) => shotDraw(shot, getR)); };
async function shotDraw(shot, getR) {
  const { look, kit, key } = shotSpec(shot); if (SHOT_CACHE.has(key)) return SHOT_CACHE.get(key);
  const shotR = getR();
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#0B2E25');
  previewLights(scene);
  const av = makePlayer(look, kit); scene.add(av.g); syncReal(av); await realReadyOf(av); await realFontsOf(av); syncReal(av);
  const [p, t] = SHOT_CAM[shot.at] || SHOT_CAM.torso, cam = new THREE.PerspectiveCamera(30, 1, 0.05, 20); cam.position.set(...p); cam.lookAt(...t);
  shotR.render(scene, cam); let url = shotR.domElement.toDataURL('image/webp', 0.86); if (!url.startsWith('data:image/webp')) url = shotR.domElement.toDataURL('image/jpeg', 0.88);   // webp 約 png 的六分之一
  SHOT_CACHE.set(key, url); shotDiskSave(key, url); return url;
}
// 12-07 七天任務第 7 天領完跳出的「選一款限量 T 恤」：自己的角色穿上那一款，正面、背面各拍一張
export async function teeShots(n) {
  try { await preloadAvatars(); await preloadReal(); } catch {}
  return [await renderShot({ at: 'torso', tee: n }), await renderShot({ at: 'torsoBack', tee: n })];
}
async function fillShots(d, items, done) {
  if (!items.some((it) => it.shot && !shotCached(it.shot))) return done?.();   // 全部都有快取：格子已經畫好圖了
  try { await preloadAvatars(); await preloadReal(); } catch {}
  for (const it of items) {
    if (!it.shot || !d.open) continue;
    const img = d.querySelector(`.eqx-item${it.k ? `[data-k="${it.k}"]` : ''}[data-i="${it.i}"] .eqx-shot`); if (!img || !img.hidden) continue;   // 12-16 一個分頁有好幾段（data-i 會重複），加 data-k 分；已經有圖的跳過
    try { img.src = await renderShot(it.shot); img.hidden = false; img.closest('.eqx-item').classList.add('has-shot'); } catch (e) { console.warn('[置物櫃] 縮圖畫不出來', e); }
    await new Promise((r) => setTimeout(r, 0));   // 一張一張畫，畫面不卡
  }
  done?.();
}

// 即時預覽（裝備面板）：按住拖曳轉角色、放開停住；換外觀時 rebuild()；面板關掉 dispose() 釋放 WebGL
export function livePreview(old, bg = '#0B362B') {   // bg＝null：透明底（底圖交給 CSS）
  // 每次都換一個新的畫布：關面板時釋放過的畫布不能再拿來畫（第二次打開會載入失敗）
  const canvas = document.createElement('canvas'); canvas.className = old.className; canvas.setAttribute('aria-label', old.getAttribute('aria-label') || ''); old.replaceWith(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: bg === null });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); toneOf(renderer);
  const scene = new THREE.Scene(); if (bg !== null) scene.background = new THREE.Color(bg);
  previewLights(scene);
  const camera = new THREE.PerspectiveCamera(32, 0.75, 0.05, 20); camera.position.set(0.25, 1.0, 2.65); camera.lookAt(0, 0.8, 0);
  // 鏡頭繞著角色轉：左右拖＝繞一圈、上下拖＝從上面／下面看（不會翻過頭頂）
  let lastCode = null, av = null, yaw = 0.1, pitch = 0.08, drag = null, raf = 0;
  const full = bg === null, Y0 = full ? 0.93 : 0.77, target = new THREE.Vector3(0, Y0, 0), DIST0 = full ? 3.5 : 2.8; let dist = DIST0;   /* full：手機全身照，頭腳都留空 */   /* 新角色比例比較修長（頭小）：鏡頭拉近，人在畫面裡大一點 */   // 滾輪縮放遠近（1.2～5 公尺）
  const size = () => { const w = canvas.clientWidth || 300, h = canvas.clientHeight || 400; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  let avGen = 0;
  const draw = () => { raf = 0; if (!canvas.getClientRects().length || document.hidden) return; size(); if (av) syncReal(av); target.y = Y0 + (1.22 - Y0) * Math.max(0, Math.min(1, (DIST0 - dist) / (DIST0 - 1.2))); camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist); camera.lookAt(target);
    renderer.render(scene, camera);
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
  canvas.style.cursor = 'grab'; canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', (e) => { if (!drag) return;
    yaw = drag.yaw - (e.clientX - drag.x) * 0.012; pitch = Math.max(-1.2, Math.min(1.35, drag.pitch + (e.clientY - drag.y) * 0.01)); ask(); });
  canvas.addEventListener('dblclick', () => { yaw = 0.1; pitch = 0.08; dist = DIST0; ask(); });   // 點兩下轉回正面
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(1.2, Math.min(5, dist * Math.exp(e.deltaY * 0.0012))); ask(); }, { passive: false });   // 滾輪拉近拉遠
  const up = () => { drag = null; canvas.style.cursor = 'grab'; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  return {
    redraw: ask,   // 手機分頁切回「角色」時重畫（藏起來的時候不會畫）
    rebuild(code) {   // 新角色載好才換上，不先畫公仔
      lastCode = code; const seq = ++avGen;
      preloadReal().catch(() => {}).then(() => {
        if (seq !== avGen) return;
        const next = makePlayer(decodeLook(code), readWornJersey() || 'orange');
        return realReadyOf(next).then(() => { if (seq !== avGen) return; if (av) scene.remove(av.g); av = next; scene.add(av.g); ask(); realFontsOf(next).then(ask); });
      }).catch((e) => console.warn('[角色預覽] 載入失敗', e));
    },
    redraw: ask,
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); renderer.forceContextLoss(); },
  };
}
// 球衣與裝備（三欄）：左＝角色預覽（可轉）、目前穿戴、玩家資料（可改暱稱）、調整外觀；右＝分類＋物品格；點炫技會跳出輪盤選位置
//   護膝存在外觀裡（會同步到帳號）；帽子、眼鏡、項鍊、護腕存在這台電腦；球隊球衣要加入球隊才有
const EQ_TABS = [['jersey', '球衣', '👕'], ['knee', '護膝', '🦵'], ['hat', '帽子', '🧢'], ['glasses', '眼鏡', '🕶️'], ['neck', '項鍊', '📿'], ['wrist', '護腕', '🎽'], ['band', '頭帶', '🎀'], ['sleeve', '袖套', '🦾'], ['tape', '膠帶', '🩹'], ['elbow', '護肘', '💪'], ['ankle', '護踝', '🦶'], ['shoe', '球鞋', '👟'], ['ball', '排球', '🏐'], ['spray', '炫技', '✨']].filter(([k]) => (k !== 'ball' && k !== 'spray') || WEEK_ON);   // 排球分頁跟著七天任務，正式站先不顯示
// 12-16 分頁照部位分類、圖示改線條圖（使用者：分頁「全部擠在一起」「要用 icon 但不想用 emoji」「把類別分類好」）
//   EQ_TABS／tabsNow 還是一格一格的部位（目前穿戴清單用）；上面的分頁改用 EQ_GROUPS，一個分頁裡分段列出
const SVG = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const GROUP_ICON = {
  jersey: SVG('<path d="M8 3 4 5.5 2.5 10l3 1.2V21h13v-9.8l3-1.2L20 5.5 16 3c-.6 1.6-2.1 2.6-4 2.6S8.6 4.6 8 3Z"/>'),
  head: SVG('<path d="M5 13a7 7 0 0 1 14 0"/><path d="M3 13h18"/><path d="M6.5 13v2.5a5.5 5.5 0 0 0 11 0V13"/>'),
  arm: SVG('<path d="M4 20c2-4 3.5-6 6-7.5L14 10c1.2-.8 1.6-2.4.8-3.6L13.5 4.5"/><path d="M11 6.5 13.5 4.5 16 6"/><path d="M8.6 13.4l2.6 3.2"/><path d="M12 18.5c2.5-1 5-2.5 7.5-5"/>'),
  leg: SVG('<path d="M3 17.5c0-1.2.8-2 2-2.2l4.3-.8 2.7-3.5 3 1.6c1.8 1 3.8 1.6 5.8 1.9.8.1 1.2.8 1.2 1.5v1.5H3Z"/><path d="M3 19.5h18"/><path d="M10.5 13.5l1.5 1.2M13 12.5l1.5 1.2"/>'),
  ball: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 3c-1 4 0 7.5 3 9.5"/><path d="M4.5 16.5c3.5-2.5 7-3 10.5-1.5"/><path d="M19.5 7.5c-3 .5-6 2.5-7.5 4.5"/>'),
  spray: SVG('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z"/>'),
};
// 12-22 使用者「目前穿戴清單和格子裡沒縮圖的項目還是 emoji」→ 要換：部位用分類線條圖、鎖、不戴、炫技動作都換線條圖（面板裡不再有 emoji）
const PART_GROUP = { jersey: 'jersey', hat: 'head', glasses: 'head', neck: 'head', band: 'head', phones: 'head', '@head': 'head', sleeve: 'arm', elbow: 'arm', wrist: 'arm', tape: 'arm', knee: 'leg', ankle: 'leg', shoe: 'leg', ball: 'ball', spray: 'spray' };
const partIcon = (k) => GROUP_ICON[PART_GROUP[k]] || GROUP_ICON.jersey;
const ICON_LOCK = SVG('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>');
const ICON_NONE = SVG('<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>');
const ICON_CAN = SVG('<rect x="7" y="9" width="8" height="12" rx="1.5"/><path d="M9 9V6h4v3M11 6V4h3M17.5 4h.01M19.5 2.5h.01M19.5 6h.01M17.5 7.5h.01"/>');
const EMO_ICON = {
  langzi: SVG('<path d="M6 3l2 9-3 6h6"/><circle cx="17" cy="15" r="4"/><path d="M14.5 12.5c1.5 1.5 3.5 2 5.5 1.5"/>'),
  hi5: SVG('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10V4a1.5 1.5 0 0 1 3 0v7"/><path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3 14.5a1.6 1.6 0 0 1 2.4-2L8 15"/>'),
  taunt: SVG('<circle cx="12" cy="12" r="9"/><path d="M8.5 9.5h.01M15.5 9.5h.01"/><path d="M8 14h8"/><path d="M10.5 14v2a1.5 1.5 0 0 0 3 0v-2"/>'),
  bonk: SVG('<path d="M7 14V7.5a1.5 1.5 0 0 1 3 0V12"/><path d="M10 11V5.5a1.5 1.5 0 0 1 3 0v6"/><path d="M13 11.5V7a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-.5a5.5 5.5 0 0 1-4.2-2L3 16a1.5 1.5 0 0 1 2.3-1.9L7 16"/><path d="M18.5 4.5 21 3M19.5 8H22"/>'),
  shanshen: SVG('<circle cx="15" cy="4.5" r="2"/><path d="M13 8l-3 4 3 2.5-1.5 5.5"/><path d="M10 12l-3.5 1M13 8l3.5 2.5 2.5-.5"/><path d="M2 9h4M1 13h3M2 17h4"/>'),
  gouxiong: SVG('<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="6.5" r="2.5"/><circle cx="12" cy="13" r="7.5"/><path d="M10 12h.01M14 12h.01"/><ellipse cx="12" cy="16" rx="2.5" ry="1.8"/>'),
  yaotou: SVG('<circle cx="12" cy="12" r="7"/><path d="M9.5 11h.01M14.5 11h.01M10 14.5c1.2.8 2.8.8 4 0"/><path d="M2.5 9.5c-.7 1.6-.7 3.4 0 5M21.5 9.5c.7 1.6.7 3.4 0 5"/>'),
  thumb: SVG('<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7c1.3 0 2.3 1 2 2.3L12.5 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>'),
  clap: SVG('<path d="M9 12.5 5.5 9a1.4 1.4 0 0 1 2-2l3.5 3.5"/><path d="M8 7.5 6.5 6a1.4 1.4 0 0 1 2-2l5 5"/><path d="M11.5 6.5a1.4 1.4 0 0 1 2-2l4 4a6 6 0 0 1-8.5 8.5L4.5 12.5a1.4 1.4 0 0 1 2-2"/><path d="M18 2.5l.8-1.5M20.5 4.5 22 4"/>'),
  cheer: SVG('<path d="M4 20l4.5-11 6.5 6.5z"/><path d="M14 4v2M19 9h2M17.5 5.5 19 4M12.5 9.5c1-1.5 2.5-2 4-1.5"/>'),
  fire: SVG('<path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-8.5-1 2-2 2.8-3 3 0-2.5-.5-4.5-2.5-6.5 0 3.5-3 5.5-3 9.5a6 6 0 0 0 6 6.5"/><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-1.5 1.5-2.5 2.5-4 1 1.5 2.5 2.5 2.5 4A2.5 2.5 0 0 1 12 21"/>'),
  wall: SVG('<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19"/>'),
  crown: SVG('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 19h14"/>'),
};
const emoIcon = (k) => (typeof k === 'string' && k.startsWith('sp') ? ICON_CAN : EMO_ICON[k] || EMO_ICON.hi5);
const itemIcon = (it) => (it.lock ? ICON_LOCK : /^不/.test(it.name || '') ? ICON_NONE : partIcon(it.k));
const ICON_MEDAL = SVG('<circle cx="12" cy="15" r="6"/><path d="M8.5 10 6 3h4l2 4.5L14 3h4l-2.5 7"/><path d="M12 12.5v5"/>'), ICON_COIN = SVG('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><path d="M12 9.5v5"/>');
const EQ_GROUPS = [['jersey', '球衣', ['jersey']], ['head', '頭部', ['@head', 'glasses', 'neck']], ['arm', '手臂', ['sleeve', 'elbow', 'wrist', 'tape']], ['leg', '腿腳', ['knee', 'ankle', 'shoe']], ['ball', '排球', ['ball']], ['spray', '炫技', ['spray']]]
  .filter(([k]) => (k !== 'ball' && k !== 'spray') || WEEK_ON);
// 12-07 耳機分頁：七天任務第 1 天領過才出現（沒領過連分頁都不顯示）
const PHONES_TAB = ['phones', '耳機', '🎧'], tabsNow = () => [...EQ_TABS, ...(weekGot(1) ? [PHONES_TAB] : [])];
const ITEM_ICON = { phones: ['🚫', '🎧', '🎧', '🎧', '🎧', '🎧', '🎧'], knee: ['⬛', '⬜', '🚫'], hat: ['🚫', '🧢', '🧢'], glasses: ['🚫', '👓', '👓', '🕶️'], neck: ['🚫', '⚪', '🟡'], wrist: ['🚫', '⬜', '⬛'], band: ['🚫', '⬜', '⬛', '🟥', '🟦'], sleeve: ['🚫', '⬜', '⬛', '⬜', '⬛'], tape: ['🚫', '⬜', '🟫'], elbow: ['🚫', '⬛', '⬜'], ankle: ['🚫', '⬛', '⬜'], shoe: Array(11).fill('👟') };
const ITEM_TINT = { phones: ['', '#DCD9D2', '#2E3D5C', '#262629', '#D8C2C4', '#8D9783', '#C3B4DA'], knee: ['#1c1c21', '#f2f2ee', ''], hat: ['', '#22252b', '#f2f2ee'], glasses: ['', '#1c1e24', '#d4af5a', '#14171c'], neck: ['', '#d9dde3', '#e8b94a'], wrist: ['', '#f4f4f0', '#22252b'], band: ['', '#f4f4f0', '#24262c', '#d3263a', '#2650b8'], sleeve: ['', '#f4f4f0', '#24262c', '#f4f4f0', '#24262c'], tape: ['', '#f6f6f2', '#e7c3a0'], elbow: ['', '#24262c', '#f4f4f0'], ankle: ['', '#24262c', '#f4f4f0'], shoe: ['#d8d6d0', '#2A2B30', '#A9ADB5', '#E0262E', '#1F5A5E', '#C9A24A', '#202125', '#1B2A55', '#D7262E', '#E3F23A', '#2350C8'] };
const dayText = (t) => { const x = new Date(t); return isNaN(x) ? '?' : x.toLocaleDateString('zh-TW'); };
const SLEEVE_ICON = ['👕', '🥋', '🩱', '🎽'];   // 短袖、長袖、短版、無袖
// 12-16 省 Supabase 流量：換球衣、護膝一直點，以前每點一下就存一次帳號（profiles＋男女外觀兩次）→ 停手 1 秒才存最後那次
let syncT = 0;
const syncLook = (onErr) => { clearTimeout(syncT); syncT = setTimeout(async () => { try { const { syncAppearance } = await import('./account-flow.js'); await syncAppearance(); } catch (x) { onErr?.(x); } }, 1000); };
const ROLE_NAME = { S: '舉球', OPP: '舉對', OH: '大砲（主攻）', MB: '中間手' };
export async function openEquipPanel() {
  if (!document.getElementById('lobby-shell') || editing) return;
  let d = document.getElementById('equip-panel');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'equip-panel'; d.setAttribute('aria-labelledby', 'equip-title');
    d.innerHTML = `<form method="dialog">
      <header class="eqx-top"><button class="eqx-back" aria-label="關閉">←</button><h2 id="equip-title">球衣與裝備</h2><div class="eqx-money"><span title="成就點數">${ICON_MEDAL}<b data-pt>0</b> PT</span><span title="金幣">${ICON_COIN}<b data-coin>0</b></span></div></header>
      <nav class="eqx-mtabs" role="tablist" aria-label="球衣與裝備分頁" hidden><button type="button" role="tab" data-mt="left" aria-selected="true">角色</button><button type="button" role="tab" data-mt="mid" aria-selected="false">裝備</button></nav>
      <div class="eqx-cols">
        <section class="eqx-left">
          <div class="eqx-stage">
            <canvas class="eqx-img" aria-label="目前穿戴的角色（按住拖曳可以轉）"></canvas><span class="eqx-drag">拖曳轉動・滾輪拉近拉遠・點兩下還原</span><div class="eqx-worn"><h4>目前穿戴</h4><ul></ul></div></div>
          <div class="eqx-card"><div class="eqx-name"><input data-nick maxlength="8" aria-label="暱稱"><button type="button" data-rename>改名</button></div><p class="eqx-err" role="status"></p>
            <dl><dt>稱號</dt><dd data-title-now>—</dd><dt>球隊</dt><dd data-team>—</dd><dt>位置</dt><dd data-role>—</dd><dt>等級</dt><dd><span data-lv>Lv1</span><span class="eqx-bar"><i></i></span><small data-exp>0 / 500</small></dd></dl></div>
          <button type="button" class="orange eqx-look" data-edit-look>調整外觀（捏臉）</button>
        </section>
        <section class="eqx-mid"><nav class="eqx-tabs" role="tablist"></nav><div class="eqx-grid"></div><p class="eq-note eqx-hint"></p></section>
      </div></form><div class="eqx-pop" hidden></div>`;
    document.body.append(d);
  }
  const $q = (sel) => d.querySelector(sel), P = await import('./progress.js');
  // 12-05 使用者：手機三欄太擠 → 手機一次只看一欄，用上面的分頁切換（電腦版這排分頁藏著，三欄照舊；樣式在 css/lobby-mobile.css）
  if (!d.dataset.mt) {
    d.dataset.mt = 'left';
    d.querySelector('.eqx-mtabs').addEventListener('click', (e) => { const b = e.target.closest('[data-mt]'); if (!b) return; d.dataset.mt = b.dataset.mt; for (const x of d.querySelectorAll('[data-mt]')) x.setAttribute('aria-selected', String(x === b)); d._live?.redraw?.(); });
  }
  // 12-24 使用者：不用另外放一個輪盤、先點位置再點炫技；直接點炫技就跳出輪盤，點哪一格就換上去。8 格＝兩頁，按 T（或滾輪、點中間）換頁
  const pop = $q('.eqx-pop'); let popK = null, popPg = 0;
  let tab = 'jersey', ang = 0, prog = P.cachedProgress() || {}, team = undefined, history = [];
  const setErr = (t) => { $q('.eqx-err').textContent = t || ''; };
  if (!d._live) { d._live = livePreview($q('.eqx-img'), null);   /* 12-06：透明底，後面是橘底網點＋米白大圓（css/theme-playone-dialogs.css） */ d.addEventListener('close', () => { d._live?.dispose(); d._live = null; }, { once: true }); }   // 關面板就釋放 WebGL，下次開再建（換新畫布）
  const drawStage = () => { try { d._live.rebuild(myLookCode()); } catch { setErr('角色預覽載入失敗'); } };
  const itemsOf = (k) => {
    if (k === 'jersey') {
      // 0～3 基本球衣（短袖、長袖、短版、無袖）、10＋n 目前球隊的第 n 件（可以穿）、100＋k 紀念球衣（待過的球隊，不能穿）
      // 200＋n 限量 T 恤（七天任務第 7 天，領過才出現）
      const worn = readTeamWear(), top = decodeLook(readLook()).top, tee = worn ? -1 : readTee();
      const own = readOwnTee(), tees = weekGot(7) ? LIMITED_TEES.map((t, n) => ({ i: 200 + n, shot: { at: 'torso', tee: n }, name: `限量 T 恤・${t.text}`, icon: '👕', tint: '#121212', on: tee === n })).filter((t, n) => own < 0 || n === own) : [];   // 12-11 四款只能選一款：選過就只剩那款
      const basic = BASIC_JERSEYS.map((b, n) => ({ i: n, name: b.name, icon: SLEEVE_ICON[n], tint: '#F07C24', on: !worn && tee < 0 && top === b.top, shot: { at: 'torso', top: b.top } }));
      const mine = ((team && team.jerseys) || []).map((c, n) => { const dd = decodeJersey(c); return dd && { i: 10 + n, shot: { at: 'torso', design: c }, name: `${team.name}・球衣 ${n + 1}（${CUTS[dd.cut]}）`, icon: SLEEVE_ICON[dd.cut], tint: PALETTE[dd.body], on: !!worn && worn.idx === n && worn.code === c }; }).filter(Boolean);
      const keep = [];
      history.forEach((h, k) => (h.jerseys || []).forEach((c, n) => { const dd = decodeJersey(c); if (dd) keep.push({ i: 100 + keep.length, shot: { at: 'torso', design: c }, name: `紀念｜${h.team}・球衣 ${n + 1}`, icon: SLEEVE_ICON[dd.cut], tint: PALETTE[dd.body], on: false, lock: `${dayText(h.joined)}～${dayText(h.left)} 待在這隊` }); }));
      return [...basic, ...tees, ...mine, ...keep];
    }
    if (k === 'spray') {   // 12-07 噴漆：8 張內建都能用，選的存在這台裝置
      const cur = mySpray(), own = ownedSprays(), shots = (openEquipPanel._spr ||= {});
      return Object.entries(SPRAYS).map(([key, s], i) => ({ i, key, name: s.name, icon: '🎨', img: shots[key] ||= drawSpray(key, 128).toDataURL(), on: cur === key, lock: own.includes(key) ? '' : s.from }));
    }
    if (k === 'ball') {   // 12-06 球款：擁有的才能換（測試站全部都能換，只存在這台電腦）
      const own = prog.balls || ['classic'], cur = myBall();
      return Object.entries(BALLS).map(([key, b], i) => ({ i, key, name: b.name, img: b.img, on: cur === key, lock: TEST_SITE || own.includes(key) ? '' : b.from, owned: own.includes(key) }));
    }
    const L = decodeLook(readLook()), eq = fitEquip(readEquip(), L), list = k === 'knee' ? OPTIONS.knee : EQUIP[k].items, cur = k === 'knee' ? L.knee : eq[k] | 0;
    return list.map((name, i) => ({ i, name, icon: ITEM_ICON[k][i], tint: ITEM_TINT[k][i], on: cur === i, lock: k === 'knee' && L.pants === 1 ? '穿長褲時不戴護膝' : L.top === 2 && LONG_ARM_OFF.includes(k) && i > 0 ? '穿長袖球衣時不戴' : '', shot: { at: k, item: k, value: i } }));
  };
  const drawWorn = () => {
    const need = [];
    $q('.eqx-worn ul').innerHTML = tabsNow().filter(([k]) => k !== 'spray').map(([k, name]) => {
      const it = itemsOf(k).find((x) => x.on), none = !it || /^不/.test(it.name), u = !none && (it.img || shotCached(it.shot));
      if (!none && !u && it.shot) need.push(it.shot);
      return `<li${none ? ' class="off"' : ''}><span class="eqx-wi${u ? ' has-img' : ''}" style="--t:${it?.tint || '#2a3a52'}">${u ? `<img src="${u}" alt="">` : partIcon(k)}</span><span><small>${name}</small><b>${none ? '未裝備' : esc(it.name)}</b></span></li>`;
    }).join('');
    if (need.length && !drawWorn.busy) { drawWorn.busy = true; (async () => { try { await preloadAvatars(); await preloadReal(); for (const s of need) { if (!d.open) break; await renderShot(s); } } catch { /* 拍不出來就留線條圖 */ } drawWorn.busy = false; if (d.open) drawWorn(); })(); }
  };
  const drawMid = () => {
    if (!EQ_GROUPS.some(([k]) => k === tab)) tab = 'jersey';
    d.dataset.eq = tab;   // 12-24 新大廳：輪盤只在「炫技」分頁出現（css/lobby-kit.css）
    $q('.eqx-tabs').innerHTML = EQ_GROUPS.map(([k, name]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${tab === k}">${GROUP_ICON[k]}<span>${name}</span></button>`).join('');
    const parts = EQ_GROUPS.find(([k]) => k === tab)[2], slotName = (k) => (tabsNow().find(([s]) => s === k) || [])[1] || k;
    const secs = parts.flatMap((k) => {
      if (k !== '@head') return tabsNow().some(([s]) => s === k) ? [{ k, title: slotName(k), items: itemsOf(k).map((it) => ({ ...it, k })) }] : [];
      // 帽子、頭帶、耳機放同一段：只有一個「不戴」，選一樣另外兩樣自動拿掉
      const ks = HEAD_ONE.filter((s) => tabsNow().some(([t]) => t === s)), all = ks.flatMap((s) => itemsOf(s).filter((it) => it.i > 0).map((it) => ({ ...it, k: s })));
      return [{ k, title: ks.map(slotName).join('／') + '（只能戴一樣）', items: [{ k: '@head', i: 0, name: '不戴', on: !all.some((it) => it.on) }, ...all] }];
    });
    const items = secs.flatMap((s) => s.items);
    setTimeout(() => fillShots(d, items, () => { if (d.open) drawWorn(); }), 0);
    $q('.eqx-grid').classList.toggle('eqx-mix', tab === 'spray' || secs.length > 1);   // 有分段時標題列不撐成一格高
    $q('.eqx-grid').innerHTML = secs.map((s) => (secs.length > 1 ? `<h4 class="eqx-sec">${esc(s.title)}</h4>` : '') + s.items.map((it) => { const u = shotCached(it.shot); return `<button type="button" class="eqx-item${it.on ? ' on' : ''}${it.lock ? ' lock' : ''}${u ? ' has-shot' : ''}" data-k="${it.k}" data-i="${it.i}"${it.lock ? ' disabled' : ''}><img class="eqx-shot" alt=""${u ? ` src="${u}"` : ' hidden'}><span class="eqx-ii" style="--t:${it.tint || '#1d2a3d'}">${it.img ? `<img class="eqx-ball" src="${it.img}" alt=""${it.lock ? ' style="filter:grayscale(1);opacity:.5"' : ''}>` : itemIcon(it)}</span><b>${esc(it.name)}</b>${it.on ? '<i class="eqx-check">✓</i>' : ''}${it.lock ? `<small>${esc(it.lock)}</small>` : ''}</button>`; }).join('')).join('');
    if (tab === 'spray') {   // 12-07 使用者：「炫技」分頁＝噴漆（Z）＋T 輪盤的動作，點動作放進／拿出輪盤
      const w = P.myWheel(), SLOT = ['左', '右', '上', '下'], mark = (at) => (at > 3 ? '2 ' : '') + `<span>${SLOT[at % 4]}</span>`;
      const emos = emoList().map(({ k, e, ok, title }) => { const at = w.indexOf(k); return `<button type="button" class="eqx-item eqx-emo${at >= 0 ? ' on' : ''}${ok ? '' : ' lock'}" data-emo="${k}" aria-pressed="${at >= 0}"${ok ? '' : ' disabled'} title="${title}"><span class="eqx-ii" style="--t:#1d2a3d">${ok ? emoIcon(k) : ICON_LOCK}</span><b>${esc(e.name)}</b>${at >= 0 ? `<i class="eqx-check eqx-slotmark">${mark(at)}</i>` : ''}${ok ? '' : `<small>${esc(howShort(title))}</small>`}</button>`; }).join('');
      const own = ownedSprays(), sprs = Object.entries(SPRAYS).map(([key, sp]) => { const wk = 'sp' + key, at = w.indexOf(wk), ok = own.includes(key); return `<button type="button" class="eqx-item eqx-emo eqx-spr${at >= 0 ? ' on' : ''}${ok ? '' : ' lock'}" data-emo="${wk}" aria-pressed="${at >= 0}"${ok ? '' : ' disabled'}><span class="eqx-ii" style="--t:#1d2a3d"><img class="eqx-ball" src="${(openEquipPanel._spr ||= {})[key] ||= drawSpray(key, 128).toDataURL()}" alt=""${ok ? '' : ' style="filter:grayscale(1);opacity:.5"'}></span><b>${esc(sp.name)}</b>${at >= 0 ? `<i class="eqx-check eqx-slotmark">${mark(at)}</i>` : ''}${ok ? '' : `<small>${esc(howShort(sp.from || ''))}</small>`}</button>`; }).join('');
      $q('.eqx-grid').innerHTML = `<h4 class="eqx-sec">噴漆</h4>${sprs}<h4 class="eqx-sec">動作</h4>${emos}`;
    }
    $q('.eqx-hint').innerHTML = tab === 'jersey' ? '' : tab === 'spray' ? `${TEST_SITE ? '（測試站：三款都先給你試用）' : ''}` : tab === 'knee' ? '護膝會存在帳號裡。' : tab === 'phones' ? '' : tab === 'arm' ? '袖套不能跟護肘、護腕一起戴。' : tab === 'ball' ? `換球只會改你自己畫面上的球（比賽、練習、大廳都是）。新的球從「七天任務」拿。${TEST_SITE ? '（測試站：全部的球都先給你試用）' : ''}` : '';
  };
  const howShort = (t) => String(t).replace(/^成就「(.+)」解鎖$/, '$1');   // 12-24 使用者「不要讓字換行」：格子窄，只寫成就名字
  const emoList = () => {
    const mailDate = prog.welcome_mail_claimed_at ? new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(prog.welcome_mail_claimed_at)) : '';
    return Object.entries(P.EMOTES).filter(([k, e]) => !e.mail || P.emoteUnlocked(k, prog)).map(([k, e]) => ({ k, e, ok: P.emoteUnlocked(k, prog), title: e.mail ? `${mailDate} 領取` : e.lv ? `Lv${e.lv} 解鎖` : e.ach ? `成就「${P.ACHIEVEMENTS[e.ach].name}」解鎖` : '一開始就有' }));
  };
  const popShow = (k, pg = 0) => {
    popK = k; popPg = pg; pop.hidden = !k; if (!k) { pop.textContent = ''; return; }
    const w = P.myWheel(), nm = (x) => esc(P.wheelInfo(x).name), touch = document.documentElement.classList.contains('m-touch');
    pop.innerHTML = `<div class="eqx-popbox" role="group" aria-label="炫技輪盤"><p>${emoIcon(k)}<b>${nm(k)}</b><span>放到哪一格</span></p><div class="eqx-wh">${[0, 1, 2, 3].map((i) => { const x = w[pg * 4 + i], me = x === k; return `<button type="button" class="eqx-ws s${i}${me ? ' me' : ''}${x ? '' : ' no'}" data-slot="${pg * 4 + i}">${x ? `${emoIcon(x)}<b>${nm(x)}</b>${me ? '<small>拿掉</small>' : ''}` : '<b>空</b>'}</button>`; }).join('')}<button type="button" class="eqx-pg" data-pg aria-label="換頁"><b>${pg + 1}/2</b><small>${touch ? '換頁' : 'T 換頁'}</small></button></div></div>`;
  };
  const popFlip = () => { if (popK) popShow(popK, 1 - popPg); };
  // 這三個掛在面板上只掛一次（面板重開會重跑這個函式，換成這一次的）
  d._pop = { open: () => !!popK, flip: popFlip, close: () => popShow(null) };
  if (!d._popOn) {
    d._popOn = true;
    d.addEventListener('keydown', (e) => { if (!d._pop.open() || e.code !== 'KeyT' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; e.preventDefault(); d._pop.flip(); });
    let rolled = 0; d.addEventListener('wheel', (e) => { if (!d._pop.open() || !e.deltaY) return; e.preventDefault(); if (performance.now() - rolled < 220) return; rolled = performance.now(); d._pop.flip(); }, { passive: false });
    d.addEventListener('cancel', (e) => { if (e.target === d && d._pop.open()) { e.preventDefault(); d._pop.close(); } });   // Esc 先關輪盤
    d.addEventListener('close', () => d._pop.close());
  }
  popShow(null);
  const drawInfo = () => {
    const nickEl = $q('[data-nick]'); if (document.activeElement !== nickEl) nickEl.value = (window.VBSettings && window.VBSettings.values.nickname) || '';
    const exp = prog.exp | 0, lv = P.levelOf(exp), into = P.expInLevel(exp), t = prog.title && P.ACHIEVEMENTS[prog.title];
    $q('[data-pt]').textContent = P.achPoints(prog.achievements || []).toLocaleString(); $q('[data-coin]').textContent = (prog.coins | 0).toLocaleString();
    $q('[data-title-now]').textContent = t ? `「${t.title}」` : '未套用'; $q('[data-team]').textContent = team ? team.name : team === null ? '未加入' : '—';
    $q('[data-role]').textContent = ROLE_NAME[(() => { try { return JSON.parse(localStorage.getItem('vb.vmopt') || '{}').role; } catch { return ''; } })()] || '大砲（主攻）';
    $q('[data-lv]').textContent = `Lv${lv}`; $q('.eqx-bar i').style.width = `${(into / P.EXP_PER_LEVEL) * 100}%`; $q('[data-exp]').textContent = `${into} / ${P.EXP_PER_LEVEL}`;
  };
  const drawAll = () => { drawStage(); drawWorn(); drawMid(); drawInfo(); };
  d.onclick = async (e) => {
    if (e.target === pop) { popShow(null); return; }   // 點輪盤外面＝不放了
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-pg')) { popFlip(); return; }
    if (b.dataset.tab) { tab = b.dataset.tab; drawMid(); return; }
    if (b.dataset.k) {
      const k = b.dataset.k, i = +b.dataset.i; setErr('');
      if (k === 'jersey') {
        if (i < BASIC_JERSEYS.length) { wearBasicJersey(i); if (team) P.teamApi('wear', -1).catch(() => {}); }
        else if (i >= 200 && i < 200 + LIMITED_TEES.length && weekGot(7) && readOwnTee() < 0) { import('./login-week.js').then((W) => W.pickTee(i - 200)).catch(() => {}); return; }
        else if (i >= 200 && i < 200 + LIMITED_TEES.length && weekGot(7) && readOwnTee() === i - 200) { wearTee(i - 200); if (team) P.teamApi('wear', -1).catch(() => {}); }
        else if (i >= 10 && i < 100 && team) { const n = i - 10; try { await P.teamApi('wear', n); wearTeamJersey(n, team.jerseys[n]); } catch (x) { setErr((x && x.message) || '換球衣失敗'); } }
        syncLook();   // 袖型存在外觀裡，同步到帳號
      }
      else if (k === 'spray') { const it = itemsOf('spray').find((x) => x.i === i); if (it && !it.lock) { setMySpray(it.key); setErr('✓ 已換噴漆'); } }
      else if (k === 'ball') {
        const it = itemsOf('ball').find((x) => x.i === i); if (!it) return;
        if (!TEST_SITE && it.owned) { try { await P.weekApi('ball', it.key); } catch (x) { setErr((x && x.message) || '換球失敗'); return; } }   /* 測試站：只換本機，不寫進正式帳號 */
        setMyBall(it.key); setErr('✓ 已換球，下一場比賽就會用這顆');
      }
      else if (k === 'knee') { const L = decodeLook(readLook()); L.knee = i; saveLook(L); syncLook((x) => setErr((x && x.message) || '護膝存到帳號失敗，稍後會再同步。')); }
      else if (k === '@head') { const eq = readEquip(); for (const s of HEAD_ONE) eq[s] = 0; saveEquip(eq); }
      else saveEquip(wearEquip(readEquip(), k, i));   // 12-16 搭配規則：衝突的自動拿掉（js/appearance.js EQ_CLASH）
      drawStage(); drawWorn(); drawMid(); return;
    }
    if (b.dataset.emo) {   // 點炫技 → 跳出輪盤：已經放了就翻到它那頁，沒放就翻到有空格的那頁
      const k = b.dataset.emo; if (!P.wheelOk(k, prog)) { setErr('這個炫技還沒解鎖'); return; }
      const w = P.myWheel(), at = w.indexOf(k), free = [0, 1, 2, 3, 4, 5, 6, 7].findIndex((i) => !w[i]);
      setErr(''); popShow(k, (at >= 0 ? at : Math.max(0, free)) > 3 ? 1 : 0); return;
    }
    if (b.dataset.slot != null && popK) {
      const k = popK, n = +b.dataset.slot, old = P.myWheel(), w = Array.from({ length: P.WHEEL_MAX }, (_, i) => old[i] || null), at = w.indexOf(k);
      if (at === n) w[n] = null;   // 點自己那格＝拿掉
      else { if (at >= 0) w[at] = w[n]; w[n] = k; }   // 已經在別格：兩格交換
      popShow(null); if (!w.some(Boolean)) { setErr('輪盤至少要放 1 個動作'); return; }
      try { await P.setWheel(w); } catch (x) { setErr((x && x.message) || '輪盤存檔失敗'); }
      drawMid(); return;
    }
    if (b.hasAttribute('data-rename')) {
      const v = $q('[data-nick]').value.trim(), bad = window.VBSettings && window.VBSettings.nicknameError(v);
      if (bad) { setErr(bad); return; }
      window.VBSettings.update({ nickname: v }); setErr('✓ 暱稱已更新'); return;   // 登入模式會自動存進帳號（暱稱撞名會提示）
    }
    if (b.hasAttribute('data-edit-look')) { d.close(); try { await editAppearance('edit'); } catch (x) { alert((x && x.message) || '外觀儲存失敗，請重試。'); } openEquipPanel(); }
  };
  await Promise.race([shotDiskLoad(), new Promise((r) => setTimeout(r, 400))]);   // 12-22 先拿裝置上存的縮圖（通常幾十毫秒），最多等 0.4 秒
  drawAll(); d.showModal();
  preloadAvatars().then(() => { if (d.open) drawStage(); }, () => {});   // 模型載好再畫一次（配件只有正式模型才有）
  prog = (await P.loadProgress()) || prog;
  try { team = await P.teamApi('mine'); } catch { team = null; }
  try { history = (await P.teamApi('history')) || []; } catch { history = []; }
  { const w = readTeamWear(), now = w && team && team.jerseys && team.jerseys[w.idx]; if (w && now !== w.code) { wearTeamJersey(now ? w.idx : -1, now); if (d.open) drawStage(); } }   // 球隊改了那件：換成新的；不在球隊或那件被刪了：換回基本球衣
  if (d.open) { drawWorn(); drawMid(); drawInfo(); }
}

// WEB-010 成就系統：左＝選中系列的詳情與每一階進度；右＝名字框（等級、成就點數、稱號）、分類分頁、系列清單（開房比賽才會累積）
// 12-10 使用者：成就系統改成「個人檔案」的一個分頁（js/public-profile.js）→ 底下「成就系統」鈕直接開自己個人檔案的成就分頁
export const ACH_COLS = '<div class="ach-cols"><section class="ach-detail"></section><section class="ach-right"><div class="ach-me"></div><nav class="ach-cats" role="tablist"></nav><div class="ach-series"></div></section></div>';
export async function openAchievementPanel() {
  if (!document.getElementById('lobby-shell') || editing) return;
  const me = window.VBSettings && window.VBSettings.values.nickname; if (!me) return;
  return (await import('./public-profile.js')).openPublicProfile(me, 'ach');
}
// 把成就畫面畫進 d（裡面要有 ACH_COLS）；other＝看別人的檔案（只知道解鎖了哪些，沒有進度）：{ nickname, exp, title, achievements }
export async function mountAchievements(d, other = null) {
  const P = await import('./progress.js');
  let cat = 'all', sel = P.ACH_SERIES[0].id, prog = other ? { exp: other.exp, title: other.title, achievements: other.achievements || [] } : (P.cachedProgress() || {});
  const tutorialDone = !other && P.achProgress('tutorial')[0] === 6;
  const got = () => [...new Set([...(prog.achievements || []), ...(tutorialDone ? ['tutorial'] : [])])];
  const tierPr = (k) => { if (other) { const ok = got().includes(k); return { ok, cur: ok ? 1 : 0, need: 1, one: true }; } const pr = P.achProgress(k, prog), ok = got().includes(k); return { ok, cur: pr ? Math.min(pr[0], pr[1]) : ok ? 1 : 0, need: pr ? pr[1] : 1, one: !pr }; };
  const seriesPr = (S) => {
    const t = S.tiers.map(tierPr), done = t.filter((x) => x.ok).length, next = t[done];
    const pct = Math.round(((done + (next && !next.one ? next.cur / next.need : 0)) / t.length) * 100);
    return { done, total: t.length, pct, badge: done === t.length ? `${done} / ${t.length} 已完成` : next.one ? `${done} / ${t.length}` : `${next.cur} / ${next.need}` };
  };
  const drawMe = () => {
    const nick = other ? other.nickname : (window.VBSettings && window.VBSettings.values.nickname) || '球友', lv = P.levelOf(prog.exp), t = prog.title && P.ACHIEVEMENTS[prog.title];
    d.querySelector('.ach-me').innerHTML = `<div class="ach-me-ic">🏐</div><div class="ach-me-tx"><b>${esc(nick)}</b><span>Lv${lv}・總成就點數 ${P.achPoints(got())} PT・已解鎖 ${got().length} / ${Object.keys(P.ACHIEVEMENTS).length}</span></div>${t ? `<span class="ach-badge">${esc(t.title)}</span>` : '<span class="ach-badge off">未套用稱號</span>'}`;
  };
  const drawCats = () => { d.querySelector('.ach-cats').innerHTML = P.ACH_CATS.map(([k, name]) => `<button type="button" role="tab" data-cat="${k}" aria-selected="${cat === k}">${name}${k === 'all' ? `（${P.ACH_SERIES.length}）` : ''}</button>`).join(''); };
  const drawList = () => {
    d.querySelector('.ach-series').innerHTML = P.ACH_SERIES.filter((S) => cat === 'all' || S.cat === cat).map((S) => {
      const pr = seriesPr(S); S = P.achVisible(S, pr.done > 0);
      return `<button type="button" class="ach-s${S.id === sel ? ' on' : ''}${pr.done === pr.total ? ' done' : ''}" data-s="${S.id}"><span class="ach-s-ic">${S.icon}</span><span class="ach-s-tx"><b>${esc(S.name)}</b><small>${esc(S.desc)}</small></span><span class="ach-s-b">${pr.badge}</span><span class="ach-s-ar">${S.id === sel ? '◀' : '›'}</span></button>`;
    }).join('');
  };
  const drawDetail = () => {
    const original = P.ACH_SERIES.find((x) => x.id === sel), pr = seriesPr(original), S = P.achVisible(original, pr.done > 0);
    const tiers = S.tiers.map((k, i) => {
      const t = tierPr(k), a = P.achVisible(P.ACHIEVEMENTS[k], t.ok), pct = t.ok ? 100 : Math.round((t.cur / t.need) * 100);
      const foot = P.ACHIEVEMENTS[k].hidden && !t.ok ? '' : t.ok ? '<div class="ach-t-done">✓ 已達成</div>' : other ? '<div class="ach-t-one">尚未達成</div>' : t.one ? '<div class="ach-t-one">一場比賽內達成就解鎖</div>' : `<div class="ach-t-pr"><span>進度：${t.cur} / ${t.need}</span><span>${pct}%</span></div><div class="ach-bar"><i style="width:${pct}%"></i></div>`;
      return `<div class="ach-t${t.ok ? ' ok' : ''}"><div class="ach-t-h"><span class="ach-t-n">${i + 1}</span><b>${esc(a.name)}</b>${a.title ? `<span class="ach-badge sm">稱號「${esc(a.title)}」</span>` : ''}</div><p>${esc(a.desc)}${k === 'tutorial' ? '' : `・${P.ACH_POINTS[k] || 0} PT`}</p>${foot}</div>`;
    }).join('');
    d.querySelector('.ach-detail').innerHTML = `<div class="ach-hero"><div class="ach-hero-ic">${S.icon}</div><h3>${esc(S.name)}</h3><p>${esc(S.desc)}</p><div class="ach-hero-pr"><span>項目總進度</span><b>${pr.pct}%</b></div><div class="ach-bar big"><i style="width:${pr.pct}%"></i></div></div><div class="ach-tiers-h"><span>階梯式成就進度（點右邊切換項目）</span><b>已達成 ${pr.done} / ${pr.total}</b></div><div class="ach-tiers">${tiers}</div>`;
  };
  const drawAll = () => { drawMe(); drawCats(); drawList(); drawDetail(); };
  d.querySelector('.ach-cats').onclick = (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat;
    if (!P.ACH_SERIES.some((S) => S.id === sel && (cat === 'all' || S.cat === cat))) sel = (P.ACH_SERIES.find((S) => cat === 'all' || S.cat === cat) || P.ACH_SERIES[0]).id;
    drawCats(); drawList(); drawDetail();
  };
  d.querySelector('.ach-series').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sel = b.dataset.s; drawList(); drawDetail(); };
  drawAll();
  if (!other) { prog = (await P.loadProgress()) || prog; drawAll(); }
}
// WEB-010 球隊（Lv10 解鎖）：創立／申請加入、成員名單、隊長設計球衣並取名、穿上球隊球衣、離開
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export async function openTeamPanel() {   // 球隊系統（T2）：新的球隊主頁在 js/team-panel.js
  if (!document.getElementById('lobby-shell') || editing) return;
  const { openTeamHub } = await import('./team-panel.js');
  return openTeamHub();
}
// 大廳右欄下半部的角色資訊卡（登出、刪除帳號在「系統設定 → 其他」）
// 大廳角色看板（2026-11-18 使用者要求）：角色跟「球衣與裝備」一樣可以拖曳 360 度轉、滾輪縮放；
//   左側疊著稱號＋目前穿戴的裝備，右側疊著 T 輪盤裡的炫技動作（4 個）；名字、等級、戰績照舊在下面
function wornNow() {
  const L = decodeLook(readLook()), eq = fitEquip(readEquip(), L), out = [];
  const tw = readTeamWear(), basic = BASIC_JERSEYS.find((b) => b.top === L.top);
  const tee = tw ? -1 : readTee();
  out.push(['jersey', tw ? '球隊球衣' : tee >= 0 ? `限量 T 恤・${LIMITED_TEES[tee].text}` : basic ? basic.name.replace('基本球衣・', '') + '球衣' : '球衣']);
  if (L.pants !== 1 && OPTIONS.knee[L.knee] && !/不戴|不穿/.test(OPTIONS.knee[L.knee])) out.push(['knee', OPTIONS.knee[L.knee]]);
  for (const k of ['hat', 'band', 'phones', 'glasses', 'neck', 'wrist', 'sleeve', 'tape', 'elbow', 'ankle', 'shoe']) { const n = EQUIP[k] && EQUIP[k].items[eq[k] | 0]; if (n && !/^不/.test(n) && (k !== 'shoe' || eq[k] > 0)) out.push([k, n]); }
  return out;
}
export function mountCharacterCard(card) {
  if (!card) return;
  const img = card.querySelector('img'), name = card.querySelector('.me-name'), err = card.querySelector('.me-err');
  // 舞台：左（稱號、穿戴）＋可轉的角色＋右（炫技動作）；WebGL 開不起來就退回原本的靜態圖
  const stage = document.createElement('div'); stage.className = 'me-stage';
  const left = document.createElement('div'), right = document.createElement('div'); left.className = 'me-l'; right.className = 'me-r';
  img.replaceWith(stage); stage.append(left, img, right);
  let live = null;
  try { img.setAttribute('aria-label', '你的角色（拖曳轉動、滾輪縮放、點兩下還原）'); live = livePreview(img, '#0a2a22'); } catch { live = null; stage.insertBefore(img, right); }
  const hint = document.createElement('span'); hint.className = 'me-drag'; hint.textContent = '拖曳轉動・滾輪縮放'; stage.append(hint);
  const sides = async () => {
    const P = await import('./progress.js'), prog = P.cachedProgress() || {}, t = prog.title && P.ACHIEVEMENTS[prog.title];
    left.innerHTML = `<div class="me-tt"><small>稱號</small><b>${t ? esc(t.title) : '未套用'}</b></div><div class="me-eq"><small>穿戴中</small>${wornNow().map(([k, n]) => `<span title="${esc(n)}"><i>${partIcon(k)}</i>${esc(n)}</span>`).join('')}</div>`;
    const w = P.myWheel();
    right.innerHTML = `<small>炫技動作</small>${[0, 1, 2, 3].map((i) => { const e = w[i] && P.EMOTES[w[i]]; return `<span class="${e ? '' : 'off'}"><i>${e ? emoIcon(w[i]) : '＋'}</i>${e ? esc(e.name) : '空'}</span>`; }).join('')}`;
  };
  const draw = () => {
    try { if (live) live.rebuild(myLookCode()); else preview(img); err.textContent = ''; } catch { err.textContent = '角色預覽載入失敗，請重新整理。'; }
    sides().catch(() => {});
  };
  // 在「球衣與裝備」換了東西、改了輪盤或稱號：關掉那個面板就更新看板
  document.addEventListener('close', (e) => { if (e.target && e.target.id === 'equip-panel') draw(); }, true);
  const setName = () => { name.textContent = (window.VBSettings && window.VBSettings.values.nickname) || '球友'; };
  name.onclick = async () => (await import('./public-profile.js')).openPublicProfile(name.textContent);
  const statsEl = card.querySelector('.me-stats tbody');
  const showProgress = async (prog) => {   // WEB-010：等級、經驗條、金幣、稱號、各難度戰績、遊玩時數（開房比賽才算，練習不算）
    const P = await import('./progress.js'); prog = prog || P.cachedProgress() || {};
    const exp = prog.exp | 0, lv = P.levelOf(exp), into = P.expInLevel(exp), st = prog.stats || {}, w = st.w || {}, l = st.l || {};
    card.querySelector('.me-lvn').textContent = `Lv${lv}`; card.querySelector('.me-bar i').style.width = `${(into / P.EXP_PER_LEVEL) * 100}%`;
    card.querySelector('.me-exp').textContent = `${into} / ${P.EXP_PER_LEVEL}`; card.querySelector('.me-coins').textContent = `🪙 ${prog.coins | 0}　⏱ 遊玩 ${((prog.play_seconds | 0) / 3600).toFixed(1)} 小時`;
    card.querySelector('.me-title').textContent = prog.title && P.ACHIEVEMENTS[prog.title] ? `「${P.ACHIEVEMENTS[prog.title].title}」` : '';
    statsEl.innerHTML = P.STAT_KEYS.map(([k, name]) => { const a = w[k] | 0, b = l[k] | 0; return `<tr><td>${name}</td><td>${a}</td><td>${b}</td><td>${a + b ? Math.round((a / (a + b)) * 100) + '%' : '—'}</td></tr>`; }).join('');
  };
  showProgress(); import('./progress.js').then((P) => P.loadProgress()).then(showProgress, () => {});
  addEventListener('vb-progress-change', () => { showProgress(); sides().catch(() => {}); });
  setName(); draw();
  preloadAvatars().then(draw, () => {});   // 模型載好再畫一次（一開始可能還是備用角色）
  addEventListener('vb-settings-change', setName);
  addEventListener('vb-look-change', draw);   // 從帳號同步回來的外觀
}
