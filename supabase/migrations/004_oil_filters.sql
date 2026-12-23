-- ============================================================================
-- VISCARA HEAVY — MIGRATION 004: OIL FILTERS (14 SKUs)
-- Imported from: OIL ACCESSORIES Selling price 2026.xlsx (Sheet: OIL FILTER)
-- Safe to run directly in Supabase -> SQL Editor (idempotent upsert by SKU).
-- Does NOT overwrite current_stock if you re-run it later.
-- ============================================================================

INSERT INTO public.products (
  sku, legacy_code, name, brand, category, subcategory, viscosity_grade,
  pack_size, unit, is_loose, purchase_price, selling_price, min_selling_price,
  current_stock, reorder_level, pricing_status, remarks, source_sheet
) VALUES
  ('OFL-001', 'ITM0001', 'SAKURA Oil Filter C1515', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-526/518', '1 pc', 'pc', false, 3198.00, 3480.00, NULL, 0.000, 2.000, 'active', 'NISSAN (FB15, FB14, FB13, MARCH, MICRA, PULSAR, BLUEBIRD); SUBARU; HONDA; MAZDA', 'OIL FILTER'),
  ('OFL-002', 'ITM0002', 'SAKURA Oil Filter C1512-S', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-508A', '1 pc', 'pc', false, 3102.00, 3380.00, NULL, 0.000, 1.000, 'active', 'TOYOTA (COROLLA, VITZ, PASSO, STARLET, PREMIO, ALLION); DAIHATSU', 'OIL FILTER'),
  ('OFL-003', 'ITM0003', 'SAKURA Oil Filter C1712', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-412', '1 pc', 'pc', false, 1868.00, 2200.00, NULL, 0.000, 3.000, 'active', 'MITSUBISHI (LANCER, GALANT, PAJERO, MONTERO); MAZDA (FAMILIA, DEMIO); ISUZU; PROTON', 'OIL FILTER'),
  ('OFL-004', 'ITM0004', 'SAKURA Oil Filter C-5816', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-313', '1 pc', 'pc', false, 3498.00, 3780.00, NULL, 0.000, 1.000, 'active', 'MITSUBISHI (CANTER, PAJERO, MONTERO, DELICA, ROSA BUS); HYUNDAI (GALLOPER DIESEL)', 'OIL FILTER'),
  ('OFL-005', 'ITM0005', 'SAKURA Oil Filter C-1502', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-503', '1 pc', 'pc', false, 1972.00, 2200.00, NULL, 0.000, 3.000, 'active', 'NISSAN (CARAVAN, PATROL, D21, D22, URVAN); ISUZU (ELF, FARGO, PANTHER); MAHINDRA', 'OIL FILTER'),
  ('OFL-006', 'ITM0006', 'SAKURA Oil Filter C-1006', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-305', '1 pc', 'pc', false, 1575.00, 1775.00, NULL, 0.000, 3.000, 'active', 'MITSUBISHI (CANTER, ROSA); ISUZU', 'OIL FILTER'),
  ('OFL-007', 'ITM0007', 'SAKURA Oil Filter C-1111', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-112', '1 pc', 'pc', false, 1875.00, 2175.00, NULL, 0.000, 3.000, 'active', 'SUZUKI (SWIFT, CULTUS, ALTO, EVERY, CARRY); TOYOTA (COROLLA, AE90, AE100, AE110, +ITM0002)', 'OIL FILTER'),
  ('OFL-008', 'ITM0008', 'SAKURA Oil Filter C-1121', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-101', '1 pc', 'pc', false, 1215.00, 1425.00, NULL, 0.000, 3.000, 'active', 'TOYOTA (COROLLA, VITZ, PASSO, STARLET, PREMIO, ALLION); DAIHATSU', 'OIL FILTER'),
  ('OFL-009', 'ITM0009', 'SAKURA Oil Filter C-1803', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-209', '1 pc', 'pc', false, 1353.00, 1550.00, NULL, 0.000, 3.000, 'active', 'NISSAN (CARAVAN, PATROL, D21, D22, URVAN); ISUZU (ELF, FARGO, PANTHER); MAHINDRA', 'OIL FILTER'),
  ('OFL-010', 'ITM0010', 'VIC Oil Filter C-110 (C1111 / 1512-S)', 'VIC', 'Oil Filters', 'Engine Oil Filter', 'SC-508A', '1 pc', 'pc', false, 1402.00, 1750.00, NULL, 0.000, 3.000, 'active', 'TOYOTA (COROLLA, VITZ, PASSO, STARLET, PREMIO, ALLION); SUZUKI CAR', 'OIL FILTER'),
  ('OFL-011', 'ITM0011', 'SAKURA Oil Filter C-1109', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-1139', '1 pc', 'pc', false, 930.00, 1250.00, NULL, 0.000, 3.000, 'active', 'TOYOTA (COROLLA, VITZ, PASSO, STARLET, PREMIO, ALLION); SUZUKI; DAIHATSU', 'OIL FILTER'),
  ('OFL-012', 'ITM0012', 'SAKURA Oil Filter C-1204', 'SAKURA', 'Oil Filters', 'Engine Oil Filter', 'SC-932', '1 pc', 'pc', false, 918.00, 1250.00, NULL, 0.000, 3.000, 'active', 'HONDA (EG, EK, ES, FD, FIT, GRACE, VEZEL, HR-V, CR-V, CITY, FREED, SHUTTLE)', 'OIL FILTER'),
  ('OFL-013', 'ITM0013', 'DIMO Oil Filter DIMO BATTA', 'DIMO', 'Oil Filters', 'Engine Oil Filter', 'DMTA099905', '1 pc', 'pc', false, 550.00, 680.00, NULL, 0.000, 3.000, 'active', 'DIMO BATTA', 'OIL FILTER'),
  ('OFL-014', 'ITM0014', 'VAROK Oil Filter VAROK BIKE', 'VAROK', 'Oil Filters', 'Motorcycle Oil Filter', 'DD81', '1 pc', 'pc', false, 140.00, 190.00, NULL, 0.000, 3.000, 'active', 'BAJAJ', 'OIL FILTER')
ON CONFLICT (sku) DO UPDATE SET
  legacy_code = EXCLUDED.legacy_code,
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
  reorder_level = EXCLUDED.reorder_level,
  pricing_status = EXCLUDED.pricing_status,
  remarks = EXCLUDED.remarks,
  source_sheet = EXCLUDED.source_sheet,
  is_active = true;

-- Verify inserted Oil Filters
SELECT sku, name, brand, viscosity_grade AS oem_cross, purchase_price, selling_price, reorder_level
FROM public.products
WHERE category = 'Oil Filters'
ORDER BY sku;
