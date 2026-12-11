"use strict";
/* ---------- documento em A4 (pré-visualização e impressão / PDF) ---------- */
function resumoIva(ls){const m=new Map();ls.forEach(l=>{const k=l.ivaPct+'|'+(l.ivaPct?'':l.ivaMotivo||'Isento de IVA');const o=m.get(k)||{taxa:l.ivaPct,motivo:l.ivaPct?'':(l.ivaMotivo||'Isento de IVA'),base:0,iva:0};o.base=r2(o.base+l.base);o.iva=r2(o.iva+l.iva);m.set(k,o)});
 return[...m.values()].sort((a,b)=>b.taxa-a.taxa)}
function empresaHtml(){const c=db.cfg;return`<div class="p-emp"><b>${esc(c.nome)}</b>${c.morada?`<span>${esc(c.morada)}</span>`:''}${c.cidade?`<span>${esc(c.cidade)}</span>`:''}
 <span>${c.nuit?'NUIT '+esc(c.nuit):'<i class="p-falta">NUIT por preencher (Definições)</i>'}${c.nuel?' · NUEL '+esc(c.nuel):''}</span>
 <span>${[c.tel,c.email,c.site].filter(Boolean).map(esc).join(' · ')}</span></div>`}
function bancosHtml(){const b=(db.cfg.bancos||[]).filter(x=>x.banco||x.conta);if(!b.length)return'';
 return`<div class="p-bancos"><h4>Dados para pagamento</h4><table>${b.map(x=>`<tr><td><b>${esc(x.banco)}</b></td><td>${esc(x.titular||'')}</td><td>Conta ${esc(x.conta||'—')}</td><td>NIB ${esc(x.nib||'—')}</td></tr>`).join('')}</table><p>Indique o número do documento na descrição da transferência.</p></div>`}
function paper(d){
 const T=TIPOS[d.tipo],ls=linhasDe(d.id),c=d.cli&&d.cli.nome?d.cli:(cliente(d.clienteId)||{}),M=d.moeda||'MZN',mo=x=>money(x,M);
 const orig=d.origemId&&doc(d.origemId),ref=d.docRefId&&doc(d.docRefId);
 const datas=[['Data',fd(d.data)]];
 if(d.tipo==='CT'||d.tipo==='PF')datas.push(['Válida até',fd(d.vencimento)]);
 if(d.tipo==='FT'||d.tipo==='ND')datas.push(['Vencimento',fd(d.vencimento)]);
 datas.push(['Moeda',M==='MZN'?'Meticais (MZN)':M]);
 if(M!=='MZN'&&d.comCambio!==false)datas.push(['Câmbio','1 '+M+' = '+num(d.cambio,4).replace(/,?0+$/,'')+' MT']);
 const water=d.estado==='rascunho'?'<div class="p-water">RASCUNHO</div>':d.estado==='anulado'?'<div class="p-water red">ANULADO</div>':'';
 let corpo='';
 if(d.tipo==='RC'){const f=ref||{},pago=d.total,ap=f.id?r2(f.total-f.retencao-sum(refsDe(f.id).filter(r=>(r.tipo==='RC'||r.tipo==='NC')&&emitido(r)&&String(r.emitidoEm)<=String(d.emitidoEm)),r=>r.tipo==='NC'?r.total-r.retencao:r.total)):0;
  corpo=`<p class="p-rc">Recebemos de <b>${esc(c.nome||'')}</b> a quantia de <b>${mo(pago)}</b> (${esc(extenso(pago,M).toLowerCase())}), referente ao pagamento ${f.id&&ap<=0.004&&d.estado==='emitido'?'total':'parcial'} da ${esc(TIPOS[f.tipo||'FT'].n.toLowerCase())} abaixo, por <b>${esc(d.metodo)}</b>${d.pagamentoRef?` (referência ${esc(d.pagamentoRef)})`:''}.</p>
  <table class="p-lin"><thead><tr><th>Documento</th><th>Data</th><th>Vencimento</th><th class="n">Valor do documento</th><th class="n">Valor pago</th><th class="n">Saldo após este recibo</th></tr></thead>
  <tbody><tr><td>${esc(f.numero||'—')}</td><td>${fd(f.data)}</td><td>${fd(f.vencimento)}</td><td class="n">${mo(r2((f.total||0)-(f.retencao||0)))}</td><td class="n"><b>${mo(pago)}</b></td><td class="n">${mo(Math.max(0,ap))}</td></tr></tbody></table>
  <div class="p-tot"><table><tr class="big"><td>Total recebido</td><td>${mo(pago)}</td></tr></table></div>`}
 else{const iv=resumoIva(ls),temDesc=ls.some(l=>l.descontoPct>0);
  corpo=`<table class="p-lin"><thead><tr><th class="c">#</th><th>Descrição</th><th class="n">Qtd.</th><th>Un.</th><th class="n">Preço unit.</th>${temDesc?'<th class="n">Desc.</th>':''}<th class="n">IVA</th><th class="n">Valor</th></tr></thead><tbody>
  ${ls.map((l,i)=>{const desc=String(l.descricao||'').split('\n');return`<tr><td class="c">${i+1}</td><td><b>${esc(desc[0])}</b>${desc.length>1?`<div class="p-sub">${nl2br(desc.slice(1).join('\n'))}</div>`:''}</td><td class="n">${qty(l.quantidade)}</td><td>${esc(l.unidade)}</td><td class="n">${num(l.preco)}</td>${temDesc?`<td class="n">${l.descontoPct?pct(l.descontoPct):''}</td>`:''}<td class="n">${pct(l.ivaPct)}</td><td class="n">${num(l.base)}</td></tr>`}).join('')}
  </tbody></table>
  <div class="p-baixo"><div class="p-ivas"><h4>Resumo do IVA</h4><table><thead><tr><th>Taxa</th><th class="n">Incidência</th><th class="n">IVA</th></tr></thead><tbody>${iv.map(x=>`<tr><td>${pct(x.taxa)}${x.motivo?`<div class="p-sub">${esc(x.motivo)}</div>`:''}</td><td class="n">${num(x.base)}</td><td class="n">${num(x.iva)}</td></tr>`).join('')}</tbody></table></div>
  <div class="p-tot"><table>
   <tr><td>Total ilíquido</td><td>${mo(d.subtotal)}</td></tr>${d.descontos?`<tr><td>Descontos</td><td>−${mo(d.descontos)}</td></tr>`:''}
   <tr><td>Total sem IVA</td><td>${mo(d.subtotal-d.descontos)}</td></tr><tr><td>IVA</td><td>${mo(d.iva)}</td></tr>
   <tr class="big"><td>Total${d.tipo==='NC'?' a creditar':''}</td><td>${mo(d.total)}</td></tr>
   ${d.retencao?`<tr><td>Retenção na fonte (${pct(d.retencaoPct)})</td><td>−${mo(d.retencao)}</td></tr><tr class="big"><td>${d.tipo==='NC'?'Valor líquido':'Valor a pagar'}</td><td>${mo(d.total-d.retencao)}</td></tr>`:''}
   ${M!=='MZN'&&d.comCambio!==false?`<tr><td>Contravalor em MT</td><td>${mt(emMT(d))}</td></tr>`:''}
  </table></div></div>
  <p class="p-ext"><b>Valor por extenso:</b> ${esc(extenso(d.retencao?d.total-d.retencao:d.total,M))}.</p>`}
 const refs=[];
 if(orig)refs.push(`Referente ${TIPOS[orig.tipo].a==='o'?'ao':'à'} ${TIPOS[orig.tipo].n.toLowerCase()} ${esc(orig.numero)} de ${fd(orig.data)}.`);
 if(d.tipo==='NC'&&ref)refs.push(`Rectifica a ${esc(TIPOS[ref.tipo].n.toLowerCase())} ${esc(ref.numero)} de ${fd(ref.data)}.`);
 if(d.tipo==='ND'&&ref)refs.push(`Complementa a ${esc(TIPOS[ref.tipo].n.toLowerCase())} ${esc(ref.numero)} de ${fd(ref.data)}.`);
 if(d.tipo==='FR')refs.push(`Pago por ${esc(d.metodo)}${d.pagamentoRef?' (referência '+esc(d.pagamentoRef)+')':''}.`);
 if(d.tipo==='PF')refs.push('<b>Este documento não serve de factura.</b>');
 if(d.tipo==='CT')refs.push('<b>Este documento não serve de factura.</b>');
 if(d.estado==='anulado')refs.push(`<b class="red">Documento anulado</b> em ${fdt(d.anuladoEm)}: ${esc(d.motivoAnulacao)}`);
 const showBank=['CT','PF','FT','ND'].includes(d.tipo)&&d.estado!=='anulado';
 return`<article class="paper">${water}
 <header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div>
  <div class="p-tit"><h3>${esc(T.n)}</h3><div class="p-num">${esc(d.numero||'Rascunho')}</div><dl>${datas.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div></header>
 <section class="p-cli"><div><h4>${d.tipo==='RC'?'Recebido de':'Cliente'}</h4><b>${esc(c.nome||'')}</b>${c.morada?`<span>${esc(c.morada)}</span>`:''}${c.cidade||c.pais?`<span>${esc([c.cidade,c.pais&&c.pais!=='Moçambique'?c.pais:''].filter(Boolean).join(', '))}</span>`:''}
  <span>${c.nuit?'NUIT '+esc(c.nuit):'NUIT: —'}${c.codigo?' · Cliente '+esc(c.codigo):''}</span>${c.contacto?`<span>A/C: ${esc(c.contacto)}</span>`:''}</div>
  ${d.referencia||d.assunto?`<div>${d.assunto?`<h4>Assunto</h4><span>${esc(d.assunto)}</span>`:''}${d.referencia?`<h4>Sua referência</h4><span>${esc(d.referencia)}</span>`:''}</div>`:''}</section>
 ${corpo}
 ${refs.length?`<div class="p-refs">${refs.map(x=>`<p>${x}</p>`).join('')}</div>`:''}
 ${d.notas?`<div class="p-notas"><h4>Observações</h4><p>${nl2br(d.notas)}</p></div>`:''}
 ${d.termos?`<div class="p-notas"><h4>Condições</h4><p>${nl2br(d.termos)}</p></div>`:''}
 ${showBank?bancosHtml():''}
 <div class="p-ass"><div>${d.estado==="emitido"?assinaturaImg(d.tipo):""}<span></span>${esc(db.cfg.responsavel||db.cfg.nome)}</div><div><span></span>${d.tipo==='RC'||d.tipo==='FR'?'O cliente':'Recebi / Aceito'}</div></div>
 <footer class="p-foot"><span>${esc(db.cfg.rodape||'')}</span><span>Processado por computador · ${esc(d.numero||'rascunho')}${d.emitidoEm?' · emitido em '+fdt(d.emitidoEm):''}</span></footer>
 </article>`}

// assinatura electrónica de quem assina (guardada nas Definições, só visível a utilizadores com sessão)
const assinaturaOn=tipo=>{const c=db.cfg||{};if(!c.assinatura||!/^data:image\/(png|jpeg|webp);base64,/.test(c.assinatura))return false;const t=c.assinaturaTipos;return !Array.isArray(t)||t.includes(tipo)};
const assinaturaImg=tipo=>assinaturaOn(tipo)?`<img class="p-sig" src="${db.cfg.assinatura}" alt="Assinatura">`:'';
function printDoc(d){printHtml(paper(d),(d.numero||'Rascunho').replace(/[ /]/g,'-')+' '+cliNome(d))}

/* ---------- partilhar ---------- */
function shareText(d){const T=TIPOS[d.tipo],c=d.cli||{},M=d.moeda,first=(c.contacto||c.nome||'').split(/\s+/)[0];
 let t=`Olá ${first}, segue ${T.a==='o'?'o':'a'} ${T.n.toLowerCase()} n.º ${d.numero} da ${db.cfg.nome}`;
 if(d.tipo==='RC')t+=`, referente ao pagamento de ${money(d.total,M)}${doc(d.docRefId)?' da factura '+doc(d.docRefId).numero:''}. Obrigado!`;
 else{t+=`, no valor de ${money(d.retencao?d.total-d.retencao:d.total,M)}.`;
  if(d.tipo==='FT'||d.tipo==='ND'){const s=saldo(d);if(s>0)t+=`\nValor em dívida: ${money(s,M)}. Vencimento: ${fd(d.vencimento)}.`}
  if(d.tipo==='CT'||d.tipo==='PF')t+=`\nVálida até ${fd(d.vencimento)}.`;
  if((d.tipo==='FT'||d.tipo==='ND')&&saldo(d)>0||d.tipo==='PF'||d.tipo==='CT'){const b=(db.cfg.bancos||[]).filter(x=>x.conta);if(b.length)t+='\n\nPagamento:\n'+b.map(x=>`• ${x.banco} — Conta ${x.conta}${x.nib?' · NIB '+x.nib:''} (${x.titular})`).join('\n')+`\nIndique ${d.numero} na descrição.`}
  t+='\n\nObrigado pela preferência.'}
 return t+'\n— '+db.cfg.nome+(db.cfg.tel?' · '+db.cfg.tel:'')}
function waLink(d){let n=digits((d.cli&&d.cli.tel)||'');if(n.length===9)n='258'+n;return'https://wa.me/'+(n||'')+'?text='+encodeURIComponent(shareText(d))}
function mailLink(d){const T=TIPOS[d.tipo];return'mailto:'+encodeURIComponent((d.cli&&d.cli.email)||'')+'?subject='+encodeURIComponent(T.n+' '+d.numero+' — '+db.cfg.nome)+'&body='+encodeURIComponent(shareText(d)+'\n\n(Segue o documento em PDF em anexo.)')}

/* ---------- registar pagamento ---------- */
function payForm(id){const d=doc(id);if(!d)return;const s=saldo(d);
 modal('Registar pagamento',`<p class="mut" style="margin-top:0">${esc(d.numero)} · ${esc(cliNome(d))} · em dívida <b>${money(s,d.moeda)}</b></p>
 <form data-f="pagar" class="fg"><input type="hidden" name="id" value="${d.id}">
 <div><label for="pv">Valor recebido (${esc(MOEDAS[d.moeda].s)})</label><input id="pv" name="valor" type="number" step="0.01" min="0.01" max="${s}" value="${s}" required></div>
 <div><label for="pdt">Data do pagamento</label><input id="pdt" name="data" type="date" value="${TODAY}" min="${d.data}" max="${TODAY}" required></div>
 <div><label for="pm">Método</label><select id="pm" name="metodo">${opt(METODOS.map(m=>[m,m]),'Transferência bancária')}</select></div>
 <div><label for="pr">Referência da transacção</label><input id="pr" name="ref" placeholder="Ex.: ID da transacção M-Pesa ou n.º do talão"></div>
 <div class="w"><label for="pn">Notas (opcional)</label><input id="pn" name="notas"></div>
 <div class="w acts"><button class="btn">Registar e emitir recibo</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)}
