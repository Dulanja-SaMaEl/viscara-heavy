import { NextResponse } from "next/server";
import { z } from "zod";
import { adjustStock } from "@/lib/repository";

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
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to adjust stock" },
      { status: 400 }
    );
  }
}
