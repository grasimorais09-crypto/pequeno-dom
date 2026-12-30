/**
 * REEDIFICAR — Acesso de usuários
 *
 * O app é publicado como "Qualquer pessoa", então a proteção é feita NO SERVIDOR:
 *   - A interface chama tudo por rpc(token, função, argumentos).
 *   - rpc valida a sessão, confere o perfil e só então executa a função.
 *   - Toda função pública do app começa com exigirSessao_(): chamada direta, sem sessão, é recusada.
 *
 * Perfis: Administradora (tudo), Membro (lê e escreve no espaço compartilhado), Leitor (só lê o material do
 *   ministério). Todos têm o próprio espaço pessoal (diário, testemunhos, escritos), que só a própria pessoa vê.
 * Senhas: guardadas apenas como hash SHA-256 com sal e 1.500 rodadas. Sessões: 12 h ou 30 dias.
 */

const PERFIS = ['Administradora', 'Membro', 'Leitor'];
const SESSAO_HORAS = 12;
const SESSAO_LEMBRAR_DIAS = 30;
const MAX_TENTATIVAS = 5;
const BLOQUEIO_MIN = 15;

let CTX_ = null; // { usuario: {id, nome, email, perfil} } durante uma chamada autorizada

// Só a administradora
const SO_ADMIN_ = /^(salvarConfiguracoes|getConfiguracoes|salvarChave\w*|removerChave\w*|escolherVersao\w*|listarVersoesYouVersion|importarBiblia\w*|diagnostico\w*|ativar\w*|fazerBackup|testarBackup|restaurarBackup|inspecionarBackup|listarBackups|listarUsuarios|salvarUsuario|gerarCodigoAcesso|enviarCodigoPorEmail|listarCompartilhamentos|revogarCompartilhamento|setupApp|getDatabaseInfo|getAgenda|saveAgendaEvent|deleteAgendaEvent|atualizarIndice\w*|salvarTrilha|excluirTrilha|salvarEtapa|excluirEtapa|reordenarEtapas|importarPastaNaTrilha|inscreverPessoas|removerInscricao|salvarMentoria|emitirCertificado|listarTrilhas|obterTrilhaAdmin|respostasDaInscricao|salvarAvaliacao|gerarAvaliacaoIA|listarConclusoes|marcarConclusaoVista|conclusoesNovas|criarTrilhaNeemias|obterPrecificacao|salvarItemPreco|excluirItemPreco|salvarKitPreco|excluirKitPreco|criarPrecificacaoInicial|listarContatosSite|atualizarContatoSite)$/;
// Ações que gravam (bloqueadas para o perfil Leitor)
const ESCRITA_ = /^(salvar(?!MeuPerfil)\w*|excluir\w*|restaurar\w*|criar\w*|remover\w*|reordenar\w*|mover\w*|marcar\w*|saveAgendaEvent|deleteAgendaEvent|iaSugerir|iaDecidir|atualizarIndice\w*|atualizarDocumento\w*|ligarDocumento\w*|desligarDocumento\w*|exportar\w*|revogar\w*)$/;

// O perfil Leitor só lê o material do ministério, mas escreve no próprio espaço (diário, testemunhos, Bíblia...).
function escritaPessoal_(fn, args) {
  args = Array.isArray(args) ? args : [];
  if (/^(salvarRegistro|excluirRegistro|restaurarRegistro)$/.test(fn)) return MODULOS_PESSOAIS_.indexOf(args[0]) !== -1 && args[0] !== 'marcacoes';
  return /^(salvarMarcacao|removerMarcacao|marcarCapituloLido|reordenarCapitulos)$/.test(fn);
}

function exigirSessao_() {
  if (!CTX_ || !CTX_.usuario) throw new Error('Acesso não autorizado. Entre novamente no Chamados para Reedificar.');
  return CTX_.usuario;
}
function usuarioAtual_() { return CTX_ && CTX_.usuario ? CTX_.usuario : null; }

/* ========================= PONTO ÚNICO DE ENTRADA ======================= */

/** Toda chamada da interface passa por aqui. */
function rpc(token, fn, args) {
  const u = validarToken_(token);
  if (!u) throw new Error('SESSAO_EXPIRADA');
  if (typeof fn !== 'string' || !/^[A-Za-z][A-Za-z0-9]*$/.test(fn) || fn === 'rpc') throw new Error('Ação inválida.');
  const f = funcaoGlobal_(fn);
  if (typeof f !== 'function') throw new Error('Ação desconhecida: ' + fn);
  if (SO_ADMIN_.test(fn) && u.perfil !== 'Administradora') throw new Error('Somente a administradora pode fazer isso.');
  if (u.perfil === 'Leitor' && ESCRITA_.test(fn) && !escritaPessoal_(fn, args)) throw new Error('Seu perfil é somente leitura.');
  CTX_ = { usuario: u };
  try {
    const res = f.apply(null, Array.isArray(args) ? args : []);
    // estudos mudaram: os documentos ligados às pastas são atualizados em segundo plano
    if ((/^(salvarRegistro|excluirRegistro|restaurarRegistro)$/.test(fn) && args && (args[0] === 'estudos' || args[0] === 'pastas')) || fn === 'moverEstudosParaPasta') {
      try { agendarDocsPastas_(); } catch (e) { console.warn('agendarDocsPastas_: ' + e.message); }
    }
    return res;
  } finally {
    CTX_ = null;
  }
}

/* ============================== SENHAS ============================== */

function hashSenha_(senha, sal) {
  let h = sal + ':' + senha;
  for (let i = 0; i < 1500; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8));
  }
  return h;
}
function novoSal_() { return Utilities.getUuid().replace(/-/g, ''); }
function novoToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function novoCodigo_() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid());
  for (let i = 0; i < 8; i++) c += letras.charAt((bytes[i] + 256) % letras.length);
  return c;
}
function hashSimples_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8));
}
function validarSenhaNova_(senha) {
  senha = String(senha || '');
  if (senha.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
  if (!/[A-Za-z]/.test(senha) || !/\d/.test(senha)) throw new Error('Use letras e números na senha.');
  return senha;
}
function normEmail_(e) {
  e = String(e || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error('E-mail inválido.');
  return e;
}

/* ============================= USUÁRIOS ============================= */

function tabelaUsuarios_() {
  const sh = sheet_('usuarios');
  return { sh: sh, t: readTable_(sh) };
}
function acharUsuario_(t, campo, valor) {
  return t.values.findIndex(function (r, i) { return i > 0 && String(r[t.c[campo]]).toLowerCase() === String(valor).toLowerCase(); });
}
function publicoUsuario_(r) {
  return { id: String(r['ID']), nome: String(r['Nome'] || ''), email: String(r['Email'] || ''), perfil: String(r['Perfil'] || 'Membro'),
    status: String(r['Status'] || ''), tema: String(r['Tema'] || 'auto'), ultimoAcesso: toIso_(r['UltimoAcesso']) };
}
function temUsuarios_() {
  const t = readTable_(sheet_('usuarios'));
  return t.values.some(function (r, i) { return i > 0 && r[t.c['ID']]; });
}

/* ============================== SESSÕES ============================= */

function criarSessao_(uid, lembrar) {
  const token = novoToken_();
  const exp = Date.now() + (lembrar ? SESSAO_LEMBRAR_DIAS * 86400000 : SESSAO_HORAS * 3600000);
  PropertiesService.getScriptProperties().setProperty('S_' + hashSimples_(token), JSON.stringify({ uid: uid, exp: exp }));
  return token;
}

function validarToken_(token) {
  if (!token || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
  const props = PropertiesService.getScriptProperties();
  const chave = 'S_' + hashSimples_(token);
  const raw = props.getProperty(chave);
  if (!raw) return null;
  const s = JSON.parse(raw);
  if (s.exp < Date.now()) { props.deleteProperty(chave); return null; }
  const cache = CacheService.getScriptCache();
  const ck = 'U_' + s.uid;
  let u = cache.get(ck);
  if (u) u = JSON.parse(u);
  else {
    const tu = tabelaUsuarios_().t;
    const idx = acharUsuario_(tu, 'ID', s.uid);
    if (idx < 1) return null;
    u = publicoUsuario_(rowObj_(tu, tu.values[idx]));
    cache.put(ck, JSON.stringify(u), 300);
  }
  if (u.status !== 'Ativo') { props.deleteProperty(chave); return null; }
  return u;
}

function limparSessoes_(uidFiltro) {
  const props = PropertiesService.getScriptProperties();
  const todas = props.getProperties();
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf('S_') !== 0) return;
    try {
      const s = JSON.parse(todas[k]);
      if (s.exp < Date.now() || (uidFiltro && s.uid === uidFiltro)) props.deleteProperty(k);
    } catch (e) { props.deleteProperty(k); }
  });
  if (uidFiltro) CacheService.getScriptCache().remove('U_' + uidFiltro);
}

/* ======================== FUNÇÕES SEM SESSÃO ======================== */

/** Diz à tela inicial se o app já tem administradora. */
function situacaoAcesso() {
  db_();
  return { configurado: temUsuarios_(), appName: APP_NAME };
}

/**
 * Primeira configuração: cria a conta de administradora.
 * Exige o código de instalação mostrado no editor ao executar setupApp (só a dona do projeto vê).
 */
function configurarAdministradora(codigo, nome, email, senha) {
  return withLock_(function () {
    if (temUsuarios_()) throw new Error('O Chamados para Reedificar já está configurado. Entre com seu e-mail e senha.');
    const props = PropertiesService.getScriptProperties();
    const esperado = props.getProperty('CODIGO_INSTALACAO');
    if (!esperado || String(codigo || '').trim().toUpperCase() !== esperado) throw new Error('Código de instalação incorreto. Execute setupApp no editor para ver o código.');
    nome = String(nome || '').trim();
    if (!nome) throw new Error('Informe seu nome.');
    email = normEmail_(email);
    senha = validarSenhaNova_(senha);
    const sal = novoSal_();
    const tu = tabelaUsuarios_();
    const agora = new Date();
    writeRecord_(tu.sh, tu.t, -1, { 'ID': Utilities.getUuid(), 'Nome': nome, 'Email': email, 'Perfil': 'Administradora', 'Status': 'Ativo',
      'SenhaHash': hashSenha_(senha, sal), 'Salt': sal, 'Tentativas': 0, 'CriadoEm': agora, 'AtualizadoEm': agora });
    props.deleteProperty('CODIGO_INSTALACAO');
    return entrar_(email, senha, true);
  });
}

function entrar(email, senha, lembrar) {
  return withLock_(function () { return entrar_(email, senha, lembrar); });
}

function entrar_(email, senha, lembrar) {
  email = String(email || '').trim().toLowerCase();
  const tu = tabelaUsuarios_();
  const idx = acharUsuario_(tu.t, 'Email', email);
  const erroPadrao = 'E-mail ou senha incorretos.';
  if (idx < 1) { hashSenha_(String(senha || ''), 'x'); throw new Error(erroPadrao); }
  const r = rowObj_(tu.t, tu.t.values[idx]);
  if (r['BloqueadoAte'] instanceof Date && r['BloqueadoAte'].getTime() > Date.now()) {
    throw new Error('Muitas tentativas. Tente de novo em alguns minutos.');
  }
  if (r['Status'] === 'Bloqueado') throw new Error('Seu acesso está suspenso. Fale com a administradora.');
  if (r['Status'] === 'Convidado' || !r['SenhaHash']) throw new Error('Use "Primeiro acesso" com o código que você recebeu para criar sua senha.');
  if (hashSenha_(String(senha || ''), String(r['Salt'])) !== String(r['SenhaHash'])) {
    const n = (Number(r['Tentativas']) || 0) + 1;
    writeRecord_(tu.sh, tu.t, idx, { 'Tentativas': n >= MAX_TENTATIVAS ? 0 : n,
      'BloqueadoAte': n >= MAX_TENTATIVAS ? new Date(Date.now() + BLOQUEIO_MIN * 60000) : '' });
    throw new Error(n >= MAX_TENTATIVAS ? 'Muitas tentativas. Tente de novo em ' + BLOQUEIO_MIN + ' minutos.' : erroPadrao);
  }
  writeRecord_(tu.sh, tu.t, idx, { 'Tentativas': 0, 'BloqueadoAte': '', 'UltimoAcesso': new Date() });
  limparSessoes_(null);
  const token = criarSessao_(String(r['ID']), !!lembrar);
  return { token: token, usuario: publicoUsuario_(r) };
}

/** Primeiro acesso ou senha esquecida: e-mail + código recebido + nova senha. */
function primeiroAcesso(email, codigo, senha) {
  return withLock_(function () {
    email = normEmail_(email);
    senha = validarSenhaNova_(senha);
    const tu = tabelaUsuarios_();
    const idx = acharUsuario_(tu.t, 'Email', email);
    const erro = 'E-mail ou código inválido, ou código vencido. Peça um novo código à administradora.';
    if (idx < 1) throw new Error(erro);
    const r = rowObj_(tu.t, tu.t.values[idx]);
    if (r['Status'] === 'Bloqueado') throw new Error('Seu acesso está suspenso. Fale com a administradora.');
    const venc = r['CodigoExpira'] instanceof Date ? r['CodigoExpira'].getTime() : 0;
    if (!r['CodigoHash'] || venc < Date.now() || hashSimples_(String(codigo || '').trim().toUpperCase() + ':' + r['ID']) !== r['CodigoHash']) {
      const n = (Number(r['Tentativas']) || 0) + 1;
      writeRecord_(tu.sh, tu.t, idx, { 'Tentativas': n, 'CodigoHash': n >= MAX_TENTATIVAS ? '' : r['CodigoHash'] });
      throw new Error(erro);
    }
    const sal = novoSal_();
    writeRecord_(tu.sh, tu.t, idx, { 'SenhaHash': hashSenha_(senha, sal), 'Salt': sal, 'CodigoHash': '', 'CodigoExpira': '',
      'Status': 'Ativo', 'Tentativas': 0, 'BloqueadoAte': '', 'AtualizadoEm': new Date() });
    limparSessoes_(String(r['ID']));
    return entrar_(email, senha, true);
  });
}

function sair(token) {
  if (token && /^[a-f0-9]{64}$/.test(String(token))) PropertiesService.getScriptProperties().deleteProperty('S_' + hashSimples_(token));
  return { ok: true };
}

/* ====================== FUNÇÕES DA USUÁRIA LOGADA ===================== */

function sessaoAtual() { return exigirSessao_(); }

function salvarMeuPerfil(dados) {
  const u = exigirSessao_();
  dados = dados || {};
  return withLock_(function () {
    const tu = tabelaUsuarios_();
    const idx = acharUsuario_(tu.t, 'ID', u.id);
    const rec = { 'AtualizadoEm': new Date() };
    if (dados.Nome !== undefined) { const n = String(dados.Nome).trim(); if (!n) throw new Error('Informe seu nome.'); rec['Nome'] = n; }
    if (dados.Tema !== undefined) rec['Tema'] = ['auto', 'claro', 'escuro'].indexOf(dados.Tema) !== -1 ? dados.Tema : 'auto';
    writeRecord_(tu.sh, tu.t, idx, rec);
    CacheService.getScriptCache().remove('U_' + u.id);
    return publicoUsuario_(rowObj_(tu.t, tu.t.values[idx]));
  });
}

function alterarMinhaSenha(atual, nova) {
  const u = exigirSessao_();
  nova = validarSenhaNova_(nova);
  return withLock_(function () {
    const tu = tabelaUsuarios_();
    const idx = acharUsuario_(tu.t, 'ID', u.id);
    const r = rowObj_(tu.t, tu.t.values[idx]);
    if (hashSenha_(String(atual || ''), String(r['Salt'])) !== String(r['SenhaHash'])) throw new Error('A senha atual não confere.');
    const sal = novoSal_();
    writeRecord_(tu.sh, tu.t, idx, { 'SenhaHash': hashSenha_(nova, sal), 'Salt': sal, 'AtualizadoEm': new Date() });
    return { ok: true };
  });
}

/* ====================== GESTÃO (ADMINISTRADORA) ====================== */

function listarUsuarios() {
  exigirSessao_();
  const t = tabelaUsuarios_().t;
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = rowObj_(t, t.values[i]);
    if (r['ID']) out.push(publicoUsuario_(r));
  }
  return out.sort(function (a, b) { return a.nome.localeCompare(b.nome); });
}

/** Cria ou edita um usuário. Ao criar, devolve um código de primeiro acesso (válido por 7 dias). */
function salvarUsuario(d) {
  const eu = exigirSessao_();
  d = d || {};
  return withLock_(function () {
    const tu = tabelaUsuarios_();
    const nome = String(d.Nome || '').trim();
    const perfil = PERFIS.indexOf(d.Perfil) !== -1 ? d.Perfil : 'Membro';
    const agora = new Date();
    if (!d.ID) {
      if (!nome) throw new Error('Informe o nome.');
      const email = normEmail_(d.Email);
      if (acharUsuario_(tu.t, 'Email', email) > 0) throw new Error('Já existe um usuário com este e-mail.');
      const id = Utilities.getUuid();
      const codigo = novoCodigo_();
      writeRecord_(tu.sh, tu.t, -1, { 'ID': id, 'Nome': nome, 'Email': email, 'Perfil': perfil, 'Status': 'Convidado',
        'CodigoHash': hashSimples_(codigo + ':' + id), 'CodigoExpira': new Date(Date.now() + 7 * 86400000), 'Tentativas': 0,
        'CriadoEm': agora, 'AtualizadoEm': agora });
      return { ok: true, id: id, codigo: codigo, email: email };
    }
    const idx = acharUsuario_(tu.t, 'ID', d.ID);
    if (idx < 1) throw new Error('Usuário não encontrado.');
    const atual = rowObj_(tu.t, tu.t.values[idx]);
    const rec = { 'AtualizadoEm': agora };
    if (nome) rec['Nome'] = nome;
    if (d.Perfil) rec['Perfil'] = perfil;
    if (d.Status) rec['Status'] = ['Ativo', 'Bloqueado', 'Convidado'].indexOf(d.Status) !== -1 ? d.Status : atual['Status'];
    const viraAdminA = (rec['Perfil'] || atual['Perfil']) === 'Administradora' && (rec['Status'] || atual['Status']) === 'Ativo';
    if (atual['Perfil'] === 'Administradora' && !viraAdminA) {
      const admins = tu.t.values.filter(function (r, i) { return i > 0 && r[tu.t.c['Perfil']] === 'Administradora' && r[tu.t.c['Status']] === 'Ativo'; }).length;
      if (admins <= 1) throw new Error('É preciso manter pelo menos uma administradora ativa.');
    }
    if (String(d.ID) === eu.id && rec['Status'] === 'Bloqueado') throw new Error('Você não pode bloquear a si mesma.');
    writeRecord_(tu.sh, tu.t, idx, rec);
    if (rec['Status'] === 'Bloqueado' || rec['Perfil']) limparSessoes_(rec['Status'] === 'Bloqueado' ? String(d.ID) : null);
    CacheService.getScriptCache().remove('U_' + d.ID);
    return { ok: true };
  });
}

/** Novo código de acesso (para quem esqueceu a senha ou perdeu o convite). */
function gerarCodigoAcesso(id) {
  exigirSessao_();
  return withLock_(function () {
    const tu = tabelaUsuarios_();
    const idx = acharUsuario_(tu.t, 'ID', id);
    if (idx < 1) throw new Error('Usuário não encontrado.');
    const codigo = novoCodigo_();
    writeRecord_(tu.sh, tu.t, idx, { 'CodigoHash': hashSimples_(codigo + ':' + id), 'CodigoExpira': new Date(Date.now() + 7 * 86400000),
      'Tentativas': 0, 'BloqueadoAte': '', 'AtualizadoEm': new Date() });
    return { ok: true, codigo: codigo, email: String(tu.t.values[idx][tu.t.c['Email']]) };
  });
}

function enviarCodigoPorEmail(id, codigo) {
  exigirSessao_();
  const tu = tabelaUsuarios_();
  const idx = acharUsuario_(tu.t, 'ID', id);
  if (idx < 1) throw new Error('Usuário não encontrado.');
  const r = rowObj_(tu.t, tu.t.values[idx]);
  const url = ScriptApp.getService().getUrl();
  MailApp.sendEmail({
    to: String(r['Email']),
    subject: 'Seu acesso ao Chamados para Reedificar',
    body: 'Olá, ' + r['Nome'] + '!\n\nVocê recebeu acesso ao Chamados para Reedificar.\n\n1. Abra: ' + url +
      '\n2. Clique em "Primeiro acesso"\n3. Informe este e-mail e o código: ' + codigo +
      '\n4. Crie sua senha.\n\nO código vale por 7 dias.\n\nChamados para Reedificar'
  });
  return { ok: true };
}
