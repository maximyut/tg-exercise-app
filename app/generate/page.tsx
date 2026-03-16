import Typography from "@mui/material/Typography";
import { AiPlannerView } from "@/components/workouts/ai-planner-view";

export const dynamic = "force-dynamic";

export default function GeneratePage() {
  return (
    <>
      <Typography variant="h3" gutterBottom>
        AI-планировщик
      </Typography>
      <AiPlannerView />
    </>
  );
}
