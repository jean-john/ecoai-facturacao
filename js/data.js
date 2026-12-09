"use strict";
/* ---------- definições por defeito ---------- */
function blankCfg(){return{nome:'ECOAI SOLUTIONS, SU, SA',nuit:'',nuel:'105039425',morada:'Bairro de Jogo, Vila de Morrumbene',cidade:'Morrumbene, Inhambane — Moçambique',
 tel:'+258 84 381 3137',email:'ecoaisolutionssusa@gmail.com',site:'',responsavel:'',ivaPadrao:16,validadeDias:30,prazoDias:15,sessaoMin:30,
 cambios:{USD:64,EUR:70,ZAR:3.5},bancos:[],termosCT:'',termosPF:'',termosFT:'',rodape:''}}
let db={cfg:blankCfg(),users:[],clientes:[],artigos:[],docs:[],linhas:[],avencas:[],num:[]};

/* ---------- ligação ao Supabase ---------- */
const CONF=window.ECOAI_CONFIG||{};
const INIT_HASH=location.hash;
const KEY_OK=CONF.supabaseUrl&&CONF.supabaseAnonKey&&!/COLE_AQUI/.test(CONF.supabaseUrl+CONF.supabaseAnonKey)&&!/^sb_secret_|service_role/.test(CONF.supabaseAnonKey);
const sb=(window.supabase&&KEY_OK)?window.supabase.createClient(CONF.supabaseUrl,CONF.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;

// chave na app → [tabela, campos numéricos, ordem]
const TB={
 users:['perfis',[],['criado',true]],
 clientes:['clientes',[],['nome',true]],
 artigos:['artigos',['preco','iva'],['codigo',true]],
 docs:['documentos',['subtotal','descontos','iva','retencaoPct','retencao','total','cambio','ano','seq'],['criado',true]],
 linhas:['documento_linhas',['ordem','quantidade','preco','descontoPct','ivaPct','bruto','desconto','base','iva','total'],['ordem',true]],
 avencas:['avencas',['prazo','cambio','retencaoPct'],['proxima',true]],
 num:['numeracao',['ano','ultimo'],['tipo',true]]};
const KEY=Object.fromEntries(Object.entries(TB).map(([k,v])=>[v[0],k]));
function fromRow(k,r){const o={};for(const c in r)o[camel(c)]=r[c];TB[k][1].forEach(n=>{if(o[n]!=null)o[n]=+o[n]});return o}
function toRow(o){const r={};for(const a in o){if(o[a]===undefined||['id','criado','por'].includes(a))continue;r[snake(a)]=o[a]}return r}
const ident=(k,o)=>k==='num'?o.tipo+'-'+o.ano:o.id;
function upsertLocal(k,o){const id=ident(k,o),i=db[k].findIndex(x=>ident(k,x)===id);if(i>=0)db[k][i]=o;else db[k].push(o)}
async function fetchAll(table,order,asc){let out=[],from=0;const step=1000;
 for(;;){const {data,error}=await sb.from(table).select('*').order(order,{ascending:asc}).range(from,from+step-1);if(error)throw error;out=out.concat(data);if(data.length<step)break;from+=step}
 return out}
async function loadAll(){
 const ks=Object.keys(TB),res=await Promise.all(ks.map(k=>fetchAll(TB[k][0],TB[k][2][0],TB[k][2][1]).catch(e=>{if(OPCIONAL.has(k)&&tabelaEmFalta(e)){OPCIONAL_FALTA.add(k);return[]}throw e})));
 ks.forEach((k,i)=>db[k]=res[i].map(r=>fromRow(k,r)));
 const {data:c,error}=await sb.from('config').select('dados').eq('id',1).maybeSingle();if(error)throw error;
 db.cfg={...blankCfg(),...(c&&c.dados||{})};TODAY=iso(new Date());resetIdx();LAST_SYNC=Date.now()}
let LAST_SYNC=0;
// tabelas de módulos opcionais (ex.: Finanças): se o SQL do módulo ainda não foi corrido, a app continua a funcionar
const OPCIONAL=new Set(),OPCIONAL_FALTA=new Set();
const tabelaEmFalta=e=>/PGRST205|42P01|does not exist|Could not find the table/i.test(String(e&&(e.code||'')+' '+(e.message||'')));

const errMsg=e=>{const m=String(e&&(e.message||e.error_description||e.msg)||e),code=String(e&&e.code||'');
 if(code==='weak_password'||/weak|easy to guess|pwned|leaked/i.test(m))return'O Supabase recusou esta palavra-passe por ser fraca ou já ter aparecido em fugas de dados. Escolha outra, mais longa e única. ('+m+')';
 if(code==='same_password'||/different from the old/i.test(m))return'A nova palavra-passe tem de ser diferente da anterior.';
 if(/should contain at least one character/i.test(m))return'A palavra-passe tem de ter minúsculas, maiúsculas, números e símbolos, conforme as regras definidas no Supabase. ('+m+')';
 if(/at least (\d+) char/i.test(m))return'A palavra-passe tem de ter pelo menos '+m.match(/at least (\d+)/i)[1]+' caracteres (regra definida no Supabase).';
 if(/session.*missing|Auth session missing|expired|invalid.*(link|token)|otp_expired/i.test(m))return'O link expirou ou já foi usado. Peça um novo em "Esqueci-me da palavra-passe" e abra-o logo, no mesmo navegador.';
 if(/row-level security|permission denied|42501/i.test(m))return'Sem permissão para esta acção.';
 if(/Failed to fetch|NetworkError|Load failed|network/i.test(m))return'Sem ligação à internet. Tente de novo quando a ligação voltar.';
 if(/foreign key|violates.*restrict/i.test(m))return'Não é possível: existem documentos ligados a este registo. Pode desactivá-lo em vez de o apagar.';
 if(/Invalid login credentials/i.test(m))return'Email ou palavra-passe incorrectos.';
 if(/Email not confirmed/i.test(m))return'Confirme primeiro o seu email (veja a caixa de entrada).';
 if(/already registered|already been registered/i.test(m))return'Já existe uma conta com este email.';
 if(/rate limit|too many/i.test(m))return'Demasiadas tentativas. Espere um pouco e tente de novo.';
 if(/Invalid TOTP|invalid.*code/i.test(m))return'Código de verificação incorrecto ou expirado.';
 if(/clientes_nuit_check/i.test(m))return'O NUIT tem um formato inválido.';
 if(/duplicate key/i.test(m))return'Este registo já existe.';
 return m.replace(/^Error:\s*/,'')};
async function ins(k,o){const {data,error}=await sb.from(TB[k][0]).insert(toRow(o)).select().single();if(error)throw error;const r=fromRow(k,data);upsertLocal(k,r);resetIdx();return r}
async function upd(k,id,o){const {data,error}=await sb.from(TB[k][0]).update(toRow(o)).eq('id',id).select().single();if(error)throw error;const r=fromRow(k,data);upsertLocal(k,r);resetIdx();return r}
async function del(k,id){const {error}=await sb.from(TB[k][0]).delete().eq('id',id);if(error)throw error;db[k]=db[k].filter(x=>x.id!==id);if(k==='docs')db.linhas=db.linhas.filter(l=>l.documentoId!==id);resetIdx()}
async function rpc(fn,args){const {data,error}=await sb.rpc(fn,args||{});if(error)throw error;return data}
async function refetchDocs(ids){ids=[...new Set(ids.filter(Boolean))];if(!ids.length)return;
 const {data,error}=await sb.from('documentos').select('*').in('id',ids);if(error)throw error;data.forEach(r=>upsertLocal('docs',fromRow('docs',r)));
 const {data:l,error:e2}=await sb.from('documento_linhas').select('*').in('documento_id',ids);if(e2)throw e2;
 db.linhas=db.linhas.filter(x=>!ids.includes(x.documentoId)).concat(l.map(r=>fromRow('linhas',r)));resetIdx()}
async function refetchTable(k){const r=await fetchAll(TB[k][0],TB[k][2][0],TB[k][2][1]);db[k]=r.map(x=>fromRow(k,x));resetIdx()}
let BUSY=false;
async function run(fn,okMsg){if(BUSY)return;BUSY=true;document.body.classList.add('busy');
 try{const r=await fn();resetIdx();render();if(okMsg)toast(okMsg);return r===undefined?true:r}
 catch(e){toast(errMsg(e),1);console.error(e);return false}finally{BUSY=false;document.body.classList.remove('busy')}}

/* ---------- índices e cálculos ---------- */
let IDX=null;
function resetIdx(){IDX=null}
function idx(){if(IDX)return IDX;const byId=new Map(),lines=new Map(),refs=new Map(),cli=new Map(),art=new Map();
 db.docs.forEach(d=>byId.set(d.id,d));db.clientes.forEach(c=>cli.set(c.id,c));db.artigos.forEach(a=>art.set(a.id,a));
 db.linhas.forEach(l=>{if(!lines.has(l.documentoId))lines.set(l.documentoId,[]);lines.get(l.documentoId).push(l)});
 lines.forEach(a=>a.sort((x,y)=>x.ordem-y.ordem));
 db.docs.forEach(d=>{if(d.docRefId){if(!refs.has(d.docRefId))refs.set(d.docRefId,[]);refs.get(d.docRefId).push(d)}});
 IDX={byId,lines,refs,cli,art};return IDX}
const doc=id=>idx().byId.get(id);
const linhasDe=id=>idx().lines.get(id)||[];
const refsDe=id=>(idx().refs.get(id)||[]);
const cliente=id=>idx().cli.get(id);
const artigo=id=>idx().art.get(id);
const emitido=d=>d&&d.estado==='emitido';
const pagoDe=d=>sum(refsDe(d.id).filter(r=>r.tipo==='RC'&&emitido(r)),r=>r.total);
const creditadoDe=d=>sum(refsDe(d.id).filter(r=>r.tipo==='NC'&&emitido(r)),r=>r.total-r.retencao);
const saldo=d=>(!emitido(d)||!['FT','ND'].includes(d.tipo))?0:r2(d.total-d.retencao-pagoDe(d)-creditadoDe(d));
const emMT=(d,v)=>r2((v===undefined?d.total:v)*(d.cambio||1));
const cliNome=d=>(d.cli&&d.cli.nome)||(cliente(d.clienteId)||{}).nome||'—';
const docNum=d=>d?(d.numero||TIPOS[d.tipo].ini+' (rascunho)'):'—';

// situação de um documento para mostrar ao utilizador
function sit(d){
 if(d.estado==='rascunho')return{k:'rascunho',l:'Rascunho',c:'mut'};
 if(d.estado==='anulado')return{k:'anulado',l:'Anulado',c:'red'};
 if(d.tipo==='CT'||d.tipo==='PF'){const c=d.convertidoPara&&doc(d.convertidoPara);
  if(c&&c.estado==='emitido')return{k:'convertido',l:'Convertida em '+c.numero,c:'ok'};
  if(d.vencimento&&d.vencimento<TODAY)return{k:'expirado',l:'Expirada',c:'amb'};
  return{k:'pendente',l:'Pendente',c:'blue'}}
 if(d.tipo==='FT'||d.tipo==='ND'){const s=saldo(d),liq=r2(d.total-d.retencao);
  if(s<=0.004)return{k:'pago',l:s<-0.004?'Paga (crédito a favor)':'Paga',c:'ok'};
  const venc=d.vencimento&&d.vencimento<TODAY;
  if(s<liq-0.004)return{k:venc?'vencido':'parcial',l:venc?'Parcial · vencida':'Paga em parte',c:venc?'red':'amb'};
  return venc?{k:'vencido',l:'Vencida há '+diff(TODAY,d.vencimento)+' d',c:'red'}:{k:'porpagar',l:'Por pagar',c:'blue'}}
 if(d.tipo==='FR')return{k:'pago',l:'Paga',c:'ok'};
 return{k:'emitido',l:'Emitido',c:'ok'}}

/* ---------- tempo real e ligação ---------- */
let RT=null,rtTimer=null;
function setSync(state,text){const d=$('#syncdot');if(!d)return;d.className='dot '+state;d.title=text}
function live(){if(RT)sb.removeChannel(RT);
 RT=sb.channel('ecoai-'+uid()).on('postgres_changes',{event:'*',schema:'public'},p=>{const tb=p.table;
  if(tb==='config'){if(p.new&&p.new.dados)db.cfg={...blankCfg(),...p.new.dados}}
  else{const k=KEY[tb];if(!k)return;
   if(p.eventType==='DELETE'){const o=p.old||{};if(k==='num')return;db[k]=db[k].filter(x=>x.id!==o.id)}
   else upsertLocal(k,fromRow(k,p.new));
   if(tb==='perfis'&&p.new&&ME&&p.new.id===ME.id){ME=fromRow('users',p.new);if(!ME.activo)return showPending(ME.email)}}
  resetIdx();clearTimeout(rtTimer);rtTimer=setTimeout(softRender,300)})
 .subscribe(s=>{if(s==='SUBSCRIBED')setSync('ok','Ligado · tempo real');else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')setSync('warn','Ligação instável');else if(s==='CLOSED')setSync('bad','Desligado')})}
async function resync(){if(!ME||!sb)return;try{await loadAll();live();softRender()}catch(e){console.warn(e)}}
addEventListener('online',()=>{$('#offline').hidden=true;toast('Ligação restabelecida. A actualizar…');resync()});
addEventListener('offline',()=>{$('#offline').hidden=false;setSync('bad','Sem internet')});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ME&&Date.now()-LAST_SYNC>120000)resync()});
