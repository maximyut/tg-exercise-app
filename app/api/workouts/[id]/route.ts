import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/server/auth/session";
import {
  deleteWorkoutTemplate,
  getWorkoutTemplate,
  updateWorkoutTemplate
} from "@/server/features/workouts/service";
import { jsonError } from "@/server/http";

const workoutSchema = z.object({
  days: z
    .array(
      z.object({
        exercises: z
          .array(
            z.object({
              exerciseId: z.string(),
              reps: z.string().min(1),
              restSeconds: z.number().int().min(15).max(600),
              sets: z.number().int().min(1).max(8)
            })
          )
          .default([]),
        title: z.string().min(1)
      })
    )
    .min(1),
  description: z.string().optional().nullable(),
  source: z.enum(["ai", "manual"]).optional(),
  title: z.string().min(1)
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
  const item = await getWorkoutTemplate(current.user.id, id);

  if (!item) {
    return jsonError("Workout not found", 404);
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
  const body = workoutSchema.parse(await request.json());
  const item = await updateWorkoutTemplate(current.user.id, id, body);

  if (!item) {
    return jsonError("Workout not found", 404);
  }

  return NextResponse.json({
    item,
    ok: true
  });
}

export async function DELETE(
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
  await deleteWorkoutTemplate(current.user.id, id);

  return NextResponse.json({ ok: true });
}
