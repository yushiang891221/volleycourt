'use strict';
// 12-23 使用者：訪客體驗的那一場邊打邊教。只跑教學那一段：走位、接、舉、扣、攔各暫停一次，沒按不會動、按錯不算、按對接著走、跳過、教過不重教
//   內容在 verify-guest-trial.cjs（同一套瀏覽器流程），拆開是因為 GitHub 沒有顯示卡，放一起會超過單項時間上限
process.env.TEACH = 'only';
require('./verify-guest-trial.cjs');
