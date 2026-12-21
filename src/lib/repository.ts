import crypto from "node:crypto";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase";
import { readLocalDb, writeLocalDb } from "@/lib/local-store";
import { calcGrossMarginPct, todayISO, toSriLankaDateISO } from "@/lib/format";
import type {
  ActivityLog,
  AppUser,
  CreatePurchaseInput,
  CreateSaleInput,
  Customer,
  Expense,
  ExpenseCategory,
  MovementType,
  Product,
  Purchase,
  ReportsSummary,
  Sale,
  ShopSettings,
  StockMovement,
  Supplier,
} from "@/types/pos";
import { hashPassword } from "@/lib/password";
import type { SessionPayload } from "@/lib/session";

export function getStorageMode(): "supabase" | "local" {
  return isSupabaseConfigured() ? "supabase" : "local";
}

// ============================================================================
// SETTINGS
// ============================================================================
export async function getSettings(): Promise<ShopSettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("shop_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (error) throw new Error(error.message);
    return {
      ...data,
      tax_rate: Number(data.tax_rate ?? 0),
      default_reorder_level: Number(data.default_reorder_level ?? 3),
    };
  }
  return readLocalDb().settings;
}

export async function updateSettings(
  patch: Partial<ShopSettings>
): Promise<ShopSettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { id: _ignore, updated_at: _u, ...clean } = patch;
    const { data, error } = await sb
      .from("shop_settings")
      .update(clean)
      .eq("id", 1)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as ShopSettings;
  }
  const db = readLocalDb();
  db.settings = {
    ...db.settings,
    ...patch,
    id: 1,
    updated_at: new Date().toISOString(),
  };
  writeLocalDb(db);
  return db.settings;
}

// ============================================================================
// PRODUCTS
// ============================================================================
function normalizeProduct(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    sku: String(row.sku),
    legacy_code: row.legacy_code ? String(row.legacy_code) : null,
    barcode: row.barcode ? String(row.barcode) : null,
    name: String(row.name),
    brand: String(row.brand || "Generic"),
    category: String(row.category),
    subcategory: String(row.subcategory || ""),
    viscosity_grade: row.viscosity_grade ? String(row.viscosity_grade) : null,
    pack_size: String(row.pack_size || "1L"),
    unit: String(row.unit || "bottle"),
    is_loose: Boolean(row.is_loose),
    purchase_price: Number(row.purchase_price ?? 0),
    selling_price: Number(row.selling_price ?? 0),
    min_selling_price:
      row.min_selling_price !== null && row.min_selling_price !== undefined
        ? Number(row.min_selling_price)
        : null,
    current_stock: Number(row.current_stock ?? 0),
    reorder_level: Number(row.reorder_level ?? 3),
    pricing_status:
      row.pricing_status === "pending_pricing" ? "pending_pricing" : "active",
    remarks: row.remarks ? String(row.remarks) : null,
    source_sheet: row.source_sheet ? String(row.source_sheet) : null,
    stock_parent_id: row.stock_parent_id ? String(row.stock_parent_id) : null,
    stock_deduct_multiplier: Number(row.stock_deduct_multiplier ?? 1),
    is_active: row.is_active !== false,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

function enrichParentStock(products: Product[]): Product[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return products.map((p) => {
    if (!p.stock_parent_id) return p;
    const parent = byId.get(p.stock_parent_id);
    if (!parent) return p;
    return {
      ...p,
      parent_sku: parent.sku,
      parent_name: parent.name,
      parent_stock: parent.current_stock,
    };
  });
}

export async function listProducts(includeInactive = false): Promise<Product[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    let q = sb.from("products").select("*").order("sku", { ascending: true });
    if (!includeInactive) q = q.eq("is_active", true);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return enrichParentStock((data || []).map((r) => normalizeProduct(r)));
  }
  const db = readLocalDb();
  return enrichParentStock(
    db.products
      .filter((p) => (includeInactive ? true : p.is_active))
      .sort((a, b) => a.sku.localeCompare(b.sku))
  );
}

export async function createProduct(
  input: Omit<Product, "id" | "created_at" | "updated_at">
): Promise<Product> {
  const pricingStatus =
    input.selling_price && input.selling_price > 0
      ? "active"
      : "pending_pricing";

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("products")
      .insert({ ...input, pricing_status: pricingStatus })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return normalizeProduct(data);
  }

  const db = readLocalDb();
  if (db.products.some((p) => p.sku.toLowerCase() === input.sku.toLowerCase())) {
    throw new Error(`SKU ${input.sku} already exists`);
  }
  const now = new Date().toISOString();
  const created: Product = {
    ...input,
    id: crypto.randomUUID(),
    pricing_status: pricingStatus,
    created_at: now,
    updated_at: now,
  };
  db.products.push(created);
  if (created.current_stock > 0) {
    db.stock_movements.unshift({
      id: crypto.randomUUID(),
      product_id: created.id,
      sku: created.sku,
      product_name: created.name,
      movement_type: "opening_stock",
      quantity_delta: created.current_stock,
      stock_before: 0,
      stock_after: created.current_stock,
      unit_cost: created.purchase_price,
      reference_type: "opening",
      reference_id: created.sku,
      notes: "Opening stock on product creation",
      created_at: now,
    });
  }
  writeLocalDb(db);
  return created;
}

export async function updateProduct(
  id: string,
  patch: Partial<Product>
): Promise<Product> {
  const {
    id: _i,
    created_at: _c,
    updated_at: _u,
    parent_sku: _ps,
    parent_name: _pn,
    parent_stock: _pst,
    ...nextPatch
  } = patch;
  if (nextPatch.selling_price !== undefined) {
    nextPatch.pricing_status =
      Number(nextPatch.selling_price) > 0 ? "active" : "pending_pricing";
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("products")
      .update(nextPatch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    // Auto-sync proportional unit cost to linked Bage/Kala children when parent buy price changes
    if (nextPatch.purchase_price !== undefined && Number(nextPatch.purchase_price) > 0) {
      const { data: children } = await sb
        .from("products")
        .select("id, stock_deduct_multiplier")
        .eq("stock_parent_id", id);
      if (children && children.length > 0) {
        await Promise.all(
          children.map((ch) =>
            sb
              .from("products")
              .update({
                purchase_price: Number(
                  (Number(nextPatch.purchase_price) * Number(ch.stock_deduct_multiplier || 1)).toFixed(2)
                ),
              })
              .eq("id", ch.id)
          )
        );
      }
    }
    return normalizeProduct(data);
  }

  const db = readLocalDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error("Product not found");
  const now = new Date().toISOString();
  db.products[idx] = {
    ...db.products[idx],
    ...nextPatch,
    id,
    updated_at: now,
  };
  if (nextPatch.purchase_price !== undefined && Number(nextPatch.purchase_price) > 0) {
    for (const child of db.products) {
      if (child.stock_parent_id === id) {
        child.purchase_price = Number(
          (Number(nextPatch.purchase_price) * (child.stock_deduct_multiplier || 1)).toFixed(2)
        );
        child.updated_at = now;
      }
    }
  }
  writeLocalDb(db);
  return db.products[idx];
}

export async function deleteProduct(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { error } = await sb
      .from("products")
      .update({ is_active: false })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const db = readLocalDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx !== -1) {
    db.products[idx].is_active = false;
    writeLocalDb(db);
  }
}

export async function adjustStock(
  productId: string,
  delta: number,
  movementType: MovementType,
  notes = ""
): Promise<{ stock_before: number; stock_after: number }> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb.rpc("adjust_stock_transaction", {
      p_product_id: productId,
      p_delta: delta,
      p_movement_type: movementType,
      p_notes: notes,
    });
    if (error) throw new Error(error.message);
    return {
      stock_before: Number(data.stock_before),
      stock_after: Number(data.stock_after),
    };
  }

  const db = readLocalDb();
  const prod = db.products.find((p) => p.id === productId);
  if (!prod) throw new Error("Product not found");
  const before = prod.current_stock;
  const after = Number((before + delta).toFixed(3));
  prod.current_stock = after;
  prod.updated_at = new Date().toISOString();

  db.stock_movements.unshift({
    id: crypto.randomUUID(),
    product_id: prod.id,
    sku: prod.sku,
    product_name: prod.name,
    movement_type: movementType,
    quantity_delta: delta,
    stock_before: before,
    stock_after: after,
    unit_cost: prod.purchase_price,
    reference_type: "adjustment",
    reference_id: prod.sku,
    notes: notes || "Manual stock adjustment",
    created_at: new Date().toISOString(),
  });
  writeLocalDb(db);
  return { stock_before: before, stock_after: after };
}

// ============================================================================
// SALES & INVOICES
// ============================================================================
function normalizeSale(row: Record<string, unknown>): Sale {
  const items = Array.isArray(row.sale_items)
    ? row.sale_items
    : Array.isArray(row.items)
      ? row.items
      : [];
  return {
    id: String(row.id),
    invoice_number: String(row.invoice_number),
    customer_id: row.customer_id ? String(row.customer_id) : null,
    customer_name: String(row.customer_name || "Walk-in Customer"),
    customer_phone: row.customer_phone ? String(row.customer_phone) : null,
    vehicle_no: row.vehicle_no ? String(row.vehicle_no) : null,
    subtotal: Number(row.subtotal ?? 0),
    discount_amount: Number(row.discount_amount ?? 0),
    tax_amount: Number(row.tax_amount ?? 0),
    total_amount: Number(row.total_amount ?? 0),
    total_cost: Number(row.total_cost ?? 0),
    gross_profit: Number(row.gross_profit ?? 0),
    payment_method: (row.payment_method as Sale["payment_method"]) || "cash",
    amount_tendered: Number(row.amount_tendered ?? 0),
    change_due: Number(row.change_due ?? 0),
    status: (row.status as Sale["status"]) || "completed",
    cashier_name: String(row.cashier_name || "Counter 1"),
    notes: row.notes ? String(row.notes) : null,
    sold_at: String(row.sold_at || row.created_at),
    created_at: String(row.created_at || row.sold_at),
    items: items.map((it: Record<string, unknown>) => ({
      id: String(it.id),
      sale_id: String(it.sale_id),
      product_id: it.product_id ? String(it.product_id) : null,
      sku: String(it.sku),
      product_name: String(it.product_name),
      brand: String(it.brand || "Generic"),
      category: String(it.category || ""),
      pack_size: String(it.pack_size || ""),
      viscosity_grade: it.viscosity_grade ? String(it.viscosity_grade) : null,
      is_loose: Boolean(it.is_loose),
      quantity: Number(it.quantity ?? 0),
      unit_cost: Number(it.unit_cost ?? 0),
      unit_price: Number(it.unit_price ?? 0),
      discount_amount: Number(it.discount_amount ?? 0),
      line_total: Number(it.line_total ?? 0),
      line_profit: Number(it.line_profit ?? 0),
    })),
  };
}

export async function listSales(from?: string, to?: string): Promise<Sale[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    let q = sb
      .from("sales")
      .select("*, sale_items(*)")
      .order("sold_at", { ascending: false })
      .limit(1000);
    if (from) q = q.gte("sold_at", `${from}T00:00:00+05:30`);
    if (to) q = q.lte("sold_at", `${to}T23:59:59.999+05:30`);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []).map((r) => normalizeSale(r));
  }

  const db = readLocalDb();
  return db.sales
    .filter((s) => {
      const d = toSriLankaDateISO(s.sold_at);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    })
    .sort((a, b) => new Date(b.sold_at).getTime() - new Date(a.sold_at).getTime());
}

export async function getSaleById(id: string): Promise<Sale | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("sales")
      .select("*, sale_items(*)")
      .eq("id", id)
      .single();
    if (error) return null;
    return normalizeSale(data);
  }
  const db = readLocalDb();
  return db.sales.find((s) => s.id === id) || null;
}

export async function createSale(input: CreateSaleInput): Promise<Sale> {
  if (!input.items || input.items.length === 0) {
    throw new Error("Cart cannot be empty");
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb.rpc("create_sale_transaction", {
      payload: input,
    });
    if (error) throw new Error(error.message);
    const full = await getSaleById(data.id);
    if (!full) throw new Error("Sale created but could not be loaded");
    return full;
  }

  const db = readLocalDb();
  const now = new Date();
  const iso = now.toISOString();
  const prefix = db.settings.invoice_prefix || "VIS";
  const invoiceNumber = `${prefix}-${now.getFullYear()}-${String(db.invoice_seq++).padStart(4, "0")}`;
  const saleId = crypto.randomUUID();

  let subtotal = 0;
  let totalCost = 0;
  const saleItems: NonNullable<Sale["items"]> = [];

  for (const line of input.items) {
    const prod = db.products.find((p) => p.id === line.product_id);
    if (!prod) throw new Error(`Product not found: ${line.product_id}`);
    const qty = Number(line.quantity);
    if (qty <= 0) throw new Error("Invalid quantity");

    // If linked to a parent loose barrel (e.g. Bage 375ml -> 0.375L, Kala 180ml -> 0.180L), deduct from parent
    const parentProd = prod.stock_parent_id
      ? db.products.find((p) => p.id === prod.stock_parent_id) || null
      : null;
    const stockTarget = parentProd || prod;
    const multiplier = parentProd ? Number(prod.stock_deduct_multiplier || 1) : 1;
    const deductQty = Number((qty * multiplier).toFixed(3));

    const effectiveUnitCost =
      prod.purchase_price > 0
        ? prod.purchase_price
        : parentProd && parentProd.purchase_price > 0
          ? Number((parentProd.purchase_price * multiplier).toFixed(2))
          : 0;

    const unitPrice = Number(line.unit_price);
    const lineDisc = Number(line.discount_amount || 0);
    const lineTotal = Math.max(0, Number((qty * unitPrice - lineDisc).toFixed(2)));
    const lineCost = Number((qty * effectiveUnitCost).toFixed(2));
    const lineProfit = Number((lineTotal - lineCost).toFixed(2));

    subtotal += lineTotal;
    totalCost += lineCost;

    const before = stockTarget.current_stock;
    const after = Number((before - deductQty).toFixed(3));
    stockTarget.current_stock = after;
    stockTarget.updated_at = iso;

    saleItems.push({
      id: crypto.randomUUID(),
      sale_id: saleId,
      product_id: prod.id,
      sku: prod.sku,
      product_name: prod.name,
      brand: prod.brand,
      category: prod.category,
      pack_size: prod.pack_size,
      viscosity_grade: prod.viscosity_grade,
      is_loose: prod.is_loose,
      quantity: qty,
      unit_cost: effectiveUnitCost,
      unit_price: unitPrice,
      discount_amount: lineDisc,
      line_total: lineTotal,
      line_profit: lineProfit,
    });

    db.stock_movements.unshift({
      id: crypto.randomUUID(),
      product_id: stockTarget.id,
      sku: stockTarget.sku,
      product_name: stockTarget.name,
      movement_type: "sale",
      quantity_delta: -deductQty,
      stock_before: before,
      stock_after: after,
      unit_cost: stockTarget.purchase_price,
      reference_type: "sale",
      reference_id: invoiceNumber,
      notes: parentProd
        ? `POS Sale ${invoiceNumber} via ${prod.name} (${qty}x ${prod.pack_size})`
        : `POS Sale ${invoiceNumber}`,
      created_at: iso,
    });
  }

  const orderDiscount = Number(input.discount_amount || 0);
  const netPreTax = Math.max(0, subtotal - orderDiscount);
  const taxAmount =
    db.settings.tax_enabled && db.settings.tax_rate > 0
      ? Number((netPreTax * (db.settings.tax_rate / 100)).toFixed(2))
      : 0;
  const totalAmount = Number((netPreTax + taxAmount).toFixed(2));
  const grossProfit = Number((netPreTax - totalCost).toFixed(2));
  const tendered =
    input.payment_method === "cash"
      ? Number(input.amount_tendered || totalAmount)
      : totalAmount;
  const changeDue =
    input.payment_method === "cash"
      ? Math.max(0, Number((tendered - totalAmount).toFixed(2)))
      : 0;

  const sale: Sale = {
    id: saleId,
    invoice_number: invoiceNumber,
    customer_id: input.customer_id || null,
    customer_name: input.customer_name?.trim() || "Walk-in Customer",
    customer_phone: input.customer_phone?.trim() || null,
    vehicle_no: input.vehicle_no?.trim().toUpperCase() || null,
    subtotal: Number(subtotal.toFixed(2)),
    discount_amount: orderDiscount,
    tax_amount: taxAmount,
    total_amount: totalAmount,
    total_cost: Number(totalCost.toFixed(2)),
    gross_profit: grossProfit,
    payment_method: input.payment_method,
    amount_tendered: tendered,
    change_due: changeDue,
    status: "completed",
    cashier_name: input.cashier_name?.trim() || "Counter 1",
    notes: input.notes?.trim() || null,
    sold_at: iso,
    created_at: iso,
    items: saleItems,
  };

  if (input.payment_method === "credit" && input.customer_id) {
    const cust = db.customers.find((c) => c.id === input.customer_id);
    if (cust) {
      cust.credit_balance = Number((cust.credit_balance + totalAmount).toFixed(2));
      cust.updated_at = iso;
    }
  }

  db.sales.unshift(sale);
  writeLocalDb(db);
  return sale;
}

export async function voidSale(id: string, reason = "Voided at counter"): Promise<Sale> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { error } = await sb.rpc("void_sale_transaction", {
      p_sale_id: id,
      p_reason: reason,
    });
    if (error) throw new Error(error.message);
    const updated = await getSaleById(id);
    if (!updated) throw new Error("Sale not found");
    return updated;
  }

  const db = readLocalDb();
  const sale = db.sales.find((s) => s.id === id);
  if (!sale) throw new Error("Sale not found");
  if (sale.status !== "completed") throw new Error("Sale is already voided");

  const now = new Date().toISOString();
  for (const item of sale.items || []) {
    if (!item.product_id) continue;
    const prod = db.products.find((p) => p.id === item.product_id);
    if (!prod) continue;
    const parentProd = prod.stock_parent_id
      ? db.products.find((p) => p.id === prod.stock_parent_id) || null
      : null;
    const stockTarget = parentProd || prod;
    const restoreQty = parentProd
      ? Number((item.quantity * Number(prod.stock_deduct_multiplier || 1)).toFixed(3))
      : item.quantity;

    const before = stockTarget.current_stock;
    const after = Number((before + restoreQty).toFixed(3));
    stockTarget.current_stock = after;
    stockTarget.updated_at = now;
    db.stock_movements.unshift({
      id: crypto.randomUUID(),
      product_id: stockTarget.id,
      sku: stockTarget.sku,
      product_name: stockTarget.name,
      movement_type: "sale_void",
      quantity_delta: restoreQty,
      stock_before: before,
      stock_after: after,
      unit_cost: stockTarget.purchase_price,
      reference_type: "sale_void",
      reference_id: sale.invoice_number,
      notes: reason,
      created_at: now,
    });
  }

  sale.status = "voided";
  sale.notes = [sale.notes, `VOIDED: ${reason}`].filter(Boolean).join(" | ");
  if (sale.payment_method === "credit" && sale.customer_id) {
    const cust = db.customers.find((c) => c.id === sale.customer_id);
    if (cust) {
      cust.credit_balance = Math.max(
        0,
        Number((cust.credit_balance - sale.total_amount).toFixed(2))
      );
    }
  }
  writeLocalDb(db);
  return sale;
}

export async function deleteSale(id: string): Promise<{
  id: string;
  invoice_number: string;
  total_amount: number;
  status: string;
  stock_restored: boolean;
}> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const sale = await getSaleById(id);
    if (!sale) throw new Error("Invoice not found");

    let stockRestored = false;
    // If the invoice was still active (completed), atomically restore stock & customer credit first
    if (sale.status === "completed") {
      const { error: voidErr } = await sb.rpc("void_sale_transaction", {
        p_sale_id: id,
        p_reason: "Deleted invoice",
      });
      if (voidErr) throw new Error(voidErr.message);
      stockRestored = true;
    }

    // Remove stock movement rows associated with this deleted/sample invoice
    await sb
      .from("stock_movements")
      .delete()
      .eq("reference_id", sale.invoice_number);

    // Permanently delete the invoice (sale_items cascade-delete via FK)
    const { error: delErr } = await sb.from("sales").delete().eq("id", id);
    if (delErr) throw new Error(delErr.message);

    return {
      id: sale.id,
      invoice_number: sale.invoice_number,
      total_amount: sale.total_amount,
      status: sale.status,
      stock_restored: stockRestored,
    };
  }

  const db = readLocalDb();
  const idx = db.sales.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error("Invoice not found");
  const sale = db.sales[idx];
  const now = new Date().toISOString();
  let stockRestored = false;

  if (sale.status === "completed") {
    for (const item of sale.items || []) {
      if (!item.product_id) continue;
      const prod = db.products.find((p) => p.id === item.product_id);
      if (!prod) continue;
      const parentProd = prod.stock_parent_id
        ? db.products.find((p) => p.id === prod.stock_parent_id) || null
        : null;
      const stockTarget = parentProd || prod;
      const restoreQty = parentProd
        ? Number((item.quantity * Number(prod.stock_deduct_multiplier || 1)).toFixed(3))
        : item.quantity;
      stockTarget.current_stock = Number(
        (stockTarget.current_stock + restoreQty).toFixed(3)
      );
      stockTarget.updated_at = now;
    }
    if (sale.payment_method === "credit" && sale.customer_id) {
      const cust = db.customers.find((c) => c.id === sale.customer_id);
      if (cust) {
        cust.credit_balance = Math.max(
          0,
          Number((cust.credit_balance - sale.total_amount).toFixed(2))
        );
      }
    }
    stockRestored = true;
  }

  db.stock_movements = db.stock_movements.filter(
    (m) => m.reference_id !== sale.invoice_number
  );
  db.sales.splice(idx, 1);
  writeLocalDb(db);

  return {
    id: sale.id,
    invoice_number: sale.invoice_number,
    total_amount: sale.total_amount,
    status: sale.status,
    stock_restored: stockRestored,
  };
}

// ============================================================================
// PURCHASES / GRN
// ============================================================================
export async function listPurchases(): Promise<Purchase[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("purchases")
      .select("*, purchase_items(*)")
      .order("purchased_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data || []).map((row) => ({
      ...row,
      total_amount: Number(row.total_amount ?? 0),
      items: (row.purchase_items || []).map((it: Record<string, unknown>) => ({
        ...it,
        quantity: Number(it.quantity ?? 0),
        unit_cost: Number(it.unit_cost ?? 0),
        line_total: Number(it.line_total ?? 0),
        updated_selling_price: it.updated_selling_price
          ? Number(it.updated_selling_price)
          : null,
      })),
    })) as Purchase[];
  }
  return readLocalDb().purchases.sort((a, b) =>
    b.purchased_at.localeCompare(a.purchased_at)
  );
}

export async function createPurchase(input: CreatePurchaseInput): Promise<Purchase> {
  if (!input.items || input.items.length === 0) {
    throw new Error("Purchase must contain at least one item");
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb.rpc("create_purchase_transaction", {
      payload: input,
    });
    if (error) throw new Error(error.message);
    const { data: full, error: loadErr } = await sb
      .from("purchases")
      .select("*, purchase_items(*)")
      .eq("id", data.id)
      .single();
    if (loadErr) throw new Error(loadErr.message);
    return {
      ...full,
      total_amount: Number(full.total_amount ?? 0),
      items: full.purchase_items || [],
    } as Purchase;
  }

  const db = readLocalDb();
  const now = new Date();
  const iso = now.toISOString();
  const grnNo = `GRN-${now.getFullYear()}-${String(db.grn_seq++).padStart(4, "0")}`;
  const purchaseId = crypto.randomUUID();
  let total = 0;
  const items: NonNullable<Purchase["items"]> = [];

  for (const line of input.items) {
    const prod = db.products.find((p) => p.id === line.product_id);
    if (!prod) throw new Error(`Product not found: ${line.product_id}`);
    const qty = Number(line.quantity);
    const cost = Number(line.unit_cost);
    const lineTotal = Number((qty * cost).toFixed(2));
    total += lineTotal;

    const before = prod.current_stock;
    const after = Number((before + qty).toFixed(3));
    prod.current_stock = after;
    if (cost > 0) {
      prod.purchase_price = cost;
      for (const child of db.products) {
        if (child.stock_parent_id === prod.id) {
          child.purchase_price = Number(
            (cost * (child.stock_deduct_multiplier || 1)).toFixed(2)
          );
          child.updated_at = iso;
        }
      }
    }
    if (line.updated_selling_price && line.updated_selling_price > 0) {
      prod.selling_price = Number(line.updated_selling_price);
      prod.pricing_status = "active";
    }
    prod.updated_at = iso;

    items.push({
      id: crypto.randomUUID(),
      purchase_id: purchaseId,
      product_id: prod.id,
      sku: prod.sku,
      product_name: prod.name,
      quantity: qty,
      unit_cost: cost,
      line_total: lineTotal,
      updated_selling_price: line.updated_selling_price ?? null,
    });

    db.stock_movements.unshift({
      id: crypto.randomUUID(),
      product_id: prod.id,
      sku: prod.sku,
      product_name: prod.name,
      movement_type: "purchase",
      quantity_delta: qty,
      stock_before: before,
      stock_after: after,
      unit_cost: cost,
      reference_type: "purchase",
      reference_id: grnNo,
      notes: `GRN ${grnNo} (${input.supplier_name})`,
      created_at: iso,
    });
  }

  const created: Purchase = {
    id: purchaseId,
    grn_number: grnNo,
    supplier_id: input.supplier_id || null,
    supplier_name: input.supplier_name || "Direct Supplier",
    reference_no: input.reference_no || null,
    total_amount: Number(total.toFixed(2)),
    payment_status: input.payment_status || "paid",
    notes: input.notes || null,
    purchased_at: iso,
    created_at: iso,
    items,
  };

  db.purchases.unshift(created);
  writeLocalDb(db);
  return created;
}

// ============================================================================
// CUSTOMERS, SUPPLIERS, EXPENSES, MOVEMENTS
// ============================================================================
export async function listCustomers(): Promise<Customer[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("customers")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []).map((c) => ({
      ...c,
      credit_balance: Number(c.credit_balance ?? 0),
    }));
  }
  return readLocalDb().customers.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createCustomer(
  input: Omit<Customer, "id" | "created_at" | "updated_at">
): Promise<Customer> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("customers")
      .insert(input)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { ...data, credit_balance: Number(data.credit_balance ?? 0) };
  }
  const db = readLocalDb();
  const now = new Date().toISOString();
  const created: Customer = {
    ...input,
    id: crypto.randomUUID(),
    created_at: now,
    updated_at: now,
  };
  db.customers.push(created);
  writeLocalDb(db);
  return created;
}

export async function updateCustomer(
  id: string,
  patch: Partial<Customer>
): Promise<Customer> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { id: _i, created_at: _c, updated_at: _u, ...clean } = patch;
    const { data, error } = await sb
      .from("customers")
      .update(clean)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { ...data, credit_balance: Number(data.credit_balance ?? 0) };
  }
  const db = readLocalDb();
  const idx = db.customers.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error("Customer not found");
  db.customers[idx] = {
    ...db.customers[idx],
    ...patch,
    id,
    updated_at: new Date().toISOString(),
  };
  writeLocalDb(db);
  return db.customers[idx];
}

export async function listSuppliers(): Promise<Supplier[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("suppliers")
      .select("*")
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []) as Supplier[];
  }
  return readLocalDb().suppliers.sort((a, b) => a.name.localeCompare(b.name));
}

export async function createSupplier(
  input: Omit<Supplier, "id" | "created_at">
): Promise<Supplier> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("suppliers")
      .insert(input)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Supplier;
  }
  const db = readLocalDb();
  const created: Supplier = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.suppliers.push(created);
  writeLocalDb(db);
  return created;
}

export async function listExpenses(from?: string, to?: string): Promise<Expense[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    let q = sb
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (from) q = q.gte("expense_date", from);
    if (to) q = q.lte("expense_date", to);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []).map((e) => ({
      ...e,
      amount: Number(e.amount ?? 0),
      paid_to: e.paid_to ?? null,
      reference_no: e.reference_no ?? null,
      notes: e.notes ?? null,
      recorded_by: e.recorded_by || "Admin",
    }));
  }
  return readLocalDb()
    .expenses.filter((e) => {
      if (from && e.expense_date < from) return false;
      if (to && e.expense_date > to) return false;
      return true;
    })
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
}

export async function createExpense(
  input: Omit<Expense, "id" | "created_at">
): Promise<Expense> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("expenses")
      .insert(input)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return {
      ...data,
      amount: Number(data.amount ?? 0),
      paid_to: data.paid_to ?? null,
      reference_no: data.reference_no ?? null,
      notes: data.notes ?? null,
      recorded_by: data.recorded_by || "Admin",
    };
  }
  const db = readLocalDb();
  const created: Expense = {
    ...input,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  db.expenses.unshift(created);
  writeLocalDb(db);
  return created;
}

export async function deleteExpense(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { error } = await sb.from("expenses").delete().eq("id", id);
    if (error) throw new Error(error.message);
    return;
  }
  const db = readLocalDb();
  db.expenses = db.expenses.filter((e) => e.id !== id);
  writeLocalDb(db);
}

// ============================================================================
// CUSTOM EXPENSE CATEGORIES (Rent, Electricity Bill, Salaries, + Custom)
// ============================================================================
export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("expense_categories")
      .select("*")
      .order("is_default", { ascending: false })
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []) as ExpenseCategory[];
  }
  return readLocalDb().expense_categories;
}

export async function createExpenseCategory(
  name: string,
  description?: string | null
): Promise<ExpenseCategory> {
  const cleanName = name.trim();
  if (!cleanName) throw new Error("Category name is required");

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("expense_categories")
      .insert({
        name: cleanName,
        description: description?.trim() || null,
        is_default: false,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as ExpenseCategory;
  }

  const db = readLocalDb();
  if (
    db.expense_categories.some(
      (c) => c.name.toLowerCase() === cleanName.toLowerCase()
    )
  ) {
    throw new Error(`Expense category "${cleanName}" already exists`);
  }
  const created: ExpenseCategory = {
    id: crypto.randomUUID(),
    name: cleanName,
    description: description?.trim() || null,
    is_default: false,
    created_at: new Date().toISOString(),
  };
  db.expense_categories.push(created);
  writeLocalDb(db);
  return created;
}

// ============================================================================
// APP USERS (2 ADMIN LOGINS + POS CASHIER LOGINS)
// ============================================================================
export async function findUserByUsername(
  username: string
): Promise<(AppUser & { password_hash: string }) | null> {
  const clean = username.trim().toLowerCase();
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("app_users")
      .select("*")
      .ilike("username", clean)
      .single();
    if (error || !data) return null;
    return data as AppUser & { password_hash: string };
  }
  const db = readLocalDb();
  return (
    db.app_users.find((u) => u.username.toLowerCase() === clean) || null
  );
}

export async function touchUserLogin(userId: string): Promise<void> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    await sb.from("app_users").update({ last_login_at: now }).eq("id", userId);
    return;
  }
  const db = readLocalDb();
  const u = db.app_users.find((x) => x.id === userId);
  if (u) {
    u.last_login_at = now;
    writeLocalDb(db);
  }
}

export async function listUsers(): Promise<AppUser[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("app_users")
      .select("id, username, full_name, role, is_active, last_login_at, created_at, updated_at")
      .order("role", { ascending: true })
      .order("username", { ascending: true });
    if (error) throw new Error(error.message);
    return (data || []) as AppUser[];
  }
  return readLocalDb().app_users.map(
    ({ password_hash: _pw, ...safe }) => safe
  );
}

export async function createUser(input: {
  username: string;
  full_name: string;
  role: "admin" | "cashier";
  password: string;
}): Promise<AppUser> {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    throw new Error(
      "Username must be 3-32 characters (letters, numbers, ., _, -)"
    );
  }
  if (input.password.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }
  const password_hash = hashPassword(input.password);

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("app_users")
      .insert({
        username,
        full_name: input.full_name.trim(),
        role: input.role,
        password_hash,
        is_active: true,
      })
      .select("id, username, full_name, role, is_active, last_login_at, created_at, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return data as AppUser;
  }

  const db = readLocalDb();
  if (db.app_users.some((u) => u.username.toLowerCase() === username)) {
    throw new Error(`Username "${username}" already exists`);
  }
  const now = new Date().toISOString();
  const created = {
    id: crypto.randomUUID(),
    username,
    full_name: input.full_name.trim(),
    role: input.role,
    password_hash,
    is_active: true,
    last_login_at: null,
    created_at: now,
    updated_at: now,
  };
  db.app_users.push(created);
  writeLocalDb(db);
  const { password_hash: _pw, ...safe } = created;
  return safe;
}

export async function updateUser(
  id: string,
  patch: {
    full_name?: string;
    role?: "admin" | "cashier";
    is_active?: boolean;
    password?: string;
  }
): Promise<AppUser> {
  const updates: Record<string, unknown> = {};
  if (patch.full_name !== undefined) updates.full_name = patch.full_name.trim();
  if (patch.role !== undefined) updates.role = patch.role;
  if (patch.is_active !== undefined) updates.is_active = patch.is_active;
  if (patch.password && patch.password.length >= 6) {
    updates.password_hash = hashPassword(patch.password);
  }

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("app_users")
      .update(updates)
      .eq("id", id)
      .select("id, username, full_name, role, is_active, last_login_at, created_at, updated_at")
      .single();
    if (error) throw new Error(error.message);
    return data as AppUser;
  }

  const db = readLocalDb();
  const idx = db.app_users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error("User not found");
  db.app_users[idx] = {
    ...db.app_users[idx],
    ...updates,
    updated_at: new Date().toISOString(),
  };
  writeLocalDb(db);
  const { password_hash: _pw, ...safe } = db.app_users[idx];
  return safe;
}

// ============================================================================
// ACTIVITY & AUDIT LOGS
// ============================================================================
export async function logActivity(entry: {
  session?: SessionPayload | null;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const row = {
    user_id: entry.session?.userId ?? null,
    username: entry.session?.username ?? "system",
    user_name: entry.session?.fullName ?? "System",
    user_role: entry.session?.role ?? "admin",
    action: entry.action,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id ?? null,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
  };

  try {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseServerClient();
      await sb.from("activity_logs").insert(row);
      return;
    }
    const db = readLocalDb();
    db.activity_logs.unshift({
      id: crypto.randomUUID(),
      ...row,
      created_at: new Date().toISOString(),
    });
    if (db.activity_logs.length > 2000) {
      db.activity_logs = db.activity_logs.slice(0, 2000);
    }
    writeLocalDb(db);
  } catch {
    // Audit logging should never crash primary business transactions
  }
}

export async function listActivityLogs(filters?: {
  from?: string;
  to?: string;
  action?: string;
  username?: string;
  limit?: number;
}): Promise<ActivityLog[]> {
  const limit = Math.min(500, filters?.limit ?? 200);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    let q = sb
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (filters?.from) q = q.gte("created_at", `${filters.from}T00:00:00+05:30`);
    if (filters?.to) q = q.lte("created_at", `${filters.to}T23:59:59.999+05:30`);
    if (filters?.action && filters.action !== "ALL") {
      q = q.eq("action", filters.action);
    }
    if (filters?.username && filters.username !== "ALL") {
      q = q.eq("username", filters.username);
    }
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data || []) as ActivityLog[];
  }

  return readLocalDb()
    .activity_logs.filter((l) => {
      const d = toSriLankaDateISO(l.created_at);
      if (filters?.from && d < filters.from) return false;
      if (filters?.to && d > filters.to) return false;
      if (filters?.action && filters.action !== "ALL" && l.action !== filters.action) {
        return false;
      }
      if (
        filters?.username &&
        filters.username !== "ALL" &&
        l.username !== filters.username
      ) {
        return false;
      }
      return true;
    })
    .slice(0, limit);
}

export async function listStockMovements(limit = 150): Promise<StockMovement[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServerClient();
    const { data, error } = await sb
      .from("stock_movements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data || []).map((m) => ({
      ...m,
      quantity_delta: Number(m.quantity_delta ?? 0),
      stock_before: Number(m.stock_before ?? 0),
      stock_after: Number(m.stock_after ?? 0),
      unit_cost: Number(m.unit_cost ?? 0),
    }));
  }
  return readLocalDb().stock_movements.slice(0, limit);
}

// ============================================================================
// COMPREHENSIVE REPORTS & ANALYTICS AGGREGATOR
// ============================================================================
export async function getReportsSummary(
  dateFrom: string,
  dateTo: string
): Promise<ReportsSummary> {
  const [sales, products, expenses] = await Promise.all([
    listSales(dateFrom, dateTo),
    listProducts(false),
    listExpenses(dateFrom, dateTo),
  ]);

  const completed = sales.filter((s) => s.status === "completed");
  const voided = sales.filter((s) => s.status !== "completed");

  let totalRevenue = 0;
  let totalCost = 0;
  let grossProfit = 0;
  let totalDiscounts = 0;
  let totalTax = 0;
  let unitsSold = 0;

  const dailyMap = new Map<
    string,
    { date: string; revenue: number; cost: number; profit: number; invoices: number }
  >();
  const paymentMap = new Map<string, { method: string; count: number; amount: number }>();
  const categoryMap = new Map<
    string,
    { category: string; revenue: number; cost: number; profit: number; units: number }
  >();
  const brandMap = new Map<
    string,
    { brand: string; revenue: number; profit: number; units: number }
  >();
  const productMap = new Map<
    string,
    {
      sku: string;
      product_name: string;
      brand: string;
      category: string;
      units_sold: number;
      revenue: number;
      cost: number;
      profit: number;
    }
  >();

  for (const s of completed) {
    totalRevenue += s.total_amount;
    totalCost += s.total_cost;
    grossProfit += s.gross_profit;
    totalDiscounts +=
      s.discount_amount +
      (s.items || []).reduce((acc, it) => acc + it.discount_amount, 0);
    totalTax += s.tax_amount;

    const day = toSriLankaDateISO(s.sold_at);
    const dEntry = dailyMap.get(day) || {
      date: day,
      revenue: 0,
      cost: 0,
      profit: 0,
      invoices: 0,
    };
    dEntry.revenue += s.total_amount;
    dEntry.cost += s.total_cost;
    dEntry.profit += s.gross_profit;
    dEntry.invoices += 1;
    dailyMap.set(day, dEntry);

    const pEntry = paymentMap.get(s.payment_method) || {
      method: s.payment_method,
      count: 0,
      amount: 0,
    };
    pEntry.count += 1;
    pEntry.amount += s.total_amount;
    paymentMap.set(s.payment_method, pEntry);

    for (const item of s.items || []) {
      unitsSold += item.quantity;
      const lineCost = item.quantity * item.unit_cost;

      const catKey = item.category || "Uncategorized";
      const cEntry = categoryMap.get(catKey) || {
        category: catKey,
        revenue: 0,
        cost: 0,
        profit: 0,
        units: 0,
      };
      cEntry.revenue += item.line_total;
      cEntry.cost += lineCost;
      cEntry.profit += item.line_profit;
      cEntry.units += item.quantity;
      categoryMap.set(catKey, cEntry);

      const bKey = item.brand || "Generic";
      const bEntry = brandMap.get(bKey) || {
        brand: bKey,
        revenue: 0,
        profit: 0,
        units: 0,
      };
      bEntry.revenue += item.line_total;
      bEntry.profit += item.line_profit;
      bEntry.units += item.quantity;
      brandMap.set(bKey, bEntry);

      const prEntry = productMap.get(item.sku) || {
        sku: item.sku,
        product_name: item.product_name,
        brand: bKey,
        category: catKey,
        units_sold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      prEntry.units_sold += item.quantity;
      prEntry.revenue += item.line_total;
      prEntry.cost += lineCost;
      prEntry.profit += item.line_profit;
      productMap.set(item.sku, prEntry);
    }
  }

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netProfit = grossProfit - totalExpenses;

  // Inventory Valuation
  let activePriced = 0;
  let pendingPricing = 0;
  let totalUnitsOnHand = 0;
  let totalCostVal = 0;
  let totalRetailVal = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const invCatMap = new Map<
    string,
    {
      category: string;
      skus: number;
      units: number;
      cost_value: number;
      retail_value: number;
      low_stock: number;
    }
  >();

  const lowStockItems: Product[] = [];
  const pendingPricingItems: Product[] = [];

  for (const p of products) {
    if (p.pricing_status === "active") activePriced++;
    else {
      pendingPricing++;
      pendingPricingItems.push(p);
    }

    // Linked child SKUs (Bage 375ml / Kala 180ml) draw from their parent barrel;
    // don't double-count their stock value or trigger false out-of-stock alerts.
    if (p.stock_parent_id) continue;

    const stock = Math.max(0, p.current_stock);
    const costVal = stock * p.purchase_price;
    const retailVal = stock * p.selling_price;
    totalUnitsOnHand += stock;
    totalCostVal += costVal;
    totalRetailVal += retailVal;

    const isLow = p.pricing_status === "active" && p.current_stock <= p.reorder_level;
    if (p.pricing_status === "active" && p.current_stock <= 0) outOfStockCount++;
    if (isLow) {
      lowStockCount++;
      lowStockItems.push(p);
    }

    const ic = invCatMap.get(p.category) || {
      category: p.category,
      skus: 0,
      units: 0,
      cost_value: 0,
      retail_value: 0,
      low_stock: 0,
    };
    ic.skus += 1;
    ic.units += stock;
    ic.cost_value += costVal;
    ic.retail_value += retailVal;
    if (isLow) ic.low_stock += 1;
    invCatMap.set(p.category, ic);
  }

  // Z-Report for Today (or dateTo)
  const zDate = dateTo || todayISO();
  const zSalesAll = await listSales(zDate, zDate);
  const zCompleted = zSalesAll.filter((s) => s.status === "completed");
  const zVoided = zSalesAll.filter((s) => s.status !== "completed");
  const zExpenses = await listExpenses(zDate, zDate);

  const zCash = zCompleted
    .filter((s) => s.payment_method === "cash")
    .reduce((a, s) => a + s.total_amount, 0);
  const zCard = zCompleted
    .filter((s) => s.payment_method === "card")
    .reduce((a, s) => a + s.total_amount, 0);
  const zBank = zCompleted
    .filter((s) => s.payment_method === "bank_transfer")
    .reduce((a, s) => a + s.total_amount, 0);
  const zCredit = zCompleted
    .filter((s) => s.payment_method === "credit")
    .reduce((a, s) => a + s.total_amount, 0);
  const zExpCash = zExpenses
    .filter((e) => e.payment_method === "cash")
    .reduce((a, e) => a + e.amount, 0);
  const zExpTotal = zExpenses.reduce((a, e) => a + e.amount, 0);

  return {
    storage_mode: getStorageMode(),
    date_from: dateFrom,
    date_to: dateTo,
    kpis: {
      total_revenue: Number(totalRevenue.toFixed(2)),
      total_cost: Number(totalCost.toFixed(2)),
      gross_profit: Number(grossProfit.toFixed(2)),
      gross_margin_pct: Number(calcGrossMarginPct(totalRevenue, totalCost).toFixed(1)),
      total_discounts: Number(totalDiscounts.toFixed(2)),
      total_tax: Number(totalTax.toFixed(2)),
      total_expenses: Number(totalExpenses.toFixed(2)),
      net_profit: Number(netProfit.toFixed(2)),
      invoice_count: completed.length,
      voided_count: voided.length,
      avg_ticket:
        completed.length > 0
          ? Number((totalRevenue / completed.length).toFixed(2))
          : 0,
      units_sold: Number(unitsSold.toFixed(2)),
    },
    daily_trend: Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    payment_breakdown: Array.from(paymentMap.values()).sort(
      (a, b) => b.amount - a.amount
    ),
    category_breakdown: Array.from(categoryMap.values())
      .map((c) => ({
        ...c,
        margin_pct: Number(calcGrossMarginPct(c.revenue, c.cost).toFixed(1)),
      }))
      .sort((a, b) => b.revenue - a.revenue),
    brand_breakdown: Array.from(brandMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15),
    top_products: Array.from(productMap.values())
      .map((p) => ({
        ...p,
        margin_pct: Number(calcGrossMarginPct(p.revenue, p.cost).toFixed(1)),
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 30),
    inventory_valuation: {
      total_skus: products.length,
      active_priced_skus: activePriced,
      pending_pricing_skus: pendingPricing,
      total_units_on_hand: Number(totalUnitsOnHand.toFixed(2)),
      total_cost_value: Number(totalCostVal.toFixed(2)),
      total_retail_value: Number(totalRetailVal.toFixed(2)),
      potential_profit: Number((totalRetailVal - totalCostVal).toFixed(2)),
      low_stock_count: lowStockCount,
      out_of_stock_count: outOfStockCount,
      by_category: Array.from(invCatMap.values()).sort(
        (a, b) => b.retail_value - a.retail_value
      ),
    },
    low_stock_items: lowStockItems.sort(
      (a, b) => a.current_stock - b.current_stock
    ),
    pending_pricing_items: pendingPricingItems,
    z_report: {
      date: zDate,
      completed_invoices: zCompleted.length,
      voided_invoices: zVoided.length,
      gross_sales: Number(
        zCompleted.reduce((a, s) => a + s.subtotal, 0).toFixed(2)
      ),
      discounts: Number(
        zCompleted
          .reduce(
            (a, s) =>
              a +
              s.discount_amount +
              (s.items || []).reduce((x, i) => x + i.discount_amount, 0),
            0
          )
          .toFixed(2)
      ),
      tax: Number(zCompleted.reduce((a, s) => a + s.tax_amount, 0).toFixed(2)),
      net_sales: Number(
        zCompleted.reduce((a, s) => a + s.total_amount, 0).toFixed(2)
      ),
      cogs: Number(
        zCompleted.reduce((a, s) => a + s.total_cost, 0).toFixed(2)
      ),
      gross_profit: Number(
        zCompleted.reduce((a, s) => a + s.gross_profit, 0).toFixed(2)
      ),
      cash_sales: Number(zCash.toFixed(2)),
      card_sales: Number(zCard.toFixed(2)),
      bank_transfer_sales: Number(zBank.toFixed(2)),
      credit_sales: Number(zCredit.toFixed(2)),
      expenses_today: Number(zExpTotal.toFixed(2)),
      expected_cash_in_drawer: Number((zCash - zExpCash).toFixed(2)),
    },
  };
}
