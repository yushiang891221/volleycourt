// ---------------------------------------------------------------- 別的真人：分好隊就先換隊服，不要等開打
// 12-29 錯誤紀錄（iPhone 開場停 0.3～1.5 秒，更新、畫圖都很小）：停的那一格都是在做「別的真人」。電腦球員、自己選位時就先做好了，
//   只有別的真人開打那一刻才照隊伍重做整個人（橘隊跟平常一樣不用換，白隊每個人都重做）
//   → 選位、配對名單一定案就先換（載入、選位畫面還蓋著）；穿自己球衣的人換隊伍樣子完全不變，不重做（refreshPeerAppearance）
const PEER_TEAM = new Map();
function peerTeams(picks, n) { PEER_TEAM.clear(); (picks || []).forEach((id, i) => { if (id) PEER_TEAM.set(id, Math.floor(i / n)); }); }
function peerKitTeam(id) {   // 這個人現在該穿哪一隊的隊服（-1＝沒上場）
  if (VM.on) return vmTeamOf(id);
  if (!PEER_TEAM.has(id)) return -1;
  const ph = ROOM?.snapshot?.flow?.phase; return ph === 'pick' || ph === 'playing' ? PEER_TEAM.get(id) : -1;
}
