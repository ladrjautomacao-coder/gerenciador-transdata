// Central "Configurações e ajustes do portal" (Fase 1, 30/11/2026). Só o super admin do portal entra.
// - Lê tudo por portal.carregar() e portal.listar_historico(); grava por portal.salvar_pessoa() e
//   portal.salvar_departamento(). Suspender, reativar e definir a senha pela função de borda portal-admin.
// - A central ajusta os níveis que cada sistema já tem (decisão do usuário): CS Flow (public.user_roles),
//   Transmobile (transmobile.user_roles e user_module_access) e Roadmap (roadmap.membros).
// - Dá e tira o acesso aos três sistemas (chave "Com acesso" em cada um): cs_acesso, tm_acesso e rm "nenhum".
// - Modo demonstração (só em localhost, com ?demo): dados fictícios, nada vai para o banco.
// - Níveis novos (Administração unificada, em vigor desde 15/12/2026): níveis × departamento × alcance, mais
//   ajustes por pessoa e "Responde a". Lê por portal.carregar_acesso() e portal.comparar_cs_flow(); grava por
//   salvar_permissoes, salvar_departamento_sistema, salvar_ajustes e definir_responde_a. O Projetos Transdata
//   segue estas regras (portal.acesso_cs): no painel da pessoa, os papéis de lá não são mais escolhidos à mão;
//   só o "Super admin do Projetos Transdata" (Gestão Operacional e assistente), e o papel "admin" acompanha o nível.
// - Desde 16/12/2026 o painel da pessoa tem o seletor "Nível" do Projetos Transdata, no mesmo padrão dos outros
//   sistemas: Leitura, Editor ou Administrador. O que difere do departamento vira um ajuste de
//   nível da pessoa (salvar_ajustes); voltar ao nível do departamento desfaz o ajuste.
// - Quatro níveis desde 17/12/2026 (migração portal_quatro_niveis): 1 Leitura, 2 Editor, 4 Administrador e
//   5 Super admin. O Gestor (3) saiu sem ninguém nele, e aprovar a agenda passou para o Administrador. Os números
//   ficaram; a central tira de portal.niveis os níveis que se escolhem (niveisEscolha).
// - Super admin em todos os sistemas (17/12/2026, migração portal_super_admin_em_todos): no Transmobile e na
//   Melhoria Contínua ele aparece como o nível de cima (é Administrador lá, com todos os módulos). No painel, as
//   chaves e os níveis dele ficam travados; o banco recusa baixar (salvar_pessoa) e dá tudo a quem vira super admin.
// - Transmobile também em três níveis (16/12/2026): Leitura (papel "leitor", novo, só consulta), Editor ("user") e
//   Administrador ("admin"). A trava de leitura fica no banco do Transmobile (06_nivel_leitura.sql, no repositório dele).
(function () {
  "use strict";

  const DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("demo");
  // PORTAL_CONFIG vem do config.js como "const" global: existe para os scripts, mas não em window.PORTAL_CONFIG
  const cfg = typeof PORTAL_CONFIG !== "undefined" ? PORTAL_CONFIG.acesso : null;
  const sb = !DEMO && cfg && window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseChave) : null;
  const portal = sb ? sb.schema("portal") : null;

  // ===== Rótulos =====
  const ROTULO_CS = {
    super_admin: "Super admin", admin: "Administrador", user: "Usuário", integration: "Integração", gerente_projetos: "Gerente de projetos",
    executivo: "Executivo", comercial: "Comercial", leitor: "Leitor", diretoria: "Diretoria", projetos: "Projetos", suporte_tecnico: "Suporte técnico",
    relacionamento: "Relacionamento", implantacao: "Implantação", produtos: "Produtos", desenvolvimento: "Desenvolvimento",
  };
  const ORDEM_CS = Object.keys(ROTULO_CS);
  const TM_MODULOS = [["projetos", "Projetos"], ["dashboard", "Dashboard"], ["implantacao", "Implantação"], ["produto", "Produto"], ["acervo", "Acervo"], ["manual", "Manual"]];
  // Transmobile em três níveis desde 16/12/2026, no padrão dos outros sistemas: o papel "user" de lá é o Editor
  const ROTULO_TM = { leitor: "Leitura", user: "Editor", admin: "Administrador" };
  const ROTULO_RM = { admin: "Administrador", editor: "Editor", leitor: "Leitura" };
  const CS_MODULOS = [
    ["projects", "Projetos", ["view", "create", "edit", "delete", "move_card"]], ["dashboard", "Dashboard", ["view"]], ["financeiro", "Financeiro", ["view"]],
    ["implantacao", "Implantação", ["view"]], ["visao_comercial", "Visão comercial", ["view"]], ["acervo", "Acervo", ["view"]], ["suporte", "Suporte", ["view"]],
    ["agenda_calendario", "Agenda · calendário", ["view"]], ["agenda_solicitacao", "Agenda · solicitações", ["view", "create", "approve"]],
    ["report_imp", "Relatório de implantação", ["view", "create", "delete"]], ["area_implantador", "Área do implantador", ["view"]],
    ["admin_manual", "Manual", ["view"]], ["admin_users", "Usuários", ["view", "edit"]], ["admin_team", "Equipe", ["view", "edit"]], ["admin_settings", "Configurações", ["view", "edit"]],
  ];
  const ACOES = { view: "Ver", create: "Criar", edit: "Editar", delete: "Excluir", move_card: "Mover card", approve: "Aprovar" };
  const ICO = {
    painel: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
    pessoas: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
    escudo: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>',
    grade: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    predio: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v8h4"/><path d="M18 9h2a2 2 0 0 1 2 2v11h-4"/><path d="M10 6h4M10 10h4M10 14h4M10 18h4"/>',
    relogio: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    chave: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    onibus: '<path d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5V17H5z"/><path d="M5 11h14"/><path d="M8 14h.01M16 14h.01"/><path d="M7 17v3M17 17v3"/>',
    satelite: '<path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4z"/><path d="M9 21a6 6 0 0 0-6-6"/>',
    rota: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    cifrao: '<circle cx="12" cy="12" r="9.5"/><path d="M15.5 8.5H11a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H8.5"/><path d="M12 6.5v11"/>',
    ferramenta: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z"/>',
    caixa: '<path d="M21 8a2 2 0 0 0-1-1.7l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.7l7 4a2 2 0 0 0 2 0l7-4a2 2 0 0 0 1-1.7z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    escada: '<path d="M3 20h5v-5h5v-5h5V5h3"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    conferir: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    engrenagem: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };
  const ico = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[n] || ""}</svg>`;

  // ===== Estado =====
  const estado = {
    dados: null, historico: [], email: "",
    aberta: null, original: null, rascunho: null, erroDrawer: "", salvando: false, suspendendo: false, motivo: "",
    // senha definida pelo super admin (some ao fechar o painel; nunca vai para o banco além do login)
    senha: { aberta: false, valor: "", trocar: true, salva: "", trocarSalvo: true, confirmou: false },
    busca: "", empresa: "", departamento: "", sistema: "", pend: "",
    aba: "cs", nivel: "admin",
    depEditando: null, depRascunho: null, novoDep: false, novoDepNome: "",
    // níveis novos: regras (carregar_acesso), conferência da troca e o que ainda não foi salvo em cada tela
    acesso: null, comparacao: [],
    permRascunho: {}, salvandoPerm: false,
    depSis: null, depSisR: null,
    ap: { id: null, filtro: "ajustes", busca: "", mud: [], motivo: "", prazo: "", erro: "", salvando: false },
  };

  // ===== Utilidades =====
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CORES = ["#6D4BB5", "#3F6FB5", "#2E8A6E", "#A0563F", "#8A4B8F", "#4B5B7A", "#5B4BA0", "#356F86"];
  const cor = (n) => CORES[[...String(n)].reduce((s, c) => s + c.charCodeAt(0), 0) % CORES.length];
  const iniciais = (n) => (/@/.test(n) ? n[0] : n.split(" ").filter((p) => /\p{L}/u.test(p[0] || "")).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
  const data = (iso) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "nunca");
  const dataHora = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : Infinity);
  const mesmaLista = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const mensagem = (e) => (e && e.message) || "Algo deu errado. Tente de novo.";
  const pessoas = () => estado.dados.pessoas;
  const empresa = (id) => estado.dados.empresas.find((e) => e.id === id);
  const departamento = (id) => estado.dados.departamentos.find((d) => d.id === id);
  const nomeEhEmail = (p) => /@/.test(p.nome || "");
  // Uma pessoa pode estar em mais de um departamento (lista "departamentos"; "departamento" é o antigo, de um só)
  const deps = (p) => p.departamentos || (p.departamento ? [p.departamento] : []);
  const ordemDep = (ids) => estado.dados.departamentos.map((d) => d.id).filter((id) => ids.includes(id));
  const nomesDeps = (p) => ordemDep(deps(p)).map((id) => departamento(id).nome);
  // Uma pessoa pode trabalhar para mais de uma empresa (lista "empresas"; "empresa" é o antigo, de uma só)
  const emps = (p) => p.empresas || (p.empresa ? [p.empresa] : []);
  const ordemEmp = (ids) => estado.dados.empresas.map((e) => e.id).filter((id) => ids.includes(id));
  const nomesEmps = (p) => ordemEmp(emps(p)).map((id) => empresa(id).nome);
  const NIVEL_TM = { leitor: 1, user: 2, admin: 3 };
  // O nível do Transmobile de uma conta (o mais alto dos papéis de lá)
  const nivelTm = (p) => ["admin", "user", "leitor"].find((x) => p.tm.includes(x)) || "";
  const textoNivelTm = (n) => ({
    leitor: "Leitura: consulta os módulos marcados, sem criar, editar nem excluir.",
    user: "Editor: cria e edita nos módulos marcados.",
    admin: "Administrador: tudo, inclusive aprovar, bloquear e excluir acessos do Transmobile.",
  })[n] || "Escolha o nível.";
  const NIVEL_RM = { leitor: 1, editor: 2, admin: 3 };
  // Acesso a cada sistema: CS Flow = cadastro "ativo"; Transmobile = cadastro lá; Roadmap = livre, menos quem a central bloqueou
  const temCs = (p) => !!p.cs_cadastro && p.cs_situacao === "ativo";
  const temRm = (p) => !!p.rm || !p.sem_roadmap;
  const soTm = (p) => !!p.so_transmobile && !temCs(p);
  const TODOS_TM = TM_MODULOS.map(([k]) => k);
  const parado = (p) => diasDesde(p.ultimo_acesso) > 90;
  const duplicada = (p) => !!p.conta_principal || pessoas().some((x) => x.conta_principal === p.id);
  const teste = (p) => emps(p).some((id) => empresa(id) && empresa(id).teste);
  // Pendência "Sem departamento": não conta super admin nem conta suspensa (pedido do usuário, 01/12/2026)
  const semDep = (p) => !deps(p).length && !p.super_admin && !p.suspensa_em;

  function aviso(texto, ruim) {
    document.querySelector(".toast")?.remove();
    const el = document.createElement("div");
    el.className = "toast" + (ruim ? " bad" : "");
    el.setAttribute("role", ruim ? "alert" : "status");
    el.textContent = texto;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ruim ? 6000 : 3500);
  }

  // ===== Banco =====
  async function rpc(fn, args) {
    if (DEMO) return demo.rpc(fn, args);
    const r = await portal.rpc(fn, args || {});
    if (r.error) throw r.error;
    return r.data;
  }
  const ERROS_ADMIN = {
    "propria-conta": "Você não pode suspender a sua própria conta.", "super-admin": "Não é possível suspender um super admin.",
    motivo: "Escreva o motivo da suspensão.", "sem-permissao": "Só o super admin do portal pode fazer isso.",
    "sem-sessao": "A sua sessão terminou. Entre de novo no portal.", "nao-encontrada": "Conta não encontrada.",
    "senha-fraca": "A senha precisa ter de 8 a 72 caracteres, com letras e números.",
  };
  async function acaoAdmin(corpo) {
    if (DEMO) return demo.admin(corpo);
    const r = await sb.functions.invoke("portal-admin", { body: corpo });
    if (r.error) {
      let codigo = "";
      try { codigo = (await r.error.context.json()).erro || ""; } catch (e) { /* sem corpo */ }
      throw new Error(ERROS_ADMIN[codigo] || "Não foi possível concluir. Tente de novo.");
    }
    return r.data;
  }
  async function recarregar() {
    // Os níveis novos não travam o resto: se falharem, a central abre como antes e as telas deles avisam
    const [d, h, a, c] = await Promise.all([rpc("carregar"), rpc("listar_historico", { p_limite: 300 }),
      rpc("carregar_acesso").catch((e) => { console.warn("Níveis novos:", e); return null; }),
      rpc("comparar_cs_flow").catch((e) => { console.warn("Conferência da troca:", e); return null; })]);
    estado.dados = d;
    estado.historico = h || [];
    estado.acesso = a;
    estado.comparacao = c || [];
  }

  // ===== Níveis na tabela =====
  function nvPortal(p) { return p.super_admin ? '<span class="nv nv-adm">Super admin</span>' : '<span class="nv nv-ler">Usuário</span>'; }
  function nvCs(p) {
    if (!temCs(p)) return '<span class="nv nv-nao">Sem acesso</span>';
    // Desde 15/12/2026 vale o nível (departamento, ajustes); sem os níveis carregados, os papéis como antes
    if (estado.acesso) {
      const n = calcAcesso(p).nivel;
      const sup = p.cs.includes("super_admin") && !p.super_admin ? '<span class="na">+ Super admin do sistema</span>' : "";
      return `<span class="nv ${n >= 4 ? "nv-adm" : n === 1 ? "nv-ler" : "nv-edit"}">${esc(nomeNivel(n))}</span>${sup}`;
    }
    if (!p.cs.length) return '<span class="nv nv-nao">Sem papel</span>';
    return p.cs.map((r) => `<span class="nv ${r === "super_admin" || r === "admin" ? "nv-adm" : r === "user" || r === "leitor" ? "nv-ler" : "nv-edit"}">${esc(ROTULO_CS[r] || r)}</span>`).join("");
  }
  // O Super admin do portal é o nível mais alto em todos os sistemas (17/12/2026): lá ele é Administrador
  const NV_SUPER = '<span class="nv nv-adm">Super admin</span>';
  const textoSuperSistema = (extra) => `Tudo em todos os sistemas: é o Super admin do portal. Aqui é sempre Administrador${extra}, e esse nível não muda por pessoa.`;
  function nvTm(p) {
    if (!p.tm_cadastro) return '<span class="nv nv-nao">Sem acesso</span>';
    const nivel = nivelTm(p);
    return (p.super_admin ? NV_SUPER : nivel ? `<span class="nv ${nivel === "admin" ? "nv-adm" : nivel === "user" ? "nv-edit" : "nv-ler"}">${ROTULO_TM[nivel]}</span>` : '<span class="nv nv-nao">Sem nível</span>')
      + `<span class="na">${p.tm_modulos.length} de ${TM_MODULOS.length} módulos</span>`;
  }
  function nvRm(p) {
    if (p.super_admin && p.rm) return NV_SUPER;
    if (!p.rm) return p.sem_roadmap ? '<span class="nv nv-nao">Sem acesso</span>' : '<span class="nv nv-livre">Ainda não entrou</span>';
    return `<span class="nv ${p.rm === "admin" ? "nv-adm" : p.rm === "editor" ? "nv-edit" : "nv-ler"}">${ROTULO_RM[p.rm]}</span>`;
  }
  function situacao(p) {
    if (p.suspensa_em) return '<span class="sit sit-bad">Suspensa</span>';
    if (duplicada(p)) return '<span class="sit sit-aviso">Conta duplicada</span>';
    if (nomeEhEmail(p)) return '<span class="sit sit-aviso">Nome é o e-mail</span>';
    if (teste(p)) return '<span class="sit sit-aviso">Conta de teste</span>';
    if (soTm(p)) return '<span class="sit sit-aviso">Só Transmobile</span>';
    return '<span class="sit sit-ok">Ativa</span>';
  }

  // ===== Lateral =====
  const NAV = [["geral", "Visão geral", "painel"], ["pessoas", "Pessoas", "pessoas"], ["niveis", "Níveis de acesso", "escudo"],
    ["modulos", "Módulos", "grade"], ["departamentos", "Departamentos e perfis", "predio"], ["historico", "Histórico", "relogio"]];
  const NAV_NOVO = [["niveis-hierarquicos", "Níveis hierárquicos", "escada"], ["permissoes", "Permissões", "chave"],
    ["acesso-pessoa", "Acesso por pessoa", "pessoa"]];
  // A Conferência da troca saiu do menu depois da troca (15/12/2026); o endereço #conferencia continua abrindo
  const BREVE = ["Quadrantes do portal", "E-mails do login", "Empresas", "Integrações"];
  function lateral(atual) {
    const pend = pessoas().filter(semDep).length;
    const comAjuste = estado.acesso ? new Set(estado.acesso.ajustes.map((a) => a.user_id)).size : 0;
    const link = ([id, rot, ic], extra) => `<a href="#${id}" ${id === atual ? 'aria-current="page"' : ""}>${ico(ic)}${rot}${extra || ""}</a>`;
    return `<aside class="lateral"><nav class="grupo-l" aria-label="Seções da central"><small>Permissões</small>
      ${NAV.map((n) => link(n, n[0] === "pessoas" && pend ? `<span class="n" title="Pessoas sem departamento">${pend}</span>` : "")).join("")}
    </nav><nav class="grupo-l" aria-label="Níveis novos"><small>Níveis novos <em class="selo-previa selo-vigor">Em vigor</em></small>
      ${NAV_NOVO.map((n) => link(n, n[0] === "acesso-pessoa" && comAjuste ? `<span class="n n-neutro" title="Pessoas com ajustes">${comAjuste}</span>` : "")).join("")}
    </nav><div class="grupo-l"><small>Próximos ajustes</small>${BREVE.map((b) => `<span class="breve">${b}<em>Em breve</em></span>`).join("")}</div></aside>`;
  }

  // ===== Visão geral =====
  function vistaGeral() {
    const ps = pessoas();
    const porEmpresa = estado.dados.empresas.map((e) => `${ps.filter((p) => emps(p).includes(e.id)).length} ${e.nome}`).join(" · ");
    const nasDuas = ps.filter((p) => emps(p).filter((id) => empresa(id) && !empresa(id).teste).length > 1).length;
    const comDep = ps.filter((p) => deps(p).length).length;
    const itens = [
      ["semdep", ps.filter(semDep).length, "Sem departamento", "Ligue cada pessoa a um ou mais departamentos: o perfil deles sugere o nível em cada sistema. Super admins e contas suspensas não entram nesta conta."],
      ["nomeemail", ps.filter(nomeEhEmail).length, "Nome é o e-mail", "O nome aparece assim nas listas de responsável de todos os sistemas."],
      ["duplicada", ps.filter(duplicada).length, "Contas duplicadas", "A mesma pessoa com mais de uma conta. A união das contas chega na Fase 3."],
      ["sotm", ps.filter(soTm).length, "Só do Transmobile", "Contas criadas no Transmobile, sem acesso ao Projetos Transdata. Dá para liberar no painel da pessoa."],
      ["parado", ps.filter(parado).length, "Sem entrar há mais de 90 dias", "Contas que talvez possam ser suspensas."],
      ["suspensa", ps.filter((p) => p.suspensa_em).length, "Suspensas", "Não entram em nenhum sistema até alguém reativar."],
    ];
    return `<div class="cab-v"><div><h1>Visão geral</h1><p>Quem acessa o quê no portal e em cada sistema, num lugar só. Cada sistema continua com os seus níveis; aqui é o lugar de ajustar.</p></div></div>
      <section class="kpis" aria-label="Números">
        <div class="bloco kpi"><small>Contas</small><b>${ps.length}</b><span>no login único</span></div>
        <div class="bloco kpi"><small>Empresas</small><b>${estado.dados.empresas.filter((e) => !e.teste).length}</b><span>${esc(porEmpresa)}${nasDuas ? ` · ${nasDuas} em mais de uma` : ""}</span></div>
        <div class="bloco kpi"><small>Departamentos</small><b>${estado.dados.departamentos.filter((d) => d.ativo).length}</b><span>${comDep} ${comDep === 1 ? "pessoa ligada" : "pessoas ligadas"}</span></div>
        <div class="bloco kpi"><small>Alterações</small><b>${estado.historico.length}</b><span>no histórico</span></div>
      </section>
      <section class="bloco" aria-labelledby="t-pend"><div class="bloco-cab"><div class="esp"><h2 id="t-pend">Pendências</h2><p>Clique para ver as pessoas de cada uma.</p></div></div>
        <ul class="pend">${itens.map(([id, n, t, d]) => `<li><span class="marca-p${n ? (id === "suspensa" ? " bad" : "") : " ok"}">${n}</span><div><b>${t}</b><span>${d}</span></div>${n ? `<button type="button" class="link" data-ver-pend="${id}">Ver as contas</button>` : ""}</li>`).join("")}</ul>
      </section>`;
  }

  // ===== Pessoas =====
  function passaPend(p, id) {
    switch (id) {
      case "semdep": return semDep(p);
      case "nomeemail": return nomeEhEmail(p);
      case "duplicada": return duplicada(p);
      case "sotm": return soTm(p);
      case "parado": return parado(p);
      case "suspensa": return !!p.suspensa_em;
      default: return true;
    }
  }
  function vistaPessoas() {
    const termo = estado.busca.trim().toLowerCase();
    const ps = pessoas().filter((p) => {
      if (termo && !`${p.nome} ${p.email} ${p.cargo || ""}`.toLowerCase().includes(termo)) return false;
      if (estado.empresa === "-" ? emps(p).length : estado.empresa && !emps(p).includes(estado.empresa)) return false;
      if (estado.departamento === "-" ? deps(p).length : estado.departamento && !deps(p).includes(estado.departamento)) return false;
      if (estado.sistema === "cs" && !temCs(p)) return false;
      if (estado.sistema === "tm" && !p.tm_cadastro) return false;
      if (estado.sistema === "rm" && !p.rm) return false;
      return passaPend(p, estado.pend);
    });
    const chip = (id, rot) => { const n = pessoas().filter((p) => passaPend(p, id)).length; return n ? `<button type="button" class="chip-f" data-pend="${id}" aria-pressed="${estado.pend === id}">${rot} · ${n}</button>` : ""; };
    const opc = (v, r, atual) => `<option value="${esc(v)}" ${v === atual ? "selected" : ""}>${esc(r)}</option>`;
    return `<div class="cab-v"><div><h1>Pessoas</h1><p>Todas as contas do login único, com o nível de cada uma em cada sistema. Clique numa pessoa para ajustar.</p></div></div>
      <section class="bloco" aria-label="Lista de pessoas">
        <div class="filtros">
          <div class="campo-f busca"><label for="f-busca">Buscar</label><input id="f-busca" type="search" placeholder="Nome, e-mail ou cargo" value="${esc(estado.busca)}" autocomplete="off"></div>
          <div class="campo-f"><label for="f-emp">Empresa</label><select id="f-emp">${opc("", "Todas", estado.empresa)}${estado.dados.empresas.map((e) => opc(e.id, e.nome, estado.empresa)).join("")}${opc("-", "Sem empresa", estado.empresa)}</select></div>
          <div class="campo-f"><label for="f-dep">Departamento</label><select id="f-dep">${opc("", "Todos", estado.departamento)}${estado.dados.departamentos.map((d) => opc(d.id, d.nome, estado.departamento)).join("")}${opc("-", "Sem departamento", estado.departamento)}</select></div>
          <div class="campo-f"><label for="f-sis">Sistema</label><select id="f-sis">${opc("", "Todos", estado.sistema)}${opc("cs", "Com acesso ao Projetos Transdata", estado.sistema)}${opc("tm", "Com cadastro no Transmobile", estado.sistema)}${opc("rm", "Já entrou na Melhoria Contínua", estado.sistema)}</select></div>
        </div>
        <div class="chips"><span>Pendências:</span>${chip("semdep", "Sem departamento")}${chip("nomeemail", "Nome é o e-mail")}${chip("duplicada", "Conta duplicada")}${chip("sotm", "Só Transmobile")}${chip("parado", "Sem entrar há 90 dias")}${chip("suspensa", "Suspensas")}</div>
        ${ps.length ? `<div class="rolagem"><table>
          <thead><tr><th>Pessoa</th><th>Empresas</th><th>Departamentos</th><th>Portal</th><th>Projetos Transdata<small>CS Flow</small></th><th>Projetos Transmobile</th><th>Melhoria Contínua<small>Roadmap</small></th><th>Situação</th><th>Último acesso</th></tr></thead>
          <tbody>${ps.map((p) => `<tr class="linha${p.suspensa_em ? " suspensa" : ""}" tabindex="0" data-pessoa="${p.id}">
            <td><div class="pessoa"><span class="av" style="background:${cor(p.nome)}">${esc(iniciais(p.nome))}</span><div><b>${esc(p.nome)}</b><span>${esc(p.email)}${p.cargo ? ` · ${esc(p.cargo)}` : ""}</span></div></div></td>
            <td>${emps(p).length ? esc(nomesEmps(p).join(", ")) : '<span class="vazio-c">Sem empresa</span>'}</td>
            <td>${deps(p).length ? esc(nomesDeps(p).join(", ")) : '<span class="vazio-c">Sem departamento</span>'}</td>
            <td>${nvPortal(p)}</td><td>${nvCs(p)}</td><td>${nvTm(p)}</td><td>${nvRm(p)}</td><td>${situacao(p)}</td><td>${data(p.ultimo_acesso)}</td></tr>`).join("")}</tbody>
        </table></div>` : '<p class="vazio-bloco">Nenhuma conta com estes filtros.</p>'}
        <div class="rod-tab">${ps.length} de ${pessoas().length} contas. Os relatórios (Gestão de Contratos, Assistência Técnica e Estoques) continuam abertos para todos.</div>
      </section>`;
  }

  // ===== Painel da pessoa =====
  function rascunhoDe(p) {
    return {
      nome: nomeEhEmail(p) ? "" : p.nome, empresas: ordemEmp(emps(p)), departamentos: ordemDep(deps(p)), cargo: p.cargo || "",
      cs_acesso: temCs(p), cs: [...p.cs],
      tm_acesso: !!p.tm_cadastro, tm: nivelTm(p), tm_modulos: [...p.tm_modulos],
      rm_acesso: temRm(p), rm: p.rm || "",
      responde_a: (estado.acesso && estado.acesso.responde_a[p.id]) || "",
      // nível do Projetos Transdata escolhido para a pessoa (ajuste de nível); null = o do departamento
      cs_nivel: (!p.super_admin && (ajusteNivelCs(p) || {}).nivel) || null,
    };
  }
  // Ligar ou desligar a chave de acesso de um sistema no painel. Ao ligar, já sugere o nível de entrada.
  function mudarAcesso(p, sis, ligado) {
    const r = estado.rascunho, o = estado.original;
    r[`${sis}_acesso`] = ligado;
    if (!ligado) return;
    // o super admin entra como Administrador, com todos os módulos (a trava de salvar_pessoa não aceita menos)
    if (p.super_admin) {
      if (sis === "tm") { r.tm = "admin"; r.tm_modulos = [...TODOS_TM]; }
      if (sis === "rm") r.rm = "admin";
    }
    if (sis === "cs" && !r.cs.length) r.cs = o.cs.length ? [...o.cs] : ["leitor"];
    if (sis === "tm") {
      if (!r.tm) r.tm = o.tm || "user";
      if (!r.tm_modulos.length) r.tm_modulos = o.tm_modulos.length ? [...o.tm_modulos] : [...TODOS_TM];
    }
    if (sis === "rm" && !r.rm && p.sem_roadmap) r.rm = "editor";
  }
  function abrirPessoa(id) {
    const p = pessoas().find((x) => x.id === id);
    if (!p) return;
    estado.aberta = id;
    estado.original = rascunhoDe(p);
    estado.rascunho = rascunhoDe(p);
    estado.erroDrawer = ""; estado.suspendendo = false; estado.motivo = ""; limparSenha();
    desenhar();
    setTimeout(() => $(".drawer .x")?.focus(), 0);
  }
  function fecharPessoa() { estado.aberta = null; estado.rascunho = null; estado.original = null; limparSenha(); desenhar(); }
  function limparSenha() { estado.senha = { aberta: false, valor: "", trocar: true, salva: "", trocarSalvo: true, confirmou: false }; }
  function mudancas(p) {
    const o = estado.original, r = estado.rascunho, d = {};
    if (r.nome.trim() && r.nome.trim() !== o.nome) d.nome = r.nome.trim();
    if (!mesmaLista(r.empresas, o.empresas)) d.empresas = r.empresas;
    if (!mesmaLista(r.departamentos, o.departamentos)) d.departamentos = r.departamentos;
    if (r.cargo.trim() !== o.cargo) d.cargo = r.cargo.trim();
    if (r.cs_acesso !== o.cs_acesso) d.cs_acesso = r.cs_acesso;
    if (r.cs_acesso && !mesmaLista(r.cs, o.cs)) d.cs = r.cs;
    if (r.tm_acesso !== o.tm_acesso) d.tm_acesso = r.tm_acesso;
    if (r.tm_acesso && r.tm && r.tm !== o.tm) d.tm = r.tm;
    if (r.tm_acesso && !mesmaLista(r.tm_modulos, o.tm_modulos)) d.tm_modulos = r.tm_modulos;
    if (!r.rm_acesso) { if (o.rm_acesso) d.rm = "nenhum"; }
    else if (r.rm && r.rm !== o.rm) d.rm = r.rm;
    if (estado.acesso && r.responde_a !== o.responde_a) d.responde_a = r.responde_a || null;
    // o nível escolhido igual ao do departamento não vira ajuste (desfaz o que houver)
    if (estado.acesso && r.cs_acesso && !p.super_admin && r.cs_nivel !== o.cs_nivel) {
      const novo = r.cs_nivel === nivelPelosDeps(r.departamentos).nivel ? null : r.cs_nivel;
      if (novo !== o.cs_nivel) d.cs_nivel = novo;
    }
    return d;
  }
  // Conta o que a pessoa vê como alteração: dar o acesso já com o nível de entrada é uma só.
  const totalMudancas = (d) => Object.keys(d).filter((k) =>
    !((k === "cs" && "cs_acesso" in d) || ((k === "tm" || k === "tm_modulos") && "tm_acesso" in d))).length;
  const textoSalvar = (n) => (n ? `Salvar ${n === 1 ? "a alteração" : `as ${n} alterações`}` : "Salvar alterações");
  // No Transmobile e na Melhoria Contínua, o nível mais alto entre os departamentos. O Projetos Transdata não
  // entra: lá o nível vem dos departamentos ao salvar (níveis novos, desde 15/12/2026).
  function aplicarPerfil(p) {
    const lista = ordemDep(estado.rascunho.departamentos).map(departamento);
    if (!lista.length) { aviso("Marque pelo menos um departamento.", true); return; }
    const perfis = lista.map((d) => d.perfil || {});
    const maior = (campo, escala) => perfis.map((x) => x[campo]).filter((v) => escala[v]).sort((a, b) => escala[b] - escala[a])[0];
    const tm = maior("transmobile", NIVEL_TM);
    const rm = maior("roadmap", NIVEL_RM);
    const feito = [];
    const r = estado.rascunho;
    // o perfil só preenche o nível dos sistemas em que a chave está ligada; não dá nem tira acesso.
    // O super admin fica Administrador em todos os sistemas: o perfil não baixa o nível dele.
    if (tm && r.tm_acesso && !p.super_admin) { r.tm = tm; feito.push(`Transmobile: ${ROTULO_TM[tm]}`); }
    if (rm && r.rm_acesso && !p.super_admin) { r.rm = rm; feito.push(`Melhoria Contínua: ${ROTULO_RM[rm]}`); }
    desenhar();
    const nomes = lista.map((d) => d.nome).join(" + ");
    aviso(feito.length ? `Perfil de ${nomes} no formulário (${feito.join("; ")}). Confira e salve.` : `O perfil de ${nomes} não muda nada nesta conta.`);
  }
  function seletor(id, campo, opcoes, atual, extra) {
    return `<select id="${id}" data-campo="${campo}" ${extra || ""}>${opcoes.map(([v, r]) => `<option value="${esc(v)}" ${v === atual ? "selected" : ""}>${esc(r)}</option>`).join("")}</select>`;
  }
  // "no Projetos Transdata", mas "na Melhoria Contínua"
  const feminino = (sistema) => sistema === "Melhoria Contínua";
  // Chave "Com acesso / Sem acesso" de cada sistema
  // (travada: o super admin tem acesso a todos os sistemas e a chave não desliga)
  function chave(sis, ligado, sistema, travada) {
    return `<label class="chave"${travada ? ' title="O Super admin do portal tem acesso a todos os sistemas"' : ""}><input type="checkbox" role="switch" data-acesso="${sis}" ${ligado ? "checked" : ""} ${travada ? "disabled" : ""} aria-label="Acesso ${feminino(sistema) ? "à" : "ao"} ${sistema}"><span class="trilho" aria-hidden="true"></span><span class="txt">${ligado ? "Com acesso" : "Sem acesso"}</span></label>`;
  }
  // No painel do super admin, no lugar do seletor de nível do Transmobile e da Melhoria Contínua
  const linhaSuperSistema = (sistema, extra) => `<p class="nivel-novo">Nível: <b>Super admin</b> (do portal). ${feminino(sistema) ? "Na" : "No"} ${sistema} ele é Administrador${extra || ""}, e o nível não muda por aqui enquanto for super admin.</p>`;
  // O que acontece ao salvar, quando a chave mudou
  function avisoAcesso(p, sis, sistema, perde) {
    const ligado = estado.rascunho[`${sis}_acesso`];
    if (ligado === estado.original[`${sis}_acesso`]) return "";
    const quem = esc(nomeEhEmail(p) ? p.email : p.nome.split(" ")[0]);
    const em = feminino(sistema) ? "na" : "no";
    return ligado
      ? `<div class="aviso-d ok">Ao salvar, ${quem} passa a entrar ${em} ${sistema}.</div>`
      : `<div class="aviso-d">Ao salvar, ${quem} deixa de entrar ${em} ${sistema}. ${perde}</div>`;
  }
  function drawerPessoa(p) {
    const r = estado.rascunho;
    const principal = p.conta_principal && pessoas().find((x) => x.id === p.conta_principal);
    const extras = pessoas().filter((x) => x.conta_principal === p.id);
    const souEu = p.email === estado.email;
    const n = totalMudancas(mudancas(p));
    return `<div class="veu" data-acao="fechar"></div>
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="t-drawer">
      <div class="drawer-topo"><span class="av" style="background:${cor(p.nome)}">${esc(iniciais(p.nome))}</span>
        <div><h2 id="t-drawer">${esc(p.nome)}</h2><p>${esc(p.email)} · último acesso ${data(p.ultimo_acesso)}</p></div>
        <button type="button" class="x" data-acao="fechar" aria-label="Fechar">${ico("x")}</button></div>
      <div class="drawer-corpo">
        ${p.suspensa_em ? `<div class="aviso-d bad"><b>Acesso suspenso</b> desde ${data(p.suspensa_em)}${p.motivo_suspensao ? `: ${esc(p.motivo_suspensao)}` : ""}. A pessoa não entra em nenhum sistema.</div>` : ""}
        ${nomeEhEmail(p) ? '<div class="aviso-d">O nome desta conta é o e-mail. Escreva o nome: ele aparece nas listas de responsável de todos os sistemas.</div>' : ""}
        ${principal ? `<div class="aviso-d">Conta duplicada de <b>${esc(principal.email)}</b>. A união das contas chega na Fase 3.</div>` : ""}
        ${extras.length ? `<div class="aviso-d">Esta pessoa tem outra conta: <b>${extras.map((x) => esc(x.email)).join(", ")}</b>. A união das contas chega na Fase 3.</div>` : ""}
        ${estado.erroDrawer ? `<div class="erro-d" role="alert">${esc(estado.erroDrawer)}</div>` : ""}
        <section class="sec-d"><h3>Dados da pessoa</h3>
          <div class="linha-d"><label for="d-nome">Nome</label><input type="text" id="d-nome" data-campo="nome" value="${esc(r.nome)}" placeholder="${esc(nomeEhEmail(p) ? "Nome completo" : p.nome)}" autocomplete="off"></div>
          <div class="linha-d linha-topo"><span id="d-emp-rotulo">Empresas</span>
            <div class="marcas" role="group" aria-labelledby="d-emp-rotulo">${estado.dados.empresas.map((e) => `<label><input type="checkbox" data-emp-pessoa="${e.id}" ${r.empresas.includes(e.id) ? "checked" : ""}> ${esc(e.nome)}${e.teste ? " (só para testes)" : ""}</label>`).join("")}</div></div>
          <div class="linha-d linha-topo"><span id="d-dep-rotulo">Departamentos</span>
            <div class="marcas" role="group" aria-labelledby="d-dep-rotulo">${estado.dados.departamentos.filter((d) => d.ativo || r.departamentos.includes(d.id)).map((d) => `<label><input type="checkbox" data-dep-pessoa="${d.id}" ${r.departamentos.includes(d.id) ? "checked" : ""}> ${esc(d.nome)}</label>`).join("")}</div></div>
          <div class="linha-d"><span></span><button type="button" class="btn btn-c btn-sm" data-acao="aplicar-perfil" ${r.departamentos.length ? "" : "disabled"}>${r.departamentos.length > 1 ? "Aplicar o perfil dos departamentos" : "Aplicar o perfil do departamento"}</button></div>
          <p>Marque um ou mais. No Projetos Transdata, os módulos vêm dos departamentos, e o nível também, a menos que você escolha outro abaixo. O perfil preenche abaixo o nível no Transmobile e na Melhoria Contínua (com vários departamentos, o mais alto). Nada muda até você salvar.</p>
          <div class="linha-d"><label for="d-cargo">Cargo</label><input type="text" id="d-cargo" data-campo="cargo" value="${esc(r.cargo)}" placeholder="Ex.: Analista de projetos" autocomplete="off"></div>
          ${estado.acesso ? `<div class="linha-d"><label for="d-resp">Responde a</label>${seletor("d-resp", "responde_a",
            [["", "Ninguém"], ...pessoas().filter((x) => x.id !== p.id && (!x.suspensa_em || x.id === r.responde_a)).map((x) => [x.id, x.nome])], r.responde_a)}</div>
          <p>O gestor da pessoa. Nos níveis novos, quem tem o alcance "da equipe" altera também o que é de quem responde a ele.</p>` : ""}
        </section>
        <section class="sec-d"><h3>${ico("engrenagem")}Portal</h3>
          <p>${p.super_admin ? "Super admin: vê esta central e todos os quadrantes, e é o nível mais alto em todos os sistemas." :"Usuário: vê os quadrantes do portal e entra nos sistemas com o nível de cada um."}</p>
        </section>
        ${secaoSenha(p, souEu)}
        <section class="sec-d"><div class="sec-cab"><h3>${ico("onibus")}Projetos Transdata <small>CS Flow</small></h3>${chave("cs", r.cs_acesso, "Projetos Transdata", p.super_admin && estado.original.cs_acesso)}</div>
          ${avisoAcesso(p, "cs", "Projetos Transdata", "O acesso lá é retirado, e o sistema mostra o aviso de acesso pendente.")}
          ${r.cs_acesso ? `${blocoNivelCs(p)}
            ${p.super_admin ? "" : `<div class="marcas"><label><input type="checkbox" data-cs="super_admin" ${r.cs.includes("super_admin") ? "checked" : ""}> Super admin do Projetos Transdata</label></div>
            <p>Abre também a Gestão Operacional e o assistente de IA dos projetos. Não muda o nível.</p>`}
            ${p.cs_cadastro ? "" : "<p>A conta ganha o cadastro no Projetos Transdata, na empresa Transdata.</p>"}`
            : `<p>${p.cs_cadastro ? "Sem acesso: ao abrir o Projetos Transdata, a pessoa vê o aviso de acesso pendente." : "Sem acesso: esta conta ainda não tem cadastro no Projetos Transdata."} Ligue a chave para liberar.</p>`}
        </section>
        <section class="sec-d"><div class="sec-cab"><h3>${ico("satelite")}Projetos Transmobile</h3>${chave("tm", r.tm_acesso, "Projetos Transmobile", p.super_admin && estado.original.tm_acesso)}</div>
          ${avisoAcesso(p, "tm", "Projetos Transmobile", "O nível e os módulos liberados lá são apagados.")}
          ${r.tm_acesso && p.super_admin ? linhaSuperSistema("Projetos Transmobile", `, com ${r.tm_modulos.length === TM_MODULOS.length ? "todos os módulos" : `${r.tm_modulos.length} de ${TM_MODULOS.length} módulos`}`)
          : r.tm_acesso ? `<div class="linha-d"><label for="d-tm">Nível</label>${seletor("d-tm", "tm", [...(r.tm ? [] : [["", "Sem nível"]]), ...Object.entries(ROTULO_TM)], r.tm)}</div>
            <p id="d-tm-desc">${textoNivelTm(r.tm)}</p>
            <div class="marcas" role="group" aria-label="Módulos do Transmobile">${TM_MODULOS.map(([k, rot]) => `<label><input type="checkbox" data-tm-mod="${k}" ${r.tm_modulos.includes(k) ? "checked" : ""}> ${rot}</label>`).join("")}</div>`
            : "<p>Sem acesso ao Projetos Transmobile. Ligue a chave para liberar: a pessoa entra como Editor, com os módulos que você marcar.</p>"}
        </section>
        <section class="sec-d"><div class="sec-cab"><h3>${ico("rota")}Melhoria Contínua <small>Roadmap</small></h3>${chave("rm", r.rm_acesso, "Melhoria Contínua", p.super_admin && estado.original.rm_acesso)}</div>
          ${avisoAcesso(p, "rm", "Melhoria Contínua", "O acesso livre deixa de valer para esta conta.")}
          ${r.rm_acesso && p.super_admin ? linhaSuperSistema("Melhoria Contínua")
          : r.rm_acesso ? `<div class="linha-d"><label for="d-rm">Nível</label>${seletor("d-rm", "rm", [...(r.rm ? [] : [["", "Ainda não entrou (vira editor ao entrar)"]]), ["leitor", "Leitura"], ["editor", "Editor"], ["admin", "Administrador"]], r.rm)}</div>
            <p>O acesso é livre: quem entra pela primeira vez vira editor. Aqui você ajusta o nível ou tira o acesso.</p>`
            : "<p>Sem acesso: o acesso livre não vale para esta conta. Ligue a chave para liberar de novo.</p>"}
        </section>
        ${estado.suspendendo ? `<section class="sec-d"><h3>Suspender o acesso em todos os sistemas</h3>
          <p>${esc(p.nome)} não consegue mais entrar no portal, no Projetos Transdata, no Transmobile nem na Melhoria Contínua. Dá para reativar depois.</p>
          <div class="suspender-form"><label for="d-motivo"><b>Motivo</b> (fica no histórico)</label><textarea id="d-motivo" data-campo-motivo>${esc(estado.motivo)}</textarea>
          <div><button type="button" class="btn btn-perigo-cheio" data-acao="confirmar-suspensao" ${estado.salvando ? "disabled" : ""}>Suspender ${esc(p.nome.split(" ")[0])}</button>
          <button type="button" class="btn btn-c" data-acao="cancelar-suspensao">Cancelar</button></div></div></section>` : ""}
      </div>
      <div class="drawer-rodape">
        ${p.suspensa_em
          ? `<button type="button" class="btn btn-c" data-acao="reativar" ${estado.salvando ? "disabled" : ""}>Reativar o acesso</button>`
          : `<button type="button" class="btn btn-perigo" data-acao="suspender" ${souEu || p.super_admin ? `disabled title="${souEu ? "Você não pode suspender a sua própria conta" : "Não é possível suspender um super admin"}"` : ""}>Suspender em todos os sistemas</button>`}
        <button type="button" class="btn btn-c" data-acao="fechar">Cancelar</button>
        <button type="button" class="btn btn-p" data-acao="salvar" ${estado.salvando || !n ? "disabled" : ""}>${estado.salvando ? "Salvando…" : textoSalvar(n)}</button>
      </div>
    </aside>`;
  }
  // ===== Senha definida pelo super admin (03/12/2026) =====
  // Para quando o e-mail de "Esqueci minha senha" não chega: o super admin define a senha e passa por telefone.
  // Senha gerada: fácil de ditar (sem 0/O, 1/l/I), ex.: kmrt-4827-hpx
  function gerarSenha() {
    const sorteio = (letras, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => letras[x % letras.length]).join("");
    return `${sorteio("abcdefghjkmnpqrstuvwxyz", 4)}-${sorteio("23456789", 4)}-${sorteio("abcdefghjkmnpqrstuvwxyz", 3)}`;
  }
  const senhaBoa = (v) => v.length >= 8 && v.length <= 72 && /[a-z]/i.test(v) && /[0-9]/.test(v);
  function secaoSenha(p, souEu) {
    const s = estado.senha;
    const quem = esc(nomeEhEmail(p) ? p.email : p.nome.split(" ")[0]);
    const suspensa = p.suspensa_em ? `<div class="aviso-d">A conta está suspensa: a senha nova só vale depois de reativar o acesso.</div>` : "";
    let corpo;
    if (souEu) corpo = "<p>Para trocar a sua própria senha, use \"Minha conta\" no rodapé do portal.</p>";
    else if (p.super_admin) corpo = "<p>A senha de outro super admin não é definida por aqui: ele troca em \"Minha conta\", no portal.</p>";
    else if (s.salva) {
      corpo = `<div class="aviso-d ok">Senha nova de ${quem} salva${s.confirmou ? " e conta confirmada (o e-mail de cadastro não tinha sido confirmado)" : ""}. Passe a senha à pessoa por telefone ou pessoalmente:</div>
        <div class="senha-pronta"><code id="d-senha-salva">${esc(s.salva)}</code><button type="button" class="btn btn-c btn-sm" data-acao="copiar-senha">Copiar</button></div>
        <p>${s.trocarSalvo ? `Ao entrar com ela, ${quem} cria uma senha só dela.` : "Ela vale até a pessoa trocar em \"Minha conta\"."} A senha não fica guardada em lugar nenhum: some ao fechar este painel.</p>`;
    } else if (s.aberta) {
      corpo = `${suspensa}<form class="senha-form" data-form-senha novalidate>
          <label for="d-senha"><b>Nova senha</b></label>
          <div class="senha-linha"><input type="text" id="d-senha" data-campo-senha value="${esc(s.valor)}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="72" aria-describedby="d-senha-dica">
            <button type="button" class="btn btn-c" data-acao="gerar-senha">Gerar</button></div>
          <p id="d-senha-dica">Pelo menos 8 caracteres, com letras e números. "Gerar" cria uma senha fácil de ditar por telefone.</p>
          <label class="marca-senha"><input type="checkbox" data-trocar-senha ${s.trocar ? "checked" : ""}> Pedir para ${quem} trocar a senha no próximo acesso</label>
          <div class="senha-botoes"><button type="submit" class="btn btn-p" ${estado.salvando ? "disabled" : ""}>${estado.salvando ? "Salvando…" : "Salvar nova senha"}</button>
            <button type="button" class="btn btn-c" data-acao="cancelar-senha">Cancelar</button></div>
        </form>`;
    } else {
      corpo = `${suspensa}<p>Vale para o portal e todos os sistemas. Use quando o e-mail de "Esqueci minha senha" não chega para a pessoa.</p>
        <div><button type="button" class="btn btn-c" data-acao="definir-senha">Definir nova senha</button></div>`;
    }
    return `<section class="sec-d"><h3>${ico("chave")}Senha de acesso</h3>${corpo}</section>`;
  }
  async function definirSenha(p) {
    const s = estado.senha;
    if (!senhaBoa(s.valor)) {
      estado.erroDrawer = "A senha precisa ter de 8 a 72 caracteres, com letras e números.";
      desenhar(); $("#d-senha")?.focus(); return;
    }
    estado.salvando = true; estado.erroDrawer = ""; desenhar();
    try {
      const r = await acaoAdmin({ acao: "definir_senha", user_id: p.id, senha: s.valor, trocar: s.trocar });
      estado.senha = { aberta: false, valor: "", trocar: s.trocar, salva: s.valor, trocarSalvo: s.trocar, confirmou: !!(r && r.email_confirmado) };
      estado.salvando = false;
      try { estado.historico = (await rpc("listar_historico", { p_limite: 300 })) || estado.historico; } catch (e) { /* o histórico atualiza na próxima carga */ }
      desenhar();
      $('[data-acao="copiar-senha"]')?.focus();
      aviso(`Senha de ${p.nome} definida e registrada no histórico (sem a senha).`);
    } catch (e) {
      estado.salvando = false; estado.erroDrawer = mensagem(e); desenhar(); $("#d-senha")?.focus();
    }
  }

  async function salvarPessoa(p) {
    const d = mudancas(p);
    const n = totalMudancas(d);
    if (!n) return;
    const r = estado.rascunho;
    const falta = r.tm_acesso && !r.tm ? "Escolha o nível no Projetos Transmobile, ou desligue o acesso." : "";
    if (falta) { estado.erroDrawer = falta; desenhar(); return; }
    estado.salvando = true; estado.erroDrawer = ""; desenhar();
    try {
      // "Responde a" e o nível do Projetos Transdata são dos níveis novos e têm as funções deles; o resto vai
      // junto em salvar_pessoa (primeiro, porque ela dá o acesso e muda os departamentos)
      const { responde_a, cs_nivel, ...resto } = d;
      if (Object.keys(resto).length) await rpc("salvar_pessoa", { p_user: p.id, p_dados: resto });
      if ("responde_a" in d) await rpc("definir_responde_a", { p_user: p.id, p_gestor: responde_a });
      if ("cs_nivel" in d) {
        await rpc("salvar_ajustes", { p_user: p.id, p_sistema: SIS, p_vale_ate: null,
          p_mudancas: [cs_nivel ? { tipo: "nivel", nivel: cs_nivel } : { tipo: "nivel", remover: true }],
          p_motivo: cs_nivel ? "Nível escolhido na ficha da pessoa." : null });
      }
      await recarregar();
      estado.salvando = false;
      fecharPessoa();
      const nome = (pessoas().find((x) => x.id === p.id) || p).nome;
      aviso(`${nome}: ${n === 1 ? "alteração salva e registrada" : `${n} alterações salvas e registradas`} no histórico.`);
    } catch (e) {
      estado.salvando = false; estado.erroDrawer = mensagem(e); desenhar();
    }
  }
  async function suspensao(p, suspender) {
    if (suspender && estado.motivo.trim().length < 3) { estado.erroDrawer = "Escreva o motivo da suspensão."; desenhar(); return; }
    estado.salvando = true; estado.erroDrawer = ""; desenhar();
    try {
      await acaoAdmin({ acao: suspender ? "suspender" : "reativar", user_id: p.id, motivo: estado.motivo.trim() });
      await recarregar();
      estado.salvando = false;
      fecharPessoa();
      aviso(suspender ? `${p.nome} está suspensa em todos os sistemas.` : `${p.nome} voltou a ter acesso.`);
    } catch (e) {
      estado.salvando = false; estado.erroDrawer = mensagem(e); desenhar();
    }
  }

  // ===== Níveis de acesso =====
  function vistaNiveis() {
    const abas = [["portal", "Portal"], ["cs", "Projetos Transdata (CS Flow)"], ["tm", "Projetos Transmobile"], ["rm", "Melhoria Contínua (Roadmap)"]];
    const ps = pessoas();
    let corpo = "";
    if (estado.aba === "cs" && AC()) {
      // Desde 15/12/2026: os níveis do portal (o que cada um libera fica em Permissões)
      const contas = ps.filter((p) => temCs(p) || p.super_admin).map((p) => calcAcesso(p).nivel);
      corpo = `<div class="detalhe-nv"><h3>Os ${extenso(AC().niveis.length)} níveis do portal</h3><p>Desde 15/12/2026 o Projetos Transdata segue os níveis do portal: o nível vem do departamento e pode mudar por pessoa. O que cada nível libera em cada módulo fica em <a href="#permissoes">Permissões</a>; os ajustes por pessoa, em <a href="#acesso-pessoa">Acesso por pessoa</a>.</p>
        <div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Alcance padrão</th><th>Pessoas</th></tr></thead><tbody>
          ${[...AC().niveis].sort((a, b) => b.nivel - a.nivel).map((n) => `<tr><td><span class="nv ${n.nivel >= 4 ? "nv-adm" : n.nivel === 1 ? "nv-ler" : "nv-edit"}">${esc(n.nome)}</span></td><td>${esc(n.descricao)}</td><td>${esc((ALCANCES[n.alcance_padrao] || "—").toLowerCase())}</td><td>${contas.filter((x) => x === n.nivel).length}</td></tr>`).join("")}
        </tbody></table></div>
        <p>No painel da pessoa dá para escolher o nível dela no Projetos Transdata (${esc(listaNiveis(niveisEscolha(), "ou"))}) e marcar o Super admin do Projetos Transdata (Gestão Operacional e assistente de IA), que não muda o nível.</p></div>`;
    } else if (estado.aba === "cs") {
      const papeis = estado.dados.papeis_cs;
      const nv = papeis.some((x) => x.papel === estado.nivel) ? estado.nivel : (papeis[0] && papeis[0].papel);
      const pr = (papeis.find((x) => x.papel === nv) || {}).permissoes || {};
      const conta = (r) => ps.filter((p) => p.cs.includes(r)).length;
      const liberado = (k, a) => !!(pr.modules && pr.modules[k] && pr.modules[k][a]);
      corpo = `<div class="niveis-grade">
        <div class="lista-nv" role="listbox" aria-label="Papéis do Projetos Transdata">${ORDEM_CS.filter((r) => papeis.some((x) => x.papel === r)).map((r) => `<button type="button" class="item-nv" role="option" data-nivel="${r}" aria-selected="${r === nv}">${ROTULO_CS[r]}<em>${conta(r)}</em></button>`).join("")}</div>
        <div class="detalhe-nv"><h3>${esc(ROTULO_CS[nv] || nv)}</h3><p>${conta(nv)} ${conta(nv) === 1 ? "pessoa tem" : "pessoas têm"} este papel. Mudar o que cada papel libera chega na Fase 2.</p>
          <span class="escopo">${ico("escudo")} Projetos que vê: <b>${pr.scope === "own" ? "só os dele" : "todos"}</b></span>
          <div class="rolagem"><table class="cap"><thead><tr><th>Módulo</th>${Object.values(ACOES).map((a) => `<th>${a}</th>`).join("")}</tr></thead><tbody>
            ${CS_MODULOS.map(([k, rot, acoes]) => `<tr><td>${rot}</td>${Object.keys(ACOES).map((a) => `<td class="c">${acoes.includes(a) ? (liberado(k, a) ? '<span class="sim" title="Liberado">✓</span>' : '<span class="nao" title="Bloqueado">–</span>') : ""}</td>`).join("")}</tr>`).join("")}
          </tbody></table></div></div></div>`;
    } else if (estado.aba === "tm") {
      // O Super admin do portal conta à parte: aqui ele é Administrador, mas aparece no degrau de cima
      const c = (n) => ps.filter((p) => p.tm_cadastro && !p.super_admin && nivelTm(p) === n).length;
      corpo = `<div class="detalhe-nv"><h3>Quatro níveis e seis módulos</h3><p>No Transmobile o nível diz o quanto a pessoa faz (só consulta, cria e edita, administra, ou tudo em todos os sistemas) e, à parte, quais módulos ela abre.</p>
        <div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
          <tr><td>${NV_SUPER}</td><td>${esc(textoSuperSistema(", com os seis módulos"))}</td><td>${ps.filter((p) => p.super_admin && p.tm_cadastro).length}</td></tr>
          <tr><td><span class="nv nv-adm">Administrador</span></td><td>Tudo, inclusive aprovar, bloquear e excluir acessos do Transmobile.</td><td>${c("admin")}</td></tr>
          <tr><td><span class="nv nv-edit">Editor</span></td><td>Cria e edita nos módulos liberados para ele.</td><td>${c("user")}</td></tr>
          <tr><td><span class="nv nv-ler">Leitura</span></td><td>Consulta os módulos liberados para ele, sem criar, editar nem excluir.</td><td>${c("leitor")}</td></tr>
        </tbody></table></div><div class="tags">${TM_MODULOS.map(([, m]) => `<span class="tag">${m}</span>`).join("")}</div></div>`;
    } else if (estado.aba === "rm") {
      const c = (n) => ps.filter((p) => p.rm === n && !p.super_admin).length;
      corpo = `<div class="detalhe-nv"><h3>Quatro níveis</h3><div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
        <tr><td>${NV_SUPER}</td><td>${esc(textoSuperSistema(""))}</td><td>${ps.filter((p) => p.super_admin && p.rm).length}</td></tr>
        <tr><td><span class="nv nv-adm">Administrador</span></td><td>Tudo, inclusive excluir objetivos e liberar acessos.</td><td>${c("admin")}</td></tr>
        <tr><td><span class="nv nv-edit">Editor</span></td><td>Cria e edita objetivos e ações e marca o andamento.</td><td>${c("editor")}</td></tr>
        <tr><td><span class="nv nv-ler">Leitura</span></td><td>Só consulta.</td><td>${c("leitor")}</td></tr>
      </tbody></table></div><p>Acesso livre: quem entra pela primeira vez vira editor. Quem estiver "Sem acesso" na central não entra (${ps.filter((p) => !temRm(p)).length} hoje).</p></div>`;
    } else {
      corpo = `<div class="detalhe-nv"><h3>Níveis do portal</h3><div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
        <tr><td><span class="nv nv-adm">Super admin</span></td><td>Tudo em todos os sistemas: vê o quadrante "Configurações e ajustes", muda qualquer nível, suspende e reativa contas, e é o nível mais alto no Projetos Transdata, no Transmobile e na Melhoria Contínua.</td><td>${ps.filter((p) => p.super_admin).length}</td></tr>
        <tr><td><span class="nv nv-ler">Usuário</span></td><td>Vê os quadrantes do portal e entra nos sistemas com o nível de cada um. Os relatórios continuam abertos para todos.</td><td>${ps.filter((p) => !p.super_admin).length}</td></tr>
      </tbody></table></div><p>Os perfis por departamento ficam em <a href="#departamentos">Departamentos e perfis</a>.</p></div>`;
    }
    return `<div class="cab-v"><div><h1>Níveis de acesso</h1><p>O que cada nível libera em cada sistema.</p></div></div>
      <section class="bloco"><div class="bloco-cab"><div class="abas" role="tablist">${abas.map(([id, r]) => `<button type="button" class="aba" role="tab" data-aba="${id}" aria-selected="${estado.aba === id}">${r}</button>`).join("")}</div></div>${corpo}</section>`;
  }

  // ===== Módulos =====
  function vistaModulos() {
    const ps = pessoas();
    const mods = [
      ["onibus", "Projetos Transdata", "Sistema · CS Flow · /transdata/", "Segue os níveis do portal desde 15/12/2026: módulos pelo departamento, alcance e ajustes por pessoa.", ["Projetos", "Dashboard", "Financeiro", "Implantação", "Visão comercial", "Acervo", "Suporte", "Agenda", "Relatório de implantação", "Área do implantador", "Manual", "Administração"], `${ps.filter(temCs).length} pessoas com acesso`],
      ["satelite", "Projetos Transmobile", "Sistema · /transmobile/", "Leitura, Editor e Administrador, mais o Super admin do portal; e os módulos liberados para cada pessoa.", TM_MODULOS.map(([, m]) => m), `${ps.filter((p) => p.tm_cadastro).length} pessoas com cadastro`],
      ["rota", "Melhoria Contínua", "Sistema · Roadmap · /roadmap/", "Leitura, Editor e Administrador, mais o Super admin do portal. Acesso livre.", ["Planos", "Objetivos e ações", "Lista de ações", "Acessos"], `${ps.filter((p) => p.rm).length} pessoas já entraram`],
      ["cifrao", "Gestão de Contratos", "Relatório · Looker Studio", "Sem níveis: o acesso ao relatório é controlado no Google.", ["Link externo"], "Visível para todos"],
      ["ferramenta", "Assistência Técnica", "Relatório · Looker Studio", "Sem níveis: o acesso ao relatório é controlado no Google.", ["Link externo"], "Visível para todos"],
      ["caixa", "Estoques", "Relatório · Looker Studio", "Sem níveis: o acesso ao relatório é controlado no Google.", ["Link externo"], "Visível para todos"],
      ["engrenagem", "Configurações e ajustes do portal", "Administração · /configuracoes/", "Só o super admin. Começa pelas permissões; depois quadrantes, e-mails, empresas e integrações.", ["Pessoas", "Níveis de acesso", "Módulos", "Departamentos", "Histórico"], "Só super admin"],
    ];
    return `<div class="cab-v"><div><h1>Módulos</h1><p>Os quadrantes do portal e o que existe dentro de cada um.</p></div></div>
      <div class="mods">${mods.map(([ic, n, onde, d, sub, rod]) => `<article class="bloco mod"><div class="mod-topo"><span class="ic">${ico(ic)}</span><div><b>${n}</b><span>${onde}</span></div></div><p>${d}</p><div class="tags">${sub.map((s) => `<span class="tag">${s}</span>`).join("")}</div><div class="rodape-mod"><b>${rod}</b></div></article>`).join("")}</div>`;
  }

  // ===== Departamentos e perfis =====
  const textoPerfil = (perfil) => [
    `Projetos Transdata: ${perfil.cs_flow ? ROTULO_CS[perfil.cs_flow] : "não altera"}`,
    `Transmobile: ${perfil.transmobile ? ROTULO_TM[perfil.transmobile] : "não altera"}`,
    `Melhoria Contínua: ${perfil.roadmap ? ROTULO_RM[perfil.roadmap] : "não altera"}`,
  ];
  // Projetos Transdata: desde 15/12/2026, o nível e os módulos do departamento ficam em Permissões
  function nivelCsDep(d) {
    if (!AC()) return (d.perfil || {}).cs_flow ? ROTULO_CS[d.perfil.cs_flow] : "Não altera";
    const ds = AC().departamentos.find((x) => x.departamento_id === d.id && x.sistema === SIS);
    return ds ? nomeNivel(ds.nivel) : "Como sem departamento";
  }
  function cartaoDep(d) {
    const n = pessoas().filter((p) => deps(p).includes(d.id)).length;
    const perfil = d.perfil || {};
    if (estado.depEditando === d.id) {
      const r = estado.depRascunho;
      return `<article class="perfil"><form class="dep-form" data-form-dep="${d.id}">
        <div class="linha-d"><label for="dep-nome">Nome</label><input type="text" id="dep-nome" data-dep-campo="nome" value="${esc(r.nome)}" required></div>
        <div class="linha-d"><span>Proj. Transdata</span><span>${esc(nivelCsDep(d))}: o nível e os módulos ficam em <a href="#permissoes">Permissões</a>.</span></div>
        <div class="linha-d"><label for="dep-tm">Transmobile</label><select id="dep-tm" data-dep-campo="transmobile"><option value="">Não altera</option>${Object.entries(ROTULO_TM).map(([k, v]) => `<option value="${k}" ${r.transmobile === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="linha-d"><label for="dep-rm">Melhoria Contínua</label><select id="dep-rm" data-dep-campo="roadmap"><option value="">Não altera</option>${Object.entries(ROTULO_RM).map(([k, v]) => `<option value="${k}" ${r.roadmap === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <label class="marcas"><span><input type="checkbox" data-dep-campo="ativo" ${r.ativo ? "checked" : ""}> Departamento ativo</span></label>
        <div class="acoes-p"><button type="submit" class="btn btn-p btn-sm">Salvar</button><button type="button" class="btn btn-c btn-sm" data-acao="cancelar-dep">Cancelar</button></div>
      </form></article>`;
    }
    return `<article class="perfil${d.ativo ? "" : " inativo"}"><h3>${esc(d.nome)}<small>${n} ${n === 1 ? "pessoa" : "pessoas"}${d.ativo ? "" : " · inativo"}</small></h3>
      <dl><dt>Portal</dt><dd>Usuário</dd><dt>Proj. Transdata</dt><dd>${esc(nivelCsDep(d))}</dd><dt>Transmobile</dt><dd>${perfil.transmobile ? ROTULO_TM[perfil.transmobile] : "Não altera"}</dd><dt>Melhoria Contínua</dt><dd>${perfil.roadmap ? ROTULO_RM[perfil.roadmap] : "Não altera"}</dd></dl>
      <div class="acoes-p"><button type="button" class="btn btn-c btn-sm" data-editar-dep="${d.id}">Editar o perfil</button>${n ? `<button type="button" class="btn btn-c btn-sm" data-ver-dep="${d.id}">Ver as pessoas</button>` : ""}</div></article>`;
  }
  function vistaDepartamentos() {
    const deps = estado.dados.departamentos;
    return `<div class="cab-v"><div><h1>Departamentos e perfis</h1><p>Cada departamento tem um <b>perfil padrão</b>. No Projetos Transdata, o nível e os módulos valem sozinhos para quem está no departamento (edite em <a href="#permissoes">Permissões</a>). No Transmobile e na Melhoria Contínua, o nível vai para a pessoa ao aplicar o perfil no painel dela; "Não altera" mantém o que ela já tem.</p></div>
        <button type="button" class="btn btn-p" data-acao="novo-dep">+ Novo departamento</button></div>
      <section class="bloco"><div class="bloco-cab"><div class="esp"><h2>${deps.filter((d) => d.ativo).length} departamentos ativos</h2><p>No Projetos Transdata, o departamento diz o nível e os módulos de quem está nele; com vários, vale o nível mais alto e a soma dos módulos.</p></div></div>
        ${estado.novoDep ? `<form class="novo-dep" data-form-novo-dep><div class="campo-f"><label for="novo-dep-nome">Nome do departamento</label><input id="novo-dep-nome" type="text" value="${esc(estado.novoDepNome)}" required autocomplete="off"></div><button type="submit" class="btn btn-p">Criar departamento</button><button type="button" class="btn btn-c" data-acao="cancelar-novo-dep">Cancelar</button></form>` : ""}
        <div class="perfis">${deps.map(cartaoDep).join("")}</div>
        <p class="rod-tab">A Melhoria Contínua (Roadmap) tem a sua própria lista de áreas do plano, já usada nos objetivos; ela continua separada.</p>
      </section>`;
  }
  async function salvarDep(id) {
    const r = estado.depRascunho;
    const perfil = { cs_flow: r.cs_flow || null, transmobile: r.transmobile || null, roadmap: r.roadmap || null };
    try {
      await rpc("salvar_departamento", { p_id: id, p_dados: { nome: r.nome, ativo: r.ativo, perfil } });
      await recarregar();
      estado.depEditando = null; estado.depRascunho = null;
      desenhar();
      aviso(`Departamento ${r.nome} salvo.`);
    } catch (e) { aviso(mensagem(e), true); }
  }
  async function criarDep() {
    const nome = estado.novoDepNome.trim();
    if (!nome) { aviso("Escreva o nome do departamento.", true); return; }
    try {
      await rpc("salvar_departamento", { p_id: null, p_dados: { nome, perfil: { cs_flow: "leitor", transmobile: null, roadmap: "leitor" } } });
      await recarregar();
      estado.novoDep = false; estado.novoDepNome = "";
      desenhar();
      aviso(`Departamento ${nome} criado com o perfil de leitura. Edite se precisar.`);
    } catch (e) { aviso(mensagem(e), true); }
  }

  // ===== Histórico =====
  const ROTULO_TM_MOD = Object.fromEntries(TM_MODULOS);
  function textoValor(v, campo, sistema) {
    if (!v) return "—";
    if (v.startsWith("{")) { try { return textoPerfil(JSON.parse(v)).join(" · "); } catch (e) { /* texto comum */ } }
    if (campo === "Módulos") return v.split(", ").map((x) => ROTULO_TM_MOD[x] || x).join(", ");
    // o mesmo papel tem nome diferente em cada sistema ("user" é Editor no Transmobile e Usuário no CS Flow)
    const rot = sistema === "Projetos Transmobile" ? ROTULO_TM : sistema === "Melhoria Contínua" ? ROTULO_RM : ROTULO_CS;
    return v.split(", ").map((x) => rot[x] || ROTULO_CS[x] || ROTULO_RM[x] || ROTULO_TM[x] || x).join(", ");
  }
  function vistaHistorico() {
    const h = estado.historico;
    return `<div class="cab-v"><div><h1>Histórico de alterações</h1><p>Tudo o que a central muda fica registrado: quem mudou, de quem, o quê e quando.</p></div></div>
      <section class="bloco">${h.length ? `<div class="rolagem"><table><thead><tr><th>Quando</th><th>Quem mudou</th><th>Pessoa</th><th>Onde</th><th>O que mudou</th></tr></thead>
        <tbody>${h.map((l) => `<tr><td>${dataHora(l.quando)}</td><td>${esc(l.autor || "—")}</td><td>${esc(l.pessoa || "—")}</td><td>${esc(l.sistema)}</td>
          <td><b>${esc(l.campo)}</b>: ${esc(textoValor(l.antes, l.campo, l.sistema))} → ${esc(textoValor(l.depois, l.campo, l.sistema))}${l.motivo ? `<br><span class="na">Motivo: ${esc(l.motivo)}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="vazio-bloco">Nenhuma alteração ainda. Cada ajuste feito na central aparece aqui.</p>'}</section>`;
  }

  // ===== Níveis novos (em vigor desde 15/12/2026) =====
  // Nível (quanto a pessoa faz) × departamento (em que módulos) × alcance (quais registros altera), mais os ajustes
  // por pessoa. Só o Projetos Transdata tem módulos aqui por enquanto; os outros sistemas seguem com os níveis deles.
  const SIS = "cs_flow";
  const ALCANCES = { proprios: "Só os próprios", equipe: "Da equipe", todos: "Todos" };
  const AC = () => estado.acesso;
  const nomeNivel = (n) => (n ? ((AC() && AC().niveis.find((x) => x.nivel === n)) || {}).nome || String(n) : "Sem acesso");
  // Níveis que se escolhem para departamento, ajuste e permissão (o Super admin não entra). Desde 17/12/2026 são
  // 1 Leitura, 2 Editor e 4 Administrador: o Gestor (3) saiu, e os números ficaram para não mexer no resto.
  const niveisEscolha = () => AC().niveis.map((n) => n.nivel).filter((v) => v < 5).sort((a, b) => a - b);
  const proxNivel = (L) => niveisEscolha().find((v) => v > L) || 4;
  const NUMEROS = { 2: "dois", 3: "três", 4: "quatro", 5: "cinco", 6: "seis" };
  const extenso = (n, maiusc) => { const s = NUMEROS[n] || String(n); return maiusc ? s[0].toUpperCase() + s.slice(1) : s; };
  const listaNiveis = (ns, ult) => ns.map(nomeNivel).join(", ").replace(/, ([^,]*)$/, ` ${ult} $1`);
  const modulosCs = () => AC().modulos.filter((m) => m.sistema === SIS).sort((a, b) => a.ordem - b.ordem);
  const moduloCs = (k) => AC().modulos.find((m) => m.sistema === SIS && m.modulo === k);
  const rotAcao = (m, a) => (m.rotulos && m.rotulos[a]) || ACOES[a] || a;
  const itemAj = (x) => `${x.tipo}|${x.modulo || ""}|${x.acao || ""}`;
  const valeHoje = (x) => !x.vale_ate || x.vale_ate >= AC().hoje;
  const dataCurta = (d) => (d ? d.split("-").reverse().join("/") : "");
  const primeiroNome = (p) => (nomeEhEmail(p) ? p.email : p.nome.split(" ")[0]);
  const listaNomes = (ps, n) => {
    const nomes = ps.map((p) => p.nome), max = n || 3;
    return nomes.length <= max ? nomes.join(", ").replace(/, ([^,]*)$/, " e $1") : `${nomes.slice(0, max).join(", ")} e mais ${nomes.length - max}`;
  };
  // nível a partir do qual a ação vale; comRascunho = com o que ainda não foi salvo na tela Permissões
  function nivelMin(modulo, acao, comRascunho) {
    const k = `${modulo}|${acao}`;
    if (comRascunho && k in estado.permRascunho) return estado.permRascunho[k];
    const p = AC().permissoes.find((x) => x.sistema === SIS && x.modulo === modulo && x.acao === acao);
    return p ? p.nivel_minimo : 4;
  }

  // A mesma conta de portal._acesso (supabase/migrations/20261215100000_portal_niveis_permissoes.sql): mudou lá,
  // muda aqui. Serve para mostrar o efeito de uma mudança antes de salvar; a tela Conferência confere as duas.
  // o.perm(modulo, acao) = nível mínimo; o.deps = departamento_sistemas; o.ajustes = ajustes. Sem "o", o que está salvo.
  function calcAcesso(p, o) {
    o = o || {};
    const a = AC();
    const perm = o.perm || ((m, ac) => nivelMin(m, ac, false));
    const aj = (o.ajustes || a.ajustes).filter((x) => x.user_id === p.id && x.sistema === SIS && valeHoje(x));
    const sup = !!p.super_admin;
    const meus = (o.deps || a.departamentos).filter((x) => x.sistema === SIS && deps(p).includes(x.departamento_id));
    const S = a.sistemas.find((s) => s.sistema === SIS) || {};
    let nivel, origem, abertos, consulta;
    if (meus.length) {
      nivel = Math.max(...meus.map((x) => x.nivel));
      origem = "Departamento " + ordemDep(meus.filter((x) => x.nivel === nivel).map((x) => x.departamento_id)).map((id) => departamento(id).nome).join(", ");
      abertos = [...new Set(meus.flatMap((x) => x.modulos))];
      consulta = [...new Set(meus.flatMap((x) => x.modulos_consulta))];
    } else {
      nivel = S.nivel_sem_departamento || null;
      origem = nivel ? "Sem departamento" : null;
      abertos = S.modulos_sem_departamento || [];
      consulta = [];
    }
    const nivelPadrao = nivel, origemPadrao = origem;
    const ajN = aj.find((x) => x.tipo === "nivel");
    if (ajN) { nivel = ajN.nivel; origem = "Ajuste"; }
    if (sup) { nivel = 5; origem = "Super admin"; }
    else if (!temCs(p)) { nivel = null; origem = "Sem acesso"; }
    const alcancePadrao = nivel ? (a.niveis.find((n) => n.nivel === nivel) || {}).alcance_padrao || null : null;
    let alcance = alcancePadrao, alcanceOrigem = nivel ? `Padrão do nível ${nomeNivel(nivel)}` : null;
    const ajA = !sup && nivel ? aj.find((x) => x.tipo === "alcance") : null;
    if (ajA) { alcance = ajA.alcance; alcanceOrigem = "Ajuste"; }
    const impl = a.implantadores.includes(p.id);
    const modulos = {};
    for (const m of modulosCs()) {
      let dadas = aj.filter((x) => x.tipo === "acao" && x.modulo === m.modulo && x.efeito === "dar").map((x) => x.acao);
      let tiradas = aj.filter((x) => x.tipo === "acao" && x.modulo === m.modulo && x.efeito === "tirar").map((x) => x.acao);
      let padrao, org;
      if (sup) { padrao = m.acoes; org = "super_admin"; dadas = []; tiradas = []; }
      else if (!nivel) { padrao = []; org = "sem_acesso"; dadas = []; tiradas = []; }
      else if (nivel >= 4) { padrao = m.acoes; org = "administrador"; }
      else if (m.exige_funcao === "implantador" && !impl) { padrao = []; org = "sem_funcao"; }
      else if (abertos.includes(m.modulo)) { padrao = m.acoes.filter((x) => perm(m.modulo, x) <= nivel); org = "departamento"; }
      else if (consulta.includes(m.modulo)) { padrao = m.acoes.filter((x) => perm(m.modulo, x) <= 1); org = "consulta"; }
      else { padrao = []; org = "fechado"; }
      const acoes = m.acoes.filter((x) => (padrao.includes(x) || dadas.includes(x)) && !tiradas.includes(x));
      modulos[m.modulo] = { acoes, padrao, origem: org, dadas, tiradas };
    }
    return { tem: sup || temCs(p), nivel, origem, nivelPadrao, origemPadrao, alcance, alcancePadrao, alcanceOrigem, modulos, implantador: impl };
  }
  // A conta da central bate com a do banco (portal._acesso)? Devolve quem não bate.
  function divergencias() {
    const a = AC();
    if (!a || !a.acesso) return [];
    return pessoas().filter((p) => {
      const s = a.acesso[p.id];
      if (!s) return false;
      const c = calcAcesso(p);
      return (s.nivel ?? null) !== (c.nivel ?? null) || (s.alcance ?? null) !== (c.alcance ?? null)
        || modulosCs().some((m) => !mesmaLista((s.modulos[m.modulo] || {}).acoes || [], c.modulos[m.modulo].acoes));
    });
  }
  // O que muda de uma conta para a outra, em palavras
  function diferencas(antes, depois) {
    const ganha = [], perde = [];
    for (const m of modulosCs()) {
      const a = antes.modulos[m.modulo].acoes, d = depois.modulos[m.modulo].acoes;
      for (const ac of m.acoes) {
        if (!a.includes(ac) && d.includes(ac)) ganha.push(`${m.nome} › ${rotAcao(m, ac)}`);
        if (a.includes(ac) && !d.includes(ac)) perde.push(`${m.nome} › ${rotAcao(m, ac)}`);
      }
    }
    return [
      antes.nivel !== depois.nivel ? `nível ${nomeNivel(antes.nivel)} → ${nomeNivel(depois.nivel)}` : "",
      antes.alcance !== depois.alcance && depois.alcance ? `alcance ${(ALCANCES[antes.alcance] || "—").toLowerCase()} → ${ALCANCES[depois.alcance].toLowerCase()}` : "",
      ganha.length ? `ganha ${ganha.join(", ")}` : "",
      perde.length ? `perde ${perde.join(", ")}` : "",
    ].filter(Boolean).join("; ");
  }
  // Quem muda com as regras "o" (rascunho), comparando com o que está salvo
  const afetados = (o) => pessoas().filter((p) => temCs(p) && !p.super_admin)
    .map((p) => ({ p, txt: diferencas(calcAcesso(p), calcAcesso(p, o)) })).filter((x) => x.txt);
  function blocoAfetados(lista) {
    if (!lista.length) return "<p>Não muda nada para ninguém hoje; vale para quem chegar a este nível ou departamento depois.</p>";
    return `<p>Afeta ${lista.length === 1 ? "1 pessoa" : `${lista.length} pessoas`}: ${esc(listaNomes(lista.map((x) => x.p), 5))}.</p>
      <details><summary>O que muda para cada uma</summary><ul class="det-afet">${lista.map((x) => `<li><b>${esc(x.p.nome)}</b>: ${esc(x.txt)}</li>`).join("")}</ul></details>`;
  }
  function semNiveis() {
    return '<section class="bloco"><p class="vazio-bloco">Não foi possível carregar os níveis novos. Recarregue a página; se continuar, avise quem cuida do portal.</p></section>';
  }
  const avisoPrevia = () => `<div class="aviso-previa aviso-vigor" role="note">${ico("escudo")}<div><b>Em vigor desde 15/12/2026: o Projetos Transdata segue estas regras.</b>
    O que você salva aqui vale na hora para quem está no sistema. Antes de salvar, a tela mostra quem é afetado.</div></div>`;
  function linhaNivelNovo(p) {
    if (!AC()) return "";
    const c = calcAcesso(p);
    if (!c.nivel) return "";
    return `<p class="nivel-novo">Nível: <b>${esc(nomeNivel(c.nivel))}</b> (${esc(p.super_admin ? "do portal" : c.origem)})${c.nivel < 5 ? `, alcance ${esc((ALCANCES[c.alcance] || "").toLowerCase())}` : ""}.${p.super_admin ? " No Projetos Transdata ele faz tudo, e o nível não muda por aqui enquanto for super admin." : ""}
      ${p.super_admin ? "" : `<a href="#acesso-pessoa" data-ap-ir="${p.id}">Ajustar o acesso</a>`}</p>`;
  }

  // ----- Nível do Projetos Transdata no painel da pessoa (16/12/2026) -----
  // O mesmo padrão dos outros sistemas: Leitura, Editor ou Administrador (os nomes vêm de portal.niveis).
  // Ajuste de nível que vale hoje (o que o seletor mostra como "escolhido para esta pessoa")
  const ajusteNivelCs = (p) => (AC() ? AC().ajustes.find((x) => x.user_id === p.id && x.sistema === SIS && x.tipo === "nivel" && valeHoje(x)) : null);
  // O nível que os departamentos dão (a mesma conta de calcAcesso), com os do rascunho do painel
  function nivelPelosDeps(ids) {
    const a = AC();
    const meus = a.departamentos.filter((x) => x.sistema === SIS && ids.includes(x.departamento_id));
    if (!meus.length) return { nivel: (a.sistemas.find((s) => s.sistema === SIS) || {}).nivel_sem_departamento || null, nomes: [] };
    const nivel = Math.max(...meus.map((x) => x.nivel));
    return { nivel, nomes: ordemDep(meus.filter((x) => x.nivel === nivel).map((x) => x.departamento_id)).map((id) => departamento(id).nome) };
  }
  function blocoNivelCs(p) {
    if (!AC()) return "<p>O nível vem dos departamentos da pessoa (ou de um ajuste em Acesso por pessoa).</p>";
    if (p.super_admin) return linhaNivelNovo(p);
    const r = estado.rascunho;
    const pad = nivelPelosDeps(r.departamentos);
    const atual = r.cs_nivel || pad.nivel;
    const opcoes = [...(atual ? [] : [["", "Sem nível"]]),
      ...niveisEscolha().map((v) => [String(v), nomeNivel(v)])];
    const nv = AC().niveis.find((x) => x.nivel === atual);
    const ajA = AC().ajustes.find((x) => x.user_id === p.id && x.sistema === SIS && x.tipo === "alcance" && valeHoje(x));
    const alcance = (ajA && ajA.alcance) || (nv && nv.alcance_padrao);
    const altera = { proprios: "Altera só o que é da própria pessoa.", equipe: "Altera o que é da pessoa e da equipe dela.", todos: "Altera tudo o que vê." };
    const lista = pad.nomes.join(", ").replace(/, ([^,]*)$/, " e $1");
    const doDep = pad.nomes.length ? `${pad.nomes.length > 1 ? "dos departamentos" : "do departamento"} ${lista}` : "";
    const nivelDep = `${doDep ? `o nível ${doDep}` : "o padrão de quem não tem departamento"} (${pad.nivel ? nomeNivel(pad.nivel) : "sem nível"})`;
    const aj = ajusteNivelCs(p);
    let origem;
    if (!r.cs_nivel) origem = doDep ? `Vem ${doDep}.` : "Padrão de quem não tem departamento.";
    else if (r.cs_nivel === pad.nivel) origem = `Escolhido para esta pessoa; é igual a${nivelDep}.`;
    else if (aj && aj.nivel === r.cs_nivel && aj.vale_ate) origem = `Escolhido para esta pessoa até ${dataCurta(aj.vale_ate)}; depois volta a${nivelDep}.`;
    else origem = `Escolhido para esta pessoa, no lugar d${nivelDep}.`;
    return `<div id="d-cs-nivel-bloco">
      <div class="linha-d"><label for="d-cs-nivel">Nível</label>${seletor("d-cs-nivel", "", opcoes, atual ? String(atual) : "", "data-cs-nivel")}</div>
      ${nv ? `<p><b>Nível ${esc(nv.nome)}.</b> ${esc(nv.descricao)}${atual > 1 && atual < 4 && altera[alcance] ? ` ${altera[alcance]}` : ""}</p>` : ""}
      <p>${esc(origem)} <a href="#acesso-pessoa" data-ap-ir="${p.id}">Alcance, módulos e ações</a></p></div>`;
  }
  // Redesenha só o bloco do nível (sem perder a rolagem do painel)
  function trocarBlocoNivelCs(p) {
    const el = document.getElementById("d-cs-nivel-bloco");
    if (el) el.outerHTML = blocoNivelCs(p);
  }

  // ----- Níveis hierárquicos -----
  const VIRA = {
    super_admin: ["Administrador", "Do Projetos Transdata. O Super admin do portal é outra coisa (o degrau mais alto)."],
    admin: ["Administrador", "Vale revisar se todas precisam mesmo administrar o sistema."],
    implantacao: ["Editor", "Os módulos de implantação vêm do departamento Implantação."],
    projetos: ["Editor", "Os módulos vêm do departamento Projetos."],
    gerente_projetos: ["Editor", "Gerente de Projetos passa a ser só função nos projetos (Equipe)."],
    executivo: ["Editor", "Executivo de vendas passa a ser só função nos projetos."],
    leitor: ["Leitura", "Igual a hoje."],
    user: ["Leitura", "Papel genérico: vale definir o departamento dessas pessoas."],
    comercial: ["Leitura", "A Visão Comercial vem do departamento Comercial."],
  };
  function vistaNiveisNovos() {
    if (!AC()) return semNiveis();
    const contas = pessoas().filter((p) => temCs(p) || p.super_admin).map((p) => ({ p, c: calcAcesso(p) }));
    const niveis = [...AC().niveis].sort((a, b) => b.nivel - a.nivel);
    const escada = niveis.map((n, i) => {
      const quem = contas.filter((x) => x.c.nivel === n.nivel).map((x) => x.p);
      // O degrau mostra a posição na escada (1 a 4), não o número guardado (1, 2, 4, 5)
      return `<li class="degrau"><span class="num">${niveis.length - i}</span><div><b>${esc(n.nome)}</b><span>${esc(n.descricao)}</span></div>
        <div class="degrau-info"><span>Alcance padrão: ${esc(ALCANCES[n.alcance_padrao].toLowerCase())}${n.nivel === 4 ? ", no sistema dele" : n.nivel === 1 ? ", só leitura" : ""}</span>
          <span class="quem">${quem.length ? `${quem.length === 1 ? "1 pessoa" : `${quem.length} pessoas`} no Projetos Transdata: ${esc(listaNomes(quem))}` : "Ninguém no Projetos Transdata"}</span></div></li>`;
    }).join("");
    const usados = ORDEM_CS.map((r) => [r, pessoas().filter((p) => temCs(p) && p.cs.includes(r)).length]).filter(([r, n]) => n && r !== "integration");
    const sobra = ORDEM_CS.filter((r) => r !== "integration" && !usados.some(([u]) => u === r));
    return `<div class="cab-v"><div><h1>Níveis hierárquicos</h1><p>${esc(extenso(niveis.length, true))} níveis, os mesmos em todos os sistemas. Cada nível faz tudo o que o de baixo faz e soma alguma coisa. O nível diz quanto a pessoa pode fazer; o departamento diz onde.</p></div></div>
      ${avisoPrevia()}
      <section class="bloco" aria-labelledby="t-escada"><div class="bloco-cab"><div class="esp"><h2 id="t-escada">A escada</h2><p>O alcance padrão diz quais registros a pessoa altera. Dá para mudar por pessoa, em Acesso por pessoa.</p></div></div>
        <ol class="escada">${escada}</ol></section>
      <section class="bloco" aria-labelledby="t-perg"><div class="bloco-cab"><div class="esp"><h2 id="t-perg">Quatro perguntas, cada uma com a sua resposta</h2><p>Os 15 papéis antigos do Projetos Transdata misturavam tudo: Admin e Leitor eram nível, Comercial e Projetos eram departamento, Gerente de Projetos era função.</p></div></div>
        <div class="perguntas">
          <div class="pergunta"><small>Nível</small><b>Quanto ela pode fazer?</b><span>${esc(listaNiveis(niveis.map((n) => n.nivel).reverse(), "ou"))}. Vem do departamento e pode mudar por pessoa.</span></div>
          <div class="pergunta"><small>Departamento</small><b>Em que módulos ela trabalha?</b><span>Implantação abre Report IMP, Agenda e Área do Implantador. Comercial abre a Visão Comercial. Veja em <a href="#permissoes">Permissões</a>.</span></div>
          <div class="pergunta"><small>Função nos projetos</small><b>Em que listas o nome aparece?</b><span>Gerente de Projetos entra na lista do cadastro; técnico ativo na Agenda técnica abre a Área do Implantador. Uma pessoa pode ter várias.</span></div>
          <div class="pergunta"><small>Alcance</small><b>Quais registros ela altera?</b><span>Só os próprios, os da equipe ou todos. "Da equipe" usa o campo "Responde a" da ficha da pessoa.</span></div>
        </div></section>
      <section class="bloco" aria-labelledby="t-vira"><div class="bloco-cab"><div class="esp"><h2 id="t-vira">Como os papéis antigos entraram nos níveis</h2><p>Os papéis que o Projetos Transdata usava até 15/12/2026 e quantas pessoas com acesso ainda os têm guardados. Quem tinha um papel acima ou abaixo do departamento ficou com um ajuste de nível, para continuar como estava.</p></div></div>
        <div class="rolagem"><table class="cap"><thead><tr><th>Papel antigo</th><th>Pessoas</th><th>Vira</th><th>Observação</th></tr></thead><tbody>
          ${usados.map(([r, n]) => `<tr><td>${esc(ROTULO_CS[r])}</td><td>${n}</td><td><span class="nv ${VIRA[r] && VIRA[r][0] === "Administrador" ? "nv-adm" : VIRA[r] && VIRA[r][0] === "Leitura" ? "nv-ler" : "nv-edit"}">${esc(VIRA[r] ? VIRA[r][0] : "Leitura")}</span></td><td>${esc(VIRA[r] ? VIRA[r][1] : "Vira departamento.")}</td></tr>`).join("")}
          ${sobra.length ? `<tr><td>${esc(sobra.map((r) => ROTULO_CS[r]).join(", "))}</td><td>0</td><td><span class="nv nv-nao">Só departamento</span></td><td>Ninguém usa como papel hoje.</td></tr>` : ""}
          <tr><td>${esc(ROTULO_CS.integration)}</td><td>—</td><td><span class="nv nv-nao">Fora dos níveis</span></td><td>É conta técnica, não pessoa: continua como está.</td></tr>
        </tbody></table></div></section>`;
  }

  // ----- Permissões -----
  function clicarPerm(modulo, acao, L) {
    const atual = nivelMin(modulo, acao, true);
    const novo = atual <= L ? proxNivel(L) : L;
    const k = `${modulo}|${acao}`;
    if (novo === nivelMin(modulo, acao, false)) delete estado.permRascunho[k]; else estado.permRascunho[k] = novo;
  }
  function vistaPermissoes() {
    if (!AC()) return semNiveis();
    const mods = modulosCs();
    const grupos = [...new Set(mods.map((m) => m.grupo))];
    const NV = niveisEscolha().filter((v) => v < 4); // o Administrador faz tudo: fica na última coluna
    const secoes = AC().secoes.filter((s) => s.sistema === SIS && s.modulo === "projects");
    const minSecao = secoes.length ? Math.min(...secoes.map((s) => s.nivel_minimo)) : 2;
    const celula = (m, L) => `<td><div class="acs">${m.acoes.map((ac) => {
      const min = nivelMin(m.modulo, ac, true), salvo = nivelMin(m.modulo, ac, false);
      const tem = min <= L, mudou = (salvo <= L) !== tem;
      const cls = !tem ? "ac-nao" : min === L ? "ac-novo" : "ac-herda";
      const titulo = tem
        ? `${min === L ? `${nomeNivel(L)} ganha esta ação` : `Vem do nível ${nomeNivel(min)}`}. Clique para liberar só a partir de ${nomeNivel(proxNivel(L))}.`
        : `Clique para liberar a partir de ${nomeNivel(L)}.`;
      return `<button type="button" class="ac ${cls}${mudou ? " ac-pend" : ""}" data-perm="${m.modulo}|${ac}|${L}" aria-pressed="${tem}" title="${esc(titulo)}">${esc(rotAcao(m, ac))}</button>`;
    }).join("")}</div></td>`;
    const tabelas = grupos.map((g) => `<div class="rolagem"><table class="cap matriz"><caption>${esc(g)}</caption>
      <thead><tr><th>Módulo</th>${NV.map((L) => `<th>${esc(nomeNivel(L))}</th>`).join("")}<th>${esc(nomeNivel(4))}</th></tr></thead>
      <tbody>${mods.filter((m) => m.grupo === g).map((m) => `<tr><td class="mod-nome">${esc(m.nome)}${m.exige_funcao ? "<small>Só para técnicos ativos na Agenda técnica</small>" : ""}${m.modulo === "projects" ? `<small>Edita as ${secoes.length} seções do cadastro a partir de ${esc(nomeNivel(minSecao))}</small>` : ""}</td>${NV.map((L) => celula(m, L)).join("")}<td class="tudo">Tudo</td></tr>`).join("")}</tbody>
    </table></div>`).join("");

    const mud = Object.entries(estado.permRascunho);
    const pend = mud.length ? `<div class="barra-pend" role="region" aria-label="Mudanças não salvas"><div class="barra-txt">
        <b>${mud.length === 1 ? "1 mudança não salva" : `${mud.length} mudanças não salvas`}</b>
        <ul>${mud.map(([k, novo]) => { const [mo, ac] = k.split("|"); const m = moduloCs(mo);
          return `<li>${esc(m.nome)} › ${esc(rotAcao(m, ac))}: a partir de ${esc(nomeNivel(nivelMin(mo, ac, false)))} → a partir de ${esc(nomeNivel(novo))}</li>`; }).join("")}</ul>
        ${blocoAfetados(afetados({ perm: (m, a) => nivelMin(m, a, true) }))}</div>
      <div class="barra-botoes"><button type="button" class="btn btn-c" data-acao="descartar-perm">Descartar</button>
        <button type="button" class="btn btn-p" data-acao="salvar-perm" ${estado.salvandoPerm ? "disabled" : ""}>${estado.salvandoPerm ? "Salvando…" : mud.length === 1 ? "Salvar a mudança" : "Salvar as mudanças"}</button></div></div>` : "";

    const dss = AC().departamentos.filter((x) => x.sistema === SIS);
    const depsVisiveis = estado.dados.departamentos.filter((d) => d.ativo || dss.some((x) => x.departamento_id === d.id));
    return `<div class="cab-v"><div><h1>Permissões</h1><p>O que cada nível libera em cada módulo do Projetos Transdata. Cada coluna soma ao que a da esquerda já faz. Clique numa ação para liberar a partir daquele nível, ou de novo para tirar dele; antes de salvar, a tela mostra quem é afetado.</p></div></div>
      ${avisoPrevia()}
      <section class="bloco" aria-label="O que cada nível libera">
        <div class="legenda"><span class="ac ac-novo">Ver</span> ganha neste nível <span class="ac ac-herda">Ver</span> vem do nível abaixo <span class="ac ac-nao">Ver</span> não tem <span class="ac ac-herda ac-pend">Ver</span> mudança não salva</div>
        ${tabelas}
        <p class="rod-tab">O Administrador faz tudo no sistema dele, e o super admin faz tudo em todos: por isso não entram na escolha. A Administração deixa de ser módulo do Projetos Transdata e fica aqui.</p>
        ${pend}
      </section>
      <section class="bloco" aria-labelledby="t-deps"><div class="bloco-cab"><div class="esp"><h2 id="t-deps">Departamentos ligam módulos</h2><p>O nível diz quanto; o departamento diz onde. "Só consulta" abre o módulo com o que o nível ${esc(nomeNivel(1))} faz, qualquer que seja o nível. Com vários departamentos, a pessoa fica com o nível mais alto e a soma dos módulos.</p></div></div>
        <div class="perfis">${depsVisiveis.map((d) => cartaoDepSis(d, dss.find((x) => x.departamento_id === d.id))).join("")}</div>
        <p class="rod-tab">Sem departamento, a pessoa fica como ${esc(nomeNivel((AC().sistemas.find((s) => s.sistema === SIS) || {}).nivel_sem_departamento))}, com ${esc(nomesModulos((AC().sistemas.find((s) => s.sistema === SIS) || {}).modulos_sem_departamento || []))}.</p>
      </section>`;
  }
  const nomesModulos = (lista) => modulosCs().filter((m) => lista.includes(m.modulo)).map((m) => m.nome).join(", ") || "nenhum módulo";
  function cartaoDepSis(d, ds) {
    const n = pessoas().filter((p) => deps(p).includes(d.id)).length;
    if (estado.depSis === d.id) {
      const r = estado.depSisR;
      const mods = modulosCs();
      const novo = { departamento_id: d.id, sistema: SIS, nivel: r.nivel, modulos: r.modulos, modulos_consulta: r.consulta };
      const outras = AC().departamentos.filter((x) => !(x.departamento_id === d.id && x.sistema === SIS));
      return `<article class="perfil editando"><form class="dep-form" data-form-dep-sis="${d.id}">
        <h3>${esc(d.nome)}<small>${n} ${n === 1 ? "pessoa" : "pessoas"}</small></h3>
        <div class="linha-d"><label for="dsn-${d.id}">Nível</label><select id="dsn-${d.id}" data-dsn>${niveisEscolha().map((v) => `<option value="${v}" ${r.nivel === v ? "selected" : ""}>${esc(nomeNivel(v))}</option>`).join("")}</select></div>
        <span class="rot-f">Módulos</span>
        <div class="marcas">${mods.map((m) => `<label><input type="checkbox" id="dsm-${m.modulo}" data-dsm="${m.modulo}" ${r.modulos.includes(m.modulo) ? "checked" : ""}> ${esc(m.nome)}</label>`).join("")}</div>
        <span class="rot-f">Só consulta</span>
        <div class="marcas">${mods.map((m) => `<label><input type="checkbox" id="dsc-${m.modulo}" data-dsc="${m.modulo}" ${r.consulta.includes(m.modulo) ? "checked" : ""} ${r.modulos.includes(m.modulo) ? "disabled" : ""}> ${esc(m.nome)}</label>`).join("")}</div>
        <div class="afet">${blocoAfetados(afetados({ deps: [...outras, novo] }))}</div>
        <div class="acoes-p"><button type="submit" class="btn btn-p btn-sm">Salvar</button><button type="button" class="btn btn-c btn-sm" data-acao="cancelar-dep-sis">Cancelar</button></div>
      </form></article>`;
    }
    return `<article class="perfil${d.ativo ? "" : " inativo"}"><h3>${esc(d.nome)}<small>${n} ${n === 1 ? "pessoa" : "pessoas"}${d.ativo ? "" : " · inativo"}</small></h3>
      ${ds ? `<dl><dt>Nível</dt><dd>${esc(nomeNivel(ds.nivel))}</dd><dt>Módulos</dt><dd>${esc(nomesModulos(ds.modulos))}</dd>${ds.modulos_consulta.length ? `<dt>Só consulta</dt><dd>${esc(nomesModulos(ds.modulos_consulta))}</dd>` : ""}</dl>`
        : "<p class=\"na\">Sem perfil no Projetos Transdata: quem é só deste departamento fica com o padrão de quem não tem departamento.</p>"}
      <div class="acoes-p"><button type="button" class="btn btn-c btn-sm" data-dep-sis="${d.id}">Editar</button></div></article>`;
  }
  async function salvarPerm() {
    const mud = Object.entries(estado.permRascunho).map(([k, n]) => { const [modulo, acao] = k.split("|"); return { modulo, acao, nivel_minimo: n }; });
    if (!mud.length) return;
    estado.salvandoPerm = true; desenhar();
    try {
      await rpc("salvar_permissoes", { p_sistema: SIS, p_mudancas: mud });
      await recarregar();
      estado.permRascunho = {};
      aviso(mud.length === 1 ? "Permissão salva e registrada no histórico." : `${mud.length} permissões salvas e registradas no histórico.`);
    } catch (e) { aviso(mensagem(e), true); }
    estado.salvandoPerm = false; desenhar();
  }
  async function salvarDepSis() {
    const id = estado.depSis, r = estado.depSisR;
    try {
      await rpc("salvar_departamento_sistema", { p_departamento: id, p_sistema: SIS, p_dados: { nivel: r.nivel, modulos: r.modulos, modulos_consulta: r.consulta } });
      await recarregar();
      estado.depSis = null; estado.depSisR = null;
      aviso(`Departamento ${departamento(id).nome} salvo e registrado no histórico.`);
    } catch (e) { aviso(mensagem(e), true); }
    desenhar();
  }

  // ----- Acesso por pessoa -----
  const ajustesDe = (p) => AC().ajustes.filter((x) => x.user_id === p.id && x.sistema === SIS);
  // Os ajustes da pessoa com o que ainda não foi salvo
  function ajustesComRascunho(p) {
    const ap = estado.ap;
    const lista = AC().ajustes.filter((x) => !(x.user_id === p.id && x.sistema === SIS && ap.mud.some((m) => itemAj(m) === itemAj(x))));
    for (const m of ap.mud) {
      if (m.remover) continue;
      lista.push({ user_id: p.id, sistema: SIS, tipo: m.tipo, nivel: m.nivel || null, alcance: m.alcance || null, modulo: m.modulo || null,
        acao: m.acao || null, efeito: m.efeito || null, vale_ate: ap.prazo || null, motivo: ap.motivo });
    }
    return lista;
  }
  function trocarPessoaAp(id) {
    const ap = estado.ap;
    if (ap.id === id) return;
    if (ap.mud.length && !confirm("Os ajustes não salvos desta pessoa vão se perder. Continuar?")) return;
    Object.assign(ap, { id, mud: [], motivo: "", prazo: "", erro: "" });
  }
  function clicarAcaoAp(p, modulo, acao) {
    const ap = estado.ap, k = `acao|${modulo}|${acao}`;
    const i = ap.mud.findIndex((m) => itemAj(m) === k);
    if (i >= 0) { ap.mud.splice(i, 1); return; }
    const salvo = ajustesDe(p).find((x) => itemAj(x) === k && valeHoje(x));
    if (salvo) { ap.mud.push({ tipo: "acao", modulo, acao, remover: true }); return; }
    const tem = calcAcesso(p).modulos[modulo].padrao.includes(acao);
    ap.mud.push({ tipo: "acao", modulo, acao, efeito: tem ? "tirar" : "dar" });
  }
  // Nível ou alcance escolhido no seletor: "" = padrão
  function escolherAp(p, tipo, valor) {
    const ap = estado.ap, k = `${tipo}||`;
    ap.mud = ap.mud.filter((m) => itemAj(m) !== k);
    const salvo = ajustesDe(p).find((x) => itemAj(x) === k && valeHoje(x));
    const atual = salvo ? String(salvo[tipo]) : "";
    if (valor === atual) return;
    if (!valor) ap.mud.push({ tipo, remover: true });
    else ap.mud.push(tipo === "nivel" ? { tipo, nivel: Number(valor) } : { tipo, alcance: valor });
  }
  function textoMud(m) {
    if (m.tipo === "nivel") return m.remover ? "Nível volta ao padrão" : `Nível: ${nomeNivel(m.nivel)}`;
    if (m.tipo === "alcance") return m.remover ? "Alcance volta ao padrão" : `Alcance: ${ALCANCES[m.alcance].toLowerCase()}`;
    const mod = moduloCs(m.modulo), nome = `${mod.nome} › ${rotAcao(mod, m.acao)}`;
    return m.remover ? `${nome} volta ao padrão` : `${m.efeito === "dar" ? "Ganha" : "Perde"} ${nome}`;
  }
  function textoAjuste(x) {
    if (x.tipo === "nivel") return `Nível ${nomeNivel(x.nivel)}`;
    if (x.tipo === "alcance") return `Alcance: ${ALCANCES[x.alcance].toLowerCase()}`;
    const mod = moduloCs(x.modulo);
    return `${x.efeito === "dar" ? "Ganhou" : "Perdeu"} "${rotAcao(mod, x.acao)}" em ${mod.nome}`;
  }
  function vistaAcessoPessoa() {
    if (!AC()) return semNiveis();
    const ap = estado.ap;
    const contaAj = (p) => ajustesDe(p).length;
    const termo = ap.busca.trim().toLowerCase();
    const comAj = pessoas().filter((p) => contaAj(p));
    const base = ap.filtro === "ajustes" && comAj.length ? comAj : pessoas();
    const lista = base.filter((p) => !termo || `${p.nome} ${p.email}`.toLowerCase().includes(termo));
    const p = ap.id && pessoas().find((x) => x.id === ap.id);
    const item = (x) => {
      const c = calcAcesso(x), n = contaAj(x);
      const prazo = ajustesDe(x).filter((a) => a.vale_ate && valeHoje(a)).map((a) => a.vale_ate).sort()[0];
      return `<button type="button" class="ap-item" data-ap-pessoa="${x.id}" ${x.id === ap.id ? 'aria-current="true"' : ""}>
        <span class="av" style="background:${cor(x.nome)}">${esc(iniciais(x.nome))}</span>
        <div><b>${esc(x.nome)}</b><span>${esc(x.super_admin ? "Super admin" : c.nivel ? nomeNivel(c.nivel) : "Sem acesso")}${deps(x).length ? ` · ${esc(nomesDeps(x).join(", "))}` : ""}</span>
        ${n ? `<span>${n === 1 ? "1 ajuste" : `${n} ajustes`}${prazo ? ` · vence em ${dataCurta(prazo)}` : ""}</span>` : ""}</div>${n ? `<em>${n}</em>` : ""}</button>`;
    };
    return `<div class="cab-v"><div><h1>Acesso por pessoa</h1><p>O padrão vem do nível e dos departamentos. Aqui você ajusta uma pessoa só: dá ou tira uma ação, abre um módulo fora dos departamentos dela, ou muda o nível e o alcance. Cada ajuste pede um motivo e pode ter prazo.</p></div></div>
      ${avisoPrevia()}
      <section class="bloco"><div class="ap-grade">
        <div class="ap-lista"><div class="ap-busca">
            <div class="abas" role="tablist"><button type="button" class="aba" role="tab" data-ap-filtro="ajustes" aria-selected="${ap.filtro === "ajustes"}">Com ajustes · ${comAj.length}</button><button type="button" class="aba" role="tab" data-ap-filtro="todas" aria-selected="${ap.filtro !== "ajustes"}">Todas · ${pessoas().length}</button></div>
            <label class="sr" for="ap-busca">Buscar pessoa</label><input id="ap-busca" type="search" placeholder="Buscar pessoa" value="${esc(ap.busca)}" autocomplete="off"></div>
          <div class="ap-itens">${lista.length ? lista.map(item).join("") : '<p class="vazio-c">Ninguém com este nome.</p>'}</div>
          ${ap.filtro === "ajustes" && !comAj.length ? '<p class="rod-tab">Ninguém tem ajuste ainda: aparecem todas.</p>' : ""}</div>
        <div class="ap-detalhe">${p ? detalheAp(p) : '<p class="vazio-bloco">Escolha uma pessoa na lista para ver e ajustar o acesso dela.</p>'}</div>
      </div></section>`;
  }
  function detalheAp(p) {
    const ap = estado.ap;
    const c = calcAcesso(p, { ajustes: ajustesComRascunho(p) });
    const salvo = calcAcesso(p);
    const gestor = AC().responde_a[p.id] && pessoas().find((x) => x.id === AC().responde_a[p.id]);
    const equipe = pessoas().filter((x) => AC().responde_a[x.id] === p.id);
    const cab = `<div class="ap-cab"><span class="av" style="background:${cor(p.nome)}">${esc(iniciais(p.nome))}</span>
      <div><h2>${esc(p.nome)}</h2><p>${deps(p).length ? esc(nomesDeps(p).join(" e ")) : "Sem departamento"}${gestor ? ` · responde a ${esc(gestor.nome)}` : ""}${equipe.length ? ` · ${equipe.length === 1 ? "1 pessoa responde" : `${equipe.length} pessoas respondem`} a ${esc(primeiroNome(p))}` : ""}</p></div>
      <button type="button" class="btn btn-c btn-sm" data-pessoa="${p.id}">Abrir ficha</button></div>`;
    if (p.super_admin) return `${cab}<p class="aviso-d ok">Super admin: faz tudo em todos os sistemas. Não precisa de ajustes.</p>`;
    if (!temCs(p)) return `${cab}<p class="aviso-d">Sem acesso ao Projetos Transdata. Dê o acesso na ficha da pessoa ("Abrir ficha"); depois os ajustes passam a valer.</p>`;
    const k = (tipo) => ajustesComRascunho(p).find((x) => x.user_id === p.id && x.sistema === SIS && x.tipo === tipo && valeHoje(x));
    const ajN = k("nivel"), ajA = k("alcance");
    const pendTipo = (tipo) => ap.mud.some((m) => m.tipo === tipo);
    const admin = c.nivel >= 4;
    const origemTxt = (m, x) => {
      const t = [];
      if (x.origem === "administrador") t.push("Administrador: tudo");
      else if (x.origem === "departamento") t.push(`Departamento ${nomesDeps(p).filter((nome) => { const d = estado.dados.departamentos.find((y) => y.nome === nome); const ds = d && AC().departamentos.find((y) => y.departamento_id === d.id && y.sistema === SIS); return ds && ds.modulos.includes(m.modulo); }).join(", ") || "da pessoa"}`);
      else if (x.origem === "consulta") t.push("Só consulta, pelo departamento");
      else if (x.origem === "sem_funcao") t.push("Abre só para técnico ativo na Agenda técnica");
      else if (x.origem === "fechado") t.push("Nenhum departamento da pessoa abre");
      if (x.dadas.length) t.push(`Ajuste: ganhou ${x.dadas.map((a) => rotAcao(m, a)).join(", ")}`);
      if (x.tiradas.length) t.push(`Ajuste: perdeu ${x.tiradas.map((a) => rotAcao(m, a)).join(", ")}`);
      return t.join(" · ");
    };
    const chip = (m, x, ac) => {
      const final = x.acoes.includes(ac), padrao = x.padrao.includes(ac);
      const pend = ap.mud.some((mm) => itemAj(mm) === `acao|${m.modulo}|${ac}`);
      const cls = x.tiradas.includes(ac) && padrao ? "ac-tirado" : x.dadas.includes(ac) && !padrao ? "ac-dado" : final ? "ac-herda" : "ac-nao";
      const sinal = cls === "ac-tirado" ? "− " : cls === "ac-dado" ? "+ " : "";
      const dica = admin ? "O Administrador faz tudo" : final ? "Clique para tirar só desta pessoa" : "Clique para dar só a esta pessoa";
      return `<button type="button" class="ac ${cls}${pend ? " ac-pend" : ""}" data-ap-acao="${m.modulo}|${ac}" ${admin ? "disabled" : ""} title="${esc(pend ? "Não salvo. Clique para desfazer" : dica)}">${sinal}${esc(rotAcao(m, ac))}</button>`;
    };
    const grupos = [...new Set(modulosCs().map((m) => m.grupo))];
    const tabela = `<div class="rolagem"><table class="cap"><thead><tr><th>Módulo</th><th>O que ${esc(primeiroNome(p))} pode fazer</th><th>De onde vem</th></tr></thead><tbody>
      ${grupos.map((g) => `<tr class="grupo-t"><td colspan="3">${esc(g)}</td></tr>${modulosCs().filter((m) => m.grupo === g).map((m) => { const x = c.modulos[m.modulo];
        return `<tr><td class="mod-nome">${esc(m.nome)}</td><td><div class="acs">${m.acoes.map((ac) => chip(m, x, ac)).join("")}</div></td><td class="na-q">${esc(origemTxt(m, x))}</td></tr>`; }).join("")}`).join("")}
    </tbody></table></div>`;

    // Ajustes salvos (inclusive vencidos), com aviso quando ficaram iguais ao padrão
    const igualPadrao = (x) => {
      if (!valeHoje(x)) return false;
      if (x.tipo === "nivel") return x.nivel === salvo.nivelPadrao;
      if (x.tipo === "alcance") return x.alcance === (AC().niveis.find((n) => n.nivel === salvo.nivel) || {}).alcance_padrao;
      const pad = salvo.modulos[x.modulo].padrao.includes(x.acao);
      return x.efeito === "dar" ? pad : !pad;
    };
    const saindo = (x) => ap.mud.some((m) => m.remover && itemAj(m) === itemAj(x));
    const ajs = ajustesDe(p);
    const listaAj = ajs.length ? `<ul class="aj-lista">${ajs.map((x) => `<li class="${valeHoje(x) ? "" : "vencido"}${saindo(x) ? " saindo" : ""}">
        <span class="aj-sinal ${x.tipo !== "acao" ? "nivel" : x.efeito === "dar" ? "mais" : "menos"}" aria-hidden="true">${x.tipo !== "acao" ? "=" : x.efeito === "dar" ? "+" : "−"}</span>
        <div><b>${esc(textoAjuste(x))}</b><span>Motivo: ${esc(x.motivo)}</span>
          <span>${x.vale_ate ? (valeHoje(x) ? `Até ${dataCurta(x.vale_ate)}, depois volta sozinho ao padrão` : `Venceu em ${dataCurta(x.vale_ate)}: já não vale`) : "Sem prazo"} · ${x.criado_por ? `por ${esc(x.criado_por)}` : "na troca para os 5 níveis"}, ${data(x.criado_em)}</span>
          ${igualPadrao(x) ? '<span class="aviso-igual">Ficou igual ao padrão: pode sair.</span>' : ""}${saindo(x) ? '<span class="aviso-igual">Sai ao salvar.</span>' : ""}</div>
        <button type="button" class="btn btn-c btn-sm" data-desfazer="${esc(itemAj(x))}">${saindo(x) ? "Manter" : "Desfazer"}</button></li>`).join("")}</ul>`
      : `<p class="na">${esc(primeiroNome(p))} segue o padrão do nível e dos departamentos, sem ajustes.</p>`;

    const criaAlgo = ap.mud.some((m) => !m.remover);
    const barra = ap.mud.length ? `<div class="barra-pend" role="region" aria-label="Ajustes não salvos"><div class="barra-txt">
        <b>${ap.mud.length === 1 ? "1 ajuste não salvo" : `${ap.mud.length} ajustes não salvos`}</b>
        <ul>${ap.mud.map((m) => `<li>${esc(textoMud(m))}</li>`).join("")}</ul>
        <p>Muda só para ${esc(primeiroNome(p))}; o padrão dos departamentos continua igual.</p>
        ${ap.erro ? `<div class="erro-d" role="alert">${esc(ap.erro)}</div>` : ""}
        ${criaAlgo ? `<div class="campos-aj"><div class="campo-f"><label for="ap-motivo">Motivo (obrigatório)</label><textarea id="ap-motivo" rows="2" placeholder="Ex.: cobre a coordenação técnica nas férias de janeiro">${esc(ap.motivo)}</textarea></div>
          <div class="campo-f"><label for="ap-prazo">Vale até (opcional)</label><input id="ap-prazo" type="date" min="${AC().hoje}" value="${esc(ap.prazo)}"></div></div>` : ""}</div>
      <div class="barra-botoes"><button type="button" class="btn btn-c" data-acao="descartar-aj">Descartar</button>
        <button type="button" class="btn btn-p" data-acao="salvar-aj" ${ap.salvando || (criaAlgo && ap.motivo.trim().length < 3) ? "disabled" : ""}>${ap.salvando ? "Salvando…" : ap.mud.length === 1 ? "Salvar o ajuste" : "Salvar os ajustes"}</button></div></div>` : "";

    const padraoNivel = `Padrão: ${nomeNivel(c.nivelPadrao)}${c.origemPadrao ? ` (${c.origemPadrao.replace(/^Departamento /, "")})` : ""}`;
    const alcPadrao = (AC().niveis.find((n) => n.nivel === c.nivel) || {}).alcance_padrao;
    return `${cab}
      <div class="ap-campos">
        <div class="campo-f"><label for="ap-nivel">Nível no Projetos Transdata</label><select id="ap-nivel" class="${pendTipo("nivel") ? "pend" : ""}">
          <option value="">${esc(padraoNivel)}</option>${niveisEscolha().map((v) => `<option value="${v}" ${ajN && ajN.nivel === v ? "selected" : ""}>${esc(nomeNivel(v))} (ajuste)</option>`).join("")}</select></div>
        <div class="campo-f"><label for="ap-alcance">Alcance</label><select id="ap-alcance" class="${pendTipo("alcance") ? "pend" : ""}" ${admin ? "disabled" : ""}>
          <option value="">Padrão do nível ${esc(nomeNivel(c.nivel))}: ${esc((ALCANCES[alcPadrao] || "").toLowerCase())}</option>${Object.entries(ALCANCES).map(([v, r]) => `<option value="${v}" ${ajA && ajA.alcance === v ? "selected" : ""}>${esc(r)} (ajuste)</option>`).join("")}</select>
          ${c.alcance === "equipe" && !equipe.length ? `<small class="dica-f">Ninguém responde a ${esc(primeiroNome(p))} ainda: "da equipe" vale como "só os próprios". Defina o "Responde a" na ficha de cada pessoa da equipe.</small>` : ""}</div>
      </div>
      <div class="legenda"><span class="ac ac-herda">Ver</span> padrão <span class="ac ac-dado">+ Ver</span> dado só para ${esc(primeiroNome(p))} <span class="ac ac-tirado">− Ver</span> tirado só de ${esc(primeiroNome(p))} <span class="ac ac-nao">Ver</span> não tem <span class="ac ac-herda ac-pend">Ver</span> não salvo${admin ? "" : " · Clique numa ação para dar ou tirar."}</div>
      ${tabela}
      <div><div class="sub-cab"><h3>Ajustes de ${esc(primeiroNome(p))} no Projetos Transdata</h3>${ajs.some((x) => !saindo(x)) ? '<button type="button" class="btn btn-c btn-sm" data-acao="voltar-padrao">Voltar tudo ao padrão</button>' : ""}</div>${listaAj}</div>
      ${barra}`;
  }
  async function salvarAjustes(p) {
    const ap = estado.ap;
    if (!ap.mud.length) return;
    if (ap.mud.some((m) => !m.remover) && ap.motivo.trim().length < 3) { ap.erro = "Escreva o motivo do ajuste."; desenhar(); $("#ap-motivo")?.focus(); return; }
    ap.salvando = true; ap.erro = ""; desenhar();
    try {
      await rpc("salvar_ajustes", { p_user: p.id, p_sistema: SIS, p_mudancas: ap.mud, p_motivo: ap.motivo.trim() || null, p_vale_ate: ap.prazo || null });
      const n = ap.mud.length;
      await recarregar();
      Object.assign(ap, { mud: [], motivo: "", prazo: "", erro: "", salvando: false });
      desenhar();
      aviso(`${p.nome}: ${n === 1 ? "ajuste salvo" : `${n} ajustes salvos`} e registrados no histórico.`);
    } catch (e) {
      ap.salvando = false; ap.erro = mensagem(e); desenhar();
    }
  }

  // ----- Conferência da troca (fora do menu desde a troca; abre por #conferencia) -----
  function vistaConferencia() {
    if (!AC()) return semNiveis();
    const linhas = estado.comparacao || [];
    const nomes = [...new Set(linhas.map((l) => l.pessoa_id))];
    const fora = divergencias();
    const marca = (v) => (v === "sim" ? '<span class="sim" title="Sim">✓</span>' : v === "não" ? '<span class="nao" title="Não">–</span>' : esc(v));
    const sentido = (l) => (l.hoje === "não" && l.depois === "sim" ? '<span class="ganha">ganha</span>' : l.hoje === "sim" && l.depois === "não" ? '<span class="perde">perde</span>' : '<span class="muda">muda</span>');
    const ganham = nomes.filter((n) => linhas.some((l) => l.pessoa_id === n && l.hoje === "não" && l.depois === "sim")).length;
    const perdem = nomes.filter((n) => linhas.some((l) => l.pessoa_id === n && l.hoje === "sim" && l.depois === "não")).length;
    return `<div class="cab-v"><div><h1>Conferência da troca</h1><p>A troca para os níveis foi feita em 15/12/2026. Esta tela compara, para cada pessoa, o que o papel antigo dava com o que o nível dá agora. O que não aparece aqui ficou igual. Ajuste em <a href="#permissoes">Permissões</a> ou em <a href="#acesso-pessoa">Acesso por pessoa</a>.</p></div></div>
      ${fora.length ? `<div class="aviso-d bad" role="alert">A conta da central não bateu com a do banco para ${esc(listaNomes(fora))}: avise quem cuida do portal.</div>` : ""}
      <section class="kpis" aria-label="Resumo">
        <div class="bloco kpi"><small>Pessoas que mudaram</small><b>${nomes.length}</b><span>com acesso ao Projetos Transdata</span></div>
        <div class="bloco kpi"><small>Ganharam alguma coisa</small><b>${ganham}</b><span>veem ou fazem mais</span></div>
        <div class="bloco kpi"><small>Perderam alguma coisa</small><b>${perdem}</b><span>veem ou fazem menos</span></div>
      </section>
      <section class="bloco">${nomes.length ? `<div class="rolagem"><table class="cap"><thead><tr><th>Pessoa</th><th>O quê</th><th>Papel antigo</th><th>Nível</th><th></th></tr></thead><tbody>
        ${nomes.map((n) => { const ls = linhas.filter((l) => l.pessoa_id === n); const pe = pessoas().find((x) => x.id === n);
          return ls.map((l, i) => `<tr>${i === 0 ? `<td rowspan="${ls.length}" class="conf-pessoa"><b>${esc(ls[0].pessoa)}</b>${pe ? `<span class="na">${esc(pe.email)}</span>` : ""}${pe && !pe.super_admin ? `<a href="#acesso-pessoa" data-ap-ir="${pe.id}">Ajustar</a>` : ""}</td>` : ""}<td>${esc(l.item)}</td><td class="c">${marca(l.hoje)}</td><td class="c">${marca(l.depois)}</td><td>${sentido(l)}</td></tr>`).join(""); }).join("")}
      </tbody></table></div>` : '<p class="vazio-bloco">Ninguém ganhou nem perdeu nada na troca.</p>'}
      <p class="rod-tab">Compara o papel principal antigo de cada pessoa com o nível, os departamentos e os ajustes dela. Contas técnicas (Integração) ficam de fora. Ver projetos continua valendo para todos os projetos do módulo; o alcance limita o que a pessoa altera.</p></section>`;
  }

  // ===== Montagem =====
  const VISTAS = { geral: vistaGeral, pessoas: vistaPessoas, niveis: vistaNiveis, modulos: vistaModulos, departamentos: vistaDepartamentos, historico: vistaHistorico,
    "niveis-hierarquicos": vistaNiveisNovos, permissoes: vistaPermissoes, "acesso-pessoa": vistaAcessoPessoa, conferencia: vistaConferencia };
  const rota = () => { const h = location.hash.slice(1); return VISTAS[h] ? h : "geral"; };
  function telaAviso(titulo, texto, botao) {
    $("#app").innerHTML = `<div class="aviso-tela"><h1>${esc(titulo)}</h1><p>${esc(texto)}</p>${botao || '<p><a class="btn btn-p" href="/">Voltar ao portal</a></p>'}</div>`;
  }
  function desenhar() {
    if (!estado.dados) return;
    const r = rota();
    const foco = document.activeElement && document.activeElement.id;
    const aberta = estado.aberta && pessoas().find((p) => p.id === estado.aberta);
    $("#app").innerHTML = `<div class="central">${lateral(r)}<main class="conteudo">${VISTAS[r]()}</main></div>${aberta ? drawerPessoa(aberta) : ""}`;
    // A tela é redesenhada a cada mudança: o foco volta para o mesmo campo (busca, seletor, caixa de marcar)
    const el = foco && document.getElementById(foco);
    if (el) {
      el.focus();
      if (el.type === "search" || el.type === "text") el.setSelectionRange(el.value.length, el.value.length);
    }
  }

  // ===== Eventos =====
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-pend],[data-pessoa],[data-acao],[data-aba],[data-nivel],[data-ver-pend],[data-editar-dep],[data-ver-dep],"
      + "[data-perm],[data-dep-sis],[data-ap-pessoa],[data-ap-filtro],[data-ap-acao],[data-desfazer],[data-ap-ir]");
    if (!t || !estado.dados) return;
    const p = estado.aberta && pessoas().find((x) => x.id === estado.aberta);
    const pAp = estado.ap.id && pessoas().find((x) => x.id === estado.ap.id);
    // ----- níveis novos -----
    if (t.dataset.perm) { const [mo, ac, L] = t.dataset.perm.split("|"); clicarPerm(mo, ac, Number(L)); desenhar(); return; }
    if (t.dataset.depSis) {
      const ds = AC().departamentos.find((x) => x.departamento_id === t.dataset.depSis && x.sistema === SIS);
      estado.depSis = t.dataset.depSis;
      estado.depSisR = { nivel: ds ? ds.nivel : 1, modulos: ds ? [...ds.modulos] : [], consulta: ds ? [...ds.modulos_consulta] : [] };
      desenhar(); setTimeout(() => $(`#dsn-${t.dataset.depSis}`)?.focus(), 0); return;
    }
    if (t.dataset.apPessoa) { trocarPessoaAp(t.dataset.apPessoa); desenhar(); return; }
    if (t.dataset.apFiltro) { estado.ap.filtro = t.dataset.apFiltro; desenhar(); return; }
    if (t.dataset.apAcao && pAp) { const [mo, ac] = t.dataset.apAcao.split("|"); clicarAcaoAp(pAp, mo, ac); estado.ap.erro = ""; desenhar(); return; }
    if (t.dataset.desfazer && pAp) {
      const ap = estado.ap, k = t.dataset.desfazer, i = ap.mud.findIndex((m) => m.remover && itemAj(m) === k);
      if (i >= 0) ap.mud.splice(i, 1);
      else { const [tipo, modulo, acao] = k.split("|"); ap.mud = ap.mud.filter((m) => itemAj(m) !== k); ap.mud.push(tipo === "acao" ? { tipo, modulo, acao, remover: true } : { tipo, remover: true }); }
      desenhar(); return;
    }
    if (t.dataset.apIr) {
      e.preventDefault();
      trocarPessoaAp(t.dataset.apIr);
      if (estado.aberta) fecharPessoa();
      if (location.hash !== "#acesso-pessoa") location.hash = "acesso-pessoa"; else desenhar();
      return;
    }
    if (t.dataset.pend) { estado.pend = estado.pend === t.dataset.pend ? "" : t.dataset.pend; desenhar(); }
    else if (t.dataset.verPend) { estado.pend = t.dataset.verPend; location.hash = "pessoas"; }
    else if (t.dataset.verDep) { Object.assign(estado, { pend: "", departamento: t.dataset.verDep }); location.hash = "pessoas"; }
    else if (t.dataset.pessoa) abrirPessoa(t.dataset.pessoa);
    else if (t.dataset.aba) { estado.aba = t.dataset.aba; desenhar(); }
    else if (t.dataset.nivel) { estado.nivel = t.dataset.nivel; desenhar(); }
    else if (t.dataset.editarDep) {
      const d = departamento(t.dataset.editarDep);
      estado.depEditando = d.id;
      estado.depRascunho = { nome: d.nome, ativo: d.ativo, cs_flow: (d.perfil || {}).cs_flow || "", transmobile: (d.perfil || {}).transmobile || "", roadmap: (d.perfil || {}).roadmap || "" };
      desenhar();
    }
    else switch (t.dataset.acao) {
      case "fechar": fecharPessoa(); break;
      case "salvar": if (p) salvarPessoa(p); break;
      case "aplicar-perfil": if (p) aplicarPerfil(p); break;
      case "suspender": estado.suspendendo = true; desenhar(); setTimeout(() => $("#d-motivo")?.focus(), 0); break;
      case "cancelar-suspensao": estado.suspendendo = false; estado.motivo = ""; desenhar(); break;
      case "confirmar-suspensao": if (p) suspensao(p, true); break;
      case "reativar": if (p) suspensao(p, false); break;
      case "definir-senha": estado.senha.aberta = true; estado.erroDrawer = ""; desenhar(); setTimeout(() => $("#d-senha")?.focus(), 0); break;
      case "gerar-senha": estado.senha.valor = gerarSenha(); desenhar(); setTimeout(() => { const i = $("#d-senha"); if (i) { i.focus(); i.select(); } }, 0); break;
      case "cancelar-senha": limparSenha(); estado.erroDrawer = ""; desenhar(); setTimeout(() => $('[data-acao="definir-senha"]')?.focus(), 0); break;
      case "copiar-senha":
        navigator.clipboard.writeText(estado.senha.salva).then(() => aviso("Senha copiada."), () => aviso("Não foi possível copiar: selecione a senha e copie.", true));
        break;
      case "novo-dep": estado.novoDep = true; desenhar(); setTimeout(() => $("#novo-dep-nome")?.focus(), 0); break;
      case "cancelar-novo-dep": estado.novoDep = false; estado.novoDepNome = ""; desenhar(); break;
      case "cancelar-dep": estado.depEditando = null; estado.depRascunho = null; desenhar(); break;
      case "descartar-perm": estado.permRascunho = {}; desenhar(); break;
      case "salvar-perm": salvarPerm(); break;
      case "cancelar-dep-sis": estado.depSis = null; estado.depSisR = null; desenhar(); break;
      case "descartar-aj": Object.assign(estado.ap, { mud: [], motivo: "", prazo: "", erro: "" }); desenhar(); break;
      case "salvar-aj": if (pAp) salvarAjustes(pAp); break;
      case "voltar-padrao":
        if (pAp) {
          const ap = estado.ap;
          ap.mud = ajustesDe(pAp).map((x) => (x.tipo === "acao" ? { tipo: x.tipo, modulo: x.modulo, acao: x.acao, remover: true } : { tipo: x.tipo, remover: true }));
          desenhar();
        }
        break;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && estado.aberta) fecharPessoa();
    if (e.key === "Enter" && e.target.matches && e.target.matches("tr.linha")) abrirPessoa(e.target.dataset.pessoa);
  });
  function atualizarRodape() {
    const p = estado.aberta && pessoas().find((x) => x.id === estado.aberta);
    const botao = document.querySelector('[data-acao="salvar"]');
    if (!p || !botao) return;
    const n = totalMudancas(mudancas(p));
    botao.disabled = !n || estado.salvando;
    botao.textContent = textoSalvar(n);
  }
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "f-busca") { estado.busca = t.value; desenhar(); return; }
    if (t.id === "ap-busca") { estado.ap.busca = t.value; desenhar(); return; }
    if (t.id === "ap-motivo") {
      // sem redesenhar (o texto continua sendo digitado): só libera o botão quando há motivo
      estado.ap.motivo = t.value;
      const b = document.querySelector('[data-acao="salvar-aj"]');
      if (b && !estado.ap.salvando) b.disabled = estado.ap.mud.some((m) => !m.remover) && t.value.trim().length < 3;
      return;
    }
    if (t.id === "ap-prazo") { estado.ap.prazo = t.value; return; }
    if (t.id === "novo-dep-nome") { estado.novoDepNome = t.value; return; }
    if (t.matches("[data-campo-motivo]")) { estado.motivo = t.value; return; }
    if (t.matches("[data-campo-senha]")) { estado.senha.valor = t.value; return; }
    if (t.dataset.depCampo && estado.depRascunho && t.type !== "checkbox") { estado.depRascunho[t.dataset.depCampo] = t.value; return; }
    if (estado.rascunho && t.dataset.campo && (t.tagName === "INPUT")) { estado.rascunho[t.dataset.campo] = t.value; atualizarRodape(); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "f-emp") { estado.empresa = t.value; desenhar(); return; }
    if (t.id === "f-dep") { estado.departamento = t.value; desenhar(); return; }
    if (t.id === "f-sis") { estado.sistema = t.value; desenhar(); return; }
    if (t.matches("[data-trocar-senha]")) { estado.senha.trocar = t.checked; return; }
    // ----- níveis novos -----
    if (t.id === "ap-nivel" || t.id === "ap-alcance") {
      const pAp = estado.ap.id && pessoas().find((x) => x.id === estado.ap.id);
      if (pAp) { escolherAp(pAp, t.id === "ap-nivel" ? "nivel" : "alcance", t.value); estado.ap.erro = ""; desenhar(); }
      return;
    }
    if (t.id === "ap-prazo") { estado.ap.prazo = t.value; return; }
    if (estado.depSisR && (t.matches("[data-dsn]") || t.dataset.dsm || t.dataset.dsc)) {
      const r = estado.depSisR;
      if (t.matches("[data-dsn]")) r.nivel = Number(t.value);
      else {
        const campo = t.dataset.dsm ? "modulos" : "consulta", mod = t.dataset.dsm || t.dataset.dsc;
        const s = new Set(r[campo]);
        if (t.checked) s.add(mod); else s.delete(mod);
        r[campo] = modulosCs().map((m) => m.modulo).filter((k) => s.has(k));
        // aberto por inteiro não fica também na consulta
        if (campo === "modulos" && t.checked) r.consulta = r.consulta.filter((k) => k !== mod);
      }
      desenhar();
      return;
    }
    if (t.dataset.depCampo && estado.depRascunho) { estado.depRascunho[t.dataset.depCampo] = t.type === "checkbox" ? t.checked : t.value; return; }
    if (!estado.rascunho) return;
    if (t.dataset.acesso) {
      const p = pessoas().find((x) => x.id === estado.aberta);
      if (!p) return;
      mudarAcesso(p, t.dataset.acesso, t.checked);
      estado.erroDrawer = "";
      desenhar();
      document.querySelector(`[data-acesso="${t.dataset.acesso}"]`)?.focus();
      return;
    }
    if (t.id === "d-cs-nivel") {
      // o nível igual ao dos departamentos é "seguir o departamento" (sem ajuste)
      const p = pessoas().find((x) => x.id === estado.aberta), v = Number(t.value) || null;
      estado.rascunho.cs_nivel = v && v !== nivelPelosDeps(estado.rascunho.departamentos).nivel ? v : null;
      if (p) { trocarBlocoNivelCs(p); document.getElementById("d-cs-nivel")?.focus(); }
    } else if (t.dataset.campo && t.tagName === "SELECT") {
      estado.rascunho[t.dataset.campo] = t.value;
      if (t.id === "d-tm") { const el = document.getElementById("d-tm-desc"); if (el) el.textContent = textoNivelTm(t.value); }
    } else if (t.dataset.empPessoa) {
      const s = new Set(estado.rascunho.empresas);
      if (t.checked) s.add(t.dataset.empPessoa); else s.delete(t.dataset.empPessoa);
      estado.rascunho.empresas = ordemEmp([...s]);
    } else if (t.dataset.depPessoa) {
      const s = new Set(estado.rascunho.departamentos);
      if (t.checked) s.add(t.dataset.depPessoa); else s.delete(t.dataset.depPessoa);
      estado.rascunho.departamentos = ordemDep([...s]);
      const b = document.querySelector('[data-acao="aplicar-perfil"]');
      if (b) {
        b.disabled = !s.size;
        b.textContent = s.size > 1 ? "Aplicar o perfil dos departamentos" : "Aplicar o perfil do departamento";
      }
      // o nível do Projetos Transdata acompanha os departamentos (quando não foi escolhido outro)
      const p = pessoas().find((x) => x.id === estado.aberta);
      if (p) trocarBlocoNivelCs(p);
    } else if (t.dataset.cs) {
      // Só o "Super admin do Projetos Transdata" é escolhido aqui; os outros papéis da conta ficam como estão
      const s = new Set(estado.rascunho.cs);
      if (t.checked) s.add(t.dataset.cs); else s.delete(t.dataset.cs);
      if (!s.size) s.add("leitor");
      estado.rascunho.cs = ORDEM_CS.filter((k) => s.has(k));
    } else if (t.dataset.tmMod) {
      const s = new Set(estado.rascunho.tm_modulos);
      if (t.checked) s.add(t.dataset.tmMod); else s.delete(t.dataset.tmMod);
      estado.rascunho.tm_modulos = TM_MODULOS.map(([k]) => k).filter((k) => s.has(k));
    }
    atualizarRodape();
  });
  document.addEventListener("submit", (e) => {
    const f = e.target;
    if (f.matches("[data-form-dep]")) { e.preventDefault(); salvarDep(f.dataset.formDep); }
    if (f.matches("[data-form-novo-dep]")) { e.preventDefault(); criarDep(); }
    if (f.matches("[data-form-dep-sis]")) { e.preventDefault(); salvarDepSis(); }
    if (f.matches("[data-form-senha]")) {
      e.preventDefault();
      const p = estado.aberta && pessoas().find((x) => x.id === estado.aberta);
      if (p) definirSenha(p);
    }
  });
  window.addEventListener("hashchange", () => { estado.aberta = null; desenhar(); window.scrollTo(0, 0); });

  // ===== Início =====
  async function iniciar() {
    if (DEMO) {
      await recarregar(); estado.email = "voce@exemplo.com";
      $("#topo-quem").innerHTML = '<span class="selo-demo">Demonstração · dados fictícios</span>';
      desenhar();
      return;
    }
    if (!sb) { telaAviso("Não foi possível abrir a central", "Recarregue a página. Se continuar, avise o administrador do portal."); return; }
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { location.replace("/?voltar=" + encodeURIComponent("/configuracoes/" + location.hash)); return; }
    estado.email = session.user.email || "";
    $("#topo-quem").textContent = estado.email;
    const sa = await portal.rpc("eh_super_admin");
    if (sa.error || sa.data !== true) {
      telaAviso("Esta área é só do super admin do portal", "A central de configurações ajusta o acesso de todas as pessoas a todos os sistemas. Se você precisa mudar algo, fale com o administrador do portal.");
      return;
    }
    try { await recarregar(); } catch (e) { telaAviso("Não foi possível carregar a central", mensagem(e)); return; }
    desenhar();
    sb.auth.onAuthStateChange((_ev, s) => { if (!s) location.replace("/"); });
  }

  // ===== Modo demonstração (localhost com ?demo): nomes fictícios =====
  const demo = (function () {
    const E = [{ id: "e1", nome: "Transdata", teste: false }, { id: "e2", nome: "Transmobile", teste: false }, { id: "e3", nome: "Empresa Teste", teste: true }];
    const nomesDep = ["Comercial", "Projetos", "Implantação", "Suporte", "Diretoria", "Gestão de Contratos", "Produtos", "Desenvolvimento", "Desenvolvimento de Negócios", "RH", "Engenharia"];
    const D = nomesDep.map((n, i) => ({ id: `d${i + 1}`, nome: n, ordem: i + 1, ativo: true,
      perfil: { cs_flow: n === "Projetos" ? "projetos" : n === "Implantação" ? "implantacao" : "leitor", transmobile: null, roadmap: n === "Projetos" ? "editor" : "leitor" } }));
    const dias = (n) => new Date(Date.now() - n * 86400000).toISOString();
    const P = (id, nome, email, emp, dep, cargo, cs, tm, mods, rm, ult, extra) => Object.assign({
      id, email, nome, nome_definido: nome, empresas: Array.isArray(emp) ? emp : emp ? [emp] : [], departamentos: Array.isArray(dep) ? dep : dep ? [dep] : [], cargo, suspensa_em: null, motivo_suspensao: null, conta_principal: null,
      ultimo_acesso: ult, criado_em: dias(90), super_admin: false, so_transmobile: false, cs_cadastro: true, cs_situacao: "ativo",
      cs, tm_cadastro: tm.length > 0, tm, tm_modulos: mods, rm, sem_roadmap: false,
    }, extra || {});
    const todos = TM_MODULOS.map(([k]) => k);
    const pessoasDemo = [
      P("p1", "Você (super admin)", "voce@exemplo.com", "e1", "d2", "Gerente de relacionamento", ["admin", "super_admin"], ["admin"], todos, "admin", dias(0), { super_admin: true }),
      P("p2", "Ana Ribeiro", "ana@exemplo.com", ["e1", "e2"], ["d1", "d5"], "Diretoria", ["admin"], ["admin"], todos, "editor", dias(1)),
      P("p3", "Bruno Tavares", "bruno@exemplo.com", "e1", null, "Projetos", ["projetos"], ["user"], todos, "editor", dias(3)),
      P("p4", "Carla Nunes", "carla@exemplo.com", "e1", "d1", "", ["comercial"], [], [], "editor", dias(12)),
      P("p5", "diego@exemplo.com", "diego@exemplo.com", "e1", null, "", ["implantacao"], [], [], "editor", dias(40), { nome_definido: "diego@exemplo.com" }),
      P("p6", "Elisa Prado", "elisa@exemplo.com", "e2", null, "", [], ["user"], ["projetos", "dashboard"], null, dias(130), { cs_cadastro: false, so_transmobile: true, nome_definido: null }),
      P("p7", "Fábio Lima", "fabio@exemplo.com", "e1", "d8", "Desenvolvimento", ["desenvolvimento"], [], [], "leitor", dias(5)),
      P("p8", "Fábio Lima", "fabio.lima@gmail.example", "e2", null, "", [], ["leitor"], todos, null, null, { cs_cadastro: false, so_transmobile: true, nome_definido: null, conta_principal: "p7" }),
      P("p9", "Gustavo Rocha", "gustavo@exemplo.com", "e1", "d11", "", ["leitor"], [], [], "leitor", dias(200), { suspensa_em: dias(10), motivo_suspensao: "Saiu da empresa" }),
      P("p10", "Conta de teste", "teste@exemplo.com", "e3", null, "", ["admin"], [], [], null, dias(60), { sem_roadmap: true }),
    ];
    const papeis = ORDEM_CS.map((papel) => ({ papel, permissoes: { scope: papel === "projetos" || papel === "gerente_projetos" ? "own" : "all",
      modules: { projects: { view: papel !== "comercial", create: ["admin", "super_admin", "projetos", "gerente_projetos"].includes(papel), edit: ["admin", "super_admin", "projetos", "gerente_projetos"].includes(papel) },
        dashboard: { view: true }, implantacao: { view: true }, report_imp: { view: papel === "implantacao", create: papel === "implantacao" },
        admin_users: { view: ["admin", "super_admin"].includes(papel), edit: ["admin", "super_admin"].includes(papel) } } } }));
    let base = { pessoas: pessoasDemo, empresas: E, departamentos: D, papeis_cs: papeis };
    const historico = [{ quando: dias(10), autor: "Você (super admin)", pessoa: "Gustavo Rocha", sistema: "Todos os sistemas", campo: "Acesso", antes: "ativo", depois: "suspenso", motivo: "Saiu da empresa" }];
    const reg = (pessoa, sistema, campo, antes, depois, motivo) => historico.unshift({ quando: new Date().toISOString(), autor: "Você (super admin)", pessoa, sistema, campo, antes, depois, motivo: motivo || null });

    // Níveis novos: o mesmo que a migração 20261215100000 semeia, com os quatro níveis de 20261217100000
    const hojeDemo = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const diaDemo = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const M = (modulo, nome, grupo, ordem, acoes, minimos, extra) => ({ sistema: "cs_flow", modulo, nome, grupo, ordem, acoes, exige_funcao: null, rotulos: {}, minimos, ...(extra || {}) });
    const MODS = [
      M("dashboard", "Dashboard", "Projetos", 10, ["view"], [1]),
      M("projects", "Gestão de Projetos", "Projetos", 20, ["view", "create", "edit", "delete", "move_card"], [1, 2, 2, 2, 2]),
      M("visao_comercial", "Visão Comercial", "Projetos", 30, ["view"], [1]),
      M("report_imp", "Report IMP", "Implantação", 40, ["view", "create", "delete"], [1, 2, 2]),
      M("agenda_solicitacao", "Agenda", "Implantação", 50, ["view", "create", "approve"], [1, 2, 4], { rotulos: { create: "Solicitar visita" } }),
      M("agenda_calendario", "Agenda técnica", "Implantação", 60, ["view"], [1]),
      M("agenda_tecnicos", "Cadastro de técnicos", "Implantação", 70, ["edit"], [4], { rotulos: { edit: "Cadastrar técnicos" } }),
      M("area_implantador", "Área do Implantador", "Implantação", 80, ["view"], [2], { exige_funcao: "implantador", rotulos: { view: "Ver a própria agenda" } }),
      M("financeiro", "Gestão de Contratos", "Outros módulos", 90, ["view"], [1]),
      M("suporte", "Suporte Técnico", "Outros módulos", 100, ["view"], [1]),
      M("acervo", "Acervo Técnico", "Outros módulos", 110, ["view"], [1]),
      M("grandes_operacoes", "Grandes Operações", "Outros módulos", 120, ["view", "edit"], [4, 4]),
    ];
    const PADRAO_DEP = ["dashboard", "projects", "financeiro", "suporte", "acervo"];
    const MODS_DEP = {
      Projetos: [["dashboard", "projects", "visao_comercial", "agenda_solicitacao", "agenda_calendario", "financeiro", "suporte", "acervo"], []],
      "Implantação": [["report_imp", "agenda_calendario", "agenda_tecnicos", "area_implantador"], ["dashboard", "projects", "agenda_solicitacao", "suporte", "acervo"]],
      Comercial: [["dashboard", "projects", "visao_comercial", "financeiro", "suporte", "acervo"], []],
      Diretoria: [["dashboard", "projects", "visao_comercial", "financeiro", "suporte", "acervo"], []],
    };
    const acessoDemo = {
      hoje: hojeDemo,
      niveis: [
        { nivel: 1, nome: "Leitura", descricao: "Consulta os módulos que o departamento libera. Não cria, não edita e não exclui.", alcance_padrao: "todos" },
        { nivel: 2, nome: "Editor", descricao: "Cria e edita: projetos, Report IMP, solicitações de agenda, ações da Melhoria Contínua.", alcance_padrao: "proprios" },
        { nivel: 4, nome: "Administrador", descricao: "Administra um sistema: libera pessoas, aprova a agenda, muda níveis e permissões e cuida dos ajustes dele.", alcance_padrao: "todos" },
        { nivel: 5, nome: "Super admin", descricao: "Tudo em todos os sistemas, inclusive a Administração inteira.", alcance_padrao: "todos" },
      ],
      sistemas: [{ sistema: "cs_flow", nome: "Projetos Transdata", ordem: 1, nivel_sem_departamento: 1, modulos_sem_departamento: PADRAO_DEP },
        { sistema: "transmobile", nome: "Projetos Transmobile", ordem: 2, nivel_sem_departamento: null, modulos_sem_departamento: [] },
        { sistema: "roadmap", nome: "Melhoria Contínua", ordem: 3, nivel_sem_departamento: null, modulos_sem_departamento: [] }],
      modulos: MODS.map(({ minimos, ...m }) => m),
      permissoes: MODS.flatMap((m) => m.acoes.map((acao, i) => ({ sistema: "cs_flow", modulo: m.modulo, acao, nivel_minimo: m.minimos[i] }))),
      secoes: ["Identificação", "Datas", "Frota", "Soluções / Escopo", "Equipamentos", "Integrações", "Acompanhamento", "Anexos", "Status / Kanban"]
        .map((nome, i) => ({ sistema: "cs_flow", modulo: "projects", secao: `s${i + 1}`, nome, nivel_minimo: 2 })),
      departamentos: D.map((d) => ({ departamento_id: d.id, sistema: "cs_flow", nivel: d.nome === "Projetos" || d.nome === "Implantação" ? 2 : 1,
        modulos: (MODS_DEP[d.nome] || [PADRAO_DEP])[0], modulos_consulta: (MODS_DEP[d.nome] || [PADRAO_DEP, []])[1] })),
      ajustes: [
        { id: "a1", user_id: "p2", sistema: "cs_flow", tipo: "nivel", nivel: 4, alcance: null, modulo: null, acao: null, efeito: null, motivo: "Troca para os 5 níveis: era Admin no Projetos Transdata.", vale_ate: null, criado_em: dias(0), criado_por: null },
        { id: "a2", user_id: "p10", sistema: "cs_flow", tipo: "nivel", nivel: 4, alcance: null, modulo: null, acao: null, efeito: null, motivo: "Troca para os 5 níveis: era Admin no Projetos Transdata.", vale_ate: null, criado_em: dias(0), criado_por: null },
        { id: "a3", user_id: "p4", sistema: "cs_flow", tipo: "acao", nivel: null, alcance: null, modulo: "report_imp", acao: "view", efeito: "dar", motivo: "Acompanha as implantações dos clientes dela.", vale_ate: diaDemo(20), criado_em: dias(3), criado_por: "Você (super admin)" },
        { id: "a4", user_id: "p3", sistema: "cs_flow", tipo: "acao", nivel: null, alcance: null, modulo: "projects", acao: "delete", efeito: "tirar", motivo: "Pedido da diretoria: projeto só é excluído pela coordenação.", vale_ate: null, criado_em: dias(5), criado_por: "Ana Ribeiro" },
      ],
      responde_a: { p3: "p2", p4: "p2" },
      implantadores: ["p5"],
      acesso: null,
    };
    const comparacaoDemo = [
      { pessoa_id: "p4", pessoa: "Carla Nunes", item: "Dashboard › Ver", hoje: "não", depois: "sim" },
      { pessoa_id: "p4", pessoa: "Carla Nunes", item: "Gestão de Projetos › Ver", hoje: "não", depois: "sim" },
      { pessoa_id: "p4", pessoa: "Carla Nunes", item: "Report IMP › Ver", hoje: "não", depois: "sim" },
      { pessoa_id: "p3", pessoa: "Bruno Tavares", item: "Gestão de Projetos › Excluir", hoje: "sim", depois: "não" },
    ];
    const nomeDemo = (id) => (base.pessoas.find((x) => x.id === id) || {}).nome || null;
    const nivelDemo = (n) => (acessoDemo.niveis.find((x) => x.nivel === n) || {}).nome;
    return {
      historico,
      dados: () => JSON.parse(JSON.stringify(base)),
      async rpc(fn, a) {
        await new Promise((r) => setTimeout(r, 150));
        if (fn === "carregar") return JSON.parse(JSON.stringify(base));
        if (fn === "listar_historico") return historico.slice();
        if (fn === "salvar_pessoa") {
          const p = base.pessoas.find((x) => x.id === a.p_user), d = a.p_dados;
          if (d.nome) { reg(p.nome, "Portal", "Nome", p.nome, d.nome); p.nome = p.nome_definido = d.nome; }
          if (d.empresas) {
            const n = (ids) => E.filter((x) => ids.includes(x.id)).map((x) => x.nome).join(", ");
            reg(p.nome, "Portal", "Empresas", n(p.empresas), n(d.empresas)); p.empresas = d.empresas;
          }
          if (d.departamentos) {
            const n = (ids) => D.filter((x) => ids.includes(x.id)).map((x) => x.nome).join(", ");
            reg(p.nome, "Portal", "Departamentos", n(p.departamentos), n(d.departamentos)); p.departamentos = d.departamentos;
          }
          if ("cargo" in d) { reg(p.nome, "Portal", "Cargo", p.cargo, d.cargo); p.cargo = d.cargo; }
          if ("cs_acesso" in d) {
            const tinha = p.cs_cadastro && p.cs_situacao === "ativo";
            if (d.cs_acesso) {
              if (!tinha) { reg(p.nome, "Projetos Transdata", "Acesso", "sem acesso", "com acesso"); p.cs_cadastro = true; p.cs_situacao = "ativo"; }
              if (!(d.cs && d.cs.length) && !p.cs.length) d.cs = ["leitor"];
            } else {
              if (tinha || p.cs.length) { reg(p.nome, "Projetos Transdata", "Acesso", "com acesso", "sem acesso"); p.cs = []; p.cs_situacao = "pendente"; }
              delete d.cs;
            }
          }
          if (d.cs) { reg(p.nome, "Projetos Transdata", "Papel", p.cs.join(", "), d.cs.join(", ")); p.cs = d.cs; }
          if ("tm_acesso" in d) {
            if (d.tm_acesso && !p.tm_cadastro) {
              reg(p.nome, "Projetos Transmobile", "Acesso", "sem acesso", "com acesso"); p.tm_cadastro = true;
              d.tm = d.tm || "user"; d.tm_modulos = d.tm_modulos || TODOS_TM.slice();
            } else if (!d.tm_acesso) {
              if (p.tm_cadastro) { reg(p.nome, "Projetos Transmobile", "Acesso", "com acesso", "sem acesso"); p.tm_cadastro = false; p.tm = []; p.tm_modulos = []; }
              delete d.tm; delete d.tm_modulos;
            }
          }
          if (d.tm) { reg(p.nome, "Projetos Transmobile", "Nível", p.tm.join(", "), d.tm); p.tm = [d.tm]; }
          if (d.tm_modulos) { reg(p.nome, "Projetos Transmobile", "Módulos", p.tm_modulos.join(", "), d.tm_modulos.join(", ")); p.tm_modulos = d.tm_modulos; }
          if (d.rm === "nenhum") { reg(p.nome, "Melhoria Contínua", "Acesso", p.rm || "ainda não entrou", "sem acesso"); p.rm = null; p.sem_roadmap = true; }
          else if (d.rm) { reg(p.nome, "Melhoria Contínua", "Nível", p.rm || "sem acesso", d.rm); p.rm = d.rm; p.sem_roadmap = false; }
          return null;
        }
        if (fn === "salvar_departamento") {
          if (!a.p_id) { const id = `d${D.length + 1}`; D.push({ id, nome: a.p_dados.nome, ordem: D.length + 1, ativo: true, perfil: a.p_dados.perfil }); reg(null, "Portal", "Departamento criado", null, a.p_dados.nome); return id; }
          const d = D.find((x) => x.id === a.p_id);
          if (JSON.stringify(d.perfil) !== JSON.stringify(a.p_dados.perfil)) reg(null, "Portal", `Perfil de ${a.p_dados.nome}`, JSON.stringify(d.perfil), JSON.stringify(a.p_dados.perfil));
          Object.assign(d, { nome: a.p_dados.nome, ativo: a.p_dados.ativo, perfil: a.p_dados.perfil });
          return d.id;
        }
        if (fn === "carregar_acesso") return JSON.parse(JSON.stringify(acessoDemo));
        if (fn === "comparar_cs_flow") return comparacaoDemo.slice();
        if (fn === "salvar_permissoes") {
          for (const m of a.p_mudancas) {
            const p = acessoDemo.permissoes.find((x) => x.modulo === m.modulo && x.acao === m.acao);
            const mod = acessoDemo.modulos.find((x) => x.modulo === m.modulo);
            reg(null, "Projetos Transdata", `Permissão · ${mod.nome} › ${(mod.rotulos || {})[m.acao] || ACOES[m.acao]}`, `a partir de ${nivelDemo(p.nivel_minimo)}`, `a partir de ${nivelDemo(m.nivel_minimo)}`);
            p.nivel_minimo = m.nivel_minimo;
          }
          return null;
        }
        if (fn === "salvar_departamento_sistema") {
          const ds = acessoDemo.departamentos.find((x) => x.departamento_id === a.p_departamento);
          const dep = D.find((x) => x.id === a.p_departamento);
          const novo = { departamento_id: a.p_departamento, sistema: "cs_flow", nivel: a.p_dados.nivel, modulos: a.p_dados.modulos,
            modulos_consulta: a.p_dados.modulos_consulta.filter((k) => !a.p_dados.modulos.includes(k)) };
          if (ds) Object.assign(ds, novo); else acessoDemo.departamentos.push(novo);
          reg(null, "Projetos Transdata", `Departamento ${dep.nome}`, null, `${nivelDemo(novo.nivel)}, ${novo.modulos.length} módulos`);
          return null;
        }
        if (fn === "salvar_ajustes") {
          if (a.p_vale_ate && a.p_vale_ate < hojeDemo) throw new Error("O prazo já passou. Escolha uma data a partir de hoje.");
          for (const m of a.p_mudancas) {
            const k = `${m.tipo}|${m.modulo || ""}|${m.acao || ""}`;
            const i = acessoDemo.ajustes.findIndex((x) => x.user_id === a.p_user && `${x.tipo}|${x.modulo || ""}|${x.acao || ""}` === k);
            if (i >= 0) acessoDemo.ajustes.splice(i, 1);
            if (m.remover) { reg(nomeDemo(a.p_user), "Projetos Transdata", "Ajuste desfeito", k, "padrão"); continue; }
            if (!a.p_motivo) throw new Error("Escreva o motivo do ajuste.");
            acessoDemo.ajustes.unshift({ id: `a${Date.now()}${k}`, user_id: a.p_user, sistema: "cs_flow", tipo: m.tipo, nivel: m.nivel || null, alcance: m.alcance || null,
              modulo: m.modulo || null, acao: m.acao || null, efeito: m.efeito || null, motivo: a.p_motivo, vale_ate: a.p_vale_ate, criado_em: new Date().toISOString(), criado_por: "Você (super admin)" });
            reg(nomeDemo(a.p_user), "Projetos Transdata", "Ajuste", "padrão", k, a.p_motivo);
          }
          return null;
        }
        if (fn === "definir_responde_a") {
          const antes = acessoDemo.responde_a[a.p_user] || null;
          if (a.p_gestor) acessoDemo.responde_a[a.p_user] = a.p_gestor; else delete acessoDemo.responde_a[a.p_user];
          reg(nomeDemo(a.p_user), "Portal", "Responde a", nomeDemo(antes), nomeDemo(a.p_gestor));
          return null;
        }
        throw new Error("função desconhecida");
      },
      async admin(c) {
        await new Promise((r) => setTimeout(r, 150));
        const p = base.pessoas.find((x) => x.id === c.user_id);
        if (c.acao === "definir_senha") {
          reg(p.nome, "Todos os sistemas", "Senha", null, "definida pelo super admin", c.trocar ? "a pessoa troca no próximo acesso" : null);
          return { ok: true, email_confirmado: false };
        }
        p.suspensa_em = c.acao === "suspender" ? new Date().toISOString() : null;
        p.motivo_suspensao = c.acao === "suspender" ? c.motivo : null;
        reg(p.nome, "Todos os sistemas", "Acesso", c.acao === "suspender" ? "ativo" : "suspenso", c.acao === "suspender" ? "suspenso" : "ativo", c.motivo);
      },
    };
  })();

  iniciar();
})();
