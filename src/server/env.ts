type RequiredEnvName =
  | "ADMIN_SYNC_TOKEN"
  | "DATABASE_URL"
  | "SESSION_COOKIE_SECRET"
  | "TELEGRAM_BOT_TOKEN"
  | "TELEGRAM_BOT_USERNAME";

type ServerEnv = {
  adminSyncToken: string;
  appUrl: string;
  databaseUrl: string;
  exerciseDbApiBaseUrl: string;
  geminiApiKey: string | null;
  sessionCookieSecret: string;
  telegramBotToken: string;
  telegramBotUsername: string;
  telegramLoginClientId: string | null;
  telegramLoginClientSecret: string | null;
  telegramWebhookSecret: string | null;
};

function requireEnv(name: RequiredEnvName) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function getAppUrl() {
  return (
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.VERCEL_PROJECT_URL ??
    "http://localhost:3000"
  ).replace(/\/$/, "");
}

export function getTelegramBotId() {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    return null;
  }

  return token.split(":")[0] ?? null;
}

export function getPublicTelegramBotUsername() {
  return process.env.TELEGRAM_BOT_USERNAME ?? null;
}

export function getTelegramLoginClientId() {
  return process.env.TELEGRAM_LOGIN_CLIENT_ID ?? getTelegramBotId();
}

export function getTelegramLoginClientSecret() {
  return process.env.TELEGRAM_LOGIN_CLIENT_SECRET ?? null;
}

export function getServerEnv(): ServerEnv {
  return {
    adminSyncToken: requireEnv("ADMIN_SYNC_TOKEN"),
    appUrl: getAppUrl(),
    databaseUrl: requireEnv("DATABASE_URL"),
    exerciseDbApiBaseUrl: (process.env.EXERCISEDB_API_BASE_URL ?? "https://www.exercisedb.dev/api/v1").replace(
      /\/$/,
      ""
    ),
    geminiApiKey: process.env.GEMINI_API_KEY ?? null,
    sessionCookieSecret: requireEnv("SESSION_COOKIE_SECRET"),
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    telegramBotUsername: requireEnv("TELEGRAM_BOT_USERNAME"),
    telegramLoginClientId: getTelegramLoginClientId(),
    telegramLoginClientSecret: getTelegramLoginClientSecret(),
    telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ?? null
  };
}
