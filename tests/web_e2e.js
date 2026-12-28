// Testa o site montado (dist/) como no GitHub Pages: servido por HTTP, falando com a API (doPost) por fetch.
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const { makeWorld } = require('./gas_mock');
const D = path.join(__dirname, '../apps-script/') + '/';
const DIST = path.join(__dirname, '../dist');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const W = makeWorld({});
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs'].map(f => D + f));
W.ctx.setupApp();
const API = fs.readFileSync(path.join(DIST, 'config.js'), 'utf8').match(/PD_API = '([^']+)'/)[1];
const tipos = { '.html':'text/html', '.js':'text/javascript', '.webmanifest':'application/manifest+json', '.png':'image/png' };
const srv = http.createServer((req, res) => {
  let f = path.join(DIST, decodeURIComponent(req.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': tipos[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
}).listen(0);
const BASE = 'http://localhost:' + srv.address().port + '/';
let chamadasApi = 0, semPreflight = true;
(async () => {
  const b = await chromium.launch();
  const erros = [];
  const ver = async (vp, nome) => {
    const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
    const pg = await ctx.newPage();
    pg.on('pageerror', e => erros.push(nome + ' PAGEERROR ' + e.message));
    await ctx.route('**/*', async r => {
      const u = r.request().url();
      if (u.startsWith(BASE)) return r.continue();
      if (u === API) {
        if (r.request().method() === 'OPTIONS') semPreflight = false;
        chamadasApi++;
        const corpo = W.ctx.doPost({ postData: { contents: r.request().postData() } }).getContent();
        return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: corpo });
      }
      return r.abort();
    });
    await pg.goto(BASE); await pg.waitForTimeout(900);
    return { ctx, pg };
  };
  // 1) instalação pela tela do site
  let { ctx, pg } = await ver({ width: 1360, height: 900 }, 'desktop');
  const manifest = await pg.evaluate(() => document.querySelector('link[rel=manifest]') && document.querySelector('link[rel=manifest]').href);
  const sw = await pg.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r; });
  await pg.fill('#aCodigo', W.props.CODIGO_INSTALACAO); await pg.fill('#aNome', 'Grasiele Souza'); await pg.fill('#aEmail', 'grasiele@exemplo.com');
  await pg.fill('#aSenha', 'senhaForte123'); await pg.fill('#aSenha2', 'senhaForte123'); await pg.click('#aOk'); await pg.waitForTimeout(1200);
  const titulo = await pg.textContent('#pageTitle');
  await pg.click('[data-page="diario"]'); await pg.waitForTimeout(500); await pg.click('[data-act="novoReg"]'); await pg.waitForTimeout(300);
  await pg.fill('[name="Título"]', 'Pelo site'); await pg.evaluate(([s,t])=>{const e=document.querySelector(s); e.value=t; e.dispatchEvent(new Event('input',{bubbles:true}));},['[name="Conteúdo"]','Anotação feita pelo app instalado.']); await pg.click('[data-act="salvarReg"]'); await pg.waitForTimeout(800);
  const salvos = W.ctx.rpc(W.ctx.entrar('grasiele@exemplo.com', 'senhaForte123', false).token, 'listarRegistros', ['diario', {}]);
  await pg.screenshot({ path: path.join(OUT, 'web_desktop.png') });
  await ctx.close();
  // 2) celular: login de novo, sem rolagem lateral
  ({ ctx, pg } = await ver({ width: 390, height: 844 }, 'celular'));
  await pg.fill('#lEmail', 'grasiele@exemplo.com').catch(async () => {});
  const campos = await pg.$$eval('#acesso input', l => l.map(i => i.id));
  await pg.screenshot({ path: path.join(OUT, 'web_celular_login.png') });
  const emailSel = campos.find(i => /mail/i.test(i)), senhaSel = campos.find(i => /senha/i.test(i));
  await pg.fill('#' + emailSel, 'grasiele@exemplo.com'); await pg.fill('#' + senhaSel, 'senhaForte123');
  await pg.keyboard.press('Enter'); await pg.waitForTimeout(1200);
  const tituloCel = await pg.textContent('#pageTitle');
  const largura = await pg.evaluate(() => document.documentElement.scrollWidth);
  await pg.screenshot({ path: path.join(OUT, 'web_celular.png') });
  await ctx.close(); await b.close(); srv.close();
  console.log({ manifest: !!manifest, sw, titulo, tituloCel, largura, chamadasApi, semPreflight, diario: (salvos.itens || salvos).length, campos });
  if (erros.length) { console.log(erros); process.exit(1); }
  if (!manifest || !sw || !chamadasApi || !semPreflight || largura > 392 || !/Início|Bom|Boa/.test(titulo + tituloCel)) { console.log('WEB: FALHOU'); process.exit(1); }
  console.log('\nWEB (GitHub Pages + API): TODOS OS TESTES PASSARAM');
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
