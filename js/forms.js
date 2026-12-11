"use strict";
/* ---------- formulários (janelas) ---------- */
const chk=(n,l,v)=>`<label class="ck"><input type="checkbox" name="${n}" ${v?'checked':''}> ${l}</label>`;
function cliForm(id,fromEd){const c=id?cliente(id):{tipo:'Empresa',pais:'Moçambique',activo:true};
 modal(id?'Editar cliente':'Novo cliente',`<form data-f="cli" class="fg"><input type="hidden" name="id" value="${id||''}"><input type="hidden" name="ed" value="${fromEd?1:''}">
 <div class="w2"><label for="cn">Nome / Empresa</label><input id="cn" name="nome" value="${esc(c.nome||'')}" required minlength="2"></div>
 <div><label for="ct">Tipo</label><select id="ct" name="tipo">${opt(['Empresa','Particular','Instituição','Estrangeiro'].map(x=>[x,x]),c.tipo)}</select></div>
 <div><label for="cnu">NUIT</label><input id="cnu" name="nuit" value="${esc(c.nuit||'')}" inputmode="numeric" maxlength="20" placeholder="9 dígitos"></div>
 <div><label for="cc">Pessoa de contacto</label><input id="cc" name="contacto" value="${esc(c.contacto||'')}"></div>
 <div><label for="ctel">Telefone / WhatsApp</label><input id="ctel" name="tel" value="${esc(c.tel||'')}" inputmode="tel" placeholder="84 123 4567"></div>
 <div class="w2"><label for="ce">Email</label><input id="ce" name="email" type="email" value="${esc(c.email||'')}"></div>
 <div class="w2"><label for="cm">Morada</label><input id="cm" name="morada" value="${esc(c.morada||'')}"></div>
 <div><label for="cci">Cidade / Província</label><input id="cci" name="cidade" value="${esc(c.cidade||'')}"></div>
 <div><label for="cp">País</label><input id="cp" name="pais" value="${esc(c.pais||'Moçambique')}"></div>
 <div class="w"><label for="cno">Notas internas</label><input id="cno" name="notas" value="${esc(c.notas||'')}"></div>
 ${id?`<div class="w">${chk('activo','Cliente activo (aparece nas listas)',c.activo)}</div>`:''}
 <div class="w acts"><button class="btn">${id?'Guardar':'Criar cliente'}</button><button type="button" class="btn g" data-act="close">Voltar</button>${id&&can('admin')?`<button type="button" class="btn g d push" data-act="cliDel" data-id="${id}">Apagar</button>`:''}</div></form>`,true)}
function artForm(id){const a=id?artigo(id):{tipo:'Serviço',unidade:'un',preco:0,iva:+db.cfg.ivaPadrao||16,activo:true};const cats=[...new Set(db.artigos.map(x=>x.categoria).filter(Boolean))];
 modal(id?'Editar serviço':'Novo serviço',`<form data-f="art" class="fg"><input type="hidden" name="id" value="${id||''}">
 <div><label for="ac">Código</label><input id="ac" name="codigo" value="${esc(a.codigo||'')}" placeholder="SW-05"></div>
 <div class="w2"><label for="an">Nome</label><input id="an" name="nome" value="${esc(a.nome||'')}" required minlength="2"></div>
 <div class="w"><label for="ad">Descrição (sai por baixo do nome no documento)</label><textarea id="ad" name="descricao" rows="2">${esc(a.descricao||'')}</textarea></div>
 <div><label for="aca">Categoria</label><input id="aca" name="categoria" value="${esc(a.categoria||'')}" list="cats"><datalist id="cats">${cats.map(c=>`<option value="${esc(c)}">`).join('')}</datalist></div>
 <div><label for="at">Tipo</label><select id="at" name="tipo">${opt([['Serviço','Serviço'],['Produto','Produto']],a.tipo)}</select></div>
 <div><label for="au">Unidade</label><input id="au" name="unidade" value="${esc(a.unidade)}" list="unidades2"><datalist id="unidades2">${['un','hora','dia','mês','ano','serviço','projecto','formando','licença'].map(u=>`<option value="${u}">`).join('')}</datalist></div>
 <div><label for="ap">Preço sem IVA (MT)</label><input id="ap" name="preco" type="number" step="0.01" min="0" value="${a.preco}"></div>
 <div><label for="ai">IVA</label><select id="ai" name="iva">${opt(IVAS,a.iva)}</select></div>
 ${id?`<div class="w">${chk('activo','Activo (aparece no catálogo dos documentos)',a.activo)}</div>`:''}
 <div class="w acts"><button class="btn">${id?'Guardar':'Criar'}</button><button type="button" class="btn g" data-act="close">Voltar</button>${id&&can('admin')?`<button type="button" class="btn g d push" data-act="artDel" data-id="${id}">Apagar</button>`:''}</div></form>`,true)}
function avForm(id,cli){const a=id?db.avencas.find(x=>x.id===id):null;
 AV=a?{...a,linhas:(a.linhas||[]).map(l=>({artigoId:l.artigo_id||'',descricao:l.descricao,unidade:l.unidade||'un',quantidade:l.quantidade,preco:l.preco,descontoPct:l.desconto_pct||0,ivaPct:l.iva_pct,ivaMotivo:l.iva_motivo||''}))}
  :{clienteId:cli||'',descricao:'',tipoDoc:'FT',periodicidade:'mensal',proxima:TODAY,prazo:+db.cfg.prazoDias||15,moeda:'MZN',cambio:1,retencaoPct:0,notas:'',activa:true,linhas:[novaLinha()]};
 if(!AV.linhas.length)AV.linhas=[novaLinha()];
 const clis=db.clientes.filter(c=>c.activo||c.id===AV.clienteId).sort((x,y)=>x.nome.localeCompare(y.nome));
 modal(id?'Editar avença':'Nova avença',`<form data-f="av" class="fg"><input type="hidden" name="id" value="${id||''}">
 <div class="w2"><label for="vc">Cliente</label><select id="vc" name="clienteId" required><option value="">— escolha —</option>${clis.map(c=>`<option value="${c.id}" ${c.id===AV.clienteId?'selected':''}>${esc(c.nome)}</option>`).join('')}</select></div>
 <div><label for="vt">Gera</label><select id="vt" name="tipoDoc">${opt([['FT','Factura'],['PF','Pró-forma']],AV.tipoDoc)}</select></div>
 <div class="w2"><label for="vd">Descrição (vai para o assunto)</label><input id="vd" name="descricao" value="${esc(AV.descricao)}" required placeholder="Manutenção mensal do sistema"></div>
 <div><label for="vp">Periodicidade</label><select id="vp" name="periodicidade">${opt(Object.entries(PERIODOS),AV.periodicidade)}</select></div>
 <div><label for="vx">Próxima facturação</label><input id="vx" name="proxima" type="date" value="${AV.proxima}" required></div>
 <div><label for="vz">Prazo de pagamento (dias)</label><input id="vz" name="prazo" type="number" min="0" max="180" value="${AV.prazo}"></div>
 <div><label for="vm">Moeda</label><select id="vm" name="moeda" data-avf="moeda">${opt(Object.keys(MOEDAS).map(k=>[k,k]),AV.moeda)}</select></div>
 <div><label for="vcb">Câmbio (se não for MZN)</label><input id="vcb" name="cambio" type="number" step="0.0001" min="0.0001" value="${AV.cambio}"></div>
 <div><label for="vr">Retenção na fonte (%)</label><input id="vr" name="retencaoPct" type="number" step="0.01" min="0" max="100" value="${AV.retencaoPct||0}"></div>
 <div class="w"><label>Linhas</label><div class="lines" data-lines="av">${lineRows('av')}</div><button type="button" class="btn g sm" data-act="lAdd" data-id="av" style="margin-top:8px">+ Linha</button></div>
 <div class="w2"><label for="vn">Observações</label><input id="vn" name="notas" value="${esc(AV.notas||'')}"></div><div id="avTots">${totaisHtml(AV)}</div>
 ${id?`<div class="w">${chk('activa','Activa',AV.activa)}</div>`:''}
 <div class="w acts"><button class="btn">${id?'Guardar':'Criar avença'}</button><button type="button" class="btn g" data-act="close">Voltar</button>${id&&can('admin')?`<button type="button" class="btn g d push" data-act="avDel" data-id="${id}">Apagar</button>`:''}</div></form>`,true)}

/* ---------- acções (botões com data-act) ---------- */
const ACT={
 close:()=>closeModal(),
 ok:()=>{const f=md._ok;if(f)f()},
 menuMais:(i,b)=>popMenu(b,MORE.filter(m=>!m[2]||can(m[2])).map(([k,l])=>`<a href="#${k}">${l}</a>`).join('')),
 menuNovo:(i,b)=>popMenu(b,[['CT','Cotação'],['PF','Factura pró-forma'],['FT','Factura'],['FR','Factura-recibo'],['ND','Nota de débito'],['NC','Nota de crédito']].map(([t,l])=>`<a href="#novo/${t}">${tipoTag(t)} ${l}</a>`).join('')+'<hr><button data-act="cliNovo">Novo cliente</button>'),
 menuUser:(i,b)=>popMenu(b,`<div class="mh"><b>${esc(meU().nome)}</b><span>${esc(meU().email||'')} · ${esc(meU().papel)}</span></div><a href="#conta">A minha conta</a><button data-act="sair">Sair</button>`),
 sair:()=>sair(),
 fTipo:k=>{F.docT=k;render()},fSit:k=>{F.docS=k;render()},fRel:k=>{F.relT=k;render()},fRasc:()=>{F.docT='todos';F.docS='rascunho'},
 lAdd:k=>{const o=LT[k]();o.linhas.push(novaLinha());relines(k);const rows=document.querySelectorAll(`[data-lines="${k}"] .lrow`);const last=rows[rows.length-1];if(last)last.querySelector('select').focus()},
 lDel:id=>{const[k,i]=id.split(':'),o=LT[k]();if(o.linhas.length<2)return;o.linhas.splice(+i,1);relines(k)},
 edSave:x=>edSave(x==='1'),
 cliNovo:()=>{if(!can())return;cliForm()},cliNovoEd:()=>cliForm(null,true),cliEdit:id=>cliForm(id),
 cliDel:id=>confirmBox('Apagar cliente','Só é possível apagar clientes sem documentos. Prefira desactivá-lo.','Apagar',()=>run(async()=>{await del('clientes',id);closeModal();go('clientes')},'Cliente apagado.'),1),
 artNovo:()=>artForm(),artEdit:id=>{if(can())artForm(id)},
 artDel:id=>confirmBox('Apagar serviço','O serviço sai do catálogo. Os documentos já emitidos não mudam.','Apagar',()=>run(async()=>{await del('artigos',id);closeModal()},'Serviço apagado.'),1),
 avNovo:id=>avForm(null,id),avEdit:id=>{if(can())avForm(id)},
 avDel:id=>confirmBox('Apagar avença','Os documentos já gerados mantêm-se.','Apagar',()=>run(async()=>{await del('avencas',id);closeModal()},'Avença apagada.'),1),
 gerarAv:()=>{const l=avencasDevidas();confirmBox('Gerar avenças',`Vão ser <b>emitidos</b> os documentos de ${l.length} avença${l.length>1?'s':''} com data de hoje:<ul>${l.map(a=>`<li>${esc((cliente(a.clienteId)||{}).nome)} — ${esc(a.descricao)} (${TIPOS[a.tipoDoc].n.toLowerCase()} de ${money(calcDoc(a).total,a.moeda)})</li>`).join('')}</ul>Se uma avença tiver vários períodos em atraso, é emitido um documento por período.`,'Emitir',()=>{closeModal();run(async()=>{const n=await rpc('gerar_avencas',{p_ate:TODAY});await loadAll();return n}).then(n=>{if(n!==false)toast(n+' documento'+(n===1?'':'s')+' emitido'+(n===1?'':'s')+'.')})})},
 pagar:id=>payForm(id),
 imprimir:id=>printDoc(doc(id)),
 copiarTxt:id=>copy(shareText(doc(id))),
 delRasc:id=>confirmBox('Apagar rascunho','O rascunho é apagado definitivamente.','Apagar',()=>{closeModal();run(async()=>{await del('docs',id);go('documentos')},'Rascunho apagado.')},1),
 menuDoc:(id,b)=>{const d=doc(id),E=can(),items=[];
  if(E&&d.tipo!=='RC'&&d.tipo!=='NC')items.push(`<a href="#novo/${d.tipo}?copia=${d.id}">Duplicar (novo rascunho)</a>`);
  if(E&&emitido(d)&&['FT','FR','ND'].includes(d.tipo))items.push(`<a href="#novo/NC?ref=${d.id}">Emitir nota de crédito</a>`);
  if(E&&emitido(d)&&['FT','FR'].includes(d.tipo))items.push(`<a href="#novo/ND?ref=${d.id}">Emitir nota de débito</a>`);
  items.push(`<a href="#cliente/${d.clienteId}">Ver cliente</a>`);
  if(can('admin')&&emitido(d))items.push(`<hr><button class="red" data-act="anular" data-id="${d.id}">Anular documento…</button>`);
  popMenu(b,items.join(''))},
 anular:id=>{closeMenu();const d=doc(id);askText('Anular '+d.numero,`O documento fica no sistema marcado como <b>anulado</b> (a numeração não se reutiliza). Escreva o motivo:`,'Anular',v=>{closeModal();run(async()=>{await rpc('anular_documento',{p_id:id,p_motivo:v});await refetchDocs([id,d.origemId,d.docRefId])},'Documento anulado.')},1,1)},
 extracto:id=>{const c=cliente(id),ex=extracto(c),s=ex.length?ex[ex.length-1].s:0;
  printHtml(`<article class="paper"><header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div><div class="p-tit"><h3>Extracto de conta</h3><div class="p-num">${esc(c.codigo)}</div><dl><dt>Data</dt><dd>${fd(TODAY)}</dd><dt>Moeda</dt><dd>Meticais (MZN)</dd></dl></div></header>
  <section class="p-cli"><div><h4>Cliente</h4><b>${esc(c.nome)}</b><span>${esc(c.morada||'')}</span><span>${c.nuit?'NUIT '+esc(c.nuit):''}</span></div></section>
  <table class="p-lin"><thead><tr><th>Data</th><th>Documento</th><th>Vencimento</th><th class="n">Débito</th><th class="n">Crédito</th><th class="n">Saldo</th></tr></thead><tbody>${ex.map(x=>`<tr><td>${fd(x.d.data)}</td><td>${esc(x.d.numero)}</td><td>${x.d.tipo==='FT'||x.d.tipo==='ND'?fd(x.d.vencimento):''}</td><td class="n">${x.deb?num(x.deb):''}</td><td class="n">${x.cre?num(x.cre):''}</td><td class="n">${num(x.s)}</td></tr>`).join('')}</tbody></table>
  <div class="p-tot"><table><tr class="big"><td>Saldo em dívida</td><td>${mt(s)}</td></tr></table></div>${s>0?bancosHtml():''}<footer class="p-foot"><span>${esc(db.cfg.rodape||'')}</span><span>Processado por computador · ${fdt(new Date().toISOString())}</span></footer></article>`,'Extracto '+c.nome)},
 expDocs:()=>{const l=db.docs.filter(d=>d.estado!=='rascunho').sort((a,b)=>a.data.localeCompare(b.data)||a.numero.localeCompare(b.numero));
  download('documentos-ecoai-'+TODAY+'.csv',csv([['Número','Tipo','Estado','Data','Vencimento','Cliente','NUIT cliente','Assunto','Moeda','Câmbio','Sem IVA','IVA','Total','Retenção','Total (MT)','Em dívida','Método','Referência pagamento','Documento de origem / referência','Motivo anulação'],
   ...l.map(d=>[d.numero,TIPOS[d.tipo].n,d.estado,d.data,d.vencimento||'',cliNome(d),(d.cli||{}).nuit||'',d.assunto,d.moeda,d.cambio,r2(d.subtotal-d.descontos),d.iva,d.total,d.retencao,emMT(d),saldo(d),d.metodo,d.pagamentoRef,(doc(d.origemId)||doc(d.docRefId)||{}).numero||'',d.motivoAnulacao])]),'text/csv;charset=utf-8')},
 expCli:()=>download('clientes-ecoai-'+TODAY+'.csv',csv([['Código','Nome','Tipo','NUIT','Contacto','Telefone','Email','Morada','Cidade','País','Activo','Em dívida (MT)'],...db.clientes.map(c=>[c.codigo,c.nome,c.tipo,c.nuit,c.contacto,c.tel,c.email,c.morada,c.cidade,c.pais,c.activo?'sim':'não',cliStats(c).divida])]),'text/csv;charset=utf-8'),
 expRel:()=>download('relatorio-'+F.relT+'-'+TODAY+'.csv',csv(REL()),'text/csv;charset=utf-8'),
 printRel:()=>printHtml(`<article class="paper rel"><header class="p-head"><div class="p-logo">${LOGO()}${empresaHtml()}</div><div class="p-tit"><h3>Relatório</h3><dl><dt>Emitido</dt><dd>${fd(TODAY)}</dd></dl></div></header>${$('#relBody').innerHTML}</article>`,'Relatório '+F.relT),
 convidar:()=>{const url=location.origin+location.pathname;const t=`Olá! Crie a sua conta no Sistema de Facturação da ${db.cfg.nome}:\n${url}\n\nCarregue em "Criar conta" e use o seu email. Depois aviso-o quando estiver aprovada.`;modal('Convidar pessoa',`<p class="mut" style="margin-top:0">Envie esta mensagem. Quando a pessoa criar a conta, ela aparece aqui para aprovar.</p><textarea readonly style="min-height:140px">${esc(t)}</textarea><div class="acts" style="margin-top:14px"><button class="btn" data-act="copyInv">Copiar</button><a class="btn g" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t)}">WhatsApp</a></div>`);md._t=t},
 copyInv:()=>copy(md._t),
 userAct:id=>{const u=db.users.find(x=>x.id===id);run(async()=>{await upd('users',id,{activo:!u.activo})},u.activo?'Conta desactivada.':'Conta aprovada.')},
 numEdit:t=>{const y=+ano(),u=(db.num.find(n=>n.tipo===t&&n.ano===y)||{}).ultimo||0;modal('Numeração · '+TIPOS[t].n,`<form data-f="num" class="fg one"><input type="hidden" name="tipo" value="${t}"><div><label for="nu">Último número já usado em ${y}</label><input id="nu" name="ultimo" type="number" min="${u}" value="${u}" required><p class="hint">O próximo documento será ${t} ${y}/(este número + 1). Não pode andar para trás.</p></div><div class="acts"><button class="btn">Guardar</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`)},
 audReload:()=>{AUD=null;render()},
 mfaOn:async()=>{try{const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'ECOAI '+Date.now()});if(error)throw error;
  modal('Activar 2FA',`<ol><li>Abra a aplicação de autenticação e leia este código QR.</li><li>Escreva o código de 6 dígitos que aparece.</li></ol><div class="qr"><img src="${esc(data.totp.qr_code)}" alt="Código QR" width="200" height="200"></div><p class="mut sm">Ou escreva a chave: <code>${esc(data.totp.secret)}</code></p><form data-f="mfa" class="fg one"><input type="hidden" name="fid" value="${data.id}"><div><label for="mc">Código</label><input id="mc" name="code" class="code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autocomplete="one-time-code"></div><div class="acts"><button class="btn">Confirmar</button></div></form>`)}catch(e){toast(errMsg(e),1)}},
 mfaOff:id=>confirmBox('Desactivar 2FA','A conta fica protegida só pela palavra-passe.','Desactivar',async()=>{closeModal();try{const {error}=await sb.auth.mfa.unenroll({factorId:id});if(error)throw error;toast('2FA desactivada.');mfaBox()}catch(e){toast(errMsg(e),1)}},1)};

/* ---------- formulários submetidos ---------- */
const PERM={perfil:'any',senha:'any',mfa:'any',ask:'any',doc:'any',cfg:'admin',num:'admin'};
const FORMS={
 doc:()=>{},
 ask:v=>{const f=md._ask;if(f)f(v.v.trim())},
 pagar:v=>{const d=doc(v.id);closeModal();run(async()=>{const id=await rpc('registar_recibo',{p_doc:v.id,p_valor:+v.valor,p_data:v.data,p_metodo:v.metodo,p_ref:v.ref||'',p_notas:v.notas||''});await refetchDocs([id,v.id]);return id}).then(id=>{if(id){toast('Recibo '+doc(id).numero+' emitido.');go('doc/'+id)}})},
 cli:(v,f)=>{const o={nome:v.nome.trim(),tipo:v.tipo,nuit:v.nuit.trim(),contacto:v.contacto.trim(),tel:v.tel.trim(),email:v.email.trim(),morada:v.morada.trim(),cidade:v.cidade.trim(),pais:v.pais.trim()||'Moçambique',notas:v.notas.trim()};
  if(v.id)o.activo=!!v.activo;
  const dup=db.clientes.find(c=>c.id!==v.id&&(o.nuit&&c.nuit===o.nuit||norm(c.nome)===norm(o.nome)));if(dup&&!f._dupOk){f._dupOk=1;return toast(`Já existe “${dup.nome}”${dup.nuit?' (NUIT '+dup.nuit+')':''}. Carregue de novo para gravar mesmo assim.`,1)}
  run(async()=>{const r=v.id?await upd('clientes',v.id,o):await ins('clientes',o);closeModal();if(v.ed&&ED){ED.clienteId=r.id;return}if(!v.id)go('cliente/'+r.id)},v.id?'Cliente guardado.':'Cliente criado.').then(()=>{if(v.ed&&ED)edRefresh()})},
 art:v=>{const o={codigo:v.codigo.trim(),nome:v.nome.trim(),descricao:v.descricao.trim(),categoria:v.categoria.trim(),tipo:v.tipo,unidade:v.unidade.trim()||'un',preco:+v.preco||0,iva:+v.iva};if(v.id)o.activo=!!v.activo;
  run(async()=>{v.id?await upd('artigos',v.id,o):await ins('artigos',o);closeModal()},'Serviço guardado.')},
 av:v=>{if(!AV.linhas.every(l=>String(l.descricao).trim()&&+l.quantidade>0))return toast('Preencha a descrição e a quantidade de todas as linhas.',1);
  const o={clienteId:v.clienteId,descricao:v.descricao.trim(),tipoDoc:v.tipoDoc,periodicidade:v.periodicidade,proxima:v.proxima,prazo:+v.prazo||0,moeda:v.moeda,cambio:v.moeda==='MZN'?1:(+v.cambio||1),retencaoPct:+v.retencaoPct||0,notas:v.notas.trim(),
   linhas:AV.linhas.map(l=>({artigo_id:l.artigoId||null,descricao:String(l.descricao).trim(),unidade:l.unidade||'un',quantidade:+l.quantidade,preco:+l.preco||0,desconto_pct:+l.descontoPct||0,iva_pct:+l.ivaPct||0,iva_motivo:l.ivaMotivo||''}))};
  if(v.id)o.activa=!!v.activa;
  run(async()=>{v.id?await upd('avencas',v.id,o):await ins('avencas',o);closeModal()},'Avença guardada.')},
 cfg:v=>{const bancos=[0,1,2,3].map(i=>({banco:v['b_banco_'+i].trim(),titular:v['b_titular_'+i].trim(),conta:v['b_conta_'+i].trim(),nib:v['b_nib_'+i].trim()})).filter(b=>b.banco||b.conta);
  const dados={...db.cfg,nome:v.nome.trim(),nuit:v.nuit.trim(),nuel:v.nuel.trim(),morada:v.morada.trim(),cidade:v.cidade.trim(),tel:v.tel.trim(),email:v.email.trim(),site:v.site.trim(),responsavel:v.responsavel.trim(),
   bancos,ivaPadrao:+v.ivaPadrao,validadeDias:+v.validadeDias||30,prazoDias:+v.prazoDias||0,termosCT:v.termosCT,termosPF:v.termosPF,termosFT:v.termosFT,rodape:v.rodape.trim(),sessaoMin:Math.max(5,+v.sessaoMin||30),
   cambios:{USD:+v.cb_USD||0,EUR:+v.cb_EUR||0,ZAR:+v.cb_ZAR||0},assinaturaTipos:[...Object.keys(TIPOS),'FIN'].filter(k=>v['sig_'+k])};
  run(async()=>{const {error}=await sb.from('config').update({dados}).eq('id',1);if(error)throw error;db.cfg=dados},'Definições guardadas.')},
 num:v=>{closeModal();run(async()=>{await rpc('definir_numeracao',{p_tipo:v.tipo,p_ano:+ano(),p_ultimo:+v.ultimo});await refetchTable('num')},'Numeração actualizada.')},
 perfil:v=>run(async()=>{const r=await upd('users',ME.id,{nome:v.nome.trim()});ME=r},'Nome guardado.'),
 senha:(v,f)=>{if(!strong(v.pass))return toast('A palavra-passe deve ter pelo menos 10 caracteres, com letras e números.',1);run(async()=>{const {error}=await sb.auth.updateUser({password:v.pass});if(error)throw error;f.reset()},'Palavra-passe alterada.')},
 mfa:async v=>{try{const {error}=await sb.auth.mfa.challengeAndVerify({factorId:v.fid,code:v.code.trim()});if(error)throw error;closeModal();toast('2FA activada.');mfaBox()}catch(e){toast(errMsg(e),1)}}};
