'use strict';
// 12-23 使用者「訪客試玩的暫停等訪客按按鍵的機制又沒了」：以前學完過的裝置再進體驗場照樣教、照樣停；載入時按 Enter、進場先點一下不算跳過；跳過鍵有用；名牌預設關
//   內容在 verify-guest-trial.cjs；「教完五個動作」在 verify-guest-teach.cjs
process.env.TEACH = 'again';
require('./verify-guest-trial.cjs');
