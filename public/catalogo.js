const byId = id => document.getElementById(id);
const query = byId('query');
const cards = byId('cards');
const editor = byId('editor');
const form = byId('form');
let defaults = [];
const fields = ['name', 'products', 'cnpj', 'city', 'contact', 'phone', 'email', 'notes'];
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
const digits = value => value.replace(/\D/g, '');
const medicalTerms = [
  'material médico', 'materiais médicos', 'material médico-hospitalar',
  'materiais médico-hospitalares', 'produtos para saúde', 'produtos para a saúde',
  'produtos de saúde'
].map(normalize);

let records = [];
let selected = '';
let editing = null;
let ready = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, className) {
  const node = element('button', label, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function categories() {
  const values = [...defaults, ...records.flatMap(record => record.categories)];
  return [...new Map(values.reverse().map(value => [normalize(value), value])).values()]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  medical: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m-4 4v6m-3-3h6"/>',
  medicine: '<rect x="7" y="2" width="10" height="20" rx="5" transform="rotate(45 12 12)"/><path d="m8.5 8.5 7 7"/>',
  appliance: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.1m3.9 0h.1"/>',
  construction: '<path d="M3 17h18m-16 0v-2a7 7 0 0 1 14 0v2M10 11V8h4v3M3 17v2h18v-2"/>',
  electrical: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  computer: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  service: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18m-11 0v2h4v-2"/>',
  tag: '<path d="M3 4h8l10 10-7 7L3 10zM7 8h.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  phone: '<path d="M4 4h4l2 5-2 2a14 14 0 0 0 5 5l2-2 5 2v4c-8 2-18-8-16-16Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  edit: '<path d="m4 16 11-11 4 4L8 20H4zm9-9 4 4"/>',
  copy: '<rect x="8" y="7" width="12" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"/>'
};

const categoryIcons = {
  '': 'grid', 'medicamentos': 'medicine', 'eletrodomesticos': 'appliance',
  'materiais de construcao': 'construction', 'materiais eletricos': 'electrical',
  'equipamentos ti': 'computer', 'servicos': 'service'
};

function icon(name) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [key, value] of Object.entries({
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '1.7', 'stroke-linecap': 'round',
    'stroke-linejoin': 'round', 'aria-hidden': 'true'
  })) node.setAttribute(key, value);
  node.innerHTML = iconPaths[name];
  return node;
}

function withIcon(node, name) {
  node.prepend(icon(name));
  return node;
}

function filters() {
  const parent = byId('categories');
  const available = ['', ...categories()];
  if (!available.includes(selected)) selected = '';
  parent.replaceChildren(...available.map(category => {
    const chip = button('', () => {
      selected = category;
      for (const sibling of parent.children) sibling.setAttribute('aria-pressed', String(sibling === chip));
      render();
    });
    const total = category
      ? records.filter(record => record.categories.some(value => normalize(value) === normalize(category))).length
      : records.length;
    const count = element('span', String(total), 'category-count');
    count.setAttribute('aria-hidden', 'true');
    const key = normalize(category);
    const symbol = medicalTerms.includes(key) ? 'medical' : (Object.hasOwn(categoryIcons, key) ? categoryIcons[key] : 'tag');
    chip.append(icon(symbol), element('span', category || 'Todas', 'category-label'), count);
    chip.setAttribute('aria-pressed', String(selected === category));
    return chip;
  }));
}

function supplierCard(record) {
  const card = element('article', '', 'supplier');
  const tags = element('div', '', 'tags');
  tags.append(...record.categories.map(category => element('span', category)));
  const title = element('div', '', 'supplier-heading');
  title.append(element('h3', record.name), tags);
  card.append(title);
  if (record.products) {
    const products = element('div', '', 'supplier-products');
    products.append(element('strong', 'Produtos e serviços'), element('p', record.products));
    card.append(products);
  }
  const actions = element('div', '', 'actions');
  actions.append(withIcon(button('Ver detalhes', () => openDetails(record), 'view-details'), 'info'));
  const contacts = element('div', '', 'card-contacts');
  const phone = digits(record.phone);
  if ([10, 11, 12, 13].includes(phone.length)) {
    const link = element('a', 'WhatsApp');
    link.href = 'https://wa.me/' + (phone.length <= 11 ? '55' : '') + phone;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    contacts.append(withIcon(link, 'phone'));
  }
  if (record.email) {
    const link = element('a', 'E-mail');
    link.href = 'mailto:' + encodeURIComponent(record.email).replace('%40', '@');
    contacts.append(withIcon(link, 'mail'));
  }
  if (contacts.childElementCount) actions.append(contacts);
  actions.append(withIcon(button('Editar', () => openEditor(record), 'primary'), 'edit'));
  card.append(actions);
  return card;
}

const detailsDialog = byId('supplierDetails');
const copyStatus = byId('copyStatus');
byId('closeDetails').addEventListener('click', () => detailsDialog.close());

async function copyDetail(value, label) {
  copyStatus.textContent = '';
  try {
    await navigator.clipboard.writeText(value.textContent);
    copyStatus.textContent = label + ' copiado.';
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(value);
    selection.removeAllRanges();
    selection.addRange(range);
    copyStatus.textContent = 'Selecione Copiar no dispositivo para copiar o dado destacado.';
  }
}

function openDetails(record) {
  byId('detailsName').textContent = record.name;
  byId('detailsCategories').replaceChildren(...record.categories.map(category => element('span', category)));
  byId('detailsProducts').textContent = record.products;
  copyStatus.textContent = '';
  const rows = byId('detailsFields');
  rows.replaceChildren();
  const labels = {cnpj: 'CNPJ', email: 'E-mail', contact: 'Contato comercial', phone: 'WhatsApp', city: 'Cidade', notes: 'Observações'};
  const copyNames = {cnpj: 'CNPJ', email: 'e-mail', phone: 'telefone'};
  for (const [field, label] of Object.entries(labels)) {
    if (!record[field] && field !== 'cnpj' && field !== 'email') continue;
    const line = element('div', '', 'detail-row');
    const data = element('dd');
    const value = element('span', record[field] || 'Não informado');
    data.append(value);
    const copyName = copyNames[field];
    if (copyName && record[field]) {
      data.append(withIcon(button('Copiar ' + copyName, () => copyDetail(value, field === 'phone' ? 'Telefone' : label)), 'copy'));
    }
    line.append(element('dt', label), data);
    rows.append(line);
  }
  detailsDialog.showModal();
}

function render() {
  if (!ready) return;
  const terms = normalize(query.value).split(/\s+/).filter(Boolean);
  const filtered = records.filter(record => {
    const categoryTerms = record.categories.map(normalize);
    const aliases = categoryTerms.some(category => medicalTerms.includes(category)) ? medicalTerms : [];
    const searchable = normalize([
      record.name, record.products, record.cnpj, digits(record.cnpj), record.city, ...categoryTerms, ...aliases
    ].join(' '));
    return (!selected || record.categories.some(category => normalize(category) === normalize(selected))) &&
      terms.every(term => searchable.includes(term));
  });
  byId('count').textContent = filtered.length === 1 ? '1 fornecedor' : filtered.length + ' fornecedores';
  if (filtered.length) {
    cards.replaceChildren(...filtered.map(supplierCard));
    return;
  }
  const empty = element('div', '', 'empty');
  const hasFilters = selected || terms.length;
  empty.append(element('h2', hasFilters ? 'Nenhum fornecedor encontrado' : 'Cadastre o primeiro fornecedor'));
  empty.append(element('p', hasFilters ? 'Tente outro termo ou consulte todas as categorias.' : 'Inclua empresas que a equipe recomenda e registre o que cada uma fornece.'));
  empty.append(hasFilters
    ? button('Limpar filtros', () => { selected = ''; query.value = ''; filters(); render(); query.focus(); })
    : button('Cadastrar fornecedor', () => openEditor(), 'primary'));
  cards.replaceChildren(empty);
}

let editorKey = '';
async function request(method = 'GET', id = '', body, path = '/api/fornecedores') {
  const writing = method !== 'GET';
  if (writing && !editorKey) {
    editorKey = window.prompt('Digite a chave de edição da equipe do ICS.') || '';
    if (!editorKey) throw new Error('Alteração cancelada.');
  }
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (writing) headers['X-ICS-Editor-Key'] = editorKey;
  const response = await fetch(path + (id ? '/' + id : ''), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  if (writing && response.status === 401) editorKey = '';
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Não foi possível concluir a operação. Tente novamente.');
  }
  return response.status === 204 ? null : response.json();
}

async function refresh() {
  [records, defaults] = await Promise.all([request(), request('GET', '', undefined, '/api/categorias')]);
  byId('rename').disabled = !categories().length;
  byId('suggest').disabled = false;
  byId('outdated').disabled = !records.length;
  ready = true;
  filters();
  render();
}

function openEditor(record = null) {
  editing = record;
  form.reset();
  byId('formStatus').textContent = '';
  byId('editorTitle').textContent = record ? 'Editar fornecedor' : 'Novo fornecedor';
  byId('remove').hidden = !record;
  for (const field of fields) form.elements[field].value = record?.[field] ?? '';
  byId('formCategories').replaceChildren(...categories().map(category => {
    const label = element('label');
    const input = element('input');
    input.type = 'checkbox';
    input.name = 'category';
    input.value = category;
    input.checked = record?.categories.some(value => normalize(value) === normalize(category)) ?? false;
    label.append(input, category);
    return label;
  }));
  editor.showModal();
}

async function mutate(method, body) {
  byId('formStatus').textContent = '';
  const controls = Array.from(form.elements);
  controls.forEach(control => control.disabled = true);
  try {
    await request(method, editing?.id, body);
  } catch (error) {
    byId('formStatus').textContent = error.message;
    return;
  } finally {
    controls.forEach(control => control.disabled = false);
  }
  editor.close();
  byId('feedback').textContent = method === 'DELETE' ? 'Fornecedor excluído.' : 'Fornecedor salvo.';
  if (method === 'POST') { selected = ''; query.value = ''; }
  try {
    await refresh();
  } catch {
    byId('feedback').textContent += ' Atualize a página para ver a lista atual.';
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(form);
  const names = [...data.getAll('category'), data.get('extra').trim()].filter(Boolean);
  if (!names.length) {
    byId('formStatus').textContent = 'Selecione ou digite pelo menos uma categoria.';
    return;
  }
  const record = Object.fromEntries(fields.map(field => [field, data.get(field).trim()]));
  record.categories = [...new Map(names.map(name => [normalize(name), name])).values()];
  mutate(editing ? 'PUT' : 'POST', record);
});
editor.addEventListener('cancel', event => { if (byId('save').disabled) event.preventDefault(); });
byId('remove').addEventListener('click', () => {
  if (editing && confirm('Excluir o fornecedor “' + editing.name + '”?')) mutate('DELETE');
});
byId('add').addEventListener('click', () => openEditor());
byId('close').addEventListener('click', () => editor.close());
byId('cancel').addEventListener('click', () => editor.close());
query.addEventListener('input', render);

async function start() {
  byId('add').disabled = true;
  byId('feedback').textContent = 'Carregando fornecedores…';
  try {
    await refresh();
    byId('feedback').textContent = '';
    byId('add').disabled = false;
  } catch {
    byId('feedback').replaceChildren('Não foi possível carregar o catálogo. ', button('Tentar novamente', start));
  }
}

const categoryEditor = byId('categoryEditor');
const categoryCurrent = byId('categoryCurrent');
const categoryName = byId('categoryName');
const categorySave = byId('categorySave');
const categoryCancel = byId('categoryCancel');
const categoryStatus = byId('categoryStatus');

byId('rename').addEventListener('click', () => {
  categoryCurrent.replaceChildren(...categories().map(name => new Option(name, name)));
  if (selected) categoryCurrent.value = selected;
  categoryName.value = categoryCurrent.value;
  categoryStatus.textContent = '';
  categoryEditor.showModal();
});
categoryCurrent.addEventListener('change', () => { categoryName.value = categoryCurrent.value; });
categoryCancel.addEventListener('click', () => categoryEditor.close());
categoryEditor.addEventListener('cancel', event => { if (categorySave.disabled) event.preventDefault(); });
byId('categoryForm').addEventListener('submit', async event => {
  event.preventDefault();
  const current = categoryCurrent.value;
  const name = categoryName.value.trim();
  categoryStatus.textContent = '';
  if (!name) {
    categoryStatus.textContent = 'Digite o novo nome da categoria.';
    return;
  }
  const controls = [categoryCurrent, categoryName, categorySave, categoryCancel];
  controls.forEach(control => control.disabled = true);
  try {
    await request('PUT', '', {current, name}, '/api/categorias');
  } catch (error) {
    categoryStatus.textContent = error.message;
    return;
  } finally {
    controls.forEach(control => control.disabled = false);
  }
  categoryEditor.close();
  if (selected === current) selected = name;
  byId('feedback').textContent = 'Categoria renomeada.';
  try {
    await refresh();
  } catch {
    byId('feedback').textContent += ' Atualize a página para ver o novo nome.';
  }
});

const outdatedEditor = byId('outdatedEditor');
const outdatedSupplier = byId('outdatedSupplier');

byId('suggest').addEventListener('click', () => {
  openEditor();
  byId('editorTitle').textContent = 'Sugerir fornecedor';
});
byId('outdated').addEventListener('click', () => {
  outdatedSupplier.replaceChildren(...records.map(record => new Option(record.name, record.id)));
  outdatedEditor.showModal();
});
byId('outdatedCancel').addEventListener('click', () => outdatedEditor.close());
byId('outdatedForm').addEventListener('submit', event => {
  event.preventDefault();
  const record = records.find(supplier => supplier.id === outdatedSupplier.value);
  if (!record) return;
  outdatedEditor.close();
  openEditor(record);
});

start();
