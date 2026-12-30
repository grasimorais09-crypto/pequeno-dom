const { chromium } = require('playwright');
const fs = require('fs'); fs.mkdirSync(require('path').join(__dirname,'out'),{recursive:true});
const { makeWorld } = require('./gas_mock');
const D = require('path').join(__dirname,'../apps-script/')+'/';
const capHtml = (code,cap,n)=>'<div class="p">'+Array.from({length:n},(_,i)=>`<span class="verse v${i+1}" data-usfm="${code}.${cap}.${i+1}"><span class="label">${i+1}</span><span class="content">Texto de exemplo ${code} ${cap}:${i+1}, ${i%2?'a fé vence o medo':'o amor de Deus permanece'}.</span></span>`).join('')+'</div>';
function vecFor(text){ const v=new Array(768).fill(0); String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').split(/\W+/).forEach(w=>{ if(w.length<3) return; let h=0; for(const ch of w) h=(h*31+ch.charCodeAt(0))%768; v[h]+=1; }); return v; }
function gem(p){
  if (p.includes('sugira classificação')) return {categoria:'Oração',tags:['medo','confiança'],referencias:[{ref:'Filipenses 4:6-7',motivo:'ansiedade e oração'},{ref:'Livro Falso 9:9',motivo:'x'}],observacao:'Texto de oração em meio ao medo.'};
  if (p.includes('Sugira conexões')) return {conexoes:[{codigo:'C1',motivo:'mesmo tema de medo'}],referencias:[{ref:'Salmos 56:3',motivo:'confiança no medo'}]};
  if (p.includes('Explique a passagem')) return {contexto:'Jesus conversa com Nicodemos, um fariseu, à noite.',explicacao:'O versículo resume o amor de Deus pelo mundo.',interpretacoes:[{perspectiva:'Leitura tradicional',resumo:'Ênfase na graça.'}],relacionadas:[{ref:'Romanos 5:8',motivo:'amor de Deus'}],reflexao:'Como você tem recebido esse amor?',perguntas:['O que significa crer?']};
  if (p.includes('Revise o texto')) { const t=p.split('TEXTO:\n')[1].split('\n\nFormato')[0]; return {textoRevisado:t.replace('mais eu','mas eu').replace('fe','fé'),alteracoes:['"mais" → "mas"','acento em "fé"']}; }
  if (p.includes('roteiro de testemunho')) return {roteiro:'## Abertura (1 min)\nBoa noite! Quero contar como Deus me sustentou.\n\n## O medo (2 min)\nEm 2019 recebi uma notícia difícil... [completar: detalhes]\n\n## A virada (2 min)\nFoi quando entendi que não estava só.',secoes:[{titulo:'Abertura',minutos:1}],referencias:['Salmos 23:4']};
  if (p.includes('Traduza fielmente')) return {traducao:'O Senhor é fiel para guardar o seu povo em toda provação, e as suas promessas nunca falham aos que nele confiam.'};
  if (p.includes('Crie um MAPA MENTAL')) return {titulo:'Neemias',descricao:'A reconstrução dos muros de Jerusalém.',quando:'c. 445 a.C.',referencias:['Neemias 1:1'],filhos:[
      {titulo:'O chamado em Susã',quando:'c. 445 a.C.',descricao:'Neemias ouve sobre Jerusalém e ora.',referencias:['Neemias 1:4'],filhos:[{titulo:'A oração de Neemias',descricao:'Confissão e pedido.',referencias:['Neemias 1:5-11']},{titulo:'Diante do rei',descricao:'Artaxerxes permite a viagem.',referencias:['Neemias 2:1-8']}]},
      {titulo:'A reconstrução',quando:'52 dias',descricao:'O povo reconstrói os muros.',referencias:['Neemias 6:15','Livro Falso 9:9'],filhos:[{titulo:'Oposição',descricao:'Sambalate e Tobias.',referencias:['Neemias 4:1-3']}]},
      {titulo:'A renovação da aliança',quando:'depois dos muros',descricao:'Esdras lê a Lei.',referencias:['Neemias 8:1-3']}]};
  if (p.includes('AVALIAÇÃO FINAL')) return {questoes:[{pergunta:'O que Neemias fez ao ouvir sobre Jerusalém?',opcoes:['Chorou, jejuou e orou','Partiu no mesmo dia','Escreveu ao rei','Ignorou'],correta:0,explicacao:'Etapa 1'},{pergunta:'Qual o papel da oração na liderança de Neemias?',opcoes:['Nenhum','Vinha antes das decisões','Só no final','Só em público'],correta:1},{pergunta:'Questão ruim',opcoes:['só uma'],correta:0},{pergunta:'Quem se opôs à obra?',opcoes:['Sambalate e Tobias','Esdras','Davi','Ciro'],correta:0}]};
  if (p.includes('Aprofunde o ponto')) return {filhos:[{titulo:'Trabalho e vigilância',descricao:'Com uma mão trabalhavam e com a outra seguravam a arma.',referencias:['Neemias 4:17']},{titulo:'Oração na oposição',descricao:'Neemias ora e coloca guardas.',referencias:['Neemias 4:9']}]};
  if (p.includes('Monte um estudo')) return {titulo:'O profeta Isaías',resumo:'Um estudo sobre a santidade de Deus e o Servo.',contexto:'Isaías profetizou em Judá no século VIII a.C.',
    secoes:[{titulo:'O chamado',explicacao:'Isaías vê a glória de Deus no templo.',pontos:['Santidade','Purificação'],referencias:['Isaías 6:1-8','Livro Falso 2:2']},
      {titulo:'O Servo sofredor',explicacao:'O capítulo 53 descreve o Servo que carrega as dores.',pontos:['Substituição'],referencias:['Isaías 53:4-6','Isaías 53']}],
    palavrasChave:[{termo:'Santo',original:'qadosh',sentido:'separado, distinto'}],aplicacao:['Viver diante de um Deus santo.'],perguntas:['O que a visão de Isaías ensina sobre adoração?'],leituraSugerida:['Isaías 40'],observacoes:''};
  if (p.includes('Pergunta da autora')) return 'Isaías atuou entre c. 740 e 680 a.C.\n## Contexto\nJudá vivia sob ameaça da **Assíria**.\n- Reis: Uzias a Ezequias\nREFERÊNCIAS: Isaías 1:1; Isaías 6:1; Livro Falso 1:1';
  return {resposta:'ok',fontes:[],referencias:[]};
}
function router(url,o){
    if (url.includes('archive.org/advancedsearch.php')) return [200,{response:{docs:[{identifier:'comentarioneemias',title:'Commentario sobre Esdras e Neemias',creator:'Autor Antigo',year:'1890',language:'por',description:'Comentário clássico.',downloads:300}]}}];
    if (url.includes('archive.org/metadata/')) return [200,{files:[{name:'livro.pdf',format:'Text PDF',size:'1000'}]}];
  if (url.includes('api.youversion.com')) {
    if (url.includes('/bibles?language_ranges')) return [200,{data:[{id:129,title:'Nova Versão Internacional',abbreviation:'NVI'},{id:1608,title:'Almeida Revista e Atualizada',abbreviation:'ARA'}]}];
    let m = url.match(/\/bibles\/(\d+)\/passages\/([1-3A-Z]{3})\.(\d+)/); if (m) return [200,{content:capHtml(m[2],m[3],24)}];
    m = url.match(/\/bibles\/(\d+)$/); if (m) return [200,{id:129,title:'Nova Versão Internacional',abbreviation:'NVI',copyright_short:'NVI® Copyright © 1993, 2000, 2011 by Biblica, Inc.®'}];
  }
  if (url.includes('generativelanguage')) {
    if (url.includes('batchEmbedContents')) { const p=JSON.parse(o.payload); return [200,{embeddings:p.requests.map(r=>({values:vecFor(r.content.parts[0].text)}))}]; }
    if (url.includes('generateContent')) { const p=JSON.parse(o.payload); const g=gem(p.contents[0].parts[0].text); const cand={content:{parts:[{text:typeof g==='string'?g:JSON.stringify(g)}]}};
      if (p.tools) cand.groundingMetadata={groundingChunks:[{web:{uri:'https://exemplo.org/isaias',title:'exemplo.org'}},{web:{uri:'https://exemplo.org/isaias',title:'dup'}}]};
      return [200,{candidates:[cand]}]; }
    if (url.includes('/models')) return [200,{models:[]}];
  }
  if (url.includes('sacred-texts.com')) { const m=url.match(/\/(wesley|tod)\/([a-z0-9]{3})(\d{3})\.htm/); const ab=m[2], cap=Number(m[3]); let h='<h3>Chapter</h3>'; for(let v=1;v<=30;v++) h+=`<p>Book ${cap}:${v}</p><p>${ab} ${cap}:${v}</p><p>${m[1]==='tod'?'Spurgeon':'Wesley'} on verse ${v}: the Lord is faithful to keep his people in every trial, and his promises never fail those who trust him.</p>`; return [200,h+'<p>Next: x</p>']; }
  if (url.includes('docs.google.com/document')) return [200,'DOCX'];
  return null;
}
const W = makeWorld({ fetch: router });
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs','Precificacao.gs'].map(f=>D+f));
W.ctx.setupApp();
function temDate(x){ if (x instanceof Date) return true; if (x && typeof x==='object') return Object.values(x).some(temDate); return false; }
let html = fs.readFileSync(D+'Index.html','utf8').replace(/<\?!= include\('(\w+)'\); \?>/g,(_,n)=>fs.readFileSync(D+n+'.html','utf8'));
const mock = `<script>
function runner(ok,fail){ return new Proxy({}, {get(_,p){ if(p==='withSuccessHandler') return f=>runner(f,fail); if(p==='withFailureHandler') return f=>runner(ok,f);
  return (...a)=>{ window.__gas(p, JSON.stringify(a)).then(r=>{ const o=JSON.parse(r); setTimeout(()=>{ if(o.err) fail&&fail(new Error(o.err)); else ok&&ok(o.res); },20); }); }; }}); }
window.google={script:{get run(){return runner(null,null)}}};
</script>`;
html = html.replace('<head>','<head>'+mock);
fs.writeFileSync(require('path').join(__dirname,'out','app.html'), html);
const calls = [];
(async()=>{
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport:{width:1360,height:900} });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e=>errs.push('PAGEERROR '+e.message));
  pg.on('console', m=>{ if(m.type()==='error' && !/fonts|ERR_|net::/.test(m.text())) errs.push('CONSOLE '+m.text()); });
  await pg.exposeFunction('__gas', (fn, args)=>{
    calls.push(fn);
    try { if (typeof W.ctx[fn] !== 'function' || fn.endsWith('_')) throw new Error('Função inexistente/privada: '+fn);
      const res = W.ctx[fn](...JSON.parse(args));
      if (temDate(res)) return JSON.stringify({err:'RETORNO COM DATE em '+fn});
      return JSON.stringify({res: res===undefined?null:res}); }
    catch(e){ return JSON.stringify({err:e.message}); }
  });
  const LF = require('path').join(__dirname,'../node_modules/leaflet/dist/');
  const TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP4/f8/AAX+Av4N70a4AAAAAElFTkSuQmCC','base64');
  await pg.route('**/*', r => { const u=r.request().url();
    if (u.startsWith('file:') || u.startsWith('data:')) return r.continue();
    if (u.includes('cdnjs.cloudflare.com/ajax/libs/leaflet/')) return r.fulfill({ path: LF + (u.endsWith('.css') ? 'leaflet.css' : 'leaflet.js') });
    if (u.includes('arcgisonline.com')) return r.fulfill({ contentType:'image/png', body: TILE });
    if (u.includes('en.wikipedia.org/api/rest_v1/page/summary/')) return r.fulfill({ contentType:'application/json', body: JSON.stringify({ type:'standard', thumbnail:{ source:'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/320px-X.jpg', width:320, height:200 }, content_urls:{ desktop:{ page:'https://en.wikipedia.org/wiki/Capernaum' } } }) });
    if (u.includes('upload.wikimedia.org')) return r.fulfill({ contentType:'image/png', body: TILE });
    return r.abort(); });
  await pg.goto('file://'+require('path').join(__dirname,'out','app.html'));
  const wait = ms=>pg.waitForTimeout(ms);
  const shot = async n=>{ await wait(250); await pg.screenshot({path:require('path').join(__dirname,'out',`s_${n}.png`)}); };
  const click = async sel=>{ await pg.click(sel); await wait(250); };
  const txt = async sel=>(await pg.textContent(sel))||'';
  const step = m=>console.log('• '+m);
  await wait(800); await shot('00a_instalacao');
  await pg.fill('#aCodigo', W.props.CODIGO_INSTALACAO.toLowerCase()); await pg.fill('#aNome','Grasiele Souza'); await pg.fill('#aEmail','grasiele@exemplo.com');
  await pg.fill('#aSenha','senhaForte123'); await pg.fill('#aSenha2','senhaForte123'); await click('#aOk'); await wait(900);
  await shot('01_inicio_vazio');
  step('início: '+(await txt('#pageTitle')));

  // Configurar Bíblia
  await click('[data-page="config"]'); await click('[data-act="cfgSec"][data-s="biblia"]');
  await pg.fill('#yvKey','yvp_abcdefghijklmnopqrstuvwxyz123456'); await click('[data-act="yvSalvar"]'); await wait(400);
  await click('[data-act="yvEscolher"]'); await wait(500);
  step('bíblia config: '+(await txt('#cfgCorpo .chip')));
  // IA
  await click('[data-act="cfgSec"][data-s="ia"]');
  await pg.check('#iaAviso'); await wait(200);
  await pg.fill('#gKey','AIzaSyA1234567890abcdefghijklmnopqrstu'); await click('[data-act="gSalvar"]'); await wait(500);
  await click('[data-act="gAtivar"]'); await wait(500);
  step('ia: '+(await txt('#cfgCorpo .panel:nth-child(2) .chip'))); await shot('02_config_ia');
  await click('[data-act="cfgSec"][data-s="perfil"]'); await pg.fill('#cNome','Grasiele'); await click('[data-act="cSalvarPerfil"]'); await wait(300);

  // Diário
  await click('[data-page="diario"]'); await shot('03_diario_vazio');
  await click('[data-act="novoReg"]');
  await pg.fill('[name="Título"]','Noite de medo'); await pg.evaluate(([s,t])=>{const e=document.querySelector(s); e.value=t; e.dispatchEvent(new Event('input',{bubbles:true}));},['[name="Conteúdo"]','Hoje senti muito medo do futuro, mais eu orei e encontrei paz na presença de Deus.']);
  await click('[data-act="iaReg"][data-t="classificar"]'); await wait(500); await shot('04_ia_classificar');
  await click('[data-act="iaOk"]'); await wait(400);
  step('após aprovar IA → categoria='+await pg.inputValue('[name="Categoria"]')+' tags='+await pg.inputValue('[name="Tags"]')+' refs='+await pg.inputValue('[name="Referências"]'));
  await click('[data-act="salvarReg"]'); await wait(600);
  step('salvo → título página: '+await txt('#pageTitle'));
  await click('[data-act="iaReg"][data-t="revisarTexto"]'); await wait(500); await shot('05_ia_revisar');
  await click('[data-act="iaOk"]'); await wait(300); await click('[data-act="salvarReg"]'); await wait(500);
  await click('[data-act="verReg"]'); await wait(400); await click('[data-act="vver"]'); await wait(400); await shot('06_versoes'); await click('[data-act="fecharModal"]');
  // editor com marca-texto e negrito
  await click('[data-act="voltarLista"]'); await click('[data-act="novoReg"]'); await wait(300);
  await pg.fill('[name="Título"]','Texto grifado');
  await pg.click('.rico-ed'); await pg.keyboard.type('Deus é fiel em todo tempo');
  await pg.keyboard.press('Enter'); await pg.keyboard.type('Segunda linha');
  await pg.evaluate(()=>{ const ed=document.querySelector('.rico-ed'); const t=ed.querySelector('div').firstChild; const r=document.createRange(); r.setStart(t,7); r.setEnd(t,11); const s=getSelection(); s.removeAllRanges(); s.addRange(r); });
  await click('.rico-barra [data-cmd="bold"]');
  await pg.evaluate(()=>{ const ed=document.querySelector('.rico-ed'); const w=document.createTreeWalker(ed,NodeFilter.SHOW_TEXT); let n,alvo; while((n=w.nextNode())) if(n.nodeValue.includes('todo tempo')) alvo=n; const i=alvo.nodeValue.indexOf('todo tempo'); const r=document.createRange(); r.setStart(alvo,i); r.setEnd(alvo,i+10); const s=getSelection(); s.removeAllRanges(); s.addRange(r); });
  await click('.rico-barra [data-grifo="verde"]');
  const marcado = await pg.inputValue('[name="Conteúdo"]'); step('texto com marcas: '+JSON.stringify(marcado));
  if (marcado !== 'Deus é **fiel** em =={verde}todo tempo==\nSegunda linha') throw new Error('serialização do editor: '+marcado);
  await shot('05b_editor_rico');
  await click('[data-act="salvarReg"]'); await wait(600);
  await pg.evaluate(()=>{ S.dirty=false; go('diario'); }); await wait(500); await pg.locator('.item', { hasText: 'Texto grifado' }).first().click(); await wait(700);
  step('reaberto: negrito='+await pg.locator('.rico-ed b').count()+' grifo='+await pg.locator('.rico-ed [style*="background"]').count()+' valor='+JSON.stringify(await pg.inputValue('[name="Conteúdo"]')));
  // tirar grifo: seleção inteira, parte do grifo, cursor dentro do grifo, e troca de cor sem empilhar
  const sel = async (txtAlvo, ini, fim) => pg.evaluate(([t,a,b])=>{ const ed=document.querySelector('.rico-ed'); const w=document.createTreeWalker(ed,NodeFilter.SHOW_TEXT); let n; while((n=w.nextNode())) if(n.nodeValue.includes(t)) break; const i=n.nodeValue.indexOf(t); const r=document.createRange(); r.setStart(n,i+a); if(b===null) r.collapse(true); else r.setEnd(n,i+b); const s=getSelection(); s.removeAllRanges(); s.addRange(r); },[txtAlvo,ini,fim]);
  const val = () => pg.inputValue('[name="Conteúdo"]');
  await sel('todo tempo',0,10); await click('.rico-barra [data-grifo=""]'); await wait(200);
  const v1 = await val(); step('tirou o grifo: '+JSON.stringify(v1)); if (v1 !== 'Deus é **fiel** em todo tempo\nSegunda linha') throw new Error('tirar grifo: '+v1);
  await sel('todo tempo',0,10); await click('.rico-barra [data-grifo="amarelo"]'); await wait(200);
  await sel('todo tempo',0,4); await click('.rico-barra [data-grifo=""]'); await wait(200);
  const v2 = await val(); step('tirou parte: '+JSON.stringify(v2)); if (v2 !== 'Deus é **fiel** em todo=={amarelo} tempo==\nSegunda linha') throw new Error('tirar parte: '+v2);
  await sel('tempo',2,null); await click('.rico-barra [data-grifo=""]'); await wait(200);
  const v3 = await val(); step('cursor dentro: '+JSON.stringify(v3)); if (v3 !== 'Deus é **fiel** em todo tempo\nSegunda linha') throw new Error('cursor dentro: '+v3);
  await sel('Segunda',0,7); await click('.rico-barra [data-grifo="verde"]'); await wait(150); await sel('Segunda',0,7); await click('.rico-barra [data-grifo="rosa"]'); await wait(150);
  const v4 = await val(); step('trocou a cor: '+JSON.stringify(v4)); if (v4 !== 'Deus é **fiel** em todo tempo\n=={rosa}Segunda== linha') throw new Error('trocar cor: '+v4);
  step('camadas de grifo no editor: '+await pg.locator('.rico-ed [style*="background"] [style*="background"]').count());
  await click('[data-act="salvarReg"]'); await wait(700);
  // segunda anotação + conexões IA
  await click('[data-act="voltarLista"]'); await click('[data-act="novoReg"]');
  await pg.evaluate(([s,t])=>{const e=document.querySelector(s); e.value=t; e.dispatchEvent(new Event('input',{bubbles:true}));},['[name="Conteúdo"]','Gratidão: Deus me deu coragem diante do medo no trabalho.']); await pg.selectOption('[name="Categoria"]','Gratidão');
  await click('[data-act="salvarReg"]'); await wait(600);
  await pg.evaluate(()=>api('atualizarIndiceSemantico'));
  await wait(300);
  await pg.click('#vincPanel [data-act$="ia"]'); await wait(600); await shot('07_ia_conexoes');
  await click('[data-act="iaOk"]'); await wait(800);
  step('vínculos no painel: '+await pg.locator('#vincPanel .vinc').count());
  await shot('08_diario_editor');
  await click('[data-act="voltarLista"]'); await wait(300); await shot('09_diario_lista');

  // Bíblia
  await click('[data-page="biblia"]'); await wait(500);
  await pg.selectOption('#bLivro','JHN'); await wait(600); await pg.selectOption('#bCap','3'); await wait(700);
  await click('.verso[data-v="16"]'); await click('.verso[data-v="17"]'); await shot('10_biblia_sel');
  await click('[data-act="vFav"]'); await wait(500);
  await click('.verso[data-v="16"]'); await click('.verso[data-v="17"]');
  await click('[data-act="vCor"][data-c="amarelo"]'); await wait(500);
  await click('.verso[data-v="5"]'); await click('[data-act="vNota"]'); await pg.evaluate(([s,t])=>{const e=document.querySelector(s); e.value=t; e.dispatchEvent(new Event('input',{bubbles:true}));},['#nTxt','Nascer de novo: recomeço com Deus.']); await click('[data-act="nOk"]'); await wait(500);
  await click('.verso[data-v="16"]'); await click('[data-act="vCol"]'); await wait(300); await pg.fill('#cNova','Amor de Deus'); await click('[data-act="cCriar"]'); await wait(400);
  await click('.verso[data-v="16"]'); await click('[data-act="vIA"]'); await wait(800); await shot('11_ia_explicar'); await click('[data-act="fecharModal"]');
  await click('.verso[data-v="17"]'); await click('[data-act="vMestres"]'); await wait(800); await shot('11b_mestres_biblia'); await click('[data-act="mxNova"]'); await wait(500); await pg.fill('#qForm [name="Autor"]','Billy Graham'); await pg.fill('#qForm [name="Texto"]','Citação de teste cadastrada.'); await pg.fill('#qForm [name="Fonte"]','Livro de teste, p. 10'); await click('#qOk'); await wait(500);
  await click('[data-act="bLido"]'); await wait(400);
  // Palavra dos mestres: tradução em cima e inglês embaixo
  await pg.evaluate(()=>{ S.dirty=false; go('inicio'); }); await wait(1600);
  step('mestres no início: pt='+await pg.locator('#mestresHome .mx-pt .citacao').count()+' en='+await pg.locator('#mestresHome .mx-en').count()+' traduzindo='+await pg.locator('#mestresHome .mx-traduzindo').count());
  await shot('11c_mestres_pt_en');
  // Estudos: sugestões e estudo completo
  await pg.evaluate(()=>{ S.dirty=false; go('estudos'); }); await wait(700);
  await pg.evaluate(()=>document.querySelector('#sugEstudo').open=true); await click('[data-act="temaEst"][data-tema="Graça"]'); step('tema escolhido: '+await pg.inputValue('#temaLivre'));
  await pg.fill('#temaLivre','O profeta Isaías'); await click('[data-act="montarEstudo"]'); await wait(1500); await shot('11d_estudo_tema');
  step('estudo: seções='+await pg.locator('#modalBox .ia-bloco').count()+' textos bíblicos='+await pg.locator('#modalBox [data-texto-biblico] .passagem').count()+' descartadas='+await pg.locator('#modalBox .aviso').count());
  await click('#modalBox [data-act="verRefInline"]'); await wait(600); step('passagem dentro do estudo: '+await pg.locator('#modalBox [id^="pi-"]').count()+' (modal aberto: '+await pg.isVisible('[data-act="iaOk"]')+')');
  await click('[data-act="iaOk"]'); await wait(1200); step('estudo salvo e aberto: '+(await txt('#pageTitle')));
  // Biblioteca: livros gratuitos
  await pg.evaluate(()=>{ S.dirty=false; go('biblioteca'); }); await wait(800);
  await pg.evaluate(()=>document.querySelector('#livrosGratis').open=true);
  await click('[data-act="lgTema"][data-tema="Primeiro Testamento (Antigo)"]'); await wait(1600);
  await shot('11n_livros'); step('livros gratuitos: '+await pg.locator('#lgRes .livro').count()+' · res='+(await pg.evaluate(()=>document.querySelector('#lgRes').innerText.slice(0,200))));
  await click('#lgRes [data-act="lgGuardar"]'); await wait(1000); step('guardado: '+(await txt('#lgRes [data-act="lgGuardar"]')));
  // Pastas de estudos
  await pg.evaluate(()=>{ S.dirty=false; go('estudos'); }); await wait(900);
  await click('#pastasBox [data-act="pastaNova"]'); await wait(300); await pg.fill('#pNome','Estudos da Grasiele'); await click('#pSalvar'); await wait(1200);
  await shot('11i0_pasta_criada'); step('pasta criada e aberta: '+(await txt('#pageTitle')));
  await click('[data-act="novoReg"]'); await wait(800);
  step('novo estudo já na pasta: '+await pg.$eval('[name="PastaId"]', s=>s.options[s.selectedIndex].text));
  await pg.fill('[name="Título"]','Estudo dentro da pasta'); await pg.evaluate(()=>{ const e=document.querySelector('[name="Conteúdo"]'); e.value='Texto **importante** do estudo'; e.dispatchEvent(new Event('input',{bubbles:true})); });
  await click('[data-act="salvarReg"]'); await wait(900); await click('[data-act="voltarLista"]'); await wait(1000);
  step('lista da pasta: '+await pg.locator('#lista .item').count()+' itens · título='+(await txt('#pageTitle'))); await shot('11i_pasta');
  await click('[data-act="pastaTrazer"]'); await wait(900); await pg.fill('#tBusca','Isaías'); await wait(1300);
  step('trazer: encontrados='+await pg.locator('#tLista .trazer-item').count()+' marcados='+await pg.locator('#tLista input:checked').count()+' botão='+(await txt('#tMover'))); await shot('11i2_trazer');
  await click('#tMover'); await wait(1300); step('depois de mover: '+await pg.locator('#lista .item').count()+' itens na pasta');
  // Mapa mental da pasta
  await click('[data-act="pastaMapa"]'); await wait(900);
  step('novo mapa: origem='+await pg.locator('#mmOrigem button.on').textContent()+' foco='+await pg.locator('#mmFoco button.on').textContent());
  await click('#mmCriar'); await wait(1800);
  step('prévia do mapa: nós='+await pg.locator('#modalBox .mm-no').count()+' descartadas='+await pg.locator('#modalBox .aviso').count()); await shot('11k_mapa_previa');
  await click('[data-act="iaOk"]'); await wait(1800);
  step('mapa salvo: '+(await txt('#pageTitle'))+' nós='+await pg.locator('#mmArea .mm-no').count());
  await pg.locator('#mmArea .mm-no', { hasText: 'A reconstrução' }).click(); await wait(500);
  step('abriu ramo: nós='+await pg.locator('#mmArea .mm-no').count()+' painel='+(await txt('#mmArea .mm-info h3')));
  await pg.locator('#mmArea .mm-no', { hasText: 'Oposição' }).click(); await wait(400);
  await click('#mmArea [data-mm="aprofundar"]'); await wait(1600);
  step('aprofundar: sugestões='+await pg.locator('#mmArea .mm-no.sugestao').count()); await shot('11l_mapa_aprofundar');
  await click('#mmArea [data-mm="manter"]'); await wait(1500);
  step('manteve: sugestões='+await pg.locator('#mmArea .mm-no.sugestao').count()+' nós='+await pg.locator('#mmArea .mm-no').count());
  await pg.evaluate(()=>{ S.dirty=false; go('mapas'); }); await wait(1000); step('lista de mapas: '+await pg.locator('#mmLista .pasta').count());
  await pg.locator('#mmLista .pasta').first().click(); await wait(1500); await click('#mmArea [data-mm="tudo"]'); await wait(500);
  step('reaberto com tudo aberto: nós='+await pg.locator('#mmArea .mm-no').count()); await shot('11m_mapa_tudo');
  await pg.evaluate(()=>{ S.dirty=false; go('estudos'); }); await wait(900);
  step('pastas na tela: '+await pg.locator('.pastas-grid .pasta').count()+' · contagem='+(await txt('.pastas-grid .pasta .muted'))); await shot('11j_pastas');
  // Profetas
  await pg.evaluate(()=>{ S.dirty=false; go('profetas'); }); await wait(700); await shot('11e_profetas');
  step('profetas listados: '+await pg.locator('.profeta').count());
  await click('[data-act="abrirProfeta"][data-id="isaias"]'); await wait(1200); await shot('11f_isaias');
  step('Isaías: título='+(await txt('#pageTitle'))+' chave='+await pg.locator('#pChave .passagem').count()+' meus estudos='+await pg.locator('#pMeus .linha').count());
  await pg.fill('#pPerg','Em que época Isaías profetizou?'); await click('[data-act="pPerg"]'); await wait(1500); await shot('11g_pergunta_profeta');
  step('pesquisa: fontes='+await pg.locator('#modalBox a[href^="https://exemplo.org"]').count()+' refs='+await pg.locator('#modalBox [data-act="verRefInline"]').count()+' subtitulo='+await pg.locator('#modalBox .ia-sub').count());
  await click('[data-act="fecharModal"]'); await wait(300);
  // Mapa bíblico
  await pg.evaluate(()=>{ S.dirty=false; go('mapa'); }); await wait(1500);
  step('mapa: pontos='+await pg.locator('#mapa .leaflet-interactive').count()+' lugares='+await pg.locator('.lugares .chip').count());
  await pg.fill('#mBusca','cafar'); await pg.keyboard.press('Enter'); await wait(1200);
  await wait(1200); step('lugar: '+(await txt('#mInfo h3'))+' passagens='+await pg.locator('#mInfo .passagem').count()+' foto='+await pg.locator('#mFoto img').count()+' perto='+await pg.locator('#mInfo [data-act="mLugar"]').count()+' zoom='+await pg.evaluate(()=>MAPA.getZoom())+' nomes visíveis='+await pg.evaluate(()=>document.querySelector('#mapa').classList.contains('mapa-perto')));
  await pg.locator('.leaflet-control-layers-base label', { hasText: 'Satélite' }).click(); await wait(500); step('vista: '+await pg.evaluate(()=>MAPA_VISTA)); await shot('11h_mapa');
  await click('[data-act="mEpoca"][data-e="at"]'); await wait(1200); step('filtro AT: pontos='+await pg.locator('#mapa .leaflet-interactive').count());
  await pg.evaluate(()=>{ S.dirty=false; go('biblia',{ref:'JHN.3'}); }); await wait(1200);
  await click('[data-act="vLimpar"]').catch(()=>{});
  await shot('12_biblia_marcada');
  step('versos marcados: '+await pg.locator('.verso.hl-amarelo').count()+' destacados, ★='+(await txt('#bTexto')).split('★').length);
  await click('[data-act="bAba"][data-a="colecoes"]'); await wait(400); await click('[data-act="colAbrir"]'); await wait(600); await shot('13_colecao');
  await click('[data-act="bAba"][data-a="progresso"]'); await wait(500); await shot('14_progresso');

  // Escritos
  await click('[data-page="escritos"]'); await click('[data-act="novoProj"]');
  await pg.fill('#pjForm [name="Título"]','Entre o Medo e a Fé'); await pg.fill('#pjForm [name="Descrição"]','Experiências de fé, enfrentamento do medo e transformação.'); await click('#pjSalvar'); await wait(600);
  await click('[data-act="novoCap"]'); await wait(300);
  await pg.fill('#capForm [name="Título"]','Quando o medo bateu à porta'); await pg.fill('#capForm textarea','Era uma noite fria quando tudo mudou, mais eu ainda tinha fe.');
  await click('[data-act="salvarCap"]'); await wait(600);
  await click('[data-act="iaRev"]'); await wait(500); await shot('15_revisao_capitulo'); await click('[data-act="iaOk"]'); await wait(300); await click('[data-act="salvarCap"]'); await wait(500);
  step('capítulo: '+await txt('#capInfo'));
  await shot('16_capitulo');
  await click('[data-act="voltarProj"]'); await wait(500); await shot('17_projeto');

  // Testemunhos
  await click('[data-page="testemunhos"]'); await click('[data-act="novoTest"]');
  await pg.fill('#tForm [name="Título"]','Como Deus me sustentou'); await click('[data-act="addExp"]');
  await pg.fill('[data-e="0"][data-k="data"]','2019-03-01'); await pg.fill('[data-e="0"][data-k="titulo"]','A notícia difícil'); await pg.fill('[data-e="0"][data-k="descricao"]','Recebi um diagnóstico.');
  await click('[data-act="durTab"][data-d="5"]'); await click('[data-act="iaEsboco"]'); await wait(600); await click('[data-act="iaOk"]'); await wait(300);
  await click('[data-act="salvarT"]'); await wait(700); await shot('18_testemunho');
  step('roteiro 5min: '+(await pg.inputValue('#rotTxt')).slice(0,30));

  // Estudo
  await click('[data-page="estudos"]'); await click('[data-act="novoReg"]'); await pg.fill('[name="Título"]','Coragem em Josué'); await pg.fill('[name="Referências"]','Js 1:9; xyz'); await pg.press('[name="Referências"]','Tab'); await wait(400);
  await shot('19_estudo_refs');
  await click('[data-act="salvarReg"]'); await wait(500);

  // Busca
  await pg.fill('#buscaGlobalInput','medo'); await pg.press('#buscaGlobalInput','Enter'); await wait(800); await shot('20_busca');
  step('busca: '+await pg.locator('#bRes .linha').count()+' linhas');
  await click('[data-act="bModo"][data-m="significado"]'); await wait(800); await shot('21_busca_sig');

  // Compartilhar
  await click('[data-page="config"]'); await click('[data-act="cfgSec"][data-s="compartilhar"]'); await pg.fill('#cUrl','https://script.google.com/macros/s/PUB/exec'); await click('[data-act="cUrlSalvar"]'); await wait(400);
  await click('[data-page="diario"]'); await click('.item'); await wait(600); await click('[data-act="compReg"]'); await click('[data-act="shCriar"]'); await wait(600);
  step('link: '+(await pg.inputValue('#shLink')).slice(0,60)); await shot('22_compartilhar'); await click('[data-act="fecharModal"]');
  // Backup
  await click('[data-page="config"]'); await click('[data-act="cfgSec"][data-s="backup"]'); await click('[data-act="bkTestar"]'); await wait(800); await shot('23_backup');
  step('teste backup: '+(await txt('#bkRes h4')));
  // Assistente
  await click('[data-page="assistente"]'); await click('[data-act="iaAba"][data-a="historico"]'); await wait(500); await shot('24_assistente');
  // Início
  await click('[data-page="inicio"]'); await wait(800); await shot('25_inicio');
  // Agenda
  await click('[data-page="agenda"]'); await wait(500); await click('[data-act="agNovo"]'); await pg.fill('#evForm [name="title"]','Culto de domingo'); await click('#evSalvar'); await wait(500);
  await click('[data-act="agVista"][data-v="semana"]'); await wait(500); await shot('26_agenda_semana');
  // Escuro
  await click('[data-page="inicio"]'); await wait(600); await click('#temaBtn'); await wait(300); await shot('27_inicio_escuro');
  await click('[data-page="biblia"]'); await wait(800); await shot('28_biblia_escuro');
  await click('[data-page="diario"]'); await click('.item'); await wait(700); await shot('29_editor_escuro');
  // Celular
  await pg.setViewportSize({width:390,height:844});
  await click('[data-page="inicio"]').catch(()=>{}); await pg.evaluate(()=>go('inicio')); await wait(800); await shot('30_mobile_inicio');
  await click('.menu-btn'); await wait(300); await shot('31_mobile_menu'); await pg.mouse.click(370,400); await wait(200);
  await pg.evaluate(()=>go('biblia',{ref:'JHN.3.16'})); await wait(900); await shot('32_mobile_biblia');
  await pg.evaluate(()=>go('escritos')); await wait(500); await click('.item'); await wait(600); await click('[data-act="abrirCap"]'); await wait(600); await shot('33_mobile_capitulo');
  await click('#temaBtn'); await pg.evaluate(()=>go('agenda')); await wait(600); await shot('34_mobile_agenda');
  // Saída com alterações não salvas
  await pg.evaluate(()=>go('diario',{novo:1})); await wait(400); await pg.evaluate(([s,t])=>{const e=document.querySelector(s); e.value=t; e.dispatchEvent(new Event('input',{bubbles:true}));},['[name="Conteúdo"]','rascunho']); await pg.evaluate(()=>{ go('inicio'); }); await wait(300);
  step('aviso de não salvo aberto: '+await pg.isVisible('#confirmModal.open'));
  await click('#cNo');
  // usuários: criar membro, sair, primeiro acesso
  await pg.setViewportSize({width:1360,height:900});
  await pg.evaluate(()=>{ S.dirty=false; go('config',{secao:'usuarios'}); }); await wait(600);
  await click('[data-act="uNovo"]'); await pg.fill('#uForm [name="Nome"]','Ana Paula'); await pg.fill('#uForm [name="Email"]','ana@igreja.com'); await click('#uOk'); await wait(600);
  const cod = (await txt('.codigo')).trim(); await shot('35_codigo_usuario'); step('código gerado: '+cod.length+' caracteres');
  await click('[data-act="mailCod"]'); await wait(400); step('e-mails enviados: '+W.mails.length);
  await click('[data-act="fecharModal"]'); await wait(600); await shot('36_usuarios');
  // Formação (administradora): trilha, etapas, pasta, inscrição
  await pg.evaluate(()=>go('formacao')); await wait(600); await shot('40_formacao_vazia');
  await click('[data-act="novaTrilha"]'); await pg.fill('#trTit','Formação de novos líderes'); await pg.fill('#trPub','Novos líderes'); await pg.fill('#trCarga','12');
  await pg.fill('#trDesc','Uma caminhada para quem vai assumir uma função no ministério.'); await click('#trSalvar'); await wait(800);
  step('trilha criada: '+await txt('#pageTitle'));
  await click('#etNova'); await pg.fill('#etTit','O chamado de Neemias');
  await pg.evaluate(()=>{ const t=document.querySelector('#etCont'); t.value='Neemias ouviu sobre Jerusalém e **orou antes de agir**. =={amarelo}Liderar começa de joelhos.=='; });
  await pg.fill('#modalBox [name=etRefs]','Ne 1:4; Ne 2:18'); await pg.fill('#etPerg','O que move você a servir?\nComo a oração aparece nas suas decisões?');
  await shot('41_etapa_editor'); await click('#etSalvar'); await wait(700);
  await click('#etPasta'); await wait(600); await shot('42_trazer_pasta');
  const temPasta = await pg.locator('.ip-pasta').count(); if (temPasta) { await click('.ip-pasta'); await wait(800); } else await click('[data-act="fecharModal"]');
  step('etapas na trilha: '+await pg.locator('.etapa-linha').count()+' (pastas disponíveis: '+temPasta+')');
  await shot('43_trilha_etapas');
  await click('[data-act="abaAv"]'); await wait(600); await shot('43b_avaliacao_vazia');
  await click('#avNova'); await pg.fill('.questao [data-perg]','Por que Neemias orou antes de falar com o rei?');
  await pg.fill('.questao [data-op="0"]','Para pedir direção a Deus'); await pg.fill('.questao [data-op="1"]','Porque tinha medo de perder o cargo');
  await pg.fill('.questao [data-op="2"]','Por costume da corte'); await pg.fill('.questao [data-op="3"]','Para ganhar tempo');
  await click('#avNova'); await pg.locator('.questao [data-perg]').nth(1).fill('Quantos dias levou a reconstrução dos muros?');
  for (const [k,v] of [[0,'40 dias'],[1,'52 dias'],[2,'7 anos'],[3,'3 meses']]) await pg.locator('.questao').nth(1).locator(`[data-op="${k}"]`).fill(v);
  await pg.locator('.questao').nth(1).locator('input[type=radio][value="1"]').check(); await wait(300);
  await pg.fill('#avMin','100'); await shot('43c_avaliacao_editor');
  await click('#avSalvar'); await wait(800); step('avaliação: '+await txt('.tabs button.on'));
  await click('#avIA'); await wait(400); await pg.fill('#avQtd','4'); await click('#avQtdOk'); await wait(900);
  step('IA sugeriu: '+await pg.locator('.questao').count()+' questões'); await shot('43d_avaliacao_ia');
  await pg.evaluate(()=>{ S.dirty=false; }); await click('[data-act="abaAv"]'); await wait(500);
  await click('[data-act="abaPe"]'); await wait(600); await click('#peInscrever'); await wait(600);
  await pg.locator('#inLista input[type=checkbox]:not([disabled])').first().check(); await pg.fill('#inTurma','Turma 2027.1'); await shot('44_inscrever');
  await click('#inOk'); await wait(800); await shot('45_trilha_pessoas');
  step('pessoas na trilha: '+await pg.locator('.pessoa-linha').count());
  await pg.evaluate(()=>go('formacao')); await wait(700); await click('[data-act="trilhaNeemias"]'); await click('#cYes'); await wait(1500);
  step('trilha Neemias: '+await txt('#pageTitle')+' · etapas='+await pg.locator('.etapa-linha').count()); await shot('45b_trilha_neemias');
  { const t=W.ctx.entrar('grasiele@exemplo.com','senhaForte123',false).token; const tid=W.ctx.rpc(t,'listarTrilhas',[]).find(x=>x.titulo.startsWith('Neemias')).id;
    const me=W.ctx.rpc(t,'sessaoAtual',[]).id; W.ctx.rpc(t,'inscreverPessoas',[tid,[me],'']); const ins=W.ctx.rpc(t,'minhaFormacao',[]).find(x=>x.trilhaId===tid).id;
    await pg.evaluate(i=>go('formacao',{inscricao:i}),ins); await wait(900); await shot('45c_neemias_etapa1');
    await click('[data-ir="2"]'); await wait(800); await shot('45d_neemias_etapa3'); }
  await click('[data-act="sairApp"]'); await wait(1200); await shot('37_login');
  await click('[data-act="acModo"]'); await wait(300);
  await pg.fill('#aEmail','ana@igreja.com'); await pg.fill('#aCodigo',cod); await pg.fill('#aSenha','anaSenha123'); await pg.fill('#aSenha2','anaSenha123'); await click('#aOk'); await wait(1000);
  step('membro entrou: '+(await txt('#pageTitle'))+' | rodapé: '+(await txt('.userchip')).replace(/\s+/g,' '));
  await pg.evaluate(()=>go('config')); await wait(600); step('abas de config do membro: '+await pg.locator('#content .tabs button').count());
  step('membro vê Agenda no menu: '+await pg.isVisible('#nav [data-page="agenda"]'));
  // Formação (aluna)
  await pg.evaluate(()=>go('formacao')); await wait(700); await shot('46_minha_formacao');
  await click('.trilha-card'); await wait(800); await shot('47_aluno_etapa');
  await pg.fill('[data-resp="0"]','Servir a Deus e cuidar das pessoas.'); await pg.fill('[data-resp="1"]','Oro antes de decidir.');
  await click('#alConcluir'); await wait(900);
  for (let i=0;i<10 && await pg.locator('#alConcluir').count();i++){ await click('#alConcluir'); await wait(800); }
  await wait(500);
  await shot('48_prova'); step('status da aluna: '+(await txt('.trilha-topo .muted.small')));
  // 1ª tentativa: erra a 2ª questão
  await pg.locator('.questao.prova').nth(0).locator('.opcao').nth(0).click(); await pg.locator('.questao.prova').nth(1).locator('.opcao').nth(0).click();
  await click('#pvEnviar'); await click('#cYes'); await wait(1000); await shot('48b_prova_reprovada');
  step('resultado 1: '+(await txt('.resultado h3')));
  await pg.locator('.questao.prova').nth(0).locator('.opcao').nth(0).click(); await pg.locator('.questao.prova').nth(1).locator('.opcao').nth(1).click();
  await click('#pvEnviar'); await click('#cYes'); await wait(1000); await shot('48c_prova_aprovada');
  step('resultado 2: '+(await txt('.resultado h3')));
  const admTok = W.ctx.entrar('grasiele@exemplo.com','senhaForte123',false).token;
  const conc = W.ctx.rpc(admTok,'listarConclusoes',[]);
  step('admin vê conclusão: '+conc.map(x=>x.nome+' nota '+x.nota+' apto='+x.apto+' tentativas='+x.tentativas).join(' | '));
  await pg.evaluate(()=>go('formacao')); await wait(700); await shot('49_minha_formacao_cert');
  await click('.trilha-card .btn'); await wait(900); await shot('50_certificado');
  step('aluna tem botão de imprimir: '+await pg.locator('#certPdf').count());
  await pg.emulateMedia({ media:'print' }); await pg.evaluate(()=>{ const c=document.createElement('div'); c.id='certPrint'; document.body.appendChild(c); c.innerHTML=certificadoHtml({nome:'Ana Paula',trilha:'Formação de novos líderes',cargaHoras:12,responsavel:'Grasiele',cargo:'Direção Geral',codigo:'PD-2026-ABC234',emitidoEm:new Date().toISOString(),concluidaEm:new Date().toISOString()}); document.body.classList.add('imprimir-cert'); });
  await pg.setViewportSize({width:1122,height:793}); await shot('51_certificado_impressao');
  await pg.evaluate(()=>{ document.body.classList.remove('imprimir-cert'); document.getElementById('certPrint').remove(); }); await pg.emulateMedia({ media:'screen' }); await pg.setViewportSize({width:1360,height:900});
  await pg.setViewportSize({width:390,height:844});
  for (const [pgn,par] of [['biblioteca',{}],['mapas',{}],['mapa',{}],['profetas',{}],['profetas',{id:'isaias'}],['inicio',{}],['formacao',{}],['diario',{}],['diario',{novo:1}],['estudos',{}],['biblioteca',{novo:1}],['testemunhos',{novo:1}],['escritos',{}],['assistente',{}],['busca',{q:'medo'}],['config',{}],['biblia',{aba:'progresso'}]]) {
    await pg.evaluate(([a,b])=>{ S.dirty=false; go(a,b); },[pgn,par]); await wait(700);
    const larg = await pg.evaluate(()=>document.documentElement.scrollWidth);
    if (larg>392) step('ESTOURO no celular: '+pgn+' '+JSON.stringify(par)+' largura='+larg);
    await shot('m_'+pgn+(par.novo?'_novo':'')+(par.aba?'_'+par.aba:''));
  }
  await click('.menu-btn'); await wait(300); await click('[data-act="instalar"]'); await wait(300); await shot('38_instalar_mobile');
  await click('[data-act="fecharModal"]'); await click('.menu-btn'); await wait(300); await click('[data-act="sairApp"]'); await wait(1000); await shot('39_login_mobile'); step('após sair: '+(await pg.isVisible('#aEmail')));

  // administradora vê a conclusão no app
  await pg.setViewportSize({width:1360,height:900});
  await pg.fill('#aEmail','grasiele@exemplo.com'); await pg.fill('#aSenha','senhaForte123'); await click('#aOk'); await wait(1200);
  step('badge de conclusões: '+(await txt('#badgeForm')));
  await pg.evaluate(()=>go('formacao')); await wait(900); await shot('52_admin_conclusoes');
  await click('[data-concl]'); await wait(900); await shot('53_admin_dados_conclusao');
  step('dados: '+(await txt('.resumo-concl')).replace(/\s+/g,' '));
  await click('[data-act="fecharModal"]'); await wait(900); step('badge depois de ver: "'+(await txt('#badgeForm'))+'" oculto='+await pg.locator('#badgeForm.hide').count());
  // precificação dos kits
  await pg.evaluate(()=>go('precificacao')); await wait(700); await shot('54_precificacao_vazia');
  await click('[data-act="precIni"]'); await wait(1500);
  const custos=await pg.$$('.pc-custo'); await custos[1].fill('14,90'); await custos[1].dispatchEvent('change'); await wait(1200);
  await shot('55_precificacao');
  await pg.evaluate(()=>window.scrollTo(0,0)); await click('.pc-kit .btn'); await wait(600);
  await pg.fill('#pkMargem','45'); await pg.locator('#pkMargem').dispatchEvent('input'); await wait(300); await shot('56_precificacao_kit');
  step('prévia: '+(await txt('#pkPrevia')).replace(/\s+/g,' '));
  await click('#pkSalvar'); await wait(1200); step('kits: '+(await pg.$$('.pc-kit')).length);
  // contatos do site
  W.ctx.contatoSite({nome:'Maria Souza',contato:'(19) 99999-0000',assunto:'Quero fazer parte do ministério',mensagem:'Vi o site e quero servir com vocês.'});
  await pg.evaluate(()=>go('contatos')); await wait(900); await shot('57_contatos');
  await pg.fill('.ctResp','Grasiele'); await pg.selectOption('.ctSt','Em atendimento'); await click('.ctSalvar'); await wait(1000);
  step('contatos abertos: '+(await pg.$$('.ct-card')).length+' · '+(await txt('.ct-card .chip')));
  const naoChamadas = Object.keys(W.ctx).length;
  console.log('\nchamadas ao servidor:', calls.length, '| funções distintas:', new Set(calls).size);
  console.log('ERROS:', errs.length ? errs : 'nenhum');
  await b.close();
})().catch(e=>{ console.error('FALHA', e); process.exit(1); });
