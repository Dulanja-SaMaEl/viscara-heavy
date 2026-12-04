import { NextResponse } from "next/server";
import { logActivity, voidSale } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const reason = body.reason || "Voided at counter";
    const sale = await voidSale(id, reason);
    await logActivity({
      session,
      action: "SALE_VOIDED",
      entity_type: "sale",
      entity_id: sale.invoice_number,
      summary: `Voided invoice ${sale.invoice_number} (${formatLKR(sale.total_amount)}) — ${reason}`,
      metadata: { sale_id: sale.id, reason },
    });
    return NextResponse.json({ sale });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to void invoice" },
      { status: 400 }
    );
  }
}
