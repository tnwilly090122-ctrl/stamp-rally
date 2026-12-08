// 產生可列印的 QR Code 頁面：qr-sheet.html
// 用法：SITE_URL=https://你的網站.netlify.app STAMP_SECRET=跟Netlify上一樣的值 npm run qr
import { writeFileSync } from "node:fs";
import QRCode from "qrcode";
import { tokenFor } from "../lib/core.mjs";
import { CAMPAIGN_SLUG, SPOTS } from "../lib/spots.mjs";

const site = (process.env.SITE_URL || "").replace(/\/$/, "");
const secret = process.env.STAMP_SECRET;
if (!site || !secret) {
  console.error("請設定 SITE_URL 和 STAMP_SECRET，例如：\n  SITE_URL=https://xxx.netlify.app STAMP_SECRET=abc npm run qr");
  process.exit(1);
}

const cards = [];
for (const [code, name] of SPOTS) {
  const url = `${site}/?spot=${encodeURIComponent(code)}&t=${tokenFor(CAMPAIGN_SLUG, code, secret)}`;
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
