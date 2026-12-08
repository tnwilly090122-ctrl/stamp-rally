// POST /api/line-webhook  ← LINE Messaging API 的 Webhook URL 填這個
import { getDatabase } from "@netlify/database";
import { handleWebhook } from "../../lib/webhook.mjs";
import { CAMPAIGN_SLUG } from "../../lib/spots.mjs";

export default async (req) => {
  if (req.method !== "POST") return new Response("OK");
  const rawBody = await req.text();
  try {
    await handleWebhook(rawBody, req.headers.get("x-line-signature"), {
      db: getDatabase(),
      env: process.env,
      campaignSlug: CAMPAIGN_SLUG,
    });
    return new Response("OK");
  } catch (e) {
    if (e.status === 401) return new Response("Bad signature", { status: 401 });
    console.error(e);
    return new Response("OK");   // 回 200，避免 LINE 一直重送
  }
};

export const config = { path: "/api/line-webhook" };
