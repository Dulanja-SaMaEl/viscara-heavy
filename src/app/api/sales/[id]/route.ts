import { NextResponse } from "next/server";
import { deleteSale, getSaleById, getSettings, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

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

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const result = await deleteSale(id);
    await logActivity({
      session,
      action: "SALE_DELETED",
      entity_type: "sale",
      entity_id: result.invoice_number,
      summary: `Deleted invoice ${result.invoice_number} (${formatLKR(result.total_amount)})${
        result.stock_restored ? " — stock restored" : " — previously voided"
      }`,
      metadata: result,
    });
    return NextResponse.json({ deleted: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete invoice" },
      { status: 400 }
    );
  }
}
