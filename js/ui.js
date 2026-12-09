"use strict";
/* ---------- navegação ---------- */
const NAV=[['painel','Painel'],['documentos','Documentos'],['clientes','Clientes'],['servicos','Serviços'],['avencas','Avenças'],['financas','Finanças'],['relatorios','Relatórios']];
const MORE=[['utilizadores','Utilizadores','admin'],['auditoria','Auditoria','admin'],['definicoes','Definições','admin']];
const HIDDEN=[['doc'],['novo','','edit'],['editar','','edit'],['cliente'],['conta','A minha conta']];
const ALLR=[...NAV,...MORE,...HIDDEN];
function parseHash(){const h=decodeURIComponent(location.hash.slice(1)),[path,qs]=h.split('?'),seg=path.split('/');
 const q=Object.fromEntries(new URLSearchParams(qs||''));return{r:seg[0]||'painel',a:seg[1]||'',q}}
function route(){const p=parseHash(),r=ALLR.find(x=>x[0]===p.r);if(!r)return{...p,r:'painel'};
 if(r[2]==='admin'&&!can('admin')||r[2]==='edit'&&!can())return{...p,r:'painel'};return p}
const go=h=>{if(location.hash==='#'+h)render();else location.hash=h};
let F={doc:'',docT:'todos',docS:'todos',docM:'',cli:'',art:'',relT:'vendas',relA:'',relM:'',aud:''};

function render(){if(!ME)return;
 const R=route(),r=R.r,nv=db.docs.filter(d=>(d.tipo==='FT'||d.tipo==='ND')&&sit(d).c==='red').length,na=avencasDevidas().length;
 const badge=k=>k==='documentos'&&nv?`<span class="bdg" title="Facturas vencidas">${nv}</span>`:k==='avencas'&&na?`<span class="bdg y" title="Avenças por gerar">${na}</span>`:'';
 const sec={doc:'documentos',novo:'documentos',editar:'documentos',cliente:'clientes'}[r]||r;
 const moreOn=MORE.some(m=>m[0]===r);
 $('#nav').innerHTML=NAV.map(([k,l])=>`<a href="#${k}" class="${k===sec?'on':''}" ${k===sec?'aria-current="page"':''}>${l}${badge(k)}</a>`).join('')+
  (can('admin')?`<button class="more ${moreOn?'on':''}" data-act="menuMais" aria-haspopup="true">${moreOn?esc(MORE.find(m=>m[0]===r)[1]):'Mais'} ▾</button>`:'');
 $('#novoBtn').hidden=!can();
 $('#ubtn').innerHTML=`<span class="av">${esc(initials(meU().nome))}</span><span class="un">${esc(meU().nome)}</span>`;
 const ro=meU().papel==='Consulta'?'<div class="note"><span>A sua conta tem acesso apenas de consulta.</span></div>':'';
 if(r!=='novo'&&r!=='editar')ED=null;
 $('#main').innerHTML=ro+V[r](R);
 if(V[r+'_after'])V[r+'_after'](R);
 const t=(ALLR.find(x=>x[0]===r)||[0,''])[1];document.title=(t?t+' · ':'')+'ECOAI Facturação'}
function softRender(){if($('#app').hidden)return;const r=route().r;if(r==='novo'||r==='editar')return;
 const a=document.activeElement,id=a&&a.id,pos=a&&a.selectionStart;render();
 if(id&&!ov.contains(a)){const n=document.getElementById(id);if(n&&n!==a){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}}
 if(ov.classList.contains('open')&&md._refresh)try{md._refresh()}catch(e){}}

function popMenu(anchor,html){closeMenu();const m=document.createElement('div');m.className='menu';m.id='popmenu';m.innerHTML=html;document.body.appendChild(m);
 const r=anchor.getBoundingClientRect();m.style.top=(r.bottom+6+scrollY)+'px';const w=m.offsetWidth;m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
 setTimeout(()=>{const f=m.querySelector('a,button');if(f)f.focus()},10)}
function closeMenu(){const m=$('#popmenu');if(m)m.remove()}
document.addEventListener('click',e=>{if(!e.target.closest('#popmenu,[data-act=menuMais],#ubtn,#novoBtn,[data-act=menuDoc]'))closeMenu()});

/* ---------- janelas, avisos, cópia, ficheiros ---------- */
const ov=$('#ov'),md=$('#md');
function modal(title,body,wide){md.className='md'+(wide?' wide':'');md._refresh=null;md._ok=null;md._ask=null;
 md.innerHTML=`<div class="mdh"><h2>${title}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div>${body}`;ov.classList.add('open');
 setTimeout(()=>{const f=md.querySelector('[autofocus],input:not([type=hidden]):not([type=checkbox]),select,textarea');if(f&&!('ontouchstart' in window))f.focus()},30)}
function closeModal(){ov.classList.remove('open');md.innerHTML='';md._refresh=null}
ov.addEventListener('click',e=>{if(e.target===ov)closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#popmenu'))closeMenu();else if(ov.classList.contains('open'))closeModal()}});
function toast(t,err){const x=$('#toast');x.textContent=t;x.className=err?'err on':'on';clearTimeout(x._t);x._t=setTimeout(()=>x.className=err?'err':'',err?7000:3400)}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copiado.')}catch(e){modal('Copiar texto',`<p class="mut">Seleccione e copie o texto abaixo.</p><textarea style="min-height:240px" readonly>${esc(t)}</textarea>`);const a=md.querySelector('textarea');a.focus();a.select()}}
function download(name,text,type){const b=new Blob([text],{type:type||'text/plain;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function csv(rows){const q=v=>{if(typeof v==='number')return String(r2(v)).replace('.',',');const s=String(v??'');return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};return '﻿'+rows.map(r=>r.map(q).join(';')).join('\r\n')}
function printHtml(html,title){$('#print').innerHTML=html;const t=document.title;if(title)document.title=title;setTimeout(()=>{window.print();document.title=t},80)}
function confirmBox(t,txt,btn,fn,danger){modal(t,`<p style="margin-top:0">${txt}</p><div class="acts" style="margin-top:18px"><button class="btn ${danger?'d':''}" data-act="ok">${btn}</button><button class="btn g" data-act="close">Voltar</button></div>`);md._ok=fn}
function askText(t,label,btn,fn,req,danger){modal(t,`<form data-f="ask"><label class="lbl" for="askv">${label}</label><textarea id="askv" name="v" ${req?'required minlength="5"':''}></textarea><div class="acts" style="margin-top:16px"><button class="btn ${danger?'d':''}">${btn}</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`);md._ask=fn}

/* ---------- peças de interface ---------- */
const opt=(arr,v)=>arr.map(([k,l])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(l)}</option>`).join('');
const pill=s=>`<span class="tag ${s.c}">${esc(s.l)}</span>`;
const tipoTag=t=>`<span class="tt t-${t}">${t}</span>`;
const kpi=(l,v,e,cl)=>`<div class="kpi ${cl||''}"><span>${l}</span><b>${v}</b>${e?`<em>${e}</em>`:''}</div>`;
const head=(t,sub,acts)=>`<div class="head"><div><h1>${t}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${acts?`<div class="acts">${acts}</div>`:''}</div>`;
const tbl=(cols,rows,empty)=>rows.length?`<div class="tw"><table class="stack"><thead><tr>${cols.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:`<p class="empty">${empty||'Nada para mostrar.'}</p>`;
const chips=(act,cur,items)=>`<div class="chips">${items.map(([k,l,n])=>`<button class="chip ${cur===k?'on':''}" data-act="${act}" data-id="${esc(k)}">${l}${n?` <small>${n}</small>`:''}</button>`).join('')}</div>`;
const card=(t,body,acts)=>`<section class="card">${t?`<div class="ch"><h2>${t}</h2>${acts||''}</div>`:''}${body}</section>`;
function bars(items,mx,series){return`<div class="cols">${items.map(b=>`<div class="col" title="${esc(b.t||'')}"><div class="cstack">${b.v.map((v,i)=>`<i class="s${i}" style="height:${mx?Math.max(v>0?1.5:0,v/mx*100):0}%"></i>`).join('')}</div></div>`).join('')}</div><div class="labs">${items.map(b=>`<span>${esc(b.l)}</span>`).join('')}</div>${series?`<div class="leg">${series.map((s,i)=>`<span><i class="s${i}"></i>${s}</span>`).join('')}</div>`:''}`}
const hbar=(l,v,mx,txt)=>`<div class="hrow"><span title="${esc(l)}">${esc(l)}</span><div class="bar"><i style="width:${mx?Math.max(1,v/mx*100):0}%"></i></div><b class="n">${txt}</b></div>`;
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;const t=c.closest('table');c.dataset.l=t&&t.rows[0].cells[i]?t.rows[0].cells[i].textContent:''}}).observe(document.body,{childList:true,subtree:true});
