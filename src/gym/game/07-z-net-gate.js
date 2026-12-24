// ---------------------------------------------------------------- 人不能穿過網子：每一格最後一關（12-25）
// 使用者 12-25「常常會發生人穿過網子的問題 我覺得這個要嚴查」
//   以前只有走路、跳、撲那一步會擋網子（05-walk.js collide），之後的「人撞人推開」、擊掌對準、別人和電腦的畫面補間都沒有再檢查。
//   現在不管前面哪個功能挪人，畫之前都比一次「上一格在哪、這一格在哪」：從網子這邊到那邊就停在網子前（engine/rules.js netGate，伺服器的電腦球員同一套）
//   柱子外側繞過去救球照舊；手過網攔球不受影響（只看腳站的位置）；換邊、站回發球位置這種直接放到定位的不算穿過去
const NGATE = { me: null, JUMP: 0.9, HOLD: 0.15 };   // JUMP：一格最多走 0.35 m，超過這個＝被放到定位；HOLD：別人真的在對面了，等這麼久直接換過去（不從網子中間滑過去）
const ngNets = () => solidSegs(false);
// 自己：updateWalk 之後（送給別人之前）、還有這一格最後各檢查一次
function netGateMe() {
  const p = NGATE.me; let x = walk.x, z = walk.z;
  if (p && !walk.sit && !CW.on) {
    let q = null;
    if (Math.hypot(x - p[0], z - p[1]) <= NGATE.JUMP) q = netGate(p[0], p[1], x, z, ngNets(), RADIUS);
    else if (VM.on && VM.c && VM.phase !== 'over' && !vmIsPractice()) {   // 比賽中被放到定位：只能放在自己這半場
      const t = vmTeamOf(vmMe()), sd = t < 0 ? 0 : vmSide(t), [lx, lz] = vmL(x, z), [px] = vmL(p[0], p[1]);
      if (sd && lx * sd < 0 && px * sd > 0 && Math.abs(lz) < 5.5 && netCross(p[0], p[1], x, z, ngNets())) q = vmW(sd * RADIUS, lz);
    }
    if (q) { camera.position.x += q[0] - x; camera.position.z += q[1] - z; [x, z] = q; walk.x = x; walk.z = z; }
  }
  NGATE.me = [x, z];
}
// 別人、電腦球員（畫面上）：real＝他真正的位置（最新收到的那一筆）
function netGateView(o, g, real, dt, nets) {
  const p = o.ng || (o.ng = { x: g.x, z: g.z, t: 0 });
  if (Math.hypot(g.x - p.x, g.z - p.z) < 3 && netCross(p.x, p.z, g.x, g.z, nets)) {
    p.t = real && netCross(p.x, p.z, real[0], real[1], nets) ? p.t + dt : 0;
    const q = p.t > NGATE.HOLD ? real : netGate(p.x, p.z, g.x, g.z, nets, 0.25);
    if (p.t > NGATE.HOLD) { p.t = 0; o.netEx = o.netEz = 0; }
    g.x = q[0]; g.z = q[1];
  } else p.t = 0;
  p.x = g.x; p.z = g.z;
}
function netGateStep(dt) {   // 這一格最後（14-loop.js）：人、電腦都挪完了，畫之前
  if (RP.on || !walk.on) { NGATE.me = null; return; }
  netGateMe(); const nets = ngNets();
  for (const p2 of NET.peers.values()) if (p2.av && Number.isFinite(p2.x)) { const g = p2.av.g.position; netGateView(p2, g, p2.last && [p2.last.x, p2.last.z], dt, nets); p2.x = g.x; p2.z = g.z; }
  if (VM.on) for (const a of VM.ai.values()) if (a.av) { const r = a.netBuf?.[a.netBuf.length - 1]; netGateView(a, a.av.g.position, VM.host ? vmW(a.x, a.z) : r && [r.x, r.z], dt, nets); }
}
