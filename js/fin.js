"use strict";
/* =====================================================================
   FINANÇAS — contas, entradas e saídas, comprovativos internos (CID),
   obrigações fiscais e do INSS, pessoal e salários, regularização, relatórios.
   A base de dados está em supabase/financas.sql.
   ===================================================================== */

/* ---------- tabelas do módulo ---------- */
Object.assign(TB,{
 fcontas:['fin_contas',['saldoInicial'],['criado',true]],
 fcats:['fin_categorias',['ordem'],['ordem',true]],
 fmov:['fin_movimentos',['valor','valorDestino','cambio','iva','cidAno','cidSeq','opAno','opSeq'],['data',true]],
 fext:['fin_extracto',['valor','saldo'],['data',true]],
 fobr:['fin_obrigacoes',['ano','valorPrevisto','valorPago'],['prazo',true]],
 fpes:['fin_pessoal',['salarioBase','subsidios'],['nome',true]],
 fsal:['fin_salarios',['bruto','inssTrab','inssEmp','irps','outrosDesc','liquido'],['mes',true]],
 ftar:['fin_tarefas',['ordem'],['ordem',true]]});
['fcontas','fcats','fmov','fext','fobr','fpes','fsal','ftar'].forEach(k=>{OPCIONAL.add(k);KEY[TB[k][0]]=k;db[k]=[]});
const TIPO_ORD={'Banco':0,'Caixa':1,'Carteira móvel':2,'Outra':3};
const contasOrd=()=>[...db.fcontas].sort((a,b)=>(b.padrao-a.padrao)||(TIPO_ORD[a.tipo]-TIPO_ORD[b.tipo])||a.nome.localeCompare(b.nome));
const FIN_ON=()=>!OPCIONAL_FALTA.has('fmov');
const BUCKET='fin-anexos';

/* ---------- constantes ---------- */
const SUPORTE={
 fiscal:{l:'Factura / recibo',c:'ok',d:'Tenho factura, factura-recibo, VD, recibo ou guia com o NUIT de quem vendeu'},
 bancario:{l:'Comprovativo bancário',c:'blue',d:'Só o extracto ou o comprovativo do banco / M-Pesa (comissões, juros, transferências)'},
 interno:{l:'Comprovativo interno',c:'amb',d:'Não há factura possível (chapa, mercado, trabalho ocasional): gera um CID numerado para assinar'},
 proprio:{l:'Documento da ECOAI',c:'ok',d:'Recibo ou factura-recibo emitido pela ECOAI, ou recibo de vencimento'},
 pendente:{l:'Falta o documento',c:'red',d:'Ainda não tenho o documento: fica na lista de pendentes'}};
const OBR_EST={pendente:['Por cumprir','blue'],submetida:['Declarada · por pagar','amb'],paga:['Paga','ok'],dispensada:['Dispensada','mut']};
const MOTIVOS_CID=['Transporte semi-colectivo (chapa / mototáxi) não emite factura','Vendedor informal do mercado, sem NUIT','Trabalho ocasional pago a pessoa singular sem NUIT','Estabelecimento sem sistema de facturação','Pagamento por M-Pesa a particular'];
const FTABS=[['','Resumo'],['movimentos','Movimentos'],['extractos','Extractos e banco'],['obrigacoes','Impostos e INSS'],['pessoal','Pessoal e salários','admin'],['regularizar','Regularização'],['relatorios','Relatórios'],['contas','Contas e definições']];
Object.assign(F,{fmQ:'',fmT:'todos',fmS:'todos',fmM:'',fmC:'',feQ:'',feC:'',feS:'tratar',foA:'',fsM:'',frT:'caixa',frA:'',frP:'ano'});

/* ---------- consultas ---------- */
const fconta=id=>db.fcontas.find(c=>c.id===id);
const fcat=id=>db.fcats.find(c=>c.id===id);
const fcatCod=cod=>db.fcats.find(c=>c.codigo===cod);
const mAct=m=>m.estado==='activo';
const movMT=m=>r2(m.valor*(m.cambio||1));
const ivaMT=m=>r2((m.iva||0)*(m.cambio||1));
const contaNome=id=>(fconta(id)||{}).nome||'—';
const finCfg=()=>({regime:'',inicio:'',temTrabalhadores:false,retemTerceiros:false,ispcTaxa:15,...(db.cfg.fin||{})});
const cambioConta=c=>!c||c.moeda==='MZN'?1:(+(db.cfg.cambios||{})[c.moeda]||1);
function saldoConta(c,ate){let s=+c.saldoInicial||0;
 db.fmov.forEach(m=>{if(!mAct(m)||m.data<c.dataInicial||(ate&&m.data>ate))return;
  if(m.contaId===c.id){if(m.tipo==='entrada')s+=m.valor;else s-=m.valor}
  if(m.tipo==='transferencia'&&m.contaDestinoId===c.id)s+=(m.valorDestino||m.valor)});
 return r2(s)}
const saldoTotalMT=()=>sum(db.fcontas.filter(c=>c.activa),c=>saldoConta(c)*cambioConta(c));
const movsMes=k=>db.fmov.filter(m=>mAct(m)&&ym(m.data)===k);
const entradasMT=l=>sum(l.filter(m=>m.tipo==='entrada'),movMT);
const saidasMT=l=>sum(l.filter(m=>m.tipo==='saida'),movMT);
const semDoc=()=>db.fmov.filter(m=>mAct(m)&&m.tipo==='saida'&&m.suporte==='pendente');
const extPorTratar=()=>db.fext.filter(e=>!e.movimentoId&&!e.ignorado);
function obrSit(o){if(o.estado==='paga')return{k:'paga',l:'Paga',c:'ok'};if(o.estado==='dispensada')return{k:'disp',l:'Dispensada',c:'mut'};
 if(o.prazo<TODAY)return{k:'atraso',l:(o.estado==='submetida'?'Declarada · ':'')+'Em atraso ('+diff(TODAY,o.prazo)+' d)',c:'red'};
 if(diff(o.prazo,TODAY)<=10)return{k:'breve',l:(o.estado==='submetida'?'Declarada · ':'')+'Prazo a '+fd(o.prazo),c:'amb'};
 return{k:o.estado,l:OBR_EST[o.estado][0],c:OBR_EST[o.estado][1]}}
const obrAbertas=()=>db.fobr.filter(o=>o.estado==='pendente'||o.estado==='submetida');
const supTag=m=>{const s=SUPORTE[m.suporte]||SUPORTE.pendente;return`<span class="tag ${s.c}">${s.l}</span>`};
const contasOpt=(v,todas)=>contasOrd().filter(c=>c.activa||c.id===v).map(c=>`<option value="${c.id}" ${c.id===v?'selected':''}>${esc(c.nome)}${c.moeda!=='MZN'?' ('+c.moeda+')':''}</option>`).join('');
function catsOpt(tipo,v){const l=db.fcats.filter(c=>c.tipo===tipo&&(c.activa||c.id===v)).sort((a,b)=>a.ordem-b.ordem);const g=[...new Set(l.map(c=>c.grupo))];
 return`<option value="">— por classificar —</option>`+g.map(x=>`<optgroup label="${esc(x)}">${l.filter(c=>c.grupo===x).map(c=>`<option value="${c.id}" ${c.id===v?'selected':''}>${esc(c.nome)}</option>`).join('')}</optgroup>`).join('')}
const ftabs=a=>`<div class="ftabs">${FTABS.filter(t=>!t[2]||can(t[2])).map(([k,l])=>`<a href="#financas${k?'/'+k:''}" class="${k===a?'on':''}">${l}</a>`).join('')}</div>`;

/* ---------- arranque e actualização ---------- */
let FIN_SYNC=0;
async function finRefetch(){if(!FIN_ON())return;await Promise.all(['fcontas','fcats','fmov','fext','fobr','ftar'].concat(can('admin')?['fpes','fsal']:[]).map(k=>refetchTable(k)));FIN_SYNC=Date.now()}

/* ---------- ecrã principal das finanças ---------- */
V.financas=R=>{
 if(!FIN_ON())return head('Finanças')+card('Falta instalar o módulo',`<p>Para activar as Finanças, um administrador tem de correr o ficheiro <code>supabase/financas.sql</code> no Supabase (SQL Editor → New query → colar → Run), depois do <code>schema.sql</code>.</p><p class="mut">A facturação continua a funcionar normalmente.</p>`);
 if(Date.now()-FIN_SYNC>90000){FIN_SYNC=Date.now();finRefetch().then(()=>{if(route().r==='financas')softRender()}).catch(e=>console.warn(e))}
 const a=R.a||'',fn=FV[a]||FV[''];if(a==='pessoal'&&!can('admin'))return FV['']();
 return fn(R)};
const FV={};

/* ---------- resumo ---------- */
FV['']=()=>{const m=TODAY.slice(0,7),y=TODAY.slice(0,4),mm=movsMes(m),fc=finCfg();
 const ent=entradasMT(mm),sai=saidasMT(mm),pend=semDoc(),atr=db.fobr.filter(o=>obrSit(o).k==='atraso'),prox=obrAbertas().filter(o=>o.prazo>=TODAY).sort((a,b)=>a.prazo.localeCompare(b.prazo)).slice(0,6);
 const ext=extPorTratar(),semConta=db.fmov.filter(x=>mAct(x)&&!x.contaId),semCat=db.fmov.filter(x=>mAct(x)&&x.tipo!=='transferencia'&&!x.categoriaId);
 const meses=[];for(let i=5;i>=0;i--){const d=pd(m+'-01');d.setMonth(d.getMonth()-i);meses.push(iso(d).slice(0,7))}
 const ser=meses.map(k=>{const l=movsMes(k);return{l:mlab(k),v:[entradasMT(l),saidasMT(l)],t:mlong(k)}}),mx=Math.max(1,...ser.flatMap(s=>s.v));
 const sy=db.fmov.filter(x=>mAct(x)&&x.tipo==='saida'&&x.data.startsWith(y)),totS=sum(sy,movMT);
 const cob=['fiscal','bancario','proprio','interno','pendente'].map(k=>[k,sum(sy.filter(x=>x.suporte===k),movMT)]);
 const grupos=new Map();sy.forEach(x=>{const g=(fcat(x.categoriaId)||{grupo:'Por classificar'}).grupo;grupos.set(g,r2((grupos.get(g)||0)+movMT(x)))});const gl=[...grupos].sort((a,b)=>b[1]-a[1]),gmx=Math.max(1,...gl.map(g=>g[1]));
 const avisos=[];
 if(!fc.regime&&can('admin'))avisos.push(`<div class="note"><span><b>Defina o regime fiscal e a data de início de actividade</b> para o sistema montar o calendário de impostos e INSS.</span><a class="btn sm" href="#financas/contas">Definir</a></div>`);
 if(atr.length)avisos.push(`<div class="note bad"><span><b>${atr.length} obrigaç${atr.length>1?'ões':'ão'} fiscal${atr.length>1?'is':''} em atraso</b> (${[...new Set(atr.map(o=>o.tipo))].join(', ')}). Veja a lista de regularização.</span><a class="btn sm" href="#financas/obrigacoes">Ver</a></div>`);
 if(pend.length)avisos.push(`<div class="note"><span><b>${pend.length} despesa${pend.length>1?'s':''} sem documento</b> (${mt0(sum(pend,movMT))}). Junte a factura ou passe a comprovativo interno.</span><button class="btn sm" data-act="fmFiltro" data-id="pendente">Ver</button></div>`);
 if(ext.length)avisos.push(`<div class="note soft"><span><b>${ext.length} linha${ext.length>1?'s':''} do extracto por conciliar.</b></span><a class="btn g sm" href="#financas/extractos">Conciliar</a></div>`);
 if(semConta.length)avisos.push(`<div class="note soft"><span>${semConta.length} movimento${semConta.length>1?'s':''} sem conta (recibos emitidos antes de haver contas, ou com método sem conta).</span><button class="btn g sm" data-act="fmFiltro" data-id="semconta">Ver</button></div>`);
 if(semCat.length)avisos.push(`<div class="note soft"><span>${semCat.length} movimento${semCat.length>1?'s':''} por classificar (sem categoria).</span><button class="btn g sm" data-act="fmFiltro" data-id="semcat">Ver</button></div>`);
 return head('Finanças',`ECOAI SOLUTIONS · ${fc.regime==='ispc'?'ISPC':fc.regime==='geral'?'Regime geral (IRPC + IVA)':'regime fiscal por definir'}`,can()?`<button class="btn" data-act="fmNovo" data-id="saida">+ Despesa</button><button class="btn g" data-act="fmNovo" data-id="entrada">+ Entrada</button><button class="btn g" data-act="fmNovo" data-id="transferencia">Transferência</button>`:'')+ftabs('')+avisos.join('')+
 `<div class="kpis">${kpi('Dinheiro disponível',mt0(saldoTotalMT()),db.fcontas.filter(c=>c.activa).length+' contas')}${kpi('Entrou em '+MES[+m.slice(5)-1],mt0(ent),mm.filter(x=>x.tipo==='entrada').length+' entradas','ok')}${kpi('Saiu em '+MES[+m.slice(5)-1],mt0(sai),mm.filter(x=>x.tipo==='saida').length+' saídas')}${kpi('Despesas sem documento',mt0(sum(pend,movMT)),pend.length+' por resolver',pend.length?'bad':'')}${kpi('Impostos/INSS em atraso',atr.length,atr.length?'ver Impostos e INSS':'em dia',atr.length?'bad':'ok')}</div>
 <div class="g2">${card('Contas',tbl([['Conta'],['Saldo','n'],['Extracto','n']],contasOrd().filter(c=>c.activa).map(c=>{const s=saldoConta(c),e=db.fext.filter(x=>x.contaId===c.id),pt=e.filter(x=>!x.movimentoId&&!x.ignorado).length,ult=e.filter(x=>x.saldo!=null).sort((a,b)=>b.data.localeCompare(a.data))[0];
   return`<tr class="rowlink" data-href="#financas/movimentos?conta=${c.id}"><td><b>${esc(c.nome)}</b><div class="mut sm">${esc(c.tipo)}${c.numero?' · '+esc(c.numero):''}</div></td><td class="n"><b class="${s<0?'red':''}">${money(s,c.moeda)}</b></td><td class="n sm">${ult?`<span class="${Math.abs(ult.saldo-saldoConta(c,ult.data))>0.5?'amb':'ok'}" title="Saldo do banco a ${fd(ult.data)}">banco ${money(ult.saldo,c.moeda)}</span>`:'<span class="mut">sem extracto</span>'}${pt?`<div class="amb">${pt} por conciliar</div>`:''}</td></tr>`}),'Ainda não há contas.'),can('admin')?'<a class="lk" href="#financas/contas">Gerir</a>':'')}
 ${card('Próximos prazos',tbl([['Prazo'],['Obrigação'],['Situação']],prox.map(o=>`<tr><td class="n">${fd(o.prazo)}</td><td>${esc(o.nome)}<div class="mut sm">${esc(perLab(o))}</div></td><td>${pill(obrSit(o))}</td></tr>`),fc.regime?'Sem prazos por cumprir. Gere o calendário em Impostos e INSS.':'Defina primeiro o regime fiscal.'),'<a class="lk" href="#financas/obrigacoes">Todas</a>')}</div>
 <div class="g2">${card('Entradas e saídas · 6 meses',bars(ser,mx,['Entradas','Saídas']))}
 ${card('Documentos das despesas de '+y,totS?`<div class="cobar">${cob.filter(c=>c[1]>0).map(([k,v])=>`<i class="c-${k}" style="width:${v/totS*100}%" title="${SUPORTE[k].l}: ${mt0(v)}"></i>`).join('')}</div><div class="leg wrap">${cob.filter(c=>c[1]>0).map(([k,v])=>`<span><i class="c-${k}"></i>${SUPORTE[k].l}: <b>${pct(v/totS*100)}</b></span>`).join('')}</div><p class="hint">Objectivo: tudo verde ou azul. O comprovativo interno é aceite como prova de pagamento mas a AT pode não aceitar o custo. As despesas a vermelho ainda não têm documento.</p>`:'<p class="empty">Ainda não há despesas este ano.</p>')}</div>
 ${card('Para onde vai o dinheiro · '+y,gl.length?gl.map(([g,v])=>hbar(g,v,gmx,mt0(v)+' · '+pct(v/totS*100))).join(''):'<p class="empty">Sem despesas este ano.</p>')}`};
const perLab=o=>/^\d{4}-\d{2}$/.test(o.periodo)?mlong(o.periodo):/T\d$/.test(o.periodo)?o.periodo.slice(-2,-1)+'.º trimestre '+o.periodo.slice(0,4):'Ano '+o.periodo;

/* ---------- movimentos ---------- */
FV.movimentos=R=>{if(R.q.conta){F.fmC=R.q.conta;F.fmS='todos';try{history.replaceState(null,'','#financas/movimentos')}catch(e){}}
 const q=norm(F.fmQ),T=F.fmT,S=F.fmS;
 let l=db.fmov.filter(m=>(T==='todos'||m.tipo===T)&&(!F.fmM||ym(m.data)===F.fmM)&&(!F.fmC||m.contaId===F.fmC||m.contaDestinoId===F.fmC));
 const st={todos:m=>mAct(m),pendente:m=>mAct(m)&&m.suporte==='pendente',interno:m=>mAct(m)&&m.suporte==='interno',semcat:m=>mAct(m)&&m.tipo!=='transferencia'&&!m.categoriaId,semconta:m=>mAct(m)&&!m.contaId,naoconc:m=>mAct(m)&&m.contaId&&(fconta(m.contaId)||{}).tipo==='Banco'&&!db.fext.some(e=>e.movimentoId===m.id),anulado:m=>m.estado==='anulado'};
 const cnt=Object.fromEntries(Object.keys(st).map(k=>[k,l.filter(st[k]).length]));
 l=l.filter(st[S]||st.todos);
 if(q)l=l.filter(m=>norm([m.descricao,m.entidade,m.entidadeNuit,m.docNumero,m.cidNumero,m.cidNome,m.notas,(fcat(m.categoriaId)||{}).nome,num(m.valor)].join(' ')).includes(q));
 l.sort((a,b)=>b.data.localeCompare(a.data)||String(b.criado).localeCompare(String(a.criado)));
 const meses=[...new Set(db.fmov.map(m=>ym(m.data)))].sort().reverse();
 const e=sum(l.filter(m=>m.tipo==='entrada'),movMT),s=sum(l.filter(m=>m.tipo==='saida'),movMT);
 return head('Movimentos',`${l.length} movimento${l.length===1?'':'s'} · entradas ${mt0(e)} · saídas ${mt0(s)}`,(can()?`<button class="btn" data-act="fmNovo" data-id="saida">+ Despesa</button><button class="btn g" data-act="fmNovo" data-id="entrada">+ Entrada</button><button class="btn g" data-act="fmNovo" data-id="transferencia">Transferência</button>`:'')+`<button class="btn g" data-act="fmExp">Exportar</button>`)+ftabs('movimentos')+
 chips('fmTipo',T,[['todos','Todos'],['entrada','Entradas'],['saida','Saídas'],['transferencia','Transferências']])+
 `<div class="filters"><input id="qMov" type="search" placeholder="Procurar descrição, fornecedor, NUIT, n.º de documento, valor…" value="${esc(F.fmQ)}">
 <select data-ff="fmM" aria-label="Mês"><option value="">Todos os meses</option>${meses.map(k=>`<option value="${k}" ${k===F.fmM?'selected':''}>${mlong(k)}</option>`).join('')}</select>
 <select data-ff="fmC" aria-label="Conta"><option value="">Todas as contas</option>${contasOpt(F.fmC)}</select></div>`+
 chips('fmSup',S,[['todos','Activos'],['pendente','Falta documento',cnt.pendente],['interno','Comprovativos internos',cnt.interno],['semcat','Por classificar',cnt.semcat],['semconta','Sem conta',cnt.semconta],['naoconc','Banco por conciliar',cnt.naoconc],['anulado','Anulados',cnt.anulado]])+
 tbl([['Data'],['Descrição'],['Conta'],['Documento'],['Entrada','n'],['Saída','n']],l.slice(0,500).map(m=>{const c=fcat(m.categoriaId),cc=fconta(m.contaId),mo=cc?cc.moeda:'MZN';
  return`<tr class="rowlink ${m.estado==='anulado'?'off':''}" data-act="fmVer" data-id="${m.id}"><td>${fd(m.data)}</td><td><b>${esc(m.descricao||m.entidade||'—')}</b><div class="mut sm">${m.tipo==='transferencia'?'Transferência para '+esc(contaNome(m.contaDestinoId)):c?esc(c.nome):'<span class="amb">por classificar</span>'}${m.entidade&&m.descricao?' · '+esc(m.entidade):''}${m.anexos&&m.anexos.length?' · 📎 '+m.anexos.length:''}</div></td>
  <td>${m.contaId?esc(contaNome(m.contaId)):'<span class="amb">sem conta</span>'}</td><td>${m.estado==='anulado'?'<span class="tag red">Anulado</span>':m.tipo==='transferencia'?'<span class="tag">Interna</span>':supTag(m)}${m.cidNumero?`<div class="sm"><b>${esc(m.cidNumero)}</b></div>`:m.docNumero?`<div class="sm mut">${esc(m.docNumero)}</div>`:''}</td>
  <td class="n">${m.tipo==='entrada'?`<b class="ok">${money(m.valor,mo)}</b>`:m.tipo==='transferencia'&&F.fmC&&m.contaDestinoId===F.fmC?money(m.valorDestino||m.valor,(fconta(m.contaDestinoId)||{}).moeda):''}</td><td class="n">${m.tipo==='saida'?`<b>${money(m.valor,mo)}</b>`:m.tipo==='transferencia'&&(!F.fmC||m.contaId===F.fmC)?money(m.valor,mo):''}</td></tr>`}),q||T!=='todos'||S!=='todos'||F.fmM||F.fmC?'Nenhum movimento com estes filtros.':'Ainda não há movimentos. Os recibos da facturação entram sozinhos; as despesas registam-se em “+ Despesa”.')+
 (l.length>500?'<p class="hint">A mostrar os 500 mais recentes. Use os filtros ou exporte.</p>':'')};

/* formulário de movimento */
let FM=null;
function movForm(id,pre){const m=id?db.fmov.find(x=>x.id===id):{tipo:'saida',data:TODAY,contaId:(db.fcontas.find(c=>c.padrao&&c.activa)||db.fcontas.find(c=>c.activa)||{}).id||'',valor:'',suporte:'fiscal',cambio:1,iva:0,anexos:[],...(pre||{})};
 if(!m)return;FM={id:id||null,tipo:m.tipo,extId:pre&&pre.extId||null,obrId:pre&&pre.obrId||null};
 const lockDoc=!!m.documentoId,lockCid=!!m.cidNumero,ro=!can()||m.estado==='anulado',dis=b=>b||ro?'disabled':'';
 const ents=[...new Map(db.fmov.filter(x=>x.entidade).map(x=>[x.entidade,x.entidadeNuit])).entries()].slice(-300);
 const T={entrada:'Entrada de dinheiro',saida:'Despesa / saída de dinheiro',transferencia:'Transferência entre contas'}[m.tipo];
 const sups=m.tipo==='entrada'?(lockDoc?['proprio']:['bancario','fiscal','pendente']):['fiscal','bancario','interno','pendente'];
 const anexos=(m.anexos||[]).map((a,i)=>`<li><button type="button" class="lk" data-act="fmAnexo" data-id="${m.id}:${i}">${esc(a.n||'anexo')}</button> <span class="mut sm">${a.s?Math.round(a.s/1024)+' KB':''}</span>${can('admin')&&!ro?` <button type="button" class="lk red" data-act="fmAnexoDel" data-id="${m.id}:${i}">remover</button>`:''}</li>`).join('');
 modal((id?(ro?'':'Editar · ')+T:T)+(m.cidNumero?' · '+esc(m.cidNumero):''),
 `${m.estado==='anulado'?`<div class="note bad"><span><b>Anulado</b> em ${fdt(m.anuladoEm)}: ${esc(m.motivoAnulacao)}</span></div>`:''}
 ${lockDoc?`<div class="note soft"><span>Criado pelo <b>${esc(m.docNumero)}</b> da facturação. Pode mudar a conta, a categoria, as notas e os anexos. Para corrigir o valor, anule o documento na facturação.</span>${doc(m.documentoId)?`<a class="btn g sm" href="#doc/${m.documentoId}">Abrir</a>`:''}</div>`:''}
 ${lockCid?`<div class="note soft"><span>Comprovativo interno <b>${esc(m.cidNumero)}</b> emitido: data, valor, conta e quem recebeu já não se alteram (anule e crie outro se estiver errado).</span><button type="button" class="btn sm" data-act="cidPrint" data-id="${m.id}">Imprimir CID</button></div>`:''}
 <form data-f="fmov" class="fg"><input type="hidden" name="id" value="${id||''}"><input type="hidden" name="tipo" value="${m.tipo}">
 <div><label for="fmd">Data</label><input id="fmd" name="data" type="date" value="${m.data}" max="${TODAY}" required ${dis(lockDoc||lockCid)}></div>
 <div class="${m.tipo==='transferencia'?'':'w2'}"><label for="fmc">${m.tipo==='transferencia'?'Da conta':m.tipo==='entrada'?'Entrou na conta':'Saiu da conta'}</label><select id="fmc" name="contaId" ${dis(lockCid)} ${m.tipo==='transferencia'?'required':''}><option value="">— escolha —</option>${contasOpt(m.contaId)}</select></div>
 ${m.tipo==='transferencia'?`<div><label for="fmc2">Para a conta</label><select id="fmc2" name="contaDestinoId" required ${dis()}><option value="">— escolha —</option>${contasOpt(m.contaDestinoId)}</select></div>`:''}
 <div><label for="fmv">Valor${m.tipo==='saida'?' pago (com IVA)':''}</label><input id="fmv" name="valor" type="number" step="0.01" min="0.01" value="${m.valor}" required ${dis(lockDoc||lockCid)} data-ff="fmVal"></div>
 ${m.tipo==='transferencia'?`<div><label for="fmvd">Valor recebido no destino <span class="mut">(só se for outra moeda)</span></label><input id="fmvd" name="valorDestino" type="number" step="0.01" min="0" value="${m.valorDestino||''}" ${dis()}></div>`:
 `<div class="w2"><label for="fmk">Categoria</label><select id="fmk" name="categoriaId" ${dis()}>${catsOpt(m.tipo,m.categoriaId)}</select></div>`}
 <div class="w2"><label for="fmde">Descrição</label><input id="fmde" name="descricao" value="${esc(m.descricao||'')}" ${dis(lockDoc||lockCid)} placeholder="${m.tipo==='saida'?'Ex.: Recarga de internet de Dezembro':'Ex.: Prémio do concurso de inovação'}"></div>
 ${m.tipo!=='transferencia'?`<div><label for="fme">${m.tipo==='entrada'?'Quem pagou':'Fornecedor / a quem se pagou'}</label><input id="fme" name="entidade" value="${esc(m.entidade||'')}" list="fents" ${dis(lockDoc)} data-ff="fmEnt"><datalist id="fents">${ents.map(([n])=>`<option value="${esc(n)}">`).join('')}</datalist></div>
 <div><label for="fmn">NUIT</label><input id="fmn" name="entidadeNuit" value="${esc(m.entidadeNuit||'')}" inputmode="numeric" maxlength="20" ${dis(lockDoc)}></div>`:''}
 ${m.tipo==='transferencia'?'':`<div class="w"><label>Documento de suporte</label><div class="supgrid">${sups.map(k=>`<label class="sup ${m.suporte===k?'on':''}"><input type="radio" name="suporte" value="${k}" ${m.suporte===k?'checked':''} ${dis(lockDoc||lockCid)} data-ff="fmSup"><b>${SUPORTE[k].l}</b><span>${SUPORTE[k].d}</span></label>`).join('')}</div></div>
 <div class="w fsub" data-sup="fiscal proprio"><div class="fg"><div><label for="fmdn">N.º do documento</label><input id="fmdn" name="docNumero" value="${esc(m.docNumero||'')}" placeholder="FT 123, VD 45, guia…" ${dis(lockDoc)}></div>
  <div><label for="fmdd">Data do documento</label><input id="fmdd" name="docData" type="date" value="${m.docData||''}" ${dis(lockDoc)}></div>
  ${m.tipo==='saida'?`<div><label for="fmi">IVA incluído (dedutível)</label><div class="inl"><input id="fmi" name="iva" type="number" step="0.01" min="0" value="${m.iva||''}" ${dis()}><button type="button" class="btn g sm" data-act="fmIva16" title="Calcular 16 % incluído no valor">16 %</button></div></div><div class="hint" style="align-self:end">Só com factura em nome da ECOAI e com o NUIT da ECOAI.</div>`:''}</div></div>
 ${m.tipo==='saida'?`<div class="w fsub" data-sup="interno"><div class="fg">
  <div class="w2"><label for="fcn">Quem recebeu o dinheiro (nome completo)</label><input id="fcn" name="cidNome" value="${esc(m.cidNome||'')}" ${dis(lockCid)}></div>
  <div><label for="fcb">N.º do BI (se possível)</label><input id="fcb" name="cidBi" value="${esc(m.cidBi||'')}" ${dis(lockCid)}></div>
  <div><label for="fct">Contacto</label><input id="fct" name="cidContacto" value="${esc(m.cidContacto||'')}" inputmode="tel" ${dis()}></div>
  <div class="w2"><label for="fcm">Porque não há factura</label><input id="fcm" name="cidMotivo" value="${esc(m.cidMotivo||'')}" list="fmotivos" ${dis(lockCid)}><datalist id="fmotivos">${MOTIVOS_CID.map(x=>`<option value="${esc(x)}">`).join('')}</datalist></div>
  <div class="w2"><label for="fcl">Local</label><input id="fcl" name="cidLocal" value="${esc(m.cidLocal||'')}" placeholder="Ex.: Mercado de Morrumbene" ${dis()}></div>
  <p class="hint w">Ao gravar, o sistema dá um número ao comprovativo (CID). Imprima-o e peça a assinatura de quem recebeu. Fotografe-o assinado e junte-o aqui.</p></div></div>`:''}`}
 <div class="w2"><label for="fmf">Anexar fotografia / PDF ${m.suporte==='interno'?'(o CID assinado)':'(factura, recibo, comprovativo)'}</label><input id="fmf" type="file" accept="image/*,application/pdf" multiple ${dis()}>${anexos?`<ul class="hist" style="margin-top:8px">${anexos}</ul>`:''}</div>
 <div class="w2"><label for="fmo">Notas</label><textarea id="fmo" name="notas" rows="2" ${dis()}>${esc(m.notas||'')}</textarea></div>
 <div class="w acts">${ro?'':`<button class="btn">${id?'Guardar':'Registar'}</button>`}<button type="button" class="btn g" data-act="close">Voltar</button>
  ${id&&m.cidNumero?`<button type="button" class="btn g" data-act="cidPrint" data-id="${m.id}">Imprimir CID</button>`:''}${id&&m.tipo==='saida'&&m.estado==='activo'?`<button type="button" class="btn g" data-act="opEmitir" data-id="${m.id}">${m.opNumero?'Comprovativo '+esc(m.opNumero):'Emitir comprovativo de pagamento'}</button>`:''}${id&&salDeMov(m.id)?`<button type="button" class="btn g" data-act="rvPrint" data-id="${m.id}">Recibo de vencimento</button>`:''}
  ${id&&can('admin')&&m.estado==='activo'&&!lockDoc?`<button type="button" class="btn g d push" data-act="fmAnular" data-id="${m.id}">Anular</button>`:''}
  ${id&&can('admin')&&m.estado==='activo'&&!lockDoc&&!lockCid&&!m.obrigacaoId&&!m.opNumero&&!salDeMov(m.id)?`<button type="button" class="btn g d" data-act="fmDel" data-id="${m.id}">Apagar</button>`:''}</div>
 ${id?`<p class="hint w">Registado em ${fdt(m.criado)} por ${esc(userName(m.por))}.</p>`:''}</form>`,true);
 supShow()}
function supShow(){const r=md.querySelector('input[name=suporte]:checked'),v=r?r.value:'';md.querySelectorAll('.sup').forEach(l=>l.classList.toggle('on',!!l.querySelector('input:checked')));
 md.querySelectorAll('.fsub').forEach(d=>d.hidden=!d.dataset.sup.split(' ').includes(v))}

FORMS.fmov=(v,f)=>{const old=v.id?db.fmov.find(x=>x.id===v.id):null,files=[...((f.querySelector('#fmf')||{}).files||[])];
 const o={};const put=(k,x)=>{if(x!==undefined)o[k]=x};
 put('data',v.data);put('contaId',v.contaId===undefined?undefined:(v.contaId||null));put('valor',v.valor===undefined?undefined:r2(+v.valor));
 put('descricao',v.descricao===undefined?undefined:v.descricao.trim());put('entidade',v.entidade===undefined?undefined:v.entidade.trim());put('entidadeNuit',v.entidadeNuit===undefined?undefined:v.entidadeNuit.trim());
 put('notas',(v.notas||'').trim());
 if(v.tipo==='transferencia'){put('contaDestinoId',v.contaDestinoId||null);put('valorDestino',+v.valorDestino>0?r2(+v.valorDestino):null);if(o.contaDestinoId&&o.contaDestinoId===o.contaId)return toast('Escolha duas contas diferentes.',1)}
 else{put('categoriaId',v.categoriaId===undefined?undefined:(v.categoriaId||null));if(v.suporte)o.suporte=v.suporte;
  put('docNumero',v.docNumero===undefined?undefined:v.docNumero.trim());put('docData',v.docData===undefined?undefined:(v.docData||null));put('iva',v.iva===undefined?undefined:r2(+v.iva||0));
  ['cidNome','cidBi','cidContacto','cidMotivo','cidLocal'].forEach(k=>put(k,v[k]===undefined?undefined:v[k].trim()))}
 if(!old){o.tipo=v.tipo;const c=fconta(o.contaId);o.cambio=c&&c.moeda!=='MZN'?cambioConta(c):1}
 if(o.iva&&o.valor&&o.iva>o.valor)return toast('O IVA não pode ser maior do que o valor.',1);
 if(!old&&o.suporte==='fiscal'&&o.valor>=1000&&!o.docNumero&&!f._okNum){f._okNum=1;return toast('Falta o n.º da factura. Carregue de novo para gravar mesmo assim.',1)}
 const ext=FM&&FM.extId;
 run(async()=>{const r=old?await upd('fmov',old.id,o):await ins('fmov',o);
  if(ext){await rpc('fin_ligar_extracto',{p_linha:ext,p_mov:r.id});await refetchTable('fext')}
  if(files.length){await anexar('fmov',r,files)}
  closeModal();if(!old&&r.cidNumero)setTimeout(()=>confirmBox('Comprovativo interno '+esc(r.cidNumero),`A despesa ficou registada com o número <b>${esc(r.cidNumero)}</b>. Imprima-o, peça a assinatura de quem recebeu e depois junte a fotografia ao movimento.`,'Imprimir agora',()=>{closeModal();cidPrint(r.id)}),200)},
  old?'Movimento guardado.':'Movimento registado.')};

/* anexos (Supabase Storage, privado) */
async function encolher(file){if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size<350000)return file;
 try{const bm=await createImageBitmap(file),k=Math.min(1,1800/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));return b&&b.size<file.size?new File([b],file.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):file}catch(e){return file}}
async function anexar(k,rec,files){const novos=[];
 for(const f0 of files){if(f0.size>10*1024*1024)throw new Error('O ficheiro '+f0.name+' tem mais de 10 MB.');const f=await encolher(f0);
  const path=`${k}/${rec.id}/${Date.now()}-${f.name.normalize('NFD').replace(/[^\w.\-]+/g,'_').slice(-80)}`;
  const {error}=await sb.storage.from(BUCKET).upload(path,f,{contentType:f.type||'application/octet-stream',upsert:false});if(error)throw new Error('Não foi possível enviar o anexo ('+error.message+'). Confirme que o bucket fin-anexos existe no Supabase → Storage.');
  novos.push({p:path,n:f0.name,t:f.type,s:f.size})}
 return upd(k,rec.id,{anexos:(rec.anexos||[]).concat(novos)})}
async function abrirAnexo(a){const w=window.open('','_blank');try{const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(a.p,300);if(error)throw error;if(w)w.location=data.signedUrl;else location.href=data.signedUrl}catch(e){if(w)w.close();toast(errMsg(e),1)}}

/* ---------- comprovativo interno de despesa (A4) ---------- */
function cidPaper(m){const c=fcat(m.categoriaId),cc=fconta(m.contaId),mo=cc?cc.moeda:'MZN',an=m.estado==='anulado';
 return`<article class="paper">${an?'<div class="p-water red">ANULADO</div>':''}<header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div>
 <div class="p-tit"><h3>Comprovativo interno de despesa</h3><div class="p-num">${esc(m.cidNumero||'')}</div><dl><dt>Data</dt><dd>${fd(m.data)}</dd><dt>Pago por</dt><dd>${esc(cc?cc.nome:'—')}</dd></dl></div></header>
 <section class="p-cli"><div><h4>Recebido por</h4><b>${esc(m.cidNome)}</b>${m.cidBi?`<span>BI n.º ${esc(m.cidBi)}</span>`:''}${m.cidContacto?`<span>Contacto ${esc(m.cidContacto)}</span>`:''}${m.cidLocal?`<span>${esc(m.cidLocal)}</span>`:''}</div>
 <div><h4>Motivo da falta de factura</h4><span>${esc(m.cidMotivo)}</span>${c?`<h4>Natureza da despesa</h4><span>${esc(c.nome)}</span>`:''}</div></section>
 <table class="p-lin"><thead><tr><th>Descrição</th><th class="n">Valor</th></tr></thead><tbody><tr><td><b>${esc(m.descricao)}</b>${m.notas?`<div class="p-sub">${nl2br(m.notas)}</div>`:''}</td><td class="n"><b>${money(m.valor,mo)}</b></td></tr></tbody></table>
 <div class="paper-tot p-tot"><table><tr class="big"><td>Total pago</td><td>${money(m.valor,mo)}</td></tr></table></div>
 <p class="p-ext"><b>Valor por extenso:</b> ${esc(extenso(m.valor,mo))}.</p>
 <p class="p-rc">Eu, <b>${esc(m.cidNome)}</b>${m.cidBi?`, portador(a) do BI n.º ${esc(m.cidBi)}`:''}, declaro que recebi de <b>${esc(db.cfg.nome)}</b> a quantia de <b>${money(m.valor,mo)}</b> (${esc(extenso(m.valor,mo).toLowerCase())}) pelo motivo acima descrito, e que não me é possível emitir factura.</p>
 <div class="p-ass" style="margin-top:18mm"><div><span></span>Recebi (assinatura de quem recebeu)</div><div><span></span>Pagou (pela ${esc(db.cfg.nome)})</div></div>
 <div class="p-ass" style="margin-top:16mm"><div>${an?'':assinaturaImg('FIN')}<span></span>Aprovou (administrador)</div><div><span></span>Data</div></div>
 ${an?`<p class="p-notas red"><b>Anulado</b> em ${fdt(m.anuladoEm)}: ${esc(m.motivoAnulacao)}</p>`:''}
 <footer class="p-foot"><span>Documento interno de controlo de despesas. Não é factura nem dá direito a dedução de IVA.</span><span>${esc(m.cidNumero||'')}</span></footer></article>`}
function cidPrint(id){const m=db.fmov.find(x=>x.id===id);if(m&&m.cidNumero)printHtml(cidPaper(m),m.cidNumero.replace('/','-'))}

/* ---------- impostos e INSS ---------- */
// apuramentos de apoio (o contabilista confirma)
function ivaLiquidado(per){return sum(db.docs.filter(d=>emitido(d)&&['FT','FR','ND','NC'].includes(d.tipo)&&ym(d.data)===per),d=>(d.tipo==='NC'?-1:1)*d.iva*d.cambio)}
function ivaDedutivel(per){return sum(db.fmov.filter(m=>mAct(m)&&m.tipo==='saida'&&m.suporte==='fiscal'&&ym(m.data)===per),ivaMT)}
const factBase=(d1,d2)=>sum(db.docs.filter(d=>emitido(d)&&['FT','FR','ND','NC'].includes(d.tipo)&&d.data>=d1&&d.data<=d2),d=>(d.tipo==='NC'?-1:1)*(d.total-d.iva)*d.cambio);
const folha=mes=>db.fsal.filter(s=>s.mes===mes);
function apurar(o){const p=o.periodo,y=+o.ano;
 if(o.tipo==='IVA'){const l=ivaLiquidado(p),d=ivaDedutivel(p);return{v:Math.max(0,r2(l-d)),txt:[['IVA liquidado nas facturas emitidas',mt(l)],['IVA dedutível nas facturas de fornecedores',mt(d)],[l-d>=0?'IVA a pagar':'IVA a crédito (reporta para o mês seguinte)',mt(Math.abs(l-d))]]}}
 if(o.tipo==='INSS'){const f=folha(p);if(!can('admin'))return null;const a=sum(f,s=>s.inssTrab),b=sum(f,s=>s.inssEmp);return{v:r2(a+b),txt:[['3 % descontado aos trabalhadores',mt(a)],['4 % a cargo da empresa',mt(b)],['Total a pagar ao INSS',mt(a+b)]]}}
 if(o.tipo==='IRPS'){if(!can('admin'))return null;const v=sum(folha(p),s=>s.irps);return{v,txt:[['IRPS retido nos salários de '+mlong(p),mt(v)]]}}
 if(o.tipo==='ISPC'){const q=+p.slice(-1),d1=`${y}-${pad(q*3-2)}-01`,d2=iso(new Date(y,q*3,0)),b=factBase(d1,d2),t=+finCfg().ispcTaxa||0,v=r2(b*t/100);return{v:v<500?0:v,txt:[['Facturado no trimestre (sem IVA)',mt(b)],['Taxa ISPC definida',pct(t)],['ISPC estimado',mt(v)+(v<500?' (inferior a 500 MT: só declara)':'')]]}}
 if(/^PEC/.test(o.tipo)){const b=factBase(`${y-1}-01-01`,`${y-1}-12-31`),a=Math.min(100000,Math.max(30000,b*0.005));return{v:r2(a/3),txt:[['Volume de negócios de '+(y-1),mt(b)],['0,5 % (entre 30 000 e 100 000 MT por ano)',mt(a)],['Cada uma das 3 prestações (antes de deduzir o pagamento por conta)',mt(a/3)]]}}
 if(o.tipo==='M22'){const r=resultado(String(y));return{v:r.irpc,txt:[['Proveitos (vendas sem IVA + outras receitas)',mt(r.prov)],['Custos registados',mt(r.custos)],['Resultado estimado',mt(r.res)],['+ custos que a AT pode não aceitar',mt(r.naoAceites)],['IRPC estimado a 32 %',mt(r.irpc)]]}}
 return null}

FV.obrigacoes=()=>{const fc=finCfg(),anos=[...new Set([TODAY.slice(0,4),...db.fobr.map(o=>String(o.ano))])].sort().reverse(),y=F.foA||'';
 let l=db.fobr.filter(o=>!y||String(o.ano)===y).sort((a,b)=>a.prazo.localeCompare(b.prazo)||a.tipo.localeCompare(b.tipo));
 const atr=l.filter(o=>obrSit(o).k==='atraso'),brev=l.filter(o=>['pendente','submetida'].includes(o.estado)&&o.prazo>=TODAY&&diff(o.prazo,TODAY)<=30);
 const pagas=sum(db.fobr.filter(o=>o.estado==='paga'&&(!y||String(o.ano)===y)),o=>o.valorPago);
 const anosGer=[];if(fc.inicio){for(let a=+fc.inicio.slice(0,4);a<=+TODAY.slice(0,4);a++)anosGer.push(a)}
 const falta=anosGer.filter(a=>!db.fobr.some(o=>o.ano===a));
 return head('Impostos e INSS',fc.regime?`${fc.regime==='ispc'?'ISPC (trimestral)':'Regime geral: IVA mensal e IRPC anual'}${fc.temTrabalhadores?' · com trabalhadores (INSS e IRPS mensais)':''} · início de actividade ${fd(fc.inicio)}`:'Defina primeiro o regime e a data de início em Contas e definições.',
  (can()?`${fc.regime?`<button class="btn" data-act="foGerar" data-id="${TODAY.slice(0,4)}">Gerar calendário de ${TODAY.slice(0,4)}</button>`:''}<button class="btn g" data-act="foNova">+ Outra obrigação</button>`:'')+`<button class="btn g" data-act="foExp">Exportar</button>`)+ftabs('obrigacoes')+
 (!fc.regime?`<div class="note"><span>O calendário depende do regime (geral ou ISPC), de haver trabalhadores e da data de início de actividade.</span>${can('admin')?'<a class="btn sm" href="#financas/contas">Definir agora</a>':''}</div>`:'')+
 (falta.length&&can()&&fc.regime?`<div class="note"><span>Faltam os calendários de <b>${falta.join(', ')}</b>. Gere-os para ver tudo o que devia ter sido declarado desde o início de actividade.</span><button class="btn sm" data-act="foGerarTodos">Gerar ${falta.join(' e ')}</button></div>`:'')+
 `<div class="kpis">${kpi('Em atraso',atr.length,atr.length?'a regularizar':'nada em atraso',atr.length?'bad':'ok')}${kpi('Nos próximos 30 dias',brev.length,brev[0]?'o próximo a '+fd(brev[0].prazo):'')}${kpi('Pago'+(y?' em '+y:''),mt0(pagas),db.fobr.filter(o=>o.estado==='paga'&&(!y||String(o.ano)===y)).length+' guias')}</div>`+
 chips('foAno',y,[['','Todos os anos'],...anos.map(a=>[a,a])])+
 tbl([['Prazo'],['Obrigação'],['Período'],['Valor','n'],['Situação'],['']],l.map(o=>{const s=obrSit(o),ap=o.valorPrevisto||(o.estado!=='paga'&&o.estado!=='dispensada'?(apurar(o)||{}).v:0);
  return`<tr class="${o.estado==='dispensada'?'off':''}"><td class="n ${s.k==='atraso'?'red':''}">${fd(o.prazo)}</td><td><b>${esc(o.nome)}</b>${o.guia?`<div class="mut sm">Guia ${esc(o.guia)}</div>`:''}${o.notas?`<div class="mut sm">${esc(o.notas)}</div>`:''}</td><td>${esc(perLab(o))}</td>
  <td class="n">${o.estado==='paga'?`<b>${mt(o.valorPago)}</b>`:ap?`<span title="${o.valorPrevisto?'apurado':'estimativa automática'}">${mt(ap)}${o.valorPrevisto?'':' *'}</span>`:''}</td><td>${pill(s)}</td>
  <td class="n">${can()?`<button class="btn g sm" data-act="foAbrir" data-id="${o.id}">${o.estado==='paga'||o.estado==='dispensada'?'Ver':'Tratar'}</button>`:''}</td></tr>`}),fc.regime?'Ainda não há obrigações. Carregue em “Gerar calendário”.':'Defina o regime fiscal para gerar o calendário.')+
 `<p class="hint">* Estimativa automática a partir da facturação, das despesas com factura e da folha de salários. O valor declarado é sempre o que o contabilista apurar. Prazos de 2026: IVA até ao fim do mês seguinte (dia 15 se não houver imposto a pagar), INSS até dia 10, IRPS e retenções até dia 20, Modelo 22 até 31 de Maio, Modelo 20 até 30 de Junho.</p>`};

function obrForm(id){const o=db.fobr.find(x=>x.id===id);if(!o)return;const ap=apurar(o),s=obrSit(o),mv=o.movimentoId&&db.fmov.find(m=>m.id===o.movimentoId);
 const anexos=(o.anexos||[]).map((a,i)=>`<li><button type="button" class="lk" data-act="foAnexo" data-id="${o.id}:${i}">${esc(a.n)}</button></li>`).join('');
 modal(esc(o.nome)+' · '+esc(perLab(o)),`<p style="margin-top:0">Prazo: <b>${fd(o.prazo)}</b> · ${pill(s)}</p>
 ${ap?card('Apuramento de apoio',`<table class="tots">${ap.txt.map(([k,v],i)=>`<tr class="${i===ap.txt.length-1?'big':''}"><td>${esc(k)}</td><td>${v}</td></tr>`).join('')}</table><p class="hint">Estimativa com os dados do sistema. Confirme com o contabilista antes de declarar.</p>`):''}
 ${mv?`<div class="note soft"><span>Paga em ${fd(o.dataPagamento)}: <b>${mt(o.valorPago)}</b> pela conta ${esc(contaNome(mv.contaId))}${o.guia?' · guia '+esc(o.guia):''}.</span><button class="btn g sm" data-act="fmVer" data-id="${mv.id}">Ver movimento</button></div>`:''}
 <form data-f="fobr" class="fg"><input type="hidden" name="id" value="${o.id}">
 <div><label for="fov">Valor apurado (MT)</label><input id="fov" name="valorPrevisto" type="number" step="0.01" min="0" value="${o.valorPrevisto||(ap?ap.v:'')||''}"></div>
 <div><label for="fog">N.º da guia / declaração</label><input id="fog" name="guia" value="${esc(o.guia||'')}"></div>
 <div><label for="fos">Declarada em</label><input id="fos" name="dataSubmissao" type="date" value="${o.dataSubmissao||''}" max="${TODAY}"></div>
 <div><label for="foe">Situação</label><select id="foe" name="estado">${opt(Object.entries(OBR_EST).map(([k,v])=>[k,v[0]]).filter(x=>x[0]!=='paga'||o.estado==='paga'),o.estado)}</select></div>
 <div class="w2"><label for="fof">Anexar declaração / guia / comprovativo</label><input id="fof" type="file" accept="image/*,application/pdf" multiple>${anexos?`<ul class="hist" style="margin-top:8px">${anexos}</ul>`:''}</div>
 <div class="w2"><label for="fon">Notas</label><textarea id="fon" name="notas" rows="2">${esc(o.notas||'')}</textarea></div>
 <div class="w acts"><button class="btn">Guardar</button>${o.estado!=='paga'&&o.estado!=='dispensada'?`<button type="button" class="btn g" data-act="foPagar" data-id="${o.id}">Registar pagamento</button>`:''}${ap&&!ap.v&&o.estado==='pendente'?'<span class="hint">Sem imposto a pagar: entregue a declaração, preencha “Declarada em” e grave.</span>':''}<button type="button" class="btn g" data-act="close">Voltar</button>${can('admin')&&o.estado!=='paga'?`<button type="button" class="btn g d push" data-act="foDel" data-id="${o.id}">Apagar</button>`:''}</div></form>`,true)}
FORMS.fobr=(v,f)=>{const o=db.fobr.find(x=>x.id===v.id),files=[...(f.querySelector('#fof').files||[])];
 const x={valorPrevisto:r2(+v.valorPrevisto||0),guia:v.guia.trim(),dataSubmissao:v.dataSubmissao||null,notas:v.notas.trim()};if(v.estado&&o.estado!=='paga')x.estado=v.estado;
 if(x.dataSubmissao&&x.estado==='pendente')x.estado='submetida';
 run(async()=>{const r=await upd('fobr',o.id,x);if(files.length)await anexar('fobr',r,files);closeModal()},'Obrigação actualizada.')};
function obrPagarForm(id){const o=db.fobr.find(x=>x.id===id),ap=apurar(o);
 modal('Pagamento · '+esc(o.nome),`<form data-f="fopag" class="fg"><input type="hidden" name="id" value="${o.id}">
 <div class="w2"><label for="fpc">Conta de onde saiu</label><select id="fpc" name="conta" required>${contasOpt((db.fcontas.find(c=>c.padrao)||{}).id)}</select></div>
 <div><label for="fpv">Valor pago (MT)</label><input id="fpv" name="valor" type="number" step="0.01" min="0.01" required value="${o.valorPrevisto||(ap&&ap.v)||''}"></div>
 <div><label for="fpd">Data</label><input id="fpd" name="data" type="date" value="${TODAY}" max="${TODAY}" required></div>
 <div class="w2"><label for="fpg">N.º da guia / referência do pagamento</label><input id="fpg" name="guia" value="${esc(o.guia||'')}"></div>
 <p class="hint w">Cria a saída na conta escolhida, com a categoria certa, e marca a obrigação como paga. Multas e juros pagos à parte registam-se como despesa na categoria “Multas e juros de mora”.</p>
 <div class="w acts"><button class="btn">Registar pagamento</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)}
FORMS.fopag=v=>{closeModal();run(async()=>{await rpc('fin_pagar_obrigacao',{p_id:v.id,p_conta:v.conta,p_valor:+v.valor,p_data:v.data,p_guia:v.guia||''});await Promise.all([refetchTable('fobr'),refetchTable('fmov')])},'Pagamento registado.')};
function obrNovaForm(){modal('Outra obrigação',`<form data-f="fonova" class="fg"><div class="w"><label for="fnn">Obrigação</label><input id="fnn" name="nome" required placeholder="Ex.: Taxa de licenciamento municipal 2027"></div>
 <div><label for="fnp">Prazo</label><input id="fnp" name="prazo" type="date" required></div><div><label for="fnv">Valor previsto (MT)</label><input id="fnv" name="valor" type="number" step="0.01" min="0"></div>
 <div class="w"><label for="fno">Notas</label><input id="fno" name="notas"></div><div class="w acts"><button class="btn">Criar</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)}
FORMS.fonova=v=>run(async()=>{await ins('fobr',{tipo:'OUTRA',nome:v.nome.trim(),periodo:v.prazo+'·'+uid(),ano:+v.prazo.slice(0,4),prazo:v.prazo,valorPrevisto:r2(+v.valor||0),notas:v.notas.trim()});closeModal()},'Obrigação criada.');

/* ---------- pessoal e salários (só administradores) ---------- */
FV.pessoal=()=>{const mes=F.fsM||TODAY.slice(0,7),f=folha(mes),ps=[...db.fpes].sort((a,b)=>(b.activo-a.activo)||a.nome.localeCompare(b.nome));
 const meses=[...new Set([TODAY.slice(0,7),...db.fsal.map(s=>s.mes)])].sort().reverse(),pagos=f.filter(s=>s.movimentoId&&db.fmov.some(m=>m.id===s.movimentoId&&mAct(m)));
 const tot=k=>sum(f,s=>s[k]);
 return head('Pessoal e salários','Folha mensal, INSS (4 % empresa + 3 % trabalhador) e IRPS retido.',`<button class="btn" data-act="fpNovo">+ Pessoa</button>`)+ftabs('pessoal')+
 (!finCfg().temTrabalhadores&&ps.some(p=>p.activo)?`<div class="note"><span>Há pessoas activas mas nas definições diz que a ECOAI não tem trabalhadores. Actualize para o calendário incluir INSS e IRPS.</span><a class="btn sm" href="#financas/contas">Actualizar</a></div>`:'')+
 card('Pessoas',tbl([['Nome'],['Cargo'],['INSS'],['NUIT'],['Salário base','n'],['Subsídios','n'],['']],ps.map(p=>`<tr class="${p.activo?'':'off'}"><td><b>${esc(p.nome)}</b>${p.dataAdmissao?`<div class="mut sm">desde ${fd(p.dataAdmissao)}</div>`:''}</td><td>${esc(p.cargo)}</td><td>${p.inssNumero?esc(p.inssNumero):'<span class="amb">sem n.º</span>'}</td><td>${esc(p.nuit||'—')}</td><td class="n">${mt(p.salarioBase)}</td><td class="n">${p.subsidios?mt(p.subsidios):''}</td><td class="n"><button class="btn g sm" data-act="fpEdit" data-id="${p.id}">Editar</button></td></tr>`),'Ainda não há pessoas. Se ninguém recebe salário da ECOAI, não precisa de preencher.'))+
 card('Folha de '+mlong(mes),`<div class="filters"><select data-ff="fsM" aria-label="Mês">${meses.map(k=>`<option value="${k}" ${k===mes?'selected':''}>${mlong(k)}</option>`).join('')}</select>
  <button class="btn g" data-act="fsGerar">Gerar / completar folha</button>${f.length?`<button class="btn" data-act="fsPagar" ${pagos.length===f.length?'disabled':''}>Pagar salários líquidos</button><button class="btn g" data-act="fsRecibos">Recibos de vencimento</button><button class="btn g" data-act="fsExp">Exportar (INSS)</button>`:''}</div>`+
  tbl([['Pessoa'],['Bruto','n'],['INSS 3 %','n'],['IRPS','n'],['Outros desc.','n'],['Líquido','n'],['INSS 4 % (empresa)','n'],['Pago']],f.map(s=>{const p=db.fpes.find(x=>x.id===s.pessoaId)||{},pg=pagos.includes(s);
   return`<tr class="rowlink" data-act="fsEdit" data-id="${s.id}"><td><b>${esc(p.nome||'—')}</b></td><td class="n">${num(s.bruto)}</td><td class="n">${num(s.inssTrab)}</td><td class="n">${s.irps?num(s.irps):'<span class="amb">0,00</span>'}</td><td class="n">${s.outrosDesc?num(s.outrosDesc):''}</td><td class="n"><b>${num(s.liquido)}</b></td><td class="n">${num(s.inssEmp)}</td><td>${pg?'<span class="tag ok">Pago</span>':'<span class="tag blue">Por pagar</span>'}</td></tr>`}).concat(f.length?[`<tr class="tot"><td>Total</td><td class="n">${num(tot('bruto'))}</td><td class="n">${num(tot('inssTrab'))}</td><td class="n">${num(tot('irps'))}</td><td class="n">${num(tot('outrosDesc'))}</td><td class="n">${num(tot('liquido'))}</td><td class="n">${num(tot('inssEmp'))}</td><td></td></tr>`]:[]),'Sem folha neste mês. Carregue em “Gerar / completar folha”.')+
  `<p class="hint">O <b>IRPS</b> retido depende da tabela de retenção da AT e da situação de cada trabalhador: o sistema não o calcula sozinho. Clique na linha para o indicar. Ao pagar, entra uma saída por pessoa (valor líquido). O INSS (7 %) e o IRPS pagam-se depois em <a href="#financas/obrigacoes">Impostos e INSS</a>.</p>`)};
function pesForm(id){const p=id?db.fpes.find(x=>x.id===id):{activo:true,salarioBase:0,subsidios:0};
 modal(id?'Editar pessoa':'Nova pessoa',`<form data-f="fpes" class="fg"><input type="hidden" name="id" value="${id||''}">
 <div class="w2"><label for="pn">Nome completo</label><input id="pn" name="nome" value="${esc(p.nome||'')}" required minlength="3"></div><div class="w2"><label for="pc">Cargo / função</label><input id="pc" name="cargo" value="${esc(p.cargo||'')}"></div>
 <div><label for="pb">N.º do BI</label><input id="pb" name="bi" value="${esc(p.bi||'')}"></div><div><label for="pnu">NUIT</label><input id="pnu" name="nuit" value="${esc(p.nuit||'')}" inputmode="numeric"></div>
 <div><label for="pi">N.º de beneficiário INSS</label><input id="pi" name="inssNumero" value="${esc(p.inssNumero||'')}"></div><div><label for="pt">Telefone</label><input id="pt" name="tel" value="${esc(p.tel||'')}" inputmode="tel"></div>
 <div><label for="psb">Salário base (MT)</label><input id="psb" name="salarioBase" type="number" step="0.01" min="0" value="${p.salarioBase}"></div><div><label for="pss">Subsídios fixos (MT)</label><input id="pss" name="subsidios" type="number" step="0.01" min="0" value="${p.subsidios}"></div>
 <div><label for="pa">Admissão</label><input id="pa" name="dataAdmissao" type="date" value="${p.dataAdmissao||''}"></div><div><label for="ps">Saída</label><input id="ps" name="dataSaida" type="date" value="${p.dataSaida||''}"></div>
 <div class="w2"><label for="pco">Conta / M-Pesa para o salário</label><input id="pco" name="conta" value="${esc(p.conta||'')}"></div><div class="w2"><label for="pno">Notas</label><input id="pno" name="notas" value="${esc(p.notas||'')}"></div>
 ${id?`<div class="w">${chk('activo','Activo (entra na folha)',p.activo)}</div>`:''}
 <div class="w acts"><button class="btn">${id?'Guardar':'Criar'}</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`,true)}
FORMS.fpes=v=>{const o={nome:v.nome.trim(),cargo:v.cargo.trim(),bi:v.bi.trim(),nuit:v.nuit.trim(),inssNumero:v.inssNumero.trim(),tel:v.tel.trim(),salarioBase:r2(+v.salarioBase||0),subsidios:r2(+v.subsidios||0),dataAdmissao:v.dataAdmissao||null,dataSaida:v.dataSaida||null,conta:v.conta.trim(),notas:v.notas.trim()};if(v.id)o.activo=!!v.activo;
 run(async()=>{v.id?await upd('fpes',v.id,o):await ins('fpes',o);closeModal()},'Guardado.')};
PERM.fpes='admin';PERM.fsal='admin';PERM.fspag='admin';
const calcSal=(b,irps,outros)=>{b=r2(+b||0);const t=r2(b*0.03),e=r2(b*0.04);return{bruto:b,inssTrab:t,inssEmp:e,irps:r2(+irps||0),outrosDesc:r2(+outros||0),liquido:r2(b-t-(+irps||0)-(+outros||0))}};
function salForm(id){const s=db.fsal.find(x=>x.id===id),p=db.fpes.find(x=>x.id===s.pessoaId)||{},pg=s.movimentoId&&db.fmov.some(m=>m.id===s.movimentoId&&mAct(m));
 modal('Salário de '+esc(p.nome||'')+' · '+mlong(s.mes),`<form data-f="fsal" class="fg"><input type="hidden" name="id" value="${s.id}">
 <div><label for="sb">Remuneração bruta</label><input id="sb" name="bruto" type="number" step="0.01" min="0" value="${s.bruto}" ${pg?'disabled':''}></div>
 <div><label for="si">IRPS retido</label><input id="si" name="irps" type="number" step="0.01" min="0" value="${s.irps}" ${pg?'disabled':''}></div>
 <div><label for="so">Outros descontos</label><input id="so" name="outrosDesc" type="number" step="0.01" min="0" value="${s.outrosDesc}" ${pg?'disabled':''}></div>
 <div class="w2"><label for="sn">Notas</label><input id="sn" name="notas" value="${esc(s.notas||'')}"></div>
 <p class="hint w">O INSS (3 % e 4 %) e o líquido são recalculados ao gravar.${pg?' <b>Este salário já foi pago:</b> para o alterar, anule primeiro o movimento do pagamento.':''}</p>
 <div class="w acts"><button class="btn">Guardar</button><button type="button" class="btn g" data-act="close">Voltar</button>${!pg?`<button type="button" class="btn g d push" data-act="fsDel" data-id="${s.id}">Tirar da folha</button>`:''}</div></form>`)}
FORMS.fsal=v=>{const s=db.fsal.find(x=>x.id===v.id),pg=s.movimentoId&&db.fmov.some(m=>m.id===s.movimentoId&&mAct(m));
 const o=pg?{notas:v.notas.trim()}:{...calcSal(v.bruto,v.irps,v.outrosDesc),notas:v.notas.trim()};if(o.liquido<0)return toast('Os descontos são maiores do que o salário.',1);
 run(async()=>{await upd('fsal',s.id,o);closeModal()},'Salário actualizado.')};
function salPagarForm(){const mes=F.fsM||TODAY.slice(0,7);
 modal('Pagar salários de '+mlong(mes),`<form data-f="fspag" class="fg"><input type="hidden" name="mes" value="${mes}">
 <div class="w2"><label for="spc">Conta</label><select id="spc" name="conta" required>${contasOpt((db.fcontas.find(c=>c.padrao)||{}).id)}</select></div><div class="w2"><label for="spd">Data</label><input id="spd" name="data" type="date" value="${TODAY}" max="${TODAY}" required></div>
 <p class="hint w">Cria uma saída por pessoa com o valor líquido. Imprima os recibos de vencimento e peça a assinatura de cada trabalhador.</p>
 <div class="w acts"><button class="btn">Pagar</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)}
FORMS.fspag=v=>{closeModal();run(async()=>{const n=await rpc('fin_pagar_salarios',{p_mes:v.mes,p_conta:v.conta,p_data:v.data});await Promise.all([refetchTable('fsal'),refetchTable('fmov')]);toast(n+' pagamento'+(n===1?'':'s')+' registado'+(n===1?'':'s')+'.');return n})};
function recibosVencimento(mes,lista){const f=lista||folha(mes);if(!f.length)return toast('Não há folha neste mês.',1);
 printHtml(f.map(s=>{const p=db.fpes.find(x=>x.id===s.pessoaId)||{};return`<article class="paper"><header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div><div class="p-tit"><h3>Recibo de vencimento</h3><div class="p-num">${mlong(s.mes)}</div></div></header>
 <section class="p-cli"><div><h4>Trabalhador</h4><b>${esc(p.nome||'')}</b>${p.cargo?`<span>${esc(p.cargo)}</span>`:''}${p.bi?`<span>BI ${esc(p.bi)}</span>`:''}</div><div><h4>Identificação</h4><span>NUIT ${esc(p.nuit||'—')}</span><span>INSS ${esc(p.inssNumero||'—')}</span></div></section>
 <table class="p-lin"><thead><tr><th>Descrição</th><th class="n">Abonos</th><th class="n">Descontos</th></tr></thead><tbody><tr><td>Remuneração</td><td class="n">${num(s.bruto)}</td><td></td></tr><tr><td>INSS (3 %)</td><td></td><td class="n">${num(s.inssTrab)}</td></tr><tr><td>IRPS</td><td></td><td class="n">${num(s.irps)}</td></tr>${s.outrosDesc?`<tr><td>Outros descontos</td><td></td><td class="n">${num(s.outrosDesc)}</td></tr>`:''}</tbody></table>
 <div class="paper-tot p-tot"><table><tr class="big"><td>Líquido a receber</td><td>${mt(s.liquido)}</td></tr></table></div><p class="p-ext"><b>Por extenso:</b> ${esc(extenso(s.liquido))}.</p>
 <div class="p-ass"><div><span></span>O trabalhador</div><div>${assinaturaImg('FIN')}<span></span>Pela ${esc(db.cfg.nome)}</div></div><footer class="p-foot"><span>Contribuição da entidade empregadora para o INSS (4 %): ${mt(s.inssEmp)}</span><span>${mlong(s.mes)}</span></footer></article>`}).join(''),'Recibos '+mes)}

/* ---------- regularização ---------- */
FV.regularizar=()=>{const l=[...db.ftar].sort((a,b)=>a.ordem-b.ordem),g=[...new Set(l.map(t=>t.grupo))],feitos=l.filter(t=>t.feito).length,fc=finCfg();
 const ys=db.fmov.filter(m=>mAct(m)&&m.tipo==='saida'),cobv=sum(ys.filter(m=>['fiscal','bancario','proprio'].includes(m.suporte)),movMT),tv=sum(ys,movMT);
 const diag=[[!!db.cfg.nuit,'NUIT da empresa nas definições da facturação',db.cfg.nuit?'NUIT '+esc(db.cfg.nuit):'<a href="#definicoes">Preencher em Definições</a>'],
  [!!fc.regime&&!!fc.inicio,'Regime fiscal e data de início de actividade',fc.regime?(fc.regime==='ispc'?'ISPC':'Regime geral')+' desde '+fd(fc.inicio):'<a href="#financas/contas">Definir</a>'],
  [!db.fobr.some(o=>obrSit(o).k==='atraso'),'Declarações e pagamentos em dia',db.fobr.filter(o=>obrSit(o).k==='atraso').length+' em atraso · <a href="#financas/obrigacoes">ver</a>'],
  [!semDoc().length,'Despesas com documento',tv?pct(cobv/tv*100)+' do valor com documento fiscal ou bancário; '+semDoc().length+' sem documento':'sem despesas registadas'],
  [!extPorTratar().length&&db.fext.length>0,'Extractos bancários importados e conciliados',db.fext.length?extPorTratar().length+' linhas por conciliar':'nenhum extracto importado · <a href="#financas/extractos">importar</a>'],
  [!fc.temTrabalhadores||db.fpes.filter(p=>p.activo).every(p=>p.inssNumero),'Trabalhadores inscritos no INSS',fc.temTrabalhadores?(can('admin')?db.fpes.filter(p=>p.activo&&!p.inssNumero).length+' sem n.º de INSS':'—'):'sem trabalhadores declarados']];
 return head('Regularização da empresa',`${feitos} de ${l.length} passos feitos`,can()?'<button class="btn g" data-act="ftNova">+ Passo</button>':'')+ftabs('regularizar')+
 `<div class="prog"><i style="width:${l.length?feitos/l.length*100:0}%"></i></div>`+
 card('Diagnóstico automático',`<ul class="diag">${diag.map(([ok,t,d])=>`<li class="${ok?'ok':'bad'}"><b>${ok?'✓':'!'}</b><span>${t}<em>${d}</em></span></li>`).join('')}</ul>`)+
 g.map(x=>card(esc(x),`<ul class="todo">${l.filter(t=>t.grupo===x).map(t=>`<li class="${t.feito?'done':''}"><label class="ck"><input type="checkbox" data-ff="ftFeito" data-id="${t.id}" ${t.feito?'checked':''} ${can()?'':'disabled'}><b>${esc(t.titulo)}</b></label>${t.detalhe?`<p>${esc(t.detalhe)}</p>`:''}${t.notas?`<p class="nt">📝 ${esc(t.notas)}</p>`:''}<div class="mut sm">${t.feito&&t.feitoEm?'Feito a '+fd(t.feitoEm)+' · ':''}${can()?`<button class="lk" data-act="ftNotas" data-id="${t.id}">${t.notas?'Editar nota':'Acrescentar nota'}</button>`:''}</div></li>`).join('')}</ul>`)).join('')+
 `<p class="hint">Esta lista é um guia prático, não substitui o contabilista nem a confirmação na Autoridade Tributária e no INSS. As regras citadas são as de 2026 (Lei 9/2025 do ISPC, Lei 10/2025 do IVA, Decreto 51/2017 do INSS).</p>`};

/* ---------- relatórios ---------- */
function resultado(y){const fc=finCfg(),d1=y+'-01-01',d2=y+'-12-31',vendas=factBase(d1,d2);
 const mv=db.fmov.filter(m=>mAct(m)&&m.data.startsWith(y)&&m.tipo!=='transferencia');
 const outras=sum(mv.filter(m=>m.tipo==='entrada'&&(fcat(m.categoriaId)||{}).resultado),movMT);
 const custosL=mv.filter(m=>m.tipo==='saida'&&(!m.categoriaId||(fcat(m.categoriaId)||{}).resultado));
 const custoDe=m=>fc.regime==='ispc'?movMT(m):r2(movMT(m)-ivaMT(m));
 const grupos=new Map();custosL.forEach(m=>{const c=fcat(m.categoriaId),g=c?c.grupo:'Por classificar';const o=grupos.get(g)||{v:0,cats:new Map()};o.v=r2(o.v+custoDe(m));const cn=c?c.nome:'Por classificar';o.cats.set(cn,r2((o.cats.get(cn)||0)+custoDe(m)));grupos.set(g,o)});
 const custos=sum(custosL,custoDe),prov=r2(vendas+outras),res=r2(prov-custos);
 const naoAceites=sum(custosL.filter(m=>{const c=fcat(m.categoriaId);return m.suporte==='pendente'||(c&&c.aceite==='nao')}),custoDe);
 const internos=sum(custosL.filter(m=>m.suporte==='interno'),custoDe);
 const irpc=r2(Math.max(0,res+naoAceites)*0.32);
 return{vendas,outras,prov,custos,res,grupos,naoAceites,internos,irpc}}
FV.relatorios=()=>{const T=F.frT,y=F.frA||TODAY.slice(0,4),anos=[...new Set([TODAY.slice(0,4),...db.fmov.map(m=>m.data.slice(0,4))])].sort().reverse();
 let body='';
 if(T==='caixa'){const ks=Array.from({length:12},(_,i)=>y+'-'+pad(i+1));let ac=0;const ser=ks.map(k=>{const l=movsMes(k),e=entradasMT(l),s=saidasMT(l);ac=r2(ac+e-s);return{k,e,s,ac}});const mx=Math.max(1,...ser.flatMap(s=>[s.e,s.s]));
  body=card('Entradas e saídas · '+y,bars(ser.map(s=>({l:mlab(s.k),v:[s.e,s.s],t:mlong(s.k)})),mx,['Entradas','Saídas']))+tbl([['Mês'],['Entradas','n'],['Saídas','n'],['Diferença','n'],['Acumulado no ano','n']],ser.map(s=>`<tr><td>${mlong(s.k)}</td><td class="n">${s.e?mt(s.e):''}</td><td class="n">${s.s?mt(s.s):''}</td><td class="n ${s.e-s.s<0?'red':''}">${s.e||s.s?mt(s.e-s.s):''}</td><td class="n">${mt(s.ac)}</td></tr>`).concat([`<tr class="tot"><td>Total</td><td class="n">${mt(sum(ser,s=>s.e))}</td><td class="n">${mt(sum(ser,s=>s.s))}</td><td class="n">${mt(sum(ser,s=>s.e-s.s))}</td><td></td></tr>`]));
  FREL=()=>[['Mês','Entradas (MT)','Saídas (MT)','Diferença','Acumulado'],...ser.map(s=>[s.k,s.e,s.s,s.e-s.s,s.ac])]}
 else if(T==='resultado'){const r=resultado(y),fc=finCfg(),ispc=factBase(y+'-01-01',y+'-12-31')*(+fc.ispcTaxa||0)/100;
  body=`<div class="kpis">${kpi('Proveitos',mt0(r.prov),'vendas sem IVA + outras receitas')}${kpi('Custos',mt0(r.custos),fc.regime==='ispc'?'com IVA':'sem o IVA dedutível')}${kpi('Resultado estimado',mt0(r.res),'',r.res<0?'bad':'ok')}${kpi('IRPC estimado (32 %)',mt0(r.irpc),'se ficar no regime geral')}${kpi('ISPC estimado ('+pct(+fc.ispcTaxa||0)+')',mt0(ispc),'se optar pelo ISPC')}</div>`+
  card('Demonstração de resultados simplificada · '+y,`<table class="tots"><tr><td><b>Vendas e serviços</b> (facturação emitida, sem IVA)</td><td>${mt(r.vendas)}</td></tr><tr><td><b>Outras receitas</b> (subsídios, juros…)</td><td>${mt(r.outras)}</td></tr><tr class="big"><td>Total de proveitos</td><td>${mt(r.prov)}</td></tr>
  ${[...r.grupos].sort((a,b)=>b[1].v-a[1].v).map(([g,o])=>`<tr><td><b>${esc(g)}</b><div class="mut sm">${[...o.cats].map(([c,v])=>esc(c)+': '+mt0(v)).join(' · ')}</div></td><td>−${mt(o.v)}</td></tr>`).join('')}
  <tr class="big"><td>Resultado antes de impostos</td><td>${mt(r.res)}</td></tr></table>
  <p class="hint">Custos sem documento ou não aceites (somam ao lucro tributável): <b>${mt(r.naoAceites)}</b>. Custos só com comprovativo interno: <b>${mt(r.internos)}</b> (aceitação a confirmar com o contabilista). Investimentos (equipamento) não entram aqui: o contabilista calcula as amortizações. Isto é uma estimativa de gestão, não substitui a contabilidade organizada.</p>`);
  FREL=()=>[['Rubrica','Valor (MT)'],['Vendas e serviços (sem IVA)',r.vendas],['Outras receitas',r.outras],...[...r.grupos].flatMap(([g,o])=>[...o.cats].map(([c,v])=>[g+' — '+c,-v])),['Resultado',r.res],['Custos não aceites / sem documento',r.naoAceites],['IRPC estimado 32%',r.irpc],['ISPC estimado',ispc]]}
 else if(T==='categorias'){const l=db.fmov.filter(m=>mAct(m)&&m.data.startsWith(y)&&m.tipo!=='transferencia'),mp=new Map();l.forEach(m=>{const c=fcat(m.categoriaId),k=(m.tipo==='entrada'?'Entradas · ':'Saídas · ')+(c?c.grupo+' — '+c.nome:'Por classificar');const o=mp.get(k)||{v:0,n:0,t:m.tipo};o.v=r2(o.v+movMT(m));o.n++;mp.set(k,o)});
  const rows=[...mp].sort((a,b)=>a[1].t.localeCompare(b[1].t)||b[1].v-a[1].v);
  body=tbl([['Categoria'],['Movimentos','n'],['Valor (MT)','n']],rows.map(([k,o])=>`<tr><td>${esc(k)}</td><td class="n">${o.n}</td><td class="n">${mt(o.v)}</td></tr>`),'Sem movimentos neste ano.');FREL=()=>[['Categoria','Movimentos','Valor (MT)'],...rows.map(([k,o])=>[k,o.n,o.v])]}
 else if(T==='documentos'){const l=db.fmov.filter(m=>mAct(m)&&m.tipo==='saida'&&m.data.startsWith(y)&&m.suporte!=='fiscal'&&m.suporte!=='proprio').sort((a,b)=>a.data.localeCompare(b.data));
  body=`<div class="kpis">${['bancario','interno','pendente'].map(k=>kpi(SUPORTE[k].l,mt0(sum(l.filter(m=>m.suporte===k),movMT)),l.filter(m=>m.suporte===k).length+' despesas',k==='pendente'&&l.some(m=>m.suporte===k)?'bad':'')).join('')}</div>`+
  tbl([['Data'],['Despesa'],['Documento'],['Valor (MT)','n']],l.map(m=>`<tr class="rowlink" data-act="fmVer" data-id="${m.id}"><td>${fd(m.data)}</td><td>${esc(m.descricao)}<div class="mut sm">${esc(m.entidade||m.cidNome||'')}</div></td><td>${supTag(m)} ${m.cidNumero?esc(m.cidNumero):''}</td><td class="n">${mt(movMT(m))}</td></tr>`),'Todas as despesas deste ano têm factura. 👏');
  FREL=()=>[['Data','Descrição','Entidade','Documento','N.º','Valor (MT)'],...l.map(m=>[m.data,m.descricao,m.entidade||m.cidNome,SUPORTE[m.suporte].l,m.cidNumero||m.docNumero,movMT(m)])]}
 else if(T==='contabilista'){const per=F.frP||'ano',ks=per==='ano'?y:per;const l=db.fmov.filter(m=>m.data.startsWith(ks)).sort((a,b)=>a.data.localeCompare(b.data));
  body=card('Pacote mensal para o contabilista',`<p>Exporta, para o período escolhido: todos os movimentos (com conta, categoria, documento, NUIT, IVA e anexos), os comprovativos internos, a facturação emitida e as obrigações. Envie os ficheiros e os anexos ao contabilista todos os meses.</p>
  <div class="filters"><select data-ff="frP" aria-label="Período"><option value="ano">Ano ${y} inteiro</option>${Array.from({length:12},(_,i)=>y+'-'+pad(i+1)).map(k=>`<option value="${k}" ${k===per?'selected':''}>${mlong(k)}</option>`).join('')}</select></div>
  <div class="acts"><button class="btn" data-act="frPacote" data-id="mov">Movimentos (Excel)</button><button class="btn g" data-act="frPacote" data-id="docs">Facturação emitida (Excel)</button><button class="btn g" data-act="frPacote" data-id="obr">Obrigações (Excel)</button><button class="btn g" data-act="frPacote" data-id="cid">Imprimir os CID do período</button></div>
  <p class="hint">${l.length} movimentos no período. Os anexos abrem-se a partir de cada movimento (ligações temporárias e privadas).</p>`);FREL=()=>movRows(l)}
 return head('Relatórios financeiros','Valores em meticais.',`<button class="btn g" data-act="frExp">Exportar (Excel)</button>`)+ftabs('relatorios')+
 chips('frTipo',T,[['caixa','Entradas e saídas'],['resultado','Resultado e impostos'],['categorias','Por categoria'],['documentos','Despesas sem factura'],['contabilista','Pacote do contabilista']])+`<div class="filters"><select data-ff="frA" aria-label="Ano">${anos.map(a=>`<option ${a===y?'selected':''}>${a}</option>`).join('')}</select></div>`+body};
let FREL=()=>[];
const movRows=l=>[['Data','Tipo','Conta','Moeda','Valor','Câmbio','Valor (MT)','Categoria','Grupo','Descrição','Entidade','NUIT','Documento','N.º documento','Data doc.','IVA dedutível (MT)','CID','Recebido por (CID)','BI (CID)','Motivo (CID)','Anexos','Estado','Notas'],
 ...l.map(m=>{const c=fcat(m.categoriaId),cc=fconta(m.contaId);return[m.data,m.tipo==='transferencia'?'transferência → '+contaNome(m.contaDestinoId):m.tipo,cc?cc.nome:'',cc?cc.moeda:'MZN',m.valor,m.cambio,movMT(m),c?c.nome:'',c?c.grupo:'',m.descricao,m.entidade,m.entidadeNuit,(SUPORTE[m.suporte]||{}).l||'',m.docNumero,m.docData||'',ivaMT(m),m.cidNumero||'',m.cidNome,m.cidBi,m.cidMotivo,(m.anexos||[]).length,m.estado+(m.motivoAnulacao?' ('+m.motivoAnulacao+')':''),m.notas]})];

/* ---------- contas, categorias e definições ---------- */
FV.contas=()=>{const fc=finCfg(),A=can('admin');
 return head('Contas e definições','Contas da empresa, categorias e regime fiscal.',A?`<button class="btn" data-act="fcNova">+ Conta</button><button class="btn g" data-act="fkNova">+ Categoria</button>`:'')+ftabs('contas')+
 card('Regime fiscal e calendário',A?`<form data-f="fcfg" class="fg">
  <div class="w2"><label for="cr">Regime</label><select id="cr" name="regime"><option value="">— por definir —</option>${opt([['geral','Regime geral: IRPC + IVA (mensal)'],['ispc','ISPC: imposto simplificado trimestral']],fc.regime)}</select></div>
  <div><label for="ci">Início de actividade (alvará / M02)</label><input id="ci" name="inicio" type="date" value="${fc.inicio||''}" max="${TODAY}"></div>
  <div><label for="ct2">Taxa ISPC (%)</label><input id="ct2" name="ispcTaxa" type="number" step="0.1" min="0" max="20" value="${fc.ispcTaxa}"></div>
  <div class="w2">${chk('temTrabalhadores','A ECOAI paga salários (há INSS e IRPS todos os meses)',fc.temTrabalhadores)}</div>
  <div class="w2">${chk('retemTerceiros','A ECOAI retém imposto quando paga a prestadores (Modelo 39 / 19)',fc.retemTerceiros)}</div>
  <p class="hint w">Desde 2026 já não há regime de isenção nem simplificado do IVA: ou regime geral, ou ISPC (até 4 000 000 MT/ano). No ISPC, a prestação de serviços paga 12 % (serviços técnicos) ou 15 % (profissões liberais e consultoria) sobre o que factura. Decida com o contabilista: em Relatórios → Resultado e impostos vê as duas estimativas lado a lado.</p>
  <div class="w acts"><button class="btn">Guardar</button>${FIN_ON()?'<button type="button" class="btn g" data-act="fiRecibos">Trazer recibos antigos da facturação</button>':''}</div></form>`:`<p>${fc.regime?esc(fc.regime==='ispc'?'ISPC':'Regime geral'):'Por definir'} · início ${fd(fc.inicio)}</p>`)+
 card('Contas',tbl([['Conta'],['Moeda'],['Saldo inicial','n'],['Recibos que caem aqui'],['Saldo actual','n'],['']],contasOrd().map(c=>`<tr class="${c.activa?'':'off'}"><td><b>${esc(c.nome)}</b>${c.padrao?' <span class="tag blue">por defeito</span>':''}<div class="mut sm">${esc([c.tipo,c.banco,c.numero].filter(Boolean).join(' · '))}</div></td><td>${c.moeda}</td><td class="n">${money(c.saldoInicial,c.moeda)}<div class="mut sm">a ${fd(c.dataInicial)}</div></td><td class="sm">${(c.metodos||[]).map(esc).join(', ')||'—'}</td><td class="n"><b>${money(saldoConta(c),c.moeda)}</b></td><td class="n">${A?`<button class="btn g sm" data-act="fcEdit" data-id="${c.id}">Editar</button>`:''}</td></tr>`),'Sem contas.'))+
 card('Categorias',`<p class="hint" style="margin-top:0">“Resultado”: entra no cálculo do lucro. “Aceite”: a AT aceita normalmente como custo (com factura); “limitado”: aceite com limites ou só com documento; “não”: não reduz o imposto.</p>`+tbl([['Código'],['Categoria'],['Tipo'],['Resultado'],['Aceite'],['']],[...db.fcats].sort((a,b)=>a.ordem-b.ordem).map(c=>`<tr class="${c.activa?'':'off'}"><td class="mut">${esc(c.codigo)}</td><td><b>${esc(c.nome)}</b><div class="mut sm">${esc(c.grupo)}</div></td><td>${c.tipo==='entrada'?'Entrada':'Saída'}</td><td>${c.resultado?'Sim':'Não'}</td><td>${{sim:'Sim',limitado:'Limitado',nao:'Não'}[c.aceite]}</td><td class="n">${A?`<button class="btn g sm" data-act="fkEdit" data-id="${c.id}">Editar</button>`:''}</td></tr>`)))};
PERM.fcfg='admin';PERM.fconta='admin';PERM.fcat='admin';
FORMS.fcfg=v=>{const fin={regime:v.regime,inicio:v.inicio||'',ispcTaxa:+v.ispcTaxa||0,temTrabalhadores:!!v.temTrabalhadores,retemTerceiros:!!v.retemTerceiros};const dados={...db.cfg,fin};
 run(async()=>{const {error}=await sb.from('config').update({dados}).eq('id',1);if(error)throw error;db.cfg=dados},'Definições guardadas. Gere agora o calendário em Impostos e INSS.')};
const METODOS_ALL=()=>[...new Set([...METODOS,...db.fcontas.flatMap(c=>c.metodos||[])])];
function contaForm(id){const c=id?fconta(id):{tipo:'Banco',moeda:'MZN',saldoInicial:0,dataInicial:TODAY.slice(0,4)+'-01-01',metodos:[],activa:true};
 modal(id?'Editar conta':'Nova conta',`<form data-f="fconta" class="fg"><input type="hidden" name="id" value="${id||''}">
 <div class="w2"><label for="kn">Nome</label><input id="kn" name="nome" value="${esc(c.nome||'')}" required></div><div><label for="kt">Tipo</label><select id="kt" name="tipo">${opt(['Banco','Caixa','Carteira móvel','Outra'].map(x=>[x,x]),c.tipo)}</select></div><div><label for="km">Moeda</label><select id="km" name="moeda" ${id&&db.fmov.some(m=>m.contaId===id)?'disabled':''}>${opt(Object.keys(MOEDAS).map(k=>[k,k]),c.moeda)}</select></div>
 <div><label for="kb">Banco / operadora</label><input id="kb" name="banco" value="${esc(c.banco||'')}"></div><div><label for="knu">N.º da conta / telefone</label><input id="knu" name="numero" value="${esc(c.numero||'')}"></div><div class="w2"><label for="kni">NIB</label><input id="kni" name="nib" value="${esc(c.nib||'')}"></div>
 <div><label for="ksi">Saldo inicial</label><input id="ksi" name="saldoInicial" type="number" step="0.01" value="${c.saldoInicial}"></div><div><label for="kdi">Na data de</label><input id="kdi" name="dataInicial" type="date" value="${c.dataInicial}" required></div>
 <div class="w"><label>Recibos e facturas-recibo com estes métodos de pagamento entram nesta conta</label><div class="chkrow">${METODOS_ALL().map(x=>chk('m_'+x,esc(x),(c.metodos||[]).includes(x))).join('')}</div></div>
 <div class="w2">${chk('padrao','Conta por defeito (quando o método não está em nenhuma conta)',c.padrao)}</div>${id?`<div class="w2">${chk('activa','Activa',c.activa)}</div>`:''}
 <div class="w"><label for="kno">Notas</label><input id="kno" name="notas" value="${esc(c.notas||'')}"></div>
 <p class="hint w">O saldo inicial é o que estava na conta na data indicada (veja o extracto). Os movimentos anteriores a essa data não contam para o saldo.</p>
 <div class="w acts"><button class="btn">Guardar</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`,true)}
FORMS.fconta=v=>{const metodos=Object.keys(v).filter(k=>k.startsWith('m_')).map(k=>k.slice(2));
 const o={nome:v.nome.trim(),tipo:v.tipo,banco:v.banco.trim(),numero:v.numero.trim(),nib:v.nib.trim(),saldoInicial:r2(+v.saldoInicial||0),dataInicial:v.dataInicial,metodos,padrao:!!v.padrao,notas:v.notas.trim()};if(v.moeda)o.moeda=v.moeda;if(v.id)o.activa=!!v.activa;
 run(async()=>{if(o.padrao)for(const c of db.fcontas.filter(c=>c.padrao&&c.id!==v.id))await upd('fcontas',c.id,{padrao:false});
  for(const c of db.fcontas.filter(c=>c.id!==v.id&&(c.metodos||[]).some(x=>metodos.includes(x))))await upd('fcontas',c.id,{metodos:c.metodos.filter(x=>!metodos.includes(x))});
  v.id?await upd('fcontas',v.id,o):await ins('fcontas',o);closeModal()},'Conta guardada.')};
function catForm(id){const c=id?fcat(id):{tipo:'saida',grupo:'Outros',resultado:true,aceite:'sim',activa:true,ordem:100};const gs=[...new Set(db.fcats.map(x=>x.grupo))];
 modal(id?'Editar categoria':'Nova categoria',`<form data-f="fcat" class="fg"><input type="hidden" name="id" value="${id||''}">
 <div><label for="cc">Código</label><input id="cc" name="codigo" value="${esc(c.codigo||'')}"></div><div class="w2"><label for="cn2">Nome</label><input id="cn2" name="nome" value="${esc(c.nome||'')}" required></div><div><label for="cti">Tipo</label><select id="cti" name="tipo" ${id?'disabled':''}>${opt([['saida','Saída'],['entrada','Entrada']],c.tipo)}</select></div>
 <div class="w2"><label for="cg">Grupo</label><input id="cg" name="grupo" value="${esc(c.grupo)}" list="fgrupos"><datalist id="fgrupos">${gs.map(g=>`<option value="${esc(g)}">`).join('')}</datalist></div><div><label for="ca">Aceite como custo fiscal</label><select id="ca" name="aceite">${opt([['sim','Sim'],['limitado','Limitado'],['nao','Não']],c.aceite)}</select></div><div><label for="co">Ordem</label><input id="co" name="ordem" type="number" value="${c.ordem}"></div>
 <div class="w2">${chk('resultado','Conta para o resultado (é custo ou proveito)',c.resultado)}</div>${id?`<div class="w2">${chk('activa','Activa',c.activa)}</div>`:''}
 <div class="w acts"><button class="btn">Guardar</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)}
FORMS.fcat=v=>{const o={codigo:v.codigo.trim(),nome:v.nome.trim(),grupo:v.grupo.trim()||'Outros',aceite:v.aceite,ordem:+v.ordem||0,resultado:!!v.resultado};if(v.tipo)o.tipo=v.tipo;if(v.id)o.activa=!!v.activa;
 run(async()=>{v.id?await upd('fcats',v.id,o):await ins('fcats',o);closeModal()},'Categoria guardada.')};

/* ---------- acções ---------- */
Object.assign(ACT,{
 fmNovo:t=>{if(can())movForm(null,{tipo:t||'saida',suporte:t==='entrada'?'bancario':t==='transferencia'?'bancario':'fiscal'})},
 fmVer:id=>{closeModal();setTimeout(()=>movForm(id),0)},
 fmTipo:k=>{F.fmT=k;render()},fmSup:k=>{F.fmS=k;render()},
 fmFiltro:k=>{F.fmS=k;F.fmT='todos';F.fmM='';F.fmC='';go('financas/movimentos')},
 fmIva16:()=>{const v=+(md.querySelector('#fmv')||{}).value||0,i=md.querySelector('#fmi');if(i)i.value=r2(v*16/116).toFixed(2)},
 fmAnexo:x=>{const[id,i]=x.split(':'),m=db.fmov.find(y=>y.id===id);if(m)abrirAnexo(m.anexos[+i])},
 fmAnexoDel:x=>{const[id,i]=x.split(':'),m=db.fmov.find(y=>y.id===id);if(!m)return;const a=m.anexos[+i];
  run(async()=>{await sb.storage.from(BUCKET).remove([a.p]);const r=await upd('fmov',id,{anexos:m.anexos.filter((_,j)=>j!==+i)});movForm(r.id)},'Anexo removido.')},
 fmAnular:id=>askText('Anular movimento','Motivo da anulação','Anular',t=>{closeModal();run(async()=>{await rpc('fin_anular_movimento',{p_id:id,p_motivo:t});await Promise.all([refetchTable('fmov'),refetchTable('fext'),refetchTable('fobr')].concat(can('admin')?[refetchTable('fsal')]:[]))},'Movimento anulado.')},true,true),
 fmDel:id=>confirmBox('Apagar movimento','O movimento desaparece (fica na auditoria). Se for um erro de registo, prefira anular.','Apagar',()=>run(async()=>{await del('fmov',id);await refetchTable('fext');closeModal()},'Movimento apagado.'),1),
 fmExp:()=>{const q=norm(F.fmQ);const l=db.fmov.filter(m=>(F.fmT==='todos'||m.tipo===F.fmT)&&(!F.fmM||ym(m.data)===F.fmM)&&(!F.fmC||m.contaId===F.fmC||m.contaDestinoId===F.fmC)).sort((a,b)=>a.data.localeCompare(b.data));download('movimentos-ecoai'+(F.fmM?'-'+F.fmM:'')+'.csv',csv(movRows(l)),'text/csv;charset=utf-8')},
 cidPrint:id=>cidPrint(id),
 foAno:k=>{F.foA=k;render()},
 foGerar:a=>run(async()=>{const n=await rpc('fin_gerar_obrigacoes',{p_ano:+a});await refetchTable('fobr');toast(n?n+' obrigações criadas para '+a+'.':'O calendário de '+a+' já estava completo.')}),
 foGerarTodos:()=>{const fc=finCfg(),anos=[];for(let a=+fc.inicio.slice(0,4);a<=+TODAY.slice(0,4);a++)anos.push(a);run(async()=>{let n=0;for(const a of anos)n+=await rpc('fin_gerar_obrigacoes',{p_ano:a});await refetchTable('fobr');toast(n+' obrigações criadas.')})},
 foAbrir:id=>obrForm(id),foPagar:id=>{closeModal();setTimeout(()=>obrPagarForm(id),0)},foNova:()=>obrNovaForm(),
 foDel:id=>confirmBox('Apagar obrigação','Use isto só para obrigações que não se aplicam à ECOAI (ou marque-as como dispensadas, que fica registado).','Apagar',()=>run(async()=>{await del('fobr',id);closeModal()},'Apagada.'),1),
 foAnexo:x=>{const[id,i]=x.split(':'),o=db.fobr.find(y=>y.id===id);if(o)abrirAnexo(o.anexos[+i])},
 foExp:()=>download('obrigacoes-ecoai.csv',csv([['Tipo','Obrigação','Período','Prazo','Situação','Valor apurado','Valor pago','Data de pagamento','Guia','Notas'],...db.fobr.sort((a,b)=>a.prazo.localeCompare(b.prazo)).map(o=>[o.tipo,o.nome,o.periodo,o.prazo,obrSit(o).l,o.valorPrevisto,o.valorPago,o.dataPagamento||'',o.guia,o.notas])]),'text/csv;charset=utf-8'),
 fpNovo:()=>pesForm(),fpEdit:id=>pesForm(id),fsEdit:id=>salForm(id),
 fsGerar:()=>{const mes=F.fsM||TODAY.slice(0,7),fim=iso(new Date(+mes.slice(0,4),+mes.slice(5),0));const ps=db.fpes.filter(p=>p.activo&&(!p.dataAdmissao||p.dataAdmissao<=fim)&&(!p.dataSaida||p.dataSaida>=mes+'-01')&&!db.fsal.some(s=>s.mes===mes&&s.pessoaId===p.id));
  if(!ps.length)return toast('A folha já tem todas as pessoas activas.');run(async()=>{for(const p of ps)await ins('fsal',{mes,pessoaId:p.id,...calcSal(p.salarioBase+p.subsidios,0,0)})},ps.length+' pessoa(s) na folha. Indique o IRPS de cada uma.')},
 fsPagar:()=>salPagarForm(),fsRecibos:()=>recibosVencimento(F.fsM||TODAY.slice(0,7)),
 fsDel:id=>confirmBox('Tirar da folha','A linha deste mês é apagada.','Tirar',()=>run(async()=>{await del('fsal',id);closeModal()},'Retirado.'),1),
 fsExp:()=>{const mes=F.fsM||TODAY.slice(0,7);download('folha-inss-'+mes+'.csv',csv([['Mês','Nome','BI','NUIT','N.º INSS','Remuneração','INSS trabalhador 3%','INSS empresa 4%','Total INSS 7%','IRPS','Líquido'],...folha(mes).map(s=>{const p=db.fpes.find(x=>x.id===s.pessoaId)||{};return[mes,p.nome,p.bi,p.nuit,p.inssNumero,s.bruto,s.inssTrab,s.inssEmp,r2(s.inssTrab+s.inssEmp),s.irps,s.liquido]})]),'text/csv;charset=utf-8')},
 ftNotas:id=>{const t=db.ftar.find(x=>x.id===id);askText('Nota · '+esc(t.titulo),'O que foi feito, onde, com quem, próximos passos','Guardar',v=>{closeModal();run(async()=>{await upd('ftar',id,{notas:v})},'Nota guardada.')});const a=md.querySelector('textarea');if(a)a.value=t.notas||''},
 ftNova:()=>askText('Novo passo','Descreva o passo','Criar',v=>{closeModal();run(async()=>{await ins('ftar',{ordem:999,grupo:'6. Outros',titulo:v})},'Passo criado.')},true),
 frTipo:k=>{F.frT=k;render()},frExp:()=>download('financas-'+F.frT+'-'+(F.frA||TODAY.slice(0,4))+'.csv',csv(FREL()),'text/csv;charset=utf-8'),
 frPacote:k=>{const y=F.frA||TODAY.slice(0,4),per=F.frP&&F.frP!=='ano'?F.frP:y;
  if(k==='mov')download('contabilista-movimentos-'+per+'.csv',csv(movRows(db.fmov.filter(m=>m.data.startsWith(per)).sort((a,b)=>a.data.localeCompare(b.data)))),'text/csv;charset=utf-8');
  if(k==='docs')download('contabilista-facturacao-'+per+'.csv',csv([['Documento','Data','Cliente','NUIT','Moeda','Câmbio','Sem IVA','IVA','Total','Retenção','Total (MT)','Estado'],...db.docs.filter(d=>d.estado!=='rascunho'&&['FT','FR','ND','NC','RC'].includes(d.tipo)&&d.data.startsWith(per)).sort((a,b)=>String(a.numero).localeCompare(String(b.numero))).map(d=>[d.numero,d.data,cliNome(d),(d.cli||{}).nuit||'',d.moeda,d.cambio,r2(d.total-d.iva),d.iva,d.total,d.retencao,emMT(d),d.estado])]),'text/csv;charset=utf-8');
  if(k==='obr')ACT.foExp();
  if(k==='cid'){const l=db.fmov.filter(m=>m.cidNumero&&m.data.startsWith(per)).sort((a,b)=>a.cidSeq-b.cidSeq);if(!l.length)return toast('Não há comprovativos internos neste período.');printHtml(l.map(cidPaper).join(''),'CID '+per)}},
 fcNova:()=>contaForm(),fcEdit:id=>contaForm(id),fkNova:()=>catForm(),fkEdit:id=>catForm(id),
 fiRecibos:()=>run(async()=>{const n=await rpc('fin_importar_recibos');await refetchTable('fmov');toast(n?n+' recibos trazidos da facturação.':'Todos os recibos já estavam nas finanças.')})});
PERM.fmov='edit';PERM.fobr='edit';PERM.fopag='edit';PERM.fonova='edit';

// menu "+ Novo": acrescentar as finanças
const _menuNovo=ACT.menuNovo;
ACT.menuNovo=(i,b)=>{_menuNovo(i,b);const m=$('#popmenu');if(m&&FIN_ON())m.insertAdjacentHTML('beforeend','<hr><button data-act="fmNovo" data-id="saida">Despesa (saída)</button><button data-act="fmNovo" data-id="entrada">Entrada de dinheiro</button>')};

// painel da facturação: aviso das finanças
const _painel=V.painel;
V.painel=R=>{const h=_painel(R);if(!FIN_ON())return h;const atr=db.fobr.filter(o=>obrSit(o).k==='atraso').length,pend=semDoc().length;
 if(!atr&&!pend)return h;const n=`<div class="note ${atr?'bad':''}"><span>Finanças: ${atr?`<b>${atr} obrigação(ões) fiscal(is) em atraso</b>`:''}${atr&&pend?' · ':''}${pend?`<b>${pend} despesa(s) sem documento</b>`:''}.</span><a class="btn sm" href="#financas">Abrir Finanças</a></div>`;
 const i=h.indexOf('<div class="kpis">');return i<0?h+n:h.slice(0,i)+n+h.slice(i)};

/* ---------- eventos próprios (selects e caixas das finanças) ---------- */
document.addEventListener('change',e=>{const t=e.target,k=t.dataset&&t.dataset.ff;if(!k)return;
 if(k==='fmSup'){supShow();return}
 if(k==='fmEnt'){const n=md.querySelector('#fmn');if(n&&!n.value){const m=db.fmov.find(x=>x.entidade===t.value&&x.entidadeNuit);if(m)n.value=m.entidadeNuit}return}
 if(k==='ftFeito'){const id=t.dataset.id;run(async()=>{await upd('ftar',id,{feito:t.checked,feitoEm:t.checked?TODAY:null})});return}
 if(k in F){F[k]=t.value;render()}});

// um recibo emitido na facturação cria a entrada no servidor: trazer as finanças actualizadas
const _pagarForm=FORMS.pagar;
FORMS.pagar=v=>{_pagarForm(v);if(FIN_ON())setTimeout(()=>Promise.all([refetchTable('fmov'),refetchTable('fext')]).then(softRender).catch(()=>{}),1500)};

/* ---------- Relatórios principais: despesas (saídas) e entradas/saídas ---------- */
function relFin(T,y,m,selA,selM){const act=db.fmov.filter(mAct);
 if(T==='saidas'){const sy=act.filter(x=>x.tipo==='saida'&&x.data.startsWith(y)),sm=act.filter(x=>x.tipo==='saida'&&ym(x.data)===m).sort((a,b)=>a.data.localeCompare(b.data));
  const ks=Array.from({length:12},(_,i)=>y+'-'+pad(i+1)),ser=ks.map(k=>({l:mlab(k),v:[sum(sy.filter(x=>ym(x.data)===k),movMT)],t:mlong(k)+': '+mt0(sum(sy.filter(x=>ym(x.data)===k),movMT))})),mx=Math.max(1,...ser.map(s=>s.v[0]));
  const tot=sum(sy,movMT),comDoc=sum(sy.filter(x=>['fiscal','bancario','proprio'].includes(x.suporte)),movMT),semD=sy.filter(x=>x.suporte==='pendente');
  const cats=new Map();sy.forEach(x=>{const c=fcat(x.categoriaId),k=c?c.nome:'Por classificar';cats.set(k,r2((cats.get(k)||0)+movMT(x)))});const cl=[...cats].sort((a,b)=>b[1]-a[1]),cmx=Math.max(1,...cl.map(c=>c[1]));
  const body=`<div class="kpis">${kpi('Despesas em '+y,mt0(tot),sy.length+' saídas')}${kpi('Despesas em '+mlong(m),mt0(sum(sm,movMT)),sm.length+' saídas')}${kpi('Com factura ou banco',tot?pct(comDoc/tot*100):'—','do valor do ano','ok')}${kpi('Sem documento',mt0(sum(semD,movMT)),semD.length+' por resolver',semD.length?'bad':'')}</div>
  <div class="g2">${card('Despesas por mês · '+y,`<div class="sai">${bars(ser,mx,['Saídas'])}</div>`)}${card('Por categoria · '+y,cl.length?cl.slice(0,12).map(([k,v])=>hbar(k,v,cmx,mt0(v))).join(''):'<p class="empty">Sem despesas neste ano.</p>')}</div>`+
  card('Despesas de '+mlong(m),tbl([['Data'],['Despesa'],['Categoria'],['Conta'],['Documento'],['Valor (MT)','n']],sm.map(x=>`<tr class="rowlink" data-act="fmVer" data-id="${x.id}"><td>${fd(x.data)}</td><td><b>${esc(x.descricao||x.entidade||'—')}</b>${x.entidade&&x.descricao?`<div class="mut sm">${esc(x.entidade)}</div>`:''}</td><td>${esc((fcat(x.categoriaId)||{}).nome||'Por classificar')}</td><td>${esc(contaNome(x.contaId))}</td><td>${supTag(x)}${x.cidNumero?' '+esc(x.cidNumero):x.docNumero?' <span class="mut sm">'+esc(x.docNumero)+'</span>':''}</td><td class="n">${num(movMT(x))}</td></tr>`).concat(sm.length?[`<tr class="tot"><td colspan="5">Total</td><td class="n">${num(sum(sm,movMT))}</td></tr>`]:[]),'Sem despesas neste mês.')+`<p class="hint">As despesas registam-se em <a href="#financas/movimentos">Finanças → Movimentos</a> (ou “+ Novo → Despesa”).</p>`);
  return{body,fil:selA+selM,rows:()=>[['Data','Despesa','Entidade','NUIT','Categoria','Conta','Documento','N.º','Valor (MT)','IVA dedutível (MT)'],...sy.sort((a,b)=>a.data.localeCompare(b.data)).map(x=>[x.data,x.descricao,x.entidade,x.entidadeNuit,(fcat(x.categoriaId)||{}).nome||'',contaNome(x.contaId),(SUPORTE[x.suporte]||{}).l||'',x.cidNumero||x.docNumero,movMT(x),ivaMT(x)])]}}
 const ks=Array.from({length:12},(_,i)=>y+'-'+pad(i+1));let ac=0;const ser=ks.map(k=>{const l=movsMes(k),e=entradasMT(l),s=saidasMT(l);ac=r2(ac+e-s);return{k,e,s,ac}}),mx=Math.max(1,...ser.flatMap(s=>[s.e,s.s]));
 const te=sum(ser,s=>s.e),ts=sum(ser,s=>s.s);
 const body=`<div class="kpis">${kpi('Entradas em '+y,mt0(te),'','ok')}${kpi('Saídas em '+y,mt0(ts))}${kpi('Diferença',mt0(te-ts),'',te-ts<0?'bad':'ok')}${kpi('Dinheiro disponível hoje',mt0(saldoTotalMT()),'todas as contas')}</div>`+
  card('Entradas e saídas · '+y,bars(ser.map(s=>({l:mlab(s.k),v:[s.e,s.s],t:mlong(s.k)+': entradas '+mt0(s.e)+', saídas '+mt0(s.s)})),mx,['Entradas','Saídas']))+
  tbl([['Mês'],['Entradas','n'],['Saídas','n'],['Diferença','n'],['Acumulado no ano','n']],ser.map(s=>`<tr><td>${mlong(s.k)}</td><td class="n">${s.e?mt(s.e):''}</td><td class="n">${s.s?mt(s.s):''}</td><td class="n ${s.e-s.s<0?'red':''}">${s.e||s.s?mt(s.e-s.s):''}</td><td class="n">${mt(s.ac)}</td></tr>`).concat([`<tr class="tot"><td>Total</td><td class="n">${mt(te)}</td><td class="n">${mt(ts)}</td><td class="n">${mt(te-ts)}</td><td></td></tr>`]))+
  `<p class="hint">Dinheiro que entrou e saiu das contas (recibos, despesas, salários, impostos). As transferências entre contas da ECOAI não contam.</p>`;
 return{body,fil:selA,rows:()=>[['Mês','Entradas (MT)','Saídas (MT)','Diferença','Acumulado'],...ser.map(s=>[s.k,s.e,s.s,s.e-s.s,s.ac])]}}

/* ---------- Comprovativo de pagamento (OP): documento da ECOAI para qualquer saída ---------- */
const salDeMov=id=>db.fsal.find(x=>x.movimentoId===id);
function opPaper(m){const c=fcat(m.categoriaId),cc=fconta(m.contaId),mo=cc?cc.moeda:'MZN',an=m.estado==='anulado',sal=salDeMov(m.id),o=m.obrigacaoId&&db.fobr.find(x=>x.id===m.obrigacaoId);
 const benef=m.entidade||m.cidNome||'',sup=m.cidNumero?'Comprovativo interno '+m.cidNumero:sal?'Recibo de vencimento de '+mlong(sal.mes):o?(o.guia?'Guia '+o.guia:'Guia de pagamento')+' · '+o.nome+' ('+perLab(o)+')':m.suporte==='fiscal'?('Factura / recibo do fornecedor'+(m.docNumero?' n.º '+m.docNumero:'')+(m.docData?' de '+fd(m.docData):'')):m.suporte==='bancario'?'Extracto / comprovativo bancário':m.suporte==='proprio'?'Documento da ECOAI':'Documento do fornecedor em falta';
 return`<article class="paper">${an?'<div class="p-water red">ANULADO</div>':''}<header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div>
 <div class="p-tit"><h3>Comprovativo de pagamento</h3><div class="p-num">${esc(m.opNumero||'')}</div><dl><dt>Data do pagamento</dt><dd>${fd(m.data)}</dd><dt>Pago por</dt><dd>${esc(cc?cc.nome:'—')}</dd></dl></div></header>
 <section class="p-cli"><div><h4>Pago a</h4><b>${esc(benef)}</b>${m.entidadeNuit?`<span>NUIT ${esc(m.entidadeNuit)}</span>`:''}${m.cidBi?`<span>BI ${esc(m.cidBi)}</span>`:''}</div>
 <div><h4>Documento de suporte</h4><span>${esc(sup)}</span>${c?`<h4>Natureza da despesa</h4><span>${esc(c.nome)}</span>`:''}</div></section>
 <table class="p-lin"><thead><tr><th>Descrição</th><th class="n">Valor</th></tr></thead><tbody><tr><td><b>${esc(m.descricao||c&&c.nome||'')}</b>${m.notas?`<div class="p-sub">${nl2br(m.notas)}</div>`:''}</td><td class="n"><b>${money(m.valor,mo)}</b></td></tr></tbody></table>
 <div class="p-tot"><table>${m.iva?`<tr><td>dos quais IVA</td><td>${money(m.iva,mo)}</td></tr>`:''}<tr class="big"><td>Total pago</td><td>${money(m.valor,mo)}</td></tr></table></div>
 <p class="p-ext"><b>Valor por extenso:</b> ${esc(extenso(m.valor,mo))}.</p>
 <p class="p-rc">A <b>${esc(db.cfg.nome)}</b> pagou a <b>${esc(benef)}</b> a quantia de <b>${money(m.valor,mo)}</b> (${esc(extenso(m.valor,mo).toLowerCase())}), por ${esc(cc?(cc.tipo==='Caixa'?'numerário (caixa)':cc.tipo==='Carteira móvel'?cc.nome:'transferência/débito na conta '+cc.nome):'—')}, referente ao descrito acima.</p>
 <div class="p-ass" style="margin-top:16mm"><div>${an?'':assinaturaImg('FIN')}<span></span>Autorizou (administrador)</div><div><span></span>Pagou</div></div>
 <div class="p-ass" style="margin-top:14mm"><div><span></span>Recebi (beneficiário${m.entidade&&!m.cidNome?' — quando pago em mão':''})</div><div><span></span>Data</div></div>
 ${an?`<p class="p-notas red"><b>Anulado</b> em ${fdt(m.anuladoEm)}: ${esc(m.motivoAnulacao)}</p>`:''}
 <footer class="p-foot"><span>Documento interno de pagamento. Não substitui a factura do fornecedor; guarde-a em anexo.</span><span>${esc(m.opNumero||'')}</span></footer></article>`}
Object.assign(ACT,{
 opEmitir:id=>{const m=db.fmov.find(x=>x.id===id);if(!m)return;if(m.opNumero)return printHtml(opPaper(m),m.opNumero.replace('/','-'));
  run(async()=>{try{await rpc('fin_emitir_op',{p_mov:id})}catch(e){if(/fin_emitir_op|op_numero/.test(String(e.message))&&/does not exist|Could not find|schema cache/i.test(String(e.message)))throw new Error('Falta actualizar a base de dados: corra de novo o ficheiro supabase/financas.sql no Supabase.');throw e}const {data,error}=await sb.from('fin_movimentos').select('*').eq('id',id).single();if(error)throw error;const r=fromRow('fmov',data);upsertLocal('fmov',r);closeModal();setTimeout(()=>printHtml(opPaper(r),r.opNumero.replace('/','-')),100);return r}).then(r=>{if(r&&r.opNumero)toast('Comprovativo '+r.opNumero+' emitido.')})},
 rvPrint:id=>{const s=salDeMov(id);if(s)recibosVencimento(s.mes,[s])},
 rvMes:mes=>recibosVencimento(mes)});

/* ---------- Documentos → Pagamentos (saídas) ---------- */
function docSaidas(){const q=norm(F.doc);
 let l=db.fmov.filter(m=>m.tipo==='saida'&&(!F.docM||ym(m.data)===F.docM));
 if(q)l=l.filter(m=>norm([m.opNumero,m.cidNumero,m.entidade,m.cidNome,m.descricao,m.docNumero,m.entidadeNuit,(fcat(m.categoriaId)||{}).nome].join(' ')).includes(q));
 l.sort((a,b)=>b.data.localeCompare(a.data)||String(b.criado).localeCompare(String(a.criado)));
 const meses=[...new Set(db.fmov.filter(m=>m.tipo==='saida').map(m=>ym(m.data)))].sort().reverse(),tot=sum(l.filter(mAct),movMT);
 const docOf=m=>{const s=salDeMov(m.id);return[m.opNumero?`<b>${esc(m.opNumero)}</b>`:'',m.cidNumero?`<b>${esc(m.cidNumero)}</b>`:'',s?`<span class="tt">RV</span>${mlong(s.mes)}`:''].filter(Boolean).join('<br>')||'<span class="mut">—</span>'};
 return head('Documentos',`${l.length} pagamento${l.length===1?'':'s'} · ${mt0(tot)}`,(can()?`<button class="btn" data-act="fmNovo" data-id="saida">+ Registar pagamento</button>`:'')+`<button class="btn g" data-act="fmExp">Exportar</button>`)+
 chips('fTipo','SAI',[['todos','Todos'],...Object.entries(TIPOS).map(([k,v])=>[k,v.p,db.docs.filter(d=>d.tipo===k).length||'']),['SAI','Pagamentos (saídas)',db.fmov.filter(m=>m.tipo==='saida'&&mAct(m)).length||'']])+
 `<div class="filters"><input id="qDoc" type="search" placeholder="Procurar por n.º, beneficiário, descrição, factura do fornecedor…" value="${esc(F.doc)}">
 <select id="mDoc" aria-label="Mês"><option value="">Todos os meses</option>${meses.map(k=>`<option value="${k}" ${k===F.docM?'selected':''}>${mlong(k)}</option>`).join('')}</select></div>`+
 `<div class="note soft"><span>Para cada saída a ECOAI pode emitir: <b>Comprovativo de pagamento (OP)</b> para qualquer pagamento; <b>Comprovativo interno (CID)</b> quando o vendedor não passa factura; <b>Recibo de vencimento (RV)</b> nos salários. A factura é sempre do fornecedor: fotografe-a e anexe-a ao movimento.</span></div>`+
 tbl([['Data'],['Documento ECOAI'],['Pago a'],['Descrição'],['Documento do fornecedor'],['Valor','n'],['']],l.slice(0,400).map(m=>{const s=salDeMov(m.id),cc=fconta(m.contaId);
  return`<tr class="${m.estado==='anulado'?'off':''}"><td>${fd(m.data)}</td><td>${docOf(m)}</td><td><b>${esc(m.entidade||m.cidNome||'—')}</b>${m.entidadeNuit?`<div class="mut sm">NUIT ${esc(m.entidadeNuit)}</div>`:''}</td><td>${esc(m.descricao)}<div class="mut sm">${esc((fcat(m.categoriaId)||{}).nome||'')}</div></td>
  <td>${m.estado==='anulado'?'<span class="tag red">Anulado</span>':supTag(m)}${m.docNumero&&!m.cidNumero?`<div class="mut sm">${esc(m.docNumero)}</div>`:''}${m.anexos&&m.anexos.length?`<div class="sm">📎 ${m.anexos.length}</div>`:''}</td><td class="n"><b>${money(m.valor,cc?cc.moeda:'MZN')}</b></td>
  <td class="n"><div class="acts" style="justify-content:flex-end">${m.estado==='activo'?`<button class="btn sm ${m.opNumero?'g':''}" data-act="opEmitir" data-id="${m.id}">${m.opNumero?'Imprimir OP':'Emitir OP'}</button>`:''}${m.cidNumero?`<button class="btn g sm" data-act="cidPrint" data-id="${m.id}">CID</button>`:''}${s?`<button class="btn g sm" data-act="rvPrint" data-id="${m.id}">Recibo</button>`:''}<button class="btn g sm" data-act="fmVer" data-id="${m.id}">Abrir</button></div></td></tr>`}),
  'Ainda não há pagamentos registados. Use “+ Registar pagamento”.')}

/* ---------- assinatura electrónica: carregar, limpar o fundo, guardar ---------- */
async function limparAssinatura(file){if(file.size>3*1024*1024)throw new Error('A imagem tem mais de 3 MB.');
 const bm=await createImageBitmap(file),k=Math.min(1,900/bm.width),w=Math.round(bm.width*k),h=Math.round(bm.height*k),c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(bm,0,0,w,h);const im=x.getImageData(0,0,w,h),p=im.data;let x0=w,y0=h,x1=-1,y1=-1;
 for(let i=0;i<p.length;i+=4){const dark=255-(p[i]+p[i+1]+p[i+2])/3,a=dark>18?Math.min(255,dark*1.15):0;p[i]=26;p[i+1]=32;p[i+2]=44;p[i+3]=a;
  if(a){const px=(i/4)%w,py=Math.floor(i/4/w);if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py}}
 if(x1<0)throw new Error('Não encontrei a assinatura na imagem. Use uma fotografia com fundo branco e tinta escura.');
 x.clearRect(0,0,w,h);x.putImageData(im,0,0);const pad=4,cw=Math.min(w,x1-x0+1+pad*2),ch=Math.min(h,y1-y0+1+pad*2),o=document.createElement('canvas');o.width=cw;o.height=ch;
 o.getContext('2d').drawImage(c,Math.max(0,x0-pad),Math.max(0,y0-pad),cw,ch,0,0,cw,ch);return o.toDataURL('image/png')}
async function guardarCfg(patch){const dados={...db.cfg,...patch};const {error}=await sb.from('config').update({dados}).eq('id',1);if(error)throw error;db.cfg=dados}
document.addEventListener('change',e=>{if(e.target.id!=='sigFile')return;const f=e.target.files[0];if(!f)return;if(!can('admin'))return toast('Só um administrador muda a assinatura.',1);
 run(async()=>{const url=await limparAssinatura(f);await guardarCfg({assinatura:url})},'Assinatura guardada. Já aparece nos documentos emitidos.')});
ACT.sigDel=()=>confirmBox('Remover assinatura','Os documentos voltam a sair com a linha em branco para assinar à mão.','Remover',()=>{closeModal();run(async()=>{await guardarCfg({assinatura:''})},'Assinatura removida.')},1);
