// 新手教學低幀率自動測試（2026-12-16）：在瀏覽器裡跑，網址要 gym.html?site=bs-shenjing&practice=1&dev&debug
//   用法（主控台）：eval(await (await fetch('/tests/tut-lowfps.js')).text()); TLF.install();
//     Object.defineProperty(document, 'pointerLockElement', { get: () => TLF.g.renderer.domElement, configurable: true });   // 當作已鎖定滑鼠（教練才會拋球）
//     拍一次截圖（讓原本的畫面迴圈跑一格，之後就走假時鐘）→ TLF.bg([['recv', 2, 20, { jit: 0.3 }], ...])，結果在 window.__res
//   假時鐘：performance.now／requestAnimationFrame 換掉，每格固定前進 1000/fps 毫秒（電腦很卡＝每格時間拉長；jit＝每格忽長忽短）
//   教學面板自己的計時用真實時鐘（Date.now），所以假時鐘不會跑得比真實時間快
//   每一步都有機器人照真人的按法操作（按鍵、滑鼠事件），只有站位直接放到該站的位置
(() => {
  const g = window.__gym, T = g.TUT_COACH, walk = g.walk, tut = window.VBTutorial, V3 = g.THREE.Vector3;
  const F = window.__fk || (window.__fk = { q: [], frames: 0, dt: 1000 / 60 });
  function install() {
    if (F.installed) return;
    F.installed = true; F.real = performance.now.bind(performance); F.t = performance.now(); F.t0 = F.t; F.d0 = Date.now();
    performance.now = () => F.t;
    window.requestAnimationFrame = (cb) => { F.q.push(cb); return F.q.length; };
    const mc = new MessageChannel(); F.mc = mc;
    mc.port1.onmessage = () => {
      if (!F.run) return;
      F.t += F.dt * (F.jit ? 1 + (Math.random() * 2 - 1) * F.jit : 1); const q = F.q; F.q = [];   // jit＝每格時間忽長忽短（0.3＝±30%），像真的卡頓
      for (const cb of q) { try { cb(F.t); } catch (e) { F.err = String(e.stack || e); } }
      F.frames++;
      try { F.each && F.each(); } catch (e) { F.err = String(e.stack || e); }
      if (F.t >= F.end || (F.stop && F.stop())) { F.run = false; F.res(); return; }
      const lag = (F.t - F.g0) - (F.real() - F.r0);   // 教學面板用真實時鐘（建立時就抓走 Date.now）：假時鐘不能跑得比真實時間快
      if (lag > 2) setTimeout(() => mc.port2.postMessage(0), lag); else mc.port2.postMessage(0);
    };
  }
  const go = (ms, stop) => new Promise((r) => { F.end = F.t + ms; F.stop = stop; F.res = r; F.run = true; F.g0 = F.t; F.r0 = F.real(); F.mc.port2.postMessage(0); });
  const key = (code, down = true, o = {}) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: o.key || '', shiftKey: !!o.shift, bubbles: true, cancelable: true }));
  const log = F.log || (F.log = []);
  const ev0 = tut.emit;
  if (!tut.__wrapped) { tut.__wrapped = true; tut.emit = (n, d) => { log.push([Math.round(F.t), n, JSON.stringify(d || {}).slice(0, 120)]); return ev0(n, d); }; }
  const view = () => tut.view();
  // 到第 index 步：從頭開始一路按「略過」
  async function toStep(id, index) {
    tut.stop(); tut.start(id); await go(200);
    if (view().step > index || view().phase !== 'running') { tut.reset(); tut.start(id); await go(200); }   // 教學會從上次的進度接著開始：已經超過就重設進度
    for (let i = 0; i < 20 && !(view().section === id && view().step === index && view().phase === 'running'); i++) { if (view().phase === 'running') tut.skip(); await go(1000); }
    if (T.demoS) T.demoEnd(true);   // 示範看過就好（示範是照時間算的拋物線，跟幀率無關）
    T.next = Math.min(T.next, F.t + 300);
  }
  // 球打到高度 y（往下掉的時候）：照遊戲的拋物線（沒有空氣阻力；飄球另計）
  function whenAt(b, y) {
    const p = b.m.position, v = b.v, ts = g.VB.ts || 1, a = 4.9, disc = v.y * v.y + 4 * a * (p.y - y);
    if (disc < 0) return null; const t = (v.y + Math.sqrt(disc)) / (2 * a);
    return { t: t / ts, x: p.x + v.x * t, z: p.z + v.z * t };
  }
  // 接球機器人：球一出手就站到碰球點後面（面向舉球區），球到前 0.35 秒按 V
  //   o.alt（12-19 接球第二步要一顆 V、一顆 Q 上手接）：第二顆改用 Q：手（身體前 0.3 m、鏡頭上 0.3 m）對準球、身體中線對齊，按住 0.3 秒、球到手上放開
  function recvBot(o) {
    let fed = null, pressed = false, n = 0, oh = null;
    const up = () => { if (pressed === 1) { key('KeyV', false); pressed = true; } };
    return () => {
      const b = T.ball;
      if (b && b !== fed && b.v.length() > 1 && !T.toss) { if (fed) n++; oh = o.alt && n % 2 === 1 ? { st: 0 } : null; }
      if (oh && b && !b.floorHit) {
        if (b !== fed) { up(); fed = b; pressed = true; }
        if (oh.st === 0 && !oh.plan) {
          const hy = g.camera.position.y + 0.3, at = whenAt(b, hy); if (!at) return;
          const Z = T.zone ? T.zone.p : T.world(1.8, -1.2 * T.sg), yaw = Math.atan2(at.x - Z.x, at.z - Z.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
          oh.plan = { x: at.x - fx * 0.3, z: at.z - fz * 0.3, yaw, tHit: F.t + at.t * 1000 };
        }
        const P = oh.plan; if (!P) return;
        walk.x = P.x; walk.z = P.z; walk.vel = [0, 0]; walk.yaw = P.yaw; walk.pitch = 0.5; walk.target = null;
        const left = (P.tHit - F.t) / 1000;
        if (oh.st === 0 && left <= 0.3) { oh.st = 1; key('KeyQ', true); }
        if (oh.st === 1) { const nb = g.vbManualSetBall(); if (left <= 0.01 || (nb && nb.t <= 0.01)) { oh.st = 2; key('KeyQ', false); } }
        return;
      }
      if (pressed === 1 && (!b || b !== fed || b.floorHit || b.mine || T.pending)) up();   // 碰到球（或落地）才放開 V（接球是按住）
      if (!b || b.floorHit) return;
      if (b !== fed && b.v.length() > 1) { up(); fed = b; pressed = false; }
      if (fed !== b || pressed) return;
      if (T.toss && !T.toss.ball) return;
      if (T.toss) return;   // 教練自己拋、還沒扣
      const hy = (walk.crouch || o.crouch) ? 0.56 : 0.91, at = whenAt(b, hy); if (!at) return;
      const Z = T.zone ? T.zone.p : T.world(1.8, -1.2 * T.sg), fwd = 0.42;
      const yaw = Math.atan2(at.x - Z.x, at.z - Z.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const off = o.off || [0, 0];   // 故意站偏：[往前, 往右]（公尺），看碰球範圍在低幀率會不會變小
      walk.x = at.x - fx * (fwd + off[0]) + fz * off[1]; walk.z = at.z - fz * (fwd + off[0]) - fx * off[1]; walk.vel = [0, 0]; walk.yaw = yaw; walk.target = null;
      if (o.crouch) walk.crouch = true;
      if (at.t <= (o.lead ?? 0.32)) { pressed = 1; key('KeyV'); }   // 按下後手臂 0.6 秒從 43 度抬到 0 度，約 0.32 秒時 20 度最準
    };
  }
  async function run(id, index, fps, opt = {}) {
    F.dt = 1000 / fps; F.jit = opt.jit || 0; log.length = 0; walk.noLock = true;
    await toStep(id, index);
    const reps0 = view().reps, t0 = F.t;
    F.each = opt.bot ? opt.bot() : autoBot(id, index, opt);
    await go(opt.ms || 25000, () => view().step !== index || view().phase !== 'running');
    F.each = null; walk.crouch = false; for (const c of ['ShiftLeft', 'KeyW', 'KeyV', 'KeyB']) key(c, false, { key: c === 'ShiftLeft' ? 'Shift' : '' }); key('Space', false, { key: ' ' }); walk.keys.clear();   // 放開所有鍵，不影響下一個測試
    return { id, index, fps, passed: view().step !== index || view().phase !== 'running', reps: view().reps, sec: +((F.t - t0) / 1000).toFixed(1), frames: F.frames, log: log.slice(0, 12), err: F.err };
  }
  // 扣球機器人（攻擊第 2、3 步）：舉過來的球一出手，就站到「最高點時手會碰到球」的位置（面向網），提早 prep＋tApex 秒按空白鍵，
  //   打點前 o.chg 秒按住左鍵蓄力、打點前 0.03 秒放開。手＝身體前 0.35 m、右 0.12 m、眼睛上 0.75 m（vbHand）
  function spikeBot(o = {}) {
    let fed = null, st = 0, plan = null;
    const cv = g.renderer.domElement, pd = (type) => (type === 'pointerdown' ? cv : window).dispatchEvent(new PointerEvent(type, { button: 0, buttons: type === 'pointerdown' ? 1 : 0, pointerType: 'mouse', bubbles: true, cancelable: true }));
    return () => {
      const b = T.ball;
      if (b && b !== fed && b.v.length() > 1 && (o.any || b.lk === 'set')) {
        fed = b; st = 0;
        const eye = g.camera.position.y - (walk.air ? walk.air.y : 0), hitY = eye + (o.apex ?? 0.8) + 0.75 - 0.05, at = whenAt(b, hitY);
        if (at) {
          const Z = T.zone ? T.zone.p : T.world(-6, 0), [zl] = g.toLocalOf(T.court, Z.x, Z.z), yaw = Math.atan2(at.x - Z.x, at.z - Z.z), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
          const down = Math.min(1, Math.max(0, (6.6 - Math.abs(zl)) / 4.6));   // 扣多深＝低頭多少（vbHitAttack：depth＝6.6－4.6×down）
          plan = { at, tHit: F.t + at.t * 1000, x: at.x - fx * 0.35 + fz * 0.12, z: at.z - fz * 0.35 - fx * 0.12, yaw, pitch: -(0.05 + 0.55 * down) };
        }
      }
      if (!plan || fed !== b) return;
      const left = (plan.tHit - F.t) / 1000;
      if (st === 0) { walk.x = plan.x; walk.z = plan.z; walk.vel = [0, 0]; walk.yaw = plan.yaw; walk.target = null; }
      if (st >= 1 && st < 4) { walk.yaw = plan.yaw; walk.pitch = plan.pitch; }   // 起跳後看向藍區（轉頭＝方向、低頭＝深淺）
      if (st === 0 && left <= (o.tApex ?? 0.47) + 0.1) { st = 1; key('Space', true, { key: ' ' }); }
      if (!o.tip && st === 1 && left <= (o.chg ?? 0.36)) { st = 2; pd('pointerdown'); }
      if (o.tip) { if (st === 1 && left <= 0.06) { st = 3; cv.dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, pointerType: 'mouse', bubbles: true })); window.dispatchEvent(new PointerEvent('pointerup', { button: 2, pointerType: 'mouse', bubbles: true })); } }   // 吊球：空中按右鍵
      const zone = document.getElementById('wk-chg')?.dataset.z;   // 像真人：看到力道條變金色（或紫色）就放開
      if (st === 2 && (o.fixed ? left <= 0.03 : zone === 'sweet' || zone === 'super' || left <= -0.1)) { st = 3; pd('pointerup'); }
      if (st === 3 && !walk.air && left < -0.3) { st = 4; key('Space', false, { key: ' ' }); plan = null; }
    };
  }
  // 發球機器人：step 0 瞄準；1 點一下原地拋、站著打；2 按 0.8 秒高拋、自己跳起來打；3 按 0.3 秒矮拋、跳起來打（跳飄）
  //   瞄準：深淺＝VB.aimDepth（滾輪），方向＝轉頭（vbServeAim）
  function serveBot(step, o = {}) {
    let st = 0, t0 = 0, plan = null, ball = null;
    const cv = g.renderer.domElement, pd = (type) => (type === 'pointerdown' ? cv : window).dispatchEvent(new PointerEvent(type, { button: 0, buttons: type === 'pointerdown' ? 1 : 0, pointerType: 'mouse', bubbles: true, cancelable: true }));
    const aim = () => { const Z = T.zone.p, [zl] = g.toLocalOf(T.court, Z.x, Z.z); g.VB.aimDepth = Math.abs(zl); walk.yaw = Math.atan2(walk.x - Z.x, walk.z - Z.z); walk.pitch = 0; };
    return () => {
      const js = walk.jserve;
      if (st === 0) { if (!walk.hold || !T.zone) return; aim(); if (step === 0) return; st = 1; t0 = F.t; pd('pointerdown'); return; }
      if (st === 1) { aim(); if ((F.t - t0) / 1000 >= [0, 0.05, 0.8, 0.3][step]) { st = 2; t0 = F.t; pd('pointerup'); } return; }
      if (st === 2 && js) { ball = js; st = 3; t0 = F.t; }
      if (st === 3 && step === 1) { if ((F.t - t0) / 1000 >= 0.6) { st = 9; pd('pointerdown'); setTimeout(() => pd('pointerup'), 0); } return; }   // 按早了遊戲會等球掉到手邊自動打
      if (st === 3) {   // 跳起來打：算球掉到「最高點時手的高度」的時間和位置，站過去、提早起跳
        const s = ball, eye = g.camera.position.y, hitY = eye + (o.apex ?? 0.8) + 0.75 - 0.05, vy = s.v0.y, dy = s.from.y - hitY, disc = vy * vy + 19.6 * dy; if (disc < 0) { st = 9; return; }
        const tf = (vy + Math.sqrt(disc)) / 9.8, hx = s.from.x + s.v0.x * tf, hz = s.from.z + s.v0.z * tf, fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw);
        plan = { tHit: F.t + (0.42 + tf - s.t) * 1000, x: hx - fx * 0.35 + fz * 0.12, z: hz - fz * 0.35 - fx * 0.12 }; st = 4;
      }
      if (st >= 4 && st < 8) {
        const left = (plan.tHit - F.t) / 1000;
        if (st === 4) { walk.x = plan.x; walk.z = plan.z; walk.vel = [0, 0]; }
        if (st === 4 && left <= (o.tApex ?? 0.47) + 0.1) { st = 5; key('Space', true, { key: ' ' }); }
        if (st === 5 && left <= 0.36 && walk.air) { st = 6; pd('pointerdown'); }
        const zone = document.getElementById('wk-chg')?.dataset.z;
        if (st === 6 && (zone === 'sweet' || left <= -0.1)) { st = 7; pd('pointerup'); }
        if (st === 7 && !walk.air) { st = 8; key('Space', false, { key: ' ' }); }
      }
      if ((st === 8 || st === 9) && !walk.jserve && !walk.air) { st = 0; }   // 下一球
    };
  }
  // 攔網機器人：教練拋給箱子上的攻擊手、球落回 3.25 m 時扣；球過網前 0.45 秒按 B（最高點約在球過手那一刻）
  function blockBot(step) {
    let fed = null, st = 0, tCross = 0;
    return () => {
      const t = T.toss, b = T.ball;
      if (b && b !== fed && t && t.block) { fed = b; st = 0; }
      if (fed !== b || st > 1) return;
      if (st === 0 && t && t.block) { const at = whenAt(b, 3.25); if (!at) return; tCross = F.t + (at.t + 0.1) * 1000; st = 1; }
      if (st === 1 && (tCross - F.t) / 1000 <= 0.45) { st = 2; key('KeyB'); setTimeout(() => key('KeyB', false), 0); if (step === 1) setTimeout(() => { walk.blkAim = (t && t.target ? Math.sign(g.toLocalOf(T.court, t.target.x, t.target.z)[1] - g.toLocalOf(T.court, walk.x, walk.z)[1]) : 1) * 0.3; }, 0); }
    };
  }
  // 舉球機器人（舉球第 1～4 步）：教練傳球一出手，站到「額頭前上方的手」會碰到球的位置，面向黃圈（2 號位＝背舉，背對）；
  //   像看力道條一樣，先算好按多久（Q／E）會對準這個攻擊點，在球到手之前那麼久按下、球到手時放開
  function setBot(step, o = {}) {
    if (step === 4) return spikeBot({ tip: true, any: true, ...o });   // 第 5 步：第二球跳起來吊過網
    const NAME = { 1: '4 號位', 3: '2 號位', 4: '後排 6 號位', 5: '後排 1 號位', 7: '後排 5 號位' };
    let fed = null, st = 0, plan = null;
    return () => {
      const b = T.ball;
      if (b && b !== fed && b.v.length() > 1 && !b.mine) {
        fed = b; st = 0; plan = null;
        const r = T.routeR, A = T.aim; if (!r || !A) return;
        const back = r[0] === 3, want = r[0] === 2 ? (r[1] === 'high3' ? '3 號位' : '快攻') : NAME[r[0]];
        const hy = g.camera.position.y + 0.3, at = whenAt(b, hy); if (!at) return;
        // 先猜站位算方向，再照方向放手的位置（手＝身體前 0.3 m）
        let yaw = Math.atan2(at.x - A.x, at.z - A.z) + (back ? Math.PI : 0);
        for (let k = 0; k < 3; k++) { const fx = -Math.sin(yaw), fz = -Math.cos(yaw); walk.x = at.x - fx * 0.3; walk.z = at.z - fz * 0.3; yaw = Math.atan2(at.x - A.x, at.z - A.z) + (back ? Math.PI : 0); }
        walk.yaw = yaw; walk.vel = [0, 0]; walk.target = null;
        const H = new V3(at.x, hy, at.z); let best = null;
        for (let pi = 0.2; pi <= 1.0; pi += 0.05) {
          let lo = null, hi = null;
          for (let s = 0.1; s <= 0.6; s += 0.005) {
            const shot = g.vbManualSetShot(back, s, walk.yaw, pi), fix = g.vbManualSetAssist(H, shot, false), ok = fix.hit && fix.spot && fix.spot.name === want;
            if (ok) { if (lo == null) lo = s; hi = s; }
          }
          if (lo != null && (!best || hi - lo > best.hi - best.lo)) best = { pi, lo, hi };
        }
        if (!best) { plan = { fail: '找不到力道' }; return; }
        plan = { back, pi: best.pi, sec: (best.lo + best.hi) / 2, tHit: F.t + at.t * 1000, x: walk.x, z: walk.z, yaw };
      }
      if (!plan || plan.fail || fed !== b) return;
      const left = (plan.tHit - F.t) / 1000, code = plan.back ? 'KeyE' : 'KeyQ';
      walk.x = plan.x; walk.z = plan.z; walk.vel = [0, 0]; walk.yaw = plan.yaw; walk.pitch = plan.pi;
      if (st === 0 && left <= plan.sec) { st = 1; key(code, true); }
      if (st === 1) { const n = g.vbManualSetBall(); if (left <= 0.01 || (n && n.t <= 0.01)) { st = 2; key(code, false); } }
    };
  }
  // 其他步驟的機器人
  function miscBot(id, step) {
    let st = 0, prevT = F.t;
    const P = (code, down) => key(code, down, { key: code === 'ShiftLeft' ? 'Shift' : '' });
    return () => {
      const dt = (F.t - prevT) / 1000; prevT = F.t;
      if (id === 'move') {
        if (step === 2) walk.yaw += 2.5 * dt;
        if (step === 4 && st === 0) { st = 1; P('ShiftLeft', true); P('KeyW', true); }
        if (step === 6 && st === 0) { st = 1; P('KeyP', true); setTimeout(() => P('KeyP', false), 0); }
        if ([1, 3, 5].includes(step) && T.ring) {
          const R = T.ring.position, inside = Math.hypot(walk.x - R.x, walk.z - R.z) < 0.5;
          if (!inside) { walk.yaw = Math.atan2(walk.x - R.x, walk.z - R.z); if (step !== 3 || st++ > 3) { walk.x = R.x; walk.z = R.z; walk.vel = [0, 0]; st = 0; } }   // 第 4 步：先看向圈、幾格後才走進去
          if (step === 5) walk.crouch = true;
        }
      }
      if (id === 'recv' && step === 0 && T.ring && T.ring.visible) { walk.x = T.ring.position.x; walk.z = T.ring.position.z; walk.vel = [0, 0]; }
      if (id === 'recv' && step === 3) {   // 撲救：球掉到 0.3 m 前 0.42 秒，按住 Shift 再按 V
        const b = T.ball; if (!b || b.floorHit || T.toss) { if (st === 2 && !walk.dive && !(walk.down > 0)) { P('ShiftLeft', false); st = 0; } return; }
        if (st === 0 && b.v.length() > 1) { const at = whenAt(b, 0.3); if (at && at.t <= 0.42) { st = 1; P('ShiftLeft', true); key('KeyV'); setTimeout(() => key('KeyV', false), 0); st = 2; } }
      }
      if (id === 'atk' && step === 0) {   // 助跑：按住 Shift＋W 往網跑，離網 1.6 m 起跳
        const [lx] = g.toLocalOf(T.court, walk.x, walk.z);
        if (st === 0) { const N = T.world(0, 0); walk.yaw = Math.atan2(walk.x - N.x, walk.z - N.z); st = 1; P('ShiftLeft', true); P('KeyW', true); }
        if (st === 1 && Math.abs(lx) <= 1.6) { st = 2; key('Space', true, { key: ' ' }); }
        if (st === 2 && walk.air) { st = 3; P('ShiftLeft', false); P('KeyW', false); key('Space', false, { key: ' ' }); }
      }
    };
  }
  // 教練拋球的路線（玩家不動）：球出手後每 0.1 秒記一次位置，記到落地或 3 秒
  async function feedTrace(id, idx, fps) {
    F.dt = 1000 / fps; walk.noLock = true; await toStep(id, idx);
    const old = T.ball; let b = null, t0 = 0; const pts = [];
    await go(9000, () => { if (!b && T.ball && T.ball !== old && T.ball.v.length() > 0.5) { b = T.ball; t0 = F.t; } return !!b; });
    if (!b) return { id, idx, fps, none: true };
    let next = 0; F.each = () => { const s = (F.t - t0) / 1000; if (s >= next - 1e-6) { pts.push([+s.toFixed(2), ...b.m.position.toArray().map((v) => +v.toFixed(2)), b.lk || '']); next += 0.1; } };
    await go(3000, () => !!b.floorHit);
    F.each = null;
    return { id, idx, fps, fh: b.floorHit && b.floorHit.map((v) => +v.toFixed(2)), pts };
  }
  // 每一步預設用哪個機器人
  function autoBot(id, i, o) {
    if (id === 'recv') return [1, 2].includes(i) ? recvBot({ crouch: i === 2, alt: i === 1, ...o }) : miscBot(id, i);
    if (id === 'move') return miscBot(id, i);
    if (id === 'atk') return i === 0 ? miscBot(id, i) : spikeBot({ tip: i === 3, ...o });
    if (id === 'serve') return serveBot(i, o);
    if (id === 'block') return blockBot(i);
    if (id === 'set') return setBot(i, o);
    return null;
  }
  // 背景跑一串（主控台一次最多等 45 秒）：結果放 window.__res，跑完 window.__resDone = true
  function bg(jobs) {
    window.__res = []; window.__resDone = false;
    (async () => {
      for (const [id, idx, fps, opt] of jobs) {
        const r = await run(id, idx, fps, opt || {}), c = {};
        for (const l of r.log) c[l[1]] = (c[l[1]] || 0) + 1;
        window.__res.push([id, idx, fps, JSON.stringify(opt || {}).slice(0, 40), r.passed ? '過' : '沒過', r.sec, JSON.stringify(c), r.err ? r.err.slice(0, 200) : '']);
      }
      window.__resDone = true;
    })();
  }
  window.TLF = { install, go, key, run, toStep, whenAt, recvBot, spikeBot, serveBot, blockBot, miscBot, setBot, bg, feedTrace, log, F, T, g };
})();
