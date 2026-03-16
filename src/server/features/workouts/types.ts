export type WorkoutTemplateExerciseInput = {
  exerciseId: string;
  reps: string;
  restSeconds: number;
  sets: number;
};

export type WorkoutTemplateDayInput = {
  exercises: WorkoutTemplateExerciseInput[];
  title: string;
};

export type WorkoutTemplateInput = {
  days: WorkoutTemplateDayInput[];
  description?: string | null;
  source?: "ai" | "manual";
  title: string;
};
