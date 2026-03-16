import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { syncExercisesFromExerciseDb } from "@/server/features/exercises/sync";
import { EXERCISE_CATALOG_CACHE_TAG } from "@/server/features/exercises/service";
import { authorizeAdminRoute } from "@/server/http/admin-route-auth";

export const maxDuration = 60;

async function runSync(request: NextRequest) {
  const unauthorized = authorizeAdminRoute(request);

  if (unauthorized) {
    return unauthorized;
  }

  const result = await syncExercisesFromExerciseDb();
  revalidateTag(EXERCISE_CATALOG_CACHE_TAG, "max");

  return NextResponse.json({
    ok: true,
    ...result
  });
}

export async function GET(request: NextRequest) {
  return runSync(request);
}

export async function POST(request: NextRequest) {
  return runSync(request);
}
