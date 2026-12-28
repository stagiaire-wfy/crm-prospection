import { pdf } from "@react-pdf/renderer";
import { supabase } from "../../lib/supabase";
import { MonthlyReport, type ReportData, type Section } from "./MonthlyReport";
const value = (n: unknown) =>
  n === null || n === undefined
    ? "Non mesuré"
    : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(
        Number(n),
      );
export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new Error("Choisissez un mois valide.");
  const [y, m] = month.split("-").map(Number);
  return {
    start: `${month}-01`,
    end: `${month}-${new Date(y, m, 0).getDate()}`,
    previous: `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`,
  };
}
export async function generateMonthlyReport(clientId: string, month: string) {
  const { start, end, previous } = monthBounds(month);
  const before = monthBounds(previous);
  const [client, seo, sites, geo, editorial] = await Promise.all([
    supabase
      .from("clients")
      .select("entreprise,prenom,nom")
      .eq("id", clientId)
      .single(),
    supabase
      .from("seo_metrics")
      .select("*")
      .eq("client_id", clientId)
      .gte("date", before.start)
      .lte("date", end)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("client_sites")
      .select("*")
      .eq("client_id", clientId)
      .order("nom")
      .limit(1000),
    supabase
      .from("client_geo_checks")
      .select("*")
      .eq("client_id", clientId)
      .gte("date", start)
      .lte("date", end)
      .order("date", { ascending: false })
      .limit(1000),
    supabase
      .from("editorial_calendar_items")
      .select("titre_idee,date_publication_prevue,statut,reseau")
      .eq("client_id", clientId)
      .gte("date_publication_prevue", start)
      .lte("date_publication_prevue", end)
      .order("date_publication_prevue")
      .limit(1000),
  ]);
  for (const r of [client, seo, sites, geo, editorial])
    if (r.error) throw new Error(r.error.message);
  if ([seo, sites, geo, editorial].some((r) => r.data?.length === 1000))
    throw new Error(
      "Plus de 1 000 relevés sur cette période. Réduisez la quantité avant export pour éviter un rapport incomplet.",
    );
  const stats = sites.data?.length
    ? await supabase
        .from("client_site_stats")
        .select("*")
        .in(
          "site_id",
          sites.data.map((s) => s.id),
        )
        .gte("date", start)
        .lte("date", end)
        .order("date", { ascending: false })
        .limit(1000)
    : { data: [], error: null };
  if (stats.error) throw stats.error;
  if (stats.data?.length === 1000)
    throw new Error("Trop de relevés sites pour cet export.");
  const last = seo.data?.find((s) => s.date >= start);
  const prev = seo.data?.find(
    (s) => s.date < start && s.source === last?.source,
  );
  const recommendations: string[] = [];
  if (!last)
    recommendations.push(
      "Compléter les mesures SEO pour suivre la visibilité et les visites issues des moteurs de recherche.",
    );
  if (!stats.data?.length)
    recommendations.push(
      "Renseigner les performances des sites pour identifier les améliorations techniques prioritaires.",
    );
  if (stats.data?.some((s) => s.score_mobile !== null && s.score_mobile < 50))
    recommendations.push(
      "Prioriser les performances mobiles des sites présentant un score inférieur à 50.",
    );
  if (!geo.data?.length)
    recommendations.push(
      "Mesurer la présence dans les réponses des assistants IA sur les requêtes pertinentes pour votre activité.",
    );
  if (!editorial.data?.length)
    recommendations.push(
      "Planifier les prochains contenus dans le calendrier éditorial.",
    );
  if (!recommendations.length)
    recommendations.push(
      "Poursuivre les mesures et comparer les prochains relevés avec cette période pour ajuster les actions.",
    );
  const sections: Section[] = [
    {
      title: "Santé et performance des sites",
      subtitle:
        "Dernier relevé disponible dans le mois, par site. Les statuts sont ceux du CRM au jour de génération.",
      rows: (sites.data ?? []).flatMap((s) => {
        const t = stats.data?.find((x) => x.site_id === s.id);
        return [
          {
            label: s.nom,
            value: s.url,
            detail: `Statut enregistré ${s.statut.replaceAll("_", " ")} · ${t ? `Relevé du ${t.date}` : "Aucun relevé ce mois"}`,
          },
          {
            label: "Performance mobile / ordinateur",
            value: `${value(t?.score_mobile)} / ${value(t?.score_desktop)}`,
            detail: "Scores PageSpeed sur 100",
          },
          {
            label: "Visiteurs / prospects",
            value: `${value(t?.visiteurs)} / ${value(t?.leads)}`,
          },
        ];
      }),
    },
    {
      title: "Référencement naturel · SEO",
      subtitle: last
        ? `Dernier relevé du ${last.date} · Source ${last.source}. Comparaison au dernier relevé du mois précédent de la même source, sans agrégation.`
        : "Aucun relevé SEO ce mois.",
      rows: (
        [
          ["trafic_organique", "Trafic organique"],
          ["impressions", "Impressions"],
          ["clics", "Clics"],
          ["position_moyenne", "Position moyenne"],
          ["pages_indexees", "Pages indexées"],
          ["pages_non_indexees", "Pages non indexées"],
          ["backlinks", "Liens entrants"],
        ] as const
      ).map(([key, label]) => ({
        label,
        value: value(last?.[key]),
        detail: prev
          ? `Relevé précédent (${prev.date}) ${value(prev[key])}`
          : "Comparaison indisponible",
      })),
    },
    {
      title: "Visibilité dans les assistants IA · GEO",
      subtitle:
        "Observations manuelles datées. La présence sur ces requêtes ne constitue pas un score global de visibilité.",
      rows: (geo.data ?? []).map((g) => ({
        label: `${g.engine} · ${g.date}`,
        value: g.mentioned ? "Marque citée" : "Marque non citée",
        detail: `${g.query}${g.source_url ? ` · ${g.source_url}` : ""}`,
      })),
    },
    {
      title: "Calendrier éditorial",
      subtitle:
        "Contenus dont la date prévue se situe dans le mois. Le statut reflète le suivi enregistré.",
      rows: (editorial.data ?? []).map((e) => ({
        label: `${e.date_publication_prevue} · ${e.reseau}`,
        value: e.titre_idee,
        detail: e.statut.replaceAll("_", " "),
      })),
    },
  ];
  const data: ReportData = {
    client:
      client.data!.entreprise || `${client.data!.prenom} ${client.data!.nom}`,
    month: new Date(`${month}-15T12:00:00`).toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
    }),
    generated: new Date().toLocaleDateString("fr-FR"),
    sections,
    recommendations,
  };
  const blob = await pdf(<MonthlyReport data={data} />).toBlob();
  const path = `clients/${clientId}/rapports/${month}-${crypto.randomUUID()}.pdf`;
  const uploaded = await supabase.storage
    .from("documents")
    .upload(path, blob, { contentType: "application/pdf" });
  if (uploaded.error) throw uploaded.error;
  const saved = await supabase
    .from("client_reports")
    .insert({
      client_id: clientId,
      titre: `Rapport ${data.month}`,
      periode_debut: start,
      periode_fin: end,
      pdf_path: path,
      taille: blob.size,
      sections: ["sites", "seo", "geo", "editorial"],
    })
    .select("id")
    .single();
  if (saved.error) {
    await supabase.storage.from("documents").remove([path]);
    throw saved.error;
  }
  const event = await supabase
    .from("client_report_events")
    .insert({
      report_id: saved.data.id,
      type: "genere",
      detail: `Rapport mensuel ${month}`,
    });
  return {
    blob,
    filename: `WebFitYou-${data.client.replace(/[^\p{L}\p{N}-]/gu, "_")}-${month}.pdf`,
    warning: event.error ? "PDF enregistré. La journalisation a échoué." : "",
  };
}
export function downloadReport(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
