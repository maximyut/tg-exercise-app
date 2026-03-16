import { randomUUID, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { userSessions, users } from "@/server/db/schema";
import { getAppUrl, getServerEnv } from "@/server/env";

const SESSION_COOKIE_NAME = "fit_app_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

function getCookieSecret() {
  return new TextEncoder().encode(getServerEnv().sessionCookieSecret);
}

function hashSessionId(sessionId: string) {
  return createHash("sha256").update(sessionId).digest("hex");
}

async function signSessionToken(sessionId: string, userId: string) {
  return new SignJWT({ sid: sessionId, uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(getCookieSecret());
}

async function verifySessionToken(token: string) {
  const { payload } = await jwtVerify(token, getCookieSecret());
  return {
    sessionId: String(payload.sid),
    userId: String(payload.uid)
  };
}

export async function createUserSession(userId: string, userAgent: string | null = null) {
  const db = getDb();
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  await db.insert(userSessions).values({
    expiresAt,
    id: randomUUID(),
    sessionTokenHash: hashSessionId(sessionId),
    userAgent,
    userId
  });

  return signSessionToken(sessionId, userId);
}

export async function setSessionCookie(userId: string, userAgent: string | null = null) {
  const cookieStore = await cookies();
  const token = await createUserSession(userId, userAgent);

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    maxAge: SESSION_TTL_SECONDS,
    path: "/",
    sameSite: "lax",
    secure: getAppUrl().startsWith("https://")
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  try {
    const verified = await verifySessionToken(token);
    const db = getDb();
    const session = await db.query.userSessions.findFirst({
      where: and(
        eq(userSessions.sessionTokenHash, hashSessionId(verified.sessionId)),
        gt(userSessions.expiresAt, new Date())
      ),
      with: {
        user: true
      }
    });

    if (!session) {
      return null;
    }

    return {
      session,
      user: session.user
    };
  } catch {
    return null;
  }
}

export async function requireCurrentUser() {
  const current = await getCurrentSession();

  if (!current) {
    throw new Error("Unauthorized");
  }

  return current.user;
}

export async function destroyCurrentSession() {
  const current = await getCurrentSession();

  if (!current) {
    await clearSessionCookie();
    return;
  }

  const db = getDb();

  await db
    .delete(userSessions)
    .where(
      and(
        eq(userSessions.userId, current.user.id),
        eq(userSessions.sessionTokenHash, current.session.sessionTokenHash)
      )
    );

  await clearSessionCookie();
}

export async function upsertTelegramUser(payload: {
  firstName: string | null;
  lastName: string | null;
  photoUrl: string | null;
  telegramUserId: string;
  username: string | null;
}) {
  const db = getDb();
  const telegramUserId = BigInt(payload.telegramUserId);
  const existing = await db.query.users.findFirst({
    where: eq(users.telegramUserId, telegramUserId)
  });

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        firstName: payload.firstName,
        lastLoginAt: new Date(),
        lastName: payload.lastName,
        photoUrl: payload.photoUrl,
        telegramUsername: payload.username,
        updatedAt: new Date()
      })
      .where(eq(users.id, existing.id))
      .returning();

    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      firstName: payload.firstName,
      lastLoginAt: new Date(),
      lastName: payload.lastName,
      photoUrl: payload.photoUrl,
      telegramUserId,
      telegramUsername: payload.username
    })
    .returning();

  return created;
}
