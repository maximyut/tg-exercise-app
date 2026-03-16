import { NextRequest, NextResponse } from "next/server";
import {
  createTelegramOidcAuthorizationRequest,
  setTelegramOidcCookie
} from "@/server/auth/telegram-oidc";

export async function GET(request: NextRequest) {
  const nextPath = new URL(request.url).searchParams.get("next") ?? "/catalog";
  const { authorizationUrl, payload } = createTelegramOidcAuthorizationRequest(nextPath);
  await setTelegramOidcCookie(payload);

  return NextResponse.redirect(authorizationUrl);
}
