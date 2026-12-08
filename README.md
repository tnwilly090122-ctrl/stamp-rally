# 校園集章系統（掃 QR 才能蓋章）

Netlify 靜態網頁 + Netlify Functions + Netlify Database（Postgres）。

## 原理

```
現場 QR Code  →  https://你的網站/?spot=library&t=MYzc9QMPQl3ZI721
                                   │           └ token = HMAC(STAMP_SECRET, 活動:地點)
                                   ▼
手機瀏覽器開啟 index.html → POST /api/stamp { deviceId, spot, t }
                                   ▼
Function 用 STAMP_SECRET 重算 token，對得上才寫入 stamps 資料表
```

- STAMP_SECRET 只存在 Netlify 環境變數，使用者看不到，所以沒辦法自己偽造某個地點的 token。
- 直接點畫面上的地點不會蓋章，只會提示「請到現場掃描」。
- 同一地點重複掃不會重複計算（資料庫有 `UNIQUE(user_id, spot_id)`）。
- 測試階段用瀏覽器產生的 UUID 當作使用者；正式版可換成學號 / LINE / Google 登入。

## 檔案

| 路徑 | 用途 |
|---|---|
| `public/index.html` | 集章卡頁面（沿用原型的蓋章動畫、彩帶） |
| `netlify/functions/stamp.mjs` | `POST /api/stamp` 驗證並蓋章 |
| `netlify/functions/progress.mjs` | `GET /api/progress` 讀進度 |
| `lib/core.mjs` | 核心邏輯（token 驗證、蓋章、進度） |
| `netlify/database/migrations/0001_init.sql` | 資料表＋十二景範例資料，部署時自動套用 |
| `scripts/make-qr.mjs` | 產生可列印的 QR Code 頁面 |
| `test/core.test.mjs` | 用本機 Postgres 測核心邏輯 |

## 部署到 Netlify

> Netlify Database 會消耗 credits，需要 credit-based 方案；拖曳上傳（Netlify Drop）跑不了 Functions，請用 Git 或 CLI。

1. 把這個資料夾推到 GitHub，在 Netlify 選 **Add new project → Import an existing project**。
   不用設 build command，`netlify.toml` 已經寫好。
2. 產生一組金鑰：
   ```bash
   node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
   ```
   到 **Project configuration → Environment variables** 新增 `STAMP_SECRET` = 那串字。
3. 重新部署一次（Deploys → Trigger deploy）。因為 package.json 有 `@netlify/database`，
   Netlify 會自動建立資料庫並在發佈前套用 migration。
4. 在自己電腦產生 QR Code：
   ```bash
   npm install
   SITE_URL=https://你的網站.netlify.app STAMP_SECRET=第2步那串 npm run qr
   ```
   打開 `qr-sheet.html` 列印，或直接用手機掃螢幕上的 QR 測試。

## 本機開發

需要 Node 20.12.2 以上、Netlify CLI 26 以上（`npm i -g netlify-cli`）。

```bash
npm install
echo "STAMP_SECRET=dev-secret" > .env
netlify dev                          # 會啟動本機資料庫
netlify database migrations apply    # 另開一個終端機執行
SITE_URL=http://localhost:8888 STAMP_SECRET=dev-secret npm run qr
```

## 正式上線前建議

- **防止拍照分享 QR**：目前 token 是固定的，有人把 QR 拍下來傳到群組，別人在家也能掃。
  可以改成「每 30 秒換一次的動態 QR」（現場放平板顯示），或加上 GPS 距離檢查。
- **使用者登入**：換手機或清掉瀏覽器資料，UUID 就沒了。可以接 LINE Login / Google 登入。
- **頻率限制**：在 `/api/stamp` 加上同一裝置每分鐘的次數上限。
- **LINE 內建瀏覽器**：用 LINE 掃 QR 會開在 LINE 裡，跟 Safari / Chrome 的進度是分開的，要提醒參加者固定用同一個瀏覽器。
