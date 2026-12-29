// 12-29 使用者「還是會沒有球落點的問題」：整場電腦互打（真的比賽核心），用我方每一個人的眼睛看，
//   統計「球在往我方半場飛、超過 0.25 秒卻沒有落點圈」幾次，按誰打的、第幾下分開列。不開瀏覽器。
//   跟電腦打＝這台自己算；連線＝比賽畫格晚 0.12 秒才到，誰碰的只看畫格裡寫的
//   SHOW=1 印出每一類；SRC=檔案 可以拿舊版的 11-volley-control.js 來比
import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(root, 'server/match/'), DT = 1 / 60, LATE = 120, OK = 250;
const need = createRequire(import.meta.url); need(path.join(root, 'js/court-formations.js'));
// 比賽核心照抄一份到暫存區，three 換成找得到的那一份（worktree 裡沒有 server/node_modules 也跑得起來）
const find = (m) => need.resolve(m, { paths: [path.join(root, 'server'), ...(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean)] });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ring-gaps-')), file = path.join(tmp, 'core.mjs'); process.on('exit', () => { fs.unlinkSync(file); fs.rmdirSync(tmp); });
fs.writeFileSync(file, fs.readFileSync(D + 'game-core.mjs', 'utf8').replace(/from '([^']+)'/g, (all, m) => (m.startsWith('node:') ? all : `from '${pathToFileURL(m[0] === '.' ? path.join(D, m) : m === 'three' ? path.join(path.dirname(find('three')), 'three.module.js') : find(m)).href}'`)).replaceAll('import.meta.url', JSON.stringify(pathToFileURL(D + 'game-core.mjs').href)));
const { createGameCore } = await import(pathToFileURL(file).href), venue = fs.readFileSync(D + 'venue-bs-shenjing.json', 'utf8');
const src = fs.readFileSync(process.env.SRC || path.join(root, 'src/gym/game/11-volley-control.js'), 'utf8').replace(/\r/g, '');
const fn = (n, need = true) => { const i = src.indexOf('\nfunction ' + n + '('); if (i < 0) { assert(!need, n); return ''; } const one = src.indexOf('\n', i + 1); return src.slice(i, src.slice(i, one).trimEnd().endsWith('}') ? one : src.indexOf('\n}', i) + 2); };
const NEED = ['vbTruePos', 'vbPredict', 'vbFloatStep', 'vbPredictFx', 'vbNetStop', 'vbFoeBall', 'vbAssist'], MORE = ['vbMatePass', 'vbSetOff'];
const make = new Function('E', `const { performance, VB, walk, balls, state, NETS, VM, vbCourt, toLocalOf, vmMe, vmTeamOf, vmTouchNow, vmSide, vmL, vmPosNow, toWorldOf } = E, TUT_COACH = {}, BALL_R = 0.105, vbFeedRecv = () => false, vbDrillFeed = () => false, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  ${NEED.map((n) => fn(n)).join('\n')} ${MORE.map((n) => fn(n, false)).join('\n')} return vbAssist;`);
const len = (v) => Object.assign({ x: v.x, y: v.y, z: v.z }, { length() { return Math.hypot(this.x, this.y, this.z); } });
export function run(n, seed, lv, wire, pts) {
  let clock = 1e5, ph = '', key = '', prev = null, seg = null, dead = false; let sets = 0; const out = new Map(), Q = [];
  const g = createGameCore({ env: { performance: { now: () => clock } } }), V = g.VM; g.setState(JSON.parse(venue)); g.walk.x = 40; g.walk.z = 40; g.GAME_RNG.s = seed;
  const c = g.state.items.find((i) => i.type === 'vb'); g.vmApplyRoomRules({ lv, to: pts, bestOf: 1, tactics: 'roles' });
  const none = Array(n).fill(null); if (n === 2) g.vmStart(c, -1, null, [], [none, [...none]]); else g.vm6Start(c, -1, {}, [none, [...none]]);
  const NETS = new Proxy({}, { get: () => ({ h: 2.43 }) }), eyes = V.team[0].map((id) => {
    const b = { rest: 0, m: { position: { x: 0, y: 0, z: 0, clone() { return { ...this }; } } }, v: len({ x: 0, y: 0, z: 0 }) }, walk = { x: 0, z: 0, air: null }, F = { on: true, host: !wire, phase: 'serve', ball: b, team: V.team, touch: {}, tc: null, srvId: null, sg: V.sg, c };
    const E = { performance: { now: () => clock }, VB: { ts: g.VB.ts, assistM: 0 }, walk, balls: [], state: { net: 'n' }, NETS, VM: F, toLocalOf: (_, x, z) => g.vmL(x, z), vmL: g.vmL, toWorldOf: (_, x, z) => g.vmW(x, z), vmPosNow: (q) => { const a = V.ai.get(q); return { x: a.x, z: a.z }; }, vmMe: () => id, vmTeamOf: (q) => (V.team[0].includes(q) ? 0 : V.team[1].includes(q) ? 1 : -1), vmSide: g.vmSide,
      vbCourt: () => { const [lx, lz] = g.vmL(walk.x, walk.z); return Math.abs(lx) < 15 && Math.abs(lz) < 8 ? { c, lx, lz } : null; } };
    E.vmTouchNow = () => (F.host ? F.touch : F.tc ? { team: F.tc[0], n: F.tc[1], last: F.tc[2], blk: !!F.tc[3] } : F.srvId ? { team: E.vmTeamOf(F.srvId), n: 3, last: F.srvId, serve: true } : { team: -1, n: 0, last: null });
    return { id, b, walk, F, E, assist: make(E), last: '', gap: 0, worst: 0 };
  });
  const flush = (end) => { if (!seg) return; const S = seg; seg = null; const [ex] = end; if (Math.sign(ex) !== g.vmSide(0) || S.t < OK) return;
    eyes.forEach((e) => { const who = S.team === 1 ? '對面' : S.last === e.id ? '自己' : '隊友', k = `${who} ${S.serve ? '發球' : S.kind === 'block' ? '攔網' : `第 ${S.n} 下`}${S.net ? '（擦網後）' : ''}${S.team === 0 && S.n === 2 && S.kind !== 'block' ? (S.kind !== 'set' ? '（用接的）' : S.low ? '沒舉好（掉下來沒人扣）' : '舉得好') : ''}`, R = out.get(k) || { n: 0, miss: 0, ms: 0, extra: 0 }; R.n++; if (S.flash.get(e.id) > 100) R.extra++; if (S.gap.get(e.id) > OK) { R.miss++; R.ms = Math.max(R.ms, Math.round(S.gap.get(e.id))); } out.set(k, R); }); };
  for (let i = 0; i < 60 * 900 && V.phase !== 'over'; i++) {
    clock += 1000 / 60; if (V.phase === 'serve' && ph !== 'serve') { V.whT = clock; V.serveAt = V.t + .5; } if (V.next) V.next.at = Math.min(V.next.at, V.t + .3); ph = V.phase; g.step(DT);
    const b = V.ball, T = V.touch; if (!b || V.phase !== 'rally' || b.floorHit) { if (seg) flush(b ? g.vmL(b.floorHit ? b.floorHit[0] : b.m.position.x, b.floorHit ? b.floorHit[1] : b.m.position.z) : prev); key = ''; Q.length = 0; for (const e of eyes) { e.E.balls.length = 0; e.F.phase = V.phase; } continue; }
    const p = b.m.position, v = b.v, at = g.vmL(p.x, p.z), k = [V.srvSeq, T.team, T.n, T.last, T.serve ? 's' : '', b.lk === 'block' ? 'b' + b.blkT : ''].join('|'), net = !!prev && k === key && Math.hypot(v.x - prev.v.x, v.z - prev.v.z) > 1 && Math.abs(at[0]) < 0.7;
    if (k !== key || net) { if (seg) flush(k !== key ? at : [seg.net ? at[0] : -9 * g.vmSide(0), 0]); const kind = b.blkT ? 'block' : b.lk;
      if (T.team === 0 && T.n === 2 && b.lk === 'set' && !net && ++sets % 4 === 0) { v.x += ((sets * 7) % 11 - 5) * .5; v.z += ((sets * 5) % 9 - 4) * .7; }   /* 每 4 顆舉球故意舉歪 1 顆：電腦幾乎不會舉歪，真人會 */
      seg = { team: T.team, n: T.n, last: T.last, serve: T.serve, kind, net, t: 0, low: false, flash: new Map(eyes.map((e) => [e.id, 0])), gap: new Map(eyes.map((e) => [e.id, 0])), now: new Map(eyes.map((e) => [e.id, 0])) }; key = k; }
    prev = { v: { x: v.x, z: v.z }, 0: at[0], 1: at[1] }; seg.t += 1000 / 60; if (p.y < 2.3 && v.y < 0) seg.low = true;
    const S = { t: clock, k: k + (net ? clock : ''), b: { p: { ...{ x: p.x, y: p.y, z: p.z } }, v: { x: v.x, y: v.y, z: v.z }, acc: b.acc, float: b.float, lk: b.blkT ? 'block' : b.lk /* 比賽畫格裡寫的是哪一種碰球 */, setT: b.setT, blkT: b.blkT, rest: b.rest }, T: { ...T }, srv: V.srvId || T.serve && T.last }; Q.push(S); while (Q.length > 40) Q.shift();
    for (const e of eyes) {
      const a = V.ai.get(e.id), o = e.b, F = e.F; [e.walk.x, e.walk.z] = g.vmW(a.x, a.z); /* 電腦球員記的是球場座標 */ e.walk.air = a.y > 0.05 ? {} : null;
      if (!wire) { Object.assign(o.m.position, S.b.p); o.v = len(S.b.v); o.acc = S.b.acc; o.float = S.b.float; o.lk = S.b.lk; o.setT = S.b.setT; o.blkT = S.b.blkT; o.rest = S.b.rest; F.touch = S.T; }
      else {   // 連線：碰球之後 0.12 秒內還照舊的球路飛，畫格到了才一起換（球路、誰碰的、哪一種）；到了以後照經過的時間往前補，跟現在的球同一個位置
        const old = [...Q].reverse().find((q) => clock - q.t >= LATE); if (!old) continue; const same = old.k === S.k, q = same ? S : old, h = same ? 0 : (clock - old.t) / 1000 * g.VB.ts;
        o.acc = q.b.acc; o.float = q.b.float; o.v = len({ x: q.b.v.x, y: q.b.v.y - 9.8 * h, z: q.b.v.z }); Object.assign(o.m.position, { x: q.b.p.x + q.b.v.x * h, y: q.b.p.y + q.b.v.y * h - 4.9 * h * h, z: q.b.p.z + q.b.v.z * h });
        if (e.last !== q.k) { e.last = q.k; o.lk = q.b.lk; if (q.b.lk === 'set') o.setT = clock; } F.srvId = q.T.serve ? q.T.last : null; F.tc = q.T.serve ? null : [q.T.team, q.T.n, q.T.last, q.T.blk ? 1 : 0];
      }
      o.mine = (wire ? (F.tc ? F.tc[2] : F.srvId) : T.last) === e.id; F.phase = 'rally'; if (!e.E.balls.length) { e.E.balls.push(o); o.oppT = 0; o.floorHit = null; }
      e.assist(0, DT); const has = !!(e.E.VB.target || e.E.VB.land), good = seg.team === 0 && seg.n === 2 && seg.kind === 'set', z = has || good && !seg.low /* 還在等人扣：不用畫 */ ? 0 : seg.now.get(e.id) + 1000 / 60; seg.now.set(e.id, z); if (z > seg.gap.get(e.id)) seg.gap.set(e.id, z); if (has && good && !seg.low && e.E.vmTouchNow().n === 2) seg.flash.set(e.id, seg.flash.get(e.id) + 1000 / 60);
    }
  }
  return out;
}
const GAMES = process.env.FULL ? [[2, 11, 1, 12], [4, 12, 1, 12], [6, 13, 1, 12], [2, 14, 4, 12], [4, 15, 4, 12], [6, 16, 4, 12]] : [[2, 11, 1, 6], [4, 15, 4, 4], [6, 13, 1, 4]];   // FULL=1 跑整套（約一分鐘）
const all = {}; let bad = 0, seen = 0;
for (const wire of [false, true]) {
  const sum = new Map(); for (const [n, seed, lv, pts] of GAMES) for (const [k, r] of run(n, seed, lv, wire, pts)) { const s = sum.get(k) || { n: 0, miss: 0, ms: 0, extra: 0 }; s.n += r.n; s.extra += r.extra; s.miss += r.miss; s.ms = Math.max(s.ms, r.ms); sum.set(k, s); }
  all[wire ? '連線' : '跟電腦打'] = sum; for (const [k, s] of sum) if (!/舉得好|(自己|隊友) (發球|第 3)/.test(k)) /* 自己隊發球掛網、第三下沒過網：救不了，不算 */ { seen += s.n; bad += s.miss; }
}
if (process.env.SHOW) for (const [m, sum] of Object.entries(all)) { console.log('\n' + m); for (const [k, s] of [...sum].sort()) console.log(`  ${k}：${s.n} 次，沒有圈 ${s.miss} 次${s.miss ? `（最久 ${s.ms} 毫秒）` : ''}${s.extra ? `，舉得好卻有圈 ${s.extra} 次` : ''}`); }
console.log(`往我方半場飛的球 ${seen} 次，超過 0.25 秒沒有圈 ${bad} 次`);
{   // 撲出去、倒在地上：只畫圈，不當成要接的球；追球追到場外很遠、踩過中線也有圈
  const b = { rest: 0, lk: 'spike', m: { position: { x: 1, y: 3.4, z: 0 } }, v: len({ x: -14, y: -2, z: 0 }) }, walk = { x: -7, z: 0, air: null }, VB = { ts: 0.7, assistM: 0 }, VM = { on: true, host: true, phase: 'rally', ball: b, c: {}, team: [['me'], ['foe']] }, L = (_, x, z) => [x, z];
  const f = make({ performance: { now: () => 1e5 }, VB, walk, balls: [b], state: { net: 'n' }, NETS: { n: { h: 2.43 } }, VM, toLocalOf: L, toWorldOf: L, vmL: (x, z) => [x, z], vmMe: () => 'me', vmTeamOf: (q) => (q === 'me' ? 0 : 1), vmTouchNow: () => ({ team: 1, n: 3, last: 'foe' }), vmSide: (t) => (t ? 1 : -1), vmPosNow: () => ({ x: -7, z: 0 }), vbCourt: () => null });
  f(0, DT); assert(VB.target && !VB.land, '站在落點：照舊當成要接的球'); f(0, DT, true); assert(!VB.target && VB.land, '撲出去、倒在地上：只畫圈');
  for (const [x, z] of [[-17, 0], [-7, 9.5], [1.5, 0]]) { walk.x = x; walk.z = z; f(0, DT); assert(VB.target || VB.land, `人在 ${x}, ${z} 也有圈`); }
  assert.match(fs.readFileSync(path.join(root, 'src/gym/game/05-walk.js'), 'utf8'), /if \(dv \|\| walk\.down > 0\) vbAssist\(0, dt, true\)/, '撲救、倒地那段時間也要更新落點圈');
}
if (!process.env.SRC) { assert.equal(bad, 0, '有球往我方半場飛卻沒有落點圈'); const g = Object.values(all).flatMap((m) => [...m].filter(([k]) => /舉得好/.test(k)).map(([, s]) => s)), n = g.reduce((a, s) => a + s.n, 0), e = g.reduce((a, s) => a + s.extra, 0); assert(n > 50 && e / n < 0.08, `舉得好的球不要多畫圈：${e}／${n}`); console.log(`PASS 落點圈：舉得好卻多畫圈 ${e}／${n}`); }
