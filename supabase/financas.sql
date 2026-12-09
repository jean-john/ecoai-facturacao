-- =====================================================================
--  ECOAI SOLUTIONS, SU, SA — Módulo FINANÇAS · versão 2 (comprovativos de pagamento OP)
--
--  Contas (banco, caixa, M-Pesa…), entradas e saídas com o documento de suporte,
--  Comprovativo Interno de Despesa (CID) para o que não tem factura,
--  importação de extractos bancários e conciliação, obrigações fiscais e do INSS,
--  pessoal e salários, e a lista de regularização da empresa.
--
--  Como usar: corra PRIMEIRO o schema.sql (facturação) e DEPOIS este ficheiro.
--  Supabase → SQL Editor → New query → colar tudo → Run.
--  Pode correr de novo sempre que houver versão nova: não apaga dados.
-- =====================================================================

-- ---------------------------------------------------------------------
--  Tabelas
-- ---------------------------------------------------------------------

-- Contas onde o dinheiro está: bancos, caixa (numerário), carteiras móveis
create table if not exists public.fin_contas (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (length(trim(nome)) > 1),
  tipo           text not null default 'Banco' check (tipo in ('Banco','Caixa','Carteira móvel','Outra')),
  banco          text not null default '',
  numero         text not null default '',
  nib            text not null default '',
  moeda          text not null default 'MZN' check (moeda in ('MZN','USD','EUR','ZAR')),
  saldo_inicial  numeric(14,2) not null default 0,
  data_inicial   date not null default ((now() at time zone 'Africa/Maputo')::date),
  metodos        text[] not null default '{}',     -- métodos de pagamento dos recibos que caem nesta conta
  padrao         boolean not null default false,  -- conta usada quando o método não corresponde a nenhuma
  activa         boolean not null default true,
  notas          text not null default '',
  criado         timestamptz not null default now()
);

-- Plano de categorias (simples, pensado para o contabilista)
create table if not exists public.fin_categorias (
  id         uuid primary key default gen_random_uuid(),
  codigo     text not null default '',
  nome       text not null check (length(trim(nome)) > 1),
  tipo       text not null check (tipo in ('entrada','saida')),
  grupo      text not null default 'Outros',
  resultado  boolean not null default true,       -- conta para o resultado (custo/proveito)? Capital, empréstimos, IVA… não.
  aceite     text not null default 'sim' check (aceite in ('sim','limitado','nao')),  -- aceite como custo fiscal (IRPC)
  activa     boolean not null default true,
  ordem      int not null default 0,
  criado     timestamptz not null default now()
);

-- Movimentos: tudo o que entra e sai
--   suporte: fiscal   = factura, factura-recibo, VD, recibo ou guia oficial com NUIT do emitente
--            bancario = só o extracto ou comprovativo do banco / M-Pesa (comissões, juros…)
--            interno  = sem factura possível → Comprovativo Interno de Despesa (CID) numerado e assinado
--            proprio  = documento emitido pela ECOAI (recibo, factura-recibo) — criado automaticamente
--            pendente = ainda falta o documento
create table if not exists public.fin_movimentos (
  id                uuid primary key default gen_random_uuid(),
  tipo              text not null check (tipo in ('entrada','saida','transferencia')),
  data              date not null,
  conta_id          uuid references public.fin_contas(id) on delete restrict,
  conta_destino_id  uuid references public.fin_contas(id) on delete restrict,
  valor             numeric(14,2) not null check (valor > 0),
  valor_destino     numeric(14,2) check (valor_destino is null or valor_destino > 0),
  cambio            numeric(14,4) not null default 1 check (cambio > 0),   -- 1 unidade da moeda da conta = x MT
  categoria_id      uuid references public.fin_categorias(id) on delete set null,
  descricao         text not null default '',
  entidade          text not null default '',      -- fornecedor, cliente, pessoa
  entidade_nuit     text not null default '',
  suporte           text not null default 'pendente' check (suporte in ('fiscal','bancario','interno','proprio','pendente')),
  doc_numero        text not null default '',      -- n.º da factura/recibo/guia do fornecedor
  doc_data          date,
  iva               numeric(14,2) not null default 0 check (iva >= 0),   -- IVA incluído no valor e dedutível (só com suporte fiscal)
  documento_id      uuid unique references public.documentos(id) on delete restrict,  -- recibo/factura-recibo da facturação
  obrigacao_id      uuid,
  -- Comprovativo Interno de Despesa
  cid_numero        text unique,
  cid_ano           int,
  cid_seq           int,
  cid_nome          text not null default '',      -- quem recebeu o dinheiro
  cid_bi            text not null default '',
  cid_contacto      text not null default '',
  cid_local         text not null default '',
  cid_motivo        text not null default '',      -- porque não há factura
  anexos            jsonb not null default '[]'::jsonb,
  estado            text not null default 'activo' check (estado in ('activo','anulado')),
  motivo_anulacao   text not null default '',
  anulado_em        timestamptz,
  anulado_por       uuid,
  notas             text not null default '',
  por               uuid default auth.uid(),
  criado            timestamptz not null default now(),
  check (tipo <> 'transferencia' or (conta_id is not null and conta_destino_id is not null and conta_id <> conta_destino_id)),
  check (iva <= valor)
);
create index if not exists fin_mov_data  on public.fin_movimentos(data);
create index if not exists fin_mov_conta on public.fin_movimentos(conta_id);
-- versão 2: Comprovativo de pagamento (OP), emitido pela ECOAI para qualquer saída
alter table public.fin_movimentos add column if not exists op_numero text unique;
alter table public.fin_movimentos add column if not exists op_ano int;
alter table public.fin_movimentos add column if not exists op_seq int;
alter table public.fin_movimentos add column if not exists op_emitido timestamptz;

-- Linhas de extractos bancários importados (para conciliar com os movimentos)
create table if not exists public.fin_extracto (
  id            uuid primary key default gen_random_uuid(),
  conta_id      uuid not null references public.fin_contas(id) on delete cascade,
  data          date not null,
  descricao     text not null default '',
  valor         numeric(14,2) not null check (valor <> 0),   -- positivo = entrada, negativo = saída
  saldo         numeric(14,2),
  referencia    text not null default '',
  hash          text not null,
  lote          uuid,
  movimento_id  uuid references public.fin_movimentos(id) on delete set null,
  ignorado      boolean not null default false,
  por           uuid default auth.uid(),
  criado        timestamptz not null default now(),
  unique (conta_id, hash)
);
create index if not exists fin_ext_conta on public.fin_extracto(conta_id, data);

-- Obrigações fiscais e do INSS (calendário, o que se apurou, o que se pagou)
create table if not exists public.fin_obrigacoes (
  id               uuid primary key default gen_random_uuid(),
  tipo             text not null,      -- IVA, IRPS, INSS, RET, ISPC, M22, M20, PC1..PC3, PEC1..PEC3, OUTRA
  nome             text not null,
  periodo          text not null,      -- 2026-11 · 2026-T3 · 2026
  ano              int  not null,
  prazo            date not null,
  valor_previsto   numeric(14,2) not null default 0,
  valor_pago       numeric(14,2) not null default 0,
  estado           text not null default 'pendente' check (estado in ('pendente','submetida','paga','dispensada')),
  data_submissao   date,
  data_pagamento   date,
  guia             text not null default '',
  movimento_id     uuid references public.fin_movimentos(id) on delete set null,
  anexos           jsonb not null default '[]'::jsonb,
  notas            text not null default '',
  criado           timestamptz not null default now(),
  unique (tipo, periodo)
);

-- Pessoal (só administradores vêem)
create table if not exists public.fin_pessoal (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null check (length(trim(nome)) > 1),
  cargo          text not null default '',
  bi             text not null default '',
  nuit           text not null default '',
  inss_numero    text not null default '',
  tel            text not null default '',
  conta          text not null default '',      -- NIB ou n.º M-Pesa para o salário
  data_admissao  date,
  data_saida     date,
  salario_base   numeric(14,2) not null default 0 check (salario_base >= 0),
  subsidios      numeric(14,2) not null default 0 check (subsidios >= 0),
  activo         boolean not null default true,
  notas          text not null default '',
  criado         timestamptz not null default now()
);

-- Folha de salários (uma linha por pessoa e por mês)
create table if not exists public.fin_salarios (
  id            uuid primary key default gen_random_uuid(),
  mes           text not null check (mes ~ '^[0-9]{4}-[0-9]{2}$'),
  pessoa_id     uuid not null references public.fin_pessoal(id) on delete restrict,
  bruto         numeric(14,2) not null default 0 check (bruto >= 0),
  inss_trab     numeric(14,2) not null default 0 check (inss_trab >= 0),   -- 3 % descontado ao trabalhador
  inss_emp      numeric(14,2) not null default 0 check (inss_emp >= 0),    -- 4 % a cargo da empresa
  irps          numeric(14,2) not null default 0 check (irps >= 0),        -- retido conforme a tabela da AT
  outros_desc   numeric(14,2) not null default 0 check (outros_desc >= 0),
  liquido       numeric(14,2) not null default 0,
  movimento_id  uuid references public.fin_movimentos(id) on delete set null,
  notas         text not null default '',
  criado        timestamptz not null default now(),
  unique (mes, pessoa_id)
);

-- Lista de regularização da empresa (passos a cumprir junto da AT, INSS, banco…)
create table if not exists public.fin_tarefas (
  id        uuid primary key default gen_random_uuid(),
  ordem     int not null default 0,
  grupo     text not null default '',
  titulo    text not null,
  detalhe   text not null default '',
  feito     boolean not null default false,
  feito_em  date,
  notas     text not null default '',
  criado    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
--  Regras dos movimentos
-- ---------------------------------------------------------------------

-- Conta para onde vai um recibo, pelo método de pagamento
create or replace function public.fin_conta_para(p_metodo text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.fin_contas
   where activa and (p_metodo = any(metodos) or padrao)
   order by (p_metodo = any(metodos)) desc, criado
   limit 1
$$;

-- Antes de gravar: validações, numeração do CID e protecção do que já tem número
create or replace function public.fin_mov_antes() returns trigger
language plpgsql security definer set search_path = public as $$
declare a int; n int; ct public.fin_categorias;
begin
  if tg_op = 'DELETE' then
    if coalesce(old.cid_numero, old.op_numero) is not null then raise exception 'O comprovativo % já tem número: não se apaga, anula-se com o motivo.', coalesce(old.cid_numero, old.op_numero); end if;
    if old.documento_id is not null then raise exception 'Este movimento vem de um recibo da facturação. Anule o recibo na facturação.'; end if;
    if old.obrigacao_id is not null or exists (select 1 from public.fin_salarios where movimento_id = old.id) then
      raise exception 'Este movimento é o pagamento de uma obrigação ou de salários: anule-o com o motivo em vez de o apagar.';
    end if;
    return old;
  end if;

  if new.data > public.hoje() then raise exception 'A data do movimento não pode ser futura.'; end if;
  if tg_op = 'INSERT' and coalesce(current_setting('fin.sync', true),'') <> '1' then new.op_numero := null; new.op_ano := null; new.op_seq := null; new.op_emitido := null; end if;
  if new.tipo = 'transferencia' then
    new.categoria_id := null; new.suporte := case when new.suporte = 'proprio' then 'bancario' else new.suporte end;
  else
    new.conta_destino_id := null; new.valor_destino := null;
    if new.categoria_id is not null then
      select * into ct from public.fin_categorias where id = new.categoria_id;
      if ct.tipo is distinct from new.tipo then raise exception 'A categoria "%" não é de %.', ct.nome, case new.tipo when 'entrada' then 'entradas' else 'saídas' end; end if;
    end if;
  end if;
  if new.suporte <> 'fiscal' then new.iva := 0; end if;
  if new.suporte = 'proprio' and new.documento_id is null and coalesce(current_setting('fin.sync', true),'') <> '1' then
    new.suporte := 'fiscal';
  end if;
  new.entidade_nuit := trim(new.entidade_nuit);

  if tg_op = 'UPDATE' then
    if old.estado = 'anulado' then raise exception 'Um movimento anulado não se altera.'; end if;
    -- Movimento criado por um recibo: só se mudam a conta, a categoria, as notas e os anexos
    if old.documento_id is not null and coalesce(current_setting('fin.sync', true),'') <> '1'
       and (new.tipo, new.data, new.valor, new.cambio, new.documento_id, new.entidade, new.doc_numero, new.estado)
           is distinct from (old.tipo, old.data, old.valor, old.cambio, old.documento_id, old.entidade, old.doc_numero, old.estado) then
      raise exception 'Este movimento vem do recibo %. Para o corrigir, anule o recibo na facturação.', old.doc_numero;
    end if;
    -- O número do comprovativo de pagamento só é dado pela função fin_emitir_op
    if new.op_numero is distinct from old.op_numero and coalesce(current_setting('fin.sync', true),'') <> '1' then
      raise exception 'O número do comprovativo de pagamento não se altera.';
    end if;
    if old.op_numero is not null and new.estado = 'activo'
       and (new.tipo, new.data, new.valor, new.conta_id, new.entidade) is distinct from (old.tipo, old.data, old.valor, old.conta_id, old.entidade) then
      raise exception 'O comprovativo de pagamento % já foi emitido: data, valor, conta e beneficiário não se alteram. Anule o movimento e registe-o de novo.', old.op_numero;
    end if;
    -- CID emitido: o essencial fica fixo
    if old.cid_numero is not null and new.estado = 'activo'
       and (new.tipo, new.data, new.valor, new.conta_id, new.descricao, new.cid_nome, new.cid_bi, new.cid_motivo, new.suporte, new.cid_numero)
           is distinct from (old.tipo, old.data, old.valor, old.conta_id, old.descricao, old.cid_nome, old.cid_bi, old.cid_motivo, old.suporte, old.cid_numero) then
      raise exception 'O comprovativo % já foi emitido: data, valor, conta, descrição e quem recebeu não se alteram. Anule-o e crie outro.', old.cid_numero;
    end if;
    if new.estado = 'anulado' and old.estado = 'activo' then
      if not public.sou_admin() and coalesce(current_setting('fin.sync', true),'') <> '1' then raise exception 'Só um administrador anula movimentos.'; end if;
      if length(trim(new.motivo_anulacao)) < 5 then raise exception 'Escreva o motivo da anulação.'; end if;
      new.anulado_em := now(); new.anulado_por := auth.uid();
      return new;
    end if;
  end if;

  -- Comprovativo Interno de Despesa: numerado na primeira gravação (série CID, por ano, sem saltos)
  if new.suporte = 'interno' and new.estado = 'activo' and new.cid_numero is null then
    if new.tipo <> 'saida' then raise exception 'O comprovativo interno só serve para saídas (despesas).'; end if;
    if length(trim(new.cid_nome)) < 3 then raise exception 'Indique quem recebeu o dinheiro (nome completo).'; end if;
    if length(trim(new.cid_motivo)) < 5 then raise exception 'Explique porque não há factura (ex.: vendedor informal sem NUIT).'; end if;
    if length(trim(new.descricao)) < 3 then raise exception 'Descreva a despesa.'; end if;
    a := extract(year from new.data)::int;
    insert into public.numeracao (tipo, ano, ultimo) values ('CID', a, 0) on conflict do nothing;
    update public.numeracao set ultimo = ultimo + 1 where tipo = 'CID' and ano = a returning ultimo into n;
    new.cid_ano := a; new.cid_seq := n; new.cid_numero := 'CID ' || a || '/' || lpad(n::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists fin_mov_regras on public.fin_movimentos;
create trigger fin_mov_regras before insert or update or delete on public.fin_movimentos
  for each row execute function public.fin_mov_antes();

-- Anular um movimento (só administradores, com motivo). Desliga-o do extracto e das obrigações.
create or replace function public.fin_anular_movimento(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin() then raise exception 'Só um administrador anula movimentos.'; end if;
  update public.fin_movimentos set estado = 'anulado', motivo_anulacao = trim(coalesce(p_motivo,'')) where id = p_id and estado = 'activo';
  if not found then raise exception 'Movimento não encontrado ou já anulado.'; end if;
  update public.fin_extracto set movimento_id = null where movimento_id = p_id;
  update public.fin_obrigacoes set movimento_id = null, valor_pago = 0, data_pagamento = null,
         estado = case when estado = 'paga' then (case when data_submissao is not null then 'submetida' else 'pendente' end) else estado end
   where movimento_id = p_id;
  update public.fin_salarios set movimento_id = null where movimento_id = p_id;
end $$;

-- ---------------------------------------------------------------------
--  Ligação à facturação: cada recibo (RC) e factura-recibo (FR) emitidos
--  entram sozinhos como entrada de dinheiro; se forem anulados, o movimento também.
-- ---------------------------------------------------------------------
create or replace function public.fin_valor_doc(d public.documentos, c public.fin_contas) returns numeric
language sql immutable as $$
  select round(case when d.tipo = 'FR' then d.total - d.retencao else d.total end
               * case when c.moeda = d.moeda then 1 else d.cambio end, 2)
$$;

create or replace function public.fin_doc_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.fin_contas; cat uuid;
begin
  if new.tipo not in ('RC','FR') then return null; end if;
  perform set_config('fin.sync', '1', true);
  if new.estado = 'emitido' and (tg_op = 'INSERT' or old.estado is distinct from 'emitido')
     and not exists (select 1 from public.fin_movimentos where documento_id = new.id) then
    select * into c from public.fin_contas where id = public.fin_conta_para(new.metodo);
    select id into cat from public.fin_categorias where codigo = 'E01' limit 1;
    insert into public.fin_movimentos (tipo, data, conta_id, valor, cambio, categoria_id, descricao, entidade, entidade_nuit,
                                       suporte, doc_numero, doc_data, documento_id, notas, por)
    values ('entrada', least(new.data, public.hoje()), c.id,
            public.fin_valor_doc(new, c),
            case when c.id is null or c.moeda = 'MZN' then 1 when c.moeda = new.moeda then new.cambio else 1 end,
            cat,
            case new.tipo when 'RC' then 'Recibo ' else 'Factura-recibo ' end || new.numero || ' — ' || coalesce(new.cli->>'nome',''),
            coalesce(new.cli->>'nome',''), coalesce(new.cli->>'nuit',''),
            'proprio', new.numero, new.data, new.id,
            trim(coalesce(new.metodo,'') || case when new.pagamento_ref <> '' then ' · ref. ' || new.pagamento_ref else '' end),
            new.por);
  elsif new.estado = 'anulado' and tg_op = 'UPDATE' and old.estado = 'emitido' then
    update public.fin_movimentos set estado = 'anulado', motivo_anulacao = 'Documento anulado na facturação: ' || coalesce(new.motivo_anulacao,'')
     where documento_id = new.id and estado = 'activo';
    update public.fin_extracto set movimento_id = null
     where movimento_id in (select id from public.fin_movimentos where documento_id = new.id);
  end if;
  perform set_config('fin.sync', '', true);
  return null;
end $$;
drop trigger if exists fin_documentos on public.documentos;
create trigger fin_documentos after insert or update of estado on public.documentos
  for each row execute function public.fin_doc_sync();

-- Recibos emitidos antes de instalar este módulo (ou sem conta na altura): criar os movimentos que faltam
create or replace function public.fin_importar_recibos() returns int
language plpgsql security definer set search_path = public as $$
declare d public.documentos; n int := 0; c public.fin_contas; cat uuid;
begin
  if not public.posso_editar() and auth.uid() is not null then raise exception 'Sem permissão.'; end if;
  perform set_config('fin.sync', '1', true);
  select id into cat from public.fin_categorias where codigo = 'E01' limit 1;
  for d in select * from public.documentos x where x.tipo in ('RC','FR') and x.estado = 'emitido'
             and not exists (select 1 from public.fin_movimentos m where m.documento_id = x.id) order by x.data loop
    select * into c from public.fin_contas where id = public.fin_conta_para(d.metodo);
    insert into public.fin_movimentos (tipo, data, conta_id, valor, cambio, categoria_id, descricao, entidade, entidade_nuit,
                                       suporte, doc_numero, doc_data, documento_id, notas, por)
    values ('entrada', d.data, c.id, public.fin_valor_doc(d, c),
            case when c.id is null or c.moeda = 'MZN' then 1 when c.moeda = d.moeda then d.cambio else 1 end, cat,
            case d.tipo when 'RC' then 'Recibo ' else 'Factura-recibo ' end || d.numero || ' — ' || coalesce(d.cli->>'nome',''),
            coalesce(d.cli->>'nome',''), coalesce(d.cli->>'nuit',''), 'proprio', d.numero, d.data, d.id,
            trim(coalesce(d.metodo,'') || case when d.pagamento_ref <> '' then ' · ref. ' || d.pagamento_ref else '' end), d.por);
    n := n + 1;
  end loop;
  -- recibos que entraram sem conta (ainda não havia contas): atribuir agora
  update public.fin_movimentos m set conta_id = public.fin_conta_para(d2.metodo)
    from public.documentos d2
   where m.documento_id = d2.id and m.conta_id is null and m.estado = 'activo' and public.fin_conta_para(d2.metodo) is not null;
  perform set_config('fin.sync', '', true);
  return n;
end $$;

-- ---------------------------------------------------------------------
--  Extractos bancários: importar linhas (as repetidas são ignoradas) e ligar
-- ---------------------------------------------------------------------
create or replace function public.fin_importar_extracto(p_conta uuid, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l jsonb; n int := 0; dup int := 0; lt uuid := gen_random_uuid(); v numeric; dt date;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  if not exists (select 1 from public.fin_contas where id = p_conta) then raise exception 'Escolha a conta.'; end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then raise exception 'Não há linhas para importar.'; end if;
  if jsonb_array_length(p_linhas) > 5000 then raise exception 'Máximo de 5000 linhas por importação.'; end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    v := round(nullif(l->>'valor','')::numeric, 2); dt := nullif(l->>'data','')::date;
    if v is null or v = 0 or dt is null or coalesce(l->>'hash','') = '' then continue; end if;
    insert into public.fin_extracto (conta_id, data, descricao, valor, saldo, referencia, hash, lote)
    values (p_conta, dt, left(coalesce(l->>'descricao',''), 500), v, round(nullif(l->>'saldo','')::numeric, 2),
            left(coalesce(l->>'referencia',''), 100), l->>'hash', lt)
    on conflict (conta_id, hash) do nothing;
    if found then n := n + 1; else dup := dup + 1; end if;
  end loop;
  return jsonb_build_object('importadas', n, 'repetidas', dup, 'lote', lt);
end $$;

create or replace function public.fin_ligar_extracto(p_linha uuid, p_mov uuid) returns void
language plpgsql security definer set search_path = public as $$
declare e public.fin_extracto; m public.fin_movimentos;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  select * into e from public.fin_extracto where id = p_linha for update;
  if e.id is null then raise exception 'Linha do extracto não encontrada.'; end if;
  if p_mov is null then update public.fin_extracto set movimento_id = null where id = p_linha; return; end if;
  select * into m from public.fin_movimentos where id = p_mov;
  if m.id is null or m.estado <> 'activo' then raise exception 'Movimento não encontrado ou anulado.'; end if;
  if not (m.conta_id = e.conta_id and ((e.valor > 0 and m.tipo = 'entrada') or (e.valor < 0 and m.tipo = 'saida') or (e.valor < 0 and m.tipo = 'transferencia')))
     and not (m.tipo = 'transferencia' and m.conta_destino_id = e.conta_id and e.valor > 0) then
    raise exception 'O movimento não é desta conta ou não tem o mesmo sentido (entrada/saída).';
  end if;
  if exists (select 1 from public.fin_extracto where movimento_id = p_mov and id <> p_linha and conta_id = e.conta_id) then
    raise exception 'Este movimento já está ligado a outra linha do extracto.';
  end if;
  update public.fin_extracto set movimento_id = p_mov, ignorado = false where id = p_linha;
end $$;

-- ---------------------------------------------------------------------
--  Calendário de obrigações fiscais e do INSS
--  Regras de prazos (2026): IVA até ao último dia do mês seguinte (dia 15 se sem
--  imposto a pagar), IRPS e retenções (Modelo 19 / 39) até dia 20, INSS até dia 10,
--  Modelo 22 até 31 de Maio, Modelo 20 até 30 de Junho, pagamentos por conta em
--  Maio/Julho/Setembro, pagamentos especiais por conta em Junho/Agosto/Outubro,
--  ISPC por trimestre (Abril, Julho, Outubro, Janeiro). Confirme com o contabilista.
-- ---------------------------------------------------------------------
create or replace function public.fin_fim_mes(d date) returns date
language sql immutable as $$ select (date_trunc('month', d) + interval '1 month - 1 day')::date $$;

create or replace function public.fin_gerar_obrigacoes(p_ano int) returns int
language plpgsql security definer set search_path = public as $$
declare cfg jsonb; reg text; trab boolean; ret boolean; ini date; m int; d0 date; per text; n int := 0; k int; q int;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  if p_ano < 2015 or p_ano > extract(year from public.hoje())::int + 1 then raise exception 'Ano inválido.'; end if;
  select coalesce(dados->'fin','{}'::jsonb) into cfg from public.config where id = 1;
  reg  := coalesce(nullif(cfg->>'regime',''), 'geral');
  trab := coalesce((cfg->>'temTrabalhadores')::boolean, false);
  ret  := coalesce((cfg->>'retemTerceiros')::boolean, false);
  ini  := coalesce(nullif(cfg->>'inicio','')::date, make_date(p_ano,1,1));
  if p_ano < extract(year from ini)::int then return 0; end if;

  for m in 1..12 loop
    d0 := make_date(p_ano, m, 1);
    if d0 < date_trunc('month', ini)::date then continue; end if;
    per := to_char(d0, 'YYYY-MM');
    if reg = 'geral' then
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas)
      values ('IVA', 'IVA — declaração periódica (Modelo A)', per, p_ano, public.fin_fim_mes((d0 + interval '1 month')::date),
              'Com IVA a pagar: declarar e pagar até ao último dia do mês seguinte. Sem movimento ou a crédito: até dia 15.')
      on conflict (tipo, periodo) do nothing; if found then n := n + 1; end if;
    end if;
    if trab then
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas)
      values ('INSS', 'INSS — folha de remunerações e contribuições (7 %)', per, p_ano, (d0 + interval '1 month 9 days')::date,
              '4 % a cargo da empresa + 3 % descontados ao trabalhador.')
      on conflict (tipo, periodo) do nothing; if found then n := n + 1; end if;
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo)
      values ('IRPS', 'IRPS retido aos trabalhadores (Modelo 19)', per, p_ano, (d0 + interval '1 month 19 days')::date)
      on conflict (tipo, periodo) do nothing; if found then n := n + 1; end if;
    end if;
    if ret then
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas)
      values ('RET', 'Retenções na fonte a terceiros (Modelo 39 / Modelo 19)', per, p_ano, (d0 + interval '1 month 19 days')::date,
              'Só nos meses em que a ECOAI reteve imposto ao pagar a fornecedores ou prestadores.')
      on conflict (tipo, periodo) do nothing; if found then n := n + 1; end if;
    end if;
  end loop;

  if reg = 'ispc' then
    for q in 1..4 loop
      d0 := make_date(p_ano, q*3, 1);
      if public.fin_fim_mes(d0) < ini then continue; end if;
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas)
      values ('ISPC', 'ISPC — declaração e pagamento do ' || q || '.º trimestre', p_ano || '-T' || q, p_ano,
              public.fin_fim_mes((d0 + interval '1 month')::date),
              'Taxa conforme a actividade (Lei 9/2025). Se o imposto do trimestre for inferior a 500 MT, entrega-se a declaração sem pagamento.')
      on conflict (tipo, periodo) do nothing; if found then n := n + 1; end if;
    end loop;
  else
    insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas) values
      ('M22', 'IRPC — declaração anual (Modelo 22) e pagamento final de ' || p_ano, p_ano::text, p_ano, make_date(p_ano+1,5,31),
       'Rendimentos do ano ' || p_ano || '. Exige contabilidade organizada.'),
      ('M20', 'Declaração anual de informação contabilística e fiscal (Modelo 20) de ' || p_ano, p_ano::text, p_ano, make_date(p_ano+1,6,30), '')
    on conflict (tipo, periodo) do nothing; get diagnostics k = row_count; n := n + k;
    if p_ano > extract(year from ini)::int then
      insert into public.fin_obrigacoes (tipo, nome, periodo, ano, prazo, notas) values
        ('PC1', 'IRPC — 1.º pagamento por conta', p_ano::text, p_ano, make_date(p_ano,5,31), '80 % do IRPC do ano anterior, menos retenções, em 3 partes. Se não houve IRPC no ano anterior, marque como dispensada.'),
        ('PC2', 'IRPC — 2.º pagamento por conta', p_ano::text, p_ano, make_date(p_ano,7,31), ''),
        ('PC3', 'IRPC — 3.º pagamento por conta', p_ano::text, p_ano, make_date(p_ano,9,30), ''),
        ('PEC1', 'IRPC — 1.º pagamento especial por conta', p_ano::text, p_ano, make_date(p_ano,6,30), '0,5 % do volume de negócios do ano anterior (mínimo 30 000 e máximo 100 000 MT por ano), menos o pagamento por conta. Confirme com o contabilista se a ECOAI está dispensada.'),
        ('PEC2', 'IRPC — 2.º pagamento especial por conta', p_ano::text, p_ano, make_date(p_ano,8,31), ''),
        ('PEC3', 'IRPC — 3.º pagamento especial por conta', p_ano::text, p_ano, make_date(p_ano,10,31), '')
      on conflict (tipo, periodo) do nothing; get diagnostics k = row_count; n := n + k;
    end if;
  end if;
  return n;
end $$;

-- Registar o pagamento de uma obrigação: cria a saída e liga-a
create or replace function public.fin_pagar_obrigacao(p_id uuid, p_conta uuid, p_valor numeric, p_data date, p_guia text) returns uuid
language plpgsql security definer set search_path = public as $$
declare o public.fin_obrigacoes; cat uuid; v uuid; cod text;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  select * into o from public.fin_obrigacoes where id = p_id for update;
  if o.id is null then raise exception 'Obrigação não encontrada.'; end if;
  if o.movimento_id is not null and exists (select 1 from public.fin_movimentos where id = o.movimento_id and estado = 'activo') then
    raise exception 'Esta obrigação já tem um pagamento registado. Anule esse movimento primeiro.';
  end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Indique o valor pago.'; end if;
  if p_conta is null then raise exception 'Escolha a conta de onde saiu o dinheiro.'; end if;
  cod := case when o.tipo = 'IVA' then 'S41' when o.tipo = 'INSS' then 'S02' when o.tipo = 'IRPS' then 'S03'
              when o.tipo = 'RET' then 'S43' when o.tipo in ('ISPC','M22','PC1','PC2','PC3','PEC1','PEC2','PEC3') then 'S42' else 'S44' end;
  select id into cat from public.fin_categorias where codigo = cod limit 1;
  insert into public.fin_movimentos (tipo, data, conta_id, valor, categoria_id, descricao, entidade, suporte, doc_numero, doc_data, obrigacao_id)
  values ('saida', coalesce(p_data, public.hoje()), p_conta, round(p_valor,2), cat, o.nome || ' · ' || o.periodo,
          case when o.tipo = 'INSS' then 'INSS' else 'Autoridade Tributária de Moçambique' end,
          'fiscal', trim(coalesce(p_guia,'')), coalesce(p_data, public.hoje()), o.id)
  returning id into v;
  update public.fin_obrigacoes set movimento_id = v, valor_pago = round(p_valor,2), data_pagamento = coalesce(p_data, public.hoje()),
         guia = case when trim(coalesce(p_guia,'')) <> '' then trim(p_guia) else guia end,
         data_submissao = coalesce(data_submissao, coalesce(p_data, public.hoje())), estado = 'paga'
   where id = p_id;
  return v;
end $$;

-- Pagar os salários de um mês: uma saída por pessoa (valor líquido) e liga-as à folha
create or replace function public.fin_pagar_salarios(p_mes text, p_conta uuid, p_data date) returns int
language plpgsql security definer set search_path = public as $$
declare s record; cat uuid; v uuid; n int := 0;
begin
  if not public.sou_admin() then raise exception 'Só um administrador processa salários.'; end if;
  if p_conta is null then raise exception 'Escolha a conta.'; end if;
  select id into cat from public.fin_categorias where codigo = 'S01' limit 1;
  perform set_config('fin.sync', '1', true);
  for s in select x.*, p.nome, p.nuit from public.fin_salarios x join public.fin_pessoal p on p.id = x.pessoa_id
            where x.mes = p_mes and x.liquido > 0
              and (x.movimento_id is null or not exists (select 1 from public.fin_movimentos m where m.id = x.movimento_id and m.estado = 'activo'))
            for update of x loop
    insert into public.fin_movimentos (tipo, data, conta_id, valor, categoria_id, descricao, entidade, entidade_nuit, suporte, notas)
    values ('saida', coalesce(p_data, public.hoje()), p_conta, s.liquido, cat, 'Salário de ' || p_mes || ' — ' || s.nome, s.nome, s.nuit,
            'proprio', 'Suporte: recibo de vencimento (Finanças → Pessoal), assinado pelo trabalhador')
    returning id into v;
    update public.fin_salarios set movimento_id = v where id = s.id;
    n := n + 1;
  end loop;
  perform set_config('fin.sync', '', true);
  return n;
end $$;

-- Emitir o Comprovativo de Pagamento (OP) de uma saída: numeração sequencial por ano, sem saltos
create or replace function public.fin_emitir_op(p_mov uuid) returns text
language plpgsql security definer set search_path = public as $$
declare m public.fin_movimentos; a int; n int; num text;
begin
  if not public.posso_editar() then raise exception 'Sem permissão.'; end if;
  select * into m from public.fin_movimentos where id = p_mov for update;
  if m.id is null then raise exception 'Movimento não encontrado.'; end if;
  if m.op_numero is not null then return m.op_numero; end if;
  if m.estado <> 'activo' then raise exception 'O movimento está anulado.'; end if;
  if m.tipo <> 'saida' then raise exception 'O comprovativo de pagamento só existe para saídas.'; end if;
  if m.conta_id is null then raise exception 'Indique primeiro a conta de onde saiu o dinheiro.'; end if;
  if length(trim(coalesce(nullif(m.entidade,''), m.cid_nome, ''))) < 2 then raise exception 'Indique primeiro a quem se pagou (fornecedor / beneficiário).'; end if;
  a := extract(year from m.data)::int;
  insert into public.numeracao (tipo, ano, ultimo) values ('OP', a, 0) on conflict do nothing;
  update public.numeracao set ultimo = ultimo + 1 where tipo = 'OP' and ano = a returning ultimo into n;
  num := 'OP ' || a || '/' || lpad(n::text, 4, '0');
  perform set_config('fin.sync', '1', true);
  update public.fin_movimentos set op_numero = num, op_ano = a, op_seq = n, op_emitido = now() where id = p_mov;
  perform set_config('fin.sync', '', true);
  return num;
end $$;
grant execute on function public.fin_emitir_op(uuid) to authenticated;

-- Movimento que paga um salário? (usado nas regras de acesso: só administradores os vêem)
create or replace function public.fin_e_salario(p_mov uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.fin_salarios where movimento_id = p_mov)
$$;

-- ---------------------------------------------------------------------
--  Auditoria (usa a mesma função da facturação)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['fin_contas','fin_categorias','fin_movimentos','fin_obrigacoes','fin_pessoal','fin_salarios','fin_tarefas'] loop
    execute format('drop trigger if exists auditoria_%1$s on public.%1$I', t);
    execute format('create trigger auditoria_%1$s after insert or update or delete on public.%1$I for each row execute function public.auditar()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.fin_mov_antes(), public.fin_doc_sync() from public, anon, authenticated;
grant execute on function public.fin_conta_para(text), public.fin_anular_movimento(uuid,text), public.fin_importar_recibos(),
  public.fin_importar_extracto(uuid,jsonb), public.fin_ligar_extracto(uuid,uuid), public.fin_gerar_obrigacoes(int),
  public.fin_pagar_obrigacao(uuid,uuid,numeric,date,text), public.fin_pagar_salarios(text,uuid,date),
  public.fin_fim_mes(date), public.fin_e_salario(uuid), public.fin_valor_doc(public.documentos, public.fin_contas) to authenticated;

grant select, insert, update, delete on public.fin_contas, public.fin_categorias, public.fin_movimentos, public.fin_extracto,
  public.fin_obrigacoes, public.fin_pessoal, public.fin_salarios, public.fin_tarefas to authenticated;
revoke all on public.fin_contas, public.fin_categorias, public.fin_movimentos, public.fin_extracto,
  public.fin_obrigacoes, public.fin_pessoal, public.fin_salarios, public.fin_tarefas from anon;

alter table public.fin_contas      enable row level security;
alter table public.fin_categorias  enable row level security;
alter table public.fin_movimentos  enable row level security;
alter table public.fin_extracto    enable row level security;
alter table public.fin_obrigacoes  enable row level security;
alter table public.fin_pessoal     enable row level security;
alter table public.fin_salarios    enable row level security;
alter table public.fin_tarefas     enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and tablename like 'fin\_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Administrador e Facturação registam; Consulta só vê. Pessoal e salários: só administradores.
create policy fc_ver    on public.fin_contas for select to authenticated using (public.sou_activo());
create policy fc_criar  on public.fin_contas for insert to authenticated with check (public.sou_admin());
create policy fc_editar on public.fin_contas for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy fc_apagar on public.fin_contas for delete to authenticated using (public.sou_admin());

create policy fk_ver    on public.fin_categorias for select to authenticated using (public.sou_activo());
create policy fk_criar  on public.fin_categorias for insert to authenticated with check (public.sou_admin());
create policy fk_editar on public.fin_categorias for update to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy fk_apagar on public.fin_categorias for delete to authenticated using (public.sou_admin());

-- movimentos de salários: só administradores os vêem
create policy fm_ver    on public.fin_movimentos for select to authenticated
  using (public.sou_activo() and (public.sou_admin() or not public.fin_e_salario(id)));
create policy fm_criar  on public.fin_movimentos for insert to authenticated with check (public.posso_editar() and estado = 'activo');
create policy fm_editar on public.fin_movimentos for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy fm_apagar on public.fin_movimentos for delete to authenticated using (public.sou_admin());

create policy fe_ver    on public.fin_extracto for select to authenticated using (public.sou_activo());
create policy fe_editar on public.fin_extracto for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy fe_apagar on public.fin_extracto for delete to authenticated using (public.sou_admin());

create policy fo_ver    on public.fin_obrigacoes for select to authenticated using (public.sou_activo());
create policy fo_criar  on public.fin_obrigacoes for insert to authenticated with check (public.posso_editar());
create policy fo_editar on public.fin_obrigacoes for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy fo_apagar on public.fin_obrigacoes for delete to authenticated using (public.sou_admin());

create policy fp_admin  on public.fin_pessoal  for all to authenticated using (public.sou_admin()) with check (public.sou_admin());
create policy fs_admin  on public.fin_salarios for all to authenticated using (public.sou_admin()) with check (public.sou_admin());

create policy ft_ver    on public.fin_tarefas for select to authenticated using (public.sou_activo());
create policy ft_criar  on public.fin_tarefas for insert to authenticated with check (public.posso_editar());
create policy ft_editar on public.fin_tarefas for update to authenticated using (public.posso_editar()) with check (public.posso_editar());
create policy ft_apagar on public.fin_tarefas for delete to authenticated using (public.sou_admin());

-- ---------------------------------------------------------------------
--  Anexos (fotografias de facturas, guias, comprovativos) — armazenamento privado
-- ---------------------------------------------------------------------
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fin-anexos', 'fin-anexos', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
  on conflict (id) do nothing;
  drop policy if exists fin_anexos_ver on storage.objects;
  drop policy if exists fin_anexos_criar on storage.objects;
  drop policy if exists fin_anexos_apagar on storage.objects;
  create policy fin_anexos_ver    on storage.objects for select to authenticated using (bucket_id = 'fin-anexos' and public.sou_activo());
  create policy fin_anexos_criar  on storage.objects for insert to authenticated with check (bucket_id = 'fin-anexos' and public.posso_editar());
  create policy fin_anexos_apagar on storage.objects for delete to authenticated using (bucket_id = 'fin-anexos' and public.sou_admin());
exception when others then
  raise notice 'Não foi possível preparar o armazenamento de anexos (%). Crie no Supabase → Storage um bucket privado chamado fin-anexos.', sqlerrm;
end $$;

-- ---------------------------------------------------------------------
--  Dados iniciais (só na primeira instalação)
-- ---------------------------------------------------------------------
insert into public.fin_categorias (codigo, nome, tipo, grupo, resultado, aceite, ordem)
select * from (values
  -- Entradas
  ('E01','Recebimentos de clientes (recibos e facturas-recibo)','entrada','Vendas',false,'sim',1),
  ('E02','Subsídios, prémios e donativos (grants)','entrada','Outras receitas',true,'sim',2),
  ('E03','Juros bancários recebidos','entrada','Outras receitas',true,'sim',3),
  ('E04','Outras receitas','entrada','Outras receitas',true,'sim',4),
  ('E05','Entrada de capital do sócio','entrada','Financiamento',false,'sim',5),
  ('E06','Empréstimo do sócio (suprimentos)','entrada','Financiamento',false,'sim',6),
  ('E07','Empréstimo bancário recebido','entrada','Financiamento',false,'sim',7),
  ('E08','Reembolsos (IVA, devoluções)','entrada','Outras receitas',false,'sim',8),
  -- Pessoal
  ('S01','Salários (valor líquido pago)','saida','Pessoal',true,'sim',10),
  ('S02','INSS — contribuições (7 %)','saida','Pessoal',true,'sim',11),
  ('S03','IRPS retido aos trabalhadores (entregue à AT)','saida','Pessoal',true,'sim',12),
  ('S04','Ajudas de custo e subsídios de deslocação','saida','Pessoal',true,'limitado',13),
  ('S05','Formação','saida','Pessoal',true,'sim',14),
  -- Funcionamento
  ('S10','Renda do escritório','saida','Funcionamento',true,'sim',20),
  ('S11','Energia e água','saida','Funcionamento',true,'sim',21),
  ('S12','Comunicações, internet e recargas','saida','Funcionamento',true,'sim',22),
  ('S13','Software, cloud, domínios e alojamento','saida','Funcionamento',true,'sim',23),
  ('S14','Material de escritório e consumíveis','saida','Funcionamento',true,'sim',24),
  ('S15','Manutenção e reparações','saida','Funcionamento',true,'sim',25),
  ('S16','Limpeza, higiene e segurança','saida','Funcionamento',true,'sim',26),
  -- Deslocações
  ('S20','Transporte (chapa, táxi, mototáxi, autocarro)','saida','Deslocações',true,'limitado',30),
  ('S21','Combustível','saida','Deslocações',true,'sim',31),
  ('S22','Alimentação em serviço','saida','Deslocações',true,'limitado',32),
  ('S23','Alojamento em deslocação','saida','Deslocações',true,'sim',33),
  -- Serviços
  ('S30','Serviços de terceiros e subcontratados','saida','Serviços',true,'sim',40),
  ('S31','Contabilidade, jurídico e consultoria','saida','Serviços',true,'sim',41),
  ('S32','Publicidade e marketing','saida','Serviços',true,'sim',42),
  ('S33','Eventos, conferências e inscrições','saida','Serviços',true,'sim',43),
  -- Banco
  ('S35','Comissões e taxas bancárias / M-Pesa','saida','Banco',true,'sim',45),
  ('S36','Imposto de selo cobrado pelo banco','saida','Banco',true,'sim',46),
  -- Impostos e taxas
  ('S41','IVA entregue ao Estado','saida','Impostos',false,'sim',50),
  ('S42','IRPC / ISPC (pagamentos por conta, especiais e final)','saida','Impostos',false,'nao',51),
  ('S43','Retenções na fonte entregues (de fornecedores)','saida','Impostos',true,'sim',52),
  ('S44','Taxas, licenças e emolumentos (alvará, município, registos)','saida','Impostos',true,'sim',53),
  ('S45','Multas e juros de mora','saida','Impostos',true,'nao',54),
  -- Investimento
  ('S50','Equipamento informático (computadores, servidores, redes)','saida','Investimento',false,'sim',60),
  ('S51','Mobiliário e outro equipamento','saida','Investimento',false,'sim',61),
  -- Financiamento
  ('S60','Reembolso de empréstimos','saida','Financiamento',false,'sim',70),
  ('S61','Pagamentos ao sócio (lucros, devolução de suprimentos)','saida','Financiamento',false,'sim',71),
  -- Outras
  ('S90','Despesas pessoais pagas pela empresa (a devolver)','saida','Outros',false,'nao',90),
  ('S99','Outras despesas','saida','Outros',true,'limitado',99)
) as v(codigo,nome,tipo,grupo,resultado,aceite,ordem)
where not exists (select 1 from public.fin_categorias);

insert into public.fin_contas (nome, tipo, banco, numero, nib, moeda, metodos, padrao)
select * from (values
  ('FNB — conta da empresa','Banco','FNB','4592529510001','0014 0000 45925295101 92','MZN',
     array['Transferência bancária','Depósito bancário','Cheque','POS / cartão'], true),
  ('BCI','Banco','BCI','31686757310001','0008 0000 16867573101 28','MZN', array[]::text[], false),
  ('Caixa (numerário)','Caixa','','','','MZN', array['Numerário'], false),
  ('M-Pesa','Carteira móvel','Vodacom M-Pesa','','','MZN', array['M-Pesa'], false),
  ('e-Mola','Carteira móvel','Movitel e-Mola','','','MZN', array['e-Mola'], false)
) as v(nome,tipo,banco,numero,nib,moeda,metodos,padrao)
where not exists (select 1 from public.fin_contas);

insert into public.fin_tarefas (ordem, grupo, titulo, detalhe)
select * from (values
  (1,'1. Autoridade Tributária','Confirmar o NUIT da empresa e pô-lo nas Definições',
     'O NUIT da sociedade costuma ser atribuído no registo (BAÚ / Conservatória). Se não tiver o cartão, peça a 2.ª via na Área Fiscal. Sem NUIT nas facturas, os clientes não podem deduzir o IVA nem aceitar o custo.'),
  (2,'1. Autoridade Tributária','Verificar se foi entregue a Declaração de Início de Actividade (Modelo M/02)',
     'Na Área Fiscal do distrito (Morrumbene) ou da cidade mais próxima (Maxixe / Inhambane). Se não foi entregue, entregue-a já: é a partir dela que a AT sabe em que regime está a ECOAI. Leve: certidão de registo comercial, alvará, BI do administrador, NUIT, contrato ou declaração da morada.'),
  (3,'1. Autoridade Tributária','Decidir o regime com o contabilista: regime geral (IRPC + IVA) ou ISPC',
     'Desde 1 de Janeiro de 2026 os regimes de isenção e simplificado do IVA acabaram: fica-se no regime geral (IVA mensal a 16 % + IRPC a 32 % sobre o lucro, com contabilidade organizada) ou no ISPC (volume de negócios até 4 000 000 MT por ano, imposto sobre o que se factura, declaração trimestral). Nos serviços, o ISPC tem taxas fixas (12 % serviços técnicos, 15 % profissões liberais/consultoria) e as profissões liberais só podem ficar 5 anos. Peça ao contabilista para comparar os dois com os números reais (este sistema dá-os em Finanças → Relatórios).'),
  (4,'1. Autoridade Tributária','Pedir à AT a situação fiscal (certidão de quitação ou lista do que falta)',
     'Mostra que declarações estão em falta desde o início de actividade. Com isso, o contabilista prepara a regularização de uma vez.'),
  (5,'1. Autoridade Tributária','Entregar as declarações em atraso (regularização voluntária)',
     'Em Finanças → Obrigações, gere o calendário de cada ano desde o alvará: aparecem todas as declarações que deviam ter sido entregues. Regularizar por iniciativa própria, antes de qualquer notificação da AT, costuma reduzir as multas. Mesmo meses sem vendas exigem declaração (sem movimento).'),
  (6,'1. Autoridade Tributária','Aderir à e-Declaração da AT',
     'Para submeter e pagar declarações pela internet. O pedido de adesão faz-se na Área Fiscal ou no portal da AT.'),
  (7,'1. Autoridade Tributária','Confirmar se o sistema de facturação precisa de certificação',
     'Ver a nota legal do README. Perguntar na AT ou ao contabilista se a ECOAI tem de usar programa certificado ou comunicar as facturas à AT.'),
  (10,'2. INSS','Inscrever a ECOAI no INSS como contribuinte (entidade empregadora)',
     'Obrigatório a partir do momento em que a empresa paga salários a alguém (incluindo o administrador, se receber remuneração). Na delegação do INSS de Inhambane/Maxixe: certidão de registo, alvará, NUIT, BI do administrador.'),
  (11,'2. INSS','Inscrever cada trabalhador no INSS',
     'Boletim de identificação do trabalhador + BI, no prazo de 15 dias depois da admissão. Ponha o n.º de beneficiário em Finanças → Pessoal.'),
  (12,'2. INSS','Entregar todos os meses a folha de remunerações e pagar 7 % (até dia 10)',
     '4 % da empresa + 3 % descontados no salário. Meses em atraso: entregar as folhas em falta e pedir o pagamento da dívida (de uma vez ou em prestações). Pergunte no INSS se há algum decreto de perdão de multas e juros em vigor.'),
  (20,'3. Contabilidade','Escolher um contabilista certificado (OCAM)',
     'No regime geral as contas anuais (Modelo 22 e Modelo 20) têm de ser feitas com contabilidade organizada. Dê-lhe acesso de Consulta a este sistema e envie, todos os meses, a exportação de Finanças → Relatórios → Pacote do contabilista.'),
  (21,'3. Contabilidade','Separar sempre o dinheiro da empresa do dinheiro pessoal',
     'Tudo o que é da empresa entra e sai pelas contas da empresa (FNB, BCI, caixa, M-Pesa da empresa). Despesa pessoal paga pela empresa regista-se como "a devolver"; dinheiro que o sócio põe na empresa regista-se como entrada de capital ou empréstimo do sócio.'),
  (22,'3. Contabilidade','Registar o saldo inicial de cada conta',
     'Em Finanças → Contas: saldo de cada conta numa data de partida (por exemplo 1 de Janeiro). Depois importe os extractos a partir dessa data.'),
  (23,'3. Contabilidade','Lançar os movimentos desde o início de actividade',
     'Importe os extractos do FNB e do BCI desde a abertura das contas e transforme cada linha num movimento. Para despesas antigas sem factura, use o comprovativo interno (CID).'),
  (30,'4. Documentos no dia-a-dia','Pedir sempre factura com o NUIT da ECOAI',
     'Em lojas, bombas de combustível, hotéis, gráficas, fornecedores de internet: pedir factura ou VD em nome de ECOAI SOLUTIONS, SU, SA com o NUIT. Fotografar logo e anexar ao movimento.'),
  (31,'4. Documentos no dia-a-dia','Quando não há factura possível: Comprovativo Interno (CID)',
     'Chapa, mototáxi, mercado informal, mão-de-obra ocasional: registe a saída com "Sem factura → comprovativo interno", imprima o CID e peça a assinatura de quem recebeu (com o n.º do BI). Prefira pagar por M-Pesa: o próprio SMS/extracto prova o pagamento.'),
  (32,'4. Documentos no dia-a-dia','Emitir sempre recibo ou factura-recibo pelo que se recebe',
     'Cada pagamento de cliente deve ter o seu RC ou FR na facturação. O sistema cria a entrada automaticamente na conta certa.'),
  (40,'5. Banco','Activar o Online Banking empresas do FNB e exportar os extractos',
     'O FNB Moçambique não tem uma API pública. Exporte o extracto em CSV/Excel (ou copie o texto do PDF) e importe em Finanças → Extractos. Pergunte ao gestor de conta pela integração "Host to Host" para empresas, que permitiria a ligação automática no futuro.')
) as v(ordem,grupo,titulo,detalhe)
where not exists (select 1 from public.fin_tarefas);

-- Recibos e facturas-recibo já emitidos entram como movimentos
do $$ begin perform public.fin_importar_recibos(); end $$;

-- ---------------------------------------------------------------------
--  Tempo real
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['fin_contas','fin_categorias','fin_movimentos','fin_extracto','fin_obrigacoes','fin_pessoal','fin_salarios','fin_tarefas'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
