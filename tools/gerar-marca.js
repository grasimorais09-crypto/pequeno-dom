// Gera os ícones do app (web/icons) e o kit da marca (marca/) a partir do símbolo em vetor.
// Uso: node tools/gerar-marca.js <pasta-com-node_modules-das-fontes>
//   (fontes: npm i @fontsource/cormorant-garamond @fontsource/dm-sans)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const FONTES = process.argv[2] || path.join(__dirname, '..');
const RAIZ = path.join(__dirname, '..');
const fonte = (pkg, arq) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(FONTES, 'node_modules/@fontsource', pkg, 'files', arq)).toString('base64');
const CSS_FONTES = `
@font-face{font-family:Cormorant;font-weight:700;src:url(${fonte('cormorant-garamond', 'cormorant-garamond-latin-700-normal.woff2')})}
@font-face{font-family:Cormorant;font-weight:600;font-style:italic;src:url(${fonte('cormorant-garamond', 'cormorant-garamond-latin-600-italic.woff2')})}
@font-face{font-family:DMSans;font-weight:500;src:url(${fonte('dm-sans', 'dm-sans-latin-500-normal.woff2')})}
@font-face{font-family:DMSans;font-weight:600;src:url(${fonte('dm-sans', 'dm-sans-latin-600-normal.woff2')})}`;

const AZUL = '#080653';
// Símbolo: broto nascendo da Bíblia aberta, arco e ponto de luz (viewBox 0 0 100 100)
const simbolo = (cor = AZUL, linhas = '#E9D08A', brilho = true) => `
  ${brilho ? `<defs><radialGradient id="br"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#fff8d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="10" r="11" fill="url(#br)"/>` : ''}
  <path d="M24 36 A30 30 0 0 1 80 56" fill="none" stroke="${cor}" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>
  <path d="M50 71 V40" stroke="${cor}" stroke-width="5" stroke-linecap="round"/>
  <path d="M49 51 C35 51 27 42 27 30 C41 30 49 38 49 51Z" fill="${cor}"/>
  <path d="M51 45 C51 32 60 23 75 23 C75 36 66 45 51 45Z" fill="${cor}"/>
  <path d="M50 73 C40 67 27 65 13 67 L13 77 C27 75 40 77 50 83Z M50 73 C60 67 73 65 87 67 L87 77 C73 75 60 77 50 83Z" fill="${cor}"/>
  <path d="M18 71 C30 69.5 40 71 47 75.5 M82 71 C70 69.5 60 71 53 75.5" fill="none" stroke="${linhas}" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M10 79 C26 77 40 80 50 86 C60 80 74 77 90 79 L90 82 C74 80 60 83 50 89 C40 83 26 80 10 82Z" fill="${cor}"/>`;
const OURO = 'linear-gradient(135deg,#F7E9B9 0%,#E2C26E 35%,#FFF3C4 52%,#D4AF55 70%,#B8913A 100%)';
const OURO_TXT = 'linear-gradient(115deg,#B8913A 0%,#E9CF85 22%,#FFF3C4 40%,#D9B865 58%,#F3E0A0 76%,#B8913A 100%)';
const NAVY = 'radial-gradient(120% 75% at 72% 0%,#163aa6 0%,#0b2479 32%,#080653 70%,#04032e 100%)';
const faixas = (w, h) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="position:absolute;inset:0" preserveAspectRatio="none">
  <defs><linearGradient id="fo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#B8913A" stop-opacity="0"/><stop offset=".3" stop-color="#D9B865"/><stop offset=".6" stop-color="#FFF1BF"/><stop offset="1" stop-color="#B8913A" stop-opacity=".2"/></linearGradient></defs>
  <path d="M${-0.02 * w} ${0.26 * h} C${0.18 * w} ${0.06 * h} ${0.36 * w} ${0.0 * h} ${0.6 * w} ${-0.03 * h}" fill="none" stroke="url(#fo)" stroke-width="${0.009 * w}" stroke-linecap="round"/>
  <path d="M${-0.02 * w} ${0.31 * h} C${0.2 * w} ${0.1 * h} ${0.38 * w} ${0.04 * h} ${0.62 * w} ${0.0 * h}" fill="none" stroke="url(#fo)" stroke-width="${0.002 * w}" opacity=".7"/>
  <path d="M${0.42 * w} ${1.03 * h} C${0.66 * w} ${0.98 * h} ${0.86 * w} ${0.9 * h} ${1.02 * w} ${0.7 * h}" fill="none" stroke="url(#fo)" stroke-width="${0.009 * w}" stroke-linecap="round"/>
  <path d="M${0.4 * w} ${0.99 * h} C${0.64 * w} ${0.94 * h} ${0.84 * w} ${0.86 * h} ${1.02 * w} ${0.66 * h}" fill="none" stroke="url(#fo)" stroke-width="${0.002 * w}" opacity=".7"/></svg>`;
const icone = (tam, raio, margem) => `<div style="width:${tam}px;height:${tam}px;border-radius:${raio}px;background:${OURO};position:relative;overflow:hidden;box-shadow:inset 0 ${tam * .01}px 0 rgba(255,250,225,.9),inset 0 -${tam * .02}px ${tam * .04}px rgba(120,85,10,.25)">
  <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% -10%,rgba(255,255,255,.5),transparent 45%)"></div>
  <svg viewBox="0 0 100 100" style="position:absolute;left:${margem}%;top:${margem}%;width:${100 - 2 * margem}%;height:${100 - 2 * margem}%">${simbolo()}</svg></div>`;
const linhaDourada = (texto, tam, esp, fam = 'Cormorant', peso = 700) => `<div style="display:flex;align-items:center;gap:${tam}px;width:100%">
  <div style="flex:1;height:2px;background:linear-gradient(90deg,transparent,#D9B865 30%,#FFF1BF)"></div>
  <span style="font-family:${fam};font-weight:${peso};font-size:${tam}px;letter-spacing:${esp}em;padding-left:${esp}em;text-transform:uppercase;background:${OURO_TXT};-webkit-background-clip:text;color:transparent">${texto}</span>
  <div style="flex:1;height:2px;background:linear-gradient(270deg,transparent,#D9B865 30%,#FFF1BF)"></div></div>`;
const nome = tam => `<div style="font-family:Cormorant;font-weight:700;font-size:${tam}px;line-height:1;letter-spacing:-.01em"><span style="color:#F8F1DA">Re</span><span style="background:${OURO_TXT};-webkit-background-clip:text;color:transparent">edificar</span></div>`;
const pagina = (w, h, corpo, fundo = 'transparent') => `<html><head><style>${CSS_FONTES}html,body{margin:0;background:${fundo}}</style></head><body><div style="width:${w}px;height:${h}px;position:relative;overflow:hidden">${corpo}</div></body></html>`;

const PECAS = [
  // ícones do app
  ['web/icons/icon-192.png', 192, 192, () => pagina(192, 192, icone(192, 42, 9))],
  ['web/icons/icon-512.png', 512, 512, () => pagina(512, 512, icone(512, 112, 9))],
  ['web/icons/maskable-512.png', 512, 512, () => pagina(512, 512, icone(512, 0, 20))],
  ['web/icons/apple-touch-icon.png', 180, 180, () => pagina(180, 180, icone(180, 0, 13))],
  ['web/icons/favicon-64.png', 64, 64, () => pagina(64, 64, icone(64, 14, 5))],
  // kit da marca
  ['marca/icone-app-1024.png', 1024, 1024, () => pagina(1024, 1024, icone(1024, 224, 9))],
  ['marca/perfil-quadrado-1080.png', 1080, 1080, () => pagina(1080, 1080, `<div style="position:absolute;inset:0;background:${NAVY}"></div>${faixas(1080, 1080)}
     <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px">${icone(440, 96, 9)}<div style="display:flex;flex-direction:column;align-items:center;gap:18px"><div style="width:620px">${linhaDourada('Ministério', 40, .42)}</div>${nome(140)}</div></div>`)],
  ['marca/perfil-redondo-1080.png', 1080, 1080, () => pagina(1080, 1080, `<div style="position:absolute;inset:0;border-radius:50%;overflow:hidden;background:${NAVY}">${faixas(1080, 1080)}</div>
     <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;padding-top:10px">${icone(400, 88, 9)}<div style="display:flex;flex-direction:column;align-items:center;gap:14px"><div style="width:500px">${linhaDourada('Ministério', 32, .42)}</div>${nome(116)}</div></div>`)],
  ['marca/logo-completa-1600x1067.png', 1600, 1067, () => pagina(1600, 1067, `<div style="position:absolute;inset:0;background:${NAVY}"></div>${faixas(1600, 1067)}
     <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 160px">
       ${icone(300, 66, 9)}<div style="height:30px"></div>
       ${linhaDourada('Ministério', 44, .42)}<div style="height:10px"></div>${nome(170)}<div style="height:22px"></div>
       <div style="font-family:Cormorant;font-style:italic;font-weight:600;font-size:66px;color:#F8F1DA">“Levantemo-nos e edifiquemos.”</div><div style="height:12px"></div>
       <div style="width:1000px">${linhaDourada('Neemias 2:18', 30, .24, 'DMSans', 600)}</div><div style="height:38px"></div>
       <div style="font-family:DMSans;font-weight:500;font-size:28px;letter-spacing:.2em;line-height:1.7;text-transform:uppercase;color:#E9E2C8">Edificando vidas, preparando pessoas<br>e multiplicando propósitos.</div></div>`)],
  ['marca/logo-horizontal-claro-1600x480.png', 1600, 480, () => pagina(1600, 480, `<div style="position:absolute;inset:0;display:flex;align-items:center;gap:54px;padding:0 80px">${icone(300, 66, 9)}
     <div><div style="font-family:Cormorant;font-weight:700;font-size:44px;letter-spacing:.42em;color:#a8841f;margin-bottom:6px">MINISTÉRIO</div><div style="font-family:Cormorant;font-weight:700;font-size:150px;line-height:1"><span style="color:${AZUL}">Re</span><span style="background:linear-gradient(115deg,#9a7420,#C9A24B 45%,#8a6a12);-webkit-background-clip:text;color:transparent">edificar</span></div>
     <div style="font-family:Cormorant;font-style:italic;font-weight:600;font-size:38px;color:#3d3a5c;margin-top:6px">“Levantemo-nos e edifiquemos.” · Neemias 2:18</div></div></div>`, '#FBF8F1')]
];

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  for (const [arq, w, h, html] of PECAS) {
    await pg.setViewportSize({ width: w, height: h });
    await pg.setContent(html(), { waitUntil: 'load' });
    await pg.evaluate(() => document.fonts.ready);
    const dest = path.join(RAIZ, arq);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await pg.screenshot({ path: dest, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    console.log('ok', arq);
  }
  await b.close();
})();
