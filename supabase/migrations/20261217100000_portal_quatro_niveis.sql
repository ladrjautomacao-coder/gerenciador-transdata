-- Quatro níveis, com os mesmos nomes em todos os sistemas (17/12/2026, aprovado pelo usuário: "concordo com a sua
-- sugestão, podemos aplicar"): Leitura (1), Editor (2), Administrador (4) e Super admin (5).
-- - O Gestor (3) sai: ninguém tinha. A única ação que dependia dele, aprovar solicitações da Agenda, passa ao
--   Administrador. Hoje só Administrador e Super admin aprovam (ninguém era Gestor), então ninguém muda. Para um
--   coordenador aprovar, dá-se a ação "Aprovar" a ele em Acesso por pessoa.
-- - O alcance "da equipe", padrão do Gestor, continua como ajuste por pessoa (com o "Responde a").
-- - Os números continuam os mesmos (1, 2, 4 e 5): o CS Flow, as permissões, os ajustes e a conta guardada
--   (portal.acesso_cs) seguem iguais. Onde se aceitava de 1 a 4, passa a aceitar só 1, 2 e 4.

-- Aprovar solicitações da Agenda: do Gestor para o Administrador (os gatilhos refazem a conta guardada)
do $$
begin
  if exists (select 1 from portal.permissoes where nivel_minimo = 3) then
    perform portal.registrar(null, portal.nome_sistema(p.sistema),
      'Permissão · ' || coalesce((select mm.nome from portal.modulos mm where mm.sistema = p.sistema and mm.modulo = p.modulo), p.modulo)
        || ' › ' || portal.rotulo_acao(p.sistema, p.modulo, p.acao),
      'a partir de Gestor', 'a partir de Administrador', 'Troca para 4 níveis: o Gestor saiu.')
    from portal.permissoes p where p.nivel_minimo = 3;
    update portal.permissoes set nivel_minimo = 4, atualizado_em = now() where nivel_minimo = 3;
  end if;
end $$;

-- Nomes iguais aos do Transmobile e da Melhoria Contínua
update portal.niveis set nome = 'Leitura',
  descricao = 'Consulta os módulos que o departamento libera. Não cria, não edita e não exclui.' where nivel = 1;
update portal.niveis set nome = 'Editor',
  descricao = 'Cria e edita: projetos, Report IMP, solicitações de agenda, ações da Melhoria Contínua.' where nivel = 2;
update portal.niveis set
  descricao = 'Administra um sistema: libera pessoas, aprova a agenda, muda níveis e permissões e cuida dos ajustes dele.' where nivel = 4;
delete from portal.niveis where nivel = 3;
select portal.registrar(null, 'Portal', 'Níveis', 'Leitor, Colaborador, Gestor, Administrador, Super admin',
  'Leitura, Editor, Administrador, Super admin', 'Os mesmos nomes em todos os sistemas; o Gestor não tinha ninguém.');

-- O nível 3 deixa de existir
alter table portal.niveis drop constraint niveis_nivel_check;
alter table portal.niveis add constraint niveis_nivel_check check (nivel in (1, 2, 4, 5));
alter table portal.ajustes drop constraint ajustes_nivel_check;
alter table portal.ajustes add constraint ajustes_nivel_check check (nivel in (1, 2, 4));
alter table portal.departamento_sistemas drop constraint departamento_sistemas_nivel_check;
alter table portal.departamento_sistemas add constraint departamento_sistemas_nivel_check check (nivel in (1, 2, 4));
alter table portal.permissoes drop constraint permissoes_nivel_minimo_check;
alter table portal.permissoes add constraint permissoes_nivel_minimo_check check (nivel_minimo in (1, 2, 4));
alter table portal.secoes drop constraint secoes_nivel_minimo_check;
alter table portal.secoes add constraint secoes_nivel_minimo_check check (nivel_minimo in (1, 2, 4));
alter table portal.sistemas drop constraint sistemas_nivel_sem_departamento_check;
alter table portal.sistemas add constraint sistemas_nivel_sem_departamento_check check (nivel_sem_departamento in (1, 2, 4));

-- As funções da central respondem "Nível inválido." para o 3, em vez do erro da trava. A troca é feita no texto
-- atual de cada função (as três vêm de 20261215100000_portal_niveis_permissoes.sql); para se não achar a linha.
do $$
declare
  t record;
  v_def text;
begin
  for t in select * from (values
    ('portal.salvar_permissoes(text, jsonb)', 'v_depois is null or v_depois not between 1 and 4', 'v_depois is null or v_depois not in (1, 2, 4)'),
    ('portal.salvar_departamento_sistema(uuid, text, jsonb)', 'if v_nivel not between 1 and 4 then', 'if v_nivel not in (1, 2, 4) then'),
    ('portal.salvar_ajustes(uuid, text, jsonb, text, date)', $q$coalesce((m->>'nivel')::int, 0) not between 1 and 4$q$, $q$coalesce((m->>'nivel')::int, 0) not in (1, 2, 4)$q$)
  ) as x(fn, antes, depois) loop
    v_def := pg_get_functiondef(t.fn::regprocedure);
    if position(t.depois in v_def) > 0 then continue; end if;
    if position(t.antes in v_def) = 0 then
      raise exception '% mudou: a linha que valida o nível não foi encontrada.', t.fn;
    end if;
    execute replace(v_def, t.antes, t.depois);
  end loop;
end $$;
