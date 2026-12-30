/**
 * REEDIFICAR — PÚBLICO (projeto Apps Script SEPARADO)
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
    .setTitle(dados ? dados.titulo + ' · Chamados para Reedificar' : 'Chamados para Reedificar')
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

// Formatação do texto (mesmas marcas do app): **negrito** *itálico* __sublinhado__ =={amarelo}grifo==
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
function escHtml_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/** HTML seguro de um texto com marcas (usado na página pública). */
function formatar_(texto) {
  return String(texto || '').split('\n').map(function (l) {
    return trechosMarcados_(l).map(function (x) {
      let h = escHtml_(x.t);
      if (x.u) h = '<u>' + h + '</u>';
      if (x.i) h = '<i>' + h + '</i>';
      if (x.b) h = '<b>' + h + '</b>';
      if (x.h) h = '<mark style="background:' + (CORES_GRIFO_[x.h] || '#fff176') + ';color:#1b1b1b;border-radius:3px">' + h + '</mark>';
      return h;
    }).join('');
  }).join('\n');
}
