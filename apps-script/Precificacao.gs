/**
 * REEDIFICAR — Precificação
 *
 * Controle de custos e preços dos kits do ministério, no lugar da planilha
 * "Precificacao_Kits_Chamados_para_Reedificar".
 * - Itens: cada produto aparece UMA vez, com o custo unitário e o fornecedor.
 * - Kits: preço de venda, margem desejada, quais itens entram (e quantos)
 *   e as despesas extras (valor fixo e/ou taxa sobre a venda).
 * O cálculo (custo, resultado, margem e preço sugerido) é feito aqui no servidor.
 * Somente a administradora acessa (lista SO_ADMIN_ em Seguranca.gs).
 */

const CAMPOS_ITEM_PRECO_ = ['Nome', 'Categoria', 'CustoUnitario', 'Fornecedor', 'CotadoEm', 'Observacoes'];
const CAMPOS_KIT_PRECO_ = ['Nome', 'Subtitulo', 'PrecoVenda', 'MargemAlvo', 'Ordem', 'Situacao', 'Composicao', 'Despesas', 'Observacoes'];
const SITUACOES_KIT_ = ['Ativo', 'Rascunho', 'Arquivado'];

function numPreco_(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).replace(/R\$|\s/g, '');
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isFinite(n) ? n : 0;
}
const r2_ = function (n) { return Math.round(n * 100) / 100; };

function jsonLista_(v) {
  if (Array.isArray(v)) return v;
  try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; }
}

function itemPrecoObj_(r) {
  return {
    id: String(r['ID']), nome: String(r['Nome'] || ''), categoria: String(r['Categoria'] || ''),
    custo: numPreco_(r['CustoUnitario']), fornecedor: String(r['Fornecedor'] || ''),
    cotadoEm: r['CotadoEm'] instanceof Date ? Utilities.formatDate(r['CotadoEm'], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r['CotadoEm'] || ''),
    observacoes: String(r['Observacoes'] || '')
  };
}

/** Calcula custo, resultado, margem e preço sugerido de um kit. */
function calcularKit_(k, itensPorId) {
  const comp = jsonLista_(k['Composicao']).map(function (c) {
    const it = itensPorId[String(c.itemId)];
    const qtd = numPreco_(c.qtd);
    return { itemId: String(c.itemId), qtd: qtd, nome: it ? it.nome : '(item removido)', custo: it ? it.custo : 0, total: r2_((it ? it.custo : 0) * qtd), existe: !!it };
  }).filter(function (c) { return c.qtd > 0; });
  const desp = jsonLista_(k['Despesas']).map(function (d) {
    return { nome: String(d.nome || ''), valor: numPreco_(d.valor), taxa: numPreco_(d.taxa) };
  }).filter(function (d) { return d.nome || d.valor || d.taxa; });
  const preco = numPreco_(k['PrecoVenda']);
  const margemAlvo = k['MargemAlvo'] === '' || k['MargemAlvo'] === undefined ? 40 : numPreco_(k['MargemAlvo']);
  const custoProdutos = r2_(comp.reduce(function (s, c) { return s + c.total; }, 0));
  const fixas = r2_(desp.reduce(function (s, d) { return s + d.valor; }, 0));
  const taxaPct = desp.reduce(function (s, d) { return s + d.taxa; }, 0);
  const taxas = r2_(preco * taxaPct / 100);
  const custoTotal = r2_(custoProdutos + fixas + taxas);
  const resultado = r2_(preco - custoTotal);
  const margem = preco > 0 ? Math.round(resultado / preco * 1000) / 10 : 0;
  const den = 1 - (taxaPct + margemAlvo) / 100;
  const bruto = den > 0 ? (custoProdutos + fixas) / den : null;
  const semCusto = comp.filter(function (c) { return c.existe && !c.custo; }).length;
  return {
    id: String(k['ID']), nome: String(k['Nome'] || ''), subtitulo: String(k['Subtitulo'] || ''),
    situacao: String(k['Situacao'] || 'Ativo'), ordem: numPreco_(k['Ordem']), observacoes: String(k['Observacoes'] || ''),
    preco: preco, margemAlvo: margemAlvo, composicao: comp, despesas: desp,
    custoProdutos: custoProdutos, despesasFixas: fixas, taxaPct: taxaPct, taxas: taxas,
    custoTotal: custoTotal, resultado: resultado, margem: margem,
    // preço que dá a margem desejada, arredondado para cima em ,90
    precoSugerido: bruto === null ? null : (bruto <= 0 ? 0 : r2_(Math.ceil(bruto + 0.1) - 0.1)),
    itensSemCusto: semCusto
  };
}

/** Tudo da precificação de uma vez: itens (com onde são usados) e kits calculados. */
function obterPrecificacao() {
  exigirSessao_();
  const itens = vivos_('preco_itens').map(itemPrecoObj_).sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR'); });
  const porId = {};
  itens.forEach(function (i) { porId[i.id] = i; i.kits = []; });
  const kits = vivos_('preco_kits').map(function (k) { return calcularKit_(k, porId); })
    .sort(function (a, b) { return a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'); });
  kits.forEach(function (k) { k.composicao.forEach(function (c) { if (porId[c.itemId]) porId[c.itemId].kits.push(k.nome + (c.qtd !== 1 ? ' (' + c.qtd + ')' : '')); }); });
  return { itens: itens, kits: kits };
}

function salvarItemPreco(d) {
  exigirSessao_();
  d = Object.assign({}, d || {});
  if (!d.ID || d['Nome'] !== undefined) {
    d['Nome'] = String(d['Nome'] || '').trim();
    if (!d['Nome']) throw new Error('Dê um nome para o item.');
  }
  if (d['CustoUnitario'] !== undefined) {
    const c = numPreco_(d['CustoUnitario']);
    if (c < 0) throw new Error('O custo não pode ser negativo.');
    d['CustoUnitario'] = r2_(c);
  }
  if (d['CotadoEm'] && !/^\d{4}-\d{2}-\d{2}$/.test(String(d['CotadoEm']))) throw new Error('Data da cotação inválida.');
  return itemPrecoObj_(gravarForm_('preco_itens', d, CAMPOS_ITEM_PRECO_));
}

function excluirItemPreco(id) {
  exigirSessao_();
  const usado = vivos_('preco_kits').filter(function (k) {
    return jsonLista_(k['Composicao']).some(function (c) { return String(c.itemId) === String(id) && numPreco_(c.qtd) > 0; });
  }).map(function (k) { return k['Nome']; });
  if (usado.length) throw new Error('Este item está nos kits: ' + usado.join(', ') + '. Tire o item desses kits antes de excluir.');
  return excluirForm_('preco_itens', id);
}

function salvarKitPreco(d) {
  exigirSessao_();
  d = Object.assign({}, d || {});
  if (!d.ID || d['Nome'] !== undefined) {
    d['Nome'] = String(d['Nome'] || '').trim();
    if (!d['Nome']) throw new Error('Dê um nome para o kit.');
  }
  if (d['PrecoVenda'] !== undefined) {
    const p = numPreco_(d['PrecoVenda']);
    if (p < 0) throw new Error('O preço não pode ser negativo.');
    d['PrecoVenda'] = r2_(p);
  }
  if (d['MargemAlvo'] !== undefined) {
    const m = numPreco_(d['MargemAlvo']);
    if (m < 0 || m >= 100) throw new Error('A margem desejada deve ficar entre 0% e 99%.');
    d['MargemAlvo'] = m;
  }
  if (d['Situacao'] !== undefined && SITUACOES_KIT_.indexOf(d['Situacao']) === -1) throw new Error('Situação inválida.');
  if (d['Composicao'] !== undefined) {
    const ids = {};
    vivos_('preco_itens').forEach(function (i) { ids[String(i['ID'])] = 1; });
    const vistos = {};
    d['Composicao'] = jsonLista_(d['Composicao']).map(function (c) {
      return { itemId: String(c.itemId || ''), qtd: numPreco_(c.qtd) };
    }).filter(function (c) {
      if (!(c.qtd > 0)) return false;
      if (!ids[c.itemId]) throw new Error('Um dos itens do kit não existe mais. Atualize a página.');
      if (c.qtd > 1000) throw new Error('Quantidade alta demais.');
      if (vistos[c.itemId]) return false;
      vistos[c.itemId] = 1; return true;
    });
  }
  if (d['Despesas'] !== undefined) {
    d['Despesas'] = jsonLista_(d['Despesas']).map(function (x) {
      const o = { nome: String(x.nome || '').trim().slice(0, 80), valor: r2_(numPreco_(x.valor)), taxa: numPreco_(x.taxa) };
      if (o.valor < 0 || o.taxa < 0 || o.taxa >= 100) throw new Error('Valores das despesas inválidos.');
      return o;
    }).filter(function (x) { return x.nome || x.valor || x.taxa; }).slice(0, 30);
  }
  const r = gravarForm_('preco_kits', d, CAMPOS_KIT_PRECO_);
  const porId = {};
  vivos_('preco_itens').map(itemPrecoObj_).forEach(function (i) { porId[i.id] = i; });
  return calcularKit_(r, porId);
}

function excluirKitPreco(id) {
  exigirSessao_();
  return excluirForm_('preco_kits', id);
}

/**
 * Monta a precificação inicial a partir da planilha de kits (custos zerados para preencher)
 * e dos kits como estão no site. Só roda com a precificação vazia.
 */
function criarPrecificacaoInicial() {
  exigirSessao_();
  if (vivos_('preco_itens').length || vivos_('preco_kits').length) throw new Error('A precificação já tem itens. Edite os existentes.');
  const nomes = ['Caderno de anotações com a logo', 'Caneta azul-marinho e dourada', 'Marcador de página com desenho de muro', 'Cartão de boas-vindas',
    'Livro Chamados para Reedificar', 'Ecobag azul-marinho com a logo', 'Pulseira azul com a logo', 'Pulseira azul com Neemias 2:18',
    'Copo térmico personalizado', 'Caixa presente personalizada', 'Camiseta oficial do ministério'];
  const id = {};
  nomes.forEach(function (n) { id[n] = salvarItemPreco({ 'Nome': n, CustoUnitario: 0, 'Observacoes': 'Preencher com cotação do fornecedor' }).id; });
  const c = function (lista) { return lista.map(function (n) { return { itemId: id[n], qtd: 1 }; }); };
  const desp = [{ nome: 'Embalagem externa', valor: 0, taxa: 0 }, { nome: 'Frete de entrada rateado', valor: 0, taxa: 0 },
    { nome: 'Personalização / montagem', valor: 0, taxa: 0 }, { nome: 'Taxa do cartão / plataforma', valor: 0, taxa: 0 }];
  const essencial = nomes.slice(0, 4);
  const completo = ['Livro Chamados para Reedificar', 'Ecobag azul-marinho com a logo', 'Caderno de anotações com a logo', 'Caneta azul-marinho e dourada',
    'Marcador de página com desenho de muro', 'Pulseira azul com a logo', 'Pulseira azul com Neemias 2:18', 'Copo térmico personalizado'];
  const especial = completo.concat(['Caixa presente personalizada', 'Camiseta oficial do ministério']);
  [['Kit Essencial', 'Primeiro contato', 99.9, essencial], ['Kit Completo', 'Experiência completa', 219.9, completo], ['Kit Especial', 'Edição premium', 369.9, especial]]
    .forEach(function (k, i) {
      salvarKitPreco({ 'Nome': k[0], 'Subtitulo': k[1], PrecoVenda: k[2], MargemAlvo: 40, Ordem: i + 1, 'Situacao': 'Ativo', Composicao: c(k[3]), Despesas: desp });
    });
  return obterPrecificacao();
}
