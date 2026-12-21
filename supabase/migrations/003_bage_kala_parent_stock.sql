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
