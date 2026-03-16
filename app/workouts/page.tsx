import Typography from "@mui/material/Typography";
import { WorkoutsView } from "@/components/workouts/workouts-view";

export const dynamic = "force-dynamic";

export default function WorkoutsPage() {
  return (
    <>
      <Typography variant="h3" gutterBottom>
        Тренировки
      </Typography>
      <WorkoutsView />
    </>
  );
}
