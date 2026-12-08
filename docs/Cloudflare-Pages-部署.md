# Cloudflare Pages 靜態網站部署

目標：讓 Cloudflare Pages 傳送 HTML、JavaScript、CSS、模型、圖片、音效和影片；Vercel 暫時只執行現有的 `/api/*`，由 Pages Function 代理。Supabase 和台北即時球局伺服器維持原設定。

## 本機準備

在 `volleycourt/` 根目錄執行：

```powershell
node tools/build-cloudflare-pages.cjs
```

輸出到 `dist-cloudflare/`。建置只複製公開網站檔案，不會把原始美術、伺服器程式、SQL、測試或文件部署出去。

## 建立預覽站

先建立 Cloudflare Pages 專案，之後把分支部署成預覽版：

```powershell
npx wrangler pages project create volleycourt-static --production-branch main
npx wrangler pages deploy dist-cloudflare --project-name volleycourt-static --branch cf-preview
```

預覽網址會是 `https://cf-preview.volleycourt-static.pages.dev`。靜態頁面與素材由 Pages 傳送；`functions/api/[[path]].js` 會把 `/api/*` 代理到 `https://volleycourts.vercel.app`，讓目前的 Vercel API、環境變數與回饋信排程先繼續運作。

Pages 靜態資產不占 Workers 每日函式請求額度；目前只有 `/api/*` 會呼叫 Pages Function。若要完全停用 Vercel，之後再逐支把 API 搬到 Workers。

## 正式網域狀態

正式網域為 `https://playone.fyi`，Cloudflare DNS 的根網域與 `www` 都以代理 CNAME 指向 `volleycourt-static.pages.dev`。根網域已在 Pages 驗證並能回傳遊戲首頁；`www` 的 Pages 驗證仍在處理中，目前請玩家使用根網域。

Cloudflare Pages 傳送 HTML、JavaScript、CSS、模型、圖片、音效和影片；`functions/api/[[path]].js` 仍將 `/api/*` 代理到 `https://volleycourts.vercel.app`。所以靜態素材流量已走 Cloudflare，API 仍會用到 Vercel。

## 尚待同步的設定

Google 登入與即時對戰要在兩個平台允許新來源：

1. Supabase Auth：把 Site URL 設成 `https://playone.fyi`，Redirect URLs 加入 `https://playone.fyi/**` 與 `https://www.playone.fyi/**`；保留 Vercel 與 localhost 項目。
2. LightNode 即時伺服器：`server/rt/server.mjs` 的預設允許來源已保留 Vercel 並加入兩個新網址。正式伺服器還需部署這項變更；目前有房間使用中，部署腳本會等房間數歸零才重啟服務。
3. `server/cloudflare-legacy/wrangler.toml` 的舊 Worker 允許來源也已補上兩個新網址；只有切換到該 Worker 時才需要部署它。

原本的 `volleycourts.vercel.app` 仍可用，也繼續保留在允許清單。新網域的靜態素材走 Cloudflare Pages，API 先留在 Vercel。
