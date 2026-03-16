import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { warmRussianLocalizationCache } from "@/server/features/exercises/localization";
import { EXERCISE_CATALOG_CACHE_TAG } from "@/server/features/exercises/service";
import { authorizeAdminRoute } from "@/server/http/admin-route-auth";

export const maxDuration = 60;

async function runLocalization(request: NextRequest) {
  const unauthorized = authorizeAdminRoute(request);

  if (unauthorized) {
    return unauthorized;
  }

  const limitValue = Number(request.nextUrl.searchParams.get("limit") ?? "120");
  const limit = Number.isFinite(limitValue) ? Math.min(Math.max(limitValue, 1), 300) : 120;
  const result = await warmRussianLocalizationCache(limit);
  revalidateTag(EXERCISE_CATALOG_CACHE_TAG, "max");

  return NextResponse.json({
    limit,
    ok: true,
    ...result
  });
}

export async function GET(request: NextRequest) {
  return runLocalization(request);
}

export async function POST(request: NextRequest) {
  return runLocalization(request);
}
