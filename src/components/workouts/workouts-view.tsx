"use client";

import { useEffect, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";

type WorkoutTemplate = {
  days: Array<{ id: string; title: string }>;
  id: string;
  title: string;
};

export function WorkoutsView() {
  const [items, setItems] = useState<WorkoutTemplate[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function loadWorkouts() {
    const response = await fetch("/api/workouts", { cache: "no-store" });

    if (response.status === 401) {
      window.location.href = "/login";
      return;
    }

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.error ?? "Не удалось загрузить тренировки");
    }

    setItems(payload.items ?? []);
  }

  useEffect(() => {
    void loadWorkouts().catch((caughtError) => {
      setError(caughtError instanceof Error ? caughtError.message : "Неизвестная ошибка");
    });
  }, []);

  async function createWorkout() {
    startTransition(async () => {
      const response = await fetch("/api/workouts", {
        body: JSON.stringify({
          days: [{ exercises: [], title: "День 1" }],
          title: title.trim() || "Новая тренировка"
        }),
        headers: {
          "content-type": "application/json"
        },
        method: "POST"
      });

      if (!response.ok) {
        const payload = await response.json();
        setError(payload.error ?? "Не удалось создать тренировку");
        return;
      }

      setTitle("");
      await loadWorkouts();
    });
  }

  async function runAction(url: string, method: "DELETE" | "POST") {
    startTransition(async () => {
      const response = await fetch(url, { method });

      if (!response.ok) {
        const payload = await response.json();
        setError(payload.error ?? "Действие не удалось выполнить");
        return;
      }

      await loadWorkouts();
    });
  }

  return (
    <Stack spacing={2}>
      {error ? <Alert severity="error">{error}</Alert> : null}

      <Paper
        elevation={0}
        sx={{
          borderRadius: 4,
          border: "1px solid",
          borderColor: "divider",
          p: 3
        }}
      >
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            fullWidth
            label="Название новой тренировки"
            onChange={(event) => setTitle(event.target.value)}
            value={title}
          />
          <Button disabled={isPending} onClick={createWorkout} variant="contained">
            Создать
          </Button>
        </Stack>
      </Paper>

      {items.length === 0 ? (
        <Alert severity="info">Пока нет тренировок. Создай первую и начни её заполнять.</Alert>
      ) : null}

      {items.map((item) => (
        <Paper
          key={item.id}
          elevation={0}
          sx={{
            borderRadius: 4,
            border: "1px solid",
            borderColor: "divider",
            p: 3
          }}
        >
          <Stack spacing={1.5}>
            <Typography variant="h5">{item.title}</Typography>
            <Typography color="text.secondary">Дней в шаблоне: {item.days.length}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              <Button component={Link} href={`/workouts/${item.id}`} variant="text">
                Открыть
              </Button>
              <Button onClick={() => runAction(`/api/workouts/${item.id}/duplicate`, "POST")} variant="outlined">
                Дублировать
              </Button>
              <Button component={Link} href={`/workouts/${item.id}`} variant="outlined">
                Редактировать
              </Button>
              <Button onClick={() => runAction(`/api/workouts/${item.id}`, "DELETE")} variant="outlined">
                Удалить
              </Button>
            </Stack>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
