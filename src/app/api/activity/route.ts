import { NextResponse } from "next/server";
import { listActivityLogs } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { searchParams } = new URL(req.url);
    const logs = await listActivityLogs({
      from: searchParams.get("from") || undefined,
      to: searchParams.get("to") || undefined,
      action: searchParams.get("action") || undefined,
      username: searchParams.get("username") || undefined,
      limit: Number(searchParams.get("limit") || 250),
    });
    return NextResponse.json({ logs });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load activity logs" },
      { status: 500 }
    );
  }
}
