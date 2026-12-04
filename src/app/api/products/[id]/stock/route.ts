import { NextResponse } from "next/server";
import { z } from "zod";
import { adjustStock, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";

const adjustSchema = z.object({
  delta: z.coerce.number().refine((v) => v !== 0, "Adjustment cannot be zero"),
  movement_type: z
    .enum(["adjustment_in", "adjustment_out", "opening_stock"])
    .default("adjustment_in"),
  notes: z.string().optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = adjustSchema.parse(body);
    const result = await adjustStock(
      id,
      parsed.delta,
      parsed.movement_type,
      parsed.notes || ""
    );
    await logActivity({
      session,
      action: "STOCK_ADJUSTED",
      entity_type: "product",
      entity_id: id,
      summary: `Stock adjusted (${parsed.delta > 0 ? "+" : ""}${parsed.delta}): ${result.stock_before} → ${result.stock_after}${parsed.notes ? ` (${parsed.notes})` : ""}`,
      metadata: { ...result, delta: parsed.delta, type: parsed.movement_type },
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to adjust stock" },
      { status: 400 }
    );
  }
}
