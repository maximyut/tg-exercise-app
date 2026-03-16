import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";
import { listCachedExercisesForUser, listExercises } from "@/server/features/exercises/service";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const equipment = searchParams.get("equipment");
  const muscle = searchParams.get("muscle");
  const search = searchParams.get("search");
  const current = await getCurrentSession();
  const userId = current?.user.id ?? null;
  const hasFilters = Boolean(equipment || muscle || search?.trim());
  const items = hasFilters
    ? await listExercises({
        equipment,
        muscle,
        search,
        userId
      })
    : await listCachedExercisesForUser(userId);

  return NextResponse.json({
    items,
    ok: true
  });
}
