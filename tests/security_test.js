const assert=require('assert'); const {makeWorld}=require('./gas_mock'); const fs=require('fs');
const W=makeWorld({}); const D=require('path').join(__dirname,'../apps-script/')+'/';
W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs'].map(f=>D+f));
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
const livres=new Set(['doGet','doPost','include','setupApp','rpc','situacaoAcesso','configurarAdministradora','entrar','primeiroAcesso','sair','backupAutomatico','atualizarIndiceAutomatico']);
const src=['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs'].map(f=>fs.readFileSync(D+f,'utf8')).join('\n');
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
ok('API do site (doPost) só expõe login e rpc; o resto exige sessão');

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
R(adm.token,'enviarCodigoPorEmail',conv.id,'ABC'); assert.equal(W.mails[0].to,'ana@igreja.com');
// membro: escreve no espaço compartilhado, não administra
const reg=R(ana.token,'salvarRegistro','diario',{'Conteúdo':'Oração da Ana'}).registro; assert.equal(reg.CriadoPor,'Ana');
assert.equal(R(adm.token,'listarRegistros','diario',{}).total,1,'espaço compartilhado');
for(const fn of ['getConfiguracoes','salvarConfiguracoes','listarUsuarios','salvarUsuario','fazerBackup','restaurarBackup','salvarChaveGemini','importarBibliaLivre','revogarCompartilhamento','setupApp'])
  assert.throws(()=>R(ana.token,fn,{}),/Somente a administradora/,fn);
assert.equal(R(ana.token,'getBootstrap').usuario.nome,'Ana');
R(ana.token,'salvarMeuPerfil',{Tema:'escuro'}); assert.equal(R(ana.token,'getBootstrap').tema,'escuro');
// leitor
const lc=R(adm.token,'salvarUsuario',{Nome:'Leo',Email:'leo@x.com',Perfil:'Leitor'}); const leo=C.primeiroAcesso('leo@x.com',lc.codigo,'leitura123');
assert.equal(R(leo.token,'listarRegistros','diario',{}).total,1);
for(const fn of ['salvarRegistro','excluirRegistro','saveAgendaEvent','salvarMarcacao','iaSugerir','criarVinculo','exportarRegistro'])
  assert.throws(()=>R(leo.token,fn,'diario',{}),/somente leitura/,fn);
R(leo.token,'alterarMinhaSenha','leitura123','leitura456'); C.entrar('leo@x.com','leitura456');
ok('perfis: Membro edita o espaço compartilhado; Leitor só lê; admin-only protegido');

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
