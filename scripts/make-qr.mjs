// 產生可列印的 QR Code 頁面：qr-sheet.html
// 一般網址：SITE_URL=https://你的網站.netlify.app STAMP_SECRET=跟Netlify上一樣的值 npm run qr
// LINE 版：  LIFF_ID=你的LIFF ID STAMP_SECRET=... npm run qr   （QR 會是 https://liff.line.me/... 網址）
import { writeFileSync } from "node:fs";
import QRCode from "qrcode";
import { tokenFor } from "../lib/core.mjs";
import { CAMPAIGN_SLUG, SPOTS } from "../lib/spots.mjs";

const liffId = process.env.LIFF_ID;
const site = liffId ? `https://liff.line.me/${liffId}` : (process.env.SITE_URL || "").replace(/\/$/, "");
const secret = process.env.STAMP_SECRET;
if (!site || !secret) {
  console.error("請設定 STAMP_SECRET，以及 LIFF_ID 或 SITE_URL，例如：\n  LIFF_ID=2001234567-AbCdEfGh STAMP_SECRET=abc npm run qr");
  process.exit(1);
}

const cards = [];
for (const [code, name] of SPOTS) {
  const url = `${site}${liffId ? "" : "/"}?spot=${encodeURIComponent(code)}&t=${tokenFor(CAMPAIGN_SLUG, code, secret)}`;
  const img = await QRCode.toDataURL(url, { width: 360, margin: 1 });
  cards.push(`<div class="card"><img src="${img}" alt="${name} QR"><h2>${name}</h2>
  <a href="${url}">${url}</a></div>`);
}

writeFileSync("qr-sheet.html", `<!doctype html><meta charset="utf-8"><title>集章 QR Code</title>
<style>body{font-family:system-ui,"Microsoft JhengHei",sans-serif;margin:20px}
.wrap{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.card{border:1px solid #ccc;border-radius:8px;padding:12px;text-align:center;break-inside:avoid}
.card img{width:100%;max-width:240px}.card h2{margin:6px 0;font-size:20px}
.card a{font-size:10px;word-break:break-all;color:#777}</style>
<p>⚠ 這頁含有蓋章用的 token，不要公開分享。測試時可以直接點下面的連結模擬掃描。</p>
<div class="wrap">${cards.join("\n")}</div>`);
console.log("已產生 qr-sheet.html");
