/**
 * PEQUENO DOM — PÚBLICO (projeto Apps Script SEPARADO)
 *
 * Este projeto só faz uma coisa: mostrar um item compartilhado a partir do token do link.
 * Ele não tem nenhuma outra função acessível pelo navegador, então quem abre o link
 * não consegue ver nem alterar mais nada do Pequeno Dom.
 *
 * Implantação: Aplicativo da Web · Executar como: Eu · Quem pode acessar: Qualquer pessoa.
 */

const DATABASE_ID = '1gEX3AHaZSkn-leSSWcVpW_WoXKjzA7I1RmgUE4BCG0k';

function doGet(e) {
  const token = String((e && e.parameter && e.parameter.c) || '');
  let dados = null;
  let erro = '';
  if (!/^[a-f0-9]{64}$/.test(token)) {
    erro = 'Este link não é válido.';
  } else {
    try {
      dados = buscarCompartilhado_(token);
      if (!dados) erro = 'Este conteúdo não está mais disponível. O link pode ter expirado ou sido revogado.';
    } catch (err) {
      erro = 'Não foi possível carregar o conteúdo agora. Tente novamente mais tarde.';
    }
  }
  const t = HtmlService.createTemplateFromFile('Publico');
  t.dados = dados;
  t.erro = erro;
  return t.evaluate()
    .setTitle(dados ? dados.titulo + ' · Pequeno Dom' : 'Pequeno Dom')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function buscarCompartilhado_(token) {
  const sh = SpreadsheetApp.openById(DATABASE_ID).getSheetByName('compartilhamentos');
  if (!sh) return null;
  const v = sh.getDataRange().getValues();
  const h = v[0].map(String);
  const c = {};
  h.forEach(function (x, i) { c[x] = i; });
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][c['Token']]) !== token) continue;
    if (v[i][c['Status']] !== 'Ativo') return null;
    const exp = v[i][c['ExpiraEm']];
    if (exp instanceof Date && exp.getTime() < Date.now()) return null;
    const lock = LockService.getScriptLock();
    if (lock.tryLock(3000)) {
      try {
        sh.getRange(i + 1, c['Acessos'] + 1).setValue((Number(v[i][c['Acessos']]) || 0) + 1);
        sh.getRange(i + 1, c['ÚltimoAcesso'] + 1).setValue(new Date());
      } finally { lock.releaseLock(); }
    }
    const dados = JSON.parse(String(v[i][c['Conteúdo']] || '{}'));
    dados.expiraEm = exp instanceof Date ? Utilities.formatDate(exp, Session.getScriptTimeZone(), 'dd/MM/yyyy') : '';
    return dados;
  }
  return null;
}
