import { NextResponse } from "next/server";
import { getCurrentSession } from "@/server/auth/session";

export async function GET() {
  const current = await getCurrentSession();

  return NextResponse.json({
    ok: true,
    user: current?.user
      ? {
          firstName: current.user.firstName,
          id: current.user.id,
          telegramUsername: current.user.telegramUsername
        }
      : null
  });
}
