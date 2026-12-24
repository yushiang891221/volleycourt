// 舊資料裡存的 emoji → 線條圖示。整個遊戲只有這個檔可以有 emoji（12-24 使用者「整個遊戲嚴禁emoji」，tests/verify-no-emoji.cjs 不檢查這裡）
//   球隊徽章：資料庫存的就是這幾個字（supabase/022 的 team_badge_ok），買過的人都是這樣存 → 資料庫不動，只在顯示時換成圖。順序跟 022 一樣
const BADGE_ICON = { '🏐': 'ball', '🔥': 'flame', '⚡': 'bolt', '🦅': 'eagle', '🐯': 'tiger', '🌊': 'wave', '⭐': 'star', '👑': 'crown' };
export const BADGES = Object.keys(BADGE_ICON);
export const badgeIcon = (b) => (Object.hasOwn(BADGE_ICON, b || '') ? BADGE_ICON[b] : '');   // 不認得的回空字串（畫面改用隊名第一個字）
