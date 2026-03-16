import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    ok: true,
    service: "fit-app",
    timestamp: new Date().toISOString()
  });
}
