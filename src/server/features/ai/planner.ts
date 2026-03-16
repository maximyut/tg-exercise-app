import { z } from "zod";
import { createWorkoutTemplate } from "@/server/features/workouts/service";
import type { WorkoutTemplateInput } from "@/server/features/workouts/types";
import { getServerEnv } from "@/server/env";
import { generateGeminiText } from "@/server/features/ai/gemini";
import { searchExercisesForAi } from "@/server/features/exercises/service";

export const aiWorkoutPlanRequestSchema = z.object({
  daysPerWeek: z.coerce.number().int().min(1).max(7),
  durationMinutes: z.coerce.number().int().min(15).max(180),
  equipment: z.array(z.string().trim()).default([]),
  goal: z.string().trim().min(2),
  level: z.enum(["advanced", "beginner", "intermediate"]),
  limitations: z.array(z.string().trim()).default([]),
  muscles: z.array(z.string().trim()).default([])
});

export const aiWorkoutPlanResponseSchema = z.object({
  days: z.array(
    z.object({
      exercises: z.array(
        z.object({
          exerciseId: z.string(),
          reps: z.string(),
          restSeconds: z.number().int().min(15).max(600),
          sets: z.number().int().min(1).max(8)
        })
      ),
      title: z.string().min(1)
    })
  ),
  title: z.string().min(1)
});

export type AiWorkoutPlanRequest = z.infer<typeof aiWorkoutPlanRequestSchema>;

export interface AiPlanner {
  generatePlan(input: AiWorkoutPlanRequest): Promise<z.infer<typeof aiWorkoutPlanResponseSchema>>;
}

function extractJsonPayload(text: string) {
  const sanitized = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(sanitized);
  } catch {
    const start = sanitized.indexOf("{");
    const end = sanitized.lastIndexOf("}");

    if (start >= 0 && end > start) {
      return JSON.parse(sanitized.slice(start, end + 1));
    }
  }

  throw new Error("Gemini returned invalid JSON");
}

export class GeminiPlanner implements AiPlanner {
  async generatePlan(input: AiWorkoutPlanRequest) {
    const { geminiApiKey } = getServerEnv();

    if (!geminiApiKey) {
      throw new Error("Missing required environment variable: GEMINI_API_KEY");
    }

    const candidates = await searchExercisesForAi({
      equipment: input.equipment.map((item) => item.toLowerCase()),
      muscles: input.muscles
    });

    if (candidates.length === 0) {
      throw new Error(
        "Не удалось подобрать упражнения для AI-плана. Ослабь фильтры или сначала обнови каталог."
      );
    }

    const prompt = [
      "Ты фитнес-планировщик. Верни только валидный JSON без markdown.",
      "Используй только упражнения из переданного каталога.",
      "Каждый exerciseId обязан быть из каталога, без выдуманных значений.",
      `Каталог: ${JSON.stringify(
        candidates.map((item) => ({
          equipment: item.equipment,
          exerciseId: item.id,
          name: item.nameRu ?? item.nameEn,
          sourceId: item.sourceId
        }))
      )}`,
      `Параметры: ${JSON.stringify(input)}`,
      'Ответ должен иметь вид: {"title":"...","days":[{"title":"...","exercises":[{"exerciseId":"...","sets":3,"reps":"8-12","restSeconds":90}]}]}'
    ].join("\n");

    const text = await generateGeminiText({
      apiKey: geminiApiKey,
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2
      },
      model: "gemini-2.5-flash-lite",
      prompt
    });

    const parsed = aiWorkoutPlanResponseSchema.parse(extractJsonPayload(text));
    const allowedExerciseIds = new Set(candidates.map((item) => item.id));

    for (const day of parsed.days) {
      for (const exercise of day.exercises) {
        if (!allowedExerciseIds.has(exercise.exerciseId)) {
          throw new Error("Gemini returned an exercise outside the allowed catalog");
        }
      }
    }

    return parsed;
  }
}

const planner: AiPlanner = new GeminiPlanner();

export async function generateAndSaveAiWorkout(userId: string, input: AiWorkoutPlanRequest) {
  const plan = await planner.generatePlan(input);
  const templateInput: WorkoutTemplateInput = {
    days: plan.days,
    source: "ai",
    title: plan.title
  };

  return createWorkoutTemplate(userId, templateInput);
}
