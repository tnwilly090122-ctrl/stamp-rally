// 用本機 PostgreSQL 測核心邏輯：DATABASE_URL=postgres://... npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { stamp, getProgress, tokenFor } from "../lib/core.mjs";
import { resolveUser } from "../lib/auth.mjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// 模擬 Netlify Database 的 db.sql`...`
const db = {
  sql: (strings, ...vals) => {
    const text = strings.reduce((a, s, i) => a + s + (i < vals.length ? `$${i + 1}` : ""), "");
    return pool.query(text, vals).then(r => r.rows);
  },
};
const rejects = (p, status) => assert.rejects(p, e => e.status === status);

await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await pool.query(readFileSync(new URL("../netlify/database/migrations/0001_init.sql", import.meta.url), "utf8"));

const SLUG = "campus-12-spots", SECRET = "test-secret";
const me = crypto.randomUUID(), other = crypto.randomUUID();
const go = (spot, t, externalId = me) => stamp(db, { campaignSlug: SLUG, externalId, spotCode: spot, token: t, secret: SECRET });

// ---------- 蓋章規則 ----------
// 1. 沒掃 QR（亂填 token）不能蓋章
await rejects(go("library", "wrong-token"), 403);
await rejects(go("library", tokenFor(SLUG, "pool", SECRET)), 403);     // 拿別的地點的 token
await rejects(go("library", tokenFor(SLUG, "library", "other")), 403); // 金鑰不對

// 2. 正確 token 可以蓋章，重複掃不會重複算
let r = await go("library", tokenFor(SLUG, "library", SECRET));
assert.equal(r.isNew, true); assert.equal(r.collected, 1); assert.equal(r.spotName, "圖書館");
r = await go("library", tokenFor(SLUG, "library", SECRET));
assert.equal(r.isNew, false); assert.equal(r.collected, 1);

// 3. 不同使用者的進度互不影響
assert.equal((await getProgress(db, SLUG, other)).collected, 0);
assert.equal((await getProgress(db, SLUG, null)).collected, 0);

// 4. 集滿 12 個
const codes = (await getProgress(db, SLUG, me)).spots.map(s => s.code);
for (const c of codes) r = await go(c, tokenFor(SLUG, c, SECRET));
assert.equal(r.collected, 12); assert.equal(r.complete, true);

// 5. 活動結束後不能蓋章
await pool.query("UPDATE campaigns SET status = 'ended'");
await rejects(go("library", tokenFor(SLUG, "library", SECRET), other), 409);
await pool.query("UPDATE campaigns SET status = 'active'");

// ---------- 身分辨認 ----------
const req = (auth) => new Request("https://x/api", { headers: auth ? { authorization: auth } : {} });
const fakeLine = (ok, sub = "U1234", name = "小明") => async (url, opts) => {
  assert.equal(url, "https://api.line.me/oauth2/v2.1/verify");
  const body = new URLSearchParams(opts.body);
  assert.equal(body.get("client_id"), "2000000000");
  return new Response(JSON.stringify(ok ? { sub, name } : { error: "invalid_request" }), { status: ok ? 200 : 400 });
};

// 測試模式（沒設 LINE_CHANNEL_ID）：用裝置 UUID
let u = await resolveUser(req(), { deviceId: me }, {});
assert.equal(u.externalId, me);
await rejects(resolveUser(req(), { deviceId: "not-a-uuid" }, {}), 400);

// LINE 模式：一定要有通過 LINE 驗證的 ID token
const env = { LINE_CHANNEL_ID: "2000000000" };
u = await resolveUser(req("Bearer good"), {}, env, fakeLine(true));
assert.deepEqual(u, { externalId: "line:U1234", displayName: "小明" });
await rejects(resolveUser(req(), { deviceId: me }, env, fakeLine(true)), 401);          // 不能退回用裝置 UUID
await rejects(resolveUser(req("Bearer expired"), {}, env, fakeLine(false)), 401);       // LINE 驗證失敗

// LINE 使用者蓋章後，名字有存進資料庫
r = await stamp(db, { campaignSlug: SLUG, externalId: u.externalId, displayName: u.displayName,
  spotCode: "pool", token: tokenFor(SLUG, "pool", SECRET), secret: SECRET });
assert.equal(r.isNew, true); assert.equal(r.collected, 1);
const [row] = await db.sql`SELECT display_name FROM users WHERE external_id = ${"line:U1234"}`;
assert.equal(row.display_name, "小明");

console.log("全部測試通過 ✔");
await pool.end();
