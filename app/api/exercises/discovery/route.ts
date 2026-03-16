import { NextResponse } from "next/server";
import { getExerciseCatalogDiscovery } from "@/server/features/exercises/service";

export async function GET() {
  const discovery = await getExerciseCatalogDiscovery();

  return NextResponse.json({
    ok: true,
    ...discovery
  });
}
