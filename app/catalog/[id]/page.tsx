import { ExerciseDetail } from "@/components/exercises/exercise-detail";
import { notFound } from "next/navigation";
import { getCurrentSession } from "@/server/auth/session";
import { getCachedExerciseByIdForUser } from "@/server/features/exercises/service";

export default async function CatalogExercisePage({
  params
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } = await params;
  const current = await getCurrentSession();
  const item = await getCachedExerciseByIdForUser(id, current?.user.id ?? null);

  if (!item) {
    notFound();
  }

  return <ExerciseDetail item={item} />;
}
