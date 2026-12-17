# Gerenciador Transdata (portal principal)

Página estática na Vercel (projeto `gerenciador-transdata`, time `luiz-junior1`). Cada push na `main` publica.

## Endereço (desde 29/11/2026)

- Endereço do portal: **https://tdnegocios.com**. O domínio é da Hostinger, que só cuida do DNS. A hospedagem continua na Vercel.
- DNS na Hostinger: `A @ 216.198.79.1`, `A @ 64.29.17.1` e `CNAME www 259dc1b50d175bda.vercel-dns-017.com`. São os valores que a Vercel pediu (`npx vercel domains verify tdnegocios.com --scope luiz-junior1`).
- O `vercel.json` manda `www.tdnegocios.com` e o endereço antigo, https://gerenciador-transdata.vercel.app, para o mesmo caminho em https://tdnegocios.com. Assim os e-mails já enviados continuam valendo.
- O login fica guardado por endereço no navegador. Na troca de endereço, todos entram de novo uma vez.

## Login único (desde 26/11/2026)

- A tela de acesso deste portal (`acesso.js`) é o **único login** dos sistemas. Ela entra, cria acesso (só @itstransdata.com) e redefine a senha no Supabase "Portal oficial - Transdata".
- Os sistemas abrem **dentro deste endereço**, pelos rewrites do `vercel.json`:
  - `/transdata/` → CS Flow (projeto `projetostransdata`);
  - `/transmobile/` → Transmobile (projeto `transmobile`);
  - `/roadmap/` → Roadmap de Evolução (projeto `roadmap-de-evolucao`).
- Como o endereço é o mesmo, a sessão do Supabase (localStorage, chave `sb-emzqlctomlsjwmgthbkv-auth-token`) vale para todos. Quem entra aqui já está conectado nos sistemas, e sair de um sai de todos.
- Sem sessão, um sistema manda para `/?voltar=<página>`. Depois de entrar, a pessoa volta para essa página; só são aceitos caminhos dos três sistemas.
- `/reset-password` (links antigos de nova senha) vai para `/`.
- O `sw.js` não guarda nem responde nada de `/transdata/`, `/transmobile/` e `/roadmap/`; cada sistema tem o seu service worker.

## E-mails do login

- Os e-mails do login saem do Supabase (Authentication → E-mails → Modelos). Os modelos ficam em `modelos-email/` e são colados à mão no painel.
- Para mudar um modelo, edite `ferramentas/gerar-modelos-email.mjs`, rode `node ferramentas/gerar-modelos-email.mjs` e cole de novo no painel o arquivo que mudou.

  | Arquivo | Modelo no painel | Assunto |
  |---|---|---|
  | `confirmar-cadastro.html` | Confirme o cadastro | `Gerenciador Transdata: confirme o seu e-mail` |
  | `convidar-usuario.html` | Convidar usuário | `Gerenciador Transdata: você recebeu um convite` |
  | `link-magico.html` | Link mágico ou OTP | `Gerenciador Transdata: seu link de acesso` |
  | `alterar-email.html` | Alterar endereço de e-mail | `Gerenciador Transdata: confirme a troca de e-mail` |
  | `redefinir-senha.html` | Redefinir senha | `Gerenciador Transdata: crie uma nova senha` |
  | `reautenticacao.html` | Reautenticação | `Gerenciador Transdata: seu código de verificação` |

- Quem dispara cada e-mail:
  - **Confirme o cadastro**: "Criar acesso".
  - **Redefinir senha**: "Esqueci minha senha" e as telas de usuários.
  - **Convidar usuário**: "Convidar pessoa" em Minha conta.
  - **Alterar endereço de e-mail**: "Trocar e-mail" em Minha conta.
  - **Reautenticação**: "Trocar senha" em Minha conta, quando o Supabase pede o código.
  - **Link mágico**: não é usado.
- O link dos e-mails é `/?token_hash=...&type=email|recovery|invite|magiclink|email_change`.
  - A tela de acesso só usa o código quando a pessoa clica no botão. Os filtros do Microsoft 365 abrem os links antes da pessoa, e o link padrão do Supabase (`{{ .ConfirmationURL }}`) chegava já gasto.
  - Depois do clique, nova senha e convite pedem a senha; os outros tipos já entram no portal.
  - A reautenticação não tem link, só o código (`{{ .Token }}`).
- O logo dos e-mails é `email/logo-transdata.png` (publicado neste endereço).
- Remetente provisório: SMTP do Gmail configurado no painel do Supabase, até a TI verificar o domínio itstransdata.com no Resend.

## Minha conta (`conta.js`)

O rodapé "Conectado como … · Minha conta · Sair" abre um painel lateral.

- **Trocar e-mail**
  - O novo e-mail precisa ser @itstransdata.com ou do mesmo domínio do atual.
  - O Supabase manda o link de confirmação, e a troca só vale depois do clique.
  - Com "Secure email change" ligado no Supabase, chega link nos dois endereços e os dois precisam ser confirmados.
  - Os acessos dos sistemas são ligados ao id da conta, então nada se perde na troca.
- **Trocar senha**
  - Quando o Supabase pede confirmação ("Secure password change" ligado e sessão com mais de 24 h), o painel manda o código por e-mail e só troca a senha com ele.
- **Convidar pessoa**
  - Só para os super admins. Usa a função `gerenciador-convites` (`supabase/functions/`, com verify_jwt ligado). A lista de super admins, por id, fica nela.
  - A pessoa convidada cria a senha pelo link e entra no CS Flow como "pendente", como quem usa "Criar acesso".
  - Só domínios liberados (gatilho `enforce_signup_domain`).

A pasta `supabase/` não é publicada na Vercel. A função é publicada no Supabase "Portal oficial - Transdata".

## Configurações e ajustes do portal (`configuracoes/`, desde 30/11/2026)

Central de permissões de todos os sistemas.

- **Quem entra:** só o super admin do portal, que fica em `portal.super_admins` (hoje, só luiz.junior).
- **Quadrante:** o sétimo da tela inicial (`soSuperAdmin: true` no `config.js`). Ele só aparece depois que o banco confirma `portal.eh_super_admin()`.
- **Decisão do usuário:** a central ajusta os níveis que cada sistema já tem:
  - CS Flow: `public.user_roles` até 15/12/2026; desde então, os níveis novos (veja abaixo);
  - Transmobile: `transmobile.user_roles` e `user_module_access`, só para quem já tem cadastro lá;
  - Roadmap: `roadmap.membros`.
- **Banco:** schema `portal`, criado pela migração `supabase/migrations/20261130180000_portal_central.sql`, que o usuário rodou no SQL Editor.
  - Tabelas: empresas, departamentos com o perfil padrão, pessoas (nome, empresa, departamento, cargo, suspensão, conta principal), super_admins e historico.
  - As tabelas não têm políticas de acesso. Tudo passa pelas funções `carregar`, `listar_historico`, `salvar_pessoa` e `salvar_departamento`, que exigem super admin.
  - O schema `portal` foi incluído em `pgrst.db_schemas`.
- **Suspender e reativar:** função de borda `portal-admin` (`supabase/functions/portal-admin`, verify_jwt ligado). Ela bloqueia o login no Supabase (ban), que vale para todos os sistemas, e registra tudo no histórico.
- **Definir a senha de uma pessoa** (desde 03/12/2026): para quando o e-mail de "Esqueci minha senha" não chega e a pessoa liga para o super admin.
  - No painel da pessoa, em **Senha de acesso** → **Definir nova senha**. O super admin digita a senha ou usa **Gerar**, que cria uma senha fácil de ditar, como `kmrt-4827-hpx`.
  - A ação `definir_senha` da função `portal-admin` grava a senha no login único, que vale para o portal e para todos os sistemas.
  - Não vale para a própria conta (essa troca em Minha conta) nem para outro super admin.
  - Se o e-mail da conta não tinha sido confirmado, a conta fica confirmada junto.
  - **"Pedir para trocar no próximo acesso"** vem marcado e grava `user_metadata.trocar_senha`.
    - Ao entrar no portal com essa senha, a pessoa vê **"Criar a sua senha"** e só segue depois de criar uma senha diferente. A marca sai junto com a senha nova, aqui ou em Minha conta.
    - Os sistemas não conferem a marca: a troca é pedida na entrada pelo portal.
  - A senha aparece só no painel, até ele ser fechado. Ela não vai para o histórico, que registra só "Senha · definida pelo super admin", nem para os registros da função.
- **Perfis por departamento** (decisão de 30/11): todos leitores, só Projetos edita. Implantação fica com o papel próprio do CS Flow, e o Transmobile não muda. O perfil só preenche o painel da pessoa; nada muda até salvar.
  - São 12 departamentos. O "Transmobile" entrou depois, pela migração `20261130200000_portal_departamento_transmobile.sql`.
  - Departamentos novos se criam na própria central ("+ Novo departamento").
  - **Uma pessoa pode ter mais de um departamento** (desde 30/11, tabela `portal.pessoa_departamentos`, migração `20261130210000_portal_varios_departamentos.sql`).
    - "Aplicar o perfil dos departamentos" junta os perfis.
    - No CS Flow, desde 15/12 o perfil não entra: vale o nível mais alto dos departamentos e a soma dos módulos (níveis novos).
    - No Transmobile e no Roadmap, fica o nível mais alto entre eles.
    - `portal.pessoas.departamento_id` continua só como o primeiro, para compatibilidade.
  - **Uma pessoa pode trabalhar para mais de uma empresa**, por exemplo a Transdata e a Transmobile (desde 01/12, tabela `portal.pessoa_empresas`, migração `20261201100000_portal_varias_empresas.sql`).
    - No painel, as empresas são etiquetas para marcar.
    - O filtro e as contagens consideram todas as empresas da pessoa.
    - `portal.pessoas.empresa_id` continua só como a primeira, para compatibilidade.
- **Níveis novos, em vigor** (prévia e troca em 15/12/2026; proposta "Administração unificada" aprovada em 13/12). Grupo "Níveis novos" no menu da central.
  - **Regra:** nível (quanto a pessoa faz) × departamento (em quais módulos) × alcance (quais registros ela altera), mais ajustes por pessoa.
    - 4 níveis desde 17/12/2026: Leitura, Editor, Administrador e Super admin. Cada nível soma ao de baixo. (De 15 a 17/12 eram 5: Leitor, Colaborador, Gestor, Administrador e Super admin.)
    - Alcance: só os próprios, da equipe ou todos. "Da equipe" é a pessoa e quem responde a ela (campo **Responde a** no painel da pessoa, em cadeia).
    - Ajuste: dar ou tirar uma ação, ou mudar o nível ou o alcance de uma pessoa. Pede motivo e pode ter prazo ("vale até"); depois do prazo volta sozinho ao padrão. Tirar vale mais que dar.
  - **Telas:** Níveis hierárquicos (a escada e como os papéis antigos entraram nos níveis), Permissões (o que cada nível libera em cada módulo e os módulos de cada departamento) e Acesso por pessoa (ajustes). A Conferência da troca saiu do menu, mas `#conferencia` ainda abre: compara o papel antigo de cada pessoa com o nível.
  - **Em vigor (etapa 3, 15/12/2026):** na empresa Transdata, o Projetos Transdata (CS Flow) segue os níveis. O que se salva nas telas novas vale na hora.
    - `public.get_effective_permissions` lê a conta guardada em `portal.acesso_cs`. Outras empresas do CS Flow e contas só de integração continuam com `role_presets`.
    - Ver projetos depende só do módulo (Gestão de Projetos ou Visão Comercial). Alterar depende do alcance: todos, os da equipe (`portal.equipe_de`) ou os dele (gerente do projeto).
    - O papel `admin` do CS Flow acompanha o nível: Administrador (4) ou mais ganha, abaixo perde. O `super_admin` do CS Flow (Gestão Operacional e assistente de IA) é a caixa "Super admin do Projetos Transdata" no painel da pessoa; não muda o nível. Os outros papéis de lá não são mais escolhidos à mão.
    - "Aplicar o perfil do departamento" não mexe mais no Projetos Transdata: lá o nível vem dos departamentos ao salvar.
    - **Nível no painel da pessoa** (16/12/2026, pedido do usuário: "manter o padrão" dos outros sistemas): o Projetos Transdata tem o seletor **Nível** com Leitura, Editor e Administrador.
      - O seletor mostra o nível que vale hoje e diz de onde vem: do departamento ou escolhido para a pessoa.
      - Escolher um nível diferente do departamento grava um ajuste de nível (`salvar_ajustes`, motivo "Nível escolhido na ficha da pessoa", sem prazo). Voltar ao nível do departamento desfaz o ajuste. O ajuste aparece também em Acesso por pessoa.
      - Sem nível escolhido, o nível acompanha os departamentos marcados no painel.
    - **Quatro níveis** (17/12/2026, aprovado pelo usuário): Leitor virou **Leitura**, Colaborador virou **Editor**, e o **Gestor** (nível 3) saiu, sem ninguém nele. Aprovar solicitações da Agenda, a única ação que começava no Gestor, passou para o Administrador; na prática ninguém perdeu nem ganhou acesso (as contagens de `portal.acesso_cs` ficaram iguais).
      - Os números guardados ficaram (1 Leitura, 2 Editor, 4 Administrador, 5 Super admin), para não mexer em `portal._acesso`, no CS Flow e na conta guardada. As checagens das tabelas e das funções de gravar só aceitam 1, 2 e 4 (ou 5 em `niveis`).
      - A central tira de `portal.niveis` os níveis que se escolhem (`niveisEscolha` em `central.js`): seletores, colunas de Permissões (Leitura, Editor e "Tudo" do Administrador) e o clique que sobe a ação para o próximo nível. A escada mostra a posição (1 a 4), não o número guardado.
      - Migração `supabase/migrations/20261217100000_portal_quatro_niveis.sql`, aplicada em 17/12 pelo MCP do Supabase (`portal_quatro_niveis`), com as duas mudanças no Histórico.
    - **Super admin em todos os sistemas** (17/12/2026, pedido do usuário: "Super Admin para todos os módulos"; as regras individuais de cada pessoa ficam como estão). O Super admin do portal (nível 5) é o nível de cima também no Transmobile e na Melhoria Contínua; lá ele é Administrador, com os seis módulos do Transmobile.
      - Central: as abas do Transmobile e da Melhoria Contínua em Níveis de acesso mostram quatro níveis, com o Super admin contado à parte do Administrador. A lista de Pessoas mostra "Super admin" nos três sistemas. No painel dele, as chaves de acesso e os níveis ficam travados, e "Aplicar o perfil do departamento" não baixa o nível dele.
      - Banco (migração `supabase/migrations/20261217110000_portal_super_admin_em_todos.sql`, aplicada em 17/12 como `portal_super_admin_em_todos`): `portal.salvar_pessoa` recusa tirar o acesso ou baixar o nível de um super admin; o gatilho `super_admin_em_todos` em `portal.super_admins` dá a quem vira super admin o Administrador no Transmobile (cadastro, papel `admin` e os seis módulos) e na Melhoria Contínua, com registro no Histórico. A migração não mexeu em nenhuma conta: o único super admin já era Administrador nos três.
      - Dentro do próprio Transmobile ou da Melhoria Contínua, outro administrador ainda consegue mudar o papel do super admin lá (as telas de usuários desses sistemas não conhecem o super admin do portal).
    - No CS Flow, o item Permissões saiu do menu (`/admin/permissoes` traz para esta central) e a tela Usuários libera autocadastro por departamento e mostra o nível de cada pessoa. Equipe, Configurações e Personalização continuam no CS Flow até esta central ter essas telas.
  - **Banco:** migração `supabase/migrations/20261215100000_portal_niveis_permissoes.sql`, aplicada em 15/12 pelo MCP do Supabase.
    - Tabelas: `niveis`, `sistemas`, `modulos`, `permissoes`, `secoes`, `departamento_sistemas` e `ajustes`, e a coluna `pessoas.responde_a`.
    - Funções da central: `carregar_acesso`, `comparar_cs_flow`, `salvar_permissoes`, `salvar_departamento_sistema`, `salvar_ajustes` e `definir_responde_a`. Todas exigem super admin e gravam no histórico.
    - A conta fica em `portal._acesso`. A central refaz a mesma conta no navegador (`calcAcesso` em `central.js`) para mostrar quem é afetado antes de salvar; mudou uma, muda a outra. A Conferência avisa se as duas não batem.
    - Semeado para ninguém mudar na troca: as permissões repetem o que os papéis em uso liberam hoje, e quem é Admin ou Super Admin no CS Flow ganhou um ajuste de nível "Administrador", com o papel antigo no motivo.
    - Em 15/12, a Conferência mostrou 4 pessoas com diferença: 3 só ganham, pelo que o departamento delas abre, e uma conta suspensa sem departamento perde a Visão Comercial. Quem tem dois papéis no CS Flow hoje segue só o papel principal (`get_primary_role`); nos níveis novos vale o departamento mais alto.
    - A troca: migração `supabase/migrations/20261215170000_portal_niveis_em_vigor.sql` (aqui) e, no CS Flow, `20261215170100_permissoes_pelos_niveis_do_portal.sql` e `20261215173000_permissoes_mais_rapidas.sql`. Todas aplicadas em 15/12.
    - Conta guardada (`portal.acesso_cs`): `portal._acesso` custa ~1,7 ms e as regras do CS Flow conferem permissão linha a linha. Gatilhos refazem a conta quando mudam ajustes, departamentos, permissões, módulos, super admins e, no CS Flow, cadastro, papéis e técnicos. O cron `portal-niveis-cs` refaz tudo às 00:05 (Brasília), para os prazos dos ajustes; até lá, a leitura refaz na hora a conta de quem tem ajuste vencido.
  - Só o Projetos Transdata tem módulos nos níveis novos por enquanto. O Transmobile e a Melhoria Contínua seguem com os níveis deles.
  - **Transmobile em três níveis** (16/12/2026, o mesmo padrão dos outros sistemas no painel da pessoa): Leitura (papel `leitor`, novo), Editor (`user`, como antes) e Administrador (`admin`).
    - Quem só tem `leitor` só consulta: a trava fica no banco do Transmobile (`supabase/portal-transdata/06_nivel_leitura.sql` no repositório dele, migração `transmobile_nivel_leitura`), e o app esconde os botões de gravar.
    - Aqui: migração `20261216100000_portal_transmobile_leitura.sql` (`salvar_pessoa` aceita `leitor`). A central mostra os três níveis no painel, na lista de Pessoas, em Níveis de acesso, no perfil dos departamentos e no Histórico. Ligar o acesso sem escolher continua entrando como Editor.
- **Teste local:** `node ferramentas/portal-local.mjs` e abrir http://localhost:4173/configuracoes/?demo. O `?demo` só funciona em localhost e usa dados fictícios.
- **Fases seguintes:**
  - Trazer para esta central as telas que ainda ficam no CS Flow (Equipe, Configurações e Personalização) e dar módulos ao Transmobile e à Melhoria Contínua nos níveis novos.
  - Depois: unir contas duplicadas e convidar já com empresa e departamento.

## Versão no rodapé (desde 01/12/2026)

- O rodapé da tela inicial e da central mostra a versão que o navegador carregou, por exemplo "Versão 36 · 01/12/2026 09:30".
- Quando já existe uma versão mais nova no ar, o rodapé avisa "desatualizada" e mostra o botão **Atualizar**. A conferência roda ao abrir a página e ao voltar para a aba.
- A versão fica em `versao.js`. O gancho `.githooks/pre-commit` carimba esse arquivo em todo commit: o número sobe 1, e a data vira a do commit. Não edite à mão.
- O gancho precisa ser ativado uma vez em cada cópia do repositório: `git config core.hooksPath .githooks`. Sem isso, a versão não muda nos commits.
- A lógica do rodapé está em `mostrar-versao.js`. Os dois arquivos também ficam guardados no `sw.js`, para o portal abrir offline.

## Testar no computador

1. Rode `npm run build` em cada sistema (`projetostransdata`, `Projeto Transmobile`, `RoadMap de Evolução`).
2. Nesta pasta, rode `node ferramentas/portal-local.mjs` e abra http://localhost:4173.
3. Para trabalhar num sistema com o `npm run dev`, use, por exemplo, `node ferramentas/portal-local.mjs --transdata=http://localhost:8080`.

A pasta `ferramentas/` não é publicada (`.vercelignore`).
