// Central "Configurações e ajustes do portal": suspender e reativar o acesso de uma pessoa em todos os sistemas.
//   POST { acao: "suspender", user_id, motivo }  -> { ok: true } ou { erro: "<código>" }
//   POST { acao: "reativar", user_id, motivo? }  -> { ok: true } ou { erro: "<código>" }
// Só o super admin do portal (portal.super_admins). Suspender bloqueia o login no Supabase (ban), que é o mesmo
// do portal, do CS Flow, do Transmobile e do Roadmap; a sessão aberta da pessoa acaba quando o token vence.
// Fica registrado em portal.pessoas (suspensa_em, motivo) e em portal.historico.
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

  let corpo: { acao?: string; user_id?: string; motivo?: string } = {};
  try { corpo = await req.json(); } catch { /* corpo vazio */ }
  const alvo = String(corpo.user_id || "");
  const motivo = String(corpo.motivo || "").trim().slice(0, 500);
  if (!/^[0-9a-f-]{36}$/i.test(alvo)) return responder({ erro: "dados" }, 400);
  if (alvo === quem.user.id) return responder({ erro: "propria-conta" }, 400);
  const { data: alvoSa } = await portal.from("super_admins").select("user_id").eq("user_id", alvo).maybeSingle();
  if (alvoSa) return responder({ erro: "super-admin" }, 400);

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
  const [autorNome, pessoaNome] = await Promise.all([
    portal.rpc("nome_de", { p_user: quem.user.id }),
    portal.rpc("nome_de", { p_user: alvo }),
  ]);
  await portal.from("historico").insert({
    autor: quem.user.id, autor_nome: autorNome.data ?? null, pessoa: alvo, pessoa_nome: pessoaNome.data ?? null,
    sistema: "Todos os sistemas", campo: "Acesso",
    antes: suspender ? "ativo" : "suspenso", depois: suspender ? "suspenso" : "ativo", motivo: motivo || null,
  });
  console.log(suspender ? "acesso suspenso" : "acesso reativado", { por: quem.user.id });
  return responder({ ok: true });
});
