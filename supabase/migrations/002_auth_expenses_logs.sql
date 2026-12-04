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
