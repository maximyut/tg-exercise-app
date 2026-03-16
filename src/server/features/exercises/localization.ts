import { desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/server/db/client";
import { exerciseMuscles, exercises } from "@/server/db/schema";
import { getServerEnv } from "@/server/env";
import { ACTIVE_EXERCISE_SOURCE } from "@/server/features/exercises/constants";
import { generateGeminiText } from "@/server/features/ai/gemini";

const GEMINI_MODEL = "gemini-2.5-flash-lite";
const LOCALIZATION_BATCH_SIZE = 12;
const LOCALIZATION_CONCURRENCY = 3;

const geminiExerciseLocalizationSchema = z.array(
  z.object({
    descriptionRu: z.string().trim().min(1).max(1200),
    id: z.string().trim().min(1),
    nameRu: z.string().trim().min(1).max(180)
  })
);

export const exerciseDbEquipmentNames = [
  "stepmill machine",
  "elliptical machine",
  "trap bar",
  "tire",
  "stationary bike",
  "wheel roller",
  "smith machine",
  "hammer",
  "skierg machine",
  "roller",
  "resistance band",
  "bosu ball",
  "weighted",
  "olympic barbell",
  "kettlebell",
  "upper body ergometer",
  "sled machine",
  "ez barbell",
  "dumbbell",
  "rope",
  "barbell",
  "band",
  "stability ball",
  "medicine ball",
  "assisted",
  "leverage machine",
  "cable",
  "body weight"
] as const;

export const exerciseDbBodyPartNames = [
  "neck",
  "lower arms",
  "shoulders",
  "cardio",
  "upper arms",
  "chest",
  "lower legs",
  "back",
  "upper legs",
  "waist"
] as const;

export const exerciseDbMuscleNames = [
  "shins",
  "hands",
  "sternocleidomastoid",
  "soleus",
  "inner thighs",
  "lower abs",
  "grip muscles",
  "abdominals",
  "wrist extensors",
  "wrist flexors",
  "latissimus dorsi",
  "upper chest",
  "rotator cuff",
  "wrists",
  "groin",
  "brachialis",
  "deltoids",
  "feet",
  "ankles",
  "trapezius",
  "rear deltoids",
  "chest",
  "quadriceps",
  "back",
  "core",
  "shoulders",
  "ankle stabilizers",
  "rhomboids",
  "obliques",
  "lower back",
  "hip flexors",
  "levator scapulae",
  "abductors",
  "serratus anterior",
  "traps",
  "forearms",
  "delts",
  "biceps",
  "upper back",
  "spine",
  "cardiovascular system",
  "triceps",
  "adductors",
  "hamstrings",
  "glutes",
  "pectorals",
  "calves",
  "lats",
  "quads",
  "abs"
] as const;

type ExerciseDbBodyPartName = (typeof exerciseDbBodyPartNames)[number];
type ExerciseDbEquipmentName = (typeof exerciseDbEquipmentNames)[number];
type ExerciseDbMuscleName = (typeof exerciseDbMuscleNames)[number];

const exerciseDbBodyPartNameLookup = new Map(
  exerciseDbBodyPartNames.map((name) => [name.toLowerCase(), name] as const)
);
const exerciseDbEquipmentNameLookup = new Map(
  exerciseDbEquipmentNames.map((name) => [name.toLowerCase(), name] as const)
);
const exerciseDbMuscleNameLookup = new Map(
  exerciseDbMuscleNames.map((name) => [name.toLowerCase(), name] as const)
);

const muscleNameMap: Record<ExerciseDbMuscleName, string> = {
  abductors: "отводящие мышцы бедра",
  abs: "пресс",
  abdominals: "мышцы живота",
  adductors: "приводящие мышцы бедра",
  "ankle stabilizers": "стабилизаторы голеностопа",
  ankles: "голеностоп",
  back: "спина",
  biceps: "бицепс",
  brachialis: "плечевая мышца",
  calves: "икры",
  "cardiovascular system": "сердечно-сосудистая система",
  chest: "грудь",
  core: "кор",
  deltoids: "дельты",
  delts: "дельты",
  feet: "стопы",
  forearms: "предплечья",
  glutes: "ягодицы",
  "grip muscles": "мышцы хвата",
  groin: "паховые мышцы",
  hamstrings: "задняя поверхность бедра",
  hands: "кисти",
  "hip flexors": "сгибатели бедра",
  "inner thighs": "внутренняя поверхность бедра",
  "latissimus dorsi": "широчайшие мышцы спины",
  lats: "широчайшие мышцы спины",
  "levator scapulae": "мышца, поднимающая лопатку",
  "lower abs": "нижний пресс",
  "lower back": "поясница",
  obliques: "косые мышцы живота",
  pectorals: "грудные мышцы",
  quadriceps: "квадрицепс",
  quads: "квадрицепс",
  "rear deltoids": "задние дельты",
  rhomboids: "ромбовидные мышцы",
  "rotator cuff": "вращательная манжета плеча",
  "serratus anterior": "передняя зубчатая мышца",
  shins: "передняя поверхность голени",
  shoulders: "плечи",
  soleus: "камбаловидная мышца",
  spine: "мышцы позвоночника",
  sternocleidomastoid: "грудино-ключично-сосцевидная мышца",
  trapezius: "трапеция",
  traps: "трапеция",
  triceps: "трицепс",
  "upper back": "верх спины",
  "upper chest": "верх груди",
  wrists: "запястья",
  "wrist extensors": "разгибатели запястья",
  "wrist flexors": "сгибатели запястья"
};

const bodyPartNameMap: Record<ExerciseDbBodyPartName, string> = {
  back: "Спина",
  cardio: "Кардио",
  chest: "Грудь",
  "lower arms": "Предплечья",
  "lower legs": "Голени",
  neck: "Шея",
  shoulders: "Плечи",
  "upper arms": "Верх рук",
  "upper legs": "Бедра",
  waist: "Талия"
};

const equipmentNameMap: Record<ExerciseDbEquipmentName, string> = {
  assisted: "тренажер с поддержкой",
  band: "лента",
  barbell: "штанга",
  "body weight": "вес собственного тела",
  "bosu ball": "BOSU",
  cable: "кроссовер",
  dumbbell: "гантель",
  "elliptical machine": "эллиптический тренажер",
  "ez barbell": "EZ-гриф",
  hammer: "молот",
  kettlebell: "гиря",
  "leverage machine": "рычажный тренажер",
  "medicine ball": "медбол",
  "olympic barbell": "олимпийский гриф",
  "resistance band": "эспандер",
  roller: "роллер",
  rope: "канат",
  "skierg machine": "SkiErg",
  "sled machine": "сани",
  "smith machine": "тренажер Смита",
  "stability ball": "фитбол",
  "stationary bike": "велотренажер",
  "stepmill machine": "степпер",
  tire: "покрышка",
  "trap bar": "трэп-гриф",
  "upper body ergometer": "тренажер для рук",
  weighted: "дополнительный вес",
  "wheel roller": "ролик для пресса"
};

const fallbackNameReplacements: Array<[RegExp, string]> = [
  [/\bbench press\b/gi, "жим лежа"],
  [/\bchest press\b/gi, "жим на грудь"],
  [/\bshoulder press\b/gi, "жим над головой"],
  [/\bleg press\b/gi, "жим ногами"],
  [/\blat pulldown\b/gi, "тяга верхнего блока"],
  [/\bpull[- ]?down\b/gi, "тяга верхнего блока"],
  [/\bromanian deadlift\b/gi, "румынская тяга"],
  [/\bdeadlift\b/gi, "становая тяга"],
  [/\bhip thrust\b/gi, "ягодичный мост"],
  [/\bpush[- ]?ups?\b/gi, "отжимания"],
  [/\bpull[- ]?ups?\b/gi, "подтягивания"],
  [/\bpreacher curl\b/gi, "сгибание рук на скамье Скотта"],
  [/\btriceps extensions?\b/gi, "разгибание рук на трицепс"],
  [/\btricep extensions?\b/gi, "разгибание рук на трицепс"],
  [/\bbiceps curls?\b/gi, "сгибание рук на бицепс"],
  [/\bbicep curl\b/gi, "сгибание руки на бицепс"],
  [/\bcable flye?\b/gi, "разведения в кроссовере"],
  [/\blateral raises?\b/gi, "подъемы через стороны"],
  [/\blateral raise\b/gi, "подъем через стороны"],
  [/\bside lateral\b/gi, "через стороны"],
  [/\bexternal rotation\b/gi, "наружная ротация плеча"],
  [/\binternal rotation\b/gi, "внутренняя ротация плеча"],
  [/\bcalf raises?\b/gi, "подъемы на носки"],
  [/\bcalf raise\b/gi, "подъем на носки"],
  [/\bcrunch(?:es)?\b/gi, "скручивания"],
  [/\bplank\b/gi, "планка"],
  [/\bshrug(?:s)?\b/gi, "шраги"],
  [/\brow(?:s|ing)?\b/gi, "тяга"],
  [/\bcurl(?:s)?\b/gi, "сгибания"],
  [/\bextension(?:s)?\b/gi, "разгибания"],
  [/\braise(?:s)?\b/gi, "подъемы"],
  [/\bsquat(?:s)?\b/gi, "приседания"],
  [/\blunge(?:s)?\b/gi, "выпады"],
  [/\bstretch\b/gi, "растяжка"],
  [/\bflye?\b/gi, "разведения"],
  [/\bclose grip\b/gi, "узким хватом"],
  [/\bwide grip\b/gi, "широким хватом"],
  [/\bneutral grip\b/gi, "нейтральным хватом"],
  [/\bsingle arm\b/gi, "одной рукой"],
  [/\bone arm\b/gi, "одной рукой"],
  [/\b1-arm\b/gi, "одной рукой"],
  [/\bsingle leg\b/gi, "на одной ноге"],
  [/\bseated\b/gi, "сидя"],
  [/\bstanding\b/gi, "стоя"],
  [/\blying\b/gi, "лежа"],
  [/\bbent over\b/gi, "в наклоне"],
  [/\bincline\b/gi, "на наклонной скамье"],
  [/\bdecline\b/gi, "на отрицательной скамье"],
  [/\bbarbell\b/gi, "со штангой"],
  [/\bdumbbells?\b/gi, "с гантелями"],
  [/\bcable\b/gi, "в кроссовере"],
  [/\bmachine\b/gi, "в тренажере"],
  [/\bsmith\b/gi, "в Смите"],
  [/\bkettlebell\b/gi, "с гирей"],
  [/\bband\b/gi, "с резинкой"],
  [/\bbench\b/gi, "на скамье"],
  [/\bfloor\b/gi, "на полу"]
];

type ExerciseLocalizationInput = {
  descriptionEn: string | null;
  descriptionRu: string | null;
  equipment: string[];
  id: string;
  nameEn: string | null;
  nameRu: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
};

type LocalizedExercise = {
  descriptionRu: string;
  id: string;
  nameRu: string;
  source: "ai" | "fallback";
};

type EnsureRussianLocalizationsResult = {
  cached: number;
  fallbackOnly: number;
  localized: Map<string, Pick<LocalizedExercise, "descriptionRu" | "nameRu">>;
};

function chunkArray<T>(items: T[], size: number) {
  const chunks: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }

  return chunks;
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

function joinRussianList(items: string[]) {
  if (items.length === 0) {
    return "";
  }

  if (items.length === 1) {
    return items[0];
  }

  if (items.length === 2) {
    return `${items[0]} и ${items[1]}`;
  }

  return `${items.slice(0, -1).join(", ")} и ${items.at(-1)}`;
}

function cleanupGeneratedText(value: string | null | undefined) {
  const normalized = value?.replace(/\s+/g, " ").trim() ?? "";
  return normalized.length > 0 ? normalized : null;
}

function needsLocalization(input: ExerciseLocalizationInput) {
  return !cleanupGeneratedText(input.nameRu) || !cleanupGeneratedText(input.descriptionRu);
}

function extractJsonArray(text: string) {
  const sanitized = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(sanitized);
  } catch {
    const start = sanitized.indexOf("[");
    const end = sanitized.lastIndexOf("]");

    if (start >= 0 && end > start) {
      return JSON.parse(sanitized.slice(start, end + 1));
    }
  }

  throw new Error("Gemini returned invalid JSON for exercise localization");
}

function buildFallbackRussianName(nameEn: string | null) {
  const rawName = cleanupGeneratedText(nameEn) ?? "Упражнение";
  let localized = rawName;

  for (const [pattern, replacement] of fallbackNameReplacements) {
    localized = localized.replace(pattern, replacement);
  }

  localized = localized
    .replace(/\b(using|with|and|the|to|for|from|on)\b/gi, " ")
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();

  const [firstCharacter = "", ...rest] = localized;
  return `${firstCharacter.toUpperCase()}${rest.join("")}`;
}

function buildFallbackRussianDescription(input: ExerciseLocalizationInput) {
  const localizedMuscles = input.primaryMuscles
    .map(localizeMuscleName)
    .filter(Boolean)
    .slice(0, 2);
  const localizedEquipment = input.equipment
    .map(localizeEquipmentName)
    .filter(Boolean)
    .slice(0, 2);
  const englishName = cleanupGeneratedText(input.nameEn)?.toLowerCase() ?? "";
  const intro = localizedMuscles.length
    ? `Основной акцент упражнения приходится на ${joinRussianList(localizedMuscles)}.`
    : "Сохраняй ровное положение корпуса и контролируй каждую фазу движения.";
  const equipmentHint = localizedEquipment.length
    ? `Подойдет такое оборудование: ${joinRussianList(localizedEquipment)}. Подбирай нагрузку так, чтобы последние повторения оставались техничными.`
    : "Подбирай нагрузку так, чтобы последние повторения оставались техничными.";

  let techniqueHint =
    "Двигайся без рывков, выдерживай комфортную амплитуду и плавно возвращайся в исходное положение.";

  if (/(press|push|dip|жим)/i.test(englishName)) {
    techniqueHint = "Стабилизируй лопатки, не перегибай поясницу и выжимай вес без инерции.";
  } else if (/(row|pull|pulldown|тяга)/i.test(englishName)) {
    techniqueHint = "Начинай движение за счет целевых мышц спины, не поднимай плечи к ушам и контролируй возврат.";
  } else if (/(squat|lunge|leg press|присед|выпад)/i.test(englishName)) {
    techniqueHint = "Следи за устойчивой опорой стоп, направлением коленей и нейтральным положением корпуса.";
  } else if (/(curl|extension|raise|сгиб|разгиб|подъем)/i.test(englishName)) {
    techniqueHint = "Фиксируй локти или плечи в стабильном положении и не помогай себе корпусом.";
  }

  return [intro, equipmentHint, techniqueHint].join(" ");
}

async function requestGeminiLocalizations(batch: ExerciseLocalizationInput[]) {
  const { geminiApiKey } = getServerEnv();

  if (!geminiApiKey) {
    return null;
  }

  const prompt = [
    "Ты редактор каталога фитнес-упражнений.",
    "Верни только JSON-массив без markdown.",
    'Для каждого элемента верни поля "id", "nameRu" и "descriptionRu".',
    "nameRu: естественное и короткое название упражнения на русском.",
    "descriptionRu: 2-4 предложения о технике выполнения на русском, без маркированных списков и без рекламного стиля.",
    "Если английское описание пустое, составь краткое описание техники по названию, мышцам и оборудованию.",
    "Не меняй id и не выдумывай другое упражнение.",
    `Элементы: ${JSON.stringify(
      batch.map((item) => ({
        descriptionEn: cleanupGeneratedText(item.descriptionEn),
        equipment: item.equipment.map(localizeEquipmentName),
        id: item.id,
        nameEn: cleanupGeneratedText(item.nameEn),
        primaryMuscles: item.primaryMuscles.map(localizeMuscleName),
        secondaryMuscles: item.secondaryMuscles.map(localizeMuscleName)
      }))
    )}`
  ].join("\n");

  const text = await generateGeminiText({
    apiKey: geminiApiKey,
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2
    },
    model: GEMINI_MODEL,
    prompt
  });

  const parsed = geminiExerciseLocalizationSchema.parse(extractJsonArray(text));
  return new Map(
    parsed
      .map((item) => {
        const nameRu = cleanupGeneratedText(item.nameRu);
        const descriptionRu = cleanupGeneratedText(item.descriptionRu);

        if (!nameRu || !descriptionRu) {
          return null;
        }

        return [
          item.id,
          {
            descriptionRu,
            id: item.id,
            nameRu
          }
        ] as const;
      })
      .filter((item): item is readonly [string, { descriptionRu: string; id: string; nameRu: string }] => Boolean(item))
  );
}

async function localizeBatch(batch: ExerciseLocalizationInput[]) {
  try {
    const geminiTranslations = await requestGeminiLocalizations(batch);

    return batch.map<LocalizedExercise>((item) => {
      const geminiTranslation = geminiTranslations?.get(item.id);

      if (geminiTranslation) {
        return {
          descriptionRu: geminiTranslation.descriptionRu,
          id: item.id,
          nameRu: geminiTranslation.nameRu,
          source: "ai"
        };
      }

      return {
        descriptionRu: buildFallbackRussianDescription(item),
        id: item.id,
        nameRu: buildFallbackRussianName(item.nameEn),
        source: "fallback"
      };
    });
  } catch (error) {
    console.error("[exercise-localization]", error);

    return batch.map<LocalizedExercise>((item) => ({
      descriptionRu: buildFallbackRussianDescription(item),
      id: item.id,
      nameRu: buildFallbackRussianName(item.nameEn),
      source: "fallback"
    }));
  }
}

async function persistAiTranslations(
  inputs: ExerciseLocalizationInput[],
  localizedItems: LocalizedExercise[]
) {
  const db = getDb();
  const inputById = new Map(inputs.map((item) => [item.id, item]));
  const aiItems = localizedItems.filter((item) => item.source === "ai");

  await Promise.all(
    aiItems.map(async (item) => {
      const current = inputById.get(item.id);

      if (!current) {
        return;
      }

      const nextNameRu = cleanupGeneratedText(current.nameRu) ?? item.nameRu;
      const nextDescriptionRu = cleanupGeneratedText(current.descriptionRu) ?? item.descriptionRu;

      if (
        nextNameRu === cleanupGeneratedText(current.nameRu) &&
        nextDescriptionRu === cleanupGeneratedText(current.descriptionRu)
      ) {
        return;
      }

      await db
        .update(exercises)
        .set({
          descriptionRu: nextDescriptionRu,
          nameRu: nextNameRu,
          updatedAt: new Date()
        })
        .where(eq(exercises.id, item.id));
    })
  );

  return aiItems.length;
}

function buildLocalizationInput(
  exercise: typeof exercises.$inferSelect,
  muscleMap: Map<string, { primary: string[]; secondary: string[] }>
) {
  const muscles = muscleMap.get(exercise.id) ?? { primary: [], secondary: [] };

  return {
    descriptionEn: cleanupGeneratedText(exercise.descriptionEn),
    descriptionRu: cleanupGeneratedText(exercise.descriptionRu),
    equipment: exercise.equipment,
    id: exercise.id,
    nameEn: cleanupGeneratedText(exercise.nameEn),
    nameRu: cleanupGeneratedText(exercise.nameRu),
    primaryMuscles: muscles.primary,
    secondaryMuscles: muscles.secondary
  };
}

export function normalizeExerciseText(value: string | null | undefined) {
  return cleanupGeneratedText(value);
}

function getCanonicalExerciseDbMuscleName(name: string) {
  const normalized = normalizeExerciseText(name)?.toLowerCase();
  return normalized ? exerciseDbMuscleNameLookup.get(normalized) ?? normalized : null;
}

function getCanonicalExerciseDbBodyPartName(name: string) {
  const normalized = normalizeExerciseText(name)?.toLowerCase();
  return normalized ? exerciseDbBodyPartNameLookup.get(normalized) ?? normalized : null;
}

function getCanonicalExerciseDbEquipmentName(name: string) {
  const normalized = normalizeExerciseText(name)?.toLowerCase();
  return normalized ? exerciseDbEquipmentNameLookup.get(normalized) ?? normalized : null;
}

export function normalizeExerciseDbMuscleName(name: string) {
  return getCanonicalExerciseDbMuscleName(name) ?? name;
}

export function normalizeExerciseDbBodyPartName(name: string) {
  return getCanonicalExerciseDbBodyPartName(name) ?? name;
}

export function normalizeExerciseDbEquipmentName(name: string) {
  return getCanonicalExerciseDbEquipmentName(name) ?? name;
}

export function localizeMuscleName(name: string) {
  const canonical = getCanonicalExerciseDbMuscleName(name);

  if (!canonical) {
    return name;
  }

  return canonical in muscleNameMap
    ? muscleNameMap[canonical as ExerciseDbMuscleName]
    : canonical;
}

export function localizeBodyPartName(name: string) {
  const canonical = getCanonicalExerciseDbBodyPartName(name);

  if (!canonical) {
    return name;
  }

  return canonical in bodyPartNameMap
    ? bodyPartNameMap[canonical as ExerciseDbBodyPartName]
    : canonical;
}

export function localizeEquipmentName(name: string) {
  const canonical = getCanonicalExerciseDbEquipmentName(name);

  if (!canonical) {
    return name;
  }

  return canonical in equipmentNameMap
    ? equipmentNameMap[canonical as ExerciseDbEquipmentName]
    : canonical;
}

export function splitExerciseTechnique(value: string | null | undefined) {
  const description = cleanupGeneratedText(value);

  if (!description) {
    return [];
  }

  return description
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4);
}

export async function ensureRussianLocalizations(
  inputs: ExerciseLocalizationInput[]
): Promise<EnsureRussianLocalizationsResult> {
  const missingInputs = inputs.filter(needsLocalization);

  if (missingInputs.length === 0) {
    return {
      cached: 0,
      fallbackOnly: 0,
      localized: new Map()
    };
  }

  const chunks = chunkArray(missingInputs, LOCALIZATION_BATCH_SIZE);
  const localizedChunks = await mapWithConcurrency(chunks, LOCALIZATION_CONCURRENCY, localizeBatch);
  const localizedItems = localizedChunks.flat();
  const cached = await persistAiTranslations(missingInputs, localizedItems);

  return {
    cached,
    fallbackOnly: localizedItems.filter((item) => item.source === "fallback").length,
    localized: new Map(
      localizedItems.map((item) => [
        item.id,
        {
          descriptionRu: item.descriptionRu,
          nameRu: item.nameRu
        }
      ])
    )
  };
}

export async function warmRussianLocalizationCache(limit = 72) {
  const db = getDb();
  const rows = await db
    .select()
    .from(exercises)
    .where(eq(exercises.source, ACTIVE_EXERCISE_SOURCE))
    .orderBy(desc(exercises.updatedAt))
    .limit(limit * 3);
  const missingRows = rows
    .filter(
      (row) => !cleanupGeneratedText(row.nameRu) || !cleanupGeneratedText(row.descriptionRu)
    )
    .slice(0, limit);

  if (missingRows.length === 0) {
    return {
      cached: 0,
      fallbackOnly: 0,
      inspected: 0,
      remaining: 0
    };
  }

  const exerciseIds = missingRows.map((row) => row.id);
  const muscles = await db
    .select()
    .from(exerciseMuscles)
    .where(inArray(exerciseMuscles.exerciseId, exerciseIds));
  const muscleMap = new Map<string, { primary: string[]; secondary: string[] }>();

  for (const muscle of muscles) {
    const current = muscleMap.get(muscle.exerciseId) ?? { primary: [], secondary: [] };

    if (muscle.role === "primary") {
      current.primary.push(muscle.muscleName);
    } else {
      current.secondary.push(muscle.muscleName);
    }

    muscleMap.set(muscle.exerciseId, current);
  }

  const result = await ensureRussianLocalizations(
    missingRows.map((exercise) => buildLocalizationInput(exercise, muscleMap))
  );

  const [remaining] = await db
    .select({
      count: sql<number>`count(*)`
    })
    .from(exercises)
    .where(
      sql`${exercises.source} = ${ACTIVE_EXERCISE_SOURCE} and (coalesce(nullif(btrim(${exercises.nameRu}), ''), '') = '' or coalesce(nullif(btrim(${exercises.descriptionRu}), ''), '') = '')`
    );

  return {
    cached: result.cached,
    fallbackOnly: result.fallbackOnly,
    inspected: missingRows.length,
    remaining: Number(remaining?.count ?? 0)
  };
}

export function buildExerciseLocalizationInputMap(
  exerciseRows: Array<typeof exercises.$inferSelect>,
  muscles: Array<typeof exerciseMuscles.$inferSelect>
) {
  const muscleMap = new Map<string, { primary: string[]; secondary: string[] }>();

  for (const muscle of muscles) {
    const current = muscleMap.get(muscle.exerciseId) ?? { primary: [], secondary: [] };

    if (muscle.role === "primary") {
      current.primary.push(muscle.muscleName);
    } else {
      current.secondary.push(muscle.muscleName);
    }

    muscleMap.set(muscle.exerciseId, current);
  }

  return exerciseRows.map((exercise) => buildLocalizationInput(exercise, muscleMap));
}
