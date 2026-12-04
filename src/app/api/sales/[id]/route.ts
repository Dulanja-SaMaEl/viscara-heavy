import { NextResponse } from "next/server";
import { getSaleById, getSettings } from "@/lib/repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const [sale, settings] = await Promise.all([getSaleById(id), getSettings()]);
    if (!sale) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }
    return NextResponse.json({ sale, settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load invoice" },
      { status: 500 }
    );
  }
}
