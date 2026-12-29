import * as THREE from 'three';
import { decodeLook, preloadAvatars } from './avatar-toy.js';
import { normReal } from './real-look.js';
import { makePlayer, readyShoe, syncReal, realReadyOf, realFontsOf, preloadReal, dropPlayer } from './avatar-real.js';   // 2026-11-24 起畫面上都是新角色（看不見的公仔骨架＋新角色跟著它）
import { readLook, myLookCode, lobbyKit } from './appearance.js';
import { uiIcon } from './ui-icons.js';
import { artIcon } from './art-icons.js';
import { safeRenderer, idleRenderer, trackUses } from './gl-safe.js';

// 造型間（js/look-room.js）：捏臉、球衣、配件、球鞋、排球、炫技都在同一個畫面
export const openEquipPanel = () => import('./look-room.js').then((m) => m.openLookRoom());
// 新玩家第一次建立角色也是同一個畫面，按了「開始遊戲」才完成
export const editAppearance = (mode = 'edit') => import('./look-room.js').then((m) => m.openLookRoom({ create: mode === 'create' }));
const editing = () => !!document.querySelector('#equip-panel[open]');

let previewQ = Promise.resolve();
export function preview(img, code = myLookCode(), opt = {}) {   // opt：ang＝轉幾度（弧度）、w／h＝圖片大小
  previewQ = previewQ.then(() => previewNow(img, code, opt)).catch((e) => console.warn('[角色預覽]', e));
  return previewQ;
}
// 預覽畫面的燈：跟建角色畫面一樣（AgX＋柔和燈）。新角色材質本身有補亮（REAL_LIGHT，給較暗的球館用），用原本的強燈會過曝成一片白
const toneOf = (r) => { r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.05; };
// 12-11 iPad 顯示記憶體：畫小圖的 renderer 用到才建、閒置 8 秒釋放；建失敗不會在畫面還回來時丟錯（js/gl-safe.js）
const smallR = (size, alpha = false) => idleRenderer(() => { const r = safeRenderer(THREE, { antialias: true, preserveDrawingBuffer: true, alpha }); if (size) r.setSize(size, size); r.outputColorSpace = THREE.SRGBColorSpace; toneOf(r); r._note = trackUses(THREE, r); return r; });
const PREVIEW_R = smallR(0, true);   // 12-19 預覽可以透明底（opt.bg='clear'，個人檔案站在色帶上）
function previewLights(scene) {
  scene.add(new THREE.HemisphereLight('#FFF6EA', '#A98458', 1.5));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.3); sun.position.set(2.5, 6, 4); scene.add(sun);
  const fill = new THREE.DirectionalLight('#FFE6CC', 0.8); fill.position.set(-3, 2, 3); scene.add(fill);
}
const previewNow = (img, code, opt) => PREVIEW_R.use((getR) => previewDraw(img, code, opt, getR));
/* 12-28 比賽中補拍隊友頭像（小地圖、Tab 看板）會停一下：新開的畫面第一次畫要編譯著色程式、送貼圖，直接畫的話整個遊戲停著等（慢 4 倍模擬停 1.1 秒）
   → 先交給顯示卡在背景編譯，貼圖一張一張送，都好了才畫。最多等 4 秒（畫面被收回時永遠不會好），等不到就照以前直接畫。
   每張會晚約 1 秒才好，所以只有比賽中（opt.soft）這樣做；大廳、排行榜照舊 */
async function warmDraw(r, scene, camera) {
  const t0 = performance.now(), rest = () => new Promise((ok) => setTimeout(ok, 16)), tex = new Set();
  try {
    const L = []; scene.traverseVisible((o) => { if (o.material) L.push(o); });   // 只準備看得到的
    for (const o of L) { const t = performance.now(); r.compile({ traverse: (f) => f(o), traverseVisible() {} }, camera, scene); if (performance.now() - t > 3) await rest(); }   // 一件一件交出去，中間讓遊戲先畫
    L.forEach((o) => { for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture && m[k].image) tex.add(m[k]); });
    for (const x of tex) { await rest(); r.initTexture(x); }
    while (performance.now() - t0 < 4000 && !r.info.programs.every((p) => p.isReady())) await rest();
    for (const p of r.info.programs) { if (!p.isReady()) break; const t = performance.now(); p.getUniforms(); p.getAttributes(); if (performance.now() - t > 4) await rest(); }
  } catch (e) { /* 照以前直接畫 */ }
}
// 畫完馬上取圖，程式會停著等顯示卡畫好（上面那種模擬 0.2 秒）→ 先等顯示卡說好了再取；最多等 1 秒
async function drawn(r) {
  try {
    const gl = r.getContext(), s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    for (const t = performance.now(); performance.now() - t < 1000 && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED;) await new Promise((ok) => setTimeout(ok, 16));
    gl.deleteSync(s);
  } catch (e) { /* 照以前直接取 */ }
}
async function previewDraw(img, code, opt, getR) {
  if (!img.isConnected && !opt.offscreen) return;
  const look = decodeLook(code), sex = look.sex === 1 ? 1 : 0; await Promise.all([preloadAvatars(sex), preloadReal(sex)]).catch(() => {});   // 12-29 只準備這個人的性別：以前男女兩份都建，慢手機多停一倍、多下載約 1.2 MB
  const kit = opt.jersey === undefined ? lobbyKit() : opt.jersey || 'orange'; if (!opt.head) await readyShoe(look, kit);   // 大頭照看不到鞋子
  const W = opt.w || 240, H = opt.h || 300;
  const previewR = getR();
  previewR.setSize(W, H);
  const scene = new THREE.Scene(); if (opt.bg === 'clear') previewR.setClearColor(0x000000, 0); else scene.background = new THREE.Color(opt.bg || '#0B362B');   /* Play One 風格：深綠底；clear＝透明 */
  previewLights(scene);
  const av = makePlayer(look, kit); av.g.rotation.y = opt.ang || 0; scene.add(av.g);   // 含裝備、穿著的球隊球衣
  syncReal(av); await realReadyOf(av); await realFontsOf(av); syncReal(av);
  const camera = new THREE.PerspectiveCamera(32, W / H, .05, 20);
  if (opt.head) {
    const target = av.real?.B?.head?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(0, 1.3, 0);
    target.y += 0.015;
    camera.position.set(target.x, target.y + 0.02, target.z + 0.52);
    camera.lookAt(target);
  }
  else if (opt.bust) {   // 12-24 新大廳隊伍畫面：腰以上，跟著頭的高度（高矮不同都在同一個位置）
    const y = (av.real?.B?.head?.getWorldPosition(new THREE.Vector3()).y || 1.3) - .2 + ([6, 8].includes(av.look?.eq?.deco) ? .1 : 0); camera.position.set(.3, y + .03, 1.5); camera.lookAt(0, y, 0);
  }
  else if (opt.tight) { camera.position.set(.25, 1.0, 2.65); camera.lookAt(0, .8, 0); } else { camera.position.set(.35, 1.0, 2.95); camera.lookAt(0, .78, 0); }   // tight＝裝備面板的大預覽；head＝天梯用大頭照
  if (opt.soft?.()) await warmDraw(previewR, scene, camera);
  previewR.render(scene, camera); if (opt.soft?.()) await drawn(previewR); img.src = previewR.domElement.toDataURL(); previewR._note(av.g); dropPlayer(av);
}

// 12-07 七天任務第 7 天領完跳出的「選一款限量 T 恤」：自己的角色穿上那一款，正面、背面各拍一張
export async function teeShots(n) {
  const { spec, shoot, diskLoad } = await import('./look-shot.js'), L = normReal(decodeLook(readLook()).real); await diskLoad();
  return [await shoot(spec('torso', L, L, {}, { tee: n })), await shoot(spec('torsoBack', L, L, {}, { tee: n }))];
}

// WEB-010 成就系統：左＝選中系列的詳情與每一階進度；右＝名字框（等級、成就點數、稱號）、分類分頁、系列清單（開房比賽才會累積）
// 12-10 使用者：成就系統改成「個人檔案」的一個分頁（js/public-profile.js）→ 底下「成就系統」鈕直接開自己個人檔案的成就分頁
export const ACH_COLS = '<div class="ach-cols"><section class="ach-detail"></section><section class="ach-right"><div class="ach-me"></div><nav class="ach-cats" role="tablist"></nav><div class="ach-series"></div></section></div>';
export async function openAchievementPanel() {
  if (!document.getElementById('lobby-shell') || editing()) return;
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
    d.querySelector('.ach-me').innerHTML = `<div class="ach-me-ic">${uiIcon('ball')}</div><div class="ach-me-tx"><b>${esc(nick)}</b><span>Lv${lv}・總成就點數 ${P.achPoints(got())} PT・已解鎖 ${got().length} / ${Object.keys(P.ACHIEVEMENTS).length}</span></div>${t ? `<span class="ach-badge">${esc(t.title)}</span>` : '<span class="ach-badge off">未套用稱號</span>'}`;
  };
  const drawCats = () => { d.querySelector('.ach-cats').innerHTML = P.ACH_CATS.map(([k, name]) => `<button type="button" role="tab" data-cat="${k}" aria-selected="${cat === k}">${name}${k === 'all' ? `（${P.ACH_SERIES.length}）` : ''}</button>`).join(''); };
  const drawList = () => {
    d.querySelector('.ach-series').innerHTML = P.ACH_SERIES.filter((S) => cat === 'all' || S.cat === cat).map((S) => {
      const pr = seriesPr(S); S = P.achVisible(S, pr.done > 0);
      return `<button type="button" class="ach-s${S.id === sel ? ' on' : ''}${pr.done === pr.total ? ' done' : ''}" data-s="${S.id}"><span class="ach-s-ic">${artIcon('ach', S.id)}</span><span class="ach-s-tx"><b>${esc(S.name)}</b><small>${esc(S.desc)}</small></span><span class="ach-s-b">${pr.badge}</span><span class="ach-s-ar">${S.id === sel ? '‹' : '›'}</span></button>`;
    }).join('');
  };
  const drawDetail = () => {
    const original = P.ACH_SERIES.find((x) => x.id === sel), pr = seriesPr(original), S = P.achVisible(original, pr.done > 0);
    const tiers = S.tiers.map((k, i) => {
      const t = tierPr(k), a = P.achVisible(P.ACHIEVEMENTS[k], t.ok), pct = t.ok ? 100 : Math.round((t.cur / t.need) * 100);
      const foot = P.ACHIEVEMENTS[k].hidden && !t.ok ? '' : t.ok ? '<div class="ach-t-done">✓ 已達成</div>' : other ? '<div class="ach-t-one">尚未達成</div>' : t.one ? '<div class="ach-t-one">一場比賽內達成就解鎖</div>' : `<div class="ach-t-pr"><span>進度：${t.cur} / ${t.need}</span><span>${pct}%</span></div><div class="ach-bar"><i style="width:${pct}%"></i></div>`;
      return `<div class="ach-t${t.ok ? ' ok' : ''}"><div class="ach-t-h"><span class="ach-t-n">${i + 1}</span><b>${esc(a.name)}</b>${a.title ? `<span class="ach-badge sm">稱號「${esc(a.title)}」</span>` : ''}</div><p>${esc(a.desc)}${k === 'tutorial' ? '' : `・${P.ACH_POINTS[k] || 0} PT`}</p>${foot}</div>`;
    }).join('');
    d.querySelector('.ach-detail').innerHTML = `<div class="ach-hero"><div class="ach-hero-ic">${artIcon('ach', S.id)}</div><h3>${esc(S.name)}</h3><p>${esc(S.desc)}</p><div class="ach-hero-pr"><span>項目總進度</span><b>${pr.pct}%</b></div><div class="ach-bar big"><i style="width:${pr.pct}%"></i></div></div><div class="ach-tiers-h"><span>階梯式成就進度（點右邊切換項目）</span><b>已達成 ${pr.done} / ${pr.total}</b></div><div class="ach-tiers">${tiers}</div>`;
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
  if (!document.getElementById('lobby-shell') || editing()) return;
  const { openTeamHub } = await import('./team-panel.js');
  return openTeamHub();
}
