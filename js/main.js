"use strict";
/* ---------- eventos ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');
 if(b&&!b.closest('#gate')){const a=ACT[b.dataset.act];if(a){if(b.tagName!=='A')e.preventDefault();if(b.closest('#popmenu'))closeMenu();a(b.dataset.id,b);return}}
 const tr=e.target.closest('tr.rowlink[data-href]');if(tr&&!e.target.closest('a,button,select,input'))go(tr.dataset.href.slice(1))});
document.addEventListener('submit',e=>{const f=e.target.closest('form[data-f]');if(!f)return;e.preventDefault();const k=f.dataset.f,need=PERM[k]||'edit';
 if(need==='admin'&&!can('admin')||need==='edit'&&!can())return toast('Sem permissão para esta acção.',1);
 const fn=FORMS[k];if(fn)fn(Object.fromEntries(new FormData(f)),f)});
const SEARCH={qDoc:'doc',qCli:'cli',qArt:'art',qAud:'aud',qMov:'fmQ',qExt:'feQ'};
document.addEventListener('input',e=>{const t=e.target;
 if(SEARCH[t.id]){F[SEARCH[t.id]]=t.value;const p=t.selectionStart;render();const n=$('#'+t.id);if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}return}
 if(t.dataset.lf&&t.tagName!=='SELECT'){lineInput(t);return}
 if(t.dataset.ef&&t.tagName!=='SELECT'&&t.type!=='date'){edField(t);return}});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.lf&&t.tagName==='SELECT'){lineInput(t);return}
 if(t.dataset.ef&&(t.tagName==='SELECT'||t.type==='date')){edField(t);return}
 if(t.dataset.avf==='moeda'&&AV){AV.moeda=t.value;edTotals('av');return}
 if(t.dataset.papel){const id=t.dataset.papel;run(async()=>{await upd('users',id,{papel:t.value})},'Papel alterado.');return}
 if(t.id==='mDoc'){F.docM=t.value;render()}else if(t.id==='relA'){F.relA=t.value;render()}else if(t.id==='relM'){F.relM=t.value;render()}});
addEventListener('hashchange',()=>{if(!ME)return;closeMenu();if(ov.classList.contains('open'))closeModal();render();scrollTo(0,0)});
$('#ubtn').addEventListener('click',e=>{e.preventDefault();ACT.menuUser('',$('#ubtn'))});
$('#novoBtn').addEventListener('click',e=>{e.preventDefault();ACT.menuNovo('',$('#novoBtn'))});
addEventListener('beforeunload',e=>{if(ED&&ED.linhas&&ED.linhas.some(l=>String(l.descricao).trim())&&['novo','editar'].includes(route().r)){e.preventDefault();e.returnValue=''}});
if(!navigator.onLine)$('#offline').hidden=false;
boot();
