import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getServerEnv } from "@/server/env";

const telegramLoginSchema = z.object({
  auth_date: z.string(),
  first_name: z.string().optional(),
  id: z.string(),
  last_name: z.string().optional(),
  photo_url: z.string().optional(),
  username: z.string().optional(),
  hash: z.string()
});

export type TelegramLoginPayload = z.infer<typeof telegramLoginSchema>;

export function parseTelegramLoginPayload(input: URLSearchParams | Record<string, string>) {
  const raw = input instanceof URLSearchParams ? Object.fromEntries(input.entries()) : input;
  return telegramLoginSchema.parse(raw);
}

export function validateTelegramLoginPayload(payload: TelegramLoginPayload) {
  const { telegramBotToken } = getServerEnv();
  const checkString = Object.entries(payload)
    .filter(([key]) => key !== "hash")
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = createHash("sha256").update(telegramBotToken).digest();
  const digest = createHmac("sha256", secretKey).update(checkString).digest("hex");
  const actual = Buffer.from(digest, "hex");
  const expected = Buffer.from(payload.hash, "hex");

  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new Error("Invalid Telegram login hash");
  }

  const authDate = Number(payload.auth_date);

  if (!Number.isFinite(authDate)) {
    throw new Error("Invalid Telegram auth_date");
  }

  const ageInSeconds = Math.floor(Date.now() / 1000) - authDate;

  if (ageInSeconds > 600) {
    throw new Error("Telegram login payload expired");
  }

  return payload;
}
