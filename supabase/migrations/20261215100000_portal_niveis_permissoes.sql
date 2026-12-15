-- Administração unificada, etapas 1 e 2 (15/12/2026): o banco dos 5 níveis e as funções da tela nova da central.
-- Proposta aprovada em 13/12 (mockup "Administração unificada do portal"):
--   nível (quanto a pessoa pode fazer) × departamento (em quais módulos) × alcance (quais registros ela altera)
--   + ajustes por pessoa (dar ou tirar uma ação, mudar nível ou alcance), cada um com motivo e prazo opcional
--   + "Responde a" na ficha da pessoa (define o "da equipe").
--
-- Só acrescenta: nada no ar lê estas tabelas ainda. O Projetos Transdata (CS Flow) continua usando
-- public.role_presets / public.user_roles até a etapa 3, quando public.get_effective_permissions passa a ler
-- portal.permissoes_cs_flow(). Dar e tirar o acesso aos sistemas continua como está (portal.salvar_pessoa).
-- portal.carregar() e portal.salvar_pessoa() não mudam: a central que está no ar continua funcionando.
--
-- Semeado para que, na troca, cada pessoa continue com o que tem hoje (não com os exemplos do mockup).
-- portal.comparar_cs_flow() lista quem ganharia ou perderia alguma coisa se a troca fosse feita agora.
--
-- Regras do cálculo (portal._acesso):
-- - Sem acesso ao sistema (no CS Flow: cadastro "ativo") = sem nível, sem módulos, e os ajustes não contam.
-- - Nível no sistema = o maior entre os departamentos da pessoa; sem departamento, o padrão do sistema;
--   um ajuste de nível vale por cima; super admin do portal = 5 e faz tudo.
-- - Administrador (4) tem todos os módulos e todas as ações do sistema dele, como o Admin de hoje.
-- - Departamento abre módulos de dois jeitos: "modulos" (vale o nível da pessoa) e "modulos_consulta"
--   (só o que o Leitor faz). Ex.: a Implantação vê a Gestão de Projetos, mas não cria projeto.
-- - Ação liberada = nivel_minimo da ação <= nível da pessoa, num módulo aberto. Ajuste "dar" soma, mesmo em
--   módulo fechado; "tirar" vale mais que tudo. Ajuste vencido (vale_ate antes de hoje) deixa de contar sozinho.
-- - Alcance: limita o que a pessoa altera; ver continua valendo para todos os registros do módulo (é assim
--   hoje: quem tem "só os dele" também tem a Visão Comercial, que mostra todos). Na etapa 3, can_view_project
--   deixa de olhar o alcance. "Da equipe" = a própria pessoa e quem responde a ela (campo "Responde a", em cadeia).

-- ===== Tabelas =====

create table if not exists portal.niveis (
  nivel smallint primary key check (nivel between 1 and 5),
  nome text not null,
  descricao text not null,
  alcance_padrao text not null check (alcance_padrao in ('proprios', 'equipe', 'todos'))
);

create table if not exists portal.sistemas (
  sistema text primary key,
  nome text not null,
  ordem int not null default 0,
  -- quem tem acesso ao sistema mas nenhum departamento com perfil nele
  nivel_sem_departamento smallint check (nivel_sem_departamento between 1 and 4),
  modulos_sem_departamento text[] not null default '{}'
);

create table if not exists portal.modulos (
  sistema text not null references portal.sistemas(sistema) on delete cascade,
  modulo text not null,
  nome text not null,
  grupo text not null,
  ordem int not null default 0,
  acoes text[] not null check (cardinality(acoes) > 0),
  -- módulo que só abre para quem tem a função (implantador = técnico ativo na Agenda técnica)
  exige_funcao text check (exige_funcao in ('implantador')),
  -- nome de uma ação neste módulo, quando não é o genérico (ex.: {"create": "Solicitar visita"})
  rotulos jsonb not null default '{}'::jsonb,
  primary key (sistema, modulo)
);

-- O que cada nível libera: a ação vale a partir deste nível (cada nível soma ao de baixo)
create table if not exists portal.permissoes (
  sistema text not null,
  modulo text not null,
  acao text not null,
  nivel_minimo smallint not null check (nivel_minimo between 1 and 4),
  atualizado_por uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now(),
  primary key (sistema, modulo, acao),
  foreign key (sistema, modulo) references portal.modulos(sistema, modulo) on delete cascade
);

-- Seções do cadastro que a pessoa edita (Gestão de Projetos), a partir de um nível
create table if not exists portal.secoes (
  sistema text not null,
  modulo text not null,
  secao text not null,
  nome text not null,
  ordem int not null default 0,
  nivel_minimo smallint not null check (nivel_minimo between 1 and 4),
  primary key (sistema, modulo, secao),
  foreign key (sistema, modulo) references portal.modulos(sistema, modulo) on delete cascade
);

-- Perfil de cada departamento em cada sistema (na troca, substitui portal.departamentos.perfil)
create table if not exists portal.departamento_sistemas (
  departamento_id uuid not null references portal.departamentos(id) on delete cascade,
  sistema text not null references portal.sistemas(sistema) on delete cascade,
  nivel smallint not null check (nivel between 1 and 4),
  modulos text[] not null default '{}',
  modulos_consulta text[] not null default '{}',
  atualizado_em timestamptz not null default now(),
  primary key (departamento_id, sistema)
);

-- "Responde a": o gestor da pessoa (define o "da equipe")
alter table portal.pessoas add column if not exists responde_a uuid references auth.users(id) on delete set null;
do $$ begin
  alter table portal.pessoas add constraint pessoas_responde_a_outra check (responde_a is distinct from user_id);
exception when duplicate_object then null;
end $$;

-- Ajustes por pessoa, por cima do padrão do nível e dos departamentos
create table if not exists portal.ajustes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sistema text not null references portal.sistemas(sistema) on delete cascade,
  tipo text not null check (tipo in ('nivel', 'alcance', 'acao')),
  nivel smallint check (nivel between 1 and 4),
  alcance text check (alcance in ('proprios', 'equipe', 'todos')),
  modulo text,
  acao text,
  efeito text check (efeito in ('dar', 'tirar')),
  motivo text not null check (length(trim(motivo)) > 0),
  vale_ate date,
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (sistema, modulo) references portal.modulos(sistema, modulo) on delete cascade,
  check (
       (tipo = 'nivel'   and nivel is not null and alcance is null and modulo is null and acao is null and efeito is null)
    or (tipo = 'alcance' and alcance is not null and nivel is null and modulo is null and acao is null and efeito is null)
    or (tipo = 'acao'    and modulo is not null and acao is not null and efeito is not null and nivel is null and alcance is null)
  )
);
-- um ajuste por item: um de nível e um de alcance por sistema; um por ação
create unique index if not exists ajustes_um_por_item
  on portal.ajustes (user_id, sistema, tipo, coalesce(modulo, ''), coalesce(acao, ''));

alter table portal.niveis enable row level security;
alter table portal.sistemas enable row level security;
alter table portal.modulos enable row level security;
alter table portal.permissoes enable row level security;
alter table portal.secoes enable row level security;
alter table portal.departamento_sistemas enable row level security;
alter table portal.ajustes enable row level security;
grant all on portal.niveis, portal.sistemas, portal.modulos, portal.permissoes, portal.secoes,
  portal.departamento_sistemas, portal.ajustes to service_role;

-- ===== Dados =====

insert into portal.niveis (nivel, nome, descricao, alcance_padrao) values
  (1, 'Leitor', 'Consulta os módulos que o departamento libera. Não cria nem edita.', 'todos'),
  (2, 'Colaborador', 'Cria e edita: projetos, Report IMP, solicitações de agenda, ações da Melhoria Contínua.', 'proprios'),
  (3, 'Gestor', 'Aprova agenda e acompanha o que a equipe dele faz.', 'equipe'),
  (4, 'Administrador', 'Administra um sistema: libera pessoas, muda níveis e permissões e cuida dos ajustes dele.', 'todos'),
  (5, 'Super admin', 'Tudo em todos os sistemas, inclusive a Administração inteira.', 'todos')
on conflict (nivel) do nothing;

insert into portal.sistemas (sistema, nome, ordem, nivel_sem_departamento, modulos_sem_departamento) values
  ('cs_flow', 'Projetos Transdata', 1, 1, array['dashboard', 'projects', 'financeiro', 'suporte', 'acervo']),
  ('transmobile', 'Projetos Transmobile', 2, null, '{}'),
  ('roadmap', 'Melhoria Contínua', 3, null, '{}')
on conflict (sistema) do nothing;

-- Módulos do Projetos Transdata: as chaves são as que o CS Flow já confere (src/lib/permissions.ts)
insert into portal.modulos (sistema, modulo, nome, grupo, ordem, acoes, exige_funcao, rotulos) values
  ('cs_flow', 'dashboard',          'Dashboard',            'Projetos',       10, array['view'], null, '{}'),
  ('cs_flow', 'projects',           'Gestão de Projetos',   'Projetos',       20, array['view', 'create', 'edit', 'delete', 'move_card'], null, '{}'),
  ('cs_flow', 'visao_comercial',    'Visão Comercial',      'Projetos',       30, array['view'], null, '{}'),
  ('cs_flow', 'report_imp',         'Report IMP',           'Implantação',    40, array['view', 'create', 'delete'], null, '{}'),
  ('cs_flow', 'agenda_solicitacao', 'Agenda',               'Implantação',    50, array['view', 'create', 'approve'], null, '{"create": "Solicitar visita"}'),
  ('cs_flow', 'agenda_calendario',  'Agenda técnica',       'Implantação',    60, array['view'], null, '{}'),
  ('cs_flow', 'agenda_tecnicos',    'Cadastro de técnicos', 'Implantação',    70, array['edit'], null, '{"edit": "Cadastrar técnicos"}'),
  ('cs_flow', 'area_implantador',   'Área do Implantador',  'Implantação',    80, array['view'], 'implantador', '{"view": "Ver a própria agenda"}'),
  ('cs_flow', 'financeiro',         'Gestão de Contratos',  'Outros módulos', 90, array['view'], null, '{}'),
  ('cs_flow', 'suporte',            'Suporte Técnico',      'Outros módulos', 100, array['view'], null, '{}'),
  ('cs_flow', 'acervo',             'Acervo Técnico',       'Outros módulos', 110, array['view'], null, '{}'),
  ('cs_flow', 'grandes_operacoes',  'Grandes Operações',    'Outros módulos', 120, array['view', 'edit'], null, '{}')
on conflict (sistema, modulo) do nothing;

-- Igual ao que vale hoje para os papéis em uso (Leitor, Implantação, Projetos, Gerente de Projetos, Admin)
insert into portal.permissoes (sistema, modulo, acao, nivel_minimo) values
  ('cs_flow', 'dashboard', 'view', 1),
  ('cs_flow', 'projects', 'view', 1),
  ('cs_flow', 'projects', 'create', 2),
  ('cs_flow', 'projects', 'edit', 2),
  ('cs_flow', 'projects', 'delete', 2),
  ('cs_flow', 'projects', 'move_card', 2),
  ('cs_flow', 'visao_comercial', 'view', 1),
  ('cs_flow', 'report_imp', 'view', 1),
  ('cs_flow', 'report_imp', 'create', 2),
  ('cs_flow', 'report_imp', 'delete', 2),
  ('cs_flow', 'agenda_solicitacao', 'view', 1),
  ('cs_flow', 'agenda_solicitacao', 'create', 2),
  ('cs_flow', 'agenda_solicitacao', 'approve', 3),
  ('cs_flow', 'agenda_calendario', 'view', 1),
  ('cs_flow', 'agenda_tecnicos', 'edit', 4),
  ('cs_flow', 'area_implantador', 'view', 2),
  ('cs_flow', 'financeiro', 'view', 1),
  ('cs_flow', 'suporte', 'view', 1),
  ('cs_flow', 'acervo', 'view', 1),
  ('cs_flow', 'grandes_operacoes', 'view', 4),
  ('cs_flow', 'grandes_operacoes', 'edit', 4)
on conflict (sistema, modulo, acao) do nothing;

insert into portal.secoes (sistema, modulo, secao, nome, ordem, nivel_minimo) values
  ('cs_flow', 'projects', 'identificacao',  'Identificação',     1, 2),
  ('cs_flow', 'projects', 'datas',          'Datas',             2, 2),
  ('cs_flow', 'projects', 'frota',          'Frota',             3, 2),
  ('cs_flow', 'projects', 'solucoes',       'Soluções / Escopo', 4, 2),
  ('cs_flow', 'projects', 'equipamentos',   'Equipamentos',      5, 2),
  ('cs_flow', 'projects', 'integracoes',    'Integrações',       6, 2),
  ('cs_flow', 'projects', 'acompanhamento', 'Acompanhamento',    7, 2),
  ('cs_flow', 'projects', 'anexos',         'Anexos',            8, 2),
  ('cs_flow', 'projects', 'status_kanban',  'Status / Kanban',   9, 2)
on conflict (sistema, modulo, secao) do nothing;

-- Perfil dos departamentos no Projetos Transdata: o nível vem do perfil que a central já tinha
-- (projetos e implantacao = Colaborador; o resto = Leitor); os módulos, do que as pessoas deles usam hoje.
insert into portal.departamento_sistemas (departamento_id, sistema, nivel, modulos, modulos_consulta)
select d.id, 'cs_flow',
  case d.perfil->>'cs_flow'
    when 'super_admin' then 4 when 'admin' then 4
    when 'projetos' then 2 when 'implantacao' then 2 when 'gerente_projetos' then 2 when 'executivo' then 2
    else 1
  end,
  coalesce(x.modulos, array['dashboard', 'projects', 'financeiro', 'suporte', 'acervo']),
  coalesce(x.consulta, '{}')
from portal.departamentos d
left join (values
  ('Projetos',        array['dashboard', 'projects', 'visao_comercial', 'agenda_solicitacao', 'agenda_calendario', 'financeiro', 'suporte', 'acervo'], array[]::text[]),
  ('Implantação',     array['report_imp', 'agenda_calendario', 'agenda_tecnicos', 'area_implantador'], array['dashboard', 'projects', 'agenda_solicitacao', 'suporte', 'acervo']),
  ('Comercial',       array['dashboard', 'projects', 'visao_comercial', 'financeiro', 'suporte', 'acervo'], array[]::text[]),
  ('Diretoria',       array['dashboard', 'projects', 'visao_comercial', 'financeiro', 'suporte', 'acervo'], array[]::text[]),
  ('Suporte',         array['dashboard', 'projects', 'suporte', 'acervo'], array[]::text[]),
  ('Produtos',        array['dashboard', 'projects', 'visao_comercial', 'suporte', 'acervo'], array[]::text[]),
  ('Desenvolvimento', array['dashboard', 'projects', 'suporte', 'acervo'], array[]::text[])
) as x(nome, modulos, consulta) on x.nome = d.nome
where nullif(d.perfil->>'cs_flow', '') is not null
on conflict (departamento_id, sistema) do nothing;

-- ===== Apoio =====

create or replace function portal.hoje()
returns date language sql stable set search_path to '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function portal.nome_sistema(p_sistema text)
returns text language sql stable security definer set search_path to '' as $$
  select coalesce((select s.nome from portal.sistemas s where s.sistema = p_sistema), p_sistema)
$$;

create or replace function portal.nome_nivel(p_nivel int)
returns text language sql stable security definer set search_path to '' as $$
  select (select n.nome from portal.niveis n where n.nivel = p_nivel)
$$;

create or replace function portal.nome_modulos(p_sistema text, p_modulos text[])
returns text language sql stable security definer set search_path to '' as $$
  select string_agg(m.nome, ', ' order by m.ordem) from portal.modulos m
  where m.sistema = p_sistema and m.modulo = any (p_modulos)
$$;

create or replace function portal.rotulo_acao(p_sistema text, p_modulo text, p_acao text)
returns text language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select m.rotulos->>p_acao from portal.modulos m where m.sistema = p_sistema and m.modulo = p_modulo),
    case p_acao
      when 'view' then 'Ver' when 'create' then 'Criar' when 'edit' then 'Editar' when 'delete' then 'Excluir'
      when 'move_card' then 'Mover card' when 'approve' then 'Aprovar' else p_acao
    end)
$$;

create or replace function portal.texto_ajuste(a portal.ajustes)
returns text language sql stable security definer set search_path to '' as $$
  select case a.tipo
      when 'nivel' then (select n.nome from portal.niveis n where n.nivel = a.nivel)
      when 'alcance' then case a.alcance when 'proprios' then 'só os próprios' when 'equipe' then 'da equipe' else 'todos' end
      else case a.efeito when 'dar' then 'dado' else 'tirado' end
    end || coalesce(' até ' || to_char(a.vale_ate, 'DD/MM/YYYY'), '')
$$;

-- Acesso ao sistema (a chave "Com acesso" da central)
create or replace function portal.tem_acesso(p_user uuid, p_sistema text)
returns boolean language sql stable security definer set search_path to '' as $$
  select case p_sistema
    when 'cs_flow' then exists (select 1 from public.profiles p where p.user_id = p_user and p.access_status = 'ativo')
    when 'transmobile' then exists (select 1 from transmobile.profiles tp where tp.user_id = p_user)
    when 'roadmap' then exists (select 1 from roadmap.membros m where m.user_id = p_user)
      or not coalesce((select pp.sem_roadmap from portal.pessoas pp where pp.user_id = p_user), false)
    else false
  end
$$;

-- Técnico ativo na Agenda técnica (a função "Implantador")
create or replace function portal.funcao_implantador(p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.implantation_technicians t
    join auth.users u on lower(u.email) = lower(t.email)
    where u.id = p_user and t.active and t.removed_at is null
  )
$$;

-- A pessoa e todos que respondem a ela, em cadeia
create or replace function portal.equipe_de(p_user uuid)
returns setof uuid language sql stable security definer set search_path to '' as $$
  with recursive eq(id, caminho) as (
    select p_user, array[p_user]
    union all
    select pp.user_id, eq.caminho || pp.user_id
    from portal.pessoas pp join eq on pp.responde_a = eq.id
    where not pp.user_id = any (eq.caminho)
  )
  select distinct id from eq
$$;

-- ===== Cálculo =====

-- O acesso de uma pessoa num sistema, com a origem de cada coisa (sem conferir quem pergunta: uso interno).
-- A central refaz esta conta no navegador para mostrar o efeito de uma mudança antes de salvar
-- (configuracoes/central.js, calcAcesso): mudou aqui, muda lá.
create or replace function portal._acesso(p_user uuid, p_sistema text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  v_hoje date := portal.hoje();
  v_super boolean := exists (select 1 from portal.super_admins s where s.user_id = p_user);
  v_tem boolean := portal.tem_acesso(p_user, p_sistema);
  v_nivel smallint;
  v_nivel_padrao smallint;
  v_nivel_origem text;
  v_deptos text[];
  v_abertos text[] := '{}';
  v_consulta text[] := '{}';
  v_aj_nivel smallint;
  v_alcance text;
  v_alcance_padrao text;
  v_alcance_origem text;
  v_aj_alcance text;
  v_implantador boolean := portal.funcao_implantador(p_user);
  v_modulos jsonb := '{}'::jsonb;
  v_secoes jsonb := '{}'::jsonb;
  m record;
  v_acoes text[];
  v_dadas text[];
  v_tiradas text[];
  v_origem text;
begin
  with meus as (
    select d.nome, d.ordem, ds.nivel, ds.modulos, ds.modulos_consulta
    from portal.pessoa_departamentos pd
    join portal.departamentos d on d.id = pd.departamento_id
    join portal.departamento_sistemas ds on ds.departamento_id = d.id and ds.sistema = p_sistema
    where pd.user_id = p_user
  )
  select (select max(nivel) from meus),
         (select array_agg(nome order by ordem, nome) from meus),
         (select coalesce(array_agg(distinct x), '{}') from meus, unnest(meus.modulos) as x),
         (select coalesce(array_agg(distinct x), '{}') from meus, unnest(meus.modulos_consulta) as x),
         (select string_agg(nome, ', ' order by ordem, nome) from meus where nivel = (select max(nivel) from meus))
    into v_nivel, v_deptos, v_abertos, v_consulta, v_nivel_origem;

  if v_nivel is null then
    select s.nivel_sem_departamento, s.modulos_sem_departamento into v_nivel, v_abertos
      from portal.sistemas s where s.sistema = p_sistema;
    v_abertos := coalesce(v_abertos, '{}');
    v_consulta := '{}';
    v_nivel_origem := case when v_nivel is null then null else 'Sem departamento' end;
  else
    v_nivel_origem := 'Departamento ' || v_nivel_origem;
  end if;
  v_nivel_padrao := v_nivel;

  select a.nivel into v_aj_nivel from portal.ajustes a
    where a.user_id = p_user and a.sistema = p_sistema and a.tipo = 'nivel' and (a.vale_ate is null or a.vale_ate >= v_hoje);
  if v_aj_nivel is not null then
    v_nivel := v_aj_nivel;
    v_nivel_origem := 'Ajuste';
  end if;
  if v_super then
    v_nivel := 5;
    v_nivel_origem := 'Super admin';
  elsif not v_tem then
    v_nivel := null;
    v_nivel_origem := 'Sem acesso';
  end if;

  select n.alcance_padrao into v_alcance_padrao from portal.niveis n where n.nivel = v_nivel;
  v_alcance := v_alcance_padrao;
  v_alcance_origem := case when v_nivel is null then null else 'Padrão do ' || portal.nome_nivel(v_nivel) end;
  if not v_super and v_nivel is not null then
    select a.alcance into v_aj_alcance from portal.ajustes a
      where a.user_id = p_user and a.sistema = p_sistema and a.tipo = 'alcance' and (a.vale_ate is null or a.vale_ate >= v_hoje);
    if v_aj_alcance is not null then
      v_alcance := v_aj_alcance;
      v_alcance_origem := 'Ajuste';
    end if;
  end if;

  for m in select * from portal.modulos mm where mm.sistema = p_sistema order by mm.ordem, mm.modulo loop
    v_dadas := array(select a.acao from portal.ajustes a
      where a.user_id = p_user and a.sistema = p_sistema and a.tipo = 'acao' and a.modulo = m.modulo and a.efeito = 'dar'
        and (a.vale_ate is null or a.vale_ate >= v_hoje));
    v_tiradas := array(select a.acao from portal.ajustes a
      where a.user_id = p_user and a.sistema = p_sistema and a.tipo = 'acao' and a.modulo = m.modulo and a.efeito = 'tirar'
        and (a.vale_ate is null or a.vale_ate >= v_hoje));

    if v_super then
      v_acoes := m.acoes; v_origem := 'super_admin'; v_dadas := '{}'; v_tiradas := '{}';
    elsif v_nivel is null then
      v_acoes := '{}'; v_origem := 'sem_acesso'; v_dadas := '{}'; v_tiradas := '{}';
    elsif v_nivel >= 4 then
      v_acoes := m.acoes; v_origem := 'administrador';
    elsif m.exige_funcao = 'implantador' and not v_implantador then
      v_acoes := '{}'; v_origem := 'sem_funcao';
    elsif m.modulo = any (v_abertos) then
      v_acoes := array(select p.acao from portal.permissoes p
        where p.sistema = p_sistema and p.modulo = m.modulo and p.nivel_minimo <= v_nivel);
      v_origem := 'departamento';
    elsif m.modulo = any (v_consulta) then
      v_acoes := array(select p.acao from portal.permissoes p
        where p.sistema = p_sistema and p.modulo = m.modulo and p.nivel_minimo <= 1);
      v_origem := 'consulta';
    else
      v_acoes := '{}'; v_origem := 'fechado';
    end if;

    v_modulos := v_modulos || jsonb_build_object(m.modulo, jsonb_build_object(
      -- dar soma, tirar vale mais; a ordem segue a do módulo
      'acoes', to_jsonb(array(select x from unnest(m.acoes) with ordinality as t(x, i)
                 where (x = any (v_acoes) or x = any (v_dadas)) and not x = any (v_tiradas) order by i)),
      'padrao', to_jsonb(array(select x from unnest(m.acoes) with ordinality as t(x, i) where x = any (v_acoes) order by i)),
      'origem', v_origem, 'dadas', to_jsonb(v_dadas), 'tiradas', to_jsonb(v_tiradas)));
  end loop;

  -- Seções: a partir do nível delas; quem ganhou "Editar" no módulo por ajuste edita todas
  select coalesce(jsonb_object_agg(s.secao,
           v_super or (v_nivel is not null and (v_nivel >= s.nivel_minimo
             or 'edit' = any (array(select jsonb_array_elements_text(v_modulos->s.modulo->'dadas')))))), '{}'::jsonb)
    into v_secoes from portal.secoes s where s.sistema = p_sistema;

  return jsonb_build_object(
    'sistema', p_sistema,
    'tem_acesso', v_tem or v_super,
    'nivel', v_nivel,
    'nivel_nome', portal.nome_nivel(v_nivel),
    'nivel_origem', v_nivel_origem,
    'nivel_padrao', v_nivel_padrao,
    'alcance', v_alcance,
    'alcance_padrao', v_alcance_padrao,
    'alcance_origem', v_alcance_origem,
    'departamentos', to_jsonb(coalesce(v_deptos, '{}')),
    'funcao_implantador', v_implantador,
    'modulos', v_modulos,
    'secoes', v_secoes
  );
end $$;

-- O mesmo, para a própria pessoa ou para o super admin
create or replace function portal.acesso(p_user uuid, p_sistema text default 'cs_flow')
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if auth.uid() is distinct from p_user and not portal.eh_super_admin() then
    raise exception 'Só o super admin vê o acesso de outra pessoa.' using errcode = '42501';
  end if;
  if not exists (select 1 from portal.sistemas s where s.sistema = p_sistema) then
    raise exception 'Sistema desconhecido.' using errcode = '22023';
  end if;
  return portal._acesso(p_user, p_sistema);
end $$;

-- No formato que o CS Flow já lê (public.role_presets): {scope, modules: {modulo: {acao: true}}, sections}.
-- A etapa 3 troca o miolo de public.get_effective_permissions por esta função.
create or replace function portal.permissoes_cs_flow(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare
  a jsonb := portal._acesso(p_user, 'cs_flow');
  v_nivel int := (a->>'nivel')::int;
  v_modulos jsonb;
begin
  if v_nivel is null then
    return '{}'::jsonb;
  end if;
  select coalesce(jsonb_object_agg(k, (select jsonb_object_agg(x, true) from jsonb_array_elements_text(v->'acoes') as x)), '{}'::jsonb)
    into v_modulos
    from jsonb_each(a->'modulos') as e(k, v)
    where jsonb_array_length(v->'acoes') > 0;
  -- a Administração do CS Flow (até sair de lá) fica com o Administrador; o Manual, com todos
  if v_nivel >= 4 then
    v_modulos := v_modulos || '{"admin_team": {"view": true, "edit": true}, "admin_users": {"view": true, "edit": true},
                                 "admin_settings": {"view": true, "edit": true}}'::jsonb;
  end if;
  v_modulos := v_modulos || '{"admin_manual": {"view": true}}'::jsonb;
  return jsonb_build_object(
    'scope', case a->>'alcance' when 'proprios' then 'own' when 'equipe' then 'team' else 'all' end,
    'modules', v_modulos,
    'sections', a->'secoes',
    'nivel', v_nivel
  );
end $$;

-- Quem ganharia ou perderia o quê se o CS Flow passasse a usar os níveis agora.
-- "Hoje" = o papel principal de cada um em public.role_presets (+ ajustes antigos); Admin e Super Admin fazem tudo.
create or replace function portal.comparar_cs_flow()
returns table (pessoa_id uuid, pessoa text, item text, hoje text, depois text)
language plpgsql stable security definer set search_path to '' as $$
declare
  u record;
  i record;
  v_old jsonb;
  v_new jsonb;
  v_admin boolean;
  b_old boolean;
  b_new boolean;
  v_edita_old boolean;
  v_edita_new boolean;
  v_esc_old text;
  v_esc_new text;
begin
  if auth.uid() is not null then
    perform portal.exigir_super_admin();
  end if;
  for u in
    select p.user_id, portal.nome_de(p.user_id) || case when pp.suspensa_em is not null then ' (suspensa)' else '' end as nome
    from public.profiles p
    left join portal.pessoas pp on pp.user_id = p.user_id
    where p.access_status = 'ativo'
      and exists (select 1 from public.user_roles r where r.user_id = p.user_id and r.role::text <> 'integration')
    order by 2
  loop
    v_admin := exists (select 1 from public.user_roles r where r.user_id = u.user_id and r.role::text in ('admin', 'super_admin'));
    v_old := coalesce((select rp.permissions from public.role_presets rp where rp.role = public.get_primary_role(u.user_id)), '{}'::jsonb)
          || coalesce((select o.permissions from public.user_permission_overrides o where o.user_id = u.user_id), '{}'::jsonb);
    v_new := portal.permissoes_cs_flow(u.user_id);

    for i in
      select m.modulo, x.acao, m.nome || ' › ' || portal.rotulo_acao('cs_flow', m.modulo, x.acao) as rotulo, m.ordem, x.n
      from portal.modulos m, unnest(m.acoes) with ordinality as x(acao, n)
      where m.sistema = 'cs_flow'
      union all
      select y.modulo, y.acao, y.rotulo, 1000 + y.n, 1
      from (values ('admin_team', 'view', 'Administração › Equipe', 1), ('admin_users', 'view', 'Administração › Usuários e Permissões', 2),
                   ('admin_settings', 'view', 'Administração › Configurações', 3), ('admin_manual', 'view', 'Manual do Sistema', 4)) as y(modulo, acao, rotulo, n)
      order by 4, 5
    loop
      b_old := v_admin or coalesce((v_old->'modules'->i.modulo->>i.acao)::boolean, false);
      b_new := coalesce((v_new->'modules'->i.modulo->>i.acao)::boolean, false);
      if b_old is distinct from b_new then
        pessoa_id := u.user_id; pessoa := u.nome; item := i.rotulo;
        hoje := case when b_old then 'sim' else 'não' end;
        depois := case when b_new then 'sim' else 'não' end;
        return next;
      end if;
    end loop;

    -- Seções e alcance só importam para quem edita projetos
    v_edita_old := v_admin or coalesce((v_old->'modules'->'projects'->>'edit')::boolean, false);
    v_edita_new := coalesce((v_new->'modules'->'projects'->>'edit')::boolean, false);
    if v_edita_old or v_edita_new then
      for i in select s.secao, s.nome from portal.secoes s where s.sistema = 'cs_flow' and s.modulo = 'projects' order by s.ordem loop
        b_old := v_admin or (v_edita_old and coalesce((v_old->'sections'->>i.secao)::boolean, true));
        b_new := v_edita_new and coalesce((v_new->'sections'->>i.secao)::boolean, false);
        if b_old is distinct from b_new then
          pessoa_id := u.user_id; pessoa := u.nome; item := 'Gestão de Projetos › edita a seção ' || i.nome;
          hoje := case when b_old then 'sim' else 'não' end;
          depois := case when b_new then 'sim' else 'não' end;
          return next;
        end if;
      end loop;
      v_esc_old := case when v_admin then 'all' when v_old->>'scope' = 'own' then 'own' else 'all' end;
      v_esc_new := v_new->>'scope';
      -- "da equipe" sem ninguém respondendo à pessoa é o mesmo que "só os dele"
      if v_esc_new = 'team' and (select count(*) from portal.equipe_de(u.user_id)) = 1 then
        v_esc_new := 'own';
      end if;
      if v_esc_old is distinct from v_esc_new then
        pessoa_id := u.user_id; pessoa := u.nome; item := 'Gestão de Projetos › edita os projetos de';
        hoje := case v_esc_old when 'own' then 'só os dele' else 'todos' end;
        depois := case v_esc_new when 'own' then 'só os dele' when 'team' then 'da equipe' else 'todos' end;
        return next;
      end if;
    end if;
  end loop;
end $$;

-- ===== Leitura e gravação para a central (só o super admin) =====

create or replace function portal.carregar_acesso()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform portal.exigir_super_admin();
  return jsonb_build_object(
    'hoje', portal.hoje(),
    'niveis', (select coalesce(jsonb_agg(to_jsonb(n) order by n.nivel), '[]'::jsonb) from portal.niveis n),
    'sistemas', (select coalesce(jsonb_agg(to_jsonb(s) order by s.ordem), '[]'::jsonb) from portal.sistemas s),
    'modulos', (select coalesce(jsonb_agg(to_jsonb(m) order by m.sistema, m.ordem), '[]'::jsonb) from portal.modulos m),
    'permissoes', (select coalesce(jsonb_agg(jsonb_build_object('sistema', p.sistema, 'modulo', p.modulo, 'acao', p.acao,
                     'nivel_minimo', p.nivel_minimo)), '[]'::jsonb) from portal.permissoes p),
    'secoes', (select coalesce(jsonb_agg(jsonb_build_object('sistema', s.sistema, 'modulo', s.modulo, 'secao', s.secao,
                 'nome', s.nome, 'nivel_minimo', s.nivel_minimo) order by s.ordem), '[]'::jsonb) from portal.secoes s),
    'departamentos', (select coalesce(jsonb_agg(jsonb_build_object('departamento_id', ds.departamento_id, 'sistema', ds.sistema,
                        'nivel', ds.nivel, 'modulos', ds.modulos, 'modulos_consulta', ds.modulos_consulta)), '[]'::jsonb)
                      from portal.departamento_sistemas ds),
    'ajustes', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'user_id', a.user_id, 'sistema', a.sistema, 'tipo', a.tipo,
                  'nivel', a.nivel, 'alcance', a.alcance, 'modulo', a.modulo, 'acao', a.acao, 'efeito', a.efeito,
                  'motivo', a.motivo, 'vale_ate', a.vale_ate, 'criado_em', a.criado_em,
                  'criado_por', portal.nome_de(a.criado_por)) order by a.criado_em desc), '[]'::jsonb) from portal.ajustes a),
    'responde_a', (select coalesce(jsonb_object_agg(pp.user_id, pp.responde_a), '{}'::jsonb)
                   from portal.pessoas pp where pp.responde_a is not null),
    'implantadores', (select coalesce(jsonb_agg(u.id), '[]'::jsonb) from auth.users u where portal.funcao_implantador(u.id)),
    -- a conta do banco, para a central conferir a dela
    'acesso', (select coalesce(jsonb_object_agg(u.id, portal._acesso(u.id, 'cs_flow')), '{}'::jsonb) from auth.users u)
  );
end $$;

-- O que cada nível libera: várias mudanças de uma vez, [{modulo, acao, nivel_minimo}]
create or replace function portal.salvar_permissoes(p_sistema text, p_mudancas jsonb)
returns void language plpgsql security definer set search_path to '' as $$
declare
  m jsonb;
  v_mod text;
  v_acao text;
  v_antes smallint;
  v_depois smallint;
begin
  perform portal.exigir_super_admin();
  if jsonb_typeof(p_mudancas) is distinct from 'array' then
    raise exception 'Mudanças inválidas.' using errcode = '22023';
  end if;
  for m in select * from jsonb_array_elements(p_mudancas) loop
    v_mod := m->>'modulo';
    v_acao := m->>'acao';
    v_depois := (m->>'nivel_minimo')::smallint;
    if v_depois is null or v_depois not between 1 and 4 then
      raise exception 'Nível inválido.' using errcode = '22023';
    end if;
    select p.nivel_minimo into v_antes from portal.permissoes p
      where p.sistema = p_sistema and p.modulo = v_mod and p.acao = v_acao for update;
    if not found then
      raise exception 'O módulo % não tem a ação %.', v_mod, v_acao using errcode = '22023';
    end if;
    if v_antes is distinct from v_depois then
      update portal.permissoes set nivel_minimo = v_depois, atualizado_por = auth.uid(), atualizado_em = now()
        where sistema = p_sistema and modulo = v_mod and acao = v_acao;
      perform portal.registrar(null, portal.nome_sistema(p_sistema),
        'Permissão · ' || (select mm.nome from portal.modulos mm where mm.sistema = p_sistema and mm.modulo = v_mod)
          || ' › ' || portal.rotulo_acao(p_sistema, v_mod, v_acao),
        'a partir de ' || portal.nome_nivel(v_antes), 'a partir de ' || portal.nome_nivel(v_depois));
    end if;
  end loop;
end $$;

-- Nível e módulos de um departamento num sistema: {nivel, modulos, modulos_consulta}
create or replace function portal.salvar_departamento_sistema(p_departamento uuid, p_sistema text, p_dados jsonb)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_dep text;
  v_antes portal.departamento_sistemas;
  v_nivel smallint;
  v_mod text[];
  v_cons text[];
  v_invalido text;
  v_sis text := portal.nome_sistema(p_sistema);
begin
  perform portal.exigir_super_admin();
  select d.nome into v_dep from portal.departamentos d where d.id = p_departamento;
  if v_dep is null then
    raise exception 'Departamento não encontrado.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from portal.sistemas s where s.sistema = p_sistema) then
    raise exception 'Sistema desconhecido.' using errcode = '22023';
  end if;
  select * into v_antes from portal.departamento_sistemas ds
    where ds.departamento_id = p_departamento and ds.sistema = p_sistema for update;

  v_nivel := coalesce((p_dados->>'nivel')::smallint, v_antes.nivel, 1);
  if v_nivel not between 1 and 4 then
    raise exception 'Nível inválido.' using errcode = '22023';
  end if;
  v_mod := case when p_dados ? 'modulos'
    then array(select distinct x from jsonb_array_elements_text(p_dados->'modulos') as x order by 1)
    else coalesce(v_antes.modulos, '{}') end;
  v_cons := case when p_dados ? 'modulos_consulta'
    then array(select distinct x from jsonb_array_elements_text(p_dados->'modulos_consulta') as x order by 1)
    else coalesce(v_antes.modulos_consulta, '{}') end;
  -- módulo aberto por inteiro não precisa estar também na consulta
  v_cons := array(select x from unnest(v_cons) as x where not x = any (v_mod));
  select x into v_invalido from unnest(v_mod || v_cons) as x
    where not exists (select 1 from portal.modulos m where m.sistema = p_sistema and m.modulo = x) limit 1;
  if v_invalido is not null then
    raise exception 'Módulo desconhecido: %.', v_invalido using errcode = '22023';
  end if;

  insert into portal.departamento_sistemas (departamento_id, sistema, nivel, modulos, modulos_consulta)
    values (p_departamento, p_sistema, v_nivel, v_mod, v_cons)
    on conflict (departamento_id, sistema) do update
      set nivel = excluded.nivel, modulos = excluded.modulos, modulos_consulta = excluded.modulos_consulta, atualizado_em = now();

  if v_antes.nivel is distinct from v_nivel then
    perform portal.registrar(null, v_sis, 'Nível do departamento ' || v_dep, portal.nome_nivel(v_antes.nivel), portal.nome_nivel(v_nivel));
  end if;
  if not (coalesce(v_antes.modulos, '{}') @> v_mod and v_mod @> coalesce(v_antes.modulos, '{}')) then
    perform portal.registrar(null, v_sis, 'Módulos do departamento ' || v_dep,
      portal.nome_modulos(p_sistema, v_antes.modulos), portal.nome_modulos(p_sistema, v_mod));
  end if;
  if not (coalesce(v_antes.modulos_consulta, '{}') @> v_cons and v_cons @> coalesce(v_antes.modulos_consulta, '{}')) then
    perform portal.registrar(null, v_sis, 'Módulos só para consulta do departamento ' || v_dep,
      portal.nome_modulos(p_sistema, v_antes.modulos_consulta), portal.nome_modulos(p_sistema, v_cons));
  end if;
end $$;

-- Ajustes de uma pessoa num sistema, todos de uma vez. p_mudancas: lista de
--   {tipo: "nivel", nivel} | {tipo: "alcance", alcance} | {tipo: "acao", modulo, acao, efeito: "dar"|"tirar"},
--   cada um com "remover": true para voltar ao padrão. Motivo obrigatório para criar ou mudar um ajuste.
create or replace function portal.salvar_ajustes(p_user uuid, p_sistema text, p_mudancas jsonb, p_motivo text default null, p_vale_ate date default null)
returns void language plpgsql security definer set search_path to '' as $$
declare
  m jsonb;
  v_tipo text;
  v_mod text;
  v_acao text;
  v_antes portal.ajustes;
  v_novo portal.ajustes;
  v_item text;
  v_sis text := portal.nome_sistema(p_sistema);
  v_motivo text := nullif(trim(p_motivo), '');
begin
  perform portal.exigir_super_admin();
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Conta não encontrada.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from portal.sistemas s where s.sistema = p_sistema) then
    raise exception 'Sistema desconhecido.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_mudancas) is distinct from 'array' then
    raise exception 'Ajustes inválidos.' using errcode = '22023';
  end if;
  if p_vale_ate is not null and p_vale_ate < portal.hoje() then
    raise exception 'O prazo já passou. Escolha uma data a partir de hoje.' using errcode = '22023';
  end if;

  for m in select * from jsonb_array_elements(p_mudancas) loop
    v_tipo := m->>'tipo';
    if v_tipo is null or v_tipo not in ('nivel', 'alcance', 'acao') then
      raise exception 'Ajuste inválido.' using errcode = '22023';
    end if;
    v_mod := case when v_tipo = 'acao' then m->>'modulo' end;
    v_acao := case when v_tipo = 'acao' then m->>'acao' end;
    if v_tipo = 'acao' and not exists (select 1 from portal.modulos mm
        where mm.sistema = p_sistema and mm.modulo = v_mod and v_acao = any (mm.acoes)) then
      raise exception 'O módulo % não tem a ação %.', v_mod, v_acao using errcode = '22023';
    end if;
    v_item := case v_tipo when 'nivel' then 'Nível' when 'alcance' then 'Alcance'
      else (select mm.nome from portal.modulos mm where mm.sistema = p_sistema and mm.modulo = v_mod)
           || ' › ' || portal.rotulo_acao(p_sistema, v_mod, v_acao) end;

    select * into v_antes from portal.ajustes a
      where a.user_id = p_user and a.sistema = p_sistema and a.tipo = v_tipo
        and coalesce(a.modulo, '') = coalesce(v_mod, '') and coalesce(a.acao, '') = coalesce(v_acao, '')
      for update;

    if coalesce((m->>'remover')::boolean, false) then
      if v_antes.id is not null then
        delete from portal.ajustes where id = v_antes.id;
        perform portal.registrar(p_user, v_sis, 'Ajuste desfeito · ' || v_item, portal.texto_ajuste(v_antes), 'padrão', v_motivo);
      end if;
      continue;
    end if;

    if exists (select 1 from portal.super_admins s where s.user_id = p_user) then
      raise exception 'O super admin já faz tudo em todos os sistemas: não precisa de ajuste.' using errcode = '22023';
    end if;
    if v_motivo is null then
      raise exception 'Escreva o motivo do ajuste.' using errcode = '22023';
    end if;
    if v_tipo = 'nivel' and coalesce((m->>'nivel')::int, 0) not between 1 and 4 then
      raise exception 'Nível inválido.' using errcode = '22023';
    end if;
    if v_tipo = 'alcance' and coalesce(m->>'alcance', '') not in ('proprios', 'equipe', 'todos') then
      raise exception 'Alcance inválido.' using errcode = '22023';
    end if;
    if v_tipo = 'acao' and coalesce(m->>'efeito', '') not in ('dar', 'tirar') then
      raise exception 'Escolha entre dar e tirar a ação.' using errcode = '22023';
    end if;
    -- o ajuste novo substitui o que havia para o mesmo item, mesmo vencido
    if v_antes.id is not null then
      delete from portal.ajustes where id = v_antes.id;
    end if;
    insert into portal.ajustes (user_id, sistema, tipo, nivel, alcance, modulo, acao, efeito, motivo, vale_ate, criado_por)
    values (p_user, p_sistema, v_tipo,
            case when v_tipo = 'nivel' then (m->>'nivel')::smallint end,
            case when v_tipo = 'alcance' then m->>'alcance' end,
            v_mod, v_acao,
            case when v_tipo = 'acao' then m->>'efeito' end,
            v_motivo, p_vale_ate, auth.uid())
    returning * into v_novo;
    perform portal.registrar(p_user, v_sis, 'Ajuste · ' || v_item,
      case when v_antes.id is null then 'padrão' else portal.texto_ajuste(v_antes) end, portal.texto_ajuste(v_novo), v_motivo);
  end loop;
end $$;

-- "Responde a" (o gestor da pessoa); null = ninguém
create or replace function portal.definir_responde_a(p_user uuid, p_gestor uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_antes uuid;
begin
  perform portal.exigir_super_admin();
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Conta não encontrada.' using errcode = 'P0002';
  end if;
  if p_gestor is not null then
    if p_gestor = p_user then
      raise exception 'A pessoa não pode responder a ela mesma.' using errcode = '22023';
    end if;
    if not exists (select 1 from auth.users u where u.id = p_gestor) then
      raise exception 'Gestor não encontrado.' using errcode = 'P0002';
    end if;
    if p_gestor in (select portal.equipe_de(p_user)) then
      raise exception '% já responde a %, direta ou indiretamente. Escolha outra pessoa.',
        portal.nome_de(p_gestor), portal.nome_de(p_user) using errcode = '22023';
    end if;
  end if;
  insert into portal.pessoas (user_id) values (p_user) on conflict (user_id) do nothing;
  select pp.responde_a into v_antes from portal.pessoas pp where pp.user_id = p_user;
  if v_antes is distinct from p_gestor then
    update portal.pessoas set responde_a = p_gestor, atualizado_em = now() where user_id = p_user;
    perform portal.registrar(p_user, 'Portal', 'Responde a', portal.nome_de(v_antes), portal.nome_de(p_gestor));
  end if;
end $$;

revoke all on function portal.hoje() from public, anon;
revoke all on function portal.nome_sistema(text) from public, anon;
revoke all on function portal.nome_nivel(int) from public, anon;
revoke all on function portal.nome_modulos(text, text[]) from public, anon, authenticated;
revoke all on function portal.rotulo_acao(text, text, text) from public, anon;
revoke all on function portal.texto_ajuste(portal.ajustes) from public, anon, authenticated;
revoke all on function portal.tem_acesso(uuid, text) from public, anon, authenticated;
revoke all on function portal.funcao_implantador(uuid) from public, anon, authenticated;
revoke all on function portal.equipe_de(uuid) from public, anon, authenticated;
revoke all on function portal._acesso(uuid, text) from public, anon, authenticated;
revoke all on function portal.permissoes_cs_flow(uuid) from public, anon, authenticated;
revoke all on function portal.acesso(uuid, text) from public, anon;
revoke all on function portal.comparar_cs_flow() from public, anon;
revoke all on function portal.carregar_acesso() from public, anon;
revoke all on function portal.salvar_permissoes(text, jsonb) from public, anon;
revoke all on function portal.salvar_departamento_sistema(uuid, text, jsonb) from public, anon;
revoke all on function portal.salvar_ajustes(uuid, text, jsonb, text, date) from public, anon;
revoke all on function portal.definir_responde_a(uuid, uuid) from public, anon;
grant execute on function portal.hoje() to authenticated;
grant execute on function portal.nome_sistema(text) to authenticated;
grant execute on function portal.nome_nivel(int) to authenticated;
grant execute on function portal.rotulo_acao(text, text, text) to authenticated;
grant execute on function portal.acesso(uuid, text) to authenticated;
grant execute on function portal.comparar_cs_flow() to authenticated;
grant execute on function portal.carregar_acesso() to authenticated;
grant execute on function portal.salvar_permissoes(text, jsonb) to authenticated;
grant execute on function portal.salvar_departamento_sistema(uuid, text, jsonb) to authenticated;
grant execute on function portal.salvar_ajustes(uuid, text, jsonb, text, date) to authenticated;
grant execute on function portal.definir_responde_a(uuid, uuid) to authenticated;

-- ===== Nível de cada pessoa no Projetos Transdata =====
-- O nível vem do departamento. Quem tem hoje um papel acima ou abaixo do que o departamento dá (Admin e Super Admin
-- do CS Flow viram Administrador) ganha um ajuste de nível, com o papel antigo como motivo, para continuar como
-- está. O super admin do portal não precisa: ele é o nível 5. Não vai para o histórico: nada muda até a troca.
-- Pode rodar de novo na troca (etapa 3): só cria o que falta.
with papel as (
  select r.user_id,
    max(case r.role::text
          when 'super_admin' then 4 when 'admin' then 4
          when 'projetos' then 2 when 'implantacao' then 2 when 'gerente_projetos' then 2 when 'executivo' then 2
          else 1
        end) as nivel,
    string_agg(case r.role::text
          when 'super_admin' then 'Super Admin' when 'admin' then 'Admin' when 'user' then 'Usuário'
          when 'leitor' then 'Leitor' when 'projetos' then 'Projetos' when 'implantacao' then 'Implantação'
          when 'gerente_projetos' then 'Gerente de Projetos' when 'comercial' then 'Comercial'
          else r.role::text
        end, ', ' order by r.role::text) as papeis
  from public.user_roles r
  join public.profiles p on p.user_id = r.user_id and p.access_status = 'ativo'
  where r.role::text <> 'integration'
    and not exists (select 1 from portal.super_admins s where s.user_id = r.user_id)
  group by r.user_id
),
precisa as (
  select pa.*, (portal._acesso(pa.user_id, 'cs_flow')->>'nivel')::int as nivel_hoje
  from papel pa
)
insert into portal.ajustes (user_id, sistema, tipo, nivel, motivo)
select pr.user_id, 'cs_flow', 'nivel', pr.nivel,
       'Troca para os 5 níveis: era ' || pr.papeis || ' no Projetos Transdata.'
from precisa pr
where pr.nivel_hoje is distinct from pr.nivel
on conflict do nothing;

-- ===== Conferência =====
do $$
begin
  if exists (select 1 from portal.permissoes p join portal.modulos m using (sistema, modulo) where not p.acao = any (m.acoes)) then
    raise exception 'portal.permissoes tem ação que o módulo não tem.';
  end if;
  if exists (select 1 from portal.modulos m, unnest(m.acoes) as a(acao)
             where not exists (select 1 from portal.permissoes p where p.sistema = m.sistema and p.modulo = m.modulo and p.acao = a.acao)) then
    raise exception 'Há ação de módulo sem nível em portal.permissoes.';
  end if;
  if exists (select 1 from portal.departamento_sistemas ds, unnest(ds.modulos || ds.modulos_consulta) as x(modulo)
             where not exists (select 1 from portal.modulos m where m.sistema = ds.sistema and m.modulo = x.modulo)) then
    raise exception 'Departamento abre um módulo que não existe.';
  end if;
end $$;
