// Gera os ícones PNG do app a partir do desenho da semente (logo do Pequeno Dom).
// Uso: node tools/gerar-icones.js   (requer: npm i -D playwright && npx playwright install chromium)
const { chromium } = require('playwright');
const path = require('path');
const semente = (cor) => `<path d="M50 82 V46" stroke="${cor}" stroke-width="7" stroke-linecap="round"/><path d="M50 56 C31 56 21 44 21 27 C40 27 50 39 50 56 Z" fill="${cor}"/><path d="M50 48 C50 31 60 19 79 19 C79 36 69 48 50 48 Z" fill="${cor}"/>`;
const svg = (tam, { cantos, escala }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${tam}" height="${tam}" viewBox="0 0 100 100">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3E3B0"/><stop offset=".55" stop-color="#D9B865"/><stop offset="1" stop-color="#B8913A"/></linearGradient></defs>
  <rect width="100" height="100" rx="${cantos}" fill="url(#g)"/>
  <g transform="translate(50 50) scale(${escala}) translate(-50 -50)">${semente('#080653')}</g></svg>`;
const saidas = [
  ['icon-192.png', 192, { cantos: 22, escala: 0.78 }],
  ['icon-512.png', 512, { cantos: 22, escala: 0.78 }],
  ['maskable-512.png', 512, { cantos: 0, escala: 0.56 }],
  ['apple-touch-icon.png', 180, { cantos: 0, escala: 0.66 }],
  ['favicon-64.png', 64, { cantos: 22, escala: 0.82 }]
];
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  for (const [nome, tam, op] of saidas) {
    await pg.setViewportSize({ width: tam, height: tam });
    await pg.setContent(`<html><body style="margin:0;background:transparent">${svg(tam, op)}</body></html>`);
    await pg.screenshot({ path: path.join(__dirname, '..', 'web', 'icons', nome), omitBackground: true, clip: { x: 0, y: 0, width: tam, height: tam } });
  }
  await b.close();
  console.log('ícones gerados em web/icons');
})();
