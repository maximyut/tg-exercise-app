import { NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { getExerciseById } from "@/server/features/exercises/service";
import { jsonError } from "@/server/http";

export async function GET(
  _request: Request,
  context: {
    params: Promise<{
      id: string;
    }>;
  }
) {
  const { id } = await context.params;
  const current = await getCurrentSession();
  const exercise = await getExerciseById(id, current?.user.id ?? null);

  if (!exercise) {
    return jsonError("Exercise not found", 404);
  }

  return NextResponse.json({
    item: exercise,
    ok: true
  });
}
