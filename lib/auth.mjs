// 辨認使用者：
// - 有設定 LINE_CHANNEL_ID → LINE 模式：前端送 LIFF 的 ID token，伺服器向 LINE 驗證後取得使用者 ID
// - 沒設定 → 測試模式：用瀏覽器產生的裝置 UUID
import { StampError } from "./core.mjs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function verifyLineIdToken(idToken, channelId, fetchImpl = fetch) {
  const res = await fetchImpl("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: idToken, client_id: channelId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.sub) throw new StampError(401, "LINE 登入已失效，請關閉後重新打開集章卡");
  return { userId: data.sub, name: data.name };
}

// 回傳 { externalId, displayName }
export async function resolveUser(req, { deviceId } = {}, env = process.env, fetchImpl = fetch) {
  if (env.LINE_CHANNEL_ID) {
    const auth = req.headers.get("authorization") || "";
    const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!idToken) throw new StampError(401, "請從 LINE 打開集章卡");
    const { userId, name } = await verifyLineIdToken(idToken, env.LINE_CHANNEL_ID, fetchImpl);
    return { externalId: `line:${userId}`, displayName: name || "LINE 使用者" };
  }
  if (!UUID_RE.test(deviceId ?? "")) throw new StampError(400, "裝置識別碼格式不對");
  return { externalId: deviceId, displayName: "訪客" };
}
