import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import {
  getAppUrl,
  getTelegramBotId,
  getTelegramLoginClientId,
  getTelegramLoginClientSecret
} from "@/server/env";

const TELEGRAM_AUTH_COOKIE = "fit_app_telegram_auth";
const TELEGRAM_AUTH_TTL_SECONDS = 60 * 10;
const TELEGRAM_ISSUER = "https://oauth.telegram.org";
const TELEGRAM_AUTHORIZATION_URL = "https://oauth.telegram.org/auth";
const TELEGRAM_TOKEN_URL = "https://oauth.telegram.org/token";
const TELEGRAM_JWKS_URL = "https://oauth.telegram.org/.well-known/jwks.json";

const telegramIdTokenSchema = z.object({
  family_name: z.string().optional(),
  given_name: z.string().optional(),
  id: z.union([z.number(), z.string()]),
  name: z.string().optional(),
  nonce: z.string().optional(),
  phone_number: z.string().optional(),
  picture: z.string().optional(),
  preferred_username: z.string().optional()
});

type TelegramOidcCookiePayload = {
  codeVerifier: string;
  nextPath: string;
  nonce: string;
  state: string;
};

const telegramJwks = createRemoteJWKSet(new URL(TELEGRAM_JWKS_URL));

function base64Url(buffer: Buffer) {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function getCookieSecret() {
  const secret = process.env.SESSION_COOKIE_SECRET;

  if (!secret) {
    throw new Error("Missing required environment variable: SESSION_COOKIE_SECRET");
  }

  return new TextEncoder().encode(secret);
}

function createRandomToken(bytes = 32) {
  return base64Url(randomBytes(bytes));
}

function createCodeChallenge(codeVerifier: string) {
  return base64Url(createHash("sha256").update(codeVerifier).digest());
}

export function getTelegramLoginCallbackUrl() {
  return new URL("/api/auth/telegram/callback", getAppUrl()).toString();
}

export function buildTelegramLoginStartUrl(returnPath = "/catalog") {
  const url = new URL("/api/auth/telegram/start", getAppUrl());
  url.searchParams.set("next", normalizeTelegramNextPath(returnPath));

  return url.toString();
}

export function normalizeTelegramNextPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/")) {
    return "/catalog";
  }

  return value;
}

function createTelegramOidcPayload(nextPath: string): TelegramOidcCookiePayload {
  return {
    codeVerifier: createRandomToken(48),
    nextPath: normalizeTelegramNextPath(nextPath),
    nonce: createRandomToken(24),
    state: createRandomToken(24)
  };
}

export async function setTelegramOidcCookie(payload: TelegramOidcCookiePayload) {
  
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${TELEGRAM_AUTH_TTL_SECONDS}s`)
    .sign(getCookieSecret());

  const cookieStore = await cookies();

  cookieStore.set(TELEGRAM_AUTH_COOKIE, token, {
    httpOnly: true,
    maxAge: TELEGRAM_AUTH_TTL_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: getAppUrl().startsWith("https://")
  });

  return payload;
}

export async function clearTelegramOidcCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(TELEGRAM_AUTH_COOKIE);
}

export async function getTelegramOidcCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(TELEGRAM_AUTH_COOKIE)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getCookieSecret());

    return {
      codeVerifier: String(payload.codeVerifier),
      nextPath: normalizeTelegramNextPath(String(payload.nextPath ?? "/catalog")),
      nonce: String(payload.nonce),
      state: String(payload.state)
    };
  } catch {
    return null;
  }
}

export function buildTelegramOidcAuthorizationUrl(params: {
  codeChallenge: string;
  nonce: string;
  state: string;
}) {
  const clientId = getTelegramLoginClientId() ?? getTelegramBotId();

  if (!clientId) {
    throw new Error("Missing Telegram Login Client ID");
  }

  const url = new URL(TELEGRAM_AUTHORIZATION_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", getTelegramLoginCallbackUrl());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid profile phone");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");

  return url.toString();
}

export async function exchangeTelegramCode(code: string, codeVerifier: string) {
  const clientId = getTelegramLoginClientId() ?? getTelegramBotId();
  const clientSecret = getTelegramLoginClientSecret();

  if (!clientId) {
    throw new Error("Missing Telegram Login Client ID");
  }

  if (!clientSecret) {
    throw new Error("Missing TELEGRAM_LOGIN_CLIENT_SECRET");
  }

  const response = await fetch(TELEGRAM_TOKEN_URL, {
    body: new URLSearchParams({
      client_id: clientId,
      code,
      code_verifier: codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: getTelegramLoginCallbackUrl()
    }),
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded"
    },
    method: "POST"
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Telegram token exchange failed: ${response.status} ${details}`);
  }

  const payload = (await response.json()) as { id_token?: string };

  if (!payload.id_token) {
    throw new Error("Telegram token response did not include id_token");
  }

  return payload.id_token;
}

export async function verifyTelegramIdToken(idToken: string, expectedNonce: string) {
  const clientId = getTelegramLoginClientId() ?? getTelegramBotId();

  if (!clientId) {
    throw new Error("Missing Telegram Login Client ID");
  }

  const { payload } = await jwtVerify(idToken, telegramJwks, {
    audience: clientId,
    issuer: TELEGRAM_ISSUER
  });

  const parsed = telegramIdTokenSchema.parse(payload);

  if (parsed.nonce && parsed.nonce !== expectedNonce) {
    throw new Error("Telegram ID token nonce mismatch");
  }

  const fullName = parsed.name?.trim() ?? "";
  const [firstNameFromFullName, ...restNames] = fullName.split(/\s+/).filter(Boolean);

  return {
    firstName: parsed.given_name ?? firstNameFromFullName ?? null,
    lastName: parsed.family_name ?? (restNames.length > 0 ? restNames.join(" ") : null),
    photoUrl: parsed.picture ?? null,
    telegramUserId: String(parsed.id),
    username: parsed.preferred_username ?? null
  };
}

export function getTelegramOidcDebugConfig() {
  return {
    callbackUrl: getTelegramLoginCallbackUrl(),
    clientId: getTelegramLoginClientId() ?? getTelegramBotId(),
    hasClientSecret: Boolean(getTelegramLoginClientSecret())
  };
}

export function createTelegramOidcAuthorizationRequest(nextPath: string) {
  const payload = createTelegramOidcPayload(nextPath);

  return {
    authorizationUrl: buildTelegramOidcAuthorizationUrl({
      codeChallenge: createCodeChallenge(payload.codeVerifier),
      nonce: payload.nonce,
      state: payload.state
    }),
    payload
  };
}
