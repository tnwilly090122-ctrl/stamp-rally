// 用本機 PostgreSQL 測核心邏輯：DATABASE_URL=postgres://... npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { stamp, getProgress, tokenFor } from "../lib/core.mjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// 模擬 Netlify Database 的 db.sql`...`
const db = {
  sql: (strings, ...vals) => {
    const text = strings.reduce((a, s, i) => a + s + (i < vals.length ? `$${i + 1}` : ""), "");
    return pool.query(text, vals).then(r => r.rows);
  },
};

await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await pool.query(readFileSync(new URL("../netlify/database/migrations/0001_init.sql", import.meta.url), "utf8"));

const SLUG = "campus-12-spots", SECRET = "test-secret";
const me = crypto.randomUUID(), other = crypto.randomUUID();
const go = (spot, t, deviceId = me) => stamp(db, { campaignSlug: SLUG, deviceId, spotCode: spot, token: t, secret: SECRET });
const rejects = (p, status) => assert.rejects(p, e => e.status === status);

// 1. 沒掃 QR（亂填 token）不能蓋章
await rejects(go("library", "wrong-token"), 403);
await rejects(go("library", tokenFor(SLUG, "pool", SECRET)), 403);     // 拿別的地點的 token
await rejects(go("library", tokenFor(SLUG, "library", "other")), 403); // 金鑰不對
await rejects(go("library", tokenFor(SLUG, "library", SECRET), "not-a-uuid"), 400);

// 2. 正確 token 可以蓋章，重複掃不會重複算
let r = await go("library", tokenFor(SLUG, "library", SECRET));
assert.equal(r.isNew, true); assert.equal(r.collected, 1); assert.equal(r.spotName, "圖書館");
r = await go("library", tokenFor(SLUG, "library", SECRET));
assert.equal(r.isNew, false); assert.equal(r.collected, 1);

// 3. 不同裝置的進度互不影響
assert.equal((await getProgress(db, SLUG, other)).collected, 0);
assert.equal((await getProgress(db, SLUG, null)).collected, 0);

// 4. 集滿 12 個
const codes = (await getProgress(db, SLUG, me)).spots.map(s => s.code);
for (const c of codes) r = await go(c, tokenFor(SLUG, c, SECRET));
assert.equal(r.collected, 12); assert.equal(r.complete, true);

// 5. 活動結束後不能蓋章
await pool.query("UPDATE campaigns SET status = 'ended'");
await rejects(go("library", tokenFor(SLUG, "library", SECRET), other), 409);

console.log("全部測試通過 ✔");
await pool.end();
