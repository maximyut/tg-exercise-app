import { Telegraf } from "telegraf";
import { upsertTelegramUser } from "@/server/auth/session";
import { buildTelegramLoginStartUrl } from "@/server/auth/telegram-login-url";
import { listExercises, listFavoriteExercises } from "@/server/features/exercises/service";
import {
  createWorkoutTemplate,
  deleteWorkoutTemplate,
  duplicateWorkoutTemplate,
  listWorkoutTemplates
} from "@/server/features/workouts/service";
import { getServerEnv } from "@/server/env";

let botInstance: Telegraf<any> | null = null;

function buildAppUrl(path = "/catalog") {
  return buildTelegramLoginStartUrl(path);
}

function buildInlineAppMarkup(returnPath = "/") {
  return {
    inline_keyboard: [
      [
        {
          url: buildAppUrl(returnPath),
          text: "Открыть приложение"
        }
      ]
    ]
  } as const;
}

async function ensureTelegramUser(ctx: any) {
  const from = ctx.from;

  if (!from) {
    throw new Error("Telegram user is missing in the update context");
  }

  return upsertTelegramUser({
    firstName: from.first_name ?? null,
    lastName: from.last_name ?? null,
    photoUrl: null,
    telegramUserId: String(from.id),
    username: from.username ?? null
  });
}

function getCommandArgs(text: string, command: string) {
  return text.replace(new RegExp(`^\\/${command}(?:@\\w+)?`, "i"), "").trim();
}

export function getTelegramBot() {
  if (botInstance) {
    return botInstance;
  }

  const { telegramBotToken, telegramBotUsername } = getServerEnv();
  const bot = new Telegraf<any>(telegramBotToken);

  bot.start(async (ctx: any) => {
    const loginUrl = buildAppUrl("/catalog");
    await ctx.reply(
      [
        `Привет! Я бот ${telegramBotUsername}.`,
        "",
        "Что уже доступно:",
        "/exercises <запрос> - поиск упражнений",
        "/favorites - список избранного",
        "/workouts - список тренировок",
        "/workouts new Название - создать тренировку",
        "/generate - перейти к AI-планировщику"
      ].join("\n"),
      {
        reply_markup: {
          inline_keyboard: [
            [
              {
                url: loginUrl,
                text: "Войти и открыть приложение"
              }
            ]
          ]
        } as any
      }
    );
  });

  bot.command("exercises", async (ctx: any) => {
    const query = getCommandArgs(ctx.message?.text ?? "", "exercises");

    if (!query) {
      await ctx.reply("Использование: /exercises chest");
      return;
    }

    const results = await listExercises({ search: query });

    if (results.length === 0) {
      await ctx.reply("По этому запросу пока ничего не найдено.");
      return;
    }

      await ctx.reply(
      results
        .slice(0, 5)
        .map(
          (exercise, index) =>
            `${index + 1}. ${exercise.name}\n${exercise.muscles.join(", ") || "Мышцы не указаны"}`
        )
        .join("\n\n"),
      {
        reply_markup: buildInlineAppMarkup("/catalog")
      }
    );
  });

  bot.command("favorites", async (ctx: any) => {
    const user = await ensureTelegramUser(ctx);
    const favorites = await listFavoriteExercises(user.id);

    if (favorites.length === 0) {
      await ctx.reply("Избранное пока пустое. Добавляй упражнения из веб-приложения или следующих команд.");
      return;
    }

    await ctx.reply(
      favorites
        .slice(0, 10)
        .map((exercise, index) => `${index + 1}. ${exercise.name}`)
        .join("\n"),
      {
        reply_markup: buildInlineAppMarkup("/favorites")
      }
    );
  });

  bot.command("workouts", async (ctx: any) => {
    const user = await ensureTelegramUser(ctx);
    const args = getCommandArgs(ctx.message?.text ?? "", "workouts");

    if (args.toLowerCase().startsWith("new ")) {
      const title = args.slice(4).trim();

      if (!title) {
        await ctx.reply("Использование: /workouts new Название тренировки");
        return;
      }

      const created = await createWorkoutTemplate(user.id, {
        days: [{ exercises: [], title: "День 1" }],
        title
      });

      await ctx.reply(`Создана тренировка: ${created?.title ?? title}`, {
        reply_markup: buildInlineAppMarkup("/workouts")
      });
      return;
    }

    if (args.toLowerCase().startsWith("delete ")) {
      const id = args.slice(7).trim();
      await deleteWorkoutTemplate(user.id, id);
      await ctx.reply("Тренировка удалена.");
      return;
    }

    if (args.toLowerCase().startsWith("duplicate ")) {
      const id = args.slice(10).trim();
      const duplicated = await duplicateWorkoutTemplate(user.id, id);
      await ctx.reply(
        duplicated ? `Создана копия: ${duplicated.title}` : "Не удалось найти тренировку для копирования.",
        {
          reply_markup: buildInlineAppMarkup("/workouts")
        }
      );
      return;
    }

    const workouts = await listWorkoutTemplates(user.id);

    if (workouts.length === 0) {
      await ctx.reply(
        "У тебя пока нет тренировок. Создай первую через `/workouts new Full Body` или в приложении.",
        {
          parse_mode: "Markdown",
          reply_markup: buildInlineAppMarkup("/workouts")
        }
      );
      return;
    }

    await ctx.reply(
      workouts
        .slice(0, 10)
        .map((workout, index) => `${index + 1}. ${workout.title} (${workout.days.length} дн.)`)
        .join("\n"),
      {
        reply_markup: buildInlineAppMarkup("/workouts")
      }
    );
  });

  bot.command("generate", async (ctx: any) => {
    await ensureTelegramUser(ctx);
    await ctx.reply("AI-генератор уже подключён в веб-приложении. Открой его и задай параметры тренировки.", {
      reply_markup: buildInlineAppMarkup("/generate")
    });
  });

  bot.on("text", async (ctx: any) => {
    await ctx.reply("Используй /start, /exercises, /favorites, /workouts или /generate.");
  });

  bot.catch((error) => {
    console.error("Telegram bot error:", error);
  });

  botInstance = bot;
  return botInstance;
}
