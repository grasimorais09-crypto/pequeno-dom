const assert = require('assert');
const { makeWorld, comoAdmin } = require('./gas_mock');
const D = require('path').join(__dirname,'../apps-script/')+'/';
const FILES = ['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs','Precificacao.gs'].map(f=>D+f);

// --- respostas falsas das APIs ---
const capHtml = (code,cap,n)=>'<div class="p">'+Array.from({length:n},(_,i)=>`<span class="verse v${i+1}" data-usfm="${code}.${cap}.${i+1}"><span class="label">${i+1}</span><span class="content">Texto NVI ${code} ${cap}:${i+1} sobre ${i%2?'fé e medo':'amor de Deus'}.</span></span>`).join('')+'</div>';
function vecFor(text){ const v=new Array(768).fill(0); String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').split(/\W+/).forEach(w=>{ if(w.length<3) return; let h=0; for(const ch of w) h=(h*31+ch.charCodeAt(0))%768; v[h]+=1; }); return v; }
let geminiReply = null;
function fetchRouter(url, o){
  if (url.includes('api.youversion.com')) {
    if (url.includes('/bibles?language_ranges')) return [200,{data:[{id:129,title:'Nova Versão Internacional',abbreviation:'NVI'},{id:1608,title:'Almeida Revista e Atualizada',abbreviation:'ARA'}]}];
    let m = url.match(/\/bibles\/(\d+)\/passages\/([1-3A-Z]{3})\.(\d+)/);
    if (m) return [200,{id:m[2]+'.'+m[3], reference:'x', content: capHtml(m[2],m[3],20)}];
    m = url.match(/\/bibles\/(\d+)$/); if (m) return [200,{id:129,title:'Nova Versão Internacional',abbreviation:'NVI',copyright_short:'NVI® © 2001 Biblica, Inc.'}];
  }
  if (url.includes('generativelanguage')) {
    if (url.includes('batchEmbedContents')) { const p=JSON.parse(o.payload); return [200,{embeddings:p.requests.map(r=>({values:vecFor(r.content.parts[0].text)}))}]; }
    if (url.includes('generateContent')) { const p=JSON.parse(o.payload); const txt=p.contents[0].parts[0].text; return [200,{candidates:[{content:{parts:[{text:JSON.stringify(geminiReply(txt))}]}}]}]; }
    if (url.includes('/models?')) return [200,{models:[]}];
  }
  if (url.includes('docs.google.com/document')) return [200,'DOCX'];
  if (url.includes('ebible.org')) { const linhas=[]; const L=require('vm'); for(const b of ['GEN','JHN','PSA','ROM']) for(let c=1;c<=20;c++) for(let v=1;v<=400;v++) linhas.push(`${b} ${c}:${v} Verso livre ${b} ${c} ${v} ${v%50===0?'graça e paz':'palavra'}`); return [200,'', [{getName:()=>'porbr2018_vpl.txt',getDataAsString:()=>linhas.join('\n')},{getName:()=>'readme.txt',getDataAsString:()=>''}]]; }
  return null;
}
const W = makeWorld({ fetch: fetchRouter });
W.load(FILES);
const { G } = comoAdmin(W);
const ok = (m)=>console.log('  ✓ '+m);

// 1. setup
const s = G.setupApp(); assert.equal(s.schema,10);
assert(G.db_().getSheetByName('vinculos') && G.db_().getSheetByName('ia_sugestoes'));
ok('setup cria as abas');

// 2. parseRef
const pr = x => (G.parseRef(x)||{}).id;
assert.equal(pr('João 3:16'),'JHN.3.16'); assert.equal(pr('Jo 3.16-18'),'JHN.3.16-18'); assert.equal(pr('Jó 1:21'),'JOB.1.21');
assert.equal(pr('1 Co 13:4-7'),'1CO.13.4-7'); assert.equal(pr('Sl 23'),'PSA.23'); assert.equal(pr('Salmo 91:1'),'PSA.91.1');
assert.equal(pr('Apocalipse 21:4'),'REV.21.4'); assert.equal(pr('Jn 2:1'),'JON.2.1'); assert.equal(pr('I Samuel 3:10'),'1SA.3.10');
assert.equal(pr('Deut 6:5'),'DEU.6.5'); assert.equal(pr('Gn 51:1'),undefined); assert.equal(pr('xyz 1:1'),undefined);
assert.equal(pr('1 João 4:18'),'1JN.4.18'); assert.equal(pr('JHN.3.16'),'JHN.3.16'); assert.equal(pr('Is 41:10'),'ISA.41.10');
const prs = G.parseRefs('Jo 3:16; 4:1; Rm 8:28; blabla'); assert.equal(prs.refs.length,3); assert.equal(prs.refs[1].id,'JHN.4.1'); assert.deepEqual(prs.invalidas,['blabla']);
ok('referências bíblicas (Jó≠Jo, abreviações, intervalos, inválidas)');

// 3. diário CRUD + versões
let r = G.salvarRegistro('diario',{Data:'2026-12-05',Categoria:'Oração','Título':'Noite difícil','Conteúdo':'Senti medo, mas orei e encontrei paz.',Tags:'medo, paz','Referências':'Fp 4:6-7'});
assert(r.criado); const did=r.registro.ID; assert.equal(r.registro.Data,'2026-12-05'); assert.equal(r.registro['Versão'],1);
r = G.salvarRegistro('diario',{ID:did,'Conteúdo':'Senti medo, mas orei e encontrei paz profunda.'}); assert.equal(r.registro['Versão'],2);
r = G.salvarRegistro('diario',{ID:did,Tags:'medo, paz'}); assert.equal(r.registro['Versão'],2,'sem mudança real não cria versão');
let vs = G.listarVersoes('diario',did); assert.equal(vs.length,1); assert.equal(vs[0].versao,1);
assert.equal(G.obterVersao(vs[0].id).campos['Conteúdo'],'Senti medo, mas orei e encontrei paz.');
assert.throws(()=>G.salvarRegistro('diario',{'Título':'sem conteúdo'}),/Conteúdo/);
assert.throws(()=>G.salvarRegistro('diario',{'Conteúdo':'x'.repeat(50000)}),/limite/);
r = G.salvarRegistro('diario',{'Conteúdo':'=SOMA(1)'}); assert.equal(G.obterRegistro('diario',r.registro.ID).registro['Conteúdo'],'=SOMA(1)');
G.salvarRegistro('diario',{Categoria:'Gratidão','Conteúdo':'Grato pela família e pela saúde.',Tags:'família'});
assert.equal(G.listarRegistros('diario',{}).total,3);
assert.equal(G.listarRegistros('diario',{q:'MEDO paz'}).total,1);
assert.equal(G.listarRegistros('diario',{tag:'família'}).total,1);
assert.equal(G.listarRegistros('diario',{Categoria:'Oração'}).total,1);
G.excluirRegistro('diario',did); assert.equal(G.listarRegistros('diario',{}).total,2);
assert.equal(G.listarLixeira().length,1); assert.throws(()=>G.salvarRegistro('diario',{ID:did,'Conteúdo':'x'}),/lixeira/);
G.restaurarRegistro('diario',did); assert.equal(G.listarRegistros('diario',{}).total,3);
ok('diário: criar, editar, versões, validações, filtros, lixeira e restauração');

// 4. escritos
const pj = G.salvarRegistro('projetos',{'Título':'Entre o Medo e a Fé','Descrição':'Livro de testemunho'}).registro.ID;
const c1 = G.salvarRegistro('escritos',{ProjetoId:pj,'Título':'O começo','Conteúdo':'Era uma vez o medo.'}).registro;
const c2 = G.salvarRegistro('escritos',{ProjetoId:pj,'Título':'A virada','Conteúdo':'Então veio a fé.'}).registro;
assert.equal(c1['Capítulo'],1); assert.equal(c2['Capítulo'],2); assert.equal(c2.Projeto,'Entre o Medo e a Fé');
G.salvarRegistro('escritos',{ID:c1.ID,'Conteúdo':'Era uma vez o medo, que me paralisava.',_origem:'Revisão da IA aprovada'});
assert.equal(G.listarVersoes('escritos',c1.ID)[0].origem,'Revisão da IA aprovada');
G.reordenarCapitulos(pj,[c2.ID,c1.ID]); assert.deepEqual(G.listarRegistros('escritos',{ProjetoId:pj}).itens.map(x=>x['Título']),['A virada','O começo']);
assert.throws(()=>G.salvarRegistro('escritos',{'Título':'x',ProjetoId:'nao-existe'}),/Projeto/);
ok('escritos: projetos, capítulos, ordem, versões com origem');

// 5. testemunhos
const tt = G.salvarRegistro('testemunhos',{'Título':'Minha cura','Resumo':'Como Deus me sustentou','Experiências':JSON.stringify([{data:'2019-03-01',titulo:'Diagnóstico',descricao:'Recebi a notícia'},{data:'2020-01-10',titulo:'Recuperação',descricao:'Voltei a sorrir'}]),'Roteiros':JSON.stringify({'5':'Roteiro curto'})}).registro;
assert.throws(()=>G.salvarRegistro('testemunhos',{ID:tt.ID,'Roteiros':'{quebrado'}),/Formato/);
assert.equal(G.buscarPalavras('recuperacao').resultados[0].modulo,'testemunhos');
ok('testemunhos: experiências e roteiros em JSON');

// 6. vínculos
const est = G.salvarRegistro('estudos',{'Título':'Fé em meio ao medo',Tipo:'Tema','Conteúdo':'Estudo sobre coragem','Referências':'Js 1:9'}).registro.ID;
assert(G.criarVinculo({OrigemTipo:'diario',OrigemId:did,DestinoTipo:'estudos',DestinoId:est}).id);
assert(G.criarVinculo({OrigemTipo:'estudos',OrigemId:est,DestinoTipo:'diario',DestinoId:did}).duplicado);
G.criarVinculo({OrigemTipo:'diario',OrigemId:did,DestinoTipo:'versiculo',DestinoId:'Fp 4:6-7'});
G.criarVinculo({OrigemTipo:'escritos',OrigemId:c1.ID,DestinoTipo:'diario',DestinoId:did});
let lv = G.listarVinculos('diario',did); assert.equal(lv.length,3); assert(lv.some(x=>x.titulo==='Filipenses 4:6-7'));
assert.equal(G.listarVinculos('estudos',est)[0].titulo,'Noite difícil');
G.removerVinculo(lv[0].vinculoId); assert.equal(G.listarVinculos('diario',did).length,2);
assert.throws(()=>G.criarVinculo({OrigemTipo:'diario',OrigemId:did,DestinoTipo:'versiculo',DestinoId:'abc 99'}),/não reconhecida/);
ok('vínculos: criar nos dois sentidos, sem duplicar, versículos, remover');

// 7. busca por palavras (sem acento)
let b = G.buscarPalavras('ORACAO'); assert(b.resultados.length>=1);
b = G.buscarPalavras('fe medo'); assert(b.resultados.some(x=>x.modulo==='estudos'));
assert(b.resultados[0].trecho.length>0);
ok('busca por palavras em todos os módulos, sem acento');

// 8. Bíblia via YouVersion
assert.equal(G.bibliaInfo().fonte,'');
assert.throws(()=>G.lerCapitulo('JHN',3),/não está configurada/);
let sv = G.salvarChaveYouVersion('yvp_abcdefghijklmnopqrstuvwxyz123456'); assert.equal(sv.versoes[0].sigla,'NVI');
G.escolherVersaoYouVersion('129');
let info = G.bibliaInfo(); assert.equal(info.fonte,'youversion'); assert(info.versaoNome.includes('NVI')); assert(info.atribuicao.includes('Biblica'));
let cap = G.lerCapitulo('JHN',3); assert.equal(cap.versos.length,20); assert.equal(cap.versos[0].v,1); assert.equal(cap.versos[2].t,'Texto NVI JHN 3:3 sobre amor de Deus.');
const n1 = W.fetchLog.length; G.lerCapitulo('JHN',3); assert.equal(W.fetchLog.length,n1,'usa cache');
let ps = G.obterPassagem('Jo 3:2-4; Sl 23:1'); assert.equal(ps.passagens[0].versos.length,3); assert.equal(ps.passagens[1].versos.length,1);
{ const vd=G.versiculoDoDia(); assert(vd.label && typeof vd.texto==='string'); } // o versículo muda a cada dia; o mock só tem 20 versículos por capítulo
// outros formatos de HTML
assert.equal(G.parseVersosHtml_('<p><span class="yv-v" v="1"></span><span class="yv-vlbl">1</span>No princípio <span class="yv-v" v="2"></span><span class="yv-vlbl">2</span>Era a terra</p>','GEN',1)[1].t,'Era a terra');
assert.equal(G.parseVersosHtml_('<p><sup>1</sup> Um <sup>2</sup> Dois <sup>3</sup> Três</p>','X',1).length,3);
ok('Bíblia NVI via YouVersion: chave, versões, capítulo, cache, passagens, formatos de HTML');

// marcações e leitura
G.salvarMarcacao({Livro:'JHN','Capítulo':3,'Versículo':16,TipoMarca:'favorito'});
G.salvarMarcacao({Livro:'JHN','Capítulo':3,'Versículo':16,TipoMarca:'favorito'});
G.salvarMarcacao({Livro:'JHN','Capítulo':3,'Versículo':16,TipoMarca:'anotacao','Anotação':'Amor que me alcança'});
G.salvarMarcacao({Livro:'JHN','Capítulo':3,'Versículo':5,TipoMarca:'destaque',Cor:'amarelo'});
assert.equal(G.listarMarcacoes({tipo:'favorito'}).length,1); assert.equal(G.lerCapitulo('JHN',3).marcas.length,3);
G.marcarCapituloLido('JHN',3); const pl = G.marcarCapituloLido('JHN',4); assert.equal(pl.lidos,2); assert.equal(pl.semana,2);
assert(G.lerCapitulo('JHN',3).lido); assert.equal(G.progressoLeitura().continuar.label,'João 3');
const col = G.salvarRegistro('colecoes',{Nome:'Promessas','Referências':'Is 41:10; Jo 3:16'}).registro.ID;
assert.equal(G.obterColecao(col).passagens.passagens.length,2);
assert.equal(G.buscarPalavras('alcança').resultados[0].modulo,'marcacoes');
ok('marcações (sem duplicar), anotações, leitura, progresso, coleções');

// BLIVRE índice de busca
assert.throws(()=>G.buscarBiblia('graça'),/importe/);
const imp = G.importarBibliaLivre(); assert.equal(imp.versiculos,32000);
let bb = G.buscarBiblia('GRAÇA paz'); assert(bb.resultados.length>0); assert(bb.resultados[0].texto.includes('graça'));
assert.equal(G.buscarBiblia('Rm 8:28').tipo,'referencia');
assert.equal(G.bibliaInfo().fonte,'youversion','NVI continua sendo a fonte de leitura');
G.salvarConfiguracoes({BibliaFonte:'blivre'}); assert.equal(G.lerCapitulo('GEN',2).versos[0].t.indexOf('Verso livre GEN 2 1'),0);
G.salvarConfiguracoes({BibliaFonte:'youversion'});
ok('Bíblia Livre: importação (zip VPL), busca por palavras, alternância de fonte');

// 9. IA
assert.throws(()=>G.iaSugerir('classificar',{modulo:'diario',campos:{}}),/não está configurada/);
G.salvarChaveGemini('AIzaSyA1234567890abcdefghijklmnopqrstu');
assert.throws(()=>G.iaSugerir('classificar',{modulo:'diario',campos:{}}),/desligada/);
G.salvarConfiguracoes({IAAtiva:'sim'}); assert(G.iaStatus().ativa);
geminiReply = ()=>({categoria:'Oração',tags:['Medo','paz'],referencias:[{ref:'Fp 4:6-7',motivo:'ansiedade'},{ref:'Livro Inventado 3:3',motivo:'x'}],observacao:'ok'});
let sg = G.iaSugerir('classificar',{modulo:'diario',id:did,campos:{'Conteúdo':'Senti medo'}});
assert.equal(sg.resultado.categoria,'Oração'); assert.deepEqual(sg.resultado.tags,['medo','paz']);
assert.equal(sg.resultado.referencias.length,1); assert.deepEqual(sg.resultado.descartadas,['Livro Inventado 3:3']);
geminiReply = ()=>({categoria:'Inventada',tags:[],referencias:[]}); assert.equal(G.iaSugerir('classificar',{modulo:'diario',campos:{}}).resultado.categoria,'');
assert.equal(G.listarSugestoes('Pendente').length,2);
G.iaDecidir(sg.id,'Rejeitada'); assert.equal(G.listarSugestoes('Pendente').length,1);
// índice semântico
const idx = G.atualizarIndiceSemantico(); assert(idx.atualizados>=8); assert.equal(G.atualizarIndiceSemantico().atualizados,0,'só reindexa o que mudou');
const sem = G.buscarPorSignificado('coragem diante do medo'); assert(sem.resultados.length>0);
// conexões com aprovação criando vínculos
geminiReply = (p)=>({conexoes:[{codigo:'C1',motivo:'mesmo tema'},{codigo:'C99',motivo:'inexistente'}],referencias:[{ref:'Sl 56:3'}]});
let cx = G.iaSugerir('conexoes',{modulo:'estudos',id:est});
assert.equal(cx.resultado.conexoes.length,1);
const antes = G.listarVinculos('estudos',est).length;
const dec = G.iaDecidir(cx.id,'Aprovada',{origem:{tipo:'estudos',id:est},vinculos:cx.resultado.conexoes.concat([{tipo:'versiculo',id:'Sl 56:3'}])});
assert(G.listarVinculos('estudos',est).length>=antes+1); assert(G.listarVinculos('estudos',est).some(v=>v.criadoPor==='IA (aprovada)'));
// explicar
geminiReply = (p)=>{ assert(p.includes('Texto NVI JHN 3:16'),'IA recebe o texto da NVI'); return {contexto:'c',explicacao:'e',interpretacoes:[{perspectiva:'a',resumo:'b'}],relacionadas:[{ref:'Rm 5:8'}],reflexao:'r',perguntas:['?']}; };
const ex = G.iaSugerir('explicar',{ref:'Jo 3:16'}); assert.equal(ex.resultado.relacionadas[0].label,'Romanos 5:8');
geminiReply = ()=>({textoRevisado:'Texto revisado.',alteracoes:['vírgula']}); assert.equal(G.iaSugerir('revisarTexto',{texto:'texto',modulo:'escritos',id:c1.ID}).resultado.textoRevisado,'Texto revisado.');
geminiReply = ()=>({roteiro:'## Abertura (1 min)\n...',secoes:[{titulo:'Abertura',minutos:1}],referencias:['Sl 23']}); assert(G.iaSugerir('esbocoTestemunho',{id:tt.ID,duracao:5}).resultado.roteiro);
geminiReply = ()=>({titulo:'Plano',dias:[{dia:1,leituras:['Jo 1','Inventado 2'],foco:'x'}]}); const plano=G.iaSugerir('planoLeitura',{dias:7}).resultado; assert.equal(plano.dias[0].leituras.length,1);
geminiReply = ()=>({resposta:'Você escreveu sobre medo (F1).',fontes:['F1'],referencias:[]}); const pg=G.iaSugerir('perguntar',{pergunta:'quando senti medo?'}).resultado; assert.equal(pg.fontes.length,1);
geminiReply = ()=>({secoes:[{titulo:'Intro',pontos:['a'],referencias:['Js 1:9','Nada 1']}],observacoes:''}); assert.equal(G.iaSugerir('organizarEstudo',{id:est,campos:{'Título':'x'}}).resultado.descartadas.length,1);
geminiReply = ()=>({visaoGeral:'v',sugestoes:[],ordemSugerida:[],lacunas:[]}); G.iaSugerir('estruturarLivro',{projetoId:pj});
geminiReply = ()=>({emComum:['a'],diferencas:[],contextos:[],observacoes:''}); G.iaSugerir('comparar',{refs:'Jo 3:16; Rm 5:8'});
ok('IA: chave, ativação, 10 ações, refs inventadas descartadas, aprovação/rejeição, índice incremental, busca por significado');

// 10. compartilhar
let sh1 = G.criarCompartilhamento('diario',did,{dias:7}); assert.equal(sh1.link,''); assert(sh1.aviso);
assert.throws(()=>G.salvarConfiguracoes({URLPublica:'http://malicioso.com'}),/script.google.com/);
G.salvarConfiguracoes({URLPublica:'https://script.google.com/macros/s/PUB/exec'});
const sh2 = G.criarCompartilhamento('testemunhos',tt.ID,{dias:0,duracao:'5'}); assert(/\?c=[a-f0-9]{64}$/.test(sh2.link));
const sh3 = G.criarCompartilhamento('colecoes',col,{dias:1});
assert.throws(()=>G.criarCompartilhamento('projetos',pj,{}),/não pode/);
// projeto público lendo o mesmo banco
const W2ctx = W.ctx; const vm=require('vm'); vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'../apps-script-publico/Publico.gs'),'utf8').replace(/const DATABASE_ID/,'var DATABASE_ID_PUB').replace(/DATABASE_ID\)/g,'DATABASE_ID_PUB)').replace('function doGet','function doGetPublico').replace('const CORES_GRIFO_ =','var CORES_GRIFO_PUB_ ='), W2ctx);
const tok = sh2.link.split('c=')[1];
let pubd = W2ctx.buscarCompartilhado_(tok); assert.equal(pubd.titulo,'Minha cura'); assert(pubd.blocos.some(b=>b.texto==='Roteiro curto'));
const colTok = sh3.link.split('c=')[1]; const cold = W2ctx.buscarCompartilhado_(colTok); assert(cold.blocos.some(b=>b.tipo==='versiculo')); assert(cold.atribuicao.includes('Biblica'));
G.salvarRegistro('testemunhos',{ID:tt.ID,'Roteiros':JSON.stringify({'5':'Roteiro ALTERADO depois'})});
assert(W2ctx.buscarCompartilhado_(tok).blocos.some(b=>b.texto==='Roteiro curto'),'link mostra a cópia fixa');
G.revogarCompartilhamento(sh2.id); assert.equal(W2ctx.buscarCompartilhado_(tok),null);
const lc = G.listarCompartilhamentos(); assert.equal(lc.find(x=>x.id===sh2.id).status,'Revogado'); assert.equal(lc.find(x=>x.id===sh2.id).link,'');
assert.equal(W2ctx.buscarCompartilhado_('a'.repeat(64)),null);
ok('compartilhar: cópia fixa, link com token, validade, revogação, app público isolado');

// exportar
assert(G.exportarRegistro('diario',did,'doc').url); assert(G.exportarRegistro('estudos',est,'pdf').url);
assert(G.exportarProjeto(pj,'docx').url);
ok('exportar: Google Doc, PDF, DOCX, livro inteiro');

// 11. backup
const bk = G.testarBackup(); assert(bk.ok, JSON.stringify(bk.abas.filter(a=>!a.ok)));
const totalAntes = G.listarRegistros('diario',{}).total;
G.salvarRegistro('diario',{'Conteúdo':'registro depois do backup'}); assert.equal(G.listarRegistros('diario',{}).total,totalAntes+1);
const insp = G.inspecionarBackup(bk.backup.id); assert(insp.find(a=>a.aba==='diario'));
const rs = G.restaurarBackup(bk.backup.id,['diario']); assert(rs.ok); assert.equal(G.listarRegistros('diario',{}).total,totalAntes,'diário voltou ao estado do backup');
assert.equal(G.listarRegistros('estudos',{}).total,1,'outras abas intactas');
assert(G.listarBackups().length>=2,'backup de segurança criado antes de restaurar');
const rs2 = G.restaurarBackup(rs.backupDeSeguranca.id,['diario']); assert.equal(G.listarRegistros('diario',{}).total,totalAntes+1,'restauração pode ser desfeita');
assert.throws(()=>G.restaurarBackup(G.db_().getId(),['diario']),/Backups/);
G.ativarBackupAutomatico(true); assert(G.backupInfo().automatico); G.ativarBackupAutomatico(false); assert(!G.backupInfo().automatico);
ok('backup: criar, testar, inspecionar, restaurar aba, desfazer restauração, automático');

// 12. painel e bootstrap
const p = G.getPainel(); assert(p.diario.length>0); assert(p.versiculo.label); assert(p.leitura.lidos===2);
const bs = G.getBootstrap(); assert.equal(bs.livros.length,66); assert(bs.ia.ativa);
const cf = G.getConfiguracoes(); assert(cf._backup.ultimo);
ok('painel inicial, bootstrap e configurações');
// formatação leve: marcas ficam fora dos resumos e viram HTML seguro na página pública
{ const t=G.trechosMarcados_('Deus é **fiel** e =={verde}bom== *sempre* __hoje__ 5 * 3');
  assert.deepEqual(JSON.parse(JSON.stringify(t.map(x=>[x.t,x.b,x.i,x.u,x.h]))),[['Deus é ',false,false,false,''],['fiel',true,false,false,''],[' e ',false,false,false,''],['bom',false,false,false,'verde'],[' ',false,false,false,''],['sempre',false,true,false,''],[' ',false,false,false,''],['hoje',false,false,true,''],[' 5 ',false,false,false,'']].concat([['* 3',false,false,false,'']]).reduce((a,x)=>{ const l=a[a.length-1]; if(l&&l[1]===x[1]&&l[2]===x[2]&&l[3]===x[3]&&l[4]===x[4]) l[0]+=x[0]; else a.push(x); return a; },[]));
  assert.equal(G.textoSemMarcas_('=={amarelo}**Graça**== sobre graça'),'Graça sobre graça');
  assert.equal(G.resumo_('**Fé** que =={rosa}move== montanhas',80),'Fé que move montanhas');
  assert.equal(W2ctx.formatar_('<b>x</b> **sim** =={azul}a=='),'&lt;b&gt;x&lt;/b&gt; <b>sim</b> <mark style="background:#b3e5fc;color:#1b1b1b;border-radius:3px">a</mark>'); }
// pastas de estudos
{ const pa=G.salvarRegistro('pastas',{Nome:'Estudos da Grasiele',Cor:'#1305b5'}).registro; const pb=G.salvarRegistro('pastas',{Nome:'Estudos do Pedro'}).registro;
  const e1=G.salvarRegistro('estudos',{Título:'Graça',PastaId:pa.ID}).registro; const e2=G.salvarRegistro('estudos',{Título:'Fé',PastaId:pa.ID}).registro; const e3=G.salvarRegistro('estudos',{Título:'Avulso'}).registro;
  let lp=G.listarPastas(); const ga=lp.pastas.find(x=>x.id===String(pa.ID)); assert.equal(ga.total,2); assert.equal(lp.pastas.find(x=>x.id===String(pb.ID)).total,0);
  assert.deepEqual(G.listarRegistros('estudos',{PastaId:pa.ID}).itens.map(x=>x['Título']).sort(),['Fé','Graça']);
  assert(G.listarRegistros('estudos',{PastaId:'__sem'}).itens.some(x=>x['Título']==='Avulso'));
  assert.equal(G.moverEstudosParaPasta([e3.ID],pb.ID).movidos,1); assert.equal(G.listarPastas().pastas.find(x=>x.id===String(pb.ID)).total,1);
  assert.throws(()=>G.moverEstudosParaPasta([e3.ID],'nao-existe'),/Pasta não encontrada/);
  G.excluirRegistro('pastas',pa.ID); lp=G.listarPastas(); assert(!lp.pastas.some(x=>x.id===String(pa.ID)));
  const sem=G.listarRegistros('estudos',{PastaId:'__sem'}).itens.map(x=>x['Título']); assert(sem.includes('Graça') && sem.includes('Fé'),'estudos da pasta excluída ficam em Sem pasta');
  G.restaurarRegistro('pastas',pa.ID); assert.equal(G.listarPastas().pastas.find(x=>x.id===String(pa.ID)).total,2); }
// ordem das listas: A–Z por padrão (acentos e números tratados), Diário pelo mais recente
{ ['Zacarias','ética cristã','Êxodo 2','Êxodo 10','Amor'].forEach(t=>G.salvarRegistro('estudos',{Título:t}));
  const az=G.listarRegistros('estudos',{}).itens.map(x=>x['Título']).filter(t=>['Zacarias','ética cristã','Êxodo 2','Êxodo 10','Amor'].includes(t));
  assert.deepEqual(az,['Amor','ética cristã','Êxodo 2','Êxodo 10','Zacarias']);
  const za=G.listarRegistros('estudos',{ordem:'za'}).itens.map(x=>x['Título']).filter(t=>az.includes(t)); assert.deepEqual(za,az.slice().reverse()); }
// documento da pasta: link do Drive e sequência dos estudos
{ assert.equal(G.idDoDrive_('https://drive.google.com/file/d/1bYxUxWTHXBQhxAgJjl0phP_S4wzI78tj/view?usp=drivesdk'),'1bYxUxWTHXBQhxAgJjl0phP_S4wzI78tj');
  assert.equal(G.idDoDrive_('https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/edit'),'1AbCdEfGhIjKlMnOpQrStUvWxYz012345');
  assert.equal(G.idDoDrive_('não é link'),'');
  const pn=G.salvarRegistro('pastas',{Nome:'Neemias'}).registro;
  ['10. Final','2. Segundo','1. Primeiro','Sem número'].forEach(t=>G.salvarRegistro('estudos',{Título:t,PastaId:pn.ID}));
  assert.deepEqual(G.estudosDaPasta_(pn.ID).map(x=>x['Título']),['1. Primeiro','2. Segundo','10. Final','Sem número']);
  assert.equal(G.documentoDaPasta(pn.ID).ligado,false);
  assert.throws(()=>G.ligarDocumentoPasta(pn.ID,'link estranho'),/Não reconheci/); }
console.log('\nBACKEND: TODOS OS TESTES PASSARAM');
