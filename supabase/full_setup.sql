-- ============================================================================
-- VISCARA HEAVY — COMPLETE ONE-SHOT SUPABASE SETUP SCRIPT
-- Includes: Core Schema + Auth/Expenses/Logs + 137 Excel SKUs + 11 Bage/Kala SKUs
-- Paste into Supabase SQL Editor and click RUN. Safe to re-run (idempotent).
-- ============================================================================

-- ============================================================================
-- VISCARA LUBRICANT SHOP — POS, INVENTORY & REPORTING SYSTEM
-- Supabase PostgreSQL Schema & Atomic Transaction Functions
-- Run this in Supabase SQL Editor first, then run supabase/seed.sql
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. SHOP SETTINGS (Single-row configuration for invoices, tax & branding)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shop_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shop_name text NOT NULL DEFAULT 'Viscara Heavy',
  tagline text NOT NULL DEFAULT 'Genuine Oils, Fluids & Automotive Lubricants',
  address text NOT NULL DEFAULT 'Negambo Road, Malkaduwawa, Kurunegala',
  phone text NOT NULL DEFAULT '0719355558',
  email text DEFAULT '',
  registration_no text DEFAULT '',
  currency text NOT NULL DEFAULT 'LKR',
  currency_symbol text NOT NULL DEFAULT 'Rs.',
  invoice_prefix text NOT NULL DEFAULT 'VIS',
  default_invoice_format text NOT NULL DEFAULT 'thermal' CHECK (default_invoice_format IN ('thermal', 'a4')),
  tax_enabled boolean NOT NULL DEFAULT false,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0.00,
  receipt_footer text NOT NULL DEFAULT 'Thank you for choosing Viscara Heavy! Goods once sold cannot be returned unless sealed.',
  default_reorder_level numeric(12,3) NOT NULL DEFAULT 3,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.shop_settings (id, shop_name, address, phone, receipt_footer)
VALUES (1, 'Viscara Heavy', 'Negambo Road, Malkaduwawa, Kurunegala', '0719355558', 'Thank you for choosing Viscara Heavy! Goods once sold cannot be returned unless sealed.')
ON CONFLICT (id) DO UPDATE SET
  shop_name = EXCLUDED.shop_name,
  address = EXCLUDED.address,
  phone = EXCLUDED.phone,
  receipt_footer = EXCLUDED.receipt_footer;

-- ----------------------------------------------------------------------------
-- 2. PRODUCTS (Normalized from OIL selling pricing 2026.xlsx)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text NOT NULL UNIQUE,
  legacy_code text,
  barcode text,
  name text NOT NULL,
  brand text NOT NULL DEFAULT 'Generic',
  category text NOT NULL,
  subcategory text NOT NULL DEFAULT '',
  viscosity_grade text,
  pack_size text NOT NULL DEFAULT '1L',
  unit text NOT NULL DEFAULT 'bottle',
  is_loose boolean NOT NULL DEFAULT false,
  purchase_price numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (purchase_price >= 0),
  selling_price numeric(12,2) NOT NULL DEFAULT 0.00 CHECK (selling_price >= 0),
  min_selling_price numeric(12,2),
  current_stock numeric(12,3) NOT NULL DEFAULT 0.000,
  reorder_level numeric(12,3) NOT NULL DEFAULT 3.000,
  pricing_status text NOT NULL DEFAULT 'active' CHECK (pricing_status IN ('active', 'pending_pricing')),
  remarks text,
  source_sheet text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_category_brand ON public.products (category, brand);
CREATE INDEX IF NOT EXISTS idx_products_active_status ON public.products (is_active, pricing_status);
CREATE INDEX IF NOT EXISTS idx_products_name ON public.products (name);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode) WHERE barcode IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 3. CUSTOMERS & VEHICLE LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  vehicle_no text,
  vehicle_type text,
  notes text,
  credit_balance numeric(12,2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_vehicle_no ON public.customers (vehicle_no);

-- ----------------------------------------------------------------------------
-- 4. SUPPLIERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  phone text,
  contact_person text,
  address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. SALES (Invoices / SalesLog)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.invoice_seq START 1001;

CREATE TABLE IF NOT EXISTS public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT 'Walk-in Customer',
  customer_phone text,
  vehicle_no text,
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  total_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  total_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  gross_profit numeric(12,2) NOT NULL DEFAULT 0.00,
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'credit', 'split')),
  amount_tendered numeric(12,2) NOT NULL DEFAULT 0.00,
  change_due numeric(12,2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided', 'refunded')),
  cashier_name text NOT NULL DEFAULT 'Counter 1',
  notes text,
  sold_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sales_sold_at ON public.sales (sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_status_sold_at ON public.sales (status, sold_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON public.sales (customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_vehicle_no ON public.sales (vehicle_no);

-- ----------------------------------------------------------------------------
-- 6. SALE ITEMS (Invoice Line Items)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  sku text NOT NULL,
  product_name text NOT NULL,
  brand text NOT NULL DEFAULT 'Generic',
  category text NOT NULL DEFAULT '',
  pack_size text NOT NULL DEFAULT '',
  viscosity_grade text,
  is_loose boolean NOT NULL DEFAULT false,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  unit_price numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  line_total numeric(12,2) NOT NULL DEFAULT 0.00,
  line_profit numeric(12,2) NOT NULL DEFAULT 0.00
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON public.sale_items (product_id);

-- ----------------------------------------------------------------------------
-- 7. PURCHASES / GRN (Restocking / PurchaseLog)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.grn_seq START 1001;

CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grn_number text NOT NULL UNIQUE,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name text NOT NULL DEFAULT 'Direct Supplier',
  reference_no text,
  total_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  payment_status text NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'unpaid')),
  notes text,
  purchased_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_purchased_at ON public.purchases (purchased_at DESC);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  sku text NOT NULL,
  product_name text NOT NULL,
  quantity numeric(12,3) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  line_total numeric(12,2) NOT NULL DEFAULT 0.00,
  updated_selling_price numeric(12,2)
);

CREATE INDEX IF NOT EXISTS idx_purchase_items_purchase_id ON public.purchase_items (purchase_id);
CREATE INDEX IF NOT EXISTS idx_purchase_items_product_id ON public.purchase_items (product_id);

-- ----------------------------------------------------------------------------
-- 8. STOCK MOVEMENTS AUDIT TRAIL
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL,
  product_name text NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('sale', 'sale_void', 'purchase', 'adjustment_in', 'adjustment_out', 'opening_stock')),
  quantity_delta numeric(12,3) NOT NULL,
  stock_before numeric(12,3) NOT NULL,
  stock_after numeric(12,3) NOT NULL,
  unit_cost numeric(12,2) NOT NULL DEFAULT 0.00,
  reference_type text,
  reference_id text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product_created ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_movements_created ON public.stock_movements (created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. DAILY SHOP EXPENSES (For Net Profit Reporting)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL DEFAULT 'General',
  description text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL DEFAULT 'cash',
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses (expense_date DESC);

-- ----------------------------------------------------------------------------
-- 10. UPDATED_AT TRIGGER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_shop_settings_updated_at ON public.shop_settings;
CREATE TRIGGER trg_shop_settings_updated_at
  BEFORE UPDATE ON public.shop_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 11. ATOMIC RPC: CREATE SALE (Invoice + Line Items + Stock Deduction + Audit)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_sale_transaction(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale_id uuid;
  v_prefix text;
  v_invoice_no text;
  v_seq bigint;
  v_item jsonb;
  v_prod record;
  v_qty numeric(12,3);
  v_unit_price numeric(12,2);
  v_line_discount numeric(12,2);
  v_line_total numeric(12,2);
  v_line_cost numeric(12,2);
  v_line_profit numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_order_discount numeric(12,2) := COALESCE((payload->>'discount_amount')::numeric, 0);
  v_tax_rate numeric(5,2) := 0;
  v_tax_enabled boolean := false;
  v_tax_amount numeric(12,2) := 0;
  v_total_amount numeric(12,2) := 0;
  v_total_cost numeric(12,2) := 0;
  v_gross_profit numeric(12,2) := 0;
  v_tendered numeric(12,2) := COALESCE((payload->>'amount_tendered')::numeric, 0);
  v_change numeric(12,2) := 0;
  v_payment_method text := COALESCE(payload->>'payment_method', 'cash');
  v_customer_id uuid := NULLIF(payload->>'customer_id', '')::uuid;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
BEGIN
  SELECT invoice_prefix, tax_enabled, tax_rate
    INTO v_prefix, v_tax_enabled, v_tax_rate
    FROM public.shop_settings
    WHERE id = 1;

  v_prefix := COALESCE(v_prefix, 'VIS');
  v_seq := nextval('public.invoice_seq');
  v_invoice_no := v_prefix || '-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO public.sales (
    invoice_number, customer_id, customer_name, customer_phone, vehicle_no,
    payment_method, cashier_name, notes, sold_at
  ) VALUES (
    v_invoice_no,
    v_customer_id,
    COALESCE(NULLIF(trim(payload->>'customer_name'), ''), 'Walk-in Customer'),
    NULLIF(trim(payload->>'customer_phone'), ''),
    NULLIF(upper(trim(payload->>'vehicle_no')), ''),
    v_payment_method,
    COALESCE(NULLIF(trim(payload->>'cashier_name'), ''), 'Counter 1'),
    NULLIF(trim(payload->>'notes'), ''),
    COALESCE((payload->>'sold_at')::timestamptz, now())
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := (v_item->>'quantity')::numeric(12,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT * INTO v_prod
      FROM public.products
      WHERE id = (v_item->>'product_id')::uuid
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;

    v_unit_price := COALESCE((v_item->>'unit_price')::numeric(12,2), v_prod.selling_price);
    v_line_discount := COALESCE((v_item->>'discount_amount')::numeric(12,2), 0);
    v_line_total := GREATEST(0, round((v_qty * v_unit_price) - v_line_discount, 2));
    v_line_cost := round(v_qty * v_prod.purchase_price, 2);
    v_line_profit := round(v_line_total - v_line_cost, 2);

    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost + v_line_cost;

    v_stock_before := v_prod.current_stock;
    v_stock_after := v_stock_before - v_qty;

    UPDATE public.products
      SET current_stock = v_stock_after
      WHERE id = v_prod.id;

    INSERT INTO public.sale_items (
      sale_id, product_id, sku, product_name, brand, category, pack_size,
      viscosity_grade, is_loose, quantity, unit_cost, unit_price,
      discount_amount, line_total, line_profit
    ) VALUES (
      v_sale_id, v_prod.id, v_prod.sku, v_prod.name, v_prod.brand, v_prod.category,
      v_prod.pack_size, v_prod.viscosity_grade, v_prod.is_loose, v_qty,
      v_prod.purchase_price, v_unit_price, v_line_discount, v_line_total, v_line_profit
    );

    INSERT INTO public.stock_movements (
      product_id, sku, product_name, movement_type, quantity_delta,
      stock_before, stock_after, unit_cost, reference_type, reference_id, notes
    ) VALUES (
      v_prod.id, v_prod.sku, v_prod.name, 'sale', -v_qty,
      v_stock_before, v_stock_after, v_prod.purchase_price,
      'sale', v_invoice_no, 'POS Sale ' || v_invoice_no
    );
  END LOOP;

  IF v_tax_enabled AND v_tax_rate > 0 THEN
    v_tax_amount := round(GREATEST(0, v_subtotal - v_order_discount) * (v_tax_rate / 100.0), 2);
  END IF;

  v_total_amount := GREATEST(0, round(v_subtotal - v_order_discount + v_tax_amount, 2));
  v_gross_profit := round(GREATEST(0, v_subtotal - v_order_discount) - v_total_cost, 2);

  IF v_payment_method = 'cash' THEN
    IF v_tendered <= 0 THEN v_tendered := v_total_amount; END IF;
    v_change := GREATEST(0, round(v_tendered - v_total_amount, 2));
  ELSE
    v_tendered := v_total_amount;
    v_change := 0;
  END IF;

  UPDATE public.sales
    SET subtotal = v_subtotal,
        discount_amount = v_order_discount,
        tax_amount = v_tax_amount,
        total_amount = v_total_amount,
        total_cost = v_total_cost,
        gross_profit = v_gross_profit,
        amount_tendered = v_tendered,
        change_due = v_change
    WHERE id = v_sale_id;

  IF v_payment_method = 'credit' AND v_customer_id IS NOT NULL THEN
    UPDATE public.customers
      SET credit_balance = credit_balance + v_total_amount
      WHERE id = v_customer_id;
  END IF;

  RETURN jsonb_build_object(
    'id', v_sale_id,
    'invoice_number', v_invoice_no,
    'total_amount', v_total_amount,
    'gross_profit', v_gross_profit
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. ATOMIC RPC: VOID SALE (Restores Stock + Audit Log)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.void_sale_transaction(p_sale_id uuid, p_reason text DEFAULT 'Voided at counter')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale record;
  v_item record;
  v_prod record;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
BEGIN
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;
  IF v_sale.status <> 'completed' THEN
    RAISE EXCEPTION 'Sale is already %', v_sale.status;
  END IF;

  FOR v_item IN SELECT * FROM public.sale_items WHERE sale_id = p_sale_id
  LOOP
    IF v_item.product_id IS NOT NULL THEN
      SELECT * INTO v_prod FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      IF FOUND THEN
        v_stock_before := v_prod.current_stock;
        v_stock_after := v_stock_before + v_item.quantity;
        UPDATE public.products SET current_stock = v_stock_after WHERE id = v_prod.id;
        INSERT INTO public.stock_movements (
          product_id, sku, product_name, movement_type, quantity_delta,
          stock_before, stock_after, unit_cost, reference_type, reference_id, notes
        ) VALUES (
          v_prod.id, v_prod.sku, v_prod.name, 'sale_void', v_item.quantity,
          v_stock_before, v_stock_after, v_item.unit_cost,
          'sale_void', v_sale.invoice_number, p_reason
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.sales
    SET status = 'voided',
        notes = concat_ws(' | ', notes, 'VOIDED: ' || p_reason)
    WHERE id = p_sale_id;

  IF v_sale.payment_method = 'credit' AND v_sale.customer_id IS NOT NULL THEN
    UPDATE public.customers
      SET credit_balance = GREATEST(0, credit_balance - v_sale.total_amount)
      WHERE id = v_sale.customer_id;
  END IF;

  RETURN jsonb_build_object('id', p_sale_id, 'status', 'voided');
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. ATOMIC RPC: CREATE PURCHASE / GRN (Restock + Optional Price Update)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_purchase_transaction(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_purchase_id uuid;
  v_grn_no text;
  v_seq bigint;
  v_item jsonb;
  v_prod record;
  v_qty numeric(12,3);
  v_unit_cost numeric(12,2);
  v_new_sell numeric(12,2);
  v_line_total numeric(12,2);
  v_total numeric(12,2) := 0;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
BEGIN
  v_seq := nextval('public.grn_seq');
  v_grn_no := 'GRN-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO public.purchases (
    grn_number, supplier_id, supplier_name, reference_no,
    payment_status, notes, purchased_at
  ) VALUES (
    v_grn_no,
    NULLIF(payload->>'supplier_id', '')::uuid,
    COALESCE(NULLIF(trim(payload->>'supplier_name'), ''), 'Direct Supplier'),
    NULLIF(trim(payload->>'reference_no'), ''),
    COALESCE(payload->>'payment_status', 'paid'),
    NULLIF(trim(payload->>'notes'), ''),
    COALESCE((payload->>'purchased_at')::timestamptz, now())
  )
  RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := (v_item->>'quantity')::numeric(12,3);
    v_unit_cost := (v_item->>'unit_cost')::numeric(12,2);
    v_new_sell := NULLIF(v_item->>'updated_selling_price', '')::numeric(12,2);

    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;

    v_line_total := round(v_qty * v_unit_cost, 2);
    v_total := v_total + v_line_total;

    v_stock_before := v_prod.current_stock;
    v_stock_after := v_stock_before + v_qty;

    UPDATE public.products
      SET current_stock = v_stock_after,
          purchase_price = CASE WHEN v_unit_cost > 0 THEN v_unit_cost ELSE purchase_price END,
          selling_price = CASE WHEN v_new_sell IS NOT NULL AND v_new_sell > 0 THEN v_new_sell ELSE selling_price END,
          pricing_status = CASE WHEN (v_new_sell IS NOT NULL AND v_new_sell > 0) OR selling_price > 0 THEN 'active' ELSE pricing_status END
      WHERE id = v_prod.id;

    INSERT INTO public.purchase_items (
      purchase_id, product_id, sku, product_name, quantity,
      unit_cost, line_total, updated_selling_price
    ) VALUES (
      v_purchase_id, v_prod.id, v_prod.sku, v_prod.name, v_qty,
      v_unit_cost, v_line_total, v_new_sell
    );

    INSERT INTO public.stock_movements (
      product_id, sku, product_name, movement_type, quantity_delta,
      stock_before, stock_after, unit_cost, reference_type, reference_id, notes
    ) VALUES (
      v_prod.id, v_prod.sku, v_prod.name, 'purchase', v_qty,
      v_stock_before, v_stock_after, v_unit_cost,
      'purchase', v_grn_no, 'GRN ' || v_grn_no
    );
  END LOOP;

  UPDATE public.purchases SET total_amount = v_total WHERE id = v_purchase_id;

  RETURN jsonb_build_object(
    'id', v_purchase_id,
    'grn_number', v_grn_no,
    'total_amount', v_total
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 14. ATOMIC RPC: STOCK ADJUSTMENT (Opening stock, audit count, damage)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_stock_transaction(
  p_product_id uuid,
  p_delta numeric,
  p_movement_type text,
  p_notes text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_prod record;
  v_before numeric(12,3);
  v_after numeric(12,3);
BEGIN
  SELECT * INTO v_prod FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  v_before := v_prod.current_stock;
  v_after := v_before + p_delta;

  UPDATE public.products SET current_stock = v_after WHERE id = p_product_id;

  INSERT INTO public.stock_movements (
    product_id, sku, product_name, movement_type, quantity_delta,
    stock_before, stock_after, unit_cost, reference_type, reference_id, notes
  ) VALUES (
    v_prod.id, v_prod.sku, v_prod.name, p_movement_type, p_delta,
    v_before, v_after, v_prod.purchase_price,
    'adjustment', v_prod.sku, COALESCE(NULLIF(p_notes, ''), 'Manual stock adjustment')
  );

  RETURN jsonb_build_object(
    'product_id', p_product_id,
    'stock_before', v_before,
    'stock_after', v_after
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 15. ROW LEVEL SECURITY & GRANTS (Supports sb_publishable_ & sb_secret_ keys)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_sale_transaction(jsonb) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.void_sale_transaction(uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_purchase_transaction(jsonb) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.adjust_stock_transaction(uuid, numeric, text, text) TO anon, authenticated, service_role;

ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Policies compatible with Supabase Secret key (sb_secret_...) and Publishable key (sb_publishable_...)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'shop_settings', 'products', 'customers', 'suppliers',
    'sales', 'sale_items', 'purchases', 'purchase_items',
    'stock_movements', 'expenses'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_authenticated" ON public.%I;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "allow_pos_access" ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY "allow_pos_access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;

-- ============================================================================
-- VISCARA LUBRICANT SHOP — MIGRATION 002
-- Adds:
--   1. expense_categories (Rent, Electricity Bill, Salaries, + custom categories)
--   2. Enhanced expenses columns (paid_to, reference_no, notes, recorded_by)
--   3. app_users (2 Admin accounts + POS Cashier accounts with scrypt hashes)
--   4. activity_logs (Complete audit trail of logins, sales, voids, stock, expenses)
-- Run this in Supabase SQL Editor after 001_initial_schema.sql
-- ============================================================================

-- 1. CUSTOM EXPENSE CATEGORIES
CREATE TABLE IF NOT EXISTS public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.expense_categories (name, description, is_default) VALUES
  ('Rent', 'Monthly shop & yard rent', true),
  ('Electricity Bill', 'CEB / LECO electricity utility bill', true),
  ('Salaries', 'Staff wages, commissions & allowances', true),
  ('Water Bill', 'Monthly water board bill', true),
  ('Transport & Delivery', 'Fuel, courier & stock transport charges', true),
  ('Shop Maintenance', 'Repairs, cleaning & workshop upkeep', true),
  ('Supplies & Packaging', 'Receipt paper rolls, bags, funnels & rags', true),
  ('General', 'Miscellaneous shop expenses', true)
ON CONFLICT (name) DO NOTHING;

-- 2. ENHANCE EXPENSES TABLE
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS paid_to text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS reference_no text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS recorded_by text NOT NULL DEFAULT 'Admin';

-- 3. APP USERS (ROLE-BASED LOGINS)
CREATE TABLE IF NOT EXISTS public.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'cashier')),
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_users_username ON public.app_users (username);

DROP TRIGGER IF EXISTS trg_app_users_updated_at ON public.app_users;
CREATE TRIGGER trg_app_users_updated_at
  BEFORE UPDATE ON public.app_users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 4. ACTIVITY & AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
  username text NOT NULL DEFAULT 'system',
  user_name text NOT NULL DEFAULT 'System',
  user_role text NOT NULL DEFAULT 'admin',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON public.activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON public.activity_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_username ON public.activity_logs (username, created_at DESC);

-- 5. GRANTS & RLS POLICIES (Compatible with sb_publishable_ & sb_secret_)
GRANT ALL ON public.expense_categories TO anon, authenticated, service_role;
GRANT ALL ON public.app_users TO anon, authenticated, service_role;
GRANT ALL ON public.activity_logs TO anon, authenticated, service_role;

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['expense_categories', 'app_users', 'activity_logs']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_pos_access" ON public.%I;', tbl);
    EXECUTE format('CREATE POLICY "allow_pos_access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl);
  END LOOP;
END $$;

-- 6. SEED DEFAULT ACCOUNTS (2 Admin Accounts + 1 POS Cashier Account)
-- Admin 1: admin1  / Viscara@2026
-- Admin 2: admin2  / Viscara@2026
-- Cashier: cashier / Pos@2026
-- (Change passwords anytime inside Settings -> Staff Logins)
INSERT INTO public.app_users (username, full_name, role, password_hash, is_active) VALUES
  ('admin1', 'Admin 1 (Owner)', 'admin', 'scrypt:viscara_salt_admin1_2026:0b197c00bc349bb9d3d57fa02c044dbfc6a6e59262e720cb176097a57ee27d76b3211d47b11d0909bf8b36145d43e80d9c4a4be732854fc7d33a406ab3c5640d', true),
  ('admin2', 'Admin 2 (Manager)', 'admin', 'scrypt:viscara_salt_admin2_2026:677026855820fe5b4a48e53888a38647fc08ae9b7427b78c9465689fa66de2e0357dfc330cee263eea80f2b473d7fe7692413071a6523b997b23f496976069a8', true),
  ('cashier', 'POS Counter User', 'cashier', 'scrypt:viscara_salt_cashier_2026:833e1fe397a3bd3d2873578dafc502be7451b1561f6c3340136cb629b316e799537396efa19c7c8e6a7293872ee94c32ad9bf0292fdb0e2a9435b78fed8d851b', true)
ON CONFLICT (username) DO NOTHING;

-- ============================================================================
-- VISCARA LUBRICANT SHOP — 2026 PRODUCT CATALOG SEED SQL
-- Generated automatically from OIL selling pricing 2026.xlsx (137 products)
-- Idempotent: safe to re-run (upserts by SKU)
-- ============================================================================

INSERT INTO public.suppliers (name, contact_person, phone, notes) VALUES
  ('Chevron Lubricants Lanka (Caltex / Delo)', 'Sales Desk', '+94 11 452 4524', 'Caltex Havoline, Super DS40, Delo Gold Ultra'),
  ('LAUGFS Lubricants Ltd', 'Distribution', '+94 11 556 6222', 'LAUGFS 4T Gold/Red & Diesel Oils'),
  ('Shell / NMK / Castrol Distributors', 'Order Desk', '+94 11 234 5678', 'Shell Advance, Castrol GTX, Mobil, Valvoline'),
  ('Local Lubricant & Car Care Wholesale', 'Wholesale Rep', '+94 77 123 4567', '3MS, ABRO, Warco, Coolants, Distilled Water, Grease')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.products (
  sku, legacy_code, name, brand, category, subcategory, viscosity_grade,
  pack_size, unit, is_loose, purchase_price, selling_price, min_selling_price,
  current_stock, reorder_level, pricing_status, remarks, source_sheet
) VALUES
  ('MCO-001', 'ITM0001', 'HP RACER SRL 10W-30 (1L)', 'HP', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 1300.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-002', 'ITM0002', 'LAUGFS 4T 10W-30 (1L) GOLD', 'LAUGFS', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-003', 'ITM0003', 'CALTEX 10W-30 (1L)S.MATIC GOLD', 'CALTEX', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 1880.00, 2580.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-004', 'ITM0004', 'VALVOLINE 10W-30 (1L)', 'VALVOLINE', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-005', 'ITM0005', 'SHELL 10W-30 (1L)', 'SHELL', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 1950.00, 2550.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-006', 'ITM0006', 'MOBIL 10W-30 (1L)', 'MOBIL', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', 'Need to Collect', 'MOTORCYCLE OILS'),
  ('MCO-007', 'ITM0007', 'CASTROL 10W-30 (1L)', 'CASTROL', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 2720.00, 3080.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-008', 'ITM0008', 'SINOPEC 10W-30 (1L)', 'SINOPEC', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 2170.00, 2520.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-009', 'ITM0009', 'CALTEX 10W-30 (1L) SUPER', 'CALTEX', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-010', 'ITM0010', 'SERVO 10W-30 (1L)', 'SERVO', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-011', 'ITM0011', 'TOTACHI 10W-30 (1L)', 'TOTACHI', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-012', 'ITM0012', 'MOTUL 10W-30 (1L)', 'MOTUL', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 2466.00, 2880.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-013', 'ITM0013', 'BAJAJ 10W-30 (1L)', 'BAJAJ', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-014', 'ITM0014', 'HONDA 10W-30 (1L)', 'HONDA', 'Motorcycle Oil', 'Motorcycle Oil', '10W-30', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-015', 'ITM0016', 'HP RACER SRL 20W-40 (1L)', 'HP', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-016', 'ITM0017', 'LAUGFS 4T 20W-40 (1L) GOLD', 'LAUGFS', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 1700.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-017', 'ITM0019', 'VALVOLINE 20W-40 (1L)', 'VALVOLINE', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 1950.00, 2580.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-018', 'ITM0020', 'SHELL 20W-40 (1L)', 'SHELL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 1900.00, 2380.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-019', 'ITM0021', 'MOBIL 20W-40(1L)', 'MOBIL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', 'Need to Collect', 'MOTORCYCLE OILS'),
  ('MCO-020', 'ITM0022', 'CASTROL 20W-40 (1L)', 'CASTROL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 2600.00, 2880.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-021', 'ITM0023', 'MAK 20W-40 (1L)', 'MAK', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 1700.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-022', 'ITM0024', 'SERVO 20W-40 (1L)', 'SERVO', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-023', 'ITM0026', 'MOTUL 20W-40 (1L)', 'MOTUL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 2466.00, 2880.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-024', 'ITM0027', 'BAJAJ 20W-50 (1L)', 'BAJAJ', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-025', 'ITM0028', 'CALTEX 20W-40 (1L) SUPER', 'CALTEX', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 2250.00, 2680.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-026', 'ITM0029', 'LAUGFS 4T 20W-40 (1L) RED', 'LAUGFS', 'Motorcycle Oil', 'Motorcycle Oil', '20W-40', '1L', 'bottle', false, 1600.00, 2100.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-027', 'ITM0030', 'HP RACER SRL 20W-50 (1L)', 'HP', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-028', 'ITM0031', 'LAUGFS 4T 20W-50 (1L) GOLD', 'LAUGFS', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1700.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-029', 'ITM0032', 'CALTEX 20W-50 (1L)', 'CALTEX', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 2250.00, 2680.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-030', 'ITM0033', 'VALVOLINE 20W-50 (1L)', 'VALVOLINE', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1950.00, 2580.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-031', 'ITM0034', 'SHELL 20W-50(1L)', 'SHELL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1700.00, 2280.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-032', 'ITM0035', 'MOBIL 20W-50 (1L)', 'MOBIL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 2600.00, 2880.00, NULL, 0.000, 3.000, 'active', 'Do market research', 'MOTORCYCLE OILS'),
  ('MCO-033', 'ITM0036', 'CASTROL 20W-50 (1L)', 'CASTROL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 2480.00, 2780.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-034', 'ITM0037', 'SINOPEC 20W-50 (1L)', 'SINOPEC', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1970.00, 2480.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-035', 'ITM0038', 'SERVO 20W-50 (1L)', 'SERVO', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1780.00, 2100.00, NULL, 0.000, 3.000, 'active', 'Do market research [20W-50] SERVO', 'MOTORCYCLE OILS'),
  ('MCO-036', 'ITM0039', 'TOTACHI 20W-50 (1L)', 'TOTACHI', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-037', 'ITM0040', 'MOTUL 20W-50 (1L)', 'MOTUL', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 2466.00, 2880.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-038', 'ITM0042', 'HONDA 20W-50 (1L)', 'HONDA', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', 'Do market research', 'MOTORCYCLE OILS'),
  ('MCO-039', 'ITM0043', 'LIQUI MOLY 20W-50 (1L)', 'LIQUI MOLY', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-040', 'ITM0044', 'SERVO (20W-50) GOLD', 'SERVO', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1780.00, 2180.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-041', 'ITM0045', 'GULF 20W-50', 'GULF', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1500.00, 2100.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-042', 'ITM0046', 'MAK 20W-50 (1L)', 'MAK', 'Motorcycle Oil', 'Motorcycle Oil', '20W-50', '1L', 'bottle', false, 1700.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-043', 'ITM0045', 'LAUGFS 20W-50 (Loose)', 'LAUGFS', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1380.00, 1480.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-044', 'ITM0046', 'SHELL 20W 50 (Loose)', 'SHELL', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-045', 'ITM0047', 'HP 20W-40 (Loose)', 'HP', 'Motorcycle Oil', 'Loose Oil', '20W-40', '1L Loose', 'L', true, 1575.00, 1780.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-046', 'ITM0047', 'SERVO 20W-50 (Loose)', 'SERVO', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1380.00, 1580.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-047', 'ITM0048', 'LAUGFS 2T (Loose)', 'LAUGFS', 'Motorcycle Oil', 'Loose Oil', '2T', '1L Loose', 'L', true, 1250.00, 1680.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-048', 'ITM0049', 'ARZOLE 20W-50 (Loose)', 'ARZOLE', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1300.00, 1720.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-049', NULL, 'LEO 20W-50 (Loose)', 'LEO', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1250.00, 1450.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-050', NULL, 'GULF 2T (Loose)', 'GULF', 'Motorcycle Oil', 'Loose Oil', '2T', '1L Loose', 'L', true, 1250.00, 1480.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-051', NULL, 'SHELL ADVANCE', 'SHELL', 'Motorcycle Oil', 'Synthetic / Advanced', '10W-40', '1L', 'bottle', false, 3750.00, 4180.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-052', NULL, 'LIQUI MOLY 10W-40 (1L)', 'LIQUI MOLY', 'Motorcycle Oil', 'Synthetic / Advanced', '10W-40', '1L', 'bottle', false, 3500.00, 4150.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('MCO-053', NULL, 'MOTUL', 'MOTUL', 'Motorcycle Oil', 'Synthetic / Advanced', NULL, '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'MOTORCYCLE OILS'),
  ('MCO-054', NULL, 'TOTACHI 10W-40 (1L)', 'TOTACHI', 'Motorcycle Oil', 'Synthetic / Advanced', '10W-40', '1L', 'bottle', false, 1860.00, 2280.00, NULL, 0.000, 3.000, 'active', NULL, 'MOTORCYCLE OILS'),
  ('DSL-001', 'ITM0003', 'DELO GOLD ULTRA (6L) (15W-40)', 'DELO', 'Diesel Oil', 'CI-4 Diesel Oil', '15W-40', '6L', 'can', false, 15350.00, 15650.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-002', 'ITM0004', 'CALTEX SUPER DS40 (6L)(15W-40)', 'CALTEX', 'Diesel Oil', 'CH-4 Diesel Oil', '15W-40', '6L', 'can', false, 12050.00, 12350.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-003', 'ITM0005', 'MOBIL DELVAC MX (15W-40)', 'MOBIL', 'Diesel Oil', 'Diesel Engine Oil', '15W-40', '4L/6L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'DIESEL OILS'),
  ('DSL-004', 'ITM0006', 'TOYOTA DIESEL (15W-40)', 'TOYOTA', 'Diesel Oil', 'Diesel Engine Oil', '15W-40', '4L/6L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'DIESEL OILS'),
  ('DSL-005', 'ITM0007', 'SERVO (15W-40)', 'SERVO', 'Diesel Oil', 'Diesel Engine Oil', '15W-40', '4L/6L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'DIESEL OILS'),
  ('DSL-006', 'ITM0008', 'LAUGFS (15W-40)', 'LAUGFS', 'Diesel Oil', 'Diesel Engine Oil', '15W-40', '4L/6L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'DIESEL OILS'),
  ('DSL-007', 'ITM0009', 'MAK', 'MAK', 'Diesel Oil', 'Diesel Engine Oil', NULL, '4L/6L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'DIESEL OILS'),
  ('DSL-008', 'ITM0013', 'DELO GOLD ULTRA (1L) (15W-40)', 'DELO', 'Diesel Oil', 'CI-4 Diesel Oil', '15W-40', '1L', 'bottle', false, 2600.00, 2950.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-009', 'ITM0014', 'CALTEX SUPER DS40 (1L)(15W-40)', 'CALTEX', 'Diesel Oil', 'CH-4 Diesel Oil', '15W-40', '1L', 'bottle', false, 2300.00, 2680.00, NULL, 0.000, 3.000, 'active', '(new 2475-2740)', 'DIESEL OILS'),
  ('DSL-010', 'ITM0015', 'MAK (1L)(15W-40)', 'MAK', 'Diesel Oil', 'CH-4 Diesel Oil', '15W-40', '1L', 'bottle', false, 1600.00, 2200.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-011', 'ITM0023', 'LAUGFS 15W-40 (Loose)', 'LAUGFS', 'Diesel Oil', 'Loose Oil', '15W-40', '1L Loose', 'L', true, 1320.00, 1550.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-012', 'ITM0024', 'MAK 15W-40 (Loose)', 'MAK', 'Diesel Oil', 'Loose Oil', '15W-40', '1L Loose', 'L', true, 1260.00, 1420.00, NULL, 0.000, 3.000, 'active', '300', 'DIESEL OILS'),
  ('DSL-013', 'ITM0025', 'SHELL 15W-50 (Loose)', 'SHELL', 'Diesel Oil', 'Loose Oil', '15W-50', '1L Loose', 'L', true, 1400.00, 1720.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-014', 'ITM0026', 'SERVO 15W-40 (Loose)', 'SERVO', 'Diesel Oil', 'Loose Oil', '15W-40', '1L Loose', 'L', true, 1320.00, 1520.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('DSL-015', 'ITM0027', 'CALTEX 15W-40 (Loose)', 'CALTEX', 'Diesel Oil', 'Loose Oil', '15W-40', '1L Loose', 'L', true, 1000.00, 1580.00, NULL, 0.000, 3.000, 'active', NULL, 'DIESEL OILS'),
  ('PCO-001', 'ITM0001', 'TOYOTA (0W-20)', 'TOYOTA', 'Petrol Car Oil', 'Petrol Car Oil', '0W-20', '4L', 'can', false, 14753.00, 15350.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-002', 'ITM0002', 'CASTROL (0W-20)', 'CASTROL', 'Petrol Car Oil', 'Petrol Car Oil', '0W-20', '4L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'PETROL CAR OIL'),
  ('PCO-003', 'ITM0003', 'TOTACHI (0W-20)', 'TOTACHI', 'Petrol Car Oil', 'Petrol Car Oil', '0W-20', '4L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'PETROL CAR OIL'),
  ('PCO-004', 'ITM0004', 'TOYOTA (5W-30)', 'TOYOTA', 'Petrol Car Oil', 'Petrol Car Oil', '5W-30', '4L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'PETROL CAR OIL'),
  ('PCO-005', 'ITM0006', 'TOYOTA (10W-30)', 'TOYOTA', 'Petrol Car Oil', 'Petrol Car Oil', '10W-30', '4L', 'can', false, 11950.00, 12480.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-006', 'ITM0007', 'CASTROL GTX (10-30 (3L)', 'CASTROL', 'Petrol Car Oil', 'Petrol Car Oil', '10W-30', '3L', 'bottle', false, 8900.00, 9580.00, 9100.00, 0.000, 3.000, 'active', '9100', 'PETROL CAR OIL'),
  ('PCO-007', 'ITM0008', 'TOTACHI (10W-30)', 'TOTACHI', 'Petrol Car Oil', 'Petrol Car Oil', '10W-30', '4L', 'can', false, 11100.00, 11800.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-008', 'ITM0009', 'CALTEX HAVOLINE (10W-30)', 'CALTEX', 'Petrol Car Oil', 'Petrol Car Oil', '10W-30', '4L', 'can', false, 10500.00, 11250.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-009', 'ITM0013', 'TOYOTA (15W-40)', 'TOYOTA', 'Petrol Car Oil', 'Petrol Car Oil', '15W-40', '4L', 'can', false, 11950.00, 12480.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-010', 'ITM0014', 'CASTROL (15W-40)', 'CASTROL', 'Petrol Car Oil', 'Petrol Car Oil', '15W-40', '4L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'PETROL CAR OIL'),
  ('PCO-011', 'ITM0015', 'TOTACHI (15W-40)', 'TOTACHI', 'Petrol Car Oil', 'Petrol Car Oil', '15W-40', '4L', 'can', false, 11665.00, 12280.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-012', 'ITM0016', 'SHELL (15W-40)', 'SHELL', 'Petrol Car Oil', 'Petrol Car Oil', '15W-40', '4L', 'can', false, 8000.00, 12400.00, 10200.00, 0.000, 3.000, 'active', '10200', 'PETROL CAR OIL'),
  ('PCO-013', 'ITM0021', 'SHELL (20W-50)', 'SHELL', 'Petrol Car Oil', 'Petrol Car Oil', '20W-50', '4L', 'can', false, 7250.00, 10800.00, 9600.00, 0.000, 3.000, 'active', '9600', 'PETROL CAR OIL'),
  ('PCO-014', 'ITM0030', 'CALTEX HAVOLINE (10W-30) (1L)', 'CALTEX', 'Petrol Car Oil', 'Petrol Car Oil', '10W-30', '1L', 'bottle', false, 3150.00, 3350.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-015', 'ITM0034', 'CALTEX HAVOLINE (15W-40) (1L)', 'CALTEX', 'Petrol Car Oil', 'Petrol Car Oil', '15W-40', '1L', 'bottle', false, 3150.00, 3350.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('PCO-016', 'ITM0044', 'TOYOTA (15W-40) (Loose)', 'TOYOTA', 'Petrol Car Oil', 'Loose Oil', '15W-40', '1L Loose', 'L', true, 2000.00, 2200.00, NULL, 0.000, 3.000, 'active', NULL, 'PETROL CAR OIL'),
  ('AUT-001', 'ITM0003', '424 Mobil (20L)', 'MOBIL', 'Automotive Oil', 'Tractor / Transmission Fluid', NULL, '20L', 'can', false, 56500.00, 58750.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-002', 'ITM0003', 'POWER OIL (250ml) 3MS', '3MS', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '250ml', 'bottle', false, 720.00, 950.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-003', 'ITM0004', 'POWER OIL (500ml) 3MS', '3MS', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '500ml', 'bottle', false, 1000.00, 1280.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-004', 'ITM0005', 'POWER OIL (500ml) VEEDOL', 'VEEDOL', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '500ml', 'bottle', false, 840.00, 1180.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-005', 'ITM0006', 'POWER OIL (250ml) GULF', 'GULF', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '250ml', 'bottle', false, 650.00, 880.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-006', 'ITM0007', 'POWER OIL (1L) 3MS', '3MS', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '1L', 'bottle', false, 1850.00, 2700.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-007', 'ITM0008', 'POWER OIL (1L) VEEDOL', 'VEEDOL', 'Automotive Oil', 'Power Steering / Hydraulic', NULL, '1L', 'bottle', false, 1610.00, 2150.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-008', 'ITM0011', '1888 (1L)', 'Generic', 'Automotive Oil', 'Additive / 1888', NULL, '1L', 'bottle', false, 4225.00, 4525.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-009', 'ITM0012', '1888 (500ml)', 'Generic', 'Automotive Oil', 'Additive / 1888', NULL, '500ml', 'bottle', false, 1850.00, 2250.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-010', 'ITM0013', '1888 (250ml)', 'Generic', 'Automotive Oil', 'Additive / 1888', NULL, '250ml', 'bottle', false, 1050.00, 1550.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-011', 'ITM0017', 'FORK OIL (1L)', 'Generic', 'Automotive Oil', 'Fork Oil', NULL, '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-012', 'ITM0018', 'FORK OIL (500ml)', 'Generic', 'Automotive Oil', 'Fork Oil', NULL, '500ml', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', 'Need to Collect from Supplier', 'AUTOMOTIVE OILS'),
  ('AUT-013', 'ITM0019', 'FORK OIL (350ml) GULF', 'GULF', 'Automotive Oil', 'Fork Oil', NULL, '350ml', 'bottle', false, 450.00, 780.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-014', 'ITM0020', 'LOCKHEED (1L)DOT 3', 'LOCKHEED', 'Automotive Oil', 'Brake Fluid', 'DOT 3', '1L', 'bottle', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-015', 'ITM0021', 'LOCKHEED (500ml)DOT 3', 'LOCKHEED', 'Automotive Oil', 'Brake Fluid', 'DOT 3', '500ml', 'bottle', false, 2000.00, 2380.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-016', 'ITM0022', 'LOCKHEED (250ml)DOT 3', 'LOCKHEED', 'Automotive Oil', 'Brake Fluid', 'DOT 3', '250ml', 'bottle', false, 1130.00, 1380.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-017', 'ITM0023', 'DOT 3 MAX (250ml)', 'MAX', 'Automotive Oil', 'Brake Fluid', 'DOT 3', '250ml', 'bottle', false, 679.00, 880.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-018', 'ITM0024', 'DOT 3 (3MS) (250ml)', '3MS', 'Automotive Oil', 'Brake Fluid', 'DOT 3', '250ml', 'bottle', false, 350.00, 580.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-019', 'ITM0025', '3MS (100ml)', '3MS', 'Automotive Oil', 'Brake Fluid', NULL, '100ml', 'bottle', false, 175.00, 280.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-020', 'ITM0026', '3MS (100ml) RED', '3MS', 'Automotive Oil', 'Brake Fluid', NULL, '100ml', 'bottle', false, 185.00, 280.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-021', 'ITM0027', 'DOT 4 (250ml)', 'Generic', 'Automotive Oil', 'Brake Fluid', 'DOT 4', '250ml', 'bottle', false, 2662.00, 2980.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-022', 'ITM0041', 'HYDRAULIC 68 (Loose)', 'GULF', 'Automotive Oil', 'Loose Oil', 'ISO 68', '1L Loose', 'L', true, 1260.00, 1460.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-023', 'ITM0042', 'HP90 Gear oil (Loose)', 'CEPETCO', 'Automotive Oil', 'Loose Oil', 'SAE 90', '1L Loose', 'L', true, 1575.00, 1780.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-024', 'ITM0043', 'HYDRAULIC 68 (Loose)', 'MAK', 'Automotive Oil', 'Loose Oil', 'ISO 68', '1L Loose', 'L', true, 1280.00, 1460.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-025', 'ITM0044', 'ARZOLE POWER OIL (Loose)', 'ARZOLE', 'Automotive Oil', 'Loose Oil', NULL, '1L Loose', 'L', true, 1450.00, 1680.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-026', 'ITM0045', 'HP90 Gear oil (Loose)', 'CALTEX', 'Automotive Oil', 'Loose Oil', 'SAE 90', '1L Loose', 'L', true, 1200.00, 2000.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('AUT-027', 'ITM0046', 'MP 140 Gear oil (Loose)', 'CALTEX', 'Automotive Oil', 'Loose Oil', 'SAE 140', '1L Loose', 'L', true, 1750.00, 2050.00, NULL, 0.000, 3.000, 'active', NULL, 'AUTOMOTIVE OILS'),
  ('CCF-001', 'ITM0001', 'COOLANT (5L) COLD GUARD', 'COLD GUARD', 'Car Care Fluids', 'Coolant', NULL, '5L', 'can', false, 1400.00, 2150.00, 1850.00, 0.000, 3.000, 'active', 'DOWN TO 1850', 'CAR CARE FLUIDS'),
  ('CCF-002', 'ITM0002', 'COOLANT (4L) MICRISOL', 'MICRISOL', 'Car Care Fluids', 'Coolant', NULL, '4L', 'can', false, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', NULL, 'CAR CARE FLUIDS'),
  ('CCF-003', 'ITM0003', 'COOLANT (4L) MAX', 'MAX', 'Car Care Fluids', 'Coolant', NULL, '4L', 'can', false, 900.00, 1350.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-004', 'ITM0004', 'COOLANT (4L) 3M', '3M', 'Car Care Fluids', 'Coolant', NULL, '4L', 'can', false, 3200.00, 3750.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-005', 'ITM0005', 'COOLANT (1L) SLE', 'SLE', 'Car Care Fluids', 'Coolant', NULL, '1L', 'bottle', false, 650.00, 680.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-006', 'ITM0006', 'COOLANT (1L) VEEDOL', 'VEEDOL', 'Car Care Fluids', 'Coolant', NULL, '1L', 'bottle', false, 750.00, 950.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-007', 'ITM0007', 'COOLANT (1L) STR', 'STR', 'Car Care Fluids', 'Coolant', NULL, '1L', 'bottle', false, 420.00, 580.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-008', 'ITM0010', 'DASH CAR WASH', 'DASH', 'Car Care Fluids', 'Car Wash & Care', NULL, '1 Unit', 'unit', false, 459.00, 530.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-009', 'ITM0011', 'DASH SHINE', 'DASH', 'Car Care Fluids', 'Car Wash & Care', NULL, '1 Unit', 'unit', false, 515.00, 590.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-010', 'ITM0012', 'MAGIC POWDER', 'Generic', 'Car Care Fluids', 'Car Wash & Care', NULL, '1 Unit', 'unit', false, 0.00, 150.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-011', 'ITM0013', 'HAND WASH', 'Generic', 'Car Care Fluids', 'Car Wash & Care', NULL, '1 Unit', 'unit', false, 353.00, 400.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-012', 'ITM0017', 'ABRO ENGINE FLUSH', 'ABRO', 'Car Care Fluids', 'Engine Flush', NULL, '1 Unit', 'unit', false, 1300.00, 1580.00, 1550.00, 0.000, 3.000, 'active', '1550 TO DOWN', 'CAR CARE FLUIDS'),
  ('CCF-013', 'ITM0018', 'BATTERY G DISTILLED WATER (1L)', 'Generic', 'Car Care Fluids', 'Battery Water', NULL, '1L', 'bottle', false, 130.00, 200.00, NULL, 0.000, 3.000, 'active', 'Need to Collect from Supplier', 'CAR CARE FLUIDS'),
  ('CCF-014', 'ITM0019', 'BATTERY G DISTILLED WATER (500 ml)', 'Generic', 'Car Care Fluids', 'Battery Water', NULL, '500ml', 'bottle', false, 60.00, 100.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-015', 'ITM0021', 'CHAIN LUBE WARCO', 'WARCO', 'Car Care Fluids', 'Chain Lube', NULL, '1 Unit', 'unit', false, 600.00, 750.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('CCF-016', 'ITM0022', 'WD-40 DIMO', 'DIMO', 'Car Care Fluids', 'Multi-Use Spray', NULL, '1 Unit', 'unit', false, 1150.00, 1350.00, NULL, 0.000, 3.000, 'active', NULL, 'CAR CARE FLUIDS'),
  ('GRS-001', 'ITM0003', 'GREASE (5 KG)', 'Generic', 'Grease', 'Lubricating Grease', NULL, '5KG', 'kg', true, 1600.00, 1850.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-002', 'ITM0004', 'CALTEX GREASE (1 KG)', 'CALTEX', 'Grease', 'Lubricating Grease', NULL, '1KG', 'tin', false, 2900.00, 3400.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-003', 'ITM0005', 'SINOPEC GREASE (1KG)', 'SINOPEC', 'Grease', 'Lubricating Grease', NULL, '1KG', 'tin', false, 3400.00, 3900.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-004', 'ITM0006', 'MAK (1KG)', 'MAK', 'Grease', 'Lubricating Grease', NULL, '1KG', 'tin', false, 1800.00, 2350.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-005', 'ITM0008', 'HIRUJAYA HUB', 'HIRUJAYA', 'Grease', 'Lubricating Grease', NULL, '500g', 'tin', false, 270.00, 330.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-006', 'ITM0009', 'HIRUJAYA MP2', 'HIRUJAYA', 'Grease', 'Lubricating Grease', 'MP2', '500g', 'tin', false, 210.00, 290.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('GRS-007', 'ITM0010', 'LEO 4KG', 'LEO', 'Grease', 'Lubricating Grease', NULL, '4KG', 'kg', false, 2850.00, 3500.00, NULL, 0.000, 3.000, 'active', NULL, 'GREASE'),
  ('MCO-055', NULL, 'SERVO 4T 20W-50 (Loose) (Red)', 'SERVO', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1330.00, 1400.00, NULL, 0.000, 3.000, 'active', 'Imported from legacy sheet block', 'DIESEL OILS'),
  ('MCO-056', NULL, 'HP RACER 4T 20W-50 (Loose) (Gold)', 'HP', 'Motorcycle Oil', 'Loose Oil', '20W-50', '1L Loose', 'L', true, 1300.00, 1650.00, NULL, 0.000, 3.000, 'active', 'Imported from legacy sheet block', 'DIESEL OILS')
ON CONFLICT (sku) DO UPDATE SET
  name = EXCLUDED.name,
  brand = EXCLUDED.brand,
  category = EXCLUDED.category,
  subcategory = EXCLUDED.subcategory,
  viscosity_grade = EXCLUDED.viscosity_grade,
  pack_size = EXCLUDED.pack_size,
  unit = EXCLUDED.unit,
  is_loose = EXCLUDED.is_loose,
  purchase_price = EXCLUDED.purchase_price,
  selling_price = EXCLUDED.selling_price,
  min_selling_price = EXCLUDED.min_selling_price,
  pricing_status = EXCLUDED.pricing_status,
  remarks = EXCLUDED.remarks,
  source_sheet = EXCLUDED.source_sheet;

-- ============================================================================
-- VISCARA HEAVY — MIGRATION 003
-- Adds:
--   1. Parent Barrel Stock Linking (stock_parent_id, stock_deduct_multiplier)
--   2. Updated atomic RPCs (create_sale_transaction, void_sale_transaction,
--      create_purchase_transaction) so Bage (375ml = 0.375L) & Kala (180ml = 0.180L)
--      deduct/restore liters directly from their parent 1L Loose drum
--   3. 11 new products: CALTEX 2T (Loose) + 5 Bage (375ml) + 5 Kala (180ml)
-- Safe to run directly in Supabase SQL Editor (idempotent).
-- ============================================================================

-- 1. ADD PARENT BARREL LINK COLUMNS TO PRODUCTS
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_parent_id uuid REFERENCES public.products(id) ON DELETE SET NULL;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_deduct_multiplier numeric(10,4) NOT NULL DEFAULT 1.0000
  CHECK (stock_deduct_multiplier > 0);

CREATE INDEX IF NOT EXISTS idx_products_stock_parent_id
  ON public.products (stock_parent_id) WHERE stock_parent_id IS NOT NULL;

-- 2. UPDATE ATOMIC RPC: CREATE SALE (Deducts from parent barrel when linked)
CREATE OR REPLACE FUNCTION public.create_sale_transaction(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale_id uuid;
  v_prefix text;
  v_invoice_no text;
  v_seq bigint;
  v_item jsonb;
  v_prod record;
  v_stock_target record;
  v_qty numeric(12,3);
  v_deduct_qty numeric(12,3);
  v_unit_cost numeric(12,2);
  v_unit_price numeric(12,2);
  v_line_discount numeric(12,2);
  v_line_total numeric(12,2);
  v_line_cost numeric(12,2);
  v_line_profit numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_order_discount numeric(12,2) := COALESCE((payload->>'discount_amount')::numeric, 0);
  v_tax_rate numeric(5,2) := 0;
  v_tax_enabled boolean := false;
  v_tax_amount numeric(12,2) := 0;
  v_total_amount numeric(12,2) := 0;
  v_total_cost numeric(12,2) := 0;
  v_gross_profit numeric(12,2) := 0;
  v_tendered numeric(12,2) := COALESCE((payload->>'amount_tendered')::numeric, 0);
  v_change numeric(12,2) := 0;
  v_payment_method text := COALESCE(payload->>'payment_method', 'cash');
  v_customer_id uuid := NULLIF(payload->>'customer_id', '')::uuid;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
  v_move_note text;
BEGIN
  SELECT invoice_prefix, tax_enabled, tax_rate
    INTO v_prefix, v_tax_enabled, v_tax_rate
    FROM public.shop_settings
    WHERE id = 1;

  v_prefix := COALESCE(v_prefix, 'VIS');
  v_seq := nextval('public.invoice_seq');
  v_invoice_no := v_prefix || '-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO public.sales (
    invoice_number, customer_id, customer_name, customer_phone, vehicle_no,
    payment_method, cashier_name, notes, sold_at
  ) VALUES (
    v_invoice_no,
    v_customer_id,
    COALESCE(NULLIF(trim(payload->>'customer_name'), ''), 'Walk-in Customer'),
    NULLIF(trim(payload->>'customer_phone'), ''),
    NULLIF(upper(trim(payload->>'vehicle_no')), ''),
    v_payment_method,
    COALESCE(NULLIF(trim(payload->>'cashier_name'), ''), 'Counter 1'),
    NULLIF(trim(payload->>'notes'), ''),
    COALESCE((payload->>'sold_at')::timestamptz, now())
  )
  RETURNING id INTO v_sale_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := (v_item->>'quantity')::numeric(12,3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;

    SELECT * INTO v_prod
      FROM public.products
      WHERE id = (v_item->>'product_id')::uuid
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;

    -- Determine whether stock deducts from a parent loose barrel or this product directly
    IF v_prod.stock_parent_id IS NOT NULL THEN
      SELECT * INTO v_stock_target
        FROM public.products
        WHERE id = v_prod.stock_parent_id
        FOR UPDATE;
      IF NOT FOUND THEN
        v_stock_target := v_prod;
        v_deduct_qty := v_qty;
        v_move_note := 'POS Sale ' || v_invoice_no;
      ELSE
        v_deduct_qty := round(v_qty * COALESCE(v_prod.stock_deduct_multiplier, 1.0000), 3);
        v_move_note := 'POS Sale ' || v_invoice_no || ' via ' || v_prod.name || ' (' || v_qty || 'x ' || v_prod.pack_size || ')';
      END IF;
    ELSE
      v_stock_target := v_prod;
      v_deduct_qty := v_qty;
      v_move_note := 'POS Sale ' || v_invoice_no;
    END IF;

    -- Derive unit cost (fall back to parent 1L buy price * multiplier if child cost is 0)
    IF v_prod.purchase_price > 0 THEN
      v_unit_cost := v_prod.purchase_price;
    ELSIF v_prod.stock_parent_id IS NOT NULL AND v_stock_target.purchase_price > 0 THEN
      v_unit_cost := round(v_stock_target.purchase_price * COALESCE(v_prod.stock_deduct_multiplier, 1.0000), 2);
    ELSE
      v_unit_cost := 0;
    END IF;

    v_unit_price := COALESCE((v_item->>'unit_price')::numeric(12,2), v_prod.selling_price);
    v_line_discount := COALESCE((v_item->>'discount_amount')::numeric(12,2), 0);
    v_line_total := GREATEST(0, round((v_qty * v_unit_price) - v_line_discount, 2));
    v_line_cost := round(v_qty * v_unit_cost, 2);
    v_line_profit := round(v_line_total - v_line_cost, 2);

    v_subtotal := v_subtotal + v_line_total;
    v_total_cost := v_total_cost + v_line_cost;

    v_stock_before := v_stock_target.current_stock;
    v_stock_after := round(v_stock_before - v_deduct_qty, 3);

    UPDATE public.products
      SET current_stock = v_stock_after
      WHERE id = v_stock_target.id;

    INSERT INTO public.sale_items (
      sale_id, product_id, sku, product_name, brand, category, pack_size,
      viscosity_grade, is_loose, quantity, unit_cost, unit_price,
      discount_amount, line_total, line_profit
    ) VALUES (
      v_sale_id, v_prod.id, v_prod.sku, v_prod.name, v_prod.brand, v_prod.category,
      v_prod.pack_size, v_prod.viscosity_grade, v_prod.is_loose, v_qty,
      v_unit_cost, v_unit_price, v_line_discount, v_line_total, v_line_profit
    );

    INSERT INTO public.stock_movements (
      product_id, sku, product_name, movement_type, quantity_delta,
      stock_before, stock_after, unit_cost, reference_type, reference_id, notes
    ) VALUES (
      v_stock_target.id, v_stock_target.sku, v_stock_target.name, 'sale', -v_deduct_qty,
      v_stock_before, v_stock_after, v_stock_target.purchase_price,
      'sale', v_invoice_no, v_move_note
    );
  END LOOP;

  IF v_tax_enabled AND v_tax_rate > 0 THEN
    v_tax_amount := round(GREATEST(0, v_subtotal - v_order_discount) * (v_tax_rate / 100.0), 2);
  END IF;

  v_total_amount := GREATEST(0, round(v_subtotal - v_order_discount + v_tax_amount, 2));
  v_gross_profit := round(GREATEST(0, v_subtotal - v_order_discount) - v_total_cost, 2);

  IF v_payment_method = 'cash' THEN
    IF v_tendered <= 0 THEN v_tendered := v_total_amount; END IF;
    v_change := GREATEST(0, round(v_tendered - v_total_amount, 2));
  ELSE
    v_tendered := v_total_amount;
    v_change := 0;
  END IF;

  UPDATE public.sales
    SET subtotal = v_subtotal,
        discount_amount = v_order_discount,
        tax_amount = v_tax_amount,
        total_amount = v_total_amount,
        total_cost = v_total_cost,
        gross_profit = v_gross_profit,
        amount_tendered = v_tendered,
        change_due = v_change
    WHERE id = v_sale_id;

  IF v_payment_method = 'credit' AND v_customer_id IS NOT NULL THEN
    UPDATE public.customers
      SET credit_balance = credit_balance + v_total_amount
      WHERE id = v_customer_id;
  END IF;

  RETURN jsonb_build_object(
    'id', v_sale_id,
    'invoice_number', v_invoice_no,
    'total_amount', v_total_amount,
    'gross_profit', v_gross_profit
  );
END;
$$;

-- 3. UPDATE ATOMIC RPC: VOID SALE (Restores liters to parent barrel when linked)
CREATE OR REPLACE FUNCTION public.void_sale_transaction(p_sale_id uuid, p_reason text DEFAULT 'Voided at counter')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_sale record;
  v_item record;
  v_prod record;
  v_stock_target record;
  v_restore_qty numeric(12,3);
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
BEGIN
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;
  IF v_sale.status <> 'completed' THEN
    RAISE EXCEPTION 'Sale is already %', v_sale.status;
  END IF;

  FOR v_item IN SELECT * FROM public.sale_items WHERE sale_id = p_sale_id
  LOOP
    IF v_item.product_id IS NOT NULL THEN
      SELECT * INTO v_prod FROM public.products WHERE id = v_item.product_id FOR UPDATE;
      IF FOUND THEN
        IF v_prod.stock_parent_id IS NOT NULL THEN
          SELECT * INTO v_stock_target FROM public.products WHERE id = v_prod.stock_parent_id FOR UPDATE;
          IF FOUND THEN
            v_restore_qty := round(v_item.quantity * COALESCE(v_prod.stock_deduct_multiplier, 1.0000), 3);
          ELSE
            v_stock_target := v_prod;
            v_restore_qty := v_item.quantity;
          END IF;
        ELSE
          v_stock_target := v_prod;
          v_restore_qty := v_item.quantity;
        END IF;

        v_stock_before := v_stock_target.current_stock;
        v_stock_after := round(v_stock_before + v_restore_qty, 3);
        UPDATE public.products SET current_stock = v_stock_after WHERE id = v_stock_target.id;

        INSERT INTO public.stock_movements (
          product_id, sku, product_name, movement_type, quantity_delta,
          stock_before, stock_after, unit_cost, reference_type, reference_id, notes
        ) VALUES (
          v_stock_target.id, v_stock_target.sku, v_stock_target.name, 'sale_void', v_restore_qty,
          v_stock_before, v_stock_after, v_stock_target.purchase_price,
          'sale_void', v_sale.invoice_number, p_reason
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.sales
    SET status = 'voided',
        notes = concat_ws(' | ', notes, 'VOIDED: ' || p_reason)
    WHERE id = p_sale_id;

  IF v_sale.payment_method = 'credit' AND v_sale.customer_id IS NOT NULL THEN
    UPDATE public.customers
      SET credit_balance = GREATEST(0, credit_balance - v_sale.total_amount)
      WHERE id = v_sale.customer_id;
  END IF;

  RETURN jsonb_build_object('id', p_sale_id, 'status', 'voided');
END;
$$;

-- 4. UPDATE ATOMIC RPC: CREATE PURCHASE (Auto-syncs child Bage/Kala unit costs)
CREATE OR REPLACE FUNCTION public.create_purchase_transaction(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_purchase_id uuid;
  v_grn_no text;
  v_seq bigint;
  v_item jsonb;
  v_prod record;
  v_qty numeric(12,3);
  v_unit_cost numeric(12,2);
  v_new_sell numeric(12,2);
  v_line_total numeric(12,2);
  v_total numeric(12,2) := 0;
  v_stock_before numeric(12,3);
  v_stock_after numeric(12,3);
BEGIN
  v_seq := nextval('public.grn_seq');
  v_grn_no := 'GRN-' || to_char(now(), 'YYYY') || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO public.purchases (
    grn_number, supplier_id, supplier_name, reference_no,
    payment_status, notes, purchased_at
  ) VALUES (
    v_grn_no,
    NULLIF(payload->>'supplier_id', '')::uuid,
    COALESCE(NULLIF(trim(payload->>'supplier_name'), ''), 'Direct Supplier'),
    NULLIF(trim(payload->>'reference_no'), ''),
    COALESCE(payload->>'payment_status', 'paid'),
    NULLIF(trim(payload->>'notes'), ''),
    COALESCE((payload->>'purchased_at')::timestamptz, now())
  )
  RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(payload->'items')
  LOOP
    v_qty := (v_item->>'quantity')::numeric(12,3);
    v_unit_cost := (v_item->>'unit_cost')::numeric(12,2);
    v_new_sell := NULLIF(v_item->>'updated_selling_price', '')::numeric(12,2);

    SELECT * INTO v_prod FROM public.products WHERE id = (v_item->>'product_id')::uuid FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item->>'product_id';
    END IF;

    v_line_total := round(v_qty * v_unit_cost, 2);
    v_total := v_total + v_line_total;

    v_stock_before := v_prod.current_stock;
    v_stock_after := round(v_stock_before + v_qty, 3);

    UPDATE public.products
      SET current_stock = v_stock_after,
          purchase_price = CASE WHEN v_unit_cost > 0 THEN v_unit_cost ELSE purchase_price END,
          selling_price = CASE WHEN v_new_sell IS NOT NULL AND v_new_sell > 0 THEN v_new_sell ELSE selling_price END,
          pricing_status = CASE WHEN (v_new_sell IS NOT NULL AND v_new_sell > 0) OR selling_price > 0 THEN 'active' ELSE pricing_status END
      WHERE id = v_prod.id;

    -- Auto-sync proportional unit cost to linked Bage/Kala child SKUs
    IF v_unit_cost > 0 THEN
      UPDATE public.products
        SET purchase_price = round(v_unit_cost * stock_deduct_multiplier, 2)
        WHERE stock_parent_id = v_prod.id;
    END IF;

    INSERT INTO public.purchase_items (
      purchase_id, product_id, sku, product_name, quantity,
      unit_cost, line_total, updated_selling_price
    ) VALUES (
      v_purchase_id, v_prod.id, v_prod.sku, v_prod.name, v_qty,
      v_unit_cost, v_line_total, v_new_sell
    );

    INSERT INTO public.stock_movements (
      product_id, sku, product_name, movement_type, quantity_delta,
      stock_before, stock_after, unit_cost, reference_type, reference_id, notes
    ) VALUES (
      v_prod.id, v_prod.sku, v_prod.name, 'purchase', v_qty,
      v_stock_before, v_stock_after, v_unit_cost,
      'purchase', v_grn_no, 'GRN ' || v_grn_no
    );
  END LOOP;

  UPDATE public.purchases SET total_amount = v_total WHERE id = v_purchase_id;

  RETURN jsonb_build_object(
    'id', v_purchase_id,
    'grn_number', v_grn_no,
    'total_amount', v_total
  );
END;
$$;

-- 5. SEED CALTEX 2T (LOOSE) PARENT BARREL + 10 BAGE (375ml) & KALA (180ml) SKUs
INSERT INTO public.products (
  sku, legacy_code, name, brand, category, subcategory, viscosity_grade,
  pack_size, unit, is_loose, purchase_price, selling_price, min_selling_price,
  current_stock, reorder_level, pricing_status, remarks, source_sheet,
  stock_deduct_multiplier
) VALUES
  ('MCO-057', NULL, 'CALTEX 2T (Loose)', 'CALTEX', 'Motorcycle Oil', 'Loose Oil', '2T', '1L Loose', 'L', true, 0.00, 0.00, NULL, 0.000, 3.000, 'pending_pricing', 'Parent barrel for CALTEX 2T Bage (375ml) & Kala (180ml) — enter 1L buy/sell price when available', 'BAGE_KALA', 1.0000),
  ('MCO-058', NULL, 'GULF 2T (Bage - 375ml)', 'GULF', 'Motorcycle Oil', 'Bage / Kala', '2T', '375ml', 'bottle', false, 468.75, 690.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.375L from GULF 2T (Loose) barrel', 'BAGE_KALA', 0.3750),
  ('MCO-059', NULL, 'GULF 2T (Kala - 180ml)', 'GULF', 'Motorcycle Oil', 'Bage / Kala', '2T', '180ml', 'bottle', false, 225.00, 330.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.180L from GULF 2T (Loose) barrel', 'BAGE_KALA', 0.1800),
  ('MCO-060', NULL, 'CALTEX 2T (Bage - 375ml)', 'CALTEX', 'Motorcycle Oil', 'Bage / Kala', '2T', '375ml', 'bottle', false, 0.00, 800.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.375L from CALTEX 2T (Loose) barrel', 'BAGE_KALA', 0.3750),
  ('MCO-061', NULL, 'CALTEX 2T (Kala - 180ml)', 'CALTEX', 'Motorcycle Oil', 'Bage / Kala', '2T', '180ml', 'bottle', false, 0.00, 380.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.180L from CALTEX 2T (Loose) barrel', 'BAGE_KALA', 0.1800),
  ('MCO-062', NULL, 'LAUGFS 20W-50 (Bage - 375ml)', 'LAUGFS', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '375ml', 'bottle', false, 517.50, 690.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.375L from LAUGFS 20W-50 (Loose) barrel', 'BAGE_KALA', 0.3750),
  ('MCO-063', NULL, 'LAUGFS 20W-50 (Kala - 180ml)', 'LAUGFS', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '180ml', 'bottle', false, 248.40, 330.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.180L from LAUGFS 20W-50 (Loose) barrel', 'BAGE_KALA', 0.1800),
  ('MCO-064', NULL, 'LEO 20W-50 (Bage - 375ml)', 'LEO', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '375ml', 'bottle', false, 468.75, 650.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.375L from LEO 20W-50 (Loose) barrel', 'BAGE_KALA', 0.3750),
  ('MCO-065', NULL, 'LEO 20W-50 (Kala - 180ml)', 'LEO', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '180ml', 'bottle', false, 225.00, 300.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.180L from LEO 20W-50 (Loose) barrel', 'BAGE_KALA', 0.1800),
  ('MCO-066', NULL, 'HP 20W-50 (Bage - 375ml)', 'HP', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '375ml', 'bottle', false, 487.50, 880.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.375L from HP RACER 4T 20W-50 (Loose) barrel', 'BAGE_KALA', 0.3750),
  ('MCO-067', NULL, 'HP 20W-50 (Kala - 180ml)', 'HP', 'Motorcycle Oil', 'Bage / Kala', '20W-50', '180ml', 'bottle', false, 234.00, 400.00, NULL, 0.000, 0.000, 'active', 'Deducts 0.180L from HP RACER 4T 20W-50 (Loose) barrel', 'BAGE_KALA', 0.1800)
ON CONFLICT (sku) DO UPDATE SET
  name = EXCLUDED.name,
  brand = EXCLUDED.brand,
  category = EXCLUDED.category,
  subcategory = EXCLUDED.subcategory,
  viscosity_grade = EXCLUDED.viscosity_grade,
  pack_size = EXCLUDED.pack_size,
  unit = EXCLUDED.unit,
  is_loose = EXCLUDED.is_loose,
  purchase_price = EXCLUDED.purchase_price,
  selling_price = EXCLUDED.selling_price,
  pricing_status = EXCLUDED.pricing_status,
  remarks = EXCLUDED.remarks,
  stock_deduct_multiplier = EXCLUDED.stock_deduct_multiplier;

-- 6. LINK EACH BAGE/KALA SKU TO ITS PARENT 1L LOOSE BARREL
UPDATE public.products c SET stock_parent_id = p.id FROM public.products p WHERE c.sku IN ('MCO-058', 'MCO-059') AND p.sku = 'MCO-050';
UPDATE public.products c SET stock_parent_id = p.id FROM public.products p WHERE c.sku IN ('MCO-060', 'MCO-061') AND p.sku = 'MCO-057';
UPDATE public.products c SET stock_parent_id = p.id FROM public.products p WHERE c.sku IN ('MCO-062', 'MCO-063') AND p.sku = 'MCO-043';
UPDATE public.products c SET stock_parent_id = p.id FROM public.products p WHERE c.sku IN ('MCO-064', 'MCO-065') AND p.sku = 'MCO-049';
UPDATE public.products c SET stock_parent_id = p.id FROM public.products p WHERE c.sku IN ('MCO-066', 'MCO-067') AND p.sku = 'MCO-056';
