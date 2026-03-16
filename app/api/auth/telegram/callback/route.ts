import { NextRequest, NextResponse } from "next/server";
import {
  clearTelegramOidcCookie,
  exchangeTelegramCode,
  getTelegramOidcCookie,
  normalizeTelegramNextPath,
  verifyTelegramIdToken
} from "@/server/auth/telegram-oidc";
import { parseTelegramLoginPayload, validateTelegramLoginPayload } from "@/server/auth/telegram";
import { setSessionCookie, upsertTelegramUser } from "@/server/auth/session";
import { getAppUrl } from "@/server/env";
import { jsonError } from "@/server/http";

export async function GET(request: NextRequest) {
  try {
    const searchParams = new URL(request.url).searchParams;
    const code = searchParams.get("code");
    const state = searchParams.get("state");

    let user;
    let nextPath = "/catalog";

    if (code && state) {
      const authState = await getTelegramOidcCookie();
      await clearTelegramOidcCookie();

      if (!authState || authState.state !== state) {
        return jsonError("Telegram auth state mismatch", 401);
      }

      const idToken = await exchangeTelegramCode(code, authState.codeVerifier);
      const payload = await verifyTelegramIdToken(idToken, authState.nonce);

      nextPath = authState.nextPath;
      user = await upsertTelegramUser(payload);
    } else {
      nextPath = normalizeTelegramNextPath(searchParams.get("next") ?? "/catalog");

      const payload = validateTelegramLoginPayload(parseTelegramLoginPayload(searchParams));
      user = await upsertTelegramUser({
        firstName: payload.first_name ?? null,
        lastName: payload.last_name ?? null,
        photoUrl: payload.photo_url ?? null,
        telegramUserId: payload.id,
        username: payload.username ?? null
      });
    }

    await setSessionCookie(user.id, request.headers.get("user-agent"));

    return NextResponse.redirect(new URL(nextPath, getAppUrl()));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Telegram auth failed", 401);
  }
}
