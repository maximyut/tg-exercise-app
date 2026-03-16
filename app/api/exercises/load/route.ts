import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { loadExerciseCatalogChunk } from "@/server/features/exercises/service";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const offsetValue = Number(searchParams.get("offset") ?? "0");
  const limitValue = Number(searchParams.get("limit") ?? "80");
  const offset = Number.isFinite(offsetValue) ? Math.max(0, offsetValue) : 0;
  const limit = Number.isFinite(limitValue) ? Math.min(Math.max(1, limitValue), 120) : 80;
  const muscleGroupKey = searchParams.get("muscleGroupKey");
  const muscleValueKey = searchParams.get("muscleValueKey");
  const current = await getCurrentSession();
  const result = await loadExerciseCatalogChunk({
    limit,
    muscleGroupKey,
    muscleValueKey,
    offset,
    userId: current?.user.id ?? null
  });

  return NextResponse.json({
    limit,
    muscleGroupKey,
    muscleValueKey,
    offset,
    ok: true,
    ...result
  });
}
