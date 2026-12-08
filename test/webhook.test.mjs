// 測 LINE Webhook：DATABASE_URL=postgres://... node test/webhook.test.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { stamp, tokenFor } from "../lib/core.mjs";
import { handleWebhook } from "../lib/webhook.mjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = { sql: (s, ...v) => pool.query(s.reduce((a, x, i) => a + x + (i < v.length ? `$${i + 1}` : ""), ""), v).then(r => r.rows) };
await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await pool.query(readFileSync(new URL("../netlify/database/migrations/0001_init.sql", import.meta.url), "utf8"));

const SLUG = "campus-12-spots", SECRET = "s";
const env = { LINE_CHANNEL_SECRET: "chan-secret", LINE_MESSAGING_TOKEN: "tok", COMPLETE_MESSAGE: "我集滿校園十二景了！" };
const sign = body => crypto.createHmac("sha256", env.LINE_CHANNEL_SECRET).update(body).digest("base64");
const msg = (userId, text) => JSON.stringify({ events: [{ type: "message", replyToken: "rt-" + userId,
  source: { type: "user", userId }, message: { type: "text", text } }] });

let sent = [];
const fakeFetch = async (url, opts) => {
  assert.equal(url, "https://api.line.me/v2/bot/message/reply");
  assert.equal(opts.headers.Authorization, "Bearer tok");
  sent.push(JSON.parse(opts.body));
  return new Response("{}", { status: 200 });
};
const run = (body, sig = sign(body)) => handleWebhook(body, sig, { db, env, campaignSlug: SLUG, fetchImpl: fakeFetch });

// 1. 簽章不對 → 拒絕，不回覆
await assert.rejects(run(msg("Ufake", "我集滿校園十二景了！"), "bad-signature"), e => e.status === 401);
await assert.rejects(run(msg("Ufake", "我集滿校園十二景了！"), null), e => e.status === 401);
assert.equal(sent.length, 0);

// 2. LINE 後台按「Verify」時送的空事件 → 正常回 0
assert.equal(await run(JSON.stringify({ events: [] })), 0);

// 3. 沒集滿的人自己打關鍵字 → 回覆真實進度，不給證書
await stamp(db, { campaignSlug: SLUG, externalId: "line:Uhalf", displayName: "半途", spotCode: "library",
  token: tokenFor(SLUG, "library", SECRET), secret: SECRET });
sent = [];
assert.equal(await run(msg("Uhalf", "我集滿校園十二景了！")), 1);
assert.equal(sent[0].replyToken, "rt-Uhalf");
assert.equal(sent[0].messages[0].type, "text");
assert.match(sent[0].messages[0].text, /還沒集滿喔！目前集了 1／12/);

// 4. 從沒玩過的人打關鍵字
sent = [];
await run(msg("Unever", "我集滿校園十二景了"));       // 少了驚嘆號也認得
assert.match(sent[0].messages[0].text, /還沒有蓋任何章/);

// 5. 真的集滿 → 收到完成證書（Flex），上面有名字
const codes = (await db.sql`SELECT code FROM spots ORDER BY sort_order`).map(r => r.code);
for (const c of codes) await stamp(db, { campaignSlug: SLUG, externalId: "line:Udone", displayName: "小明",
  spotCode: c, token: tokenFor(SLUG, c, SECRET), secret: SECRET });
sent = [];
await run(msg("Udone", "我集滿校園十二景了！"));
const flex = sent[0].messages[0];
assert.equal(flex.type, "flex");
assert.match(JSON.stringify(flex), /小明，恭喜集滿/);
assert.match(JSON.stringify(flex), /12／12/);

// 6. 查詢進度
sent = [];
await run(msg("Uhalf", "查詢進度"));
assert.match(sent[0].messages[0].text, /^目前集了 1／12，還差 11 個/);

// 7. 其他訊息不理會（交給官方帳號原本的設定）
sent = [];
assert.equal(await run(msg("Uhalf", "你好")), 0);
assert.equal(sent.length, 0);

console.log("Webhook 測試全部通過 ✔");
await pool.end();
