// GET /api/config → 前端需要的公開設定（都不是機密）
export default async () => Response.json({
  liffId: process.env.LIFF_ID || null,
  completeMessage: process.env.COMPLETE_MESSAGE || "我集滿校園十二景了！",
  oaBasicId: process.env.OA_BASIC_ID || null,   // 例如 @977evjvl，用來開啟官方帳號聊天室
});

export const config = { path: "/api/config" };
