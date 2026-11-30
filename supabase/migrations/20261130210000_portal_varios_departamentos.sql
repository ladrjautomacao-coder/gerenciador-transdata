-- Mais de um departamento por pessoa (30/11/2026, pedido do usuário).
-- portal.pessoa_departamentos liga pessoa e departamento (n:n). portal.pessoas.departamento_id fica como o
-- "primeiro" (pela ordem dos departamentos), só para compatibilidade. carregar() devolve "departamentos" (lista)
-- e também "departamento" (o primeiro); salvar_pessoa() aceita "departamentos" (lista) ou o antigo "departamento".
-- Compatível com a central que já está no ar: pode rodar antes de publicar a tela nova.

create table if not exists portal.pessoa_departamentos (
  user_id uuid not null references auth.users(id) on delete cascade,
  departamento_id uuid not null references portal.departamentos(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (user_id, departamento_id)
);
alter table portal.pessoa_departamentos enable row level security;
grant all on portal.pessoa_departamentos to service_role;

-- O departamento que cada pessoa já tinha passa para a lista nova
insert into portal.pessoa_departamentos (user_id, departamento_id)
select user_id, departamento_id from portal.pessoas where departamento_id is not null
on conflict do nothing;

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
          'departamentos', coalesce((select jsonb_agg(pd.departamento_id order by d.ordem, d.nome)
                                     from portal.pessoa_departamentos pd join portal.departamentos d on d.id = pd.departamento_id
                                     where pd.user_id = u.id), '[]'::jsonb),
          'departamento', (select pd.departamento_id from portal.pessoa_departamentos pd join portal.departamentos d on d.id = pd.departamento_id
                           where pd.user_id = u.id order by d.ordem, d.nome limit 1),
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

  -- Departamentos: lista ("departamentos") ou um só (o antigo "departamento")
  if p_dados ? 'departamentos' or p_dados ? 'departamento' then
    select coalesce(array_agg(pd.departamento_id::text order by pd.departamento_id::text), '{}') into v_lista_antes
      from portal.pessoa_departamentos pd where pd.user_id = p_user;
    if p_dados ? 'departamentos' then
      select coalesce(array_agg(distinct t.v order by t.v), '{}') into v_lista_depois
        from jsonb_array_elements_text(p_dados->'departamentos') as t(v) where nullif(t.v, '') is not null;
    elsif nullif(p_dados->>'departamento', '') is null then
      v_lista_depois := '{}';
    else
      v_lista_depois := array[p_dados->>'departamento'];
    end if;
    if v_lista_depois is distinct from v_lista_antes then
      delete from portal.pessoa_departamentos pd where pd.user_id = p_user and not (pd.departamento_id::text = any (v_lista_depois));
      insert into portal.pessoa_departamentos (user_id, departamento_id)
        select p_user, t.v::uuid from unnest(v_lista_depois) as t(v)
        on conflict do nothing;
      update portal.pessoas set departamento_id = (
        select d.id from portal.departamentos d where d.id::text = any (v_lista_depois) order by d.ordem, d.nome limit 1
      ) where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Departamentos',
        (select string_agg(d.nome, ', ' order by d.ordem, d.nome) from portal.departamentos d where d.id::text = any (v_lista_antes)),
        (select string_agg(d.nome, ', ' order by d.ordem, d.nome) from portal.departamentos d where d.id::text = any (v_lista_depois)));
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

-- create or replace mantém as permissões, mas garante que continuem como antes
revoke all on function portal.carregar() from public, anon;
revoke all on function portal.salvar_pessoa(uuid, jsonb) from public, anon;
grant execute on function portal.carregar() to authenticated;
grant execute on function portal.salvar_pessoa(uuid, jsonb) to authenticated;
