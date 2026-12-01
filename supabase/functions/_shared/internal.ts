// Appel d'une fonction par une autre (API des agents). Seul le code serveur détient la clé de service ;
// chaque fonction limite en plus ce qu'un appel interne a le droit de faire.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function internalCaller(req: Request, serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""): { brandId: string; userId: string } | null {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const brandId = req.headers.get("x-crm-brand") ?? "";
  const userId = req.headers.get("x-crm-user") ?? "";
  if (!serviceKey || token !== serviceKey || !UUID.test(brandId) || !UUID.test(userId)) return null;
  return { brandId, userId };
}
