// 進場載入畫面（積分賽、盃賽、自訂房間、練習共用）。12-24 使用者看過草圖「就照上面草圖做」：
//   背景＝這場要打的場地（空場照片，網子在正中間）、中間上方＝模式介紹、兩隊的小看板分左右、最下面一句提示＋百分比＋細進度線。「一般模式就不用顯示是誰了」→ 自訂房間、練習沒有看板
// 用法：const ml = await mountMatchLoading(容器, { map, mode, title, line: [字…], tips, teams: [[球員…], [球員…]] })；solo: true＝沒有看板
//   球員＝{ name, tier, rating, look（外觀代碼，不知道就先空著）, me（自己）, bot, id, dv（裝置） }。ml.progress(0~100, '文字')、ml.setLook、ml.setDevice、ml.setRoom、ml.note、ml.destroy()
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { decodeLook } from './avatar-toy.js';
import { makePlayer, readyShoe, syncReal, realReadyOf, preloadReal } from './avatar-real.js';
import { teamKit, readWornJersey } from './appearance.js';
import { safeRenderer } from './gl-safe.js';
import { devIcon, devKind } from './device-icon.js';   // 12-18 名條旁邊的裝置小圖示

// 尺寸都用 --u（容器高的 1%，畫面偏窄時照寬算）：手機轉向、視窗變形都不用重算
const CSS = `
.ml{position:absolute;inset:0;overflow:hidden;container-type:size;background:#0B1424;color:var(--u-cream);font-family:'Noto Sans TC','Microsoft JhengHei',sans-serif;font-weight:900;user-select:none;-webkit-user-select:none}
.ml *{box-sizing:border-box}.ml [hidden]{display:none!important}
.ml>*{--u:min(1cqh,.5625cqw);--sx:max(calc(var(--u)*5),2.6cqw,env(safe-area-inset-left),env(safe-area-inset-right))}
.ml-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .4s;animation:ml-zoom 16s ease-out both}.ml-pic.on{opacity:1}
@keyframes ml-zoom{to{transform:scale(1.06)}}
.ml-sh,.ml-l,.ml-r{position:absolute;inset:0}
.ml-sh{background:linear-gradient(180deg,rgba(8,14,28,.66),rgba(8,14,28,.12) 38%,rgba(8,14,28,.12) 66%,rgba(8,14,28,.82))}
.ml-l{background:linear-gradient(90deg,rgba(170,60,36,.8) 0,rgba(150,54,36,.42) 27%,transparent 44%);animation:ml-inl .5s var(--u-ease) both}
.ml-r{background:linear-gradient(270deg,rgba(12,100,93,.82) 0,rgba(14,96,90,.42) 27%,transparent 44%);animation:ml-inr .5s var(--u-ease) both}
.ml.solo .ml-sh{background:linear-gradient(90deg,rgba(8,14,28,.82),rgba(8,14,28,.25) 55%,rgba(8,14,28,.1)),linear-gradient(180deg,rgba(8,14,28,.35),transparent 40%,transparent 66%,rgba(8,14,28,.8))}
@keyframes ml-inl{from{transform:translateX(-50%);opacity:0}}@keyframes ml-inr{from{transform:translateX(50%);opacity:0}}
.ml-head{position:absolute;z-index:2;left:50%;top:max(calc(var(--u)*7),env(safe-area-inset-top));transform:translateX(-50%);text-align:center;white-space:nowrap;text-shadow:0 calc(var(--u)*.3) calc(var(--u)*1.6) rgba(0,0,0,.55);animation:ml-fade .4s .15s both}
@keyframes ml-fade{from{opacity:0}}
.ml-mode{display:block;font-size:calc(var(--u)*3);line-height:1.45;color:var(--u-sun)}
.ml-title{margin:0;font-size:calc(var(--u)*10);font-weight:900;line-height:1.15;color:var(--u-cream)}
.ml-line{margin:calc(var(--u)*.6) 0 0;font-size:calc(var(--u)*2.7);font-weight:700;line-height:1.45}.ml-line b{margin-left:.35em;font-weight:900;color:var(--u-sun)}.ml-line i{font-style:normal;margin:0 .5em}
.ml-note{margin:calc(var(--u)*1.6) 0 0;font-size:calc(var(--u)*2.4);font-weight:700;line-height:1.5}.ml-note:empty{display:none}
.ml.solo .ml-head{left:max(calc(var(--u)*8),5cqw,env(safe-area-inset-left));top:50%;transform:translateY(-58%);text-align:left}
.ml-team{--h:calc(var(--u)*15);--g:calc(var(--u)*1.8);position:absolute;z-index:1;top:0;bottom:calc(var(--u)*11);width:calc(var(--u)*58);display:flex;flex-direction:column;justify-content:center;gap:var(--g)}
.ml.six .ml-team{--h:calc(var(--u)*9.4);--g:calc(var(--u)*1.1);width:calc(var(--u)*46)}
.ml.four .ml-team{--h:calc(var(--u)*12);--g:calc(var(--u)*1.5)}
.ml-team.home{left:var(--sx)}.ml-team.away{right:var(--sx)}
.ml-team h3{margin:0 0 calc(var(--u)*.3);font-size:max(var(--u-f2),calc(var(--u)*2.7));font-weight:900;line-height:1.4}.ml-team.away h3{text-align:right}
.ml-plate{height:var(--h);display:flex;align-items:center;gap:calc(var(--h)*.18);padding:0 calc(var(--h)*.22) 0 calc(var(--h)*.14);background:rgba(12,20,42,.74);border-bottom:var(--u-line);border-radius:var(--u-r);animation:ml-inl .4s calc(.2s + var(--k)*.05s) var(--u-ease) both}
.ml-team.away .ml-plate{flex-direction:row-reverse;text-align:right;animation-name:ml-inr}
.ml-av{position:relative;flex:none;width:calc(var(--h)*.78);height:calc(var(--h)*.78);border-radius:50%;overflow:hidden;background:var(--u-clay);border:2px solid rgba(255,244,223,.35)}.ml-team.away .ml-av{background:var(--u-teal)}
.ml-av canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .25s}.ml-av canvas.on{opacity:1}
.ml-who{flex:1;min-width:0}
.ml-nm{display:block;overflow:hidden;font-size:max(var(--u-f2),calc(var(--h)*.31));line-height:1.32;white-space:nowrap}:is(.ml-nm,.ml-rk)>span{display:inline-block;transform-origin:left center}.ml-team.away :is(.ml-nm,.ml-rk)>span{transform-origin:right center}
.ml-rk{margin:0;font-size:max(var(--u-f1),calc(var(--h)*.24));font-weight:700;line-height:1.35;color:var(--u-sub);white-space:nowrap;overflow:hidden}.ml-rk span span+span{margin-left:.9em}
.ml-plate.me{border:var(--u-line-on)}.ml-plate.me .ml-av{border-color:var(--u-sun)}
.ml-foot{position:absolute;z-index:2;left:0;right:0;bottom:0;height:calc(var(--u)*9 + env(safe-area-inset-bottom)*.5);padding:0 var(--sx) calc(var(--u)*1 + env(safe-area-inset-bottom)*.5);display:flex;align-items:center;justify-content:space-between;gap:calc(var(--u)*4)}
.ml-stage{margin:0;min-width:0;font-size:max(var(--u-f2),calc(var(--u)*2.6));font-weight:700;white-space:nowrap;overflow:hidden;transition:opacity .3s}.ml-stage.off{opacity:0}
.ml-pct{flex:none;font:400 calc(var(--u)*4.4)/1 Anton,sans-serif}
.ml-track{position:absolute;z-index:2;left:0;right:0;bottom:0;height:calc(var(--u)*1);background:rgba(255,244,223,.2)}.ml-track i{display:block;height:100%;width:0;background:var(--u-sun);transition:width .15s linear}
/* 12-29 介面質感：顏色、角、線、最小的字用 css/ui-base.css；版面照 12-24 使用者選的草圖不動 */
/* 手機橫的：字和看板放大一級 */
@container (max-height:480px){
.ml-title{font-size:calc(var(--u)*11)}.ml-mode,.ml-line{font-size:calc(var(--u)*3.6)}.ml-note{font-size:calc(var(--u)*3.4)}.ml-team h3{font-size:calc(var(--u)*3.4)}.ml-stage{font-size:calc(var(--u)*3.5)}.ml-pct{font-size:calc(var(--u)*5.6)}
.ml-team,.ml.six .ml-team{width:calc(var(--u)*62);bottom:calc(var(--u)*10)}.ml-team{--h:calc(var(--u)*17);--g:calc(var(--u)*2)}.ml.six .ml-team{--h:calc(var(--u)*12.2);--g:calc(var(--u)*1)}.ml.four .ml-team{--h:calc(var(--u)*14.5);--g:calc(var(--u)*1.4)}
}
@media (prefers-reduced-motion:reduce){.ml *{animation:none!important}}
`;

const MAP_NAME = { arena: '體育館', beach: '沙灘', snow: '雪地', paddy: '稻田', gym: '' }, FUN_NAME = { none: '一般模式', dark: '關燈', cloth: '黑布', items: '道具' };
// 這場在哪裡打：進場前就算得出來。積分賽用房號抽，算法要跟 src/gym/game/03-z-map-scene.js 的 mapRoomPick／mapPicked 一模一樣（tests/verify-loading-gl.cjs 會比對）
const MAP_POOL = ['', 'beach'], MAP_POOL4 = ['snow', 'paddy'];   // 12-29 使用者：積分賽＝室內、沙灘；一般 4 對 4＝雪地、稻田
export function loadingMap(q) {
  const k = q.get('map'), indoor = q.has('practice') && !q.has('vsai') ? 'gym' : 'arena';
  if (Object.hasOwn(MAP_NAME, k)) return k;
  if (q.get('ranked') !== '1' || !q.get('room') || /^\d+$/.test(q.get('cup') || '')) return indoor;
  const pool = q.get('mode') === '4v4' ? MAP_POOL4 : MAP_POOL; let h = 2166136261; for (const ch of String(q.get('room'))) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return pool[(h >>> 0) % pool.length] || indoor;
}
// 自訂房間：房主選的場地、玩法（房間設定 { map, fun }）；加入別人的房間要連上才知道 → 先只寫「自訂房間」
export const roomLoading = (code, r) => { const fun = r?.fun || 'none', map = fun === 'none' && ['beach', 'snow', 'paddy'].includes(r?.map) ? r.map : 'arena'; return { map, mode: r ? '自訂房間' : '', title: r ? FUN_NAME[fun] || FUN_NAME.none : '自訂房間', line: [['房號', code], ...(r ? [MAP_NAME[map]] : [])] }; };
export const mapName = (k) => MAP_NAME[k] || '';

let cssDone = false;
// 2026-12-06 使用者：名條固定長度；放不下的（以前取的 9～12 字暱稱）把字壓窄塞進去，不截字
function squeezeName(s) { const p = s.parentElement; s.style.transform = ''; const room = p.clientWidth, w = s.offsetWidth; if (room && w > room) { s.style.transform = `scaleX(${room / w})`; s.style.marginRight = `${room - w}px`; if (getComputedStyle(p).textAlign === 'right') { s.style.marginRight = ''; s.style.marginLeft = `${room - w}px`; } } }
// 載入時輪播的操作提示（12-23 使用者「可以做」；規格 競品研究/規格_載入提示.md）：每句 20 字以內、只寫現在真的能做的操作、不加 emoji。
//   mode：ranked（積分、盃賽）／practice／room。電腦版的鍵名讀玩家現在設的鍵，沒綁鍵的那句不出現；手機版另一套（pointer: coarse，跟設定頁一樣）
//   道具鍵不放：進場前還不知道房主有沒有開娛樂模式
export function loadingTips(mode = 'practice', S = window.VBSettings, touch = matchMedia('(pointer: coarse)').matches) {
  let talkOn = false; try { talkOn = localStorage.getItem('vb.voice') === '1'; } catch (e) { /* 讀不到＝預設關 */ }   // 語音沒開時，講話鍵第一下是打開
  const V = S?.values || {}, K = (a) => (V.keys?.[a] ? S.keyName(V.keys[a]) : '');
  const when = ['接完就退開，看球舉起來再跑', '隊友一接到球，就去準備舉', '對面舉起來，就到網前等他跳'];   // 12-28 新手教學第 8 項：什麼時候做什麼
  if (touch) return [...when, ...(S?.setHelp === 2 ? ['跑到球下，按住舉球左右拖瞄準', '舉球按越久，舉得越遠'] : V.feel === false || S?.setHelp ? ['按住舉球鍵，點右邊淡色區換背舉'] : ['點一下舉球是快攻，按久變高球', '按舉球時往哪滑，球就往哪去']), '空中按住扣球鍵，停在金色放開', S?.spikeAim === 'drag' ? '按住扣球鍵時往哪滑，就往哪扣' : '按住扣球鍵時轉手機，選往哪扣', '發球時上下拖，調落點遠近', '搖桿推出圈外就會衝刺', '按撲救鍵時往哪滑，就往哪撲', '點一下扣球鍵起跳，空中再點就是吊球', '按住攔網鍵起跳，左右拖移動雙手',
    '設定裡可以調按鍵位置和大小', ...(V.gyroLook === false ? [] : ['開啟陀螺儀後，轉手機就能轉視角'])];
  const T = [[['sf'], (q) => `按住 ${q} 集氣，放開把球推出去`], [['oh'], (e) => `按住 ${e} 是背舉，往身後推`], K('atk') ? [['atk'], (k) => `空中按住 ${k}，停在金色放開`] : [[], () => '空中按住左鍵，停在金色放開'], [[], () => '發球按久一點拋得高，適合跳發'], [[], () => '拿著球轉滾輪，調發球遠近'],
    [['crouch'], (k) => `按住 ${k} 蹲下，接重扣比較穩`], [['shift', 'v'], (a, b) => `按住 ${a} 衝刺，再按 ${b} 撲救`], [['b'], (k) => `到網前按 ${k} 起跳攔網`], [['t'], (k) => `按住 ${k} 選擊掌或嘲諷，放開送出`]];
  if (mode !== 'room') T.push([['p'], (k) => `按 ${k} 切換第一、第三人稱`]);   // 自訂房間房主可以規定視角
  if (mode !== 'practice') T.push([['talk'], (k) => (V.talkMode === 'auto' ? `按 ${k} 開關語音麥克風` : talkOn ? `按住 ${k} 跟隊友講話` : `先按 ${k} 開語音，再按住講話`)]);
  return [...when, ...T.filter(([a]) => a.every(K)).map(([a, f]) => f(...a.map(K)))];
}
const LEAN = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // 手機、平板：3D 畫完就還
const HEAD = 192;   // 頭像畫多大（像素）
export async function mountMatchLoading(root, { map = 'arena', mode = '', title = '', line = [], tips = [], solo = false, code = '', teams = [[], []] } = {}) {
  if (!cssDone) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); cssDone = true; }
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const n = Math.max(teams[0]?.length || 0, teams[1]?.length || 0), el = mk('div', `ml${solo ? ' solo' : n > 2 ? n < 6 ? ' six four' : ' six' : ''}`);
  el.innerHTML = `<img class="ml-pic" alt=""><div class="ml-sh"></div>${solo ? '' : '<div class="ml-l"></div><div class="ml-r"></div>'}
    <header class="ml-head"><small class="ml-mode"></small><h1 class="ml-title"></h1><p class="ml-line"></p><p class="ml-note"></p></header>
    <div class="ml-foot"><p class="ml-stage"></p><strong class="ml-pct">0%</strong></div><div class="ml-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>`;
  const $ = (q) => el.querySelector(q);
  $('.ml-stage').textContent = solo ? '載入中' : '讀取配對資料';
  function info(o) {   // 場地照片＋模式介紹
    const pic = $('.ml-pic'), src = `assets/img/loading/${o.map || 'arena'}.webp`;
    if (pic.getAttribute('src') !== src) { pic.classList.remove('on'); pic.onload = () => pic.classList.add('on'); pic.src = src; }
    $('.ml-mode').textContent = o.mode || ''; $('.ml-mode').hidden = !o.mode; $('.ml-title').textContent = o.title || ''; el.dataset.map = o.map || 'arena';
    const parts = (o.line || []).filter(Boolean); $('.ml-line').hidden = !parts.length;
    $('.ml-line').replaceChildren(...parts.flatMap((x, i) => { const s = mk('span', '', Array.isArray(x) ? x[0] : x), out = i ? [mk('i', '', '・')] : []; out.push(s); if (Array.isArray(x)) { const b = mk('b', '', x[1]); b.dataset.raw = ''; out.push(b); } return out; }));
  }
  info({ map, mode, title, line });

  const people = [];   // { t, k, info, plate, cv, look }
  if (!solo) for (let t = 0; t < 2; t++) {
    const box = mk('section', `ml-team ${t ? 'away' : 'home'}`); box.append(mk('h3', '', t ? '對手' : '我方'));
    (teams[t] || []).forEach((p, k) => {
      const d = mk('div', `ml-plate${p.me ? ' me' : ''}`), av = mk('div', 'ml-av'), cv = mk('canvas'), who = mk('div', 'ml-who'), nm = mk('b', 'ml-nm'), sp = mk('span'), name = mk('span', '', p.name || '球員'), rk = mk('p', 'ml-rk'), rs = mk('span');
      d.style.setProperty('--k', k); cv.width = cv.height = HEAD; av.append(cv); if (p.name && !p.bot) name.dataset.raw = ''; sp.append(name); nm.append(sp);
      const ic = devIcon(p.dv || (p.me ? devKind() : '')); if (ic) sp.append(ic);   /* 12-18 使用者：名條旁邊顯示玩家用什麼裝置（電腦球員不顯示；連線玩家晚一點知道 → setDevice） */
      for (const x of [p.bot ? '電腦球員' : p.tier, Number.isFinite(p.rating) ? `${p.rating.toLocaleString('zh-TW')} 分` : '']) if (x) rs.append(mk('span', '', x)); rk.append(rs);
      who.append(nm, rk); d.append(av, who); box.append(d); people.push({ t, k, info: p, plate: d, sp, rs, cv, look: null });
    });
    el.append(box);
  }
  root.append(el);
  const fit = () => people.forEach((p) => { squeezeName(p.sp); squeezeName(p.rs); }); requestAnimationFrame(fit); document.fonts?.ready?.then(() => { if (!dead) fit(); });
  let rz = 0; const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(fit); }; addEventListener('resize', onResize);

  let dead = false, tipIv = 0, tipT = 0, tipOn = false;   // tipOn：那一行在輪播提示，載入步驟的字不寫進去
  const setTips = (list) => {   // 從隨機一句開始往下輪，全部輪過才會再出現；destroy 時一起停
    clearInterval(tipIv); clearTimeout(tipT); const m = list?.length || 0; if (!m || dead) return; tipOn = true;
    let i = Math.floor(Math.random() * m); const p = $('.ml-stage'); p.textContent = list[i];
    if (m > 1) tipIv = setInterval(() => { p.classList.add('off'); tipT = setTimeout(() => { i = (i + 1) % m; p.textContent = list[i]; p.classList.remove('off'); }, 300); }, 4000);
  };
  setTips(tips);

  // ---- 頭像：每個人自己的角色拍一張正面大頭照，貼在一般畫布上
  /* 12-23 使用者「開始修」（手機當掉）：錯誤紀錄裡手機、平板的畫面被收回（記憶體不足）三分之二在進球場 45 秒內 → 這張載入畫面跟球場各開一份 3D、一直疊到進場。
     頭像畫完 3D 就用不到了 → 畫完馬上整份還掉（電腦也一樣）；補連線玩家外觀時再開一次。自訂房間、練習沒有看板，完全不開 3D */
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.05, 20), hemi = new THREE.HemisphereLight(0xfffaf0, 0xb9ad9a, 1.1), key = new THREE.DirectionalLight(0xfff4e2, 1.15), fill = new THREE.DirectionalLight(0xdfeaff, 0.25);
  key.position.set(-3, 6, 5); fill.position.set(5, 3, 2); sc.add(hemi, key, fill);
  let gl = null, envRT = null, busy = null; const todo = new Map();   // todo：還沒畫的人 → 外觀代碼
  function openGl() {
    if (gl) return;
    gl = safeRenderer(THREE, { antialias: true, alpha: true, powerPreference: 'low-power' });   /* 12-11：iPad 記憶體不夠建不起來時，畫面還回來不丟錯（js/gl-safe.js） */
    gl.outputColorSpace = THREE.SRGBColorSpace; gl.toneMapping = THREE.AgXToneMapping; gl.toneMappingExposure = 1.2; gl.setClearColor(0, 0); gl.setPixelRatio(1); gl.setSize(HEAD, HEAD, false);
    const pm = new THREE.PMREMGenerator(gl); envRT = pm.fromScene(new RoomEnvironment(), 0.04); sc.environment = envRT.texture; pm.dispose();
  }
  function closeGl() {
    if (!gl) return; const old = gl; gl = null; sc.environment = null; envRT?.dispose(); envRT = null;
    old.dispose(); try { old.forceContextLoss(); } catch (e) { /* 已經被收回 */ }
  }
  async function shoot(p, look) {
    const own = p.info.me ? readWornJersey() : p.info.id ? window.rankedPeerTj?.(p.info.id) : null;   // 12-07 使用者：有自己的球衣（個人、球隊、限量 T）比賽也直接穿；沒有才穿隊服
    const L = decodeLook(look), kit = own || teamKit(p.t); await readyShoe(L, kit); if (dead) return; const av = makePlayer(L, kit, 1); await realReadyOf(av); if (dead) return;
    av.g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); av.g.rotation.y = p.t ? -0.22 : 0.22; sc.add(av.g);   // 稍微轉向中間，兩隊面對面
    av.g.updateMatrixWorld(true); syncReal(av, 1 / 30); av.g.updateMatrixWorld(true);
    av.g.traverse((o) => { if (o.userData.of) o.visible = o.userData.of.visible; });   // 12-25 描邊：球場那邊每一格都照「離球場鏡頭多遠」開關描邊，會把這裡的也關掉 → 拍之前照本來的樣子打開
    const at = av.real?.B?.head?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(0, 1.55, 0);
    cam.position.set(at.x, at.y + 0.06, at.z + 0.66); cam.lookAt(at.x, at.y + 0.045, at.z); cam.updateMatrixWorld(true);
    openGl(); gl.render(sc, cam); const c = p.cv.getContext('2d'); c.clearRect(0, 0, HEAD, HEAD); c.drawImage(gl.domElement, 0, 0, HEAD, HEAD); sc.remove(av.g); p.cv.classList.add('on'); if (p.info.me || p.info.id) (window.vbHeads ||= new Map()).set(p.info.me ? 'me' : p.info.id, p.cv);   /* 12-30 選位面板拿這張當頭像（js/room-flow-ui.js），開打就放掉 */
  }
  function drawHeads() {   // 一次畫一個、中間讓瀏覽器喘口氣；畫不出來就留著隊伍色的圓，不影響進場
    return busy ||= (async () => {
      try { await preloadReal(); while (todo.size && !dead) { const [p, look] = todo.entries().next().value; todo.delete(p); try { await shoot(p, look); } catch (e) { console.warn('[載入畫面頭像]', e); } await new Promise((r) => setTimeout(r, 0)); } }
      catch (e) { console.warn('[載入畫面頭像]', e); } finally { closeGl(); busy = null; }
    })();
  }
  const setLook = (p, look) => { const key = look + '|' + JSON.stringify((!p?.info.me && p?.info.id && window.rankedPeerTj?.(p.info.id)) || 0); if (!p || !look || p.look === key || dead) return busy; p.look = key; todo.set(p, look); return drawHeads(); };   // 12-25 外觀一樣、球衣晚到也要重畫
  for (const p of people) setLook(p, p.info.look);
  const at = (t, k) => people.find((q) => q.t === t && q.k === k);

  return {
    el, heads: () => busy,   // heads：頭像畫完（檢查用）
    progress(v0, label) { const v = Math.max(0, Math.min(100, Math.floor(Number(v0) || 0))); $('.ml-pct').textContent = `${v}%`; $('.ml-track i').style.width = `${v}%`; $('.ml-track').setAttribute('aria-valuenow', String(v)); this.stage(label); },
    stage(label) { if (label && !tipOn) $('.ml-stage').textContent = label; },
    setLook: (t, k, look) => setLook(at(t, k), look),   // 連線玩家的外觀晚一點才知道
    setDevice(t, k, dv) { const p = at(t, k); if (!p || p.sp.querySelector('.dev-ic')) return; const ic = devIcon(dv); if (!ic) return; p.sp.append(ic); squeezeName(p.sp); },
    setRoom(r) { if (solo && code && !dead) info(roomLoading(code, r)); },   // 自訂房間：連上後才知道房主選的場地、玩法
    note(text) { $('.ml-note').textContent = text; },   // 自訂房間沒登入：註冊送炫技
    destroy() { dead = true; todo.clear(); clearInterval(tipIv); clearTimeout(tipT); cancelAnimationFrame(rz); removeEventListener('resize', onResize); closeGl(); el.remove(); },   /* 12-10 手機 6v6 閃退：載入畫面的 WebGL 馬上還給手機，不要等回收（比賽中多佔一份顯示記憶體） */
  };
}
