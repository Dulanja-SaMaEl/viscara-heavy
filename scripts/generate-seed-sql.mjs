import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const catalogPath = path.join(rootDir, 'src', 'data', 'seed-catalog.json');
const outSqlPath = path.join(rootDir, 'supabase', 'seed.sql');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlNum(val) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return 'NULL';
  return Number(val).toFixed(2);
}

const lines = [
  '-- ============================================================================',
  '-- VISCARA LUBRICANT SHOP — 2026 PRODUCT CATALOG SEED SQL',
  `-- Generated automatically from OIL selling pricing 2026.xlsx (${catalog.length} products)`,
  '-- Idempotent: safe to re-run (upserts by SKU)',
  '-- ============================================================================',
  '',
  'INSERT INTO public.suppliers (name, contact_person, phone, notes) VALUES',
  "  ('Chevron Lubricants Lanka (Caltex / Delo)', 'Sales Desk', '+94 11 452 4524', 'Caltex Havoline, Super DS40, Delo Gold Ultra'),",
  "  ('LAUGFS Lubricants Ltd', 'Distribution', '+94 11 556 6222', 'LAUGFS 4T Gold/Red & Diesel Oils'),",
  "  ('Shell / NMK / Castrol Distributors', 'Order Desk', '+94 11 234 5678', 'Shell Advance, Castrol GTX, Mobil, Valvoline'),",
  "  ('Local Lubricant & Car Care Wholesale', 'Wholesale Rep', '+94 77 123 4567', '3MS, ABRO, Warco, Coolants, Distilled Water, Grease')",
  'ON CONFLICT (name) DO NOTHING;',
  '',
  'INSERT INTO public.products (',
  '  sku, legacy_code, name, brand, category, subcategory, viscosity_grade,',
  '  pack_size, unit, is_loose, purchase_price, selling_price, min_selling_price,',
  '  current_stock, reorder_level, pricing_status, remarks, source_sheet',
  ') VALUES',
];

const values = catalog.map((p, idx) => {
  const comma = idx === catalog.length - 1 ? '' : ',';
  return `  (${sqlStr(p.sku)}, ${sqlStr(p.legacy_code)}, ${sqlStr(p.name)}, ${sqlStr(p.brand)}, ${sqlStr(p.category)}, ${sqlStr(p.subcategory)}, ${sqlStr(p.viscosity_grade)}, ${sqlStr(p.pack_size)}, ${sqlStr(p.unit)}, ${p.is_loose ? 'true' : 'false'}, ${sqlNum(p.purchase_price)}, ${sqlNum(p.selling_price)}, ${sqlNum(p.min_selling_price)}, 0.000, ${Number(p.reorder_level || 3).toFixed(3)}, ${sqlStr(p.pricing_status)}, ${sqlStr(p.remarks)}, ${sqlStr(p.source_sheet)})${comma}`;
});

lines.push(...values);
lines.push(
  'ON CONFLICT (sku) DO UPDATE SET',
  '  name = EXCLUDED.name,',
  '  brand = EXCLUDED.brand,',
  '  category = EXCLUDED.category,',
  '  subcategory = EXCLUDED.subcategory,',
  '  viscosity_grade = EXCLUDED.viscosity_grade,',
  '  pack_size = EXCLUDED.pack_size,',
  '  unit = EXCLUDED.unit,',
  '  is_loose = EXCLUDED.is_loose,',
  '  purchase_price = EXCLUDED.purchase_price,',
  '  selling_price = EXCLUDED.selling_price,',
  '  min_selling_price = EXCLUDED.min_selling_price,',
  '  pricing_status = EXCLUDED.pricing_status,',
  '  remarks = EXCLUDED.remarks,',
  '  source_sheet = EXCLUDED.source_sheet;',
  ''
);

fs.writeFileSync(outSqlPath, lines.join('\n'), 'utf8');
console.log(`Generated ${outSqlPath} with ${catalog.length} products.`);
