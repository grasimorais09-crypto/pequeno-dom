/**
 * PEQUENO DOM — Palavra dos mestres
 *
 * Comentários clássicos (domínio público) sobre o trecho bíblico:
 *   - John Wesley, Explanatory Notes upon the Whole Bible (1754-1765): toda a Bíblia
 *   - C. H. Spurgeon, The Treasury of David (1869-1885): Salmos
 * O texto original é buscado no biblehub.com (Wesley) ou no sacred-texts.com (reserva e Spurgeon),
 * guardado na aba "comentarios"
 * e traduzido pelo Gemini (quando a IA está ativa), sempre identificado como tradução.
 *
 * Citações de autores com direitos autorais (ex.: Billy Graham) são cadastradas pela
 * própria usuária, a partir dos livros dela, na aba "citacoes".
 */

const ST_BASE = 'https://sacred-texts.com/bib/cmt/';
// Abreviações usadas pelo sacred-texts para cada livro (código USFM → arquivo)
const ST_LIVROS = {
  GEN:'gen',EXO:'exo',LEV:'lev',NUM:'num',DEU:'deu',JOS:'jos',JDG:'jdg',RUT:'rut','1SA':'sa1','2SA':'sa2','1KI':'kg1','2KI':'kg2',
  '1CH':'ch1','2CH':'ch2',EZR:'ezr',NEH:'neh',EST:'est',JOB:'job',PSA:'psa',PRO:'pro',ECC:'ecc',SNG:'sol',ISA:'isa',JER:'jer',
  LAM:'lam',EZK:'eze',DAN:'dan',HOS:'hos',JOL:'joe',AMO:'amo',OBA:'oba',JON:'jon',MIC:'mic',NAM:'nah',HAB:'hab',ZEP:'zep',
  HAG:'hag',ZEC:'zac',MAL:'mal',MAT:'mat',MRK:'mar',LUK:'luk',JHN:'joh',ACT:'act',ROM:'rom','1CO':'co1','2CO':'co2',GAL:'gal',
  EPH:'eph',PHP:'phi',COL:'col','1TH':'th1','2TH':'th2','1TI':'ti1','2TI':'ti2',TIT:'tit',PHM:'plm',HEB:'heb',JAS:'jam',
  '1PE':'pe1','2PE':'pe2','1JN':'jo1','2JN':'jo2','3JN':'jo3',JUD:'jde',REV:'rev'
};
const MESTRES = {
  wesley:   { autor: 'John Wesley', obra: 'Explanatory Notes upon the Whole Bible (1754-1765)', pasta: 'wesley' },
  spurgeon: { autor: 'C. H. Spurgeon', obra: 'The Treasury of David (1869-1885)', pasta: 'tod' }
};

function urlComentario_(mestre, code, cap) {
  const ab = ST_LIVROS[code];
  if (!ab) return '';
  return ST_BASE + MESTRES[mestre].pasta + '/' + ab + ('00' + cap).slice(-3) + '.htm';
}

// Bible Hub: nomes dos livros nos endereços (código USFM → pasta)
const BH_LIVROS = {
  GEN:'genesis',EXO:'exodus',LEV:'leviticus',NUM:'numbers',DEU:'deuteronomy',JOS:'joshua',JDG:'judges',RUT:'ruth','1SA':'1_samuel','2SA':'2_samuel',
  '1KI':'1_kings','2KI':'2_kings','1CH':'1_chronicles','2CH':'2_chronicles',EZR:'ezra',NEH:'nehemiah',EST:'esther',JOB:'job',PSA:'psalms',PRO:'proverbs',
  ECC:'ecclesiastes',SNG:'songs',ISA:'isaiah',JER:'jeremiah',LAM:'lamentations',EZK:'ezekiel',DAN:'daniel',HOS:'hosea',JOL:'joel',AMO:'amos',OBA:'obadiah',
  JON:'jonah',MIC:'micah',NAM:'nahum',HAB:'habakkuk',ZEP:'zephaniah',HAG:'haggai',ZEC:'zechariah',MAL:'malachi',MAT:'matthew',MRK:'mark',LUK:'luke',
  JHN:'john',ACT:'acts',ROM:'romans','1CO':'1_corinthians','2CO':'2_corinthians',GAL:'galatians',EPH:'ephesians',PHP:'philippians',COL:'colossians',
  '1TH':'1_thessalonians','2TH':'2_thessalonians','1TI':'1_timothy','2TI':'2_timothy',TIT:'titus',PHM:'philemon',HEB:'hebrews',JAS:'james',
  '1PE':'1_peter','2PE':'2_peter','1JN':'1_john','2JN':'2_john','3JN':'3_john',JUD:'jude',REV:'revelation'
};

// Comentários em domínio público gerados a partir dos módulos SWORD (CrossWire) e publicados com o próprio app.
const DADOS_COMENTARIOS_URL = 'https://grasimorais09-crypto.github.io/pequeno-dom/dados/comentarios/';

/** Fontes de cada mestre, na ordem em que são tentadas. */
function fontesComentario_(mestre, code, cap) {
  const f = [{ url: DADOS_COMENTARIOS_URL + mestre + '/' + code + '.json', tipo: 'pequenodom', cod: 'UTF-8' }];
  if (mestre === 'wesley' && BH_LIVROS[code]) f.push({ url: 'https://biblehub.com/commentaries/wes/' + BH_LIVROS[code] + '/' + cap + '.htm', tipo: 'biblehub', cod: 'UTF-8' });
  const st = urlComentario_(mestre, code, cap);
  if (st) f.push({ url: st, tipo: 'sacredtexts', cod: 'ISO-8859-1' });
  return f;
}

function htmlParaLinhas_(html) {
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\s*(br|p|\/p|div|\/div|h\d|\/h\d|hr|li|tr|td|\/td)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
}

/** Bible Hub (Wesley): cada nota é um parágrafo que começa com "capítulo:versículo". */
function notasBibleHub_(html, cap) {
  const notas = {};
  htmlParaLinhas_(html).forEach(function (l) {
    const m = l.match(/^(\d+):(\d+)\s+(.+)$/);
    if (!m || Number(m[1]) !== Number(cap) || m[3].length < 3) return;
    const v = Number(m[2]);
    notas[v] = (notas[v] ? notas[v] + ' ' : '') + m[3];
  });
  return notas;
}

/**
 * Lê a página do capítulo e devolve {versículo: nota}. Só considera o texto que vem logo depois
 * dos marcadores de versículo ("joh 3:16"); seções com textos de outros autores são ignoradas.
 */
function notasDoCapitulo_(mestre, code, cap) {
  return notasComFonte_(mestre, code, cap).notas;
}

/** Tenta as fontes em ordem; devolve {notas, url} da primeira que responder. */
function notasComFonte_(mestre, code, cap) {
  const cache = CacheService.getScriptCache();
  const ck = 'nt3:' + mestre + ':' + code + '.' + cap;
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const fontes = fontesComentario_(mestre, code, cap);
  const falhas = [];
  for (let i = 0; i < fontes.length; i++) {
    const fo = fontes[i];
    let r;
    try { r = UrlFetchApp.fetch(fo.url, { muteHttpExceptions: true, followRedirects: true, headers: { 'Accept': 'text/html', 'Accept-Language': 'en' } }); }
    catch (e) { falhas.push(fo.tipo + ': ' + e.message); continue; }
    const cod = r.getResponseCode();
    if (cod === 404) { falhas.push(fo.tipo + ': sem página'); continue; }
    if (cod !== 200) { falhas.push(fo.tipo + ': código ' + cod); continue; }
    let notas;
    if (fo.tipo === 'pequenodom') {
      let j = null;
      try { j = JSON.parse(r.getContentText('UTF-8')); } catch (e) { falhas.push(fo.tipo + ': arquivo inválido'); continue; }
      notas = Object.assign({}, (j && j.c && j.c[String(cap)]) || {});
      // Spurgeon (Treasury of David): uma introdução longa por salmo; guardamos um trecho que cabe no cartão
      if (mestre === 'spurgeon') Object.keys(notas).forEach(function (k) { notas[k] = trechoComentario_(notas[k], 1100); });
      // o arquivo existe: o que não está nele não está em nenhuma outra fonte; não perde tempo com sites bloqueados
      const pagina = 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=' + (mestre === 'spurgeon' ? 'TDavid' : 'Wesley');
      const pronto = { notas: notas, url: Object.keys(notas).length ? pagina : '' };
      const js = JSON.stringify(pronto);
      if (js.length < 95000) cache.put(ck, js, 21600);
      return pronto;
    } else {
      notas = fo.tipo === 'biblehub' ? notasBibleHub_(r.getContentText(fo.cod), cap) : notasSacredTexts_(r.getContentText(fo.cod), mestre, cap);
    }
    Object.keys(notas).forEach(function (k) { notas[k] = notas[k].trim(); if (!notas[k]) delete notas[k]; });
    if (!Object.keys(notas).length) { falhas.push(fo.tipo + ': página sem notas reconhecidas'); continue; }
    const out = { notas: notas, url: fo.url };
    const json = JSON.stringify(out);
    if (json.length < 95000) cache.put(ck, json, 21600);
    return out;
  }
  if (falhas.length && falhas.every(function (f) { return /sem página|sem notas|arquivo inválido/.test(f); })) return { notas: {}, url: '' };
  if (!falhas.length) return { notas: {}, url: '' };
  throw new Error('A fonte dos comentários não respondeu agora (' + falhas.join('; ') + ').');
}

/** Corta um texto longo no fim de uma frase, perto do limite. */
function trechoComentario_(t, limite) {
  t = String(t || '').trim();
  if (t.length <= limite) return t;
  const corte = t.slice(0, limite);
  const fim = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('; '), corte.lastIndexOf('? '), corte.lastIndexOf('! '));
  return (fim > limite * 0.5 ? corte.slice(0, fim + 1) : corte.replace(/\s+\S*$/, '')) + ' […]';
}

/** sacred-texts: o texto vem logo depois dos marcadores de versículo ("joh 3:16"). */
function notasSacredTexts_(html, mestre, cap) {
  const r = { getContentText: function () { return html; } };
  const texto = r.getContentText()
    .replace(/<\s*(br|p|\/p|div|\/div|h\d|\/h\d|hr|li|tr)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); });
  const linhas = texto.split('\n').map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  const notas = {};
  const marcador = /^([a-z0-9]{3})\s+(\d+):(\d+)$/;
  const cabecalho = /^[1-3]?\s?[A-Z][A-Za-z ]+\s\d+:\d+$/;
  const parar = /^(Explanatory Notes|Hints to Preachers|Next:|Previous|Sacred Texts|Index)/i;
  let atual = null;
  let encerrado = false;
  linhas.forEach(function (l) {
    if (encerrado) return;
    if (mestre === 'spurgeon' && /^(Explanatory Notes and Quaint Sayings|Hints to Preachers)/i.test(l)) { encerrado = true; return; }
    const m = l.match(marcador);
    if (m && Number(m[2]) === Number(cap)) { atual = Number(m[3]); notas[atual] = notas[atual] || ''; return; }
    if (cabecalho.test(l) || parar.test(l)) { atual = null; return; }
    if (atual !== null) notas[atual] += (notas[atual] ? ' ' : '') + l;
  });
  return notas;
}

/** Diagnóstico: mostra o que foi reconhecido na página (para ajustar a leitura, se preciso). */
function diagnosticoComentarios(ref) {
  exigirSessao_();
  const r = parseRef(ref || 'Jo 3:16');
  const mestre = r.code === 'PSA' ? 'spurgeon' : 'wesley';
  const nf = notasComFonte_(mestre, r.code, r.cap);
  const notas = nf.notas;
  const out = { url: nf.url, versiculosComNota: Object.keys(notas), exemplo: notas[r.v1 || Object.keys(notas)[0]] || null };
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}

/**
 * Comentário clássico para uma referência ("Jo 3:16", "PSA.23.1").
 * Salmos → Spurgeon (se não houver nota, Wesley); demais livros → Wesley.
 */
function comentarioClassico(ref, opcoes) {
  exigirSessao_();
  opcoes = opcoes || {};
  const r = parseRef(ref);
  if (!r) throw new Error('Referência inválida.');
  const v = r.v1 || 1;
  const ordem = r.code === 'PSA' ? ['spurgeon', 'wesley'] : ['wesley'];
  const sh = sheet_('comentarios');
  const t = readTable_(sh);

  for (let i = 0; i < ordem.length; i++) {
    const mestre = ordem[i];
    const chave = mestre + ':' + r.code + '.' + r.cap + '.' + v;
    const idx = t.values.findIndex(function (x, j) { return j > 0 && x[t.c['Chave']] === chave; });
    let reg = idx > 0 ? rowObj_(t, t.values[idx]) : null;

    if (!reg) {
      let notas, urlFonte;
      try { const nf = notasComFonte_(mestre, r.code, r.cap); notas = nf.notas; urlFonte = nf.url; } catch (e) { if (i === ordem.length - 1) throw e; continue; }
      // o próprio versículo; senão, a nota anterior mais próxima (até 3 versículos antes), dentro do trecho pedido
      let vv = null;
      const fim = r.v2 || v;
      for (let k = v; k <= fim && vv === null; k++) if (notas[k]) vv = k;
      for (let k = v - 1; k >= Math.max(1, v - 3) && vv === null; k--) if (notas[k]) vv = k;
      if (vv === null) continue;
      const l = livro_(r.code);
      reg = {
        'Chave': chave, 'Autor': MESTRES[mestre].autor, 'Obra': MESTRES[mestre].obra,
        'Referência': l[1] + ' ' + r.cap + ':' + vv, 'Original': notas[vv].slice(0, 4000),
        'Tradução': '', 'URL': urlFonte, 'CriadoEm': new Date()
      };
      writeRecord_(sh, t, -1, reg);
    }

    if (!reg['Tradução'] && opcoes.traduzir !== false && iaStatus().ativa) {
      try { reg['Tradução'] = traduzirRegistroComentario_(sh, reg); } catch (e) { /* mostra o original; a tela tenta traduzir de novo */ }
    }
    return {
      chave: String(reg['Chave']),
      autor: String(reg['Autor']), obra: String(reg['Obra']), referencia: String(reg['Referência']),
      original: String(reg['Original']), traducao: String(reg['Tradução'] || ''), url: String(reg['URL']),
      traduzidoPorIA: !!reg['Tradução']
    };
  }
  return null;
}

function traduzirRegistroComentario_(sh, reg) {
  const tr = gemini_('Traduza fielmente para o português do Brasil o comentário bíblico abaixo, de ' + reg['Autor'] + '. ' +
    'Não acrescente, não resuma e não interprete: apenas traduza, mantendo o tom. Referências bíblicas ficam no formato brasileiro (ex.: Jo 3:16). ' +
    'Formato: {"traducao": string}\n\nTEXTO:\n' + reg['Original'], { temp: 0.1 });
  const traducao = String((tr && tr.traducao) || '').trim().slice(0, 6000);
  if (!traducao) throw new Error('A IA não devolveu a tradução.');
  const t2 = readTable_(sh);
  const i2 = t2.values.findIndex(function (x, j) { return j > 0 && x[t2.c['Chave']] === reg['Chave']; });
  if (i2 > 0) writeRecord_(sh, t2, i2, { 'Tradução': traducao });
  return traducao;
}

/** Traduz (e guarda) um comentário já buscado. Chamado pela tela quando ele ainda está só em inglês. */
function traduzirComentario(chave) {
  exigirSessao_();
  if (!iaStatus().ativa) throw new Error('Ative o Assistente IA em Configurações para traduzir.');
  const sh = sheet_('comentarios');
  const t = readTable_(sh);
  const idx = t.values.findIndex(function (x, j) { return j > 0 && x[t.c['Chave']] === String(chave); });
  if (idx < 1) throw new Error('Comentário não encontrado.');
  const reg = rowObj_(t, t.values[idx]);
  if (reg['Tradução']) return { traducao: String(reg['Tradução']) };
  return { traducao: traduzirRegistroComentario_(sh, reg) };
}

/** Citações cadastradas pela usuária que tocam o trecho (mesmo capítulo e versículos que se cruzam). */
function citacoesDoTrecho(ref) {
  exigirSessao_();
  const r = parseRef(ref);
  if (!r) return [];
  const a1 = r.v1 || 1, a2 = r.v2 || r.v1 || 999;
  return listarRegistros('citacoes', {}).itens.filter(function (c) {
    const x = parseRef(c['Referência']);
    if (!x || x.code !== r.code || x.cap !== r.cap) return false;
    const b1 = x.v1 || 1, b2 = x.v2 || x.v1 || 999;
    return b1 <= a2 && a1 <= b2;
  });
}

/** Para o Início: comentário clássico + citações da usuária sobre o versículo do dia. */
function palavraDosMestres(ref) {
  exigirSessao_();
  let comentario = null, erro = '';
  let citacoes = [], iaAtiva = false;
  try { comentario = comentarioClassico(ref, { traduzir: false }); } catch (e) { erro = 'Comentário: ' + e.message; }
  try { citacoes = citacoesDoTrecho(ref); } catch (e) { erro = (erro ? erro + ' · ' : '') + 'Citações: ' + e.message; }
  try { iaAtiva = iaStatus().ativa; } catch (e) { iaAtiva = false; }
  return { comentario: comentario, citacoes: citacoes, erro: erro, iaAtiva: iaAtiva };
}
