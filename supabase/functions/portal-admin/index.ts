// Central "Configurações e ajustes do portal": ações sobre a conta de uma pessoa em todos os sistemas.
//   POST { acao: "suspender", user_id, motivo }  -> { ok: true } ou { erro: "<código>" }
//   POST { acao: "reativar", user_id, motivo? }  -> { ok: true } ou { erro: "<código>" }
//   POST { acao: "definir_senha", user_id, senha, trocar } -> { ok: true, email_confirmado: boolean } ou { erro }
// Só o super admin do portal (portal.super_admins), nunca na própria conta nem na de outro super admin.
// Suspender bloqueia o login no Supabase (ban), que é o mesmo do portal, do CS Flow, do Transmobile e do Roadmap;
// a sessão aberta da pessoa acaba quando o token vence. Fica registrado em portal.pessoas (suspensa_em, motivo).
// Definir senha (03/12/2026, para quando o e-mail de "Esqueci minha senha" não chega): grava a senha nova no login
// único; com "trocar", marca user_metadata.trocar_senha e o portal pede uma senha nova no próximo acesso. Conta
// com o e-mail ainda não confirmado fica confirmada. A senha nunca vai para o histórico nem para os registros.
// Tudo fica em portal.historico.
// Publicar: Supabase "Portal oficial - Transdata", verify_jwt ligado.
import { createClient } from "npm:@supabase/supabase-js@2";

const PORTAL = "https://tdnegocios.com";
const ORIGENS = new Set([PORTAL, "https://gerenciador-transdata.vercel.app"]);
const PARA_SEMPRE = "876000h"; // ~100 anos: até alguém reativar

function cabecalhos(origem: string | null): Record<string, string> {
  const permitida = origem && (ORIGENS.has(origem) || /^http:\/\/localhost:\d+$/.test(origem));
  return {
    "Access-Control-Allow-Origin": permitida ? origem! : PORTAL,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
}

Deno.serve(async (req) => {
  const h = cabecalhos(req.headers.get("origin"));
  const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: h });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
  if (req.method !== "POST") return responder({ erro: "metodo" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const portal = admin.schema("portal");
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: quem, error: erroQuem } = token ? await admin.auth.getUser(token) : { data: null, error: true };
  if (erroQuem || !quem?.user) return responder({ erro: "sem-sessao" }, 401);
  const { data: sa } = await portal.from("super_admins").select("user_id").eq("user_id", quem.user.id).maybeSingle();
  if (!sa) return responder({ erro: "sem-permissao" }, 403);

  let corpo: { acao?: string; user_id?: string; motivo?: string; senha?: string; trocar?: boolean } = {};
  try { corpo = await req.json(); } catch { /* corpo vazio */ }
  const alvo = String(corpo.user_id || "");
  const motivo = String(corpo.motivo || "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(alvo)) return responder({ erro: "dados" }, 400);
  if (alvo === quem.user.id) return responder({ erro: "propria-conta" }, 400);
  const { data: alvoSa } = await portal.from("super_admins").select("user_id").eq("user_id", alvo).maybeSingle();
  if (alvoSa) return responder({ erro: "super-admin" }, 400);

  const registrar = async (campo: string, antes: string | null, depois: string, obs: string | null) => {
    const [autorNome, pessoaNome] = await Promise.all([
      portal.rpc("nome_de", { p_user: quem.user.id }),
      portal.rpc("nome_de", { p_user: alvo }),
    ]);
    await portal.from("historico").insert({
      autor: quem.user.id, autor_nome: autorNome.data ?? null, pessoa: alvo, pessoa_nome: pessoaNome.data ?? null,
      sistema: "Todos os sistemas", campo, antes, depois, motivo: obs,
    });
  };

  if (corpo.acao === "definir_senha") {
    const senha = String(corpo.senha || "");
    // mesma regra da tela de acesso do portal: 8 ou mais, com letras e números (o Supabase aceita até 72)
    if (senha.length < 8 || senha.length > 72 || !/[a-z]/i.test(senha) || !/[0-9]/.test(senha)) return responder({ erro: "senha-fraca" }, 400);
    const { data: conta, error: erroConta } = await admin.auth.admin.getUserById(alvo);
    if (erroConta || !conta?.user) return responder({ erro: "nao-encontrada" }, 404);
    const confirmar = !conta.user.email_confirmed_at;
    const { error: erroSenha } = await admin.auth.admin.updateUserById(alvo, {
      password: senha,
      user_metadata: { ...(conta.user.user_metadata ?? {}), trocar_senha: corpo.trocar ? true : null },
      ...(confirmar ? { email_confirm: true } : {}),
    });
    if (erroSenha) {
      console.error("senha não definida", erroSenha.message);
      return responder({ erro: /weak|password/i.test(erroSenha.message) ? "senha-fraca" : "falhou" }, 500);
    }
    const obs = [corpo.trocar ? "a pessoa troca no próximo acesso" : null, confirmar ? "e-mail da conta confirmado" : null, motivo || null]
      .filter(Boolean).join("; ") || null;
    await registrar("Senha", null, "definida pelo super admin", obs);
    console.log("senha definida", { por: quem.user.id, trocar: !!corpo.trocar, confirmou: confirmar });
    return responder({ ok: true, email_confirmado: confirmar });
  }

  const suspender = corpo.acao === "suspender";
  if (!suspender && corpo.acao !== "reativar") return responder({ erro: "acao" }, 400);
  if (suspender && motivo.length < 3) return responder({ erro: "motivo" }, 400);

  const { error: erroBan } = await admin.auth.admin.updateUserById(alvo, { ban_duration: suspender ? PARA_SEMPRE : "none" });
  if (erroBan) {
    console.error("ban não aplicado", erroBan.message);
    return responder({ erro: /not.found/i.test(erroBan.message) ? "nao-encontrada" : "falhou" }, 500);
  }

  const agora = new Date().toISOString();
  await portal.from("pessoas").upsert(
    { user_id: alvo, suspensa_em: suspender ? agora : null, motivo_suspensao: suspender ? motivo : null, atualizado_em: agora },
    { onConflict: "user_id" },
  );
  await registrar("Acesso", suspender ? "ativo" : "suspenso", suspender ? "suspenso" : "ativo", motivo || null);
  console.log(suspender ? "acesso suspenso" : "acesso reativado", { por: quem.user.id });
  return responder({ ok: true });
});
