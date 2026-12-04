import { NextResponse } from "next/server";
import { z } from "zod";
import { createSale, getStorageMode, listSales } from "@/lib/repository";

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
        discount_amount: z.coerce.number().min(0).default(0),
      })
    )
    .min(1, "Add at least one item to checkout"),
});

export async function GET(req: Request) {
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
  try {
    const body = await req.json();
    const parsed = saleSchema.parse(body);
    const sale = await createSale(parsed);
    return NextResponse.json({ sale }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Checkout failed" },
      { status: 400 }
    );
  }
}
