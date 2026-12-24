import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*", // Restringir por domínio depois de validar agent_allowed_origins.
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { agentKey, message, conversationId } = await req.json();
    if (
      typeof agentKey !== "string" ||
      typeof message !== "string" ||
      !message.trim()
    ) {
      return json({ error: "agentKey e message são obrigatórios." }, 400);
    }
    if (message.length > 4000)
      return json({ error: "Mensagem muito longa." }, 413);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const openAiKey = Deno.env.get("OPENAI_API_KEY");
    if (!openAiKey)
      return json({ error: "OpenAI não configurada no servidor." }, 503);

    const supabase = createClient(supabaseUrl, serviceKey);
    const { data: agent, error: agentError } = await supabase
      .from("agents")
      .select("id, organization_id, name, system_prompt, is_active")
      .eq("public_key", agentKey)
      .eq("is_active", true)
      .single();
    if (agentError || !agent)
      return json({ error: "Agente não encontrado ou inativo." }, 404);

    // MVP inicial: contexto textual será recuperado da base de conhecimento na próxima etapa.
    const { data: docs } = await supabase
      .from("knowledge_documents")
      .select("title, content")
      .eq("agent_id", agent.id)
      .limit(10);
    const knowledge = (docs ?? [])
      .map((d) => `## ${d.title}\n${d.content}`)
      .join("\n\n");

    const aiResponse = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        instructions: `${agent.system_prompt}\n\nUse a base de conhecimento abaixo. Se a resposta não estiver nela, deixe claro que não encontrou a informação. Não invente dados.\n\n${knowledge}`,
        input: message,
      }),
    });
    const result = await aiResponse.json();
    if (!aiResponse.ok)
      return json({ error: "Falha ao consultar o modelo de IA." }, 502);
    const answer = (result.output ?? [])
      .flatMap((item: any) => item.content ?? [])
      .filter((part: any) => part.type === "output_text")
      .map((part: any) => part.text)
      .join("\n");

    return json({
      answer,
      conversationId: conversationId ?? null,
      agent: agent.name,
    });
  } catch (_error) {
    return json({ error: "Não foi possível processar a mensagem." }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
