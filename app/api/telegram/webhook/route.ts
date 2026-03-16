import { NextRequest, NextResponse } from "next/server";
import { getTelegramBot } from "@/server/bot/create-bot";
import { getServerEnv } from "@/server/env";
import { jsonError } from "@/server/http";

export const maxDuration = 10;

export async function POST(request: NextRequest) {
  const { telegramWebhookSecret } = getServerEnv();

  if (telegramWebhookSecret) {
    const actualSecret = request.headers.get("x-telegram-bot-api-secret-token");

    if (actualSecret !== telegramWebhookSecret) {
      return jsonError("Invalid webhook secret", 401);
    }
  }

  const update = await request.json();
  await getTelegramBot().handleUpdate(update);

  return NextResponse.json({ ok: true });
}
