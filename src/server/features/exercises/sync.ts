import { eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import {
  exerciseMedia,
  exerciseMuscles,
  exercises,
  favoriteExercises,
  workoutSessionExercises,
  workoutTemplateExercises
} from "@/server/db/schema";
import { getServerEnv } from "@/server/env";
import { ACTIVE_EXERCISE_SOURCE } from "@/server/features/exercises/constants";
import {
  normalizeExerciseDbBodyPartName,
  normalizeExerciseDbEquipmentName,
  normalizeExerciseDbMuscleName,
  normalizeExerciseText,
  warmRussianLocalizationCache
} from "@/server/features/exercises/localization";
import { slugify } from "@/server/utils/text";

const EXERCISEDB_SYNC_PAGE_SIZE = 25;
const EXERCISEDB_SYNC_CONCURRENCY = 2;
const EXERCISEDB_SYNC_MAX_RETRIES = 5;
const EXERCISEDB_SYNC_RETRY_DELAY_MS = 1500;
const MATCH_STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "for",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "using",
  "with",
  "в",
  "для",
  "и",
  "из",
  "на",
  "по",
  "с",
  "со"
]);

type ExerciseDbExercise = {
  bodyParts?: string[];
  equipments?: string[];
  exerciseId: string;
  gifUrl?: string | null;
  imageUrl?: string | null;
  instructions?: string[];
  name?: string | null;
  secondaryMuscles?: string[];
  targetMuscles?: string[];
  videoUrl?: string | null;
};

type ExerciseDbPage = {
  data?: ExerciseDbExercise[];
  metadata?: {
    totalExercises?: number;
  };
  success?: boolean;
};

type ExerciseDbPageResult = {
  items: ExerciseDbExercise[];
  totalExercises: number;
};

type ExerciseMatchCandidate = {
  equipmentSet: Set<string>;
  id: string;
  keys: string[];
  muscleSet: Set<string>;
  nameEnTokens: string[];
  nameRuTokens: string[];
};

function normalizeList(values: string[] | undefined, { lowercase = false } = {}) {
  return (values ?? [])
    .map((value) => normalizeExerciseText(value))
    .filter((value): value is string => Boolean(value))
    .map((value) => (lowercase ? value.toLowerCase() : value));
}

function uniqueList(values: string[]) {
  return [...new Set(values)];
}

function wait(milliseconds: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function parseRetryAfterMilliseconds(headerValue: string | null) {
  if (!headerValue) {
    return null;
  }

  const seconds = Number(headerValue);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const dateTimestamp = Date.parse(headerValue);

  if (Number.isNaN(dateTimestamp)) {
    return null;
  }

  return Math.max(0, dateTimestamp - Date.now());
}

async function mapWithConcurrency<T, TResult>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<TResult>
) {
  const results = new Array<TResult>(items.length);
  let cursor = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (true) {
        const currentIndex = cursor;
        cursor += 1;

        if (currentIndex >= items.length) {
          return;
        }

        results[currentIndex] = await worker(items[currentIndex]);
      }
    })
  );

  return results;
}

function normalizeInstruction(value: string) {
  return normalizeExerciseText(value.replace(/^step\s*:\s*\d+\s*/i, ""));
}

function buildDescriptionFromInstructions(instructions: string[] | undefined) {
  const normalized = (instructions ?? [])
    .map((instruction) => normalizeInstruction(instruction))
    .filter((instruction): instruction is string => Boolean(instruction));

  return normalized.length > 0 ? normalized.join(" ") : null;
}

function normalizeToken(token: string) {
  if (/^[a-z]+$/i.test(token) && token.length > 4 && token.endsWith("s")) {
    return token.slice(0, -1);
  }

  return token;
}

function tokenizeExerciseName(value: string | null | undefined) {
  const normalized = normalizeExerciseText(value);

  if (!normalized) {
    return [];
  }

  return slugify(normalized)
    .split("-")
    .map((token) => normalizeToken(token.trim()))
    .filter((token) => token.length > 0 && !MATCH_STOP_WORDS.has(token));
}

function buildExerciseMatchKeys(values: Array<string | null | undefined>) {
  const keys = new Set<string>();

  for (const value of values) {
    const tokens = tokenizeExerciseName(value);

    if (tokens.length === 0) {
      continue;
    }

    keys.add(tokens.join("-"));
    keys.add([...tokens].sort().join("-"));
  }

  return [...keys];
}

function buildSet(values: string[]) {
  return new Set(values.map((value) => value.toLowerCase()));
}

function calculateSetOverlap(left: Set<string>, right: Set<string>) {
  if (left.size === 0 || right.size === 0) {
    return 0;
  }

  let intersection = 0;

  for (const item of left) {
    if (right.has(item)) {
      intersection += 1;
    }
  }

  const union = new Set([...left, ...right]).size;
  return union === 0 ? 0 : intersection / union;
}

function buildExerciseMatchCandidate(
  exercise: typeof exercises.$inferSelect,
  musclesByExercise: Map<string, string[]>
): ExerciseMatchCandidate {
  return {
    equipmentSet: buildSet(exercise.equipment),
    id: exercise.id,
    keys: buildExerciseMatchKeys([exercise.nameEn, exercise.nameRu]),
    muscleSet: buildSet(musclesByExercise.get(exercise.id) ?? []),
    nameEnTokens: tokenizeExerciseName(exercise.nameEn),
    nameRuTokens: tokenizeExerciseName(exercise.nameRu)
  };
}

function selectExerciseReplacement(
  legacyCandidate: ExerciseMatchCandidate,
  activeCandidatesByKey: Map<string, ExerciseMatchCandidate[]>
) {
  const candidates = new Map<string, ExerciseMatchCandidate>();

  for (const key of legacyCandidate.keys) {
    for (const candidate of activeCandidatesByKey.get(key) ?? []) {
      candidates.set(candidate.id, candidate);
    }
  }

  if (candidates.size === 0) {
    return null;
  }

  if (candidates.size === 1) {
    return [...candidates.values()][0]!.id;
  }

  const legacyNameEnSet = buildSet(legacyCandidate.nameEnTokens);
  const legacyNameRuSet = buildSet(legacyCandidate.nameRuTokens);
  const rankedCandidates = [...candidates.values()]
    .map((candidate) => {
      const exactKeyMatch = candidate.keys.some((key) => legacyCandidate.keys.includes(key)) ? 2 : 0;
      const score =
        exactKeyMatch +
        calculateSetOverlap(legacyNameEnSet, buildSet(candidate.nameEnTokens)) * 3 +
        calculateSetOverlap(legacyNameRuSet, buildSet(candidate.nameRuTokens)) * 2 +
        calculateSetOverlap(legacyCandidate.equipmentSet, candidate.equipmentSet) +
        calculateSetOverlap(legacyCandidate.muscleSet, candidate.muscleSet) * 1.5;

      return {
        candidate,
        score
      };
    })
    .sort((left, right) => right.score - left.score);

  const [best, second] = rankedCandidates;

  if (!best || best.score < 2.5) {
    return null;
  }

  if (second && best.score < second.score + 0.35) {
    return null;
  }

  return best.candidate.id;
}

async function cleanupLegacyExerciseSources() {
  const db = getDb();
  const [legacyRows, activeRows] = await Promise.all([
    db.select().from(exercises).where(ne(exercises.source, ACTIVE_EXERCISE_SOURCE)),
    db.select().from(exercises).where(eq(exercises.source, ACTIVE_EXERCISE_SOURCE))
  ]);

  if (legacyRows.length === 0) {
    return {
      favoritesDeleted: 0,
      favoritesRemapped: 0,
      legacyDeleted: 0,
      legacyMatched: 0,
      legacyUnmatched: 0,
      sessionExercisesDeleted: 0,
      sessionExercisesRemapped: 0,
      templateExercisesDeleted: 0,
      templateExercisesRemapped: 0
    };
  }

  const exerciseIds = [...legacyRows, ...activeRows].map((exercise) => exercise.id);
  const muscles = exerciseIds.length
    ? await db
        .select()
        .from(exerciseMuscles)
        .where(inArray(exerciseMuscles.exerciseId, exerciseIds))
    : [];
  const musclesByExercise = new Map<string, string[]>();

  for (const muscle of muscles) {
    const current = musclesByExercise.get(muscle.exerciseId) ?? [];
    current.push(muscle.muscleName);
    musclesByExercise.set(muscle.exerciseId, current);
  }

  const activeCandidates = activeRows.map((exercise) =>
    buildExerciseMatchCandidate(exercise, musclesByExercise)
  );
  const activeCandidatesByKey = new Map<string, ExerciseMatchCandidate[]>();

  for (const candidate of activeCandidates) {
    for (const key of candidate.keys) {
      const current = activeCandidatesByKey.get(key) ?? [];
      current.push(candidate);
      activeCandidatesByKey.set(key, current);
    }
  }

  const matchedMappings = new Map<string, string>();
  const unmatchedLegacyIds: string[] = [];

  for (const legacyExercise of legacyRows) {
    const replacementId = selectExerciseReplacement(
      buildExerciseMatchCandidate(legacyExercise, musclesByExercise),
      activeCandidatesByKey
    );

    if (replacementId) {
      matchedMappings.set(legacyExercise.id, replacementId);
    } else {
      unmatchedLegacyIds.push(legacyExercise.id);
    }
  }

  let favoritesRemapped = 0;
  let favoritesDeleted = 0;
  let templateExercisesRemapped = 0;
  let templateExercisesDeleted = 0;
  let sessionExercisesRemapped = 0;
  let sessionExercisesDeleted = 0;

  const matchedLegacyIds = [...matchedMappings.keys()];

  if (matchedLegacyIds.length > 0) {
    const [favoriteRows, templateExerciseRows, sessionExerciseRows] = await Promise.all([
      db
        .select()
        .from(favoriteExercises)
        .where(inArray(favoriteExercises.exerciseId, matchedLegacyIds)),
      db
        .select()
        .from(workoutTemplateExercises)
        .where(inArray(workoutTemplateExercises.exerciseId, matchedLegacyIds)),
      db
        .select()
        .from(workoutSessionExercises)
        .where(inArray(workoutSessionExercises.exerciseId, matchedLegacyIds))
    ]);

    if (favoriteRows.length > 0) {
      await db
        .insert(favoriteExercises)
        .values(
          favoriteRows.map((favorite) => ({
            createdAt: favorite.createdAt,
            exerciseId: matchedMappings.get(favorite.exerciseId) ?? favorite.exerciseId,
            userId: favorite.userId
          }))
        )
        .onConflictDoNothing();
      await db
        .delete(favoriteExercises)
        .where(inArray(favoriteExercises.exerciseId, matchedLegacyIds));
      favoritesRemapped = favoriteRows.length;
    }

    for (const item of templateExerciseRows) {
      const replacementId = matchedMappings.get(item.exerciseId);

      if (!replacementId) {
        continue;
      }

      await db
        .update(workoutTemplateExercises)
        .set({
          exerciseId: replacementId,
          updatedAt: new Date()
        })
        .where(eq(workoutTemplateExercises.id, item.id));
    }

    for (const item of sessionExerciseRows) {
      const replacementId = matchedMappings.get(item.exerciseId);

      if (!replacementId) {
        continue;
      }

      await db
        .update(workoutSessionExercises)
        .set({
          exerciseId: replacementId,
          updatedAt: new Date()
        })
        .where(eq(workoutSessionExercises.id, item.id));
    }

    templateExercisesRemapped = templateExerciseRows.length;
    sessionExercisesRemapped = sessionExerciseRows.length;
  }

  if (unmatchedLegacyIds.length > 0) {
    const [deletedFavorites, deletedTemplateExercises, deletedSessionExercises] = await Promise.all([
      db
        .delete(favoriteExercises)
        .where(inArray(favoriteExercises.exerciseId, unmatchedLegacyIds))
        .returning({ exerciseId: favoriteExercises.exerciseId }),
      db
        .delete(workoutTemplateExercises)
        .where(inArray(workoutTemplateExercises.exerciseId, unmatchedLegacyIds))
        .returning({ id: workoutTemplateExercises.id }),
      db
        .delete(workoutSessionExercises)
        .where(inArray(workoutSessionExercises.exerciseId, unmatchedLegacyIds))
        .returning({ id: workoutSessionExercises.id })
    ]);

    favoritesDeleted = deletedFavorites.length;
    templateExercisesDeleted = deletedTemplateExercises.length;
    sessionExercisesDeleted = deletedSessionExercises.length;
  }

  const deletedLegacyRows = await db
    .delete(exercises)
    .where(ne(exercises.source, ACTIVE_EXERCISE_SOURCE))
    .returning({ id: exercises.id });

  return {
    favoritesDeleted,
    favoritesRemapped,
    legacyDeleted: deletedLegacyRows.length,
    legacyMatched: matchedMappings.size,
    legacyUnmatched: unmatchedLegacyIds.length,
    sessionExercisesDeleted,
    sessionExercisesRemapped,
    templateExercisesDeleted,
    templateExercisesRemapped
  };
}

async function upsertExercise(item: ExerciseDbExercise) {
  const db = getDb();
  const nameEn = normalizeExerciseText(item.name);
  const descriptionEn = buildDescriptionFromInstructions(item.instructions);
  const instructions = (item.instructions ?? [])
    .map((instruction) => normalizeInstruction(instruction))
    .filter((instruction): instruction is string => Boolean(instruction));
  const targetMuscles = uniqueList(
    normalizeList(item.targetMuscles).map(normalizeExerciseDbMuscleName)
  );
  const secondaryMuscles = uniqueList(
    normalizeList(item.secondaryMuscles).map(normalizeExerciseDbMuscleName)
  );
  const bodyParts = uniqueList(
    normalizeList(item.bodyParts).map(normalizeExerciseDbBodyPartName)
  );
  const equipment = uniqueList(
    normalizeList(item.equipments, { lowercase: true }).map(normalizeExerciseDbEquipmentName)
  );
  const baseName = nameEn ?? `exercise-${item.exerciseId}`;
  const [record] = await db
    .insert(exercises)
    .values({
      descriptionEn,
      equipment,
      metadata: {
        bodyParts,
        instructions,
        raw: item
      },
      nameEn,
      slug: `${slugify(baseName)}-${item.exerciseId}`,
      source: ACTIVE_EXERCISE_SOURCE,
      sourceId: item.exerciseId,
      sourceUpdatedAt: new Date()
    })
    .onConflictDoUpdate({
      set: {
        descriptionEn: descriptionEn ?? sql`${exercises.descriptionEn}`,
        equipment,
        metadata: {
          bodyParts,
          instructions,
          raw: item
        },
        nameEn: nameEn ?? sql`${exercises.nameEn}`,
        slug: `${slugify(baseName)}-${item.exerciseId}`,
        sourceUpdatedAt: new Date(),
        updatedAt: new Date()
      },
      target: [exercises.source, exercises.sourceId]
    })
    .returning();

  await db.delete(exerciseMuscles).where(eq(exerciseMuscles.exerciseId, record.id));
  await db.delete(exerciseMedia).where(eq(exerciseMedia.exerciseId, record.id));

  const muscles = [
    ...targetMuscles.map((muscleName) => ({
      muscleName,
      role: "primary" as const
    })),
    ...secondaryMuscles.map((muscleName) => ({
      muscleName,
      role: "secondary" as const
    }))
  ];

  if (muscles.length > 0) {
    await db.insert(exerciseMuscles).values(
      muscles.map((muscle) => ({
        exerciseId: record.id,
        muscleName: muscle.muscleName,
        role: muscle.role
      }))
    );
  }

  const gifUrl = normalizeExerciseText(item.gifUrl);

  if (gifUrl) {
    await db.insert(exerciseMedia).values({
      alt: baseName,
      exerciseId: record.id,
      kind: "gif",
      sortOrder: 0,
      url: gifUrl
    });
  }

  return record;
}

async function upsertExerciseBatch(items: ExerciseDbExercise[]) {
  for (const item of items) {
    await upsertExercise(item);
  }

  return items.length;
}

async function fetchExerciseDbPage(
  exerciseDbApiBaseUrl: string,
  offset: number,
  attempt = 0
): Promise<ExerciseDbPageResult> {
  const searchParams = new URLSearchParams({
    limit: String(EXERCISEDB_SYNC_PAGE_SIZE),
    offset: String(offset),
    sortBy: "exerciseId",
    sortOrder: "asc"
  });
  const response: Response = await fetch(`${exerciseDbApiBaseUrl}/exercises?${searchParams}`, {
    headers: {
      accept: "application/json"
    },
    next: { revalidate: 0 }
  });

  if (!response.ok) {
    if (
      (response.status === 429 || response.status >= 500) &&
      attempt < EXERCISEDB_SYNC_MAX_RETRIES
    ) {
      const retryAfter =
        parseRetryAfterMilliseconds(response.headers.get("retry-after")) ??
        EXERCISEDB_SYNC_RETRY_DELAY_MS * (attempt + 1);

      await wait(retryAfter);

      return fetchExerciseDbPage(exerciseDbApiBaseUrl, offset, attempt + 1);
    }

    throw new Error(`ExerciseDB sync failed with status ${response.status}`);
  }

  const payload: ExerciseDbPage = await response.json();

  if (!payload.success) {
    throw new Error("ExerciseDB sync returned an unsuccessful response");
  }

  const items = Array.isArray(payload.data) ? payload.data : [];

  return {
    items,
    totalExercises:
      typeof payload.metadata?.totalExercises === "number"
        ? payload.metadata.totalExercises
        : offset + items.length
  };
}

export async function syncExercisesFromExerciseDb() {
  const { exerciseDbApiBaseUrl } = getServerEnv();
  const firstPage = await fetchExerciseDbPage(exerciseDbApiBaseUrl, 0);
  let synced = 0;

  if (firstPage.items.length > 0) {
    synced += await upsertExerciseBatch(firstPage.items);
  }

  const remainingOffsets: number[] = [];

  for (
    let offset = firstPage.items.length;
    offset < firstPage.totalExercises;
    offset += EXERCISEDB_SYNC_PAGE_SIZE
  ) {
    remainingOffsets.push(offset);
  }

  const syncedPages = await mapWithConcurrency(
    remainingOffsets,
    EXERCISEDB_SYNC_CONCURRENCY,
    async (offset) => {
      const page = await fetchExerciseDbPage(exerciseDbApiBaseUrl, offset);

      if (page.items.length === 0) {
        return 0;
      }

      return upsertExerciseBatch(page.items);
    }
  );

  synced += syncedPages.reduce((total, count) => total + count, 0);

  const localization = await warmRussianLocalizationCache(36);
  const cleanup = await cleanupLegacyExerciseSources();

  return {
    cleanup,
    localized: localization.cached,
    localizationFallbackOnly: localization.fallbackOnly,
    localizationRemaining: localization.remaining,
    synced
  };
}
