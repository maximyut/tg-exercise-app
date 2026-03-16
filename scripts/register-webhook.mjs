import { loadLocalEnv } from "./lib/load-env.mjs";

loadLocalEnv();

function requireEnv(name) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function normalizeWebhookUrl() {
  const explicitUrl = process.env.TELEGRAM_WEBHOOK_URL;

  if (explicitUrl) {
    return explicitUrl;
  }

  const projectUrl = requireEnv("VERCEL_PROJECT_URL");
  const normalizedProjectUrl = projectUrl.startsWith("http")
    ? projectUrl
    : `https://${projectUrl}`;

  return `${normalizedProjectUrl.replace(/\/$/, "")}/api/telegram/webhook`;
}

const token = requireEnv("TELEGRAM_BOT_TOKEN");
const webhookUrl = normalizeWebhookUrl();
const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: {
    "content-type": "application/json"
  },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secretToken,
    allowed_updates: ["message", "edited_message", "callback_query"],
    drop_pending_updates: false
  })
});

const payload = await response.json();

if (!response.ok || !payload.ok) {
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}

console.log(`Webhook set: ${webhookUrl}`);
console.log(JSON.stringify(payload, null, 2));
