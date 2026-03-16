import { ExerciseCollectionView } from "@/components/exercises/exercise-collection-view";
import type { ExerciseSummary } from "@/server/features/exercises/types";

export function ExerciseCatalog({
  items,
  loading = false
}: {
  items: ExerciseSummary[];
  loading?: boolean;
}) {
  return (
    <ExerciseCollectionView
      badgeLabel="Каталог упражнений"
      description="Упражнения теперь идут компактным списком: сначала можно быстро отфильтровать группу мышц или тип снаряда, а уже потом открыть детальную карточку с техникой."
      emptyMessage="Каталог пока пуст. Сначала выполни синхронизацию упражнений через `/api/admin/exercise-sync`."
      heading="Каталог упражнений"
      items={items}
      loading={loading}
      searchPlaceholder="Например: тяга, жим, ягодичный мост"
    />
  );
}
