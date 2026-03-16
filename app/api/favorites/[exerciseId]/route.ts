import { NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { setExerciseFavorite } from "@/server/features/exercises/service";
import { jsonError } from "@/server/http";

export async function POST(
  _request: Request,
  context: {
    params: Promise<{
      exerciseId: string;
    }>;
  }
) {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const { exerciseId } = await context.params;
  await setExerciseFavorite(current.user.id, exerciseId, true);

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: {
    params: Promise<{
      exerciseId: string;
    }>;
  }
) {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const { exerciseId } = await context.params;
  await setExerciseFavorite(current.user.id, exerciseId, false);

  return NextResponse.json({ ok: true });
}
