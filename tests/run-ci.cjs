'use strict';
// GitHub Actions 自動檢查跑的清單（.github/workflows/checks.yml）。本機也可以跑：node tests/run-ci.cjs
//   清單只放「在乾淨匯出上連跑三次都通過」的檢查（12-17 盤點，詳見 tests/自動檢查盤點.md）。
//   12-17 起部署前一定要這裡全綠（交接/00_共同規則.md）：偶爾才失敗的檢查先拿掉並告訴總機，免得卡住所有部署。
//   新寫的檢查：確定在乾淨的 game-site 上會過，再加進 LIST。
const { spawn, spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');

const LIST = [
  'verify-fp-arm-back',   // 12-26 第一人稱：鏡頭後面看不到的手臂不推開（以前扣偏左的球手離球 25～50 公分）
  'verify-block-pose',   // 12-26 攔網：手從臉前推上去、每一跳都不閃、身體不會被上一次接球的補高拉上去
  'verify-set-only-set',   // 12-26 扣、吊、攔、發都不能被當成舉球（扣完兩手又一起舉高那次，當時沒有一支檢查會看）
  'verify-sand-fade',   // 12-26 沙灘腳印慢慢變平只算踩過的那一段，結果跟整條都算一樣
  'verify-replay-pose',   // 12-29 樣板一球：重播照當下的骨架播，碰球那一格一樣；開關關著不記（不開瀏覽器）
  'verify-fp-touch',   // 12-29 樣板一球：第一人稱扣球停那一下球不穿過臉、手跟著球；開關關著不動（不開瀏覽器）
  'verify-contact',   // 12-29 樣板一球：碰到那一格手貼著球；開關關著一根骨頭都不動（不開瀏覽器）
  'verify-eye-life',   // 12-29 樣板一球：眨眼、眼睛看球、手腳深淺；開關關著要跟以前一樣
  'verify-skin-sphere',   // 12-26 人物第一次畫抽點估中心，不再把每個點都用處理器算一遍（重播開始停一下）
  'verify-hall-shade',   // 12-26 人和球的新受光只有體育館用，關著跟以前一樣，娛樂模式關燈自動收掉
  'verify-net-sway',   // 12-26 網子被打到照物理晃、線上比賽碰網也會晃和出聲（伺服器算球，網頁自己認出碰網）
  'verify-arena-look',   // 12-26 體育館新樣子：關燈模式換回會發光的地板、倒影圖只拍一次、跳起來不留倒影
  'verify-share-pose',   // 12-30 分享圖：攔網手要打直、不照真的時鐘
  'verify-recv-ring',   // 12-30 接球課：球落在玩家前面，黃圈整個看得到
  'verify-ground-cut',   // 12-31 沙灘、雪地、稻田：落點圈看得清楚，埋住、水下的球和光圈不能露出來，光圈對準球（真的畫出來數點）
  'verify-floor-order',   // 12-29 練球室地板疊三層：被蓋住的最後畫（手機每張省 1.7～3.4 毫秒）
  'verify-peer-kit',   // 12-29 別的真人分好隊就先換隊服，開打那一刻不重做（iPhone 停 0.3～1.5 秒）
  'verify-cheap-shade',   // 12-29 手機不燙：骨架換計算順序，算出來一樣
  'verify-matte-light',   // 12-30 手機不燙：木屋、樹這些霧面的東西每個角算一次光
  'verify-far-merge',   // 12-25 遠處的人身體、短褲、鞋、護具併成一筆畫：跟原本幾件的三角形、顏色、貼圖一樣
  'verify-far-pose-mid',   // 12-25 遠處的人隔格算、中間補一格：手腳每格都在動，擺回來跟算好的一樣
  // 打包與核心（最重要：gym.html 要跟原始碼一致、伺服器比賽核心是最新的）
  'verify-gym-build', 'verify-headless', 'verify-fp-arms', 'verify-sw-code-cache',
  'verify-traffic-budget',   // 12-25 流量把關：單檔太大、程式變太胖、新的連線沒登記；也確認打包拿掉註解後程式沒變
  'verify-shrink-same',   // 12-29 打包縮小前後一樣：樣式一條一條比（真的瀏覽器讀）、程式容易黏錯的寫法、行號沒動（約 5 秒）
  'verify-fewer-calls',   // 12-28 少叫資料庫：心跳換頁不多打、試玩步驟和台北讀積分一次（supabase/095）；沒貼照舊（不開瀏覽器）
  'verify-lobby-open',   // 12-28 進大廳的讀取合成一次：合起來跟一個一個讀一樣，沒貼 094、斷線都照舊（不開瀏覽器）
  'verify-lobby-open-page',   // 12-28 真的大廳頁：貼了 094 開一次大廳只打 6 次以內（約 40 秒）
  'verify-changelog',   // 12-28 更新紀錄搬到 assets/data/changelog.json：格式對、最新的在上面（不開瀏覽器）
  'verify-dist-play',   // 12-25 拿打包好的網站（玩家真正拿到的那份）從開始畫面打一場到大廳
  // 動作：真的讓角色做撲救／接球／舉球／攔網／扣球，量頭和手（無畫面 Chrome，約 15 秒）
  'verify-move-poses',
  // 12-23 沒登入先體驗一場 2 對 2（無畫面 Chrome 從開始畫面走到結算、登入；確認體驗場不連資料庫、改網址進不了別的模式）
  'verify-guest-trial', 'verify-title-music', 'verify-ui-sound', 'verify-match-sound',
  'verify-guest-wait',   // 12-24 訪客大廳按快速 2 對 2 的等待畫面：倒數、返回、沒人就跟電腦打、來人進同一間
  'verify-cup-flex-ui',   // 12-24 盃賽彈性安排的畫面：辦比賽三頁、賽程、主辦工具、等候室、手機橫放（約 15 秒）
  'verify-cup-room-two',   // 12-26 盃賽戰術板兩個隊友一起用：真的伺服器＋兩個瀏覽器視窗，畫線、語音、清空、斷線重連（約 20 秒）
  'verify-cup-cut-page',   // 12-26 盃賽斷線很久、主辦判定了：真的伺服器＋真的比賽頁，網路回來看到原因、回大廳（約 1 分半）
  'verify-cup-try',   // 12-26 測試站「盃賽試看」：真的大廳、假資料，四個按鈕走得到、不送台北、正式站沒有（約 30 秒）
  'verify-room-pick',   // 12-30 選位面板＋隨機分隊：各種人數、模式、螢幕、中英日，按得到、不外露對手（約 60 秒）
  'verify-cup-room-ui',   // 12-25 盃賽戰術板：畫線、拖球員、選位置、語音、聊天、各種大小（約 15 秒）
  'verify-guide-after-match',   // 12-24 大廳功能介紹：新帳號打完第一場回大廳才出現（不開瀏覽器）
  'verify-guest-lobby',   // 12-24 訪客看到的大廳：每顆按鈕都標了功能代號、該鎖的有鎖、不連大廳
  'verify-lobby-top',   // 12-26 大廳上面那一排：十二顆在電腦、手機、中英日文都放得下、按得到
  'verify-lobby-devices',   // 12-26 iPad 截圖「完全不適配」：十種手機、平板大小，大廳每一顆都整顆在畫面裡
  'verify-vs-ai',   // 12-26 練習的「跟電腦打」：大廳選強度、進場直接開打、再打一場、不算戰績、不連線
  'verify-guest-lock',   // 12-24 訪客模式：哪些網址進得去、哪些功能鎖住
  // 體驗場邊打邊教（12-23）：教完五個動作一支，再進來照樣教／跳過／名牌一支。兩支放相鄰，GitHub 分台時會在不同台同時跑
  'verify-guest-teach', 'verify-guest-teach-block', 'verify-guest-teach-spike', 'verify-guest-again', 'verify-one-rally', 'verify-teach-early-input', 'verify-teach-noscore', 'verify-teach-pace', 'verify-six-ring',
  // 12-23 手機瀏覽器不用先加到主畫面就能體驗；測試站「用訪客身分測試」；正式站網域帶同樣參數不放行
  'verify-guest-phone',
  // 第一人稱看不穿身體（verify-fp-clip）：12-17 因為太慢移到本機跑；12-24 不量的格不畫 → 一種穿搭約 1 分鐘，拆三支搬回來（使用者「畫面在排隊的 等太久了」）。同一個提交每次量到的數字都一樣，紅了就是真的變了
  //   verify-fp-clip-2（男生長袖）：攔網鏡頭退太慢，手佔畫面 52.7 %（上限 52）→ 12-24 退快一點（11-z-fp-body.js FPB_BACK_W 18）49.9 %，加回來，上限沒改
  'verify-fp-clip-1', 'verify-fp-clip-2', 'verify-fp-clip-3',
  // 12-24 第一人稱扣完球落地，畫面不再一格往上彈 12 度（不開瀏覽器）
  'verify-fp-land-ease', 'verify-fp-soft-cam' /* 撲球、接球鏡頭慢慢起步慢慢停 */,
  // 介面：無畫面 Chrome 開新手教學面板、按鍵說明、窄畫面，量位置和大小（約 3 秒；12-17 改成 Linux 也找得到瀏覽器）
  'verify-controls-ui',
  'verify-lobby-bg-play',   // 12-24 背景影片一邊下載一邊播、只下載一次
  'verify-lobby-bg',   // 12-24 大廳背景影片：檔案都在、播不了會往下退
  'verify-arena-newyear',   // 12-24 體育館過年換裝：照台灣日期換上、收掉，得分才灑紙花
  'verify-paddy-map',   // 12-24 水田：腳陷水裡、球不彈、正式站先看不到
  'verify-floor-material',   // 12-29 五個場地的地板材質：圖沒有變大、顆粒沒有接縫、稻田沒有黑線（不開瀏覽器）
  'verify-gym-light',   // 12-29 樣板一球：練球室的光先算好，開關關著不碰、只有一張小圖、光斑在邊線外（不開瀏覽器）
  'verify-prop-shadow',   // 12-28 球柱、長椅、計分板、樹腳下的影子：方向跟人一樣、不壓白線和噴漆、不加圖（不開瀏覽器）
  'verify-map-switch',   // 12-26 沙灘、雪地、稻田、室內互相換一輪都不能出錯（不開瀏覽器）
  'verify-map-far',   // 12-25 雪地、沙灘、體育館遠景用圖：三角形上限、圖檔大小、地面不凸不凹、換場地會放掉（不開瀏覽器）
  // 12-23 排球小教室：教的站位、輪轉、小測驗跟比賽同一套（不開瀏覽器）。真的走完五課：verify-classroom-3d，拆三支
  'verify-classroom', 'verify-classroom-3d-1', 'verify-classroom-3d-2', 'verify-classroom-3d-3', 'verify-daily-panel' /* 12-24 任務面板：三種語言、手機電腦都不截字 */, 'verify-practice-entry' /* 12-24 練習模式每種入口都打得開 */,
  // 比賽、AI、規則
  'verify-set-raw' /* 12-30 舊舉球・沒有輔助（測試站） */, 'verify-run-help' /* 12-30 手機舉球、接球自動跑：往球推照樣帶、放開再接手、來不及就衝 */, 'verify-chat-once' /* 12-30 聊天連按 Enter 只送一次 */, 'verify-ai-serve-net', 'verify-ai-takeover', 'verify-away-sub' /* 12-24 積分賽切到別的視窗：電腦先代打、回來馬上換回 */, 'verify-arena-ball', 'verify-beach-sand', 'verify-beach-walk', 'verify-snow-map', 'verify-floor-marks' /* 12-23 噴漆、體力圈不被地板蓋住 */, 'verify-block-landing', 'verify-recv-assist', 'verify-phone-set-run', 'verify-toss-overlap', 'verify-emote-serve', 'verify-easy-ai', 'verify-set-owner', 'verify-ai-three-reports', 'verify-ai-six-zones' /* 12-24 6 對 6 攔直線、守斜線 */, 'verify-ai-quick' /* 12-24 快攻只跳一次、打得到 */, 'verify-ai-touch-together' /* 12-24 隊友不會擠著同時碰球 */, 'verify-ai-human-mates' /* 12-23 電腦隊友補真人沒去的球、不撞真人 */, 'verify-second-save', 'verify-recv-grade', 'verify-ai-third-over', 'verify-point-log', 'verify-bot-look',
  'verify-fun-fix', 'verify-fun-picks' /* 12-25 關燈光帶都亮、隔著布和煙電腦慢一點、磁鐵一按就吸 */,   // 12-25 娛樂模式：換房主後電腦的道具有效、黑布和煙牆不會被看穿（不開瀏覽器）
  'verify-room-watch',   // 12-24 打到一半的房間可以進去觀戰
  'verify-ai-quick-set',   // 12-25 真人舉快攻，電腦來得及打
  'verify-quick-b',   // 12-29 舉球按住一下下＝B 快：中間手跑到 2 m 外打，太晚選照 A 快
  'verify-ai-jump-serve',   // 12-29 電腦跳發、跳飄要助跑：站後面、先看球、越跑越快、底線後起跳
  'verify-tap-quick',   // 12-29 點一下舉球＝快攻：球到手上時要有人跳起來（6 對 6 中間手先跑，2 對 2、4 對 4 隊友先靠近），背後快攻跑另一邊
  'verify-ai-set-run',   // 12-26 2 對 2 電腦看真人往哪跑，舉到他前面
  'verify-ai-set-guest',   // 12-25 連線比賽時電腦舉球也先舉手、轉向（加入者只有 VM.tc）
  'verify-ai-set-hold',   // 12-25 電腦舉球：手先舉好、球在手上停一下、推完手留著
  'verify-ai-set-face',   // 12-25 電腦舉球面向要舉的方向
  'verify-ai-dive-miss',   // 1/2 對面的重球跑不到也要撲，不要站著看球落地
  'verify-ai-walk',   // 1/2 發球點被真人佔住也會發、準備發球不撞不瞬移、飄球不一直換人接
  'verify-ai-stuck',   // 1/2 死球換位、等發球時電腦不會面對面卡在半路（2、3、4、6 人、輪轉、有真人）
  'verify-ai-turn',   // 27-01-02 3～6 人球在對面時身體跟著球慢慢轉、隊友得分時轉過去看他（只動畫面）
  'verify-ai-odd',   // 1/2 電腦不亂撞、不亂抖、球死了用走的、不對著網子原地跑
  'verify-ai-yield',   // 12-25 真人跑去接，電腦隊友不搶；停下來會補
  'verify-ai-serve-room',   // 12-27 對方發球：真人站好要接，電腦不搶、去網前會繞開
  'verify-ai-cover',   // 12-28 扣球被攔回來：電腦要反應、扣的人要先落地，不能自己救完又自己扣
  'verify-ai-four-zone',   // 01-01 4 對 4：誰打都雙人攔網，1 號位守攔網右邊、5 號位守左邊
  'verify-ai-four-short',   // 12-28 4 對 4：攔網後面的短球、吊球要有人顧
  'verify-tag-layer',   // 27-01-02 手機名牌自己一層，不用每張重畫整個螢幕那層
  'verify-aim-smooth',   // 12-26 做動作前不能抖：猜的碰球點每格不跳（60／144／240 張）
  'verify-ai-net-dig',   // 12-25 電腦在網前不能背舉接重扣、舉球要面向球
  'verify-ai-mind',   // 12-24 2 對 2 電腦自己決定、不呆站
  'verify-engine-ai', 'verify-engine-ball', 'verify-ext-save', 'verify-gyro-axes', 'verify-gyro-ask', 'verify-gyro-off' /* 12-27 設定關掉陀螺儀就完全不動 */, 'verify-phone-feel' /* 12-26 手機手感試玩版：關掉時走路、方向、速度跟以前一模一樣；只有測試站的手機才有 */, 'verify-drill-no-drag', 'verify-hall-fixed', 'verify-hi5-offcourt', 'verify-highlight-cut',
  'verify-jersey', 'verify-jump-serve', 'verify-serve-depth', 'verify-serve-turn', 'verify-serve-teach', 'verify-landing-ring', 'verify-ring-gaps', 'verify-left-hand', 'verify-manual-set-match', 'verify-pass-ring', 'verify-peer-jump', 'verify-phone-serve',
  'verify-peer-smooth', 'verify-replay-balls', 'verify-replay-clean' /* 12-25 回放四個問題 */, 'verify-replay-float', 'verify-hidden-items', 'verify-rp-dispose' /* 01-01 特效用完放掉：跟以前一樣、但不翻整個場地 */, 'verify-serve-again', 'verify-serve-height' /* 12-31 發球打出去的高度：球離腳底至少 1.9 公尺、發亮再按一定打得到 */, 'verify-serve-hand-net' /* 12-29 看別人發球：球在手邊被打到 */, 'verify-ai-serve-hand-net' /* 12-31 看電腦發球：球在手邊被打到 */, 'verify-toss-stays' /* 12-25 拋起來的球一直看得到 */, 'verify-replay-restore' /* 12-25 精華收掉，現場的球一定放回來 */, 'verify-serve-cam-bounds' /* 12-25 沙灘退很遠發球，自己和球還在畫面裡 */, 'verify-serve-view', 'verify-self-rally' /* 12-29 自己發自己接：接到的是自己剛剛發的那一顆 */, 'verify-free-drills', 'verify-practice-rings', 'verify-serve-toss-net', 'verify-set-high', 'verify-sex-looks',
  'verify-spike-tip',   // 12-24 扣球說太早太晚
  'verify-sim-touch', 'verify-sim-online', 'verify-sleeves', 'verify-solo-1v1', 'verify-spike-teach', 'verify-set-teach', 'verify-set-hold', 'verify-press', 'verify-block-teach', 'verify-recv-teach', 'verify-tutorial-physics', 'verify-tutorial-v3', 'verify-wheel-backrow',
  // 12-17 修好加回來的（程式改了、檢查沒跟著改）
  'verify-3v3-back-sets', 'verify-ai-attack-routing', 'verify-engine-rules', 'verify-match-sync', 'verify-web006', 'verify-web015', 'verify-web003b',
  'verify-manual-controls', 'verify-srv-host', 'verify-srv-fast' /* 12-29 台北省計算：結果要跟原版一模一樣 */, 'verify-ws-sync-zlib' /* 12-29 訊息壓縮當場做 */, 'verify-room-nozip' /* 12-29 比賽訊息不壓縮、大廳照舊 */, 'verify-srv-soft' /* 12-26 伺服器裁判小錯不停整場 */, 'verify-gl-load', 'verify-warm-early', 'verify-gpu-queue', 'verify-perf-beat', 'verify-ao-half', 'verify-phone-heads', 'verify-body-build', 'verify-shoe-paint' /* 12-29 建人物底稿不停住畫面 */, 'verify-amb-pace', 'verify-web018', 'verify-web020', 'verify-web021', 'verify-web022', 'verify-web011',
  // 積分賽、房間、組隊
  'verify-ranked-host-absent', 'verify-ranked-like', 'verify-ranked-nudge', 'verify-maint-lock', 'verify-rematch-cancel', 'verify-ranked-start-guard', 'verify-ranked-stuck-alert', 'verify-rk-forfeit',
  'verify-rk-perf', 'verify-rk-seat-all', 'verify-room-invite', 'verify-room-ready-anywhere', 'verify-room-maint', 'verify-room-side', 'verify-room-spawn', 'verify-hit-shake' /* 01-02 碰球的震動順著晃，不抖 */, 'verify-dead-look' /* 01-02 球死了畫面不自己轉 */, 'verify-home-walk' /* 01-02 死球換下一球用走的：終點不變、沒有一格跳過去 */, 'verify-room-view', 'verify-party-again', 'verify-team-again', 'verify-lfg',
  'verify-ranked-referee', 'verify-refused-toast', 'verify-ghost-mate', 'verify-trail-land', 'verify-block-net', 'verify-recv-height', 'verify-float-aim', 'verify-hit-hitch', 'verify-hit-cam', 'verify-shown', 'verify-same-controls', 'verify-same-set', 'verify-serve-whistle' /* 12-27 漏掉哨音也能發球 */, 'verify-third-over' /* 12-27 第三下用接、舉一定過網 */, 'verify-claim-log' /* 12-26 碰球被拒、換邊的紀錄看得出原因 */, 'verify-position-setters', 'verify-set-rating', 'verify-web019', 'verify-web027', 'verify-cups-server', 'verify-after-match-ask' /* 12-26 打完後網頁一直問 */, 'verify-cup-watch', 'verify-cast' /* 12-25 觀眾席自動導播 */, 'verify-hl-wipe' /* 12-26 精華轉場 */, 'verify-hud-size' /* 12-26 小地圖、記分板大小固定 */, 'verify-stand-ring' /* 12-26 落點圈移到要站的地方 */, 'verify-tab-board' /* 12-25 計分板看得出誰是電腦 */, 'verify-cup-timeout', 'verify-set-break-swap', 'verify-cup-bench', 'verify-voice', 'verify-room-rejoin',
  // 大廳、帳號、伺服器、網站
  'verify-issues-db', 'verify-issues-api', 'verify-rename-ui' /* 2027-01-01 改名字一次 */, 'verify-issues-ui' /* 12-27 匿名建議的公開議題：資料庫、接口、畫面從頭走一遍 */,
  'verify-four-guide' /* 12-28 4 對 4 站位表：四種畫面都放得下、字不相疊 */, 'verify-first-ask' /* 12-28 第一次配對前問一次、去配對停在 6 對 6 */, 'verify-lobby-press' /* 12-29 每顆鍵按下去都有回饋、等的時候不重複送、不能按的說原因 */, 'verify-lobby-news' /* 12-28 大廳公告：卡片版型、按鈕、紅點 */, 'verify-lobby-4v4' /* 12-28 大廳的 4 對 4：入口、隊伍畫面、不寫分數、台北不支援和訪客看不到 */,
  'verify-faces-store' /* 12-29 頭像存在手機裡不能塞滿（iPhone 不會輸出 webp） */, 'verify-feedback', 'verify-feedback-cf', 'verify-heartbeat', 'verify-invite', 'verify-lobby-feed', 'verify-lobby-idle', 'verify-ops-auth', 'verify-ops-online', 'verify-profanity', 'verify-sb-quiet',
  'verify-web001c', 'verify-web003a', 'verify-web005c', 'verify-web005f', 'verify-web012', 'verify-web013', 'verify-web017', 'verify-web023', 'verify-web028',
  'verify-web029', 'verify-web029b', 'verify-web030', 'verify-casual' /* 12-28 4 對 4 一般模式：配對、補電腦、離開換電腦（真的開伺服器） */, 'verify-casual-result',
  'verify-net-gate',   // 12-25 使用者「常常會發生人穿過網子」：每一條會挪人的路各跑很多次，過網要是 0
  'verify-ball-smooth',   // 12-25 使用者「球不順」「觀眾的球跟軌跡沒有正常的畫」「精華球一爭一爭」：球員、觀眾、精華三種，每格走的距離要平均、不倒退、軌跡跟著球
  'verify-court-wall',   // 12-27 沒上場的人走不進比賽中的場地：停住、貼邊滑、不閃；上場、代打、打完、坐著都不擋（不開瀏覽器）
  'verify-swap-side',   // 12-25 換局換邊、決勝局 8 分換場：每個真人都要站到換過的那一邊（不開瀏覽器）
  'verify-swap-ahead',   // 12-25 網路固定約 300 秒會斷的人：死球時先換好新連線（真的開伺服器，不開瀏覽器）
  'verify-stall-swap',   // 27-01-02 收不到資料 2.5 秒先接新的再放舊的：卡 1～6 秒、輪到發球、切背景、大家一起卡、一直接不回去（真的開伺服器，不開瀏覽器）
  'verify-sub-self',   // 27-01-02 自己被電腦代打時：聲音特效球尾、裁判出錯換我接手能動、精華只有一個我、代打得分不算我的
  'verify-cup-room', 'verify-cup-room-server', 'verify-cup-judge-stop', 'verify-cup-size', 'verify-cup-size-db', 'verify-cup-gift-db', 'verify-wheel-free-db',   // 12-25 盃賽隊伍空間：戰術板、語音、預選位置
  'verify-match-gone',   // 12-25 回到比賽時剛好打完：說打完了、帶回大廳，不卡 90%
  'verify-room-host-drop',   // 12-25 自訂房間房主斷線：真的開伺服器、四個人，其他人照打、同一場、比分不歸零（約 1 分鐘，不開瀏覽器）
  'verify-guest-net',   // 12-24 訪客連線：真的開伺服器，訪客房跟一般房間、大廳互相進不去、名額、開關、離開電腦接手（比賽頁那段在本機跑 node tests/verify-guest-room-page.cjs，約 5 分鐘）
  'verify-guest-abuse',   // 12-24 亂送資料（缺欄位、怪位置、狂送 ping、握手中斷線、灌流量、超大訊息）不能讓整台伺服器當掉
  'verify-guest-queue',   // 12-24 訪客專用配對：跟積分賽分開、15 秒沒人改跟電腦打
  'verify-web002-state', 'verify-web002b', 'verify-web004', 'verify-web005e', 'verify-web014', 'verify-web016', 'verify-web028b', 'verify-chat-week',
  // 資料庫（PGlite 測試資料庫，要先 cd server && npm ci）
  'verify-friend-affinity-db', 'verify-friend-detail-db', 'verify-heartbeat-db', 'verify-heartbeat-3min', 'verify-leaderboard-tabs-db', 'verify-login-week-db', 'verify-daily-missions-db', 'verify-shop-db', 'verify-record-once-db', 'verify-daily-claim', 'verify-nickname-emoji-db', 'verify-nickname-rule-db', 'verify-rename-db',
  'verify-player-likes-db', 'verify-server-record-db', 'verify-team-db', 'verify-web031-db', 'verify-web030-db', 'verify-online-time-db', 'verify-cups-db', 'verify-cups-flex-db', 'verify-credit-db', 'verify-cups-flow-db',
  'verify-emo-rally',   // 12-25 回合進行中能用的炫技、揮拳不妨礙打球
  'verify-dive-contact',   // 12-27 魚躍、側撲：回放和當下球都碰在手上
  'verify-tip-stand',   // 01-02 吊球照碰球種類認、等發球的站姿連線也看得到
  'verify-lie-getup',   // 12-31 躺平：先坐起來、腳收回來再站，被打斷也一樣
  'verify-pc-run',   // 12-29 電腦起步煞車：第一格就動、跑到定點慢不到 0.05 秒
  'verify-early',   // 12-29 早按也算：快落地、快站起來時按的也會做，只做一次
  'verify-sample-switch',   // 12-28 樣板一球的開關：正式站關、測試站開
  'verify-power',   // 12-29 樣板一球：接、舉、扣腿先出力、碰球那一刻回到原位（不開瀏覽器）
  'verify-ready-pose',   // 12-29 樣板一球：等球的預備姿勢、落地沉一下
  'verify-dive-peer',   // 12-27 連線看別人撲救：人跟球同一個時間，碰球那刻在他本人的位置
  'verify-motion-1225',   // 12-25 練習打得到電腦、擊掌手往前不交叉、輔助手早一點收、蹲下來舉球
  'verify-emo-net',   // 12-25 體力圈比賽結束就收、炫技不能過網
  'verify-emote-wheel',   // 12-24 炫技輪盤 8 格兩頁
  'verify-crash-mark', 'verify-loading-gl',   // 12-23 手機當掉：疑似閃退只在真的閃退時記、載入畫面畫完就還 3D
  'verify-play-stats-db',   // 12-23 玩家統計（supabase/075）：每天人數、回頭率、只打一場
  'verify-trial-steps',   // 12-23 訪客試玩走到哪一步（supabase/076、/api/trial、js/trial-steps.js）
  'verify-rt-config',   // 12-28 網站後台一天 10 萬次用完時，大廳和比賽照樣拿得到台北網址；平常 6 小時才問一次
  'verify-entry-fail-page',   // 12-27 真的開球館：無害錯誤照常進場；主程式載不到、3D 開不起來照樣說失敗、記下原因
  'verify-tap-multi',   // 12-27 手機另一指按著時，右上角、結算的鍵點得到
  'verify-enter-gym',   // 12-28 大廳沒收到點擊會補、進球館馬上換畫面、音樂收乾淨、外部字型不擋第一格
  'verify-entry-not-ours',   // 12-24 手機瀏覽器自動填入的錯不能當成進場失敗
  'verify-stall-note',   // 12-25 比賽中停住 2 秒以上、整房暫停都要記一筆
  'verify-log-country',   // 12-23 比賽順暢度記兩碼國家、各國延遲查詢
  'verify-phone-layer',   // 12-25 手機的黃字、局間面板不能被球場蓋住
  'verify-edge-cue',   // 12-26 越打越緊張的四周變暗、球在畫面外的弧形光
  'verify-heart-sound',   // 12-28 越打越緊張的心跳聲、背景變悶
  'verify-motion-smooth',   // 27-01-01 動作被打斷、換姿勢、落地：手腳不會一格跳
  'verify-one-clock',   // 27-01-01 球、人、鏡頭同一個時鐘，不互相抖
  'verify-wire-late',   // 27-01-01 使用者「球亂飛軌跡亂飛」：消息晚到、停一下時，球照樣往前飛、用滑的接回去
  'verify-block-late',   // 27-01-01 收到球路時球已經過了手：攔網照樣攔得到
  'verify-land-over',   // 27-01-01 使用者「球已經落地了又跑起來繼續打」：落地後電腦和真人都不能再碰
  'verify-lite-dead-switch',   // 27-01-01 手機換清晰度等死球，一次只重設一次畫布
  'verify-phone-dead-60',   // 12-23 手機死球、等發球、拋球、重播 60 張；載東西頓一下不會降畫質
  // 12-24 電腦手機省計算（使用者「FPS 穩定 50～55、畫面不變差」）：名牌、骨架共用、人物位置只重算有動的（人物加零件也要對）、最後一段合成一趟、沙地坑影先算好
  'verify-label-layer', 'verify-share-skeleton', 'verify-fast-tree', 'verify-post-final', 'verify-sand-shade',
  'verify-touch-late',   // 12-22 手機按鍵晚到多記：哪顆鍵、貼邊、遊戲閒忙、另一指、主畫面
  'verify-old-safari',   // 12-27 玩家會載到的檔不准有舊 iPhone（iOS 16.4 以前）看不懂的比對寫法
  'verify-i18n',   // 12-23 日文、英文介面：對照表格式、中文玩家不受影響、名字聊天不翻；沒翻的只列數量不擋
  'verify-look-sets', 'verify-look-room', 'verify-hair-dye', 'verify-look-net',   // 12-24 八套造型：整套換好、原本的樣子換得回來、沒解鎖的拿不到、拿掉的樣式換成最像的
  'verify-face-mark',   // 12-23 臉上小特徵：外觀代碼來回、舊代碼不變、每一種都有圖
  'verify-dive-getup',   // 27-01-02 側撲翻滾、起身：手臂不穿過腿、壓在下面的手不把人頂高（不開瀏覽器）
  'verify-dive-dir',   // 12-29 往前推一定魚躍、按下去下一格就開始、沒有一個方向變難接（不開瀏覽器）
  'verify-touch-dive-spike',   // 12-26 手機「跳」換「撲救」：點一下扣跟以前一模一樣、點兩下吊球、撲的方向、換位置
  'verify-replay-pad',   // 12-28 重播時動作鍵藏起來：播完、跳過、出錯都要回來，按著進重播不卡鍵（無畫面 Chrome 真觸控）
  'verify-touch-hold',   // 12-23 手機卡鍵：手指沒離開不能中斷、離開一定要停；暫停和倒地先按住要接上（無畫面 Chrome 真觸控）
  'verify-match-detail-db', 'verify-match-board',   // 12-22 詳細對戰紀錄（supabase/072＋壓縮格式）
  'verify-team-crest',   // 12-24 自己設計的隊徽：每種零件畫得出來、資料庫收得下、隊名可選
  'verify-no-emoji',   // 12-24 整個遊戲不准有 emoji（使用者）：直接寫的、編碼寫的都抓，約 5 秒
  'verify-like-daily-db',   // 12-22 點讚一天一次（supabase/074）
];

// 要跑比較久的檢查（毫秒）：{ 檢查名: 上限 }；GitHub 機器比本機慢一倍以上
const SLOW = { 'verify-vs-ai': 360000 /* 01-01 多一場 4 對 4，GitHub 上約 200 秒 */, 'verify-touch-hold': 360000, 'verify-lobby-press': 540000 /* 碰五百多顆鍵 */, 'verify-lobby-news': 420000, 'verify-one-rally': 480000, 'verify-guest-teach-block': 540000, 'verify-guest-teach-spike': 540000, 'verify-guest-teach': 540000 /* 沒有顯示卡時真的打五、六球（12-27 助跑扣球多兩球） */, 'verify-guest-again': 300000, 'verify-guest-phone': 360000 /* 換頁沒回應會重試 */ };
const summary = process.env.GITHUB_STEP_SUMMARY, rows = [];
// 12-17 晚 卡住修正（總機：verify-fp-clip 讓整輪跑到快 9 分鐘沒跑完、看不出卡在哪）：
//   以前用 spawnSync＋timeout：時間到只殺檢查本身，它開的無畫面 Chrome 還握著輸出管線 → spawnSync 一直等，整輪卡到 GitHub 15 分鐘砍掉。
//   現在：每個檢查自己一個行程群組，超時整組砍（連 Chrome）、標失敗並寫出名字；檢查結束後也清掉它留下的 Chrome；
//   每分鐘印一行「還在跑哪個」；整輪超過 TOTAL_MS 剩下的標「沒跑」（checks.yml「跑檢查」那步的 timeout-minutes 要比這個大）。
//   12-26 以前只在換下一支時才看整輪時間，快到 16 分鐘才開始的那支還能再跑 4～6 分鐘，會被 GitHub 先砍掉、看不到名字 → 每支的上限不超過整輪剩下的時間。
const TOTAL_MS = +process.env.CI_TOTAL_MS || 16 * 60000, dur = (ms) => (ms % 60000 ? (ms / 1000) + ' 秒' : (ms / 60000) + ' 分鐘');
// 本機除錯用：CI_ONLY=verify-a,verify-b 只跑這幾個；CI_LIMIT_MS 改預設上限；CI_TOTAL_MS 改整輪上限
// 12-23 GitHub 分幾台同時跑：CI_SHARD=1/6 只跑第 1 份（幾份合起來剛好是整張清單，不寫＝全部）。
//   照每支大概花幾秒（COST，GitHub 上的秒數，12-23 照 cac8ff4 那輪實測；沒寫的當 COST_DEF 秒）由久到短，一支一支放進目前最少的那台 → 久的不會擠在同一台。
//   12-30 重估（一台跑到 960 秒被砍，別台才 540）：用最近 13 輪每台的總秒數和最慢五支算出來的。12-31 再估一次（verify-ground-cut 以前沒寫，被當成 2 秒，其實 83～138）。27-01-02 第三次估（最近 14 輪）：全部加起來已經約 5400 秒，7 台平均就要 770 秒、第 7 台連著 950 秒，fe4327b22 被砍 → 改 8 台，每台約 675 秒。以後任何一台超過 800 秒會跳黃色提醒，用 交接/工具/重分線上檢查 再算一次
//   秒數不用很準，只影響平不平均、不影響有沒有跑；要更新就看每台「最慢的五支」那則標示（GitHub 不登入也看得到）
const SHARD = (process.env.CI_SHARD || '1/1').split('/').map(Number);
if (!(SHARD.length === 2 && SHARD.every(Number.isInteger) && SHARD[0] >= 1 && SHARD[0] <= SHARD[1])) throw new Error('CI_SHARD 格式不對：' + process.env.CI_SHARD);
const COST = {
  'verify-guest-teach': 304 /* 221～474 秒：要打到五課都教完，看球運 */, 'verify-lobby-press': 255, 'verify-vs-ai': 186, 'verify-one-rally': 166, 'verify-ground-cut': 154 /* 83～178 秒 */,
  'verify-entry-fail-page': 151, 'verify-room-host-drop': 148, 'verify-dist-play': 148, 'verify-guest-trial': 141, 'verify-tap-multi': 141, 'verify-lobby-devices': 137, 'verify-phone-feel': 134,
  'verify-cup-flex-ui': 132, 'verify-lobby-4v4': 121, 'verify-loading-gl': 114, 'verify-guest-phone': 94, 'verify-cup-cut-page': 93, 'verify-touch-hold': 92, 'verify-fp-clip-2': 91,
  'verify-classroom-3d-3': 91, 'verify-first-ask': 91, 'verify-guest-teach-block': 86, 'verify-guest-teach-spike': 82, 'verify-fp-clip-1': 80, 'verify-classroom-3d-2': 75, 'verify-fp-clip-3': 75,
  'verify-ai-dive-miss': 71, 'verify-classroom-3d-1': 66, 'verify-move-poses': 66, 'verify-room-pick': 63, 'verify-net-gate': 57, 'verify-replay-pad': 53, 'verify-ai-four-short': 88,
  'verify-enter-gym': 50, 'verify-casual': 49, 'verify-guest-abuse': 48, 'verify-guest-net': 47, 'verify-issues-ui': 41, 'verify-lobby-news': 37, 'verify-ai-three-reports': 37, 'verify-ui-sound': 33,
  'verify-room-rejoin': 32, 'verify-title-music': 31, 'verify-guest-again': 30, 'verify-ai-human-mates': 30, 'verify-lobby-open-page': 29, 'verify-ai-odd': 28, 'verify-ai-stuck': 50, 'verify-ai-walk': 27, 'verify-lobby-top': 28,
  'verify-ai-six-zones': 25, 'verify-ai-touch-together': 24, 'verify-court-wall': 22, 'verify-ai-quick': 22, 'verify-ring-gaps': 20, 'verify-ai-serve-hand-net': 20, 'verify-guest-wait': 19,
  'verify-set-owner': 15, 'verify-tap-quick': 14, 'verify-daily-panel': 14, 'verify-ball-smooth': 14, 'verify-swap-side': 12, 'verify-ai-serve-net': 11, 'verify-controls-ui': 9, 'verify-ai-mind': 8,
  'verify-six-ring': 8, 'verify-ai-quick-set': 7, 'verify-issues-api': 6, 'verify-ai-attack-routing': 6, 'verify-entry-not-ours': 5, 'verify-third-over': 5, 'verify-issues-db': 5,
  'verify-sim-touch': 5, 'verify-self-rally': 5, 'verify-run-help': 5 }, COST_DEF = 3;
function shards(n) {
  const cost = (x) => COST[x] || COST_DEF, box = Array.from({ length: n }, () => ({ sec: 0, set: new Set() }));
  for (const x of [...LIST].sort((a, b) => cost(b) - cost(a) || LIST.indexOf(a) - LIST.indexOf(b))) { const b = box.reduce((m, q) => (q.sec < m.sec ? q : m)); b.set.add(x); b.sec += cost(x); }
  if (new Set(LIST).size !== LIST.length || box.reduce((s, b) => s + b.set.size, 0) !== LIST.length) throw new Error('清單有重複，或分台少了檢查');
  return box.map((b) => LIST.filter((x) => b.set.has(x)));   // 每台裡面照清單的順序跑
}
const RUN = process.env.CI_ONLY ? process.env.CI_ONLY.split(',').map((x) => x.trim()) : shards(SHARD[1])[SHARD[0] - 1], DEF_MS = +process.env.CI_LIMIT_MS || 240000;
function killTree(p) {
  try { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); else process.kill(-p.pid, 'SIGKILL'); } catch (_) { /* 已經結束了 */ }
}
function runOne(f, name, limit) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [f], { cwd: root, detached: process.platform !== 'win32', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', timedOut = false, done = false; const t = Date.now();
    const add = (d) => { out = (out + d).slice(-200000); };
    p.stdout.on('data', add); p.stderr.on('data', add);
    const beat = setInterval(() => console.log(`  …還在跑 ${name}（${((Date.now() - t) / 1000).toFixed(0)} 秒，上限 ${limit / 1000} 秒）`), 60000);
    const timer = setTimeout(() => { timedOut = true; killTree(p); setTimeout(() => finish(null), 3000); }, limit);
    // 用 exit 不用 close：Chrome 之類的孫行程握著管線時 close 不會來
    const finish = (code) => { if (done) return; done = true; clearInterval(beat); clearTimeout(timer); if (process.platform !== 'win32') killTree(p); resolve({ code, timedOut, out, sec: (Date.now() - t) / 1000 }); };
    p.on('exit', (code) => setTimeout(() => finish(code), 200));
    p.on('error', (e) => { add(String(e)); finish(-1); });
  });
}
let bad = 0; const t0 = Date.now();
(async () => {
if (process.env.CI_LIST) { console.log(RUN.join('\n')); return; }   // 只列出這一份有哪些，不跑
for (const name of RUN) {
  if (Date.now() - t0 > TOTAL_MS) { bad++; rows.push([name, '沒跑（整輪超時）', 0]); console.log(`::error title=${name}::整輪超過 ${dur(TOTAL_MS)}，這個沒跑`); continue; }
  const f = ['.cjs', '.mjs'].map((e) => path.join(root, 'tests', name + e)).find(fs.existsSync);
  if (!f) { bad++; console.log(`FAIL  ${name}：檔案不見了`); rows.push([name, '檔案不見了', 0]); continue; }
  const left = Math.max(1000, Math.ceil((TOTAL_MS - (Date.now() - t0)) / 1000) * 1000), own = SLOW[name] || DEF_MS, limit = Math.min(own, left), late = left < own ? `（整輪 ${dur(TOTAL_MS)}到了，這支只分到這麼久）` : '', r = await runOne(f, name, limit), sec = r.sec, ok = !r.timedOut && r.code === 0 && !/\[比賽\] 小錯略過/.test(r.out);   // 12-26 伺服器裁判略過的小錯（server/match/host.mjs softFail）也算沒過，不能被保護蓋掉
  rows.push([name, ok ? '通過' : r.timedOut ? `超過 ${dur(limit)}沒跑完${late}` : '失敗', sec]);
  if (ok) { console.log(`PASS  ${name} (${sec.toFixed(1)}s)`); for (const l of r.out.split('\n').filter((x) => x.startsWith('NOTE ')).slice(0, 2)) console.log(`::notice title=${name}::${l.slice(5, 400).trim()}`); continue; }
  bad++;
  const out = r.out.split('\n').filter((l) => l.trim() && !/^\s+at /.test(l));
  console.log(`::group::FAIL  ${name} (${sec.toFixed(1)}s)`); console.log(out.slice(-25).join('\n')); console.log('::endgroup::');
  // 錯誤標示多帶幾行（Node 的「哪一句判斷」在錯誤第二行以後；GitHub 不登入只看得到這個標示）
  const ei = Math.max(0, out.findIndex((l) => /FAIL|Error|錯誤/.test(l)));
  let eTxt = out.slice(ei, ei + 20).map((l) => l.trim()).filter(Boolean).join('\n').slice(0, 1800) || out.at(-1) || '';
  if (r.timedOut) eTxt = `超過 ${dur(limit)}沒跑完${late}，已整組砍掉（連它開的瀏覽器）。最後輸出：\n` + out.slice(-6).join('\n').slice(0, 700);
  console.log(`::error title=${name}::${eTxt.replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A')}`);
}
const total = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`\n${RUN.length} 個檢查：${RUN.length - bad} 通過、${bad} 失敗，共 ${total} 秒`);
if (summary && total > 800) console.log(`::warning title=這台快超時::跑了 ${total} 秒（上限 ${TOTAL_MS / 1000}），秒數表 COST 要重估`);
if (summary) console.log(`::notice title=這台 ${total} 秒、${RUN.length} 支，最慢的五支::${[...rows].sort((x, y) => y[2] - x[2]).slice(0, 5).map((r) => `${r[0]} ${r[2].toFixed(0)} 秒`).join('、')}`);   // 不登入也查得到，用來調 COST
if (summary) {
  const fails = rows.filter((r) => r[1] !== '通過');
  fs.appendFileSync(summary, `## ${bad ? '有 ' + bad + ' 個檢查失敗' : '全部通過'}（${RUN.length} 個，${total} 秒）\n\n` +
    (fails.length ? '| 檢查 | 結果 |\n|---|---|\n' + fails.map((r) => `| ${r[0]} | ${r[1]} |`).join('\n') + '\n\n' : '') +
    '<details><summary>每個檢查花的時間</summary>\n\n| 檢查 | 結果 | 秒 |\n|---|---|---|\n' + rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2].toFixed(1)} |`).join('\n') + '\n\n</details>\n');
}
process.exit(bad ? 1 : 0);
})();
