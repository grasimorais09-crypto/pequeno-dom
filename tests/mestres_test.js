const assert=require('assert'); const {makeWorld,comoAdmin}=require('./gas_mock');
const wes = `<html><body><center>Sacred Texts</center><h3>John Chapter 3</h3><p>John 3:1</p><p><a name="001">joh 3:1</a></p><p>A ruler - One of the great council.</p>
<p>John 3:16</p><p><a>joh 3:16</a></p><p>God so loved the world - That is, all men under heaven; even those that despise his love.</p><p>John 3:17</p><p>joh 3:17</p><p>Nota dezessete.</p><hr><p>Next: John Chapter 4</p></body></html>`;
const tod = `<html><body><h3>Psalms Chapter 23</h3><p>psa 23:0</p><p>Intro do salmo.</p><p>Psalms 23:1</p><p>psa 23:1</p><p>What condescension is this, that the infinite Lord assumes towards his people the office and character of a Shepherd!</p>
<p>Psalms 23:2</p><p>psa 23:2</p><p>Exposição do verso 2.</p><h4>Explanatory Notes and Quaint Sayings</h4><p>psa 23:1</p><p>TEXTO DE OUTRO AUTOR QUE NAO PODE APARECER</p><p>Hints to Preachers</p></body></html>`;
const bh = `<html><head><script>var x="91:9 nao";</script></head><body><div id="topheading">Psalm 91</div><p><a href="/psalms/91-1.htm">Psalm 91:1</a></p><p>He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty.</p><p class="comm"><b>91:1</b> He &ndash; He that makes God his habitation and refuge.</p><p><a>Psalm 91:2</a></p><p>I will say of the LORD...</p><p><b>91:3</b> Snare &#8211; From the secret plots of his enemies.</p></body></html>`;
let calls=0; let PD_SPURGEON=false; let SOBRECARGA=0; let ULTIMA_BUSCA='';
const W=makeWorld({fetch:(url,o)=>{ calls++; if(url.includes('github.io/pequeno-dom/dados/comentarios/wesley/COL.json')) return [200,{obra:'x',c:{'3':{'23':'Heartily - Not from servile fear, but from love.'}}}]; if(PD_SPURGEON && url.includes('github.io/pequeno-dom/dados/comentarios/spurgeon/PSA.json')) return [200,{c:{'27':{'1':'Light, salvation and strength. '.repeat(60)}}}]; if(url.includes('github.io/pequeno-dom/dados/comentarios/wesley/EPH.json')) return [200,{c:{'1':{'1':'x'}}}]; if(url.includes('biblehub.com/commentaries/wes/psalms/91.htm')) return [200,bh]; if(url.includes('sacred-texts.com/bib/cmt/tod/psa091')) return [403,'Forbidden']; if(url.includes('biblehub.com/commentaries/wes/romans/12')) return [403,'x']; if(url.includes('wesley/rom012')) return [403,'x']; if(url.includes('wesley/joh003')) return [200,wes]; if(url.includes('tod/psa023')) return [200,tod]; if(url.includes('archive.org/advancedsearch.php')) { ULTIMA_BUSCA=decodeURIComponent(url); return [200,{response:{numFound:2,docs:[{identifier:'comentariobiblia00',title:'Commentario sobre o Velho Testamento',creator:'Autor Antigo',year:'1880',language:'por',description:'<p>Um <b>comentário</b> clássico.</p>',downloads:500},{identifier:'oldtestintro',title:['An Introduction to the Old Testament'],creator:['S. R. Driver'],date:'1913-01-01',language:['eng'],downloads:900,licenseurl:''}]}}]; }
    if(url.includes('archive.org/metadata/comentariobiblia00')) return [200,{files:[{name:'comentario_djvu.txt',format:'DjVuTXT'},{name:'comentario.pdf',format:'Text PDF',size:'5242880'}]}];
    if(url.includes('archive.org/metadata/oldtestintro')) return [200,{files:[{name:'x.epub'}]}];
    if(SOBRECARGA && url.includes('generateContent') && (SOBRECARGA===2 || url.includes('/gemini-flash-latest:'))) return [503,'{"error":{"code":503,"status":"UNAVAILABLE"}}']; if(url.includes('generateContent') && JSON.parse(o.payload).tools) return [400,'Search grounding is not supported']; if(url.includes('generateContent') && /Pergunta da autora/.test(JSON.parse(o.payload).contents[0].parts[0].text)) return [200,{candidates:[{content:{parts:[{text:'Resposta sobre Jonas.\nREFERÊNCIAS: Jonas 4:2; Livro Falso 1:1'}]}}]}]; if(url.includes('generateContent')) return [200,{candidates:[{content:{parts:[{text:JSON.stringify({traducao:'Deus amou o mundo de tal maneira - isto é, todos os homens debaixo do céu.'})}]}}]}]; if(url.includes('/models')) return [200,{}]; return [404,'']; }});
W.ctx.UrlFetchApp.fetch = ((orig)=> (u,o)=>{ const r=orig(u,o); const t=r.getContentText; return Object.assign(r,{getContentText:()=>t()}); })(W.ctx.UrlFetchApp.fetch);
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs'].map(f=>require('path').join(__dirname,'../apps-script/')+'/'+f));
const {G}=comoAdmin(W);
let c=G.comentarioClassico('Jo 3:16'); assert.equal(c.autor,'John Wesley'); assert(c.original.startsWith('God so loved the world')); assert.equal(c.traducao,''); assert.equal(c.url,'https://sacred-texts.com/bib/cmt/wesley/joh003.htm');
const n=calls; G.comentarioClassico('Jo 3:16'); assert.equal(calls,n,'cache na planilha');
assert.equal(G.comentarioClassico('Jo 3:18').referencia,'João 3:17','nota anterior mais próxima');
let s=G.comentarioClassico('Sl 23:1'); assert.equal(s.autor,'C. H. Spurgeon'); assert(s.original.startsWith('What condescension')); assert(!s.original.includes('OUTRO AUTOR'));
assert.equal(G.comentarioClassico('Sl 23:2').original,'Exposição do verso 2.');
assert.equal(G.comentarioClassico('Rm 8:28'),null);
G.salvarChaveGemini('AIzaSyA1234567890abcdefghijklmnopqrstu'); G.salvarConfiguracoes({IAAtiva:'sim'});
// tradução: registros antigos sem tradução são traduzidos ao reabrir
c=G.comentarioClassico('Jo 3:16'); assert(c.traducao.startsWith('Deus amou')); assert(c.traduzidoPorIA);
// citações da usuária
G.salvarRegistro('citacoes',{Autor:'Billy Graham','Texto':'Frase cadastrada por ela.','Fonte':'Livro X','Referência':'João 3:14-17'});
G.salvarRegistro('citacoes',{Autor:'Outro','Texto':'Outro capítulo','Referência':'João 4:1'});
const pm=G.palavraDosMestres('JHN.3.16'); assert.equal(pm.citacoes.length,1); assert(pm.comentario);
assert.throws(()=>G.salvarRegistro('citacoes',{Autor:'x','Texto':'y'}),/Referência/);
assert.equal(G.buscarPalavras('cadastrada').resultados[0].modulo,'citacoes');
// Bible Hub (Wesley) quando o Spurgeon está bloqueado (403)
const ps=G.comentarioClassico('Sl 91:1-2'); assert.equal(ps.autor,'John Wesley'); assert.equal(ps.original,'He – He that makes God his habitation and refuge.'); assert(ps.url.includes('biblehub.com'));
assert.equal(G.comentarioClassico('Sl 91:3').original.indexOf('Snare'),0);
assert.throws(()=>G.comentarioClassico('Rm 12:1'),/não respondeu agora \(pequenodom: sem página; biblehub: código 403; sacredtexts: código 403\)/);
const pm2=G.palavraDosMestres('Rm 12:1'); assert(/403/.test(pm2.erro)); assert(Array.isArray(pm2.citacoes));
// tradução sob demanda (a tela pede depois de mostrar o original)
const c0=G.comentarioClassico('Jo 3:1',{traduzir:false}); assert.equal(c0.traducao,''); assert(c0.chave);
assert(G.traduzirComentario(c0.chave).traducao.startsWith('Deus amou')); assert(G.comentarioClassico('Jo 3:1').traducao.startsWith('Deus amou'));
assert.throws(()=>G.traduzirComentario('nao-existe'),/não encontrado/);
// pesquisa: sem a busca na internet disponível, responde sem ela e avisa
const pq=G.iaSugerir('pesquisar',{pergunta:'Quem foi Jonas?',contexto:'Profeta Jonas',web:true}).resultado;
assert.equal(pq.resposta,'Resposta sobre Jonas.'); assert.equal(pq.referencias[0].label,'Jonas 4:2'); assert.deepEqual(pq.descartadas,['Livro Falso 1:1']);
assert.equal(pq.usouWeb,false); assert(/não está disponível/.test(pq.aviso));
// comentários publicados com o próprio app (GitHub Pages)
const col=G.comentarioClassico('Cl 3:23',{traduzir:false}); assert.equal(col.original,'Heartily - Not from servile fear, but from love.'); assert(/crosswire/.test(col.url));
PD_SPURGEON=true; const s27=G.comentarioClassico('Sl 27:1',{traduzir:false}); assert.equal(s27.autor,'C. H. Spurgeon'); assert(s27.original.length<1200 && /\[…\]$/.test(s27.original));
const n0=calls; assert.equal(G.comentarioClassico('Ef 4:1',{traduzir:false}),null); const n1=calls; G.comentarioClassico('Ef 4:2',{traduzir:false}); assert.equal(calls,n1,'capítulo sem nota fica em cache');
// Gemini sobrecarregado (503): tenta de novo e passa para um modelo de reserva
SOBRECARGA=1; const sob=G.iaSugerir('pesquisar',{pergunta:'Quem foi Neemias?',web:false}).resultado; assert.equal(sob.resposta,'Resposta sobre Jonas.');
SOBRECARGA=2; assert.throws(()=>G.iaSugerir('pesquisar',{pergunta:'Quem foi Neemias?',web:false}),/sobrecarregado/); SOBRECARGA=0;
// livros gratuitos (Internet Archive): só domínio público ou licença aberta, sem empréstimo controlado
const lv=G.buscarLivrosGratuitos('Primeiro Testamento',{idioma:'pt',ia:false});
assert.equal(lv.itens.length,2); assert.equal(lv.itens[0].descricao,'Um comentário clássico.'); assert(lv.itens[0].dominioPublico); assert.equal(lv.itens[1].ano,1913); assert.equal(lv.itens[1].autor,'S. R. Driver');
assert(/NOT collection:\(inlibrary/.test(ULTIMA_BUSCA) && /year:\[1450 TO 1929\] OR licenseurl/.test(ULTIMA_BUSCA) && /language:\(por/.test(ULTIMA_BUSCA));
assert.equal(G.pdfLivroGratuito('comentariobiblia00').url,'https://archive.org/download/comentariobiblia00/comentario.pdf');
assert.equal(G.pdfLivroGratuito('oldtestintro').url,''); assert.throws(()=>G.pdfLivroGratuito('../x'),/inválido/);
assert.throws(()=>G.buscarLivrosGratuitos('',{}),/Escreva/);
console.log('MESTRES OK', G.diagnosticoComentarios('Jo 3:16').versiculosComNota);
