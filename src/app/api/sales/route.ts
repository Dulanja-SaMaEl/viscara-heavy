import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSale,
  getStorageMode,
  listSales,
  logActivity,
} from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

const saleSchema = z.object({
  customer_id: z.string().nullable().optional(),
  customer_name: z.string().optional(),
  customer_phone: z.string().nullable().optional(),
  vehicle_no: z.string().nullable().optional(),
  discount_amount: z.coerce.number().min(0).default(0),
  payment_method: z
    .enum(["cash", "card", "bank_transfer", "credit", "split"])
    .default("cash"),
  amount_tendered: z.coerce.number().min(0).optional(),
  cashier_name: z.string().optional(),
  notes: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().min(1),
        quantity: z.coerce.number().positive(),
        unit_price: z.coerce.number().min(0),
        // Can be negative when a custom line cash amount exceeds qty * catalog rate
        // while preserving the original 1L / pack unit_price
        discount_amount: z.coerce.number().default(0),
      })
    )
    .min(1, "Add at least one item to checkout"),
});

export async function GET(req: Request) {
  const { errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const { searchParams } = new URL(req.url);
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const sales = await listSales(from, to);
    return NextResponse.json({ sales, storage_mode: getStorageMode() });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load sales" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin", "cashier"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = saleSchema.parse(body);
    // Attribute sale strictly to the signed-in staff user
    const cashierName =
      session.role === "cashier"
        ? session.fullName
        : parsed.cashier_name?.trim() || session.fullName;

    const sale = await createSale({ ...parsed, cashier_name: cashierName });
    await logActivity({
      session,
      action: "SALE_CREATED",
      entity_type: "sale",
      entity_id: sale.invoice_number,
      summary: `Invoice ${sale.invoice_number} — ${formatLKR(sale.total_amount)} (${sale.payment_method}) for ${sale.customer_name}${sale.vehicle_no ? ` [${sale.vehicle_no}]` : ""}`,
      metadata: {
        sale_id: sale.id,
        invoice_number: sale.invoice_number,
        total_amount: sale.total_amount,
        payment_method: sale.payment_method,
        items_count: sale.items?.length ?? 0,
      },
    });
    return NextResponse.json({ sale }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Checkout failed" },
      { status: 400 }
    );
  }
}
