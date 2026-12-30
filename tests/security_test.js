const assert=require('assert'); const {makeWorld}=require('./gas_mock'); const fs=require('fs');
const W=makeWorld({}); const D=require('path').join(__dirname,'../apps-script/')+'/';
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs','Precificacao.gs'].map(f=>D+f));
const C=W.ctx; const ok=m=>console.log('  ✓ '+m);
// 0) antes de configurar
C.setupApp(); assert.equal(C.situacaoAcesso().configurado,false);
const codigo=W.props.CODIGO_INSTALACAO; assert(/^[A-Z2-9]{8}$/.test(codigo));
C.setupApp(); assert.equal(W.props.CODIGO_INSTALACAO,codigo,'código não muda ao rodar de novo');
assert.throws(()=>C.configurarAdministradora('ERRADO','X','x@y.com','senha12345'),/Código de instalação incorreto/);
assert.throws(()=>C.configurarAdministradora(codigo,'X','x@y.com','curta'),/8 caracteres/);
const adm=C.configurarAdministradora(codigo,'Grasiele','Grasiele@Exemplo.com','senhaForte123');
assert(adm.token && adm.usuario.perfil==='Administradora'); assert(!W.props.CODIGO_INSTALACAO);
assert.throws(()=>C.configurarAdministradora(codigo,'Hacker','h@h.com','senha12345'),/já está configurado/);
ok('instalação exige o código do editor e só funciona uma vez');

// 1) TODA função pública sem sessão é recusada
const livres=new Set(['contatoSite','inscreverNovidades','doGet','doPost','include','setupApp','rpc','situacaoAcesso','configurarAdministradora','entrar','primeiroAcesso','sair','backupAutomatico','atualizarIndiceAutomatico']);
const src=['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs','Precificacao.gs'].map(f=>fs.readFileSync(D+f,'utf8')).join('\n');
const publicas=[...src.matchAll(/^function ([A-Za-z][A-Za-z0-9]*)\(/gm)].map(m=>m[1]).filter(n=>!n.endsWith('_'));
let testadas=0;
for(const fn of publicas){ if(livres.has(fn)) continue; testadas++;
  assert.throws(()=>C[fn]('x','y','z'), /Acesso não autorizado/, 'SEM GUARDA: '+fn); }
assert.throws(()=>C.backupAutomatico({}),/Acesso não autorizado/); assert.throws(()=>C.atualizarIndiceAutomatico(),/Acesso não autorizado/);
C.backupAutomatico({triggerUid:'123'}); // acionador real passa
ok(`${testadas} funções públicas recusam chamada direta sem sessão (só ${livres.size} são livres, todas seguras)`);

// 1b) API para o site no GitHub (doPost): só aceita as funções de acesso e o rpc
const post=(fn,args)=>JSON.parse(C.doPost({postData:{contents:JSON.stringify({fn,args})}}).getContent());
assert.equal(post('situacaoAcesso',[]).ok,true);
for (const fn of ['listarRegistros','salvarRegistro','fazerBackup','listarUsuarios','exigirSessao_','doPost','eval','constructor','__proto__'])
  assert.match(post(fn,['diario',{}]).erro||'',/Ação inválida/,'doPost deixou passar '+fn);
assert.equal(JSON.parse(C.doPost({postData:{contents:'{lixo'}}).getContent()).ok,false);
assert.equal(JSON.parse(C.doPost({}).getContent()).ok,false);
assert.match(post('rpc',['lixo','listarRegistros',['diario',{}]]).erro,/SESSAO_EXPIRADA/);
const viaApi=post('entrar',['grasiele@exemplo.com','senhaForte123',false]); assert(viaApi.ok && viaApi.res.token);
const lista=post('rpc',[viaApi.res.token,'listarRegistros',['diario',{}]]); assert(lista.ok,'rpc via API com sessão funciona: '+lista.erro);
post('sair',[viaApi.res.token]);
assert.equal(post('contatoSite',[{nome:'Maria',contato:'maria@x.com',mensagem:'Quero participar'}]).ok,true);
assert.match(post('contatoSite',[{nome:'M',contato:'x',mensagem:''}]).erro,/nome/);
assert.equal(post('contatoSite',[{site:'spam',nome:'Bot'}]).ok,true); assert.equal(W.dados.sheets.contatos.data.length,2,'robô não grava');
assert.equal(W.dados.sheets.contatos.data[1][W.dados.sheets.contatos.data[0].indexOf('Nome')],'Maria');
assert.equal(post('inscreverNovidades',[{nome:'Maria',contato:'maria@x.com',interesses:['Encontros']}]).ok,true);
assert.equal(post('inscreverNovidades',[{nome:'Maria S.',contato:'MARIA@x.com ',interesses:['Encontros','Kits']}]).ok,true);
assert.equal(W.dados.sheets.novidades.data.length,2,'mesmo contato não duplica');
assert.match(post('inscreverNovidades',[{nome:'Jo',contato:'123'}]).erro,/WhatsApp/);
ok('API do site (doPost) só expõe login, rpc, contato e novidades; o resto exige sessão');

// 2) tokens
assert.throws(()=>C.rpc('a'.repeat(64),'listarRegistros',['diario',{}]),/SESSAO_EXPIRADA/);
assert.throws(()=>C.rpc('lixo','listarRegistros',[]),/SESSAO_EXPIRADA/);
assert.throws(()=>C.rpc(adm.token,'exigirSessao_',[]),/Ação inválida/);
assert.throws(()=>C.rpc(adm.token,'rpc',[]),/Ação inválida/);
assert.equal(C.rpc(adm.token,'sessaoAtual',[]).email,'grasiele@exemplo.com');
ok('rpc recusa token inválido, funções privadas e o próprio rpc');

// 3) login
assert.throws(()=>C.entrar('grasiele@exemplo.com','errada1'),/incorretos/);
assert.throws(()=>C.entrar('ninguem@x.com','qualquer1'),/incorretos/,'mesma mensagem para e-mail inexistente');
const lg=C.entrar('GRASIELE@exemplo.com','senhaForte123',false); assert(lg.token);
ok('login com e-mail (sem diferenciar maiúsculas) e mensagem genérica de erro');

// 4) usuários e perfis
const R=(t,fn,...a)=>C.rpc(t,fn,a);
const conv=R(adm.token,'salvarUsuario',{Nome:'Ana',Email:'ana@igreja.com',Perfil:'Membro'}); assert(/^[A-Z2-9]{8}$/.test(conv.codigo));
assert.throws(()=>R(adm.token,'salvarUsuario',{Nome:'Ana2',Email:'ANA@igreja.com'}),/Já existe/);
assert.throws(()=>C.entrar('ana@igreja.com','qualquer1'),/Primeiro acesso/);
assert.throws(()=>C.primeiroAcesso('ana@igreja.com','ERRADO00','minhaSenha1'),/código inválido/);
const ana=C.primeiroAcesso('ana@igreja.com',conv.codigo,'minhaSenha1'); assert(ana.token);
assert.throws(()=>C.primeiroAcesso('ana@igreja.com',conv.codigo,'outraSenha2'),/código inválido/,'código só vale uma vez');
R(adm.token,'enviarCodigoPorEmail',conv.id,'ABC'); assert.equal(W.mails[W.mails.length-1].to,'ana@igreja.com');
// membro: escreve no espaço compartilhado, não administra
const reg=R(ana.token,'salvarRegistro','diario',{'Conteúdo':'Oração da Ana'}).registro; assert.equal(reg.CriadoPor,'Ana');
const est=R(ana.token,'salvarRegistro','estudos',{'Título':'Estudo da Ana'}).registro;
assert.equal(R(adm.token,'listarRegistros','estudos',{}).total,1,'estudos são do ministério (compartilhados)');
for(const fn of ['getConfiguracoes','salvarConfiguracoes','listarUsuarios','salvarUsuario','fazerBackup','restaurarBackup','salvarChaveGemini','importarBibliaLivre','revogarCompartilhamento','setupApp','getAgenda','saveAgendaEvent','salvarTrilha','listarTrilhas','inscreverPessoas','emitirCertificado','respostasDaInscricao','atualizarIndiceSemantico','obterPrecificacao','salvarItemPreco','salvarKitPreco','criarPrecificacaoInicial'])
  assert.throws(()=>R(ana.token,fn,{}),/Somente a administradora/,fn);
assert.equal(R(ana.token,'getBootstrap').usuario.nome,'Ana');
R(ana.token,'salvarMeuPerfil',{Tema:'escuro'}); assert.equal(R(ana.token,'getBootstrap').tema,'escuro');
// leitor: lê o material, escreve só no próprio espaço
const lc=R(adm.token,'salvarUsuario',{Nome:'Leo',Email:'leo@x.com',Perfil:'Leitor'}); const leo=C.primeiroAcesso('leo@x.com',lc.codigo,'leitura123');
assert.equal(R(leo.token,'listarRegistros','estudos',{}).total,1);
for(const fn of ['salvarRegistro','excluirRegistro','saveAgendaEvent','iaSugerir','criarVinculo','exportarRegistro'])
  assert.throws(()=>R(leo.token,fn,'estudos',{}),/somente leitura|Somente a administradora/,fn);
const dLeo=R(leo.token,'salvarRegistro','diario',{'Conteúdo':'Diário do Leo'}).registro; assert(dLeo.ID,'leitor escreve no próprio diário');
R(leo.token,'alterarMinhaSenha','leitura123','leitura456'); C.entrar('leo@x.com','leitura456');
ok('perfis: Membro edita o espaço compartilhado; Leitor lê o material e escreve só no próprio espaço; admin-only protegido');

// 4b) espaço pessoal: ninguém vê o diário de outra pessoa (nem a administradora)
const dAdm=R(adm.token,'salvarRegistro','diario',{'Conteúdo':'Segredo da Grasiele sobre Neemias'}).registro;
assert.equal(R(adm.token,'listarRegistros','diario',{}).total,1,'admin só vê o próprio diário');
assert.equal(R(ana.token,'listarRegistros','diario',{}).total,1,'Ana só vê o dela');
assert.equal(R(leo.token,'listarRegistros','diario',{}).itens[0].ID,dLeo.ID);
assert.throws(()=>R(ana.token,'obterRegistro','diario',dAdm.ID),/não encontrad/);
assert.throws(()=>R(ana.token,'salvarRegistro','diario',{ID:dAdm.ID,'Conteúdo':'hack'}),/não encontrad/);
assert.throws(()=>R(ana.token,'excluirRegistro','diario',dAdm.ID),/não encontrad/);
assert.throws(()=>R(ana.token,'criarCompartilhamento','diario',dAdm.ID,{}),/não encontrad/);
assert.throws(()=>R(ana.token,'listarVersoes','diario',dAdm.ID),/não encontrad/);
assert.equal(R(ana.token,'buscarPalavras','Segredo Neemias',{}).resultados.length,0,'busca não mostra o diário alheio');
assert.equal(R(adm.token,'buscarPalavras','Segredo Neemias',{}).resultados.length,1);
assert.throws(()=>R(ana.token,'salvarRegistro','diario',{'Conteúdo':'x',DonoId:adm.usuario.id}).registro.DonoId===adm.usuario.id?null:(()=>{throw new Error('ok-dono')})(),/ok-dono/,'DonoId não pode ser forjado');
const linhaLegada=W.dados.sheets.diario.data; linhaLegada.push(linhaLegada[0].map(h=>({ID:'antigo1','Conteúdo':'Registro antigo',CriadoEm:new Date()})[h]??''));
assert(R(adm.token,'listarRegistros','diario',{}).itens.some(x=>x.ID==='antigo1'),'registros antigos (sem dono) são da administradora');
assert(!R(ana.token,'listarRegistros','diario',{}).itens.some(x=>x.ID==='antigo1'));
assert.deepEqual(R(ana.token,'getPainel').agenda,[],'agenda (Google Agenda da admin) não aparece para outros');
ok('espaço pessoal: diário e afins só para quem criou — lista, busca, versões, edição, exclusão e compartilhamento');

// 4c) formação: só a admin monta; aluno só vê e responde a própria trilha
const tr=R(adm.token,'salvarTrilha',{'Título':'Novos líderes',CargaHoras:12}); assert.equal(tr.notaMinima,80,'nota mínima padrão 80');
const e1=R(adm.token,'salvarEtapa',{TrilhaId:tr.id,'Título':'Chamado',Perguntas:'O que é chamado?\nComo você percebe o seu?'});
const e2=R(adm.token,'salvarEtapa',{TrilhaId:tr.id,'Título':'Caráter'});
assert.equal(R(adm.token,'inscreverPessoas',tr.id,[leo.usuario.id,ana.usuario.id],'Turma 1').inscritas,2);
assert.equal(R(adm.token,'inscreverPessoas',tr.id,[leo.usuario.id],'').repetidas,1);
const minha=R(leo.token,'minhaFormacao'); assert.equal(minha.length,1); assert.equal(minha[0].total,2);
const iLeo=minha[0].id, iAna=R(ana.token,'minhaFormacao')[0].id;
assert.throws(()=>R(ana.token,'abrirMinhaTrilha',iLeo),/não é sua/);
assert.throws(()=>R(ana.token,'responderEtapa',iLeo,e1.id,['x'],true),/não é sua/);
assert.throws(()=>R(adm.token,'responderEtapa',iLeo,e1.id,['x'],true),/própria pessoa/);
assert.throws(()=>R(leo.token,'meuCertificado',iLeo),/ainda não foi emitido/);
assert.equal(R(leo.token,'responderEtapa',iLeo,e1.id,['Servir','Na oração'],true).status,'Em andamento');
assert.equal(R(leo.token,'responderEtapa',iLeo,e2.id,[],true).status,'Aguardando certificado');
assert.equal(R(adm.token,'respostasDaInscricao',iLeo).etapas[0].respostas[1],'Na oração');
assert.throws(()=>R(leo.token,'respostasDaInscricao',iLeo),/Somente a administradora/);
const cert=R(adm.token,'emitirCertificado',iLeo); assert(/^PD-\d{4}-[A-Z2-9]{6}$/.test(cert.codigo)); assert.equal(cert.nome,'Leo'); assert.equal(cert.cargaHoras,12);
assert.equal(R(leo.token,'meuCertificado',iLeo).codigo,cert.codigo);
assert.equal(R(adm.token,'emitirCertificado',iLeo).codigo,cert.codigo,'emitir de novo mantém o código');
assert.throws(()=>R(ana.token,'meuCertificado',iLeo),/não é sua/);
assert.equal(R(adm.token,'listarTrilhas')[0].concluidos,1);
// avaliação final: gabarito só no servidor; nota mínima; aprovação automática; admin vê tudo
const qs=[{pergunta:'Quem reconstruiu os muros?',opcoes:['Neemias','Davi','Saul'],correta:0},{pergunta:'O que Neemias fez antes de agir?',opcoes:['Orou','Fugiu'],correta:0},{pergunta:'Em quantos dias?',opcoes:['40','52','7'],correta:1},{pergunta:'Quem se opôs?',opcoes:['Sambalate','Esdras'],correta:0}];
assert.throws(()=>R(adm.token,'salvarAvaliacao',tr.id,[{pergunta:'x',opcoes:['a'],correta:0}],70),/2 a 6 alternativas/);
assert.throws(()=>R(ana.token,'salvarAvaliacao',tr.id,qs,70),/Somente a administradora/);
R(adm.token,'salvarAvaliacao',tr.id,qs,75);
const vAna=R(ana.token,'abrirMinhaTrilha',iAna); assert.equal(vAna.avaliacao.questoes.length,4); assert(!JSON.stringify(vAna.avaliacao).includes('correta'),'gabarito não vai para o aluno');
assert.equal(vAna.avaliacao.liberada,false);
assert.throws(()=>R(ana.token,'enviarAvaliacao',iAna,[0,0,1,0]),/Conclua todas as etapas/);
R(ana.token,'responderEtapa',iAna,e1.id,['a'],true); assert.equal(R(ana.token,'responderEtapa',iAna,e2.id,[],true).status,'Avaliação final');
assert.throws(()=>R(ana.token,'enviarAvaliacao',iAna,[0,0]),/Responda todas/);
assert.throws(()=>R(leo.token,'enviarAvaliacao',iAna,[0,0,1,0]),/não é sua/);
const p1=R(ana.token,'enviarAvaliacao',iAna,[0,1,1,1]); assert.equal(p1.nota,50); assert.equal(p1.apto,false);
assert.equal(R(adm.token,'conclusoesNovas'),2,'Leo (certificado) + Ana (reprovada) aparecem para a admin');
const p2=R(ana.token,'enviarAvaliacao',iAna,[0,0,1,0]); assert.equal(p2.nota,100); assert(p2.apto); assert.equal(p2.tentativas,2);
assert.throws(()=>R(ana.token,'enviarAvaliacao',iAna,[0,0,1,0]),/já foi aprovada/);
assert(R(ana.token,'meuCertificado',iAna).codigo,'aprovada recebe o selo automaticamente');
const det=R(adm.token,'respostasDaInscricao',iAna); assert.equal(det.provas.length,2); assert.equal(det.provas[0].itens[1].escolhida,'Fugiu'); assert.equal(det.provas[0].itens[1].certa,false);
const conc=R(adm.token,'listarConclusoes'); assert.equal(conc.find(x=>x.id===iAna).apto,'Sim'); assert.equal(conc.find(x=>x.id===iAna).nota,100);
R(adm.token,'marcarConclusaoVista',iAna); assert.equal(R(adm.token,'conclusoesNovas'),1);
assert.throws(()=>R(ana.token,'listarConclusoes'),/Somente a administradora/);
const tn=R(adm.token,'criarTrilhaNeemias'); assert.equal(tn.etapas,12); assert.equal(tn.questoes,20);
const tnd=R(adm.token,'obterTrilhaAdmin',tn.id); assert.equal(tnd.trilha.notaMinima,80); assert(new Set(tnd.avaliacao.map(q=>q.correta)).size>=3,'alternativa correta varia');
assert(tnd.avaliacao.every(q=>q.opcoes[q.correta]));
assert.equal(tnd.avaliacao[1].opcoes[tnd.avaliacao[1].correta],'Chorou, jejuou e orou por dias');
assert.throws(()=>R(adm.token,'criarTrilhaNeemias'),/já existe/); assert.throws(()=>R(ana.token,'criarTrilhaNeemias'),/Somente a administradora/);
ok('formação: trilhas só pela admin; cada aluno vê e responde só a sua; avaliação corrigida no servidor; nota mínima; selo automático; admin vê tudo');

// 4d) precificação: só a admin; cálculo no servidor
assert.throws(()=>R(ana.token,'obterPrecificacao'),/Somente a administradora/);
const pi=R(adm.token,'criarPrecificacaoInicial'); assert.equal(pi.itens.length,11); assert.equal(pi.kits.length,3);
assert.deepEqual(pi.kits.map(k=>k.preco),[99.9,219.9,369.9]); assert.equal(pi.kits[2].composicao.length,10); assert.equal(pi.kits[0].itensSemCusto,4);
assert.throws(()=>R(adm.token,'criarPrecificacaoInicial'),/já tem itens/);
const cad=pi.itens.find(i=>i.nome.startsWith('Caderno')); R(adm.token,'salvarItemPreco',{ID:cad.id,CustoUnitario:'12,50'});
const essen=pi.kits[0]; const caneta=pi.itens.find(i=>i.nome.startsWith('Caneta'));
const k1=R(adm.token,'salvarKitPreco',{ID:essen.id,PrecoVenda:100,MargemAlvo:40,Composicao:[{itemId:cad.id,qtd:2},{itemId:caneta.id,qtd:1}],Despesas:[{nome:'Embalagem',valor:5,taxa:0},{nome:'Cartão',valor:0,taxa:5}]});
assert.equal(k1.custoProdutos,25); assert.equal(k1.despesasFixas,5); assert.equal(k1.taxas,5); assert.equal(k1.custoTotal,35); assert.equal(k1.resultado,65); assert.equal(k1.margem,65);
assert.equal(k1.precoSugerido,54.9,'(25+5)/(1-0,05-0,40)=54,55 → 54,90'); assert.equal(k1.itensSemCusto,1);
assert.match(String((()=>{try{R(adm.token,'excluirItemPreco',cad.id)}catch(e){return e.message}})()),/Kit Essencial/);
assert.throws(()=>R(adm.token,'salvarKitPreco',{ID:essen.id,MargemAlvo:120}),/entre 0% e 99%/);
assert.throws(()=>R(adm.token,'salvarItemPreco',{Nome:'x',CustoUnitario:-1}),/negativo/);
assert.throws(()=>R(ana.token,'salvarItemPreco',{Nome:'x'}),/Somente a administradora/);
ok('precificação: só a admin; itens, kits, despesas e taxas; custo, margem e preço sugerido calculados no servidor');

// 5) bloqueio e tentativas
R(adm.token,'salvarUsuario',{ID:ana.usuario.id,Status:'Bloqueado'});
assert.throws(()=>C.rpc(ana.token,'listarRegistros',['diario',{}]),/SESSAO_EXPIRADA/,'sessão derrubada ao bloquear');
assert.throws(()=>C.entrar('ana@igreja.com','minhaSenha1'),/suspenso/);
for(let i=0;i<4;i++) assert.throws(()=>C.entrar('leo@x.com','errada'+i),/incorretos/);
assert.throws(()=>C.entrar('leo@x.com','errada5'),/Muitas tentativas/);
assert.throws(()=>C.entrar('leo@x.com','leitura456'),/Muitas tentativas/,'bloqueio temporário vale até para a senha certa');
assert.throws(()=>R(adm.token,'salvarUsuario',{ID:adm.usuario.id,Perfil:'Membro'}),/pelo menos uma administradora/);
const nc=R(adm.token,'gerarCodigoAcesso',ana.usuario.id); R(adm.token,'salvarUsuario',{ID:ana.usuario.id,Status:'Ativo'});
assert(C.primeiroAcesso('ana@igreja.com',nc.codigo,'novaSenha9').token,'redefinir senha com novo código');
C.sair(lg.token); assert.throws(()=>C.rpc(lg.token,'sessaoAtual',[]),/SESSAO_EXPIRADA/);
ok('bloqueio derruba sessões; 5 tentativas travam 15 min; redefinição por código; sair invalida o token');

// 6) nada de senha/hash vaza
const us=R(adm.token,'listarUsuarios'); assert(!JSON.stringify(us).match(/SenhaHash|Salt|CodigoHash/)); assert.equal(us.length,3);
const sh=W.dados.sheets.usuarios.data; assert(!JSON.stringify(sh).includes('senhaForte123'),'senha nunca é gravada em texto');
ok('senhas só como hash; listagem não expõe hash nem códigos');
console.log('\nSEGURANÇA: TODOS OS TESTES PASSARAM');
