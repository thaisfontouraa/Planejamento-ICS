const limits = {name:150, products:400, cnpj:30, city:100, contact:120, phone:30, email:200, notes:1500};
const json = (data, status = 200) => Response.json(data, {status, headers:{'Cache-Control':'no-store'}});
const error = (message, status) => json({error:message}, status);

function validate(data) {
  if (!data || typeof data !== 'object') return null;
  const record = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = data[key] ?? '';
    if (typeof value !== 'string' || value.trim().length > limit) return null;
    record[key] = value.trim();
  }
  if (!record.name || (record.email && !/^[^\s@]+@[^\s@]+$/.test(record.email))) return null;
  const categories = data.categories;
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > 30 ||
    categories.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 80)) return null;
  record.categories = categories.map(value => value.trim());
  return record;
}

async function api(request, env, id) {
  if (request.method === 'GET' && !id) {
    const {results} = await env.DB.prepare('SELECT id, details FROM suppliers ORDER BY name COLLATE NOCASE').all();
    return json(results.map(row => ({...JSON.parse(row.details), id:row.id})));
  }
  if (request.headers.get('Origin') !== new URL(request.url).origin) return error('Origem da solicitação inválida.', 403);
  if (request.method === 'DELETE' && id) {
    const result = await env.DB.prepare('DELETE FROM suppliers WHERE id = ?').bind(id).run();
    return result.meta.changes ? new Response(null, {status:204}) : error('Fornecedor não encontrado.', 404);
  }
  if ((request.method === 'POST' && !id) || (request.method === 'PUT' && id)) {
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return error('Envie os dados em formato JSON.', 415);
    const record = validate(await request.json().catch(() => null));
    if (!record) return error('Revise o nome, as categorias e os dados do fornecedor.', 400);
    const updatedAt = new Date().toISOString();
    const details = JSON.stringify(record);
    if (id) {
      const result = await env.DB.prepare('UPDATE suppliers SET name = ?, details = ?, updated_at = ? WHERE id = ?')
        .bind(record.name, details, updatedAt, id).run();
      return result.meta.changes ? json({...record, id}) : error('Fornecedor não encontrado.', 404);
    }
    const newId = crypto.randomUUID();
    await env.DB.prepare('INSERT INTO suppliers (id, name, details, updated_at) VALUES (?, ?, ?, ?)')
      .bind(newId, record.name, details, updatedAt).run();
    return json({...record, id:newId}, 201);
  }
  return error('Operação indisponível.', 405);
}

const categoryKey = name => name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

async function categoryApi(request, env) {
  if (request.method === 'GET') {
    const {results} = await env.DB.prepare('SELECT name FROM catalog_categories ORDER BY name').all();
    return json(results.map(row => row.name));
  }
  if (request.method !== 'PUT') return error('Operação indisponível.', 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return error('Origem da solicitação inválida.', 403);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return error('Envie os dados em formato JSON.', 415);
  const data = await request.json().catch(() => null);
  const current = typeof data?.current === 'string' ? data.current.trim() : '';
  const name = typeof data?.name === 'string' ? data.name.trim() : '';
  if (!current || !name || current.length > 80 || name.length > 80) return error('Informe um nome de até 80 caracteres.', 400);
  const {results} = await env.DB.prepare(`
    SELECT name FROM catalog_categories
    UNION
    SELECT category.value AS name FROM suppliers, json_each(suppliers.details, '$.categories') AS category
  `).all();
  const currentKey = categoryKey(current);
  const nameKey = categoryKey(name);
  const matching = results.filter(row => categoryKey(row.name) === currentKey).map(row => row.name);
  if (!matching.length) return error('Categoria não encontrada. Atualize a página e tente novamente.', 404);
  if (currentKey !== nameKey && results.some(row => categoryKey(row.name) === nameKey)) {
    return error('Já existe uma categoria com esse nome.', 409);
  }
  const names = JSON.stringify(matching);
  await env.DB.batch([
    env.DB.prepare(`
      UPDATE suppliers
      SET details = json_set(details, '$.categories', json((
        SELECT json_group_array(category) FROM (
          SELECT DISTINCT CASE WHEN value IN (SELECT value FROM json_each(?1)) THEN ?2 ELSE value END AS category
          FROM json_each(suppliers.details, '$.categories')
        )
      )))
      WHERE EXISTS (
        SELECT 1 FROM json_each(suppliers.details, '$.categories')
        WHERE value IN (SELECT value FROM json_each(?1))
      )
    `).bind(names, name),
    env.DB.prepare('UPDATE catalog_categories SET name = ?2 WHERE name IN (SELECT value FROM json_each(?1))')
      .bind(names, name)
  ]);
  return json({name});
}

async function canEdit(request, env) {
  const supplied = request.headers.get('X-ICS-Editor-Key');
  if (!env.EDITOR_KEY || env.EDITOR_KEY.length < 24 || !supplied || supplied.length > 256) return false;
  const encoder = new TextEncoder();
  const digest = value => crypto.subtle.digest('SHA-256', encoder.encode(value));
  const [given, expected] = await Promise.all([digest(supplied), digest(env.EDITOR_KEY)]);
  return crypto.subtle.timingSafeEqual(given, expected);
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const route = path.match(/^\/api\/fornecedores(?:\/([a-f0-9-]{36}))?$/);
    if (route || path === '/api/categorias') {
      try {
        if (request.method !== 'GET' && !await canEdit(request, env)) {
          return error('A edição exige a chave da equipe.', 401);
        }
        return await (route ? api(request, env, route[1]) : categoryApi(request, env));
      } catch (exception) {
        console.error('Falha ao consultar ou atualizar fornecedores', exception.message);
        return error('Não foi possível acessar os cadastros. Tente novamente.', 500);
      }
    }
    const response = await env.ASSETS.fetch(request);
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'");
    return new Response(response.body, {status:response.status, headers});
  }
};
