import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import seedCatalog from "@/data/seed-catalog.json";
import type {
  ActivityLog,
  AppUser,
  Customer,
  Expense,
  ExpenseCategory,
  Product,
  Purchase,
  Sale,
  ShopSettings,
  StockMovement,
  Supplier,
} from "@/types/pos";

export interface LocalUserRecord extends AppUser {
  password_hash: string;
}

export interface LocalDatabase {
  settings: ShopSettings;
  products: Product[];
  customers: Customer[];
  suppliers: Supplier[];
  sales: Sale[];
  purchases: Purchase[];
  stock_movements: StockMovement[];
  expenses: Expense[];
  expense_categories: ExpenseCategory[];
  app_users: LocalUserRecord[];
  activity_logs: ActivityLog[];
  invoice_seq: number;
  grn_seq: number;
}

const DATA_FILE = path.join(process.cwd(), "data", "local-store.json");

let memoryDb: LocalDatabase | null = null;

function uuid(): string {
  return crypto.randomUUID();
}

function buildInitialDb(): LocalDatabase {
  const now = new Date().toISOString();

  const settings: ShopSettings = {
    id: 1,
    shop_name: "Viscara Heavy",
    tagline: "Genuine Oils, Fluids & Automotive Lubricants",
    address: "Negambo Road, Malkaduwawa, Kurunegala",
    phone: "0719355558",
    email: "",
    registration_no: "",
    currency: "LKR",
    currency_symbol: "Rs.",
    invoice_prefix: "VIS",
    default_invoice_format: "thermal",
    tax_enabled: false,
    tax_rate: 0,
    receipt_footer:
      "Thank you for choosing Viscara Heavy! Goods once sold cannot be returned unless sealed.",
    default_reorder_level: 3,
    updated_at: now,
  };

  // Seed all cleaned 2026 Excel products + Bage/Kala SKUs; give realistic opening stock
  // to priced items & loose barrels in Local Preview Mode.
  const rawSeed = seedCatalog as Array<Record<string, unknown>>;
  const products: Product[] = rawSeed.map((item, idx) => {
    const priced = item.pricing_status === "active";
    const isChildLinked = Boolean(item.parent_sku);
    let openingStock = 0;
    if (!isChildLinked) {
      if (item.is_loose) openingStock = 40; // e.g. 40L drum open (including CALTEX 2T Loose barrel)
      else if (priced) {
        if (idx % 9 === 0) openingStock = 2;
        else if (idx % 13 === 0) openingStock = 0;
        else openingStock = 8 + (idx % 10);
      }
    }
    return {
      id: uuid(),
      sku: String(item.sku),
      legacy_code: item.legacy_code ? String(item.legacy_code) : null,
      barcode: null,
      name: String(item.name),
      brand: String(item.brand),
      category: String(item.category),
      subcategory: String(item.subcategory || ""),
      viscosity_grade: item.viscosity_grade ? String(item.viscosity_grade) : null,
      pack_size: String(item.pack_size),
      unit: String(item.unit || "bottle"),
      is_loose: Boolean(item.is_loose),
      purchase_price: Number(item.purchase_price || 0),
      selling_price: Number(item.selling_price || 0),
      min_selling_price:
        item.min_selling_price !== null && item.min_selling_price !== undefined
          ? Number(item.min_selling_price)
          : null,
      current_stock: openingStock,
      reorder_level: Number(item.reorder_level ?? 3),
      pricing_status: priced ? "active" : "pending_pricing",
      remarks: item.remarks ? String(item.remarks) : null,
      source_sheet: item.source_sheet ? String(item.source_sheet) : null,
      stock_parent_id: null,
      stock_deduct_multiplier: Number(item.stock_deduct_multiplier ?? 1),
      is_active: true,
      created_at: now,
      updated_at: now,
    };
  });

  // Resolve parent_sku -> stock_parent_id for linked Bage/Kala SKUs
  const skuToId = new Map(products.map((p) => [p.sku, p.id]));
  rawSeed.forEach((item, idx) => {
    if (item.parent_sku) {
      const pid = skuToId.get(String(item.parent_sku)) || null;
      products[idx].stock_parent_id = pid;
    }
  });

  const suppliers: Supplier[] = [
    {
      id: uuid(),
      name: "Chevron Lubricants Lanka (Caltex / Delo)",
      contact_person: "Sales Desk",
      phone: "+94 11 452 4524",
      address: "Colombo 03",
      notes: "Caltex Havoline, Super DS40, Delo Gold Ultra",
      created_at: now,
    },
    {
      id: uuid(),
      name: "LAUGFS Lubricants Ltd",
      contact_person: "Distribution",
      phone: "+94 11 556 6222",
      address: "Colombo 06",
      notes: "LAUGFS 4T Gold/Red & Diesel Oils",
      created_at: now,
    },
    {
      id: uuid(),
      name: "Shell & Castrol Lanka Distributors",
      contact_person: "Order Desk",
      phone: "+94 11 234 5678",
      address: "Kelaniya",
      notes: "Shell Advance, Castrol GTX, Mobil, Valvoline",
      created_at: now,
    },
    {
      id: uuid(),
      name: "Local Car Care & Fluid Wholesale",
      contact_person: "Wholesale Rep",
      phone: "+94 77 123 4567",
      address: "Panchikawatta",
      notes: "3MS, ABRO, Warco, Coolants, Distilled Water, Grease",
      created_at: now,
    },
  ];

  const customers: Customer[] = [
    {
      id: uuid(),
      name: "Kasun Perera",
      phone: "077-4521890",
      vehicle_no: "WP CAB-4821",
      vehicle_type: "Toyota Aqua (Hybrid)",
      notes: "Prefers Toyota 0W-20 synthetic",
      credit_balance: 0,
      created_at: now,
      updated_at: now,
    },
    {
      id: uuid(),
      name: "Nuwan Garage & Service",
      phone: "071-8892341",
      vehicle_no: "WP LY-9023",
      vehicle_type: "Isuzu Lorry / Fleet",
      notes: "Regular buyer of Delo 6L and Hydraulic 68",
      credit_balance: 0,
      created_at: now,
      updated_at: now,
    },
    {
      id: uuid(),
      name: "Ruwan Bandara",
      phone: "076-2239011",
      vehicle_no: "WP BHM-7712",
      vehicle_type: "Honda Dio / Pulsar 150",
      notes: "Monthly 4T oil & chain lube",
      credit_balance: 0,
      created_at: now,
      updated_at: now,
    },
  ];

  // Seed a few realistic recent Viscara sales across the last 5 days so Reports & Dashboard
  // immediately showcase real charts & printable invoices in Local Preview Mode.
  const findSku = (sku: string) => products.find((p) => p.sku === sku);
  const sales: Sale[] = [];
  const stock_movements: StockMovement[] = [];
  let invSeq = 1001;

  const sampleTxns: Array<{
    daysAgo: number;
    customerIdx?: number;
    customerName: string;
    vehicleNo?: string;
    payment: Sale["payment_method"];
    items: Array<{ sku: string; qty: number; disc?: number }>;
  }> = [
    {
      daysAgo: 4,
      customerIdx: 1,
      customerName: "Nuwan Garage & Service",
      vehicleNo: "WP LY-9023",
      payment: "bank_transfer",
      items: [
        { sku: "DSL-001", qty: 2 },
        { sku: "AUT-022", qty: 5 },
      ],
    },
    {
      daysAgo: 3,
      customerName: "Walk-in Customer",
      vehicleNo: "WP BEQ-3104",
      payment: "cash",
      items: [
        { sku: "MCO-001", qty: 1 },
        { sku: "CCF-015", qty: 1 },
      ],
    },
    {
      daysAgo: 2,
      customerIdx: 0,
      customerName: "Kasun Perera",
      vehicleNo: "WP CAB-4821",
      payment: "card",
      items: [
        { sku: "PCO-001", qty: 1 },
        { sku: "CCF-012", qty: 1, disc: 30 },
        { sku: "CCF-004", qty: 1 },
      ],
    },
    {
      daysAgo: 1,
      customerIdx: 2,
      customerName: "Ruwan Bandara",
      vehicleNo: "WP BHM-7712",
      payment: "cash",
      items: [
        { sku: "MCO-016", qty: 2 },
        { sku: "AUT-014", qty: 1 },
        { sku: "CCF-016", qty: 1 },
      ],
    },
    {
      daysAgo: 0,
      customerName: "Chaminda Silva",
      vehicleNo: "WP KQ-6120",
      payment: "cash",
      items: [
        { sku: "PCO-006", qty: 1, disc: 180 },
        { sku: "CCF-001", qty: 1, disc: 150 },
        { sku: "GRS-002", qty: 1 },
      ],
    },
    {
      daysAgo: 0,
      customerName: "Walk-in Customer",
      vehicleNo: "WP BJT-9940",
      payment: "cash",
      items: [
        { sku: "MCO-043", qty: 1.5 }, // Loose oil 1.5L
        { sku: "CCF-013", qty: 2 },
      ],
    },
  ];

  for (const tx of sampleTxns) {
    const dt = new Date();
    dt.setDate(dt.getDate() - tx.daysAgo);
    dt.setHours(10 + (invSeq % 7), 15 + (invSeq % 40), 0, 0);
    const iso = dt.toISOString();
    const saleId = uuid();
    const invoiceNo = `VIS-${dt.getFullYear()}-${String(invSeq++).padStart(4, "0")}`;

    let subtotal = 0;
    let totalCost = 0;
    const saleItems: NonNullable<Sale["items"]> = [];

    for (const line of tx.items) {
      const prod = findSku(line.sku);
      if (!prod || prod.selling_price <= 0) continue;
      const disc = line.disc || 0;
      const lineTotal = Math.max(0, Number((line.qty * prod.selling_price - disc).toFixed(2)));
      const lineCost = Number((line.qty * prod.purchase_price).toFixed(2));
      const lineProfit = Number((lineTotal - lineCost).toFixed(2));
      subtotal += lineTotal;
      totalCost += lineCost;

      saleItems.push({
        id: uuid(),
        sale_id: saleId,
        product_id: prod.id,
        sku: prod.sku,
        product_name: prod.name,
        brand: prod.brand,
        category: prod.category,
        pack_size: prod.pack_size,
        viscosity_grade: prod.viscosity_grade,
        is_loose: prod.is_loose,
        quantity: line.qty,
        unit_cost: prod.purchase_price,
        unit_price: prod.selling_price,
        discount_amount: disc,
        line_total: lineTotal,
        line_profit: lineProfit,
      });

      stock_movements.push({
        id: uuid(),
        product_id: prod.id,
        sku: prod.sku,
        product_name: prod.name,
        movement_type: "sale",
        quantity_delta: -line.qty,
        stock_before: prod.current_stock + line.qty,
        stock_after: prod.current_stock,
        unit_cost: prod.purchase_price,
        reference_type: "sale",
        reference_id: invoiceNo,
        notes: `POS Sale ${invoiceNo}`,
        created_at: iso,
      });
    }

    const customer = tx.customerIdx !== undefined ? customers[tx.customerIdx] : null;
    sales.push({
      id: saleId,
      invoice_number: invoiceNo,
      customer_id: customer?.id ?? null,
      customer_name: tx.customerName,
      customer_phone: customer?.phone ?? null,
      vehicle_no: tx.vehicleNo ?? null,
      subtotal: Number(subtotal.toFixed(2)),
      discount_amount: 0,
      tax_amount: 0,
      total_amount: Number(subtotal.toFixed(2)),
      total_cost: Number(totalCost.toFixed(2)),
      gross_profit: Number((subtotal - totalCost).toFixed(2)),
      payment_method: tx.payment,
      amount_tendered: Number(subtotal.toFixed(2)),
      change_due: 0,
      status: "completed",
      cashier_name: "Counter 1",
      notes: null,
      sold_at: iso,
      created_at: iso,
      items: saleItems,
    });
  }

  // One sample GRN purchase record
  const p1 = findSku("DSL-001");
  const p2 = findSku("MCO-001");
  const purchases: Purchase[] = [];
  if (p1 && p2) {
    const grnDate = new Date();
    grnDate.setDate(grnDate.getDate() - 5);
    const grnId = uuid();
    const grnNo = `GRN-${grnDate.getFullYear()}-1001`;
    const lt1 = 6 * p1.purchase_price;
    const lt2 = 12 * p2.purchase_price;
    purchases.push({
      id: grnId,
      grn_number: grnNo,
      supplier_id: suppliers[0].id,
      supplier_name: suppliers[0].name,
      reference_no: "CHV-2026-8812",
      total_amount: lt1 + lt2,
      payment_status: "paid",
      notes: "Initial stock replenishment",
      purchased_at: grnDate.toISOString(),
      created_at: grnDate.toISOString(),
      items: [
        {
          id: uuid(),
          purchase_id: grnId,
          product_id: p1.id,
          sku: p1.sku,
          product_name: p1.name,
          quantity: 6,
          unit_cost: p1.purchase_price,
          line_total: lt1,
          updated_selling_price: null,
        },
        {
          id: uuid(),
          purchase_id: grnId,
          product_id: p2.id,
          sku: p2.sku,
          product_name: p2.name,
          quantity: 12,
          unit_cost: p2.purchase_price,
          line_total: lt2,
          updated_selling_price: null,
        },
      ],
    });
  }

  const expense_categories: ExpenseCategory[] = [
    { id: uuid(), name: "Rent", description: "Monthly shop & yard rent", is_default: true, created_at: now },
    { id: uuid(), name: "Electricity Bill", description: "CEB / LECO electricity utility bill", is_default: true, created_at: now },
    { id: uuid(), name: "Salaries", description: "Staff wages, commissions & allowances", is_default: true, created_at: now },
    { id: uuid(), name: "Water Bill", description: "Monthly water board bill", is_default: true, created_at: now },
    { id: uuid(), name: "Transport & Delivery", description: "Fuel, courier & stock transport charges", is_default: true, created_at: now },
    { id: uuid(), name: "Shop Maintenance", description: "Repairs, cleaning & workshop upkeep", is_default: true, created_at: now },
    { id: uuid(), name: "Supplies & Packaging", description: "Receipt paper rolls, bags, funnels & rags", is_default: true, created_at: now },
    { id: uuid(), name: "General", description: "Miscellaneous shop expenses", is_default: true, created_at: now },
  ];

  const app_users: LocalUserRecord[] = [
    {
      id: uuid(),
      username: "admin1",
      full_name: "Admin 1 (Owner)",
      role: "admin",
      password_hash: "scrypt:viscara_salt_admin1_2026:0b197c00bc349bb9d3d57fa02c044dbfc6a6e59262e720cb176097a57ee27d76b3211d47b11d0909bf8b36145d43e80d9c4a4be732854fc7d33a406ab3c5640d",
      is_active: true,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: uuid(),
      username: "admin2",
      full_name: "Admin 2 (Manager)",
      role: "admin",
      password_hash: "scrypt:viscara_salt_admin2_2026:677026855820fe5b4a48e53888a38647fc08ae9b7427b78c9465689fa66de2e0357dfc330cee263eea80f2b473d7fe7692413071a6523b997b23f496976069a8",
      is_active: true,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: uuid(),
      username: "cashier",
      full_name: "POS Counter User",
      role: "cashier",
      password_hash: "scrypt:viscara_salt_cashier_2026:833e1fe397a3bd3d2873578dafc502be7451b1561f6c3340136cb629b316e799537396efa19c7c8e6a7293872ee94c32ad9bf0292fdb0e2a9435b78fed8d851b",
      is_active: true,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    },
  ];

  const expenses: Expense[] = [
    {
      id: uuid(),
      category: "Electricity Bill",
      description: "Monthly CEB shop electricity bill",
      amount: 12500,
      payment_method: "bank_transfer",
      paid_to: "CEB",
      reference_no: "CEB-2026-12",
      notes: "Shop lighting & air compressor",
      recorded_by: "Admin 1 (Owner)",
      expense_date: new Date().toISOString().slice(0, 10),
      created_at: now,
    },
  ];

  const activity_logs: ActivityLog[] = [
    {
      id: uuid(),
      user_id: app_users[0].id,
      username: "admin1",
      user_name: "Admin 1 (Owner)",
      user_role: "admin",
      action: "SYSTEM_INITIALIZED",
      entity_type: "system",
      entity_id: "seed-2026",
      summary: "Loaded 137 normalized products from OIL selling pricing 2026.xlsx",
      metadata: { products: products.length },
      created_at: now,
    },
  ];

  return {
    settings,
    products,
    customers,
    suppliers,
    sales,
    purchases,
    stock_movements,
    expenses,
    expense_categories,
    app_users,
    activity_logs,
    invoice_seq: invSeq,
    grn_seq: 1002,
  };
}

export function readLocalDb(): LocalDatabase {
  if (memoryDb) return memoryDb;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalDatabase>;
      const fallback = buildInitialDb();
      memoryDb = {
        ...fallback,
        ...parsed,
        expense_categories: parsed.expense_categories?.length
          ? parsed.expense_categories
          : fallback.expense_categories,
        app_users: parsed.app_users?.length
          ? parsed.app_users
          : fallback.app_users,
        activity_logs: parsed.activity_logs ?? fallback.activity_logs,
      };
      return memoryDb;
    }
  } catch {
    // Fall through to fresh initialization
  }
  memoryDb = buildInitialDb();
  writeLocalDb(memoryDb);
  return memoryDb;
}

export function writeLocalDb(db: LocalDatabase): void {
  memoryDb = db;
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // On read-only serverless environments (e.g. Vercel without Supabase yet), keep in memory
  }
}
