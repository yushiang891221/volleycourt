// ---- WEB-026 手機操作（2026-11-17）：只在觸控裝置啟動，電腦（滑鼠）完全不跑這裡的任何東西
//   畫面只留：左下搖桿、右下五顆鈕（扣（發）、撲、舉、接、攔）、右上 ☰ 選單
//   搖桿：輕推＝走、推到邊緣＝跑；跑動中按「接」照樣是接球（12-29 以前會變成撲），要撲按「撲救」
//   撲（12-26 使用者「跳在手機好像沒甚麼用是不是拿掉換成撲救」）：按下去就撲；搖桿有推（輕推也算）＝往那邊撲，沒推＝往球的落點，沒有球＝往前。位置大小沿用以前的「跳」
//   要跳：「扣」「攔」自己會跳、「舉」遇到高球會跳；地上點一下「扣」＝起跳，空中再點一下＝吊球、再按住＝蓄力扣、改按「舉」＝跳舉
//   扣：地上按住＝起跳＋蓄力；（沒有陀螺儀時）按住拖曳＝左右定方向、往上打長、往下扣釘；放開＝揮臂；在空中輕點一下＝吊球
//       拿著球（發球區）：按住「扣」蓄力（可拖曳調落點）、放開＝拋球（短＝矮拋飄球、長＝高拋會轉，跟電腦一樣）；拋完自動助跑、準時起跳（照以前），空中按住「扣」放開打
//   舉：按住＝抬手集氣（按越久越大力），拖曳或轉手機瞄準，球到手上時放開＝推出去；另一隻手指點一下畫面＝換正舉／背舉
//       12-29 拿掉喊球輪盤：以前只有跟電腦打、訪客場會跳出來，連線場沒有（使用者「喊球不要做 這會複雜化」）→ 每種比賽都一樣是抬手
//   攔：按住＝起跳攔網，左右拖＝雙手往左右移
//   轉動手機瞄準（陀螺儀，使用者 2026-11-17 要求）：按住「扣」的時候，轉動手機＝轉視角——左右轉＝方向、往下傾＝往下扣（落點近、釘）、往上＝打長；
//     地板上的落點圈跟著動。手機沒有感應器（或沒允許）時，退回「按住扣拖曳」瞄準。手機預設第三人稱（tpActive）
//   平常（沒按扣）也能轉手機看四周：左右轉＝轉頭、上下傾＝抬頭低頭，跟右半邊手指拖曳一起用；設定「遊戲」頁可關（gyroLook）
const TOUCH = { on: false, aim: null, mark: null, press: null };
// 12-26 使用者：圖示、剪影、插畫都不要，「還是用原本文字的方式」＋「符合我們大廳風格」＋「一樣要用圓形」→ 按鍵只有大字，顏色照大廳（style.css .ticon）；「接球和撲救放一起」→ 撲固定在接的上方（試按頁選「一圈等距」），每顆都不會自己換位置
const TAP_GAP = 100;   // 點兩下「扣」：第一下放開到第二下按下不到 0.1 秒＝手指抖一下，不算
// 12-20 玩家回報「一直斷觸、按了也不會反應」，錯誤紀錄看不到 → 打完跟「比賽順暢度」一起送按鍵次數（只送不是 0 的）：
//   spike/set/bump/block/dive＝各按幾次（12-26 以前的版本是 jump）、joy＝搖桿按下、cancel/jcancel＝按鍵／搖桿被系統中斷、lost＝手指追蹤被搶走、stale＝上一次放開沒收到、
//   jlost＝搖桿的手指追蹤被搶走、gone＝系統沒說放開、改由「螢幕上還有哪些手指」發現已經放開、join／jjoin＝重播或倒地時先按住的按鍵／搖桿後來有接上、
//   offR／offP＝不能按的原因（重播／其他暫停）、down＝倒地撲救中按、busy＝起跳中又按攔、off＝現在不能按、late＝按下去超過 0.2 秒才處理到、lateMax＝最久幾 ms
let TB_STAT = {};
const tbAdd = (k) => { TB_STAT[k] = (TB_STAT[k] || 0) + 1; };
/* 12-22 iPhone／iPad 約 9% 的按鍵 late、安卓 0%，同一場畫面沒卡 → 分不出是「Safari 把貼邊的觸控晚交」還是「事件時間不準」，多記：
     pB／pR／pL＝按在離下緣／右緣／左緣 50 像素內的次數（比例的分母），lB／lR／lL＝其中晚到的；l_鍵名＝哪顆鍵晚到；l500＝晚超過 0.5 秒；
     lIdle／lBusy＝晚到那一下，遊戲上一格畫面剛更新（50 ms 內＝遊戲沒在忙，晚的是系統）／不是；lMulti＝當時另一指按著搖桿或別顆鍵；
     neg＝事件時間比現在還晚（時間不準的證據）；sa＝從主畫面圖示打開 */
const TB_SA = (() => { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (er) { return false; } })();
function tbLate(e, k, multi) {
  const now = performance.now(), d = e.timeStamp > 0 ? now - e.timeStamp : 0;
  const edge = innerHeight - e.clientY < 50 ? 'B' : innerWidth - e.clientX < 50 ? 'R' : e.clientX < 50 ? 'L' : '';
  if (TB_SA) TB_STAT.sa = 1;
  if (edge) tbAdd('p' + edge);
  if (e.timeStamp > 0 && d < -50) tbAdd('neg');
  if (!(d > 200 && d < 60000)) return;
  tbAdd('late'); TB_STAT.lateMax = Math.max(TB_STAT.lateMax || 0, Math.round(d));
  if (k) tbAdd('l_' + k);
  if (edge) tbAdd('l' + edge);
  if (d > 500) tbAdd('l500');
  const ft = document.timeline && document.timeline.currentTime;
  if (typeof ft === 'number') tbAdd(now - ft < 50 ? 'lIdle' : 'lBusy');
  if (multi) tbAdd('lMulti');
}
globalThis.vbTouchStat = () => { const s = TB_STAT; TB_STAT = {}; if (/Android/.test(navigator.userAgent)) s.gy = GYRO.ok ? 1 : 0;   /* 12-28 安卓有沒有收到過陀螺儀的資料：跟著原本那筆一起送，看有多少手機沒有 */ return Object.keys(s).length ? s : null; };
const GYRO = { ok: 0, on: false, t: 0, noHide: false, sy: 0, sp: 0, bx: 0, by: 0, still: 0, tap: 0, hd: false, sv: false, by1: '' };   // bx／by＝感應器本身的偏差（手機放著不動時慢慢學）；tap＝最後一次按螢幕   // ok＝最後一次收到感應器資料的時間；sy／sp＝平滑過的轉動速度（平常轉視角用）
// 12-30 使用者「扣球也可以選擇要用陀螺儀或是用右邊滑桿來決定要扣哪」「兩個要分開不會同時運作」：設定「扣球瞄準」。沒選過＝有陀螺儀用陀螺儀、沒有就滑（跟以前一樣）
//   只管扣球，跟「陀螺儀」總開關分開。選陀螺儀、手機卻沒有或還沒允許＝先用滑的
const spkGyro = () => { const v = VBSettings.values.spikeAim; return v ? v === 'gyro' : VBSettings.values.gyroLook !== false; };
const spkTurn = () => spkGyro() && performance.now() - GYRO.ok < 1000;   // 現在真的是用轉的（字照這個說）
// 滑按鈕：10 像素以內當手抖，之後從 0 開始算；滑越遠轉越快（20 像素 14 度、50 像素 52 度），一下就到最邊邊、小角度也好調
const spkPull = (dx, dy) => { const m = Math.hypot(dx, dy), k = m > 10 ? (m - 10) / m : 0, f = (d) => { const a = Math.abs(d * k); return Math.sign(d) * a * (0.008 + 0.0002 * a) * (VBSettings.values.sensitivity || 1); }; return [f(dx), f(dy) * 0.6]; };
function touchAimOf(dx, dy) {   // 拖曳量 → 方向偏移（左右最多約 57 度）＋視角（決定深淺：沒拖＝中等、往上＝長、往下＝釘）
  const [x, y] = spkPull(dx, dy), down = clamp(0.3 + y / 0.55, 0, 1);
  return { dyaw: clamp(-x, -1, 1), pitch: -(0.05 + 0.55 * down), down };
}
(() => {
  if (!matchMedia('(pointer: coarse)').matches) return;   // 電腦：到這裡就結束
  TOUCH.on = true;
  document.body.classList.add('touch-ui');
  const pad = $('vpad'), joy = $('joy'), knob = joy.querySelector('i'), tag = $('joy-run'), menu = $('tmenu'), rot = $('trotate');
  const ok = () => walk.on && !walk.paused && !window.__rkOn && !RP.on && !(VM.on && roomSpectator());
  /* 12-10 使用者選：iPhone 沒有 navigator.vibrate → 按鍵那一下用 iOS 18 的「開關」觸感（點一個藏起來的 <input switch> 的 label，系統會輕震一下）。
     只能在手指按下的當下觸發，碰到球那一瞬間不行（不是使用者動作）；iOS 17 以下點了沒反應也不會壞 */
  const iosTap = (() => {
    if (navigator.vibrate || !/iPhone|iPad|iPod/.test(navigator.userAgent) && !(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return null;
    const lb = document.createElement('label'), ip = document.createElement('input');
    lb.setAttribute('aria-hidden', 'true'); lb.style.display = 'none'; ip.type = 'checkbox'; ip.setAttribute('switch', ''); lb.appendChild(ip); document.head.appendChild(lb);
    return () => { try { lb.click(); } catch (er) { /* ignore */ } };
  })();
  const buzz = () => { if (navigator.vibrate) try { navigator.vibrate(12); } catch (er) { /* ignore */ } else if (iosTap) iosTap(); };

  // 陀螺儀：只在按住「扣」時把手機的轉動加到視角上（平常不動，避免拿著手機晃來晃去畫面亂轉）
  //   rotationRate（每秒幾度）依螢幕方向換成「左右轉」和「上下傾」：橫拿（90／270 度）時手機的長邊是左右
  const gyroLive = () => performance.now() - GYRO.ok < 1000;
  const gyroWant = () => VBSettings.values.gyroLook !== false;   // 設定有沒有關。12-27 玩家回報「陀螺儀關不了」：以前按住「扣」只看有沒有感應器、沒看設定，關了還是跟著手機轉
  // iPhone 要先問「允許動作感應」才收得到資料：問和記結果都在 js/settings.js 的 VBSettings.gyro（設定裡也能開）。只有自己按「開啟陀螺儀」才問，不再碰一下螢幕就跳出來
  const GP = VBSettings.gyro;
  // 平常也用陀螺儀轉視角的時機：設定有開、在遊戲裡、沒暫停、沒開選單／舉球轉盤／表情選單／重播／排行榜、扣球最後那一下不轉（跟手指拖曳一樣）
  // 12-27 使用者「手機版攔網的時候就要鎖著陀螺儀 跟電腦攔網起跳後就不能轉視角是一樣的概念」：按下攔網到落地，轉手機不動畫面
  const gyroBlk = () => !!((walk.air && walk.air.block) || (walk.jumpPrep && walk.jumpPrep.kind === 'block'));
  // 現在是不是在扣球：手指按著扣、起跳、空中、揮出去到碰到球。舉球、發球不算（照舊）
  const spkNow = () => !walk.hold && !walk.setAim && !walk.jserve && !!(GYRO.hd || (walk.air && !walk.air.block) || (walk.jumpPrep && walk.jumpPrep.kind !== 'block' && !walk.jumpPrep.set) || walk.chargeArm || walk.charge || (walk.swing && !walk.swing.done));
  // 這一球不准用轉的：選了滑的，或這一下是用滑的開始的（按下去就決定，中途不換）
  const spkShut = () => { if (!spkNow()) { GYRO.by1 = ''; return false; } return GYRO.by1 ? GYRO.by1 === 'drag' : !spkGyro(); };
  const gyroFree = () => gyroWant() && !okCam() && walk.on && !walk.paused && !window.__rkOn && !RP.on && !SETM.m && !(typeof EMO !== 'undefined' && EMO.menu)
    && !(walk.spike && walk.spike.t > 0.98) && !document.body.classList.contains('touch-more') && !document.querySelector('dialog[open]');
  const gbtn = document.createElement('button'); gbtn.type = 'button'; gbtn.className = 'tgyro'; gbtn.hidden = true; $('tmenu').after(gbtn);
  gbtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  gbtn.addEventListener('click', () => { if (GP.state === 'no') GYRO.noHide = true; GP.ask(); });
  // 手機切換第一／第三人稱（2026-12-02 使用者：手機沒有第一人稱視角）：跟電腦按 P 一樣，房主規定視角時不能換
  const vbtn = document.createElement('button'); vbtn.type = 'button'; vbtn.className = 'tview'; vbtn.id = 'tview'; vbtn.hidden = true; vbtn.textContent = '視角'; vbtn.setAttribute('aria-label', '切換第一／第三人稱'); $('tmenu').after(vbtn);
  vbtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  vbtn.addEventListener('click', (e) => { e.stopPropagation(); if (roomViewLock()) { toast(`房主規定：這場只能用${roomViewName()}`, 1800); return; } TOUCH.view = Date.now(); TP.manual = !tpActive(); toast(TP.manual ? '第三人稱' : '第一人稱', 1200); });
  // 手感試玩版（11-y-phone-feel.js）：只有測試站的手機；本機要加 ?feel=1
  { let fv = VBSettings.values.feel; const g = pfGate(location.hostname, location.search, PHONE_VIEW, fv === false ? '0' : '1');   /* null＝還沒選：先試用新版 */
    if (g !== null) {
      PF.test = true; PF.want = PF.on = g; PF.ask = fv == null;
      TUT_COACH.pv = { third: pfPracT, noArrow: () => pfCam() && !walk.setAim, setOld: () => setHoldOld() || setRawOn() /* 舉球輔助選半輔助或關 */, setRaw: setRawOn, set4: () => setHoldOn() /* 跟比賽一樣的舉球：舉球課教這一套 */, setDid: setHoldDid, spk: () => (spkTurn() ? 'gyro' : 'drag') /* 扣球課照這個說 */, end: (c) => { if (c.id === 'move' && c.index === 6 && PF.on && TP.manual === false) TP.manual = null; } };   // 練習教練要知道的畫面狀態：從這裡掛上去，伺服器核心才不會把鏡頭的程式也包進去
      addEventListener('vb-settings-change', () => { const v = VBSettings.values.feel; PF.ask = v == null; if (v !== fv && v != null) PF.want = v; fv = v; });   /* 設定裡換新舊：做完手上的動作就換 */
      const fb = document.createElement('button'); fb.type = 'button'; fb.className = 'tview tfeel'; fb.id = 'tfeel'; fb.hidden = true; $('tmenu').after(fb);
      // 不能等 click：另一根手指還按著搖桿時，瀏覽器不會送 click（12-26 實測推著跑按沒反應）→ 手指在鈕上放開就換；鍵盤、滑鼠照舊走 click
      let fid = null, fT = -1e9; const go = () => { fT = performance.now(); if (pfTap()) toast('第三人稱', 1200); };
      fb.addEventListener('pointerdown', (e) => { e.stopPropagation(); fid = e.pointerId; });
      fb.addEventListener('pointerup', (e) => { if (e.pointerId !== fid) return; fid = null; const r = fb.getBoundingClientRect(); if (e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10) go(); });
      fb.addEventListener('pointercancel', () => { fid = null; });
      fb.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - fT > 600) go(); });
    } }
  // 噴漆（12-07）：右上「視角」左邊；比賽中只有死球能噴（sprayDo 會提示）
  { let h = VBSettings.setHelp; addEventListener('vb-settings-change', () => { if (VBSettings.setHelp === h) return; h = VBSettings.setHelp; vbManualSetCancel(); }); }   // 比賽中換舉球輔助：正按著的那一下不算
  const sbtn = document.createElement('button'); sbtn.type = 'button'; sbtn.className = 'tview tspray'; sbtn.id = 'tspray'; sbtn.hidden = true; sbtn.style.display = 'none';   /* 12-07 噴漆改在 T 輪盤，這顆不再顯示 */ sbtn.innerHTML = uiIcon('can'); sbtn.setAttribute('aria-label', '噴漆'); $('tmenu').after(sbtn);
  sbtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  sbtn.addEventListener('click', (e) => { e.stopPropagation(); sprayDo(); });
  // 12-16 使用者「手機還沒有可以用炫技的地方」：左上對話鍵下面一顆「炫技」＝電腦按住 T 的輪盤；點一下打開、點選項就做，點別的地方關掉
  const ebtn = document.createElement('button'); ebtn.type = 'button'; ebtn.className = 'tview temo'; ebtn.id = 'temo'; ebtn.hidden = true; ebtn.textContent = '炫技'; ebtn.setAttribute('aria-label', '炫技動作'); $('tmenu').after(ebtn);
  // 12-16 使用者「左上角 icon 會導致小地圖被擋住，放在地圖的右邊、不要用圖、寫炫技」：有隊友小地圖時貼在地圖右邊、跟地圖上緣對齊
  setInterval(() => { if (ebtn.hidden) return; const m = document.getElementById('team-map'), r = m && !m.hidden && m.offsetParent ? m.getBoundingClientRect() : null;
    const fab = document.querySelector('.walk-ui > .rc-fab'), fo = !!(fab && !fab.hidden);   /* 12-16 自訂房比賽中 💬 也會出現：有地圖時 💬 貼地圖右邊、炫技在它下面 */
    const l = r ? Math.round(r.right + 8) + 'px' : '', tp = r ? Math.round(r.top + (fo ? 52 : 0)) + 'px' : ''; if (ebtn.style.left !== l) ebtn.style.left = l; if (ebtn.style.top !== tp) ebtn.style.top = tp;
    if (fab) { const fl = r ? l : '', ft = r ? Math.round(r.top) + 'px' : ''; if (fab.style.left !== fl) fab.style.left = fl; if (fab.style.top !== ft) fab.style.top = ft; } }, 400);
  // 12-24 使用者「按炫技按下去然後也延伸出一個圓圈，可以直接滑到炫技上」「八個怎麼放得下」「好就這樣」：按鈕靠左上角，畫不了整圈 → 往右下打開扇形，內外兩圈、八個一次看到。
  //   按住滑到那格放開就做、滑回按鈕放開＝取消；點一下＝扇形留著，再點一格就做、點別的地方關掉
  const FAN = { R0: 40, R1: 112, R2: 184, ONE: 126, A0: -4, A1: 96, id: null };   // 每格至少 44 點寬（手機按鈕的建議下限）
  const fanAt = (x, y) => {   // 手指在哪一格：角度、距離都多給一點，滑超過邊緣還是算
    const f = EMO.menu && EMO.menu.fan; if (!f) return -1;
    const dx = x - f.cx, dy = y - f.cy, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) * 180 / Math.PI; if (r < FAN.R0 || r > f.R + 50 || a < FAN.A0 - 16 || a > FAN.A1 + 16) return -1;
    const out = f.rings.length > 1 && r >= FAN.R1, g = f.rings[out ? 1 : 0], k = clamp(Math.floor((a - FAN.A0) / (FAN.A1 - FAN.A0) * g.n), 0, g.n - 1); return g.at + k;
  };
  const fanPick = (i) => {
    const m = EMO.menu, k = (m && m.w[i]) || null; if (!m || k === m.pick) return; m.pick = k; if (k) buzz();
    m.fan.el.querySelectorAll('[data-n]').forEach((x) => x.classList.toggle('on', +x.dataset.n === i)); m.fan.name.textContent = k ? wheelInfo(k).name : ''; m.fan.name.hidden = !k;
  };
  EMO.fan = () => {
    if (!document.body.classList.contains('touch-ui')) return false;
    const w = myWheel().filter(Boolean), n = w.length, b = ebtn.getBoundingClientRect(), menu = $('emo-menu'), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    const inn = n <= 5 ? 2 : 3, rings = n <= 3 ? [{ r0: FAN.R0, r1: FAN.ONE, n, at: 0 }] : [{ r0: FAN.R0, r1: FAN.R1, n: inn, at: 0 }, { r0: FAN.R1, r1: FAN.R2, n: n - inn, at: inn }], R = rings.at(-1).r1;
    const pt = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)].map((v) => v.toFixed(1)).join(' ');
    menu.querySelectorAll('button, .fan').forEach((x) => x.remove());
    const el = document.createElement('div'), name = document.createElement('b'); el.className = 'fan'; let svg = '';
    for (const g of rings) for (let i = 0; i < g.n; i++) {
      const a0 = FAN.A0 + (FAN.A1 - FAN.A0) * i / g.n, a1 = FAN.A0 + (FAN.A1 - FAN.A0) * (i + 1) / g.n, arc = `A${g.r1} ${g.r1} 0 0 1 ${pt(g.r1, a1)}`;
      svg += `<g data-n="${g.at + i}"><path class="f" d="M${pt(g.r0, a0)}L${pt(g.r1, a0)}${arc}L${pt(g.r0, a1)}A${g.r0} ${g.r0} 0 0 0 ${pt(g.r0, a0)}Z"/><path class="a" d="M${pt(g.r1, a0)}${arc}"/></g>`;
    }
    el.innerHTML = `<svg aria-hidden="true">${svg}</svg>`;
    w.forEach((k, i) => { const g = rings.find((q) => i < q.at + q.n), c = document.createElement('span'), s = wheelInfo(k), [x, y] = pt((g.r0 + g.r1) / 2, FAN.A0 + (FAN.A1 - FAN.A0) * (i - g.at + 0.5) / g.n).split(' '); c.dataset.n = i; c.style.left = x + 'px'; c.style.top = y + 'px'; if (s.spray) c.append(emoSprayPic(s.spray)); else c.innerHTML = emoIcon(k); c.insertAdjacentHTML('beforeend', EMO_LOCK); el.append(c); });
    name.style.left = cx + R + 24 + 'px'; name.style.top = cy + 64 + 'px'; name.hidden = true; el.append(name); menu.append(el);
    EMO.menu = { all: w, w, pages: 1, page: 0, pick: null, fan: { cx, cy, R, rings, el, name } }; menu.hidden = false; emoMenuOff(); return true;
  };
  ebtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); if (FAN.id !== null && EMO.menu) return; const was = !!EMO.menu; if (!was) emoMenuOpen(); if (!EMO.menu) { toast('現在不能炫技', 1200); return; }
    Object.assign(FAN, { id: e.pointerId, was, slid: false }); try { ebtn.setPointerCapture(e.pointerId); } catch (er) { /* 手指已經放開 */ }
  });
  ebtn.addEventListener('pointermove', (e) => { const m = EMO.menu; if (e.pointerId !== FAN.id || !m || !m.fan) return; if (Math.hypot(e.clientX - m.fan.cx, e.clientY - m.fan.cy) > FAN.R0) FAN.slid = true; fanPick(fanAt(e.clientX, e.clientY)); });
  const fanUp = (e) => { if (e.pointerId !== FAN.id) return; FAN.id = null; const m = EMO.menu; if (!m) return; if (e.type === 'pointerup' && m.pick) emoMenuClose(true); else if (e.type !== 'pointerup' || FAN.slid || FAN.was) emoMenuClose(false); };
  ebtn.addEventListener('pointerup', fanUp); ebtn.addEventListener('pointercancel', fanUp); ebtn.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => {   // 扇形留著時：點一格就做、點別的地方關掉
    if (!EMO.menu || !EMO.menu.fan || (e.target.closest && e.target.closest('#temo'))) return;
    e.stopPropagation(); e.preventDefault(); fanPick(fanAt(e.clientX, e.clientY)); emoMenuClose(true);
  }, true);
  const gbtnStep = (on) => {
    // 還沒允許：顯示「開啟陀螺儀」；被拒絕：提示要關掉 App 重開（iPhone 拒絕後同一次開啟不能再問）
    const show = on && gyroWant() && !document.body.classList.contains('touch-more') && (GP.state === 'ask' || (GP.state === 'no' && !GYRO.noHide)) && !gyroLive();
    if (gbtn.hidden !== !show) gbtn.hidden = !show; if (show) { const t = GP.state === 'no' ? '陀螺儀被拒絕：關掉 App 重開再按允許' : '開啟陀螺儀'; if (gbtn.textContent !== uiT(t)) gbtn.textContent = t; }   /* 12-17 一樣就不重寫（每格重寫字會重排版面） */
  };
  addEventListener('pointerdown', () => { GYRO.tap = performance.now(); }, true);
  addEventListener('devicemotion', (e) => {
    const r = e.rotationRate; if (!r || r.alpha == null || r.beta == null) return;
    const now = performance.now(), dt = clamp((now - (GYRO.t || now)) / 1000, 0, 0.05); GYRO.t = now;
    if (Math.abs(r.beta) + Math.abs(r.gamma) + Math.abs(r.alpha || 0) > 0) GYRO.ok = now;
    if (gyroBlk() || (GYRO.on ? !(GYRO.sv ? gyroWant() : spkGyro()) : !gyroWant() || spkShut())) { GYRO.sy = GYRO.sp = 0; return; }   // 關掉＝什麼時候轉手機畫面都不動（平常、扣球、發球、簡單操作），比賽中關掉馬上有效
    const free = !GYRO.on && gyroFree(), oka = okAiming();
    if (!GYRO.on && !free && !oka) { GYRO.sy = GYRO.sp = 0; return; }
    const ang = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) % 360, a = (ang + 360) % 360;
    // 規格說 beta＝繞手機短邊（x 軸）、gamma＝繞手機長邊（y 軸），但實際上瀏覽器都放成 alpha＝x 軸、beta＝y 軸：
    //   2026-11-17 iPhone 實測（橫拿上下轉變左右轉）先改 iPhone；12-16 使用者：安卓也一樣「左右變上下」→ 安卓（Chrome）也照這個讀
    // 12-19 玩家建議「手機陀螺儀很容易亂飄」→ 防飄三招：
    //   ① 感應器偏差：手機幾乎不動（每秒 2.5 度內）超過 0.8 秒時，慢慢學這支手機本身的偏差，之後都先扣掉（便宜手機放著也會一直慢慢轉）
    //   ② 按螢幕那一下手機會晃：按下後 0.15 秒內不算（只影響平常轉視角，按住「扣」瞄準照算）
    //   ③ 慢慢轉回來也要算：以前每秒 3 度以下整個丟掉、以上也先扣 3 度 → 快轉出去、慢轉回來畫面就回不到原位；
    //      改成每秒 0.5～2.5 度之間漸漸算進來、2.5 度以上全算（不扣）；偏差已經扣掉，門檻可以低很多
    let rx = r.alpha, ry = r.beta; if (rx == null || ry == null) return;
    if (Math.abs(rx - GYRO.bx) < 2.5 && Math.abs(ry - GYRO.by) < 2.5) GYRO.still += dt; else GYRO.still = 0;
    if (GYRO.still > 0.8) { GYRO.bx = clamp(GYRO.bx + (rx - GYRO.bx) * Math.min(1, dt), -3, 3); GYRO.by = clamp(GYRO.by + (ry - GYRO.by) * Math.min(1, dt), -3, 3); }   // 模擬：轉出 30 度、15 秒慢慢轉回 → 以前差 27 度、現在 5～9 度；3 秒轉回 → 以前差 6～12 度、現在 1 度內
    rx -= GYRO.bx; ry -= GYRO.by;
    const yawR = a === 90 ? rx : a === 270 ? -rx : a === 180 ? -ry : ry;   // 繞螢幕直立軸：往左轉為正
    const pitR = a === 90 ? -ry : a === 270 ? ry : a === 180 ? -rx : rx;   // 繞螢幕橫軸：上緣往自己傾（往上看）為正
    if (oka) { const z = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - 4); okAimAdd(-z(yawR) * dt * 6, -z(pitR) * dt * 6); return; }   // 簡單操作：轉手機＝移動落點圈（左右轉＝左右，上緣往後倒＝深，往前＝近）
    if (GYRO.on) {   // 按住「扣」瞄準：照原本的
      const k = (Math.PI / 180) * 2.2 * dt; if (srtGyro(yawR, dt)) return;   // 發球拋出後：左右轉手機＝轉線   // 1.3 倍：手腕轉小一點就夠   /* 12-18 使用者「陀螺儀靈敏度再高一點」→ 1.7；12-17 晚 又說「再高一點」→ 2.2 */
      walk.yaw += yawR * k; walk.pitch = clamp(walk.pitch + pitR * k, -1.2, 1.1); walk.lookT = performance.now(); return;
    }
    // 平常轉視角（使用者 2026-11-17 要求）：不用校正正前方——畫面現在看哪裡就從哪裡開始，轉多少加多少，跟手指拖曳直接相加
    //   防抖：先平滑（一半新一半舊），每秒 3 度以下的小晃動不算，超過的部分才轉
    if (now - GYRO.tap < 150) { GYRO.sy = GYRO.sp = 0; return; }
    GYRO.sy = GYRO.sy * 0.5 + yawR * 0.5; GYRO.sp = GYRO.sp * 0.5 + pitR * 0.5;
    const dz = (v) => v * clamp((Math.abs(v) - 0.5) / 2, 0, 1);
    const y = dz(GYRO.sy), pt = dz(GYRO.sp); if (!y && !pt) return;
    const k = (Math.PI / 180) * dt * 1.7 * (VBSettings.values.gyroSens || 1); if (srtGyro(y, dt)) return;   /* 12-19 陀螺儀自己的靈敏度（設定→遊戲），不再跟手指拖曳綁在一起 */   /* 12-18 使用者「陀螺儀靈敏度再高一點」→ 轉 10 度畫面轉 13 度（手指拖曳不變）；12-17 晚 又說「再高一點」→ 轉 10 度畫面轉 17 度（扣球瞄準 1.7→2.2，一樣多三成） */
    if (typeof pfCam === 'function' && pfCam()) { pfGyro(y * k, pt * k, Math.abs(y) + Math.abs(pt) > 6); return; }   /* 手感試玩版：平常＝轉畫面，要扣、舉、發＝瞄準 */
    walk.yaw += y * k; walk.pitch = clamp(walk.pitch + pt * k, -1.2, 1.1);
    if (Math.abs(y) + Math.abs(pt) > 6) walk.lookT = now;   // 真的在轉才暫停視角輔助
  });

  // 搖桿（浮動，使用者 2026-11-17 要求）：螢幕左半邊任何地方按下去，搖桿就出現在手指底下；輕推＝走、手指拖出圈外＝跑（12-06 改）；
  //   放開就停、搖桿消失（12-08 使用者：平常不顯示）。右半邊空白處照舊是拖曳轉視角
  const zone = document.createElement('div'); zone.className = 'joy-zone'; zone.id = 'joy-zone'; joy.parentElement.prepend(zone);   // 放最前面：其他按鈕、面板都疊在它上面
  // 12-16 使用者：按住「舉」時右邊 42%（按鍵那一塊）變成很淡的背舉區＋小字卡「背舉」＋點擊圈，另一指點那裡＝換背舉（換了就收起來；正舉不用點）。只畫面，點擊照舊由下面的 pointerdown 處理
  const flip = document.createElement('div'); flip.className = 'tflip'; flip.id = 'tflip'; flip.hidden = true; flip.innerHTML = '<b>背舉</b>'; joy.parentElement.prepend(flip);
  let jid = null, jc = null, jsrc = null, jw = null;   // jsrc＝手指一開始按到的東西（對照螢幕上還有哪些手指）；jw＝重播／暫停時先按住的手指，恢復時還在就接上
  const joySet = (e) => {
    const R = joy.getBoundingClientRect().width / 2;
    let x = (e.clientX - jc[0]) / R, y = (e.clientY - jc[1]) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const run = m >= (walk.joyRun ? 1.3 : 1.45);   /* 12-21 使用者「移動變衝刺的範圍縮小…現在變成很難衝刺也很難用出撲救」→ 1.45 倍半徑就跑、退到 1.3 倍以內變回走；12-18 使用者「判斷跑步的範圍小一點點」→ 1.8 倍半徑就跑、退到 1.6 倍以內變回走（虛線圈跟著縮）； 2026-12-06 使用者：手機體力耗比較快 → 原本推到八成五就衝刺，改成拖出圈外（1.35 倍）才衝刺；12-16 使用者「只有多拉一點點就算跑步了」→ 要拖到兩倍半徑（外面那圈虛線）才跑，跑起來退到 1.75 倍以內才變回走（手指晃一下不會跑走跑走） */ walk.joy = { x, y }; walk.joyRun = run; walk.autoRun = false;
    joy.classList.toggle('run', run); tag.textContent = run ? '跑' : '走';
    knob.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
  };
  const joyStart = (e) => {
    /* 12-10 手機回報「按鍵當掉」：多指同時按時手機會漏掉搖桿的「放開」，jid 一直留著、之後搖桿再也推不動。
       搖桿只會有一根手指：又被按下＝上一根早就放開了，先收尾再重新開始（按鍵 12-05 已經這樣修過） */
    if (jid != null && e.pointerId !== jid) { tbAdd('stale'); joyEnd({ pointerId: jid }); }
    if (jid != null || !walk.on) return;
    if (walk.paused) { jw = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, el: e.currentTarget, src: e.target, touch: e.pointerType === 'touch' }; return; }   /* 12-23 玩家「很容易卡鍵」：重播一次 7～8 秒，這時先按住的手指以前整個不算，播完要放開重按 */
    e.preventDefault(); e.stopPropagation(); jid = e.pointerId; jsrc = e.pointerType === 'touch' ? e.target : null; tbAdd('joy'); tbLate(e); try { e.currentTarget.setPointerCapture(jid); } catch (er) { /* ignore */ }
    const box = joy.offsetParent ? joy.offsetParent.getBoundingClientRect() : { left: 0, top: 0 }, R = joy.offsetWidth / 2;
    joy.style.left = (e.clientX - box.left - R) + 'px'; joy.style.top = (e.clientY - box.top - R) + 'px'; joy.style.bottom = 'auto';
    jc = [e.clientX, e.clientY]; joy.classList.add('live'); joySet(e);
  };
  let jmv = 0; const joyMove = (e) => { if (e.pointerId === jid) { jmv = performance.now(); joySet(e); } };
  const joyEnd = (e) => {
    if (e.pointerId !== jid) return; if (e.isTrusted && e.type === 'pointercancel') tbAdd('jcancel'); jid = null; jc = null; jsrc = null; walk.joy = { x: 0, y: 0 }; walk.joyRun = false;
    joy.classList.remove('run', 'lock', 'live'); knob.style.transform = ''; tag.textContent = '左半邊按住＝移動'; joy.style.left = joy.style.top = joy.style.bottom = '';
  };
  for (const el of [zone, joy]) { el.addEventListener('pointerdown', joyStart); el.addEventListener('pointermove', joyMove); el.addEventListener('pointerup', joyEnd); el.addEventListener('pointercancel', joyEnd); el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === jid) tbAdd('jlost'); }); }
  /* 12-23 玩家「很容易卡鍵」：iPhone 常常手指還在螢幕上就把「手指追蹤」收走（lostpointercapture，正式站 719 場 1430 次、安卓 0 次），以前當成放開 → 搖桿停住、接球收手、扣球打不出去。
     現在追蹤被收走不算放開：同一根手指後面的移動、放開改從整個畫面收（FOLLOW）；連放開都沒收到時，用觸控事件附的「螢幕上還有哪些手指」對照，不在了就收尾（SYNC） */
  const FOLLOW = [(e) => { if (jw && e.pointerId === jw.id) { if (e.type === 'pointermove') { jw.cx = e.clientX; jw.cy = e.clientY; } else jw = null; } if (jid == null || e.pointerId !== jid || zone.contains(e.target) || joy.contains(e.target)) return; e.stopPropagation(); if (e.type === 'pointermove') joyMove(e); else joyEnd(e); }];
  const SYNC = [(has) => { if (jw && jw.touch && !has(jw.src)) jw = null; if (jid != null && jsrc && !has(jsrc)) { tbAdd('gone'); joyEnd({ pointerId: jid }); } }];
  for (const t of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(t, (e) => { for (const f of FOLLOW) f(e); }, true);
  for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, (e) => { const L = [...e.touches].map((q) => q.target); for (const f of SYNC) f((el) => L.includes(el), e); }, { capture: true, passive: true });
  /* 12-30 使用者真手機「滑按鈕沒反應、滑畫面才有用」：iPhone 收走手指追蹤以後 pointermove 可能不再來，觸控事件還在 → 0.06 秒沒收到就用觸控事件補（按鍵、搖桿都補） */
  const MOVES = [(c, t) => { if (jid != null && jsrc === c.target && t - jmv > 60) joySet(c); }];
  addEventListener('touchmove', (e) => { const t = performance.now(); for (const c of e.changedTouches) for (const f of MOVES) f(c, t); }, { capture: true, passive: true });
  const joyResume = () => { if (!jw || walk.paused || RP.on) return; const w = jw; jw = null; const ev = { pointerId: w.id, pointerType: w.touch ? 'touch' : '', clientX: w.x, clientY: w.y, target: w.src, currentTarget: w.el, preventDefault() {}, stopPropagation() {} }; joyStart(ev); if (jid === w.id) { tbAdd('jjoin'); joySet({ clientX: w.cx, clientY: w.cy }); } };
  const RELEASE = [() => { jw = null; if (jid != null) joyEnd({ pointerId: jid }); }];   /* 切到背景、來電、通知蓋住：手指放開收不到 → 全部當放開（下面按鍵也加進來） */
  const releaseAll = () => { for (const f of RELEASE) { try { f(); } catch (er) { /* ignore */ } } };   window.VBTouchRelease = releaseAll;   /* 12-11：遊戲裡跳出視窗（離開比賽？）時也全部當放開 */
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); }); addEventListener('pagehide', releaseAll); addEventListener('blur', releaseAll);
  tag.textContent = '左半邊按住＝移動';

  // 球會從頭上過：站著的舉球手高度碰不到（落到那個高度時離你超過 1.6 m）、跳起來的高度碰得到（1.2 m 內、0.9 秒內）
  const touchHighBall = () => {
    const H = vbManualSetHand().y;
    for (const b of balls) {
      if (b.rest > 0.3 || b.v.lengthSq() < 1) continue; const q = b.m.position; if (Math.hypot(q.x - walk.x, q.z - walk.z) > 8) continue;
      const hi = vbPredict(q, b.v, H + 0.7), lo = vbPredict(q, b.v, H); if (!hi || hi.t > 0.9) continue;
      if (Math.hypot(hi.x - walk.x, hi.z - walk.z) < 1.2 && (!lo || Math.hypot(lo.x - walk.x, lo.z - walk.z) > 1.6)) return true;
    }
    return false;
  };
  /* 1-2 使用者「球舉的比較矮的時候 沒辦法把球用右鍵打過去」：手機在地上按「扣」一定會起跳，電腦可以站著打。按下去那一刻決定跳不跳：
     最高點沒比網子高多少的球（2.65 公尺以下，離網 2 公尺以上算 2.75）不管多早按，跳起來扣都過不去（量過，0%）→ 不跳、站著打。最高 2.9 公尺以下的，要已經掉到網子以下、跳起來也來不及才算。
     其他一律照舊起跳：手邊碰不到、教練還沒拋好、隊友可能要先碰（快攻手比舉球員先跳）、舉球員第二下（站著推容易掛網） */
  const touchLowBall = () => {
    if (walk.jumpPrep || walk.setAim || walk.setQ || walk.hold || walk.emote || walk.dive || walk.down > 0 || walk.sit || (VM.on && (VM.phase !== 'rally' || (vmSecond() && vbIsSetter())))) return false;
    const y0 = walk.yaw, y1 = typeof pfAimYaw === 'function' ? pfAimYaw() : null; if (y1 != null) walk.yaw = y1; const H = vbHand(); walk.yaw = y0;   // 手感試玩版：按下去身體會轉回畫面前方，用轉完以後的手算
    const top = NETS[state.net].h + BALL_R, vel = walk.vel || [0, 0], R = VB_REACH.atk * (VB.assist ? 1.12 : 1);
    for (const b of balls) {
      const q = b.m.position, v = b.v; if (b.rest > 0.3 || b.floorHit || b.next || b.float || b.held || v.lengthSq() < 0.5 || (b.mine && performance.now() - b.mineT < 250) || Math.hypot(q.x - H.x, q.z - H.z) > 6 || !vbOwnSide(b)) continue;
      const up = Math.min(0, -9.8 + (b.acc ? b.acc.y : 0)) || -9.8, peak = q.y + v.y * v.y / (-2 * up), at = (t) => q.y + v.y * t + 0.5 * up * t * t, k = 0.12 * VB.ts;   // k＝按下去到離地，最快也要 0.1 秒多
      if (peak >= top + (Math.abs(vbCourt()?.lx || 0) > 2 ? 0.22 : 0.12) && !(peak < top + 0.37 && v.y + up * k < 0 && at(k) < top)) continue;
      let d = 9, T = 0; for (let t = 0; t <= 0.9; t += 0.02) { const g = t * VB.ts, e = Math.hypot(q.x + v.x * g - H.x - vel[0] * t, at(g) - H.y, q.z + v.z * g - H.z - vel[1] * t); if (e < d) { d = e; T = t; } }
      if (d > R - 0.07) continue;
      if (VM.on && vmTouchNow().n !== 2) {   // 還沒舉：隊友離那裡比我近（或差不多）＝可能是他的球，照舊起跳
        const g = T * VB.ts, [x, z] = vmL(q.x + v.x * g, q.z + v.z * g), me = vmPosNow(vmMe()), my = Math.hypot(me.x - x, me.z - z);
        if ((VM.team[vmTeamOf(vmMe())] || []).some((id) => { const p = id === vmMe() ? null : vmPosNow(id); return p && Math.hypot(p.x - x, p.z - z) < Math.max(1.5, my + 0.8); })) continue;
      }
      return true;
    }
    return false;
  };
  // 撲的方向＝搖桿推的方向（換成場上的方向，跟走路用同一個算法）；幾乎沒推＝null
  const touchDiveDir = () => (Math.hypot(walk.joy.x, walk.joy.y) < 0.15 ? null : vbDivePush());
  // 12-29 使用者「要」：滑「撲救」鍵也能選撲的方向。按下去照舊馬上撲（看搖桿），手指滑 14 點以上＝人在途中轉過去；滑的方向再差 20 度以上才再轉一次
  const diveSlide = (p, dx, dy) => {
    if (!KNOB_ON || Math.hypot(dx, dy) < 14) return null; const a = Math.atan2(dy, dx); if (p.da != null && Math.abs(Math.atan2(Math.sin(a - p.da), Math.cos(a - p.da))) < 0.35) return null;
    p.da = a; return vbDivePush(dx, dy);
  };
  // 五顆鈕：每顆有 down／move／up
  const ACT = {
    spike: {
      down(p) {
        p.hold = !!walk.hold; p.yaw = walk.yaw; p.pitch = walk.pitch; p.depth = VB.aimDepth ?? 6; walk.touchAim = null;
        p.sv = p.hold || !!walk.jserve; p.gyro = (p.sv ? gyroWant() : spkGyro()) && gyroLive(); GYRO.on = p.gyro; GYRO.sv = p.sv; GYRO.hd = !p.sv; GYRO.by1 = p.sv ? '' : p.gyro ? 'gyro' : 'drag'; p.sx = p.sy = 0;   // 扣球照「扣球瞄準」選的，一次只有一種；發球照舊（有陀螺儀就用）
        if (p.hold) { if (vbAtServeLine()) vbTossStart('touch'); return; }   // 拿著球：按住蓄力拋球（可以同時拖曳瞄準），放開才拋
        p.pf = typeof pfCam === 'function' && pfCam();   /* 新手感：轉手機直接瞄。12-26 使用者「扣球的部分是不是只要陀螺儀…我覺得陀螺儀那個就好」：有陀螺儀就只用轉的，拉按鈕不算；沒有陀螺儀、或在設定關掉的才用拉的 */
        TOUCH.aim = p.gyro || p.pf ? { view: true } : touchAimOf(0, 0);
        const ground = !walk.air && !walk.jserve; p.low = ground && touchLowBall(); p.gnd = ground && !walk.jumpPrep && !p.low;
        if (walk.swing?.tap && !walk.swing.done && (p.ts ?? performance.now()) - walk.swing.tap > TAP_GAP) walk.swing = null;   // 12-26 剛剛在地上點一下起跳、還沒碰到球：空中再按＝重新來（點＝吊球、按住＝蓄力）；沒再按就跟以前一樣自己揮
        vbPrimaryDown(false);   // 空中＝開始蓄力；地上＝準備（起跳那一刻開始蓄力）
        if (ground && !p.low && walk.chargeArmGround) vbJump('attack');   // 矮球（p.low）站著：點一下＝吊過去（電腦右鍵）、按住再放＝打過去（電腦左鍵）
      },
      move(p, dx, dy, e) {
        // 發球（12-16 玩家回報：抬頭瞄遠，落點圈反而沉到畫面下面、被手上的球擋住）：左右拖＝方向、上下拖＝遠近，鏡頭不跟著抬頭（vbServeView 固定角度）
        const gy = p.gyro && (p.sv ? gyroWant() : spkGyro());   // 按著的時候才關掉：這一下就改回拖曳
        if (p.hold) { if (!gy) walk.yaw = p.yaw - dx * 0.005; srvDrag(p.depth, dy); return; }
        if (p.sv && srtPull(p, dx, gy)) return;   // 發球拋出後：左右滑＝轉線（開著陀螺儀也能滑，滑了這一下就聽手指的）
        if (p.pf && !gy && !p.sv) { const [x, y] = spkPull(dx, dy); walk.yaw -= x - p.sx; walk.pitch = clamp(walk.pitch - (y - p.sy), -1.2, 1.1); p.sx = x; p.sy = y; walk.lookT = performance.now(); return; }   // 扣球：照手指離按下去的地方多遠，滑回來就回正中間
        if (p.pf && !gy) { if (p.mx == null) { if (Math.hypot(dx, dy) < 14) return; p.mx = e.clientX; p.my = e.clientY; } const k = 0.008 * VBSettings.values.sensitivity; walk.yaw -= (e.clientX - p.mx) * k; walk.pitch = clamp(walk.pitch - (e.clientY - p.my) * k * 0.6, -1.2, 1.1); walk.lookT = performance.now(); p.mx = e.clientX; p.my = e.clientY; return; }
        if (gy) return;   // 轉手機瞄準時，手指不小心滑動不算
        TOUCH.aim = touchAimOf(dx, dy);
      },
      up(p, dx, dy, dur) {
        const tapped = () => { if (p.gnd && (p.held ?? dur) < 160 && walk.swing && !walk.jserve) walk.swing.tap = p.tu ?? performance.now(); };   // 地上點一下：起跳、球到手邊就打（跟以前一樣）；記下時間，空中再按就換成那一下
        const aim = TOUCH.aim; TOUCH.aim = null; GYRO.on = GYRO.hd = false;
        if (p.hold) { if (!vbTossRelease('touch') && walk.hold && !vbAtServeLine()) vbPrimaryDown(false); return; }
        if (walk.charge && walk.air && !walk.jserve && dur < 160 && Math.hypot(dx, dy) < 14) {   // 空中輕點＝吊球
          walk.charge = null; vbChgHud(); walk.chargeArm = null; walk.chargeArmGround = false; vbAttack(true); tapped(); return;
        }
        if (p.low && !walk.air && walk.chargeArm && (p.held ?? dur) + (p.pre || 0) < 160 && Math.hypot(dx, dy) < 14) { walk.chargeArm = null; walk.chargeArmGround = false; vbAttack(true); if (walk.swing) { walk.swing.low = true; walk.swing.dump = false; } return; }   // p.pre＝早按：落地前已經按了多久
        if (aim && !aim.view && !walk.jserve) {   /* 轉手機瞄準＝直接用現在的視角（跟電腦一樣），不用另外給偏移 */ const ta = { dyaw: aim.dyaw, pitch: aim.pitch }; walk.touchAim = ta; setTimeout(() => { if (walk.touchAim === ta) walk.touchAim = null; }, 1200); }   // 揮臂後 0.6 秒內碰到球才用得到
        const g = walk.chargeArmGround && walk.chargeArm && !walk.air; walk.chargeArm = null; walk.chargeArmGround = false;   // 跟電腦放開左鍵一樣
        if (walk.charge) vbChargeRelease(); else if (g) { vbAttack(false); if (p.low && walk.swing) walk.swing.low = true; }
        tapped();
      },
    },
    dive: { down(p) {
      if (walk.hold || walk.jumpPrep || (walk.jserve && !walk.jserve.hit)) return;   // 拿著球、正要起跳、正在發球：不撲
      if (walk.air || walk.dive || walk.down > 0) return;
      if (walk.setAim) vbManualSetCancel(); if (walk.ohQ) vbOverheadCancel();
      vbDive((p && p.ox != null && diveSlide(p, p.cx - p.ox, p.cy - p.oy)) /* 早按、等著的時候就滑了 */ || touchDiveDir());
    }, move(p, dx, dy) { if (!walk.dive || walk.dive.t > DIVE_TURN) return; const d = diveSlide(p, dx, dy); if (d) vbDive(d, true); },
      up(p, dx, dy, dur) { if (dur !== 999) ACT.dive.move(p, dx, dy); } },   // 滑得很快：最後一小段跟著放開一起來
    bump: { down(p) { if (walk.setAim) vbManualSetCancel(); vbReceive(); p.rt = 0; }, move(p, dx) { if (walk.recv && walk.recv.hold) walk.recvAim = clamp(p.rt + dx * 0.005, -0.8, 0.8); }, up() { vbReceiveEnd(); } },   // 按住接球鈕；按著左右拖＝轉手臂平台
    block: {
      down(p) { if (walk.setAim) vbManualSetCancel(); vbJump('block'); p.blk = walk.blkAim || 0; },
      move(p, dx) { if (walk.air && walk.air.block) walk.blkAim = clamp(p.blk + dx * BLKT_KEY, -0.5, 0.5); },   // 12-30 使用者試過選「快」：滑約 42 像素手就到底（以前 125）；跟攔網教學同一個數字（13-z-block-teach.js）
    },
    set: {
      down(p) {
        // 12-08 使用者：球會從頭上過（站著舉碰不到、跳起來碰得到）：按「舉」自動跳起來舉，離地後才開始舉
        if (!walk.air && !walk.hold && touchHighBall()) {
          vbJump('attack'); if (walk.jumpPrep) walk.jumpPrep.set = true;   /* 為了舉球跳的：手感試玩版的扣球鏡頭不拉 */
          p.jw = true; const t0 = performance.now();
          const wait = () => { if (!p.jw) return; if (!walk.air) { if (performance.now() - t0 < 450) requestAnimationFrame(wait); else p.jw = false; return; } p.jw = false; vbManualSetPrepare(false); if (walk.setAim) { p.man = true; p.mx = p.x; p.my = p.y; p.sr = 0; if (walk.setAim.hold) { walk.setAim.chargingAt = p.rel ? performance.now() - p.rel + t0 : t0; setHoldPull(p, { clientX: p.cx, clientY: p.cy }); } if (p.rel) vbManualSetRelease(); else TOUCH.setId = p.id; } };   /* 12-23 已經放開的就不記手指，不然之後「按在鍵旁邊也算」一直失效 */
          requestAnimationFrame(wait); return;
        }
        // 12-01：跟電腦的 Q 一樣（正舉、上手接球、第三球送過網）
        const had = !!walk.hold; vbManualSetPrepare(false);
        if (walk.setAim) { p.man = true; p.mx = p.x; p.my = p.y; p.sr = 0; TOUCH.setId = p.id; } else if (had && !walk.hold) p.man = true;
      },
      move(p, dx, dy, e) {
        if (p.man) {   // 拖曳＝轉視角瞄準（左右＝方向、往上拖＝高球）
          if (!walk.setAim || walk.setAim.shot || (typeof setHoldPull === 'function' && setHoldPull(p, e))) return;
          const k = 0.005 * VBSettings.values.sensitivity, kf = typeof pfCam === 'function' && pfCam(), kx = kf ? k * 2 : k, ky = kf ? k * 1.25 : k;   /* 12-27 使用者「舉球…靈敏度要高一點點」：左右 1.6→2、上下 1→1.25 倍，轉手機 1.25 倍 */
          const xr = e.clientX - p.x, sl = kf && !walk.setAim.back && (xr > 0 || p.sr) ? setSlide(Math.max(0, xr), innerWidth - p.x, kx) : null;   /* 往右滑＝往 2 號位（11-y-z-set-raw.js）；往左照舊 */
          walk.setAim.rt = sl != null && xr >= 13;   // 真的往右滑了（跟「全」一樣 13 像素）：點一下也不會舉給左邊跳起來的人
          if (sl != null) { walk.yaw -= sl - p.sr + (Math.min(0, xr) - Math.min(0, p.mx - p.x)) * kx; p.sr = sl; } else walk.yaw -= (e.clientX - p.mx) * kx;
          walk.pitch = clamp(walk.pitch - (e.clientY - p.my) * ky * 0.85, -1.2, 1.1); walk.lookT = performance.now();
          p.mx = e.clientX; p.my = e.clientY;
        } },
      up(p, dx = 0, dy = 0) { if (p.jw) { p.rel = performance.now(); return; } TOUCH.setId = null; if (p.man) { if (walk.setAim && !walk.setAim.shot) { if (typeof setHoldPull === 'function') setHoldPull(p, { clientX: p.x + dx, clientY: p.y + dy }); /* 滑得很快：最後一小段跟著放開一起來 */ vbManualSetRelease(); } } },
    },
    pass: { down() { passToFacing(); } },
  };
  /* 12-14 簡單操作：四顆鍵位置和功能都固定，按什麼做什麼（動作在 11-y-one-key.js）；按著滑＝瞄準 */
  const okPr = (k) => ({ down() { okPress(k); }, move(p, dx, dy) { okSwipe(dx, dy); }, up(p, dx, dy, dur) { if (dur !== 999) okSwipe(dx, dy); okRelease(); } });
  const OKA = { bump: okPr('recv'), set: okPr('set'), block: okPr('block'), spike: {
    down(p) { if (walk.hold) { p.srv = true; ACT.spike.down(p); GYRO.on = false; OK1.srv = [0, 0]; return; } okPress(walk.jserve && !walk.jserve.hit ? 'serve2' : 'spike'); },
    move(p, dx, dy) { if (p.srv) OK1.srv = [dx, dy]; else okSwipe(dx, dy); },
    up(p, dx, dy, dur) { if (p.srv) { okAimKeep(); ACT.spike.up(p, dx, dy, dur); OK1.srv = null; } else { if (dur !== 999) okSwipe(dx, dy); okRelease(); } } } };
  const actOf = (k) => (okOn() && OKA[k] ? OKA[k] : ACT[k]);
  /* 12-30 使用者「我按了那個按鈕啦 去別的方向 要不會按到別的按鈕」：一根手指按下哪顆，到放開為止都只算那顆；滑過、停在、放開在別顆上，別顆都沒反應，原本那顆也不會取消
     （12-06～12-29 是滑到另一顆就換成那顆；每顆鍵都能滑方向以後就變成誤按） */
  const RESUME = [joyResume], PRESS = new Map(), fake = (e) => ({ type: 'pointerdown', pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, src: e.src, preventDefault() {}, stopPropagation() {} });
  // 12-29 早按也算：手指還按著＝從現在開始算這一下；已經放開＝點一下
  const earlyAct = { bump: 'recv', block: 'block', spike: 'spike', dive: 'dive' };
  const earlyPad = (b, A, cur) => {
    const k = b.dataset.act; if (A !== ACT[k] || !earlyAct[k] || (k === 'spike' && walk.air && !walk.air.block)) { EARLY.q = null; return false; }   // 扣球空中再按「扣」＝空中再揮一下，照舊
    return earlyAdd(earlyAct[k], (q) => {
      const now = performance.now(), p = q.rel ? null : cur(); if (!q.rel && !(p && p.early)) return;
      const r = p || { id: -1, x: 0, y: 0, cx: 0, cy: 0 }; r.early = false; r.x = r.cx; r.y = r.cy; r.t = r.ts = now; r.pre = now - q.t; A.down(r);
      if (!p && k === 'spike') { r.tu = now; r.held = Math.min(120, q.dur * 1000); r.pre = q.dur * 1000 - r.held; A.up(r, 0, 0, r.held); }
    });
  };
  /* 12-29 使用者：滑按鍵選方向時「按鈕也有跟著被滑動 有在操控蘑菇頭的那種感覺」：底座留在原位、鍵帽跟著手指、最遠半顆鍵、放開彈回中間。
     只動畫面（.tic＝鍵帽、.tt＝字，用 transform 不重排），判定和可以按的範圍都不變。正式站也開 */
  const KNOB_LIVE = true;   // 12-29 使用者「可以上正式」
  const KNOB_ON = KNOB_LIVE;
  const knobSet = (k, t, tr) => { for (const el of k.els) { el.style.transition = tr; el.style.transform = t; } };
  const knobNew = (b, e, w) => (KNOB_ON && !okOn() && w && b.offsetWidth ? { x: e.clientX, y: e.clientY, sc: w / b.offsetWidth, r: w * 0.62, els: b.querySelectorAll('.tic, .tt'), on: false } : null);   // w＝按下去縮小後的寬
  const knobMove = (b, k, e) => { if (!k) return; const dx = e.clientX - k.x, dy = e.clientY - k.y, d = Math.hypot(dx, dy); if (!k.on) { if (d < 4) return; k.on = true; b.classList.add('drag'); } const m = Math.min(1, k.r / (d || 1)) / k.sc; knobSet(k, `translate(${(dx * m).toFixed(1)}px, ${(dy * m).toFixed(1)}px)`, 'none'); };
  const knobEnd = (k) => { if (k && k.on) knobSet(k, '', ''); return k && k.on ? 150 : 0; };   // 彈回去要看得到：按下去的樣子多留 0.15 秒
  let lastPR = null;   // 「接」「舉」最後按的是哪一下：兩顆都按著時，落地、站起來只接後按的那顆
  // 1-2 後按的先放開、先按的還按著：把「等著接上」還給它（以前鍵亮著、站起來人卻不做）。q.pv＝按下這顆時另一顆按著的那一下，q.pw＝它那時在等
  const prBack = (q) => {
    const o = q.pv; if (lastPR !== q) return; lastPR = o && !o.end ? o : null; if (!lastPR || !q.pw) return;
    if (walk.paused || walk.dive || walk.down > 0 || (walk.air && walk.air.block)) { o.wait = true; if (typeof EARLY !== 'undefined') EARLY.q = null; }
  };
  const DROP = [];   // 每顆動作鍵：現在按著的當放開（rpPad 用）
  for (const b of pad.querySelectorAll('button[data-act]')) {
    let A = ACT[b.dataset.act], p = null, w = null;   // w＝暫停時先按住的手指（只有「接」「舉」這種按住型的）
    const can = b.dataset.act === 'bump' || b.dataset.act === 'set';
    PRESS.set(b, (e) => down(e));
    const down = (e) => {
      e.preventDefault(); e.stopPropagation();
      /* 12-05 手機回報攔網之後按鈕卡住、前面按得到後面按不到：上一次按的「放開」沒收到（多指同時按時手機會漏），p 一直留著，之後每次按都被擋掉。
         同一顆鈕不可能同時被兩根手指按：又被按下＝上一次早就放開了，先當取消收尾再重新開始 */
      if (p && e.pointerId !== p.id) { tbAdd('stale'); end({ type: 'pointercancel', pointerId: p.id, clientX: p.x, clientY: p.y, preventDefault() {}, stopPropagation() {} }); }
      if (p) return;
      const src = e.src !== undefined ? e.src : e.pointerType === 'touch' ? e.target : null; w = null;
      if (!ok()) { if (walk.on && !window.__rkOn) pressNo(RP.on ? pressSkip() : b, b.dataset.act); tbAdd('off'); if (RP.on) tbAdd('offR'); else if (walk.paused) tbAdd('offP'); if (can && walk.on && walk.paused && !RP.on /* 重播中鍵是藏起來的：按到不記，播完不會自己動 */) w = { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, src }; return; }
      { const k = b.dataset.act; tbAdd(k); keyPress(k); tbLate(e, k, jid != null || TOUCH.press != null); if (walk.dive || walk.down > 0) tbAdd('down'); else if (k === 'block' && (walk.jumpPrep || walk.air)) tbAdd('busy'); }
      A = actOf(b.dataset.act); p = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, ox: e.clientX, oy: e.clientY, src, t: performance.now(), ts: e.timeStamp || performance.now() }; TOUCH.press = b.dataset.act; if (can) { if (lastPR) { p.pv = lastPR; p.pw = !!lastPR.wait; lastPR.wait = false; } lastPR = p; }
      try { b.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
      clearTimeout(b._rel); b._dn = performance.now(); b.classList.add('on'); b.classList.remove('rel', 'drag'); buzz();
      const PA = pressNow(), PQ = typeof EARLY !== 'undefined' ? EARLY.q : null, PS = pressStuck();   // 12-29 按了沒反應＝這顆鍵抖一下（08-z-press.js）
      const EK = earlyPad(b, A, () => p), EQ = EK || !EARLY.on ? null : EARLY.q; if (EK) p.early = true;   // 12-29 早按也算：快落地、快站起來時按的先記著（11-y-early.js）
      if (((walk.dive || walk.down > 0) && (A === ACT.bump || A === ACT.set)) || (A === ACT.set && walk.air && walk.air.block)) p.wait = true; else if (!EK) A.down && A.down(p); if (EQ && !EK) EQ.r = walk.recv; if (!(p && (p.wait || p.early)) && !pressDid(PA, PQ, PS)) pressNo(b, b.dataset.act);   // 12-23 倒地時先按住「接」「舉」：站起來手指還在就接上（resume）
      TOUCH.last = { act: b.dataset.act, t: performance.now() };   // 12-20 碰到球時閃哪顆鍵（touchHitFx）
      { const ic = b.querySelector('.tic'), q = b.getBoundingClientRect(); if (ic && q.width) { const r = document.createElement('i'); r.className = 'trip'; r.style.left = (e.clientX - q.left) / q.width * 100 + '%'; r.style.top = (e.clientY - q.top) / q.height * 100 + '%'; ic.appendChild(r); setTimeout(() => r.remove(), 450); } if (p) p.kn = knobNew(b, e, q.width); }   // 12-20 手指那裡一圈波紋
    };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointermove', (e) => {
      if (p && e.pointerId === p.id) move(e);
    });
    const move = (e) => {
      e.stopPropagation(); p.mv = performance.now(); p.cx = e.clientX; p.cy = e.clientY; knobMove(b, p.kn, e);
      if (!p.early) A.move && A.move(p, e.clientX - p.x, e.clientY - p.y, e);
    };
    const end = (e) => {
      if (!p || e.pointerId !== p.id) return; e.preventDefault(); e.stopPropagation();
      if (e.isTrusted && e.type === 'pointercancel') tbAdd('cancel');
      const q = p; p = null; q.end = true; if (can) prBack(q); TOUCH.press = null; clearTimeout(b._rel); b._rel = setTimeout(() => { b.classList.remove('on', 'drag'); b.classList.add('rel'); b._rel = setTimeout(() => b.classList.remove('rel'), 300); }, Math.max(knobEnd(q.kn), 140 - (performance.now() - b._dn)));   // 12-20 放開彈回來；12-29 使用者「按鍵回饋目前沒有感受」：點得再快，按下去的樣子也至少留 0.14 秒
      if (q.early) { if (e.type === 'pointercancel') { if (EARLY.q) EARLY.q = null; } else earlyUp(earlyAct[b.dataset.act]); return; }
      if (e.type === 'pointercancel') { if (A === ACT.set) { q.jw = false; /* 12-23 跳起來舉、還沒離地就中斷：不再抬手（以前會一直舉著） */ TOUCH.setId = null; if (q.man) vbManualSetCancel(); setMenuClose(false); } else if (A === ACT.spike) { TOUCH.aim = null; GYRO.on = GYRO.hd = false; walk.chargeArm = null; walk.chargeArmGround = false; walk.charge = null; vbChgHud(); } else A.up && A.up(q, 0, 0, 999); return; }
      if (q.wait && !(typeof EARLY !== 'undefined' && EARLY.q)) pressNo(b, b.dataset.act);   // 倒地時按「接」「舉」等站起來，還沒站起來就放開＝這一下沒做
      q.tu = e.timeStamp || performance.now(); q.held = q.tu - q.ts;   // 手指真正按了多久（手機卡住時，程式處理到的時間會比較長）
      A.up && A.up(q, e.clientX - q.x, e.clientY - q.y, performance.now() - q.t); if (A === ACT.bump) earlyUp('recv');
    };
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    b.addEventListener('lostpointercapture', (e) => { if (p && e.pointerId === p.id) tbAdd('lost'); });   // 手指追蹤被收走：不算放開（見上面 FOLLOW／SYNC）
    FOLLOW.push((e) => {
      if (w && e.pointerId === w.pointerId) { if (e.type === 'pointermove') { w.clientX = e.clientX; w.clientY = e.clientY; } else w = null; }
      if (!p || e.pointerId !== p.id || b.contains(e.target)) return; if (e.type === 'pointermove') move(e); else end(e);
    });
    MOVES.push((c, t) => { if (p && p.src === c.target && t - (p.mv || 0) > 60) { move({ type: 'pointermove', pointerId: p.id, clientX: c.clientX, clientY: c.clientY, stopPropagation() {} }); p && (p.mv = 0); } });
    SYNC.push((has, e) => {
      if (w && w.src && !has(w.src)) w = null;
      if (!p || !p.src || has(p.src)) return; tbAdd('gone');
      const q = [...e.changedTouches].find((c) => c.target === p.src); end({ type: q && e.type === 'touchend' ? 'pointerup' : 'pointercancel', pointerId: p.id, clientX: q ? q.clientX : p.cx, clientY: q ? q.clientY : p.cy, preventDefault() {}, stopPropagation() {} });
    });
    // 每格：暫停完、站起來了，手指還按著「接」「舉」就接上
    RESUME.push(() => {
      if (w && ok()) { const f = fake(w); w = null; tbAdd('join'); down(f); return; }
      if (!p || !can || A !== ACT[b.dataset.act]) return;
      if (walk.paused) { p.wait = lastPR === p; return; }
      if (!p.wait || !ok() || walk.dive || walk.down > 0 || (walk.air && walk.air.block)) return; p.wait = false;
      if (A === ACT.bump ? walk.recv || walk.hold || skill.mode : walk.setAim || SETM.m || walk.hold) return;
      tbAdd('join'); p.x = p.cx; p.y = p.cy; p.t = performance.now();
      A.down(p);
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    const drop = () => { w = null; if (p) end({ type: 'pointercancel', pointerId: p.id, clientX: p.x, clientY: p.y, preventDefault() {}, stopPropagation() {} }); }; RELEASE.push(drop); DROP.push(drop);
  }
  // 簡單操作：手指沒點準，點在按鍵旁邊（鍵半徑的 2.2 倍內）也算最近的那顆
  addEventListener('pointerdown', (e) => {
    if (e.target !== renderer.domElement || !okOn() || RP.on || walk.paused || SETM.m || document.body.classList.contains('tb-edit') || !ok()) return;
    let best = null; for (const k of Object.keys(OKA)) { const b = pad.querySelector(`button[data-act="${k}"]`), q = b.getBoundingClientRect(); if (!q.width || b.classList.contains('tgone')) continue; const d = Math.hypot(e.clientX - q.left - q.width / 2, e.clientY - q.top - q.height / 2) / (q.width / 2), g = d * q.width; if (d < 2.2 && (!best || g < best.g)) best = { b, g }; }
    if (best) PRESS.get(best.b)(e);
  }, true);
  // 12-16 使用者「實際按到的範圍可以比按鍵在畫面上大一點，手指沒按準有容錯；但兩顆按鍵不能有交界，不然不知道按到哪顆」：
  //   每顆鍵外面多一圈看不見的範圍：最多多半徑的 35%（至少 10、最多 26 像素），而且只能用到跟最近那顆鍵中間空隙的一半（留 4 像素不算任何一顆）→ 兩顆的範圍永遠碰不到
  //   按著舉（另一指點背舉區）、舉球輪盤、調整按鍵、精華、暫停時不算
  addEventListener('pointerdown', (e) => {
    if (okOn() || RP.on || walk.paused || SETM.m || walk.setAim || TOUCH.setId != null || document.body.classList.contains('tb-edit') || !ok()) return;
    const tg = e.target; if (!tg || (tg.closest && tg.closest('button, a, input, select, #joy, .joy-zone, #tmenu, #tflip')) || (tg !== renderer.domElement && !pad.contains(tg))) return;
    const L = []; for (const b of pad.querySelectorAll('button[data-act]')) { if (b.hidden || b.classList.contains('tgone') || !PRESS.has(b)) continue; const q = b.getBoundingClientRect(); if (!q.width || getComputedStyle(b).visibility === 'hidden') continue; L.push({ b, x: q.left + q.width / 2, y: q.top + q.height / 2, r: Math.min(q.width, q.height) / 2 }); }
    let best = null;
    for (const k of L) {
      let gap = 1e9; for (const o of L) if (o !== k) gap = Math.min(gap, Math.hypot(o.x - k.x, o.y - k.y) - o.r - k.r);
      const ext = Math.max(0, Math.min(clamp(k.r * 0.35, 10, 26), gap / 2 - 2)), d = Math.hypot(e.clientX - k.x, e.clientY - k.y) - k.r;
      if (d > 0 && d <= ext && (!best || d < best.d)) best = { b: k.b, d };
    }
    if (best) PRESS.get(best.b)(e);
  }, true);
  // 按鍵裡面：大字（.tt）；.tic 只拿來放手指的波紋。字用英文或中文在設定→控制選，預設英文（12-20 使用者）；自己發球時右下那顆換成「發球」
  for (const b of pad.querySelectorAll('button[data-act]')) {
    if (!/^(spike|set|bump|block|dive)$/.test(b.dataset.act)) continue;
    b.setAttribute('aria-label', b.textContent.trim().slice(0, 1)); b.classList.add('ticon'); b.innerHTML = '<em></em><i class="tic" aria-hidden="true"></i><i class="okdot" aria-hidden="true"></i><u class="tt" aria-hidden="true"></u><b>' + b.getAttribute('aria-label') + '</b>';   /* em（時機圈）、okdot（瞄準點）、b（字）：只有簡單操作時顯示 */
  }
  const SHN = { 'A 快': 'A', 'B 快': 'B', '背快': 'BACK', '平快': 'FLAT', '高球': 'HIGH' }; let shNm = ''; const shTag = document.createElement('s'); shTag.className = 'shn'; shTag.setAttribute('aria-hidden', 'true'); pad.querySelector('button[data-act="set"]').appendChild(shTag);
  const TXT = { en: { spike: 'SPIKE', set: 'SET', bump: 'BUMP', block: 'BLOCK', dive: 'DIVE', serve: 'SERVE' }, zh: { spike: '扣球', set: '舉球', bump: '接球', block: '攔網', dive: '撲救', serve: '發球' } };
  const padText = () => { const zh = VBSettings.values.btnLang === 'zh'; document.body.classList.toggle('btn-zh', zh);
    for (const b of pad.querySelectorAll('button.ticon[data-act]')) {
      const k = b.dataset.act === 'spike' && pad.classList.contains('srv') ? 'serve' : b.dataset.act, t = k === 'set' && shNm ? (zh ? shNm : SHN[shNm]) : TXT[zh ? 'zh' : 'en'][k], tt = b.querySelector('.tt');
      if (tt.textContent !== uiT(t)) tt.textContent = t;
    } };
  padText(); addEventListener('vb-settings-change', padText);
  // 自訂按鍵位置（2026-12-02 使用者）：左下「調整按鍵」→ 拖曳每顆鈕 → 完成；存在這台手機（localStorage）
  //   12-05：可調大小（點一顆鈕再拉「大小」，或按「全部」一起調）；預設位置改過，換新的存檔名，舊的位置不會蓋掉新預設
  //   存的格式：{ 按鍵: [x 位移, y 位移, 大小倍數] }，位移 null＝照預設位置
  {
    const TOUCH_DEF = {};   // 12-08 管理平台「手機按鍵」存的全體預設（在 852×393 畫面量的位移，格式同下）；{}＝照 style.css。玩家自己調過的那顆按鍵以玩家的為準
    const KEY = 'vb.touchLayout2', load = () => { let L = {}; try { L = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (er) { L = {}; } if (L.jump) { L.dive = L.dive || L.jump; delete L.jump; }   /* 12-26「跳」換成「撲救」：自己調過的位置和大小照用 */ return Object.assign(JSON.parse(JSON.stringify(TOUCH_DEF)), L); };
    // 12-14 使用者「手機接球改成最大的那個按鈕」：預設位置換了（接最大、左攔、中扣、上舉）。以前自己拖過位置的人（存檔沒有 _v）照他原本的，不然沒拖過的鍵會跑到他擺的鍵上面；按「重設」＝換成新的
    const oldPos = () => { const L = load(); return !L._v && Object.values(L).some((v) => Array.isArray(v) && v[0] != null); };
    // 12-26 新排法（撲在接旁邊，body.pad-row）：自己動過位置或大小、還是舊排法的人先不換，不然沒動過的鍵會疊到他擺的鍵；按「重設」＝換成新的
    const mine = (L) => Object.values(L).some((v) => Array.isArray(v) && (v[0] != null || (v[2] && v[2] !== 1))), rowPos = () => { const L = load(); return L._v >= 3 || !mine(L); };
    const save = (L) => { if (!oldPos()) L._v = rowPos() ? 3 : 2; try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (er) { /* ignore */ } };
    const apply = () => { const L = load(); document.body.classList.toggle('bump-big', !oldPos()); document.body.classList.toggle('pad-row', rowPos()); for (const b of pad.querySelectorAll('button[data-act]')) { const v = L[b.dataset.act] || []; if (v[0] != null) { b.style.setProperty('--dx', v[0] + 'px'); b.style.setProperty('--dy', v[1] + 'px'); } else { b.style.removeProperty('--dx'); b.style.removeProperty('--dy'); } if (v[2] && v[2] !== 1) b.style.setProperty('--k', v[2]); else b.style.removeProperty('--k'); } };
    apply(); window.vbTouchLayoutApply = apply;   /* 設定 → 控制（手機）用 */
    const eb = document.createElement('button'); eb.type = 'button'; eb.className = 'tlay'; eb.id = 'tlay'; eb.hidden = true; eb.textContent = '調整按鍵'; $('tmenu').after(eb);
    const bar = document.createElement('div'); bar.className = 'tlay-bar'; bar.hidden = true; bar.innerHTML = '<span>拖曳移位置・點一顆調大小</span><label class="tlay-size"><b data-l="name">全部</b><input type="range" min="70" max="160" step="5" value="100" aria-label="按鍵大小"><output>100%</output></label><button type="button" data-l="all">全部</button><button type="button" data-l="reset">重設</button><button type="button" data-l="done">完成</button>'; $('tmenu').after(bar);
    let sel = null;   // 正在調大小的按鍵（null＝全部）
    // 12-16 使用者「玩家自訂面板時也要確保按鍵不會互相打架，要防呆」：兩顆按鍵（圓）之間至少留 6 像素，
    //   拖過去疊到別顆：放開時先往外推開找最近的空位，推不開就回到原本的位置；調大小疊到：退回上一個不會疊的大小
    const circ = (b) => { const q = b.getBoundingClientRect(); return { b, x: q.left + q.width / 2, y: q.top + q.height / 2, r: Math.min(q.width, q.height) / 2 }; };
    const keys = () => [...pad.querySelectorAll('button[data-act]')].filter((b) => !b.hidden && !b.classList.contains('tgone') && b.getBoundingClientRect().width);
    const hitOf = (b) => { const A = circ(b); for (const o of keys()) { if (o === b) continue; const B = circ(o), d = Math.hypot(A.x - B.x, A.y - B.y); if (d < A.r + B.r + 6) return { B, d, need: A.r + B.r + 6 - d, A }; } return null; };
    const anyHit = () => keys().some((b) => hitOf(b));
    const slider = bar.querySelector('input'), out = bar.querySelector('output'), nameEl = bar.querySelector('[data-l="name"]');
    const pick = (b) => { sel = b; for (const x of pad.querySelectorAll('button[data-act]')) x.classList.toggle('tsel', x === b); const L = load(), k = b ? (L[b.dataset.act]?.[2] || 1) : (L.spike?.[2] || 1); nameEl.textContent = b ? (b.getAttribute('aria-label') || b.textContent.trim().slice(0, 1)) : '全部'; slider.value = Math.round(k * 100); out.textContent = slider.value + '%'; };
    slider.addEventListener('input', () => { const k = +slider.value / 100, L = load(); out.textContent = slider.value + '%'; for (const b of sel ? [sel] : pad.querySelectorAll('button[data-act]')) { const v = L[b.dataset.act] || [null, null, 1]; v[2] = k; L[b.dataset.act] = v; } const old = load(); save(L); apply(); if (anyHit() && !slider._bad0) { save(old); apply(); const v0 = (sel ? old[sel.dataset.act]?.[2] : old.spike?.[2]) || 1; slider.value = Math.round(v0 * 100); out.textContent = slider.value + '%'; bar.classList.add('tlay-bad'); clearTimeout(slider._t); slider._t = setTimeout(() => bar.classList.remove('tlay-bad'), 900); } });   /* 會疊到別顆就退回（本來就疊著的舊存檔不擋，_bad0） */
    for (const ev of ['pointerdown', 'pointermove', 'pointerup']) slider.addEventListener(ev, (e) => e.stopPropagation());
    const mode = (on) => { document.body.classList.toggle('tb-edit', on); bar.hidden = !on; eb.hidden = on || menu.hidden; if (on) { pick(null); slider._bad0 = anyHit(); } else for (const x of pad.querySelectorAll('button.tsel')) x.classList.remove('tsel'); };
    for (const el of [eb, bar]) el.addEventListener('pointerdown', (e) => e.stopPropagation());
    eb.addEventListener('click', (e) => { e.stopPropagation(); mode(true); }); window.vbTouchLayoutEdit = () => mode(true);
    bar.addEventListener('click', (e) => { e.stopPropagation(); const l = e.target.closest('button')?.dataset.l; if (l === 'reset') { try { localStorage.removeItem(KEY); } catch (er) { /* ignore */ } apply(); pick(null); } else if (l === 'all') pick(null); else if (l === 'done') mode(false); });
    let ed = null; const editing = () => document.body.classList.contains('tb-edit');
    pad.addEventListener('pointerdown', (e) => {   // 調整中：按鈕只拖、不出招（capture：比按鈕自己的監聽先收到）
      if (!editing()) return; const b = e.target.closest('button[data-act]'); if (!b) return;
      e.preventDefault(); e.stopImmediatePropagation(); pick(b);
      // 12-08 使用者：拖的時候按鍵跟手指對不上（差一大段）——手機預設位置是 calc(...) 公式，以前用 parseFloat 讀 --dx 讀到 0，一按就跳到扣球那邊；改成照畫面上實際的位置算
      const r = b.getBoundingClientRect(), pr = pad.getBoundingClientRect();
      ed = { b, id: e.pointerId, x: e.clientX, y: e.clientY, dx: r.left + r.width / 2 - (pr.left + pr.width / 2), dy: r.top + r.height / 2 - (pr.top + pr.height / 2) };
      try { b.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    }, true);
    pad.addEventListener('pointermove', (e) => {
      if (!ed || e.pointerId !== ed.id) return; e.stopImmediatePropagation();
      ed.nx = clamp(ed.dx + e.clientX - ed.x, -innerWidth + 70, 30); ed.ny = clamp(ed.dy + e.clientY - ed.y, -innerHeight + 70, 30);
      ed.b.style.setProperty('--dx', ed.nx + 'px'); ed.b.style.setProperty('--dy', ed.ny + 'px'); ed.b.classList.toggle('tbad', !!hitOf(ed.b));   // 疊到別顆：紅框
    }, true);
    const end = (e) => {
      if (!ed || e.pointerId !== ed.id) return; e.stopImmediatePropagation();
      if (ed.nx != null) { const set = (x, y) => { ed.nx = x; ed.ny = y; ed.b.style.setProperty('--dx', x + 'px'); ed.b.style.setProperty('--dy', y + 'px'); };
        for (let i = 0; i < 24; i++) { const h = hitOf(ed.b); if (!h) break; const ux = h.d > 1 ? (h.A.x - h.B.x) / h.d : 1, uy = h.d > 1 ? (h.A.y - h.B.y) / h.d : 0; set(clamp(ed.nx + ux * (h.need + 1), -innerWidth + 70, 30), clamp(ed.ny + uy * (h.need + 1), -innerHeight + 70, 30)); }   // 往外推開
        ed.b.classList.remove('tbad'); if (hitOf(ed.b)) { set(ed.dx, ed.dy); if (hitOf(ed.b)) ed.nx = null; } }   // 推不開：回原位（原位本來就疊著＝不存）
      if (ed.nx != null) { const L = load(), v = L[ed.b.dataset.act] || [null, null, 1]; v[0] = Math.round(ed.nx); v[1] = Math.round(ed.ny); L[ed.b.dataset.act] = v; save(L); }
      ed = null;
    };
    pad.addEventListener('pointerup', end, true); pad.addEventListener('pointercancel', end, true);
  }
  // 12-29 舉球試用版：放開以後、球到手以前，手指在畫面上（搖桿和按鍵以外）再滑＝改方向，這根手指不轉視角
  { let q = null;
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || typeof setHoldLateOk !== 'function' || !setHoldLateOk() || e.clientX < innerWidth * 0.4 || e.target?.closest?.('#vpad button, #joy, .joy-zone, button, a')) return; q = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.preventDefault(); e.stopPropagation(); }, true);
    addEventListener('pointermove', (e) => { if (!q || e.pointerId !== q.id) return; e.stopPropagation(); if (setHoldSwipe(e.clientX - q.x, e.clientY - q.y) && !q.ok) { q.ok = 1; buzz(); } }, true);
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (!q || e.pointerId !== q.id) return; if (t === 'pointerup') setHoldSwipe(e.clientX - q.x, e.clientY - q.y); q = null; }, true); }
  // 按住「舉」時，另一隻手指點畫面＝換背舉（集氣不重來）；輪盤開著時＝換前排／後排
  addEventListener('pointerdown', (e) => {
    if (TOUCH.setId != null && e.pointerId !== TOUCH.setId && walk.setAim && !walk.setAim.shot && !walk.setAim.back && e.clientX >= innerWidth * 0.58 && !e.target?.closest?.('#vpad, #joy, .joy-zone, button')) {   // 12-16 使用者圈的：右邊 42%（按鍵那一塊）才是背舉區   // 12-16 使用者：正舉不用點 → 只能換成背舉、不再換回來
      e.preventDefault(); e.stopPropagation(); if (typeof setHoldBack === 'function' && setHoldBack()) { buzz(); return; } walk.setAim.back = true; walk.setAim.snap = vbManualSetSnap(true); buzz(); vbManualSetHud(); return;
    }
    if (TOUCH.setId == null || e.pointerId === TOUCH.setId || !SETM.m || !SETM.m.all) return;
    e.preventDefault(); e.stopPropagation(); setWheelOpen(1 - SETM.page);
    const c = $('set-menu').querySelector('.sw-center small'); if (c) c.innerHTML = '拖到位置放開<br>另一指點畫面換' + (SETM.page ? '前排' : '後排');
  }, true);

  // ☰ 選單：遊戲中把設定、回大廳、房間資訊、聊天收起來，按一下打開
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('click', () => document.body.classList.toggle('touch-more'));

  // 扣球落點圈：按住「扣」時在對面場上畫出來（跟扣球公式一樣的方向和深淺；過網修正不算在內，所以是大概的位置）
  const ring = () => {
    if (TOUCH.mark) return TOUCH.mark;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.62, 36), new THREE.MeshBasicMaterial({ color: '#F2B705', transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true }));   /* 一次畫完：跟地上的圈共用同一個（已經準備好的）畫法 */
    m.rotation.x = -Math.PI / 2; m.renderOrder = 4; m.visible = false; scene.add(m); TOUCH.mark = m; return m;
  };
  const markStep = () => {
    const a = TOUCH.aim, ct = a && walk.on && !(walk.jserve && !walk.jserve.hit) /* 發球有亮格子 */ ? vbCourt() : null; if (!ct) { if (TOUCH.mark) TOUCH.mark.visible = false; return; }
    const dyaw = a.view ? 0 : a.dyaw, down = a.view ? clamp((-walk.pitch - 0.05) / 0.55, 0, 1) : a.down;   // 轉手機瞄準：照現在的視角（跟扣球公式一樣）
    const yaw = walk.yaw + dyaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), depth = 6.6 - 4.6 * down;
    const [lx] = toLocalOf(ct.c, walk.x, walk.z), [ax] = toLocalOf(ct.c, walk.x + fx, walk.z + fz), dlx = ax - lx;
    if (dlx * -Math.sign(lx) <= 0.12) { if (TOUCH.mark) TOUCH.mark.visible = false; return; }   // 沒面向對面
    const dist = Math.min(20, (Math.abs(lx) + depth) / Math.abs(dlx)), m = ring();
    m.position.set(walk.x + fx * dist, 0.03, walk.z + fz * dist); m.visible = true;
  };

  // 12-28 使用者「重播按鍵隱藏 但不能壞掉」（手機約每 11 次按鍵就有 1 次按在重播中，以為鍵壞了）：重播時五顆動作鍵和搖桿的圈都看不見
  //   每格直接看「現在是不是在重播」（RP.on），不靠開始／結束的通知：播完、跳過、中途斷掉、出錯，下一格就回來
  //   只變透明、不拿掉：位置大小不動；按到原本是鍵的地方照舊被鍵接走，亂按不會把精華跳掉
  //   重播中還按著的鍵一律當放開（手指沒離開也不會在播完時自己觸發）；搖桿的手指照舊記著，播完直接繼續走
  // 12-28 使用者「手機重播時一直按」（一場按到 140 次）：以前要點球場空白處才會跳過、畫面上沒寫 → 右上角 ☰ 下面放一顆「跳過」；藏起來的動作鍵照舊按了不會跳
  const skb = document.createElement('button'); skb.type = 'button'; skb.className = 'rp-skip'; skb.id = 'rp-skip'; skb.hidden = true; skb.textContent = '跳過'; $('tmenu').after(skb);
  skb.addEventListener('click', () => hlSkip(false));
  for (const b of [gbtn, vbtn, sbtn, ebtn, $('tfeel'), $('tlay'), $('rp-skip')]) if (b) b.dataset.busyOff = '';   // 12-29 比賽一直在送資料：大廳的 js/press.js 不要把這幾顆當成「處理中」（動作鍵、☰ 寫在 shell.html）
  const rpPad = () => {
    { const no = !(RP.on && RP.hl && !RP.hl.rec && !HL.tr); if (skb.hidden !== no) skb.hidden = no; }
    const on = RP.on, hide = on && !document.body.classList.contains('tb-edit'); /* 正在調整按鍵：照樣看得到 */ if (pad.classList.contains('rp-hide') !== hide) { pad.classList.toggle('rp-hide', hide); joy.classList.toggle('rp-hide', hide); }
    if (on) for (const f of DROP) try { f(); } catch (er) { /* 一顆出錯不影響別顆 */ }
  };
  // 每格：當下該按的鈕亮起來、「傳」只在閒逛拿球時出現、☰ 和橫放提示
  const HOT = { ready: 'spike' /* 12-29 寫著「準備起跳」時也亮「扣」（以前亮「接」） */, jump: 'spike' /* 沒有「跳」了：該跳的時候亮「扣」（按住就會跳） */, hit: 'spike', set: 'set', block: 'block' };
  const btn = Object.fromEntries([...pad.querySelectorAll('button[data-act]')].map((b) => [b.dataset.act, b]));
  const portrait = matchMedia('(orientation: portrait)');
  let last = '';
  const tick = () => {
    requestAnimationFrame(tick); rpPad();
    const on = walk.on && !window.__rkOn;
    menu.hidden = !on; { const vb = $('tview'); if (vb) vb.hidden = !on; const sb = $('tspray'); if (sb) sb.hidden = !on; const fb = $('tfeel'); if (fb) { fb.hidden = !on || !pfShow(); const t = pfLabel(); if (fb.dataset.k !== t) fb.textContent = fb.dataset.k = t; } const em = $('temo'); if (em) { em.hidden = !on; if (!on) emoMenuClose(false); } const lb = $('tlay'); if (lb && !document.body.classList.contains('tb-edit')) lb.hidden = !on; } rot.hidden = true; gbtnStep(on);   /* 直拿改由 js/mobile-gate.js 的「請將手機轉過來」黑畫面處理（全站共用） */
    if (!on) { if (TOUCH.mark) TOUCH.mark.visible = false; return; }
    for (const f of RESUME) f(); markStep(); okTick(); { const s = typeof setHoldSeg === 'function' ? setHoldSeg() : 0, v = s ? String(s) : ''; if ((btn.set.dataset.sh || '') !== v) v ? btn.set.dataset.sh = v : delete btn.set.dataset.sh; const nm = s ? setHoldNow() : ''; if (nm !== shNm) { shNm = nm; shTag.textContent = nm; padText(); } }   // 舉球試用版：外圈分四格；鍵上和鍵的上面（手指蓋不到）寫哪一種，留到球出手
    { const sa = walk.setAim, f = TOUCH.setId != null && sa && !sa.shot && !sa.back && !document.body.classList.contains('one-key') ? 'b' : '';   // 背舉區：按住舉、還沒換背舉才出現（12-16 使用者：只要背舉、正舉不用點）
      if (flip.dataset.k !== f) { flip.dataset.k = f; flip.hidden = !f; } }
    const cue = $('vb-cue'), k = cue.hidden ? '' : cue.dataset.k;
    let hot = HOT[k] || '';
    if (!hot && walk.hold) hot = 'spike';
    const ph = touchPhase();
    if (!hot && ph && ph.k === 'third' && (ph.prac || setToMe())) hot = 'spike';   // 舉給我的球：亮「扣」，不亮「接」
    else if (!hot && VB.target && !walk.recv && !walk.hold && !walk.air) hot = 'bump';
    const id = hot + (walk.hold && !VM.on ? '|p' : '');
    const gk = growPick(touchNext(ph, hot));
    const id2 = id + '|' + (ph ? ph.k : '') + '|' + gk;
    if (id2 !== last) {
      last = id2;
      for (const [a, b] of Object.entries(btn)) {
        b.classList.toggle('hot', a === hot);
        if (a === 'pass') continue;
        const gone = !!ph && ph.k === 'serve' && a !== 'spike', main = !!ph && (gk && ph.k !== 'serve' ? gk : ph.main) === a, lit = !ph || main || ph.lit.includes(a) || a === hot;
        b.classList.toggle('tgone', gone); b.classList.toggle('tmain', main && !gone); b.classList.toggle('tdim', !lit && !gone);
      }
      pad.classList.toggle('pm', !!pad.querySelector('.tmain, .hot'));   /* 有沒有主要的那顆（樣式用；以前寫 :has 很貴） */
      pad.classList.toggle('srv', !!ph && ph.k === 'serve'); padText();
      btn.pass.hidden = !(walk.hold && !VM.on);
    }
    growStep(gk, id2);
  };
  // 12-29 使用者「該階段可能會要按的動作按鈕再放大一點」：對方打過來＝接、輪到我舉＝舉、舉給我＝扣、對面要扣而我在網前＝攔。最多一顆，拿不準就不放大
  //   只在原地變大（按得到的範圍一起變大），位置、功能不變；放大多少先看離旁邊的鍵和螢幕邊多遠，不會疊到；手指按著任何一顆鍵時都不變
  const GROW = { max: 1.25, rest: 0.92, gap: 5 }; let gCur = '', gNew = '', gT = 0, gId = null, gW = 0, gAt = 0, gQ = null;
  function setToMe() {   // 這一球舉給我：離攻擊點 6 公尺內，沒有別的隊友更近（剛舉球的人不算）
    const S = VB.setSpot, ct = vbCourt(), me = vmMe(); if (!S || !ct || performance.now() > S.until || S.b.mine || S.b.lk !== 'set' || !balls.includes(S.b) || toLocalOf(ct.c, S.x, S.z)[0] * ct.lx <= 0) return false;
    const d = Math.hypot(S.x - walk.x, S.z - walk.z), by = (vmTouchNow() || {}).last; if (d > 6) return false;
    return !(VM.team[vmTeamOf(me)] || []).some((id) => { const p = id && id !== me && id !== by && vmPosNow(id); if (!p) return false; const [x, z] = vmW(p.x, p.z); return Math.hypot(S.x - x, S.z - z) < d - 0.3; });
  }
  function touchNext(ph, hot) {
    if (!ph) return hot; if (ph.prac) return ph.main; if (ph.k === 'serve') return 'spike';   // 練習：亮哪顆就哪顆
    if (VM.phase !== 'rally' || walk.dive || walk.down > 0) return '';
    if (walk.air) return hot === 'spike' && !walk.air.block ? 'spike' : '';
    if (ph.k === 'second') { const T = VM.team[vmTeamOf(vmMe())] || [], by = (vmTouchNow() || {}).last; return by === vmMe() ? '' : hot === 'set' || vbIsSetter() || T.length === 2 ? 'set' : ''; }   // 自己接起來的不能再碰；兩個人的隊伍，隊友接了就一定是我舉
    if (ph.k === 'third') return hot === 'spike' || setToMe() ? 'spike' : '';
    if (hot === 'block' || (ph.opp === 2 && ph.k === 'recvN' && (!VM.six || vm6Front(vmMe())))) return 'block';
    return hot === 'bump' || ph.opp === 2 ? 'bump' : '';
  }
  function growPick(k) {   // 連續 0.1 秒都是同一顆才換，不會閃；手指按著時留著原本那顆
    const now = performance.now(); if (k !== gNew) { gNew = k; gT = now; }
    if (TOUCH.press == null && gNew !== gCur && now - gT > 100) gCur = gNew; return gCur;
  }
  function growStep(k, id) {
    if (TOUCH.press != null) return; const off = document.body.classList.contains('tb-edit') || document.body.classList.contains('one-key'), W = HOST_BOX.w * 1e4 + HOST_BOX.h /* 問 innerWidth 也會逼它重排 */, now = performance.now(); id = off ? 'off' : id + document.body.className; if (id === gId && gW === W && !(gAt && now > gAt)) return;
    gAt = id === gId && gW === W ? 0 : now + 300; gId = id; gW = W;   // 發球那顆大鍵縮回來時旁邊的還在動：0.3 秒後再量一次
    if (!gQ) setTimeout(growSet, 0); gQ = { k, off };
  }
  // 12-29 使用者「扣球跟發球會頓一下」：碰球那一刻剛好換階段，馬上量每顆鍵會逼瀏覽器當場重新排版 → 等這張畫面排好、畫完再量（晚一張開始變大，看不出來）
  function growSet() {
    const { k, off } = gQ; gQ = null; if (TOUCH.press != null) { gId = null; return; }   // 剛好按下去：放開後再量
    const L = Object.values(btn).filter((b) => !b.hidden && b.offsetWidth), me = off ? null : btn[k], C = (b) => { const q = b.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, r: b.offsetWidth / 2 * (+b.style.getPropertyValue('--k') || 1) }; };
    let g = 1;
    if (me && L.includes(me)) { const m = C(me); g = Math.min(GROW.max, (Math.min(m.x, innerWidth - m.x, m.y, innerHeight - m.y) - 3) / m.r); for (const b of L) if (b !== me && !b.classList.contains('tgone')) { const o = C(b); g = Math.min(g, (Math.hypot(o.x - m.x, o.y - m.y) - o.r * (b.classList.contains('tdim') ? 0.82 : GROW.rest) - GROW.gap) / m.r); } g = Math.max(1, g); }
    for (const b of Object.values(btn)) { const v = g > 1 ? (b === me ? g.toFixed(3) : String(GROW.rest)) : ''; if (b.style.getPropertyValue('--g') !== v) v ? b.style.setProperty('--g', v) : b.style.removeProperty('--g'); }
  }
  // 12-14 簡單操作：鍵不換、不移動；輪到哪顆，那顆外面的圈縮到貼住＝按；按完那顆閃金色（準）或灰色（早了、晚了）
  const OK_BTN = { serve: 'spike', serve2: 'spike', srv: 'spike', spike: 'spike', set: 'set', recv: 'bump', block: 'block' }, okEl = Object.fromEntries(Object.keys(OKA).map((k) => [k, { b: btn[k], em: btn[k].querySelector('em'), dot: btn[k].querySelector('.okdot'), txt: btn[k].querySelector('b') }]));
  let okLast = '';
  function okTick() {
    if (RP.on && document.body.classList.contains('one-key')) return;   // 重播時按鍵維持原樣
    const on = okOn(); document.body.classList.toggle('one-key', on); document.body.classList.toggle('ok-match', on && !!VM.on); if (!on) { okLast = ''; return; }
    const P = OK1.ph || { act: 'recv', t: null }, r = OK1.pr, now = performance.now(), cur = OK_BTN[r ? r.k : P.act], t = r ? null : P.t, show = t != null && t < 0.9 && t > -0.12, near = t != null && Math.abs(t) < 0.1;
    if (r && !r.auto) OK1.btn = cur; const fb = OK1.fb && now - OK1.fb.t < 320 ? (OK1.fb.good ? 'good' : 'bad') : '', aim = okAiming(), sv = P.act === 'serve' || P.act === 'serve2', id = [cur, show, near, fb, aim, sv].join();
    if (id !== okLast) { okLast = id; for (const [k, o] of Object.entries(okEl)) { o.b.classList.toggle('oknow', near && k === cur); o.b.classList.toggle('okaim', aim && k === cur && k !== 'bump'); o.b.dataset.fb = fb && k === OK1.btn ? fb : ''; o.em.style.opacity = show && k === cur ? 1 : 0; } okEl.spike.txt.textContent = sv ? '發' : '扣'; }
    const o = okEl[cur]; if (show) o.em.style.transform = `scale(${(1 + 0.95 * Math.max(0, t) / 0.9).toFixed(3)})`;
    if (aim) { const q = okSw(true); o.dot.style.transform = `translate(-50%, -50%) translate(${(q[0] * 0.25).toFixed(1)}px, ${(q[1] * 0.25).toFixed(1)}px)`; }
  }
  /* 12-12 使用者：手機按鍵一次太多、難按 → 照比賽當下亮該按的鍵，其他變暗（位置固定、暗的照樣按得到，判斷錯也不會沒鍵按）
     自己拿球發球：只留一顆大「發」；等對方發球：接、舉；球從對面來：接、舉（站網前才亮攔）；自己隊第一下後：舉、扣；第二下後：扣、舉、接
     只在比賽（VM）裡作用；練習、閒逛、調整按鍵時全部照舊 */
  // 12-29 練習、挑戰裡也分「這一下該按哪顆」，跟比賽同一刻亮同一顆：球舉給你＝扣球；教練把球傳給你舉＝舉球
  function pracPhase() {
    const d = typeof TUT_COACH !== 'undefined' && TUT_COACH.drill, b = d && !TUT_COACH.settled && TUT_COACH.ball; if (!b || walk.hold || document.body.classList.contains('tb-edit')) return null;
    if (d.mode === 'atk' && b.lk === 'set') return { k: 'third', prac: true, main: 'spike', lit: ['set', 'bump', 'dive'] };
    if ((d.mode === 'set' || d.mode === 'fset') && b.lk === 'bump') return { k: 'second', prac: true, main: 'set', lit: ['spike', 'dive'] };
    return null;
  }
  function touchPhase() {
    if (!VM.on) return pracPhase();
    if (roomSpectator() || document.body.classList.contains('tb-edit')) return null;
    if (walk.hold || (walk.jserve && !walk.jserve.hit)) return { k: 'serve', main: 'spike', lit: [] };   // 12-14：拋完到打出去也算發球，「發」留在原地（不然手指下面會變成「接」，球打不出去）
    const me = vmTeamOf(vmMe());
    const net = () => { const ct = vbCourt(); return !!ct && Math.abs(ct.lx) < 1.6; };
    const recv = (blk, opp) => ({ opp, k: blk ? 'recvN' : 'recv', main: 'bump', lit: blk ? ['set', 'block', 'dive'] : ['set', 'dive'] });
    if (VM.phase !== 'rally') return recv(false);
    const tc = VM.host ? (VM.touch && !VM.touch.serve && VM.touch.team >= 0 ? [VM.touch.team, VM.touch.n] : null) : VM.tc;
    if (!tc) { const srv = VM.host ? vmServer() : VM.srvId; return vmTeamOf(srv) === me ? recv(net()) : recv(false); }   // 發球飛行中：對方發的不能攔
    if (tc[0] !== me || tc[1] >= 3) return recv(net(), tc[0] !== me ? tc[1] : 0);   // opp＝對面碰了幾下
    return tc[1] === 1 ? { k: 'second', main: 'set', lit: ['spike', 'dive'] } : { k: 'third', main: 'spike', lit: ['set', 'bump', 'dive'] };
  }
  requestAnimationFrame(tick);
})();
// 12-20 使用者「按鈕的圖片跟回饋也要提升品質」：自己按的那顆鍵真的碰到球（1.5 秒內按過、動作對得上）→ 那顆鍵閃金光＋手機震一下（安卓；iPhone 不能在不是手指按下的時候震）
const TOUCH_HIT_ACT = { spike: 'spike', tip: 'spike', serve: 'spike', set: 'set', bump: 'bump', dig: 'bump', recv: 'bump', block: 'block' };
function touchHitFx(kind, q, dist) {
  if (!TOUCH.on || !TOUCH.last || performance.now() - TOUCH.last.t > 1500 || dist > 3) return;
  const act = TOUCH_HIT_ACT[kind]; if (!act || (act !== TOUCH.last.act && !(act === 'bump' && TOUCH.last.act === 'dive'))) return;   // 撲救接到也算「接」：閃的是撲救那顆
  const b = document.querySelector(`#vpad button[data-act="${TOUCH.last.act}"]`); if (!b) return;
  b.classList.remove('hitok'); void b.offsetWidth; b.classList.add('hitok'); clearTimeout(b._hit); b._hit = setTimeout(() => b.classList.remove('hitok'), 460);
  if (navigator.vibrate) try { navigator.vibrate(act === 'spike' || act === 'block' ? [0, 28] : 16); } catch (e) { /* ignore */ }
  TOUCH.last = null;
}
