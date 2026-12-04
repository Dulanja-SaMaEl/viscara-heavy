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
