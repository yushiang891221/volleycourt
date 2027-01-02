// ---- 隊友小地圖（2026-12-07 使用者）：第一人稱常常不知道隊友在哪 → 左上角畫一個小球場，標出自己（白點＋視線扇形）、隊友（黃點＋名字第一個字）、球（含軌跡）
//   只在比賽中、自己在場上時顯示。網子在上、自己的底線在下，左右跟面向網子時一樣；對面半場畫一部分（看得到球過來）
//   不畫對手；黑布模式下球在對面又比網子低時也不畫（被黑布擋住的東西小地圖不能洩漏）
const TMAP = { el: null, cv: null, f: -1, top: -1, trail: [], want: [] };
const TMAP_R = { x0: -3, x1: 11, z: 6.2 };   // 離網距離：對面 3 m ～ 自己底線後 2 m（發球區）、左右 ±6.2 m（12-17 使用者「發球的區域跟對方的區域可以少一點」：以前對面 5 m、底線後 4 m）
const TMAP_COL = { free: '#1F6F6B', court: '#D3643A', far: 'rgba(8,14,24,.42)', line: 'rgba(255,255,255,.92)', mate: '#F2B705', me: '#FFFFFF', ball: '#FFF06A' };
// 沙灘地圖（12-11 使用者：小地圖也要換成沙灘版）：外圍深一點的沙、場內淺沙、藍色織帶場線、三米線是挖出來的溝、網柱藍色；沙子有細細的顆粒
const TMAP_SNOW = { free: '#E4EBF3', court: '#F4F7FB', far: 'rgba(20,32,52,.24)', line: '#2F6FD6', l3: 'rgba(90,110,140,.7)', post: '#1E62C8' };   // 聖誕雪地：白白的雪、藍色織帶
const TMAP_PADDY = { free: '#8E7C5F', court: '#A5926F', far: 'rgba(30,20,8,.28)', line: '#F2D03A', l3: 'rgba(255,140,60,.8)', post: '#D5DADE' };   // 水田：泥水、黃色浮條
const TMAP_BEACH = { free: '#DCCBA8', court: '#ECDDBE', far: 'rgba(40,28,10,.26)', line: '#2F6FD6', l3: 'rgba(92,66,32,.75)', post: '#1E62C8' };
function tmapSand() {
  if (TMAP.sand) return TMAP.sand;
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'), r = rnd32(5);
  for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,88,44,.22)' : 'rgba(255,246,220,.28)'; g.fillRect(r() * 48, r() * 48, 1 + r(), 1 + r()); }
  return (TMAP.sand = c);
}
// 12-20 小地圖大小（設定 mapSize，60～150%）：改了就把舊的拿掉，下一格照新大小重做
//   12-26 再乘上照畫面高度算的大小（05-y-hud-size.js）：1080 高＝176、1440 高＝203（27-01-02 縮小一級；使用者 12-20 挑的是 208、240，要改回來就是下面那個 176），瀏覽器縮放不影響
function tmapScale() { return hudPref('mapSize') * HUD.k; }
const tmapRefit = () => { if (TMAP.el && TMAP.sc !== tmapScale()) { const hid = TMAP.el.hidden; TMAP.el.remove(); Object.assign(TMAP, { el: null, cv: null, top: -1, bgK: null }); TMAP.trail.length = 0; if (!hid) { const el = tmapEl(); if (el) el.hidden = false; } } };
addEventListener('vb-settings-change', tmapRefit); addEventListener('resize', tmapRefit);
function tmapEl() {
  if (TMAP.el) return TMAP.el;
  const ui = $('walk-ui'); if (!ui) return null;
  const el = document.createElement('div'); el.id = 'team-map'; el.hidden = true;
  const phone = typeof PHONE_VIEW !== 'undefined' && PHONE_VIEW, w = Math.round((phone ? 74 : 176) * tmapScale()),   /* 27-01-02 電腦版再小一級 208→176：一個畫面只講一件事；頭像照原本大小畫 */   /* 12-20 使用者「小地圖可以調大小」「電腦版稍微小一點點」260→240，設定→畫面→隊友小地圖大小 60～150% */   /* 12-11 使用者：小地圖拉大一點（以前 62／160） */   /* 12-18 使用者「電腦版小地圖可以稍微大一點」200→240；12-17 「電腦版的小地圖大一點」240→290，「太大」→260 */ h = Math.round(w * (TMAP_R.x1 - TMAP_R.x0) / (TMAP_R.z * 2));
  el.style.cssText = `position:absolute;left:max(12px, calc(env(safe-area-inset-left, 0px) + 8px));top:${phone ? 'calc(max(8px, env(safe-area-inset-top, 0px)) + 4px)' : '120px'};width:${w}px;height:${h}px;pointer-events:none;z-index:10;border-radius:10px;overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.85),0 6px 16px rgba(0,0,0,.35)`;
  const cv = document.createElement('canvas'), pr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(w * pr); cv.height = Math.round(h * pr); cv.style.cssText = 'width:100%;height:100%;display:block';
  el.append(cv); ui.append(el); Object.assign(TMAP, { el, cv, w, h, pr, phone, sc: tmapScale() });
  return el;
}
// 頭像（2026-12-07 使用者：圓點換成隊友的小頭像）：用排行榜同一個大頭照產生器（character-panel preview, head），每個外觀拍一次存起來
const TMAP_HEADS = new Map();   // 外觀代碼 → Image（拍好之前是 null）
function tmapLook(id) {
  if (id === vmMe()) return myChar();
  return (VM.ai.get(id) || {}).ch || VM.chars?.[id] || (NET.peers.get(id) || {}).ch || '';
}
function tmapHead(look) {
  if (!look) return null;
  if (TMAP_HEADS.has(look)) return TMAP_HEADS.get(look);
  // 12-12 開局卡頓：拍頭像要另開一個畫面、重新編譯（手機約 0.2 秒）→ 選位時先拍好（vbWarmMatch）；來不及的等開賽 8 秒後、死球的時候才拍（12-13：等發球時拍也看得出頓一下），先用圓點
  if (VM.on) { const now = performance.now(); if (TMAP.vmc !== VM.c || !TMAP.vmT) { TMAP.vmc = VM.c; TMAP.vmT = now; } if (VM.phase !== 'dead' || now - TMAP.vmT < 8000 || now - (TMAP.shotT || 0) < 1500) return null; TMAP.shotT = now; } else TMAP.vmT = 0;
  TMAP_HEADS.set(look, null);
  if (PHONE_DIRECT) { TMAP.want.push({ look, t: performance.now() }); return null; }   /* 手機：用場上那個人拍（tmapSnap） */
  tmapHeadOld(look); return null;
}
function tmapHeadOld(look) {
  const img = new Image();
  img.onload = () => { if (img.src.startsWith('data:')) TMAP_HEADS.set(look, img); };
  import('./js/character-panel.js').then(({ preview }) => preview(img, look, { w: 64, h: 64, head: true, jersey: 'orange', offscreen: true, soft: () => VM.on /* 輪到它拍的時候已經開賽：慢慢準備，畫面不要停（12-28） */ })).catch(() => {});
}
// 12-29 手機不要為了頭像另開一個 3D 畫面（多佔約 25 MB 顯示記憶體，從載入中佔到開打後，剛好是手機最吃緊的時候）→ 人本來就在場上：
//   畫這一格之前，先用主畫面的左下角替他拍一張 64 點的大頭照（同一個人、同一種光、同樣的畫法，不用再編譯、不用再送貼圖），抄走後馬上被這一格蓋掉，玩家看不到
//   一格最多拍一張；人還沒做好就等，等 15 秒還沒有（例如只看第一人稱的自己）才照舊方法
function tmapAvOf(look) {
  const ok = (av) => (av && av.real && av.real.root.visible && av.real.B.head ? av : null);
  if (look === myChar() && TP.avCh === look && ok(TP.av)) return TP.av;
  for (const p of NET.peers.values()) if (p.avCode === look && ok(p.av)) return p.av;
  for (const a of VM.ai.values()) if (a.ch === look && ok(a.av)) return a.av;
  for (const W of WARM.pool.values()) if (W.av && W.key.startsWith(look + '|') && ok(W.av)) return W.av;
  return null;
}
function tmapSnap() {
  const now = performance.now(); if (RP.on || VM.on && VM.phase === 'rally') return;
  { const L = $('game-loading'); if (L && !L.hidden) for (const q of TMAP.want) q.t = now; }   /* 12-31 載入畫面還蓋著不算等：慢手機光載入就超過 15 秒，一開打就走舊方法另開畫面、停 0.7 秒 */
  const i = TMAP.want.findIndex((q) => (q.av = tmapAvOf(q.look)) || now - q.t > 15000); if (i < 0) return;
  const [{ look, av }] = TMAP.want.splice(i, 1); if (!av) { tmapHeadOld(look); return; }
  const S = TMAP.S || (TMAP.S = Object.assign(new THREE.Scene(), { matrixWorldAutoUpdate: false, background: new THREE.Color('#0B362B') })), cam = TMAP.cam || (TMAP.cam = new THREE.PerspectiveCamera(32, 1, 0.05, 20)), R = 64, D = renderer.domElement, pr = renderer.getPixelRatio();
  const e = av.g.matrixWorld.elements, k = Math.hypot(e[8], e[9], e[10]), p = new THREE.Vector3().setFromMatrixPosition(av.real.B.head.matrixWorld); p.y += 0.03 * k;
  cam.position.set(p.x + e[8] * 0.54, p.y + 0.02 * k, p.z + e[10] * 0.54); cam.lookAt(p); cam.updateMatrixWorld();
  const L = [], h0 = phoneLightOn(), vis = av.g.visible, ex = renderer.toneMappingExposure; renderer.toneMappingExposure = ex * 1.35;   /* 場館比較暗，頭像補亮一點 */ scene.traverseVisible((o) => { if (o.isLight) L.push(o); }); S.children = [av.g, ...L]; S.environment = scene.environment; S.fog = scene.fog; av.g.visible = true;
  try {
    renderer.setRenderTarget(null); renderer.setViewport(0, 0, R / pr, R / pr); renderer.setScissor(0, 0, R / pr, R / pr); renderer.setScissorTest(true);
    renderer.render(S, cam);
    const c = document.createElement('canvas'); c.width = c.height = R; c.getContext('2d').drawImage(D, 0, D.height - R, R, R, 0, 0, R, R); let url = ''; Object.defineProperty(c, 'src', { get: () => url || (url = c.toDataURL()) });   // src：Tab 看板打開時才轉、只轉一次（12-31：以前拍完馬上轉，程式要停下來等顯示晶片全部畫完，慢手機模擬 0.2 秒）
    TMAP_HEADS.set(look, c);
  } catch (er) { console.warn('[小地圖頭像]', er); } finally { S.children = []; av.g.visible = vis; renderer.toneMappingExposure = ex; phoneLightOff(h0); renderer.setScissorTest(false); renderer.setViewport(0, 0, D.width / pr, D.height / pr); }
}
function tmapBg(c, { X, Y, k, s, pr, w, h, beach, C, cl, cw, cloth }) {
  c.setTransform(pr, 0, 0, pr, 0, 0);
  // 地板：外圍青綠、球場橘色；對面半場蓋一層暗色
  c.fillStyle = C.free; c.fillRect(0, 0, w, h);
  c.fillStyle = C.court; c.fillRect(cl, Y(-9 * s), cw, 18 * k);
  if (beach) { c.fillStyle = c.createPattern(tmapSand(), 'repeat'); c.fillRect(0, 0, w, h); }
  c.fillStyle = C.far; c.fillRect(0, 0, w, Y(0));
  // 線：外框、中線、兩條三米線（沙灘：藍色織帶外框；三米線是溝，畫成深色粗一點）
  c.strokeStyle = C.line; c.lineWidth = beach ? 1.8 : 1.2;
  c.strokeRect(cl, Y(-9 * s), cw, 18 * k);
  if (beach) { c.strokeStyle = C.l3; c.lineWidth = 2.2; }
  for (const d of [3, -3]) { c.beginPath(); c.moveTo(cl, Y(d * s)); c.lineTo(cl + cw, Y(d * s)); c.stroke(); }
  // 網子：白帶＋兩邊網柱（黑布模式畫成黑的）
  const ny = Y(0);
  c.fillStyle = '#FFFFFF'; c.fillRect(cl - 0.5 * k, ny - 1.6, cw + 1 * k, 3.2); if (cloth) { c.fillStyle = '#0B0B0D'; c.fillRect(cl, ny - 1.6, cw, 3.2); }   /* 黑布只蓋到標誌桿 */
  c.fillStyle = beach ? C.post : '#2B3A4F'; for (const px of [cl - 1 * k, cl + cw + 1 * k]) { c.beginPath(); c.arc(px, ny, 2.6, 0, Math.PI * 2); c.fill(); }
}
// 27-01-02 省電：每個人的圓頭像、球的光暈先用兩倍細畫好存著，之後整張貼（以前每次重畫、重裁、重新模糊）
const TMAP_SP = new Map();
function tmapSp(key, half, draw) {
  let s = TMAP_SP.get(key); if (s) return s; if (TMAP_SP.size > 90) TMAP_SP.clear();
  const q = TMAP.pr * 2, n = Math.ceil(half * 2 * q), cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = n; c.setTransform(q, 0, 0, q, n / 2, n / 2); draw(c, q);
  TMAP_SP.set(key, s = { cv, d: n / q }); return s;
}
const TMAP_HN = new WeakMap(); let tmapHn = 0;   // 每張頭像給一個號碼
function tmapTok(head, ch, self, R0) {
  let n = ch; if (head) { n = TMAP_HN.get(head); if (!n) TMAP_HN.set(head, n = --tmapHn); }   // 頭像用負的號碼：名字第一個字是數字的人（「8菲特」）才不會跟第 8 張頭像撞名
  return tmapSp([TMAP.pr, R0, self, n].join(), R0 + 4, (c) => {
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(0.8, 1.4, R0 + 1.5, 0, Math.PI * 2); c.fill();   // 小影子，看起來浮在場上
    c.fillStyle = self ? TMAP_COL.me : TMAP_COL.mate; c.beginPath(); c.arc(0, 0, R0 + 1.6, 0, Math.PI * 2); c.fill();   // 外圈：自己白、隊友黃
    if (head) { c.beginPath(); c.arc(0, 0, R0, 0, Math.PI * 2); c.clip(); c.drawImage(head, -R0, -R0, R0 * 2, R0 * 2); return; }
    c.fillStyle = '#0B362B'; c.beginPath(); c.arc(0, 0, R0, 0, Math.PI * 2); c.fill(); c.fillStyle = '#FFFFFF'; c.font = `bold ${TMAP.w < 80 ? 7 : 9}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 0, 0.5);   // 頭像還沒拍好：先放名字第一個字
  });
}
const tmapBall = (r) => tmapSp([TMAP.pr, 'b', r].join(), r + 5, (c, q) => {
  c.shadowColor = 'rgba(255,240,106,.9)'; c.shadowBlur = 6 * q / TMAP.pr; c.fillStyle = TMAP_COL.ball; c.strokeStyle = '#1C1C21'; c.lineWidth = 1;
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0; c.stroke();
});
const tmapPut = (c, s, x, y) => c.drawImage(s.cv, x - s.d / 2, y - s.d / 2, s.d, s.d);
function tmapTick() {
  if (TMAP.f === frameNo) return; TMAP.f = frameNo;
  const me = typeof vmMe === 'function' ? vmMe() : null, team = VM.on && VM.c && me ? vmTeamOf(me) : -1;
  const show = team >= 0 && walk.on && !RP.on && !window.__rkOn;
  const el = show ? tmapEl() : TMAP.el; if (!el) return;
  if (el.hidden !== !show) { el.hidden = !show; TMAP.trail.length = 0; document.body.classList.toggle('tmap-on', show); } if (!show) return;   /* tmap-on：有小地圖就不顯示輪轉表（12-07 使用者） */
  if (frameNo % 2) return;   // 隔一格畫一次就夠
  // 放在左上角房間資訊下面（留一行提示訊息的空間）
  if (!TMAP.phone && (frameNo % 30 === 0 || TMAP.top < 0)) { const info = document.querySelector('#walk-ui .room-info'), r = info && info.offsetParent ? info.getBoundingClientRect() : null, t = r ? Math.round(r.bottom + 12) : 16;   /* 12-09 左上房間資訊拿掉了 → 小地圖貼齊上面 */ if (t !== TMAP.top) { TMAP.top = t; el.style.top = t + 'px'; document.body.style.setProperty('--tmap-bottom', (t + TMAP.h + 10) + 'px'); } }   /* 手機固定在左上角（避開動態島）；電腦版比賽訊息排在小地圖下面 */
  const c = TMAP.cv.getContext('2d'), { w, h, pr } = TMAP, s = vmSide(team), k = w / (TMAP_R.z * 2), rot = (VM.c.rot * Math.PI) / 180;
  // 球場座標 → 小地圖：往下＝離網越遠（往自己底線）、往右＝面向網子時的右手邊
  const X = (lz) => (-s * lz + TMAP_R.z) * k, Y = (lx) => (s * lx - TMAP_R.x0) * k;
  const toL = (dx, dz) => [dx * Math.cos(rot) - dz * Math.sin(rot), dx * Math.sin(rot) + dz * Math.cos(rot)];
  // 12-17 使用者「降熱度又提升 FPS」：地板、球場、沙紋、線、網子每次都一樣 → 畫一次存起來，之後每次貼上去（畫面一樣，少十幾次填色＋沙紋）
  const beach = typeof MAPX !== 'undefined' && mapSoft(), C = beach ? (MAPX.kind === 'snow' ? TMAP_SNOW : MAPX.kind === 'paddy' ? TMAP_PADDY : TMAP_BEACH) : TMAP_COL;
  const cl = X(4.5 * s) < X(-4.5 * s) ? X(4.5 * s) : X(-4.5 * s), cw = 9 * k, cloth = typeof FUN !== 'undefined' && FUN.mode === 'cloth';
  const bk = [beach && MAPX.kind, s, cloth, w, h, pr, TMAP.cv.width, TMAP.cv.height].join();
  if (TMAP.bgK !== bk) {
    const bg = TMAP.bg || (TMAP.bg = document.createElement('canvas')); bg.width = TMAP.cv.width; bg.height = TMAP.cv.height;
    tmapBg(bg.getContext('2d'), { X, Y, k, s, pr, w, h, beach, C, cl, cw, cloth }); TMAP.bgK = bk;
  }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'copy'; c.drawImage(TMAP.bg, 0, 0); c.globalCompositeOperation = 'source-over';
  c.setTransform(pr, 0, 0, pr, 0, 0);
  // 球：軌跡（最近約 0.6 秒）＋球（越高畫越大，地上留影子）
  const b = VM.ball && VM.ball.m ? VM.ball.m : null; let bl = null;
  if (b) { const [lx, lz] = toL(b.position.x - VM.c.x, b.position.z - VM.c.z); bl = { x: lx, z: lz, y: b.position.y }; if (cloth && lx * s < 0 && b.position.y < NETS[state.net].h) bl = null; }
  if (bl) { TMAP.trail.push([X(bl.z), Y(bl.x) - Math.min(6, bl.y * 1.2)]);   /* 跟球畫的位置一樣（越高越往上浮） */ if (TMAP.trail.length > 18) TMAP.trail.shift(); } else TMAP.trail.length = 0;
  if (TMAP.trail.length > 1) {
    c.lineCap = 'round';
    for (let i = 1; i < TMAP.trail.length; i++) { const a = i / TMAP.trail.length; c.strokeStyle = `rgba(255,240,106,${0.55 * a})`; c.lineWidth = 1 + 2 * a; c.beginPath(); c.moveTo(...TMAP.trail[i - 1]); c.lineTo(...TMAP.trail[i]); c.stroke(); }
  }
  // 人：先隊友、最後畫自己（疊在最上面）
  const ids = VM.team[team].filter((id) => id !== me).concat([me]);
  for (const id of ids) {
    const p = vmPos(id); if (!p) continue;
    const x = X(p.z), y = Math.min(h - 12, Math.max(12, Y(p.x))), self = id === me;   /* 站在範圍外（發球站很後面、跑到對面）就貼在地圖邊上 */
    if (self) {   // 視線扇形
      const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), [lx, lz] = toL(fx, fz), a = Math.atan2(s * lx, -s * lz), g = c.createRadialGradient(x, y, 2, x, y, 26);
      g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 26, a - 0.55, a + 0.55); c.closePath(); c.fill();
    }
    const R0 = TMAP.w < 80 ? 4.6 : TMAP.w < 120 ? 6.5 : TMAP.w < 260 ? 8.5 : 10, head = tmapHead(tmapLook(id));   // 頭像半徑
    tmapPut(c, tmapTok(head, head ? '' : self ? '你' : [...String(vmName(id) || '隊')][0], self, R0), x, y);
  }
  if (bl) {
    const x = X(bl.z), y = Y(bl.x), r = 2.6 + Math.min(2.2, Math.max(0, bl.y - 0.2) * 0.35);
    c.fillStyle = 'rgba(0,0,0,.4)'; c.beginPath(); c.arc(x, y, 2.4, 0, Math.PI * 2); c.fill();   // 地上的影子（球正下方）
    const yy = y - Math.min(6, bl.y * 1.2);   // 球畫在影子上方一點：越高越往上浮
    tmapPut(c, tmapBall(Math.round(r * 10) / 10), x, yy);
  }
}
{ const prev = scene.onBeforeRender; scene.onBeforeRender = function (...a) { if (prev) prev.apply(this, a); tmapTick(); }; }
