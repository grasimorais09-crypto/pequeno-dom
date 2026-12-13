/**
 * PEQUENO DOM — Compartilhamento seletivo e exportação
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
