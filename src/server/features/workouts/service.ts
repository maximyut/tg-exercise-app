import { eq, inArray, desc, and } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import {
  exercises,
  workoutSessionExercises,
  workoutSessionSets,
  workoutSessions,
  workoutTemplateDays,
  workoutTemplateExercises,
  workoutTemplates
} from "@/server/db/schema";
import type { WorkoutTemplateDayInput, WorkoutTemplateInput } from "@/server/features/workouts/types";

async function insertTemplateDays(templateId: string, days: WorkoutTemplateDayInput[]) {
  const db = getDb();

  for (const [dayIndex, day] of days.entries()) {
    const [createdDay] = await db
      .insert(workoutTemplateDays)
      .values({
        dayIndex,
        templateId,
        title: day.title
      })
      .returning();

    if (day.exercises.length === 0) {
      continue;
    }

    await db.insert(workoutTemplateExercises).values(
      day.exercises.map((exercise, position) => ({
        dayId: createdDay.id,
        exerciseId: exercise.exerciseId,
        position,
        reps: exercise.reps,
        restSeconds: exercise.restSeconds,
        sets: exercise.sets
      }))
    );
  }
}

async function loadTemplateDays(templateId: string) {
  const db = getDb();
  const days = await db
    .select()
    .from(workoutTemplateDays)
    .where(eq(workoutTemplateDays.templateId, templateId))
    .orderBy(workoutTemplateDays.dayIndex);

  const dayIds = days.map((day) => day.id);
  const dayExercises = dayIds.length
    ? await db
        .select()
        .from(workoutTemplateExercises)
        .where(inArray(workoutTemplateExercises.dayId, dayIds))
        .orderBy(workoutTemplateExercises.position)
    : [];
  const exerciseIds = dayExercises.map((item) => item.exerciseId);
  const exerciseRows = exerciseIds.length
    ? await db.select().from(exercises).where(inArray(exercises.id, exerciseIds))
    : [];
  const exerciseById = new Map(exerciseRows.map((item) => [item.id, item]));

  return days.map((day) => ({
    exercises: dayExercises
      .filter((exercise) => exercise.dayId === day.id)
      .map((exercise) => {
        const exerciseRow = exerciseById.get(exercise.exerciseId);
        return {
          exerciseId: exercise.exerciseId,
          id: exercise.id,
          name: exerciseRow?.nameRu ?? exerciseRow?.nameEn ?? "Упражнение",
          reps: exercise.reps,
          restSeconds: exercise.restSeconds,
          sets: exercise.sets
        };
      }),
    id: day.id,
    title: day.title
  }));
}

export async function listWorkoutTemplates(userId: string) {
  const db = getDb();
  const templates = await db
    .select()
    .from(workoutTemplates)
    .where(eq(workoutTemplates.userId, userId))
    .orderBy(desc(workoutTemplates.updatedAt));

  return Promise.all(
    templates.map(async (template) => ({
      ...template,
      days: await loadTemplateDays(template.id)
    }))
  );
}

export async function getWorkoutTemplate(userId: string, templateId: string) {
  const db = getDb();
  const template = await db.query.workoutTemplates.findFirst({
    where: and(eq(workoutTemplates.id, templateId), eq(workoutTemplates.userId, userId))
  });

  if (!template) {
    return null;
  }

  return {
    ...template,
    days: await loadTemplateDays(template.id)
  };
}

export async function createWorkoutTemplate(userId: string, input: WorkoutTemplateInput) {
  const db = getDb();
  const [template] = await db
    .insert(workoutTemplates)
    .values({
      description: input.description ?? null,
      source: input.source ?? "manual",
      title: input.title,
      userId
    })
    .returning();

  await insertTemplateDays(template.id, input.days);

  return getWorkoutTemplate(userId, template.id);
}

export async function updateWorkoutTemplate(userId: string, templateId: string, input: WorkoutTemplateInput) {
  const db = getDb();
  const existing = await getWorkoutTemplate(userId, templateId);

  if (!existing) {
    return null;
  }

  await db
    .update(workoutTemplates)
    .set({
      description: input.description ?? null,
      source: input.source ?? existing.source,
      title: input.title,
      updatedAt: new Date()
    })
    .where(eq(workoutTemplates.id, templateId));

  const existingDays = await db
    .select({ id: workoutTemplateDays.id })
    .from(workoutTemplateDays)
    .where(eq(workoutTemplateDays.templateId, templateId));

  const existingDayIds = existingDays.map((day) => day.id);

  if (existingDayIds.length > 0) {
    await db.delete(workoutTemplateExercises).where(inArray(workoutTemplateExercises.dayId, existingDayIds));
    await db.delete(workoutTemplateDays).where(inArray(workoutTemplateDays.id, existingDayIds));
  }

  await insertTemplateDays(templateId, input.days);

  return getWorkoutTemplate(userId, templateId);
}

export async function deleteWorkoutTemplate(userId: string, templateId: string) {
  const db = getDb();
  await db
    .delete(workoutTemplates)
    .where(and(eq(workoutTemplates.id, templateId), eq(workoutTemplates.userId, userId)));
}

export async function duplicateWorkoutTemplate(userId: string, templateId: string) {
  const existing = await getWorkoutTemplate(userId, templateId);

  if (!existing) {
    return null;
  }

  return createWorkoutTemplate(userId, {
    days: existing.days.map((day) => ({
      exercises: day.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        reps: exercise.reps,
        restSeconds: exercise.restSeconds,
        sets: exercise.sets
      })),
      title: day.title
    })),
    description: existing.description,
    source: existing.source as "ai" | "manual",
    title: `${existing.title} (копия)`
  });
}

export async function startWorkoutSession(userId: string, templateId: string) {
  const db = getDb();
  const template = await getWorkoutTemplate(userId, templateId);

  if (!template) {
    return null;
  }

  const [session] = await db
    .insert(workoutSessions)
    .values({
      templateId,
      title: template.title,
      userId
    })
    .returning();

  let positionCounter = 0;

  for (const day of template.days) {
    for (const exercise of day.exercises) {
      const [sessionExercise] = await db
        .insert(workoutSessionExercises)
        .values({
          exerciseId: exercise.exerciseId,
          position: positionCounter,
          sessionId: session.id,
          titleSnapshot: exercise.name
        })
        .returning();

      const setRows = Array.from({ length: exercise.sets }, (_item, index) => ({
        sessionExerciseId: sessionExercise.id,
        setIndex: index,
        targetReps: exercise.reps
      }));

      await db.insert(workoutSessionSets).values(setRows);
      positionCounter += 1;
    }
  }

  return getWorkoutSession(userId, session.id);
}

export async function getWorkoutSession(userId: string, sessionId: string) {
  const db = getDb();
  const session = await db.query.workoutSessions.findFirst({
    where: and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId))
  });

  if (!session) {
    return null;
  }

  const sessionExercises = await db
    .select()
    .from(workoutSessionExercises)
    .where(eq(workoutSessionExercises.sessionId, session.id))
    .orderBy(workoutSessionExercises.position);
  const sessionExerciseIds = sessionExercises.map((item) => item.id);
  const sets = sessionExerciseIds.length
    ? await db
        .select()
        .from(workoutSessionSets)
        .where(inArray(workoutSessionSets.sessionExerciseId, sessionExerciseIds))
        .orderBy(workoutSessionSets.setIndex)
    : [];

  return {
    ...session,
    exercises: sessionExercises.map((exercise) => ({
      ...exercise,
      sets: sets.filter((item) => item.sessionExerciseId === exercise.id)
    }))
  };
}

export async function updateWorkoutSession(
  userId: string,
  sessionId: string,
  input: {
    completedAt?: string | null;
    notes?: string | null;
    sets: Array<{
      actualReps?: number | null;
      actualWeight?: string | null;
      completed?: boolean;
      id: string;
    }>;
  }
) {
  const db = getDb();
  const session = await getWorkoutSession(userId, sessionId);

  if (!session) {
    return null;
  }

  for (const set of input.sets) {
    await db
      .update(workoutSessionSets)
      .set({
        actualReps: set.actualReps ?? null,
        actualWeight: set.actualWeight ?? null,
        completed: set.completed ?? false,
        updatedAt: new Date()
      })
      .where(eq(workoutSessionSets.id, set.id));
  }

  await db
    .update(workoutSessions)
    .set({
      completedAt: input.completedAt ? new Date(input.completedAt) : null,
      notes: input.notes ?? null,
      updatedAt: new Date()
    })
    .where(eq(workoutSessions.id, sessionId));

  return getWorkoutSession(userId, sessionId);
}
