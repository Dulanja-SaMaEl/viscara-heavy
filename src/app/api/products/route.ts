import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createProduct,
  getStorageMode,
  listProducts,
  logActivity,
} from "@/lib/repository";
import { requireApiAuth } from "@/lib/server-auth";
import { formatLKR } from "@/lib/format";

const createProductSchema = z.object({
  sku: z.string().min(1),
  legacy_code: z.string().nullable().optional(),
  barcode: z.string().nullable().optional(),
  name: z.string().min(1),
  brand: z.string().default("Generic"),
  category: z.string().min(1),
  subcategory: z.string().default(""),
  viscosity_grade: z.string().nullable().optional(),
  pack_size: z.string().default("1L"),
  unit: z.string().default("bottle"),
  is_loose: z.boolean().default(false),
  purchase_price: z.coerce.number().min(0).default(0),
  selling_price: z.coerce.number().min(0).default(0),
  min_selling_price: z.coerce.number().min(0).nullable().optional(),
  current_stock: z.coerce.number().default(0),
  reorder_level: z.coerce.number().min(0).default(3),
  remarks: z.string().nullable().optional(),
  source_sheet: z.string().nullable().optional(),
  stock_parent_id: z.string().nullable().optional(),
  stock_deduct_multiplier: z.coerce.number().positive().default(1),
});

export async function GET(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin", "cashier"]);
  if (errorResponse) return errorResponse;
  try {
    const { searchParams } = new URL(req.url);
    const includeInactive =
      session.role === "admin" &&
      searchParams.get("includeInactive") === "true";
    const products = await listProducts(includeInactive);
    // Hide purchase cost from POS cashier responses
    const safeProducts =
      session.role === "cashier"
        ? products.map((p) => ({ ...p, purchase_price: 0 }))
        : products;
    return NextResponse.json({
      products: safeProducts,
      storage_mode: getStorageMode(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load products" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { session, errorResponse } = await requireApiAuth(["admin"]);
  if (errorResponse) return errorResponse;
  try {
    const body = await req.json();
    const parsed = createProductSchema.parse(body);
    const created = await createProduct({
      sku: parsed.sku.trim().toUpperCase(),
      legacy_code: parsed.legacy_code ?? null,
      barcode: parsed.barcode ?? null,
      name: parsed.name.trim(),
      brand: parsed.brand.trim() || "Generic",
      category: parsed.category.trim(),
      subcategory: parsed.subcategory.trim(),
      viscosity_grade: parsed.viscosity_grade?.trim() || null,
      pack_size: parsed.pack_size.trim() || "1L",
      unit: parsed.unit.trim() || "bottle",
      is_loose: parsed.is_loose,
      purchase_price: parsed.purchase_price,
      selling_price: parsed.selling_price,
      min_selling_price: parsed.min_selling_price ?? null,
      current_stock: parsed.current_stock,
      reorder_level: parsed.reorder_level,
      pricing_status: parsed.selling_price > 0 ? "active" : "pending_pricing",
      remarks: parsed.remarks?.trim() || null,
      source_sheet: parsed.source_sheet ?? "Manual Entry",
      stock_parent_id: parsed.stock_parent_id || null,
      stock_deduct_multiplier: parsed.stock_parent_id
        ? parsed.stock_deduct_multiplier
        : 1,
      is_active: true,
    });
    await logActivity({
      session,
      action: "PRODUCT_CREATED",
      entity_type: "product",
      entity_id: created.sku,
      summary: `Added product ${created.sku} — ${created.name} (Sell ${formatLKR(created.selling_price)})`,
    });
    return NextResponse.json({ product: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create product" },
      { status: 400 }
    );
  }
}
