# Play One 管理平台

只在自己電腦跑的管理工具。雙擊 `D:\開排球場\開管理平台.cmd` 就會打開（網址 http://127.0.0.1:5300/admin/），關掉黑色視窗＝平台停止。

## 分頁

| 分頁 | 做什麼 | 改到哪個檔 |
|---|---|---|
| 總覽 | 線上人數、網站版本、這台電腦的程式狀態、各系統進度（讀 Claude 的工作記錄）、平台改過什麼 | （只讀） |
| 發布 | 待推清單（每次存檔記下改之前／改之後）→「檢查」匯出 HEAD＋平台改的部分到暫存資料夾、組 gym.html、檢查語法、建網站、跟 playone.fyi 逐檔比對 →「上測試站」或「推上正式站＋GitHub」（暫時 index 提交、update-ref 防互蓋、wrangler 部署、push 分支＋main） | `modules/publish.mjs`；清單在 `volleygame管理平台待推清單.json`、`待推檔`；紀錄 `發布紀錄.jsonl` |
| 內容庫 | 髮型：用現有頭髮整頂／混搭新增、改名、停用（還沒提交的可刪）；炫技：改名字、圖示；七天任務：改每天任務、禮物（金幣／噴漆／排球可同時送）、截止日 → 產生 SQL 給你貼到 Supabase；噴漆、排球先只看 | `js/real-look.js` 的 REAL_HAIRS（只改動到的那一行）、`js/progress.js` 的 EMOTES、`supabase/0NN_week_plan.sql`（新檔）＋`js/ball-look.js` 的 WEEK_END |
| 介面調整 | 電腦版／手機版分開，比賽畫面、開始畫面、大廳（預覽自動跳過開始畫面和登入）的元件調大小、位置、透明度、刪除；在預覽裡直接拖曳移動、拉右下角縮放、Delete 刪除、方向鍵微調；可新增文字和圖片（圖片轉 webp 放 assets/img/ui-tune/） | `css/ui-tune.css`（設定＋CSS）、`js/ui-tune-items.js`（新增物件，index.html 和 src/gym/shell.html 都有載入） |
| 手機按鍵 | 拖好按鍵存成所有玩家的預設（玩家自己調過的不受影響） | `src/gym/game/17-touch.js` 的 `TOUCH_DEF` → 自動重組 gym.html |
| 音樂 | 試聽、換歌（自動壓成 128kbps、音量對齊、舊的備份可換回）、宣傳片音樂對位工具 | `assets/bgm/*.mp3`（大廳主題曲會自動把 ?v= 加 1） |
| 模式開關 | 七天任務、娛樂模式、耳機 DJ 版：全部開放／只開測試站／關閉 | `js/ball-look.js`、`js/room-settings.js`、`src/gym/game/11-z-ambience.js` |
| AI 戰績 | 背景比賽（台北伺服器記錄）、AI 天梯、真人積分、每天場數、AI 等級數值 | （只讀） |
| 流量監控 | 台北伺服器（vnstat 每天流量）、LightNode 餘額估算（按流量計費：用前後兩次填的餘額差算每天實際花費）、Cloudflare、Supabase、Ably 的用量與提醒 | 餘額存 `volleygame\管理平台\LightNode餘額.json` |
| 金鑰設定 | 貼各服務的金鑰、用量上限 | `volleygame\管理平台\secrets.json`（不在 repo） |

**改的都是這台電腦的檔案，要提交＋發布到正式站，玩家才會看到。**

## 資料放哪

- 金鑰、備份、歷史紀錄：`D:\開排球場\volleygame\管理平台\`（不會被推上 GitHub）
- 每次改檔前都會備份到 `備份\<時間>\<原路徑>`
- 平台本身不會被部署（`tools/build-cloudflare-pages.cjs` 只複製 assets、css、engine、js 和幾個 html）

## 給 Claude

- 伺服器 `admin/server.mjs`，功能在 `admin/modules/*.mjs`，畫面在 `admin/ui/`。
- 改遊戲檔一律用 `lib.mjs` 的 `patchFile`（只准對到剛好一行，不然拒絕）＋`backup`。
- `admin/ui/ui-tune-gen.js` 是介面調整「設定 → CSS」的產生器，平台畫面預覽和伺服器存檔共用。手機／電腦用 `html.m-touch`（js/mobile-gate.js）區分。
- 第二期進行中：髮型、炫技名字／圖示已完成（不搬檔，直接改原本清單裡那一行，git 差異最小）。還沒做：新頭髮模型上傳（要經 tools/model-opt 壓縮）、新增炫技（動作影格＋039 set_wheel SQL）、噴漆圖片上傳、排球貼圖上傳。七天任務已完成：存檔時先用測試資料庫（PGlite，admin/week-check.cjs）把全部 SQL 跑一次、確認玩家看到的跟填的一樣才寫檔；還沒在線上執行前再存會改同一個檔；用網頁公開金鑰讀線上 week_plan()／week_end() 判斷執行了沒。第三期：AI 數值調整、一鍵部署、給 Claude 的單子、系統郵件編輯。
