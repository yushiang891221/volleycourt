// ---------------------------------------------------------------- 訪客房（12-24 使用者：不登入也能玩，但只有訪客之間自己配對）
// 配對成功的網址是 gym.html?site=…&trial=1&gr=房號。伺服器（server/rt/guest-rooms.mjs）自己開賽、當裁判，這邊只負責進場、打球：
//   沒有房主、房間設定、聊天、語音（ROOM 一直是 null）。任何一步不行（連不上、對方沒來、伺服器出錯、斷線太久）都改在自己這台跟電腦打，不跳錯誤
// 座位和票在 sessionStorage（js/guest-queue.js 存的，不放網址）；讀不到、對不上就當作自己跟電腦打
const GUEST_SEAT = TRIAL ? (() => { try { const code = new URLSearchParams(location.search).get('gr'), s = JSON.parse(sessionStorage.getItem('vb.guest') || 'null'); return code && s && s.room === code && /^g[0-9a-f]{12}$/.test(s.me) && /^[\w-]{20,60}$/.test(s.key) && Array.isArray(s.plan?.picks) && s.plan.picks.includes(s.me) ? s : null; } catch { return null; } })() : null;
const GUEST_ROOM = { done: null, off: false, since: 0, seen: -1e9, said: 0 };
const guestCourt = () => state.items.find((i) => i.id === roomMainCourt());
async function guestRoomJoin() {   // 回 true＝伺服器開賽了
  const G = GUEST_SEAT, c = guestCourt(); if (!c) return false;
  entryProgress(90, '等另一位訪客進場');
  try {
    const rt = await rtConfig(), base = rt.servers?.[0]?.url || rt.cf; if (!base) return false;   // 跟排隊同一台：一律清單第一台（js/guest-queue.js）
    NET.me = G.me; NET.name = String(G.plan.names?.[G.me] || '訪客');
    const tx = NET.tx = await cfTransport(G.room, G.me, base); NET.room = G.room; NET.on = true; NET.peers.clear();
    tx.subscribe((t, d, f) => { if (t === 'guest-solo') { if (f === SRV_ID) GUEST_ROOM.done?.(false); } else if (t !== 'chat' && t !== 'room-settings') { if (t === 'vm' && d.e === 'start') d.c = c.id; netOnMessage(t, d, f); } });   // 伺服器不知道這一頁給球場的編號
    tx.onPresence((a, id, d) => { if (id === NET.me) return; if (a === 'leave') netDropPeer(id); else if (!netSubbed(id)) netPeer(id, d); });
    for (const m of await tx.members()) if (m.id !== NET.me) netPeer(m.id, m);
    rankedPlacedOnCourt = false; rankedPlaceOnCourt(c, { picks: G.plan.picks, count: G.plan.count });
    await tx.enter({ dv: matchMedia('(pointer: coarse)').matches ? (Math.min(screen.width, screen.height) < 700 ? 'phone' : 'tablet') : 'pc' });
    tx.publish('room-match-sync', { fresh: 1 });   // 重新整理回來、或別人先開打了：直接要開賽資料
    const ok = await new Promise((res) => {   // 伺服器最多等 40 秒就會開打，或叫我自己打
      const t0 = Date.now(), iv = setInterval(() => { if (VM.on && VM.hostId === SRV_ID) end(true); else if (GUEST_ROOM.off || Date.now() - t0 > 50000) end(false); }, 100), end = (v) => { clearInterval(iv); GUEST_ROOM.done = null; res(v); };
      GUEST_ROOM.done = end;
    });
    if (ok) return true;
  } catch (e) { console.info('[訪客房] 進不去，改跟電腦打', e && e.message); }
  guestRoomLeave(); return false;
}
function guestRoomLeave() { GUEST_ROOM.off = true; if (VM.on) vmStop(true); if (NET.on) netLeave(true); else { try { NET.tx?.close(); } catch (e) { /* 還沒連上 */ } NET.tx = null; } }
function guestRoomBegin() { window.__mrFriends = []; VBSettings.session?.({ nameTags: false }); }   // 名牌照體驗場預設關（結算不讀好友）
// 伺服器 3 秒沒消息：先等它回來（連線會自己重連），再 8 秒還沒有就收掉，重新開一場跟電腦打
//   從「發現沒消息」開始算，不看上次收到的時間：手機切去別的 App 再回來、畫面卡住很久，回來那一刻資料還沒處理到，不能當成斷線
function guestJudgeFailed(why) {
  if (GUEST_ROOM.off || VM.srvDone) return;
  const now = performance.now(), w = VM.wire, L = GUEST_ROOM;
  if (/超過 3 秒/.test(why) && w) {
    if (now - L.seen > 1000) { L.since = now; L.said = 0; } L.seen = now;
    if (now - L.since < 8000) {
      if (now - L.said > 1500) { L.said = now; NET.tx?.publish('room-match-sync', { stalled: true, session: w.session, frame: w.order.frame }); vmSay('連線不穩，等一下', 'warn', 1500); }
      return;
    }
  }
  console.info('[訪客房]', why); if (L.done) { L.done(false); return; }   // 還在進場
  guestRoomLeave(); toast('連線斷了，改成跟電腦打', 3000); trialStart();
}
