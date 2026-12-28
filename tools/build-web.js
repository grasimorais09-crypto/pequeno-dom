// Monta o site do Pequeno Dom (pasta dist/) a partir dos mesmos arquivos do Apps Script.
// Uso: node tools/build-web.js
// Resultado: dist/index.html + config.js + manifest + service worker + ícones, prontos para o GitHub Pages.
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const GAS = path.join(RAIZ, 'apps-script');
const WEB = path.join(RAIZ, 'web');
const DIST = path.join(RAIZ, 'dist');

const ler = f => fs.readFileSync(f, 'utf8');
const versao = (ler(path.join(GAS, 'Code.gs')).match(/APP_VERSION\s*=\s*'([^']+)'/) || [, 'dev'])[1];
const marca = versao + '-' + new Date().toISOString().replace(/\D/g, '').slice(0, 12);

let html = ler(path.join(GAS, 'Index.html')).replace(/<\?!=\s*include\('([A-Za-z]+)'\);?\s*\?>/g, (_, nome) => {
  const f = path.join(GAS, nome + '.html');
  if (!fs.existsSync(f)) throw new Error('include sem arquivo: ' + nome);
  return ler(f);
});
if (/<\?/.test(html)) throw new Error('Sobrou marcação de template do Apps Script no index.html.');

const cabeca = `
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="manifest" href="manifest.webmanifest">
  <meta name="theme-color" content="#080653">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="Pequeno Dom">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
  <link rel="icon" type="image/png" href="icons/favicon-64.png">
  <script src="config.js?v=${marca}"></script>`;
const sw = `
<script>
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
</script>`;
html = html.replace('</head>', cabeca + '\n</head>').replace('</body>', sw + '\n</body>');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'icons'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'index.html'), html);
fs.writeFileSync(path.join(DIST, '404.html'), html);
fs.writeFileSync(path.join(DIST, 'sw.js'), ler(path.join(WEB, 'sw.js')).replace('__VERSAO__', marca));
for (const f of ['config.js', 'manifest.webmanifest']) fs.copyFileSync(path.join(WEB, f), path.join(DIST, f));
for (const f of fs.readdirSync(path.join(WEB, 'icons'))) fs.copyFileSync(path.join(WEB, 'icons', f), path.join(DIST, 'icons', f));
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
// site público do ministério (pasta site/) → dist/site/
const SITE = path.join(RAIZ, 'site');
if (fs.existsSync(SITE)) fs.cpSync(SITE, path.join(DIST, 'site'), { recursive: true });
console.log('dist/ pronto — versão ' + marca);
