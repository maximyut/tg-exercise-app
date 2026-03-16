import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Route } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { buildTelegramLoginStartUrl } from "@/server/auth/telegram-login-url";

type LoginPageProps = {
  searchParams?: Promise<{
    next?: string | string[];
  }>;
};

function normalizeNextPath(value: string | string[] | undefined): Route {
  const path = Array.isArray(value) ? value[0] : value;

  if (!path || !path.startsWith("/")) {
    return "/catalog";
  }

  return path as Route;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const nextPath = normalizeNextPath(params?.next);
  const current = await getCurrentSession();

  if (current) {
    redirect(nextPath);
  }

  const loginUrl = buildTelegramLoginStartUrl(nextPath);

  return (
    <Paper
      elevation={0}
      sx={{
        maxWidth: 560,
        mx: "auto",
        borderRadius: 4,
        border: "1px solid",
        borderColor: "divider",
        p: 4
      }}
    >
      <Stack spacing={2.5}>
        <Typography variant="h3">Войти через Telegram</Typography>
        <Typography color="text.secondary">
          Для веба и бота используется одна и та же учётная запись на основе Telegram ID.
          После входа избранное и тренировки будут общими между PWA и ботом.
        </Typography>
        <Button component="a" href={loginUrl} rel="noreferrer" size="large" variant="contained">
          Продолжить через Telegram
        </Button>
        <Typography color="text.secondary" variant="body2">
          Используется новый Telegram Login flow. Убедись, что в BotFather в разделе Bot
          Settings / Web Login добавлены адреса сайта и callback, а в Vercel задан
          TELEGRAM_LOGIN_CLIENT_SECRET.
        </Typography>
      </Stack>
    </Paper>
  );
}
