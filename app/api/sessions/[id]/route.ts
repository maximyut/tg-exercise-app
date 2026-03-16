import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/server/auth/session";
import { getWorkoutSession, updateWorkoutSession } from "@/server/features/workouts/service";
import { jsonError } from "@/server/http";

const sessionPatchSchema = z.object({
  completedAt: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  sets: z.array(
    z.object({
      actualReps: z.number().int().optional().nullable(),
      actualWeight: z.string().optional().nullable(),
      completed: z.boolean().optional(),
      id: z.string()
    })
  )
});

export async function GET(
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
  const item = await getWorkoutSession(current.user.id, id);

  if (!item) {
    return jsonError("Session not found", 404);
  }

  return NextResponse.json({
    item,
    ok: true
  });
}

export async function PATCH(
  request: Request,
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
  const body = sessionPatchSchema.parse(await request.json());
  const item = await updateWorkoutSession(current.user.id, id, body);

  if (!item) {
    return jsonError("Session not found", 404);
  }

  return NextResponse.json({
    item,
    ok: true
  });
}
