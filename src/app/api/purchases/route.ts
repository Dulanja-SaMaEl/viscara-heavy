import { NextResponse } from "next/server";
import { z } from "zod";
import { createPurchase, listPurchases } from "@/lib/repository";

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
  try {
    const body = await req.json();
    const parsed = purchaseSchema.parse(body);
    const purchase = await createPurchase(parsed);
    return NextResponse.json({ purchase }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record purchase" },
      { status: 400 }
    );
  }
}
