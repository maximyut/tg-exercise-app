"use client";

import { useEffect, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

type Session = {
  completedAt: string | null;
  exercises: Array<{
    id: string;
    sets: Array<{
      actualReps: number | null;
      actualWeight: string | null;
      completed: boolean;
      id: string;
      targetReps: string | null;
    }>;
    titleSnapshot: string;
  }>;
  id: string;
  notes: string | null;
  title: string;
};

export function SessionRunner({ sessionId }: { sessionId: string }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [session, setSession] = useState<Session | null>(null);

  async function loadSession() {
    const response = await fetch(`/api/sessions/${sessionId}`, { cache: "no-store" });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error ?? "Не удалось загрузить сессию");
    }

    setSession(payload.item);
  }

  useEffect(() => {
    void loadSession().catch((caughtError) => {
      setError(caughtError instanceof Error ? caughtError.message : "Неизвестная ошибка");
    });
  }, [sessionId]);

  function save(complete = false) {
    if (!session) {
      return;
    }

    startTransition(async () => {
      const response = await fetch(`/api/sessions/${sessionId}`, {
        body: JSON.stringify({
          completedAt: complete ? new Date().toISOString() : session.completedAt,
          notes: session.notes,
          sets: session.exercises.flatMap((exercise) =>
            exercise.sets.map((set) => ({
              actualReps: set.actualReps,
              actualWeight: set.actualWeight,
              completed: set.completed,
              id: set.id
            }))
          )
        }),
        headers: {
          "content-type": "application/json"
        },
        method: "PATCH"
      });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload.error ?? "Не удалось сохранить прогресс");
        return;
      }

      setSession(payload.item);
    });
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  if (!session) {
    return <Alert severity="info">Загрузка сессии...</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <Paper
        elevation={0}
        sx={{
          borderRadius: 4,
          border: "1px solid",
          borderColor: "divider",
          p: 3
        }}
      >
        <Stack spacing={1.5}>
          <Typography variant="h3">{session.title}</Typography>
          <TextField
            fullWidth
            label="Заметки"
            multiline
            onChange={(event) => setSession({ ...session, notes: event.target.value })}
            rows={3}
            value={session.notes ?? ""}
          />
        </Stack>
      </Paper>

      {session.exercises.map((exercise, exerciseIndex) => (
        <Paper
          key={exercise.id}
          elevation={0}
          sx={{
            borderRadius: 4,
            border: "1px solid",
            borderColor: "divider",
            p: 3
          }}
        >
          <Stack spacing={1.5}>
            <Typography variant="h5">{exerciseIndex + 1}. {exercise.titleSnapshot}</Typography>
            {exercise.sets.map((set, setIndex) => (
              <Stack
                key={set.id}
                direction={{ xs: "column", md: "row" }}
                spacing={1.5}
                alignItems={{ md: "center" }}
              >
                <Typography sx={{ minWidth: 72 }}>Сет {setIndex + 1}</Typography>
                <TextField
                  label="Цель"
                  value={set.targetReps ?? ""}
                  slotProps={{ input: { readOnly: true } }}
                />
                <TextField
                  label="Факт. повторы"
                  onChange={(event) =>
                    setSession({
                      ...session,
                      exercises: session.exercises.map((currentExercise) =>
                        currentExercise.id === exercise.id
                          ? {
                              ...currentExercise,
                              sets: currentExercise.sets.map((currentSet) =>
                                currentSet.id === set.id
                                  ? {
                                      ...currentSet,
                                      actualReps: Number(event.target.value)
                                    }
                                  : currentSet
                              )
                            }
                          : currentExercise
                      )
                    })
                  }
                  type="number"
                  value={set.actualReps ?? ""}
                />
                <TextField
                  label="Вес"
                  onChange={(event) =>
                    setSession({
                      ...session,
                      exercises: session.exercises.map((currentExercise) =>
                        currentExercise.id === exercise.id
                          ? {
                              ...currentExercise,
                              sets: currentExercise.sets.map((currentSet) =>
                                currentSet.id === set.id
                                  ? {
                                      ...currentSet,
                                      actualWeight: event.target.value
                                    }
                                  : currentSet
                              )
                            }
                          : currentExercise
                      )
                    })
                  }
                  value={set.actualWeight ?? ""}
                />
                <Stack direction="row" alignItems="center">
                  <Checkbox
                    checked={set.completed}
                    onChange={(event) =>
                      setSession({
                        ...session,
                        exercises: session.exercises.map((currentExercise) =>
                          currentExercise.id === exercise.id
                            ? {
                                ...currentExercise,
                                sets: currentExercise.sets.map((currentSet) =>
                                  currentSet.id === set.id
                                    ? {
                                        ...currentSet,
                                        completed: event.target.checked
                                      }
                                    : currentSet
                                )
                              }
                            : currentExercise
                        )
                      })
                    }
                  />
                  <Typography>Выполнено</Typography>
                </Stack>
              </Stack>
            ))}
          </Stack>
        </Paper>
      ))}

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
        <Button disabled={isPending} onClick={() => save(false)} variant="outlined">
          Сохранить прогресс
        </Button>
        <Button disabled={isPending} onClick={() => save(true)} variant="contained">
          Завершить тренировку
        </Button>
      </Stack>
    </Stack>
  );
}
