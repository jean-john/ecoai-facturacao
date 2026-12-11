"use strict";
/* ---------- ecrãs ---------- */
const V={};
const ano=()=>TODAY.slice(0,4);
const vendas=d=>emitido(d)&&['FT','FR','ND'].includes(d.tipo);
// contributo de um documento para o facturado (em MT): NC entra a negativo
const factMT=d=>!emitido(d)?0:['FT','FR','ND'].includes(d.tipo)?emMT(d):d.tipo==='NC'?-emMT(d):0;
const recMT=d=>!emitido(d)?0:d.tipo==='RC'||d.tipo==='FR'?emMT(d):0;
function avencasDevidas(){return db.avencas.filter(a=>a.activa&&a.proxima<=TODAY)}
const docLink=d=>`<a href="#doc/${d.id}">${esc(docNum(d))}</a>`;
const valDoc=d=>money(d.retencao&&d.tipo!=='RC'?d.total-d.retencao:d.total,d.moeda);

/* ---------- painel ---------- */
V.painel=()=>{const m=TODAY.slice(0,7),docsM=db.docs.filter(d=>ym(d.data)===m);
 const fM=sum(docsM,factMT),rM=sum(docsM,recMT);
 const abertas=db.docs.filter(d=>(d.tipo==='FT'||d.tipo==='ND')&&saldo(d)>0.004);
 const porRec=sum(abertas,d=>emMT(d,saldo(d))),venc=abertas.filter(d=>d.vencimento&&d.vencimento<TODAY),vencV=sum(venc,d=>emMT(d,saldo(d)));
 const pend=db.docs.filter(d=>(d.tipo==='CT'||d.tipo==='PF')&&sit(d).k==='pendente').sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
 const rasc=db.docs.filter(d=>d.estado==='rascunho');
 const meses=[];for(let i=5;i>=0;i--){const d=pd(m+'-01');d.setMonth(d.getMonth()-i);meses.push(iso(d).slice(0,7))}
 const serie=meses.map(k=>{const ds=db.docs.filter(d=>ym(d.data)===k);return{l:mlab(k),v:[sum(ds,factMT),sum(ds,recMT)],t:mlong(k)+': facturado '+mt0(sum(ds,factMT))+', recebido '+mt0(sum(ds,recMT))}});
 const mx=Math.max(1,...serie.flatMap(s=>s.v));const av=avencasDevidas();
 const ult=[...db.docs].filter(d=>d.estado!=='rascunho').sort((a,b)=>String(b.emitidoEm||b.criado).localeCompare(String(a.emitidoEm||a.criado))).slice(0,8);
 const quick=can()?`<div class="quick">${[['CT','Cotação'],['PF','Pró-forma'],['FT','Factura'],['FR','Factura-recibo']].map(([t,l])=>`<a class="qk t-${t}" href="#novo/${t}"><b>+ ${l}</b><span>${{CT:'Proposta de preço',PF:'Pedido de pagamento',FT:'A pagar depois',FR:'Já pago no acto'}[t]}</span></a>`).join('')}</div>`:'';
 return head('Bom dia'.replace('Bom dia',new Date().getHours()<12?'Bom dia':new Date().getHours()<18?'Boa tarde':'Boa noite')+', '+esc(meU().nome.split(' ')[0]),fdl(TODAY))+quick+
 (av.length&&can()?`<div class="note"><span><b>${av.length} avença${av.length>1?'s':''}</b> por facturar (${av.map(a=>esc((cliente(a.clienteId)||{}).nome||'')).join(', ')}).</span><button class="btn sm" data-act="gerarAv">Gerar agora</button></div>`:'')+
 (rasc.length?`<div class="note soft"><span>${rasc.length} rascunho${rasc.length>1?'s':''} por emitir.</span><a class="btn g sm" href="#documentos" data-act="fRasc">Ver</a></div>`:'')+
 `<div class="kpis">${kpi('Facturado em '+MES[+m.slice(5)-1],mt0(fM),docsM.filter(vendas).length+' documentos')}${kpi('Recebido em '+MES[+m.slice(5)-1],mt0(rM),'recibos e facturas-recibo','ok')}${kpi('Por receber',mt0(porRec),abertas.length+' facturas em aberto')}${kpi('Vencido',mt0(vencV),venc.length+' facturas',venc.length?'bad':'')}</div>
 <div class="g2">${card('Facturado e recebido · 6 meses',bars(serie,mx,['Facturado','Recebido']))}
 ${card('Facturas vencidas',tbl([['Factura'],['Cliente'],['Venceu','n'],['Em dívida','n']],venc.sort((a,b)=>a.vencimento.localeCompare(b.vencimento)).slice(0,8).map(d=>`<tr><td>${docLink(d)}</td><td>${esc(cliNome(d))}</td><td class="n red">${fd(d.vencimento)}</td><td class="n"><b>${money(saldo(d),d.moeda)}</b></td></tr>`),'Nenhuma factura vencida. 👏'))}</div>
 <div class="g2">${card('Cotações e pró-formas pendentes',tbl([['Documento'],['Cliente'],['Válida até','n'],['Valor','n']],pend.slice(0,8).map(d=>`<tr><td>${docLink(d)}</td><td>${esc(cliNome(d))}</td><td class="n ${d.vencimento&&diff(d.vencimento,TODAY)<=3?'amb':''}">${fd(d.vencimento)}</td><td class="n">${valDoc(d)}</td></tr>`),'Sem propostas à espera de resposta.'))}
 ${card('Últimos documentos',tbl([['Documento'],['Cliente'],['Valor','n'],['Situação']],ult.map(d=>`<tr><td>${tipoTag(d.tipo)} ${docLink(d)}</td><td>${esc(cliNome(d))}</td><td class="n">${valDoc(d)}</td><td>${pill(sit(d))}</td></tr>`),'Ainda não há documentos. Comece por uma cotação ou uma factura.'),`<a class="lk" href="#documentos">Ver todos</a>`)}</div>`};

/* ---------- lista de documentos ---------- */
V.documentos=()=>{if(F.docT==='SAI'&&typeof docSaidas==='function'&&FIN_ON())return docSaidas();const q=norm(F.doc),T=F.docT,S=F.docS;
 let l=db.docs.filter(d=>(T==='todos'||d.tipo===T)&&(!F.docM||ym(d.data)===F.docM));
 const st={todos:()=>true,rascunho:d=>d.estado==='rascunho',aberto:d=>['porpagar','parcial','vencido','pendente'].includes(sit(d).k),vencido:d=>sit(d).k==='vencido'||sit(d).k==='expirado',pago:d=>sit(d).k==='pago'||sit(d).k==='convertido',anulado:d=>d.estado==='anulado'};
 const counts=Object.fromEntries(Object.keys(st).map(k=>[k,l.filter(st[k]).length]));
 l=l.filter(st[S]);
 if(q)l=l.filter(d=>norm([d.numero,cliNome(d),d.assunto,d.referencia,d.pagamentoRef,(d.cli||{}).nuit].join(' ')).includes(q));
 l.sort((a,b)=>(b.data.localeCompare(a.data))||String(b.numero||'~').localeCompare(String(a.numero||'~')));
 const meses=[...new Set(db.docs.map(d=>ym(d.data)))].sort().reverse();
 const tot=sum(l.filter(d=>d.estado==='emitido'&&d.tipo!=='RC'&&d.tipo!=='CT'&&d.tipo!=='PF'),factMT);
 return head('Documentos',`${l.length} documento${l.length===1?'':'s'}${T!=='CT'&&T!=='PF'&&T!=='RC'&&tot?' · facturação líquida '+mt0(tot):''}`,`<button class="btn g" data-act="expDocs">Exportar</button>`)+
 chips('fTipo',T,[['todos','Todos'],...Object.entries(TIPOS).map(([k,v])=>[k,v.p,db.docs.filter(d=>d.tipo===k).length||'']),...(typeof FIN_ON==='function'&&FIN_ON()?[['SAI','Pagamentos (saídas)',db.fmov.filter(m=>m.tipo==='saida'&&m.estado==='activo').length||'']]:[])])+
 `<div class="filters"><input id="qDoc" type="search" placeholder="Procurar por número, cliente, assunto, referência…" value="${esc(F.doc)}">
 <select id="mDoc" aria-label="Mês"><option value="">Todos os meses</option>${meses.map(m=>`<option value="${m}" ${m===F.docM?'selected':''}>${mlong(m)}</option>`).join('')}</select></div>`+
 chips('fSit',S,[['todos','Todas as situações'],['rascunho','Rascunhos',counts.rascunho],['aberto','Em aberto',counts.aberto],['vencido','Vencidas / expiradas',counts.vencido],['pago','Pagas / convertidas',counts.pago],['anulado','Anuladas',counts.anulado]])+
 tbl([['Documento'],['Data'],['Cliente'],['Assunto'],['Total','n'],['Em dívida','n'],['Situação']],l.slice(0,400).map(d=>{const s=(d.tipo==='FT'||d.tipo==='ND')&&emitido(d)?saldo(d):0;
  return`<tr class="rowlink" data-href="#doc/${d.id}"><td>${tipoTag(d.tipo)} ${docLink(d)}</td><td>${fd(d.data)}</td><td>${esc(cliNome(d))}</td><td class="mut">${esc(d.assunto||'')}</td><td class="n">${valDoc(d)}</td><td class="n">${s>0.004?`<b>${money(s,d.moeda)}</b>`:''}</td><td>${pill(sit(d))}</td></tr>`}),q||T!=='todos'||S!=='todos'?'Nenhum documento com estes filtros.':'Ainda não há documentos.')};

/* ---------- ver um documento ---------- */
V.doc=R=>{const d=doc(R.a);if(!d)return head('Documento')+`<p class="empty">Documento não encontrado. <a href="#documentos">Voltar</a></p>`;
 const s=sit(d),E=can(),em=emitido(d),T=TIPOS[d.tipo],acts=[];
 if(d.estado==='rascunho'&&E){acts.push(`<a class="btn" href="#editar/${d.id}">Editar e emitir</a>`,`<button class="btn g d" data-act="delRasc" data-id="${d.id}">Apagar rascunho</button>`)}
 if(em&&E){
  if((d.tipo==='CT'||d.tipo==='PF')&&s.k!=='convertido'){if(d.tipo==='CT')acts.push(`<a class="btn g" href="#novo/PF?de=${d.id}">→ Pró-forma</a>`);acts.push(`<a class="btn" href="#novo/FT?de=${d.id}">→ Factura</a>`,`<a class="btn g" href="#novo/FR?de=${d.id}">→ Factura-recibo</a>`)}
  if((d.tipo==='FT'||d.tipo==='ND')&&saldo(d)>0.004)acts.push(`<button class="btn" data-act="pagar" data-id="${d.id}">Registar pagamento</button>`)}
 acts.push(`<button class="btn g" data-act="imprimir" data-id="${d.id}">Imprimir / PDF</button>`);
 if(d.estado!=='rascunho')acts.push(`<button class="btn g" data-act="menuDoc" data-id="${d.id}" aria-haspopup="true">Mais ▾</button>`);
 const refs=refsDe(d.id).filter(r=>r.estado!=='rascunho').sort((a,b)=>a.data.localeCompare(b.data));const orig=doc(d.origemId),conv=doc(d.convertidoPara),ref=doc(d.docRefId);
 const hist=[];
 if(orig)hist.push(`<li>Criad${T.a} a partir de ${docLink(orig)} (${TIPOS[orig.tipo].n.toLowerCase()})</li>`);
 if(ref)hist.push(`<li>${d.tipo==='RC'?'Paga':d.tipo==='NC'?'Rectifica':'Refere-se a'} ${docLink(ref)}</li>`);
 if(conv)hist.push(`<li>${conv.estado==='emitido'?'Convertid'+T.a+' em':'Rascunho de conversão:'} ${docLink(conv)}</li>`);
 refs.forEach(r=>hist.push(`<li>${tipoTag(r.tipo)} ${docLink(r)} · ${fd(r.data)} · ${money(r.total,r.moeda)}${r.metodo?' · '+esc(r.metodo):''} ${r.estado==='anulado'?pill(sit(r)):''}</li>`));
 if(d.avencaId){const a=db.avencas.find(x=>x.id===d.avencaId);if(a)hist.push(`<li>Gerad${T.a} pela avença <a href="#avencas">${esc(a.descricao)}</a></li>`)}
 const resumo=(d.tipo==='FT'||d.tipo==='ND')&&em?`<div class="kpis sm">${kpi('Total',valDoc(d))}${kpi('Pago',money(pagoDe(d),d.moeda),'','ok')}${creditadoDe(d)?kpi('Notas de crédito',money(creditadoDe(d),d.moeda)):''}${kpi('Em dívida',money(Math.max(0,saldo(d)),d.moeda),d.vencimento?'vence a '+fd(d.vencimento):'',saldo(d)>0&&d.vencimento<TODAY?'bad':'')}</div>`:'';
 return head(`${esc(T.n)} ${esc(d.numero||'(rascunho)')}`,`${esc(cliNome(d))} · ${fd(d.data)} · ${pill(s)}`,acts.join(''))+resumo+
 `<div class="docwrap"><div class="paperbox">${paper(d)}</div><aside>${card('Ligações',hist.length?`<ul class="hist">${hist.join('')}</ul>`:'<p class="mut">Sem documentos ligados.</p>')}
 ${d.estado!=='rascunho'?card('Enviar ao cliente',`<div class="acts col"><a class="btn g" href="${waLink(d)}" target="_blank" rel="noopener">WhatsApp</a><a class="btn g" href="${mailLink(d)}">Email</a><button class="btn g" data-act="copiarTxt" data-id="${d.id}">Copiar mensagem</button></div><p class="hint">Para enviar o PDF: <b>Imprimir / PDF</b> → “Guardar como PDF” e anexe-o na conversa.</p>`):''}
 ${card('Registo',`<dl class="kv"><dt>Criado</dt><dd>${fdt(d.criado)} · ${esc(userName(d.por))}</dd>${d.emitidoEm?`<dt>Emitido</dt><dd>${fdt(d.emitidoEm)}</dd>`:''}${d.anuladoEm?`<dt>Anulado</dt><dd>${fdt(d.anuladoEm)} · ${esc(userName(d.anuladoPor))}<br>${esc(d.motivoAnulacao)}</dd>`:''}</dl>`)}</aside></div>`};
const userName=id=>(db.users.find(u=>u.id===id)||{}).nome||'—';

/* ---------- clientes ---------- */
function cliStats(c){const ds=db.docs.filter(d=>d.clienteId===c.id);return{fact:sum(ds.filter(d=>d.data.startsWith(ano())),factMT),divida:sum(ds.filter(d=>(d.tipo==='FT'||d.tipo==='ND')),d=>emMT(d,Math.max(0,saldo(d)))),n:ds.filter(d=>d.estado==='emitido').length,ult:ds.filter(vendas).map(d=>d.data).sort().pop()}}
V.clientes=()=>{const q=norm(F.cli);let l=db.clientes.filter(c=>!q||norm([c.nome,c.nuit,c.codigo,c.tel,c.email,c.contacto,c.cidade].join(' ')).includes(q));
 l.sort((a,b)=>(b.activo-a.activo)||a.nome.localeCompare(b.nome));
 return head('Clientes',db.clientes.length+' clientes',`${can()?'<button class="btn" data-act="cliNovo">+ Novo cliente</button>':''}<button class="btn g" data-act="expCli">Exportar</button>`)+
 `<div class="filters"><input id="qCli" type="search" placeholder="Procurar por nome, NUIT, código, telefone…" value="${esc(F.cli)}"></div>`+
 tbl([['Código'],['Cliente'],['NUIT'],['Contacto'],['Facturado '+ano(),'n'],['Em dívida','n']],l.map(c=>{const s=cliStats(c);return`<tr class="rowlink ${c.activo?'':'off'}" data-href="#cliente/${c.id}"><td class="mut">${esc(c.codigo)}</td><td><a href="#cliente/${c.id}"><b>${esc(c.nome)}</b></a><div class="mut sm">${esc(c.tipo)}${c.cidade?' · '+esc(c.cidade):''}${c.activo?'':' · inactivo'}</div></td><td>${esc(c.nuit||'—')}</td><td>${esc(c.tel||'')}${c.email?`<div class="mut sm">${esc(c.email)}</div>`:''}</td><td class="n">${s.fact?mt0(s.fact):''}</td><td class="n">${s.divida>0.004?`<b class="red">${mt0(s.divida)}</b>`:''}</td></tr>`}),q?'Nenhum cliente encontrado.':'Ainda não há clientes. Adicione o primeiro.')};
function extracto(c){const ds=db.docs.filter(d=>d.clienteId===c.id&&emitido(d)&&['FT','FR','ND','RC','NC'].includes(d.tipo)).sort((a,b)=>a.data.localeCompare(b.data)||String(a.emitidoEm).localeCompare(String(b.emitidoEm)));
 let s=0;const rows=[];ds.forEach(d=>{let deb=0,cre=0;
  if(d.tipo==='FT'||d.tipo==='ND')deb=emMT(d,d.total-d.retencao);else if(d.tipo==='RC')cre=emMT(d);else if(d.tipo==='NC')cre=emMT(d,d.total-d.retencao);else if(d.tipo==='FR'){deb=emMT(d,d.total-d.retencao);cre=deb}
  s=r2(s+deb-cre);rows.push({d,deb,cre,s})});return rows}
V.cliente=R=>{const c=cliente(R.a);if(!c)return head('Cliente')+'<p class="empty">Cliente não encontrado. <a href="#clientes">Voltar</a></p>';
 const st=cliStats(c),ex=extracto(c),ds=db.docs.filter(d=>d.clienteId===c.id).sort((a,b)=>b.data.localeCompare(a.data)||String(b.numero).localeCompare(String(a.numero)));
 const av=db.avencas.filter(a=>a.clienteId===c.id);
 return head(esc(c.nome),`${esc(c.codigo)} · ${esc(c.tipo)}${c.nuit?' · NUIT '+esc(c.nuit):''}${c.activo?'':' · <b class="red">inactivo</b>'}`,
  (can()?`<button class="btn g" data-act="cliEdit" data-id="${c.id}">Editar</button>${['CT','FT','FR'].map(t=>`<a class="btn ${t==='FT'?'':'g'}" href="#novo/${t}?cliente=${c.id}">+ ${TIPOS[t].ini}</a>`).join('')}`:'')+`<button class="btn g" data-act="extracto" data-id="${c.id}">Extracto PDF</button>`)+
 `<div class="kpis">${kpi('Facturado em '+ano(),mt0(st.fact))}${kpi('Em dívida',mt0(st.divida),'',st.divida>0?'bad':'')}${kpi('Documentos',st.n)}${kpi('Última venda',st.ult?fd(st.ult):'—')}</div>
 <div class="g2">${card('Dados',`<dl class="kv">${[['Contacto',c.contacto],['Telefone',c.tel],['Email',c.email],['Morada',[c.morada,c.cidade,c.pais].filter(Boolean).join(', ')],['Notas',c.notas]].filter(x=>x[1]).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')||'<dd class="mut">Sem dados de contacto.</dd>'}</dl>`)}
 ${card('Avenças',av.length?`<ul class="hist">${av.map(a=>`<li>${esc(a.descricao)} · ${PERIODOS[a.periodicidade]} · próxima ${fd(a.proxima)} ${a.activa?'':'· <span class="mut">parada</span>'}</li>`).join('')}</ul>`:'<p class="mut">Sem avenças.</p>',can()?`<button class="lk" data-act="avNovo" data-id="${c.id}">+ Avença</button>`:'')}</div>`+
 card('Conta corrente (valores em MT)',tbl([['Data'],['Documento'],['Débito','n'],['Crédito','n'],['Saldo','n']],ex.map(x=>`<tr><td>${fd(x.d.data)}</td><td>${tipoTag(x.d.tipo)} ${docLink(x.d)}</td><td class="n">${x.deb?num(x.deb):''}</td><td class="n">${x.cre?num(x.cre):''}</td><td class="n"><b>${num(x.s)}</b></td></tr>`),'Sem movimentos.'))+
 card('Todos os documentos',tbl([['Documento'],['Data'],['Assunto'],['Total','n'],['Situação']],ds.map(d=>`<tr class="rowlink" data-href="#doc/${d.id}"><td>${tipoTag(d.tipo)} ${docLink(d)}</td><td>${fd(d.data)}</td><td class="mut">${esc(d.assunto)}</td><td class="n">${valDoc(d)}</td><td>${pill(sit(d))}</td></tr>`),'Sem documentos.'))};

/* ---------- serviços ---------- */
V.servicos=()=>{const q=norm(F.art),y=ano(),vend=new Map();
 db.docs.filter(d=>emitido(d)&&d.data.startsWith(y)&&['FT','FR','ND','NC'].includes(d.tipo)).forEach(d=>linhasDe(d.id).forEach(l=>{if(!l.artigoId)return;vend.set(l.artigoId,r2((vend.get(l.artigoId)||0)+(d.tipo==='NC'?-1:1)*l.base*d.cambio))}));
 const l=db.artigos.filter(a=>!q||norm([a.codigo,a.nome,a.categoria,a.descricao].join(' ')).includes(q)).sort((a,b)=>(b.activo-a.activo)||(a.categoria+a.codigo).localeCompare(b.categoria+b.codigo));
 return head('Serviços e produtos','O catálogo preenche as linhas dos documentos com um clique.',can()?'<button class="btn" data-act="artNovo">+ Novo serviço</button>':'')+
 `<div class="filters"><input id="qArt" type="search" placeholder="Procurar no catálogo…" value="${esc(F.art)}"></div>`+
 tbl([['Código'],['Serviço'],['Categoria'],['Unidade'],['Preço','n'],['IVA','n'],['Vendido '+y,'n']],l.map(a=>`<tr class="${a.activo?'':'off'} ${can()?'rowlink':''}" ${can()?`data-act="artEdit" data-id="${a.id}"`:''}><td class="mut">${esc(a.codigo)}</td><td><b>${esc(a.nome)}</b>${a.descricao?`<div class="mut sm">${esc(a.descricao)}</div>`:''}</td><td>${esc(a.categoria)}</td><td>${esc(a.unidade)}</td><td class="n">${a.preco?mt(a.preco):'<span class="mut">a definir</span>'}</td><td class="n">${pct(a.iva)}</td><td class="n">${vend.get(a.id)?mt0(vend.get(a.id)):''}</td></tr>`),'Catálogo vazio.')};

/* ---------- avenças ---------- */
V.avencas=()=>{const l=[...db.avencas].sort((a,b)=>(b.activa-a.activa)||a.proxima.localeCompare(b.proxima)),dev=avencasDevidas();
 return head('Avenças','Serviços facturados de forma periódica: manutenção, alojamento, suporte, licenças…',can()?`${dev.length?`<button class="btn" data-act="gerarAv">Gerar ${dev.length} em atraso</button>`:''}<button class="btn ${dev.length?'g':''}" data-act="avNovo">+ Nova avença</button>`:'')+
 tbl([['Cliente'],['Descrição'],['Periodicidade'],['Gera'],['Valor','n'],['Próxima'],['Última']],l.map(a=>{const c=cliente(a.clienteId)||{},t=calcDoc(a),u=doc(a.ultimaId);
  return`<tr class="${a.activa?'':'off'} ${can()?'rowlink':''}" ${can()?`data-act="avEdit" data-id="${a.id}"`:''}><td><b>${esc(c.nome||'—')}</b></td><td>${esc(a.descricao)}</td><td>${PERIODOS[a.periodicidade]}</td><td>${tipoTag(a.tipoDoc)}</td><td class="n">${money(t.total,a.moeda)}</td><td class="${a.activa&&a.proxima<=TODAY?'red':''}">${a.activa?fd(a.proxima):'<span class="mut">parada</span>'}</td><td>${u?docLink(u):'—'}</td></tr>`}),'Ainda não há avenças.')+
 `<p class="hint">Quando chega a data, carregue em <b>Gerar</b> (aqui ou no Painel): o sistema emite a factura (ou pró-forma) de cada avença com o período no assunto e marca a próxima data.</p>`};

/* ---------- relatórios ---------- */
V.relatorios=()=>{const T=F.relT,y=F.relA||ano(),m=F.relM||TODAY.slice(0,7);
 const anos=[...new Set([ano(),...db.docs.map(d=>d.data.slice(0,4)),...(db.fmov||[]).map(x=>x.data.slice(0,4))])].sort().reverse(),meses=[...new Set([TODAY.slice(0,7),...db.docs.map(d=>ym(d.data)),...(db.fmov||[]).map(x=>ym(x.data))])].sort().reverse();
 const selA=`<select id="relA" aria-label="Ano">${anos.map(a=>`<option ${a===y?'selected':''}>${a}</option>`).join('')}</select>`,selM=`<select id="relM" aria-label="Mês">${meses.map(k=>`<option value="${k}" ${k===m?'selected':''}>${mlong(k)}</option>`).join('')}</select>`;
 let body='',fil='';const dy=db.docs.filter(d=>d.data.startsWith(y)),dm=db.docs.filter(d=>ym(d.data)===m);
 if(T==='vendas'){fil=selA;const ks=Array.from({length:12},(_,i)=>y+'-'+pad(i+1)),ser=ks.map(k=>{const ds=dy.filter(d=>ym(d.data)===k);return{k,f:sum(ds,factMT),r:sum(ds,recMT),iva:sum(ds,d=>!emitido(d)?0:['FT','FR','ND'].includes(d.tipo)?d.iva*d.cambio:d.tipo==='NC'?-d.iva*d.cambio:0),n:ds.filter(vendas).length}});
  const mx=Math.max(1,...ser.flatMap(s=>[s.f,s.r]));
  body=card('Facturado e recebido em '+y,bars(ser.map(s=>({l:mlab(s.k),v:[s.f,s.r],t:mlong(s.k)})),mx,['Facturado','Recebido']))+
  tbl([['Mês'],['Documentos','n'],['Facturado (c/ IVA)','n'],['dos quais IVA','n'],['Recebido','n']],ser.map(s=>`<tr><td>${mlong(s.k)}</td><td class="n">${s.n||''}</td><td class="n">${s.f?mt(s.f):''}</td><td class="n">${s.iva?mt(s.iva):''}</td><td class="n">${s.r?mt(s.r):''}</td></tr>`).concat([`<tr class="tot"><td>Total</td><td class="n">${sum(ser,s=>s.n)}</td><td class="n">${mt(sum(ser,s=>s.f))}</td><td class="n">${mt(sum(ser,s=>s.iva))}</td><td class="n">${mt(sum(ser,s=>s.r))}</td></tr>`]));REL=()=>[['Mês','Documentos','Facturado','IVA','Recebido'],...ser.map(s=>[s.k,s.n,s.f,s.iva,s.r])]}
 else if(T==='clientes'){fil=selA;const mp=new Map();dy.forEach(d=>{const v=factMT(d);if(!v)return;mp.set(d.clienteId,r2((mp.get(d.clienteId)||0)+v))});
  const l=[...mp].map(([id,v])=>({c:cliente(id)||{nome:'—'},v})).sort((a,b)=>b.v-a.v),mx=Math.max(1,...l.map(x=>x.v)),tot=sum(l,x=>x.v);
  body=card('Facturação por cliente · '+y,l.length?l.map(x=>hbar(x.c.nome,x.v,mx,mt0(x.v)+' · '+pct(tot?x.v/tot*100:0))).join(''):'<p class="empty">Sem facturação neste ano.</p>');REL=()=>[['Cliente','NUIT','Facturado (MT)'],...l.map(x=>[x.c.nome,x.c.nuit||'',x.v])]}
 else if(T==='servicos'){fil=selA;const mp=new Map();dy.filter(d=>emitido(d)&&['FT','FR','ND','NC'].includes(d.tipo)).forEach(d=>linhasDe(d.id).forEach(l=>{const a=artigo(l.artigoId),k=a?a.nome:'Outros (escritos à mão)',o=mp.get(k)||{v:0,q:0,cat:a?a.categoria:''};const sg=d.tipo==='NC'?-1:1;o.v=r2(o.v+sg*l.base*d.cambio);o.q=r2(o.q+sg*l.quantidade);mp.set(k,o)}));
  const l=[...mp].sort((a,b)=>b[1].v-a[1].v),mx=Math.max(1,...l.map(x=>x[1].v));
  body=card('Vendas por serviço (sem IVA) · '+y,l.length?l.map(([k,o])=>hbar(k,o.v,mx,mt0(o.v))).join(''):'<p class="empty">Sem vendas neste ano.</p>');REL=()=>[['Serviço','Categoria','Quantidade','Valor sem IVA (MT)'],...l.map(([k,o])=>[k,o.cat,o.q,o.v])]}
 else if(T==='iva'){fil=selM;const l=dm.filter(d=>emitido(d)&&['FT','FR','ND','NC'].includes(d.tipo)).sort((a,b)=>a.numero.localeCompare(b.numero));
  const rows=[];const tx=new Map();l.forEach(d=>{const sg=d.tipo==='NC'?-1:1;resumoIva(linhasDe(d.id)).forEach(x=>{const b=r2(sg*x.base*d.cambio),i=r2(sg*x.iva*d.cambio);rows.push({d,t:x.taxa,mot:x.motivo,b,i});const o=tx.get(x.taxa)||{b:0,i:0};o.b=r2(o.b+b);o.i=r2(o.i+i);tx.set(x.taxa,o)})});
  body=`<div class="kpis">${[...tx].sort((a,b)=>b[0]-a[0]).map(([t,o])=>kpi('Taxa '+pct(t),mt(o.i),'incidência '+mt(o.b))).join('')}${kpi('IVA liquidado no mês',mt(sum([...tx.values()],o=>o.i)),'soma do mês','ok')}</div>`+
  tbl([['Documento'],['Data'],['Cliente'],['NUIT'],['Taxa','n'],['Incidência (MT)','n'],['IVA (MT)','n']],rows.map(x=>`<tr><td>${tipoTag(x.d.tipo)} ${docLink(x.d)}</td><td>${fd(x.d.data)}</td><td>${esc(cliNome(x.d))}</td><td>${esc((x.d.cli||{}).nuit||'')}</td><td class="n">${pct(x.t)}${x.mot?`<div class="mut sm">${esc(x.mot)}</div>`:''}</td><td class="n">${num(x.b)}</td><td class="n">${num(x.i)}</td></tr>`),'Sem documentos com IVA neste mês.')+
  `<p class="hint">Mapa de apoio à declaração periódica do IVA (Modelo A). Confirme sempre com o seu contabilista.</p>`;
  REL=()=>[['Documento','Data','Cliente','NUIT','Taxa','Motivo isenção','Incidência (MT)','IVA (MT)'],...rows.map(x=>[x.d.numero,x.d.data,cliNome(x.d),(x.d.cli||{}).nuit||'',x.t,x.mot,x.b,x.i])]}
 else if(T==='dividas'){const ab=db.docs.filter(d=>(d.tipo==='FT'||d.tipo==='ND')&&saldo(d)>0.004).map(d=>({d,s:emMT(d,saldo(d)),dias:d.vencimento?diff(TODAY,d.vencimento):0})).sort((a,b)=>b.dias-a.dias);
  const B=[['A vencer',x=>x.dias<=0],['1–30 dias',x=>x.dias>0&&x.dias<=30],['31–60 dias',x=>x.dias>30&&x.dias<=60],['61–90 dias',x=>x.dias>60&&x.dias<=90],['Mais de 90 dias',x=>x.dias>90]];
  body=`<div class="kpis">${B.map(([l,f],i)=>kpi(l,mt0(sum(ab.filter(f),x=>x.s)),ab.filter(f).length+' facturas',i>=3&&ab.some(f)?'bad':'')).join('')}</div>`+
  tbl([['Factura'],['Cliente'],['Vencimento'],['Atraso','n'],['Em dívida','n'],['']],ab.map(x=>`<tr><td>${docLink(x.d)}</td><td>${esc(cliNome(x.d))}</td><td>${fd(x.d.vencimento)}</td><td class="n ${x.dias>0?'red':''}">${x.dias>0?x.dias+' dias':'—'}</td><td class="n"><b>${money(saldo(x.d),x.d.moeda)}</b></td><td class="n"><a class="lk" href="${waLink(x.d)}" target="_blank" rel="noopener">Lembrar</a></td></tr>`),'Ninguém lhe deve nada. 🎉');
  REL=()=>[['Factura','Cliente','Vencimento','Dias de atraso','Em dívida (MT)'],...ab.map(x=>[x.d.numero,cliNome(x.d),x.d.vencimento,Math.max(0,x.dias),x.s])]}
 else if((T==='saidas'||T==='caixa')&&typeof relFin==='function'){const x=relFin(T,y,m,selA,selM);body=x.body;fil=x.fil;REL=x.rows}
 else if(T==='recebimentos'){fil=selM;const l=dm.filter(d=>emitido(d)&&(d.tipo==='RC'||d.tipo==='FR')).sort((a,b)=>a.data.localeCompare(b.data));const mp=new Map();l.forEach(d=>mp.set(d.metodo,r2((mp.get(d.metodo)||0)+emMT(d))));const mx=Math.max(1,...mp.values());
  body=card('Por método · '+mlong(m),[...mp].length?[...mp].sort((a,b)=>b[1]-a[1]).map(([k,v])=>hbar(k,v,mx,mt0(v))).join(''):'<p class="empty">Sem recebimentos neste mês.</p>')+
  tbl([['Data'],['Documento'],['Cliente'],['Método'],['Referência'],['Valor (MT)','n']],l.map(d=>`<tr><td>${fd(d.data)}</td><td>${tipoTag(d.tipo)} ${docLink(d)}</td><td>${esc(cliNome(d))}</td><td>${esc(d.metodo)}</td><td class="mut">${esc(d.pagamentoRef)}</td><td class="n">${num(emMT(d))}</td></tr>`),'');
  REL=()=>[['Data','Documento','Cliente','Método','Referência','Valor (MT)'],...l.map(d=>[d.data,d.numero,cliNome(d),d.metodo,d.pagamentoRef,emMT(d)])]}
 return head('Relatórios','Valores em meticais (documentos noutras moedas ao câmbio do documento).',`<button class="btn g" data-act="expRel">Exportar (Excel)</button><button class="btn g" data-act="printRel">Imprimir</button>`)+
 chips('fRel',T,[['vendas','Vendas'],['clientes','Por cliente'],['servicos','Por serviço'],['iva','Mapa do IVA'],['dividas','Dívidas'],['recebimentos','Recebimentos'],...(typeof FIN_ON==='function'&&FIN_ON()?[['saidas','Despesas (saídas)'],['caixa','Entradas e saídas']]:[])])+(fil?`<div class="filters">${fil}</div>`:'')+`<div id="relBody">${body}</div>`};
let REL=()=>[];

/* ---------- utilizadores ---------- */
V.utilizadores=()=>{const l=[...db.users].sort((a,b)=>(a.activo-b.activo)||a.nome.localeCompare(b.nome));
 return head('Utilizadores','Quem pode entrar no sistema e o que pode fazer.',`<button class="btn" data-act="convidar">Convidar pessoa</button>`)+
 tbl([['Nome'],['Email'],['Papel'],['Estado'],['']],l.map(u=>`<tr><td><b>${esc(u.nome)}</b>${u.id===ME.id?' <span class="mut">(eu)</span>':''}</td><td>${esc(u.email)}</td><td>${u.id===ME.id?esc(u.papel):`<select data-papel="${u.id}" aria-label="Papel de ${esc(u.nome)}">${opt(PAPEIS,u.papel)}</select>`}</td><td>${u.activo?'<span class="tag ok">Activo</span>':'<span class="tag amb">Por aprovar / inactivo</span>'}</td><td class="n">${u.id===ME.id?'':`<button class="btn sm ${u.activo?'g':''}" data-act="userAct" data-id="${u.id}">${u.activo?'Desactivar':'Aprovar'}</button>`}</td></tr>`))+
 card('Papéis',`<dl class="kv"><dt>Administrador</dt><dd>Tudo: anular documentos, definições, numeração, utilizadores e auditoria.</dd><dt>Facturação</dt><dd>Clientes, serviços, cotações, facturas, recibos, notas de crédito e avenças. Não anula.</dd><dt>Consulta</dt><dd>Só ver e imprimir.</dd></dl>`)};

/* ---------- auditoria ---------- */
let AUD=null;
V.auditoria=()=>{if(!AUD){sb.from('auditoria').select('*').order('id',{ascending:false}).limit(500).then(({data,error})=>{AUD=error?[]:data;if(error)toast(errMsg(error),1);if(route().r==='auditoria')render()});return head('Auditoria')+'<p class="mut">A carregar…</p>'}
 const q=norm(F.aud),OP={INSERT:'Criou',UPDATE:'Alterou',DELETE:'Apagou'},TBN={documentos:'Documento',clientes:'Cliente',artigos:'Serviço',avencas:'Avença',config:'Definições',perfis:'Utilizador',numeracao:'Numeração',fin_movimentos:'Movimento',fin_contas:'Conta',fin_categorias:'Categoria',fin_obrigacoes:'Obrigação',fin_pessoal:'Pessoa',fin_salarios:'Salário',fin_tarefas:'Regularização'};
 const l=AUD.filter(a=>!q||norm([a.nome,a.tabela,a.resumo,a.operacao].join(' ')).includes(q));
 return head('Auditoria','Últimas 500 alterações, registadas pela própria base de dados.',`<button class="btn g" data-act="audReload">Actualizar</button>`)+
 `<div class="filters"><input id="qAud" type="search" placeholder="Procurar…" value="${esc(F.aud)}"></div>`+
 tbl([['Quando'],['Quem'],['Acção'],['O quê'],['Detalhe']],l.map(a=>`<tr><td>${fdt(a.t)}</td><td>${esc(a.nome)}</td><td>${OP[a.operacao]||a.operacao}</td><td>${TBN[a.tabela]||a.tabela}</td><td>${a.tabela==='documentos'&&a.registo&&doc(a.registo)?`<a href="#doc/${a.registo}">${esc(a.resumo)}</a>`:esc(a.resumo)}${a.operacao==='UPDATE'&&a.dados&&a.tabela!=='documentos'?`<div class="mut sm">${esc(Object.keys(a.dados).filter(k=>!['criado'].includes(k)).join(', '))}</div>`:''}</td></tr>`),'Sem registos.')};

/* ---------- definições ---------- */
V.definicoes=()=>{const c=db.cfg,b=[...(c.bancos||[])];while(b.length<4)b.push({});const y=+ano();
 const nums=Object.keys(TIPOS).map(t=>({t,u:(db.num.find(n=>n.tipo===t&&n.ano===y)||{}).ultimo||0}));
 const inp=(n,l,v,x)=>`<div class="${x&&x.w||''}"><label for="c_${n}">${l}</label><input id="c_${n}" name="${n}" value="${esc(v??'')}" ${x&&x.a||''}>${x&&x.h?`<p class="hint">${x.h}</p>`:''}</div>`;
 return head('Definições','Dados que aparecem nos documentos e regras do sistema.')+
 `<form data-f="cfg">`+card('Empresa',`<div class="fg">${inp('nome','Nome',c.nome,{w:'w2',a:'required'})}${inp('nuit','NUIT',c.nuit,{a:'inputmode="numeric" maxlength="12"',h:c.nuit?'':'<b class="red">Obrigatório nas facturas.</b>'})}${inp('nuel','NUEL',c.nuel)}${inp('morada','Morada',c.morada,{w:'w2'})}${inp('cidade','Localidade / Província',c.cidade,{w:'w2'})}${inp('tel','Telefone',c.tel)}${inp('email','Email',c.email,{a:'type="email"'})}${inp('site','Site',c.site)}${inp('responsavel','Quem assina os documentos',c.responsavel,{h:'Ex.: Jean M. John — Administrador'})}</div>`)+
 card('Contas para pagamento',`<div class="fg banks">${b.map((x,i)=>`${inp('b_banco_'+i,'Banco',x.banco)}${inp('b_titular_'+i,'Titular',x.titular)}${inp('b_conta_'+i,'N.º de conta',x.conta)}${inp('b_nib_'+i,'NIB',x.nib)}`).join('')}</div><p class="hint">Saem nas cotações, pró-formas e facturas. Deixe em branco as linhas que não usa.</p>`)+
 card('Documentos',`<div class="fg">${`<div><label for="c_iva">IVA por defeito</label><select id="c_iva" name="ivaPadrao">${opt(IVAS,c.ivaPadrao)}</select></div>`}${inp('validadeDias','Validade das cotações (dias)',c.validadeDias,{a:'type="number" min="1" max="365"'})}${inp('prazoDias','Prazo de pagamento das facturas (dias)',c.prazoDias,{a:'type="number" min="0" max="365"'})}
  <div class="w"><label for="c_tct">Condições das cotações</label><textarea id="c_tct" name="termosCT">${esc(c.termosCT)}</textarea></div><div class="w"><label for="c_tpf">Condições das pró-formas</label><textarea id="c_tpf" name="termosPF">${esc(c.termosPF)}</textarea></div><div class="w"><label for="c_tft">Condições das facturas</label><textarea id="c_tft" name="termosFT">${esc(c.termosFT)}</textarea></div>${inp('rodape','Rodapé',c.rodape,{w:'w'})}</div>`)+
 card('Assinatura nos documentos',`<div class="sigbox">${c.assinatura?`<img src="${esc(c.assinatura)}" alt="Assinatura actual">`:'<span class="mut">Ainda não há assinatura.</span>'}</div>
  <div class="acts" style="margin:10px 0 14px"><label class="btn g sm" for="sigFile">${c.assinatura?'Trocar assinatura':'Carregar assinatura'}</label><input id="sigFile" type="file" accept="image/png,image/jpeg,image/webp" hidden>${c.assinatura?'<button type="button" class="btn g d sm" data-act="sigDel">Remover</button>':''}</div>
  <label>Pôr a assinatura em</label><div class="chkrow">${Object.entries(TIPOS).map(([k,v])=>chk('sig_'+k,esc(v.p),!Array.isArray(c.assinaturaTipos)||c.assinaturaTipos.includes(k))).join('')}${chk('sig_FIN','Comprovativos de pagamento, recibos de vencimento e CID',!Array.isArray(c.assinaturaTipos)||c.assinaturaTipos.includes('FIN'))}</div>
  <p class="hint">Imagem da assinatura em fundo branco (PNG ou JPG). O fundo é retirado automaticamente. Aparece por cima da linha de “${esc(c.responsavel||c.nome)}” só nos documentos <b>emitidos</b> (nunca nos rascunhos nem nos anulados). Fica guardada na base de dados e só é vista por utilizadores com sessão; não a ponha no repositório do GitHub.</p>`)+
 card('Câmbios por defeito (MT por unidade)',`<div class="fg">${['USD','EUR','ZAR'].map(k=>inp('cb_'+k,k,(c.cambios||{})[k],{a:'type="number" step="0.0001" min="0"'})).join('')}</div><p class="hint">Sugeridos ao criar documentos noutras moedas; pode sempre alterar no documento. Use o câmbio do dia do Banco de Moçambique.</p>`)+
 card('Segurança',`<div class="fg">${inp('sessaoMin','Terminar sessão após inactividade (minutos)',c.sessaoMin,{a:'type="number" min="5" max="480"'})}</div>`)+
 `<div class="savebar"><span></span><button class="btn">Guardar definições</button></div></form>`+
 card('Numeração de '+y,`<p class="mut" style="margin-top:0">Os números são atribuídos pela base de dados, sem saltos, por tipo e por ano. Se já emitiu documentos noutro sistema este ano, indique o último número para continuar a sequência.</p>`+
  tbl([['Tipo'],['Último n.º','n'],['Próximo','n'],['']],nums.map(n=>`<tr><td>${tipoTag(n.t)} ${TIPOS[n.t].n}</td><td class="n">${n.u}</td><td class="n">${n.t} ${y}/${String(n.u+1).padStart(4,'0')}</td><td class="n"><button class="btn g sm" data-act="numEdit" data-id="${n.t}">Alterar</button></td></tr>`)))};

/* ---------- a minha conta ---------- */
V.conta=()=>head('A minha conta',esc(meU().email)+' · '+esc(meU().papel))+
 `<div class="g2">${card('Dados',`<form data-f="perfil" class="fg one"><div><label for="pn">Nome</label><input id="pn" name="nome" value="${esc(meU().nome)}" required></div><div class="acts"><button class="btn">Guardar</button></div></form>`)}
 ${card('Palavra-passe',`<form data-f="senha" class="fg one"><div><label for="np">Nova palavra-passe</label><input id="np" name="pass" type="password" minlength="10" required autocomplete="new-password">${PASS_HINT}</div><div class="acts"><button class="btn">Alterar</button></div></form>`)}</div>`+
 card('Verificação em dois passos (2FA)',`<div id="mfaBox"><p class="mut">A verificar…</p></div>`);
V.conta_after=()=>mfaBox();
async function mfaBox(){const b=$('#mfaBox');if(!b)return;try{const {data}=await sb.auth.mfa.listFactors();const t=(data.totp||[]).find(x=>x.status==='verified');
 b.innerHTML=t?`<p><span class="tag ok">Activa</span> Ao entrar, é pedido o código da aplicação de autenticação.</p><button class="btn g d" data-act="mfaOff" data-id="${t.id}">Desactivar</button>`:`<p>Protege a conta mesmo que alguém descubra a palavra-passe. Precisa de uma aplicação como Google Authenticator ou Microsoft Authenticator.</p><button class="btn" data-act="mfaOn">Activar</button>`}catch(e){b.innerHTML=`<p class="red">${esc(errMsg(e))}</p>`}}
