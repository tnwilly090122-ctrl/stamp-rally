// LINE Webhook：使用者在官方帳號聊天室傳訊息 → 查資料庫 → 用「回覆訊息」回應（不計入訊息則數）
import crypto from "node:crypto";
import { getProgress } from "./core.mjs";

export function signatureOk(rawBody, signature, channelSecret) {
  if (!signature || !channelSecret) return false;
  const expected = Buffer.from(crypto.createHmac("sha256", channelSecret).update(rawBody).digest("base64"));
  const given = Buffer.from(String(signature));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

const norm = s => String(s || "").replace(/\s+/g, "").replace(/[!！。.]/g, "");

function formatTime(d) {
  return new Date(d).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false });
}

export function certificateMessage(p, name) {
  const done = p.spots.filter(s => s.stampedAt).map(s => new Date(s.stampedAt));
  const finishedAt = done.length ? new Date(Math.max(...done)) : new Date();
  return {
    type: "flex",
    altText: `🎉 ${p.title} 完成證書`,
    contents: {
      type: "bubble",
      header: {
        type: "box", layout: "vertical", backgroundColor: "#2A6369", paddingAll: "20px",
        contents: [
          { type: "text", text: "完成證書", color: "#F4F1EA", size: "sm" },
          { type: "text", text: p.title, color: "#FFFFFF", size: "xl", weight: "bold", wrap: true },
        ],
      },
      body: {
        type: "box", layout: "vertical", spacing: "md", paddingAll: "20px",
        contents: [
          { type: "text", text: `${name || "你"}，恭喜集滿！`, weight: "bold", size: "lg", wrap: true },
          { type: "text", text: `${p.collected}／${p.needed} 個地點全部到訪`, size: "sm", color: "#5b6b6d" },
          { type: "text", text: `完成時間：${formatTime(finishedAt)}`, size: "sm", color: "#5b6b6d", wrap: true },
          { type: "separator", margin: "lg" },
          { type: "text", text: "請出示此訊息至服務台兌換獎品", size: "sm", color: "#2A6369", weight: "bold", wrap: true, margin: "lg" },
        ],
      },
    },
  };
}

function progressText(p) {
  const missing = p.spots.filter(s => !s.got).map(s => s.name);
  if (p.collected === 0) return `你還沒有蓋任何章喔！打開集章卡，到各地點掃描 QR Code 就能蓋章。`;
  return `目前集了 ${p.collected}／${p.needed}，還差 ${missing.length} 個：\n${missing.join("、")}`;
}

// 處理一次 Webhook 請求。回傳要送出的回覆數量（方便測試）
export async function handleWebhook(rawBody, signature, { db, env, campaignSlug, fetchImpl = fetch }) {
  if (!signatureOk(rawBody, signature, env.LINE_CHANNEL_SECRET)) {
    const err = new Error("簽章不符"); err.status = 401; throw err;
  }
  const { events = [] } = JSON.parse(rawBody);
  const completeWord = norm(env.COMPLETE_MESSAGE || "我集滿校園十二景了！");
  const progressWords = ["查詢進度", "我的進度", "集章進度"].map(norm);
  let replies = 0;

  for (const ev of events) {
    if (ev.type !== "message" || ev.message?.type !== "text" || !ev.replyToken || !ev.source?.userId) continue;
    const text = norm(ev.message.text);
    const isClaim = text === completeWord;
    const isProgress = progressWords.includes(text);
    if (!isClaim && !isProgress) continue;   // 其他訊息不回，交給官方帳號原本的設定

    const externalId = `line:${ev.source.userId}`;
    const p = await getProgress(db, campaignSlug, externalId);
    let messages;
    if (p.complete) {
      const [u] = await db.sql`SELECT display_name FROM users WHERE external_id = ${externalId}`;
      messages = [certificateMessage(p, u?.display_name)];
    } else {
      messages = [{ type: "text", text: (isClaim ? "還沒集滿喔！" : "") + progressText(p) }];
    }

    const res = await fetchImpl("https://api.line.me/v2/bot/message/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.LINE_MESSAGING_TOKEN}` },
      body: JSON.stringify({ replyToken: ev.replyToken, messages }),
    });
    if (!res.ok) console.error("LINE reply failed", res.status, await res.text().catch(() => ""));
    replies++;
  }
  return replies;
}
