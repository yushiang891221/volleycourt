'use strict';
// 電腦舉球要像真的舉（12-25 使用者「手舉起來舉到離開手的時間真的太短了 不像真的舉球」）：用真的比賽核心打，畫面那幾段直接抽網頁的函式
//   量：碰球前手舉好多久、球在手上停多久、畫面上的球最快多快、下一個人打之前球有沒有追回真正的位置。OLD=1＝照以前的秒數
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm'), { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, rd = (f) => fs.readFileSync(path.join(root, 'src/gym/game', f), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert(i >= 0 && j > i, a); return s.slice(i, j); };
(async () => {
  const { createGameCore } = await import(pathToFileURL(D + 'game-core.mjs').href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8'); require(path.join(root, 'js/court-formations.js'));
  const six = rd('13-match-6v6.js'), look = rd('07-z-ai-look.js'), ctl = rd('11-volley-control.js');
  assert(/ailSetPose\(sf\.u, sf\.back\)/.test(six) && /ailHoldBall\(av,/.test(rd('07-net.js')) && /if \(h\.soft\) ailHoldT\(h\)/.test(ctl) && /av\._sh = HSTOP/.test(look), '舉球動作沒有接到畫面上');
  const src = cut(look, 'const AIS = {', '// 舉球的手照時間走').replace(/^const /gm, 'var ') + cut(ctl, 'const hsBack = ', '\n').replace('const ', 'var ') + '\n' + cut(six, 'const ANTIC = {', '\n').replace('const ', 'var ') + '\n' + cut(six, 'function vmAnticW(', '// 球的最高點') + cut(six, 'function vmAnticLow(', '// 這一球輪到誰') + (process.env.OLD ? '\nObject.assign(AIS,{hold:70,cu:140,lead:0.42,full:0.12,dip:0});\nvmAnticLow = (b) => { const p = b.m.position, v = b.v; return p.y + (v.y > 0 ? v.y * v.y / 19.6 : 0) < 2.65; };' : '');
  const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], out = [];
  for (const n of [2, 4, 6]) {
    const R = { up: [], hold: [], quick: [], sp: [], see: [], seeQ: [], seq: [], drop: 0, late: 0, n: 0 };
    for (const seed of [311, 8230]) {
      let low = {}, clock = 1e5, ph = '', last = '', cur = null; const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM, seats = [Array(n).fill(null), Array(n).fill(null)];
      g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed; g.vmApplyRoomRules({ lv: 3, to: 15, bestOf: 1, tactics: 'roles' });
      const c = g.state.items.find((i) => i.type === 'vb'); if (n === 2) g.vmStart(c, -1, null, [], seats); else g.vm6Start(c, -1, {}, seats);
      const X = vm.createContext({ Math, performance: { now: () => clock }, HSTOP: { list: [] }, AIL: { on: true }, VM: V, VB: g.VB, clamp: (v, a, b) => Math.max(a, Math.min(b, v)) }); vm.runInContext(src, X);
      const raise = new Map();
      for (let i = 0; i < 60 * 250 && V.phase !== 'over'; i++) {
        clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } ph = V.phase; if (V.next) V.next.at = Math.min(V.next.at, V.t + .3);
        g.step(DT); const b = V.phase === 'rally' && V.ball && g.balls.includes(V.ball) ? V.ball : null, T = V.touch, key = [V.srvSeq, T.team, T.n, T.last].join('|');
        if (cur && (key !== last || !b)) { if (clock - cur.h.t0 < cur.h.hold + cur.h.cu) R.late++; cur = null; }
        if (b && key !== last && T.n === 2 && b.lk === 'set' && V.ai.has(T.last)) {
          const a = V.ai.get(T.last); if (low.a && !low.b) R.drop++; const h = { b, p: b.m.position.clone(), t0: clock, soft: true }; if (a.pose === 2 || a.pose === 23) { X.ailHoldT(h); R.n++; const r = raise.get(a.id); if (r != null) R.up.push(clock - r); (h.k < 0.5 ? R.quick : R.hold).push(h.hold); cur = { h, q: h.p.clone(), top: 0, sp: 0 }; }
        }
        if (b && T.n === 1) { const q = X.vmAnticLow(b); if (key !== last) low = { a: !q, b: !q }; else low.b = !q; } if (key !== last) raise.clear(); last = key;
        if (cur) {   // 畫面上的球：離碰到的地方超過 10 公分（一顆球的半徑）才算「看得出離手」
          const h = cur.h, p = h.p.clone().lerp(b.m.position, X.hsBack(h, clock)); p.y -= X.ailHoldDip(h, clock); const v = p.distanceTo(cur.q) * 60; cur.q = p;
          if (!cur.out && p.distanceTo(h.p) > 0.1) { cur.out = 1; (h.k < 0.5 ? R.seeQ : R.see).push(clock - h.t0); }
          if (clock > h.t0 && clock - h.t0 < h.hold + h.cu + 50) { R.sp.push(v); R.seq.push(Math.abs(v - cur.sp)); } cur.sp = v;
        }
        if (b && T.n === 1) for (const a of V.ai.values()) { const P = V.poss[a.team]; if (P && P.setter === a.id && P.stage === 1) { const [x, z] = g.vmW(a.x, a.z); if (X.vmAnticW(b, { x, z }, 'set') > 0.5) { if (!raise.has(a.id)) raise.set(a.id, clock); } else raise.delete(a.id); } }
      }
    }
    const r = { n: R.n, up: mid(R.up), hold: mid(R.hold), top: Math.max(...R.sp), see: mid(R.see), seeQ: R.seeQ.length ? mid(R.seeQ) : null, seeMax: Math.max(...R.see), jump: Math.max(...R.seq), late: R.late, drop: R.drop }; out.push(r);
    console.log(`${n} 對 ${n}：舉 ${r.n} 球｜碰球前手舉著 ${(r.up / 1000).toFixed(2)} 秒｜碰球前突然變墊球 ${r.drop} 球｜球在手上 ${(r.hold / 1000).toFixed(2)} 秒（快攻 ${R.quick.length} 球 ${R.quick.length ? (mid(R.quick) / 1000).toFixed(2) + ' 秒' : ''}）｜看起來停在手上 ${(r.see / 1000).toFixed(2)} 秒（最久 ${(r.seeMax / 1000).toFixed(2)}${r.seeQ ? '、快攻 ' + (r.seeQ / 1000).toFixed(2) : ''}）｜一格速度最多變 ${r.jump.toFixed(1)}｜手舉起到球離手共 ${((r.up + r.hold) / 1000).toFixed(2)} 秒｜離手後畫面上最快 ${r.top.toFixed(1)} m/s｜下一個人碰球時還沒追上 ${r.late} 球`);
    if (process.env.OLD) continue; assert(r.n >= 25, '球太少'); assert(r.up >= 700, '手太晚舉'); assert.equal(r.drop, 0, '碰球前手突然變成墊球'); assert(r.see >= 65 && r.seeMax <= 140, `球看起來停在手上 ${r.see}～${r.seeMax} 毫秒，要 0.07～0.14 秒（太短像彈走、太長像黏住）`); assert(r.jump < 7, '球瞬間跳一下'); assert(r.top < 13, '球離手後追太快'); assert.equal(r.late, 0, '下一個人打的時候畫面上的球還沒追上');
  }
  console.log('PASS 電腦舉球：手先舉好、球在手上停得夠久、不影響下一個人打');
})().catch((e) => { console.error(e); process.exit(1); });
