// Mock mínimo dos serviços do Google Apps Script para testes locais.
const vm = require('vm'), fs = require('fs'), crypto = require('crypto');
function makeWorld(opts = {}) {
  const files = {}; // id -> {type, name, ss?, parents:[], content?}
  let idn = 0; const nid = p => p + (++idn);
  function Sheet(name){ this.name=name; this.data=[]; }
  Sheet.prototype = {
    getName(){return this.name}, getLastRow(){return this.data.length},
    getLastColumn(){return this.data.reduce((m,r)=>Math.max(m,r.length),0)},
    getRange(a,b,c,d){ const sh=this; let r=a,col=b,nr=c||1,nc=d||1;
      if(typeof a==='string'){ r=1;col=4;nr=sh.data.length;nc=1; }
      return { setValues(v){ for(let i=0;i<v.length;i++){ sh.data[r-1+i]=sh.data[r-1+i]||[]; for(let j=0;j<v[i].length;j++) sh.data[r-1+i][col-1+j]=fix(v[i][j]); } return this; },
        setValue(x){ sh.data[r-1]=sh.data[r-1]||[]; sh.data[r-1][col-1]=fix(x); return this; },
        getValues(){ const o=[]; for(let i=0;i<nr;i++){ o.push([]); for(let j=0;j<nc;j++) o[i].push((sh.data[r-1+i]||[])[col-1+j] ?? ''); } return o; },
        clearContent(){ for(let i=0;i<nr;i++) for(let j=0;j<nc;j++) if(sh.data[r-1+i]) sh.data[r-1+i][col-1+j]=''; sh.data=sh.data.filter(row=>row.some(x=>x!==''&&x!==undefined)); return this; },
        setBackground(){return this}, setFontColor(){return this}, setFontWeight(){return this} }; },
    getDataRange(){ const w=this.getLastColumn(); return { getValues:()=>this.data.map(r=>{const x=[];for(let j=0;j<w;j++)x.push(r[j]??'');return x;}) }; },
    appendRow(r){ this.data.push(r.map(fix)); }, setFrozenRows(){}, clearContents(){ this.data=[]; }
  };
  function fix(x){ if(typeof x==='string' && x.charAt(0)==="'") return x.slice(1); if(x===undefined) return ''; return x; }
  function SS(name){ this.id=nid('ss'); this.name=name; this.sheets={'Página1':new Sheet('Página1')}; files[this.id]={type:'ss',name,ss:this,parents:[]}; }
  SS.prototype = { getId(){return this.id}, getName(){return this.name}, getUrl(){return 'https://docs/'+this.id},
    getSheetByName(n){return this.sheets[n]||null}, insertSheet(n){return this.sheets[n]=new Sheet(n)},
    getSheets(){return Object.values(this.sheets)}, deleteSheet(s){ delete this.sheets[s.name]; } };
  const dados = new SS('Pequeno Dom - Dados'); dados.id = '1gEX3AHaZSkn-leSSWcVpW_WoXKjzA7I1RmgUE4BCG0k'; files[dados.id]=files[Object.keys(files)[0]]; 
  const props={}, cache={}; let triggers=[];
  function Folder(name){ this.id=nid('fd'); this.name=name; files[this.id]={type:'folder',name,folder:this,parents:[]}; }
  Folder.prototype = { getId(){return this.id}, getName(){return this.name},
    getFoldersByName(n){ const l=Object.values(files).filter(f=>f.type==='folder'&&f.name===n&&f.parents.includes(this.id)).map(f=>f.folder); let i=0; return {hasNext:()=>i<l.length,next:()=>l[i++]}; },
    createFolder(n){ const f=new Folder(n); files[f.id].parents=[this.id]; return f; },
    createFile(a,b,c){ const id=nid('f'); const name=typeof a==='string'?a:a.getName(); const content=typeof a==='string'?b:a._data; files[id]={type:'file',name,content,parents:[this.id],created:new Date()}; return fileObj(id); },
    getFiles(){ const l=Object.keys(files).filter(k=>files[k].parents.includes(this.id)&&files[k].type!=='folder').map(fileObj); let i=0; return {hasNext:()=>i<l.length,next:()=>l[i++]}; } };
  function blob(data,name){ return { _data:data, getName(){return name}, setName(n){name=n;return this}, setContentType(){return this}, getDataAsString(){return String(data)} }; }
  function fileObj(id){ const f=files[id]; if(!f) throw new Error('no file '+id); return {
    getId:()=>id, getName:()=>f.name, getUrl:()=>'https://drive/'+id, getDateCreated:()=>f.created||new Date(),
    moveTo(folder){ f.parents=[folder.getId()]; }, setTrashed(t){ f.trashed=t; f.parents=[]; },
    getParents(){ const l=f.parents.map(p=>files[p].folder); let i=0; return {hasNext:()=>i<l.length,next:()=>l[i++]}; },
    getBlob(){ return blob(f.content,f.name); }, getAs(){ return blob('PDF',f.name); },
    makeCopy(name, folder){ const src=f.ss; const c=new SS(name); c.sheets={}; for(const [k,s] of Object.entries(src.sheets)){ const ns=new Sheet(k); ns.data=JSON.parse(JSON.stringify(s.data),(kk,v)=>v); c.sheets[k]=ns; } files[c.id].parents=[folder.getId()]; files[c.id].created=new Date(Date.now()+(++idn)); return fileObj(c.id); } }; }
  const fetchLog=[]; const mails=[];
  const ctx = {
    console, JSON, Math, Date, Number, String, Object, Array, isNaN, Error, RegExp, encodeURIComponent, parseInt,
    SpreadsheetApp:{ openById(id){ if(opts.openFails&&opts.openFails-->0) throw new Error('svc'); const f=files[id]; if(!f||!f.ss) throw new Error('not found '+id); return f.ss; }, create(n){ return new SS(n); } },
    PropertiesService:{ getScriptProperties:()=>({ getProperty:k=>props[k]??null, setProperty:(k,v)=>{props[k]=String(v)}, deleteProperty:k=>{delete props[k]}, getProperties:()=>Object.assign({},props) }) },
    CacheService:{ getScriptCache:()=>({ get:k=>cache[k]??null, put:(k,v)=>{cache[k]=v}, remove:k=>{delete cache[k]} }) },
    LockService:{ getScriptLock:()=>({ waitLock(){}, tryLock(){return true}, releaseLock(){} }) },
    ContentService:{ MimeType:{JSON:'application/json'}, createTextOutput:(t)=>({ _t:t, _m:null, setMimeType(m){ this._m=m; return this; }, getContent(){ return this._t; } }) },
    Utilities:{ getUuid:()=>crypto.randomUUID(), sleep(){}, formatDate:(d,tz,f)=>{ const p=n=>String(n).padStart(2,'0'); return f.replace('yyyy',d.getFullYear()).replace('MM',p(d.getMonth()+1)).replace('dd',p(d.getDate())).replace('HH',p(d.getHours())).replace('mm',p(d.getMinutes())).replace('ss',p(d.getSeconds())); },
      computeDigest:(a,s)=>Array.from(crypto.createHash(a==='md5'?'md5':'sha256').update(String(s)).digest()).map(b=>b>127?b-256:b), base64Encode:b=>Buffer.from(b.map(x=>x&255)).toString('base64'),
      DigestAlgorithm:{MD5:'md5',SHA_256:'sha256'}, Charset:{UTF_8:'utf8'}, unzip:(b)=>b._files },
    Session:{ getScriptTimeZone:()=>'America/Sao_Paulo' },
    Logger:{ log(){} },
    HtmlService:{},
    MimeType:{PDF:'application/pdf'},
    ScriptApp:{ getProjectTriggers:()=>triggers.map(h=>({getHandlerFunction:()=>h, _h:h})), deleteTrigger:t=>{triggers=triggers.filter(x=>x!==t._h)},
      newTrigger:h=>{ const b={timeBased:()=>b,everyHours:()=>b,everyDays:()=>b,atHour:()=>b,create:()=>{triggers.push(h)}}; return b; }, getOAuthToken:()=>'tok', getService:()=>({getUrl:()=>'https://script.google.com/macros/s/APP/exec'}) },
    MailApp:{ sendEmail(o){ mails.push(o); } },
    DriveApp:{ createFolder:n=>new Folder(n), getFolderById:id=>{ if(!files[id]) throw new Error('x'); return files[id].folder; }, getFileById:fileObj },
    DocumentApp:{ ParagraphHeading:{TITLE:1,HEADING1:2,HEADING2:3,HEADING3:4,NORMAL:5}, ElementType:{PARAGRAPH:'p'},
      create(n){ const id=nid('doc'); const paras=[]; files[id]={type:'doc',name:n,paras,parents:[]};
        const par=t=>{ const o={t, setHeading(){return o}, setItalic(){return o}, setForegroundColor(){return o}, setFontSize(){return o}, editAsText(){return {setBold(){}}}, getType:()=>'p', asParagraph:()=>({getText:()=>t}), removeFromParent(){} }; paras.push(t); return o; };
        return { getId:()=>id, getUrl:()=>'https://doc/'+id, saveAndClose(){}, getBody:()=>({ setMarginLeft(){return this}, setMarginRight(){return this}, appendParagraph:par, appendPageBreak(){}, getChild:()=>null }) }; } },
    CalendarApp:{ getDefaultCalendar:()=>({ createEvent:(t)=>({getId:()=>'ev1',removeAllReminders(){},addPopupReminder(){}}), getEventById:()=>null }) },
    UrlFetchApp:{ fetch(url, o){ fetchLog.push(url); const h=opts.fetch&&opts.fetch(url,o); if(!h) return resp(404,'{}'); return resp(h[0], typeof h[1]==='string'?h[1]:JSON.stringify(h[1]), h[2]); } }
  };
  function resp(code, body, blobFiles){ return { getResponseCode:()=>code, getContentText:()=>body, getBlob:()=>{ let nm='blob'; return { setContentType(){return this}, _files:blobFiles, _data:body, setName(n){nm=n;return this}, getName(){return nm} }; } }; }
  vm.createContext(ctx);
  return { ctx, files, props, cache, dados, fetchLog, mails, load(paths){ for(const p of paths) vm.runInContext(fs.readFileSync(p,'utf8'), ctx, {filename:p}); }, blob };
}
function comoAdmin(W){
  W.ctx.setupApp();
  const codigo=W.props.CODIGO_INSTALACAO;
  const r=W.ctx.configurarAdministradora(codigo,'Grasiele','grasiele@exemplo.com','senhaForte123');
  const token=r.token;
  const G=new Proxy({}, {get:(_,fn)=> typeof fn==='string' && fn.endsWith('_') ? W.ctx[fn] : (...a)=>W.ctx.rpc(token, fn, a)});
  return {G, token};
}
module.exports = { makeWorld, comoAdmin };
