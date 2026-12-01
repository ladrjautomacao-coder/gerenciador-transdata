// Rodapé com a versão: mostra a versão do portal que este navegador carregou (versao.js) e avisa
// quando já existe uma mais nova no ar, com o botão "Atualizar". Assim dá para saber se o teste
// está na versão atual. Usado na tela inicial (index.html) e na central (/configuracoes/).
(function () {
  "use strict";
  const el = document.getElementById("versao");
  const carregada = window.PORTAL_VERSAO;
  if (!el || !carregada || !carregada.numero) return;

  const quando = (iso) => {
    const [dia, hora] = String(iso || "").split("T");
    return dia ? `${dia.split("-").reverse().join("/")}${hora ? ` ${hora}` : ""}` : "";
  };
  const texto = `Versão ${carregada.numero}${carregada.data ? ` · ${quando(carregada.data)}` : ""}`;
  el.textContent = texto;
  el.title = "Versão do portal carregada neste navegador";
  el.hidden = false;

  // Confere a versão no ar ao abrir e ao voltar para a aba (no máximo uma vez por minuto)
  let ultima = 0;
  async function conferir() {
    if (Date.now() - ultima < 60000) return;
    ultima = Date.now();
    try {
      const resposta = await fetch("/versao.js", { cache: "no-store" });
      if (!resposta.ok) return;
      const corpo = await resposta.text();
      const numero = Number((/numero:\s*(\d+)/.exec(corpo) || [])[1] || 0);
      if (numero <= carregada.numero) return;
      const data = (/data:\s*"([^"]*)"/.exec(corpo) || [])[1];
      el.textContent = `${texto} · desatualizada: a versão ${numero}${data ? ` (${quando(data)})` : ""} já está no ar. `;
      el.title = "";
      el.classList.add("versao-velha");
      const botao = document.createElement("button");
      botao.type = "button";
      botao.className = "versao-atualizar";
      botao.textContent = "Atualizar";
      botao.addEventListener("click", () => location.reload());
      el.appendChild(botao);
    } catch (e) {
      /* sem internet: fica a versão carregada */
    }
  }
  conferir();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") conferir();
  });
})();
