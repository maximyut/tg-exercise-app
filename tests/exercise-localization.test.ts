import { describe, expect, it } from "vitest";
import {
  exerciseDbEquipmentNames,
  exerciseDbMuscleNames,
  localizeEquipmentName,
  localizeMuscleName,
  normalizeExerciseDbEquipmentName,
  normalizeExerciseDbMuscleName
} from "@/server/features/exercises/localization";

describe("exercise localization taxonomy", () => {
  it("covers every official ExerciseDB equipment with a localized label", () => {
    expect(exerciseDbEquipmentNames).toHaveLength(28);

    for (const equipment of exerciseDbEquipmentNames) {
      expect(localizeEquipmentName(equipment)).not.toBe(equipment);
    }
  });

  it("covers every official ExerciseDB muscle with a localized label", () => {
    expect(exerciseDbMuscleNames).toHaveLength(50);

    for (const muscle of exerciseDbMuscleNames) {
      expect(localizeMuscleName(muscle)).not.toBe(muscle);
    }
  });

  it("normalizes official values case-insensitively before localization", () => {
    expect(normalizeExerciseDbEquipmentName("DUMBBELL")).toBe("dumbbell");
    expect(normalizeExerciseDbMuscleName("Latissimus Dorsi")).toBe("latissimus dorsi");
    expect(localizeEquipmentName("DUMBBELL")).toBe("гантель");
    expect(localizeMuscleName("Latissimus Dorsi")).toBe("широчайшие мышцы спины");
  });
});
