import { loadLocalEnv } from "./lib/load-env.mjs";

loadLocalEnv();

function requireEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

const token = requireEnv("TELEGRAM_BOT_TOKEN");
const response = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
const payload = await response.json();

if (!response.ok || !payload.ok) {
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}

console.log(JSON.stringify(payload, null, 2));
