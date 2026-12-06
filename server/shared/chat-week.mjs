// 大廳聊天每週清空（2026-12-07 使用者要求）：每到台灣時間（UTC+8）禮拜日 00:00 清空一次，新一週重新累積。
// 判斷只看留言自己的時間（at），所以伺服器重開後也照週界線：上週的留言丟掉、本週的留著。
const TW = 8 * 3600000, DAY = 86400000, WEEK = 7 * DAY;
// 1970-01-01 是禮拜四；往後推 4 天（第 3 天是禮拜日）讓週數剛好在禮拜日 00:00 加 1
export const chatWeek = ms => Math.floor((Math.floor((ms + TW) / DAY) + 4) / 7);
// 下一個台灣時間禮拜日 00:00（毫秒）
export const nextChatWeek = ms => (chatWeek(ms) + 1) * WEEK - 4 * DAY - TW;
// 把不是這一週的留言拿掉；有拿掉回傳 true
export function pruneChats(data, now) {
  const week = chatWeek(now), chats = Array.isArray(data.chats) ? data.chats : [];
  const kept = chats.filter(c => c && Number.isFinite(c.at) && chatWeek(c.at) === week);
  const changed = kept.length !== chats.length || !Array.isArray(data.chats);
  data.chats = kept;
  return changed;
}
