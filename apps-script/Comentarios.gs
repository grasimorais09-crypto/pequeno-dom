/**
 * PEQUENO DOM — Palavra dos mestres
 *
 * Comentários clássicos (domínio público) sobre o trecho bíblico:
 *   - John Wesley, Explanatory Notes upon the Whole Bible (1754-1765): toda a Bíblia
 *   - C. H. Spurgeon, The Treasury of David (1869-1885): Salmos
 * O texto original é buscado no sacred-texts.com, guardado na aba "comentarios"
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

/**
 * Lê a página do capítulo e devolve {versículo: nota}. Só considera o texto que vem logo depois
 * dos marcadores de versículo ("joh 3:16"); seções com textos de outros autores são ignoradas.
 */
function notasDoCapitulo_(mestre, code, cap) {
  const cache = CacheService.getScriptCache();
  const ck = 'nt:' + mestre + ':' + code + '.' + cap;
  const hit = cache.get(ck);
  if (hit) return JSON.parse(hit);
  const url = urlComentario_(mestre, code, cap);
  if (!url) return {};
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
  if (r.getResponseCode() === 404) return {};
  if (r.getResponseCode() !== 200) throw new Error('A fonte dos comentários não respondeu agora (código ' + r.getResponseCode() + ').');
  const texto = r.getContentText('ISO-8859-1')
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
  Object.keys(notas).forEach(function (k) { if (!notas[k].trim()) delete notas[k]; });
  const json = JSON.stringify(notas);
  if (json.length < 95000) cache.put(ck, json, 21600);
  return notas;
}

/** Diagnóstico: mostra o que foi reconhecido na página (para ajustar a leitura, se preciso). */
function diagnosticoComentarios(ref) {
  exigirSessao_();
  const r = parseRef(ref || 'Jo 3:16');
  const mestre = r.code === 'PSA' ? 'spurgeon' : 'wesley';
  const url = urlComentario_(mestre, r.code, r.cap);
  const notas = notasDoCapitulo_(mestre, r.code, r.cap);
  const out = { url: url, versiculosComNota: Object.keys(notas), exemplo: notas[r.v1 || Object.keys(notas)[0]] || null };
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
      let notas;
      try { notas = notasDoCapitulo_(mestre, r.code, r.cap); } catch (e) { if (i === ordem.length - 1) throw e; continue; }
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
        'Tradução': '', 'URL': urlComentario_(mestre, r.code, r.cap), 'CriadoEm': new Date()
      };
      writeRecord_(sh, t, -1, reg);
    }

    if (!reg['Tradução'] && opcoes.traduzir !== false && iaStatus().ativa) {
      try {
        const tr = gemini_('Traduza fielmente para o português do Brasil o comentário bíblico abaixo, de ' + reg['Autor'] + '. ' +
          'Não acrescente, não resuma e não interprete: apenas traduza, mantendo o tom e as citações bíblicas como referências. ' +
          'Formato: {"traducao": string}\n\nTEXTO:\n' + reg['Original'], { temp: 0.1 });
        reg['Tradução'] = String(tr.traducao || '').slice(0, 6000);
        const t2 = readTable_(sh);
        const i2 = t2.values.findIndex(function (x, j) { return j > 0 && x[t2.c['Chave']] === reg['Chave']; });
        if (i2 > 0 && reg['Tradução']) writeRecord_(sh, t2, i2, { 'Tradução': reg['Tradução'] });
      } catch (e) { /* mostra o original se a tradução falhar */ }
    }
    return {
      autor: String(reg['Autor']), obra: String(reg['Obra']), referencia: String(reg['Referência']),
      original: String(reg['Original']), traducao: String(reg['Tradução'] || ''), url: String(reg['URL']),
      traduzidoPorIA: !!reg['Tradução']
    };
  }
  return null;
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
  try { comentario = comentarioClassico(ref); } catch (e) { erro = 'Comentário: ' + e.message; }
  try { citacoes = citacoesDoTrecho(ref); } catch (e) { erro = (erro ? erro + ' · ' : '') + 'Citações: ' + e.message; }
  try { iaAtiva = iaStatus().ativa; } catch (e) { iaAtiva = false; }
  return { comentario: comentario, citacoes: citacoes, erro: erro, iaAtiva: iaAtiva };
}
