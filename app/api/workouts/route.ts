import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/server/auth/session";
import { createWorkoutTemplate, listWorkoutTemplates } from "@/server/features/workouts/service";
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

export async function GET() {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const items = await listWorkoutTemplates(current.user.id);

  return NextResponse.json({
    items,
    ok: true
  });
}

export async function POST(request: Request) {
  const current = await getCurrentSession();

  if (!current) {
    return jsonError("Unauthorized", 401);
  }

  const body = workoutSchema.parse(await request.json());
  const item = await createWorkoutTemplate(current.user.id, body);

  return NextResponse.json({
    item,
    ok: true
  });
}
