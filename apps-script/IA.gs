/**
 * REEDIFICAR — Assistente IA (Google Gemini)
 *
 * Princípios:
 *  - A IA só roda quando a usuária clica em uma ação (nada automático em segundo plano,
 *    exceto o índice semântico se ela ativar a atualização automática).
 *  - Toda resposta vira uma SUGESTÃO registrada em "ia_sugestoes" com status Pendente.
 *    Nada é aplicado ao conteúdo sem o clique em "Aprovar".
 *  - Referências bíblicas sugeridas são validadas; o texto bíblico mostrado vem sempre da
 *    versão licenciada, nunca da IA.
 *  - A chave fica em Propriedades do Script (GEMINI_API_KEY), nunca no navegador.
 */

const IA_MODELO_PADRAO = 'gemini-flash-latest';
const IA_EMBED_MODELO = 'gemini-embedding-001';
const IA_DIM = 768;
const IA_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';

const IA_REGRAS = [
  'Você é o assistente do Chamados para Reedificar, um aplicativo pessoal de vida espiritual cristã da autora.',
  'Regras obrigatórias:',
  '1. Nunca escreva o texto de versículos de memória. Para mencionar uma passagem, use apenas a REFERÊNCIA (ex.: "João 3:16"). O texto bíblico, quando necessário, é fornecido pelo aplicativo na mensagem.',
  '2. Separe com clareza: contexto histórico/literário, interpretações (diga que são interpretações e, quando existirem, mencione que há leituras diferentes entre tradições cristãs), sugestões e reflexões.',
  '3. Nunca apresente uma interpretação como revelação divina, profecia ou mensagem de Deus para a autora.',
  '4. Preserve a voz, o estilo, as experiências e a intenção da autora. Nunca invente fatos da vida dela; quando faltar informação, indique [completar: ...].',
  '5. Escreva em português do Brasil, com tom acolhedor, respeitoso e sem exageros.',
  '6. Responda SOMENTE com um objeto JSON válido, exatamente no formato pedido.'
].join('\n');

const CATEGORIAS = {
  diario: ['Oração','Gratidão','Reflexão','Experiência pessoal','Sonho','Aprendizado','Pregação/Mensagem','Momento importante'],
  estudos: ['Livro da Bíblia','Personagem','Tema','Passagem','Contexto histórico','Pregação','Anotação pessoal'],
  biblioteca: ['Livro','Material de estudo','PDF/Documento','Artigo','Mensagem/Pregação','Outro']
};

/* ============================== STATUS ============================== */

function iaKey_() { return PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || ''; }

function iaStatus() {
  exigirSessao_();
  return {
    chave: !!iaKey_(),
    ativa: String(getSetting_('IAAtiva')) === 'sim' && !!iaKey_(),
    modelo: String(getSetting_('IAModelo') || IA_MODELO_PADRAO),
    avisoLido: String(getSetting_('IAAvisoLido')) === 'sim',
    indice: statusIndiceRapido_()
  };
}

function salvarChaveGemini(chave) {
  exigirSessao_();
  chave = String(chave || '').trim();
  if (!/^[A-Za-z0-9_\-]{30,80}$/.test(chave)) throw new Error('Essa chave não parece válida. Copie a chave completa do Google AI Studio.');
  const r = UrlFetchApp.fetch(IA_URL.replace(/models\/$/, 'models') + '?pageSize=1', {
    headers: { 'x-goog-api-key': chave }, muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) throw new Error('O Google recusou a chave (código ' + r.getResponseCode() + ').');
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', chave);
  return iaStatus();
}

function removerChaveGemini() {
  exigirSessao_();
  PropertiesService.getScriptProperties().deleteProperty('GEMINI_API_KEY');
  setSetting_('IAAtiva', 'nao');
  return iaStatus();
}

function exigirIA_() {
  if (!iaKey_()) throw new Error('A IA ainda não está configurada. Vá em Configurações > Assistente IA e informe a chave do Gemini.');
  if (String(getSetting_('IAAtiva')) !== 'sim') throw new Error('A IA está desligada. Ative em Configurações > Assistente IA.');
}

/* ============================ CHAMADAS ============================== */

function gemini_(prompt, opts) {
  exigirIA_();
  opts = opts || {};
  const modelo = String(getSetting_('IAModelo') || IA_MODELO_PADRAO);
  const payload = {
    systemInstruction: { parts: [{ text: IA_REGRAS }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: opts.temp == null ? 0.4 : opts.temp, responseMimeType: 'application/json', maxOutputTokens: 16384 }
  };
  const resp = chamarGemini_(modelo, payload);
  const j = JSON.parse(resp.getContentText());
  if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error('O Gemini bloqueou esta solicitação (' + j.promptFeedback.blockReason + ').');
  const cand = (j.candidates || [])[0];
  const texto = cand && cand.content && cand.content.parts ? cand.content.parts.map(function (p) { return p.text || ''; }).join('') : '';
  if (!texto) throw new Error('O Gemini não retornou resposta' + (cand && cand.finishReason ? ' (' + cand.finishReason + ')' : '') + '.');
  return parseJsonIA_(texto);
}

// Se o modelo escolhido estiver sobrecarregado (503) ou sem cota (429), tenta estes, nesta ordem.
const IA_MODELOS_RESERVA = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest'];

/**
 * Chama o Gemini com novas tentativas (espera crescente) e, se precisar, modelos de reserva.
 * Devolve a resposta 200 ou lança um erro com explicação em português.
 */
function chamarGemini_(modelo, payload) {
  const modelos = [modelo].concat(IA_MODELOS_RESERVA).filter(function (m, i, a) { return m && a.indexOf(m) === i; });
  let ultimo = 0, corpo = '';
  for (let k = 0; k < modelos.length; k++) {
    for (let i = 0; i < 3; i++) {
      const resp = UrlFetchApp.fetch(IA_URL + encodeURIComponent(modelos[k]) + ':generateContent', {
        method: 'post', contentType: 'application/json', payload: JSON.stringify(payload),
        headers: { 'x-goog-api-key': iaKey_() }, muteHttpExceptions: true
      });
      const c = resp.getResponseCode();
      if (c === 200) return resp;
      ultimo = c; corpo = resp.getContentText();
      if (c === 500 || c === 503) { Utilities.sleep(2000 * Math.pow(2, i)); continue; }
      break; // 429, 404, 400...: vai para o próximo modelo (ou para o erro)
    }
    if (ultimo !== 429 && ultimo !== 500 && ultimo !== 503 && !(ultimo === 404 && k > 0)) {
      if (ultimo === 404 && k === 0) continue; // modelo configurado não existe mais: tenta os de reserva
      break;
    }
  }
  if (ultimo === 503 || ultimo === 500) throw new Error('O Gemini está sobrecarregado agora (muita gente usando ao mesmo tempo). Tentei de novo e com outros modelos, sem sucesso. Espere alguns minutos e tente outra vez.');
  if (ultimo === 429) throw new Error('Limite de uso do Gemini atingido. Aguarde um pouco e tente de novo.');
  if (ultimo === 404) throw new Error('Modelo "' + modelo + '" não encontrado. Ajuste o modelo em Configurações > Assistente IA.');
  throw new Error('Erro do Gemini (' + ultimo + '): ' + String(corpo).slice(0, 250));
}

/**
 * Resposta em texto, com pesquisa no Google (quando "web" é true) e as fontes consultadas.
 * Se a pesquisa não estiver disponível na conta (limite ou modelo), responde sem ela e avisa.
 */
function geminiPesquisa_(prompt, opts) {
  exigirIA_();
  opts = opts || {};
  const modelo = String(getSetting_('IAModelo') || IA_MODELO_PADRAO);
  const chamar = function (comWeb) {
    const payload = {
      systemInstruction: { parts: [{ text: IA_REGRAS_TEXTO }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: opts.temp == null ? 0.3 : opts.temp, maxOutputTokens: 8192 }
    };
    if (comWeb) payload.tools = [{ google_search: {} }];
    return chamarGemini_(modelo, payload);
  };
  let usouWeb = !!opts.web, aviso = '';
  let resp;
  if (usouWeb) {
    try { resp = chamar(true); }
    catch (e) { aviso = 'A pesquisa na internet não está disponível agora; a resposta usa só o conhecimento da IA.'; usouWeb = false; }
  }
  if (!resp) resp = chamar(false);
  const j = JSON.parse(resp.getContentText());
  if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error('O Gemini bloqueou esta solicitação (' + j.promptFeedback.blockReason + ').');
  const cand = (j.candidates || [])[0] || {};
  const texto = cand.content && cand.content.parts ? cand.content.parts.map(function (p) { return p.text || ''; }).join('') : '';
  if (!texto) throw new Error('O Gemini não retornou resposta' + (cand.finishReason ? ' (' + cand.finishReason + ')' : '') + '.');
  const vistos = {};
  const fontes = (((cand.groundingMetadata || {}).groundingChunks) || []).map(function (g) { return g.web || {}; })
    .filter(function (w) { if (!w.uri || vistos[w.uri]) return false; vistos[w.uri] = 1; return true; })
    .slice(0, 8).map(function (w) { return { titulo: String(w.title || w.uri), url: String(w.uri) }; });
  return { texto: texto, fontes: fontes, usouWeb: usouWeb && fontes.length > 0, aviso: aviso };
}

const IA_REGRAS_TEXTO = IA_REGRAS.split('\n').filter(function (l) { return l.indexOf('6.') !== 0; }).join('\n') +
  '\n6. Responda em texto simples (sem tabelas), com parágrafos curtos e subtítulos iniciados por "## " quando ajudar.';

function parseJsonIA_(texto) {
  let t = String(texto).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch (e) {
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a !== -1 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e2) { /* cai abaixo */ } }
    throw new Error('A resposta da IA veio em formato inesperado. Tente novamente.');
  }
}

/** Embeddings normalizados. tipo: RETRIEVAL_DOCUMENT | RETRIEVAL_QUERY */
function embed_(textos, tipo) {
  exigirIA_();
  const out = [];
  for (let i = 0; i < textos.length; i += 50) {
    const lote = textos.slice(i, i + 50);
    const payload = { requests: lote.map(function (t) {
      return { model: 'models/' + IA_EMBED_MODELO, content: { parts: [{ text: t }] }, taskType: tipo, outputDimensionality: IA_DIM };
    }) };
    let resp;
    for (let k = 0; k < 3; k++) {
      resp = UrlFetchApp.fetch(IA_URL + IA_EMBED_MODELO + ':batchEmbedContents', {
        method: 'post', contentType: 'application/json', payload: JSON.stringify(payload),
        headers: { 'x-goog-api-key': iaKey_() }, muteHttpExceptions: true
      });
      const c = resp.getResponseCode();
      if (c === 429 || c >= 500) { Utilities.sleep(2000 * (k + 1)); continue; }
      break;
    }
    if (resp.getResponseCode() !== 200) throw new Error('Erro ao gerar o índice de significado (' + resp.getResponseCode() + '): ' + resp.getContentText().slice(0, 200));
    JSON.parse(resp.getContentText()).embeddings.forEach(function (e) { out.push(normalizar_(e.values)); });
  }
  return out;
}

function normalizar_(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  s = Math.sqrt(s) || 1;
  return v.map(function (x) { return Math.round((x / s) * 10000) / 10000; });
}

function dot_(a, b) {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}

/* ========================= SUGESTÕES DA IA ========================== */

function iaSugerir(tipo, entrada) {
  exigirSessao_();
  const def = IA_TIPOS[tipo];
  if (!def) throw new Error('Ação de IA desconhecida: ' + tipo);
  entrada = entrada || {};
  const ctx = def.preparar(entrada);
  const bruto = def.executar ? def.executar(ctx) : gemini_(ctx.prompt, { temp: def.temp });
  const resultado = def.validar ? def.validar(bruto, ctx) : bruto;
  const id = registrarSugestao_(ctx.modulo || entrada.modulo || '', ctx.registroId || entrada.id || '', tipo, entrada, resultado);
  return { id: id, tipo: tipo, resultado: resultado };
}

function registrarSugestao_(modulo, registroId, tipo, entrada, resultado) {
  const sh = sheet_('ia_sugestoes');
  const t = readTable_(sh);
  const id = Utilities.getUuid();
  writeRecord_(sh, t, -1, {
    'ID': id, 'Módulo': modulo, 'RegistroId': String(registroId || ''), 'Tipo': tipo,
    'Entrada': JSON.stringify(entrada).slice(0, 2000), 'Resultado': JSON.stringify(resultado).slice(0, LIMITE_CELULA),
    'Status': 'Pendente', 'CriadoEm': new Date()
  });
  return id;
}

/**
 * decisao: 'Aprovada' | 'Rejeitada'. aplicar (opcional): para "conexoes", {vinculos:[{tipo,id}], origem:{tipo,id}}.
 */
function iaDecidir(id, decisao, aplicar) {
  exigirSessao_();
  if (['Aprovada','Rejeitada'].indexOf(decisao) === -1) throw new Error('Decisão inválida.');
  let criados = 0;
  if (decisao === 'Aprovada' && aplicar && aplicar.origem && aplicar.vinculos) {
    aplicar.vinculos.forEach(function (v) {
      const r = criarVinculo({ OrigemTipo: aplicar.origem.tipo, OrigemId: aplicar.origem.id, DestinoTipo: v.tipo, DestinoId: v.id,
        Observação: String(v.motivo || '').slice(0, 300), CriadoPor: 'IA (aprovada)' });
      if (r.ok && !r.duplicado) criados++;
    });
  }
  return withLock_(function () {
    const sh = sheet_('ia_sugestoes');
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Sugestão não encontrada.');
    writeRecord_(sh, t, idx, { 'Status': decisao, 'DecididoEm': new Date() });
    return { ok: true, vinculosCriados: criados };
  });
}

function listarSugestoes(status) {
  exigirSessao_();
  const t = readTable_(sheet_('ia_sugestoes'));
  const out = [];
  for (let i = t.values.length - 1; i >= 1 && out.length < 100; i--) {
    const r = rowObj_(t, t.values[i]);
    if (status && r['Status'] !== status) continue;
    let resultado = null;
    try { resultado = JSON.parse(r['Resultado']); } catch (e) { resultado = null; }
    out.push({ id: String(r['ID']), modulo: r['Módulo'], registroId: String(r['RegistroId'] || ''), tipo: r['Tipo'],
      status: r['Status'], criadoEm: toIso_(r['CriadoEm']), decididoEm: toIso_(r['DecididoEm']), resultado: resultado });
  }
  return out;
}

function contarSugestoesPendentes_() {
  try {
    const t = readTable_(sheet_('ia_sugestoes'));
    let n = 0;
    for (let i = 1; i < t.values.length; i++) if (t.values[i][t.c['Status']] === 'Pendente') n++;
    return n;
  } catch (e) { return 0; }
}

/* ======================= VALIDAÇÃO DE REFERÊNCIAS =================== */

function validarRefsIA_(lista) {
  const ok = [], descartadas = [];
  (lista || []).forEach(function (item) {
    const txt = typeof item === 'string' ? item : (item && (item.ref || item.referencia));
    const r = parseRef(txt);
    if (r) ok.push({ id: r.id, label: r.label, motivo: typeof item === 'object' ? String(item.motivo || '') : '' });
    else if (txt) descartadas.push(String(txt));
  });
  return { refs: ok, descartadas: descartadas };
}

function blocoPassagem_(refs) {
  const p = obterPassagem(refs);
  return p.passagens.map(function (x) {
    return '[' + x.label + ' — ' + p.versao + ']\n' + x.versos.map(function (v) { return v.v + ' ' + v.t; }).join('\n');
  }).join('\n\n');
}

function textoRegistro_(modulo, r) {
  const cfg = mod_(modulo);
  return cfg.texto.map(function (k) {
    const v = textoLegivel_(k, r[k]);
    return v ? k + ': ' + v : '';
  }).filter(Boolean).join('\n');
}

function registroBruto_(modulo, id) {
  const t = readTable_(sheet_(mod_(modulo).aba));
  const idx = findRow_(t, id);
  if (idx < 1) throw new Error('Registro não encontrado.');
  return rowObj_(t, t.values[idx]);
}

/* ============================ AÇÕES DE IA =========================== */

const IA_TIPOS = {

  classificar: {
    temp: 0.2,
    preparar: function (e) {
      const cats = CATEGORIAS[e.modulo] || [];
      const tagsExistentes = tagsExistentes_(e.modulo).slice(0, 60);
      const campos = e.campos || {};
      const texto = Object.keys(campos).map(function (k) { return k + ': ' + String(campos[k] || '').slice(0, 6000); }).join('\n');
      return { modulo: e.modulo, registroId: e.id, cats: cats, prompt:
        'Analise o registro abaixo e sugira classificação.\n' +
        (cats.length ? 'Categorias permitidas (escolha exatamente uma): ' + cats.join(', ') + '\n' : '') +
        'Etiquetas que a autora já usa (prefira reutilizar): ' + (tagsExistentes.join(', ') || 'nenhuma') + '\n\n' +
        'REGISTRO:\n' + texto + '\n\n' +
        'Formato: {"categoria": string, "tags": [até 6 strings curtas, minúsculas], "referencias": [{"ref": "Livro cap:vers", "motivo": string}] (até 4, só se realmente relacionadas), "observacao": string curta}' };
    },
    validar: function (r, ctx) {
      const v = validarRefsIA_(r.referencias);
      return { categoria: ctx.cats.indexOf(r.categoria) !== -1 ? r.categoria : '',
        tags: (r.tags || []).map(function (t) { return String(t).toLowerCase().trim(); }).filter(Boolean).slice(0, 6),
        referencias: v.refs, descartadas: v.descartadas, observacao: String(r.observacao || '') };
    }
  },

  conexoes: {
    temp: 0.2,
    preparar: function (e) {
      const r = registroBruto_(e.modulo, e.id);
      const candidatos = candidatosConexao_(e.modulo, e.id, r);
      const lista = candidatos.map(function (c, i) { return 'C' + (i + 1) + ' [' + MODULOS[c.modulo].rotulo + '] ' + c.titulo + ' — ' + c.trecho; }).join('\n');
      return { modulo: e.modulo, registroId: e.id, candidatos: candidatos, prompt:
        'Sugira conexões entre o REGISTRO ATUAL e outros registros da autora, e passagens bíblicas relacionadas.\n\n' +
        'REGISTRO ATUAL:\n' + textoRegistro_(e.modulo, r).slice(0, 6000) + '\n\nOUTROS REGISTROS:\n' + (lista || '(nenhum)') + '\n\n' +
        'Formato: {"conexoes": [{"codigo": "C1", "motivo": string}] (até 6, só relações reais de tema/assunto), ' +
        '"referencias": [{"ref": "Livro cap:vers", "motivo": string}] (até 4)}' };
    },
    validar: function (r, ctx) {
      const con = [];
      (r.conexoes || []).forEach(function (c) {
        const n = Number(String(c.codigo || '').replace(/\D/g, '')) - 1;
        const cand = ctx.candidatos[n];
        if (cand && !con.some(function (x) { return x.id === cand.id; })) {
          con.push({ tipo: cand.modulo, id: cand.id, titulo: cand.titulo, rotulo: MODULOS[cand.modulo].rotulo, motivo: String(c.motivo || '') });
        }
      });
      const v = validarRefsIA_(r.referencias);
      return { conexoes: con, referencias: v.refs, descartadas: v.descartadas };
    }
  },

  explicar: {
    temp: 0.3,
    preparar: function (e) {
      const ref = parseRef(e.ref);
      if (!ref) throw new Error('Referência inválida.');
      return { modulo: 'biblia', registroId: ref.id, ref: ref, prompt:
        'Explique a passagem abaixo considerando seu contexto. O texto foi fornecido pelo aplicativo.\n\n' + blocoPassagem_(ref.id) + '\n\n' +
        'Formato: {"contexto": string (autor, destinatários, momento histórico, gênero literário), "explicacao": string, ' +
        '"interpretacoes": [{"perspectiva": string, "resumo": string}] (1 a 3; indique quando houver divergência entre tradições), ' +
        '"relacionadas": [{"ref": "Livro cap:vers", "motivo": string}] (até 4), "reflexao": string (sugestão pessoal, sem tom de revelação), ' +
        '"perguntas": [até 3 perguntas para meditação]}' };
    },
    validar: function (r, ctx) {
      const v = validarRefsIA_(r.relacionadas);
      return { ref: { id: ctx.ref.id, label: ctx.ref.label }, contexto: String(r.contexto || ''), explicacao: String(r.explicacao || ''),
        interpretacoes: (r.interpretacoes || []).slice(0, 3), relacionadas: v.refs, descartadas: v.descartadas,
        reflexao: String(r.reflexao || ''), perguntas: (r.perguntas || []).slice(0, 3) };
    }
  },

  comparar: {
    temp: 0.3,
    preparar: function (e) {
      const p = parseRefs(e.refs).refs;
      if (p.length < 2) throw new Error('Informe pelo menos duas referências separadas por ";".');
      return { modulo: 'biblia', registroId: p.map(function (x) { return x.id; }).join(';'), prompt:
        'Compare as passagens abaixo.\n\n' + blocoPassagem_(p.slice(0, 4).map(function (x) { return x.id; }).join(';')) + '\n\n' +
        'Formato: {"emComum": [strings], "diferencas": [strings], "contextos": [{"ref": string, "contexto": string}], "observacoes": string}' };
    }
  },

  organizarEstudo: {
    temp: 0.4,
    preparar: function (e) {
      const c = e.campos || {};
      return { modulo: 'estudos', registroId: e.id, prompt:
        'Organize o estudo bíblico abaixo em uma estrutura clara, aproveitando o conteúdo que a autora já escreveu (não descarte ideias dela).\n\n' +
        'Título: ' + (c['Título'] || '') + '\nTipo: ' + (c['Tipo'] || '') + '\nTema: ' + (c['Tema'] || '') + '\nReferências: ' + (c['Referências'] || '') +
        '\nConteúdo atual:\n' + String(c['Conteúdo'] || '').slice(0, 20000) + '\n\n' +
        'Formato: {"secoes": [{"titulo": string, "pontos": [strings], "referencias": ["Livro cap:vers"]}], "observacoes": string}' };
    },
    validar: function (r) {
      const desc = [];
      const secoes = (r.secoes || []).map(function (s) {
        const v = validarRefsIA_(s.referencias);
        desc.push.apply(desc, v.descartadas);
        return { titulo: String(s.titulo || ''), pontos: (s.pontos || []).map(String), referencias: v.refs };
      });
      return { secoes: secoes, observacoes: String(r.observacoes || ''), descartadas: desc };
    }
  },

  revisarTexto: {
    temp: 0.3,
    preparar: function (e) {
      const texto = String(e.texto || '');
      if (!texto.trim()) throw new Error('Não há texto para revisar.');
      if (texto.length > 30000) throw new Error('O texto tem mais de 30 mil caracteres. Revise por partes (selecione um trecho).');
      return { modulo: e.modulo || 'escritos', registroId: e.id, prompt:
        'Revise o texto da autora. Corrija ortografia, gramática e pontuação, e melhore a clareza e a fluidez com o MÍNIMO de alterações. ' +
        'Preserve a voz, o vocabulário, o ritmo, as expressões de fé, a história e a intenção dela. Não acrescente fatos, ' +
        'não mude o sentido, não deixe o texto formal ou genérico.' +
        (e.instrucao ? '\nPedido específico da autora: ' + String(e.instrucao).slice(0, 500) : '') +
        '\n\nTEXTO:\n' + texto + '\n\n' +
        'Formato: {"textoRevisado": string, "alteracoes": [strings curtas explicando as principais mudanças]}' };
    },
    validar: function (r) {
      return { textoRevisado: String(r.textoRevisado || ''), alteracoes: (r.alteracoes || []).map(String).slice(0, 15) };
    }
  },

  estruturarLivro: {
    temp: 0.5,
    preparar: function (e) {
      const proj = registroBruto_('projetos', e.projetoId);
      const caps = listarRegistros('escritos', { ProjetoId: e.projetoId }).itens;
      const lista = caps.map(function (c) { return 'Capítulo ' + c['Capítulo'] + ' — ' + c['Título'] + ': ' + resumo_(c['Conteúdo'], 500); }).join('\n');
      return { modulo: 'projetos', registroId: e.projetoId, prompt:
        'Ajude a estruturar o livro "' + proj['Título'] + '". Descrição: ' + (proj['Descrição'] || '') + '\n\nCAPÍTULOS ATUAIS:\n' + (lista || '(nenhum ainda)') + '\n\n' +
        'Formato: {"visaoGeral": string, "sugestoes": [{"capitulo": string, "sugestao": string}], "ordemSugerida": [títulos], "lacunas": [temas que parecem faltar]}' };
    }
  },

  esbocoTestemunho: {
    temp: 0.5,
    preparar: function (e) {
      const dur = Number(e.duracao) || 15;
      const c = e.campos || (e.id ? registroBruto_('testemunhos', e.id) : {});
      const palavras = dur * 130;
      return { modulo: 'testemunhos', registroId: e.id, prompt:
        'Prepare um roteiro de testemunho de ' + dur + ' minutos (cerca de ' + palavras + ' palavras faladas) usando SOMENTE os fatos abaixo, na voz da autora (primeira pessoa). ' +
        'Organize em ordem cronológica, com começo, momentos marcantes, a virada de fé e o encerramento. Indique o tempo aproximado de cada parte. ' +
        'Onde faltar detalhe, escreva [completar: ...] em vez de inventar.\n\n' +
        'Título: ' + (c['Título'] || '') + '\nResumo: ' + (c['Resumo'] || '') + '\nExperiências: ' + textoLegivel_('Experiências', c['Experiências']) +
        '\nReferências bíblicas que ela associa: ' + (c['Referências'] || '') + '\n\n' +
        'Formato: {"roteiro": string (texto completo com marcações de seção como "## Abertura (2 min)"), "secoes": [{"titulo": string, "minutos": number}], "referencias": ["Livro cap:vers"]}' };
    },
    validar: function (r) {
      const v = validarRefsIA_(r.referencias);
      return { roteiro: String(r.roteiro || ''), secoes: (r.secoes || []).slice(0, 12), referencias: v.refs, descartadas: v.descartadas };
    }
  },

  planoLeitura: {
    temp: 0.4,
    preparar: function (e) {
      const dias = Math.max(1, Math.min(90, Number(e.dias) || 30));
      return { modulo: 'biblia', registroId: '', prompt:
        'Sugira um plano de leitura bíblica de ' + dias + ' dias. Objetivo da autora: ' + String(e.objetivo || 'conhecer melhor a Bíblia').slice(0, 400) +
        (e.capitulosPorDia ? '\nCapítulos por dia: ' + e.capitulosPorDia : '') + '\n\n' +
        'Formato: {"titulo": string, "descricao": string, "dias": [{"dia": number, "leituras": ["Livro capítulo" ou "Livro cap:vers-vers"], "foco": string}]}' };
    },
    validar: function (r) {
      const desc = [];
      const dias = (r.dias || []).map(function (d) {
        const v = validarRefsIA_(d.leituras);
        desc.push.apply(desc, v.descartadas);
        return { dia: Number(d.dia) || 0, leituras: v.refs, foco: String(d.foco || '') };
      });
      return { titulo: String(r.titulo || 'Plano de leitura'), descricao: String(r.descricao || ''), dias: dias, descartadas: desc };
    }
  },

  perguntar: {
    temp: 0.4,
    preparar: function (e) {
      const pergunta = String(e.pergunta || '').trim();
      if (!pergunta) throw new Error('Escreva sua pergunta.');
      let fontes = [];
      try { fontes = buscarPorSignificado(pergunta, 6).resultados; } catch (err) { fontes = []; }
      if (!fontes.length) fontes = buscarPalavras(pergunta, { limite: 6 }).resultados;
      const ctx = fontes.map(function (f, i) {
        const r = registroBruto_(f.modulo, f.id);
        return 'F' + (i + 1) + ' [' + MODULOS[f.modulo].rotulo + '] ' + f.titulo + '\n' + textoRegistro_(f.modulo, r).slice(0, 2500);
      }).join('\n\n');
      return { modulo: '', registroId: '', fontes: fontes, prompt:
        'A autora fez uma pergunta sobre os próprios registros. Responda usando os registros abaixo como base e cite-os pelos códigos (F1, F2...). ' +
        'Se os registros não responderem, diga isso com clareza.\n\nPERGUNTA: ' + pergunta + '\n\nREGISTROS:\n' + (ctx || '(nenhum registro encontrado)') + '\n\n' +
        'Formato: {"resposta": string, "fontes": ["F1"], "referencias": [{"ref": "Livro cap:vers", "motivo": string}]}' };
    },
    validar: function (r, ctx) {
      const v = validarRefsIA_(r.referencias);
      const fontes = (r.fontes || []).map(function (f) { return ctx.fontes[Number(String(f).replace(/\D/g, '')) - 1]; }).filter(Boolean)
        .map(function (f) { return { modulo: f.modulo, id: f.id, titulo: f.titulo, rotulo: MODULOS[f.modulo].rotulo }; });
      return { resposta: String(r.resposta || ''), fontes: fontes, referencias: v.refs, descartadas: v.descartadas };
    }
  }
};

// Estudo completo e perguntas com pesquisa (Estudos Bíblicos e Profetas)
IA_TIPOS.estudoTema = {
  temp: 0.4,
  preparar: function (e) {
    const tema = String(e.tema || '').trim();
    if (!tema) throw new Error('Escolha ou escreva um tema para estudar.');
    const fundo = e.nivel === 'essencial' ? 'um estudo essencial (4 a 5 seções, linguagem simples)' : 'um estudo aprofundado (6 a 8 seções, com contexto histórico, literário e teológico)';
    return { modulo: 'estudos', registroId: '', prompt:
      'Monte ' + fundo + ' sobre o tema: "' + tema.slice(0, 200) + '".' +
      (e.foco ? '\nFoco pedido pela autora: ' + String(e.foco).slice(0, 400) : '') +
      (e.contexto ? '\nContexto: ' + String(e.contexto).slice(0, 1500) : '') +
      '\nRegras do estudo: cada seção traz explicação em prosa e pontos objetivos, apoiados em passagens bíblicas (só referências, nunca o texto). ' +
      'Prefira referências com versículos (ex.: "Isaías 53:4-6"). Datas e autorias debatidas devem ser apresentadas como aproximadas ou debatidas. ' +
      'Quando tradições cristãs divergem, diga isso. Palavras no original (hebraico/grego) só quando tiver segurança, com a transliteração.\n\n' +
      'Formato: {"titulo": string, "resumo": string (2-3 frases), "contexto": string, ' +
      '"secoes": [{"titulo": string, "explicacao": string, "pontos": [strings], "referencias": ["Livro cap:vers"]}], ' +
      '"palavrasChave": [{"termo": string, "original": string, "sentido": string}], ' +
      '"aplicacao": [strings], "perguntas": [strings] (perguntas para reflexão ou grupo), ' +
      '"leituraSugerida": ["Livro cap" ou "Livro cap:vers-vers"], "observacoes": string}' };
  },
  validar: function (r) {
    const desc = [];
    const secoes = (r.secoes || []).slice(0, 10).map(function (s) {
      const v = validarRefsIA_(s.referencias);
      desc.push.apply(desc, v.descartadas);
      return { titulo: String(s.titulo || ''), explicacao: String(s.explicacao || ''), pontos: (s.pontos || []).map(String).slice(0, 8), referencias: v.refs.slice(0, 6) };
    });
    const leit = validarRefsIA_(r.leituraSugerida);
    desc.push.apply(desc, leit.descartadas);
    return {
      titulo: String(r.titulo || 'Estudo'), resumo: String(r.resumo || ''), contexto: String(r.contexto || ''), secoes: secoes,
      palavrasChave: (r.palavrasChave || []).slice(0, 8).map(function (p) { return { termo: String(p.termo || ''), original: String(p.original || ''), sentido: String(p.sentido || '') }; }),
      aplicacao: (r.aplicacao || []).map(String).slice(0, 6), perguntas: (r.perguntas || []).map(String).slice(0, 8),
      leituraSugerida: leit.refs.slice(0, 12), observacoes: String(r.observacoes || ''), descartadas: desc
    };
  }
};

IA_TIPOS.pesquisar = {
  temp: 0.3,
  preparar: function (e) {
    const pergunta = String(e.pergunta || '').trim();
    if (!pergunta) throw new Error('Escreva sua pergunta.');
    return { modulo: 'estudos', registroId: '', web: e.web !== false, prompt:
      (e.contexto ? 'Assunto do estudo: ' + String(e.contexto).slice(0, 300) + '\n' : '') +
      'Pergunta da autora: ' + pergunta.slice(0, 1500) + '\n\n' +
      'Responda de forma completa e organizada. Separe o que é fato histórico/bíblico do que é interpretação. ' +
      'Cite passagens bíblicas só pela referência. Se não houver certeza, diga. ' +
      'Na ÚLTIMA linha escreva exatamente "REFERÊNCIAS:" seguido das referências bíblicas citadas, separadas por ";" (ou "REFERÊNCIAS: nenhuma").' };
  },
  executar: function (ctx) { return geminiPesquisa_(ctx.prompt, { web: ctx.web, temp: 0.3 }); },
  validar: function (r) {
    let texto = String(r.texto || '').trim();
    let refsTxt = '';
    const m = texto.match(/\n?\**REFER[ÊE]NCIAS:?\**\s*:?\s*([^\n]*)\s*$/i);
    if (m) { refsTxt = m[1]; texto = texto.slice(0, m.index).trim(); }
    const lista = /nenhuma/i.test(refsTxt) ? [] : refsTxt.split(/;/).map(function (x) { return x.replace(/[*.]+$/g, '').trim(); }).filter(Boolean);
    const v = validarRefsIA_(lista);
    return { resposta: texto, referencias: v.refs.slice(0, 15), descartadas: v.descartadas, fontes: r.fontes || [], usouWeb: !!r.usouWeb, aviso: r.aviso || '' };
  }
};

// Mapa mental (como no NotebookLM): a IA organiza um estudo, uma pasta ou um tema em árvore
const FOCOS_MAPA_ = {
  cronologia: 'Organize em ORDEM CRONOLÓGICA: os ramos principais são as fases/momentos na ordem em que aconteceram, cada um com "quando" (data aproximada ou período, ou capítulos do livro). Dentro de cada fase: acontecimentos, pessoas, lugares e lições.',
  temas: 'Organize por TEMAS e IDEIAS principais: cada ramo é um tema, com subtemas, argumentos e aplicações.',
  personagens: 'Organize por PERSONAGENS: cada ramo é uma pessoa ou grupo, com quem eram, o que fizeram, relações e lições.'
};

/** Junta o texto de origem do mapa: um estudo, todos os estudos de uma pasta, ou nada (tema livre). */
function textoOrigemMapa_(origem, id) {
  if (origem === 'estudo') {
    const r = obterRegistro('estudos', id);
    if (!r || !r.registro) throw new Error('Estudo não encontrado.');
    const x = r.registro;
    return { titulo: String(x['Título'] || 'Estudo'), texto: textoSemMarcas_(['# ' + x['Título'], x['Tema'] ? 'Tema: ' + x['Tema'] : '', x['Referências'] ? 'Referências: ' + x['Referências'] : '', x['Conteúdo']].filter(Boolean).join('\n')) };
  }
  if (origem === 'pasta') {
    const pasta = (listarPastas().pastas || []).filter(function (p) { return p.id === String(id); })[0];
    if (!pasta) throw new Error('Pasta não encontrada.');
    const t = readTable_(sheet_('estudos'));
    const itens = [];
    for (let i = 1; i < t.values.length; i++) {
      const x = rowObj_(t, t.values[i]);
      if (x['ID'] && !x['ExcluidoEm'] && String(x['PastaId'] || '') === String(id)) itens.push(x);
    }
    const partes = itens.map(function (x) {
      return textoSemMarcas_(['# ' + x['Título'], x['Tema'] ? 'Tema: ' + x['Tema'] : '', x['Referências'] ? 'Referências: ' + x['Referências'] : '', x['Conteúdo']].filter(Boolean).join('\n'));
    });
    if (!partes.length) throw new Error('A pasta ainda não tem estudos.');
    return { titulo: pasta.nome, texto: partes.join('\n\n') };
  }
  return { titulo: '', texto: '' };
}

/** Limpa e limita a árvore que a IA devolveu; valida as referências; dá um id para cada nó. */
function limparArvoreMapa_(no, nivel, caminho, desc, cont) {
  if (!no || cont.n >= 160) return null;
  cont.n++;
  const v = validarRefsIA_(no.referencias || no.refs || []);
  desc.push.apply(desc, v.descartadas);
  const out = { id: caminho, t: String(no.titulo || no.t || '').slice(0, 90), d: String(no.descricao || no.d || '').slice(0, 500),
    q: String(no.quando || no.q || '').slice(0, 50), refs: v.refs.slice(0, 4).map(function (r) { return { id: r.id, label: r.label }; }), f: [] };
  if (!out.t) return null;
  if (nivel < 4) (no.filhos || no.f || []).slice(0, 9).forEach(function (c, i) {
    const x = limparArvoreMapa_(c, nivel + 1, caminho + '.' + (i + 1), desc, cont);
    if (x) out.f.push(x);
  });
  return out;
}

IA_TIPOS.mapaMental = {
  temp: 0.3,
  preparar: function (e) {
    const foco = FOCOS_MAPA_[e.foco] ? e.foco : 'temas';
    const o = textoOrigemMapa_(e.origem, e.id);
    const tema = String(e.tema || o.titulo || '').trim();
    if (!tema && !o.texto) throw new Error('Escolha um estudo, uma pasta ou escreva um tema.');
    return { modulo: 'estudos', registroId: e.origem === 'estudo' ? String(e.id) : '', foco: foco, prompt:
      'Crie um MAPA MENTAL sobre: "' + tema.slice(0, 200) + '".\n' + FOCOS_MAPA_[foco] + '\n' +
      (o.texto ? 'Use como base PRINCIPAL o material de estudo da autora abaixo (não invente o que não está nele; pode completar com contexto bíblico conhecido, sinalizando).\n' : 'Use o conhecimento bíblico e histórico, com datas aproximadas quando houver debate.\n') +
      'Regras: nó raiz = o tema; 4 a 8 ramos principais; cada ramo com 2 a 6 filhos; no máximo 3 níveis abaixo da raiz. ' +
      'Títulos curtos (até 8 palavras). "descricao": 1 a 3 frases explicando o nó. "referencias": passagens bíblicas que apoiam o nó (só referências).\n' +
      'Formato: {"titulo": string, "descricao": string, "quando": string, "referencias": [strings], "filhos": [mesmo formato]}' +
      (o.texto ? '\n\nMATERIAL DA AUTORA:\n' + o.texto.slice(0, 40000) : '') };
  },
  validar: function (r, e) {
    const desc = [];
    const raiz = limparArvoreMapa_(r, 0, 'n', desc, { n: 0 });
    if (!raiz || !raiz.f.length) throw new Error('A IA não conseguiu montar o mapa. Tente de novo.');
    return { mapa: raiz, foco: (e && e.foco) || 'temas', descartadas: desc };
  }
};

IA_TIPOS.expandirNo = {
  temp: 0.35,
  preparar: function (e) {
    const no = e.no || {};
    if (!no.t) throw new Error('Escolha um ponto do mapa.');
    const o = e.origem && e.origem !== 'tema' ? textoOrigemMapa_(e.origem, e.id) : { texto: '' };
    return { modulo: 'estudos', registroId: '', noId: String(no.id || 'n'), prompt:
      'Mapa mental: "' + String(e.mapa || '').slice(0, 150) + '". Caminho até o ponto: ' + (e.caminho || []).map(String).join(' > ').slice(0, 600) + '.\n' +
      'Aprofunde o ponto "' + String(no.t).slice(0, 120) + '"' + (no.d ? ' (' + String(no.d).slice(0, 400) + ')' : '') + ' com 3 a 6 desdobramentos (filhos), sem repetir o que já existe: ' + (e.existentes || []).map(String).join('; ').slice(0, 500) + '.\n' +
      (e.foco === 'cronologia' ? 'Mantenha a ordem cronológica e preencha "quando".\n' : '') +
      'Formato: {"filhos": [{"titulo": string, "descricao": string, "quando": string, "referencias": [strings], "filhos": []}]}' +
      (o.texto ? '\n\nMATERIAL DA AUTORA:\n' + o.texto.slice(0, 20000) : '') };
  },
  validar: function (r, e) {
    const desc = [], cont = { n: 0 };
    const base = String((e && e.noId) || 'n') + '.x' + Date.now().toString(36);
    const filhos = (r.filhos || []).slice(0, 6).map(function (c, i) { return limparArvoreMapa_(c, 3, base + (i + 1), desc, cont); }).filter(Boolean);
    if (!filhos.length) throw new Error('A IA não trouxe desdobramentos. Tente de novo.');
    return { filhos: filhos, descartadas: desc };
  }
};

function tagsExistentes_(modulo) {
  if (!MODULOS[modulo]) return [];
  const t = readTable_(sheet_(MODULOS[modulo].aba));
  if (t.c['Tags'] === undefined) return [];
  const cont = {};
  for (let i = 1; i < t.values.length; i++) {
    String(t.values[i][t.c['Tags']] || '').split(',').forEach(function (x) { x = x.trim().toLowerCase(); if (x) cont[x] = (cont[x] || 0) + 1; });
  }
  return Object.keys(cont).sort(function (a, b) { return cont[b] - cont[a]; });
}

function candidatosConexao_(modulo, id, r) {
  let viz = [];
  try { viz = vizinhos_(modulo, id, 15); } catch (e) { viz = []; }
  if (viz.length) return viz;
  const out = [];
  ['diario','estudos','escritos','testemunhos','biblioteca'].forEach(function (m) {
    listarRegistros(m, { limite: 10 }).itens.forEach(function (x) {
      if (m === modulo && String(x['ID']) === String(id)) return;
      out.push({ modulo: m, id: String(x['ID']), titulo: x._titulo, trecho: resumo_(x['Conteúdo'] || x['Resumo'] || x['Descrição'] || '', 200) });
    });
  });
  return out.slice(0, 30);
}

/* ======================== BUSCA POR SIGNIFICADO ===================== */

const INDEXAVEIS = ['diario','estudos','biblioteca','escritos','testemunhos','colecoes','marcacoes'];

function textoIndice_(modulo, r) {
  return (MODULOS[modulo].rotulo + ': ' + tituloDe_(modulo, r) + '\n' + textoRegistro_(modulo, r)).slice(0, 6000);
}

function hash_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}

/** Atualiza o índice de significado. Envia o texto dos registros ao Gemini. */
function atualizarIndiceSemantico() {
  exigirSessao_();
  exigirIA_();
  // o índice guarda todos os registros; o filtro do espaço pessoal é aplicado ao mostrar os resultados
  return semFiltro_(atualizarIndiceSemantico_);
}

function atualizarIndiceSemantico_() {
  const inicio = Date.now();
  const sh = sheet_('indice_semantico');
  const t = readTable_(sh);
  const atual = {};
  for (let i = 1; i < t.values.length; i++) atual[t.values[i][t.c['Chave']]] = t.values[i];

  const vivos = {};
  const pendentes = [];
  INDEXAVEIS.forEach(function (m) {
    const tt = readTable_(sheet_(MODULOS[m].aba));
    for (let i = 1; i < tt.values.length; i++) {
      const r = rowObj_(tt, tt.values[i]);
      if (!r['ID'] || r['ExcluidoEm']) continue;
      if (m === 'marcacoes' && !String(r['Anotação'] || '').trim()) continue;
      const chave = m + ':' + r['ID'];
      const texto = textoIndice_(m, r);
      const h = hash_(texto);
      vivos[chave] = true;
      if (!atual[chave] || atual[chave][t.c['Hash']] !== h) pendentes.push({ chave: chave, modulo: m, id: String(r['ID']), texto: texto, hash: h });
    }
  });

  let feitos = 0;
  for (let i = 0; i < pendentes.length; i += 50) {
    if (Date.now() - inicio > 270000) break;
    const lote = pendentes.slice(i, i + 50);
    const vetores = embed_(lote.map(function (p) { return p.texto; }), 'RETRIEVAL_DOCUMENT');
    lote.forEach(function (p, k) {
      atual[p.chave] = t.headers.map(function (h) {
        return ({ 'Chave': p.chave, 'Módulo': p.modulo, 'RegistroId': p.id, 'Hash': p.hash, 'Vetor': JSON.stringify(vetores[k]), 'AtualizadoEm': new Date() })[h];
      });
      feitos++;
    });
  }

  const linhas = Object.keys(atual).filter(function (k) { return vivos[k]; }).map(function (k) { return atual[k]; });
  withLock_(function () {
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, t.headers.length).clearContent();
    if (linhas.length) sh.getRange(2, 1, linhas.length, t.headers.length).setValues(linhas);
  });
  CacheService.getScriptCache().remove('idx_status');
  return { atualizados: feitos, pendentes: pendentes.length - feitos, indexados: linhas.length };
}

function statusIndiceRapido_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('idx_status');
  if (hit) return JSON.parse(hit);
  let n = 0;
  try { n = Math.max(0, sheet_('indice_semantico').getLastRow() - 1); } catch (e) { n = 0; }
  const out = { indexados: n };
  cache.put('idx_status', JSON.stringify(out), 300);
  return out;
}

function carregarIndice_() {
  const t = readTable_(sheet_('indice_semantico'));
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = t.values[i];
    try { out.push({ modulo: r[t.c['Módulo']], id: String(r[t.c['RegistroId']]), vetor: JSON.parse(r[t.c['Vetor']]) }); } catch (e) { /* ignora linha corrompida */ }
  }
  return out;
}

function buscarPorSignificado(q, limite) {
  exigirSessao_();
  q = String(q || '').trim();
  if (!q) return { resultados: [] };
  const idx = carregarIndice_();
  if (!idx.length) throw new Error('O índice de significado está vazio. Em Assistente IA, clique em "Atualizar índice".');
  const vq = embed_([q], 'RETRIEVAL_QUERY')[0];
  const ranking = idx.map(function (x) { return { modulo: x.modulo, id: x.id, score: dot_(vq, x.vetor) }; })
    .sort(function (a, b) { return b.score - a.score; }).slice(0, limite || 10);
  return { resultados: detalhar_(ranking) };
}

function vizinhos_(modulo, id, n) {
  const idx = carregarIndice_();
  const eu = idx.filter(function (x) { return x.modulo === modulo && x.id === String(id); })[0];
  if (!eu) return [];
  const ranking = idx.filter(function (x) { return x !== eu; })
    .map(function (x) { return { modulo: x.modulo, id: x.id, score: dot_(eu.vetor, x.vetor) }; })
    .sort(function (a, b) { return b.score - a.score; }).slice(0, n);
  return detalhar_(ranking);
}

function detalhar_(ranking) {
  const tabelas = {};
  return ranking.map(function (x) {
    if (!tabelas[x.modulo]) tabelas[x.modulo] = readTable_(sheet_(MODULOS[x.modulo].aba));
    const t = tabelas[x.modulo];
    const idx = findRow_(t, x.id);
    if (idx < 1) return null;
    const r = rowObj_(t, t.values[idx]);
    if (r['ExcluidoEm']) return null;
    return { modulo: x.modulo, rotulo: MODULOS[x.modulo].rotulo, id: x.id, titulo: tituloDe_(x.modulo, r),
      trecho: resumo_(textoRegistro_(x.modulo, r), 220), score: Math.round(x.score * 100) / 100,
      projetoId: r['ProjetoId'] ? String(r['ProjetoId']) : undefined };
  }).filter(Boolean);
}

/* ======================= ATUALIZAÇÃO AUTOMÁTICA ===================== */

function ativarIndiceAutomatico(ativar) {
  exigirSessao_();
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'atualizarIndiceAutomatico') ScriptApp.deleteTrigger(tr);
  });
  if (ativar) ScriptApp.newTrigger('atualizarIndiceAutomatico').timeBased().everyHours(6).create();
  return { ok: true, ativo: !!ativar };
}

function atualizarIndiceAutomatico(e) {
  if (!(e && e.triggerUid)) exigirSessao_(); // só o acionador roda sem sessão
  CTX_ = CTX_ || { usuario: { id: 'sistema', nome: 'Índice automático', perfil: 'Administradora', status: 'Ativo' } };
  try { if (iaStatus().ativa) atualizarIndiceSemantico(); } catch (err) { console.error(err); } finally { CTX_ = null; }
}

/* ===================== LIVROS GRATUITOS (Biblioteca) =====================
 * Busca no Internet Archive (archive.org) livros de estudo bíblico em domínio público
 * (publicados até 1929) ou com licença aberta declarada. Itens de empréstimo controlado
 * (livros com direitos autorais) ficam de fora.
 */
const IA_ARCHIVE_ = 'https://archive.org/';

function termosLivros_(pedido, usarIA) {
  pedido = String(pedido || '').trim();
  const base = { en: [pedido], pt: [pedido], ia: false, aviso: '' };
  if (!pedido) throw new Error('Escreva o que você procura ou escolha um tema.');
  if (!usarIA || !iaStatus().ativa) return base;
  try {
    const r = gemini_('A autora procura livros de ESTUDO BÍBLICO antigos (domínio público) no Internet Archive sobre: "' + pedido.slice(0, 300) + '". ' +
      '"Primeiro Testamento" = Antigo Testamento (Old Testament); "Segundo Testamento" = Novo Testamento (New Testament). ' +
      'Gere termos de busca curtos (2 a 4 palavras cada) como apareceriam em títulos ou assuntos de catálogos de bibliotecas. ' +
      'Formato: {"en": [3 a 5 strings em inglês], "pt": [2 a 4 strings em português]}', { temp: 0.2 });
    const limpa = function (a) { return (a || []).map(function (x) { return String(x).replace(/["()\[\]{}:\\]/g, ' ').replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 5); };
    const en = limpa(r.en), pt = limpa(r.pt);
    if (en.length || pt.length) return { en: en.length ? en : base.en, pt: pt.length ? pt : base.pt, ia: true, aviso: '' };
  } catch (e) {
    base.aviso = 'A IA não respondeu agora (' + e.message + '); busquei pelas palavras que você escreveu.';
  }
  return base;
}

function buscarLivrosGratuitos(pedido, opcoes) {
  exigirSessao_();
  opcoes = opcoes || {};
  const idioma = opcoes.idioma === 'en' ? 'en' : opcoes.idioma === 'todos' ? 'todos' : 'pt';
  const t = termosLivros_(pedido, opcoes.ia !== false);
  const termos = (idioma === 'pt' ? t.pt.concat(t.en) : idioma === 'en' ? t.en : t.pt.concat(t.en)).map(function (x) { return String(x).replace(/["\\]/g, ' ').trim(); }).filter(Boolean);
  const campo = function (x) { return '(title:("' + x + '") OR subject:("' + x + '") OR description:("' + x + '"))'; };
  let q = '(' + termos.map(campo).join(' OR ') + ') AND mediatype:texts' +
    ' AND NOT collection:(inlibrary OR printdisabled OR lendinglibrary OR internetarchivebooks)' +
    ' AND (year:[1450 TO 1929] OR licenseurl:*)';
  if (idioma === 'pt') q += ' AND language:(por OR portuguese OR "Portuguese" OR "Português" OR pt OR "pt-BR")';
  if (idioma === 'en') q += ' AND language:(eng OR english OR "English" OR en)';
  const campos = ['identifier', 'title', 'creator', 'year', 'date', 'language', 'description', 'downloads', 'licenseurl', 'subject'];
  const url = IA_ARCHIVE_ + 'advancedsearch.php?q=' + encodeURIComponent(q) + campos.map(function (f) { return '&fl[]=' + f; }).join('') +
    '&rows=' + Math.min(Number(opcoes.quantos) || 30, 50) + '&page=1&output=json&sort[]=' + encodeURIComponent('downloads desc');
  let r;
  try { r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Accept: 'application/json' } }); }
  catch (e) { throw new Error('Não consegui falar com o Internet Archive agora (' + e.message + ').'); }
  if (r.getResponseCode() !== 200) throw new Error('O Internet Archive não respondeu agora (código ' + r.getResponseCode() + '). Tente de novo em instantes.');
  const docs = ((JSON.parse(r.getContentText()) || {}).response || {}).docs || [];
  const um = function (v) { return Array.isArray(v) ? v.join(', ') : String(v || ''); };
  const itens = docs.map(function (d) {
    const ano = Number(String(d.year || d.date || '').slice(0, 4)) || '';
    const desc = um(d.description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      id: String(d.identifier), titulo: um(d.title).slice(0, 220), autor: um(d.creator).slice(0, 160), ano: ano,
      idioma: um(d.language).slice(0, 40), descricao: desc.length > 320 ? desc.slice(0, 317) + '…' : desc,
      downloads: Number(d.downloads) || 0, licenca: String(d.licenseurl || ''),
      dominioPublico: !!(ano && ano <= 1929) || /publicdomain/i.test(String(d.licenseurl || '')),
      pagina: IA_ARCHIVE_ + 'details/' + encodeURIComponent(String(d.identifier))
    };
  });
  return { itens: itens, termos: termos, usouIA: t.ia, aviso: t.aviso };
}

/** Acha o PDF de um item do Internet Archive. */
function pdfLivroGratuito(id) {
  exigirSessao_();
  id = String(id || '');
  if (!/^[A-Za-z0-9._-]{1,120}$/.test(id)) throw new Error('Livro inválido.');
  const r = UrlFetchApp.fetch(IA_ARCHIVE_ + 'metadata/' + id, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('O Internet Archive não respondeu agora.');
  const files = (JSON.parse(r.getContentText()) || {}).files || [];
  const pdfs = files.filter(function (f) { return /\.pdf$/i.test(f.name || ''); });
  const melhor = pdfs.filter(function (f) { return f.format === 'Text PDF'; })[0] || pdfs.sort(function (a, b) { return (Number(b.size) || 0) - (Number(a.size) || 0); })[0];
  if (!melhor) return { url: '', aviso: 'Este item não tem PDF; abra a página para ler online ou baixar em outro formato.' };
  return { url: IA_ARCHIVE_ + 'download/' + encodeURIComponent(id) + '/' + melhor.name.split('/').map(encodeURIComponent).join('/'),
    tamanhoMB: Math.round((Number(melhor.size) || 0) / 1048576 * 10) / 10 };
}

