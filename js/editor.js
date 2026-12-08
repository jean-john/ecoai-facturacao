"use strict";
/* ---------- editor de documentos (cotação, pró-forma, factura, factura-recibo, notas) ---------- */
let ED=null,AV=null;
const LT={ed:()=>ED,av:()=>AV};
const calcLine=l=>{const q=+l.quantidade||0,p=+l.preco||0,dp=+l.descontoPct||0,ip=+l.ivaPct||0,br=r2(q*p),ds=r2(br*dp/100),ba=r2(br-ds),iv=r2(ba*ip/100);return{br,ds,ba,iv,tot:r2(ba+iv)}};
function calcDoc(o){let b=0,d=0,ba=0,i=0;(o.linhas||[]).forEach(l=>{const c=calcLine(l);b+=c.br;d+=c.ds;ba+=c.ba;i+=c.iv});b=r2(b);d=r2(d);ba=r2(ba);i=r2(i);
 const ret=r2(ba*(+o.retencaoPct||0)/100);return{subtotal:b,descontos:d,base:ba,iva:i,total:r2(ba+i),retencao:ret,liquido:r2(ba+i-ret)}}
const novaLinha=()=>({artigoId:'',descricao:'',unidade:'un',quantidade:1,preco:0,descontoPct:0,ivaPct:+db.cfg.ivaPadrao||16,ivaMotivo:''});
const copiaLinhas=id=>linhasDe(id).map(l=>({artigoId:l.artigoId||'',descricao:l.descricao,unidade:l.unidade,quantidade:l.quantidade,preco:l.preco,descontoPct:l.descontoPct,ivaPct:l.ivaPct,ivaMotivo:l.ivaMotivo||''}));
const venceDefault=(t,data)=>t==='CT'||t==='PF'?addDays(data,+db.cfg.validadeDias||30):t==='FT'||t==='ND'?addDays(data,+db.cfg.prazoDias||15):'';
const termosDefault=t=>({CT:db.cfg.termosCT,PF:db.cfg.termosPF,FT:db.cfg.termosFT,ND:db.cfg.termosFT}[t]||'');

function edInit(R){const key=location.hash;if(ED&&ED._key===key)return;
 if(R.r==='editar'){const d=doc(R.a);if(!d||d.estado!=='rascunho'){ED={_key:key,_erro:'Só se editam rascunhos.'};return}
  ED={_key:key,id:d.id,tipo:d.tipo,clienteId:d.clienteId,data:d.data<TODAY?TODAY:d.data,vencimento:d.vencimento||'',moeda:d.moeda,cambio:d.cambio,comCambio:d.comCambio!==false,referencia:d.referencia,assunto:d.assunto,notas:d.notas,termos:d.termos,
   origemId:d.origemId||'',docRefId:d.docRefId||'',retencaoPct:d.retencaoPct,metodo:d.metodo||'Transferência bancária',pagamentoRef:d.pagamentoRef,avencaId:d.avencaId||'',linhas:copiaLinhas(d.id)};
  if(!ED.linhas.length)ED.linhas=[novaLinha()];return}
 const t=TIPOS[R.a]&&R.a!=='RC'?R.a:'FT',q=R.q;
 ED={_key:key,tipo:t,clienteId:q.cliente||'',data:TODAY,vencimento:venceDefault(t,TODAY),moeda:'MZN',cambio:1,comCambio:true,referencia:'',assunto:'',notas:'',termos:termosDefault(t),
  origemId:'',docRefId:'',retencaoPct:0,metodo:'Transferência bancária',pagamentoRef:'',avencaId:'',linhas:[novaLinha()]};
 const src=doc(q.de||q.copia||q.ref);
 if(src){Object.assign(ED,{clienteId:src.clienteId,moeda:src.moeda,cambio:src.cambio,comCambio:src.comCambio!==false,referencia:src.referencia,assunto:src.assunto,retencaoPct:src.retencaoPct,linhas:copiaLinhas(src.id)});
  if(q.de)ED.origemId=src.id;
  if(q.ref){ED.docRefId=src.id;ED.assunto=(t==='NC'?'Rectificação da ':'Complemento da ')+src.numero;if(t==='ND')ED.linhas=[novaLinha()]}
  if(q.copia)ED.notas=src.notas}
 if(!ED.linhas.length)ED.linhas=[novaLinha()]}

function lineRows(key){const o=LT[key](),arts=db.artigos.filter(a=>a.activo).sort((a,b)=>(a.categoria+a.nome).localeCompare(b.categoria+b.nome));
 const artOpts=v=>`<option value="">— escrever à mão —</option>`+[...new Set(arts.map(a=>a.categoria||'Outros'))].map(cat=>`<optgroup label="${esc(cat)}">${arts.filter(a=>(a.categoria||'Outros')===cat).map(a=>`<option value="${a.id}" ${a.id===v?'selected':''}>${esc((a.codigo?a.codigo+' · ':'')+a.nome)}</option>`).join('')}</optgroup>`).join('');
 return o.linhas.map((l,i)=>{const c=calcLine(l);return`<div class="lrow" data-li="${i}">
  <div class="lnum">${i+1}</div>
  <div class="lmain"><select data-lf="artigoId" aria-label="Serviço do catálogo">${artOpts(l.artigoId)}</select>
   <textarea data-lf="descricao" rows="${Math.min(5,Math.max(1,String(l.descricao).split('\n').length))}" placeholder="Descrição do serviço (a 1.ª linha sai em destaque; as seguintes como detalhe)" aria-label="Descrição">${esc(l.descricao)}</textarea></div>
  <label class="lf"><span>Qtd.</span><input data-lf="quantidade" type="number" step="0.001" min="0.001" value="${l.quantidade}"></label>
  <label class="lf"><span>Unidade</span><input data-lf="unidade" value="${esc(l.unidade)}" list="unidades"></label>
  <label class="lf"><span>Preço unit.</span><input data-lf="preco" type="number" step="0.01" min="0" value="${l.preco}"></label>
  <label class="lf sm"><span>Desc. %</span><input data-lf="descontoPct" type="number" step="0.01" min="0" max="100" value="${l.descontoPct||0}"></label>
  <label class="lf"><span>IVA</span><select data-lf="ivaPct">${opt(IVAS,l.ivaPct)}</select></label>
  <div class="ltot"><span>Valor</span><b data-lt="${i}">${num(c.ba)}</b></div>
  <button type="button" class="ix" data-act="lDel" data-id="${key}:${i}" aria-label="Remover linha ${i+1}" ${o.linhas.length<2?'disabled':''}>×</button>
  ${+l.ivaPct===0?`<label class="lf w lmot"><span>Motivo da isenção (obrigatório por lei)</span><input data-lf="ivaMotivo" value="${esc(l.ivaMotivo||'Isento de IVA')}" list="motivos"></label>`:''}
 </div>`}).join('')+`<datalist id="unidades">${['un','hora','dia','mês','ano','serviço','projecto','formando','licença','página'].map(u=>`<option value="${u}">`).join('')}</datalist><datalist id="motivos">${MOTIVOS_ISENCAO.map(m=>`<option value="${esc(m)}">`).join('')}</datalist>`}

function totaisHtml(o){const t=calcDoc(o),M=o.moeda||'MZN',mo=x=>money(x,M);
 return`<table class="tots"><tr><td>Total ilíquido</td><td>${mo(t.subtotal)}</td></tr>${t.descontos?`<tr><td>Descontos</td><td>−${mo(t.descontos)}</td></tr>`:''}
 <tr><td>Total sem IVA</td><td>${mo(t.base)}</td></tr><tr><td>IVA</td><td>${mo(t.iva)}</td></tr><tr class="big"><td>Total</td><td>${mo(t.total)}</td></tr>
 ${t.retencao?`<tr><td>Retenção na fonte (${pct(o.retencaoPct)})</td><td>−${mo(t.retencao)}</td></tr><tr class="big"><td>A pagar</td><td>${mo(t.liquido)}</td></tr>`:''}
 ${M!=='MZN'&&o.comCambio!==false?`<tr><td>Contravalor</td><td>${mt(t.total*(+o.cambio||0))}</td></tr>`:''}</table>`}

V.novo=V.editar=R=>{edInit(R);if(ED._erro)return head('Editar documento')+`<p class="empty">${ED._erro} <a href="#documentos">Voltar aos documentos</a></p>`;
 const t=ED.tipo,T=TIPOS[t],clis=db.clientes.filter(c=>c.activo||c.id===ED.clienteId).sort((a,b)=>a.nome.localeCompare(b.nome)),orig=doc(ED.origemId),ref=doc(ED.docRefId);
 const refOpts=db.docs.filter(d=>emitido(d)&&(t==='NC'?['FT','FR','ND']:['FT','FR']).includes(d.tipo)&&(!ED.clienteId||d.clienteId===ED.clienteId||t==='NC')).sort((a,b)=>b.data.localeCompare(a.data)||b.numero.localeCompare(a.numero));
 const lockCli=t==='NC'||!!orig;
 const sub=orig?`A partir ${TIPOS[orig.tipo].a==='o'?'do':'da'} ${TIPOS[orig.tipo].n.toLowerCase()} <a href="#doc/${orig.id}">${esc(orig.numero)}</a>`:t==='NC'?'Corrige (para menos) uma factura já emitida':t==='ND'?'Acrescenta valores a uma factura já emitida':t==='FR'?'Factura já paga no acto: serve de factura e de recibo':t==='PF'?'Proposta de pagamento: não é factura':t==='CT'?'Proposta de preço ao cliente':'Factura a pagar até ao vencimento';
 return`<form id="edForm" class="editor" data-f="doc" autocomplete="off">
 ${head((ED.id?'Rascunho · ':'Nov'+T.a+' ')+T.n.toLowerCase().replace(/^./,c=>ED.id?c.toUpperCase():c),sub)}
 <section class="card"><div class="fg">
  ${t==='NC'?`<div class="w"><label for="edRef">Factura a rectificar</label><select id="edRef" data-ef="docRefId" required>${ref?'':'<option value="">— escolha —</option>'}${refOpts.map(d=>`<option value="${d.id}" ${d.id===ED.docRefId?'selected':''}>${esc(d.numero)} · ${esc(cliNome(d))} · ${money(d.total,d.moeda)}</option>`).join('')}</select></div>`:''}
  <div class="w2"><label for="edCli">Cliente</label><div class="inl"><select id="edCli" data-ef="clienteId" required ${lockCli?'disabled':''}><option value="">— escolha o cliente —</option>${clis.map(c=>`<option value="${c.id}" ${c.id===ED.clienteId?'selected':''}>${esc(c.nome)}${c.nuit?' · NUIT '+esc(c.nuit):''}</option>`).join('')}</select>${lockCli?'':'<button type="button" class="btn g sm" data-act="cliNovoEd">+ Novo</button>'}</div></div>
  <div><label for="edData">Data</label><input id="edData" type="date" data-ef="data" value="${ED.data}" max="${TODAY}" required></div>
  ${t==='CT'||t==='PF'?`<div><label for="edVen">Válida até</label><input id="edVen" type="date" data-ef="vencimento" value="${ED.vencimento}" min="${ED.data}"></div>`:''}
  ${t==='FT'||t==='ND'?`<div><label for="edVen">Vencimento</label><input id="edVen" type="date" data-ef="vencimento" value="${ED.vencimento}" min="${ED.data}"></div>`:''}
  ${t==='ND'?`<div class="w2"><label for="edRef">Factura a que se refere (opcional)</label><select id="edRef" data-ef="docRefId"><option value="">— nenhuma —</option>${refOpts.map(d=>`<option value="${d.id}" ${d.id===ED.docRefId?'selected':''}>${esc(d.numero)} · ${money(d.total,d.moeda)}</option>`).join('')}</select></div>`:''}
  <div><label for="edMoeda">Moeda</label><select id="edMoeda" data-ef="moeda" ${t==='NC'||orig?'disabled':''}>${opt(Object.keys(MOEDAS).map(k=>[k,k==='MZN'?'MZN — Meticais':k]),ED.moeda)}</select></div>
  ${ED.moeda!=='MZN'?`<div><label class="ck"><input type="checkbox" data-ef="comCambio" ${ED.comCambio!==false?'checked':''} ${t==='NC'?'disabled':''}> Mostrar câmbio no documento</label><p class="hint">${ED.comCambio!==false?'O documento mostra o câmbio e o contravalor em MT.':'O documento sai só em '+ED.moeda+', sem câmbio. Os relatórios em MT usam o câmbio de referência das Definições.'}</p></div>`:''}
  ${ED.moeda!=='MZN'&&ED.comCambio!==false?`<div><label for="edCamb">Câmbio (MT por 1 ${ED.moeda})</label><input id="edCamb" type="number" step="0.0001" min="0.0001" data-ef="cambio" value="${ED.cambio}" ${t==='NC'?'disabled':''} required></div>`:''}
  ${t!=='NC'?`<div><label for="edRet">Retenção na fonte (%)</label><input id="edRet" type="number" step="0.01" min="0" max="100" data-ef="retencaoPct" value="${ED.retencaoPct||0}"><p class="hint">Só se o cliente retém imposto.</p></div>`:''}
  ${t==='FR'?`<div><label for="edMet">Pago por</label><select id="edMet" data-ef="metodo">${opt(METODOS.map(m=>[m,m]),ED.metodo)}</select></div><div><label for="edPRef">Referência do pagamento</label><input id="edPRef" data-ef="pagamentoRef" value="${esc(ED.pagamentoRef)}" placeholder="ID da transacção"></div>`:''}
  <div class="w2"><label for="edAss">Assunto</label><input id="edAss" data-ef="assunto" value="${esc(ED.assunto)}" placeholder="Ex.: Desenvolvimento do site institucional"></div>
  <div><label for="edCRef">Referência do cliente</label><input id="edCRef" data-ef="referencia" value="${esc(ED.referencia)}" placeholder="N.º da requisição / OC"></div>
 </div></section>
 <section class="card"><div class="ch"><h2>Serviços e produtos</h2><span class="mut sm">Escolha do catálogo ou escreva à mão</span></div>
  <div class="lines" data-lines="ed" id="edLines">${lineRows('ed')}</div>
  <div class="acts" style="margin-top:12px"><button type="button" class="btn g" data-act="lAdd" data-id="ed">+ Adicionar linha</button></div></section>
 <div class="g2">
  <section class="card"><div class="fg one"><div><label for="edNot">Observações (aparecem no documento)</label><textarea id="edNot" data-ef="notas" rows="3">${esc(ED.notas)}</textarea></div>
   ${t!=='NC'?`<div><label for="edTer">Condições</label><textarea id="edTer" data-ef="termos" rows="3">${esc(ED.termos)}</textarea></div>`:''}</div></section>
  <section class="card" id="edTots">${totaisHtml(ED)}</section></div>
 <div class="savebar"><span class="mut sm">${t==='CT'||t==='PF'?'Depois de emitida, pode convertê-la em factura com um clique.':'Depois de emitido, o documento recebe número e não pode ser alterado.'}</span>
  <div class="acts"><a class="btn g" href="${ED.id?'#doc/'+ED.id:'#documentos'}">Cancelar</a><button type="button" class="btn g" data-act="edSave" data-id="0">Guardar rascunho</button><button type="button" class="btn" data-act="edSave" data-id="1">Emitir ${esc(T.ini.toLowerCase())}</button></div></div>
 </form>`};

function edRefresh(){const l=$('#edLines');if(!l)return;const s=scrollY;$('#main').innerHTML=V.novo(route());scrollTo(0,s)}
function edTotals(key){const o=LT[key]();if(key==='ed'){const t=$('#edTots');if(t)t.innerHTML=totaisHtml(o)}else{const t=$('#avTots');if(t)t.innerHTML=totaisHtml(o)}
 o.linhas.forEach((l,i)=>{const b=document.querySelector(`[data-lines="${key}"] [data-lt="${i}"]`);if(b)b.textContent=num(calcLine(l).ba)})}
function lineInput(t){const box=t.closest('[data-lines]'),row=t.closest('[data-li]');if(!box||!row)return false;const key=box.dataset.lines,o=LT[key](),l=o.linhas[+row.dataset.li],f=t.dataset.lf;if(!l||!f)return true;
 const numF=['quantidade','preco','descontoPct','ivaPct'];l[f]=numF.includes(f)?(t.value===''?'':+t.value):t.value;
 if(f==='artigoId'&&t.value){const a=artigo(t.value);if(a){l.descricao=a.nome+(a.descricao?'\n'+a.descricao:'');l.unidade=a.unidade;l.preco=a.preco;l.ivaPct=a.iva}relines(key);return true}
 if(f==='ivaPct'){relines(key);return true}
 if(f==='descricao'){t.rows=Math.min(5,Math.max(1,t.value.split('\n').length))}
 edTotals(key);return true}
function relines(key){const box=document.querySelector(`[data-lines="${key}"]`);if(box)box.innerHTML=lineRows(key);edTotals(key)}
function edField(t){const f=t.dataset.ef;if(!f||!ED)return false;const numF=['cambio','retencaoPct'];
 if(t.type==='checkbox'){ED[f]=t.checked;if(f==='comCambio'){if(!(+ED.cambio>0)||!ED.comCambio)ED.cambio=+((db.cfg.cambios||{})[ED.moeda])||ED.cambio||1;edRefresh()}return true}
 ED[f]=numF.includes(f)?(t.value===''?0:+t.value):t.value;
 if(f==='moeda'){ED.cambio=ED.moeda==='MZN'?1:(+((db.cfg.cambios||{})[ED.moeda])||1);edRefresh()}
 else if(f==='data'){if(ED.tipo!=='FR'&&ED.tipo!=='NC')ED.vencimento=venceDefault(ED.tipo,ED.data);const v=$('#edVen');if(v){v.value=ED.vencimento;v.min=ED.data}}
 else if(f==='docRefId'&&ED.tipo==='NC'){const r=doc(ED.docRefId);if(r){Object.assign(ED,{clienteId:r.clienteId,moeda:r.moeda,cambio:r.cambio,comCambio:r.comCambio!==false,retencaoPct:r.retencaoPct,linhas:copiaLinhas(r.id),assunto:'Rectificação da '+r.numero})}edRefresh()}
 else if(f==='clienteId'&&ED.tipo==='ND'){ED.docRefId='';edRefresh()}
 else edTotals('ed');return true}

async function edSave(emitir){const o=ED;if(!o)return;
 if(!o.clienteId)return toast('Escolha o cliente.',1);
 if(o.tipo==='NC'&&!o.docRefId)return toast('Escolha a factura a rectificar.',1);
 const bad=o.linhas.findIndex(l=>!String(l.descricao).trim()||!(+l.quantidade>0)||!(+l.preco>=0)||l.preco==='');
 if(bad>=0)return toast(`Linha ${bad+1}: preencha a descrição, a quantidade e o preço.`,1);
 const t=calcDoc(o);if(t.total<=0)return toast('O total tem de ser maior que zero.',1);
 if(o.moeda!=='MZN'&&o.comCambio!==false&&!(+o.cambio>0))return toast('Indique o câmbio.',1);
 if(o.moeda!=='MZN'&&!(+o.cambio>0))o.cambio=+((db.cfg.cambios||{})[o.moeda])||1;
 const p={id:o.id||null,tipo:o.tipo,cliente_id:o.clienteId,data:o.data,vencimento:o.vencimento||null,moeda:o.moeda,cambio:o.cambio,com_cambio:o.comCambio!==false,referencia:o.referencia,assunto:o.assunto,notas:o.notas,termos:o.tipo==='NC'?'':o.termos,
  origem_id:o.origemId||null,doc_ref_id:o.docRefId||null,retencao_pct:o.retencaoPct||0,metodo:o.metodo,pagamento_ref:o.pagamentoRef,avenca_id:o.avencaId||null,emitir:!!emitir,
  linhas:o.linhas.map(l=>({artigo_id:l.artigoId||null,descricao:String(l.descricao).trim(),unidade:l.unidade||'un',quantidade:+l.quantidade,preco:+l.preco,desconto_pct:+l.descontoPct||0,iva_pct:+l.ivaPct||0,iva_motivo:l.ivaMotivo||''}))};
 const doIt=async()=>{closeModal();const id=await run(async()=>{const id=await rpc('guardar_documento',{p});await refetchDocs([id,o.origemId,o.docRefId]);ED=null;return id});
  if(id){toast(emitir?`${TIPOS[o.tipo].ini} ${doc(id).numero} emitid${TIPOS[o.tipo].a}.`:'Rascunho guardado.');go('doc/'+id)}};
 if(!emitir)return doIt();
 const c=cliente(o.clienteId);
 confirmBox('Emitir '+TIPOS[o.tipo].n.toLowerCase(),`<b>${esc(c?c.nome:'')}</b> · total <b>${money(t.retencao?t.liquido:t.total,o.moeda)}</b>${t.retencao?' (já com retenção)':''}.<br><br>${o.tipo==='CT'||o.tipo==='PF'?'O documento recebe número e já não se altera (pode sempre fazer outro).':'O documento recebe número definitivo e <b>não se pode alterar nem apagar</b>. Erros corrigem-se com nota de crédito ou anulação.'}`,'Emitir',doIt)}
