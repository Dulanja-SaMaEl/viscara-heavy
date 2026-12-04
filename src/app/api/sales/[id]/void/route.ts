import { NextResponse } from "next/server";
import { voidSale } from "@/lib/repository";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const sale = await voidSale(id, body.reason || "Voided at counter");
    return NextResponse.json({ sale });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to void invoice" },
      { status: 400 }
    );
  }
}
