-- Central "Configurações e ajustes do portal" (30/11/2026) — Fase 1: base e pessoas.
-- Decisões do usuário: a central ajusta os níveis que cada sistema já tem (CS Flow em public, Transmobile em
-- transmobile, Roadmap em roadmap); só o super admin do portal entra; perfis por departamento; empresas
-- Transdata e Transmobile (Empresa Teste só para testes). Tudo o que a central muda fica em portal.historico.
-- As tabelas não têm políticas: ninguém lê nem grava direto; só as funções abaixo (security definer), que
-- exigem super admin. A suspensão de acesso (bloqueio do login) é feita pela função de borda portal-admin.

create schema if not exists portal;
grant usage on schema portal to authenticated, service_role;

create table if not exists portal.empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) > 0),
  teste boolean not null default false,
  ordem int not null default 0
);

-- perfil = nível padrão em cada sistema: {"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}
-- (null ou ausente = não altera aquele sistema)
create table if not exists portal.departamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique check (length(trim(nome)) > 0),
  ordem int not null default 0,
  ativo boolean not null default true,
  perfil jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);

create table if not exists portal.pessoas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text,
  empresa_id uuid references portal.empresas(id),
  departamento_id uuid references portal.departamentos(id) on delete set null,
  cargo text,
  suspensa_em timestamptz,
  motivo_suspensao text,
  -- conta duplicada: aponta para a conta que fica (a união das contas é a Fase 3)
  conta_principal uuid references auth.users(id) on delete set null,
  atualizado_em timestamptz not null default now()
);

create table if not exists portal.super_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

create table if not exists portal.historico (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  autor uuid,
  autor_nome text,
  pessoa uuid,
  pessoa_nome text,
  sistema text not null,
  campo text not null,
  antes text,
  depois text,
  motivo text
);

alter table portal.empresas enable row level security;
alter table portal.departamentos enable row level security;
alter table portal.pessoas enable row level security;
alter table portal.super_admins enable row level security;
alter table portal.historico enable row level security;
grant all on all tables in schema portal to service_role;
grant usage, select on all sequences in schema portal to service_role;

-- ===== Funções de apoio (só usadas pelas outras; não ficam liberadas para o app) =====

create or replace function portal.eh_super_admin()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from portal.super_admins s where s.user_id = auth.uid())
$$;

create or replace function portal.exigir_super_admin()
returns void language plpgsql stable security definer set search_path to '' as $$
begin
  if not portal.eh_super_admin() then
    raise exception 'Só o super admin do portal pode usar a central de configurações.' using errcode = '42501';
  end if;
end $$;

-- Nome de exibição: o da central; senão o do CS Flow, o do Transmobile ou o começo do e-mail.
create or replace function portal.nome_de(p_user uuid)
returns text language sql stable security definer set search_path to '' as $$
  select coalesce(
    nullif(trim((select pp.nome from portal.pessoas pp where pp.user_id = p_user)), ''),
    nullif(trim((select p.full_name from public.profiles p where p.user_id = p_user)), ''),
    nullif(trim((select tp.full_name from transmobile.profiles tp where tp.user_id = p_user limit 1)), ''),
    (select split_part(u.email, '@', 1) from auth.users u where u.id = p_user)
  )
$$;

create or replace function portal.registrar(p_pessoa uuid, p_sistema text, p_campo text, p_antes text, p_depois text, p_motivo text default null)
returns void language sql security definer set search_path to '' as $$
  insert into portal.historico (autor, autor_nome, pessoa, pessoa_nome, sistema, campo, antes, depois, motivo)
  values (auth.uid(), portal.nome_de(auth.uid()), p_pessoa, portal.nome_de(p_pessoa), p_sistema, p_campo,
          nullif(p_antes, ''), nullif(p_depois, ''), nullif(trim(p_motivo), ''))
$$;

-- ===== Leitura: tudo o que a central mostra =====

create or replace function portal.carregar()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform portal.exigir_super_admin();
  return jsonb_build_object(
    'pessoas', coalesce((
      select jsonb_agg(x.j order by lower(x.j->>'nome'))
      from (
        select jsonb_build_object(
          'id', u.id,
          'email', u.email,
          'nome', portal.nome_de(u.id),
          'nome_definido', coalesce(nullif(trim(pp.nome), ''), nullif(trim(p.full_name), '')),
          'empresa', pp.empresa_id,
          'departamento', pp.departamento_id,
          'cargo', coalesce(nullif(trim(pp.cargo), ''), nullif(trim(p.cargo), '')),
          'suspensa_em', pp.suspensa_em,
          'motivo_suspensao', pp.motivo_suspensao,
          'conta_principal', pp.conta_principal,
          'ultimo_acesso', u.last_sign_in_at,
          'criado_em', u.created_at,
          'super_admin', exists (select 1 from portal.super_admins s where s.user_id = u.id),
          'so_transmobile', coalesce(u.raw_app_meta_data->>'sistema', u.raw_user_meta_data->>'sistema') = 'transmobile',
          'cs_cadastro', p.user_id is not null,
          'cs_situacao', p.access_status,
          'cs', coalesce((select jsonb_agg(r.role::text order by r.role::text) from public.user_roles r where r.user_id = u.id), '[]'::jsonb),
          'tm_cadastro', exists (select 1 from transmobile.profiles tp where tp.user_id = u.id),
          'tm', coalesce((select jsonb_agg(r.role::text order by r.role::text) from transmobile.user_roles r where r.user_id = u.id), '[]'::jsonb),
          'tm_modulos', coalesce((select jsonb_agg(a.module order by a.module) from transmobile.user_module_access a where a.user_id = u.id), '[]'::jsonb),
          'rm', (select m.papel from roadmap.membros m where m.user_id = u.id)
        ) as j
        from auth.users u
        left join portal.pessoas pp on pp.user_id = u.id
        left join public.profiles p on p.user_id = u.id
      ) x
    ), '[]'::jsonb),
    'empresas', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'teste', e.teste) order by e.ordem, e.nome) from portal.empresas e), '[]'::jsonb),
    'departamentos', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'nome', d.nome, 'ordem', d.ordem, 'ativo', d.ativo, 'perfil', d.perfil) order by d.ordem, d.nome) from portal.departamentos d), '[]'::jsonb),
    'papeis_cs', coalesce((select jsonb_agg(jsonb_build_object('papel', rp.role::text, 'permissoes', rp.permissions) order by rp.role::text) from public.role_presets rp), '[]'::jsonb)
  );
end $$;

create or replace function portal.listar_historico(p_limite int default 200)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform portal.exigir_super_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('quando', h.quando, 'autor', h.autor_nome, 'pessoa', h.pessoa_nome, 'sistema', h.sistema,
      'campo', h.campo, 'antes', h.antes, 'depois', h.depois, 'motivo', h.motivo) order by h.quando desc, h.id desc)
    from (select * from portal.historico order by quando desc, id desc limit greatest(1, least(p_limite, 1000))) h
  ), '[]'::jsonb);
end $$;

-- ===== Gravação: dados da pessoa e o nível em cada sistema =====
-- p_dados só traz o que mudou: nome, empresa, departamento, cargo, cs (lista de papéis), tm (user/admin),
-- tm_modulos (lista), rm (leitor/editor/admin). Cada mudança vira uma linha do histórico.
create or replace function portal.salvar_pessoa(p_user uuid, p_dados jsonb)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_txt_antes text;
  v_txt_depois text;
  v_uuid_antes uuid;
  v_uuid_depois uuid;
  v_lista_antes text[];
  v_lista_depois text[];
begin
  perform portal.exigir_super_admin();
  if not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'Conta não encontrada.' using errcode = 'P0002';
  end if;
  insert into portal.pessoas (user_id) values (p_user) on conflict (user_id) do nothing;

  -- Nome: vale para a central e para os cadastros dos sistemas (listas de responsável, telas de usuários)
  if p_dados ? 'nome' then
    v_txt_depois := nullif(regexp_replace(trim(p_dados->>'nome'), '\s+', ' ', 'g'), '');
    v_txt_antes := portal.nome_de(p_user);
    if v_txt_depois is null then
      raise exception 'Informe o nome da pessoa.' using errcode = '22023';
    end if;
    if v_txt_depois is distinct from v_txt_antes then
      update portal.pessoas set nome = v_txt_depois where user_id = p_user;
      update public.profiles set full_name = v_txt_depois where user_id = p_user;
      update transmobile.profiles set full_name = v_txt_depois where user_id = p_user;
      update roadmap.membros set nome = v_txt_depois where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Nome', v_txt_antes, v_txt_depois);
    end if;
  end if;

  if p_dados ? 'empresa' then
    select empresa_id into v_uuid_antes from portal.pessoas where user_id = p_user;
    v_uuid_depois := nullif(p_dados->>'empresa', '')::uuid;
    if v_uuid_depois is distinct from v_uuid_antes then
      update portal.pessoas set empresa_id = v_uuid_depois where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Empresa',
        (select nome from portal.empresas where id = v_uuid_antes), (select nome from portal.empresas where id = v_uuid_depois));
    end if;
  end if;

  if p_dados ? 'departamento' then
    select departamento_id into v_uuid_antes from portal.pessoas where user_id = p_user;
    v_uuid_depois := nullif(p_dados->>'departamento', '')::uuid;
    if v_uuid_depois is distinct from v_uuid_antes then
      update portal.pessoas set departamento_id = v_uuid_depois where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Departamento',
        (select nome from portal.departamentos where id = v_uuid_antes), (select nome from portal.departamentos where id = v_uuid_depois));
    end if;
  end if;

  if p_dados ? 'cargo' then
    select coalesce(nullif(trim(pp.cargo), ''), nullif(trim(p.cargo), '')) into v_txt_antes
      from portal.pessoas pp left join public.profiles p on p.user_id = pp.user_id where pp.user_id = p_user;
    v_txt_depois := nullif(trim(p_dados->>'cargo'), '');
    if v_txt_depois is distinct from v_txt_antes then
      update portal.pessoas set cargo = v_txt_depois where user_id = p_user;
      update public.profiles set cargo = v_txt_depois where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Cargo', v_txt_antes, v_txt_depois);
    end if;
  end if;

  -- CS Flow: só para quem tem cadastro lá (o banco ignora papel de conta só do Transmobile)
  if p_dados ? 'cs' then
    select coalesce(array_agg(r.role::text order by r.role::text), '{}') into v_lista_antes from public.user_roles r where r.user_id = p_user;
    select coalesce(array_agg(distinct t.v order by t.v), '{}') into v_lista_depois from jsonb_array_elements_text(p_dados->'cs') as t(v);
    if v_lista_depois is distinct from v_lista_antes then
      if not exists (select 1 from public.profiles p where p.user_id = p_user) then
        raise exception 'Esta conta não tem cadastro no Projetos Transdata (CS Flow).' using errcode = '22023';
      end if;
      delete from public.user_roles r where r.user_id = p_user and not (r.role::text = any (v_lista_depois));
      insert into public.user_roles (user_id, role)
        select p_user, t.v::public.app_role from unnest(v_lista_depois) as t(v)
        on conflict (user_id, role) do nothing;
      perform portal.registrar(p_user, 'Projetos Transdata', 'Papel', array_to_string(v_lista_antes, ', '), array_to_string(v_lista_depois, ', '));
    end if;
  end if;

  -- Transmobile: nível e módulos, só para quem já tem cadastro lá (dar ou tirar o acesso fica para depois)
  if p_dados ? 'tm' or p_dados ? 'tm_modulos' then
    if not exists (select 1 from transmobile.profiles tp where tp.user_id = p_user) then
      raise exception 'Esta conta não tem cadastro no Projetos Transmobile.' using errcode = '22023';
    end if;
    if p_dados ? 'tm' then
      select coalesce(array_agg(r.role::text order by r.role::text), '{}') into v_lista_antes from transmobile.user_roles r where r.user_id = p_user;
      v_txt_depois := p_dados->>'tm';
      if v_txt_depois not in ('admin', 'user') then
        raise exception 'Nível do Transmobile inválido.' using errcode = '22023';
      end if;
      if v_lista_antes is distinct from array[v_txt_depois] then
        delete from transmobile.user_roles r where r.user_id = p_user and r.role::text <> v_txt_depois;
        insert into transmobile.user_roles (user_id, role) values (p_user, v_txt_depois::transmobile.app_role)
          on conflict (user_id, role) do nothing;
        perform portal.registrar(p_user, 'Projetos Transmobile', 'Nível', array_to_string(v_lista_antes, ', '), v_txt_depois);
      end if;
    end if;
    if p_dados ? 'tm_modulos' then
      select coalesce(array_agg(a.module order by a.module), '{}') into v_lista_antes from transmobile.user_module_access a where a.user_id = p_user;
      select coalesce(array_agg(distinct t.v order by t.v), '{}') into v_lista_depois from jsonb_array_elements_text(p_dados->'tm_modulos') as t(v);
      if v_lista_depois is distinct from v_lista_antes then
        delete from transmobile.user_module_access a where a.user_id = p_user and not (a.module = any (v_lista_depois));
        insert into transmobile.user_module_access (user_id, module)
          select p_user, t.v from unnest(v_lista_depois) as t(v)
          on conflict (user_id, module) do nothing;
        perform portal.registrar(p_user, 'Projetos Transmobile', 'Módulos', array_to_string(v_lista_antes, ', '), array_to_string(v_lista_depois, ', '));
      end if;
    end if;
  end if;

  -- Roadmap: leitura, editor ou administrador (com o acesso livre, quem entra vira editor; aqui só se ajusta)
  if p_dados ? 'rm' then
    select m.papel into v_txt_antes from roadmap.membros m where m.user_id = p_user;
    v_txt_depois := p_dados->>'rm';
    if v_txt_depois not in ('leitor', 'editor', 'admin') then
      raise exception 'Nível do Roadmap inválido.' using errcode = '22023';
    end if;
    if v_txt_depois is distinct from v_txt_antes then
      insert into roadmap.membros (user_id, nome, email, papel, adicionado_por)
        values (p_user, portal.nome_de(p_user), (select u.email from auth.users u where u.id = p_user), v_txt_depois, auth.uid())
        on conflict (user_id) do update set papel = excluded.papel;
      perform portal.registrar(p_user, 'Melhoria Contínua', 'Nível', v_txt_antes, v_txt_depois);
    end if;
  end if;

  update portal.pessoas set atualizado_em = now() where user_id = p_user;
end $$;

-- Departamento: cria (p_id nulo) ou edita nome, ordem, ativo e o perfil padrão.
create or replace function portal.salvar_departamento(p_id uuid, p_dados jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare
  v_id uuid := p_id;
  v_antes portal.departamentos;
  v_nome text := nullif(regexp_replace(trim(coalesce(p_dados->>'nome', '')), '\s+', ' ', 'g'), '');
begin
  perform portal.exigir_super_admin();
  if v_id is null then
    if v_nome is null then raise exception 'Informe o nome do departamento.' using errcode = '22023'; end if;
    insert into portal.departamentos (nome, ordem, perfil)
      values (v_nome, coalesce((p_dados->>'ordem')::int, (select coalesce(max(ordem), 0) + 1 from portal.departamentos)), coalesce(p_dados->'perfil', '{}'::jsonb))
      returning id into v_id;
    perform portal.registrar(null, 'Portal', 'Departamento criado', null, v_nome);
    return v_id;
  end if;
  select * into v_antes from portal.departamentos where id = v_id;
  if v_antes.id is null then raise exception 'Departamento não encontrado.' using errcode = 'P0002'; end if;
  update portal.departamentos set
    nome = coalesce(v_nome, nome),
    ordem = coalesce((p_dados->>'ordem')::int, ordem),
    ativo = coalesce((p_dados->>'ativo')::boolean, ativo),
    perfil = coalesce(p_dados->'perfil', perfil)
  where id = v_id;
  if v_nome is not null and v_nome is distinct from v_antes.nome then
    perform portal.registrar(null, 'Portal', 'Departamento renomeado', v_antes.nome, v_nome);
  end if;
  if p_dados ? 'perfil' and (p_dados->'perfil') is distinct from v_antes.perfil then
    perform portal.registrar(null, 'Portal', 'Perfil de ' || coalesce(v_nome, v_antes.nome), v_antes.perfil::text, (p_dados->'perfil')::text);
  end if;
  if p_dados ? 'ativo' and (p_dados->>'ativo')::boolean is distinct from v_antes.ativo then
    perform portal.registrar(null, 'Portal', 'Departamento ' || coalesce(v_nome, v_antes.nome), case when v_antes.ativo then 'ativo' else 'inativo' end,
      case when (p_dados->>'ativo')::boolean then 'ativo' else 'inativo' end);
  end if;
  return v_id;
end $$;

-- Só o app chama: as de apoio ficam fechadas (rodam dentro das outras, como dono).
revoke all on all functions in schema portal from public, anon, authenticated;
grant execute on function portal.eh_super_admin() to authenticated;
grant execute on function portal.carregar() to authenticated;
grant execute on function portal.listar_historico(int) to authenticated;
grant execute on function portal.salvar_pessoa(uuid, jsonb) to authenticated;
grant execute on function portal.salvar_departamento(uuid, jsonb) to authenticated;
grant execute on all functions in schema portal to service_role;

-- ===== Dados de partida =====
insert into portal.empresas (nome, teste, ordem) values
  ('Transdata', false, 1), ('Transmobile', false, 2), ('Empresa Teste', true, 3)
on conflict (nome) do nothing;

-- Perfis (decisão de 30/11/2026): todos leitores, só Projetos edita; Implantação mantém o papel próprio do CS Flow
-- (só consulta projetos, com os relatórios de implantação). Transmobile não muda (null). Editáveis na central.
insert into portal.departamentos (nome, ordem, perfil) values
  ('Comercial', 1, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Projetos', 2, '{"cs_flow": "projetos", "transmobile": null, "roadmap": "editor"}'),
  ('Implantação', 3, '{"cs_flow": "implantacao", "transmobile": null, "roadmap": "leitor"}'),
  ('Suporte', 4, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Diretoria', 5, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Gestão de Contratos', 6, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Produtos', 7, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Desenvolvimento', 8, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Desenvolvimento de Negócios', 9, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('RH', 10, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'),
  ('Engenharia', 11, '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}')
on conflict (nome) do nothing;

-- Super admin do portal: só o Luiz (luiz.junior@itstransdata.com)
insert into portal.super_admins (user_id)
select id from auth.users where lower(email) = 'luiz.junior@itstransdata.com'
on conflict (user_id) do nothing;

-- Cadastro de todas as contas: empresa Transmobile para as contas só do Transmobile, Empresa Teste para a conta de
-- teste e Transdata para as demais (o usuário ajusta depois na central).
insert into portal.pessoas (user_id, empresa_id)
select u.id,
  (select e.id from portal.empresas e where e.nome = case
     when lower(u.email) = 'ladrj.blessed@gmail.com' then 'Empresa Teste'
     when coalesce(u.raw_app_meta_data->>'sistema', u.raw_user_meta_data->>'sistema') = 'transmobile' then 'Transmobile'
     else 'Transdata' end)
from auth.users u
on conflict (user_id) do nothing;

-- Conta duplicada já conhecida: a do Gmail da Graciele aponta para a da Transdata (a união é a Fase 3)
update portal.pessoas set conta_principal = (select id from auth.users where lower(email) = 'graciele@itstransdata.com')
where user_id = (select id from auth.users where lower(email) = 'gracieleborim@gmail.com');

-- A API (PostgREST) passa a enxergar o schema portal, mantendo os que já estavam.
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, roadmap, transmobile, portal';
notify pgrst, 'reload config';
