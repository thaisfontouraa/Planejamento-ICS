UPDATE suppliers
SET details = json_set(details, '$.categories', (
  SELECT json_group_array(category)
  FROM (
    SELECT DISTINCT CASE value
      WHEN 'Materiais médico-hospitalares' THEN 'Material médico'
      ELSE value END AS category
    FROM json_each(suppliers.details, '$.categories')
  )
))
WHERE EXISTS (
  SELECT 1 FROM json_each(suppliers.details, '$.categories')
  WHERE value = 'Materiais médico-hospitalares'
);
