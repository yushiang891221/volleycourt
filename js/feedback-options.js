// 匿名建議的選項（12-10）：網頁 js/feedback.js 和伺服器 functions/api/feedback.js 共用，伺服器只收清單裡的
export const DEVICES = ['電腦', '手機'];
export const MODES = ['積分賽 2v2', '積分賽 6v6', '自訂房間', '娛樂：關燈', '娛樂：黑布', '娛樂：道具', '練習模式', '新手教學'];
export const SCREENS = ['大廳', '開房／房間', '配對等待', '比賽中', '結算／精華', '造型', '成就', '好友', '球隊', '排行榜', '七天任務', '公告／郵件', '設定', '手機按鍵'];
export const OLD_SCREENS = ['捏臉', '球衣與裝備'];   // 12-24 合成「造型」：還開著舊頁面的人送來的照收
export const STARS = 5;   // 12-10 使用者：點星星給遊戲評分 1～5 顆（必選）
export const MAX_TEXT = 1800;   // 資料庫一封最多 2000 字，留 200 字給選項
// 存進資料庫的內容：選項放最上面，信裡一眼就看得到
export function composeFeedback({ rating, device, modes = [], screens = [], body }) {
  const head = [];
  if (rating) head.push(`評分：${'★'.repeat(rating)}${'☆'.repeat(STARS - rating)}（${rating}）`);
  head.push(`裝置：${device}`);
  if (modes.length) head.push(`模式：${modes.join('、')}`);
  if (screens.length) head.push(`有問題的介面：${screens.join('、')}`);
  return `${head.join('\n')}\n\n${body}`;
}
