// ---------------------------------------------------------------- 手機：舉球、接球自動跑過去時，搖桿怎麼算（12-30）
// 玩家回報（使用者 12-30 轉來）：「從接到球那一刻開始到舉球舉出去之前 不能移動方向鍵 不然自動移動就會暫停…看到球噴到別的地方第一反應就是先移動到那 可是這樣就變成還是自己跑過去」
//   以前推搖桿超過三成，這一整球都不再幫。現在：
//   往球（或要站的地方）那邊推＝照樣帶，方向差一點幫他修；往別的方向推＝聽玩家的，放開 0.12 秒後還來得及就再接手；
//   一直往別處推超過 0.8 秒＝真的不想去，放開也不拉（按「舉」或再往球推就又帶）；
//   用跑的來不及、衝得到＝幫他衝，體力照平常扣，體力不到 5% 就用跑的（不會把體力扣到鎖住）；衝也到不了就不帶
// 電腦不走這裡。st＝這一球的紀錄（VB.srun、VB.rcv）；回傳最快能跑多快，0＝這一格聽玩家的
const PH_RUN = { fast: 4.9, wait: 120, leave: 800, low: 0.05 };
const phTop = () => (!STA.lock && STA.v > PH_RUN.low ? PH_RUN.fast : RCV_RUN);   // 現在幫他跑最快能多快
const phHelpOn = () => typeof PHONE_VIEW !== 'undefined' && !!PHONE_VIEW;
function phHelp(st, o) {
  const now = performance.now(), [vx, vz] = walk.vel || [0, 0], s = Math.hypot(vx, vz), d = Math.hypot(o.dx, o.dz), push = s > RCV_RUN * 0.3, off = () => { st.on = st.dash = false; st.own = true; st.v = [0, 0]; return 0; };
  if (push) {
    const ux = vx / s, uz = vz / s, p = vbTruePos(o.b), bx = p.x - walk.x, bz = p.z - walk.z, a = d > 0.01 ? (ux * o.dx + uz * o.dz) / d : 0, q = (ux * bx + uz * bz) / (Math.hypot(bx, bz) || 1);
    const ok = d <= 0.5 && st.dir ? ux * st.dir[0] + uz * st.dir[1] >= 0.5 /* 快到了：手指還推著原本的方向不算，換方向才算 */ : a > (st.on ? 0.15 : 0.3) || (a > -0.2 && q > 0.5);
    if (!ok) { st.dir = null; st.away = (st.away || 0) + o.dt * 1000; st.awayAt = now; return off(); }
    if (d > 0.5 || !st.dir) st.dir = [ux, uz]; st.away = 0;
  } else { st.dir = null; if (st.away && (now - st.awayAt < PH_RUN.wait || (st.away > PH_RUN.leave && !o.held))) return off(); }
  const left = Math.max(0.05, o.t - 0.1), need = Math.max(0, d - o.slack) / left;
  if (need > PH_RUN.fast * (st.on ? 1.25 : 1) && !(st.on && o.t < 0.35)) return off();
  st.dash = need > (st.dash ? 1.8 : 2.4);
  let top = Math.max(RCV_RUN, push ? s : 0);
  if (st.dash && top < phTop() && staSprint(true, o.dt)) top = PH_RUN.fast;
  if (!st.on) st.v = [...((typeof pfVel === 'function' && pfVel()) || (push ? [vx, vz] : [0, 0]))];   // 從現在的速度接著跑，不會頓一下
  st.on = true; st.own = false; return top;
}
