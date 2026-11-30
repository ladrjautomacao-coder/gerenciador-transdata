-- Departamento "Transmobile" (30/11/2026, pedido do usuário): faltava na lista oficial da central.
-- Mesmo critério dos outros: leitor no Projetos Transdata, Transmobile sem alteração e leitura na Melhoria Contínua.
-- Já aplicado no Supabase "Portal oficial - Transdata" (a criação está em portal.historico); pode rodar de novo sem efeito.
insert into portal.departamentos (nome, ordem, perfil)
values ('Transmobile', (select coalesce(max(ordem), 0) + 1 from portal.departamentos),
        '{"cs_flow": "leitor", "transmobile": null, "roadmap": "leitor"}'::jsonb)
on conflict (nome) do nothing;
