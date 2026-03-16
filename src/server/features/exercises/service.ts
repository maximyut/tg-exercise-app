import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb } from "@/server/db/client";
import {
  exerciseMedia,
  exerciseMuscles,
  exercises,
  favoriteExercises
} from "@/server/db/schema";
import {
  buildExerciseLocalizationInputMap,
  ensureRussianLocalizations,
  localizeEquipmentName,
  localizeMuscleName,
  normalizeExerciseText,
  splitExerciseTechnique
} from "@/server/features/exercises/localization";
import { ACTIVE_EXERCISE_SOURCE } from "@/server/features/exercises/constants";
import type {
  ExerciseCatalogChunk,
  ExerciseCatalogDiscovery,
  ExerciseDetail,
  ExerciseSummary
} from "@/server/features/exercises/types";
import { isUuid } from "@/server/utils/is-uuid";
import type { ExerciseHierarchy } from "@/features/exercises/hierarchy";
import { buildExerciseHierarchy } from "@/features/exercises/hierarchy";

export const EXERCISE_CATALOG_CACHE_TAG = "exercise-catalog";
const EXERCISEDB_STATIC_MEDIA_BASE_URL = "https://static.exercisedb.dev";

type ExerciseCatalogScopeEntry = {
  hierarchy: ExerciseHierarchy;
  id: string;
  name: string;
  updatedAt: string | null;
};

type GroupedExerciseMuscles = {
  all: string[];
  localized: string[];
  primary: string[];
  primaryRaw: string[];
  secondary: string[];
  secondaryRaw: string[];
};

function pickExerciseName(
  exercise: typeof exercises.$inferSelect,
  localized: Map<string, { descriptionRu: string; nameRu: string }>
) {
  return (
    localized.get(exercise.id)?.nameRu ??
    normalizeExerciseText(exercise.nameRu) ??
    normalizeExerciseText(exercise.nameEn) ??
    "Без названия"
  );
}

function pickExerciseDescription(
  exercise: typeof exercises.$inferSelect,
  localized: Map<string, { descriptionRu: string; nameRu: string }>
) {
  return (
    localized.get(exercise.id)?.descriptionRu ??
    normalizeExerciseText(exercise.descriptionRu) ??
    normalizeExerciseText(exercise.descriptionEn) ??
    null
  );
}

function resolveExerciseDbMediaUrl(value: unknown) {
  const normalized = typeof value === "string" ? normalizeExerciseText(value) : null;

  if (!normalized) {
    return null;
  }

  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }

  return `${EXERCISEDB_STATIC_MEDIA_BASE_URL}/${normalized.replace(/^\/+/, "")}`;
}

function readExerciseSourceMedia(exercise: typeof exercises.$inferSelect) {
  const rawMetadata = exercise.metadata?.raw;

  if (!rawMetadata || typeof rawMetadata !== "object") {
    return {
      gifUrl: null,
      imageUrl: null,
      videoUrl: null
    };
  }

  const raw = rawMetadata as Record<string, unknown>;

  return {
    gifUrl: resolveExerciseDbMediaUrl(raw.gifUrl),
    imageUrl: resolveExerciseDbMediaUrl(raw.imageUrl),
    videoUrl: resolveExerciseDbMediaUrl(raw.videoUrl)
  };
}

function readExerciseBodyParts(exercise: typeof exercises.$inferSelect) {
  const rawBodyParts = exercise.metadata?.bodyParts;

  if (!Array.isArray(rawBodyParts)) {
    return [];
  }

  return rawBodyParts
    .map((item) => (typeof item === "string" ? normalizeExerciseText(item) : null))
    .filter((item): item is string => Boolean(item));
}

function groupMediaByExercise(rows: Array<typeof exerciseMedia.$inferSelect>) {
  const mediaByExercise = new Map<string, Array<typeof exerciseMedia.$inferSelect>>();

  for (const row of rows) {
    const current = mediaByExercise.get(row.exerciseId) ?? [];
    current.push(row);
    mediaByExercise.set(row.exerciseId, current);
  }

  return mediaByExercise;
}

function pickExerciseThumbnailUrl(
  exercise: typeof exercises.$inferSelect,
  mediaRows: Array<typeof exerciseMedia.$inferSelect>
) {
  const sourceMedia = readExerciseSourceMedia(exercise);

  if (sourceMedia.imageUrl) {
    return sourceMedia.imageUrl;
  }

  if (sourceMedia.gifUrl) {
    return sourceMedia.gifUrl;
  }

  const thumbnailMedia = mediaRows.find((item) => item.kind === "thumbnail");

  if (thumbnailMedia) {
    return thumbnailMedia.url;
  }

  return mediaRows.find((item) => item.kind !== "video")?.url ?? null;
}

function buildExerciseDetailMedia(
  exercise: typeof exercises.$inferSelect,
  mediaRows: Array<typeof exerciseMedia.$inferSelect>,
  fallbackAlt: string
) {
  const sourceMedia = readExerciseSourceMedia(exercise);
  const mediaByUrl = new Map<
    string,
    {
      alt: string | null;
      kind: string;
      sortOrder: number;
      url: string;
    }
  >();

  for (const item of mediaRows) {
    mediaByUrl.set(item.url, {
      alt: item.alt,
      kind: item.kind,
      sortOrder: item.sortOrder,
      url: item.url
    });
  }

  if (sourceMedia.videoUrl && !mediaByUrl.has(sourceMedia.videoUrl)) {
    mediaByUrl.set(sourceMedia.videoUrl, {
      alt: fallbackAlt,
      kind: "video",
      sortOrder: 5,
      url: sourceMedia.videoUrl
    });
  }

  if (sourceMedia.gifUrl && !mediaByUrl.has(sourceMedia.gifUrl)) {
    mediaByUrl.set(sourceMedia.gifUrl, {
      alt: fallbackAlt,
      kind: "gif",
      sortOrder: 10,
      url: sourceMedia.gifUrl
    });
  }

  if (sourceMedia.imageUrl && !mediaByUrl.has(sourceMedia.imageUrl)) {
    mediaByUrl.set(sourceMedia.imageUrl, {
      alt: fallbackAlt,
      kind: "thumbnail",
      sortOrder: 90,
      url: sourceMedia.imageUrl
    });
  }

  const orderedMedia = [...mediaByUrl.values()].sort((left, right) => left.sortOrder - right.sortOrder);
  const displayMedia = orderedMedia.some((item) => item.kind !== "thumbnail")
    ? orderedMedia.filter((item) => item.kind !== "thumbnail")
    : orderedMedia;

  return displayMedia.map((item) => ({
    alt: item.alt,
    kind: item.kind,
    url: item.url
  }));
}

function groupMusclesByExercise(rows: Array<typeof exerciseMuscles.$inferSelect>) {
  const musclesByExercise = new Map<string, GroupedExerciseMuscles>();

  for (const muscle of rows) {
    const current = musclesByExercise.get(muscle.exerciseId) ?? {
      all: [],
      localized: [],
      primary: [],
      primaryRaw: [],
      secondary: [],
      secondaryRaw: []
    };
    const localized = localizeMuscleName(muscle.muscleName);

    current.all.push(muscle.muscleName);
    current.localized.push(localized);

    if (muscle.role === "primary") {
      current.primary.push(localized);
      current.primaryRaw.push(muscle.muscleName);
    } else {
      current.secondary.push(localized);
      current.secondaryRaw.push(muscle.muscleName);
    }

    musclesByExercise.set(muscle.exerciseId, current);
  }

  return musclesByExercise;
}

function pickHierarchyMuscles(groupedMuscles: GroupedExerciseMuscles | undefined) {
  if (groupedMuscles?.primaryRaw.length) {
    return groupedMuscles.primaryRaw.map((muscle) => normalizeExerciseText(muscle) ?? muscle);
  }

  return groupedMuscles?.all.map((muscle) => normalizeExerciseText(muscle) ?? muscle) ?? [];
}

async function getFavoriteExerciseIds(userId: string | null, exerciseIds: string[]) {
  if (!userId || exerciseIds.length === 0) {
    return new Set<string>();
  }

  const db = getDb();
  const rows = await db
    .select({ exerciseId: favoriteExercises.exerciseId })
    .from(favoriteExercises)
    .where(
      and(
        eq(favoriteExercises.userId, userId),
        inArray(favoriteExercises.exerciseId, exerciseIds)
      )
    );

  return new Set(rows.map((row) => row.exerciseId));
}

function applyFavoriteFlags<T extends { id: string; isFavorite: boolean }>(
  items: T[],
  favoriteIds: Set<string>
) {
  return items.map((item) => {
    const isFavorite = favoriteIds.has(item.id);
    return item.isFavorite === isFavorite ? item : { ...item, isFavorite };
  });
}

function collectDiscoveryGroups(items: Array<{ hierarchy: ExerciseHierarchy }>) {
  const groups = new Map<
    string,
    {
      count: number;
      key: string;
      label: string;
      values: Map<
        string,
        {
          count: number;
          key: string;
          label: string;
        }
      >;
    }
  >();

  for (const item of items) {
    const seenGroups = new Set<string>();
    const seenValues = new Set<string>();

    for (const group of item.hierarchy.muscles) {
      const current = groups.get(group.key) ?? {
        count: 0,
        key: group.key,
        label: group.label,
        values: new Map()
      };

      if (!seenGroups.has(group.key)) {
        current.count += 1;
        seenGroups.add(group.key);
      }

      for (const value of group.values) {
        const currentValue = current.values.get(value.key) ?? {
          count: 0,
          key: value.key,
          label: value.label
        };
        const compositeKey = `${group.key}:${value.key}`;

        if (!seenValues.has(compositeKey)) {
          currentValue.count += 1;
          seenValues.add(compositeKey);
        }

        current.values.set(value.key, currentValue);
      }

      groups.set(group.key, current);
    }
  }

  return [...groups.values()]
    .map((group) => ({
      count: group.count,
      key: group.key,
      label: group.label,
      values: [...group.values.values()].sort(
        (left, right) => right.count - left.count || left.label.localeCompare(right.label, "ru")
      )
    }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "ru"));
}

function matchesMuscleScope(
  item: { hierarchy: ExerciseHierarchy },
  muscleGroupKey?: string | null,
  muscleValueKey?: string | null
) {
  if (!muscleGroupKey && !muscleValueKey) {
    return true;
  }

  return item.hierarchy.muscles.some((group) => {
    if (muscleGroupKey && group.key !== muscleGroupKey) {
      return false;
    }

    if (!muscleValueKey) {
      return true;
    }

    return group.values.some((value) => value.key === muscleValueKey);
  });
}

async function getAllActiveExerciseRowsAndMuscles() {
  const db = getDb();
  const rows = await db
    .select()
    .from(exercises)
    .where(eq(exercises.source, ACTIVE_EXERCISE_SOURCE))
    .orderBy(desc(exercises.updatedAt));
  const exerciseIds = rows.map((row) => row.id);
  const muscles = exerciseIds.length
    ? await db
        .select()
        .from(exerciseMuscles)
        .where(inArray(exerciseMuscles.exerciseId, exerciseIds))
    : [];

  return {
    muscles,
    rows
  };
}

async function getActiveExerciseRowsByIds(exerciseIds: string[]) {
  if (exerciseIds.length === 0) {
    return {
      muscles: [] as Array<typeof exerciseMuscles.$inferSelect>,
      rows: [] as Array<typeof exercises.$inferSelect>
    };
  }

  const db = getDb();
  const [rows, muscles] = await Promise.all([
    db.select().from(exercises).where(inArray(exercises.id, exerciseIds)),
    db.select().from(exerciseMuscles).where(inArray(exerciseMuscles.exerciseId, exerciseIds))
  ]);
  const rowById = new Map(rows.map((row) => [row.id, row]));

  return {
    muscles,
    rows: exerciseIds
      .map((exerciseId) => rowById.get(exerciseId))
      .filter((row): row is typeof exercises.$inferSelect => Boolean(row))
  };
}

async function mapExerciseRowsToSummaries(
  rows: Array<typeof exercises.$inferSelect>,
  muscles: Array<typeof exerciseMuscles.$inferSelect>,
  userId: string | null
) {
  const db = getDb();
  const exerciseIds = rows.map((row) => row.id);
  const [favoriteIds, media] = await Promise.all([
    getFavoriteExerciseIds(userId, exerciseIds),
    exerciseIds.length
      ? db
          .select()
          .from(exerciseMedia)
          .where(inArray(exerciseMedia.exerciseId, exerciseIds))
      : []
  ]);
  const localizationResult = await ensureRussianLocalizations(
    buildExerciseLocalizationInputMap(rows, muscles)
  );
  const musclesByExercise = groupMusclesByExercise(muscles);
  const mediaByExercise = groupMediaByExercise(media);

  return rows.map((exercise) => {
    const localizedBodyParts = readExerciseBodyParts(exercise);
    const localizedEquipment = exercise.equipment.map(localizeEquipmentName);
    const groupedMuscles = musclesByExercise.get(exercise.id);
    const localizedMuscles = groupedMuscles?.localized ?? [];

    return {
      description: pickExerciseDescription(exercise, localizationResult.localized),
      equipment: localizedEquipment,
      hierarchy: buildExerciseHierarchy({
        bodyParts: localizedBodyParts,
        equipment: localizedEquipment,
        muscles: pickHierarchyMuscles(groupedMuscles)
      }),
      id: exercise.id,
      isFavorite: favoriteIds.has(exercise.id),
      muscles: localizedMuscles,
      name: pickExerciseName(exercise, localizationResult.localized),
      publicId: exercise.sourceId,
      slug: exercise.slug,
      thumbnailUrl: pickExerciseThumbnailUrl(exercise, mediaByExercise.get(exercise.id) ?? [])
    };
  });
}

async function buildActiveExerciseCatalogScopeEntries() {
  const { muscles, rows } = await getAllActiveExerciseRowsAndMuscles();
  const musclesByExercise = groupMusclesByExercise(muscles);

  return rows
    .map<ExerciseCatalogScopeEntry>((exercise) => {
      const localizedBodyParts = readExerciseBodyParts(exercise);
      const localizedEquipment = exercise.equipment.map(localizeEquipmentName);
      const groupedMuscles = musclesByExercise.get(exercise.id);

      return {
        hierarchy: buildExerciseHierarchy({
          bodyParts: localizedBodyParts,
          equipment: localizedEquipment,
          muscles: pickHierarchyMuscles(groupedMuscles)
        }),
        id: exercise.id,
        name:
          normalizeExerciseText(exercise.nameRu) ??
          normalizeExerciseText(exercise.nameEn) ??
          exercise.slug,
        updatedAt: exercise.updatedAt?.toISOString() ?? null
      };
    })
    .sort((left, right) => left.name.localeCompare(right.name, "ru"));
}

const getCachedActiveExerciseCatalogScopeEntries = unstable_cache(
  async () => buildActiveExerciseCatalogScopeEntries(),
  ["exercise-catalog-scope-v3"],
  {
    tags: [EXERCISE_CATALOG_CACHE_TAG]
  }
);

export async function listExercises(input: {
  equipment?: string | null;
  muscle?: string | null;
  search?: string | null;
  userId?: string | null;
}): Promise<ExerciseSummary[]> {
  const db = getDb();
  const search = input.search?.trim();
  const rows = await db
    .select()
    .from(exercises)
    .where(
      search
        ? and(
            eq(exercises.source, ACTIVE_EXERCISE_SOURCE),
            or(
              ilike(exercises.nameRu, `%${search}%`),
              ilike(exercises.nameEn, `%${search}%`),
              ilike(exercises.descriptionRu, `%${search}%`),
              ilike(exercises.descriptionEn, `%${search}%`)
            )
          )
        : eq(exercises.source, ACTIVE_EXERCISE_SOURCE)
    )
    .orderBy(desc(exercises.updatedAt))
    .limit(240);

  const exerciseIds = rows.map((row) => row.id);
  const favoriteIds = await getFavoriteExerciseIds(input.userId ?? null, exerciseIds);
  const muscles = exerciseIds.length
    ? await db
        .select()
        .from(exerciseMuscles)
        .where(inArray(exerciseMuscles.exerciseId, exerciseIds))
    : [];
  const media = exerciseIds.length
    ? await db
        .select()
        .from(exerciseMedia)
        .where(inArray(exerciseMedia.exerciseId, exerciseIds))
    : [];
  const localizationResult = await ensureRussianLocalizations(
    buildExerciseLocalizationInputMap(rows, muscles)
  );
  const musclesByExercise = groupMusclesByExercise(muscles);
  const mediaByExercise = groupMediaByExercise(media);

  return rows
    .filter((exercise) => {
      const matchesEquipment =
        !input.equipment || exercise.equipment.includes(input.equipment.toLowerCase());
      const matchesMuscle =
        !input.muscle ||
        [
          ...(musclesByExercise.get(exercise.id)?.all ?? []),
          ...(musclesByExercise.get(exercise.id)?.localized ?? [])
        ].some((muscle) => muscle.toLowerCase().includes(input.muscle!.toLowerCase()));
      return matchesEquipment && matchesMuscle;
    })
    .map((exercise) => {
      const localizedBodyParts = readExerciseBodyParts(exercise);
      const localizedEquipment = exercise.equipment.map(localizeEquipmentName);
      const groupedMuscles = musclesByExercise.get(exercise.id);
      const localizedMuscles = groupedMuscles?.localized ?? [];

      return {
        description: pickExerciseDescription(exercise, localizationResult.localized),
        equipment: localizedEquipment,
        hierarchy: buildExerciseHierarchy({
          bodyParts: localizedBodyParts,
          equipment: localizedEquipment,
          muscles: pickHierarchyMuscles(groupedMuscles)
        }),
        id: exercise.id,
        isFavorite: favoriteIds.has(exercise.id),
        muscles: localizedMuscles,
        name: pickExerciseName(exercise, localizationResult.localized),
        publicId: exercise.sourceId,
        slug: exercise.slug,
        thumbnailUrl: pickExerciseThumbnailUrl(exercise, mediaByExercise.get(exercise.id) ?? [])
      };
    })
    .filter((exercise) => {
      if (!search) {
        return true;
      }

      const searchValue = search.toLowerCase();
      const haystack = [
        exercise.name,
        exercise.description ?? "",
        exercise.muscles.join(" "),
        exercise.equipment.join(" ")
      ].join(" ");

      return haystack.toLowerCase().includes(searchValue);
    });
}

const getCachedPublicExerciseCatalog = unstable_cache(
  async () => listExercises({ userId: null }),
  ["exercise-catalog-public-v6"],
  {
    tags: [EXERCISE_CATALOG_CACHE_TAG]
  }
);

export async function listCachedExercisesForUser(userId: string | null) {
  const items = await getCachedPublicExerciseCatalog();

  if (!userId || items.length === 0) {
    return items;
  }

  const favoriteIds = await getFavoriteExerciseIds(
    userId,
    items.map((item) => item.id)
  );

  return applyFavoriteFlags(items, favoriteIds);
}

export async function getExerciseCatalogDiscovery(): Promise<ExerciseCatalogDiscovery> {
  const items = await getCachedActiveExerciseCatalogScopeEntries();

  return {
    catalogUpdatedAt: items.reduce<string | null>((latest, item) => {
      if (!item.updatedAt) {
        return latest;
      }

      return !latest || item.updatedAt > latest ? item.updatedAt : latest;
    }, null),
    groups: collectDiscoveryGroups(items),
    totalExercises: items.length
  };
}

export async function loadExerciseCatalogChunk(input: {
  limit: number;
  muscleGroupKey?: string | null;
  muscleValueKey?: string | null;
  offset: number;
  userId?: string | null;
}): Promise<ExerciseCatalogChunk> {
  const items = await getCachedActiveExerciseCatalogScopeEntries();
  const filteredItems = items.filter((item) =>
    matchesMuscleScope(item, input.muscleGroupKey, input.muscleValueKey)
  );
  const safeOffset = Math.max(0, input.offset);
  const safeLimit = Math.max(1, input.limit);
  const total = filteredItems.length;
  const nextOffset = safeOffset + safeLimit < total ? safeOffset + safeLimit : null;
  const exerciseIds = filteredItems
    .slice(safeOffset, safeOffset + safeLimit)
    .map((item) => item.id);
  const { muscles, rows } = await getActiveExerciseRowsByIds(exerciseIds);
  const summaries = await mapExerciseRowsToSummaries(rows, muscles, input.userId ?? null);

  return {
    hasMore: nextOffset !== null,
    items: summaries,
    nextOffset,
    total
  };
}

export async function getExerciseById(
  exerciseId: string,
  userId: string | null = null
): Promise<ExerciseDetail | null> {
  const db = getDb();
  const exercise = await db.query.exercises.findFirst({
    where: isUuid(exerciseId)
      ? or(eq(exercises.id, exerciseId), eq(exercises.sourceId, exerciseId))
      : eq(exercises.sourceId, exerciseId)
  });

  if (!exercise) {
    return null;
  }

  const [muscles, media, favoriteIds] = await Promise.all([
    db.select().from(exerciseMuscles).where(eq(exerciseMuscles.exerciseId, exercise.id)),
    db
      .select()
      .from(exerciseMedia)
      .where(eq(exerciseMedia.exerciseId, exercise.id))
      .orderBy(exerciseMedia.sortOrder),
    getFavoriteExerciseIds(userId, [exercise.id])
  ]);
  const localizationResult = await ensureRussianLocalizations(
    buildExerciseLocalizationInputMap([exercise], muscles)
  );
  const groupedMuscles = groupMusclesByExercise(muscles).get(exercise.id) ?? {
    all: [],
    localized: [],
    primary: [],
    primaryRaw: [],
    secondary: [],
    secondaryRaw: []
  };
  const description = pickExerciseDescription(exercise, localizationResult.localized);
  const name = pickExerciseName(exercise, localizationResult.localized);
  const localizedBodyParts = readExerciseBodyParts(exercise);

  return {
    description,
    equipment: exercise.equipment.map(localizeEquipmentName),
    hierarchy: buildExerciseHierarchy({
      bodyParts: localizedBodyParts,
      equipment: exercise.equipment.map(localizeEquipmentName),
      muscles: pickHierarchyMuscles(groupedMuscles)
    }),
    id: exercise.id,
    isFavorite: favoriteIds.has(exercise.id),
    media: buildExerciseDetailMedia(exercise, media, name),
    muscles: groupedMuscles.localized,
    name,
    primaryMuscles: groupedMuscles.primary,
    publicId: exercise.sourceId,
    secondaryMuscles: groupedMuscles.secondary,
    slug: exercise.slug,
    technique: splitExerciseTechnique(description),
    thumbnailUrl: pickExerciseThumbnailUrl(exercise, media)
  };
}

const getCachedPublicExerciseDetail = unstable_cache(
  async (exerciseId: string) => getExerciseById(exerciseId, null),
  ["exercise-detail-public-v6"],
  {
    tags: [EXERCISE_CATALOG_CACHE_TAG]
  }
);

export async function getCachedExerciseByIdForUser(
  exerciseId: string,
  userId: string | null = null
) {
  const item = await getCachedPublicExerciseDetail(exerciseId);

  if (!item || !userId) {
    return item;
  }

  const favoriteIds = await getFavoriteExerciseIds(userId, [item.id]);
  return applyFavoriteFlags([item], favoriteIds)[0] ?? item;
}

export async function setExerciseFavorite(userId: string, exerciseId: string, isFavorite: boolean) {
  const db = getDb();

  if (isFavorite) {
    await db
      .insert(favoriteExercises)
      .values({
        exerciseId,
        userId
      })
      .onConflictDoNothing();
    return;
  }

  await db
    .delete(favoriteExercises)
    .where(and(eq(favoriteExercises.exerciseId, exerciseId), eq(favoriteExercises.userId, userId)));
}

export async function listFavoriteExercises(userId: string) {
  const db = getDb();
  const favorites = await db
    .select({ exerciseId: favoriteExercises.exerciseId })
    .from(favoriteExercises)
    .where(eq(favoriteExercises.userId, userId));

  if (favorites.length === 0) {
    return [];
  }

  const exerciseIds = favorites.map((favorite) => favorite.exerciseId);
  const rows = await db.select().from(exercises).where(inArray(exercises.id, exerciseIds));
  const muscles = await db
    .select()
    .from(exerciseMuscles)
    .where(inArray(exerciseMuscles.exerciseId, exerciseIds));
  const media = await db
    .select()
    .from(exerciseMedia)
    .where(inArray(exerciseMedia.exerciseId, exerciseIds));
  const favoriteIds = new Set(exerciseIds);
  const localizationResult = await ensureRussianLocalizations(
    buildExerciseLocalizationInputMap(rows, muscles)
  );
  const musclesByExercise = groupMusclesByExercise(muscles);
  const mediaByExercise = groupMediaByExercise(media);

  return rows.map((exercise) => ({
    description: pickExerciseDescription(exercise, localizationResult.localized),
    equipment: exercise.equipment.map(localizeEquipmentName),
    hierarchy: buildExerciseHierarchy({
      bodyParts: readExerciseBodyParts(exercise),
      equipment: exercise.equipment.map(localizeEquipmentName),
      muscles: pickHierarchyMuscles(musclesByExercise.get(exercise.id))
    }),
    id: exercise.id,
    isFavorite: favoriteIds.has(exercise.id),
    muscles: musclesByExercise.get(exercise.id)?.localized ?? [],
    name: pickExerciseName(exercise, localizationResult.localized),
    publicId: exercise.sourceId,
    slug: exercise.slug,
    thumbnailUrl: pickExerciseThumbnailUrl(exercise, mediaByExercise.get(exercise.id) ?? [])
  }));
}

export async function searchExercisesForAi(filters: {
  equipment: string[];
  limit?: number;
  muscles: string[];
}) {
  const db = getDb();
  const rows = await db
    .select()
    .from(exercises)
    .where(eq(exercises.source, ACTIVE_EXERCISE_SOURCE))
    .orderBy(desc(exercises.updatedAt))
    .limit(180);
  const limit = filters.limit ?? 24;
  const exerciseIds = rows.map((row) => row.id);
  const muscles = exerciseIds.length
    ? await db
        .select()
        .from(exerciseMuscles)
        .where(inArray(exerciseMuscles.exerciseId, exerciseIds))
    : [];
  const groupedMuscles = groupMusclesByExercise(muscles);
  const normalizedEquipmentFilters = filters.equipment.map((item) => item.trim().toLowerCase()).filter(Boolean);
  const normalizedMuscleFilters = filters.muscles.map((item) => item.trim().toLowerCase()).filter(Boolean);

  const exactMatches = rows.filter((exercise) => {
    const equipmentOk =
      normalizedEquipmentFilters.length === 0 ||
      normalizedEquipmentFilters.every((filterValue) =>
        exercise.equipment.some((equipment) => {
          const localized = localizeEquipmentName(equipment).toLowerCase();
          return equipment.includes(filterValue) || localized.includes(filterValue);
        })
      );
    const muscleOk =
      normalizedMuscleFilters.length === 0 ||
      normalizedMuscleFilters.some((filterValue) =>
        [
          ...(groupedMuscles.get(exercise.id)?.all ?? []),
          ...(groupedMuscles.get(exercise.id)?.localized ?? [])
        ].some((muscle) => muscle.toLowerCase().includes(filterValue))
      );

    return equipmentOk && muscleOk;
  });

  if (exactMatches.length > 0) {
    return exactMatches.slice(0, limit);
  }

  const equipmentOnlyMatches = rows.filter((exercise) =>
    normalizedEquipmentFilters.length === 0
      ? true
      : normalizedEquipmentFilters.every((filterValue) =>
          exercise.equipment.some((equipment) => {
            const localized = localizeEquipmentName(equipment).toLowerCase();
            return equipment.includes(filterValue) || localized.includes(filterValue);
          })
        )
  );

  return (equipmentOnlyMatches.length > 0 ? equipmentOnlyMatches : rows).slice(0, limit);
}

export async function countExercises() {
  const db = getDb();
  const [result] = await db
    .select({ count: sql<number>`count(*)` })
    .from(exercises)
    .where(eq(exercises.source, ACTIVE_EXERCISE_SOURCE));
  return Number(result?.count ?? 0);
}
