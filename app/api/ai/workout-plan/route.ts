import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getCurrentSession } from "@/server/auth/session";
import { GeminiServiceError } from "@/server/features/ai/gemini";
import {
  aiWorkoutPlanRequestSchema,
  generateAndSaveAiWorkout
} from "@/server/features/ai/planner";
import { jsonError } from "@/server/http";

export async function POST(request: Request) {
  try {
    const current = await getCurrentSession();

    if (!current) {
      return jsonError("Unauthorized", 401);
    }

    const body = aiWorkoutPlanRequestSchema.parse(await request.json());
    const item = await generateAndSaveAiWorkout(current.user.id, body);

    return NextResponse.json({
      item,
      ok: true
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return jsonError("Некорректные параметры AI-запроса", 400);
    }

    if (error instanceof GeminiServiceError) {
      return jsonError(error.message, error.status);
    }

    return jsonError(error instanceof Error ? error.message : "AI planning failed", 500);
  }
}
