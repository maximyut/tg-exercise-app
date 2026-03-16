import { NextRequest } from "next/server";
import { getServerEnv } from "@/server/env";
import { jsonError } from "@/server/http";

const LOCAL_ADMIN_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);

function isLocalDevelopmentRequest(request: NextRequest) {
  return process.env.NODE_ENV !== "production" && LOCAL_ADMIN_HOSTS.has(new URL(request.url).hostname);
}

export function authorizeAdminRoute(request: NextRequest) {
  const cronUserAgent = request.headers.get("user-agent") ?? "";

  if (isLocalDevelopmentRequest(request)) {
    return null;
  }

  if (cronUserAgent.startsWith("vercel-cron/")) {
    return null;
  }

  const token = request.headers.get("x-admin-sync-token");

  if (token === getServerEnv().adminSyncToken) {
    return null;
  }

  return jsonError("Unauthorized", 401);
}
