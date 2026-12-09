"use strict";
/* =====================================================================
   FINANÇAS · Extractos bancários: importar (CSV, Excel .xlsx, texto copiado
   do PDF) e conciliar cada linha com um movimento.
   O FNB Moçambique não tem API pública: o extracto exporta-se do Online
   Banking e importa-se aqui. As linhas repetidas são ignoradas.
   ===================================================================== */

/* ---------- leitura de números e datas ---------- */
function lerNum(x){if(x==null)return null;if(typeof x==='number')return isFinite(x)?x:null;
 let s=String(x).trim();if(!s)return null;let neg=false;
 if(/^\(.*\)$/.test(s)){neg=true;s=s.slice(1,-1)}
 if(/(-|\bDB|\bD)$/i.test(s)&&!/^-/.test(s)){neg=true;s=s.replace(/(-|\bDB|\bD)$/i,'')}
 s=s.replace(/\b(CR|C)$/i,'').replace(/[A-Za-z$€\s ]/g,'').replace(/[’']/g,'');
 if(/^-/.test(s)){neg=!neg;s=s.slice(1)}else if(/^\+/.test(s))s=s.slice(1);
 if(!/^[\d.,]+$/.test(s)||!/\d/.test(s))return null;
 const lc=s.lastIndexOf(','),ld=s.lastIndexOf('.');
 if(lc>=0&&ld>=0){if(lc>ld)s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'')}
 else if(lc>=0){s=/,\d{1,2}$/.test(s)&&(s.match(/,/g)||[]).length===1?s.replace(',','.'):s.replace(/,/g,'')}
 else if(ld>=0&&(s.match(/\./g)||[]).length>1)s=s.replace(/\./g,'');
 else if(ld>=0&&/^\d{1,3}\.\d{3}$/.test(s))s=s.replace('.','');
 const v=parseFloat(s);return isNaN(v)?null:(neg?-v:v)}
const MESES_ABR={jan:1,fev:2,feb:2,mar:3,abr:4,apr:4,mai:5,may:5,jun:6,jul:7,ago:8,aug:8,set:9,sep:9,out:10,oct:10,nov:11,dez:12,dec:12};
function lerData(x){if(x==null||x==='')return null;
 if(x instanceof Date&&!isNaN(x))return iso(x);
 if(typeof x==='number'&&x>20000&&x<80000){const d=new Date(Math.round((x-25569)*864e5));return iso(new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()))}
 const s=String(x).trim();let m,y,mo,d;
 if(m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)){y=+m[1];mo=+m[2];d=+m[3]}
 else if(m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/)){d=+m[1];mo=+m[2];y=+m[3]}
 else if(m=s.match(/^(\d{1,2})[\s\-\/.]*([A-Za-zçÇ]{3})[a-zç]*\.?[\s\-\/.]*(\d{2,4})/)){d=+m[1];mo=MESES_ABR[norm(m[2]).slice(0,3)];y=+m[3]}
 else return null;
 if(y<100)y+=2000;if(!mo||mo>12||!d||d>31||y<2000||y>2100)return null;
 const dt=new Date(y,mo-1,d);return dt.getMonth()===mo-1?iso(dt):null}

/* ---------- CSV ---------- */
function lerCSV(t){t=t.replace(/^﻿/,'');const amostra=t.split(/\r?\n/).slice(0,20).join('\n');
 const del=[';','\t',',','|'].map(c=>[c,(amostra.match(new RegExp(c==='|'?'\\|':c,'g'))||[]).length]).sort((a,b)=>b[1]-a[1])[0][0];
 const rows=[];let row=[],cel='',q=false;
 for(let i=0;i<t.length;i++){const ch=t[i];
  if(q){if(ch==='"'){if(t[i+1]==='"'){cel+='"';i++}else q=false}else cel+=ch;continue}
  if(ch==='"')q=true;else if(ch===del){row.push(cel);cel=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&t[i+1]==='\n')i++;row.push(cel);rows.push(row);row=[];cel=''}else cel+=ch}
 if(cel||row.length){row.push(cel);rows.push(row)}
 return rows.map(r=>r.map(c=>c.trim())).filter(r=>r.some(c=>c!==''))}

/* ---------- Excel .xlsx (leitor mínimo, sem bibliotecas externas) ---------- */
async function lerXLSX(buf){const u=new Uint8Array(buf),dv=new DataView(buf);
 let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('O ficheiro não é um Excel .xlsx válido. Grave-o como CSV e importe de novo.');
 const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const files={};
 for(let i=0;i<n;i++){const met=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),fl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
  const nome=new TextDecoder().decode(u.subarray(p+46,p+46+fl));files[nome]={met,csz,off};p+=46+fl+xl+cl}
 const ler=async nome=>{const f=files[nome];if(!f)return null;const lo=f.off,ini=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),dados=u.subarray(ini,ini+f.csz);
  if(f.met===0)return new TextDecoder().decode(dados);
  const ds=new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(ds).text()};
 const X=s=>new DOMParser().parseFromString(s,'application/xml');
 const ss=[];const sx=await ler('xl/sharedStrings.xml');if(sx)X(sx).querySelectorAll('si').forEach(si=>ss.push([...si.getElementsByTagName('t')].map(t=>t.textContent).join('')));
 const st=await ler('xl/styles.xml'),datas=new Set();
 if(st){const sd=X(st),cf=[...sd.querySelectorAll('numFmt')].reduce((o,f)=>(o[f.getAttribute('numFmtId')]=f.getAttribute('formatCode'),o),{});
  [...(sd.querySelector('cellXfs')||{children:[]}).children].forEach((xf,i)=>{const id=+xf.getAttribute('numFmtId');if((id>=14&&id<=22)||(id>=45&&id<=47)||(cf[id]&&/[dy]/i.test(cf[id].replace(/"[^"]*"/g,''))))datas.add(i)})}
 let folha='xl/worksheets/sheet1.xml';if(!files[folha])folha=Object.keys(files).filter(k=>/^xl\/worksheets\/.*\.xml$/.test(k)).sort()[0];
 const ws=await ler(folha);if(!ws)throw new Error('Não encontrei nenhuma folha no ficheiro.');
 const col=r=>{let c=0;for(const ch of r.replace(/\d+/g,''))c=c*26+ch.charCodeAt(0)-64;return c-1};
 const rows=[];X(ws).querySelectorAll('sheetData row').forEach(r=>{const a=[];r.querySelectorAll('c').forEach(c=>{const t=c.getAttribute('t'),s=+c.getAttribute('s'),v=c.querySelector('v'),is=c.querySelector('is');
  let val=v?v.textContent:is?[...is.getElementsByTagName('t')].map(x=>x.textContent).join(''):'';
  if(t==='s')val=ss[+val]||'';else if(t!=='str'&&t!=='inlineStr'&&t!=='b'&&val!==''&&!isNaN(+val)){val=+val;if(datas.has(s))val=lerData(val)}
  a[col(c.getAttribute('r')||'A')]=val});rows.push([...a].map(x=>x==null?'':x))});
 return rows.filter(r=>r.some(c=>c!==''))}

/* ---------- detectar colunas ---------- */
const PAPEIS_COL=[['data','Data'],['desc','Descrição'],['valor','Valor (com sinal)'],['debito','Débito / saída'],['credito','Crédito / entrada'],['saldo','Saldo'],['ref','Referência']];
const PISTAS={data:/^(data|date|dt)\b|data.*(mov|opera|valor|lan)|value date|trans.*date|posting/i,desc:/descri|narra|detalhe|hist[oó]rico|movimento|transac|particular|details|memo|refer[eê]ncia do mov/i,
 debito:/d[eé]bito|debit|sa[ií]da|withdraw|levant|paid out/i,credito:/cr[eé]dito|credit|entrada|dep[oó]sito|paid in/i,valor:/^(valor|montante|amount|import[aâ]ncia|quantia)/i,saldo:/saldo|balance/i,ref:/^ref|documento|cheque|n\.?º/i};
function detectar(rows){let hi=-1,best=0;
 for(let i=0;i<Math.min(rows.length,40);i++){const r=rows[i];let n=0;Object.values(PISTAS).forEach(rx=>{if(r.some(c=>typeof c==='string'&&rx.test(c.trim())))n++});if(n>best){best=n;hi=i}}
 const map={};if(hi>=0&&best>=2){const h=rows[hi].map(c=>String(c||'').trim());
  ['saldo','debito','credito','data','valor','ref','desc'].forEach(k=>{const i=h.findIndex((c,j)=>PISTAS[k].test(c)&&!Object.values(map).includes(j));if(i>=0)map[k]=i})}
 const corpo=rows.slice(hi+1);
 if(map.data==null){const nc=Math.max(...corpo.slice(0,30).map(r=>r.length),0);for(let j=0;j<nc;j++){if(corpo.slice(0,20).filter(r=>lerData(r[j])).length>=Math.min(5,corpo.length*0.6)){map.data=j;break}}}
 if(map.desc==null){const nc=Math.max(...corpo.slice(0,30).map(r=>r.length),0);let bl=0;for(let j=0;j<nc;j++){if(j===map.data)continue;const L=sum(corpo.slice(0,20),r=>typeof r[j]==='string'&&lerNum(r[j])==null?r[j].length:0);if(L>bl){bl=L;map.desc=j}}}
 if(map.valor==null&&map.debito==null&&map.credito==null){const nc=Math.max(...corpo.slice(0,30).map(r=>r.length),0),nums=[];for(let j=0;j<nc;j++){if(j===map.data||j===map.desc)continue;if(corpo.slice(0,20).filter(r=>lerNum(r[j])!=null).length>=Math.min(3,corpo.length*0.5))nums.push(j)}
  if(nums.length>=2){map.valor=nums[nums.length-2];if(map.saldo==null)map.saldo=nums[nums.length-1]}else if(nums.length)map.valor=nums[0]}
 return{hi,map}}
function extLinhas(rows,hi,map,inv){const out=[];rows.slice(hi+1).forEach(r=>{const data=lerData(r[map.data]);if(!data)return;
  let v=null;if(map.valor!=null)v=lerNum(r[map.valor]);
  if(map.debito!=null||map.credito!=null){const d=map.debito!=null?lerNum(r[map.debito]):null,c=map.credito!=null?lerNum(r[map.credito]):null;if(d!=null||c!=null)v=r2(Math.abs(c||0)-Math.abs(d||0))}
  if(v==null||Math.abs(v)<0.005)return;if(inv)v=-v;
  out.push({data,descricao:String(r[map.desc]??'').replace(/\s+/g,' ').trim(),valor:r2(v),saldo:map.saldo!=null?lerNum(r[map.saldo]):null,referencia:map.ref!=null?String(r[map.ref]??'').trim():''})});
 return out}

/* ---------- texto copiado de um PDF ---------- */
function lerTextoPDF(t){const out=[];let ant=null;
 t.split(/\r?\n/).forEach(l=>{l=l.replace(/\s+/g,' ').trim();const dm=l.match(/^(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[ \-][A-Za-z]{3}[ \-]\d{2,4})\s+(.*)$/);
  if(!dm){if(out.length&&l&&!/saldo|balance|p[aá]gina|page/i.test(l)&&!/\d[\d.,]*\d$/.test(l))out[out.length-1].descricao+=' '+l;return}
  const data=lerData(dm[1]);if(!data)return;let rest=dm[2].replace(/^(\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4})\s+/,'');
  const nums=[];let m;const rx=/(-?\(?\d{1,3}(?:[ .,]\d{3})*(?:[.,]\d{2})\)?-?|-?\d+[.,]\d{2}-?)\s*(?:CR|DB|D|C)?\s*$/i;
  while(nums.length<3&&(m=rest.match(rx))){const v=lerNum(m[0]);if(v==null)break;nums.unshift(v);rest=rest.slice(0,m.index).trim()}
  if(!nums.length)return;let valor=nums.length>=2?nums[nums.length-2]:nums[0],saldo=nums.length>=2?nums[nums.length-1]:null;
  if(saldo!=null&&ant!=null){const dlt=r2(saldo-ant);if(Math.abs(Math.abs(dlt)-Math.abs(valor))<0.01)valor=dlt}
  else if(/d[eé]bito|levant|pagamento|comiss|transf.*para|compra|pos\b|taxa/i.test(rest)&&valor>0)valor=-valor;
  if(saldo!=null)ant=saldo;out.push({data,descricao:rest,valor:r2(valor),saldo,referencia:''})});
 return out}

/* ---------- importar (janela) ---------- */
let IMP=null;
function impForm(){const cs=db.fcontas.filter(c=>c.activa);IMP={conta:F.feC||(cs.find(c=>c.padrao)||cs.find(c=>c.tipo==='Banco')||cs[0]||{}).id,rows:null,hi:-1,map:{},inv:false,modo:'tabela',linhas:[]};
 modal('Importar extracto',`<div class="fg"><div class="w2"><label for="ic">Conta</label><select id="ic" data-imp="conta">${contasOpt(IMP.conta)}</select></div>
 <div class="w2"><label for="if">Ficheiro do banco (CSV, Excel .xlsx ou TXT)</label><input id="if" type="file" accept=".csv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-imp="file"></div>
 <div class="w"><label for="it">… ou cole aqui o texto do extracto (copiado do PDF ou do Online Banking)</label><textarea id="it" rows="5" placeholder="05/11/2026  TRF RECEBIDA FAMILYSEARCH   19 200,00   45 310,50"></textarea><button type="button" class="btn g sm" data-act="impTexto" style="margin-top:8px">Ler texto colado</button></div></div>
 <div id="impPrev"></div>
 <details class="w hint" style="margin-top:12px"><summary>Como tirar o extracto do FNB</summary><ol><li>Entre no Online Banking do FNB (empresas) ou na app FNB ON.</li><li>Conta → Movimentos / Extracto → escolha as datas (desde a data do saldo inicial).</li><li>Exporte em <b>CSV</b> ou <b>Excel</b>. Se só houver PDF: abra o PDF, seleccione as linhas dos movimentos, copie e cole na caixa acima.</li><li>Pode importar o mesmo período várias vezes: as linhas que já existem são ignoradas.</li></ol></details>`,true)}
function impPrev(){const box=$('#impPrev');if(!box||!IMP)return;
 if(IMP.modo==='tabela'&&IMP.rows){IMP.linhas=extLinhas(IMP.rows,IMP.hi,IMP.map,IMP.inv)}
 const L=IMP.linhas,e=sum(L.filter(x=>x.valor>0),x=>x.valor),s=sum(L.filter(x=>x.valor<0),x=>-x.valor),nc=IMP.rows?Math.max(...IMP.rows.slice(Math.max(0,IMP.hi),IMP.hi+30).map(r=>r.length)):0;
 const hdr=IMP.rows&&IMP.hi>=0?IMP.rows[IMP.hi]:[];
 const colOpt=k=>`<option value="">—</option>`+Array.from({length:nc},(_,j)=>`<option value="${j}" ${IMP.map[k]===j?'selected':''}>${esc(String(hdr[j]||'Coluna '+(j+1)).slice(0,28))}</option>`).join('');
 box.innerHTML=(IMP.modo==='tabela'&&IMP.rows?`<div class="card" style="margin-top:14px"><div class="ch"><h2>Colunas</h2><label class="ck"><input type="checkbox" data-imp="inv" ${IMP.inv?'checked':''}> Inverter sinais (saídas aparecem positivas)</label></div><div class="fg">${PAPEIS_COL.map(([k,l])=>`<div><label>${l}</label><select data-imp="col" data-k="${k}">${colOpt(k)}</select></div>`).join('')}
  <div><label>Cabeçalho na linha</label><input type="number" min="0" max="${IMP.rows.length}" value="${IMP.hi+1}" data-imp="hi"></div></div></div>`:'')+
 (L.length?`<div class="kpis sm" style="margin-top:12px">${kpi('Linhas lidas',L.length,fd(L.reduce((a,x)=>x.data<a?x.data:a,'9999'))+' a '+fd(L.reduce((a,x)=>x.data>a?x.data:a,'0')))}${kpi('Entradas',num(e),'','ok')}${kpi('Saídas',num(s))}</div>
  <div class="tw" style="max-height:330px;overflow:auto"><table><thead><tr><th>Data</th><th>Descrição</th><th class="n">Valor</th><th class="n">Saldo</th>${IMP.modo==='texto'?'<th></th>':''}</tr></thead><tbody>${L.slice(0,200).map((x,i)=>`<tr><td>${fd(x.data)}</td><td>${esc(x.descricao)}</td><td class="n ${x.valor<0?'red':'ok'}">${num(x.valor)}</td><td class="n mut">${x.saldo!=null?num(x.saldo):''}</td>${IMP.modo==='texto'?`<td><button type="button" class="lk" data-act="impSinal" data-id="${i}">±</button></td>`:''}</tr>`).join('')}</tbody></table></div>
  ${L.length>200?`<p class="hint">A mostrar 200 de ${L.length}.</p>`:''}<p class="hint">Confirme que as entradas estão a verde e as saídas a vermelho.${IMP.modo==='texto'?' No texto do PDF, o sinal deduz-se pela variação do saldo; corrija com ± se for preciso.':''}</p>
  <div class="acts" style="margin-top:12px"><button type="button" class="btn" data-act="impOk">Importar ${L.length} linhas</button><button type="button" class="btn g" data-act="close">Cancelar</button></div>`:
  (IMP.rows||IMP.modo==='texto'?'<p class="empty" style="margin-top:12px">Não consegui ler movimentos. Indique as colunas da data e do valor.</p>':''))}
document.addEventListener('change',async e=>{const t=e.target,k=t.dataset&&t.dataset.imp;if(!k||!IMP)return;
 if(k==='conta'){IMP.conta=t.value;return}
 if(k==='inv'){IMP.inv=t.checked;impPrev();return}
 if(k==='col'){IMP.map[t.dataset.k]=t.value===''?undefined:+t.value;impPrev();return}
 if(k==='hi'){IMP.hi=Math.max(-1,(+t.value||0)-1);impPrev();return}
 if(k==='file'){const f=t.files[0];if(!f)return;try{let rows;
   if(/\.xlsx$/i.test(f.name))rows=await lerXLSX(await f.arrayBuffer());
   else if(/\.xls$/i.test(f.name))throw new Error('O formato .xls antigo não é suportado. No Excel: Ficheiro → Guardar como → CSV ou .xlsx.');
   else{let tx=await f.text();if(/�/.test(tx)){const b=await f.arrayBuffer();tx=new TextDecoder('windows-1252').decode(b)}
    const ls=tx.split(/\r?\n/).filter(Boolean);if(ls.length&&ls.slice(0,10).every(l=>!/[;\t,|]/.test(l))){IMP.modo='texto';IMP.rows=null;IMP.linhas=lerTextoPDF(tx);impPrev();return}rows=lerCSV(tx)}
   IMP.modo='tabela';IMP.rows=rows;const d=detectar(rows);IMP.hi=d.hi;IMP.map=d.map;impPrev()}catch(err){toast(errMsg(err),1)}}});
Object.assign(ACT,{
 feImp:()=>{if(can())impForm()},
 impTexto:()=>{const tx=($('#it')||{}).value||'';if(!tx.trim())return toast('Cole primeiro o texto.',1);
  const ls=tx.split(/\r?\n/).filter(l=>l.trim());const tab=ls.slice(0,15).filter(l=>/\t|;/.test(l)).length>=Math.min(5,ls.length*0.6);
  if(tab){IMP.modo='tabela';IMP.rows=lerCSV(tx);const d=detectar(IMP.rows);IMP.hi=d.hi;IMP.map=d.map}else{IMP.modo='texto';IMP.rows=null;IMP.linhas=lerTextoPDF(tx)}impPrev()},
 impSinal:i=>{const x=IMP.linhas[+i];if(x){x.valor=-x.valor;impPrev()}},
 impOk:()=>{const L=IMP.linhas,conta=IMP.conta;if(!conta)return toast('Escolha a conta.',1);if(!L.length)return;
  run(async()=>{const vistos=new Map(),out=[];
   for(const x of L){const base=[x.data,x.valor.toFixed(2),norm(x.descricao).replace(/\s+/g,' '),x.saldo!=null?x.saldo.toFixed(2):''].join('|'),n=(vistos.get(base)||0)+1;vistos.set(base,n);
    out.push({...x,hash:await sha(base+'|'+n)})}
   let tot={importadas:0,repetidas:0};for(let i=0;i<out.length;i+=1000){const r=await rpc('fin_importar_extracto',{p_conta:conta,p_linhas:out.slice(i,i+1000)});tot.importadas+=r.importadas;tot.repetidas+=r.repetidas}
   await refetchTable('fext');closeModal();F.feC=conta;F.feS='tratar';const lig=await autoLigar(conta,true);
   toast(`${tot.importadas} linhas novas${tot.repetidas?' · '+tot.repetidas+' já existiam':''}${lig?' · '+lig+' ligadas automaticamente':''}.`);go('financas/extractos')})},
 feAuto:()=>run(async()=>{const n=await autoLigar(F.feC);toast(n?n+' linhas ligadas a movimentos.':'Nenhuma ligação segura encontrada. Trate as linhas uma a uma.')}),
 feS:k=>{F.feS=k;render()},
 feLigar:x=>{const[l,m]=x.split(':');run(async()=>{await rpc('fin_ligar_extracto',{p_linha:l,p_mov:m});await refetchTable('fext')},'Ligado.')},
 feDesligar:l=>run(async()=>{await rpc('fin_ligar_extracto',{p_linha:l,p_mov:null});await refetchTable('fext')},'Desligado.'),
 feIgnorar:l=>run(async()=>{await upd('fext',l,{ignorado:true})}),
 feRepor:l=>run(async()=>{await upd('fext',l,{ignorado:false})}),
 feCriar:l=>{const e=db.fext.find(x=>x.id===l);if(!e)return;const g=adivinhar(e);
  movForm(null,{tipo:e.valor>0?'entrada':'saida',data:e.data,contaId:e.contaId,valor:Math.abs(e.valor),descricao:e.descricao.slice(0,200),categoriaId:g.cat,suporte:g.sup,docNumero:e.referencia,extId:e.id})},
 feTransf:l=>{const e=db.fext.find(x=>x.id===l);if(!e)return;
  movForm(null,{tipo:'transferencia',data:e.data,contaId:e.valor<0?e.contaId:'',contaDestinoId:e.valor>0?e.contaId:'',valor:Math.abs(e.valor),descricao:e.descricao.slice(0,200),suporte:'bancario',extId:e.id})},
 feFact:x=>{const[l,d]=x.split(':');F.feC=(db.fext.find(y=>y.id===l)||{}).contaId||F.feC;ACT.pagar(d)},
 feComissoes:()=>{const l=extPorTratar().filter(e=>e.contaId===F.feC&&e.valor<0&&['S35','S36'].includes(adivinhar(e).cod));if(!l.length)return toast('Não há comissões nem selos por tratar.');
  confirmBox('Registar comissões bancárias',`Vão ser criadas <b>${l.length}</b> despesas (total ${mt(sum(l,e=>-e.valor))}) com o próprio extracto como documento.`,'Registar',()=>{closeModal();run(async()=>{for(const e of l){const g=adivinhar(e);const m=await ins('fmov',{tipo:'saida',data:e.data,contaId:e.contaId,valor:-e.valor,cambio:cambioConta(fconta(e.contaId)),categoriaId:g.cat,descricao:e.descricao.slice(0,200),entidade:(fconta(e.contaId)||{}).banco||'Banco',suporte:'bancario'});await rpc('fin_ligar_extracto',{p_linha:e.id,p_mov:m.id})}await refetchTable('fext')},l.length+' despesas registadas.')})}});
async function sha(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,40)}

/* ---------- sugestões e ligação automática ---------- */
const REGRAS=[[/comiss|commission|manuten[cç][aã]o de conta|taxa (de )?(servi|transf|manut|levant)|\bfee\b|charges?\b|tarifa|custo.*(transf|sms)|anuidade|sms banking/i,'S35','bancario'],[/\bselo\b|stamp|imp\.? ?selo/i,'S36','bancario'],
 [/juros? credor|juro (recebido|credor)|interest (paid|credit)/i,'E03','bancario'],[/juros? de mora|juros? devedor/i,'S45','fiscal'],[/\binss\b|seguran[cç]a social/i,'S02','fiscal'],[/\biva\b/i,'S41','fiscal'],[/irpc|ispc|pagamento por conta/i,'S42','fiscal'],[/irps/i,'S03','fiscal'],
 [/sal[aá]rio|vencimento|ordenado/i,'S01','proprio'],[/\bedm\b|electricidade|energia|credelec/i,'S11','pendente'],[/fipag|[aá]guas? de/i,'S11','pendente'],[/vodacom|movitel|tmcel|internet|recarga|tv ?cabo|starlink/i,'S12','pendente'],
 [/combust|galp|petromoc|puma energy|totalenergies|engen|bomba/i,'S21','pendente'],[/google|amazon web|\baws\b|microsoft|github|hostinger|namecheap|godaddy|dom[ií]nio|cloud|openai|anthropic|zoom|canva/i,'S13','pendente'],[/renda|arrendamento/i,'S10','pendente']];
function adivinhar(e){const d=e.descricao||'';for(const[rx,cod,sup]of REGRAS){if(rx.test(d)){const c=fcatCod(cod);if(c&&c.tipo===(e.valor>0?'entrada':'saida'))return{cat:c.id,cod,sup}}}
 return{cat:null,cod:'',sup:e.valor>0?'bancario':'pendente'}}
function candidatos(e,usados){return db.fmov.filter(m=>{if(!mAct(m)||usados.has(m.id))return false;
  if(e.valor>0){if(!((m.tipo==='entrada'&&m.contaId===e.contaId)||(m.tipo==='transferencia'&&m.contaDestinoId===e.contaId)))return false}
  else if(!((m.tipo==='saida'||m.tipo==='transferencia')&&m.contaId===e.contaId))return false;
  const v=m.tipo==='transferencia'&&m.contaDestinoId===e.contaId?(m.valorDestino||m.valor):m.valor;return Math.abs(v-Math.abs(e.valor))<0.01&&Math.abs(diff(m.data,e.data))<=10})
 .sort((a,b)=>Math.abs(diff(a.data,e.data))-Math.abs(diff(b.data,e.data)))}
const usadosNaConta=c=>new Set(db.fext.filter(x=>x.contaId===c&&x.movimentoId).map(x=>x.movimentoId));
async function autoLigar(conta,silencioso){const ls=extPorTratar().filter(e=>!conta||e.contaId===conta).sort((a,b)=>a.data.localeCompare(b.data));let n=0;const usados=new Map();
 const pares=[];for(const e of ls){if(!usados.has(e.contaId))usados.set(e.contaId,usadosNaConta(e.contaId));const u=usados.get(e.contaId),c=candidatos(e,u);
  if(c.length===1||(c.length>1&&diff(c[0].data,e.data)===0&&diff(c[1].data,e.data)!==0)){const m=c[0];
   if(ls.filter(o=>o!==e&&o.contaId===e.contaId&&Math.abs(Math.abs(o.valor)-Math.abs(e.valor))<0.01&&Math.sign(o.valor)===Math.sign(e.valor)&&Math.abs(diff(o.data,m.data))<=Math.abs(diff(e.data,m.data))).length)continue;
   u.add(m.id);pares.push([e.id,m.id])}}
 for(const[l,m]of pares){try{await rpc('fin_ligar_extracto',{p_linha:l,p_mov:m});n++}catch(err){if(!silencioso)console.warn(err)}}
 if(pares.length)await refetchTable('fext');return n}

/* ---------- ecrã ---------- */
FV.extractos=()=>{const cs=db.fcontas.filter(c=>c.activa);if(!F.feC||!fconta(F.feC))F.feC=(cs.find(c=>c.padrao)||cs.find(c=>c.tipo==='Banco')||cs[0]||{}).id||'';const c=fconta(F.feC);
 const all=db.fext.filter(e=>e.contaId===F.feC),q=norm(F.feQ),S=F.feS;
 const st={tratar:e=>!e.movimentoId&&!e.ignorado,ligadas:e=>!!e.movimentoId,ignoradas:e=>e.ignorado&&!e.movimentoId,todas:()=>true};
 let l=all.filter(st[S]||st.tratar);if(q)l=l.filter(e=>norm(e.descricao+' '+e.referencia+' '+num(e.valor)).includes(q));l.sort((a,b)=>b.data.localeCompare(a.data));
 const ult=all.filter(e=>e.saldo!=null).sort((a,b)=>b.data.localeCompare(a.data)||String(b.criado).localeCompare(String(a.criado)))[0],sist=ult&&c?saldoConta(c,ult.data):0;
 const usados=usadosNaConta(F.feC),abertas=db.docs.filter(d=>(d.tipo==='FT'||d.tipo==='ND')&&saldo(d)>0.004);
 const ncom=extPorTratar().filter(e=>e.contaId===F.feC&&e.valor<0&&['S35','S36'].includes(adivinhar(e).cod)).length;
 return head('Extractos e banco',c?esc(c.nome)+(c.nib?' · NIB '+esc(c.nib):''):'Crie primeiro uma conta.',can()?`<button class="btn" data-act="feImp">Importar extracto</button>${all.some(st.tratar)?'<button class="btn g" data-act="feAuto">Ligar automaticamente</button>':''}${ncom?`<button class="btn g" data-act="feComissoes">Registar ${ncom} comissões</button>`:''}`:'')+ftabs('extractos')+
 `<div class="filters"><select data-ff="feC" aria-label="Conta">${contasOpt(F.feC)}</select><input id="qExt" type="search" placeholder="Procurar no extracto…" value="${esc(F.feQ)}"></div>`+
 (all.length?`<div class="kpis">${kpi('Linhas importadas',all.length,all.length?fd(all.reduce((a,e)=>e.data<a?e.data:a,'9999'))+' a '+fd(all.reduce((a,e)=>e.data>a?e.data:a,'0')):'')}${kpi('Por conciliar',all.filter(st.tratar).length,'',all.some(st.tratar)?'bad':'ok')}${ult?kpi('Saldo no banco a '+fd(ult.data),money(ult.saldo,c.moeda),'no sistema: '+money(sist,c.moeda),Math.abs(ult.saldo-sist)>0.5?'bad':'ok'):''}</div>`+
  (ult&&Math.abs(ult.saldo-sist)>0.5?`<div class="note"><span>O saldo do sistema difere do banco em <b>${money(ult.saldo-sist,c.moeda)}</b>. Causas habituais: saldo inicial errado, linhas por conciliar, ou movimentos registados na conta errada.</span></div>`:''):'')+
 chips('feS',S,[['tratar','Por tratar',all.filter(st.tratar).length],['ligadas','Conciliadas',all.filter(st.ligadas).length],['ignoradas','Ignoradas',all.filter(st.ignoradas).length],['todas','Todas']])+
 tbl([['Data'],['Descrição no banco'],['Valor','n'],['Saldo','n'],['Conciliação']],l.slice(0,400).map(e=>{let acc='';
  if(e.movimentoId){const m=db.fmov.find(x=>x.id===e.movimentoId);acc=m?`<button class="lk" data-act="fmVer" data-id="${m.id}">${esc(m.descricao||m.entidade||'movimento')}</button> ${m.tipo!=='transferencia'?supTag(m):''}${can()?` · <button class="lk mut" data-act="feDesligar" data-id="${e.id}">desligar</button>`:''}`:'<span class="mut">movimento não visível</span>'}
  else if(e.ignorado)acc=`<span class="mut">Ignorada</span>${can()?` · <button class="lk" data-act="feRepor" data-id="${e.id}">repor</button>`:''}`;
  else if(can()){const cand=candidatos(e,usados).slice(0,2),ft=e.valor>0?abertas.filter(d=>Math.abs(emMT(d,saldo(d))-e.valor)<1).slice(0,2):[],g=adivinhar(e);
   acc=`<div class="acts">${cand.map(m=>`<button class="btn sm" data-act="feLigar" data-id="${e.id}:${m.id}" title="${esc(m.descricao)}">Ligar a ${esc((m.descricao||m.entidade||'').slice(0,28))} · ${fd(m.data)}</button>`).join('')}
    ${ft.map(d=>`<button class="btn sm" data-act="feFact" data-id="${e.id}:${d.id}">Pagamento da ${esc(d.numero)} (${esc(cliNome(d))})</button>`).join('')}
    <button class="btn ${cand.length||ft.length?'g':''} sm" data-act="feCriar" data-id="${e.id}">${e.valor>0?'Registar entrada':'Registar despesa'}${g.cod?' · '+esc((fcat(g.cat)||{}).nome||'').split(' ')[0].toLowerCase():''}</button>
    <button class="btn g sm" data-act="feTransf" data-id="${e.id}" title="Entre contas da ECOAI">↔</button><button class="btn g sm" data-act="feIgnorar" data-id="${e.id}" title="Não é movimento da empresa ou já está noutro lado">Ignorar</button></div>`+
    (e.valor>0&&!cand.length&&!ft.length?'<div class="hint">Se é pagamento de um cliente, emita o recibo ou a factura-recibo: a entrada é criada sozinha e liga-se aqui.</div>':'')}
  return`<tr><td>${fd(e.data)}</td><td>${esc(e.descricao)}${e.referencia?`<div class="mut sm">Ref. ${esc(e.referencia)}</div>`:''}</td><td class="n"><b class="${e.valor<0?'':'ok'}">${money(e.valor,c?c.moeda:'MZN')}</b></td><td class="n mut">${e.saldo!=null?num(e.saldo):''}</td><td>${acc}</td></tr>`}),
  all.length?(S==='tratar'?'Tudo conciliado nesta conta. 🎉':'Nada para mostrar.'):'Ainda não importou nenhum extracto desta conta.')+
 (!all.length?card('Ligação ao banco',`<p style="margin-top:0">O FNB Moçambique não oferece uma ligação aberta (API) para sistemas como este. O caminho mais fiável é <b>importar o extracto</b> uma vez por semana ou por mês:</p><ol><li>Exporte o extracto do Online Banking (CSV ou Excel; ou copie o texto do PDF).</li><li>Carregue em <b>Importar extracto</b>: as linhas repetidas são ignoradas.</li><li>O sistema liga sozinho as linhas aos recibos e despesas já registados; o resto trata-se aqui, linha a linha.</li></ol><p class="hint">Para o futuro: pergunte ao gestor de conta do FNB pelo serviço “Host to Host” para empresas. Se o disponibilizarem, a importação pode passar a ser automática.</p>`):'')};
