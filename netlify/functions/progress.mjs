// GET /api/progress?deviceId=...  → 讀取目前使用者的集章進度
// LINE 模式時改用 Authorization: Bearer <LIFF ID token>
import { getDatabase } from "@netlify/database";
import { getProgress, StampError } from "../../lib/core.mjs";
import { resolveUser } from "../../lib/auth.mjs";
import { CAMPAIGN_SLUG } from "../../lib/spots.mjs";

export default async (req) => {
  try {
    const deviceId = new URL(req.url).searchParams.get("deviceId");
    const user = await resolveUser(req, { deviceId });
    return Response.json(await getProgress(getDatabase(), CAMPAIGN_SLUG, user.externalId));
  } catch (e) {
    if (e instanceof StampError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
};

export const config = { path: "/api/progress" };
