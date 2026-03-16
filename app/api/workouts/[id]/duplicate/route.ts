import { NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { duplicateWorkoutTemplate } from "@/server/features/workouts/service";
import { jsonError } from "@/server/http";

export async function POST(
  _request: Request,
  context: {
    params: Promise<{
      id: string;
    }>;
  }
) {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const { id } = await context.params;
  const item = await duplicateWorkoutTemplate(current.user.id, id);

  if (!item) {
    return jsonError("Workout not found", 404);
  }

  return NextResponse.json({
    item,
    ok: true
  });
}
