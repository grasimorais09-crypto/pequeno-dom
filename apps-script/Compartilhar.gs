/**
 * REEDIFICAR — Compartilhamento seletivo e exportação
 *
 * Compartilhar: cria uma CÓPIA FIXA (snapshot) só do item escolhido, guardada na aba
 * "compartilhamentos". O projeto separado "Pequeno Dom - Público" mostra essa cópia por um link
 * com token, prazo de validade e revogação. Edições posteriores não vazam para o link.
 *
 * Exportar: gera Google Doc, PDF ou DOCX na pasta "Pequeno Dom/Exportações" do seu Drive.
 */

const MODULOS_COMPARTILHAVEIS = ['diario','estudos','escritos','testemunhos','colecoes','biblioteca'];

/* =========================== CONTEÚDO =========================== */

/** Monta o conteúdo em blocos: {tipo:'titulo'|'subtitulo'|'texto'|'meta'|'versiculo', texto, ref} */
function montarConteudo_(modulo, id, op) {
  op = op || {};
  const r = registroBruto_(modulo, id);
  if (r['ExcluidoEm']) throw new Error('Este item está na lixeira.');
  const blocos = [];
  const tz = Session.getScriptTimeZone();
  const data = function (d) { return d instanceof Date ? Utilities.formatDate(d, tz, 'dd/MM/yyyy') : ''; };
  let titulo = tituloDe_(modulo, r);
  let refs = String(r['Referências'] || '');

  if (modulo === 'diario') {
    blocos.push({ tipo: 'meta', texto: [data(r['Data']), r['Categoria']].filter(Boolean).join(' · ') });
    blocos.push({ tipo: 'texto', texto: String(r['Conteúdo'] || '') });
  } else if (modulo === 'estudos') {
    blocos.push({ tipo: 'meta', texto: [r['Tipo'], r['Tema']].filter(Boolean).join(' · ') });
    blocos.push({ tipo: 'texto', texto: String(r['Conteúdo'] || '') });
  } else if (modulo === 'escritos') {
    blocos.push({ tipo: 'meta', texto: (r['Projeto'] || '') + ' · Capítulo ' + (r['Capítulo'] || '') });
    blocos.push({ tipo: 'texto', texto: String(r['Conteúdo'] || '') });
  } else if (modulo === 'testemunhos') {
    let roteiros = {};
    try { roteiros = JSON.parse(r['Roteiros'] || '{}'); } catch (e) { roteiros = {}; }
    const dur = String(op.duracao || '');
    if (dur && roteiros[dur]) {
      blocos.push({ tipo: 'meta', texto: 'Roteiro de ' + dur + ' minutos' });
      blocos.push({ tipo: 'texto', texto: String(roteiros[dur]) });
    } else {
      if (r['Resumo']) blocos.push({ tipo: 'texto', texto: String(r['Resumo']) });
      let exps = [];
      try { exps = JSON.parse(r['Experiências'] || '[]'); } catch (e) { exps = []; }
      exps.forEach(function (x) {
        blocos.push({ tipo: 'subtitulo', texto: [x.data, x.titulo].filter(Boolean).join(' — ') });
        if (x.descricao) blocos.push({ tipo: 'texto', texto: String(x.descricao) });
      });
    }
  } else if (modulo === 'colecoes') {
    titulo = String(r['Nome'] || titulo);
    if (r['Descrição']) blocos.push({ tipo: 'texto', texto: String(r['Descrição']) });
  } else if (modulo === 'biblioteca') {
    blocos.push({ tipo: 'meta', texto: [r['Autor'], r['Tipo']].filter(Boolean).join(' · ') });
    if (r['Resumo']) { blocos.push({ tipo: 'subtitulo', texto: 'Resumo' }); blocos.push({ tipo: 'texto', texto: String(r['Resumo']) }); }
    if (r['Citações']) { blocos.push({ tipo: 'subtitulo', texto: 'Citações' }); blocos.push({ tipo: 'texto', texto: String(r['Citações']) }); }
  } else {
    throw new Error('Este tipo de conteúdo não pode ser compartilhado.');
  }

  let atribuicao = '';
  if (refs && op.incluirVersiculos !== false) {
    const p = obterPassagem(refs);
    if (p.passagens.length) {
      blocos.push({ tipo: 'subtitulo', texto: 'Referências bíblicas' });
      p.passagens.forEach(function (x) {
        blocos.push({ tipo: 'versiculo', ref: x.label, texto: x.versos.map(function (v) { return (x.versos.length > 1 ? v.v + ' ' : '') + v.t; }).join(' ') });
      });
      atribuicao = p.atribuicao;
    }
  } else if (refs) {
    blocos.push({ tipo: 'meta', texto: 'Referências: ' + refs });
  }
  return { titulo: titulo, blocos: blocos.filter(function (b) { return b.texto || b.ref; }), atribuicao: atribuicao };
}

/* ========================== COMPARTILHAR ========================== */

function criarCompartilhamento(modulo, id, opcoes) {
  exigirSessao_();
  if (MODULOS_COMPARTILHAVEIS.indexOf(modulo) === -1) throw new Error('Este tipo de conteúdo não pode ser compartilhado.');
  opcoes = opcoes || {};
  const conteudo = montarConteudo_(modulo, id, opcoes);
  const json = JSON.stringify(conteudo);
  if (json.length > LIMITE_CELULA) throw new Error('Este conteúdo é grande demais para um link. Use "Exportar" para gerar um PDF e compartilhe pelo Drive.');
  const dias = Math.max(0, Math.min(365, Number(opcoes.dias) || 0));
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const agora = new Date();
  const expira = dias ? new Date(agora.getTime() + dias * 86400000) : '';
  return withLock_(function () {
    const sh = sheet_('compartilhamentos');
    const t = readTable_(sh);
    const cid = Utilities.getUuid();
    writeRecord_(sh, t, -1, {
      'ID': cid, 'Token': token, 'Módulo': modulo, 'RegistroId': String(id), 'Título': conteudo.titulo,
      'Conteúdo': json, 'ExpiraEm': expira, 'Status': 'Ativo', 'Acessos': 0, 'CriadoEm': agora
    });
    return { ok: true, id: cid, link: linkPublico_(token), expiraEm: expira ? expira.toISOString() : '',
      aviso: linkPublico_(token) ? '' : 'Configure a URL do app público em Configurações > Compartilhamento para gerar o link.' };
  });
}

function linkPublico_(token) {
  const base = String(getSetting_('URLPublica') || '');
  if (!base) return '';
  return base + (base.indexOf('?') === -1 ? '?' : '&') + 'c=' + token;
}

function listarCompartilhamentos() {
  exigirSessao_();
  const t = readTable_(sheet_('compartilhamentos'));
  const agora = Date.now();
  const out = [];
  for (let i = t.values.length - 1; i >= 1; i--) {
    const r = rowObj_(t, t.values[i]);
    if (!r['ID']) continue;
    let status = r['Status'];
    if (status === 'Ativo' && r['ExpiraEm'] instanceof Date && r['ExpiraEm'].getTime() < agora) status = 'Expirado';
    out.push({ id: String(r['ID']), titulo: String(r['Título'] || ''), modulo: r['Módulo'], rotulo: (MODULOS[r['Módulo']] || {}).rotulo || '',
      status: status, expiraEm: toIso_(r['ExpiraEm']), criadoEm: toIso_(r['CriadoEm']), acessos: Number(r['Acessos']) || 0,
      ultimoAcesso: toIso_(r['ÚltimoAcesso']), link: status === 'Ativo' ? linkPublico_(r['Token']) : '' });
  }
  return out;
}

function revogarCompartilhamento(id) {
  exigirSessao_();
  return withLock_(function () {
    const sh = sheet_('compartilhamentos');
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Compartilhamento não encontrado.');
    writeRecord_(sh, t, idx, { 'Status': 'Revogado', 'RevogadoEm': new Date() });
    return { ok: true };
  });
}

/* ============================ EXPORTAR ============================ */

function exportarRegistro(modulo, id, formato, opcoes) {
  exigirSessao_();
  const c = montarConteudo_(modulo, id, opcoes || {});
  return gerarArquivo_(c.titulo, [c], formato);
}

function exportarProjeto(projetoId, formato) {
  exigirSessao_();
  const proj = registroBruto_('projetos', projetoId);
  const caps = listarRegistros('escritos', { ProjetoId: projetoId }).itens;
  const partes = caps.map(function (cap) {
    const r = registroBruto_('escritos', cap['ID']);
    return { titulo: 'Capítulo ' + r['Capítulo'] + ' — ' + r['Título'], blocos: [{ tipo: 'texto', texto: String(r['Conteúdo'] || '') }] };
  });
  if (proj['Descrição']) partes.unshift({ titulo: '', blocos: [{ tipo: 'meta', texto: String(proj['Descrição']) }] });
  return gerarArquivo_(String(proj['Título']), partes, formato, true);
}

function gerarArquivo_(titulo, partes, formato, livro) {
  formato = formato || 'doc';
  const tz = Session.getScriptTimeZone();
  const nome = titulo + ' — ' + Utilities.formatDate(new Date(), tz, 'dd-MM-yyyy HH.mm');
  const doc = DocumentApp.create(nome);
  const body = doc.getBody();
  body.setMarginLeft(72).setMarginRight(72);
  body.appendParagraph(titulo).setHeading(DocumentApp.ParagraphHeading.TITLE);
  const atribs = {};
  partes.forEach(function (p, i) {
    if (p.titulo && (livro || partes.length > 1)) {
      if (livro && i > 0) body.appendPageBreak();
      body.appendParagraph(p.titulo).setHeading(DocumentApp.ParagraphHeading.HEADING1);
    }
    (p.blocos || []).forEach(function (b) {
      if (b.tipo === 'meta') body.appendParagraph(b.texto).setItalic(true).setForegroundColor('#646b82');
      else if (b.tipo === 'subtitulo') body.appendParagraph(b.texto).setHeading(DocumentApp.ParagraphHeading.HEADING2);
      else if (b.tipo === 'versiculo') {
        const par = body.appendParagraph(b.ref + ' — ' + b.texto);
        par.editAsText().setBold(0, b.ref.length - 1, true);
      } else {
        String(b.texto || '').split('\n').forEach(function (linha) {
          const h = linha.match(/^(#{1,3})\s+(.*)$/);
          if (h) body.appendParagraph(h[2]).setHeading(h[1].length === 1 ? DocumentApp.ParagraphHeading.HEADING2 : DocumentApp.ParagraphHeading.HEADING3);
          else paragrafoFormatado_(body, linha);
        });
      }
    });
    if (p.atribuicao) atribs[p.atribuicao] = true;
  });
  Object.keys(atribs).forEach(function (a) { body.appendParagraph(a).setFontSize(8).setForegroundColor('#646b82'); });
  const primeiro = body.getChild(0);
  if (primeiro && primeiro.getType() === DocumentApp.ElementType.PARAGRAPH && !primeiro.asParagraph().getText()) primeiro.removeFromParent();
  doc.saveAndClose();

  const pasta = subpasta_('Exportações');
  const arquivoDoc = DriveApp.getFileById(doc.getId());
  arquivoDoc.moveTo(pasta);
  if (formato === 'doc') return { ok: true, url: doc.getUrl(), nome: nome, formato: 'Google Doc' };

  let blob;
  if (formato === 'pdf') {
    blob = arquivoDoc.getAs(MimeType.PDF).setName(nome + '.pdf');
  } else if (formato === 'docx') {
    const r = UrlFetchApp.fetch('https://docs.google.com/document/d/' + doc.getId() + '/export?format=docx', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
    });
    if (r.getResponseCode() !== 200) throw new Error('Não foi possível gerar o DOCX (código ' + r.getResponseCode() + '). O Google Doc foi criado: ' + doc.getUrl());
    blob = r.getBlob().setName(nome + '.docx');
  } else {
    throw new Error('Formato desconhecido.');
  }
  const f = pasta.createFile(blob);
  return { ok: true, url: f.getUrl(), nome: f.getName(), formato: formato.toUpperCase(), docUrl: doc.getUrl() };
}

/** Escreve uma linha no Documento aplicando negrito, itálico, sublinhado e grifo. */
function paragrafoFormatado_(body, linha) {
  const trechos = trechosMarcados_(linha);
  const par = body.appendParagraph(trechos.map(function (x) { return x.t; }).join('')).setHeading(DocumentApp.ParagraphHeading.NORMAL);
  const tx = par.editAsText();
  let pos = 0;
  trechos.forEach(function (x) {
    const fim = pos + x.t.length - 1;
    if (x.t.length) {
      if (x.b) tx.setBold(pos, fim, true);
      if (x.i) tx.setItalic(pos, fim, true);
      if (x.u) tx.setUnderline(pos, fim, true);
      if (x.h) tx.setBackgroundColor(pos, fim, CORES_GRIFO_[x.h] || '#fff176');
    }
    pos = fim + 1;
  });
  return par;
}

/* ================= DOCUMENTO DA PASTA NO DRIVE (atualização automática) =================
 * Uma pasta de estudos pode ter um documento no Drive (Word .docx ou Google Doc).
 * Sempre que um estudo da pasta é salvo, movido, excluído ou restaurado, o documento é
 * refeito com todos os estudos, na sequência (pelo número do título e, depois, pela data).
 */
const MIME_DOCX_ = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function idDoDrive_(link) {
  const s = String(link || '').trim();
  const m = s.match(/\/d\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/) || s.match(/^([-\w]{20,})$/);
  return m ? m[1] : '';
}

function pastaRegistro_(pastaId) {
  const sh = sheet_('pastas'), t = readTable_(sh);
  const idx = findRow_(t, pastaId);
  if (idx < 1) throw new Error('Pasta não encontrada.');
  return { sh: sh, t: t, idx: idx, r: rowObj_(t, t.values[idx]) };
}

function estudosDaPasta_(pastaId) {
  const t = readTable_(sheet_('estudos')), itens = [];
  for (let i = 1; i < t.values.length; i++) {
    const x = rowObj_(t, t.values[i]);
    if (x['ID'] && !x['ExcluidoEm'] && String(x['PastaId'] || '') === String(pastaId)) itens.push(x);
  }
  const num = function (x) { const m = String(x['Título'] || '').match(/^\s*(\d+)/); return m ? Number(m[1]) : 1e9; };
  const data = function (x) { return x['CriadoEm'] instanceof Date ? x['CriadoEm'].getTime() : 0; };
  itens.sort(function (a, b) { return (num(a) - num(b)) || (data(a) - data(b)) || String(a['Título']).localeCompare(String(b['Título']), 'pt-BR'); });
  return itens;
}

/** Situação do documento de uma pasta (para a tela). */
function documentoDaPasta(pastaId) {
  exigirSessao_();
  const p = pastaRegistro_(pastaId).r;
  const id = String(p['DocumentoId'] || '');
  if (!id) return { ligado: false };
  let url = '', nome = '', erro = '';
  try { const f = DriveApp.getFileById(id); url = f.getUrl(); nome = f.getName(); if (f.isTrashed()) erro = 'O documento está na lixeira do Drive.'; }
  catch (e) { erro = 'Não consegui abrir o documento no Drive (ele foi apagado ou você perdeu o acesso).'; }
  const quando = p['DocAtualizadoEm'] instanceof Date ? p['DocAtualizadoEm'] : (p['DocAtualizadoEm'] ? new Date(p['DocAtualizadoEm']) : null);
  return { ligado: true, id: id, url: url, nome: nome, erro: erro, atualizadoEm: quando && !isNaN(quando) ? Utilities.formatDate(quando, Session.getScriptTimeZone(), "dd/MM/yyyy 'às' HH:mm") : '' };
}

/** Liga a pasta a um documento existente (link do Drive) ou cria um novo (.docx) e já preenche. */
function ligarDocumentoPasta(pastaId, link) {
  exigirSessao_();
  const pr = pastaRegistro_(pastaId);
  let id = idDoDrive_(link);
  if (link && !id) throw new Error('Não reconheci esse link. Abra o arquivo no Drive e copie o link da barra de endereço.');
  if (id) {
    let f;
    try { f = DriveApp.getFileById(id); } catch (e) { throw new Error('Não consegui abrir esse arquivo. Confira se o link é de um arquivo seu no Drive.'); }
    const mt = f.getMimeType();
    if (mt !== MIME_DOCX_ && mt !== MimeType.GOOGLE_DOCS) throw new Error('Esse arquivo não é um documento do Word (.docx) nem um Google Doc.');
  } else {
    const nome = 'Estudos sobre ' + String(pr.r['Nome'] || 'a pasta') + '.docx';
    id = subpasta_('Documentos das pastas').createFile(docxDaPasta_(pastaId).setName(nome)).getId();
  }
  writeRecord_(pr.sh, pr.t, pr.idx, { 'DocumentoId': id });
  return atualizarDocumentoPasta(pastaId);
}

function desligarDocumentoPasta(pastaId) {
  exigirSessao_();
  const pr = pastaRegistro_(pastaId);
  writeRecord_(pr.sh, pr.t, pr.idx, { 'DocumentoId': '', 'DocAtualizadoEm': '' });
  PropertiesService.getScriptProperties().deleteProperty('DOC_ASSINATURA_' + pastaId);
  return { ok: true };
}

/** Refaz agora o documento da pasta. */
function atualizarDocumentoPasta(pastaId) {
  exigirSessao_();
  const pr = pastaRegistro_(pastaId);
  const id = String(pr.r['DocumentoId'] || '');
  if (!id) throw new Error('Esta pasta ainda não tem documento no Drive.');
  refazerDocumento_(pastaId, id);
  const pr2 = pastaRegistro_(pastaId);
  writeRecord_(pr2.sh, pr2.t, pr2.idx, { 'DocAtualizadoEm': new Date() });
  PropertiesService.getScriptProperties().setProperty('DOC_ASSINATURA_' + pastaId, assinaturaPasta_(pastaId));
  return documentoDaPasta(pastaId);
}

function refazerDocumento_(pastaId, arquivoId) {
  const f = DriveApp.getFileById(arquivoId);
  if (f.getMimeType() === MimeType.GOOGLE_DOCS) {
    const doc = DocumentApp.openById(arquivoId);
    escreverDocPasta_(doc.getBody(), pastaId);
    doc.saveAndClose();
    return;
  }
  const blob = docxDaPasta_(pastaId);
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files/' + arquivoId + '?uploadType=media&supportsAllDrives=true', {
    method: 'patch', contentType: MIME_DOCX_, payload: blob.getBytes(),
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) throw new Error('Não consegui atualizar o documento no Drive (código ' + r.getResponseCode() + ').');
}

/** Monta um Google Doc temporário com os estudos e devolve o .docx. */
function docxDaPasta_(pastaId) {
  const doc = DocumentApp.create('Reedificar (temporário)');
  try {
    escreverDocPasta_(doc.getBody(), pastaId);
    doc.saveAndClose();
    const r = UrlFetchApp.fetch('https://docs.google.com/document/d/' + doc.getId() + '/export?format=docx', {
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true
    });
    if (r.getResponseCode() !== 200) throw new Error('Não foi possível gerar o Word (código ' + r.getResponseCode() + ').');
    return r.getBlob().setContentType(MIME_DOCX_);
  } finally {
    try { DriveApp.getFileById(doc.getId()).setTrashed(true); } catch (e) { /* ignora */ }
  }
}

function escreverDocPasta_(body, pastaId) {
  const p = pastaRegistro_(pastaId).r;
  const estudos = estudosDaPasta_(pastaId);
  const tz = Session.getScriptTimeZone();
  const AZUL = '#080653', OURO = '#a49809', CINZA = '#666666';
  body.clear();
  body.setMarginLeft(65).setMarginRight(65).setMarginTop(65).setMarginBottom(65);
  const capa = function (texto, tam, cor, negrito, italico, antes) {
    const par = body.appendParagraph(texto).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
    par.setSpacingBefore(antes || 0).setSpacingAfter(6);
    par.editAsText().setFontSize(tam).setForegroundColor(cor).setBold(!!negrito).setItalic(!!italico).setFontFamily(tam > 30 ? 'Georgia' : 'Calibri');
    return par;
  };
  capa('ESTUDOS BÍBLICOS', 11, OURO, true, false, 160);
  capa(String(p['Nome'] || 'Estudos'), 40, AZUL, true, false, 6);
  capa('Compilado dos estudos da pasta "' + String(p['Nome'] || '') + '"', 13, '#444444', false, true);
  capa('Chamados para Reedificar · ' + estudos.length + ' estudo(s) · atualizado em ' + Utilities.formatDate(new Date(), tz, "dd/MM/yyyy 'às' HH:mm"), 10, CINZA);
  body.appendPageBreak();
  body.appendParagraph('Sumário').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  estudos.forEach(function (e) { body.appendListItem(String(e['Título'] || 'Estudo').trim()).setGlyphType(DocumentApp.GlyphType.BULLET); });
  estudos.forEach(function (e) {
    body.appendPageBreak();
    body.appendParagraph(String(e['Título'] || 'Estudo').trim()).setHeading(DocumentApp.ParagraphHeading.HEADING1);
    const meta = [e['Tipo'], e['Tema'] ? 'Tema: ' + String(e['Tema']).trim() : '', e['CriadoEm'] instanceof Date ? 'Criado em ' + Utilities.formatDate(e['CriadoEm'], tz, 'dd/MM/yyyy') : ''].filter(Boolean).join('  ·  ');
    if (meta) body.appendParagraph(meta).editAsText().setFontSize(9.5).setForegroundColor(CINZA).setItalic(true);
    if (String(e['Referências'] || '').trim()) {
      const rot = 'Passagens: ', par = body.appendParagraph(rot + String(e['Referências']).trim());
      par.editAsText().setFontSize(10).setBold(0, rot.length - 1, true).setForegroundColor(0, rot.length - 1, OURO);
    }
    String(e['Conteúdo'] || '').replace(/\r/g, '').split('\n').forEach(function (l) {
      const s = l.trim();
      if (!s) return;
      const h = s.match(/^#{1,3}\s+(.+)$/);
      if (h) { body.appendParagraph(textoSemMarcas_(h[1])).setHeading(DocumentApp.ParagraphHeading.HEADING2); return; }
      const b = s.match(/^[-•▪●]\s+(.+)$/);
      if (b) { aplicarMarcas_(body.appendListItem(' ').setGlyphType(DocumentApp.GlyphType.BULLET), b[1]); return; }
      paragrafoFormatado_(body, s);
    });
  });
  const primeiro = body.getChild(0);
  if (primeiro && primeiro.getType() === DocumentApp.ElementType.PARAGRAPH && !primeiro.asParagraph().getText() && body.getNumChildren() > 1) primeiro.removeFromParent();
}

/** Aplica negrito/itálico/sublinhado/grifo num parágrafo ou item de lista já criado. */
function aplicarMarcas_(el, linha) {
  const trechos = trechosMarcados_(linha);
  el.setText(trechos.map(function (x) { return x.t; }).join('') || ' ');
  const tx = el.editAsText();
  let pos = 0;
  trechos.forEach(function (x) {
    const fim = pos + x.t.length - 1;
    if (x.t.length) {
      if (x.b) tx.setBold(pos, fim, true);
      if (x.i) tx.setItalic(pos, fim, true);
      if (x.u) tx.setUnderline(pos, fim, true);
      if (x.h) tx.setBackgroundColor(pos, fim, CORES_GRIFO_[x.h] || '#fff176');
    }
    pos = fim + 1;
  });
  return el;
}

/** "Retrato" dos estudos da pasta: se não mudou, não refaz o documento. */
function assinaturaPasta_(pastaId) {
  const partes = estudosDaPasta_(pastaId).map(function (x) {
    const d = x['AtualizadoEm'] instanceof Date ? x['AtualizadoEm'].getTime() : String(x['AtualizadoEm'] || '');
    return x['ID'] + '@' + d + '#' + String(x['Título'] || '');
  });
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, partes.join('|'), Utilities.Charset.UTF_8));
}

/** Pede a atualização dos documentos em segundo plano (cerca de 1 minuto depois). */
function agendarDocsPastas_() {
  const t = readTable_(sheet_('pastas'));
  let algum = false;
  for (let i = 1; i < t.values.length; i++) { const r = rowObj_(t, t.values[i]); if (r['DocumentoId'] && !r['ExcluidoEm']) { algum = true; break; } }
  if (!algum) return;
  const props = PropertiesService.getScriptProperties();
  const ja = Number(props.getProperty('DOCS_AGENDADO') || 0);
  if (ja && Date.now() - ja < 10 * 60 * 1000) return;
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'processarDocsPastas') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('processarDocsPastas').timeBased().after(60 * 1000).create();
  props.setProperty('DOCS_AGENDADO', String(Date.now()));
}

/** Gatilho: refaz os documentos das pastas cujos estudos mudaram. */
function processarDocsPastas(e) {
  if (!(e && e.triggerUid)) exigirSessao_(); // só o gatilho roda sem sessão
  if (e && e.triggerUid) ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getUniqueId() === e.triggerUid) ScriptApp.deleteTrigger(tr); });
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('DOCS_AGENDADO');
  const t = readTable_(sheet_('pastas'));
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (!r['DocumentoId'] || r['ExcluidoEm']) continue;
    const pid = String(r['ID']);
    try {
      const ass = assinaturaPasta_(pid);
      if (props.getProperty('DOC_ASSINATURA_' + pid) === ass) continue;
      refazerDocumento_(pid, String(r['DocumentoId']));
      const pr = pastaRegistro_(pid);
      writeRecord_(pr.sh, pr.t, pr.idx, { 'DocAtualizadoEm': new Date() });
      props.setProperty('DOC_ASSINATURA_' + pid, ass);
    } catch (err) { console.error('Documento da pasta ' + pid + ': ' + err.message); }
  }
}
