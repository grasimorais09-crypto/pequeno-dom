const assert=require('assert'); const {makeWorld,comoAdmin}=require('./gas_mock');
const W=makeWorld({}); W.load(['Code.gs','Db.gs','Biblia.gs','IA.gs','Compartilhar.gs','Backup.gs','Comentarios.gs','Seguranca.gs','Formacao.gs'].map(f=>require('path').join(__dirname,'../apps-script/')+'/'+f));
const L=['﻿GEN 1:1 No princípio','PSA 3:0 Salmo de Davi'];
for(let i=0;i<26000;i++) L.push(`JHN ${1+(i%21)}:${1+Math.floor(i/21)} texto ${i}`);
L.push('ROM 16:25-27 bloco unido','Gen. 2:1 com ponto','XYZ 1:1 inválido','linha estranha sem padrão');
comoAdmin(W); const r=W.ctx.importarVpl_(L.join('\r\n'));
assert(r.versiculos>=26000); assert.equal(r.relatorio.linhasNaoReconhecidas,2); assert(r.relatorio.capitulosFaltando.length>50);
console.log('VPL OK', r.versiculos, r.relatorio.exemplos);
