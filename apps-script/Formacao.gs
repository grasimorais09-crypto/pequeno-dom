/**
 * REEDIFICAR — Formação
 *
 * Trilhas de ensino do ministério (ex.: "Novos líderes"), divididas em etapas.
 * A administradora monta as trilhas (pode trazer uma pasta de estudos inteira),
 * inscreve pessoas, acompanha o andamento e as respostas, anota a mentoria e
 * emite o certificado. Cada aluno vê só as próprias trilhas e respostas.
 */

const SITUACOES_TRILHA_ = ['Rascunho', 'Ativa', 'Arquivada'];

/* ----------------------------- auxiliares ----------------------------- */

function vivos_(aba, filtro) {
  const t = readTable_(sheet_(aba));
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (!r['ID'] || r['ExcluidoEm']) continue;
    if (!filtro || filtro(r)) out.push(r);
  }
  return out;
}

function umVivo_(aba, id, rotulo) {
  const r = vivos_(aba, function (x) { return String(x['ID']) === String(id); })[0];
  if (!r) throw new Error(rotulo + ' não encontrada. Atualize a página.');
  return r;
}

/** Grava (cria ou atualiza) só os campos permitidos. Não usar dentro de outro withLock_. */
function gravarForm_(aba, dados, campos) {
  return withLock_(function () {
    const sh = sheet_(aba);
    const t = readTable_(sh);
    const id = dados.ID ? String(dados.ID) : Utilities.getUuid();
    const idx = dados.ID ? findRow_(t, id) : -1;
    if (dados.ID && idx < 1) throw new Error('Registro não encontrado. Atualize a página.');
    const rec = {};
    campos.forEach(function (k) {
      if (dados[k] === undefined || t.c[k] === undefined) return;
      let v = dados[k] === null ? '' : dados[k];
      if (typeof v === 'object' && !(v instanceof Date)) v = JSON.stringify(v);
      if (typeof v === 'string') {
        v = v.replace(/\r\n/g, '\n');
        if (v.length > LIMITE_CELULA) throw new Error('O campo "' + k + '" passou do limite de ' + LIMITE_CELULA.toLocaleString('pt-BR') + ' caracteres.');
        if (v.charAt(0) === '=') v = "'" + v;
      }
      rec[k] = v;
    });
    const agora = new Date();
    const u = usuarioAtual_();
    if (idx < 1) {
      rec['ID'] = id;
      if (t.c['CriadoEm'] !== undefined) rec['CriadoEm'] = agora;
      if (t.c['CriadoPor'] !== undefined && u) rec['CriadoPor'] = u.nome;
    }
    if (t.c['AtualizadoEm'] !== undefined) rec['AtualizadoEm'] = agora;
    if (t.c['AtualizadoPor'] !== undefined && u) rec['AtualizadoPor'] = u.nome;
    writeRecord_(sh, t, idx, rec);
    return Object.assign(idx > 0 ? rowObj_(t, t.values[idx]) : {}, rec);
  });
}

function excluirForm_(aba, id) {
  return withLock_(function () {
    const sh = sheet_(aba);
    const t = readTable_(sh);
    const idx = findRow_(t, id);
    if (idx < 1) throw new Error('Registro não encontrado.');
    writeRecord_(sh, t, idx, { 'ExcluidoEm': new Date() });
    return { ok: true };
  });
}

function etapasDa_(trilhaId) {
  return vivos_('etapas', function (e) { return String(e['TrilhaId']) === String(trilhaId); })
    .sort(function (a, b) { return (Number(a['Ordem']) || 0) - (Number(b['Ordem']) || 0); });
}

function progressoDa_(inscricaoId) {
  const t = readTable_(sheet_('progresso'));
  const out = {};
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (r['ID'] && String(r['InscricaoId']) === String(inscricaoId)) out[String(r['EtapaId'])] = r;
  }
  return out;
}

function contarConcluidas_(etapas, prog) {
  return etapas.filter(function (e) { const p = prog[String(e['ID'])]; return p && p['ConcluidaEm']; }).length;
}

function trilhaPublica_(r) {
  return {
    id: String(r['ID']), titulo: String(r['Título'] || ''), descricao: String(r['Descrição'] || ''),
    publico: String(r['Público'] || ''), cargaHoras: Number(r['CargaHoras']) || 0,
    situacao: String(r['Situação'] || 'Rascunho'), responsavel: String(r['Responsável'] || ''),
    cargo: String(r['Cargo'] || ''), cor: String(r['Cor'] || ''),
    notaMinima: notaMinima_(r), questoes: questoes_(r).length
  };
}

function notaMinima_(r) { const n = Number(r['NotaMinima']); return r['NotaMinima'] === '' || r['NotaMinima'] == null || isNaN(n) ? 80 : Math.max(0, Math.min(100, n)); }
function questoes_(r) { try { const q = JSON.parse(r['Avaliacao'] || '[]'); return Array.isArray(q) ? q : []; } catch (e) { return []; } }
function historico_(x) { try { const h = JSON.parse(x['HistoricoProvas'] || '[]'); return Array.isArray(h) ? h : []; } catch (e) { return []; } }

function etapaPublica_(e) {
  return {
    id: String(e['ID']), ordem: Number(e['Ordem']) || 0, titulo: String(e['Título'] || ''),
    conteudo: String(e['Conteúdo'] || ''), referencias: String(e['Referências'] || ''),
    perguntas: String(e['Perguntas'] || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean),
    estudoId: String(e['EstudoId'] || '')
  };
}

function inscricaoPublica_(r, total, feitas) {
  return {
    id: String(r['ID']), trilhaId: String(r['TrilhaId']), usuarioId: String(r['UsuarioId']), nome: String(r['Nome'] || ''),
    turma: String(r['Turma'] || ''), status: String(r['Status'] || 'Em andamento'),
    inscritoEm: toIso_(r['InscritoEm']), concluidaEm: toIso_(r['ConcluidaEm']),
    certificado: String(r['CertificadoCodigo'] || ''), certificadoEm: toIso_(r['CertificadoEm']),
    total: total, concluidas: feitas, pct: total ? Math.round(100 * feitas / total) : 0,
    nota: r['Nota'] === '' || r['Nota'] == null ? null : Number(r['Nota']), apto: String(r['Apto'] || ''),
    tentativas: Number(r['Tentativas']) || 0, avaliadoEm: toIso_(r['AvaliadoEm']), visto: !!r['VistoAdmin']
  };
}

/** A inscrição precisa ser da pessoa logada (ou ela é a administradora). */
function inscricaoPermitida_(inscricaoId) {
  const u = exigirSessao_();
  const r = umVivo_('inscricoes', inscricaoId, 'Inscrição');
  if (String(r['UsuarioId']) !== String(u.id) && u.perfil !== 'Administradora') throw new Error('Esta trilha não é sua.');
  return r;
}

/* ============================ ADMINISTRADORA ============================ */

function listarTrilhas() {
  exigirSessao_();
  const etapas = vivos_('etapas');
  const insc = vivos_('inscricoes');
  return vivos_('trilhas').map(function (r) {
    const id = String(r['ID']);
    const minhas = insc.filter(function (x) { return String(x['TrilhaId']) === id; });
    return Object.assign(trilhaPublica_(r), {
      etapas: etapas.filter(function (e) { return String(e['TrilhaId']) === id; }).length,
      inscritos: minhas.length,
      concluidos: minhas.filter(function (x) { return x['CertificadoCodigo'] || x['Status'] === 'Concluída'; }).length,
      aguardando: minhas.filter(function (x) { return x['Status'] === 'Aguardando certificado'; }).length
    });
  }).sort(function (a, b) { return a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base', numeric: true }); });
}

function salvarTrilha(d) {
  exigirSessao_();
  d = d || {};
  const titulo = String(d['Título'] || '').trim();
  if (!titulo && !d.ID) throw new Error('Dê um nome para a trilha.');
  if (d.ID && d['Título'] !== undefined && !titulo) throw new Error('Dê um nome para a trilha.');
  if (d['Situação'] !== undefined && SITUACOES_TRILHA_.indexOf(d['Situação']) === -1) throw new Error('Situação inválida.');
  if (d['CargaHoras'] !== undefined && d['CargaHoras'] !== '') d['CargaHoras'] = Math.max(0, Math.min(2000, Number(d['CargaHoras']) || 0));
  if (!d.ID && !d['Situação']) d['Situação'] = 'Ativa';
  const r = gravarForm_('trilhas', d, ['Título', 'Descrição', 'Público', 'CargaHoras', 'Situação', 'Responsável', 'Cargo', 'Cor']);
  return trilhaPublica_(r);
}

function excluirTrilha(id) {
  exigirSessao_();
  umVivo_('trilhas', id, 'Trilha');
  return excluirForm_('trilhas', id);
}

function obterTrilhaAdmin(id) {
  exigirSessao_();
  const r = umVivo_('trilhas', id, 'Trilha');
  const etapas = etapasDa_(id);
  const pessoas = vivos_('inscricoes', function (x) { return String(x['TrilhaId']) === String(id); }).map(function (x) {
    const prog = progressoDa_(x['ID']);
    const out = inscricaoPublica_(x, etapas.length, contarConcluidas_(etapas, prog));
    out.mentoria = String(x['Mentoria'] || '');
    return out;
  }).sort(function (a, b) { return (a.turma + a.nome).localeCompare(b.turma + b.nome, 'pt-BR'); });
  return { trilha: trilhaPublica_(r), etapas: etapas.map(etapaPublica_), pessoas: pessoas, avaliacao: questoes_(r) };
}

function salvarEtapa(d) {
  exigirSessao_();
  d = d || {};
  if (!d.ID) {
    if (!d.TrilhaId) throw new Error('Escolha a trilha.');
    umVivo_('trilhas', d.TrilhaId, 'Trilha');
    const ordens = etapasDa_(d.TrilhaId).map(function (e) { return Number(e['Ordem']) || 0; });
    d['Ordem'] = (ordens.length ? Math.max.apply(null, ordens) : 0) + 1;
  } else {
    umVivo_('etapas', d.ID, 'Etapa');
    delete d.TrilhaId;
  }
  const final = String(d['Título'] === undefined ? 'x' : d['Título']).trim();
  if (!final) throw new Error('Dê um título para a etapa.');
  const r = gravarForm_('etapas', d, ['TrilhaId', 'Ordem', 'Título', 'Conteúdo', 'Referências', 'Perguntas', 'EstudoId']);
  return etapaPublica_(r);
}

function excluirEtapa(id) {
  exigirSessao_();
  umVivo_('etapas', id, 'Etapa');
  return excluirForm_('etapas', id);
}

function reordenarEtapas(trilhaId, ids) {
  exigirSessao_();
  if (!Array.isArray(ids)) throw new Error('Lista inválida.');
  return withLock_(function () {
    const sh = sheet_('etapas');
    const t = readTable_(sh);
    ids.forEach(function (id, i) {
      const idx = findRow_(t, id);
      if (idx > 0 && String(t.values[idx][t.c['TrilhaId']]) === String(trilhaId)) writeRecord_(sh, t, idx, { 'Ordem': i + 1 });
    });
    return { ok: true };
  });
}

/** Cada estudo da pasta vira uma etapa (na ordem da pasta). Estudos já trazidos são pulados. */
function importarPastaNaTrilha(trilhaId, pastaId) {
  exigirSessao_();
  umVivo_('trilhas', trilhaId, 'Trilha');
  const ja = {};
  etapasDa_(trilhaId).forEach(function (e) { if (e['EstudoId']) ja[String(e['EstudoId'])] = true; });
  const estudos = estudosDaPasta_(pastaId);
  if (!estudos.length) throw new Error('Esta pasta não tem estudos.');
  let n = 0;
  estudos.forEach(function (x) {
    if (ja[String(x['ID'])]) return;
    salvarEtapa({ TrilhaId: trilhaId, 'Título': String(x['Título'] || 'Estudo'), 'Conteúdo': String(x['Conteúdo'] || ''),
      'Referências': String(x['Referências'] || ''), EstudoId: String(x['ID']) });
    n++;
  });
  return { ok: true, criadas: n, puladas: estudos.length - n };
}

function inscreverPessoas(trilhaId, usuarioIds, turma) {
  exigirSessao_();
  umVivo_('trilhas', trilhaId, 'Trilha');
  if (!Array.isArray(usuarioIds) || !usuarioIds.length) throw new Error('Escolha pelo menos uma pessoa.');
  const usuarios = {};
  const tu = readTable_(sheet_('usuarios'));
  for (let i = 1; i < tu.values.length; i++) {
    const r = rowObj_(tu, tu.values[i]);
    if (r['ID']) usuarios[String(r['ID'])] = r;
  }
  const ja = {};
  vivos_('inscricoes', function (x) { return String(x['TrilhaId']) === String(trilhaId); }).forEach(function (x) { ja[String(x['UsuarioId'])] = true; });
  let n = 0, repetidas = 0;
  usuarioIds.forEach(function (uid) {
    const u = usuarios[String(uid)];
    if (!u) throw new Error('Pessoa não encontrada. Atualize a página.');
    if (ja[String(uid)]) { repetidas++; return; }
    gravarForm_('inscricoes', { UsuarioId: String(uid), TrilhaId: String(trilhaId), Nome: String(u['Nome'] || ''),
      Turma: String(turma || '').trim().slice(0, 80), Status: 'Em andamento', InscritoEm: new Date() },
      ['UsuarioId', 'TrilhaId', 'Nome', 'Turma', 'Status', 'InscritoEm']);
    ja[String(uid)] = true;
    n++;
  });
  return { ok: true, inscritas: n, repetidas: repetidas };
}

function removerInscricao(id) {
  exigirSessao_();
  umVivo_('inscricoes', id, 'Inscrição');
  return excluirForm_('inscricoes', id);
}

function salvarMentoria(inscricaoId, texto, turma) {
  exigirSessao_();
  umVivo_('inscricoes', inscricaoId, 'Inscrição');
  const d = { ID: inscricaoId, Mentoria: String(texto || '') };
  if (turma !== undefined) d.Turma = String(turma || '').trim().slice(0, 80);
  gravarForm_('inscricoes', d, ['Mentoria', 'Turma']);
  return { ok: true };
}

/** Respostas de uma pessoa, etapa por etapa (para a administradora acompanhar). */
function respostasDaInscricao(inscricaoId) {
  exigirSessao_();
  const x = umVivo_('inscricoes', inscricaoId, 'Inscrição');
  const etapas = etapasDa_(x['TrilhaId']);
  const prog = progressoDa_(inscricaoId);
  const tr = umVivo_('trilhas', x['TrilhaId'], 'Trilha');
  const qs = questoes_(tr);
  const hist = historico_(x);
  return {
    nome: String(x['Nome'] || ''), mentoria: String(x['Mentoria'] || ''), turma: String(x['Turma'] || ''),
    trilha: String(tr['Título'] || ''), inscricao: inscricaoPublica_(x, etapas.length, contarConcluidas_(etapas, prog)),
    notaMinima: notaMinima_(tr),
    provas: hist.map(function (h) {
      return { data: h.data, nota: h.nota, acertos: h.acertos, total: h.total, apto: h.apto,
        itens: qs.map(function (q, i) { return { pergunta: q.pergunta, escolhida: (q.opcoes || [])[h.respostas[i]] || '(sem resposta)', correta: (q.opcoes || [])[q.correta] || '', certa: !!(h.certas || [])[i] }; }) };
    }),
    etapas: etapas.map(function (e) {
      const p = prog[String(e['ID'])] || {};
      let resp = [];
      try { resp = JSON.parse(p['Respostas'] || '[]'); } catch (err) { resp = []; }
      const ep = etapaPublica_(e);
      return { id: ep.id, titulo: ep.titulo, perguntas: ep.perguntas, respostas: resp, concluidaEm: toIso_(p['ConcluidaEm']) };
    })
  };
}

function codigoCertificado_() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  let c = '';
  for (let i = 0; i < 6; i++) c += letras.charAt((bytes[i] + 256) % letras.length);
  return 'PD-' + new Date().getFullYear() + '-' + c;
}

function emitirCertificado(inscricaoId) {
  exigirSessao_();
  const x = umVivo_('inscricoes', inscricaoId, 'Inscrição');
  if (!x['CertificadoCodigo']) {
    const agora = new Date();
    gravarForm_('inscricoes', { ID: inscricaoId, CertificadoCodigo: codigoCertificado_(), CertificadoEm: agora,
      Status: 'Concluída', ConcluidaEm: x['ConcluidaEm'] || agora }, ['CertificadoCodigo', 'CertificadoEm', 'Status', 'ConcluidaEm']);
  }
  return meuCertificado(inscricaoId);
}

/* ================================ ALUNO ================================ */

function minhaFormacao() {
  const u = exigirSessao_();
  const trilhas = {};
  vivos_('trilhas').forEach(function (r) { trilhas[String(r['ID'])] = r; });
  return vivos_('inscricoes', function (x) { return String(x['UsuarioId']) === String(u.id) && trilhas[String(x['TrilhaId'])]; })
    .map(function (x) {
      const etapas = etapasDa_(x['TrilhaId']);
      const out = inscricaoPublica_(x, etapas.length, contarConcluidas_(etapas, progressoDa_(x['ID'])));
      out.trilha = trilhaPublica_(trilhas[String(x['TrilhaId'])]);
      return out;
    });
}

function abrirMinhaTrilha(inscricaoId) {
  const x = inscricaoPermitida_(inscricaoId);
  const tr = umVivo_('trilhas', x['TrilhaId'], 'Trilha');
  const etapas = etapasDa_(x['TrilhaId']);
  const prog = progressoDa_(inscricaoId);
  const qs = questoes_(tr);
  const ultima = historico_(x).slice(-1)[0] || null;
  return {
    inscricao: inscricaoPublica_(x, etapas.length, contarConcluidas_(etapas, prog)),
    trilha: trilhaPublica_(tr),
    avaliacao: qs.length ? {
      notaMinima: notaMinima_(tr), liberada: contarConcluidas_(etapas, prog) === etapas.length,
      questoes: qs.map(function (q) { return { pergunta: q.pergunta, opcoes: q.opcoes }; }), // sem o gabarito
      ultima: ultima ? { nota: ultima.nota, acertos: ultima.acertos, total: ultima.total, data: ultima.data, certas: ultima.certas, respostas: ultima.respostas } : null
    } : null,
    etapas: etapas.map(function (e) {
      const ep = etapaPublica_(e);
      const p = prog[ep.id] || {};
      try { ep.respostas = JSON.parse(p['Respostas'] || '[]'); } catch (err) { ep.respostas = []; }
      ep.concluidaEm = toIso_(p['ConcluidaEm']);
      return ep;
    })
  };
}

/** Guarda as respostas de uma etapa; concluida=true marca a etapa como feita. */
function responderEtapa(inscricaoId, etapaId, respostas, concluida) {
  const u = exigirSessao_();
  const x = inscricaoPermitida_(inscricaoId);
  if (String(x['UsuarioId']) !== String(u.id)) throw new Error('Só a própria pessoa pode responder a sua trilha.');
  const etapas = etapasDa_(x['TrilhaId']);
  if (!etapas.some(function (e) { return String(e['ID']) === String(etapaId); })) throw new Error('Etapa não encontrada nesta trilha.');
  const lista = (Array.isArray(respostas) ? respostas : []).slice(0, 30).map(function (r) { return String(r == null ? '' : r).slice(0, 8000); });
  const atual = progressoDa_(inscricaoId)[String(etapaId)];
  const d = { InscricaoId: String(inscricaoId), EtapaId: String(etapaId), UsuarioId: String(u.id), Respostas: JSON.stringify(lista) };
  if (atual) d.ID = String(atual['ID']);
  if (concluida && !(atual && atual['ConcluidaEm'])) d.ConcluidaEm = new Date();
  if (concluida === false) d.ConcluidaEm = '';
  gravarForm_('progresso', d, ['InscricaoId', 'EtapaId', 'UsuarioId', 'Respostas', 'ConcluidaEm']);

  const feitas = contarConcluidas_(etapas, progressoDa_(inscricaoId));
  let status = String(x['Status'] || 'Em andamento');
  if (!x['CertificadoCodigo']) {
    const temProva = questoes_(umVivo_('trilhas', x['TrilhaId'], 'Trilha')).length > 0;
    const todas = etapas.length && feitas === etapas.length;
    const novo = !todas ? 'Em andamento' : temProva ? (x['Nota'] !== '' && x['Nota'] != null ? String(x['Status']) : 'Avaliação final') : 'Aguardando certificado';
    if (novo !== status) {
      gravarForm_('inscricoes', { ID: String(x['ID']), Status: novo, ConcluidaEm: novo === 'Aguardando certificado' ? new Date() : '', VistoAdmin: novo === 'Aguardando certificado' ? '' : x['VistoAdmin'] }, ['Status', 'ConcluidaEm', 'VistoAdmin']);
      status = novo;
    }
  }
  return { ok: true, concluidas: feitas, total: etapas.length, status: status };
}

function meuCertificado(inscricaoId) {
  const x = inscricaoPermitida_(inscricaoId);
  if (!x['CertificadoCodigo']) throw new Error('O certificado ainda não foi emitido.');
  const tr = umVivo_('trilhas', x['TrilhaId'], 'Trilha');
  const t = trilhaPublica_(tr);
  return {
    nome: String(x['Nome'] || ''), trilha: t.titulo, descricao: t.descricao, publico: t.publico, cargaHoras: t.cargaHoras,
    responsavel: t.responsavel || nomeAdministradora_(), cargo: t.cargo || 'Direção Geral',
    codigo: String(x['CertificadoCodigo']), emitidoEm: toIso_(x['CertificadoEm']), concluidaEm: toIso_(x['ConcluidaEm'] || x['CertificadoEm']),
    nota: String(x['Apto']) === 'Sim' ? Number(x['Nota']) : null
  };
}

function nomeAdministradora_() {
  const t = readTable_(sheet_('usuarios'));
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (r['Perfil'] === 'Administradora' && r['Status'] !== 'Bloqueado') return String(r['Nome'] || '');
  }
  return '';
}

/* =========================== AVALIAÇÃO FINAL =========================== */

function limparQuestoes_(lista) {
  if (!Array.isArray(lista)) throw new Error('Lista de questões inválida.');
  if (lista.length > 40) throw new Error('Use no máximo 40 questões.');
  return lista.map(function (q, i) {
    const pergunta = String(q && q.pergunta || '').trim();
    const opcoes = (q && Array.isArray(q.opcoes) ? q.opcoes : []).map(function (o) { return String(o || '').trim(); }).filter(Boolean);
    const correta = Number(q && q.correta);
    if (!pergunta) throw new Error('A questão ' + (i + 1) + ' está sem enunciado.');
    if (opcoes.length < 2 || opcoes.length > 6) throw new Error('A questão ' + (i + 1) + ' precisa de 2 a 6 alternativas.');
    if (!(correta >= 0 && correta < opcoes.length)) throw new Error('Marque a alternativa correta da questão ' + (i + 1) + '.');
    return { pergunta: pergunta.slice(0, 600), opcoes: opcoes.map(function (o) { return o.slice(0, 300); }), correta: correta, explicacao: String(q.explicacao || '').trim().slice(0, 600) };
  });
}

function salvarAvaliacao(trilhaId, questoes, notaMinima) {
  exigirSessao_();
  umVivo_('trilhas', trilhaId, 'Trilha');
  const qs = limparQuestoes_(questoes);
  const n = Math.max(0, Math.min(100, Number(notaMinima)));
  gravarForm_('trilhas', { ID: trilhaId, Avaliacao: JSON.stringify(qs), NotaMinima: isNaN(n) ? 80 : n }, ['Avaliacao', 'NotaMinima']);
  return { ok: true, questoes: qs.length };
}

/** A IA sugere questões a partir das etapas. Nada é salvo: a administradora revisa e salva. */
function gerarAvaliacaoIA(trilhaId, quantidade) {
  exigirSessao_();
  const tr = umVivo_('trilhas', trilhaId, 'Trilha');
  const etapas = etapasDa_(trilhaId);
  if (!etapas.length) throw new Error('Inclua as etapas antes de gerar a avaliação.');
  const n = Math.max(3, Math.min(20, Number(quantidade) || 10));
  let material = etapas.map(function (e, i) {
    return '### Etapa ' + (i + 1) + ': ' + e['Título'] + (e['Referências'] ? ' (' + e['Referências'] + ')' : '') + '\n' + textoSemMarcas_(String(e['Conteúdo'] || ''));
  }).join('\n\n');
  if (material.length > 60000) material = material.slice(0, 60000);
  const prompt = 'Você vai montar a AVALIAÇÃO FINAL de uma trilha de formação cristã chamada "' + tr['Título'] + '"'
    + (tr['Público'] ? ', para ' + tr['Público'] : '') + '. A avaliação serve para saber se a pessoa entendeu o conteúdo e está apta a assumir uma responsabilidade no ministério.\n'
    + 'Crie ' + n + ' questões de múltipla escolha baseadas SOMENTE no material abaixo (não invente fatos nem versículos que não estejam no material).\n'
    + 'Cada questão: 4 alternativas plausíveis, só UMA correta, e uma explicação curta citando a etapa. Misture compreensão, aplicação prática à liderança e fatos do texto bíblico estudado. Varie a posição da alternativa correta.\n'
    + 'Formato JSON: {"questoes":[{"pergunta":"...","opcoes":["...","...","...","..."],"correta":0,"explicacao":"..."}]}\n\nMATERIAL:\n' + material;
  const r = gemini_(prompt, { temp: 0.4 });
  const lista = (r && r.questoes) || [];
  const ok = [];
  lista.forEach(function (q) { try { ok.push(limparQuestoes_([q])[0]); } catch (e) { /* descarta questão mal formada */ } });
  if (!ok.length) throw new Error('A IA não conseguiu montar questões válidas. Tente novamente.');
  return { questoes: ok.slice(0, n) };
}

/** O aluno envia a prova. A correção é feita aqui; o gabarito nunca vai para o aparelho do aluno. */
function enviarAvaliacao(inscricaoId, respostas) {
  const u = exigirSessao_();
  const x = inscricaoPermitida_(inscricaoId);
  if (String(x['UsuarioId']) !== String(u.id)) throw new Error('Só a própria pessoa pode fazer a sua avaliação.');
  if (String(x['Apto']) === 'Sim') throw new Error('Você já foi aprovada nesta avaliação.');
  const tr = umVivo_('trilhas', x['TrilhaId'], 'Trilha');
  const qs = questoes_(tr);
  if (!qs.length) throw new Error('Esta trilha não tem avaliação.');
  const etapas = etapasDa_(x['TrilhaId']);
  if (contarConcluidas_(etapas, progressoDa_(inscricaoId)) < etapas.length) throw new Error('Conclua todas as etapas antes da avaliação final.');
  const resp = qs.map(function (q, i) { const v = Number((respostas || [])[i]); return v >= 0 && v < q.opcoes.length ? v : -1; });
  if (resp.some(function (v) { return v < 0; })) throw new Error('Responda todas as questões antes de enviar.');
  const certas = qs.map(function (q, i) { return resp[i] === Number(q.correta); });
  const acertos = certas.filter(Boolean).length;
  const nota = Math.round(100 * acertos / qs.length);
  const minima = notaMinima_(tr);
  const apto = nota >= minima;
  const agora = new Date();
  const hist = historico_(x);
  hist.push({ data: agora.toISOString(), nota: nota, acertos: acertos, total: qs.length, apto: apto, respostas: resp, certas: certas });
  const d = { ID: String(x['ID']), Nota: nota, Apto: apto ? 'Sim' : 'Não', Tentativas: hist.length, AvaliadoEm: agora,
    HistoricoProvas: JSON.stringify(hist.slice(-20)), VistoAdmin: '', Status: apto ? 'Concluída' : 'Não atingiu a nota' };
  if (apto) { d.ConcluidaEm = agora; if (!x['CertificadoCodigo']) { d.CertificadoCodigo = codigoCertificado_(); d.CertificadoEm = agora; } }
  gravarForm_('inscricoes', d, ['Nota', 'Apto', 'Tentativas', 'AvaliadoEm', 'HistoricoProvas', 'VistoAdmin', 'Status', 'ConcluidaEm', 'CertificadoCodigo', 'CertificadoEm']);
  return { nota: nota, acertos: acertos, total: qs.length, apto: apto, notaMinima: minima, certas: certas, tentativas: hist.length };
}

/* ======================== CONCLUSÕES (ADMIN) ========================= */

function linhasConclusao_() {
  const trilhas = {};
  vivos_('trilhas').forEach(function (r) { trilhas[String(r['ID'])] = r; });
  return vivos_('inscricoes', function (x) {
    return trilhas[String(x['TrilhaId'])] && (x['AvaliadoEm'] || x['CertificadoCodigo'] || x['Status'] === 'Aguardando certificado');
  }).map(function (x) {
    const tr = trilhas[String(x['TrilhaId'])];
    const etapas = etapasDa_(x['TrilhaId']);
    const out = inscricaoPublica_(x, etapas.length, contarConcluidas_(etapas, progressoDa_(x['ID'])));
    out.trilha = String(tr['Título'] || ''); out.notaMinima = notaMinima_(tr); out.temProva = questoes_(tr).length > 0;
    out.quando = out.avaliadoEm || out.concluidaEm || out.certificadoEm;
    return out;
  }).sort(function (a, b) { return String(b.quando).localeCompare(String(a.quando)); });
}

function listarConclusoes() { exigirSessao_(); return linhasConclusao_(); }

function conclusoesNovas() {
  const u = exigirSessao_();
  if (u.perfil !== 'Administradora') return 0;
  return linhasConclusao_().filter(function (x) { return !x.visto; }).length;
}

function marcarConclusaoVista(inscricaoId) {
  exigirSessao_();
  umVivo_('inscricoes', inscricaoId, 'Inscrição');
  gravarForm_('inscricoes', { ID: inscricaoId, VistoAdmin: new Date() }, ['VistoAdmin']);
  return { ok: true };
}

/* ===================== TRILHA PRONTA: NEEMIAS ======================
 * Material próprio do Chamados para Reedificar (sem citação longa de tradução bíblica:
 * as passagens vão como referência, para ler na Bíblia do app).
 */
const TRILHA_NEEMIAS_ = {
  titulo: 'Neemias: reedificar e liderar',
  publico: 'Líderes e futuros líderes do ministério',
  descricao: 'Uma caminhada pelo livro de Neemias, do capítulo 1 ao 13, para aprender a liderar com oração, planejamento, trabalho em equipe, integridade e respeito, tudo para a glória de Deus, aplicando cada princípio aos dias de hoje.',
  carga: 24,
  etapas: [
    { t: 'O peso pelo que está quebrado', r: 'Ne 1:1-11', p: [
      'O que hoje “quebra o seu coração” no ministério ou na sua cidade?',
      'Quanto tempo você costuma passar orando antes de agir num problema importante?',
      'Por que Neemias diz “nós pecamos” e não “eles pecaram”? O que isso ensina a um líder?'], c: [
      '**Contexto**',
      'Neemias vivia em Susã, a capital do Império Persa, e servia como copeiro do rei Artaxerxes, um cargo de enorme confiança. Jerusalém estava com os muros derrubados e as portas queimadas, e o povo que voltara do exílio vivia em humilhação.',
      '',
      '**O que aconteceu**',
      'Quando o irmão Hanani trouxe as notícias, Neemias não deu de ombros: sentou-se, chorou, lamentou, jejuou e orou por dias (1:4). Na oração ele adora a Deus, confessa os pecados do povo incluindo a si mesmo (1:6-7), lembra as promessas de Deus (1:8-9) e só no fim faz um pedido concreto: favor diante do rei (1:11).',
      '',
      '**Princípios**',
      '• Liderança começa com um coração que se importa. Neemias tinha conforto e posição, mas se deixou incomodar pelo que estava quebrado.',
      '• Antes da ação vem a oração. O primeiro “projeto” de Neemias foi de joelhos.',
      '• O líder se identifica com o povo: ele não aponta culpados, ele se inclui.',
      '',
      '**Para hoje**',
      '=={amarelo}Todo projeto do ministério deve nascer de oração, não de vaidade ou pressa.== Quando você perceber uma necessidade (uma família ferida, um bairro abandonado, um grupo sem cuidado), leve primeiro a Deus, depois ao planejamento. Liderar não é ter um cargo; é carregar um peso por amor.']},
    { t: 'Coragem e planejamento diante do rei', r: 'Ne 2:1-10', p: [
      'Que “pedido específico” você precisa fazer a Deus e às pessoas para tirar um projeto do papel?',
      'Como você equilibra fé e planejamento na sua liderança?',
      'Já fez uma “oração relâmpago” num momento decisivo? Como foi?'], c: [
      '**Contexto**',
      'Passaram-se cerca de quatro meses entre a notícia (mês de Quisleu) e o momento diante do rei (mês de Nisã). Nesse tempo Neemias orou e pensou no que pediria. Mostrar tristeza diante do rei era arriscado.',
      '',
      '**O que aconteceu**',
      'O rei percebeu o rosto triste. Neemias teve medo, mas falou a verdade. Quando o rei perguntou “o que você pede?”, ele orou em silêncio ao Deus dos céus (2:4) e respondeu com um plano claro: licença e prazo para a viagem (2:5-6), cartas aos governadores para passar com segurança (2:7) e uma carta para Asafe, o guarda das florestas do rei, liberar madeira (2:8). O rei concedeu tudo, e Neemias reconhece: foi a boa mão de Deus sobre ele (2:8).',
      '',
      '**Princípios**',
      '• Esperar o tempo de Deus não é ficar parado: é orar e se preparar.',
      '• Fé e planejamento andam juntos. Neemias sabia prazos, rotas e materiais.',
      '• Coragem é falar com verdade mesmo com medo.',
      '• O líder dá o crédito a Deus pelas portas que se abrem.',
      '',
      '**Para hoje**',
      'Antes de apresentar um projeto à liderança, a um parceiro ou a uma empresa, saiba **o que você precisa, quanto tempo leva e quem precisa estar envolvido**. =={amarelo}Um pedido claro mostra responsabilidade e respeito pelo tempo do outro.==']},
    { t: 'Ver a realidade e compartilhar a visão', r: 'Ne 2:11-20', p: [
      'Antes de propor mudanças, você costuma ouvir e observar a realidade? Como?',
      'Como você comunicaria a visão do Chamados para Reedificar a alguém em poucas frases?',
      'Como reagir quando alguém zomba ou desacredita do que Deus colocou no seu coração?'], c: [
      '**O que aconteceu**',
      'Ao chegar a Jerusalém, Neemias esperou três dias. Depois saiu de noite, com poucos homens, e inspecionou os muros sem contar a ninguém o que Deus havia colocado no seu coração (2:12-16). Só então reuniu os líderes e apresentou a situação e a visão: “venham, vamos reconstruir” (2:17). Contou como Deus o havia ajudado e o que o rei dissera, e o povo respondeu: “Levantemo-nos e edifiquemos” (2:18). Sambalate, Tobias e Gesém zombaram (2:19), e Neemias respondeu com firmeza: o Deus dos céus nos fará prosperar (2:20).',
      '',
      '**Princípios**',
      '• Diagnóstico antes do discurso: o líder conhece a realidade de perto.',
      '• Discrição: nem toda ideia precisa ser anunciada antes da hora.',
      '• A visão é compartilhada com o “nós”: a reconstrução era de todos.',
      '• Testemunho fortalece: contar o que Deus já fez anima a equipe.',
      '',
      '**Para hoje**',
      'Esta é a passagem que dá nome ao ministério. =={amarelo}Reedificar é ver o que está em ruínas, assumir junto e convidar outros a levantar o muro.== Um bom líder visita, escuta, levanta dados e só depois propõe. E, diante da crítica, não responde com raiva, mas com confiança em Deus.']},
    { t: 'Cada um no seu lugar: trabalho em equipe', r: 'Ne 3:1-32', p: [
      'Qual é o “trecho do muro” que Deus confiou a você hoje?',
      'Que dons diferentes você enxerga na sua equipe? Eles estão bem aproveitados?',
      'O que fazer com quem “não se sujeita ao serviço”, como os nobres de Tecoa?'], c: [
      '**O que aconteceu**',
      'O capítulo 3 parece uma lista de nomes, mas é um retrato de organização. O sumo sacerdote Eliasibe e os sacerdotes começam pela Porta das Ovelhas (3:1). Trabalham ourives e perfumistas, gente que não era de obra pesada (3:8). Salum trabalha com as filhas (3:12). Vários reparam o trecho em frente à própria casa (3:10, 23, 28-30). Baruque trabalha com grande ardor (3:20). Mas os nobres de Tecoa não se dispuseram ao serviço (3:5), enquanto o povo de Tecoa fez até um segundo trecho (3:27).',
      '',
      '**Princípios**',
      '• Divisão clara de tarefas: cada grupo sabia o seu trecho e o seu ponto de início e fim.',
      '• Liderança pelo exemplo: os líderes espirituais começaram primeiro.',
      '• Todos cabem na obra: profissões, famílias, homens e mulheres.',
      '• Proximidade gera compromisso: cuidar do que está perto de casa.',
      '• Deus registra o esforço de cada um, inclusive quem fez com ardor.',
      '',
      '**Para hoje**',
      'Num ministério ninguém faz tudo e ninguém fica sem lugar. =={amarelo}Delegar é confiar um trecho a alguém e deixar claro onde começa e onde termina a responsabilidade.== Use os dons das pessoas, reconheça quem se dedica e não deixe que a omissão de alguns desanime o resto da equipe.']},
    { t: 'Oposição, cansaço e perseverança', r: 'Ne 4:1-23', p: [
      'Quais “zombarias” ou desânimos mais atrapalham a sua equipe hoje?',
      'Como você cuida de quem está cansado sem parar a obra?',
      'Qual é a sua “trombeta”: como a equipe se reúne rápido quando há um problema?'], c: [
      '**O que aconteceu**',
      'Sambalate zombou do trabalho e Tobias disse que até uma raposa derrubaria aquele muro (4:1-3). Neemias orou e o povo continuou, porque tinha ânimo para trabalhar (4:4-6). Vieram ameaças de ataque; eles oraram e puseram guardas dia e noite (4:9). Judá desabafou: as forças estão acabando e há entulho demais (4:10). Neemias reorganizou: famílias posicionadas, metade trabalhava e metade guardava (4:13, 16), quem carregava material trabalhava com uma mão e segurava a arma com a outra (4:17), e uma trombeta reunia todos onde fosse preciso (4:19-20). E lembrou ao povo: não tenham medo, lembrem-se do Senhor, grande e temível, e lutem pelas suas famílias (4:14).',
      '',
      '**Princípios**',
      '• Oração e ação juntas: orar e pôr guarda não se contradizem.',
      '• O cansaço é real e deve ser ouvido, não ignorado.',
      '• Diante da pressão, o líder reorganiza a equipe em vez de desistir.',
      '• Comunicação rápida (a trombeta) mantém o grupo unido.',
      '',
      '**Para hoje**',
      'Críticas, redes sociais, falta de recursos e cansaço vão aparecer. =={amarelo}O líder não nega o problema: escuta, ajusta a estratégia, protege as pessoas e lembra a todos de quem é a obra.== Tenha canais claros para avisos urgentes e momentos de oração em equipe.']},
    { t: 'Justiça, respeito e integridade', r: 'Ne 5:1-19', p: [
      'Existe alguma “injustiça silenciosa” dentro da sua equipe ou ministério que precisa ser tratada?',
      'O que significa, para você, liderar “por temor de Deus” quando se trata de dinheiro e privilégios?',
      'Como corrigir alguém com firmeza e ainda assim com respeito?'], c: [
      '**O que aconteceu**',
      'No meio da obra, surgiu um clamor: famílias passavam fome, hipotecavam campos e até entregavam filhos como escravos para pagar dívidas aos próprios irmãos judeus (5:1-5). Neemias ficou muito indignado, mas primeiro refletiu (5:6-7). Depois confrontou os nobres e oficiais em assembleia, pediu que parassem de cobrar juros e devolvessem campos e bens, e eles se comprometeram diante dos sacerdotes (5:7-13). Neemias também conta que, durante doze anos como governador, ele e seus irmãos não usaram o sustento a que tinham direito, por temor a Deus e para não pesar sobre o povo (5:14-18).',
      '',
      '**Princípios**',
      '• O inimigo de fora era perigoso, mas a injustiça de dentro destruiria a obra.',
      '• Indignação com reflexão: Neemias pensou antes de agir.',
      '• Correção pública quando o erro é público, com compromisso concreto.',
      '• Integridade e exemplo: abrir mão de privilégios para servir.',
      '',
      '**Para hoje**',
      '=={amarelo}Nenhum projeto vale mais do que as pessoas.== Transparência financeira, tratar todos com dignidade, não usar a posição para benefício próprio e não deixar que alguém seja explorado na equipe. O respeito é o que sustenta o muro por dentro.']},
    { t: 'Foco e discernimento', r: 'Ne 6:1-19', p: [
      'Quais convites ou distrações tiram você da “grande obra” que Deus confiou?',
      'Como você reage quando surgem boatos ou acusações?',
      'Como discernir um conselho que parece espiritual mas leva ao medo ou ao erro?'], c: [
      '**O que aconteceu**',
      'Faltando só as portas, os inimigos mudaram de estratégia. Convidaram Neemias para uma reunião no vale de Ono, com a intenção de lhe fazer mal. Ele respondeu: estou fazendo uma grande obra e não posso descer (6:2-3), e repetiu a resposta quatro vezes (6:4). Na quinta vez mandaram uma carta aberta com boatos de rebelião (6:5-7); Neemias negou com calma e orou: fortalece as minhas mãos (6:8-9). Depois, um falso profeta, Semaías, contratado pelos inimigos, sugeriu que ele se escondesse no templo para salvar a vida; Neemias percebeu a armadilha e não foi (6:10-13). O muro foi concluído em 52 dias (6:15), e até os inimigos reconheceram que a obra fora feita por Deus (6:16).',
      '',
      '**Princípios**',
      '• Foco: saber dizer não a boas reuniões que tiram você do essencial.',
      '• Diante de boatos, responder com a verdade e voltar ao trabalho.',
      '• Discernimento: nem toda palavra “espiritual” vem de Deus.',
      '• Resultado que glorifica a Deus: a obra concluída fala por si.',
      '',
      '**Para hoje**',
      '=={amarelo}Prioridade é dizer “não” para muita coisa para dizer “sim” ao que Deus mandou.== Organize a agenda pelo propósito do ministério, cuidado com fofocas e polêmicas, e busque conselho em pessoas maduras e na Palavra.']},
    { t: 'Organizar e escolher líderes pelo caráter', r: 'Ne 7:1-5', p: [
      'Que critérios você usa para escolher alguém para uma função de liderança?',
      'Quais “portas” do ministério precisam de rotina e cuidado depois que o projeto termina?',
      'Por que registrar pessoas e processos também é cuidar delas?'], c: [
      '**O que aconteceu**',
      'Com o muro pronto, Neemias organiza a vida da cidade: nomeia porteiros, cantores e levitas (7:1). Coloca à frente de Jerusalém seu irmão Hanani e Hananias, o comandante da fortaleza, porque era homem fiel e temia a Deus mais do que muitos (7:2). Define regras simples de segurança: as portas só abririam com o sol alto e haveria guardas, cada um perto da sua casa (7:3). Percebendo que a cidade era grande e tinha pouca gente, Deus lhe põe no coração reunir e registrar as famílias (7:4-5).',
      '',
      '**Princípios**',
      '• Construir é uma fase; manter funcionando exige organização.',
      '• Líderes são escolhidos por fidelidade e temor a Deus, não só por talento.',
      '• Processos simples e claros protegem a comunidade.',
      '• Conhecer e registrar as pessoas é parte do cuidado.',
      '',
      '**Para hoje**',
      'Depois de um evento ou projeto, o que fica? =={amarelo}Funções definidas, rotinas, responsáveis e cadastro de pessoas.== É isso que transforma um esforço pontual num ministério que permanece. É também por isso que esta trilha existe: preparar pessoas fiéis antes de confiar a elas uma porta.']},
    { t: 'A Palavra no centro', r: 'Ne 8:1-18', p: [
      'Como a Palavra de Deus está presente nas decisões e reuniões da sua equipe?',
      'Você consegue explicar uma passagem de forma que outros entendam e apliquem?',
      'Onde está a sua força nos dias difíceis: na tristeza pelo erro ou na alegria do Senhor?'], c: [
      '**O que aconteceu**',
      'O povo se reuniu como um só homem na praça e pediu que o escriba Esdras trouxesse o livro da Lei (8:1). Ele leu do amanhecer ao meio-dia, num púlpito de madeira, e todos ouviram com atenção, de pé (8:3-5). Os levitas explicavam o sentido para que o povo entendesse (8:7-8). O povo chorou ao ouvir a Palavra, mas Neemias, Esdras e os levitas disseram: hoje é dia consagrado; não fiquem tristes, porque a alegria do Senhor é a força de vocês (8:9-10). Depois celebraram a Festa das Cabanas com grande alegria (8:14-17).',
      '',
      '**Princípios**',
      '• O muro protegia a cidade; a Palavra formava o povo.',
      '• Ensino claro: ler, explicar o sentido e ajudar a entender.',
      '• A Palavra confronta e também consola.',
      '• Alegria e celebração fazem parte da vida com Deus.',
      '',
      '**Para hoje**',
      '=={amarelo}Um ministério forte não se sustenta só com estrutura: precisa de pessoas formadas pela Palavra.== Abra reuniões com a Bíblia, ensine com clareza, explique o contexto e ajude cada pessoa a aplicar o que leu. A alegria do Senhor é combustível para servir.']},
    { t: 'Arrependimento e compromissos claros', r: 'Ne 9:1-38; Ne 10:28-39', p: [
      'Que compromissos concretos a sua equipe precisa assumir por escrito?',
      'Por que lembrar a fidelidade de Deus no passado ajuda a obedecer no presente?',
      'O que significa, na prática, “não desamparar a casa de Deus” hoje?'], c: [
      '**O que aconteceu**',
      'O povo se reuniu com jejum, confessou os seus pecados, leu a Lei por um quarto do dia e adorou por outro quarto (9:1-3). Os levitas conduziram uma longa oração que recorda a história: a criação, Abraão, o êxodo, o deserto, a terra prometida e as rebeldias do povo; em tudo Deus foi fiel e cheio de misericórdia (9:6-31). Em seguida o povo firmou um compromisso por escrito, selado pelos líderes (9:38; 10:1). Prometeram andar na Lei de Deus, guardar o sábado, sustentar o serviço do templo com ofertas e dízimos e não desamparar a casa de Deus (10:28-39).',
      '',
      '**Princípios**',
      '• Arrependimento verdadeiro leva a mudança concreta.',
      '• Lembrar a fidelidade de Deus gera gratidão e confiança.',
      '• Compromissos escritos e assumidos juntos fortalecem a cultura.',
      '• O sustento da obra é responsabilidade de todos.',
      '',
      '**Para hoje**',
      '=={amarelo}Valores que não são escritos e combinados acabam esquecidos.== Combine com sua equipe acordos simples: horários, prestação de contas, cuidado uns com os outros, fidelidade nas ofertas, reuniões de oração. E revise esses compromissos de tempos em tempos.']},
    { t: 'Ocupar, reconhecer e celebrar', r: 'Ne 11:1-2; Ne 12:27-43', p: [
      'Quem na sua equipe se ofereceu voluntariamente e merece ser reconhecido?',
      'Como o seu ministério celebra as vitórias que Deus deu?',
      'Por que é importante “ocupar a cidade” depois de reconstruir?'], c: [
      '**O que aconteceu**',
      'Jerusalém tinha muros, mas pouca gente. Os líderes passaram a morar lá e o povo lançou sortes para que um em cada dez famílias também fosse morar na cidade (11:1). O povo abençoou todos os que se ofereceram voluntariamente (11:2). Na dedicação do muro, reuniram levitas e cantores, purificaram-se, e Neemias organizou dois grandes coros de ação de graças que andaram sobre o muro em direções opostas e se encontraram na casa de Deus (12:27-40). Ofereceram sacrifícios e se alegraram tanto que a alegria de Jerusalém foi ouvida de longe (12:43).',
      '',
      '**Princípios**',
      '• Não basta construir: é preciso ocupar, morar, estar presente.',
      '• Quem se oferece voluntariamente deve ser honrado.',
      '• Celebração organizada e cheia de gratidão glorifica a Deus.',
      '• A alegria de uma comunidade unida testemunha para quem está de fora.',
      '',
      '**Para hoje**',
      '=={amarelo}Reconheça publicamente quem serve e celebre as vitórias dando a glória a Deus.== Projetos concluídos precisam de pessoas que permaneçam: acompanhe as famílias, ocupe os territórios com presença e cuidado, não só com eventos.']},
    { t: 'Manter o que foi edificado', r: 'Ne 13:1-31', p: [
      'Que “pequenos desvios” podem ir enfraquecendo o ministério com o tempo?',
      'Como você presta contas da sua liderança e a quem?',
      'O que você quer que Deus “lembre” sobre o seu serviço?'], c: [
      '**O que aconteceu**',
      'Neemias voltou ao rei por um tempo, no trigésimo segundo ano de Artaxerxes (13:6). Quando retornou, encontrou desvios: o sacerdote Eliasibe havia cedido a Tobias, o antigo opositor, uma sala no templo (13:4-7). Neemias jogou fora os móveis de Tobias e restaurou o lugar (13:8-9). Os levitas não estavam recebendo o sustento e tinham voltado para os campos; ele reorganizou e nomeou tesoureiros considerados fiéis (13:10-13). Também corrigiu o comércio no sábado (13:15-22) e os casamentos que afastavam o povo de Deus (13:23-27). Ele termina orando: lembra-te de mim, meu Deus, para o meu bem (13:31).',
      '',
      '**Princípios**',
      '• O que foi construído precisa ser mantido com vigilância.',
      '• Desvios começam pequenos e com pessoas próximas.',
      '• Correção firme, com coragem, mesmo depois de anos de serviço.',
      '• Confiar tesouraria e recursos a pessoas fiéis e com prestação de contas.',
      '• O líder serve buscando a aprovação de Deus, não aplausos.',
      '',
      '**Para hoje**',
      '=={amarelo}Liderar é um compromisso de longo prazo.== Revise com frequência se o ministério continua fiel ao propósito, cuide das finanças com transparência, corrija com amor e firmeza e lembre que o seu serviço é para a glória de Deus. Assim, reedificar vidas vira um estilo de vida, não um evento.']}
  ],
  avaliacao: [
    { q: 'Qual era a função de Neemias na corte do rei Artaxerxes?', o: ['Escriba da Lei', 'Copeiro do rei', 'Comandante do exército', 'Governador de Susã'], c: 1 },
    { q: 'Ao receber a notícia sobre Jerusalém, qual foi a primeira atitude de Neemias?', o: ['Partiu imediatamente para Jerusalém', 'Escreveu uma carta aos líderes de Judá', 'Chorou, jejuou e orou por dias', 'Pediu dinheiro ao rei'], c: 2 },
    { q: 'Na oração do capítulo 1, Neemias confessa o pecado do povo dizendo:', o: ['“Eles pecaram”', '“Nós pecamos”, incluindo a si mesmo', '“Os nossos pais pecaram, não nós”', 'Ele não confessa pecados'], c: 1 },
    { q: 'O que Neemias fez no breve momento entre a pergunta do rei e a sua resposta?', o: ['Pediu conselho à rainha', 'Orou ao Deus dos céus', 'Saiu para pensar', 'Consultou os sábios'], c: 1 },
    { q: 'O pedido de Neemias ao rei mostra fé e planejamento porque incluiu:', o: ['Só um pedido de oração', 'Licença, prazo, cartas aos governadores e madeira para a obra', 'Um exército para atacar os inimigos', 'Apenas dinheiro'], c: 1 },
    { q: 'Ao chegar a Jerusalém, antes de reunir o povo, Neemias:', o: ['Fez um grande discurso na praça', 'Inspecionou os muros de noite, com poucos homens e em silêncio', 'Chamou Sambalate para negociar', 'Começou a obra sozinho'], c: 1 },
    { q: 'Qual foi a resposta do povo ao ouvir a visão de reconstrução?', o: ['“Não temos forças”', '“Levantemo-nos e edifiquemos”', '“Esperemos o rei”', '“Vamos pedir aos inimigos”'], c: 1 },
    { q: 'O capítulo 3 ensina principalmente sobre:', o: ['Batalhas militares', 'Trabalho em equipe, com cada grupo responsável por um trecho', 'A genealogia dos reis', 'As leis do sábado'], c: 1 },
    { q: 'Quem NÃO se dispôs a trabalhar na obra, segundo o capítulo 3?', o: ['Os sacerdotes', 'As filhas de Salum', 'Os nobres de Tecoa', 'Os ourives'], c: 2 },
    { q: 'Diante das ameaças e do cansaço (capítulo 4), a atitude de Neemias foi:', o: ['Parar a obra até a situação melhorar', 'Orar, pôr guardas e reorganizar a equipe', 'Negociar com os inimigos', 'Trabalhar só de noite'], c: 1 },
    { q: 'No capítulo 5, qual problema interno ameaçava a obra?', o: ['Falta de madeira', 'Exploração dos pobres com dívidas e juros pelos próprios irmãos', 'Brigas entre os cantores', 'Falta de sacerdotes'], c: 1 },
    { q: 'Por que Neemias não usou o sustento a que tinha direito como governador?', o: ['Porque era rico', 'Por temor a Deus e para não pesar sobre o povo', 'Porque o rei proibiu', 'Porque não sabia que tinha direito'], c: 1 },
    { q: 'Ao ser chamado para uma reunião no vale de Ono, Neemias respondeu:', o: ['Que iria no dia seguinte', 'Que estava fazendo uma grande obra e não podia descer', 'Que mandaria um representante', 'Que só iria com guardas'], c: 1 },
    { q: 'Em quantos dias o muro foi concluído?', o: ['40 dias', '52 dias', '70 dias', '7 dias'], c: 1 },
    { q: 'Que qualidade fez Neemias escolher Hananias para liderar a cidade?', o: ['Ser rico e influente', 'Ser fiel e temer a Deus mais do que muitos', 'Ser da família real', 'Ter sido soldado'], c: 1 },
    { q: 'No capítulo 8, o que os levitas faziam enquanto a Lei era lida?', o: ['Tocavam instrumentos', 'Explicavam o sentido para que o povo entendesse', 'Recolhiam ofertas', 'Vigiavam as portas'], c: 1 },
    { q: 'Qual frase foi dita ao povo que chorava ao ouvir a Palavra?', o: ['“Chorem até o fim do dia”', '“A alegria do Senhor é a força de vocês”', '“Voltem para suas casas em silêncio”', '“Jejuem por sete dias”'], c: 1 },
    { q: 'Ao voltar a Jerusalém (capítulo 13), o que Neemias encontrou no templo?', o: ['Os muros caídos de novo', 'Tobias morando numa sala do templo', 'O templo fechado', 'Esdras doente'], c: 1 },
    { q: 'Para cuidar do sustento dos levitas, Neemias:', o: ['Pagou tudo do próprio bolso', 'Nomeou tesoureiros considerados fiéis', 'Mandou os levitas trabalharem nos campos', 'Pediu ajuda ao rei'], c: 1 },
    { q: 'Qual destas é a melhor aplicação de Neemias para um líder de ministério hoje?', o: ['Fazer tudo sozinho para garantir a qualidade', 'Orar, planejar, delegar com clareza, agir com integridade e dar a glória a Deus', 'Evitar conflitos a qualquer custo', 'Priorizar o projeto acima das pessoas'], c: 1 }
  ]
};

/** Cria a trilha pronta de Neemias (etapas + avaliação, nota mínima 80). */
function criarTrilhaNeemias() {
  exigirSessao_();
  const m = TRILHA_NEEMIAS_;
  const ja = vivos_('trilhas', function (r) { return String(r['Título']) === m.titulo; })[0];
  if (ja) throw new Error('A trilha "' + m.titulo + '" já existe. Abra em Formação para editar.');
  const tr = salvarTrilha({ 'Título': m.titulo, 'Público': m.publico, 'Descrição': m.descricao, CargaHoras: m.carga, 'Situação': 'Ativa',
    'Responsável': nomeAdministradora_(), Cargo: 'Direção Geral', Cor: '#C9A24B' });
  m.etapas.forEach(function (e) {
    salvarEtapa({ TrilhaId: tr.id, 'Título': e.t, 'Conteúdo': e.c.join('\n'), 'Referências': e.r, Perguntas: e.p.join('\n') });
  });
  // varia a posição da alternativa correta (A, B, C, D...)
  salvarAvaliacao(tr.id, m.avaliacao.map(function (x, i) {
    const k = (i * 3 + 1) % x.o.length;
    return { pergunta: x.q, opcoes: x.o.slice(k).concat(x.o.slice(0, k)), correta: (x.c - k + x.o.length) % x.o.length };
  }), 80);
  return { ok: true, id: tr.id, etapas: m.etapas.length, questoes: m.avaliacao.length };
}
