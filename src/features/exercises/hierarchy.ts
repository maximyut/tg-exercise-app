export type ExerciseHierarchyValue = {
  key: string;
  label: string;
};

export type ExerciseHierarchyGroup = {
  key: string;
  label: string;
  values: ExerciseHierarchyValue[];
};

export type ExerciseHierarchy = {
  equipment: ExerciseHierarchyGroup[];
  muscles: ExerciseHierarchyGroup[];
};

function normalizeHierarchyKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function uniqueHierarchyValues(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function buildEquipmentHierarchy(equipment: string[]) {
  const values = uniqueHierarchyValues(equipment);

  if (values.length === 0) {
    return [];
  }

  return [
    {
      key: "equipment",
      label: "Снаряды",
      values: values
        .map((label) => ({
          key: normalizeHierarchyKey(label),
          label
        }))
        .sort((left, right) => left.label.localeCompare(right.label, "ru"))
    }
  ];
}

function buildMuscleHierarchy(bodyParts: string[], muscles: string[]) {
  const groupLabels = uniqueHierarchyValues(bodyParts);
  const values = uniqueHierarchyValues(muscles)
    .map((label) => ({
      key: normalizeHierarchyKey(label),
      label
    }))
    .sort((left, right) => left.label.localeCompare(right.label, "ru"));

  if (values.length === 0) {
    return [];
  }

  const groups = groupLabels.length > 0 ? groupLabels : ["Другое"];

  return groups.map((label) => ({
    key: normalizeHierarchyKey(label),
    label,
    values
  }));
}

export function buildExerciseHierarchy(input: {
  bodyParts: string[];
  equipment: string[];
  muscles: string[];
}): ExerciseHierarchy {
  return {
    equipment: buildEquipmentHierarchy(input.equipment),
    muscles: buildMuscleHierarchy(input.bodyParts, input.muscles)
  };
}
