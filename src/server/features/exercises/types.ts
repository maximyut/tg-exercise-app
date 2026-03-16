import type { ExerciseHierarchy } from "@/features/exercises/hierarchy";

export type ExerciseSummary = {
  description: string | null;
  equipment: string[];
  hierarchy: ExerciseHierarchy;
  id: string;
  isFavorite: boolean;
  muscles: string[];
  name: string;
  publicId: string;
  slug: string;
  thumbnailUrl: string | null;
};

export type ExerciseDetail = ExerciseSummary & {
  media: Array<{
    alt: string | null;
    kind: string;
    url: string;
  }>;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  technique: string[];
};

export type ExerciseDiscoveryValue = {
  count: number;
  key: string;
  label: string;
};

export type ExerciseDiscoveryGroup = {
  count: number;
  key: string;
  label: string;
  values: ExerciseDiscoveryValue[];
};

export type ExerciseCatalogDiscovery = {
  catalogUpdatedAt: string | null;
  groups: ExerciseDiscoveryGroup[];
  totalExercises: number;
};

export type ExerciseCatalogChunk = {
  hasMore: boolean;
  items: ExerciseSummary[];
  nextOffset: number | null;
  total: number;
};
