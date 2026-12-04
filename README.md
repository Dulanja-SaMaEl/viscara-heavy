# VISCARA Lubricant Shop — POS, Inventory & Full Reports System

Full-stack Point of Sale (POS), 2026 Price Matrix, Purchase GRN, Printable Invoices (80mm Thermal + A4 Formal), and Business Reporting System built for **Viscara Lubricant Shop** (LKR) — engineered for **Vercel** deployment with **Supabase PostgreSQL**.

## Included 2026 Catalog Review (`OIL selling pricing 2026.xlsx`)
All 6 sheets (`MOTORCYCLE OILS`, `DIESEL OILS`, `PETROL CAR OIL`, `AUTOMOTIVE OILS`, `CAR CARE FLUIDS`, `GREASE`) were reviewed, de-duplicated, and normalized into **137 unique SKUs** (`src/data/seed-catalog.json` & `supabase/seed.sql`):
- **106 actively priced LKR items** ready for immediate POS checkout
- **31 pending-pricing items** preserved and flagged as `Needs Price` in Inventory so you can fill supplier rates as they arrive
- Fixed duplicate `ITM00xx` codes across sheets into unique SKUs (`MCO-001`..`GRS-007`)
- Fixed template pack-size mismatches (`30ml`/`6L`/`3L` leftover cells) using the real pack sizes in item names
- Extracted loose-oil fractional liter flags (`0.5L`, `1L`, `1.5L`, `2L`, `3L`, `5L` pours) and floor-price remarks (`DOWN TO 1850`, `1550 TO DOWN`, etc.)

## Deploy to Supabase + Vercel (3 Steps)

### 1. Set Up Supabase Database
1. Create a new project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql) (core POS, inventory, sales, purchases & atomic RPCs).
3. Run [`supabase/migrations/002_auth_expenses_logs.sql`](./supabase/migrations/002_auth_expenses_logs.sql) (custom expense categories, 2 Admin + POS User logins, and activity logs).
4. Run [`supabase/seed.sql`](./supabase/seed.sql) in **SQL Editor** (or run `npm run seed:supabase`) to load all 137 Viscara products and default suppliers.

### Default Staff Logins (Change Passwords in `/activity` -> Staff Logins)
| Role | Username | Default Password | Access |
| --- | --- | --- | --- |
| **Admin 1** | `admin1` | `Viscara@2026` | Full access (POS, Dashboard, Inventory, Purchases, Sales, Expenses, Reports, Logs, Users, Settings) |
| **Admin 2** | `admin2` | `Viscara@2026` | Full access to everything |
| **POS User** | `cashier` | `Pos@2026` | POS Counter & Printable Invoices (80mm / A4) ONLY (purchase costs & reports hidden) |

### 2. Configure Environment Variables (Publishable Key + Secret Key)
Copy `.env.example` to `.env.local` for local dev, or add these in **Vercel → Project Settings → Environment Variables** (found under **Supabase Dashboard → Project Settings → API Keys**):
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxxxxxxxxxxxxxxxxxxxxx
SUPABASE_SECRET_KEY=sb_secret_xxxxxxxxxxxxxxxxxxxxxxxx
```
*(Works with `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, or both. Without these variables set, the app runs automatically in Local Preview Mode so you can test every feature immediately.)*

### 3. Deploy on Vercel
```bash
npm install
npm run build
```
Push this folder to GitHub and import into [vercel.com](https://vercel.com) — Vercel detects Next.js automatically and deploys in ~1 minute.

## Modules
- **`/` POS Counter** — Instant search (`/`), category/brand/grade/loose-oil filters, fractional liter loose-oil chips, floor-price warnings, vehicle plate tagging, Cash/Card/Bank-QR/Credit checkout, and instant **80mm Thermal & A4 Printable Invoice**.
- **`/dashboard`** — 30-day revenue, gross/net profit, category performance, top sellers, and low-stock watchlist.
- **`/inventory`** — Full 2026 price list with live markup %, unit profit, pending-price filter, product editor, manual stock adjustment, and Excel export.
- **`/purchases`** — Supplier GRN restocking (replaces Excel `PurchaseLog`) with automatic stock & cost updates.
- **`/sales`** — Complete `SalesLog`, invoice search by vehicle plate/customer, 1-click reprint (80mm or A4), and atomic void with stock restoration.
- **`/reports`** — Sales & P&L, Product Profit, Categories & Brands, Inventory Valuation & Reorder List, Stock Audit Log, Printable Daily Cash Register **Z-Report**, and 8-sheet `.xlsx` full business report export.
- **`/customers`** — Regular motorists, garages, vehicle plates, and credit balance settlement.
- **`/settings`** — Shop letterhead, invoice prefix, VAT/tax toggle, daily shop expenses, and live Supabase status.
