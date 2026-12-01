-- Dar e tirar o acesso aos três sistemas pela central (30/11/2026, pedido do usuário):
-- Projetos Transdata (CS Flow), Projetos Transmobile e Melhoria Contínua (Roadmap).
--
-- - CS Flow: dar acesso = cadastro em public.profiles (empresa Transdata, situação "ativo") + papéis; tirar = sem
--   papéis e cadastro "pendente" (o CS Flow mostra a tela de espera). Conta criada no Transmobile tem uma trava
--   (transmobile.fora_do_portal) que descarta em silêncio o cadastro no CS Flow; a central libera só aquela conta,
--   só dentro da própria transação (configuração local portal.liberar_conta).
-- - Transmobile: dar = perfil em transmobile.profiles + nível (usuário) + os 6 módulos; tirar = apaga módulos, nível
--   e perfil, como o "excluir" da tela de usuários do próprio Transmobile faz com conta que também é do portal.
-- - Roadmap: dar = escolher o nível; tirar = sai de roadmap.membros e fica bloqueado (portal.pessoas.sem_roadmap),
--   senão o acesso livre (roadmap.entrar_no_roadmap) traria a pessoa de volta como editor.
-- Tudo registrado em portal.historico. Compatível com a central no ar (só acrescenta).

alter table portal.pessoas add column if not exists sem_roadmap boolean not null default false;

-- Trava do Transmobile: continua igual, com a exceção da liberação pela central.
create or replace function transmobile.fora_do_portal() returns trigger
language plpgsql security definer set search_path = transmobile as $$
begin
  -- Liberação pela central do portal (portal.salvar_pessoa): só esta conta e só na transação dela
  if current_setting('portal.liberar_conta', true) = new.user_id::text then
    return new;
  end if;
  if exists (
    select 1 from auth.users u
    where u.id = new.user_id
      and coalesce(u.raw_app_meta_data->>'sistema', u.raw_user_meta_data->>'sistema') = 'transmobile'
  ) then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function transmobile.fora_do_portal() from public, anon, authenticated;

-- Acesso livre ao Roadmap: quem foi bloqueado na central não entra sozinho.
create or replace function roadmap.entrar_no_roadmap()
returns roadmap.membros
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_nome text;
  v_linha roadmap.membros;
begin
  if v_user is null then
    raise exception 'Entre no portal para usar o Roadmap.' using errcode = '42501';
  end if;

  select * into v_linha from roadmap.membros m where m.user_id = v_user;
  if v_linha.user_id is not null then
    return v_linha;
  end if;

  -- Bloqueado na central do portal ("Sem acesso" na Melhoria Contínua)
  if exists (select 1 from portal.pessoas pp where pp.user_id = v_user and pp.sem_roadmap) then
    return null;
  end if;

  select u.email into v_email from auth.users u where u.id = v_user;
  begin
    execute 'select nullif(trim(full_name), '''') from public.profiles where user_id = $1' into v_nome using v_user;
  exception when others then
    v_nome := null;
  end;

  insert into roadmap.membros (user_id, nome, email, papel, adicionado_por)
  values (v_user, coalesce(v_nome, split_part(v_email, '@', 1), 'Usuário do portal'), v_email, 'editor', null)
  on conflict (user_id) do nothing;

  select * into v_linha from roadmap.membros m where m.user_id = v_user;
  return v_linha;
end $$;
revoke all on function roadmap.entrar_no_roadmap() from public, anon;
grant execute on function roadmap.entrar_no_roadmap() to authenticated;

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
          'rm', (select m.papel from roadmap.membros m where m.user_id = u.id),
          'sem_roadmap', coalesce(pp.sem_roadmap, false)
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

-- p_dados só traz o que mudou: nome, empresa, departamentos, cargo,
-- cs_acesso (true/false) e cs (papéis), tm_acesso (true/false), tm (user/admin) e tm_modulos, rm (leitor/editor/admin/nenhum).
create or replace function portal.salvar_pessoa(p_user uuid, p_dados jsonb)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_txt_antes text;
  v_txt_depois text;
  v_uuid_antes uuid;
  v_uuid_depois uuid;
  v_lista_antes text[];
  v_lista_depois text[];
  v_tinha boolean;
  c_tenant_transdata constant uuid := 'a2f1c8e0-0000-4000-8000-000000000001';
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
      update transmobile.profiles set cargo = v_txt_depois where user_id = p_user;
      perform portal.registrar(p_user, 'Portal', 'Cargo', v_txt_antes, v_txt_depois);
    end if;
  end if;

  -- ===== Projetos Transdata (CS Flow) =====
  if p_dados ? 'cs_acesso' or p_dados ? 'cs' then
    -- a trava do Transmobile (transmobile.fora_do_portal) deixa passar só esta conta, só nesta transação
    perform set_config('portal.liberar_conta', p_user::text, true);
  end if;
  if p_dados ? 'cs_acesso' then
    -- tem acesso = cadastro no CS Flow com situação "ativo"
    v_tinha := exists (select 1 from public.profiles p where p.user_id = p_user and p.access_status = 'ativo');
    if (p_dados->>'cs_acesso')::boolean then
      if not v_tinha then
        insert into public.profiles (user_id, full_name, cargo, tenant_id, access_status)
          values (p_user, portal.nome_de(p_user), (select nullif(trim(pp.cargo), '') from portal.pessoas pp where pp.user_id = p_user), c_tenant_transdata, 'ativo')
          on conflict (user_id) do update set access_status = 'ativo';
        if not exists (select 1 from public.profiles p where p.user_id = p_user and p.access_status = 'ativo') then
          raise exception 'Não foi possível criar o cadastro no Projetos Transdata.' using errcode = 'P0001';
        end if;
        perform portal.registrar(p_user, 'Projetos Transdata', 'Acesso', 'sem acesso', 'com acesso');
      end if;
      -- sem papel nenhum (nem escolhido nem de antes), entra como leitor
      if (not (p_dados ? 'cs') or jsonb_array_length(p_dados->'cs') = 0)
         and not exists (select 1 from public.user_roles r where r.user_id = p_user) then
        p_dados := jsonb_set(p_dados, '{cs}', '["leitor"]'::jsonb);
      end if;
    else
      if v_tinha or exists (select 1 from public.user_roles r where r.user_id = p_user) then
        delete from public.user_roles r where r.user_id = p_user;
        update public.profiles set access_status = 'pendente' where user_id = p_user;
        perform portal.registrar(p_user, 'Projetos Transdata', 'Acesso', 'com acesso', 'sem acesso');
      end if;
      p_dados := p_dados - 'cs';
    end if;
  end if;
  if p_dados ? 'cs' then
    select coalesce(array_agg(r.role::text order by r.role::text), '{}') into v_lista_antes from public.user_roles r where r.user_id = p_user;
    select coalesce(array_agg(distinct t.v order by t.v), '{}') into v_lista_depois from jsonb_array_elements_text(p_dados->'cs') as t(v);
    if v_lista_depois is distinct from v_lista_antes then
      if not exists (select 1 from public.profiles p where p.user_id = p_user) then
        raise exception 'Esta conta não tem cadastro no Projetos Transdata (CS Flow). Dê o acesso primeiro.' using errcode = '22023';
      end if;
      delete from public.user_roles r where r.user_id = p_user and not (r.role::text = any (v_lista_depois));
      insert into public.user_roles (user_id, role)
        select p_user, t.v::public.app_role from unnest(v_lista_depois) as t(v)
        on conflict (user_id, role) do nothing;
      perform portal.registrar(p_user, 'Projetos Transdata', 'Papel', array_to_string(v_lista_antes, ', '), array_to_string(v_lista_depois, ', '));
    end if;
  end if;

  -- ===== Projetos Transmobile =====
  if p_dados ? 'tm_acesso' then
    v_tinha := exists (select 1 from transmobile.profiles tp where tp.user_id = p_user);
    if (p_dados->>'tm_acesso')::boolean then
      if not v_tinha then
        insert into transmobile.profiles (user_id, full_name, cargo)
          values (p_user, portal.nome_de(p_user), (select nullif(trim(pp.cargo), '') from portal.pessoas pp where pp.user_id = p_user))
          on conflict (user_id) do nothing;
        perform portal.registrar(p_user, 'Projetos Transmobile', 'Acesso', 'sem acesso', 'com acesso');
        -- sem escolha, entra como usuário com os 6 módulos
        if not (p_dados ? 'tm') then p_dados := p_dados || '{"tm": "user"}'::jsonb; end if;
        if not (p_dados ? 'tm_modulos') then
          p_dados := p_dados || '{"tm_modulos": ["acervo", "dashboard", "implantacao", "manual", "produto", "projetos"]}'::jsonb;
        end if;
      end if;
    else
      if v_tinha then
        delete from transmobile.user_module_access a where a.user_id = p_user;
        delete from transmobile.user_roles r where r.user_id = p_user;
        delete from transmobile.profiles tp where tp.user_id = p_user;
        perform portal.registrar(p_user, 'Projetos Transmobile', 'Acesso', 'com acesso', 'sem acesso');
      end if;
      p_dados := p_dados - 'tm' - 'tm_modulos';
    end if;
  end if;
  if p_dados ? 'tm' or p_dados ? 'tm_modulos' then
    if not exists (select 1 from transmobile.profiles tp where tp.user_id = p_user) then
      raise exception 'Esta conta não tem cadastro no Projetos Transmobile. Dê o acesso primeiro.' using errcode = '22023';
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

  -- ===== Melhoria Contínua (Roadmap) =====
  if p_dados ? 'rm' then
    select m.papel into v_txt_antes from roadmap.membros m where m.user_id = p_user;
    v_txt_depois := p_dados->>'rm';
    if v_txt_depois = 'nenhum' then
      v_tinha := coalesce((select pp.sem_roadmap from portal.pessoas pp where pp.user_id = p_user), false);
      if v_txt_antes is not null then
        delete from roadmap.membros m where m.user_id = p_user;
      end if;
      if v_txt_antes is not null or not v_tinha then
        update portal.pessoas set sem_roadmap = true where user_id = p_user;
        perform portal.registrar(p_user, 'Melhoria Contínua', 'Acesso', coalesce(v_txt_antes, 'ainda não entrou'), 'sem acesso');
      end if;
    else
      if v_txt_depois not in ('leitor', 'editor', 'admin') then
        raise exception 'Nível do Roadmap inválido.' using errcode = '22023';
      end if;
      update portal.pessoas set sem_roadmap = false where user_id = p_user;
      if v_txt_depois is distinct from v_txt_antes then
        insert into roadmap.membros (user_id, nome, email, papel, adicionado_por)
          values (p_user, portal.nome_de(p_user), (select u.email from auth.users u where u.id = p_user), v_txt_depois, auth.uid())
          on conflict (user_id) do update set papel = excluded.papel;
        perform portal.registrar(p_user, 'Melhoria Contínua', 'Nível', coalesce(v_txt_antes, 'sem acesso'), v_txt_depois);
      end if;
    end if;
  end if;

  update portal.pessoas set atualizado_em = now() where user_id = p_user;
end $$;

revoke all on function portal.carregar() from public, anon;
revoke all on function portal.salvar_pessoa(uuid, jsonb) from public, anon;
grant execute on function portal.carregar() to authenticated;
grant execute on function portal.salvar_pessoa(uuid, jsonb) to authenticated;
