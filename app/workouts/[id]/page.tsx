import Typography from "@mui/material/Typography";
import { WorkoutEditor } from "@/components/workouts/workout-editor";

export const dynamic = "force-dynamic";

export default async function WorkoutPage({
  params
}: {
  params: Promise<{
    id: string;
  }>;
}) {
  const { id } = await params;

  return (
    <>
      <Typography variant="h3" gutterBottom>
        Редактор тренировки
      </Typography>
      <WorkoutEditor workoutId={id} />
    </>
  );
}
