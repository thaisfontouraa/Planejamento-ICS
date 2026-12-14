INSERT OR IGNORE INTO catalog_categories (name) VALUES ('Eletrodomésticos');
--> statement-breakpoint
UPDATE suppliers
SET details = json_set(
  details,
  '$.categories', json((
    SELECT json_group_array(category)
    FROM (
      SELECT value AS category FROM json_each(suppliers.details, '$.categories')
      UNION
      SELECT 'Eletrodomésticos'
      UNION
      SELECT 'Materiais de construção'
    )
  )),
  '$.products', (
    SELECT group_concat(product, ', ')
    FROM (
      SELECT trim(coalesce(json_extract(suppliers.details, '$.products'), '')) AS product
      UNION ALL SELECT 'micro-ondas' WHERE instr(lower(coalesce(json_extract(suppliers.details, '$.products'), '')), 'micro-ondas') = 0
      UNION ALL SELECT 'aquecedores' WHERE instr(lower(coalesce(json_extract(suppliers.details, '$.products'), '')), 'aquecedor') = 0
      UNION ALL SELECT 'drywall' WHERE instr(lower(coalesce(json_extract(suppliers.details, '$.products'), '')), 'drywall') = 0
    )
    WHERE product <> ''
  )
)
WHERE lower(trim(name)) = 'jls' OR lower(trim(name)) LIKE 'jls %';
