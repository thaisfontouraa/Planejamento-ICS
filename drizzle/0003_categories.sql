CREATE TABLE catalog_categories (name TEXT PRIMARY KEY NOT NULL);
--> statement-breakpoint
INSERT INTO catalog_categories (name) VALUES ('Medicamentos'), ('Material médico'), ('Materiais de construção'), ('Materiais elétricos'), ('Equipamentos TI'), ('Serviços');
--> statement-breakpoint
UPDATE suppliers
SET details = json_set(details, '$.categories', json(json_extract(details, '$.categories')))
WHERE json_type(details, '$.categories') = 'text'
  AND json_valid(json_extract(details, '$.categories'))
  AND json_type(json_extract(details, '$.categories')) = 'array';
--> statement-breakpoint
UPDATE suppliers
SET details = json_set(details, '$.categories', json((
  SELECT json_group_array(category) FROM (
    SELECT DISTINCT CASE
      WHEN value IN ('Equipamentos', 'EQUIPAMENTOS TI') THEN 'Equipamentos TI'
      WHEN value = 'Materiais médico-hospitalares' THEN 'Material médico'
      ELSE value END AS category
    FROM json_each(suppliers.details, '$.categories')
  )
)))
WHERE EXISTS (
  SELECT 1 FROM json_each(suppliers.details, '$.categories') WHERE value IN ('Equipamentos', 'EQUIPAMENTOS TI', 'Materiais médico-hospitalares')
);
