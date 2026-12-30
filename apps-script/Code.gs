/**
 * REEDIFICAR — Backend principal (Google Apps Script)
 * Versão 1.0
 *
 * Arquivos do projeto:
 *   Code.gs          → configuração, abertura do app, painel, agenda, configurações
 *   Db.gs            → esquema da planilha, CRUD genérico, versões, vínculos, busca, lixeira
 *   Biblia.gs        → Bíblia (NVI via YouVersion / Bíblia Livre), marcações, coleções, leitura
 *   IA.gs            → Gemini: sugestões com aprovação e busca por significado
 *   Compartilhar.gs  → links de compartilhamento e exportação (Doc, PDF, DOCX)
 *   Backup.gs        → backup, teste de backup e restauração
 *   Comentarios.gs   → Palavra dos mestres (Wesley, Spurgeon) e citações da usuária
 *   Index.html + Estilos.html + App.html + Modulos.html + BibliaUI.html → interface
 *
 * Regras: nunca cria planilha nova se a configurada não abrir; o esquema só ACRESCENTA
 * abas/colunas; nada é apagado de verdade (lixeira com ExcluidoEm); colunas são lidas pelo nome.
 */

const APP_NAME = 'Chamados para Reedificar';
const APP_VERSION = '1.10';
const SHEET_NAME = 'Reedificar - Dados'; // nome só na criação; depois a planilha é achada pelo ID (pode renomear à vontade)

// Planilha de dados oficial.
const DATABASE_ID_FIXO = '1gEX3AHaZSkn-leSSWcVpW_WoXKjzA7I1RmgUE4BCG0k';

// Aumente sempre que TABS ganhar abas ou colunas.
const SCHEMA_VERSION = 10;

// Colunas novas são sempre acrescentadas AO FINAL de cada aba existente.
const TABS = {
  agenda: ['ID','Título','Descrição','Início','Fim','Categoria','Local','LembreteMinutos','CalendarEventId','Status','CriadoEm','AtualizadoEm','CriadoPor'],
  diario: ['ID','Data','Título','Categoria','Conteúdo','Tags','CriadoEm','AtualizadoEm','Referências','Versão','ExcluidoEm','CriadoPor','AtualizadoPor','DonoId'],
  biblia: ['ID','Livro','Capítulo','Versículo','Referência','TipoMarca','Anotação','CriadoEm','Cor','AtualizadoEm','ExcluidoEm','DonoId'],
  estudos: ['ID','Título','Tema','Referências','Conteúdo','CriadoEm','AtualizadoEm','Tipo','Tags','Andamento','Versão','ExcluidoEm','CriadoPor','AtualizadoPor','PastaId'],
  pastas: ['ID','Nome','Descrição','Cor','Ordem','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor','DocumentoId','DocAtualizadoEm'],
  mapas: ['ID','Título','Origem','OrigemId','Foco','Estrutura','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor','DonoId'],
  biblioteca: ['ID','Título','Autor','Status','Resumo','Notas','CriadoEm','AtualizadoEm','Tipo','Progresso','Link','Citações','Tags','ExcluidoEm','CriadoPor','AtualizadoPor'],
  escritos: ['ID','Projeto','Capítulo','Título','Conteúdo','Versão','AtualizadoEm','ProjetoId','CriadoEm','Situação','ExcluidoEm','CriadoPor','AtualizadoPor','DonoId'],
  testemunhos: ['ID','Título','DuraçãoMin','Roteiro','Referências','AtualizadoEm','Resumo','Experiências','Roteiros','Tags','CriadoEm','Versão','ExcluidoEm','CriadoPor','AtualizadoPor','DonoId'],
  projetos: ['ID','Título','Descrição','Situação','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor','DonoId'],
  colecoes: ['ID','Nome','Descrição','Referências','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor'],
  leitura: ['ID','Livro','Capítulo','Data','DonoId'],
  vinculos: ['ID','OrigemTipo','OrigemId','DestinoTipo','DestinoId','Observação','CriadoPor','CriadoEm','ExcluidoEm'],
  versoes: ['ID','Módulo','RegistroId','Versão','Título','Conteúdo','Origem','CriadoEm'],
  ia_sugestoes: ['ID','Módulo','RegistroId','Tipo','Entrada','Resultado','Status','CriadoEm','DecididoEm','DonoId'],
  indice_semantico: ['Chave','Módulo','RegistroId','Hash','Vetor','AtualizadoEm'],
  compartilhamentos: ['ID','Token','Módulo','RegistroId','Título','Conteúdo','ExpiraEm','Status','Acessos','ÚltimoAcesso','CriadoEm','RevogadoEm'],
  comentarios: ['Chave','Autor','Obra','Referência','Original','Tradução','URL','CriadoEm'],
  citacoes: ['ID','Referência','Autor','Texto','Fonte','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor'],
  trilhas: ['ID','Título','Descrição','Público','CargaHoras','Situação','Responsável','Cargo','Cor','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor','NotaMinima','Avaliacao'],
  etapas: ['ID','TrilhaId','Ordem','Título','Conteúdo','Referências','Perguntas','EstudoId','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor'],
  inscricoes: ['ID','TrilhaId','UsuarioId','Nome','Turma','Status','InscritoEm','ConcluidaEm','Mentoria','CertificadoCodigo','CertificadoEm','CriadoEm','AtualizadoEm','ExcluidoEm','Nota','Apto','Tentativas','AvaliadoEm','HistoricoProvas','VistoAdmin'],
  progresso: ['ID','InscricaoId','EtapaId','UsuarioId','Respostas','ConcluidaEm','AtualizadoEm'],
  contatos: ['ID','Nome','Contato','Assunto','Mensagem','Status','CriadoEm','Responsavel','Notas','AtualizadoEm','AtendidoEm'],
  novidades: ['ID','Nome','Contato','Interesses','Origem','CriadoEm','AtualizadoEm'],
  preco_itens: ['ID','Nome','Categoria','CustoUnitario','Fornecedor','CotadoEm','Observacoes','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor'],
  preco_kits: ['ID','Nome','Subtitulo','PrecoVenda','MargemAlvo','Ordem','Situacao','Composicao','Despesas','Observacoes','CriadoEm','AtualizadoEm','ExcluidoEm','CriadoPor','AtualizadoPor'],
  usuarios: ['ID','Nome','Email','Perfil','Status','SenhaHash','Salt','CodigoHash','CodigoExpira','Tentativas','BloqueadoAte','UltimoAcesso','Tema','CriadoEm','AtualizadoEm'],
  configuracoes: ['Chave','Valor']
};

const MAX_REMINDER_MIN = 40320;

/* ============================== WEB APP ============================== */

function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  return t.evaluate()
    .setTitle(APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * API para a interface hospedada fora do Google (GitHub Pages).
 * Recebe {fn, args} em texto JSON (POST "simples", sem pré-verificação de CORS) e responde {ok, res|erro}.
 * Só aceita as funções de acesso e o rpc, que valida a sessão de toda chamada.
 */
const API_ABERTA_ = ['situacaoAcesso', 'configurarAdministradora', 'entrar', 'primeiroAcesso', 'sair', 'rpc', 'contatoSite', 'inscreverNovidades'];

/** Funções liberadas na API, referenciadas diretamente (não depende de globalThis). */
function apiFuncoes_() {
  return { situacaoAcesso: situacaoAcesso, configurarAdministradora: configurarAdministradora, entrar: entrar, primeiroAcesso: primeiroAcesso, sair: sair, rpc: rpc, contatoSite: contatoSite, inscreverNovidades: inscreverNovidades };
}

/**
 * Encontra uma função global pelo nome. No Apps Script, o globalThis nem sempre enxerga
 * as funções declaradas nos arquivos .gs; por isso há uma segunda forma de busca.
 * O nome já chega validado (só letras e números) por quem chama.
 */
function funcaoGlobal_(nome) {
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(String(nome))) return null;
  let f = null;
  try { f = (typeof globalThis !== 'undefined' && globalThis[nome]) || null; } catch (e) { f = null; }
  if (typeof f !== 'function') {
    try { f = (0, eval)('typeof ' + nome + " === 'function' ? " + nome + ' : null'); } catch (e) { f = null; }
  }
  return typeof f === 'function' ? f : null;
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (API_ABERTA_.indexOf(req.fn) === -1) throw new Error('Ação inválida.');
    const res = apiFuncoes_()[req.fn].apply(null, Array.isArray(req.args) ? req.args : []);
    out = { ok: true, res: res === undefined ? null : res };
  } catch (err) {
    out = { ok: false, erro: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Usado no Index.html: <?!= include('Estilos') ?> */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function getBootstrap() {
  exigirSessao_();
  db_();
  const cfg = getConfigs_();
  const u = usuarioAtual_();
  return {
    appName: APP_NAME,
    version: APP_VERSION,
    usuario: u,
    userName: u ? u.nome.split(' ')[0] : String(cfg.NomeUsuaria || ''),
    tema: u && u.tema ? u.tema : String(cfg.Tema || 'auto'),
    timezone: Session.getScriptTimeZone(),
    biblia: bibliaInfo(),
    ia: iaStatus(),
    livros: LIVROS.map(function (l) { return { c: l[0], n: l[1], a: l[2], k: l[3] }; })
  };
}

/* ============================ INSTALAÇÃO ============================= */

/** Execute no editor na instalação e após atualizar o código. Não apaga nada. */
function setupApp() {
  const ss = getDatabase_({ createIfMissing: true });
  applySchema_(ss);
  pastaApp_();
  // Primeira configuração: código que só a dona do projeto vê (aqui no registro de execução).
  if (!temUsuarios_()) {
    const props = PropertiesService.getScriptProperties();
    let codigo = props.getProperty('CODIGO_INSTALACAO');
    if (!codigo) { codigo = novoCodigo_(); props.setProperty('CODIGO_INSTALACAO', codigo); }
    console.log('CÓDIGO DE INSTALAÇÃO DO CHAMADOS PARA REEDIFICAR: ' + codigo + '  (use na primeira tela do app para criar sua conta de administradora)');
  } else {
    console.log('Chamados para Reedificar atualizado. Esquema da planilha: versão ' + SCHEMA_VERSION + '.');
  }
  return { ok: true, schema: SCHEMA_VERSION };
}

function getDatabaseInfo() {
  exigirSessao_();
  const ss = getDatabase_({ createIfMissing: false });
  return { name: ss.getName(), url: ss.getUrl(), timezone: Session.getScriptTimeZone() };
}

/* ============================ CONFIGURAÇÕES =========================== */

// Chaves que a interface pode ler/gravar diretamente.
const CONFIG_EDITAVEIS = ['NomeUsuaria','Tema','IAAtiva','IAModelo','URLPublica','MetaSemanal',
  'BibliaFonte','BibliaVersaoId','BibliaVersaoNome','IAAvisoLido'];

function getConfigs_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('cfg');
  if (hit) return JSON.parse(hit);
  const t = readTable_(sheet_('configuracoes'));
  const out = {};
  for (let i = 1; i < t.values.length; i++) {
    const k = String(t.values[i][t.c['Chave']] || '');
    if (k) out[k] = t.values[i][t.c['Valor']];
  }
  cache.put('cfg', JSON.stringify(out), 600);
  return out;
}

function getSetting_(key) {
  const v = getConfigs_()[key];
  return v === undefined ? '' : v;
}

function setSetting_(key, value) {
  const sh = sheet_('configuracoes');
  const t = readTable_(sh);
  const idx = t.values.findIndex(function (r, i) { return i > 0 && String(r[t.c['Chave']]) === key; });
  if (idx > 0) sh.getRange(idx + 1, t.c['Valor'] + 1).setValue(value);
  else sh.appendRow(t.headers.map(function (h) { return h === 'Chave' ? key : (h === 'Valor' ? value : ''); }));
  CacheService.getScriptCache().remove('cfg');
}

function getConfiguracoes() {
  exigirSessao_();
  const cfg = getConfigs_();
  const out = {};
  CONFIG_EDITAVEIS.forEach(function (k) { out[k] = cfg[k] === undefined ? '' : String(cfg[k]); });
  out._ia = iaStatus();
  out._biblia = bibliaInfo();
  out._backup = backupInfo();
  out._planilha = getDatabaseInfo().url;
  return out;
}

function salvarConfiguracoes(dados) {
  exigirSessao_();
  if (!dados) return getConfiguracoes();
  return withLock_(function () {
    Object.keys(dados).forEach(function (k) {
      if (CONFIG_EDITAVEIS.indexOf(k) === -1) return;
      let v = String(dados[k] == null ? '' : dados[k]).trim();
      if (k === 'URLPublica' && v && !/^https:\/\/script\.google\.com\//.test(v)) {
        throw new Error('A URL pública precisa ser o link do app da Web do projeto público (Reedificar - Público) (começa com https://script.google.com/).');
      }
      if (k === 'Tema' && ['auto','claro','escuro'].indexOf(v) === -1) v = 'auto';
      setSetting_(k, v);
    });
    return getConfiguracoes();
  });
}

/* ================================ PAINEL ============================== */

function getPainel() {
  exigirSessao_();
  const now = new Date();
  const hoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const fim = new Date(hoje.getTime() + 15 * 86400000);
  // A agenda é a do Google Agenda da administradora: só ela vê.
  const u = usuarioAtual_();
  const agenda = u && u.perfil === 'Administradora' ? getAgenda(hoje.toISOString(), fim.toISOString()) : [];

  const recentes = function (modulo, n, filtro) {
    return listarRegistros(modulo, {}).itens.filter(filtro || function () { return true; }).slice(0, n);
  };

  let leitura = null, versiculo = null;
  try { leitura = progressoLeitura(); } catch (e) { leitura = null; }
  try { versiculo = versiculoDoDia(); } catch (e) { versiculo = { erro: e.message }; }

  return {
    agenda: agenda,
    diario: recentes('diario', 4),
    estudos: recentes('estudos', 4, function (r) { return r['Andamento'] !== 'Concluído'; }),
    projetos: recentes('projetos', 4, function (r) { return r['Situação'] !== 'Concluído'; }),
    leitura: leitura,
    versiculo: versiculo,
    sugestoesPendentes: contarSugestoesPendentes_()
  };
}

/* =============================== AGENDA ============================== */

function getAgenda(startIso, endIso) {
  exigirSessao_();
  const t = readTable_(sheet_('agenda'));
  const c = t.c;
  const now = new Date();
  const start = startIso ? new Date(startIso) : new Date(now.getFullYear(), now.getMonth(), 1);
  const end = endIso ? new Date(endIso) : new Date(now.getFullYear(), now.getMonth() + 1, 1);

  return t.values.slice(1)
    .filter(function (r) { return r[c['ID']] && r[c['Status']] !== 'Excluído'; })
    .map(function (r) {
      return {
        id: String(r[c['ID']]),
        title: String(r[c['Título']] || ''),
        description: String(r[c['Descrição']] || ''),
        start: toIso_(r[c['Início']]),
        end: toIso_(r[c['Fim']]),
        category: String(r[c['Categoria']] || 'Pessoal'),
        location: String(r[c['Local']] || ''),
        reminder: Number(r[c['LembreteMinutos']] || 0),
        eventId: String(r[c['CalendarEventId']] || '')
      };
    })
    .filter(function (e) { return e.start && e.end && new Date(e.start) < end && new Date(e.end) > start; })
    .sort(function (a, b) { return new Date(a.start) - new Date(b.start); });
}

function saveAgendaEvent(data) {
  exigirSessao_();
  if (!data || !String(data.title || '').trim() || !data.start || !data.end) {
    throw new Error('Preencha título, início e término.');
  }
  const start = new Date(data.start);
  const end = new Date(data.end);
  if (isNaN(start) || isNaN(end)) throw new Error('Confira as datas e horários do compromisso.');
  if (end <= start) throw new Error('O término precisa ser depois do início.');

  const title = String(data.title).trim();
  const description = String(data.description || '');
  const location = String(data.location || '').trim();
  const category = String(data.category || 'Pessoal');
  const reminder = Math.min(MAX_REMINDER_MIN, Math.max(0, Number(data.reminder || 0)));
  const calendarText = [description, location ? 'Local: ' + location : '', 'Categoria: ' + category]
    .filter(Boolean).join('\n');

  return withLock_(function () {
    const sh = sheet_('agenda');
    const t = readTable_(sh);
    const c = t.c;
    const id = data.id ? String(data.id) : Utilities.getUuid();
    const rowIndex = data.id ? t.values.findIndex(function (r, i) { return i > 0 && String(r[c['ID']]) === id; }) : -1;
    if (data.id && rowIndex < 1) throw new Error('Compromisso não encontrado. Atualize a página e tente novamente.');
    const existing = rowIndex > 0 ? t.values[rowIndex] : null;

    const calendar = CalendarApp.getDefaultCalendar();
    let eventId = existing ? String(existing[c['CalendarEventId']] || '') : '';
    let event = null;
    if (eventId) {
      try {
        event = calendar.getEventById(eventId);
      } catch (e) {
        throw new Error('Não foi possível acessar o Google Calendar agora. Nada foi alterado; tente novamente.');
      }
    }
    if (event) {
      event.setTitle(title);
      event.setTime(start, end);
      event.setDescription(calendarText);
      event.setLocation(location);
    } else {
      event = calendar.createEvent(title, start, end, { description: calendarText, location: location });
      eventId = event.getId();
    }
    event.removeAllReminders();
    if (reminder > 0) event.addPopupReminder(reminder);

    const now = new Date();
    writeRecord_(sh, t, rowIndex, {
      'ID': id, 'Título': title, 'Descrição': description, 'Início': start, 'Fim': end,
      'Categoria': category, 'Local': location, 'LembreteMinutos': reminder,
      'CalendarEventId': eventId, 'Status': 'Ativo',
      'CriadoEm': existing ? (existing[c['CriadoEm']] || now) : now, 'AtualizadoEm': now,
      'CriadoPor': existing ? (existing[c['CriadoPor']] || '') : (usuarioAtual_() ? usuarioAtual_().nome : '')
    });
    return { ok: true, id: id, eventId: eventId, created: !existing };
  });
}

function deleteAgendaEvent(id) {
  exigirSessao_();
  if (!id) throw new Error('Compromisso não informado.');
  return withLock_(function () {
    const sh = sheet_('agenda');
    const t = readTable_(sh);
    const c = t.c;
    const rowIndex = t.values.findIndex(function (r, i) { return i > 0 && String(r[c['ID']]) === String(id); });
    if (rowIndex < 1) throw new Error('Compromisso não encontrado. Atualize a página e tente novamente.');
    if (t.values[rowIndex][c['Status']] === 'Excluído') return { ok: true };
    const eventId = String(t.values[rowIndex][c['CalendarEventId']] || '');
    if (eventId) {
      try {
        const ev = CalendarApp.getDefaultCalendar().getEventById(eventId);
        if (ev) ev.deleteEvent();
      } catch (e) {
        throw new Error('Não foi possível remover o evento do Google Calendar agora. Nada foi alterado; tente novamente.');
      }
    }
    writeRecord_(sh, t, rowIndex, { 'Status': 'Excluído', 'AtualizadoEm': new Date() });
    return { ok: true };
  });
}

/* ===================== FORMULÁRIO DO SITE PÚBLICO =====================
 * Única função aberta sem login além das de acesso. Só grava uma mensagem na aba
 * "contatos" e avisa a administradora por e-mail. Tem campo-armadilha contra robôs
 * e limite de mensagens por hora.
 */
const STATUS_CONTATO_ = ['Nova', 'Em atendimento', 'Atendido', 'Arquivado'];

/** Mensagens do formulário do site, para a administradora acompanhar e atender. */
function listarContatosSite() {
  exigirSessao_();
  const t = readTable_(sheet_('contatos'));
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (!r['ID']) continue;
    const quando = function (v) { return v instanceof Date ? v.toISOString() : String(v || ''); };
    out.push({ id: String(r['ID']), nome: String(r['Nome'] || ''), contato: String(r['Contato'] || ''), assunto: String(r['Assunto'] || ''),
      mensagem: String(r['Mensagem'] || ''), status: STATUS_CONTATO_.indexOf(r['Status']) >= 0 ? r['Status'] : 'Nova',
      responsavel: String(r['Responsavel'] || ''), notas: String(r['Notas'] || ''), criadoEm: quando(r['CriadoEm']), atendidoEm: quando(r['AtendidoEm']) });
  }
  out.sort(function (a, b) { return b.criadoEm.localeCompare(a.criadoEm); });
  return out;
}

function atualizarContatoSite(d) {
  exigirSessao_();
  d = d || {};
  if (d.status !== undefined && STATUS_CONTATO_.indexOf(d.status) === -1) throw new Error('Situação inválida.');
  return withLock_(function () {
    const sh = sheet_('contatos'); const t = readTable_(sh);
    const ci = t.headers.indexOf('ID');
    for (let i = 1; i < t.values.length; i++) {
      if (String(t.values[i][ci]) !== String(d.id)) continue;
      const r = rowObj_(t, t.values[i]);
      const mud = { AtualizadoEm: new Date() };
      if (d.status !== undefined) { mud.Status = d.status; if (d.status === 'Atendido' && !r['AtendidoEm']) mud.AtendidoEm = new Date(); }
      if (d.responsavel !== undefined) mud.Responsavel = String(d.responsavel).trim().slice(0, 120);
      if (d.notas !== undefined) mud.Notas = String(d.notas).slice(0, 3000);
      // grava só as células que mudaram: reescrever a linha inteira poderia transformar em fórmula um texto que começa com "="
      Object.keys(mud).forEach(function (k) {
        const c = t.headers.indexOf(k); if (c < 0) return;
        let v = mud[k]; if (typeof v === 'string' && /^[=+\-@]/.test(v)) v = "'" + v;
        sh.getRange(i + 1, c + 1).setValue(v);
      });
      return { ok: true };
    }
    throw new Error('Mensagem não encontrada.');
  });
}

function contatoSite(d) {
  d = d || {};
  if (String(d.site || '')) return { ok: true }; // armadilha: robôs preenchem o campo escondido
  const nome = String(d.nome || '').trim().slice(0, 120);
  const contato = String(d.contato || '').trim().slice(0, 160);
  const assunto = String(d.assunto || 'Contato pelo site').trim().slice(0, 120);
  const msg = String(d.mensagem || '').trim().slice(0, 3000);
  if (nome.length < 2) throw new Error('Informe seu nome.');
  if (!/@/.test(contato) && (contato.replace(/\D/g, '').length < 10)) throw new Error('Informe um e-mail ou telefone com DDD para retorno.');
  if (msg.length < 5) throw new Error('Escreva a sua mensagem.');
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('contatos_hora') || 0);
  if (n >= 30) throw new Error('Recebemos muitas mensagens agora. Tente de novo mais tarde.');
  cache.put('contatos_hora', String(n + 1), 3600);
  const limpa = function (v) { return v.charAt(0) === '=' || v.charAt(0) === '+' || v.charAt(0) === '-' || v.charAt(0) === '@' ? "'" + v : v; };
  withLock_(function () {
    const sh = sheet_('contatos');
    writeRecord_(sh, readTable_(sh), -1, { ID: Utilities.getUuid(), Nome: limpa(nome), Contato: limpa(contato), Assunto: limpa(assunto),
      Mensagem: limpa(msg), Status: 'Nova', CriadoEm: new Date() });
  });
  try {
    const t = readTable_(sheet_('usuarios'));
    const emails = [];
    for (let i = 1; i < t.values.length; i++) {
      const r = rowObj_(t, t.values[i]);
      if (r['Perfil'] === 'Administradora' && r['Status'] !== 'Bloqueado' && r['Email']) emails.push(String(r['Email']));
    }
    if (emails.length) MailApp.sendEmail({ to: emails.join(','), subject: 'Chamados para Reedificar · nova mensagem do site: ' + assunto,
      body: 'Nome: ' + nome + '\nContato: ' + contato + '\nAssunto: ' + assunto + '\n\n' + msg + '\n\n(Para responder e acompanhar, abra o aplicativo em Ministério › Contatos do site.)' });
  } catch (e) { console.warn('aviso de contato: ' + e.message); }
  return { ok: true };
}

/** Cadastro "Quero receber novidades" do site. Mesmo contato não duplica: só atualiza os interesses. */
function inscreverNovidades(d) {
  d = d || {};
  if (String(d.site || '')) return { ok: true }; // armadilha contra robôs
  const nome = String(d.nome || '').trim().slice(0, 120);
  const contato = String(d.contato || '').trim().slice(0, 160);
  const interesses = (Array.isArray(d.interesses) ? d.interesses : []).map(function (x) { return String(x).trim().slice(0, 60); }).filter(Boolean).slice(0, 10).join(', ');
  if (nome.length < 2) throw new Error('Informe seu nome.');
  if (!/@/.test(contato) && contato.replace(/\D/g, '').length < 10) throw new Error('Informe um e-mail ou WhatsApp com DDD.');
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('novidades_hora') || 0);
  if (n >= 60) throw new Error('Muitos cadastros agora. Tente de novo mais tarde.');
  cache.put('novidades_hora', String(n + 1), 3600);
  const limpa = function (v) { return /^[=+\-@]/.test(v) ? "'" + v : v; };
  const chave = contato.toLowerCase().replace(/[^\w@.]/g, '');
  withLock_(function () {
    const sh = sheet_('novidades');
    const t = readTable_(sh);
    let idx = -1;
    for (let i = 1; i < t.values.length; i++) {
      if (String(t.values[i][t.c['Contato']] || '').toLowerCase().replace(/[^\w@.]/g, '').replace(/^'/, '') === chave) { idx = i; break; }
    }
    const agora = new Date();
    if (idx > 0) writeRecord_(sh, t, idx, { Nome: limpa(nome), Interesses: limpa(interesses), AtualizadoEm: agora });
    else writeRecord_(sh, t, -1, { ID: Utilities.getUuid(), Nome: limpa(nome), Contato: limpa(contato), Interesses: limpa(interesses), Origem: 'site', CriadoEm: agora, AtualizadoEm: agora });
  });
  return { ok: true };
}
