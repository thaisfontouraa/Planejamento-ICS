UPDATE suppliers
SET details = json_set(details, '$.categories', (
  SELECT json_group_array(category)
  FROM (
    SELECT DISTINCT CASE value
      WHEN 'Equipamentos' THEN 'EQUIPAMENTOS TI'
      ELSE value END AS category
    FROM json_each(suppliers.details, '$.categories')
  )
))
WHERE EXISTS (
  SELECT 1 FROM json_each(suppliers.details, '$.categories')
  WHERE value = 'Equipamentos'
);
