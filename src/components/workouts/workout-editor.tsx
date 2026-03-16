"use client";

import { useEffect, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import PlayArrowRounded from "@mui/icons-material/PlayArrowRounded";
import type { ExerciseSummary } from "@/server/features/exercises/types";

type WorkoutDay = {
  exercises: Array<{
    exerciseId: string;
    id?: string;
    name?: string;
    reps: string;
    restSeconds: number;
    sets: number;
  }>;
  id?: string;
  title: string;
};

type WorkoutTemplate = {
  days: WorkoutDay[];
  description: string | null;
  id: string;
  title: string;
};

export function WorkoutEditor({ workoutId }: { workoutId: string }) {
  const [catalog, setCatalog] = useState<ExerciseSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [item, setItem] = useState<WorkoutTemplate | null>(null);
  const [startedSessionId, setStartedSessionId] = useState<string | null>(null);

  async function load() {
    const [workoutResponse, exercisesResponse] = await Promise.all([
      fetch(`/api/workouts/${workoutId}`, { cache: "no-store" }),
      fetch("/api/exercises", { cache: "no-store" })
    ]);
    const workoutPayload = await workoutResponse.json();
    const exercisesPayload = await exercisesResponse.json();

    if (!workoutResponse.ok) {
      throw new Error(workoutPayload.error ?? "Не удалось загрузить тренировку");
    }

    if (!exercisesResponse.ok) {
      throw new Error(exercisesPayload.error ?? "Не удалось загрузить каталог");
    }

    setItem(workoutPayload.item);
    setCatalog(exercisesPayload.items ?? []);
  }

  useEffect(() => {
    void load().catch((caughtError) => {
      setError(caughtError instanceof Error ? caughtError.message : "Неизвестная ошибка");
    });
  }, [workoutId]);

  function updateItem(nextItem: WorkoutTemplate) {
    setItem(nextItem);
  }

  function addDay() {
    if (!item) {
      return;
    }

    updateItem({
      ...item,
      days: [...item.days, { exercises: [], title: `День ${item.days.length + 1}` }]
    });
  }

  function addExercise(dayIndex: number) {
    if (!item || catalog.length === 0) {
      return;
    }

    const firstExercise = catalog[0];
    updateItem({
      ...item,
      days: item.days.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              exercises: [
                ...day.exercises,
                {
                  exerciseId: firstExercise.id,
                  reps: "8-12",
                  restSeconds: 90,
                  sets: 3
                }
              ]
            }
          : day
      )
    });
  }

  function removeExercise(dayIndex: number, exerciseIndex: number) {
    if (!item) {
      return;
    }

    updateItem({
      ...item,
      days: item.days.map((day, index) =>
        index === dayIndex
          ? {
              ...day,
              exercises: day.exercises.filter((_exercise, idx) => idx !== exerciseIndex)
            }
          : day
      )
    });
  }

  function save() {
    if (!item) {
      return;
    }

    startTransition(async () => {
      const response = await fetch(`/api/workouts/${workoutId}`, {
        body: JSON.stringify({
          days: item.days.map((day) => ({
            exercises: day.exercises.map((exercise) => ({
              exerciseId: exercise.exerciseId,
              reps: exercise.reps,
              restSeconds: Number(exercise.restSeconds),
              sets: Number(exercise.sets)
            })),
            title: day.title
          })),
          description: item.description,
          title: item.title
        }),
        headers: {
          "content-type": "application/json"
        },
        method: "PATCH"
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Не удалось сохранить тренировку");
        return;
      }

      setItem(payload.item);
      setError(null);
    });
  }

  function startSession() {
    startTransition(async () => {
      const response = await fetch(`/api/workouts/${workoutId}/start-session`, {
        method: "POST"
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Не удалось запустить тренировку");
        return;
      }

      setStartedSessionId(payload.item?.id ?? null);
    });
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  if (!item) {
    return <Alert severity="info">Загрузка тренировки...</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      {startedSessionId ? (
        <Alert severity="success">
          Сессия тренировки запущена. <a href={`/sessions/${startedSessionId}`}>Открыть выполнение</a>
        </Alert>
      ) : null}

      <Paper
        elevation={0}
        sx={{
          borderRadius: 4,
          border: "1px solid",
          borderColor: "divider",
          p: 3
        }}
      >
        <Stack spacing={2}>
          <TextField
            fullWidth
            label="Название тренировки"
            onChange={(event) => updateItem({ ...item, title: event.target.value })}
            value={item.title}
          />
          <TextField
            fullWidth
            label="Описание"
            multiline
            onChange={(event) =>
              updateItem({
                ...item,
                description: event.target.value
              })
            }
            rows={3}
            value={item.description ?? ""}
          />
        </Stack>
      </Paper>

      {item.days.map((day, dayIndex) => (
        <Paper
          key={day.id ?? `day-${dayIndex}`}
          elevation={0}
          sx={{
            borderRadius: 4,
            border: "1px solid",
            borderColor: "divider",
            p: 3
          }}
        >
          <Stack spacing={2}>
            <TextField
              fullWidth
              label={`Название дня ${dayIndex + 1}`}
              onChange={(event) =>
                updateItem({
                  ...item,
                  days: item.days.map((currentDay, index) =>
                    index === dayIndex ? { ...currentDay, title: event.target.value } : currentDay
                  )
                })
              }
              value={day.title}
            />
            {day.exercises.map((exercise, exerciseIndex) => (
              <Stack
                key={`${dayIndex}-${exerciseIndex}`}
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                alignItems={{ md: "center" }}
              >
                <TextField
                  fullWidth
                  label="Упражнение"
                  onChange={(event) =>
                    updateItem({
                      ...item,
                      days: item.days.map((currentDay, currentDayIndex) =>
                        currentDayIndex === dayIndex
                          ? {
                              ...currentDay,
                              exercises: currentDay.exercises.map((currentExercise, currentExerciseIndex) =>
                                currentExerciseIndex === exerciseIndex
                                  ? {
                                      ...currentExercise,
                                      exerciseId: event.target.value
                                    }
                                  : currentExercise
                              )
                            }
                          : currentDay
                      )
                    })
                  }
                  select
                  value={exercise.exerciseId}
                >
                  {catalog.map((option) => (
                    <MenuItem key={option.id} value={option.id}>
                      {option.name}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  label="Сеты"
                  onChange={(event) =>
                    updateItem({
                      ...item,
                      days: item.days.map((currentDay, currentDayIndex) =>
                        currentDayIndex === dayIndex
                          ? {
                              ...currentDay,
                              exercises: currentDay.exercises.map((currentExercise, currentExerciseIndex) =>
                                currentExerciseIndex === exerciseIndex
                                  ? {
                                      ...currentExercise,
                                      sets: Number(event.target.value)
                                    }
                                  : currentExercise
                              )
                            }
                          : currentDay
                      )
                    })
                  }
                  type="number"
                  value={exercise.sets}
                />
                <TextField
                  label="Повторы"
                  onChange={(event) =>
                    updateItem({
                      ...item,
                      days: item.days.map((currentDay, currentDayIndex) =>
                        currentDayIndex === dayIndex
                          ? {
                              ...currentDay,
                              exercises: currentDay.exercises.map((currentExercise, currentExerciseIndex) =>
                                currentExerciseIndex === exerciseIndex
                                  ? {
                                      ...currentExercise,
                                      reps: event.target.value
                                    }
                                  : currentExercise
                              )
                            }
                          : currentDay
                      )
                    })
                  }
                  value={exercise.reps}
                />
                <TextField
                  label="Отдых"
                  onChange={(event) =>
                    updateItem({
                      ...item,
                      days: item.days.map((currentDay, currentDayIndex) =>
                        currentDayIndex === dayIndex
                          ? {
                              ...currentDay,
                              exercises: currentDay.exercises.map((currentExercise, currentExerciseIndex) =>
                                currentExerciseIndex === exerciseIndex
                                  ? {
                                      ...currentExercise,
                                      restSeconds: Number(event.target.value)
                                    }
                                  : currentExercise
                              )
                            }
                          : currentDay
                      )
                    })
                  }
                  type="number"
                  value={exercise.restSeconds}
                />
                <IconButton onClick={() => removeExercise(dayIndex, exerciseIndex)}>
                  <DeleteOutlineRounded />
                </IconButton>
              </Stack>
            ))}
            <Button onClick={() => addExercise(dayIndex)} variant="outlined">
              Добавить упражнение
            </Button>
          </Stack>
        </Paper>
      ))}

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
        <Button onClick={addDay} variant="outlined">
          Добавить день
        </Button>
        <Button disabled={isPending} onClick={save} variant="contained">
          Сохранить
        </Button>
        <Button disabled={isPending} onClick={startSession} startIcon={<PlayArrowRounded />} variant="outlined">
          Запустить тренировку
        </Button>
      </Stack>
    </Stack>
  );
}
