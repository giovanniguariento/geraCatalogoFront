const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '');
const KEY = import.meta.env.VITE_API_KEY || '';
const TOKEN_KEY = 'boreal_token';

export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } }
export function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} }

async function req(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (KEY) headers['x-api-key'] = KEY;
  const tk = getToken();
  if (tk) headers['Authorization'] = 'Bearer ' + tk;
  const r = await fetch(BASE + '/api' + path, { ...opts, headers });
  if (r.status === 401) {
    // sessão expirada/ inválida: derruba o login e recarrega
    setToken('');
    if (!path.startsWith('/auth/login')) { window.dispatchEvent(new Event('boreal-logout')); }
    let msg = 'Sessão expirada. Faça login novamente.';
    try { const j = await r.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  if (!r.ok) {
    let msg = 'Erro ' + r.status;
    try { const j = await r.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  if (r.status === 204) return null;
  return r.json();
}

export const api = {
  base: BASE,
  // Auth
  authLogin: (email, senha) => req('/auth/login', { method: 'POST', body: JSON.stringify({ email, senha }) }),
  authMe: () => req('/auth/me'),
  usersList: () => req('/auth/users'),
  userCreate: (data) => req('/auth/users', { method: 'POST', body: JSON.stringify(data) }),
  userUpdate: (id, data) => req('/auth/users/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  userDelete: (id) => req('/auth/users/' + id, { method: 'DELETE' }),
  listCatalogs: () => req('/catalogs'),
  getCatalog: (id) => req('/catalogs/' + id),
  createCatalog: () => req('/catalogs', { method: 'POST', body: '{}' }),
  updateCatalog: (id, data) => req('/catalogs/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCatalog: (id) => req('/catalogs/' + id, { method: 'DELETE' }),
  duplicateCatalog: (id) => req('/catalogs/' + id + '/duplicate', { method: 'POST', body: '{}' }),
  addPage: (id, data) => req('/catalogs/' + id + '/pages', { method: 'POST', body: JSON.stringify(data) }),
  updatePage: (id, data) => req('/pages/' + id, { method: 'PUT', body: JSON.stringify(data) }),
  deletePage: (id) => req('/pages/' + id, { method: 'DELETE' }),
  reorder: (id, order) => req('/catalogs/' + id + '/reorder', { method: 'PUT', body: JSON.stringify({ order }) }),
  // Bling (opcional)
  blingStatus: () => req('/bling/status'),
  blingSearch: (q) => req('/bling/produtos?q=' + encodeURIComponent(q)),
  blingProdutoPorSku: (sku) => req('/bling/produto-por-sku?sku=' + encodeURIComponent(sku)),
  blingProduct: (id) => req('/bling/produtos/' + encodeURIComponent(id)),
  // OAuth é navegação de página inteira (fora de /api); volta pro app via ?bling=
  blingConnectUrl: () => BASE + '/bling/connect?return=' +
    encodeURIComponent(window.location.origin + window.location.pathname),
  blingReportStart: (ano, mes, fornecedor) =>
    req('/bling/relatorio/peso-fornecedor/iniciar?ano=' + ano + '&mes=' + mes + '&fornecedor=' + encodeURIComponent(fornecedor)),
  blingReportStatus: (jobId) =>
    req('/bling/relatorio/peso-fornecedor/status?jobId=' + encodeURIComponent(jobId)),
  // Fila de impressão
  blingFila: () => req('/bling/fila'),
  blingFilaAtualizar: () => req('/bling/fila/atualizar', { method: 'POST', body: '{}' }),
  blingFilaImpresso: (sku, printed) => req('/bling/fila/impresso', { method: 'POST', body: JSON.stringify({ sku, printed }) }),
  blingFilaConcluir: (sku) => req('/bling/fila/concluir', { method: 'POST', body: JSON.stringify({ sku }) }),
  blingEstoque: () => req('/bling/estoque'),
  blingEstoqueSet: ({ sku, productName, stock }) => req('/bling/estoque', { method: 'POST', body: JSON.stringify({ sku, productName, stock }) }),
  blingEstoqueRemover: (sku) => req('/bling/estoque/remover', { method: 'POST', body: JSON.stringify({ sku }) }),
  blingFilaManual: (form) => req('/bling/fila/manual', { method: 'POST', body: JSON.stringify(form) }),
  blingFilaRemover: (sku) => req('/bling/fila/remover', { method: 'POST', body: JSON.stringify({ sku }) }),
  blingFilaImportar: (queue, processed) => req('/bling/fila/importar', { method: 'POST', body: JSON.stringify({ queue, processed }) }),
  blingFilaSituacoes: () => req('/bling/fila/situacoes'),
  blingFilaSituacoesSet: (ids) => req('/bling/fila/situacoes', { method: 'POST', body: JSON.stringify({ ids }) }),
  // Estoque de filamentos
  blingFilamentos: () => req('/bling/filamentos'),
  blingFilamentoAdd: (id) => req('/bling/filamentos', { method: 'POST', body: JSON.stringify({ id }) }),
  blingFilamentoRemover: (id) => req('/bling/filamentos/remover', { method: 'POST', body: JSON.stringify({ id }) }),
  blingFilamentoEntrada: ({ id, quantidade, custo, obs }) => req('/bling/filamentos/entrada', { method: 'POST', body: JSON.stringify({ id, quantidade, custo, obs }) }),
  blingFilamentoBalanco: ({ id, quantidade, obs }) => req('/bling/filamentos/balanco', { method: 'POST', body: JSON.stringify({ id, quantidade, obs }) }),
  blingFilamentoBipar: (codigo, quantidade) => req('/bling/filamentos/bipar', { method: 'POST', body: JSON.stringify({ codigo, quantidade }) }),
  blingFilamentoBiparDesfazer: (id, quantidade) => req('/bling/filamentos/bipar/desfazer', { method: 'POST', body: JSON.stringify({ id, quantidade }) }),
  blingFilamentoBiparVincular: (id, codigo, quantidade) => req('/bling/filamentos/bipar/vincular', { method: 'POST', body: JSON.stringify({ id, codigo, quantidade }) }),
  blingFilamentoOrdenar: (ids) => req('/bling/filamentos/ordenar', { method: 'POST', body: JSON.stringify({ ids }) }),
  blingFilamentoOrdemPdf: async (itens) => {
    const headers = { 'Content-Type': 'application/json' };
    if (KEY) headers['x-api-key'] = KEY;
    const tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
    const r = await fetch(BASE + '/api/bling/filamentos/ordem/pdf', { method: 'POST', headers, body: JSON.stringify({ itens }) });
    if (r.status === 401) { setToken(''); window.dispatchEvent(new Event('boreal-logout')); throw new Error('Sessão expirada. Faça login novamente.'); }
    if (!r.ok) { let m = 'Erro ' + r.status; try { const j = await r.json(); m = j.error || m; } catch {} throw new Error(m); }
    return r.blob();
  },
  blingDepositos: () => req('/bling/depositos'),
  // Cálculo de produto
  calcConfig: () => req('/calc/config'),
  calcConfigSet: (c) => req('/calc/config', { method: 'POST', body: JSON.stringify(c) }),
  etiquetasGerar: (tamanho, itens) => req('/etiquetas/gerar', { method: 'POST', body: JSON.stringify({ tamanho, itens }) }),
  // Saldo de clientes
  clientesList: () => req('/clientes'),
  clienteGet: (id) => req('/clientes/' + id),
  clienteCriar: (d) => req('/clientes', { method: 'POST', body: JSON.stringify(d) }),
  clienteEditar: (id, d) => req('/clientes/' + id, { method: 'PUT', body: JSON.stringify(d) }),
  clienteRemover: (id) => req('/clientes/' + id, { method: 'DELETE' }),
  clienteCredito: (id, d) => req('/clientes/' + id + '/credito', { method: 'POST', body: JSON.stringify(d) }),
  clienteRetirada: (id, d) => req('/clientes/' + id + '/retirada', { method: 'POST', body: JSON.stringify(d) }),
  clienteRemoverMov: (id, movId) => req('/clientes/' + id + '/mov/' + movId + '/remover', { method: 'POST' }),
  // Indústria de filamentos
  indStatus: () => req('/industria/status'),
  indFila: () => req('/industria/fila'),
  indCores: () => req('/industria/cores'),
  indCorCriar: (d) => req('/industria/cores', { method: 'POST', body: JSON.stringify(d) }),
  indCorEditar: (id, d) => req('/industria/cores/' + id, { method: 'PUT', body: JSON.stringify(d) }),
  indCorRemover: (id) => req('/industria/cores/' + id, { method: 'DELETE' }),
  indNotas: (id) => req('/industria/cores/' + id + '/notas'),
  indEnviarNota: (id, d) => req('/industria/cores/' + id + '/notas', { method: 'POST', body: JSON.stringify(d) }),
  indResolverNota: (notaId) => req('/industria/notas/' + notaId + '/resolver', { method: 'POST' }),
  indIniciar: (corId, d) => req('/industria/producao/' + corId + '/iniciar', { method: 'POST', body: JSON.stringify(d) }),
  indFinalizar: (prodId, d) => req('/industria/producao/' + prodId + '/finalizar', { method: 'POST', body: JSON.stringify(d) }),
  indCancelar: (prodId) => req('/industria/producao/' + prodId + '/cancelar', { method: 'POST' }),
  indCapacidade: (v) => req('/industria/config/capacidade', { method: 'POST', body: JSON.stringify({ capacidade: v }) }),
  indProdutos: (q) => req('/industria/produtos?q=' + encodeURIComponent(q)),
  indConnectUrl: () => BASE + '/bling-industria/connect?return=' + encodeURIComponent(window.location.origin + window.location.pathname),
  // 3º Bling (LGG)
  lggStatus: () => req('/lgg/status'),
  lggConnectUrl: () => BASE + '/bling-lgg/connect?return=' + encodeURIComponent(window.location.origin + window.location.pathname),
  // Logística de Filamentos (3 contas) — busca em segundo plano
  logisticaIniciar: (force) => req('/logistica/iniciar' + (force ? '?force=1' : '')),
  logisticaStatus: (jobId) => req('/logistica/status?jobId=' + encodeURIComponent(jobId)),
  logisticaConcluir: (payload) => req('/logistica/concluir', { method: 'POST', body: JSON.stringify(payload) }),
  logisticaDesfazer: (payload) => req('/logistica/desfazer', { method: 'POST', body: JSON.stringify(payload) }),
  logisticaCores: () => req('/logistica/cores'),
  logisticaCorAdd: (nome) => req('/logistica/cores', { method: 'POST', body: JSON.stringify({ nome }) }),
  logisticaCorRemover: (nome) => req('/logistica/cores/remover', { method: 'POST', body: JSON.stringify({ nome }) }),
  logisticaSituacoes: () => req('/logistica/situacoes'),
  logisticaAtendidas: (dias, force) => req('/logistica/atendidas?dias=' + (dias || 15) + (force ? '&force=1' : '')),
  logisticaExpedicaoPdf: async (conta, id, tipo) => {
    const headers = {};
    if (KEY) headers['x-api-key'] = KEY;
    const tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
    const r = await fetch(BASE + '/api/logistica/expedicao/pdf?conta=' + encodeURIComponent(conta) + '&id=' + encodeURIComponent(id) + '&tipo=' + encodeURIComponent(tipo), { headers });
    if (r.status === 401) { setToken(''); window.dispatchEvent(new Event('boreal-logout')); throw new Error('Sessão expirada. Faça login novamente.'); }
    if (!r.ok) { let m = 'Erro ' + r.status; try { const j = await r.json(); m = j.error || m; } catch {} throw new Error(m); }
    return r.blob();
  },
  logisticaExpedicaoDiag: (conta, id) => req('/logistica/expedicao/diag?conta=' + encodeURIComponent(conta) + '&id=' + encodeURIComponent(id)),
  logisticaNotaLink: (conta, id) => req('/logistica/expedicao/nota-link?conta=' + encodeURIComponent(conta) + '&id=' + encodeURIComponent(id)),
  // CNAB Itaú
  cnabPagador: () => req('/cnab/pagador'),
  cnabPagadorSet: (p) => req('/cnab/pagador', { method: 'POST', body: JSON.stringify(p) }),
  cnabDecodificar: (linhas) => req('/cnab/decodificar', { method: 'POST', body: JSON.stringify({ linhas }) }),
  cnabGerar: (itens) => req('/cnab/gerar', { method: 'POST', body: JSON.stringify({ itens }) }),
  // Conversor ZPL -> PDF
  zplCount: (zpl) => req('/zpl/contar', { method: 'POST', body: JSON.stringify({ zpl }) }),
  zplConvert: async ({ zpl, dpmm, width, height, rotation }) => {
    const headers = { 'Content-Type': 'application/json' };
    if (KEY) headers['x-api-key'] = KEY;
    const tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
    const r = await fetch(BASE + '/api/zpl/converter', {
      method: 'POST', headers, body: JSON.stringify({ zpl, dpmm, width, height, rotation }),
    });
    if (r.status === 401) { setToken(''); window.dispatchEvent(new Event('boreal-logout')); throw new Error('Sessão expirada. Faça login novamente.'); }
    if (!r.ok) { let m = 'Erro ' + r.status; try { const j = await r.json(); m = j.error || m; } catch {} throw new Error(m); }
    return { blob: await r.blob(), count: r.headers.get('X-Label-Count') };
  },
  zplPreview: async ({ zpl, dpmm, width, height, rotation, index }) => {
    const headers = { 'Content-Type': 'application/json' };
    if (KEY) headers['x-api-key'] = KEY;
    const tk = getToken(); if (tk) headers['Authorization'] = 'Bearer ' + tk;
    const r = await fetch(BASE + '/api/zpl/preview', {
      method: 'POST', headers, body: JSON.stringify({ zpl, dpmm, width, height, rotation, index }),
    });
    if (r.status === 401) { setToken(''); window.dispatchEvent(new Event('boreal-logout')); throw new Error('Sessão expirada. Faça login novamente.'); }
    if (!r.ok) { let m = 'Erro ' + r.status; try { const j = await r.json(); m = j.error || m; } catch {} throw new Error(m); }
    return { url: URL.createObjectURL(await r.blob()), total: Number(r.headers.get('X-Label-Total')) || 1, index: Number(r.headers.get('X-Label-Index')) || 0 };
  },
};
