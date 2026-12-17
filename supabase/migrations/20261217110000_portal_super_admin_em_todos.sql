-- Super admin do portal em todos os sistemas (17/12/2026, pedido do usuário: "Super Admin para todos os módulos").
-- O nível 5 (Super admin: "Tudo em todos os sistemas") já valia no Projetos Transdata por portal._acesso. No
-- Transmobile e na Melhoria Contínua ele era Administrador só porque foi cadastrado assim. Daqui em diante:
--   1. quem entra em portal.super_admins vira Administrador no Transmobile (com os seis módulos) e na Melhoria
--      Contínua (gatilho super_admin_em_todos);
--   2. a central não baixa o nível nem tira o acesso de um super admin (trava em portal.salvar_pessoa).
-- Ninguém muda hoje: as regras individuais de cada pessoa ficam como estão, e o único super admin já é
-- Administrador nos três sistemas. Esta migração não roda nada sobre as contas que já existem.
-- Só escreve dados do Transmobile e do Roadmap pelas funções do portal (como salvar_pessoa já faz); não muda a
-- estrutura desses esquemas.

create or replace function portal.super_admin_em_todos(p_user uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  c_modulos constant text[] := array['acervo', 'dashboard', 'implantacao', 'manual', 'produto', 'projetos'];
  c_motivo constant text := 'Super admin do portal: Administrador em todos os sistemas.';
  v_antes text;
  v_lista text[];
begin
  if not exists (select 1 from portal.super_admins s where s.user_id = p_user) then
    return;
  end if;
  insert into portal.pessoas (user_id) values (p_user) on conflict (user_id) do nothing;

  -- Projetos Transmobile: cadastro, nível Administrador e os seis módulos
  if not exists (select 1 from transmobile.profiles tp where tp.user_id = p_user) then
    insert into transmobile.profiles (user_id, full_name, cargo)
      values (p_user, portal.nome_de(p_user), (select nullif(trim(pp.cargo), '') from portal.pessoas pp where pp.user_id = p_user))
      on conflict (user_id) do nothing;
    perform portal.registrar(p_user, 'Projetos Transmobile', 'Acesso', 'sem acesso', 'com acesso', c_motivo);
  end if;
  select coalesce(array_agg(r.role::text order by r.role::text), '{}') into v_lista
    from transmobile.user_roles r where r.user_id = p_user;
  if v_lista is distinct from array['admin'] then
    delete from transmobile.user_roles r where r.user_id = p_user and r.role::text <> 'admin';
    insert into transmobile.user_roles (user_id, role) values (p_user, 'admin'::transmobile.app_role)
      on conflict (user_id, role) do nothing;
    perform portal.registrar(p_user, 'Projetos Transmobile', 'Nível', array_to_string(v_lista, ', '), 'admin', c_motivo);
  end if;
  select coalesce(array_agg(a.module order by a.module), '{}') into v_lista
    from transmobile.user_module_access a where a.user_id = p_user;
  if not (c_modulos <@ v_lista) then
    insert into transmobile.user_module_access (user_id, module)
      select p_user, t.m from unnest(c_modulos) as t(m)
      on conflict (user_id, module) do nothing;
    perform portal.registrar(p_user, 'Projetos Transmobile', 'Módulos', array_to_string(v_lista, ', '), array_to_string(c_modulos, ', '), c_motivo);
  end if;

  -- Melhoria Contínua (Roadmap): Administrador
  update portal.pessoas set sem_roadmap = false where user_id = p_user and sem_roadmap;
  select m.papel into v_antes from roadmap.membros m where m.user_id = p_user;
  if v_antes is distinct from 'admin' then
    insert into roadmap.membros (user_id, nome, email, papel, adicionado_por)
      values (p_user, portal.nome_de(p_user), (select u.email from auth.users u where u.id = p_user), 'admin', auth.uid())
      on conflict (user_id) do update set papel = 'admin';
    perform portal.registrar(p_user, 'Melhoria Contínua', 'Nível', coalesce(v_antes, 'sem acesso'), 'admin', c_motivo);
  end if;
end $$;

revoke all on function portal.super_admin_em_todos(uuid) from public, anon, authenticated;

create or replace function portal.tg_super_admin_em_todos()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform portal.super_admin_em_todos(new.user_id);
  return null;
end $$;

revoke all on function portal.tg_super_admin_em_todos() from public, anon, authenticated;

drop trigger if exists super_admin_em_todos on portal.super_admins;
create trigger super_admin_em_todos
  after insert on portal.super_admins
  for each row execute function portal.tg_super_admin_em_todos();

-- Trava na central: um super admin não perde o acesso nem baixa de Administrador nos sistemas
do $$
declare
  v_def text;
  c_ancora constant text := 'insert into portal.pessoas (user_id) values (p_user) on conflict (user_id) do nothing;';
  c_trava constant text := $t$
  -- O Super admin do portal é Administrador em todos os sistemas (17/12/2026): a central não baixa nem tira
  if exists (select 1 from portal.super_admins s where s.user_id = p_user) and (
       (p_dados ? 'cs_acesso' and not (p_dados->>'cs_acesso')::boolean)
    or (p_dados ? 'tm_acesso' and not (p_dados->>'tm_acesso')::boolean)
    or (p_dados ? 'tm' and p_dados->>'tm' is distinct from 'admin')
    or (p_dados ? 'tm_modulos' and not (array['acervo', 'dashboard', 'implantacao', 'manual', 'produto', 'projetos']
          <@ array(select jsonb_array_elements_text(p_dados->'tm_modulos'))))
    or (p_dados ? 'rm' and p_dados->>'rm' is distinct from 'admin')) then
    raise exception 'O Super admin do portal é Administrador em todos os sistemas: o acesso e o nível dele não mudam por aqui.' using errcode = '22023';
  end if;$t$;
begin
  v_def := pg_get_functiondef('portal.salvar_pessoa(uuid, jsonb)'::regprocedure);
  if position('Super admin do portal é Administrador em todos os sistemas' in v_def) > 0 then
    return; -- já aplicada
  end if;
  if position(c_ancora in v_def) = 0
     or position(c_ancora in substr(v_def, position(c_ancora in v_def) + length(c_ancora))) > 0 then
    raise exception 'portal.salvar_pessoa mudou: a linha de referência não aparece uma vez só.';
  end if;
  execute replace(v_def, c_ancora, c_ancora || c_trava);
end $$;
