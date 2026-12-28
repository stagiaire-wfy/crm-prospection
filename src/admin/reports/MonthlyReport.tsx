import {
  Font,
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
} from "@react-pdf/renderer";
export type Section = {
  title: string;
  subtitle?: string;
  rows: { label: string; value: string; detail?: string }[];
};
export type ReportData = {
  client: string;
  month: string;
  generated: string;
  sections: Section[];
  recommendations: string[];
};
const styles = StyleSheet.create({
  page: {
    padding: 42,
    paddingBottom: 65,
    fontSize: 10,
    fontFamily: "Report",
    color: "#172033",
    lineHeight: 1.5,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 30,
  },
  logo: { width: 65, height: 65, objectFit: "contain" },
  eyebrow: { fontSize: 9, color: "#5367dd", letterSpacing: 2 },
  title: {
    fontSize: 32,
    fontFamily: "Report", fontWeight: 700,
    lineHeight: 1.2,
    marginTop: 16,
  },
  client: { fontSize: 19, marginTop: 16, color: "#5367dd" },
  hero: {
    backgroundColor: "#eef1ff",
    padding: 24,
    borderRadius: 12,
    marginBottom: 25,
  },
  subtitle: { fontSize: 10, color: "#64748b", marginTop: 6 },
  section: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 16,
    fontFamily: "Report", fontWeight: 700,
  },
  row: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e4e9f2",
    flexDirection: "row",
    gap: 15,
  },
  label: { flex: 1, color: "#64748b" },
  value: { fontFamily: "Report", fontWeight: 700 },
  detail: { fontSize: 9, color: "#64748b", marginTop: 4 },
  footer: {
    position: "absolute",
    bottom: 25,
    left: 42,
    right: 42,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: "#64748b",
  },
  action: {
    padding: 15,
    backgroundColor: "#f6f7fb",
    borderRadius: 8,
    marginBottom: 10,
  },
});
export function MonthlyReport({
  data,
  logo = "/brand/webfityou-logo.png",
  fontRoot = "/brand/fonts",
}: {
  data: ReportData;
  logo?: string;
  fontRoot?: string;
}) {
  Font.register({family: "Report", fonts: [{src: `${fontRoot}/DejaVuSans.ttf`}, {src: `${fontRoot}/DejaVuSans-Bold.ttf`,fontWeight:700}]});
  const header = () => (
    <View style={styles.header} fixed>
      <Image src={logo} style={styles.logo} />
      <View><Text style={styles.eyebrow}>SUIVI MENSUEL</Text><Text style={{fontSize:8,color:"#64748b",marginTop:8,textAlign:"right"}} render={({pageNumber,totalPages})=>`WebFitYou · ${pageNumber} / ${totalPages}`} /></View>
    </View>
  );
  return (
    <Document
      title={`Rapport ${data.client} ${data.month}`}
      author="WebFitYou"
      language="fr-FR"
    >
      <Page size="A4" style={styles.page}>
        {header()}
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>{data.month.toUpperCase()}</Text>
          <Text style={styles.title}>Votre présence digitale</Text>
          <Text style={styles.client}>{data.client}</Text>
          <Text style={styles.subtitle}>
            Le point sur vos sites, votre référencement et vos contenus.
          </Text>
        </View>
        <Text style={styles.section}>Les priorités du mois</Text>
        {data.recommendations.map((text, i) => (
          <View key={i} style={styles.action} wrap={false}>
            <Text>
              {String(i + 1).padStart(2, "0")} {text}
            </Text>
          </View>
        ))}
        <Text style={styles.section}>Lire ce rapport</Text>
        <Text>
          Ce document rassemble les relevés enregistrés dans le CRM pour le mois
          sélectionné. Les valeurs absentes sont indiquées comme non mesurées.
          Un relevé daté ne constitue pas un total mensuel. Les données SEO et
          GEO suivent leurs sources respectives.
        </Text>
        <Text style={styles.subtitle}>
          Généré le {data.generated}. Les statuts des sites correspondent à leur
          état enregistré au moment de la génération. Aucun audit en direct
          n’est effectué lors de l’export.
        </Text>
        
      </Page>
      {data.sections.map((s, i) => (
        <Page key={i} size="A4" style={styles.page}>
          {header()}
          <Text style={styles.eyebrow}>
            {String(i + 1).padStart(2, "0")} / VOTRE ACTIVITÉ
          </Text>
          <Text style={styles.section}>{s.title}</Text>
          {s.subtitle && <Text style={styles.subtitle}>{s.subtitle}</Text>}
          {s.rows.length ? (
            s.rows.map((r, j) => (
              <View key={j} style={styles.row} wrap={false}>
                <Text style={styles.label}>{r.label}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.value}>{r.value}</Text>
                  {r.detail && <Text style={styles.detail}>{r.detail}</Text>}
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.subtitle}>
              Aucune donnée enregistrée pour cette période.
            </Text>
          )}
          
        </Page>
      ))}
    </Document>
  );
}
