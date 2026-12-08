// GET /api/progress?deviceId=...  → 讀取這個裝置的集章進度
import { getDatabase } from "@netlify/database";
import { getProgress, StampError } from "../../lib/core.mjs";
import { CAMPAIGN_SLUG } from "../../lib/spots.mjs";

export default async (req) => {
  try {
    const deviceId = new URL(req.url).searchParams.get("deviceId");
    return Response.json(await getProgress(getDatabase(), CAMPAIGN_SLUG, deviceId));
  } catch (e) {
    if (e instanceof StampError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
};

export const config = { path: "/api/progress" };
