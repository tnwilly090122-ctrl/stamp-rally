// 集章核心邏輯：驗證 QR token、蓋章、讀進度
// db 只需要提供 db.sql`...` 標籤模板（Netlify Database 的 getDatabase() 就是）
import crypto from "node:crypto";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 每個地點的 token = HMAC(秘密金鑰, 活動代碼:地點代碼)
// 秘密金鑰只存在 Netlify 環境變數，使用者無法自己算出 token
export function tokenFor(campaignSlug, spotCode, secret) {
  return crypto
    .createHmac("sha256", secret)
    .update(`${campaignSlug}:${spotCode}`)
    .digest("base64url")
    .slice(0, 16);
}

function tokenOk(campaignSlug, spotCode, token, secret) {
  const expected = Buffer.from(tokenFor(campaignSlug, spotCode, secret));
  const given = Buffer.from(String(token ?? ""));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export class StampError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export async function getProgress(db, campaignSlug, deviceId) {
  const [campaign] = await db.sql`
    SELECT id, title, status, complete_count FROM campaigns WHERE slug = ${campaignSlug}`;
  if (!campaign) throw new StampError(404, "找不到這個集章活動");

  const id = UUID_RE.test(deviceId ?? "") ? deviceId : null;
  const spots = await db.sql`
    SELECT sp.code, sp.name, st.stamped_at
    FROM spots sp
    LEFT JOIN users u ON u.external_id = ${id}
    LEFT JOIN stamps st ON st.spot_id = sp.id AND st.user_id = u.id
    WHERE sp.campaign_id = ${campaign.id} AND sp.is_active
    ORDER BY sp.sort_order, sp.id`;

  const collected = spots.filter(s => s.stamped_at).length;
  const needed = campaign.complete_count ?? spots.length;
  return {
    title: campaign.title,
    status: campaign.status,
    spots: spots.map(s => ({ code: s.code, name: s.name, got: !!s.stamped_at, stampedAt: s.stamped_at })),
    collected,
    needed,
    complete: collected >= needed,
  };
}

export async function stamp(db, { campaignSlug, deviceId, spotCode, token, secret }) {
  if (!secret) throw new StampError(500, "伺服器沒有設定 STAMP_SECRET");
  if (!UUID_RE.test(deviceId ?? "")) throw new StampError(400, "裝置識別碼格式不對");
  if (!spotCode || !tokenOk(campaignSlug, spotCode, token, secret)) {
    throw new StampError(403, "這個 QR Code 無效，請到現場重新掃描");
  }

  const [spot] = await db.sql`
    SELECT sp.id, sp.name, sp.campaign_id, c.status, c.starts_at, c.ends_at
    FROM spots sp JOIN campaigns c ON c.id = sp.campaign_id
    WHERE c.slug = ${campaignSlug} AND sp.code = ${spotCode} AND sp.is_active`;
  if (!spot) throw new StampError(404, "找不到這個地點");

  const now = new Date();
  if (spot.status !== "active"
      || (spot.starts_at && now < new Date(spot.starts_at))
      || (spot.ends_at && now > new Date(spot.ends_at))) {
    throw new StampError(409, "活動目前沒有開放蓋章");
  }

  const [user] = await db.sql`
    INSERT INTO users (external_id) VALUES (${deviceId})
    ON CONFLICT (external_id) DO UPDATE SET external_id = EXCLUDED.external_id
    RETURNING id`;

  const inserted = await db.sql`
    INSERT INTO stamps (user_id, campaign_id, spot_id, method)
    VALUES (${user.id}, ${spot.campaign_id}, ${spot.id}, 'qr')
    ON CONFLICT (user_id, spot_id) DO NOTHING
    RETURNING id`;

  const progress = await getProgress(db, campaignSlug, deviceId);
  return { ...progress, justStamped: spotCode, spotName: spot.name, isNew: inserted.length > 0 };
}
