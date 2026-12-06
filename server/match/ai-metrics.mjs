// AI 行為量測（2026-12-06 使用者：AI 不攔網、不接球、看起來不會想）：全 AI 打完整一局，統計「像不像人」
//   node server/match/ai-metrics.mjs [2|6] [強度] [場數] [種子]
//   noBlock＝對方在網前扣球、我們前排有人卻沒有人起跳；standLand＝球落在場內、我們有人離落點 1.2 m 內卻沒碰到（接得到沒接）
//   frozen＝球還在打、該接的人站著不動超過 0.6 秒（球過來了卻發呆）
import fs from 'node:fs';
import { createGameCore } from './game-core.mjs';

const VENUE = JSON.parse(fs.readFileSync(new URL('./venue-bs-shenjing.json', import.meta.url), 'utf8'));

// opt：{ six, lv, seed, to, prof:{ id → 能力卡 }, brain:{ team → 戰術參數 }, maxSec }
export function playMatch({ six = false, lv = 3, seed = 1, to = 15, lvs = null, prof = null, brain = null, maxSec = 1800, rk = null } = {}) {   /* rk：[隊0菜鳥程度, 隊1]（0～1） */
  let s = seed; const realRandom = Math.random; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let clock = 100000; const performance = { now: () => clock };
  const M = { attacks: 0, netAttacks: 0, noBlock: 0, blockTouch: 0, digs: 0, inLand: 0, standLand: 0, frozen: 0, out: {}, shot: {}, points: 0, rallyTouches: 0, why: {}, kinds: {} };
  let landInfo = null;
  try {
    const g = createGameCore({ env: { performance }, vmMark: (x, z, inside) => { landInfo = { x, z, inside }; },
      recHit: (h) => { if (h && h.kind === 'block') M.blockTouch++; },
      hlOnPoint: (win, why) => { const k = String(why).replace(/[（(].*$/, '').slice(0, 14); M.why[k] = (M.why[k] || 0) + 1; } });
    g.setState(structuredClone(VENUE)); g.walk.x = 40; g.walk.z = 40;
    const c = g.state.items.find(i => i.type === 'vb'); g.GAME_RNG.s = seed;
    const n = six ? 6 : 2, bots = {};
    for (const t of [0, 1]) for (let k = 0; k < n; k++) bots[`ai${t}${k}`] = { name: `AI${t}${k}`, lv: lvs ? lvs[t] : lv };
    g.vmApplyRoomRules({ lv: 3, to, bestOf: 1, bots });
    const seats = [Array(n).fill(null), Array(n).fill(null)];
    if (six) g.vm6Start(c, -1, {}, seats); else g.vmStart(c, -1, null, [], seats);
    for (const [id, a] of g.VM.ai) { a.lv = lvs ? lvs[a.team] : lv; if (prof && prof[id]) a.prof = prof[id]; if (rk && rk[a.team] > 0) a.rk = rk[a.team]; }
    if (brain) g.VM.brain = brain;
    const V = g.VM, lastAir = {}, still = {};
    let atk = null, lastNetY = null, lastV = null, lastSpikeY = 0, lastSpikeX = 0, lastSpikeFix = false, lastLk = '', lastSpd = 0, evN = '', sc = '0:0', rallyN = 0, steps = 0;
    const toL = (x, z) => { const r = (V.c.rot * Math.PI) / 180, dx = x - V.c.x, dz = z - V.c.z; return [dx * Math.cos(r) - dz * Math.sin(r), dx * Math.sin(r) + dz * Math.cos(r)]; };
    const front = (a) => six ? (() => { const k = V.rot[a.team].indexOf(a.id); return k >= 1 && k <= 3; })() : true;
    while (V.on && V.phase !== 'over' && steps < 60 * maxSec) {
      clock += 1000 / 60; g.step(1 / 60); steps++;
      const t = steps / 60;
      for (const a of V.ai.values()) if (a.y > 0.05) lastAir[a.id] = t;
      // 碰球：看比賽的碰球紀錄（哪一隊、第幾下、誰）有沒有變；種類看球的 lk
      const tk = V.touch ? `${V.srvSeq}|${V.touch.team}|${V.touch.n}|${V.touch.last}` : '';
      const ball = V.ball, ev = tk !== evN && V.touch && V.touch.last ? { actor: V.touch.last, kind: (ball && ball.lk) || '?' } : null; evN = tk;
      if (ev) {
        M.kinds[ev.kind] = (M.kinds[ev.kind] || 0) + 1; rallyN++;
        const at = V.ai.get(ev.actor);
        if (atk && at) { const t2 = at.team; if (t2 !== atk.team) { const k = V.touch.blk ? 'blocked' : 'dug'; M.out[k] = (M.out[k] || 0) + 1; const sk = atk.shot + ':' + k; M.shot[sk] = (M.shot[sk] || 0) + 1; atk = null; } }
        if (at && (ev.kind === 'spike' || ev.kind === 'tip')) atk = { team: at.team, shot: (V.ball && V.ball.shot) || ev.kind };
        if (at && ev.kind === 'spike') {
          M.attacks++; lastSpikeY = V.ball ? V.ball.m.position.y : 0; if (globalThis.__spk) globalThis.__spk.push(lastSpikeY);
          if (V.ball) { const b = V.ball, P0 = b.m.position, v = b.v; let ny = null; for (let tt = 0; tt < 2; tt += 0.005) { const [lx2] = toL(P0.x + v.x * tt, P0.z + v.z * tt); if (Math.sign(lx2) !== Math.sign(at.x)) { ny = P0.y + v.y * tt - 4.9 * tt * tt; break; } } lastNetY = ny; lastV = [v.x, v.y, v.z].map(x => +x.toFixed(1)); } lastSpikeX = at.x; lastSpikeFix = !!(V.poss[at.team] && V.poss[at.team].fix);
          if (Math.abs(at.x) < 3.2) {
            M.netAttacks++;
            const def = [...V.ai.values()].filter(o => o.team !== at.team && front(o));
            // 起跳的人：剛剛（0.7 秒內）跳過、正在空中、或 0.15 秒內才跳（晚跳也算有攔）
            const check = () => def.some(o => (lastAir[o.id] || -9) > t - 0.7 || o.y > 0.05 || o.vy > 0);
            if (def.length) { M._pend = { t, check }; }
          }
        }
        if (ev.kind === 'bump' && at && V.touch && V.touch.n === 1) M.digs++;
      }
      if (M._pend && t - M._pend.t > 0.15) { if (!M._pend.check()) M.noBlock++; M._pend = null; }
      // 發呆：球在打、往我們這邊落、被分到接球的人站著不動
      if (V.phase === 'rally') for (const team of [0, 1]) {
        const P = V.poss[team]; if (!P || P.stage !== 0) continue;
        const a = V.ai.get(P.passer); if (!a) continue;
        const sp = Math.hypot(a.vx, a.vz), dist = Math.hypot(a.x - a.tx, a.z - a.tz);
        if (sp < 0.3 && dist > 1.0) { still[a.id] = (still[a.id] || 0) + 1 / 60; if (still[a.id] > 0.6 && !still[a.id + 'c']) { M.frozen++; still[a.id + 'c'] = 1; } }
        else { still[a.id] = 0; still[a.id + 'c'] = 0; }
      }
      if (V.ball && V.phase === 'rally') { lastLk = V.ball.lk; lastSpd = V.ball.v.length(); }
      const s2 = V.sc.join(':');
      if (s2 !== sc) {
        if (atk) { const won = V.sc[atk.team] > +sc.split(':')[atk.team]; M.out[won ? 'kill' : 'error'] = (M.out[won ? 'kill' : 'error'] || 0) + 1; const sk = atk.shot + ':' + (won ? 'kill' : 'error'); M.shot[sk] = (M.shot[sk] || 0) + 1; atk = null; }
        sc = s2; M.points++; M.rallyTouches += rallyN; rallyN = 0;
        if (landInfo && landInfo.inside) {
          M.inLand++;
          const [lx, lz] = toL(landInfo.x, landInfo.z), side = Math.sign(lx);
          const near = [...V.ai.values()].filter(o => Math.sign(o.x) === side).map(o => Math.hypot(o.x - lx, o.z - lz));
          const own = V.touch && V.touch.n >= 3 && Math.sign(V.touch.team === 0 ? -1 : 1) && [...V.ai.values()].some(o => o.team === V.touch.team && Math.sign(o.x) === side);
          if (own && lastLk === 'spike') { M.netSpike = (M.netSpike || 0) + 1; if (process.env.AI_DEBUG) console.log('掛網', JSON.stringify({ netY: lastNetY && +lastNetY.toFixed(2), v: lastV, y: +lastSpikeY.toFixed(2), ax: +lastSpikeX.toFixed(2), fix: lastSpikeFix })); }
          else if (near.length && Math.min(...near) < 1.2) {
            M.standLand++;
            if (process.env.AI_DEBUG) { const o = [...V.ai.values()].filter(o => Math.sign(o.x) === side).sort((p, q) => Math.hypot(p.x - lx, p.z - lz) - Math.hypot(q.x - lx, q.z - lz))[0], P = V.poss[o.team];
              console.log('站著沒接', JSON.stringify({ lk: lastLk, spd: +lastSpd.toFixed(1), d: +Math.hypot(o.x - lx, o.z - lz).toFixed(2), who: o.id, role: V.role?.[o.id], passer: P?.passer, stage: P?.stage, front: front(o), ox: +o.x.toFixed(1), lx: +lx.toFixed(1), tn: V.touch?.n, tteam: V.touch?.team === o.team ? 'own' : 'opp', react: +(o.reactAt - V.t).toFixed(2) })); }
          }
        }
        landInfo = null;
      }
    }
    delete M._pend;
    return { ...M, sc: V.sc.slice(), over: V.phase === 'over', sec: Math.round(steps / 60) };
  } finally { Math.random = realRandom; }
}

export function summary(list) {
  const S = {}; for (const m of list) for (const [k, v] of Object.entries(m)) if (typeof v === 'number') S[k] = (S[k] || 0) + v;
  const why = {}; for (const m of list) for (const [k, v] of Object.entries(m.why)) why[k] = (why[k] || 0) + v;
  const shot = {}; for (const m of list) for (const [k, v] of Object.entries(m.shot || {})) shot[k] = (shot[k] || 0) + v;
  const out = {}; for (const m of list) for (const [k, v] of Object.entries(m.out || {})) out[k] = (out[k] || 0) + v; const ot = Object.values(out).reduce((a, b) => a + b, 0) || 1;
  return { shot: Object.fromEntries(Object.entries(shot).sort()), atk: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Math.round(100 * v / ot)])), games: list.length, pts: S.points, noBlockPct: Math.round(100 * S.noBlock / Math.max(1, S.netAttacks)), netAttacks: S.netAttacks, standLandPct: Math.round(100 * S.standLand / Math.max(1, S.inLand)), netSpikePer100: Math.round(100 * (S.netSpike || 0) / Math.max(1, S.points)), frozenPer100: Math.round(100 * S.frozen / Math.max(1, S.points)), touchesPerRally: +(S.rallyTouches / Math.max(1, S.points)).toFixed(1), blockTouch: S.blockTouch, why };
}

if (process.argv[1] && process.argv[1].endsWith('ai-metrics.mjs')) {
  const [, , mode = '2', lv = '3', games = '4', seed = '1'] = process.argv, out = [], t0 = Date.now();
  for (let i = 0; i < +games; i++) out.push(playMatch({ six: mode === '6', lv: +lv, seed: +seed + i * 7919 }));
  console.log(JSON.stringify({ mode, lv: +lv, ms: Date.now() - t0, ...summary(out) }));
}
