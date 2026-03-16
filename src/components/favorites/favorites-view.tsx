"use client";

import { useEffect, useState } from "react";
import { ExerciseCollectionView } from "@/components/exercises/exercise-collection-view";
import type { ExerciseSummary } from "@/server/features/exercises/types";

export function FavoritesView() {
  const [items, setItems] = useState<ExerciseSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch("/api/favorites", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.href = "/login";
          return null;
        }

        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error ?? "Не удалось загрузить избранное");
        }

        return payload.items as ExerciseSummary[];
      })
      .then((nextItems) => {
        if (nextItems) {
          setItems(nextItems);
        }
      })
      .catch((caughtError) => {
        setError(caughtError instanceof Error ? caughtError.message : "Неизвестная ошибка");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <ExerciseCollectionView
      badgeLabel="Личная подборка"
      description="Избранное теперь повторяет структуру каталога: компактный список, фильтры по мышцам и снарядам и быстрый переход в карточку упражнения."
      emptyMessage="Избранное пустое. Добавь упражнения в каталоге, и они появятся здесь автоматически."
      error={error}
      heading="Избранные упражнения"
      items={items}
      loading={loading}
      onFavoriteChange={(exerciseId, nextValue) => {
        if (!nextValue) {
          setItems((current) => current.filter((item) => item.id !== exerciseId));
        }
      }}
      searchPlaceholder="Например: спина, жим, гантель"
    />
  );
}
