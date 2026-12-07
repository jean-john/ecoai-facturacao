"use strict";
/* ---------- utilitários: selecção, texto, datas, números ---------- */
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl2br=v=>esc(v).replace(/\n/g,'<br>');
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const[y,m,d]=String(s).slice(0,10).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
let TODAY=iso(new Date());
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+(+n||0));return iso(d)};
const diff=(a,b)=>Math.round((pd(a)-pd(b))/864e5);
const MES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const fd=s=>{if(!s)return'—';const d=pd(s);return pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear()};
const fdl=s=>{if(!s)return'—';const d=pd(s);return d.getDate()+' de '+MES[d.getMonth()]+' de '+d.getFullYear()};
const fdt=s=>{if(!s)return'—';const d=new Date(s);return isNaN(d)?String(s):fd(iso(d))+' '+pad(d.getHours())+':'+pad(d.getMinutes())};
const ym=s=>String(s||'').slice(0,7);
const mlab=k=>MES[+k.slice(5,7)-1].slice(0,3);
const mlong=k=>{const m=MES[+k.slice(5,7)-1];return m[0].toUpperCase()+m.slice(1)+' '+k.slice(0,4)};
const r2=x=>Math.round(((+x||0)+Number.EPSILON)*100)/100;
const sum=(a,f)=>r2(a.reduce((s,x)=>s+(+f(x)||0),0));
const num=(x,dc=2)=>{const v=r2(x),neg=v<0,[i,f]=Math.abs(v).toFixed(dc).split('.');return(neg?'−':'')+i.replace(/\B(?=(\d{3})+(?!\d))/g,' ')+(f?','+f:'')};
const qty=x=>{const v=+x||0;return Number.isInteger(v)?num(v,0):num(v,3).replace(/0+$/,'').replace(/,$/,'')};
const MOEDAS={MZN:{s:'MT',n:['metical','meticais'],c:['centavo','centavos'],m:true},USD:{s:'USD',n:['dólar americano','dólares americanos'],c:['cêntimo','cêntimos'],m:true},EUR:{s:'EUR',n:['euro','euros'],c:['cêntimo','cêntimos'],m:true},ZAR:{s:'ZAR',n:['rand','randes'],c:['cêntimo','cêntimos'],m:true}};
const money=(x,m)=>num(x,2)+' '+(MOEDAS[m||'MZN']||MOEDAS.MZN).s;
const mt=x=>money(x,'MZN');
const mt0=x=>num(Math.round(+x||0),0)+' MT';
const pct=x=>num(x,(+x%1)?1:0)+'%';
const kfmt=v=>v>=1e6?(v/1e6).toFixed(1).replace('.',',')+'M':v>=1e3?Math.round(v/1e3)+'k':Math.round(v)+'';
const initials=n=>String(n||'?').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const snake=s=>s.replace(/[A-Z]/g,c=>'_'+c.toLowerCase());
const camel=s=>s.replace(/_([a-z])/g,(m,c)=>c.toUpperCase());
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const digits=s=>String(s||'').replace(/\D/g,'');
const uid=()=>Math.random().toString(36).slice(2,9);

/* ---------- valor por extenso (português) ---------- */
const EXT={u:['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezasseis','dezassete','dezoito','dezanove'],
 d:['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'],
 c:['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos']};
function ext999(n){if(n===100)return'cem';const c=Math.floor(n/100),r=n%100,p=[];if(c)p.push(EXT.c[c]);
 if(r){if(r<20)p.push(EXT.u[r]);else{const d=Math.floor(r/10),u=r%10;p.push(u?EXT.d[d]+' e '+EXT.u[u]:EXT.d[d])}}return p.join(' e ')}
function extInt(n){if(n===0)return'zero';
 const esc3=[['',''],['mil','mil'],['milhão','milhões'],['mil milhões','mil milhões'],['bilião','biliões']],g=[];let x=n;while(x>0){g.push(x%1000);x=Math.floor(x/1000)}
 const parts=[];for(let i=g.length-1;i>=0;i--){const v=g[i];if(!v)continue;let t;
  if(i===1)t=v===1?'mil':ext999(v)+' mil';else if(i===0)t=ext999(v);else t=ext999(v)+' '+(v===1?esc3[i][0]:esc3[i][1]);parts.push({t,v,i})}
 // ligação com "e": quando o último grupo é <100 ou é centena redonda
 let out='';parts.forEach((p,k)=>{if(k===0){out=p.t;return}const last=k===parts.length-1;out+=(last&&(p.v<100||p.v%100===0))?' e '+p.t:(p.i===0?' ':', ')+p.t});
 return out}
function extenso(v,moeda){const m=MOEDAS[moeda||'MZN']||MOEDAS.MZN;v=r2(Math.abs(+v||0));const i=Math.floor(v),c=Math.round((v-i)*100);
 const grand=i>=1e6&&i%1e6===0;let s='';
 if(i>0)s=extInt(i)+(grand?' de ':' ')+(i===1?m.n[0]:m.n[1]);
 if(c>0)s+=(s?' e ':'')+extInt(c)+' '+(c===1?m.c[0]:m.c[1]);
 if(!s)s='zero '+m.n[1];return s[0].toUpperCase()+s.slice(1)}

/* ---------- documentos ---------- */
const TIPOS={
 CT:{n:'Cotação',p:'Cotações',a:'a',ini:'Cotação'},
 PF:{n:'Factura Pró-forma',p:'Pró-formas',a:'a',ini:'Pró-forma'},
 FT:{n:'Factura',p:'Facturas',a:'a',ini:'Factura'},
 FR:{n:'Factura-Recibo',p:'Facturas-recibo',a:'a',ini:'Factura-recibo'},
 RC:{n:'Recibo',p:'Recibos',a:'o',ini:'Recibo'},
 NC:{n:'Nota de Crédito',p:'Notas de crédito',a:'a',ini:'Nota de crédito'},
 ND:{n:'Nota de Débito',p:'Notas de débito',a:'a',ini:'Nota de débito'}};
const METODOS=['Transferência bancária','Depósito bancário','M-Pesa','e-Mola','mKesh','Numerário','Cheque','POS / cartão'];
const IVAS=[[16,'16%'],[5,'5%'],[0,'Isento (0%)']];
const MOTIVOS_ISENCAO=['Isento de IVA','Exportação de serviços (fora de Moçambique)','Não sujeito a IVA','Isento — Artigo 9 do Código do IVA','Regime de isenção do contribuinte'];
const PERIODOS={mensal:'Mensal',trimestral:'Trimestral',semestral:'Semestral',anual:'Anual'};
const PAPEIS=[['Administrador','Administrador'],['Facturação','Facturação'],['Consulta','Consulta']];

const LOGO=(w)=>`<svg class="logo-svg" ${w?`style="width:${w}px;height:${w}px"`:''} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="ECOAI SOLUTIONS"><g transform="rotate(45 32 32)"><rect x="21" y="9" width="24" height="24" rx="1.5" fill="none" stroke="#1C6585" stroke-width="6"/><rect x="12" y="20" width="6" height="26" rx="1" fill="#2F8A3B"/><rect x="20" y="40" width="26" height="6" rx="1" fill="currentColor"/></g></svg>`;
