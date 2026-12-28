'use strict';
// 12-23 使用者：訪客體驗的那一場邊打邊教。只跑「教完五個動作」：走位、接、舉、扣、攔各暫停一次，沒按不會動、按錯不算、狂按或亂跑照樣停、按對接著走
//   內容在 verify-guest-trial.cjs（同一套瀏覽器流程）；拆開是因為 GitHub 沒有顯示卡，放一起會超過單項時間上限。再進來、跳過、名牌在 verify-guest-again.cjs
//   12-28 加了攔網和真的發球以後超過時間 → 攔網、助跑扣球分到 verify-guest-teach-block.cjs、verify-guest-teach-spike.cjs；本機想一次走完：TEACH=learn node tests/verify-guest-trial.cjs
process.env.TEACH = 'learn'; process.env.TEACH_PART = '1';
require('./verify-guest-trial.cjs');
