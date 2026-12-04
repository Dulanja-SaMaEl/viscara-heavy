import { NextResponse } from "next/server";
import { listStockMovements } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(500, Number(searchParams.get("limit") || 150));
    const movements = await listStockMovements(limit);
    return NextResponse.json({ movements });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load stock movements" },
      { status: 500 }
    );
  }
}
