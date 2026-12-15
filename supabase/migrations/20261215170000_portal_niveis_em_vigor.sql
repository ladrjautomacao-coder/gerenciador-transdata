-- Administração unificada, etapa 3 (15/12/2026): o Projetos Transdata (CS Flow) passa a seguir os níveis.
-- Aprovada pelo usuário depois de ver a Conferência da troca ("pode seguir desta forma").
-- Par desta migração no CS Flow: projetostransdata/supabase/migrations/20261215170100_permissoes_pelos_niveis_do_portal.sql
-- (public.get_effective_permissions passa a ler portal.permissoes_cs).
--
-- Por que guardar a conta: portal._acesso custa ~1,7 ms e as regras do CS Flow conferem permissão linha a
-- linha (a lista de projetos chama has_permission para cada projeto). Lida de portal.acesso_cs, custa o mesmo
-- que antes. A conta é refeita:
--   - na hora, por gatilho, quando muda o que entra nela (ajustes, departamentos da pessoa, níveis e módulos
--     dos departamentos, permissões, seções, super admins; e, no CS Flow, cadastro, papéis e técnicos);
--   - todo dia às 00:05 (Brasília), para os prazos dos ajustes;
--   - e, enquanto isso, a leitura refaz a conta da pessoa cujo ajuste venceu (vence_em), para nunca valer o vencido.
--
-- Papel "admin" do CS Flow: as regras de lá (equipe, exclusão de projetos, configurações...) conferem
-- public.user_roles. Ele passa a acompanhar o nível: Administrador (4) ou mais = "admin"; abaixo, sai.
-- O "super_admin" do CS Flow (Gestão Operacional, assistente, marcas) e o "integration" não mudam aqui.
--
-- Só a empresa Transdata do CS Flow segue os níveis do portal; as outras empresas (autocadastro de empresa)
-- continuam com os papéis de lá.

create table if not exists portal.acesso_cs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nivel smallint,
  permissoes jsonb not null,
  -- primeiro dia em que um ajuste da pessoa deixa de valer; a partir dele, a conta guardada não serve mais
  vence_em date,
  calculado_em timestamptz not null default now()
);
alter table portal.acesso_cs enable row level security;
grant all on portal.acesso_cs to service_role;

-- A empresa Transdata no CS Flow (a mesma constante de portal.salvar_pessoa e public.go_pode)
create or replace function portal.cs_transdata(p_user uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.profiles p
    where p.user_id = p_user and p.tenant_id = 'a2f1c8e0-0000-4000-8000-000000000001'::uuid)
$$;

-- Refaz a conta de uma pessoa e acerta o papel "admin" no CS Flow
create or replace function portal.sincronizar_cs(p_user uuid)
returns void language plpgsql security definer set search_path to '' as $$
declare
  v_perm jsonb;
  v_nivel int;
  v_vence date;
begin
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    return;
  end if;
  if exists (select 1 from public.profiles p where p.user_id = p_user) and not portal.cs_transdata(p_user) then
    delete from portal.acesso_cs where user_id = p_user;
    return;
  end if;
  v_perm := portal.permissoes_cs_flow(p_user);
  v_nivel := (v_perm->>'nivel')::int;
  select min(a.vale_ate) + 1 into v_vence from portal.ajustes a
    where a.user_id = p_user and a.sistema = 'cs_flow' and a.vale_ate >= portal.hoje();
  insert into portal.acesso_cs (user_id, nivel, permissoes, vence_em, calculado_em)
    values (p_user, v_nivel, v_perm, v_vence, now())
    on conflict (user_id) do update
      set nivel = excluded.nivel, permissoes = excluded.permissoes, vence_em = excluded.vence_em, calculado_em = now();

  if coalesce(v_nivel, 0) >= 4 then
    if exists (select 1 from public.profiles p where p.user_id = p_user and p.access_status = 'ativo')
       and not exists (select 1 from public.user_roles r where r.user_id = p_user and r.role::text in ('admin', 'super_admin')) then
      -- a trava do Transmobile (transmobile.fora_do_portal) deixa passar só esta conta, só nesta transação
      perform set_config('portal.liberar_conta', p_user::text, true);
      insert into public.user_roles (user_id, role) values (p_user, 'admin') on conflict do nothing;
    end if;
  else
    delete from public.user_roles r where r.user_id = p_user and r.role::text = 'admin';
  end if;
end $$;

create or replace function portal.sincronizar_cs_todos()
returns int language plpgsql security definer set search_path to '' as $$
declare
  u uuid;
  n int := 0;
begin
  for u in select id from auth.users order by id loop
    perform portal.sincronizar_cs(u);
    n := n + 1;
  end loop;
  return n;
end $$;

-- O que o CS Flow lê: a conta guardada, ou a conta na hora se ela venceu ou ainda não existe
create or replace function portal.permissoes_cs(p_user uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(
    (select c.permissoes from portal.acesso_cs c
      where c.user_id = p_user and (c.vence_em is null or c.vence_em > portal.hoje())),
    portal.permissoes_cs_flow(p_user))
$$;

-- ===== Gatilhos do lado do portal =====

-- Mudou algo de uma pessoa (ajustes, departamentos dela, super admin)
create or replace function portal.tg_cs_pessoa()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if tg_table_name = 'ajustes' then
    if tg_op <> 'DELETE' and new.sistema = 'cs_flow' then perform portal.sincronizar_cs(new.user_id); end if;
    if tg_op <> 'INSERT' and old.sistema = 'cs_flow' and (tg_op = 'DELETE' or old.user_id is distinct from new.user_id) then
      perform portal.sincronizar_cs(old.user_id);
    end if;
  else
    if tg_op <> 'DELETE' then perform portal.sincronizar_cs(new.user_id); end if;
    if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.user_id is distinct from new.user_id) then
      perform portal.sincronizar_cs(old.user_id);
    end if;
  end if;
  return null;
end $$;

-- Mudou uma regra que vale para muitos (permissões, seções, módulos, perfil dos departamentos)
create or replace function portal.tg_cs_todos()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  perform portal.sincronizar_cs_todos();
  return null;
end $$;

drop trigger if exists cs_sincronizar on portal.ajustes;
create trigger cs_sincronizar after insert or update or delete on portal.ajustes
  for each row execute function portal.tg_cs_pessoa();
drop trigger if exists cs_sincronizar on portal.pessoa_departamentos;
create trigger cs_sincronizar after insert or update or delete on portal.pessoa_departamentos
  for each row execute function portal.tg_cs_pessoa();
drop trigger if exists cs_sincronizar on portal.super_admins;
create trigger cs_sincronizar after insert or update or delete on portal.super_admins
  for each row execute function portal.tg_cs_pessoa();

drop trigger if exists cs_sincronizar on portal.permissoes;
create trigger cs_sincronizar after insert or update or delete on portal.permissoes
  for each statement execute function portal.tg_cs_todos();
drop trigger if exists cs_sincronizar on portal.secoes;
create trigger cs_sincronizar after insert or update or delete on portal.secoes
  for each statement execute function portal.tg_cs_todos();
drop trigger if exists cs_sincronizar on portal.modulos;
create trigger cs_sincronizar after insert or update or delete on portal.modulos
  for each statement execute function portal.tg_cs_todos();
drop trigger if exists cs_sincronizar on portal.departamento_sistemas;
create trigger cs_sincronizar after insert or update or delete on portal.departamento_sistemas
  for each statement execute function portal.tg_cs_todos();
drop trigger if exists cs_sincronizar on portal.sistemas;
create trigger cs_sincronizar after update on portal.sistemas
  for each statement execute function portal.tg_cs_todos();

revoke all on function portal.cs_transdata(uuid) from public, anon, authenticated;
revoke all on function portal.sincronizar_cs(uuid) from public, anon, authenticated;
revoke all on function portal.sincronizar_cs_todos() from public, anon, authenticated;
revoke all on function portal.permissoes_cs(uuid) from public, anon, authenticated;
revoke all on function portal.tg_cs_pessoa() from public, anon, authenticated;
revoke all on function portal.tg_cs_todos() from public, anon, authenticated;

-- Os prazos dos ajustes vencem à meia-noite de Brasília: às 00:05 a conta de todos é refeita
select cron.schedule('portal-niveis-cs', '5 3 * * *', 'select portal.sincronizar_cs_todos()');

-- ===== Na troca =====
-- Quem ganhou papel no CS Flow depois da prévia também fica com o nível de hoje (o mesmo trecho da migração
-- 20261215100000: só cria o que falta).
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
    and p.tenant_id = 'a2f1c8e0-0000-4000-8000-000000000001'::uuid
  where r.role::text <> 'integration'
    and not exists (select 1 from portal.super_admins s where s.user_id = r.user_id)
    and not exists (select 1 from portal.ajustes a where a.user_id = r.user_id and a.sistema = 'cs_flow' and a.tipo = 'nivel')
  group by r.user_id
  -- só sobe para Administrador quem já era Admin; os demais seguem o departamento (como na Conferência)
  having max(case r.role::text when 'super_admin' then 4 when 'admin' then 4 else 0 end) = 4
)
insert into portal.ajustes (user_id, sistema, tipo, nivel, motivo)
select pa.user_id, 'cs_flow', 'nivel', pa.nivel, 'Troca para os 5 níveis: era ' || pa.papeis || ' no Projetos Transdata.'
from papel pa
where (portal._acesso(pa.user_id, 'cs_flow')->>'nivel')::int is distinct from pa.nivel
on conflict do nothing;

select portal.sincronizar_cs_todos();

do $$
begin
  if exists (select 1 from public.user_roles r join public.profiles p on p.user_id = r.user_id
             where r.role::text = 'admin' and p.tenant_id = 'a2f1c8e0-0000-4000-8000-000000000001'::uuid
               and coalesce((select c.nivel from portal.acesso_cs c where c.user_id = r.user_id), 0) < 4) then
    raise exception 'Ficou papel admin sem nível de Administrador.';
  end if;
end $$;
