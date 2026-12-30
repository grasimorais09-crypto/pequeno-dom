/**
 * REEDIFICAR — Backup, teste de backup e restauração
 *
 * Backup = cópia completa da planilha de dados na pasta "Pequeno Dom/Backups" do seu Drive.
 * Restaurar = antes de qualquer coisa, faz um backup do estado atual; depois copia as abas
 * escolhidas do backup para a planilha de dados.
 */

const BACKUPS_MANTIDOS = 60;

function fazerBackup(motivo) {
  exigirSessao_();
  const ss = db_();
  const tz = Session.getScriptTimeZone();
  const nome = 'Backup Reedificar - ' + Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH.mm.ss') + (motivo ? ' (' + String(motivo).slice(0, 40) + ')' : '');
  const pasta = subpasta_('Backups');
  setSetting_('UltimoBackup', new Date().toISOString()); // antes da cópia, para a cópia ficar idêntica
  const copia = DriveApp.getFileById(ss.getId()).makeCopy(nome, pasta);

  // Mantém os mais recentes; os antigos vão para a lixeira do Drive (recuperáveis por 30 dias).
  const arquivos = [];
  const it = pasta.getFiles();
  while (it.hasNext()) { const f = it.next(); if (ehBackup_(f.getName())) arquivos.push(f); }
  arquivos.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  arquivos.slice(BACKUPS_MANTIDOS).forEach(function (f) { f.setTrashed(true); });

  return { ok: true, id: copia.getId(), nome: nome, url: copia.getUrl() };
}

function listarBackups() {
  exigirSessao_();
  const pasta = subpasta_('Backups');
  const out = [];
  const it = pasta.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (!ehBackup_(f.getName())) continue;
    out.push({ id: f.getId(), nome: f.getName(), criadoEm: f.getDateCreated().toISOString(), url: f.getUrl() });
  }
  return out.sort(function (a, b) { return b.criadoEm.localeCompare(a.criadoEm); });
}

function backupInfo() {
  exigirSessao_();
  const gatilho = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'backupAutomatico'; });
  return { ultimo: String(getSetting_('UltimoBackup') || ''), automatico: gatilho, ultimoTeste: String(getSetting_('UltimoTesteBackup') || '') };
}

function contagemAbas_(ss) {
  const out = {};
  Object.keys(TABS).forEach(function (k) {
    const sh = ss.getSheetByName(k);
    out[k] = sh ? Math.max(0, sh.getLastRow() - 1) : null;
  });
  return out;
}

/** Faz um backup e confere, aba por aba, se a cópia tem as mesmas linhas da planilha atual. */
function testarBackup() {
  exigirSessao_();
  const b = fazerBackup('teste');
  const atual = contagemAbas_(db_());
  const copia = contagemAbas_(SpreadsheetApp.openById(b.id));
  const abas = Object.keys(atual).map(function (k) {
    return { aba: k, atual: atual[k], backup: copia[k], ok: atual[k] === copia[k] };
  });
  const ok = abas.every(function (a) { return a.ok || a.aba === 'configuracoes'; });
  if (ok) setSetting_('UltimoTesteBackup', new Date().toISOString());
  return { ok: ok, backup: b, abas: abas, registros: abas.reduce(function (s, a) { return s + (a.atual || 0); }, 0) };
}

/** Lista as abas de um backup com a quantidade de linhas, para a usuária escolher o que restaurar. */
function inspecionarBackup(fileId) {
  exigirSessao_();
  verificarBackup_(fileId);
  const ss = SpreadsheetApp.openById(fileId);
  const c = contagemAbas_(ss);
  const atual = contagemAbas_(db_());
  return Object.keys(c).filter(function (k) { return c[k] !== null; })
    .map(function (k) { return { aba: k, backup: c[k], atual: atual[k] }; });
}

function verificarBackup_(fileId) {
  const f = DriveApp.getFileById(fileId);
  const pasta = subpasta_('Backups');
  const pais = f.getParents();
  let dentro = false;
  while (pais.hasNext()) if (pais.next().getId() === pasta.getId()) dentro = true;
  if (!dentro || !ehBackup_(f.getName())) throw new Error('Só é possível restaurar arquivos da pasta Backups do ministério.');
  return f;
}

/**
 * Restaura as abas escolhidas a partir de um backup.
 * Sempre cria antes um backup "antes da restauração", para que a restauração possa ser desfeita.
 */
function restaurarBackup(fileId, abas) {
  exigirSessao_();
  verificarBackup_(fileId);
  if (!abas || !abas.length) throw new Error('Escolha pelo menos uma aba para restaurar.');
  abas.forEach(function (a) { if (!TABS[a]) throw new Error('Aba desconhecida: ' + a); });

  const seguranca = fazerBackup('antes da restauração');
  const origem = SpreadsheetApp.openById(fileId);
  const destino = db_();
  const relatorio = [];
  withLock_(function () {
    abas.forEach(function (a) {
      const so = origem.getSheetByName(a);
      if (!so) { relatorio.push({ aba: a, ok: false, motivo: 'não existe no backup' }); return; }
      const valores = so.getDataRange().getValues();
      let sd = destino.getSheetByName(a) || destino.insertSheet(a);
      sd.clearContents();
      if (valores.length && valores[0].length) sd.getRange(1, 1, valores.length, valores[0].length).setValues(valores);
      relatorio.push({ aba: a, ok: true, linhas: Math.max(0, valores.length - 1) });
    });
  });
  PropertiesService.getScriptProperties().deleteProperty('SCHEMA_VERSION'); // reaplica colunas novas, se faltarem
  CacheService.getScriptCache().remove('cfg');
  DB_CACHE_ = null;
  db_();
  return { ok: true, backupDeSeguranca: seguranca, abas: relatorio };
}

function ativarBackupAutomatico(ativar) {
  exigirSessao_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'backupAutomatico') ScriptApp.deleteTrigger(t);
  });
  if (ativar) ScriptApp.newTrigger('backupAutomatico').timeBased().everyDays(1).atHour(3).create();
  return backupInfo();
}

function backupAutomatico(e) {
  if (!(e && e.triggerUid)) exigirSessao_(); // só o acionador diário roda sem sessão
  CTX_ = CTX_ || { usuario: { id: 'sistema', nome: 'Backup automático', perfil: 'Administradora', status: 'Ativo' } };
  try { fazerBackup('automático'); } finally { CTX_ = null; }
}


// Backups feitos antes da mudança de nome continuam valendo.
function ehBackup_(nome) { return /^Backup (Reedificar|Pequeno Dom) - /.test(String(nome)); }
