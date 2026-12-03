// Central "Configurações e ajustes do portal" (Fase 1, 30/11/2026). Só o super admin do portal entra.
// - Lê tudo por portal.carregar() e portal.listar_historico(); grava por portal.salvar_pessoa() e
//   portal.salvar_departamento(). Suspender, reativar e definir a senha pela função de borda portal-admin.
// - A central ajusta os níveis que cada sistema já tem (decisão do usuário): CS Flow (public.user_roles),
//   Transmobile (transmobile.user_roles e user_module_access) e Roadmap (roadmap.membros).
// - Dá e tira o acesso aos três sistemas (chave "Com acesso" em cada um): cs_acesso, tm_acesso e rm "nenhum".
// - Modo demonstração (só em localhost, com ?demo): dados fictícios, nada vai para o banco.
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
  const ROTULO_TM = { admin: "Administrador", user: "Usuário" };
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
  const NIVEL_TM = { user: 1, admin: 2 };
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
    const [d, h] = await Promise.all([rpc("carregar"), rpc("listar_historico", { p_limite: 300 })]);
    estado.dados = d;
    estado.historico = h || [];
  }

  // ===== Níveis na tabela =====
  function nvPortal(p) { return p.super_admin ? '<span class="nv nv-adm">Super admin</span>' : '<span class="nv nv-ler">Usuário</span>'; }
  function nvCs(p) {
    if (!temCs(p)) return '<span class="nv nv-nao">Sem acesso</span>';
    if (!p.cs.length) return '<span class="nv nv-nao">Sem papel</span>';
    return p.cs.map((r) => `<span class="nv ${r === "super_admin" || r === "admin" ? "nv-adm" : r === "user" || r === "leitor" ? "nv-ler" : "nv-edit"}">${esc(ROTULO_CS[r] || r)}</span>`).join("");
  }
  function nvTm(p) {
    if (!p.tm_cadastro) return '<span class="nv nv-nao">Sem acesso</span>';
    const nivel = p.tm.includes("admin") ? "admin" : p.tm.includes("user") ? "user" : "";
    return (nivel ? `<span class="nv ${nivel === "admin" ? "nv-adm" : "nv-ler"}">${ROTULO_TM[nivel]}</span>` : '<span class="nv nv-nao">Sem nível</span>')
      + `<span class="na">${p.tm_modulos.length} de ${TM_MODULOS.length} módulos</span>`;
  }
  function nvRm(p) {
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
  const BREVE = ["Quadrantes do portal", "E-mails do login", "Empresas", "Integrações"];
  function lateral(atual) {
    const pend = pessoas().filter(semDep).length;
    return `<aside class="lateral"><nav class="grupo-l" aria-label="Seções da central"><small>Permissões</small>
      ${NAV.map(([id, rot, ic]) => `<a href="#${id}" ${id === atual ? 'aria-current="page"' : ""}>${ico(ic)}${rot}${id === "pessoas" && pend ? `<span class="n" title="Pessoas sem departamento">${pend}</span>` : ""}</a>`).join("")}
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
      if (estado.sistema === "cs" && !p.cs.length) return false;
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
          <div class="campo-f"><label for="f-sis">Sistema</label><select id="f-sis">${opc("", "Todos", estado.sistema)}${opc("cs", "Com papel no Projetos Transdata", estado.sistema)}${opc("tm", "Com cadastro no Transmobile", estado.sistema)}${opc("rm", "Já entrou na Melhoria Contínua", estado.sistema)}</select></div>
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
      tm_acesso: !!p.tm_cadastro, tm: p.tm.includes("admin") ? "admin" : p.tm.includes("user") ? "user" : "", tm_modulos: [...p.tm_modulos],
      rm_acesso: temRm(p), rm: p.rm || "",
    };
  }
  // Ligar ou desligar a chave de acesso de um sistema no painel. Ao ligar, já sugere o nível de entrada.
  function mudarAcesso(p, sis, ligado) {
    const r = estado.rascunho, o = estado.original;
    r[`${sis}_acesso`] = ligado;
    if (!ligado) return;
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
    return d;
  }
  // Conta o que a pessoa vê como alteração: dar o acesso já com o nível de entrada é uma só.
  const totalMudancas = (d) => Object.keys(d).filter((k) =>
    !((k === "cs" && "cs_acesso" in d) || ((k === "tm" || k === "tm_modulos") && "tm_acesso" in d))).length;
  const textoSalvar = (n) => (n ? `Salvar ${n === 1 ? "a alteração" : `as ${n} alterações`}` : "Salvar alterações");
  // Com vários departamentos: no Projetos Transdata, todos os papéis deles (lá a pessoa pode ter vários);
  // no Transmobile e na Melhoria Contínua, o nível mais alto entre eles.
  function aplicarPerfil(p) {
    const lista = ordemDep(estado.rascunho.departamentos).map(departamento);
    if (!lista.length) { aviso("Marque pelo menos um departamento.", true); return; }
    const perfis = lista.map((d) => d.perfil || {});
    const papeis = new Set(perfis.map((x) => x.cs_flow).filter(Boolean));
    const maior = (campo, escala) => perfis.map((x) => x[campo]).filter((v) => escala[v]).sort((a, b) => escala[b] - escala[a])[0];
    const tm = maior("transmobile", NIVEL_TM);
    const rm = maior("roadmap", NIVEL_RM);
    const feito = [];
    const r = estado.rascunho;
    // o perfil só preenche o nível dos sistemas em que a chave está ligada; não dá nem tira acesso
    if (papeis.size && r.cs_acesso) { r.cs = ORDEM_CS.filter((k) => papeis.has(k)); feito.push(`Projetos Transdata: ${r.cs.map((k) => ROTULO_CS[k]).join(" + ")}`); }
    if (tm && r.tm_acesso) { r.tm = tm; feito.push(`Transmobile: ${ROTULO_TM[tm]}`); }
    if (rm && r.rm_acesso) { r.rm = rm; feito.push(`Melhoria Contínua: ${ROTULO_RM[rm]}`); }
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
  function chave(sis, ligado, sistema) {
    return `<label class="chave"><input type="checkbox" role="switch" data-acesso="${sis}" ${ligado ? "checked" : ""} aria-label="Acesso ${feminino(sistema) ? "à" : "ao"} ${sistema}"><span class="trilho" aria-hidden="true"></span><span class="txt">${ligado ? "Com acesso" : "Sem acesso"}</span></label>`;
  }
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
          <p>Marque um ou mais. O perfil preenche abaixo o nível em cada sistema; com vários departamentos, a pessoa fica com todos os papéis do Projetos Transdata e o nível mais alto nos outros sistemas. Nada muda até você salvar.</p>
          <div class="linha-d"><label for="d-cargo">Cargo</label><input type="text" id="d-cargo" data-campo="cargo" value="${esc(r.cargo)}" placeholder="Ex.: Analista de projetos" autocomplete="off"></div>
        </section>
        <section class="sec-d"><h3>${ico("engrenagem")}Portal</h3>
          <p>${p.super_admin ? "Super admin: vê esta central e todos os quadrantes." : "Usuário: vê os quadrantes do portal e entra nos sistemas com o nível de cada um."}</p>
        </section>
        ${secaoSenha(p, souEu)}
        <section class="sec-d"><div class="sec-cab"><h3>${ico("onibus")}Projetos Transdata <small>CS Flow</small></h3>${chave("cs", r.cs_acesso, "Projetos Transdata")}</div>
          ${avisoAcesso(p, "cs", "Projetos Transdata", "Os papéis lá são retirados, e o sistema mostra o aviso de acesso pendente.")}
          ${r.cs_acesso ? `<div class="marcas" role="group" aria-label="Papéis no Projetos Transdata">${ORDEM_CS.map((k) => `<label><input type="checkbox" data-cs="${k}" ${r.cs.includes(k) ? "checked" : ""}> ${ROTULO_CS[k]}</label>`).join("")}</div>
            <p>Pode ter mais de um papel. O papel define módulos, ações e se a pessoa vê todos os projetos ou só os dela (veja Níveis de acesso).${p.cs_cadastro ? "" : " A conta ganha o cadastro no Projetos Transdata, na empresa Transdata."}</p>`
            : `<p>${p.cs_cadastro ? "Sem acesso: ao abrir o Projetos Transdata, a pessoa vê o aviso de acesso pendente." : "Sem acesso: esta conta ainda não tem cadastro no Projetos Transdata."} Ligue a chave para liberar.</p>`}
        </section>
        <section class="sec-d"><div class="sec-cab"><h3>${ico("satelite")}Projetos Transmobile</h3>${chave("tm", r.tm_acesso, "Projetos Transmobile")}</div>
          ${avisoAcesso(p, "tm", "Projetos Transmobile", "O nível e os módulos liberados lá são apagados.")}
          ${r.tm_acesso ? `<div class="linha-d"><label for="d-tm">Nível</label>${seletor("d-tm", "tm", [...(r.tm ? [] : [["", "Sem nível"]]), ["user", "Usuário"], ["admin", "Administrador"]], r.tm)}</div>
            <div class="marcas" role="group" aria-label="Módulos do Transmobile">${TM_MODULOS.map(([k, rot]) => `<label><input type="checkbox" data-tm-mod="${k}" ${r.tm_modulos.includes(k) ? "checked" : ""}> ${rot}</label>`).join("")}</div>`
            : "<p>Sem acesso ao Projetos Transmobile. Ligue a chave para liberar: a pessoa entra como usuário, com os módulos que você marcar.</p>"}
        </section>
        <section class="sec-d"><div class="sec-cab"><h3>${ico("rota")}Melhoria Contínua <small>Roadmap</small></h3>${chave("rm", r.rm_acesso, "Melhoria Contínua")}</div>
          ${avisoAcesso(p, "rm", "Melhoria Contínua", "O acesso livre deixa de valer para esta conta.")}
          ${r.rm_acesso ? `<div class="linha-d"><label for="d-rm">Nível</label>${seletor("d-rm", "rm", [...(r.rm ? [] : [["", "Ainda não entrou (vira editor ao entrar)"]]), ["leitor", "Leitura"], ["editor", "Editor"], ["admin", "Administrador"]], r.rm)}</div>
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
    const falta = r.cs_acesso && !r.cs.length ? "Marque pelo menos um papel no Projetos Transdata, ou desligue o acesso."
      : r.tm_acesso && !r.tm ? "Escolha o nível no Projetos Transmobile, ou desligue o acesso." : "";
    if (falta) { estado.erroDrawer = falta; desenhar(); return; }
    estado.salvando = true; estado.erroDrawer = ""; desenhar();
    try {
      await rpc("salvar_pessoa", { p_user: p.id, p_dados: d });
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
    if (estado.aba === "cs") {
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
      corpo = `<div class="detalhe-nv"><h3>Dois níveis e seis módulos</h3><p>No Transmobile o nível diz se a pessoa administra (aprova e gerencia usuários) e, à parte, quais módulos ela abre.</p>
        <div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
          <tr><td><span class="nv nv-adm">Administrador</span></td><td>Tudo, inclusive aprovar, bloquear e excluir acessos do Transmobile.</td><td>${ps.filter((p) => p.tm.includes("admin")).length}</td></tr>
          <tr><td><span class="nv nv-ler">Usuário</span></td><td>Usa os módulos liberados para ele.</td><td>${ps.filter((p) => p.tm.includes("user") && !p.tm.includes("admin")).length}</td></tr>
        </tbody></table></div><div class="tags">${TM_MODULOS.map(([, m]) => `<span class="tag">${m}</span>`).join("")}</div></div>`;
    } else if (estado.aba === "rm") {
      const c = (n) => ps.filter((p) => p.rm === n).length;
      corpo = `<div class="detalhe-nv"><h3>Três níveis</h3><div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
        <tr><td><span class="nv nv-adm">Administrador</span></td><td>Tudo, inclusive excluir objetivos e liberar acessos.</td><td>${c("admin")}</td></tr>
        <tr><td><span class="nv nv-edit">Editor</span></td><td>Cria e edita objetivos e ações e marca o andamento.</td><td>${c("editor")}</td></tr>
        <tr><td><span class="nv nv-ler">Leitura</span></td><td>Só consulta.</td><td>${c("leitor")}</td></tr>
      </tbody></table></div><p>Acesso livre: quem entra pela primeira vez vira editor. Quem estiver "Sem acesso" na central não entra (${ps.filter((p) => !temRm(p)).length} hoje).</p></div>`;
    } else {
      corpo = `<div class="detalhe-nv"><h3>Níveis do portal</h3><div class="rolagem"><table class="cap"><thead><tr><th>Nível</th><th>O que faz</th><th>Pessoas</th></tr></thead><tbody>
        <tr><td><span class="nv nv-adm">Super admin</span></td><td>Vê o quadrante "Configurações e ajustes", muda qualquer nível e suspende e reativa contas.</td><td>${ps.filter((p) => p.super_admin).length}</td></tr>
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
      ["onibus", "Projetos Transdata", "Sistema · CS Flow · /transdata/", "Níveis próprios: 15 papéis, com módulos, ações e todos os projetos ou só os dele.", ["Projetos", "Dashboard", "Financeiro", "Implantação", "Visão comercial", "Acervo", "Suporte", "Agenda", "Relatório de implantação", "Área do implantador", "Manual", "Administração"], `${ps.filter((p) => p.cs.length).length} pessoas com papel`],
      ["satelite", "Projetos Transmobile", "Sistema · /transmobile/", "Níveis próprios: administrador ou usuário, mais os módulos liberados.", TM_MODULOS.map(([, m]) => m), `${ps.filter((p) => p.tm_cadastro).length} pessoas com cadastro`],
      ["rota", "Melhoria Contínua", "Sistema · Roadmap · /roadmap/", "Níveis próprios: administrador, editor e leitura. Acesso livre.", ["Planos", "Objetivos e ações", "Lista de ações", "Acessos"], `${ps.filter((p) => p.rm).length} pessoas já entraram`],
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
  function cartaoDep(d) {
    const n = pessoas().filter((p) => deps(p).includes(d.id)).length;
    const perfil = d.perfil || {};
    if (estado.depEditando === d.id) {
      const r = estado.depRascunho;
      return `<article class="perfil"><form class="dep-form" data-form-dep="${d.id}">
        <div class="linha-d"><label for="dep-nome">Nome</label><input type="text" id="dep-nome" data-dep-campo="nome" value="${esc(r.nome)}" required></div>
        <div class="linha-d"><label for="dep-cs">Proj. Transdata</label><select id="dep-cs" data-dep-campo="cs_flow"><option value="">Não altera</option>${ORDEM_CS.map((k) => `<option value="${k}" ${r.cs_flow === k ? "selected" : ""}>${ROTULO_CS[k]}</option>`).join("")}</select></div>
        <div class="linha-d"><label for="dep-tm">Transmobile</label><select id="dep-tm" data-dep-campo="transmobile"><option value="">Não altera</option>${Object.entries(ROTULO_TM).map(([k, v]) => `<option value="${k}" ${r.transmobile === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="linha-d"><label for="dep-rm">Melhoria Contínua</label><select id="dep-rm" data-dep-campo="roadmap"><option value="">Não altera</option>${Object.entries(ROTULO_RM).map(([k, v]) => `<option value="${k}" ${r.roadmap === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <label class="marcas"><span><input type="checkbox" data-dep-campo="ativo" ${r.ativo ? "checked" : ""}> Departamento ativo</span></label>
        <div class="acoes-p"><button type="submit" class="btn btn-p btn-sm">Salvar</button><button type="button" class="btn btn-c btn-sm" data-acao="cancelar-dep">Cancelar</button></div>
      </form></article>`;
    }
    return `<article class="perfil${d.ativo ? "" : " inativo"}"><h3>${esc(d.nome)}<small>${n} ${n === 1 ? "pessoa" : "pessoas"}${d.ativo ? "" : " · inativo"}</small></h3>
      <dl><dt>Portal</dt><dd>Usuário</dd><dt>Proj. Transdata</dt><dd>${perfil.cs_flow ? ROTULO_CS[perfil.cs_flow] : "Não altera"}</dd><dt>Transmobile</dt><dd>${perfil.transmobile ? ROTULO_TM[perfil.transmobile] : "Não altera"}</dd><dt>Melhoria Contínua</dt><dd>${perfil.roadmap ? ROTULO_RM[perfil.roadmap] : "Não altera"}</dd></dl>
      <div class="acoes-p"><button type="button" class="btn btn-c btn-sm" data-editar-dep="${d.id}">Editar o perfil</button>${n ? `<button type="button" class="btn btn-c btn-sm" data-ver-dep="${d.id}">Ver as pessoas</button>` : ""}</div></article>`;
  }
  function vistaDepartamentos() {
    const deps = estado.dados.departamentos;
    return `<div class="cab-v"><div><h1>Departamentos e perfis</h1><p>Cada departamento tem um <b>perfil padrão</b>: o nível em cada sistema que a pessoa recebe ao aplicar o perfil no painel dela. "Não altera" mantém o que a pessoa já tem.</p></div>
        <button type="button" class="btn btn-p" data-acao="novo-dep">+ Novo departamento</button></div>
      <section class="bloco"><div class="bloco-cab"><div class="esp"><h2>${deps.filter((d) => d.ativo).length} departamentos ativos</h2><p>Todos leitores; só Projetos edita. Implantação mantém o papel próprio do Projetos Transdata (consulta projetos e faz os relatórios de implantação).</p></div></div>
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
  function textoValor(v, campo) {
    if (!v) return "—";
    if (v.startsWith("{")) { try { return textoPerfil(JSON.parse(v)).join(" · "); } catch (e) { /* texto comum */ } }
    if (campo === "Módulos") return v.split(", ").map((x) => ROTULO_TM_MOD[x] || x).join(", ");
    return v.split(", ").map((x) => ROTULO_CS[x] || ROTULO_RM[x] || ROTULO_TM[x] || x).join(", ");
  }
  function vistaHistorico() {
    const h = estado.historico;
    return `<div class="cab-v"><div><h1>Histórico de alterações</h1><p>Tudo o que a central muda fica registrado: quem mudou, de quem, o quê e quando.</p></div></div>
      <section class="bloco">${h.length ? `<div class="rolagem"><table><thead><tr><th>Quando</th><th>Quem mudou</th><th>Pessoa</th><th>Onde</th><th>O que mudou</th></tr></thead>
        <tbody>${h.map((l) => `<tr><td>${dataHora(l.quando)}</td><td>${esc(l.autor || "—")}</td><td>${esc(l.pessoa || "—")}</td><td>${esc(l.sistema)}</td>
          <td><b>${esc(l.campo)}</b>: ${esc(textoValor(l.antes, l.campo))} → ${esc(textoValor(l.depois, l.campo))}${l.motivo ? `<br><span class="na">Motivo: ${esc(l.motivo)}</span>` : ""}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="vazio-bloco">Nenhuma alteração ainda. Cada ajuste feito na central aparece aqui.</p>'}</section>`;
  }

  // ===== Montagem =====
  const VISTAS = { geral: vistaGeral, pessoas: vistaPessoas, niveis: vistaNiveis, modulos: vistaModulos, departamentos: vistaDepartamentos, historico: vistaHistorico };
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
    if (foco === "f-busca") { const b = $("#f-busca"); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  }

  // ===== Eventos =====
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-pend],[data-pessoa],[data-acao],[data-aba],[data-nivel],[data-ver-pend],[data-editar-dep],[data-ver-dep]");
    if (!t || !estado.dados) return;
    const p = estado.aberta && pessoas().find((x) => x.id === estado.aberta);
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
    if (t.dataset.campo && t.tagName === "SELECT") {
      estado.rascunho[t.dataset.campo] = t.value;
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
    } else if (t.dataset.cs) {
      const s = new Set(estado.rascunho.cs);
      if (t.checked) s.add(t.dataset.cs); else s.delete(t.dataset.cs);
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
      estado.dados = demo.dados(); estado.historico = demo.historico; estado.email = "voce@exemplo.com";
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
      P("p8", "Fábio Lima", "fabio.lima@gmail.example", "e2", null, "", [], ["user"], todos, null, null, { cs_cadastro: false, so_transmobile: true, nome_definido: null, conta_principal: "p7" }),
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
