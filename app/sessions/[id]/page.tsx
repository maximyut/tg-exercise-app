import Typography from "@mui/material/Typography";
import { SessionRunner } from "@/components/workouts/session-runner";

export const dynamic = "force-dynamic";

export default async function SessionPage({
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
        Выполнение тренировки
      </Typography>
      <SessionRunner sessionId={id} />
    </>
  );
}
