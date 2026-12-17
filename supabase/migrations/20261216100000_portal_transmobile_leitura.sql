-- Transmobile com três níveis na central (16/12/2026): Leitura (leitor), Editor (user) e Administrador (admin).
-- O papel "leitor" e a trava "leitura nao grava" estão no repositório do Transmobile
-- (supabase/portal-transdata/06_nivel_leitura.sql, migração transmobile_nivel_leitura, aplicada antes desta).
-- Aqui só muda uma linha de portal.salvar_pessoa: o nível do Transmobile passa a aceitar "leitor".
-- A troca é feita no texto atual da função, para não reescrever a função inteira; para se não achar a linha.
do $$
declare
  v_def text := pg_get_functiondef('portal.salvar_pessoa(uuid, jsonb)'::regprocedure);
  v_antes constant text := $t$v_txt_depois not in ('admin', 'user')$t$;
  v_depois constant text := $t$v_txt_depois not in ('admin', 'user', 'leitor')$t$;
begin
  if position(v_depois in v_def) > 0 then
    return; -- já aplicada
  end if;
  if position(v_antes in v_def) = 0 then
    raise exception 'portal.salvar_pessoa mudou: a linha do nível do Transmobile não foi encontrada.';
  end if;
  execute replace(v_def, v_antes, v_depois);
end $$;
