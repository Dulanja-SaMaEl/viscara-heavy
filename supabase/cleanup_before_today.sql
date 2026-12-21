-- ============================================================================
-- VISCARA HEAVY — CLEANUP PRE-TODAY TEST RECORDS (KEEP ONLY TODAY 2026-12-21+)
-- Run this ONCE in Supabase -> SQL Editor to remove old test invoices/logs
-- from before today while keeping TODAY'S sales and ALL 148 products intact.
-- ============================================================================

-- 1. Remove old sales before today (Sri Lanka Time UTC+05:30).
--    (sale_items cascade-delete automatically via FK ON DELETE CASCADE)
DELETE FROM public.sales
WHERE sold_at < '2026-12-21T00:00:00+05:30';

-- 2. Remove old stock movement audit entries before today
DELETE FROM public.stock_movements
WHERE created_at < '2026-12-21T00:00:00+05:30';

-- 3. Remove old activity log entries before today
DELETE FROM public.activity_logs
WHERE created_at < '2026-12-21T00:00:00+05:30';

-- 4. Remove old test purchases (GRNs) before today (cascades purchase_items)
DELETE FROM public.purchases
WHERE purchased_at < '2026-12-21T00:00:00+05:30';

-- 5. Remove old test expenses before today (keeps today's expenses)
DELETE FROM public.expenses
WHERE expense_date < '2026-12-21';

-- 6. Verify remaining sales (should show ONLY today's sales)
SELECT invoice_number, sold_at AT TIME ZONE 'Asia/Colombo' AS sl_time, customer_name, total_amount, status
FROM public.sales
ORDER BY sold_at DESC;
