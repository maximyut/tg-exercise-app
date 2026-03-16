import { randomUUID } from "node:crypto";
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

function auditColumns() {
  return {
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  };
}

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().$defaultFn(randomUUID),
    telegramUserId: bigint("telegram_user_id", { mode: "bigint" }).notNull(),
    telegramUsername: text("telegram_username"),
    firstName: text("first_name"),
    lastName: text("last_name"),
    photoUrl: text("photo_url"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...auditColumns()
  },
  (table) => ({
    telegramUserIdIdx: uniqueIndex("users_telegram_user_id_idx").on(table.telegramUserId)
  })
);

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").primaryKey().$defaultFn(randomUUID),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionTokenHash: text("session_token_hash").notNull(),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    sessionTokenHashIdx: uniqueIndex("user_sessions_token_hash_idx").on(table.sessionTokenHash)
  })
);

export const exercises = pgTable(
  "exercises",
  {
    id: uuid("id").primaryKey().$defaultFn(randomUUID),
    source: text("source").notNull().default("exercisedb"),
    sourceId: text("source_id").notNull(),
    slug: text("slug").notNull(),
    nameRu: text("name_ru"),
    nameEn: text("name_en"),
    descriptionRu: text("description_ru"),
    descriptionEn: text("description_en"),
    equipment: jsonb("equipment").$type<string[]>().notNull().default([]),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    sourceUpdatedAt: timestamp("source_updated_at", { withTimezone: true }),
    ...auditColumns()
  },
  (table) => ({
    sourceUniq: uniqueIndex("exercises_source_source_id_idx").on(table.source, table.sourceId),
    slugIdx: uniqueIndex("exercises_slug_idx").on(table.slug)
  })
);

export const exerciseMuscles = pgTable(
  "exercise_muscles",
  {
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    muscleName: text("muscle_name").notNull(),
    role: text("role").notNull().default("primary")
  },
  (table) => ({
    pk: primaryKey({
      columns: [table.exerciseId, table.muscleName, table.role]
    })
  })
);

export const exerciseMedia = pgTable("exercise_media", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  exerciseId: uuid("exercise_id")
    .notNull()
    .references(() => exercises.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("image"),
  url: text("url").notNull(),
  alt: text("alt"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...auditColumns()
});

export const favoriteExercises = pgTable(
  "favorite_exercises",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId, table.exerciseId] })
  })
);

export const workoutTemplates = pgTable("workout_templates", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  source: text("source").notNull().default("manual"),
  aiInput: jsonb("ai_input").$type<Record<string, unknown> | null>().default(null),
  ...auditColumns()
});

export const workoutTemplateDays = pgTable("workout_template_days", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  templateId: uuid("template_id")
    .notNull()
    .references(() => workoutTemplates.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dayIndex: integer("day_index").notNull(),
  ...auditColumns()
});

export const workoutTemplateExercises = pgTable("workout_template_exercises", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  dayId: uuid("day_id")
    .notNull()
    .references(() => workoutTemplateDays.id, { onDelete: "cascade" }),
  exerciseId: uuid("exercise_id")
    .notNull()
    .references(() => exercises.id, { onDelete: "restrict" }),
  position: integer("position").notNull(),
  sets: integer("sets").notNull().default(3),
  reps: text("reps").notNull().default("8-12"),
  restSeconds: integer("rest_seconds").notNull().default(90),
  ...auditColumns()
});

export const workoutSessions = pgTable("workout_sessions", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").references(() => workoutTemplates.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  notes: text("notes"),
  ...auditColumns()
});

export const workoutSessionExercises = pgTable("workout_session_exercises", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => workoutSessions.id, { onDelete: "cascade" }),
  exerciseId: uuid("exercise_id")
    .notNull()
    .references(() => exercises.id, { onDelete: "restrict" }),
  titleSnapshot: text("title_snapshot").notNull(),
  position: integer("position").notNull(),
  ...auditColumns()
});

export const workoutSessionSets = pgTable("workout_session_sets", {
  id: uuid("id").primaryKey().$defaultFn(randomUUID),
  sessionExerciseId: uuid("session_exercise_id")
    .notNull()
    .references(() => workoutSessionExercises.id, { onDelete: "cascade" }),
  setIndex: integer("set_index").notNull(),
  targetReps: text("target_reps"),
  actualReps: integer("actual_reps"),
  actualWeight: text("actual_weight"),
  completed: boolean("completed").notNull().default(false),
  ...auditColumns()
});

export const usersRelations = relations(users, ({ many }) => ({
  favorites: many(favoriteExercises),
  sessions: many(userSessions),
  workoutSessions: many(workoutSessions),
  workoutTemplates: many(workoutTemplates)
}));

export const userSessionsRelations = relations(userSessions, ({ one }) => ({
  user: one(users, {
    fields: [userSessions.userId],
    references: [users.id]
  })
}));
