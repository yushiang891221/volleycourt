// 12-30 使用者挑的炫技：撞胸（兩個人一起）、指隊友（指剛剛舉球給你的人）
//   撞胸借用擊掌那一套（找人、靠過去、連線訊息、球拋出去就停，07-net.js emoHi5*，H.c＝1 是撞胸），這裡只算「離撞到還有幾秒」給兩個人的 av._cb；跳、挺胸、手在 js/avatar-emotes.js chestOnHand。只動畫面，人站的位置不變
const CBM = { GAP: 0.12, W: 0.16, on: new Set() };   // GAP＝撞到時兩個人身體中間隔多遠（公尺）
function chestSet(av, o) { const K = av._cb || (av._cb = { w: 0, T: 0, gap: CBM.GAP }); Object.assign(K, o); K.live = true; K.w = Math.min(1, K.w + EMO.dt / CBM.W); K.T += EMO.dt; CBM.on.add(av); }
// 等人回：張開手叫隊友過來；有人回了：兩個人對好時間跳起來
function chestHands(H, now) {
  if (H.stage === 'wait') { for (const id of H.members) { const av = emoAvOf(id); if (av) chestSet(av, { t: null, at: null }); } return; }
  const [a, b] = H.ring.map(emoAvOf), t = (now - H.tS) / 1000; if (!a || !b) return;
  const fp = !tpActive(), me = TP.av;   // 自己第一人稱時鏡頭不動（不要亂晃），改成對方多跳過來一點
  for (const [p, q] of [[a, b], [b, a]]) chestSet(p, { t, at: q.g.position, gap: fp && q === me ? -0.1 : CBM.GAP });
}
function chestHit(H) {
  const [a, b] = H.ring.map(emoAvOf); if (!a || !b) return; const p = a.g.position.clone().add(b.g.position).multiplyScalar(0.5); p.y += 1.45;
  sfx('punchB', 0.9, p); vbBurst(p, '#F2B705', 10, 2); if (H.ring.includes(vmMe())) toast('撞胸！', 1200);
}
// 每格：沒有人管的（做完、球拋出去被打斷）0.15 秒內收掉，不會一下子掉下來
function chestTick() {
  for (const av of CBM.on) { const K = av._cb; if (!K) { CBM.on.delete(av); continue; } if (K.live) { K.live = false; continue; } K.w -= EMO.dt / CBM.W; if (K.t != null) K.t += EMO.dt; if (!(K.w > 0.01)) { av._cb = null; CBM.on.delete(av); } }
  pointTick();
}
// 只要兩個人：發起的人＋離他最近的那一個
function chestPair(H, ids) { const c = emoPos(H.by); if (!H.c || ids.length < 3 || !c) return ids; const d = (id) => { const p = emoPos(id); return p ? emoD(p, c) : 99; }; return [H.by, ids.filter((id) => id !== H.by).sort((x, y) => d(x) - d(y) || (x < y ? -1 : 1))[0]]; }

// ---- 指隊友：最後一個舉球（自己這隊第二下）的隊友；沒有就指最近的隊友
const PTM = { by: [null, null], on: new Map() };
function pointWho(me) {
  const tm = emoTeam(me), ok = (id) => id && id !== me && emoTeam(id) === tm && !!emoPos(id), s = VM.on && tm >= 0 ? PTM.by[tm] : null; if (ok(s)) return s;
  const m = emoPos(me); let best = '', bd = 1e9; if (m) for (const id of [...(VM.on ? VM.ai.keys() : []), ...NET.peers.keys()]) { if (!ok(id)) continue; const d = emoD(emoPos(id), m); if (d < bd) { bd = d; best = id; } } return best;
}
function pointGo(id, to) { if (typeof to === 'string' && to && to !== id) PTM.on.set(id, { to, end: performance.now() + GES_SEC.point * 1000 + 400 }); }
function pointTick() {
  if (VM.on && VM.phase === 'rally') { const T = vmTouchNow(); if (T && T.n === 2 && T.team >= 0 && T.last) PTM.by[T.team] = T.last; } else if (!VM.on) PTM.by[0] = PTM.by[1] = null;
  const now = performance.now();
  for (const [id, K] of PTM.on) { const av = emoAvOf(id), q = emoAvOf(K.to); if (now > K.end || !av || !q) { PTM.on.delete(id); if (av) av._ptAt = null; continue; } (av._ptAt || (av._ptAt = new THREE.Vector3())).copy(q.g.position); av._ptAt.y += 1.35 * (q.g.scale.y || 1); }
}
