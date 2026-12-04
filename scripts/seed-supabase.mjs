import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load .env.local if present
const envPath = path.join(rootDir, '.env.local');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key =
  process.env.SUPABASE_SECRET_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    'Missing NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) in .env.local'
  );
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const catalog = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'data', 'seed-catalog.json'), 'utf8')
);

async function run() {
  console.log(`Seeding ${catalog.length} Viscara products into Supabase...`);
  const payload = catalog.map((p) => ({
    sku: p.sku,
    legacy_code: p.legacy_code,
    name: p.name,
    brand: p.brand,
    category: p.category,
    subcategory: p.subcategory,
    viscosity_grade: p.viscosity_grade,
    pack_size: p.pack_size,
    unit: p.unit,
    is_loose: p.is_loose,
    purchase_price: p.purchase_price,
    selling_price: p.selling_price,
    min_selling_price: p.min_selling_price,
    reorder_level: p.reorder_level ?? 3,
    pricing_status: p.pricing_status,
    remarks: p.remarks,
    source_sheet: p.source_sheet,
  }));

  const { error } = await supabase
    .from('products')
    .upsert(payload, { onConflict: 'sku' });

  if (error) {
    console.error('Seed failed:', error.message);
    process.exit(1);
  }
  console.log(`Successfully upserted ${payload.length} products into Supabase.`);
}

run();
