import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import Link from "next/link";

const highlights = [
  "Каталог силовых упражнений",
  "Избранные упражнения",
  "Ручное составление тренировок",
  "AI-генерация планов",
  "Телеграм-бот и PWA в одном проекте"
];

export default function HomePage() {
  return (
    <Stack spacing={4}>
      <Paper
        elevation={0}
        sx={{
          overflow: "hidden",
          borderRadius: 3,
          border: "1px solid",
          borderColor: "divider",
          background:
            "radial-gradient(circle at top left, rgba(196, 167, 113, 0.22), transparent 35%), linear-gradient(135deg, #fffaf4 0%, #f4eee2 100%)",
          p: { xs: 2.5, sm: 3.5 }
        }}
      >
        <Stack spacing={2.5}>
          <Chip label="Fit App v1" sx={{ alignSelf: "flex-start" }} />
          <Typography variant="h2">Тренировки, каталог упражнений и Telegram в одном месте</Typography>
          <Typography variant="body1" color="text.secondary">
            Базовый каркас уже переведён на Next.js App Router и готов к подключению БД,
            авторизации через Telegram и AI-генератора тренировок.
          </Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <Link href="/catalog" style={{ display: "inline-flex", textDecoration: "none" }}>
              <Button size="large" variant="contained">Открыть каталог</Button>
            </Link>
            <Link href="/generate" style={{ display: "inline-flex", textDecoration: "none" }}>
              <Button size="large" variant="outlined">AI-планировщик</Button>
            </Link>
          </Stack>
        </Stack>
      </Paper>

      <Stack direction="row" flexWrap="wrap" gap={1.25}>
        {highlights.map((highlight) => (
          <Chip key={highlight} label={highlight} variant="outlined" />
        ))}
      </Stack>

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            md: "repeat(3, minmax(0, 1fr))"
          }
        }}
      >
        <FeatureCard
          title="Каталог"
          description="Поиск упражнений, основные мышцы, техника выполнения и быстрый переход к избранному."
          href="/catalog"
        />
        <FeatureCard
          title="Тренировки"
          description="Шаблоны тренировок, запуск выполнения и история сохранённых сессий."
          href="/workouts"
        />
        <FeatureCard
          title="Telegram"
          description="Бот остаётся вторым интерфейсом: быстрые команды, избранное и доступ к тренировкам."
          href="/login"
        />
      </Box>
    </Stack>
  );
}

function FeatureCard({
  description,
  href,
  title
}: {
  description: string;
  href: Route;
  title: string;
}) {
  return (
    <Paper
      elevation={0}
      sx={{
        borderRadius: 3,
        border: "1px solid",
        borderColor: "divider",
        p: 2.5
      }}
    >
      <Stack spacing={2}>
        <Typography variant="h5">{title}</Typography>
        <Typography color="text.secondary">{description}</Typography>
        <Link href={href} style={{ display: "inline-flex", textDecoration: "none" }}>
          <Button variant="text">Перейти</Button>
        </Link>
      </Stack>
    </Paper>
  );
}
