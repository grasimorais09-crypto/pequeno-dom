const fs=require('fs');const d=require('docx');
const K='/home/claude/kit/Identidade Visual Chamados para Reedificar';
const logo=fs.readFileSync(K+'/01 Logo/logo-dourado-transparente-pequeno.png');
const ass=fs.readFileSync(K+'/02 Assinatura/assinatura-dourada-transparente-pequena.png');
const pt=x=>x*20;
const doc=new d.Document({
 styles:{default:{document:{run:{font:'DM Sans',size:22,color:'1C1F3A'}}},
  paragraphStyles:[{id:'Title',name:'Title',basedOn:'Normal',run:{font:'Cinzel',size:52,bold:true,color:'080653'},paragraph:{spacing:{before:0,after:120},keepNext:true}},
   {id:'Heading1',name:'Heading 1',basedOn:'Normal',next:'Normal',run:{font:'Cinzel',size:30,bold:true,color:'080653'},paragraph:{spacing:{before:240,after:120},keepNext:true}},
   {id:'Heading2',name:'Heading 2',basedOn:'Normal',next:'Normal',run:{font:'Cormorant Garamond',size:28,bold:true,color:'8A6A1C'},paragraph:{spacing:{before:200,after:80},keepNext:true}}]},
 sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:pt(100),bottom:pt(90),left:pt(64),right:pt(64),header:pt(30),footer:pt(24)}}},
  headers:{default:new d.Header({children:[new d.Paragraph({alignment:d.AlignmentType.CENTER,border:{bottom:{style:d.BorderStyle.SINGLE,size:6,color:'C9A24B',space:6}},children:[new d.ImageRun({type:'png',data:logo,transformation:{width:227,height:Math.round(227*307/1000)}})]})]})},
  footers:{default:new d.Footer({children:[
   new d.Paragraph({alignment:d.AlignmentType.CENTER,border:{top:{style:d.BorderStyle.SINGLE,size:6,color:'C9A24B',space:4}},children:[new d.ImageRun({type:'png',data:ass,transformation:{width:170,height:Math.round(170*194/800)}})]}),
   new d.Paragraph({alignment:d.AlignmentType.CENTER,children:[new d.TextRun({text:'Edificando vidas | Preparando pessoas | Multiplicando propósitos',size:16,color:'8A6A1C'}),new d.TextRun({children:['   ·   ',d.PageNumber.CURRENT],size:16,color:'5B6283'})]})]})},
  children:[new d.Paragraph({style:'Title',children:[new d.TextRun('Título do documento')]}),
   new d.Paragraph({children:[new d.TextRun({text:'Data · Responsável',color:'5B6283',size:20})],spacing:{after:240}}),
   new d.Paragraph({style:'Heading1',children:[new d.TextRun('Seção')]}),
   new d.Paragraph({children:[new d.TextRun('Escreva aqui o texto do documento. O cabeçalho com a logo e o rodapé com a assinatura aparecem sozinhos em todas as páginas.')]}),
   new d.Paragraph({style:'Heading2',children:[new d.TextRun('Subtítulo')]}),
   new d.Paragraph({children:[new d.TextRun({text:'“Levantemo-nos e edifiquemos.” ',font:'Cormorant Garamond',italics:true,size:30,color:'080653'}),new d.TextRun({text:'NEEMIAS 2:18',bold:true,size:17,color:'8A6A1C'})]})]}]});
d.Packer.toBuffer(doc).then(b=>{fs.mkdirSync(K+'/06 Modelo de documento',{recursive:true});fs.writeFileSync(K+'/06 Modelo de documento/papel-timbrado-Chamados-para-Reedificar.docx',b);console.log('ok')});
