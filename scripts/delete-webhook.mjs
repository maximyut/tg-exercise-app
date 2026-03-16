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
const response = await fetch(`https://api.telegram.org/bot${token}/deleteWebhook`, {
  method: "POST",
  headers: {
    "content-type": "application/json"
  },
  body: JSON.stringify({
    drop_pending_updates: false
  })
});

const payload = await response.json();

if (!response.ok || !payload.ok) {
  console.error(JSON.stringify(payload, null, 2));
  process.exit(1);
}

console.log("Webhook deleted");
console.log(JSON.stringify(payload, null, 2));
