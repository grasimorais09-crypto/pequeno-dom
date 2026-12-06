const assert=require('assert'); const {makeWorld,comoAdmin}=require('./gas_mock');
const wes = `<html><body><center>Sacred Texts</center><h3>John Chapter 3</h3><p>John 3:1</p><p><a name="001">joh 3:1</a></p><p>A ruler - One of the great council.</p>
<p>John 3:16</p><p><a>joh 3:16</a></p><p>God so loved the world - That is, all men under heaven; even those that despise his love.</p><p>John 3:17</p><p>joh 3:17</p><p>Nota dezessete.</p><hr><p>Next: John Chapter 4</p></body></html>`;
const tod = `<html><body><h3>Psalms Chapter 23</h3><p>psa 23:0</p><p>Intro do salmo.</p><p>Psalms 23:1</p><p>psa 23:1</p><p>What condescension is this, that the infinite Lord assumes towards his people the office and character of a Shepherd!</p>
<p>Psalms 23:2</p><p>psa 23:2</p><p>Exposição do verso 2.</p><h4>Explanatory Notes and Quaint Sayings</h4><p>psa 23:1</p><p>TEXTO DE OUTRO AUTOR QUE NAO PODE APARECER</p><p>Hints to Preachers</p></body></html>`;
let calls=0;
const W=makeWorld({fetch:(url,o)=>{ calls++; if(url.includes('wesley/joh003')) return [200,wes]; if(url.includes('tod/psa023')) return [200,tod]; if(url.includes('generateContent')) return [200,{candidates:[{content:{parts:[{text:JSON.stringify({traducao:'Deus amou o mundo de tal maneira - isto é, todos os homens debaixo do céu.'})}]}}]}]; if(url.includes('/models')) return [200,{}]; return [404,'']; }});
W.ctx.UrlFetchApp.fetch = ((orig)=> (u,o)=>{ const r=orig(u,o); const t=r.getContentText; return Object.assign(r,{getContentText:()=>t()}); })(W.ctx.UrlFetchApp.fetch);
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs'].map(f=>require('path').join(__dirname,'../apps-script/')+'/'+f));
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
console.log('MESTRES OK', G.diagnosticoComentarios('Jo 3:16').versiculosComNota);
