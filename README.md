# 校園集章系統（LINE LIFF 版，掃 QR 才能蓋章）

Netlify 靜態網頁 + Netlify Functions + Netlify Database（Postgres），可以在 LINE 裡用 LIFF 打開。

## 兩種模式（由 Netlify 環境變數決定，不用改程式）

| | 測試模式 | LINE 模式 |
|---|---|---|
| 啟用條件 | 沒設 `LIFF_ID` / `LINE_CHANNEL_ID` | 兩個都有設 |
| 使用者是誰 | 瀏覽器產生的 UUID | LINE 帳號（伺服器向 LINE 驗證 ID token） |
| 怎麼掃 | 手機相機掃 QR | 在集章卡上點格子，LINE 直接開相機 |
| QR 網址 | `https://網站/?spot=..&t=..` | `https://liff.line.me/LIFF_ID?spot=..&t=..` |

## 環境變數（Netlify → Project configuration → Environment variables）

| Key | 必填 | 說明 |
|---|---|---|
| `STAMP_SECRET` | ✅ | 簽 QR 用的金鑰，不能外流 |
| `LIFF_ID` | LINE 模式 | LINE Developers → LINE Login channel → LIFF 分頁 |
| `LINE_CHANNEL_ID` | LINE 模式 | 同一個 channel 的 Basic settings → Channel ID |
| `COMPLETE_MESSAGE` | 選填 | 集滿後「傳訊息領獎」送出的文字，預設「我集滿校園十二景了！」，可在第三方後台設成關鍵字 |

改完環境變數要重新部署一次（Deploys → Trigger deploy）才會生效。

## LINE 設定

1. LINE Developers Console → 官方帳號所屬的 Provider → Create a new channel → **LINE Login**（App types 勾 Web app）
2. 該 channel 的 **LIFF** 分頁 → Add：
   - Size：Full
   - Endpoint URL：`https://你的網站.netlify.app`
   - Scopes：`openid`、`profile`、`chat_message.write`
   - Scan QR：**On**
3. 把 LIFF ID 和 Channel ID 填進 Netlify 環境變數，重新部署
4. 產生 QR：`LIFF_ID=你的LIFF ID STAMP_SECRET=你的金鑰 npm run qr`
5. 在官方帳號（或第三方後台）的圖文選單加按鈕，動作「開啟網址」，填 `https://liff.line.me/你的LIFF ID`
6. 測試完成、要給大家用時，把 LINE Login channel 從 Developing 改成 **Published**

⚠ 不要動官方帳號 Messaging API 的 Webhook，那是第三方後台在用的。

## 檔案

| 路徑 | 用途 |
|---|---|
| `public/index.html` | 集章卡頁面（點格子掃描、蓋章動畫、彩帶、領獎按鈕） |
| `netlify/functions/stamp.mjs` | `POST /api/stamp` 驗證身分與 QR 後蓋章 |
| `netlify/functions/progress.mjs` | `GET /api/progress` 讀進度 |
| `netlify/functions/config.mjs` | `GET /api/config` 給前端 LIFF ID 等公開設定 |
| `lib/core.mjs` | QR token 驗證、蓋章、進度 |
| `lib/auth.mjs` | 使用者身分（LINE ID token 驗證 / 裝置 UUID） |
| `netlify/database/migrations/0001_init.sql` | 資料表＋十二景範例資料，部署時自動套用 |
| `scripts/make-qr.mjs` | 產生可列印的 QR Code 頁面 |
| `test/core.test.mjs` | 用本機 Postgres 測核心邏輯 |

## 本機開發

需要 Node 20.12.2 以上、Netlify CLI 26 以上。

```bash
npm install
echo "STAMP_SECRET=dev-secret" > .env
netlify dev
netlify database migrations apply    # 另開終端機
```

## 正式上線前建議

- **防止拍照分享 QR**：token 是固定的，可改成現場平板顯示的動態 QR，或加 GPS 檢查
- **頻率限制**：在 `/api/stamp` 加上同一使用者每分鐘的次數上限
- **換到正式官方帳號**：若在不同 Provider 底下，要另建 LINE Login channel / LIFF，改環境變數並重新產生 QR
