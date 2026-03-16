# Fit App

`Fit App` is a Next.js App Router project that combines:

- a mobile-first `PWA`
- a `Telegram bot` powered by `Telegraf`
- a shared backend on `Vercel`
- `Neon Postgres + Drizzle`
- `Gemini`-based workout generation

## Main stack

- `Next.js`
- `TypeScript`
- `MUI`
- `Drizzle ORM`
- `Neon Postgres`
- `Telegraf`
- `Zod`

## Environment variables

Use `.env.example` as the base and define:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_BOT_USERNAME`
- `TELEGRAM_WEBHOOK_SECRET`
- `NEXT_PUBLIC_APP_URL`
- `VERCEL_PROJECT_URL`
- `DATABASE_URL`
- `SESSION_COOKIE_SECRET`
- `ADMIN_SYNC_TOKEN`
- `GEMINI_API_KEY`

Optional:

- `EXERCISEDB_API_BASE_URL`

## Install

After package.json changes, install all dependencies again:

```bash
yarn
```

If the project still misses TypeScript tooling locally, install:

```bash
yarn add --dev typescript @types/node @types/react @types/react-dom drizzle-kit eslint eslint-config-next
```

## Main scripts

```bash
yarn dev
yarn build
yarn test
yarn test:watch
yarn typecheck
yarn db:generate
yarn db:migrate
yarn webhook:set
yarn webhook:info
yarn vercel:env:sync
```

## HTTP routes

Core routes already scaffolded:

- `GET /api/health`
- `GET /api/auth/session`
- `GET /api/auth/telegram/callback`
- `POST /api/auth/logout`
- `GET /api/exercises`
- `GET /api/exercises/:id`
- `GET /api/favorites`
- `POST /api/favorites/:exerciseId`
- `DELETE /api/favorites/:exerciseId`
- `GET /api/workouts`
- `POST /api/workouts`
- `GET /api/workouts/:id`
- `PATCH /api/workouts/:id`
- `DELETE /api/workouts/:id`
- `POST /api/workouts/:id/duplicate`
- `POST /api/workouts/:id/start-session`
- `GET /api/sessions/:id`
- `PATCH /api/sessions/:id`
- `POST /api/ai/workout-plan`
- `GET /api/admin/exercise-sync`
- `POST /api/admin/exercise-sync`
- `POST /api/telegram/webhook`

## Telegram webhook

Webhook registration now points to:

```text
/api/telegram/webhook
```

Register it with:

```bash
yarn webhook:set
```

## Notes

- The previous standalone Vercel `api/telegram.js` and `api/health.js` handlers were replaced by Next route handlers.
- Exercise sync is protected for manual calls via `x-admin-sync-token`, while Vercel cron can trigger the same route with `GET`.
- The bot and web app now share the same server-side services and database schema.
