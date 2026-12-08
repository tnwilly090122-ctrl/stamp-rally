// POST /api/stamp  { spot, t, deviceId? }  → 驗證使用者與 QR token 後蓋章
import { getDatabase } from "@netlify/database";
import { stamp, StampError } from "../../lib/core.mjs";
import { resolveUser } from "../../lib/auth.mjs";
import { CAMPAIGN_SLUG } from "../../lib/spots.mjs";

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "只接受 POST" }, { status: 405 });
  try {
    const body = await req.json();
    const user = await resolveUser(req, body);
    const result = await stamp(getDatabase(), {
      campaignSlug: CAMPAIGN_SLUG,
      externalId: user.externalId,
      displayName: user.displayName,
      spotCode: body.spot,
      token: body.t,
      secret: process.env.STAMP_SECRET,
    });
    return Response.json(result);
  } catch (e) {
    if (e instanceof StampError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
};

export const config = { path: "/api/stamp" };
