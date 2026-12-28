/**
 * PEQUENO DOM — Banco de dados (Google Sheets)
 * Esquema, CRUD genérico, versões, vínculos, busca por palavras e lixeira.
 */

/* ============================= MÓDULOS ============================== */

// texto: colunas usadas na busca e na IA | versionar: colunas cujo histórico é preservado
const MODULOS = {
  diario:      { aba: 'diario', rotulo: 'Anotação', obrig: ['Conteúdo'],
                 versionar: ['Título','Categoria','Conteúdo','Tags','Referências'],
                 texto: ['Título','Categoria','Conteúdo','Tags','Referências'] },
  estudos:     { aba: 'estudos', rotulo: 'Estudo', obrig: ['Título'],
                 versionar: ['Título','Tipo','Tema','Conteúdo','Referências','Tags'],
                 texto: ['Título','Tipo','Tema','Conteúdo','Tags','Referências'] },
  biblioteca:  { aba: 'biblioteca', rotulo: 'Item da biblioteca', obrig: ['Título'],
                 texto: ['Título','Autor','Tipo','Resumo','Notas','Citações','Tags'] },
  projetos:    { aba: 'projetos', rotulo: 'Projeto', obrig: ['Título'],
                 texto: ['Título','Descrição'] },
  escritos:    { aba: 'escritos', rotulo: 'Capítulo', obrig: ['Título','ProjetoId'],
                 versionar: ['Título','Conteúdo'],
                 texto: ['Projeto','Título','Conteúdo'] },
  testemunhos: { aba: 'testemunhos', rotulo: 'Testemunho', obrig: ['Título'],
                 versionar: ['Título','Resumo','Experiências','Roteiros','Referências','Tags'],
                 texto: ['Título','Resumo','Experiências','Roteiros','Referências','Tags'] },
  colecoes:    { aba: 'colecoes', rotulo: 'Coleção', obrig: ['Nome'],
                 texto: ['Nome','Descrição','Referências'] },
  pastas:      { aba: 'pastas', rotulo: 'Pasta de estudos', obrig: ['Nome'],
                 texto: ['Nome','Descrição'] },
  mapas:       { aba: 'mapas', rotulo: 'Mapa mental', obrig: ['Título'], texto: ['Título'] },
  citacoes:    { aba: 'citacoes', rotulo: 'Citação', obrig: ['Texto','Autor','Referência'],
                 texto: ['Autor','Texto','Fonte','Referência'] },
  marcacoes:   { aba: 'biblia', rotulo: 'Anotação bíblica', interno: true,
                 texto: ['Referência','Anotação'] }
};

const COLUNAS_SISTEMA = ['ID','CriadoEm','AtualizadoEm','ExcluidoEm','Versão','CriadoPor','AtualizadoPor'];
const LIMITE_CELULA = 49000;

function mod_(modulo) {
  const cfg = MODULOS[modulo];
  if (!cfg) throw new Error('Módulo desconhecido: ' + modulo);
  return cfg;
}

function tituloDe_(modulo, r) {
  if (!r) return '';
  if (modulo === 'marcacoes') return String(r['Referência'] || '');
  if (modulo === 'citacoes') return String(r['Autor'] || '') + ' — ' + resumo_(r['Texto'], 60);
  const t = r['Título'] || r['Nome'];
  if (t) return String(t);
  return resumo_(r['Conteúdo'], 70) || '(sem título)';
}

/* ======================== ACESSO À PLANILHA ========================== */

function getDatabase_(opts) {
  const props = PropertiesService.getScriptProperties();
  const id = DATABASE_ID_FIXO || props.getProperty('DATABASE_ID');
  if (id) {
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const ss = SpreadsheetApp.openById(id);
        if (props.getProperty('DATABASE_ID') !== id) props.setProperty('DATABASE_ID', id);
        return ss;
      } catch (e) {
        lastError = e;
        Utilities.sleep(400 * attempt);
      }
    }
    throw new Error('Não foi possível abrir a planilha de dados. Para proteger seus registros, '
      + 'nenhuma planilha nova foi criada. Tente novamente em instantes. (Detalhe: '
      + (lastError && lastError.message) + ')');
  }
  if (!opts || !opts.createIfMissing) {
    throw new Error('A planilha de dados ainda não foi configurada. Execute a função setupApp no editor do Apps Script.');
  }
  const created = SpreadsheetApp.create(SHEET_NAME);
  props.setProperty('DATABASE_ID', created.getId());
  return created;
}

let DB_CACHE_ = null;
function db_() {
  if (DB_CACHE_) return DB_CACHE_;
  const ss = getDatabase_({ createIfMissing: false });
  const props = PropertiesService.getScriptProperties();
  if (Number(props.getProperty('SCHEMA_VERSION') || 0) < SCHEMA_VERSION) {
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (Number(props.getProperty('SCHEMA_VERSION') || 0) < SCHEMA_VERSION) applySchema_(ss);
    } finally {
      lock.releaseLock();
    }
  }
  DB_CACHE_ = ss;
  return ss;
}

function applySchema_(ss) {
  Object.keys(TABS).forEach(function (key) {
    const headers = TABS[key];
    let sh = ss.getSheetByName(key);
    if (!sh) sh = ss.insertSheet(key);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      const lastCol = Math.max(sh.getLastColumn(), 1);
      const current = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
      const missing = headers.filter(function (h) { return current.indexOf(h) === -1; });
      if (missing.length) sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
    }
    const width = sh.getLastColumn();
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, width).setBackground('#1305b5').setFontColor('#ffffff').setFontWeight('bold');
  });
  PropertiesService.getScriptProperties().setProperty('SCHEMA_VERSION', String(SCHEMA_VERSION));
}

function sheet_(name) {
  const sh = db_().getSheetByName(name);
  if (!sh) throw new Error('A aba "' + name + '" não foi encontrada. Execute setupApp no editor do Apps Script.');
  return sh;
}

/* ========================= ESPAÇO PESSOAL =========================
 * Diário, testemunhos, escritos, mapas mentais, anotações e leitura da Bíblia e
 * sugestões da IA pertencem a quem criou (coluna DonoId). Cada pessoa só enxerga
 * o que é seu — nem a administradora vê o diário de um aluno, nem um aluno vê o dela.
 * Registros antigos, sem dono, são da administradora.
 * O filtro é aplicado na leitura da planilha: as linhas de outras pessoas chegam
 * vazias (mesma posição), então nenhuma função consegue encontrá-las, editá-las,
 * buscá-las, exportá-las ou mandá-las para a IA.
 */
const ABAS_PESSOAIS_ = { diario: 1, testemunhos: 1, projetos: 1, escritos: 1, mapas: 1, biblia: 1, leitura: 1, ia_sugestoes: 1 };
const MODULOS_PESSOAIS_ = ['diario', 'testemunhos', 'projetos', 'escritos', 'mapas', 'marcacoes'];

function ehDono_(u, dono) {
  dono = String(dono || '');
  return dono ? dono === String(u.id) : u.perfil === 'Administradora';
}

/** Para rotinas internas que precisam ver tudo (índice de significado). */
function semFiltro_(fn) {
  if (!CTX_) return fn();
  const antes = CTX_.semFiltro;
  CTX_.semFiltro = true;
  try { return fn(); } finally { CTX_.semFiltro = antes; }
}

function readTable_(sh) {
  const values = sh.getDataRange().getValues();
  const headers = (values[0] || []).map(String);
  const c = {};
  headers.forEach(function (h, i) { c[h] = i; });
  const u = usuarioAtual_();
  if (u && !CTX_.semFiltro && c['DonoId'] !== undefined && ABAS_PESSOAIS_[sh.getName()]) {
    for (let i = 1; i < values.length; i++) {
      if (!ehDono_(u, values[i][c['DonoId']])) values[i] = headers.map(function () { return ''; });
    }
  }
  return { values: values, headers: headers, c: c };
}

function writeRecord_(sh, table, rowIndex, record) {
  if (rowIndex <= 0 && table.c['DonoId'] !== undefined && !record['DonoId']) {
    const u = usuarioAtual_();
    if (u && u.id !== 'sistema') record = Object.assign({}, record, { 'DonoId': String(u.id) });
  }
  const row = table.headers.map(function (h, i) {
    if (Object.prototype.hasOwnProperty.call(record, h)) return record[h];
    return rowIndex > 0 ? table.values[rowIndex][i] : '';
  });
  if (rowIndex > 0) sh.getRange(rowIndex + 1, 1, 1, row.length).setValues([row]);
  else { sh.appendRow(row); table.values.push(row); }
}

function rowObj_(t, row) {
  const o = {};
  t.headers.forEach(function (h, i) { o[h] = row[i]; });
  return o;
}

function findRow_(t, id) {
  return t.values.findIndex(function (r, i) { return i > 0 && String(r[t.c['ID']]) === String(id); });
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('O aplicativo está terminando outra gravação. Tente novamente em instantes.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Converte valores da planilha para algo que o navegador recebe (sem objetos Date). */
function serializar_(o) {
  const tz = Session.getScriptTimeZone();
  const out = {};
  Object.keys(o).forEach(function (k) {
    const v = o[k];
    if (v instanceof Date) out[k] = isNaN(v) ? '' : (k === 'Data' ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v.toISOString());
    else out[k] = v;
  });
  return out;
}

/* =============================== CRUD =============================== */

function listarRegistros(modulo, filtros) {
  exigirSessao_();
  const cfg = mod_(modulo);
  filtros = filtros || {};
  const t = readTable_(sheet_(cfg.aba));
  const tokens = tokens_(filtros.q);
  const tag = norm_(filtros.tag || '');

  // Estudos por pasta: "__sem" = sem pasta (inclui pastas que foram para a lixeira)
  let pastasAtivas = null;
  if (filtros.PastaId === '__sem') pastasAtivas = idsPastasAtivas_();
  let itens = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (!r['ID']) continue;
    if (!filtros.lixeira && r['ExcluidoEm']) continue;
    if (filtros.lixeira && !r['ExcluidoEm']) continue;
    let ok = true;
    ['ProjetoId','Categoria','Tipo','Status','Andamento','Situação','TipoMarca'].forEach(function (k) {
      if (filtros[k] && String(r[k]) !== String(filtros[k])) ok = false;
    });
    if (ok && filtros.PastaId) {
      const pid = String(r['PastaId'] || '');
      ok = filtros.PastaId === '__sem' ? (!pid || !pastasAtivas[pid]) : pid === String(filtros.PastaId);
    }
    if (ok && tag) ok = String(r['Tags'] || '').split(',').some(function (x) { return norm_(x).trim() === tag; });
    if (ok && tokens.length) {
      const txt = norm_(cfg.texto.map(function (k) { return r[k] || ''; }).join(' '));
      ok = tokens.every(function (tk) { return txt.indexOf(tk) !== -1; });
    }
    if (ok) itens.push(r);
  }

  // Ordem: A–Z por padrão; o Diário vem do mais recente; capítulos seguem a numeração.
  const ordem = String(filtros.ordem || (modulo === 'diario' ? 'recentes' : 'az'));
  if (modulo === 'escritos' && !filtros.ordem) {
    itens.sort(function (a, b) { return (Number(a['Capítulo']) || 0) - (Number(b['Capítulo']) || 0); });
  } else if (ordem === 'az' || ordem === 'za') {
    const nome = function (r) { return textoSemMarcas_(String(r['Título'] || r['Nome'] || r['Tema'] || r['Texto'] || '')).replace(/^[^0-9A-Za-zÀ-ÿ]+/, '').trim(); };
    const sinal = ordem === 'za' ? -1 : 1;
    itens.sort(function (a, b) { return sinal * nome(a).localeCompare(nome(b), 'pt-BR', { sensitivity: 'base', numeric: true }); });
  } else {
    const chave = function (r) {
      const d = r['Data'] instanceof Date ? r['Data'] : (r['AtualizadoEm'] || r['CriadoEm']);
      return d instanceof Date ? d.getTime() : 0;
    };
    const sinal = ordem === 'antigos' ? -1 : 1;
    itens.sort(function (a, b) { return sinal * (chave(b) - chave(a)); });
  }

  const limite = Number(filtros.limite) || 500;
  return {
    total: itens.length,
    itens: itens.slice(0, limite).map(function (r) {
      const s = serializar_(r);
      Object.keys(s).forEach(function (k) {
        if (typeof s[k] === 'string' && s[k].length > 400 && k !== 'Experiências' && k !== 'Roteiros') {
          s[k] = s[k].slice(0, 400) + '…';
          s._parcial = true;
        }
      });
      s._titulo = tituloDe_(modulo, r);
      return s;
    })
  };
}

function obterRegistro(modulo, id) {
  exigirSessao_();
  const cfg = mod_(modulo);
  const t = readTable_(sheet_(cfg.aba));
  const idx = findRow_(t, id);
  if (idx < 1) throw new Error(cfg.rotulo + ' não encontrado(a). Talvez tenha sido excluído(a).');
  const r = rowObj_(t, t.values[idx]);
  const out = serializar_(r);
  out._titulo = tituloDe_(modulo, r);
  return {
    registro: out,
    vinculos: listarVinculos(modulo, id),
    versoes: cfg.versionar ? contarVersoes_(modulo, id) : 0
  };
}

function salvarRegistro(modulo, dados) {
  exigirSessao_();
  const cfg = mod_(modulo);
  if (cfg.interno) throw new Error('Use as ações da Bíblia para salvar marcações.');
  if (!dados) throw new Error('Nada para salvar.');

  return withLock_(function () {
    const sh = sheet_(cfg.aba);
    const t = readTable_(sh);
    const id = dados.ID ? String(dados.ID) : Utilities.getUuid();
    const idx = dados.ID ? findRow_(t, id) : -1;
    if (dados.ID && idx < 1) throw new Error(cfg.rotulo + ' não encontrado(a). Atualize a página.');
    const antigo = idx > 0 ? rowObj_(t, t.values[idx]) : null;
    if (antigo && antigo['ExcluidoEm']) throw new Error('Este registro está na lixeira. Restaure-o antes de editar.');

    const rec = {};
    Object.keys(dados).forEach(function (k) {
      if (k.charAt(0) === '_' || k === 'DonoId' || COLUNAS_SISTEMA.indexOf(k) !== -1 || t.c[k] === undefined) return;
      let v = dados[k];
      if (v === null || v === undefined) v = '';
      if (typeof v === 'object') v = JSON.stringify(v);
      if (typeof v === 'string') {
        v = v.replace(/\r\n/g, '\n');
        if (v.length > LIMITE_CELULA) {
          throw new Error('O campo "' + k + '" tem ' + v.length.toLocaleString('pt-BR') + ' caracteres; o limite é '
            + LIMITE_CELULA.toLocaleString('pt-BR') + '. Divida o texto (por exemplo, em dois capítulos).');
        }
        if (v.charAt(0) === '=') v = "'" + v; // evita que o texto vire fórmula na planilha
      }
      rec[k] = v;
    });

    if (rec['Data'] !== undefined) rec['Data'] = dataDia_(rec['Data']);
    if (rec['Progresso'] !== undefined && rec['Progresso'] !== '') rec['Progresso'] = Math.max(0, Math.min(100, Number(rec['Progresso']) || 0));
    if (rec['Capítulo'] !== undefined && rec['Capítulo'] !== '') rec['Capítulo'] = Number(rec['Capítulo']) || 1;
    ['Experiências','Roteiros'].forEach(function (k) {
      if (rec[k]) { try { JSON.parse(rec[k]); } catch (e) { throw new Error('Formato inválido em ' + k + '.'); } }
    });

    if (modulo === 'escritos') {
      const pid = rec['ProjetoId'] || (antigo && antigo['ProjetoId']);
      const pt = readTable_(sheet_('projetos'));
      const pidx = findRow_(pt, pid);
      if (pidx < 1) throw new Error('Projeto de escrita não encontrado.');
      rec['Projeto'] = String(pt.values[pidx][pt.c['Título']] || '');
      if (!antigo && (rec['Capítulo'] === undefined || rec['Capítulo'] === '')) {
        const caps = t.values.filter(function (r, i) { return i > 0 && String(r[t.c['ProjetoId']]) === String(pid) && !r[t.c['ExcluidoEm']]; });
        rec['Capítulo'] = caps.length + 1;
      }
    }

    const final = Object.assign({}, antigo || {}, rec);
    (cfg.obrig || []).forEach(function (k) {
      if (!String(final[k] == null ? '' : final[k]).trim()) throw new Error('Preencha o campo "' + k + '".');
    });

    const agora = new Date();
    if (antigo) {
      if (cfg.versionar) {
        const mudou = cfg.versionar.some(function (k) {
          return rec[k] !== undefined && String(rec[k]) !== String(antigo[k] == null ? '' : antigo[k]);
        });
        if (mudou) {
          guardarVersao_(modulo, id, Number(antigo['Versão']) || 1, antigo, String(dados._origem || 'Edição'));
          rec['Versão'] = (Number(antigo['Versão']) || 1) + 1;
        }
      }
    } else {
      rec['ID'] = id;
      rec['CriadoEm'] = agora;
      if (t.c['Versão'] !== undefined) rec['Versão'] = 1;
      if (modulo === 'diario' && !rec['Data']) rec['Data'] = dataDia_(new Date());
    }
    rec['AtualizadoEm'] = agora;
    const quem = usuarioAtual_();
    if (quem && t.c['AtualizadoPor'] !== undefined) rec['AtualizadoPor'] = quem.nome;
    if (quem && !antigo && t.c['CriadoPor'] !== undefined) rec['CriadoPor'] = quem.nome;
    writeRecord_(sh, t, idx, rec);

    const salvo = Object.assign({}, antigo || {}, rec);
    const out = serializar_(salvo);
    out._titulo = tituloDe_(modulo, salvo);
    return { ok: true, criado: !antigo, registro: out };
  });
}

function idsPastasAtivas_() {
  const t = readTable_(sheet_('pastas'));
  const ids = {};
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (r['ID'] && !r['ExcluidoEm']) ids[String(r['ID'])] = true;
  }
  return ids;
}

/** Pastas de estudos com a quantidade de estudos em cada uma (e quantos estão sem pasta). */
function listarPastas() {
  exigirSessao_();
  const tp = readTable_(sheet_('pastas'));
  const pastas = [];
  for (let i = 1; i < tp.values.length; i++) {
    const r = rowObj_(tp, tp.values[i]);
    if (!r['ID'] || r['ExcluidoEm']) continue;
    pastas.push({ id: String(r['ID']), nome: String(r['Nome'] || ''), descricao: String(r['Descrição'] || ''), cor: String(r['Cor'] || ''),
      ordem: Number(r['Ordem']) || 0, total: 0, criadoPor: String(r['CriadoPor'] || '') });
  }
  const porId = {};
  pastas.forEach(function (p) { porId[p.id] = p; });
  let semPasta = 0, total = 0;
  const te = readTable_(sheet_('estudos'));
  for (let i = 1; i < te.values.length; i++) {
    const r = rowObj_(te, te.values[i]);
    if (!r['ID'] || r['ExcluidoEm']) continue;
    total++;
    const p = porId[String(r['PastaId'] || '')];
    if (p) p.total++; else semPasta++;
  }
  pastas.sort(function (a, b) { return a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base', numeric: true }); });
  return { pastas: pastas, semPasta: semPasta, total: total };
}

/** Move vários estudos para uma pasta ('' = sem pasta). */
function moverEstudosParaPasta(ids, pastaId) {
  exigirSessao_();
  pastaId = String(pastaId || '');
  if (pastaId && !idsPastasAtivas_()[pastaId]) throw new Error('Pasta não encontrada.');
  return withLock_(function () {
    const sh = sheet_('estudos');
    const t = readTable_(sh);
    let n = 0;
    (ids || []).forEach(function (id) {
      const idx = findRow_(t, id);
      if (idx > 0) { writeRecord_(sh, t, idx, { 'PastaId': pastaId }); n++; }
    });
    return { ok: true, movidos: n };
  });
}

function excluirRegistro(modulo, id) {
  exigirSessao_();
  const cfg = mod_(modulo);
  return withLock_(function () {
    const sh = sheet_(cfg.aba);
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Registro não encontrado.');
    writeRecord_(sh, t, idx, { 'ExcluidoEm': new Date() });
    return { ok: true };
  });
}

function restaurarRegistro(modulo, id) {
  exigirSessao_();
  const cfg = mod_(modulo);
  return withLock_(function () {
    const sh = sheet_(cfg.aba);
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Registro não encontrado.');
    writeRecord_(sh, t, idx, { 'ExcluidoEm': '' });
    return { ok: true };
  });
}

function listarLixeira() {
  exigirSessao_();
  const out = [];
  Object.keys(MODULOS).forEach(function (m) {
    listarRegistros(m, { lixeira: true }).itens.forEach(function (r) {
      out.push({ modulo: m, rotulo: MODULOS[m].rotulo, id: r['ID'], titulo: r._titulo, excluidoEm: r['ExcluidoEm'] });
    });
  });
  out.sort(function (a, b) { return String(b.excluidoEm).localeCompare(String(a.excluidoEm)); });
  return out;
}

/** Reordena capítulos de um projeto. ids = lista na nova ordem. */
function reordenarCapitulos(projetoId, ids) {
  exigirSessao_();
  return withLock_(function () {
    const sh = sheet_('escritos');
    const t = readTable_(sh);
    (ids || []).forEach(function (id, i) {
      const idx = findRow_(t, id);
      if (idx > 0 && String(t.values[idx][t.c['ProjetoId']]) === String(projetoId)) {
        sh.getRange(idx + 1, t.c['Capítulo'] + 1).setValue(i + 1);
      }
    });
    return { ok: true };
  });
}

/* ============================== VERSÕES ============================= */

function guardarVersao_(modulo, id, numero, antigo, origem) {
  const cfg = mod_(modulo);
  const campos = {};
  cfg.versionar.forEach(function (k) {
    const v = antigo[k];
    campos[k] = v instanceof Date ? v.toISOString() : (v == null ? '' : v);
  });
  let conteudo = JSON.stringify(campos);
  if (conteudo.length > LIMITE_CELULA) {
    const f = subpasta_('Versões').createFile('versao-' + modulo + '-' + id + '-v' + numero + '.json', conteudo, 'application/json');
    conteudo = 'drive:' + f.getId();
  }
  const sh = sheet_('versoes');
  const t = readTable_(sh);
  writeRecord_(sh, t, -1, {
    'ID': Utilities.getUuid(), 'Módulo': modulo, 'RegistroId': id, 'Versão': numero,
    'Título': tituloDe_(modulo, antigo), 'Conteúdo': conteudo, 'Origem': origem, 'CriadoEm': new Date()
  });
}

function contarVersoes_(modulo, id) {
  const t = readTable_(sheet_('versoes'));
  let n = 0;
  for (let i = 1; i < t.values.length; i++) {
    if (t.values[i][t.c['Módulo']] === modulo && String(t.values[i][t.c['RegistroId']]) === String(id)) n++;
  }
  return n;
}

function listarVersoes(modulo, id) {
  exigirSessao_();
  registroBruto_(modulo, id); // confere se a pessoa pode ver este registro
  const t = readTable_(sheet_('versoes'));
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = t.values[i];
    if (r[t.c['Módulo']] === modulo && String(r[t.c['RegistroId']]) === String(id)) {
      out.push({ id: String(r[t.c['ID']]), versao: Number(r[t.c['Versão']]), titulo: String(r[t.c['Título']] || ''),
        origem: String(r[t.c['Origem']] || ''), criadoEm: toIso_(r[t.c['CriadoEm']]) });
    }
  }
  return out.sort(function (a, b) { return b.versao - a.versao; });
}

function obterVersao(versaoId) {
  exigirSessao_();
  const t = readTable_(sheet_('versoes'));
  const idx = findRow_(t, versaoId);
  if (idx < 1) throw new Error('Versão não encontrada.');
  const r = t.values[idx];
  registroBruto_(String(r[t.c['Módulo']]), String(r[t.c['RegistroId']])); // só quem vê o registro vê suas versões
  let conteudo = String(r[t.c['Conteúdo']] || '{}');
  if (conteudo.indexOf('drive:') === 0) conteudo = DriveApp.getFileById(conteudo.slice(6)).getBlob().getDataAsString('UTF-8');
  return {
    id: String(r[t.c['ID']]), modulo: r[t.c['Módulo']], registroId: String(r[t.c['RegistroId']]),
    versao: Number(r[t.c['Versão']]), origem: String(r[t.c['Origem']] || ''),
    criadoEm: toIso_(r[t.c['CriadoEm']]), campos: JSON.parse(conteudo)
  };
}

/* ============================== VÍNCULOS ============================ */

const TIPOS_VINCULO = ['diario','estudos','biblioteca','escritos','testemunhos','colecoes','projetos','versiculo'];

function criarVinculo(v) {
  exigirSessao_();
  if (!v || TIPOS_VINCULO.indexOf(v.OrigemTipo) === -1 || TIPOS_VINCULO.indexOf(v.DestinoTipo) === -1) throw new Error('Tipo de vínculo inválido.');
  if (!v.OrigemId || !v.DestinoId) throw new Error('Informe os dois lados do vínculo.');
  if (v.DestinoTipo === 'versiculo') {
    const ref = parseRef(String(v.DestinoId));
    if (!ref) throw new Error('Referência bíblica não reconhecida: ' + v.DestinoId);
    v.DestinoId = ref.id;
  }
  return withLock_(function () {
    const sh = sheet_('vinculos');
    const t = readTable_(sh);
    const c = t.c;
    const dup = t.values.some(function (r, i) {
      if (i === 0 || r[c['ExcluidoEm']]) return false;
      const a = r[c['OrigemTipo']] === v.OrigemTipo && String(r[c['OrigemId']]) === String(v.OrigemId) && r[c['DestinoTipo']] === v.DestinoTipo && String(r[c['DestinoId']]) === String(v.DestinoId);
      const b = r[c['OrigemTipo']] === v.DestinoTipo && String(r[c['OrigemId']]) === String(v.DestinoId) && r[c['DestinoTipo']] === v.OrigemTipo && String(r[c['DestinoId']]) === String(v.OrigemId);
      return a || b;
    });
    if (dup) return { ok: true, duplicado: true };
    const id = Utilities.getUuid();
    writeRecord_(sh, t, -1, {
      'ID': id, 'OrigemTipo': v.OrigemTipo, 'OrigemId': String(v.OrigemId), 'DestinoTipo': v.DestinoTipo,
      'DestinoId': String(v.DestinoId), 'Observação': String(v.Observação || ''), 'CriadoPor': String(v.CriadoPor || 'Usuária'),
      'CriadoEm': new Date()
    });
    return { ok: true, id: id };
  });
}

function removerVinculo(id) {
  exigirSessao_();
  return withLock_(function () {
    const sh = sheet_('vinculos');
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Vínculo não encontrado.');
    writeRecord_(sh, t, idx, { 'ExcluidoEm': new Date() });
    return { ok: true };
  });
}

function listarVinculos(tipo, id) {
  exigirSessao_();
  const t = readTable_(sheet_('vinculos'));
  const c = t.c;
  const brutos = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = t.values[i];
    if (r[c['ExcluidoEm']]) continue;
    if (r[c['OrigemTipo']] === tipo && String(r[c['OrigemId']]) === String(id)) {
      brutos.push({ vid: r[c['ID']], tipo: r[c['DestinoTipo']], id: String(r[c['DestinoId']]), obs: r[c['Observação']], por: r[c['CriadoPor']] });
    } else if (r[c['DestinoTipo']] === tipo && String(r[c['DestinoId']]) === String(id)) {
      brutos.push({ vid: r[c['ID']], tipo: r[c['OrigemTipo']], id: String(r[c['OrigemId']]), obs: r[c['Observação']], por: r[c['CriadoPor']] });
    }
  }
  const titulos = {};
  return brutos.map(function (b) {
    let titulo;
    if (b.tipo === 'versiculo') {
      titulo = refLabel(b.id);
    } else {
      if (!titulos[b.tipo]) {
        titulos[b.tipo] = {};
        const tt = readTable_(sheet_(mod_(b.tipo).aba));
        for (let i = 1; i < tt.values.length; i++) {
          const ro = rowObj_(tt, tt.values[i]);
          if (!ro['ExcluidoEm']) titulos[b.tipo][String(ro['ID'])] = tituloDe_(b.tipo, ro);
        }
      }
      titulo = titulos[b.tipo][b.id];
      if (titulo === undefined) return null; // destino excluído
    }
    return { vinculoId: String(b.vid), tipo: b.tipo, id: b.id, titulo: titulo, observacao: String(b.obs || ''), criadoPor: String(b.por || '') };
  }).filter(Boolean);
}

/* ======================== BUSCA POR PALAVRAS ======================== */

function buscarPalavras(q, opcoes) {
  exigirSessao_();
  opcoes = opcoes || {};
  const tokens = tokens_(q);
  if (!tokens.length) return { resultados: [] };
  const modulos = (opcoes.modulos && opcoes.modulos.length) ? opcoes.modulos : Object.keys(MODULOS);
  const res = [];
  modulos.forEach(function (m) {
    const cfg = MODULOS[m];
    if (!cfg) return;
    const t = readTable_(sheet_(cfg.aba));
    for (let i = 1; i < t.values.length; i++) {
      const r = rowObj_(t, t.values[i]);
      if (!r['ID'] || r['ExcluidoEm']) continue;
      const original = cfg.texto.map(function (k) { return textoLegivel_(k, r[k]); }).filter(function (x) { return String(x).trim(); }).join(' · ');
      const n = normKeep_(original);
      if (!tokens.every(function (tk) { return n.indexOf(tk) !== -1; })) continue;
      const titulo = tituloDe_(m, r);
      let score = 0;
      tokens.forEach(function (tk) {
        score += n.split(tk).length - 1;
        if (norm_(titulo).indexOf(tk) !== -1) score += 5;
      });
      const pos = n.indexOf(tokens[0]);
      const ini = Math.max(0, pos - 70);
      const trecho = (ini > 0 ? '…' : '') + original.slice(ini, pos + 160).replace(/\s+/g, ' ') + (pos + 160 < original.length ? '…' : '');
      res.push({ modulo: m, rotulo: cfg.rotulo, id: String(r['ID']), titulo: titulo, trecho: trecho, score: score,
        projetoId: r['ProjetoId'] ? String(r['ProjetoId']) : undefined });
    }
  });
  res.sort(function (a, b) { return b.score - a.score; });
  return { resultados: res.slice(0, Number(opcoes.limite) || 60), total: res.length };
}

/** Transforma JSON de experiências/roteiros em texto para busca e IA. */
function textoLegivel_(campo, v) {
  if (v == null || v === '') return '';
  if (v instanceof Date) return '';
  if (campo === 'Experiências' || campo === 'Roteiros') {
    try {
      const o = JSON.parse(v);
      if (Array.isArray(o)) return o.map(function (e) { return [e.data, e.titulo, e.descricao, e.referencias].filter(Boolean).join(' '); }).join(' | ');
      return Object.keys(o).map(function (k) { return o[k]; }).join(' | ');
    } catch (e) { return String(v); }
  }
  return String(v);
}

/* =============================== PASTAS ============================= */

function pastaApp_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('PASTA_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* recria abaixo */ } }
  const f = DriveApp.createFolder('Pequeno Dom');
  props.setProperty('PASTA_ID', f.getId());
  return f;
}

function subpasta_(nome) {
  const raiz = pastaApp_();
  const it = raiz.getFoldersByName(nome);
  return it.hasNext() ? it.next() : raiz.createFolder(nome);
}

/* ================================ UTIL ============================== */

function toIso_(value) {
  if (value instanceof Date) return isNaN(value) ? '' : value.toISOString();
  if (value === '' || value === null || value === undefined) return '';
  const d = new Date(value);
  return isNaN(d) ? '' : d.toISOString();
}

/** Data de calendário sem fuso: guarda ao meio-dia para não "voltar um dia". */
function dataDia_(v) {
  if (v === '' || v == null) return '';
  if (v instanceof Date) return new Date(v.getFullYear(), v.getMonth(), v.getDate(), 12);
  const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  const d = new Date(v);
  if (isNaN(d)) throw new Error('Data inválida: ' + v);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}

function norm_(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Normaliza preservando o comprimento (para recortar trechos do texto original). */
function normKeep_(s) {
  return String(s == null ? '' : s).split('').map(function (ch) {
    const b = ch.normalize('NFD').charAt(0);
    return b.length === 1 ? b.toLowerCase() : ch;
  }).join('');
}

function tokens_(q) {
  return norm_(q || '').split(/[^a-z0-9]+/).filter(function (x) { return x.length >= 2; });
}

/**
 * Texto com formatação leve (mesmas marcas da tela):
 *   **negrito**  *itálico*  __sublinhado__  =={amarelo}grifado==
 * Divide uma linha em trechos {t, b, i, u, h}; marca sem par fica como texto.
 */
const CORES_GRIFO_ = { amarelo: '#fff176', verde: '#b9f6ca', rosa: '#f8bbd0', azul: '#b3e5fc', laranja: '#ffcc80' };
function trechosMarcados_(linha) {
  linha = String(linha || '');
  const toks = [];
  const re = /(=={(?:amarelo|verde|rosa|azul|laranja)}|==|\*\*|__|\*)/g;
  let ult = 0, m;
  while ((m = re.exec(linha))) { if (m.index > ult) toks.push({ t: linha.slice(ult, m.index) }); toks.push({ m: m[1] }); ult = re.lastIndex; }
  if (ult < linha.length) toks.push({ t: linha.slice(ult) });
  const tipo = function (x) { return x.indexOf('==') === 0 ? 'h' : x === '**' ? 'b' : x === '__' ? 'u' : 'i'; };
  const cont = { h: 0, b: 0, u: 0, i: 0 };
  toks.forEach(function (k) { if (k.m) cont[tipo(k.m)]++; });
  Object.keys(cont).forEach(function (ty) { if (cont[ty] % 2) { for (let j = toks.length - 1; j >= 0; j--) if (toks[j].m && tipo(toks[j].m) === ty) { toks[j] = { t: toks[j].m }; break; } } });
  const st = { b: false, i: false, u: false, h: '' }, out = [];
  toks.forEach(function (k) {
    if (k.m) {
      const ty = tipo(k.m);
      { if (ty === 'h') st.h = st.h ? '' : ((k.m.match(/{(\w+)}/) || [0, 'amarelo'])[1]); else st[ty] = !st[ty]; return; }
    }
    if (!k.t) return;
    const ant = out[out.length - 1];
    if (ant && ant.b === st.b && ant.i === st.i && ant.u === st.u && ant.h === st.h) ant.t += k.t;
    else out.push({ t: k.t, b: st.b, i: st.i, u: st.u, h: st.h });
  });
  return out;
}
function textoSemMarcas_(s) {
  return String(s || '').split('\n').map(function (l) { return trechosMarcados_(l).map(function (x) { return x.t; }).join(''); }).join('\n');
}

function resumo_(s, n) {
  s = textoSemMarcas_(s).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
