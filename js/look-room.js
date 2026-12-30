// 造型間（12-24 使用者選的手機版「乙」）：臉、頭髮、球衣、配件、球鞋、排球、炫技都在同一個畫面換。
//   全身：中間是自己，左右各 4 個部位；點一個部位就放大那裡，右邊變成那個部位的選項。
//   12-25 使用者「左邊這四套其實不太需要 因為玩家都會比較想要自己搭」→ 搭好的整套只留在第一次建立角色。
//   改的東西先放在草稿（js/look-draft.js），按「儲存」才寫進去：可以復原、沒儲存就離開會先問。
//   第一次建立角色也是這個畫面（openLookRoom({ create: true })），只先選性別和整套，想細改再按「自己改」。
import * as THREE from 'three';
import { preloadAvatars, PREVIEW_POSES, applyStaticPose } from './avatar-toy.js';
import { makePlayer, readyShoe, syncReal, realReadyOf, realFontsOf, preloadReal, dropPlayer } from './avatar-real.js';
import { REAL_OPTIONS, faceList, hairList, eyeList, browList, dyeOk, dyeTop, dyeYaw } from './real-look.js';
import { CUTS, decodeJersey } from './jersey.js';
import { SHOP, canWear, ownsShop, ownsCupTee, shopOpen, signedIn } from './shop-own.js';
import { svg } from './lobby-art.js';
import { LOOK_SETS, setImg } from './look-sets.js';
import { BASIC_JERSEYS, HEAD_ONE, readTeamWear, wearTeamJersey, readOwnTee, TEE_CUP } from './appearance.js';
import { BALLS, TEST_SITE, WEEK_ON, myBall, setMyBall, weekGot } from './ball-look.js';
import { LIMITED_TEES } from './jersey-limited.js';
import { SPRAYS, drawSpray, ownedSprays } from './spray.js';
import { emoIcon, WHEEL_RING, WHEEL_MOUSE } from './emote-icons.js';
import { safeRenderer, trackUses, warmDraw, lane } from './gl-safe.js';
import { spec, specDye, shotUrl, diskLoad, lazyShots, lights, eyeAt } from './look-shot.js';
import * as T from './look-draft.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const IC = {
  hair: SVG('<path d="M4 15C3 8 7 3 12.5 3S21 8 20 15"/><path d="M4 15c3-1 5-3.5 6-6.5 2 3 6 4.5 10 6.5M7.5 14v3a4.5 4.5 0 0 0 9 0v-3"/>'), face: SVG('<path d="M5 10a7 7 0 0 1 14 0v3a7 7 0 0 1-14 0z"/><path d="M9.3 11.5v.6M14.7 11.5v.6M9.5 15.8c1.5 1 3.5 1 5 0"/>'),
  head: SVG('<path d="M5 13a7 7 0 0 1 14 0"/><path d="M3 13h18"/><path d="M6.5 13v2.5a5.5 5.5 0 0 0 11 0V13"/>'), jersey: SVG('<path d="M8 3 4 5.5 2.5 10l3 1.2V21h13v-9.8l3-1.2L20 5.5 16 3c-.6 1.6-2.1 2.6-4 2.600S8.6 4.6 8 3Z"/>'),
  arm: SVG('<path d="M4 20c2-4 3.5-6 6-7.5L14 10c1.2-.8 1.6-2.400.8-3.6L13.5 4.5"/><path d="M12 18.5c2.5-1 5-2.5 7.5-5"/>'), leg: SVG('<path d="M3 17.5c0-1.200.8-2 2-2.2l4.3-.8 2.7-3.5 3 1.6c1.8 1 3.8 1.6 5.8 1.900.8.1 1.200.8 1.2 1.5v1.5H3Z"/><path d="M3 19.5h18"/>'),
  ball: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 3c-1 4 0 7.5 3 9.5"/><path d="M4.5 16.5c3.5-2.5 7-3 10.5-1.5"/><path d="M19.5 7.5c-3 .5-6 2.5-7.5 4.5"/>'), emo: SVG('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.800Z"/>'),
  undo: SVG('<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11H9"/>'), rand: SVG('<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.6 0 2.8-1 3.8-2.4M13.7 9.4C14.7 8 15.9 7 17.5 7H21"/><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>'),
  back: SVG('<path d="M15 5l-7 7 7 7"/>'), lock: SVG('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>'), none: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>'), ok: SVG('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
};
const DYE_ON = true;   // 染髮：使用者 12-25 看過照片說「都可以」（54 種出現、34 種不出現＝real-look.js DYE_OFF）；正式站 v2.7.0 起讀得懂，才打開
// 部位 → 裡面分幾類。同一樣東西只出現在一個地方
const PARTS = [
  ['hair', '頭髮', [['hair', '髮型'], ['hairColor', '髮色'], ...(DYE_ON ? [['dye', '染髮'], ['dyeColor', '染色']] : [])]],
  ['face', '臉', [['face', '臉型'], ['eye', '眼睛'], ['brow', '眉毛'], ['skin', '膚色'], ['eyeColor', '瞳孔'], ['browColor', '眉色'], ['mark', '特徵']]],
  ['head', '頭部', [['top', '頭上'], ['glasses', '眼鏡'], ['neck', '項鍊']]],
  ['jersey', '球衣', [['kit', '球衣'], ['num', '背號']]],
  ['arm', '手臂', [['sleeve', '袖套'], ['elbow', '護肘'], ['wrist', '護腕'], ['tape', '膠帶'], ['hand', '慣用手']]],
  ['leg', '腿腳', [['shoe', '球鞋'], ['knee', '護膝'], ['sock', '襪子'], ['sockColor', '襪色'], ['ankle', '護踝']]],
  ['ball', '排球', [['ball', '排球']]], ['emo', '炫技', [['emo', '動作'], ['spray', '噴漆']]],
].filter(([k]) => k !== 'ball' || WEEK_ON);
const SWATCH = {   // 顏色：直接看顏色選
  hairColor: ['黑', '深棕', '棕', '淺棕', '金棕', '金', '灰', '紅', '藍', '粉紅'], skin: ['很淺', '淺', '自然', '小麥', '深', '很深', '淺粉', '淺小麥'], eyeColor: ['棕', '深棕', '琥珀', '灰', '藍', '綠', '紅', '紫'],
  dyeColor: ['黑', '深棕', '棕', '淺棕', '金棕', '金', '灰', '紅', '藍', '粉紅'],
  browColor: ['跟髮色', '黑', '深棕', '棕', '淺棕', '金棕', '金', '灰', '紅', '藍', '粉紅'], sockColor: ['白', '黑', '紅', '藍', '橘'],
};
const EQ = {   // 配件的短名字（格子窄）；0＝不戴
  hat: ['', '黑帽子', '白帽子'], band: ['', '白頭帶', '黑頭帶', '紅頭帶', '藍頭帶', '', '閃電頭帶', '火焰頭帶', '櫻花頭帶'], deco: ['', '蝴蝶結', '星星髮夾', '小皇冠', '惡魔角', '天使光環', '兔耳', '扶桑花', '黃色小鴨'], phones: ['', '霧白耳機', '午夜藍耳機', '曜石黑耳機', '煙燻粉耳機', '鼠尾草耳機', '薰衣草耳機'],
  glasses: ['不戴', '粗框眼鏡', '細框眼鏡', '墨鏡', '藍鏡墨鏡', '粉鏡墨鏡', '極光墨鏡', '白框墨鏡', '愛心墨鏡', '星星墨鏡', '像素墨鏡', '夕陽風鏡'], neck: ['不戴', '銀項鍊', '金項鍊'], sleeve: ['不戴', '單手白', '單手黑', '雙手白', '雙手黑'], elbow: ['不戴', '黑護肘', '白護肘'], wrist: ['不戴', '白護腕', '黑護腕'], tape: ['不貼', '白膠帶'], ankle: ['不戴', '黑護踝'],
  shoe: ['基本款', '白黑', '白銀', '白紅', '白灰青', '白金', '全黑', '海軍藍', '紅白', '螢光黃', '白藍', '櫻花粉', '夜光', '冰晶藍', '熔岩', '香檳金', '薄荷', '潑漆', '豹紋', '鯊魚'],
};
const short = (n) => n.replace(/^(.+)（(.+)）$/, '$2$1').replace('雙馬尾瀏海鮑伯', '瀏海鮑伯').replace('齊瀏海長直髮', '長直髮').replace('齊瀏海雙馬尾', '齊瀏海雙辮').replace('長髮側馬尾', '側馬尾');   // 格子窄
const DYE = ['不染', '髮尾', '臉旁', '瀏海', '內層'], dyeCol = (l) => (l.dye ? l.dyeColor : l.hairColor > 3 && l.hairColor < 7 ? 9 : 5);   // 第一次染：深色頭髮先給金色、淺色先給粉紅
const OFF_NAME = { hat: '帽子', band: '頭帶', deco: '頭飾', phones: '耳機', sleeve: '袖套', elbow: '護肘', wrist: '護腕' };
const KNEE = ['不戴', '黑護膝', '白護膝'], KIT_CUT = (n) => (n > 3 ? '藍白' : '橘色') + CUTS[n % 4];
// 鏡頭看哪裡：[中心高度, 看到多高, 最少看到多寬, 轉幾度]；e＝眼睛的高度（男女、臉型高矮不同都對得準）
const VIEW = { hit: (e) => [(e + 0.58) / 2, (e + 0.62) * 1.04, 0.6, 0.1], full: (e) => [(e + 0.19) / 2, (e + 0.19) * 1.06, 0.6, 0.1], hair: (e) => [e - 0.05, 0.6, 0.46, 0.35], face: (e) => [e - 0.03, 0.42, 0.36, 0.08], head: (e) => [e, 0.62, 0.44, 0.25], jersey: (e) => [e - 0.42, 0.86, 0.62, 0.1], arm: (e) => [e - 0.52, 0.84, 0.7, 0.35], leg: () => [0.3, 0.7, 0.5, 0.4] };

export function makeStage(host) {   // 中間那個人（商店試穿也用）：按住拖曳轉、滾輪或兩指拉近、點兩下還原。東西沒變就不重畫
  const r = safeRenderer(THREE, { antialias: true, alpha: true }), cv = r.domElement, note = trackUses(THREE, r); cv.className = 'lr-cv'; host.append(cv);
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.05, 20); lights(scene);
  let av = null, gen = 0, raf = 0, last = 0, part = 'full', turn = null, pose = 'idle', H = 1.33, yaw = 0, zoom = 1, dead = false, now = null; const pts = new Map(); let pinch = 0;
  const draw = (t) => {
    raf = 0; if (dead || !cv.isConnected || document.hidden) return;
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * r.getPixelRatio()) || cv.height !== Math.round(h * r.getPixelRatio())) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const V = (VIEW[part] || VIEW.full)(H), want = [V[0], Math.max(V[1], V[2] / cam.aspect) / zoom, (turn ?? V[3]) + yaw], k = now ? 1 - Math.exp(-Math.min(0.05, (t - last) / 1000 || 0.016) * 11) : 1; last = t;
    now = now ? now.map((v, i) => v + (want[i] - v) * k) : want;
    const d = now[1] / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(Math.sin(now[2]) * d, now[0] + d * 0.06, Math.cos(now[2]) * d); cam.lookAt(0, now[0], 0);
    if (av) syncReal(av); r.render(scene, cam);
    if (want.some((v, i) => Math.abs(v - now[i]) > 0.002)) ask(); else now = want;
  };
  const ask = () => { if (!raf && !dead) raf = requestAnimationFrame(draw); };
  cv.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); pinch = 0; });
  cv.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) yaw -= (e.clientX - p[0]) * 0.012; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = Math.max(0.7, Math.min(2.2, zoom * g / pinch)); pinch = g; } ask(); });
  const up = (e) => { pts.delete(e.pointerId); pinch = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', () => { yaw = 0; zoom = 1; ask(); });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.7, Math.min(2.2, zoom * Math.exp(-e.deltaY * 0.0012))); ask(); }, { passive: false });
  const ro = new ResizeObserver(ask); ro.observe(cv);
  return {
    pose(k) { if (k === pose) return; pose = k; if (av) applyStaticPose(av, PREVIEW_POSES[k], av._h); ask(); },   // 站姿：手微微張開不會插進褲子；選慣用手時擺扣球
    look(p, t = null) { if (p !== part || t !== turn) { part = p; turn = t; yaw = 0; zoom = 1; } ask(); },   // t：固定從哪邊看（染髮轉到看得出來的角度）
    wear(D) { const n = ++gen; return Promise.all([preloadAvatars(D.L.sex), preloadReal(D.L.sex)]).then(async () => { if (n !== gen) return; const look = T.lookOf(D), kit = T.kitArg(D.kit); await readyShoe(look, kit); if (n !== gen || dead) return; const a = makePlayer(look, kit); a._h = D.L.hand; applyStaticPose(a, PREVIEW_POSES[pose], a._h); await realReadyOf(a); if (!av && n === gen && !dead) await lane(() => warmDraw(r, scene, cam, a.g));   /* 12-29 剛打開的第一個人：在背景準備好才放上去（以前停 2 秒）；換裝照舊馬上換 */ if (n !== gen || dead) { note(a.g); dropPlayer(a); return; } if (av) { note(av.g); scene.remove(av.g); dropPlayer(av); } av = a; applyStaticPose(a, PREVIEW_POSES[pose], a._h); scene.add(a.g); syncReal(a); a.g.updateMatrixWorld(true); H = eyeAt(a).y; host.dataset.on = ''; ask(); realFontsOf(a).then(ask); }).catch((e) => console.warn('[造型間] 人物載入失敗', e)); },   // 載好才換上，中間不會空一下
    ask, get av() { return av; }, view: () => ({ part, now, H }),
    dispose() { dead = true; gen++; cancelAnimationFrame(raf); ro.disconnect(); if (av) { note(av.g); dropPlayer(av); av = null; } r._forget(); r.dispose(); r.forceContextLoss(); cv.remove(); delete host.dataset.on; },
  };
}

let cssP = null;
const loadCss = () => cssP ||= new Promise((res) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/look-room.css?v=1230'; l.onload = l.onerror = () => res(); document.head.append(l); setTimeout(res, 2500); });
let syncT = 0;
const syncAccount = (bad) => { clearTimeout(syncT); syncT = setTimeout(async () => { try { await (await import('./account-flow.js')).syncAppearance(); } catch (x) { bad?.(x); } }, 300); };

let opening = false;
// → 建立角色時回傳 Promise（按了「開始遊戲」才完成）；平常打開直接回傳
export async function openLookRoom({ create = false, at = null } = {}) {
  if (!document.getElementById('lobby-shell') || opening) return false;
  let d = document.getElementById('equip-panel'); if (d?.open) return false;
  opening = true;
  try {
    if (!d) {
      d = document.createElement('dialog'); d.id = 'equip-panel'; d.setAttribute('aria-label', '造型');
      const b = (a, ic, t, cls = '') => `<button type="button" class="lr-bt ${cls}" data-a="${a}">${ic}<span>${t}</span></button>`;
      d.innerHTML = `<div class="lr-tools"><p class="lr-msg" role="status"></p>${b('undo', IC.undo, '復原')}${b('save', '', '儲存', 'go')}</div><button type="button" class="lr-x" hidden>關閉</button><div class="lr"><div class="lr-dots"></div><section class="lr-l"></section><div class="lr-st" aria-label="你的角色"></div><img class="lr-ball" alt="" hidden><button type="button" class="lr-bt lr-full" data-a="full">${IC.back}<span>全身</span></button><section class="lr-r"></section></div><div class="eqx-pop" hidden></div><div class="lr-ask" hidden></div>`;
    }
    const P = await import('./progress.js'); await loadCss();
    await Promise.race([diskLoad(), new Promise((r) => setTimeout(r, 400))]);   // 先拿裝置上存的小圖，最多等 0.4 秒
    d.toggleAttribute('data-create', create); if (!d.isConnected) document.body.append(d);
    await new Promise((r) => setTimeout(r, 0)); { const h = d.querySelector('.k-h h2'); if (h) h.textContent = create ? '建立角色' : '造型'; }   // 標題列是大廳外框加的（js/lobby-kit.js），等它加好
    return await run(d, P, create, at);
  } finally { opening = false; }
}

async function run(d, P, create, at) {
  const $q = (s) => d.querySelector(s), touch = document.documentElement.classList.contains('m-touch');
  let prog = P.cachedProgress() || {}, team, tab = at?.[0] || null, sub = at?.[1] || null, undo = [], stop = null, popK = null, popPg = 0, more = !create, msgT = 0;
  let base = T.readDraft(myBall(), P.myWheel()), D = T.copy(base);
  if (create) { T.setWhole(D, D.L.sex ? 4 : 0); }
  const dirty = () => create || !T.same(D, base);
  const say = (t, bad) => { const m = $q('.lr-msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad); clearTimeout(msgT); if (t && !bad) msgT = setTimeout(() => { m.textContent = ''; }, 1800); };
  const stage = makeStage($q('.lr-st'));
  const change = (fn) => { const was = T.copy(D); fn(D); if (T.same(was, D)) return; undo.push(was); if (undo.length > 40) undo.shift(); if (!T.same([was.L, was.eq, was.kit], [D.L, D.eq, D.kit])) stage.wear(D); draw(); };

  // 染髮：髮尾免費，其他三種在商店賣（使用者 12-25「照這樣做」）。沒買也能先染在身上看，按儲存才問要不要買；商店還沒開就不出現
  const sells = () => !create && (shopOpen() || (TEST_SITE && signedIn())), unpaid = () => [D.L, D.O].find((l) => l && !canWear('dye', l.dye));

  // ---------- 每一類有哪些選項 ----------
  const L = () => D.L, off = (k, v) => { const o = T.takesOff(D, k, v); return o.length ? `換掉${OFF_NAME[o[0]]}` : ''; };
  function items(k) {
    const l = L(), bare = (at, more, eq, kit) => spec(at, l, more, eq, kit, true);
    if (SWATCH[k]) return SWATCH[k].map((name, v) => ({ v, name, color: k === 'dyeColor' ? REAL_OPTIONS.hairColor[v] : REAL_OPTIONS[k][v] || REAL_OPTIONS.hairColor[l.hairColor], on: l[k] === v && (k !== 'dyeColor' || l.dye > 0), lock: k === 'sockColor' && !l.sock ? '沒穿襪子' : k === 'dyeColor' && !dyeOk(l.sex, l.hair, l.dye) ? '還沒染' : '' }));
    if (k === 'hair') return hairList(l.sex).map(([name, v]) => ({ v, name: short(name), on: l.hair === v, shot: spec('hair', l, { hair: v, hairColor: l.hairColor, dye: l.dye, dyeColor: l.dyeColor }) }));
    if (k === 'dye') return DYE.map((name, v) => ({ v, name: v === 1 && dyeTop(l.sex, l.hair) ? '頭頂' : name, none: !v, on: v ? l.dye === v : !dyeOk(l.sex, l.hair, l.dye), shot: v && specDye(l, { hair: l.hair, hairColor: l.hairColor, dye: v, dyeColor: dyeCol(l) }), price: canWear('dye', v) ? 0 : SHOP['dye' + v].price })).filter((x) => !x.v || (dyeOk(l.sex, l.hair, x.v) && (!x.price || sells())));
    if (k === 'face') return faceList(l.sex).map(([name, v]) => ({ v, name, on: l.face === v, shot: spec('face', l, { face: v }) }));
    if (k === 'eye') return eyeList().map(([name, v]) => ({ v, name, on: l.eye === v, shot: bare('eyes', { eye: v, eyeColor: l.eyeColor }) }));
    if (k === 'brow') return browList().map(([name, v]) => ({ v, name, on: l.brow === v, shot: bare('eyes', { brow: v, browColor: l.browColor || l.hairColor + 1 }) }));
    if (k === 'mark') return REAL_OPTIONS.mark.map((name, v) => ({ v, name, on: l.mark === v, shot: bare('near', { mark: v }) }));
    if (k === 'hand') return REAL_OPTIONS.hand.map((name, v) => ({ v, name, on: l.hand === v, big: v ? '左' : '右' }));
    if (k === 'knee') return KNEE.map((name, v) => ({ v, name, on: l.knee === v, none: !v, shot: v && bare('knee', { knee: v }) }));
    if (k === 'sock') return REAL_OPTIONS.sock.map((name, v) => ({ v, name, on: l.sock === v, none: !v, shot: v && bare('sock', { sock: v, sockColor: l.sockColor }) }));
    if (k === 'top') return [{ v: 0, name: '不戴', none: 1, on: !HEAD_ONE.some((s) => D.eq[s]) }, ...['hat', 'band', 'deco', ...(weekGot(1) ? ['phones'] : [])].flatMap((s) => EQ[s].map((name, v) => v && name && canWear(s, v) && { k: s, v, name, on: D.eq[s] === v, shot: spec('top', l, { hair: l.hair, hairColor: l.hairColor }, { [s]: v }) }).filter(Boolean))];
    if (k === 'kit') {
      const own = readOwnTee(), tees = weekGot(7) ? LIMITED_TEES.map((t, n) => ({ v: 200 + n, name: t.text, on: D.kit.t === 'tee' && D.kit.n === n, shot: bare('torso', {}, {}, { tee: n }) })).filter((x, n) => own < 0 || n === own) : [];
      if (ownsCupTee()) tees.unshift({ v: 200 + TEE_CUP, name: '2027', on: D.kit.t === 'tee' && D.kit.n === TEE_CUP, shot: bare('torso', {}, {}, { tee: TEE_CUP }) });   // 12-31 盃賽獎品
      return [...BASIC_JERSEYS.map((b, v) => ({ v, name: KIT_CUT(v), on: D.kit.t === b.kit && l.top === b.top, warn: off('kit', b.top), shot: bare('torso', { top: b.top }, {}, b.kit) })), ...tees,
        ...(team?.jerseys || []).map((c, n) => { const j = decodeJersey(c); return j && { v: 10 + n, name: `球隊 ${n + 1}`, on: D.kit.t === 'team' && D.kit.c === c, warn: off('kit', [1, 2, 3, 0][j.cut]), shot: bare('torso', {}, {}, { design: c }) }; }).filter(Boolean)];
    }
    if (k === 'ball') { const own = prog.balls || ['classic']; return Object.entries(BALLS).map(([v, b]) => ({ v, name: b.name, pic: b.img, cls: 'ball', on: D.ball === v, lock: TEST_SITE || own.includes(v) ? '' : b.from })); }
    if (k === 'spray') return Object.entries(SPRAYS).map(([key, s]) => ({ v: 'sp' + key, name: s.name, pic: sprayPic(key), cls: 'ball', emo: 1, on: D.wheel.includes('sp' + key), lock: ownedSprays().includes(key) ? '' : s.from }));
    if (k === 'emo') return Object.entries(P.EMOTES).filter(([v, e]) => !e.mail || P.emoteUnlocked(v, prog)).map(([v, e]) => ({ v, name: e.name, icon: emoIcon(v), emo: 1, on: D.wheel.includes(v), lock: P.emoteUnlocked(v, prog) ? '' : e.lv ? `Lv${e.lv}` : e.ach ? P.ACHIEVEMENTS[e.ach].name : '' }));
    const arm = { sleeve: 1, elbow: 1, wrist: 1 }[k] && T.armOff(D);   // 其他都是配件
    return EQ[k].map((name, v) => ({ v, name, on: (D.eq[k] | 0) === v, none: !v && k !== 'shoe', lock: arm && v ? '長袖不能戴' : '', warn: v ? off(k, v) : '', shot: (v || k === 'shoe') && bare(k === 'glasses' ? 'near' : k, k === 'shoe' ? { sock: l.sock, sockColor: l.sockColor } : {}, { [k]: v }) })).filter((x) => canWear(k, x.v));   // 商店賣的：買過才看得到
  }
  const sprayPic = (k) => (openLookRoom._spr ||= {})[k] ||= drawSpray(k, 128).toDataURL();
  function pick(k, v) {
    if (k === 'kit') {
      if (v < BASIC_JERSEYS.length) return change((x) => T.setKit(x, { t: BASIC_JERSEYS[v].kit }, BASIC_JERSEYS[v].top));
      if (v >= 200) { if (v !== 200 + TEE_CUP && readOwnTee() < 0) return import('./login-week.js').then((W) => W.pickTee(v - 200)).catch(() => {}); return change((x) => T.setKit(x, { t: 'tee', n: v - 200 })); }
      return change((x) => T.setKit(x, { t: 'team', i: v - 10, c: team.jerseys[v - 10] }));
    }
    if (k === 'ball') return change((x) => { x.ball = v; });
    if (EQ[k] || k === 'top') return change((x) => T.setEq(x, k, v));
    if (k === 'dye') return change((x) => { x.L.dyeColor = dyeCol(x.L); T.setPart(x, k, v); });
    change((x) => T.setPart(x, k, v));
  }

  // ---------- 畫面 ----------
  const nameOf = (list, v) => (list.find((x) => x[1] === v) || [''])[0];
  function brief(k) {   // 全身畫面那 8 格底下的小字
    const l = L(), e = D.eq, first = (ks) => { const s = ks.find((x) => e[x]); return s ? EQ[s][e[s]] : '沒有'; };
    return { hair: () => short(nameOf(hairList(l.sex), l.hair)), face: () => nameOf(faceList(l.sex), l.face), head: () => first(['hat', 'band', 'deco', 'phones', 'glasses', 'neck']), arm: () => first(['sleeve', 'elbow', 'wrist', 'tape']), leg: () => EQ.shoe[e.shoe | 0], ball: () => BALLS[D.ball]?.name || '', emo: () => `${D.wheel.filter(Boolean).length} 個`,
      jersey: () => `${D.kit.t === 'team' ? '球隊' : D.kit.t === 'tee' ? '限量' : D.kit.t === 'blue' ? '藍白' : '橘色'} ${l.num}` }[k]();
  }
  const cols = (n) => (n === 5 ? 5 : n < 9 ? 4 : n < 11 ? 5 : 6);
  const card = (it, k) => { const u = it.pic || shotUrl(it.shot); return `<button type="button" class="lr-c${it.on ? ' on' : ''}${it.cls ? ' ' + it.cls : ''}" data-k="${it.k || k}" data-v="${it.v}"${it.lock ? ' disabled' : ''} aria-pressed="${!!it.on}"${it.shot && !u ? ' data-shot' : ''}>${it.color ? `<i class="sw" style="background:${it.color}"></i>` : it.icon ? `<i class="ic">${it.icon}</i>` : it.big ? `<i class="tx">${it.big}</i>` : it.none ? `<i class="ic no">${IC.none}</i>` : `<img alt=""${u ? ` src="${u}"` : ' hidden'}>`}${it.lock ? `<em class="lk">${IC.lock}${esc(it.lock)}</em>` : it.price ? `<em>${svg('coin')}${it.price}</em>` : it.warn && !it.on ? `<em>${esc(it.warn)}</em>` : ''}<b>${esc(it.name)}</b></button>`; };
  function draw() {
    stop?.(); stop = null; popShow(null);
    d.dataset.view = tab ? 'part' : 'full'; d.dataset.part = tab || ''; d.dataset.eq = tab === 'emo' ? 'spray' : tab || 'full'; d.toggleAttribute('data-more', more);
    const l = L(), left = $q('.lr-l'), right = $q('.lr-r'), P1 = PARTS.find(([k]) => k === tab);
    if (!P1) {
      const sex = `<div class="lr-sex">${[1, 0].map((s) => `<button type="button" class="lr-chip" data-sex="${s}" aria-pressed="${l.sex === s}">${s ? '女生' : '男生'}</button>`).join('')}</div>`;
      const parts = (a, b) => `<div class="lr-parts">${PARTS.slice(a, b).map(([k, n]) => `<button type="button" class="lr-p" data-tab="${k}">${IC[k]}<span><b>${n}</b><small>${esc(brief(k))}</small></span></button>`).join('')}</div>`;
      left.innerHTML = sex + (more ? parts(0, 4) : `<div class="lr-sets">${LOOK_SETS.map((s, i) => s.look.sex === l.sex ? `<button type="button" class="lr-c set${T.setNowOf(D) === i ? ' on' : ''}" data-set="${i}"><img src="${setImg(s)}" alt=""><b>${s.name}</b></button>` : '').join('')}</div>`);
      right.innerHTML = more ? `<div class="lr-sex"><button type="button" class="lr-chip" data-a="rand">${IC.rand}<span>隨機</span></button></div>${parts(4)}` : `<div class="lr-new"><button type="button" class="lr-bt go" data-a="save"><span>開始遊戲</span></button><button type="button" class="lr-bt" data-a="more"><span>自己改</span></button></div>`;
    } else {
      const subs = P1[2]; if (!subs.some(([k]) => k === sub)) sub = subs[0][0];
      const keep = right.dataset.k === sub ? $q('.lr-g')?.scrollTop || 0 : 0; right.dataset.k = sub; left.textContent = '';
      const list = sub === 'num' ? null : items(sub);
      right.innerHTML = `${subs.length > 1 ? `<nav class="lr-subs">${subs.map(([k, n]) => `<button type="button" class="lr-chip" data-sub="${k}" aria-pressed="${k === sub}">${n}</button>`).join('')}</nav>` : ''}${list ? `<div class="lr-g" style="--c:${cols(list.length)};--n:${Math.max(sub === 'ball' || list.length < 6 ? 1 : 2, Math.min(3, Math.ceil(list.length / cols(list.length))))}">${list.map((it) => card(it, sub)).join('')}</div>` : `<div class="lr-num"><b>${l.num}</b><div>${[1, 2, 3, 4, 5, 6, 7, 8, 9, '清除', 0, '退一格'].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div></div>`}`;
      const g = $q('.lr-g');
      if (g) { g.scrollTop = keep; if (!keep) g.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); const by = new Map(list.map((it) => [`${it.k || sub}|${it.v}`, it.shot])); stop = lazyShots(g, (el) => by.get(`${el.dataset.k}|${el.dataset.v}`)); }
    }
    const b = $q('.lr-ball'); b.hidden = tab !== 'ball'; if (tab === 'ball') b.src = BALLS[D.ball].img;
    const ub = d.querySelector('[data-a=undo]'); ub.disabled = !undo.length; ub.dataset.why = '沒有可以復原的'; const sv = d.querySelector('.lr-tools [data-a=save]'); sv.disabled = !dirty(); sv.dataset.why = '還沒有改東西'; sv.firstElementChild.textContent = '儲存';
    const hit = tab === 'arm' && sub === 'hand'; stage.pose(hit ? 'spikeHit' : 'idle'); stage.look(hit ? 'hit' : sub === 'num' || tab === 'jersey' ? 'jersey' : tab || 'full', tab === 'hair' && (sub === 'dye' || sub === 'dyeColor') && dyeOk(l.sex, l.hair, l.dye) ? dyeYaw(l.sex, l.hair, l.dye) : null);
  }

  // ---------- 炫技輪盤：先點技能，再選放哪一格（8 格＝兩頁，按 T、滾輪或點中間換頁） ----------
  const pop = $q('.eqx-pop');
  function popShow(k, pg = 0) {
    popK = k; popPg = pg; pop.hidden = !k; if (!k) { pop.textContent = ''; return; }
    const w = D.wheel, nm = (x) => esc(P.wheelInfo(x).name), pic = (x) => { const s = P.sprayOfWheel(x); return s ? `<img src="${sprayPic(s)}" alt="">` : emoIcon(x); };
    pop.innerHTML = `<div class="eqx-popbox" role="group" aria-label="炫技輪盤"><p>${P.sprayOfWheel(k) ? '' : emoIcon(k)}<b>${nm(k)}</b><span>放到哪一格</span></p><div class="eqx-wh">${WHEEL_RING}${[0, 1, 2, 3].map((i) => { const n = pg * 4 + i, x = w[n], me = x === k; return `<button type="button" class="eqx-ws s${i}${me ? ' me' : ''}${x ? '' : ' no'}" data-ws="${n}"${x ? ` aria-label="${nm(x)}"` : ''}><span>${x ? `${pic(x)}${P.sprayOfWheel(x) ? '' : `<b>${nm(x)}</b>`}${me ? '<small>拿掉</small>' : ''}` : '<b>空</b>'}</span></button>`; }).join('')}<button type="button" class="eqx-pg" data-pg aria-label="換頁">${touch ? '' : WHEEL_MOUSE}<b>${pg + 1}/2</b>${touch ? '<small>換頁</small>' : ''}</button></div></div>`;
  }
  const popFlip = () => popShow(popK, 1 - popPg);

  // ---------- 儲存、離開 ----------
  let done = null; const finished = new Promise((r) => { done = r; });
  let answer = null, paying = false;
  const hush = (q = 'stay') => { askBox.hidden = true; const f = answer; answer = null; f?.(q); return !!f; };   // 關掉詢問；正在問要不要買的話，把答案交回去
  async function payDye() {   // 身上有沒買的染髮：買、不染、或回去繼續改。回傳 true＝可以存了
    for (let l; (l = unpaid());) {
      const id = 'dye' + l.dye, sex = l.sex, wash = () => change((x) => { for (const y of [x.L, x.O]) if (y && y.sex === sex) y.dye = y.dyeColor = 0; });
      if (!sells() || !dyeOk(sex, l.hair, l.dye)) { wash(); continue; }   // 看不出來的不叫他買
      const M = await import('./shop.js'), S = await M.shopState(), it = S.items.find((x) => x.id === id); if (!d.open) return false; if (!it) throw new Error('這件現在沒有賣');
      const less = it.price - S.coins, got = new Promise((r) => { answer = r; });
      ask(SHOP[id].name, [less > 0 ? ['', `還差 ${less} 金幣`] : ['buy', `確定花 ${it.price} 金幣`, 1], ['wash', '不染'], ['stay', '繼續改']]);
      const q = await got; if (q === 'wash') { wash(); continue; } if (q !== 'buy') return false;
      say('購買中…'); try { await M.shopBuy(id, it.price); } catch (e) { await M.shopState().catch(() => {}); if (!ownsShop(id)) throw e; }   // 斷線時不知道有沒有買到：重讀一次
      if (!d.open) return false;
    }
    return true;
  }
  async function save() {
    if (paying) return false; say('');
    if (unpaid()) { paying = true; try { if (!(await payDye())) return false; } catch (e) { say(e?.message || '沒有買成，請再試一次', true); return false; } finally { paying = false; } }
    const was = base, now = T.copy(D);
    T.writeDraft(now); base = now;
    if (now.ball !== was.ball) { setMyBall(now.ball); if (!TEST_SITE) P.weekApi('ball', now.ball).catch((x) => say(x?.message || '換球失敗', true)); }
    if (!T.same(now.wheel, was.wheel)) P.setWheel(now.wheel).catch((x) => say(x?.message || '輪盤存檔失敗', true));
    const idx = (k) => (k.t === 'team' ? k.i : -1); if (idx(now.kit) !== idx(was.kit) && team) P.teamApi('wear', idx(now.kit)).catch((x) => say(x?.message || '球衣存到帳號失敗', true));
    if (create) { const sv = [...d.querySelectorAll('[data-a=save]')]; sv.forEach((b) => { b.disabled = true; }); try { await (await import('./account-flow.js')).syncAppearance(); } catch (x) { sv.forEach((b) => { b.disabled = false; }); base = was; say(x?.message || '儲存失敗，請再按一次', true); return false; } return true; }
    syncAccount((x) => say(x?.message || '存到帳號失敗，稍後會再同步', true)); draw(); say('已儲存'); return true;
  }
  const askBox = $q('.lr-ask'); let after = null;
  const ask = (text, btns) => { askBox.innerHTML = `<div role="alertdialog" aria-label="${text}"><b>${text}</b><p>${btns.map(([a, t, go]) => `<button type="button" class="lr-bt${go ? ' go' : ''}" data-q="${a}"${a ? '' : ' disabled'}><span>${t}</span></button>`).join('')}</p></div>`; askBox.hidden = false; askBox.querySelector('.go')?.focus(); };
  const leave = () => { base = T.copy(D); d.close(); const f = after; after = null; f?.(); };
  // 大廳的外框（js/lobby-kit.js）關面板、換到別的面板之前會先問這兩個
  d._dirty = () => d.open && !create && dirty(); d._ask = (next = null) => { hush(); after = next; ask('還沒儲存', [['save', '儲存', 1], ['drop', '不要儲存'], ['stay', '繼續改']]); };

  d.onclick = async (e) => {
    if (e.target === pop) { popShow(null); return; } if (e.target === askBox) { hush(); after = null; return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return; const s = b.dataset;
    if (s.q) { if (hush(s.q)) return;
      if (s.q === 'save') { if (await save()) leave(); else after = null; } else if (s.q === 'drop') leave(); else if (s.q === 'stay') after = null; return; }
    if (b.classList.contains('lr-x')) { if (d._dirty()) d._ask(); else d.close(); return; }
    if (s.a === 'undo') { const was = undo.pop(); if (was) { const re = !T.same([was.L, was.eq, was.kit], [D.L, D.eq, D.kit]); D = was; if (re) stage.wear(D); draw(); } return; }
    if (s.a === 'rand') return change((x) => T.random(x));
    if (s.a === 'save') { if (await save() && create) { d.close(); done(true); } return; }
    if (s.a === 'full') { tab = null; draw(); return; } if (s.a === 'more') { more = true; draw(); return; }
    if (s.tab) { tab = s.tab; sub = null; draw(); return; } if (s.sub) { sub = s.sub; draw(); return; }
    if (s.sex) return change((x) => { if (create) T.setWhole(x, +s.sex ? 4 : 0); else T.setSex(x, +s.sex); }); if (s.set) return change((x) => T.setWhole(x, +s.set));
    if (s.n) return change((x) => { const t = String(x.L.num), n = s.n; T.setPart(x, 'num', +(n === '清除' ? '0' : n === '退一格' ? (t.length > 1 ? t.slice(0, -1) : '0') : t === '0' ? n : (t + n).slice(-2))); });
    if ('pg' in s) return popFlip();
    if (s.ws && popK) { const k = popK, n = +s.ws; let bad = false; change((x) => { const w = x.wheel, at = w.indexOf(k); if (at === n) { w[n] = null; if (!w.some(Boolean)) { w[n] = k; bad = true; } } else { if (at >= 0) w[at] = w[n]; w[n] = k; } }); popShow(null); if (bad) say('輪盤至少要放 1 個', true); return; }
    if (s.k) { if (s.k === 'emo' || s.k === 'spray') { const at = D.wheel.indexOf(s.v), free = D.wheel.findIndex((x) => !x); popShow(s.v, (at >= 0 ? at : Math.max(0, free)) > 3 ? 1 : 0); } else pick(s.k, s.k === 'ball' ? s.v : +s.v); }
  };
  d.onkeydown = (e) => {
    if (e.code === 'KeyT' && popK && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); popFlip(); }
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) && !e.shiftKey) { e.preventDefault(); $q('[data-a=undo]').click(); }
  };
  let rolled = 0; pop.onwheel = (e) => { if (!popK || !e.deltaY) return; e.preventDefault(); if (performance.now() - rolled < 220) return; rolled = performance.now(); popFlip(); };
  d.oncancel = (e) => {   // Esc：先關輪盤、詢問、回全身，最後才是離開
    if (e.target !== d) return;
    if (popK) { e.preventDefault(); popShow(null); } else if (!askBox.hidden) { e.preventDefault(); hush(); after = null; } else if (tab) { e.preventDefault(); tab = null; draw(); } else if (create) e.preventDefault(); else if (d._dirty()) { e.preventDefault(); d._ask(); }
  };
  const bought = () => { if (d.open && !popK && askBox.hidden) draw(); }; addEventListener('vb-shop-own', bought);   // 商店買到、帳號帶回來：馬上看得到
  d.addEventListener('close', () => { removeEventListener('vb-shop-own', bought); stop?.(); stage.dispose(); d._dirty = d._ask = null; d.onclick = d.onkeydown = d.oncancel = null; hush(); popShow(null); clearTimeout(msgT); say(''); $q('.lr-l').textContent = ''; $q('.lr-r').textContent = ''; delete window.__lr; done(false); }, { once: true });
  window.__lr = { get D() { return D; }, stage, dirty };

  draw(); d.showModal(); stage.wear(D);
  if (create) return finished;
  (async () => {   // 帳號裡的進度、球隊球衣：先畫出來，拿到再補
    prog = (await P.loadProgress().catch(() => null)) || prog;
    try { team = await P.teamApi('mine'); } catch { team = null; }
    const w = readTeamWear(), now = w && team?.jerseys?.[w.idx];
    if (w && now !== w.code) { wearTeamJersey(now ? w.idx : -1, now); const fix = (x) => { if (x.kit.t === 'team' && x.kit.c === w.code) T.setKit(x, now ? { t: 'team', i: w.idx, c: now } : { t: 'orange' }, x.L.top); }; fix(base); fix(D); if (d.open) stage.wear(D); }   // 球隊改了那件、或已經不在那隊
    if (d.open && !popK && askBox.hidden) draw();
  })();
  return true;
}
