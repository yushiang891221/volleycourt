'use strict';
// 電腦走位（2027-01-02 總機查到的幾條）：真人站在電腦的發球點上也要發得出去；準備發球時不互撞、不瞬移、吹哨前站好；同一顆發球最多換一次人接；球被隊友先打過網就停止助跑
// 更細的數字用 交接/工具/電腦走位量測.mjs。TREE=<資料夾> SHOW=1：拿別的版本跑、只印數字
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), { pathToFileURL } = require('node:url');
const root = process.env.TREE || path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), SHOW = !!process.env.SHOW, no = [], ok = (c, m) => { if (!c) no.push(m); };
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); let clock = 0;
  const game = (n, lv, seed, hum) => {
    clock = 1e5; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(n).fill(null), Array(n).fill(null)]; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
    if (hum) { seats[0][0] = 'hum'; g.NET.peers.set('hum', { x: 0, z: 0, y: 0, ball: null, pose: 0, hasBall: true }); }
    g.vmApplyRoomRules({ lv, to: 15, bestOf: 1, tactics: 'roles' }); const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
    return [g, V];
  };
  const step = (g) => { clock += 1000 / 60; g.step(1 / 60); };
  // 1. 真人一直站在電腦的發球點上（4、6 人）
  for (const n of [4, 6]) for (const off of [0, 0.2]) {
    const [g, V] = game(n, 3, 77, true), me = g.NET.peers.get('hum'); for (const a of V.ai.values()) a.lv = a.team === 0 ? 5 : 1; let sq = -1, who = null, at = null, wait = 0, worst = 0, done = 0;
    for (let i = 0; i < 60 * 300 && done < 3 && worst < 15 && V.phase !== 'over'; i++) {
      const a = V.phase === 'serve' && V.srvTeam === 0 ? [...V.ai.values()].find((q) => q.team === 0 && (sq === V.srvSeq ? q.id === who : Math.abs(q.tx) > 9)) : null, sd = g.vmSide(0);
      if (a) { if (sq !== V.srvSeq) { sq = V.srvSeq; who = a.id; at = [a.tx, a.tz + off]; wait = 0; } [me.x, me.z] = g.vmW(...at); }
      else { const q = V.rot[0].indexOf('hum'); [me.x, me.z] = g.vmW(sd * (q >= 1 && q <= (n === 4 ? 2 : 3) ? 2.5 : 6.5), sd * (n === 6 ? [-3, -3, 0, 3, 3, 0] : [-2, -2, 2, 2])[q]); if (V.phase === 'serve') V.srvDl = clock - 5000; }
      step(g); if (a && V.phase === 'serve' && !V.ball) { wait += 1 / 60; worst = Math.max(worst, wait); } else if (wait) { done++; wait = 0; }
    }
    console.log(`${n} 對 ${n}，真人站在電腦發球點旁 ${off} 公尺：電腦發了 ${done} 球，最久等 ${worst.toFixed(1)} 秒`); ok(done >= 1 && worst < 10, `${n} 對 ${n} 有人站在發球點，電腦就不發球`);
  }
  // 2. 全電腦：準備發球、接發球換人
  for (const [n, lv, k] of [[6, 4, 3], [4, 5, 4], [2, 4, 3]]) {
    const R = { 發球: 0, 撞: 0, 瞬移: 0, 沒到: 0, 換: 0 };
    for (let j = 0; j < k; j++) {
      const [g, V] = game(n, lv, 3001 + j * 977), S = new Map(); let ph = '', key = '', pas = null, sw = 0, wh = false;
      for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
        for (const a of V.ai.values()) S.set(a.id, [a.x, a.z, a.kt || 0]); step(g); const T = V.touch;
        if (V.phase === 'serve') {
          if (ph !== 'serve') { R.發球++; wh = false; }
          for (const a of V.ai.values()) { const p = S.get(a.id); if (Math.hypot(a.x - p[0], a.z - p[1]) > 1) R.瞬移++; if ((a.kt || 0) > 0.28 && p[2] < 0.1) R.撞++; }
          if (!wh && V.whDone) { wh = true; for (const a of V.ai.values()) if (Math.hypot(a.x - a.tx, a.z - a.tz) > 0.5) R.沒到++; }
        }
        const kk = [V.srvSeq, T.team, T.n, T.last].join('|'); if (kk !== key) { if (sw >= 2) R.換++; sw = 0; pas = null; key = kk; }
        if (V.phase === 'rally' && T.serve) { const P = V.poss[1 - T.team]; if (P && P.stage === 0 && P.passer !== pas) { if (pas != null) sw++; pas = P.passer; } }
        ph = V.phase;
      }
    }
    const r = (x) => +(R[x] / R.發球).toFixed(2); console.log(`${n} 對 ${n}：${R.發球} 次發球，每次互撞 ${r('撞')}、瞬移 ${r('瞬移')}、吹哨還沒站好 ${r('沒到')}、同一球換兩次以上人接 ${r('換')}`);
    ok(r('撞') <= 0.2, `${n} 對 ${n} 準備發球時互撞`); ok(r('瞬移') <= 0.1, `${n} 對 ${n} 擺發球位置時瞬移`); ok(r('沒到') <= 0.2, `${n} 對 ${n} 吹哨時還沒站好`); ok(r('換') <= 0.02, `${n} 對 ${n} 飄球一直換人接`);
  }
  // 3. 電腦助跑到一半，球被隊友先打過網
  { const [g, V] = game(6, 4, 9); let n = 0, bad = 0, w = null, last = 0;
    for (let i = 0; i < 60 * 400 && V.phase !== 'over'; i++) {
      step(g); if (w && V.t - w.t > 0.15) { if (w.a.run) bad++; w = null; }
      if (!w && V.phase === 'rally' && V.ball && V.t - last > 8) for (const a of V.ai.values()) {
        const P = V.poss[a.team]; if (!(a.run && a.y <= 0 && P && P.stage === 2 && P.attacker === a.id && V.touch.last && V.touch.last !== a.id)) continue;
        const o = [...V.ai.values()].find((q) => q.team === a.team && q !== a && q.id !== V.touch.last), b = V.ball, [x, z] = g.vmW(-g.vmSide(a.team) * 6, 0), p = b.m.position; b.v.set((x - p.x) / 1.1, (5.93 - p.y + 0.2) / 1.1, (z - p.z) / 1.1); b.lk = 'tip'; g.vmOnTouch(b, o.id, 'tip'); w = { a, t: V.t }; last = V.t; n++; break;
      }
    }
    console.log(`助跑到一半球被隊友打過網 ${n} 次，還一直衝 ${bad} 次`); ok(n >= 5 && bad === 0, '球已經打過網，電腦還一直助跑'); }
  if (SHOW) { console.log('沒過的：', no); return; } assert.equal(no.length, 0, no.join('；')); console.log('PASS 電腦走位：發球點被佔也發得出去、準備發球不撞不閃、不一直換人接、助跑會停');
})().catch((e) => { console.error(e); process.exit(1); });
