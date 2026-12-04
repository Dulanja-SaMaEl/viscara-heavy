import { NextResponse } from "next/server";
import { z } from "zod";
import { createPurchase, listPurchases, logActivity } from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

const purchaseSchema = z.object({
  supplier_id: z.string().nullable().optional(),
  supplier_name: z.string().min(1),
  reference_no: z.string().nullable().optional(),
  payment_status: z.enum(["paid", "partial", "unpaid"]).default("paid"),
  notes: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().min(1),
        quantity: z.coerce.number().positive(),
        unit_cost: z.coerce.number().min(0),
        updated_selling_price: z.coerce.number().min(0).nullable().optional(),
      })
    )
    .min(1),
});

export async function GET() {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const purchases = await listPurchases();
    return NextResponse.json({ purchases });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load purchases" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = purchaseSchema.parse(body);
    const purchase = await createPurchase(parsed);
    await logActivity({
      session,
      action: "PURCHASE_RECORDED",
      entity_type: "purchase",
      entity_id: purchase.grn_number,
      summary: `Recorded ${purchase.grn_number} from ${purchase.supplier_name} (${formatLKR(purchase.total_amount)})`,
      metadata: {
        grn_number: purchase.grn_number,
        total_amount: purchase.total_amount,
        lines: parsed.items.length,
      },
    });
    return NextResponse.json({ purchase }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record purchase" },
      { status: 400 }
    );
  }
}
