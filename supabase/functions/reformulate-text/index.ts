import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { text, type } = await req.json();

    if (!text || !text.trim()) {
      return new Response(JSON.stringify({ error: "Texte manquant" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // La clé vit dans les secrets Supabase, jamais dans le code.
    const apiKey = Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) throw new Error("Secret OPENROUTER_API_KEY non configuré");

    const systemPrompt = type === "objet"
      ? "Tu es un assistant professionnel. Reformule ce sujet/objet d'échange client de manière concise, claire et professionnelle en une seule ligne. Réponds uniquement avec le texte reformulé, sans guillemets ni explication."
      : "Tu es un assistant professionnel d'une agence web. Reformule ces notes d'échange client de manière structurée, claire et professionnelle. Organise les informations avec des points clés si nécessaire. Utilise un ton professionnel et neutre. Réponds uniquement avec le texte reformulé, sans introduction ni conclusion.";

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://crm-webfityou.netlify.app",
        "X-Title": "WebFitYou CRM",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
        max_tokens: 1024,
        temperature: 0.4,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`OpenRouter error: ${err}`);
    }

    const data = await response.json();
    const reformulated = data.choices?.[0]?.message?.content?.trim();

    if (!reformulated) throw new Error("Réponse vide de l'IA");

    return new Response(JSON.stringify({ result: reformulated }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
