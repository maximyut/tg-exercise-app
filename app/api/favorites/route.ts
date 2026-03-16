import { NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { listFavoriteExercises } from "@/server/features/exercises/service";
import { jsonError } from "@/server/http";

export async function GET() {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const items = await listFavoriteExercises(current.user.id);

  return NextResponse.json({
    items,
    ok: true
  });
}
