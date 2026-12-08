-- =====================================================================
--  ECOAI SOLUTIONS, SU, SA — Sistema de Facturação e Prestação de Serviços
--  Base de dados (Supabase / PostgreSQL) · versão 1
--
--  Como usar: Supabase → SQL Editor → New query → colar tudo → Run.
--  Pode ser executado de novo sempre que houver uma versão nova:
--  cria o que falta e actualiza as regras, sem apagar dados.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
--  Tabelas
-- ---------------------------------------------------------------------

-- Utilizadores (ligados ao login do Supabase)
create table if not exists public.perfis (
  id      uuid primary key references auth.users(id) on delete cascade,
  nome    text not null default '',
  email   text not null default '',
  papel   text not null default 'Facturação' check (papel in ('Administrador','Facturação','Consulta')),
  activo  boolean not null default false,
  criado  timestamptz not null default now()
);

-- Configuração da empresa (uma só linha, em JSON)
create table if not exists public.config (
  id     int primary key default 1 check (id = 1),
  dados  jsonb not null default '{}'::jsonb
);
insert into public.config (id, dados) values (1, '{}'::jsonb) on conflict (id) do nothing;

-- Clientes
create sequence if not exists public.seq_cliente;
create table if not exists public.clientes (
  id        uuid primary key default gen_random_uuid(),
  codigo    text not null default ('C' || lpad(nextval('public.seq_cliente')::text, 4, '0')),
  nome      text not null check (length(trim(nome)) > 1),
  tipo      text not null default 'Empresa' check (tipo in ('Empresa','Particular','Instituição','Estrangeiro')),
  nuit      text not null default '' check (nuit = '' or nuit ~ '^[0-9A-Za-z\- ]{5,20}$'),
  contacto  text not null default '',
  tel       text not null default '',
  email     text not null default '',
  morada    text not null default '',
  cidade    text not null default '',
  pais      text not null default 'Moçambique',
  notas     text not null default '',
  activo    boolean not null default true,
  por       uuid default auth.uid(),
  criado    timestamptz not null default now()
);

-- Catálogo de serviços e produtos
create table if not exists public.artigos (
  id         uuid primary key default gen_random_uuid(),
  codigo     text not null default '',
  nome       text not null check (length(trim(nome)) > 1),
  descricao  text not null default '',
  categoria  text not null default '',
  tipo       text not null default 'Serviço' check (tipo in ('Serviço','Produto')),
  unidade    text not null default 'un',
  preco      numeric(14,2) not null default 0 check (preco >= 0),
  iva        numeric(5,2)  not null default 16 check (iva >= 0 and iva < 100),
  activo     boolean not null default true,
  criado     timestamptz not null default now()
);

-- Documentos: CT cotação · PF factura pró-forma · FT factura · FR factura-recibo
--             RC recibo · NC nota de crédito · ND nota de débito
create table if not exists public.documentos (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null check (tipo in ('CT','PF','FT','FR','RC','NC','ND')),
  estado           text not null default 'rascunho' check (estado in ('rascunho','emitido','anulado')),
  numero           text unique,
  ano              int,
  seq              int,
  cliente_id       uuid not null references public.clientes(id) on delete restrict,
  cli              jsonb not null default '{}'::jsonb,       -- cópia dos dados do cliente no momento da emissão
  data             date not null default current_date,
  vencimento       date,                                      -- FT/ND: data limite de pagamento · CT/PF: validade
  moeda            text not null default 'MZN' check (moeda in ('MZN','USD','EUR','ZAR')),
  cambio           numeric(14,4) not null default 1 check (cambio > 0),
  referencia       text not null default '',                  -- requisição / ordem de compra do cliente
  assunto          text not null default '',
  notas            text not null default '',
  termos           text not null default '',
  origem_id        uuid references public.documentos(id),     -- cotação/pró-forma de onde veio
  doc_ref_id       uuid references public.documentos(id),     -- RC/NC: factura a que se refere
  convertido_para  uuid references public.documentos(id),     -- CT/PF: documento em que foi convertido
  avenca_id        uuid,
  subtotal         numeric(14,2) not null default 0,
  descontos        numeric(14,2) not null default 0,
  iva              numeric(14,2) not null default 0,
  retencao_pct     numeric(5,2)  not null default 0 check (retencao_pct >= 0 and retencao_pct <= 100),
  retencao         numeric(14,2) not null default 0,
  total            numeric(14,2) not null default 0,
  metodo           text not null default '',
  pagamento_ref    text not null default '',
  motivo_anulacao  text not null default '',
  anulado_em       timestamptz,
  anulado_por      uuid,
  por              uuid default auth.uid(),
  criado           timestamptz not null default now(),
  emitido_em       timestamptz,
  unique (tipo, ano, seq)
);
-- Mostrar ou não o câmbio e o contravalor em MT no documento impresso (moeda estrangeira)
alter table public.documentos add column if not exists com_cambio boolean not null default true;

create index if not exists documentos_cliente on public.documentos(cliente_id);
create index if not exists documentos_ref     on public.documentos(doc_ref_id);
create index if not exists documentos_data    on public.documentos(data);

create table if not exists public.documento_linhas (
  id            uuid primary key default gen_random_uuid(),
  documento_id  uuid not null references public.documentos(id) on delete cascade,
  ordem         int not null default 0,
  artigo_id     uuid references public.artigos(id) on delete set null,
  descricao     text not null,
  unidade       text not null default 'un',
  quantidade    numeric(14,3) not null check (quantidade > 0),
  preco         numeric(14,2) not null check (preco >= 0),
  desconto_pct  numeric(5,2)  not null default 0 check (desconto_pct >= 0 and desconto_pct <= 100),
  iva_pct       numeric(5,2)  not null default 16 check (iva_pct >= 0 and iva_pct < 100),
  iva_motivo    text not null default '',
  bruto         numeric(14,2) not null default 0,
  desconto      numeric(14,2) not null default 0,
  base          numeric(14,2) not null default 0,
  iva           numeric(14,2) not null default 0,
  total         numeric(14,2) not null default 0
);
create index if not exists linhas_documento on public.documento_linhas(documento_id);

-- Numeração sequencial por tipo e ano (FT 2026/0001, FT 2026/0002…)
create table if not exists public.numeracao (
  tipo    text not null,
  ano     int  not null,
  ultimo  int  not null default 0 check (ultimo >= 0),
  primary key (tipo, ano)
);

-- Avenças: serviços que se facturam de forma periódica (manutenção, alojamento, suporte…)
create table if not exists public.avencas (
  id             uuid primary key default gen_random_uuid(),
  cliente_id     uuid not null references public.clientes(id) on delete cascade,
  descricao      text not null check (length(trim(descricao)) > 1),
  tipo_doc       text not null default 'FT' check (tipo_doc in ('FT','PF')),
  periodicidade  text not null default 'mensal' check (periodicidade in ('mensal','trimestral','semestral','anual')),
  proxima        date not null,
  prazo          int  not null default 15 check (prazo between 0 and 180),
  moeda          text not null default 'MZN' check (moeda in ('MZN','USD','EUR','ZAR')),
  cambio         numeric(14,4) not null default 1 check (cambio > 0),
  retencao_pct   numeric(5,2) not null default 0 check (retencao_pct >= 0 and retencao_pct <= 100),
  linhas         jsonb not null default '[]'::jsonb,
  notas          text not null default '',
  activa         boolean not null default true,
  ultima_id      uuid references public.documentos(id) on delete set null,
  ultima_data    date,
  criado         timestamptz not null default now()
);

-- Auditoria (escrita só pela própria base de dados)
create table if not exists public.auditoria (
  id        bigserial primary key,
  t         timestamptz not null default now(),
  por       uuid,
  nome      text not null default '',
  tabela    text not null,
  operacao  text not null,
  registo   text not null default '',
  resumo    text not null default '',
  dados     jsonb
);
create index if not exists auditoria_t on public.auditoria(t desc);

-- ---------------------------------------------------------------------
--  Funções de apoio e permissões
-- ---------------------------------------------------------------------
create or replace function public.hoje() returns date
language sql stable as $$ select (now() at time zone 'Africa/Maputo')::date $$;

-- Quem activou a verificação em dois passos (2FA) só tem acesso depois de a usar.
create or replace function public.aal_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
$$;

create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from public.perfis where id = auth.uid() and activo and public.aal_ok()
$$;
create or replace function public.sou_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select public.meu_papel() is not null
$$;
create or replace function public.posso_editar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('Administrador','Facturação'), false)
$$;
create or replace function public.sou_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'Administrador', false)
$$;

-- Novo login → cria o perfil. A primeira conta fica Administrador activo;
-- as seguintes ficam à espera de aprovação.
create or replace function public.novo_utilizador() returns trigger
language plpgsql security definer set search_path = public as $$
declare primeiro boolean;
begin
  perform pg_advisory_xact_lock(7171);
  select not exists (select 1 from public.perfis) into primeiro;
  insert into public.perfis (id, nome, email, papel, activo)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(coalesce(new.email,''),'@',1)),
          coalesce(new.email,''),
          case when primeiro then 'Administrador' else 'Facturação' end,
          primeiro)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ao_criar_utilizador on auth.users;
create trigger ao_criar_utilizador after insert on auth.users
  for each row execute function public.novo_utilizador();

-- Conta criada antes de correr este script (ou sem perfil por outro motivo): cria-o ao entrar.
create or replace function public.garantir_perfil() returns void
language plpgsql security definer set search_path = public, auth as $$
declare primeiro boolean; u record;
begin
  if auth.uid() is null or exists (select 1 from public.perfis where id = auth.uid()) then return; end if;
  perform pg_advisory_xact_lock(7171);
  select id, email, raw_user_meta_data into u from auth.users where id = auth.uid();
  if u.id is null then return; end if;
  select not exists (select 1 from public.perfis) into primeiro;
  insert into public.perfis (id, nome, email, papel, activo)
  values (u.id, coalesce(nullif(u.raw_user_meta_data->>'nome',''), split_part(coalesce(u.email,''),'@',1)), coalesce(u.email,''),
          case when primeiro then 'Administrador' else 'Facturação' end, primeiro)
  on conflict (id) do nothing;
end $$;

-- Nunca se fica sem administrador activo.
create or replace function public.guardar_admin() returns trigger
language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.perfis where papel = 'Administrador' and activo) then
    raise exception 'Tem de existir pelo menos um administrador activo.';
  end if;
  return null;
end $$;
drop trigger if exists manter_admin on public.perfis;
create constraint trigger manter_admin after update or delete on public.perfis
  deferrable initially immediate for each row execute function public.guardar_admin();

-- Ninguém muda o próprio papel nem se aprova a si próprio.
create or replace function public.proteger_perfil() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.papel is distinct from old.papel or new.activo is distinct from old.activo or new.email is distinct from old.email)
     and (not public.sou_admin() or old.id = auth.uid() and new.activo is distinct from old.activo) then
    raise exception 'Sem permissão para alterar o papel, o email ou o estado desta conta.';
  end if;
  return new;
end $$;
drop trigger if exists perfil_protegido on public.perfis;
create trigger perfil_protegido before update on public.perfis for each row execute function public.proteger_perfil();

-- ---------------------------------------------------------------------
--  Integridade dos documentos
--  Um documento emitido nunca se altera nem se apaga: anula-se (com motivo)
--  ou corrige-se com uma nota de crédito.
-- ---------------------------------------------------------------------
create or replace function public.proteger_documento() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.estado <> 'rascunho' then raise exception 'Documentos emitidos não se apagam. Anule-o com o motivo.'; end if;
    return old;
  end if;
  if old.estado = 'anulado' and (new.estado <> 'anulado' or new.convertido_para is distinct from old.convertido_para and new.convertido_para is not null) then
    raise exception 'Um documento anulado não pode ser alterado.';
  end if;
  if old.estado = 'emitido' then
    if new.estado not in ('emitido','anulado')
       or (new.tipo, new.numero, new.ano, new.seq, new.cliente_id, new.cli, new.data, new.vencimento, new.moeda, new.cambio, new.com_cambio,
           new.subtotal, new.descontos, new.iva, new.retencao_pct, new.retencao, new.total, new.doc_ref_id, new.origem_id,
           new.metodo, new.pagamento_ref, new.referencia, new.assunto, new.notas, new.termos)
          is distinct from
          (old.tipo, old.numero, old.ano, old.seq, old.cliente_id, old.cli, old.data, old.vencimento, old.moeda, old.cambio, old.com_cambio,
           old.subtotal, old.descontos, old.iva, old.retencao_pct, old.retencao, old.total, old.doc_ref_id, old.origem_id,
           old.metodo, old.pagamento_ref, old.referencia, old.assunto, old.notas, old.termos) then
      raise exception 'Documentos emitidos não se alteram. Anule-o ou emita uma nota de crédito.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists documento_protegido on public.documentos;
create trigger documento_protegido before update or delete on public.documentos
  for each row execute function public.proteger_documento();

create or replace function public.proteger_linhas() returns trigger
language plpgsql set search_path = public as $$
declare e text;
begin
  select estado into e from public.documentos where id = coalesce(new.documento_id, old.documento_id);
  if e is not null and e <> 'rascunho' then
    raise exception 'As linhas de um documento emitido não se alteram.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists linhas_protegidas on public.documento_linhas;
create trigger linhas_protegidas before insert or update or delete on public.documento_linhas
  for each row execute function public.proteger_linhas();

-- Totais a partir das linhas (a retenção na fonte incide sobre a base, sem IVA)
create or replace function public._totais(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select coalesce(sum(bruto),0) b, coalesce(sum(desconto),0) d, coalesce(sum(base),0) ba, coalesce(sum(iva),0) i
    into s from public.documento_linhas where documento_id = p_id;
  update public.documentos
     set subtotal = s.b, descontos = s.d, iva = s.i, total = s.ba + s.i,
         retencao = round(s.ba * retencao_pct / 100, 2)
   where id = p_id;
end $$;

-- Saldo em dívida de uma factura ou nota de débito
create or replace function public.saldo(p_id uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case when d.estado = 'emitido' and d.tipo in ('FT','ND') then
      d.total - d.retencao
      - coalesce((select sum(r.total) from public.documentos r where r.doc_ref_id = d.id and r.tipo = 'RC' and r.estado = 'emitido'), 0)
      - coalesce((select sum(n.total - n.retencao) from public.documentos n where n.doc_ref_id = d.id and n.tipo = 'NC' and n.estado = 'emitido'), 0)
    else 0 end
  from public.documentos d where d.id = p_id
$$;

-- Atribui o número definitivo e emite (numeração sem saltos, por tipo e ano)
create or replace function public._numerar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d public.documentos; a int; n int; ult date;
begin
  select * into d from public.documentos where id = p_id for update;
  if d.estado <> 'rascunho' then raise exception 'O documento já foi emitido.'; end if;
  if d.data > public.hoje() then raise exception 'Não se emitem documentos com data futura.'; end if;
  a := extract(year from d.data)::int;
  insert into public.numeracao (tipo, ano, ultimo) values (d.tipo, a, 0) on conflict do nothing;
  update public.numeracao set ultimo = ultimo + 1 where tipo = d.tipo and ano = a returning ultimo into n;  -- bloqueia a série
  select max(data) into ult from public.documentos where tipo = d.tipo and ano = a and estado <> 'rascunho';
  if ult is not null and d.data < ult then
    raise exception 'A data (%) não pode ser anterior à do último documento desta série (%).',
      to_char(d.data,'DD/MM/YYYY'), to_char(ult,'DD/MM/YYYY');
  end if;
  update public.documentos
     set ano = a, seq = n, numero = d.tipo || ' ' || a || '/' || lpad(n::text, 4, '0'),
         estado = 'emitido', emitido_em = now()
   where id = p_id;
end $$;

-- ---------------------------------------------------------------------
--  Criar / guardar / emitir documentos (CT, PF, FT, FR, NC, ND)
--  p = { id?, tipo, cliente_id, data, vencimento, moeda, cambio, com_cambio, referencia, assunto,
--        notas, termos, origem_id?, doc_ref_id?, retencao_pct, metodo, pagamento_ref,
--        avenca_id?, emitir: true|false, linhas: [{artigo_id, descricao, unidade,
--        quantidade, preco, desconto_pct, iva_pct, iva_motivo}] }
-- ---------------------------------------------------------------------
create or replace function public.guardar_documento(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id    uuid := nullif(p->>'id','')::uuid;
  v_tipo  text := p->>'tipo';
  v_emit  boolean := coalesce((p->>'emitir')::boolean, false);
  v_moeda text := coalesce(nullif(p->>'moeda',''), 'MZN');
  v_camb  numeric := coalesce(nullif(p->>'cambio','')::numeric, 1);
  v_ccamb boolean := coalesce(nullif(p->>'com_cambio','')::boolean, true);
  v_ret   numeric := coalesce(nullif(p->>'retencao_pct','')::numeric, 0);
  v_cli   uuid := nullif(p->>'cliente_id','')::uuid;
  d public.documentos; o public.documentos; c public.clientes;
  l jsonb; i int := 0; q numeric; pr numeric; dp numeric; ip numeric; br numeric; ds numeric; ba numeric; iv numeric; lim numeric;
begin
  if not public.posso_editar() then raise exception 'Sem permissão para criar documentos.'; end if;
  if v_tipo is null or v_tipo not in ('CT','PF','FT','FR','NC','ND') then raise exception 'Tipo de documento inválido.'; end if;

  -- Nota de crédito: herda cliente, moeda, câmbio e retenção da factura que corrige
  if v_tipo = 'NC' then
    select * into o from public.documentos where id = nullif(p->>'doc_ref_id','')::uuid;
    if o.id is null or o.tipo not in ('FT','FR','ND') or o.estado <> 'emitido' then
      raise exception 'A nota de crédito tem de corrigir uma factura emitida.';
    end if;
    v_cli := o.cliente_id; v_moeda := o.moeda; v_camb := o.cambio; v_ccamb := o.com_cambio; v_ret := o.retencao_pct;
  end if;
  if v_moeda = 'MZN' then v_camb := 1; v_ccamb := true; end if;

  select * into c from public.clientes where id = v_cli;
  if c.id is null then raise exception 'Escolha o cliente.'; end if;
  if jsonb_typeof(p->'linhas') is distinct from 'array' or jsonb_array_length(p->'linhas') = 0 then
    raise exception 'Adicione pelo menos uma linha.';
  end if;

  if v_id is null then
    insert into public.documentos (tipo, cliente_id, por) values (v_tipo, c.id, auth.uid()) returning id into v_id;
  else
    select * into d from public.documentos where id = v_id for update;
    if d.id is null then raise exception 'Documento não encontrado.'; end if;
    if d.estado <> 'rascunho' then raise exception 'Só se alteram rascunhos. Um documento emitido anula-se ou corrige-se com nota de crédito.'; end if;
    if d.tipo <> v_tipo then raise exception 'Não se pode mudar o tipo de um documento.'; end if;
  end if;

  update public.documentos set
    cliente_id = c.id,
    cli = jsonb_build_object('codigo',c.codigo,'nome',c.nome,'nuit',c.nuit,'contacto',c.contacto,'tel',c.tel,
                             'email',c.email,'morada',c.morada,'cidade',c.cidade,'pais',c.pais,'tipo',c.tipo),
    data = coalesce(nullif(p->>'data','')::date, public.hoje()),
    vencimento = nullif(p->>'vencimento','')::date,
    moeda = v_moeda, cambio = v_camb, com_cambio = v_ccamb,
    referencia = coalesce(p->>'referencia',''), assunto = coalesce(p->>'assunto',''),
    notas = coalesce(p->>'notas',''), termos = coalesce(p->>'termos',''),
    origem_id = nullif(p->>'origem_id','')::uuid,
    doc_ref_id = case when v_tipo in ('NC','ND') then nullif(p->>'doc_ref_id','')::uuid end,
    retencao_pct = v_ret,
    metodo = case when v_tipo = 'FR' then coalesce(p->>'metodo','') else '' end,
    pagamento_ref = case when v_tipo = 'FR' then trim(coalesce(p->>'pagamento_ref','')) else '' end,
    avenca_id = nullif(p->>'avenca_id','')::uuid
  where id = v_id;

  delete from public.documento_linhas where documento_id = v_id;
  for l in select * from jsonb_array_elements(p->'linhas') loop
    i := i + 1;
    q  := coalesce(nullif(l->>'quantidade','')::numeric, 0);
    pr := coalesce(nullif(l->>'preco','')::numeric, -1);
    dp := coalesce(nullif(l->>'desconto_pct','')::numeric, 0);
    ip := coalesce(nullif(l->>'iva_pct','')::numeric, 0);
    if trim(coalesce(l->>'descricao','')) = '' then raise exception 'Linha %: falta a descrição.', i; end if;
    if q <= 0 then raise exception 'Linha %: a quantidade tem de ser maior que zero.', i; end if;
    if pr < 0 then raise exception 'Linha %: preço inválido.', i; end if;
    if dp < 0 or dp > 100 then raise exception 'Linha %: desconto inválido.', i; end if;
    br := round(q * pr, 2); ds := round(br * dp / 100, 2); ba := br - ds; iv := round(ba * ip / 100, 2);
    insert into public.documento_linhas
      (documento_id, ordem, artigo_id, descricao, unidade, quantidade, preco, desconto_pct, iva_pct, iva_motivo, bruto, desconto, base, iva, total)
    values (v_id, i, nullif(l->>'artigo_id','')::uuid, trim(l->>'descricao'), coalesce(nullif(trim(l->>'unidade'),''),'un'),
            q, pr, dp, ip, case when ip = 0 then coalesce(nullif(trim(l->>'iva_motivo'),''),'Isento de IVA') else '' end,
            br, ds, ba, iv, ba + iv);
  end loop;
  perform public._totais(v_id);
  select * into d from public.documentos where id = v_id;

  if d.total <= 0 then raise exception 'O total tem de ser maior que zero.'; end if;
  if d.vencimento is not null and d.vencimento < d.data then
    raise exception 'A data de % não pode ser anterior à data do documento.', case when v_tipo in ('CT','PF') then 'validade' else 'vencimento' end;
  end if;
  if v_tipo = 'FR' and d.metodo = '' then raise exception 'Indique o método de pagamento da factura-recibo.'; end if;

  if v_tipo = 'NC' then
    lim := o.total - coalesce((select sum(total) from public.documentos
                               where doc_ref_id = o.id and tipo = 'NC' and estado = 'emitido' and id <> v_id), 0);
    if d.total > lim then
      raise exception 'A nota de crédito (%) ultrapassa o valor que ainda se pode corrigir na factura % (%).', d.total, o.numero, lim;
    end if;
  end if;
  if v_tipo = 'ND' and d.doc_ref_id is not null then
    select * into o from public.documentos where id = d.doc_ref_id;
    if o.id is null or o.tipo not in ('FT','FR') or o.estado <> 'emitido' or o.cliente_id <> d.cliente_id then
      raise exception 'A nota de débito tem de se referir a uma factura emitida do mesmo cliente.';
    end if;
  end if;

  if d.origem_id is not null then
    select * into o from public.documentos where id = d.origem_id;
    if o.id is null or o.estado <> 'emitido' or o.tipo not in ('CT','PF') then
      raise exception 'Só se convertem cotações e pró-formas emitidas.';
    end if;
    if o.cliente_id <> d.cliente_id then raise exception 'O documento convertido tem de ser do mesmo cliente.'; end if;
    if v_tipo not in ('PF','FT','FR') or (o.tipo = 'PF' and v_tipo = 'PF') then
      raise exception 'Conversão não permitida.';
    end if;
    if o.convertido_para is not null and o.convertido_para <> v_id then
      raise exception 'O documento % já foi convertido.', o.numero;
    end if;
  end if;

  if v_emit then
    perform public._numerar(v_id);
    if d.origem_id is not null then
      update public.documentos set convertido_para = v_id where id = d.origem_id;
    end if;
  end if;
  return v_id;
end $$;

-- Registar um pagamento de uma factura (gera um recibo RC)
create or replace function public.registar_recibo(p_doc uuid, p_valor numeric, p_data date, p_metodo text, p_ref text, p_notas text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare f public.documentos; s numeric; v_id uuid;
begin
  if not public.posso_editar() then raise exception 'Sem permissão para registar pagamentos.'; end if;
  select * into f from public.documentos where id = p_doc for update;
  if f.id is null or f.tipo not in ('FT','ND') or f.estado <> 'emitido' then
    raise exception 'Só se registam pagamentos de facturas emitidas.';
  end if;
  s := public.saldo(f.id);
  if p_valor is null or p_valor <= 0 then raise exception 'Indique o valor recebido.'; end if;
  if round(p_valor, 2) > s then raise exception 'O valor (%) é maior do que o saldo em dívida (%).', p_valor, s; end if;
  if p_data is null or p_data > public.hoje() then raise exception 'A data do pagamento não pode ser futura.'; end if;
  if p_data < f.data then raise exception 'A data do pagamento não pode ser anterior à da factura.'; end if;
  if coalesce(trim(p_metodo),'') = '' then raise exception 'Indique o método de pagamento.'; end if;
  if trim(coalesce(p_ref,'')) <> '' and exists (
       select 1 from public.documentos where estado = 'emitido' and tipo in ('RC','FR')
         and metodo = p_metodo and lower(pagamento_ref) = lower(trim(p_ref))) then
    raise exception 'Já existe um recibo com a referência % (%).', trim(p_ref), p_metodo;
  end if;
  insert into public.documentos (tipo, cliente_id, cli, data, moeda, cambio, com_cambio, doc_ref_id, metodo, pagamento_ref, notas,
                                 subtotal, iva, total, por)
  values ('RC', f.cliente_id, f.cli, p_data, f.moeda, f.cambio, f.com_cambio, f.id, p_metodo, trim(coalesce(p_ref,'')), coalesce(p_notas,''),
          round(p_valor,2), 0, round(p_valor,2), auth.uid())
  returning id into v_id;
  perform public._numerar(v_id);
  return v_id;
end $$;

-- Anular um documento emitido (só administradores, com motivo)
create or replace function public.anular_documento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare d public.documentos; x text;
begin
  if not public.sou_admin() then raise exception 'Só um administrador pode anular documentos.'; end if;
  if length(trim(coalesce(p_motivo,''))) < 5 then raise exception 'Escreva o motivo da anulação.'; end if;
  select * into d from public.documentos where id = p_id for update;
  if d.id is null or d.estado <> 'emitido' then raise exception 'Só se anulam documentos emitidos.'; end if;
  select string_agg(numero, ', ') into x from public.documentos where doc_ref_id = d.id and estado = 'emitido';
  if x is not null then raise exception 'Anule primeiro os documentos ligados a este: %.', x; end if;
  select numero into x from public.documentos where id = d.convertido_para and estado = 'emitido';
  if x is not null then raise exception 'Este documento foi convertido em %. Anule primeiro esse documento.', x; end if;
  update public.documentos set estado = 'anulado', motivo_anulacao = trim(p_motivo), anulado_em = now(), anulado_por = auth.uid()
   where id = p_id;
  if d.origem_id is not null then
    update public.documentos set convertido_para = null where id = d.origem_id and convertido_para = p_id;
  end if;
end $$;

-- Gerar os documentos das avenças que já venceram (até à data indicada)
create or replace function public.gerar_avencas(p_ate date default null) returns int
language plpgsql security definer set search_path = public as $$
declare a public.avencas; n int := 0; k int; v uuid; per text; nxt date; ate date := least(coalesce(p_ate, public.hoje()), public.hoje());
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  for a in select * from public.avencas where activa and proxima <= ate order by proxima for update loop
    k := 0; nxt := a.proxima;
    while nxt <= ate and k < 24 loop
      per := case a.periodicidade when 'mensal' then to_char(nxt,'MM/YYYY')
                                  when 'anual' then to_char(nxt,'YYYY')
                                  else to_char(nxt,'MM/YYYY') || ' a ' ||
                                       to_char((nxt + case a.periodicidade when 'trimestral' then interval '3 months' else interval '6 months' end - interval '1 day')::date,'MM/YYYY') end;
      v := public.guardar_documento(jsonb_build_object(
             'tipo', a.tipo_doc, 'cliente_id', a.cliente_id, 'data', public.hoje(),
             'vencimento', public.hoje() + a.prazo, 'moeda', a.moeda, 'cambio', a.cambio, 'retencao_pct', a.retencao_pct,
             'assunto', a.descricao || ' — ' || per, 'notas', a.notas, 'linhas', a.linhas,
             'avenca_id', a.id, 'emitir', true));
      nxt := (nxt + case a.periodicidade when 'mensal' then interval '1 month' when 'trimestral' then interval '3 months'
                                         when 'semestral' then interval '6 months' else interval '1 year' end)::date;
      update public.avencas set ultima_id = v, ultima_data = public.hoje(), proxima = nxt where id = a.id;
      n := n + 1; k := k + 1;
    end loop;
  end loop;
  return n;
end $$;

-- Continuar a numeração de um sistema anterior (ex.: já emitiu 37 facturas em papel em 2026)
create or replace function public.definir_numeracao(p_tipo text, p_ano int, p_ultimo int) returns void
language plpgsql security definer set search_path = public as $$
declare m int;
begin
  if not public.sou_admin() then raise exception 'Só um administrador pode alterar a numeração.'; end if;
  if p_tipo not in ('CT','PF','FT','FR','RC','NC','ND') or p_ultimo < 0 then raise exception 'Dados inválidos.'; end if;
  select coalesce(max(seq),0) into m from public.documentos where tipo = p_tipo and ano = p_ano;
  if p_ultimo < m then raise exception 'Já existem documentos até ao n.º %. A numeração não pode andar para trás.', m; end if;
  insert into public.numeracao (tipo, ano, ultimo) values (p_tipo, p_ano, p_ultimo)
  on conflict (tipo, ano) do update set ultimo = excluded.ultimo;
  insert into public.auditoria (por, nome, tabela, operacao, registo, resumo)
  values (auth.uid(), coalesce((select nome from public.perfis where id = auth.uid()),''), 'numeracao', 'UPDATE',
          p_tipo || '-' || p_ano, p_tipo || ' ' || p_ano || ': continua a partir do n.º ' || (p_ultimo + 1));
end $$;

-- ---------------------------------------------------------------------
--  Auditoria automática
-- ---------------------------------------------------------------------
create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; o jsonb; nm text; dif jsonb; res text;
begin
  if tg_table_name = 'documentos' and tg_op = 'UPDATE' then
    if to_jsonb(old)->>'estado' = 'rascunho' and to_jsonb(new)->>'estado' = 'rascunho' then
      return null;  -- gravações intermédias de rascunhos não interessam
    end if;
  end if;
  select nome into nm from public.perfis where id = auth.uid();
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select jsonb_object_agg(k, jsonb_build_array(o->k, r->k)) into dif
      from jsonb_object_keys(r) k where (o->k) is distinct from (r->k);
    if dif is null then return null; end if;
  end if;
  res := coalesce(r->>'numero', r->>'nome', r->>'descricao', '');
  if tg_table_name = 'documentos' and r->>'numero' is null then res := (r->>'tipo') || ' (rascunho)'; end if;
  if tg_table_name = 'numeracao' then res := (r->>'tipo') || ' ' || (r->>'ano') || ': último n.º ' || (r->>'ultimo'); end if;
  if tg_table_name = 'documentos' and tg_op = 'UPDATE' then
    res := coalesce(r->>'numero', 'rascunho') ||
           case when dif ? 'estado' then ' → ' || (r->>'estado') else '' end ||
           case when (r->>'estado') = 'anulado' and dif ? 'estado' then ' (' || (r->>'motivo_anulacao') || ')' else '' end;
  end if;
  insert into public.auditoria (por, nome, tabela, operacao, registo, resumo, dados)
  values (auth.uid(), coalesce(nm,'sistema'), tg_table_name, tg_op, coalesce(r->>'id',''), left(res, 300),
          case when tg_op = 'UPDATE' then dif else r end);
  return null;
end $$;

do $$
declare t text;
begin
  execute 'drop trigger if exists auditoria_numeracao on public.numeracao';
  foreach t in array array['perfis','config','clientes','artigos','documentos','avencas'] loop
    execute format('drop trigger if exists auditoria_%1$s on public.%1$I', t);
    execute format('create trigger auditoria_%1$s after insert or update or delete on public.%1$I for each row execute function public.auditar()', t);
  end loop;
end $$;

-- Funções internas: ninguém as chama directamente
revoke execute on function public.auditar(), public.novo_utilizador(), public._numerar(uuid), public._totais(uuid)
  from public, anon, authenticated;
grant execute on function public.guardar_documento(jsonb), public.registar_recibo(uuid,numeric,date,text,text,text),
  public.anular_documento(uuid,text), public.gerar_avencas(date), public.definir_numeracao(text,int,int),
  public.saldo(uuid), public.hoje(), public.garantir_perfil(), public.aal_ok(), public.meu_papel(), public.sou_activo(),
  public.posso_editar(), public.sou_admin() to authenticated;
grant usage, select on sequence public.seq_cliente to authenticated;

-- Acesso às tabelas pela API (os projectos novos do Supabase já não o dão automaticamente).
-- Quem pode ver ou mudar o quê continua a ser decidido pelas regras (RLS) abaixo.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.perfis, public.config, public.clientes, public.artigos,
  public.documentos, public.documento_linhas, public.numeracao, public.avencas, public.auditoria to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.perfis, public.config, public.clientes, public.artigos, public.documentos,
  public.documento_linhas, public.numeracao, public.avencas, public.auditoria from anon;

-- ---------------------------------------------------------------------
--  Regras de acesso (Row Level Security)
--  Administrador: tudo · Facturação: clientes, serviços, documentos, recibos, avenças
--  Consulta: só ver · Conta por aprovar / 2FA por confirmar: não vê nada
--  Os documentos só se criam e emitem pelas funções acima.
-- ---------------------------------------------------------------------
alter table public.perfis           enable row level security;
alter table public.config           enable row level security;
alter table public.clientes         enable row level security;
alter table public.artigos          enable row level security;
alter table public.documentos       enable row level security;
alter table public.documento_linhas enable row level security;
alter table public.numeracao        enable row level security;
alter table public.avencas          enable row level security;
alter table public.auditoria        enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
           and tablename in ('perfis','config','clientes','artigos','documentos','documento_linhas','numeracao','avencas','auditoria')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

create policy perfis_ver    on public.perfis for select to authenticated using (id = auth.uid() or public.sou_activo());
create policy perfis_editar on public.perfis for update to authenticated using (public.sou_admin() or id = auth.uid()) with check (public.sou_admin() or id = auth.uid());
create policy perfis_apagar on public.perfis for delete to authenticated using (public.sou_admin() and id <> auth.uid());

create policy config_ver    on public.config for select to authenticated using (public.sou_activo());
create policy config_admin  on public.config for update to authenticated using (public.sou_admin()) with check (public.sou_admin());

create policy cli_ver       on public.clientes for select to authenticated using (public.sou_activo());
create policy cli_criar     on public.clientes for insert to authenticated with check (public.posso_editar());
create policy cli_editar    on public.clientes for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy cli_apagar    on public.clientes for delete to authenticated using (public.sou_admin());

create policy art_ver       on public.artigos for select to authenticated using (public.sou_activo());
create policy art_criar     on public.artigos for insert to authenticated with check (public.posso_editar());
create policy art_editar    on public.artigos for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy art_apagar    on public.artigos for delete to authenticated using (public.sou_admin());

create policy doc_ver       on public.documentos for select to authenticated using (public.sou_activo());
create policy doc_apagar    on public.documentos for delete to authenticated using (public.posso_editar() and estado = 'rascunho');
create policy lin_ver       on public.documento_linhas for select to authenticated using (public.sou_activo());

create policy num_ver       on public.numeracao for select to authenticated using (public.sou_activo());

create policy av_ver        on public.avencas for select to authenticated using (public.sou_activo());
create policy av_criar      on public.avencas for insert to authenticated with check (public.posso_editar());
create policy av_editar     on public.avencas for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy av_apagar     on public.avencas for delete to authenticated using (public.sou_admin());

create policy aud_ver       on public.auditoria for select to authenticated using (public.sou_admin());

-- Contas que já existiam antes deste script: a mais antiga fica Administrador, as outras por aprovar.
insert into public.perfis (id, nome, email, papel, activo)
select u.id, coalesce(nullif(u.raw_user_meta_data->>'nome',''), split_part(coalesce(u.email,''),'@',1)), coalesce(u.email,''),
       case when not exists (select 1 from public.perfis) and u.id = (select id from auth.users order by created_at limit 1)
            then 'Administrador' else 'Facturação' end,
       not exists (select 1 from public.perfis) and u.id = (select id from auth.users order by created_at limit 1)
from auth.users u
where not exists (select 1 from public.perfis p where p.id = u.id)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
--  Dados iniciais (só na primeira instalação)
-- ---------------------------------------------------------------------
update public.config set dados = jsonb_build_object(
  'nome','ECOAI SOLUTIONS, SU, SA', 'nuit','', 'nuel','105039425',
  'morada','Bairro de Jogo, Vila de Morrumbene', 'cidade','Morrumbene, Inhambane — Moçambique',
  'tel','+258 84 381 3137', 'email','ecoaisolutionssusa@gmail.com', 'site','',
  'ivaPadrao',16, 'validadeDias',30, 'prazoDias',15, 'sessaoMin',30,
  'cambios', jsonb_build_object('USD',64,'EUR',70,'ZAR',3.5),
  'bancos', jsonb_build_array(
     jsonb_build_object('banco','FNB','titular','ECOAI SOLUTIONS, SU, SA','conta','4592529510001','nib','0014 0000 45925295101 92'),
     jsonb_build_object('banco','BCI','titular','ECOAI SOLUTIONS','conta','31686757310001','nib','0008 0000 16867573101 28')),
  'termosCT','Proposta válida até à data indicada. Aos preços acresce o IVA à taxa legal, quando aplicável. O trabalho inicia após aceitação por escrito e pagamento do adiantamento acordado.',
  'termosPF','Este documento não serve de factura. A factura definitiva é emitida após confirmação do pagamento.',
  'termosFT','Pagamento por transferência ou depósito para uma das contas indicadas, com o número da factura na descrição.',
  'rodape','Obrigado pela preferência. ECOAI SOLUTIONS — tecnologia feita em Inhambane para todo Moçambique.')
where id = 1 and dados = '{}'::jsonb;

insert into public.artigos (codigo, nome, descricao, categoria, tipo, unidade, preco, iva)
select * from (values
  ('SW-01','Desenvolvimento de software à medida','Análise, desenvolvimento, testes e entrega','Software','Serviço','projecto',0::numeric,16::numeric),
  ('SW-02','Desenvolvimento de site institucional','Design, desenvolvimento e publicação','Software','Serviço','projecto',0,16),
  ('SW-03','Manutenção e suporte de sistemas','Correcções, actualizações e apoio técnico','Software','Serviço','mês',0,16),
  ('SW-04','Alojamento e domínio','Alojamento web anual e gestão de domínio','Software','Serviço','ano',0,16),
  ('RD-01','Instalação e configuração de redes','Cablagem, equipamento activo e configuração','Redes e suporte','Serviço','serviço',0,16),
  ('RD-02','Suporte informático','Assistência técnica a computadores e equipamentos','Redes e suporte','Serviço','hora',0,16),
  ('DT-01','Análise de dados e relatórios','Tratamento de dados, dashboards e relatórios','Dados e IA','Serviço','projecto',0,16),
  ('DT-02','Soluções de Inteligência Artificial','Consultoria e desenvolvimento de soluções de IA','Dados e IA','Serviço','projecto',0,16),
  ('FM-01','Curso de Programação em C++','Formação presencial','Formação','Serviço','formando',600,16),
  ('FM-02','Formação em informática','Formação à medida para equipas','Formação','Serviço','formando',0,16),
  ('CS-01','Consultoria em tecnologia','Consultoria e acompanhamento técnico','Consultoria','Serviço','hora',0,16)
) as v(codigo,nome,descricao,categoria,tipo,unidade,preco,iva)
where not exists (select 1 from public.artigos);

-- ---------------------------------------------------------------------
--  Tempo real
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['perfis','config','clientes','artigos','documentos','documento_linhas','avencas','numeracao'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
