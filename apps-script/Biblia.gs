/**
 * PEQUENO DOM — Bíblia
 *
 * Fonte principal: NVI (ou outra versão licenciada) via YouVersion Platform API.
 *   - O texto é buscado capítulo a capítulo e fica só em cache temporário (6 h).
 *   - Nada do texto licenciado é gravado na planilha: marcações guardam apenas a referência.
 * Fonte reserva / índice de busca: Bíblia Livre (BLIVRE, CC BY 4.0), importada numa planilha separada.
 */

// [código USFM, nome, abreviação, capítulos]
const LIVROS = [
  ['GEN','Gênesis','Gn',50],['EXO','Êxodo','Êx',40],['LEV','Levítico','Lv',27],['NUM','Números','Nm',36],
  ['DEU','Deuteronômio','Dt',34],['JOS','Josué','Js',24],['JDG','Juízes','Jz',21],['RUT','Rute','Rt',4],
  ['1SA','1 Samuel','1Sm',31],['2SA','2 Samuel','2Sm',24],['1KI','1 Reis','1Rs',22],['2KI','2 Reis','2Rs',25],
  ['1CH','1 Crônicas','1Cr',29],['2CH','2 Crônicas','2Cr',36],['EZR','Esdras','Ed',10],['NEH','Neemias','Ne',13],
  ['EST','Ester','Et',10],['JOB','Jó','Jó',42],['PSA','Salmos','Sl',150],['PRO','Provérbios','Pv',31],
  ['ECC','Eclesiastes','Ec',12],['SNG','Cânticos','Ct',8],['ISA','Isaías','Is',66],['JER','Jeremias','Jr',52],
  ['LAM','Lamentações','Lm',5],['EZK','Ezequiel','Ez',48],['DAN','Daniel','Dn',12],['HOS','Oseias','Os',14],
  ['JOL','Joel','Jl',3],['AMO','Amós','Am',9],['OBA','Obadias','Ob',1],['JON','Jonas','Jn',4],
  ['MIC','Miqueias','Mq',7],['NAM','Naum','Na',3],['HAB','Habacuque','Hc',3],['ZEP','Sofonias','Sf',3],
  ['HAG','Ageu','Ag',2],['ZEC','Zacarias','Zc',14],['MAL','Malaquias','Ml',4],
  ['MAT','Mateus','Mt',28],['MRK','Marcos','Mc',16],['LUK','Lucas','Lc',24],['JHN','João','Jo',21],
  ['ACT','Atos','At',28],['ROM','Romanos','Rm',16],['1CO','1 Coríntios','1Co',16],['2CO','2 Coríntios','2Co',13],
  ['GAL','Gálatas','Gl',6],['EPH','Efésios','Ef',6],['PHP','Filipenses','Fp',4],['COL','Colossenses','Cl',4],
  ['1TH','1 Tessalonicenses','1Ts',5],['2TH','2 Tessalonicenses','2Ts',3],['1TI','1 Timóteo','1Tm',6],
  ['2TI','2 Timóteo','2Tm',4],['TIT','Tito','Tt',3],['PHM','Filemom','Fm',1],['HEB','Hebreus','Hb',13],
  ['JAS','Tiago','Tg',5],['1PE','1 Pedro','1Pe',5],['2PE','2 Pedro','2Pe',3],['1JN','1 João','1Jo',5],
  ['2JN','2 João','2Jo',1],['3JN','3 João','3Jo',1],['JUD','Judas','Jd',1],['REV','Apocalipse','Ap',22]
];
const TOTAL_CAPITULOS = 1189;
const YV_BASE = 'https://api.youversion.com/v1';
const NVI_ID_PADRAO = '129';
const BLIVRE_URL = 'https://ebible.org/Scriptures/porbr2018_vpl.zip';
const ATRIB_BLIVRE = 'Bíblia Livre (BLIVRE), © Diego Santos, Mario Sérgio e Marco Teles — licença CC BY 4.0.';

// Versículos do dia (apenas referências; o texto vem da versão configurada).
const VERSICULOS_DIA = ['PSA.23.1','ISA.41.10','JHN.14.27','PHP.4.6-7','ROM.8.28','PSA.46.1','JOS.1.9','MAT.11.28',
  'LAM.3.22-23','PSA.121.1-2','PRO.3.5-6','2CO.12.9','ISA.40.31','PSA.27.1','JHN.16.33','HEB.11.1','1PE.5.7',
  'PSA.34.4','2TI.1.7','ROM.15.13','PSA.91.1-2','MAT.6.33','JER.29.11','PSA.37.5','ISA.43.2','JHN.8.12',
  'COL.3.23','GAL.6.9','PSA.119.105','EPH.2.8','1JN.4.18','PSA.56.3','ROM.12.2','MIC.6.8','ZEP.3.17','PSA.16.11',
  'JAS.1.5','MRK.5.36','PSA.139.14','HEB.13.5'];

/* =========================== REFERÊNCIAS =========================== */

function livro_(code) {
  for (let i = 0; i < LIVROS.length; i++) if (LIVROS[i][0] === code) return LIVROS[i];
  return null;
}

let MAPA_LIVROS_ = null;
function mapaLivros_() {
  if (MAPA_LIVROS_) return MAPA_LIVROS_;
  const m = {};
  const add = function (k, code) { k = norm_(k).replace(/[\s.º°]/g, ''); if (k && !m[k]) m[k] = code; };
  // "Jó" e "Jo" ficam iguais sem acento: Jó é tratado à parte em codigoLivro_.
  m['jo'] = 'JHN'; m['job'] = 'JOB';
  LIVROS.forEach(function (l) { if (l[0] !== 'JOB') { add(l[1], l[0]); add(l[2], l[0]); } });
  const extras = { 'GEN':['genesis','gen'], 'EXO':['exodo','ex'], 'PSA':['salmo','sal','sl'], 'SNG':['cantares','canticodoscanticos','canticos dos canticos','cantico'],
    'JHN':['joao','jo','jn'], 'JON':['jonas'], 'PHP':['filipenses','fil'], 'PHM':['filemon','filemom'], 'REV':['apocalipse','apoc','ap'],
    'ACT':['atos dos apostolos','atos'], 'JAS':['tiago','tg'], 'ECC':['eclesiastes','ecl'], 'JDG':['juizes'], 'EZK':['ezequiel','ez'],
    '1SA':['isamuel','1 sam'], '2SA':['iisamuel','2 sam'], '1KI':['1 reis','ireis'], '2KI':['2 reis','iireis'], 'MRK':['marcos','mc','mr'] };
  Object.keys(extras).forEach(function (code) { extras[code].forEach(function (k) { add(k, code); }); });
  MAPA_LIVROS_ = m;
  return m;
}

function codigoLivro_(nome) {
  const bruto = String(nome || '').trim();
  if (/^j[óÓ]\.?$/i.test(bruto) || /^j[óÓ]$/i.test(bruto)) return 'JOB'; // "Jó" ≠ "Jo" (João)
  const k = norm_(bruto).replace(/[\s.º°]/g, '');
  const m = mapaLivros_();
  if (m[k]) return m[k];
  // prefixo único do nome completo (ex.: "Deut", "Apoc")
  const cand = LIVROS.filter(function (l) { return norm_(l[1]).replace(/\s/g, '').indexOf(k) === 0; });
  return (k.length >= 3 && cand.length === 1) ? cand[0][0] : null;
}

/**
 * Lê "João 3:16", "Jo 3.16-18", "1 Co 13", "Sl 23:1-4", "JHN.3.16" → objeto de referência ou null.
 */
function parseRef(str) {
  exigirSessao_();
  let s = String(str || '').trim().replace(/[–—]/g, '-');
  if (!s) return null;
  let m = s.match(/^([1-3]?[A-Z]{2,3})\.(\d+)(?:\.(\d+)(?:-(\d+))?)?$/); // formato interno USFM
  let code, cap, v1, v2;
  if (m && livro_(m[1])) {
    code = m[1]; cap = Number(m[2]); v1 = m[3] ? Number(m[3]) : null; v2 = m[4] ? Number(m[4]) : null;
  } else {
    m = s.match(/^((?:[1-3]|i{1,3})?\s*[^\d\s:.,;][^\d:;]*?)\s*\.?\s*(\d+)(?:\s*[:.,]\s*(\d+)(?:\s*-\s*(\d+))?)?\s*$/i);
    if (!m) return null;
    let nome = m[1].trim().replace(/^iii\s*/i, '3').replace(/^ii\s*/i, '2').replace(/^i\s+/i, '1');
    code = codigoLivro_(nome);
    if (!code) return null;
    cap = Number(m[2]); v1 = m[3] ? Number(m[3]) : null; v2 = m[4] ? Number(m[4]) : null;
  }
  const l = livro_(code);
  if (!cap || cap < 1 || cap > l[3]) return null;
  if (v1 !== null && v1 < 1) return null;
  if (v2 !== null && (v1 === null || v2 < v1)) v2 = null;
  const id = code + '.' + cap + (v1 ? '.' + v1 + (v2 ? '-' + v2 : '') : '');
  return { code: code, cap: cap, v1: v1, v2: v2, id: id, label: l[1] + ' ' + cap + (v1 ? ':' + v1 + (v2 ? '-' + v2 : '') : '') };
}

function parseRefs(str) {
  exigirSessao_();
  const out = [], invalidas = [];
  let ultimoLivro = null;
  String(str || '').split(/[;\n]+/).forEach(function (parte) {
    parte = parte.trim();
    if (!parte) return;
    let r = parseRef(parte);
    if (!r && ultimoLivro && /^\d/.test(parte)) r = parseRef(ultimoLivro + ' ' + parte); // "Jo 3:16; 4:1"
    if (r) { out.push(r); ultimoLivro = livro_(r.code)[1]; } else invalidas.push(parte);
  });
  return { refs: out, invalidas: invalidas };
}

function refLabel(id) {
  exigirSessao_();
  const r = parseRef(id);
  return r ? r.label : String(id);
}

/** Usado pela interface para validar o campo Referências. */
function validarReferencias(str) {
  exigirSessao_();
  const p = parseRefs(str);
  return { refs: p.refs.map(function (r) { return { id: r.id, label: r.label }; }), invalidas: p.invalidas };
}

/* ============================ FONTE ATIVA =========================== */

function yvKey_() { return PropertiesService.getScriptProperties().getProperty('YVP_APP_KEY') || ''; }

function fonteBiblia_() {
  const f = String(getSetting_('BibliaFonte') || '');
  if (f === 'blivre') return 'blivre';
  if (f === 'youversion' && yvKey_()) return 'youversion';
  if (!f && yvKey_()) return 'youversion';
  if (blivreId_()) return 'blivre';
  return '';
}

function bibliaInfo() {
  exigirSessao_();
  const fonte = fonteBiblia_();
  const nomeYv = String(getSetting_('BibliaVersaoNome') || 'Nova Versão Internacional (NVI)');
  return {
    fonte: fonte,
    versaoId: String(getSetting_('BibliaVersaoId') || NVI_ID_PADRAO),
    versaoNome: fonte === 'youversion' ? nomeYv : (fonte === 'blivre' ? 'Bíblia Livre (BLIVRE)' : ''),
    youversionChave: !!yvKey_(),
    blivreImportada: !!blivreId_(),
    buscaDisponivel: !!blivreId_(),
    atribuicao: atribuicao_(fonte)
  };
}

function atribuicao_(fonte) {
  if (fonte === 'youversion') {
    const cp = String(getSetting_('BibliaCopyright') || '');
    const nome = String(getSetting_('BibliaVersaoNome') || 'Nova Versão Internacional (NVI)');
    return (cp || (nome + ' © Biblica, Inc.')) + ' Texto fornecido pela YouVersion Platform.';
  }
  if (fonte === 'blivre') return ATRIB_BLIVRE;
  return '';
}

/* ============================= YOUVERSION =========================== */

function salvarChaveYouVersion(chave) {
  exigirSessao_();
  chave = String(chave || '').trim();
  if (!/^[A-Za-z0-9_\-.]{16,200}$/.test(chave)) throw new Error('Essa chave não parece válida. Copie a App Key completa do portal platform.youversion.com.');
  PropertiesService.getScriptProperties().setProperty('YVP_APP_KEY', chave);
  try {
    const versoes = listarVersoesYouVersion();
    return { ok: true, versoes: versoes };
  } catch (e) {
    PropertiesService.getScriptProperties().deleteProperty('YVP_APP_KEY');
    throw new Error('A chave foi recusada pela YouVersion: ' + e.message);
  }
}

function yvGet_(path) {
  const key = yvKey_();
  if (!key) throw new Error('Configure a chave da YouVersion em Configurações > Bíblia.');
  let resp;
  for (let i = 0; i < 3; i++) {
    resp = UrlFetchApp.fetch(YV_BASE + path, {
      headers: { 'X-YVP-App-Key': key, 'Accept': 'application/json' }, muteHttpExceptions: true
    });
    const code = resp.getResponseCode();
    if (code === 429 || code >= 500) { Utilities.sleep(800 * (i + 1)); continue; }
    break;
  }
  const code = resp.getResponseCode();
  const body = resp.getContentText();
  if (code === 401 || code === 403) throw new Error('A YouVersion recusou o acesso (código ' + code + '). Verifique a chave ou se esta versão está liberada para o seu app.');
  if (code === 404) throw new Error('Conteúdo não encontrado na YouVersion (404).');
  if (code === 429) throw new Error('Limite de consultas da YouVersion atingido. Tente de novo em alguns minutos.');
  if (code >= 300) throw new Error('Erro da YouVersion (' + code + '): ' + body.slice(0, 200));
  try { return JSON.parse(body); } catch (e) { return { content: body }; }
}

/** Versões em português disponíveis para a chave configurada. */
function listarVersoesYouVersion() {
  exigirSessao_();
  const out = [];
  let token = '';
  for (let pg = 0; pg < 5; pg++) {
    const r = yvGet_('/bibles?language_ranges[]=por&page_size=100' + (token ? '&page_token=' + encodeURIComponent(token) : ''));
    const lista = r.data || r.bibles || r.items || (Array.isArray(r) ? r : []);
    lista.forEach(function (b) {
      out.push({ id: String(b.id), titulo: b.title || b.local_title || b.name || ('Versão ' + b.id),
        sigla: b.abbreviation || b.local_abbreviation || '' });
    });
    token = r.next_page_token || '';
    if (!token) break;
  }
  return out;
}

function escolherVersaoYouVersion(id) {
  exigirSessao_();
  id = String(id || '').trim();
  if (!/^\d+$/.test(id)) throw new Error('Versão inválida.');
  const meta = yvGet_('/bibles/' + id);
  const titulo = meta.title || meta.local_title || ('Versão ' + id);
  const sigla = meta.abbreviation || meta.local_abbreviation || '';
  const cp = meta.copyright_short || meta.copyright || (meta.copyright_long ? String(meta.copyright_long).replace(/<[^>]+>/g, '') : '');
  setSetting_('BibliaVersaoId', id);
  setSetting_('BibliaVersaoNome', titulo + (sigla ? ' (' + sigla + ')' : ''));
  setSetting_('BibliaCopyright', String(cp || '').slice(0, 400));
  setSetting_('BibliaFonte', 'youversion');
  CacheService.getScriptCache().remove('cfg');
  return bibliaInfo();
}

function lerCapituloYouVersion_(code, cap) {
  const ver = String(getSetting_('BibliaVersaoId') || NVI_ID_PADRAO);
  const r = yvGet_('/bibles/' + ver + '/passages/' + code + '.' + cap + '?format=html&include_headings=false&include_notes=false');
  const html = String(r.content || r.html || (r.data && r.data.content) || '');
  let versos = parseVersosHtml_(html, code, cap);
  if (!versos.length) {
    const r2 = yvGet_('/bibles/' + ver + '/passages/' + code + '.' + cap + '?format=text');
    const txt = String(r2.content || r2.text || '');
    versos = txt ? [{ v: 0, t: txt.trim() }] : [];
  }
  return versos;
}

/** Interpreta o HTML de capítulo com várias estratégias de marcação de versículos. */
function parseVersosHtml_(html, code, cap) {
  if (!html) return [];
  html = html.replace(/<(span|div)[^>]*class="[^"]*\b(note|fn|footnote|ft|xref|x)\b[^"]*"[^>]*>[\s\S]*?<\/\1>/g, '');
  const estrategias = [
    new RegExp('data-usfm="' + code + '\\.' + cap + '\\.(\\d+)"', 'g'),
    /<span[^>]*class="[^"]*\byv-v\b[^"]*"[^>]*\bv="(\d+)"[^>]*>/g,
    /<span[^>]*\bv="(\d+)"[^>]*class="[^"]*\byv-v\b[^"]*"[^>]*>/g,
    /<sup[^>]*>\s*(\d+)\s*<\/sup>/g,
    /<span[^>]*class="[^"]*\b(?:v|verse-num|vn|label)\b[^"]*"[^>]*>\s*(\d+)\s*<\/span>/g
  ];
  for (let e = 0; e < estrategias.length; e++) {
    const re = estrategias[e];
    const marcas = [];
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(html)) !== null) {
      // a marca pode ser só um atributo: recorta da abertura até o fim da tag que o contém
      const ini = html.lastIndexOf('<', m.index);
      const fimTag = html.indexOf('>', m.index) + 1;
      marcas.push({ v: Number(m[1]), ini: ini, fim: Math.max(re.lastIndex, fimTag) });
    }
    if (marcas.length < 2) continue;
    const porVerso = {};
    const ordem = [];
    for (let i = 0; i < marcas.length; i++) {
      const trecho = html.slice(marcas[i].fim, i + 1 < marcas.length ? marcas[i + 1].ini : html.length);
      const v = marcas[i].v;
      if (!porVerso[v]) { porVerso[v] = ''; ordem.push(v); }
      porVerso[v] += ' ' + limparHtml_(trecho.replace(/<span[^>]*class="[^"]*\b(label|yv-vlbl|verse-num)\b[^"]*"[^>]*>\s*\d+\s*<\/span>/g, ''));
    }
    const versos = ordem.map(function (v) { return { v: v, t: porVerso[v].replace(/\s+/g, ' ').replace(/^\s*\d+\s+/, '').trim() }; })
      .filter(function (x) { return x.t; });
    if (versos.length) return versos;
  }
  return [];
}

function limparHtml_(s) {
  return String(s || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/\s+/g, ' ').trim();
}

/** Diagnóstico para ajustar a leitura do formato da API (envie o resultado para o suporte). */
function diagnosticoYouVersion() {
  exigirSessao_();
  const ver = String(getSetting_('BibliaVersaoId') || NVI_ID_PADRAO);
  const r = yvGet_('/bibles/' + ver + '/passages/JHN.3?format=html&include_headings=false&include_notes=false');
  const html = String(r.content || r.html || (r.data && r.data.content) || '');
  const versos = parseVersosHtml_(html, 'JHN', 3);
  const out = { versao: ver, chavesResposta: Object.keys(r), versosDetectados: versos.length,
    primeiro: versos[0] || null, amostraHtml: html.slice(0, 1500) };
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}

/* ============================ BÍBLIA LIVRE ========================== */

function blivreId_() { return PropertiesService.getScriptProperties().getProperty('BLIVRE_ID') || ''; }

/**
 * Importa a Bíblia Livre (CC BY 4.0) do eBible.org para uma planilha separada.
 * Também serve de índice para a busca por palavras dentro da Bíblia.
 */
function importarBibliaLivre() {
  exigirSessao_();
  const resp = UrlFetchApp.fetch(BLIVRE_URL, { muteHttpExceptions: true, followRedirects: true });
  if (resp.getResponseCode() !== 200) throw new Error('Não consegui baixar a Bíblia Livre (código ' + resp.getResponseCode() + ').');
  const arquivos = Utilities.unzip(resp.getBlob().setContentType('application/zip'));
  const txt = arquivos.filter(function (b) { return /_vpl\.txt$/i.test(b.getName()); })[0] || arquivos.filter(function (b) { return /\.txt$/i.test(b.getName()); })[0];
  if (!txt) throw new Error('O arquivo baixado não contém o texto esperado (VPL).');
  return importarVpl_(txt.getDataAsString('UTF-8'));
}

/** Alternativa: importe a partir de um arquivo .txt (VPL) enviado ao seu Drive. */
function importarBibliaLivreDoDrive(fileId) {
  exigirSessao_();
  return importarVpl_(DriveApp.getFileById(fileId).getBlob().getDataAsString('UTF-8'));
}

function importarVpl_(conteudo) {
  const linhas = [];
  const naoReconhecidas = [];
  let totalNao = 0;
  const vistos = {};
  conteudo.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(function (l) {
    if (!l.trim()) return;
    const m = l.trim().match(/^([1-3]?[A-Za-z]{2,3})\.?\s+(\d+)[:.](\d+)(?:[-–](\d+))?\s*(.*)$/);
    const code = m ? m[1].toUpperCase() : '';
    if (!m || !livro_(code)) { totalNao++; if (naoReconhecidas.length < 8) naoReconhecidas.push(l.slice(0, 120)); return; }
    if (Number(m[3]) === 0) return; // títulos de salmos
    const texto = m[5].replace(/\\[a-z]+\d*\*?/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!texto) return;
    const chave = code + '.' + m[2] + '.' + m[3];
    if (vistos[chave]) return;
    vistos[chave] = true;
    linhas.push([code, Number(m[2]), Number(m[3]), texto]);
  });

  // Relatório: capítulos esperados que não vieram no arquivo
  const caps = {};
  linhas.forEach(function (l) { caps[l[0] + '.' + l[1]] = true; });
  const faltando = [];
  LIVROS.forEach(function (lv) {
    const f = [];
    for (let c = 1; c <= lv[3]; c++) if (!caps[lv[0] + '.' + c]) f.push(c);
    if (f.length) faltando.push(lv[1] + (f.length === lv[3] ? ' (livro inteiro)' : ' ' + f.join(', ')));
  });
  const relatorio = { versiculos: linhas.length, linhasNaoReconhecidas: totalNao, exemplos: naoReconhecidas, capitulosFaltando: faltando };
  Logger.log(JSON.stringify(relatorio, null, 2));
  if (linhas.length < 20000) {
    throw new Error('Importação interrompida: só ' + linhas.length + ' versículos reconhecidos. Detalhes: ' + JSON.stringify(relatorio).slice(0, 900));
  }

  let ss;
  const id = blivreId_();
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('Pequeno Dom - Bíblia Livre');
    try { DriveApp.getFileById(ss.getId()).moveTo(pastaApp_()); } catch (e) { /* opcional */ }
  }
  let sh = ss.getSheetByName('versiculos') || ss.insertSheet('versiculos');
  sh.clearContents();
  sh.getRange(1, 1, 1, 4).setValues([['Livro','Capítulo','Versículo','Texto']]);
  for (let i = 0; i < linhas.length; i += 5000) {
    const bloco = linhas.slice(i, i + 5000);
    sh.getRange(i + 2, 1, bloco.length, 4).setValues(bloco);
  }
  const indice = [];
  let atual = null;
  linhas.forEach(function (l, i) {
    const k = l[0] + '.' + l[1];
    if (!atual || atual[0] !== k) { atual = [k, l[0], l[1], i + 2, 0]; indice.push(atual); }
    atual[4]++;
  });
  let shi = ss.getSheetByName('indice') || ss.insertSheet('indice');
  shi.clearContents();
  shi.getRange(1, 1, 1, 5).setValues([['Chave','Livro','Capítulo','Linha','Qtde']]);
  shi.getRange(2, 1, indice.length, 5).setValues(indice);
  ['Página1','Sheet1','Planilha1'].forEach(function (n) { const s = ss.getSheetByName(n); if (s && ss.getSheets().length > 2) ss.deleteSheet(s); });

  PropertiesService.getScriptProperties().setProperty('BLIVRE_ID', ss.getId());
  CacheService.getScriptCache().remove('blivre_indice');
  return { ok: true, versiculos: linhas.length, capitulos: indice.length, url: ss.getUrl(), relatorio: relatorio };
}

function blivreIndice_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('blivre_indice');
  if (hit) return JSON.parse(hit);
  const ss = SpreadsheetApp.openById(blivreId_());
  const v = ss.getSheetByName('indice').getDataRange().getValues();
  const idx = {};
  for (let i = 1; i < v.length; i++) idx[v[i][0]] = [Number(v[i][3]), Number(v[i][4])];
  cache.put('blivre_indice', JSON.stringify(idx), 21600);
  return idx;
}

function lerCapituloBlivre_(code, cap) {
  const pos = blivreIndice_()[code + '.' + cap];
  if (!pos) return [];
  const sh = SpreadsheetApp.openById(blivreId_()).getSheetByName('versiculos');
  return sh.getRange(pos[0], 3, pos[1], 2).getValues().map(function (r) { return { v: Number(r[0]), t: String(r[1]) }; });
}

/* ============================== LEITURA ============================= */

function textoCapitulo_(code, cap) {
  const fonte = fonteBiblia_();
  if (!fonte) throw new Error('A Bíblia ainda não está configurada. Vá em Configurações > Bíblia.');
  const cache = CacheService.getScriptCache();
  const chave = 'cap:' + fonte + ':' + (fonte === 'youversion' ? getSetting_('BibliaVersaoId') || NVI_ID_PADRAO : 'bl') + ':' + code + '.' + cap;
  const hit = cache.get(chave);
  if (hit) return JSON.parse(hit);
  const versos = fonte === 'youversion' ? lerCapituloYouVersion_(code, cap) : lerCapituloBlivre_(code, cap);
  const json = JSON.stringify(versos);
  if (versos.length && json.length < 95000) cache.put(chave, json, 21600);
  return versos;
}

function lerCapitulo(code, cap) {
  exigirSessao_();
  const l = livro_(code);
  cap = Number(cap);
  if (!l || !cap || cap < 1 || cap > l[3]) throw new Error('Capítulo inválido.');
  const versos = textoCapitulo_(code, cap);
  try { setSetting_('PosicaoLeitura', code + '.' + cap); } catch (e) { /* não bloqueia a leitura */ }
  return {
    livro: code, nome: l[1], cap: cap, totalCaps: l[3],
    versos: versos,
    marcas: listarMarcacoes({ livro: code, cap: cap }),
    lido: capitulosLidos(code).indexOf(cap) !== -1,
    atribuicao: atribuicao_(fonteBiblia_()),
    versao: bibliaInfo().versaoNome
  };
}

/** Texto de uma ou mais referências ("Jo 3:16; Sl 23"). Máx. 12 referências. */
function obterPassagem(refsStr) {
  exigirSessao_();
  const p = parseRefs(refsStr);
  const out = p.refs.slice(0, 12).map(function (r) {
    let versos = [];
    let erro = '';
    try {
      versos = textoCapitulo_(r.code, r.cap);
      if (r.v1) versos = versos.filter(function (x) { return x.v >= r.v1 && x.v <= (r.v2 || r.v1); });
      else versos = versos.slice(0, 60);
    } catch (e) { erro = e.message; }
    return { id: r.id, label: r.label, versos: versos, erro: erro };
  });
  return { passagens: out, invalidas: p.invalidas, versao: bibliaInfo().versaoNome, atribuicao: atribuicao_(fonteBiblia_()) };
}

/** Busca por palavras dentro da Bíblia (usa o índice da Bíblia Livre). */
function buscarBiblia(q, limite) {
  exigirSessao_();
  const ref = parseRef(q);
  if (ref) return { tipo: 'referencia', ref: { id: ref.id, label: ref.label }, resultados: [] };
  if (!blivreId_()) throw new Error('Para buscar palavras dentro da Bíblia, importe o índice da Bíblia Livre em Configurações > Bíblia.');
  const tokens = tokens_(q);
  if (!tokens.length) return { tipo: 'palavras', resultados: [] };
  const v = SpreadsheetApp.openById(blivreId_()).getSheetByName('versiculos').getDataRange().getValues();
  const res = [];
  for (let i = 1; i < v.length && res.length < (limite || 80); i++) {
    const n = norm_(v[i][3]);
    if (tokens.every(function (t) { return n.indexOf(t) !== -1; })) {
      const l = livro_(v[i][0]);
      res.push({ id: v[i][0] + '.' + v[i][1] + '.' + v[i][2], label: l[1] + ' ' + v[i][1] + ':' + v[i][2], texto: String(v[i][3]) });
    }
  }
  return { tipo: 'palavras', resultados: res, indice: 'Bíblia Livre (BLIVRE)', versaoLeitura: bibliaInfo().versaoNome };
}

function versiculoDoDia() {
  exigirSessao_();
  const hoje = new Date();
  const inicio = new Date(hoje.getFullYear(), 0, 0);
  const dia = Math.floor((hoje - inicio) / 86400000);
  const id = VERSICULOS_DIA[dia % VERSICULOS_DIA.length];
  const r = parseRef(id);
  if (!fonteBiblia_()) return { id: r.id, label: r.label, texto: null };
  const p = obterPassagem(r.id).passagens[0];
  return { id: r.id, label: r.label, texto: p.versos.map(function (x) { return x.t; }).join(' '), versao: bibliaInfo().versaoNome, erro: p.erro };
}

/* ============================ MARCAÇÕES ============================= */

const TIPOS_MARCA = ['favorito','destaque','anotacao'];

function salvarMarcacao(d) {
  exigirSessao_();
  if (!d || TIPOS_MARCA.indexOf(d.TipoMarca) === -1) throw new Error('Tipo de marcação inválido.');
  const l = livro_(d.Livro);
  const cap = Number(d.Capítulo), v = Number(d.Versículo);
  if (!l || !cap || !v) throw new Error('Versículo inválido.');
  return withLock_(function () {
    const sh = sheet_('biblia');
    const t = readTable_(sh);
    const c = t.c;
    let idx = d.ID ? findRow_(t, d.ID) : -1;
    if (idx < 1) {
      idx = t.values.findIndex(function (r, i) {
        return i > 0 && !r[c['ExcluidoEm']] && r[c['Livro']] === d.Livro && Number(r[c['Capítulo']]) === cap
          && Number(r[c['Versículo']]) === v && r[c['TipoMarca']] === d.TipoMarca;
      });
    }
    const agora = new Date();
    const rec = {
      'Livro': d.Livro, 'Capítulo': cap, 'Versículo': v, 'Referência': l[1] + ' ' + cap + ':' + v,
      'TipoMarca': d.TipoMarca, 'Anotação': String(d.Anotação || '').slice(0, LIMITE_CELULA),
      'Cor': String(d.Cor || ''), 'AtualizadoEm': agora, 'ExcluidoEm': ''
    };
    if (idx < 1) { rec['ID'] = Utilities.getUuid(); rec['CriadoEm'] = agora; }
    writeRecord_(sh, t, idx, rec);
    return { ok: true, id: idx > 0 ? String(t.values[idx][c['ID']]) : rec['ID'] };
  });
}

function removerMarcacao(id) { exigirSessao_(); return excluirRegistro('marcacoes', id); }

function listarMarcacoes(f) {
  exigirSessao_();
  f = f || {};
  const t = readTable_(sheet_('biblia'));
  const c = t.c;
  const out = [];
  for (let i = 1; i < t.values.length; i++) {
    const r = t.values[i];
    if (!r[c['ID']] || r[c['ExcluidoEm']]) continue;
    if (f.livro && r[c['Livro']] !== f.livro) continue;
    if (f.cap && Number(r[c['Capítulo']]) !== Number(f.cap)) continue;
    if (f.tipo && r[c['TipoMarca']] !== f.tipo) continue;
    out.push({ id: String(r[c['ID']]), livro: r[c['Livro']], cap: Number(r[c['Capítulo']]), v: Number(r[c['Versículo']]),
      ref: String(r[c['Referência']]), refId: r[c['Livro']] + '.' + r[c['Capítulo']] + '.' + r[c['Versículo']],
      tipo: r[c['TipoMarca']], cor: String(r[c['Cor']] || ''), anotacao: String(r[c['Anotação']] || ''),
      atualizadoEm: toIso_(r[c['AtualizadoEm']] || r[c['CriadoEm']]) });
  }
  return out.sort(function (a, b) { return String(b.atualizadoEm).localeCompare(String(a.atualizadoEm)); });
}

/* ========================= HISTÓRICO DE LEITURA ===================== */

function marcarCapituloLido(code, cap) {
  exigirSessao_();
  const l = livro_(code);
  cap = Number(cap);
  if (!l || !cap) throw new Error('Capítulo inválido.');
  return withLock_(function () {
    const sh = sheet_('leitura');
    const t = readTable_(sh);
    writeRecord_(sh, t, -1, { 'ID': Utilities.getUuid(), 'Livro': code, 'Capítulo': cap, 'Data': new Date() });
    setSetting_('UltimaLeitura', code + '.' + cap);
    return progressoLeitura();
  });
}

function capitulosLidos(code) {
  exigirSessao_();
  const t = readTable_(sheet_('leitura'));
  const set = {};
  for (let i = 1; i < t.values.length; i++) if (t.values[i][t.c['Livro']] === code) set[Number(t.values[i][t.c['Capítulo']])] = true;
  return Object.keys(set).map(Number);
}

function progressoLeitura() {
  exigirSessao_();
  const t = readTable_(sheet_('leitura'));
  const distintos = {};
  let semana = 0;
  const limite = Date.now() - 7 * 86400000;
  for (let i = 1; i < t.values.length; i++) {
    const r = t.values[i];
    distintos[r[t.c['Livro']] + '.' + r[t.c['Capítulo']]] = true;
    const d = r[t.c['Data']];
    if (d instanceof Date && d.getTime() >= limite) semana++;
  }
  const lidos = Object.keys(distintos).length;
  const pos = String(getSetting_('PosicaoLeitura') || getSetting_('UltimaLeitura') || '');
  const ref = pos ? parseRef(pos) : null;
  return {
    lidos: lidos, total: TOTAL_CAPITULOS, pct: Math.round(lidos / TOTAL_CAPITULOS * 1000) / 10,
    semana: semana, meta: Number(getSetting_('MetaSemanal')) || 0,
    continuar: ref ? { code: ref.code, cap: ref.cap, label: ref.label } : null
  };
}

/** Texto das referências de uma coleção. */
function obterColecao(id) {
  exigirSessao_();
  const reg = obterRegistro('colecoes', id);
  return { colecao: reg.registro, passagens: obterPassagem(reg.registro['Referências']), vinculos: reg.vinculos };
}

/** {código do livro: [capítulos lidos]} para o mapa de progresso. */
function leituraPorLivro() {
  exigirSessao_();
  const t = readTable_(sheet_('leitura'));
  const out = {};
  for (let i = 1; i < t.values.length; i++) {
    const code = t.values[i][t.c['Livro']], cap = Number(t.values[i][t.c['Capítulo']]);
    if (!out[code]) out[code] = [];
    if (out[code].indexOf(cap) === -1) out[code].push(cap);
  }
  return out;
}
