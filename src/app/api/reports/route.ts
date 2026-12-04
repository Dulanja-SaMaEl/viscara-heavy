import { NextResponse } from "next/server";
import { getReportsSummary } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { daysAgoISO, todayISO } from "@/lib/format";

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") || daysAgoISO(30);
    const to = searchParams.get("to") || todayISO();
    const report = await getReportsSummary(from, to);
    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to build report" },
      { status: 500 }
    );
  }
}
