export const PRODUCT_CATEGORIES = [
  "Motorcycle Oil",
  "Diesel Oil",
  "Petrol Car Oil",
  "Automotive Oil",
  "Car Care Fluids",
  "Grease",
  "Oil Filters",
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number] | string;

export type PaymentMethod = "cash" | "card" | "bank_transfer" | "credit" | "split";
export type SaleStatus = "completed" | "voided" | "refunded";
export type PricingStatus = "active" | "pending_pricing";
export type MovementType =
  | "sale"
  | "sale_void"
  | "purchase"
  | "adjustment_in"
  | "adjustment_out"
  | "opening_stock";

export interface ShopSettings {
  id: number;
  shop_name: string;
  tagline: string;
  address: string;
  phone: string;
  email: string;
  registration_no: string;
  currency: string;
  currency_symbol: string;
  invoice_prefix: string;
  default_invoice_format: "thermal" | "a4";
  tax_enabled: boolean;
  tax_rate: number;
  receipt_footer: string;
  default_reorder_level: number;
  updated_at?: string;
}

export interface Product {
  id: string;
  sku: string;
  legacy_code: string | null;
  barcode: string | null;
  name: string;
  brand: string;
  category: ProductCategory;
  subcategory: string;
  viscosity_grade: string | null;
  pack_size: string;
  unit: string;
  is_loose: boolean;
  purchase_price: number;
  selling_price: number;
  min_selling_price: number | null;
  current_stock: number;
  reorder_level: number;
  pricing_status: PricingStatus;
  remarks: string | null;
  source_sheet: string | null;
  stock_parent_id: string | null;
  stock_deduct_multiplier: number;
  parent_sku?: string | null;
  parent_name?: string | null;
  parent_stock?: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  vehicle_no: string | null;
  vehicle_type: string | null;
  notes: string | null;
  credit_balance: number;
  created_at: string;
  updated_at: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  contact_person: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  product_id: string | null;
  sku: string;
  product_name: string;
  brand: string;
  category: string;
  pack_size: string;
  viscosity_grade: string | null;
  is_loose: boolean;
  quantity: number;
  unit_cost: number;
  unit_price: number;
  discount_amount: number;
  line_total: number;
  line_profit: number;
}

export interface Sale {
  id: string;
  invoice_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  vehicle_no: string | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  total_cost: number;
  gross_profit: number;
  payment_method: PaymentMethod;
  amount_tendered: number;
  change_due: number;
  status: SaleStatus;
  cashier_name: string;
  notes: string | null;
  sold_at: string;
  created_at: string;
  items?: SaleItem[];
}

export interface PurchaseItem {
  id: string;
  purchase_id: string;
  product_id: string | null;
  sku: string;
  product_name: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
  updated_selling_price: number | null;
}

export interface Purchase {
  id: string;
  grn_number: string;
  supplier_id: string | null;
  supplier_name: string;
  reference_no: string | null;
  total_amount: number;
  payment_status: "paid" | "partial" | "unpaid";
  notes: string | null;
  purchased_at: string;
  created_at: string;
  items?: PurchaseItem[];
}

export interface StockMovement {
  id: string;
  product_id: string;
  sku: string;
  product_name: string;
  movement_type: MovementType;
  quantity_delta: number;
  stock_before: number;
  stock_after: number;
  unit_cost: number;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
}

export interface Expense {
  id: string;
  category: string;
  description: string;
  amount: number;
  payment_method: string;
  paid_to: string | null;
  reference_no: string | null;
  notes: string | null;
  recorded_by: string;
  expense_date: string;
  created_at: string;
}

export interface AppUser {
  id: string;
  username: string;
  full_name: string;
  role: "admin" | "cashier";
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ActivityLog {
  id: string;
  user_id: string | null;
  username: string;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface CreateSaleInput {
  customer_id?: string | null;
  customer_name?: string;
  customer_phone?: string | null;
  vehicle_no?: string | null;
  discount_amount?: number;
  payment_method: PaymentMethod;
  amount_tendered?: number;
  cashier_name?: string;
  notes?: string | null;
  items: Array<{
    product_id: string;
    quantity: number;
    unit_price: number;
    discount_amount?: number;
  }>;
}

export interface CreatePurchaseInput {
  supplier_id?: string | null;
  supplier_name: string;
  reference_no?: string | null;
  payment_status: "paid" | "partial" | "unpaid";
  notes?: string | null;
  items: Array<{
    product_id: string;
    quantity: number;
    unit_cost: number;
    updated_selling_price?: number | null;
  }>;
}

export interface ReportsSummary {
  storage_mode: "supabase" | "local";
  date_from: string;
  date_to: string;
  kpis: {
    total_revenue: number;
    total_cost: number;
    gross_profit: number;
    gross_margin_pct: number;
    total_discounts: number;
    total_tax: number;
    total_expenses: number;
    net_profit: number;
    invoice_count: number;
    voided_count: number;
    avg_ticket: number;
    units_sold: number;
  };
  daily_trend: Array<{
    date: string;
    revenue: number;
    cost: number;
    profit: number;
    invoices: number;
  }>;
  payment_breakdown: Array<{
    method: string;
    count: number;
    amount: number;
  }>;
  category_breakdown: Array<{
    category: string;
    revenue: number;
    cost: number;
    profit: number;
    margin_pct: number;
    units: number;
  }>;
  brand_breakdown: Array<{
    brand: string;
    revenue: number;
    profit: number;
    units: number;
  }>;
  top_products: Array<{
    sku: string;
    product_name: string;
    brand: string;
    category: string;
    units_sold: number;
    revenue: number;
    cost: number;
    profit: number;
    margin_pct: number;
  }>;
  inventory_valuation: {
    total_skus: number;
    active_priced_skus: number;
    pending_pricing_skus: number;
    total_units_on_hand: number;
    total_cost_value: number;
    total_retail_value: number;
    potential_profit: number;
    low_stock_count: number;
    out_of_stock_count: number;
    by_category: Array<{
      category: string;
      skus: number;
      units: number;
      cost_value: number;
      retail_value: number;
      low_stock: number;
    }>;
  };
  low_stock_items: Product[];
  pending_pricing_items: Product[];
  z_report: {
    date: string;
    completed_invoices: number;
    voided_invoices: number;
    gross_sales: number;
    discounts: number;
    tax: number;
    net_sales: number;
    cogs: number;
    gross_profit: number;
    cash_sales: number;
    card_sales: number;
    bank_transfer_sales: number;
    credit_sales: number;
    expenses_today: number;
    expected_cash_in_drawer: number;
  };
}
