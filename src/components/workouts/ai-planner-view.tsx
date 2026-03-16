"use client";

import { useEffect, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";

const loadingSteps = [
  "Подбираем упражнения из каталога под твою цель и ограничения.",
  "Отправляем запрос в Gemini и ждём ответ модели.",
  "Если сервис перегружен, приложение автоматически повторяет запрос.",
  "Формируем готовый шаблон тренировки и сохраняем его в базу."
];

export function AiPlannerView() {
  const [form, setForm] = useState({
    daysPerWeek: "3",
    durationMinutes: "50",
    equipment: "",
    goal: "Силовая тренировка на всё тело",
    level: "intermediate",
    limitations: "",
    muscles: "грудь, спина, ноги"
  });
  const [error, setError] = useState<string | null>(null);
  const [createdWorkoutId, setCreatedWorkoutId] = useState<string | null>(null);
  const [loadingStepIndex, setLoadingStepIndex] = useState(0);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!isPending) {
      setLoadingStepIndex(0);
      return;
    }

    const intervalId = window.setInterval(() => {
      setLoadingStepIndex((current) =>
        current < loadingSteps.length - 1 ? current + 1 : current
      );
    }, 2200);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isPending]);

  function updateField(field: keyof typeof form, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  function splitList(value: string) {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function submit() {
    startTransition(async () => {
      try {
        setError(null);
        setCreatedWorkoutId(null);

        const response = await fetch("/api/ai/workout-plan", {
          body: JSON.stringify({
            daysPerWeek: Number(form.daysPerWeek),
            durationMinutes: Number(form.durationMinutes),
            equipment: splitList(form.equipment),
            goal: form.goal,
            level: form.level,
            limitations: splitList(form.limitations),
            muscles: splitList(form.muscles)
          }),
          headers: {
            "content-type": "application/json"
          },
          method: "POST"
        });

        if (response.status === 401) {
          window.location.href = "/login";
          return;
        }

        const raw = await response.text();
        let payload: { error?: string; item?: { id?: string } } | null = null;

        if (raw) {
          try {
            payload = JSON.parse(raw) as { error?: string; item?: { id?: string } };
          } catch {
            payload = {
              error: raw
            };
          }
        }

        if (!response.ok) {
          setError(payload?.error ?? "AI не смог построить тренировку");
          return;
        }

        setCreatedWorkoutId(payload?.item?.id ?? null);
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : "Не удалось отправить AI-запрос");
      }
    });
  }

  return (
    <Stack spacing={2}>
      <Alert severity="info">
        В текущей реализации планировщик использует Gemini и сохраняет результат сразу как обычный
        шаблон тренировки.
      </Alert>

      {error ? <Alert severity="error">{error}</Alert> : null}

      {createdWorkoutId ? (
        <Alert severity="success">
          Тренировка создана.{" "}
          <Link href={`/workouts/${createdWorkoutId}`}>Открыть шаблон</Link>
        </Alert>
      ) : null}

      {isPending ? (
        <Paper
          elevation={0}
          sx={{
            borderRadius: 4,
            border: "1px solid",
            borderColor: "divider",
            overflow: "hidden"
          }}
        >
          <Stack spacing={2} sx={{ p: 2.5 }}>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <CircularProgress size={22} />
              <Box>
                <Typography fontWeight={700}>Генерируем план тренировки</Typography>
                <Typography color="text.secondary" variant="body2">
                  {loadingSteps[loadingStepIndex]}
                </Typography>
              </Box>
            </Stack>
            <LinearProgress />
          </Stack>
        </Paper>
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
            disabled={isPending}
            fullWidth
            label="Цель"
            onChange={(event) => updateField("goal", event.target.value)}
            value={form.goal}
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField
              disabled={isPending}
              fullWidth
              label="Уровень"
              onChange={(event) => updateField("level", event.target.value)}
              select
              value={form.level}
            >
              <MenuItem value="beginner">Новичок</MenuItem>
              <MenuItem value="intermediate">Средний</MenuItem>
              <MenuItem value="advanced">Продвинутый</MenuItem>
            </TextField>
            <TextField
              disabled={isPending}
              fullWidth
              label="Дней в неделю"
              onChange={(event) => updateField("daysPerWeek", event.target.value)}
              type="number"
              value={form.daysPerWeek}
            />
            <TextField
              disabled={isPending}
              fullWidth
              label="Минут на тренировку"
              onChange={(event) => updateField("durationMinutes", event.target.value)}
              type="number"
              value={form.durationMinutes}
            />
          </Stack>
          <TextField
            disabled={isPending}
            fullWidth
            helperText="Через запятую"
            label="Оборудование"
            onChange={(event) => updateField("equipment", event.target.value)}
            value={form.equipment}
          />
          <TextField
            disabled={isPending}
            fullWidth
            helperText="Через запятую"
            label="Фокус по мышцам"
            onChange={(event) => updateField("muscles", event.target.value)}
            value={form.muscles}
          />
          <TextField
            disabled={isPending}
            fullWidth
            helperText="Через запятую"
            label="Ограничения"
            onChange={(event) => updateField("limitations", event.target.value)}
            value={form.limitations}
          />
          <Button
            disabled={isPending}
            onClick={submit}
            startIcon={isPending ? <CircularProgress color="inherit" size={18} /> : null}
            variant="contained"
          >
            {isPending ? "Генерируем..." : "Сгенерировать тренировку"}
          </Button>
          <Typography color="text.secondary" variant="body2">
            Если каталог упражнений ещё пустой, сначала выполни sync упражнений.
          </Typography>
        </Stack>
      </Paper>
    </Stack>
  );
}
