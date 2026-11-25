// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import React from 'react';
import { Document, Image, Page, Path, Rect, Svg, Text, View, Line, StyleSheet, G } from '@react-pdf/renderer';
import { dateFr, dateShort, num, reseauLabel, safe, STATUT_SITE, type ReportData } from './data';

const INK = '#171717', MUTED = '#6b6b6b', LINE = '#e5e5e5', SOFT = '#f4f4f4', ACCENT = '#3d55e0', GOOD = '#0f9d6b', BAD = '#d92d20';
const s = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 56, paddingHorizontal: 44, fontFamily: 'Helvetica', fontSize: 10, color: INK },
  cover: { padding: 0, backgroundColor: '#ffffff' },
  h1: { fontSize: 28, fontFamily: 'Helvetica-Bold', letterSpacing: -0.5 },
  h2: { fontSize: 16, fontFamily: 'Helvetica-Bold', marginBottom: 4 },
  h3: { fontSize: 11, fontFamily: 'Helvetica-Bold', marginBottom: 6 },
  muted: { color: MUTED },
  intro: { color: MUTED, marginBottom: 14, lineHeight: 1.2 },
  rule: { height: 1, backgroundColor: LINE, marginVertical: 12 },
  card: { borderWidth: 1, borderColor: LINE, borderRadius: 6, padding: 12, marginBottom: 12 },
  tiles: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  tile: { flex: 1, borderWidth: 1, borderColor: LINE, borderRadius: 6, padding: 10 },
  tileLabel: { fontSize: 8, color: MUTED, marginBottom: 4 },
  tileValue: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  th: { flexDirection: 'row', backgroundColor: SOFT, paddingVertical: 5, paddingHorizontal: 8, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  tr: { flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, borderBottomWidth: 1, borderBottomColor: LINE },
  cellHead: { fontSize: 8, color: MUTED, fontFamily: 'Helvetica-Bold' },
  bullet: { flexDirection: 'row', marginBottom: 5, lineHeight: 1.4 },
  footer: { position: 'absolute', bottom: 24, left: 44, right: 44, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8, color: MUTED, borderTopWidth: 1, borderTopColor: LINE, paddingTop: 8 },
});

const Delta = ({ m }) => {
  if (m.diff == null) return <Text style={{ color: MUTED }}>–</Text>;
  if (m.diff === 0) return <Text style={{ color: MUTED }}>Stable</Text>;
  const good = (m.diff > 0) === m.goodWhenUp;
  return <Text style={{ color: good ? GOOD : BAD, fontFamily: 'Helvetica-Bold' }}>{m.diff > 0 ? '+' : ''}{num(m.diff, m.dec ? 1 : 0)}{m.pct != null ? `  (${m.pct > 0 ? '+' : ''}${num(m.pct)} %)` : ''}</Text>;
};

// Courbe vectorielle simple (une ou plusieurs séries).
const LineChart = ({ labels, series, width = 216, height = 110, dec = false }) => {
  const P = { l: 30, r: 6, t: 6, b: 16 }, iw = width - P.l - P.r, ih = height - P.t - P.b;
  const all = series.flatMap(x => x.values).filter(v => v != null);
  if (!all.length) return null;
  const min = Math.min(...all, 0), max = Math.max(...all, 1), span = max - min || 1;
  const X = i => P.l + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw), Y = v => P.t + ih - ((v - min) / span) * ih;
  const step = Math.max(1, Math.ceil(labels.length / 5));
  return (
    <Svg width={width} height={height}>
      {[0, 0.5, 1].map(f => <G key={f}><Line x1={P.l} x2={width - P.r} y1={Y(min + span * f)} y2={Y(min + span * f)} stroke={LINE} strokeWidth={0.6} /><Text x={P.l - 4} y={Y(min + span * f) + 2} style={{ fontSize: 6, fill: MUTED }} textAnchor="end">{num(min + span * f, dec ? 1 : 0)}</Text></G>)}
      {labels.map((l, i) => i % step === 0 && <Text key={i} x={X(i)} y={height - 4} style={{ fontSize: 6, fill: MUTED }} textAnchor="middle">{l}</Text>)}
      {series.map((sr, k) => <Path key={k} d={sr.values.map((v, i) => (v == null ? '' : `${i > 0 && sr.values[i - 1] != null ? 'L' : 'M'}${X(i)},${Y(v)}`)).join(' ')} stroke={sr.color} strokeWidth={1.6} fill="none" />)}
    </Svg>
  );
};
const BarChart = ({ items, width = 240, height = 100 }) => {
  const P = { l: 6, r: 6, t: 14, b: 16 }, iw = width - P.l - P.r, ih = height - P.t - P.b, max = Math.max(1, ...items.map(i => i.value)), bw = Math.min(26, iw / items.length - 6);
  return (
    <Svg width={width} height={height}>
      {items.map((it, i) => { const h = (it.value / max) * ih, x = P.l + ((i + 0.5) / items.length) * iw - bw / 2; return <G key={i}><Rect x={x} y={P.t + ih - h} width={bw} height={Math.max(h, 0.5)} rx={2} fill={ACCENT} /><Text x={x + bw / 2} y={P.t + ih - h - 3} style={{ fontSize: 7, fill: INK }} textAnchor="middle">{it.value}</Text><Text x={x + bw / 2} y={height - 4} style={{ fontSize: 6, fill: MUTED }} textAnchor="middle">{it.label}</Text></G>; })}
    </Svg>
  );
};

const Head = ({ title, intro }) => <View wrap={false}><Text style={s.h2}>{title}</Text><View style={{ height: 3, width: 28, backgroundColor: ACCENT, marginBottom: 6, borderRadius: 2 }} />{intro ? <Text style={s.intro}>{intro}</Text> : null}</View>;
const Row = ({ cells, widths, head }) => <View style={head ? s.th : s.tr} wrap={false}>{cells.map((c, i) => <View key={i} style={{ width: widths[i], paddingRight: 6 }}>{typeof c === 'object' && c !== null && React.isValidElement(c) ? c : <Text style={head ? s.cellHead : undefined}>{c}</Text>}</View>)}</View>;

export const ClientReportPdf = ({ d, logo }: { d: ReportData; logo?: string }) => {
  const has = id => d.sections.includes(id);
  const seo = d.seo, soc = d.social, ct = d.contenus;
  const seoRows = seo?.rows ?? [];
  const tiles = [
    seo?.metrics.find(m => m.key === 'trafic_organique') && { label: 'Trafic organique', value: num(seo.metrics.find(m => m.key === 'trafic_organique').last), m: seo.metrics.find(m => m.key === 'trafic_organique') },
    seo?.metrics.find(m => m.key === 'clics') && { label: 'Clics depuis Google', value: num(seo.metrics.find(m => m.key === 'clics').last), m: seo.metrics.find(m => m.key === 'clics') },
    seo?.metrics.find(m => m.key === 'position_moyenne') && { label: 'Position moyenne', value: num(seo.metrics.find(m => m.key === 'position_moyenne').last, 1), m: seo.metrics.find(m => m.key === 'position_moyenne') },
    soc && { label: 'Publications', value: num(soc.totals.posts) },
    ct && !soc && { label: 'Contenus publiés', value: num(ct.publies.length) },
  ].filter(Boolean).slice(0, 4);
  const footer = <View style={s.footer} fixed><Text>WebFitYou · {d.client.nom} · {dateFr(d.range.from)} au {dateFr(d.range.to)}</Text><Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} /></View>;

  return (
    <Document title={`${d.titre} - ${d.client.nom}`} author="WebFitYou" creator="WebFitYou CRM">
      {/* Couverture */}
      <Page size="A4" style={s.cover}>
        <View style={{ flex: 1, padding: 56, justifyContent: 'space-between' }}>
          <View>{logo ? <Image src={logo} style={{ width: 120, height: 120, objectFit: 'contain', marginLeft: -8 }} /> : <Text style={{ fontSize: 18, fontFamily: 'Helvetica-Bold' }}>WebFitYou</Text>}</View>
          <View>
            <Text style={{ fontSize: 10, color: ACCENT, fontFamily: 'Helvetica-Bold', marginBottom: 10 }}>RAPPORT D'ACTIVITE</Text>
            <Text style={s.h1}>{d.titre}</Text>
            <View style={{ height: 3, width: 48, backgroundColor: ACCENT, marginVertical: 18, borderRadius: 2 }} />
            <Text style={{ fontSize: 18, fontFamily: 'Helvetica-Bold' }}>{d.client.nom}</Text>
            {d.client.entreprise ? <Text style={{ fontSize: 13, color: MUTED, marginTop: 4 }}>{d.client.entreprise}</Text> : null}
            <Text style={{ fontSize: 11, color: MUTED, marginTop: 14 }}>Période : du {dateFr(d.range.from)} au {dateFr(d.range.to)}</Text>
          </View>
          <View><Text style={{ fontSize: 9, color: MUTED }}>Document préparé par l'équipe WebFitYou le {dateFr(d.generatedAt.slice(0, 10))}</Text><Text style={{ fontSize: 9, color: MUTED, marginTop: 2 }}>webfityou.com</Text></View>
        </View>
      </Page>

      {/* En bref */}
      <Page size="A4" style={s.page}>
        <Head title="En bref" intro="L'essentiel de la période, en quelques lignes." />
        {tiles.length > 0 && <View style={s.tiles}>{tiles.map(t => <View key={t.label} style={s.tile}><Text style={s.tileLabel}>{t.label}</Text><Text style={s.tileValue}>{t.value}</Text>{t.m ? <Text style={{ fontSize: 8, marginTop: 3 }}><Delta m={t.m} /></Text> : null}</View>)}</View>}
        {d.commentaire ? <View style={[s.card, { backgroundColor: SOFT, borderColor: SOFT }]}><Text style={s.h3}>Le mot de l'équipe</Text><Text style={{ lineHeight: 1.25 }}>{d.commentaire}</Text></View> : null}
        {d.highlights.length > 0 && <View style={s.card}><Text style={s.h3}>Points marquants</Text>{d.highlights.map((h, i) => <View key={i} style={s.bullet}><Text style={{ color: ACCENT, width: 12 }}>•</Text><Text style={{ flex: 1 }}>{safe(h)}</Text></View>)}</View>}
        <View style={s.card}><Text style={s.h3}>Au sommaire</Text>{[has('seo') && 'Référencement (SEO)', has('social') && 'Réseaux sociaux', has('contenus') && 'Contenus publiés et à venir', has('sites') && 'Site web', has('travaux') && 'Travaux réalisés', has('prestations') && 'Vos prestations'].filter(Boolean).map(l => <Text key={l} style={{ marginBottom: 3 }}>{l}</Text>)}</View>
        {footer}
      </Page>

      {/* SEO */}
      {seo && (
        <Page size="A4" style={s.page}>
          <Head title="Référencement (SEO)" intro="Comment le site est vu et visité depuis les moteurs de recherche. Évolution entre le premier et le dernier relevé de la période." />
          {seo.metrics.length === 0 ? <Text style={s.muted}>Aucun relevé SEO sur cette période.</Text> : <>
            <View style={{ marginBottom: 14 }}>
              <Row head widths={[150, 90, 90, 150]} cells={['Indicateur', 'Début de période', 'Fin de période', 'Évolution']} />
              {seo.metrics.map(m => <Row key={m.key} widths={[150, 90, 90, 150]} cells={[m.label, num(m.first, m.dec ? 1 : 0), num(m.last, m.dec ? 1 : 0), <Delta key="d" m={m} />]} />)}
            </View>
            {seoRows.length > 1 && <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              {[['Trafic organique et clics', [{ k: 'trafic_organique', c: ACCENT, l: 'Trafic' }, { k: 'clics', c: '#f59e0b', l: 'Clics' }], false], ['Position moyenne (plus bas = mieux)', [{ k: 'position_moyenne', c: '#8b5cf6', l: 'Position' }], true], ['Impressions', [{ k: 'impressions', c: '#06b6d4', l: 'Impressions' }], false]].map(([title, ser, dec]) => ser.some(x => seoRows.some(r => r[x.k] != null)) && (
                <View key={title} style={[s.card, { width: 245 }]} wrap={false}><Text style={s.h3}>{title}</Text><LineChart dec={dec} labels={seoRows.map(r => dateShort(r.date))} series={ser.map(x => ({ color: x.c, values: seoRows.map(r => r[x.k] ?? null) }))} /><View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>{ser.map(x => <Text key={x.k} style={{ fontSize: 7, color: x.c }}>- {x.l}</Text>)}</View></View>
              ))}
            </View>}
          </>}
          {footer}
        </Page>
      )}

      {/* Réseaux sociaux */}
      {soc && (
        <Page size="A4" style={s.page}>
          <Head title="Réseaux sociaux" intro="Ce qui a été produit et publié pour vos réseaux sur la période." />
          {soc.byReseau.length === 0 ? <Text style={s.muted}>Aucune activité enregistrée sur cette période.</Text> : <>
            <View style={s.tiles}><View style={s.tile}><Text style={s.tileLabel}>Publications</Text><Text style={s.tileValue}>{num(soc.totals.posts)}</Text></View><View style={s.tile}><Text style={s.tileLabel}>Visuels fournis</Text><Text style={s.tileValue}>{num(soc.totals.visuels)}</Text></View><View style={s.tile}><Text style={s.tileLabel}>Articles de blog</Text><Text style={s.tileValue}>{num(soc.totals.articles)}</Text></View></View>
            <View style={{ marginBottom: 14 }}>
              <Row head widths={[110, 70, 70, 70, 80, 90]} cells={['Réseau', 'Publications', 'Visuels', 'Articles', 'Abonnés', 'Impressions']} />
              {soc.byReseau.map(r => <Row key={r.reseau} widths={[110, 70, 70, 70, 80, 90]} cells={[reseauLabel(r.reseau), num(r.posts), num(r.visuels), num(r.articles), num(r.abonnes), num(r.impressions)]} />)}
            </View>
            {soc.perMonth.length > 1 && <View style={[s.card, { width: 300 }]} wrap={false}><Text style={s.h3}>Publications par mois</Text><BarChart items={soc.perMonth.map(m => ({ label: m.label, value: m.posts }))} width={276} /></View>}
          </>}
          {footer}
        </Page>
      )}

      {/* Contenus */}
      {ct && (
        <Page size="A4" style={s.page}>
          <Head title="Contenus publiés et à venir" intro="Ce qui est en ligne sur la période, et ce qui est déjà planifié." />
          <Text style={s.h3}>Publiés sur la période ({ct.publies.length})</Text>
          {ct.publies.length === 0 ? <Text style={[s.muted, { marginBottom: 12 }]}>Aucun contenu publié sur la période.</Text> : <View style={{ marginBottom: 14 }}>{ct.publies.slice(0, 25).map(i => <Row key={i.id} widths={[52, 80, 340]} cells={[dateShort(i.date_publication_prevue), reseauLabel(i.reseau), safe(i.titre_idee)]} />)}</View>}
          <Text style={s.h3}>Planifiés prochainement ({ct.avenir.length})</Text>
          {ct.avenir.length === 0 ? <Text style={s.muted}>Rien de planifié pour le moment.</Text> : <View>{ct.avenir.map(i => <Row key={i.id} widths={[52, 80, 340]} cells={[dateShort(i.date_publication_prevue), reseauLabel(i.reseau), safe(i.titre_idee)]} />)}</View>}
          {footer}
        </Page>
      )}

      {/* Site */}
      {d.sites && (
        <Page size="A4" style={s.page}>
          <Head title="Site web" intro="État et performances de votre site." />
          {d.sites.length === 0 ? <Text style={s.muted}>Aucun site suivi pour ce client.</Text> : d.sites.map(site => (
            <View key={site.url} style={s.card} wrap={false}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={s.h3}>{site.nom}</Text><Text style={{ color: MUTED }}>{STATUT_SITE[site.statut] ?? site.statut}</Text></View>
              <Text style={{ color: ACCENT, marginBottom: 8 }}>{safe(site.url.replace(/^https?:\/\//, ''))}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>{[['Visiteurs', num(site.visiteurs)], ['Demandes reçues', num(site.leads)], ['PageSpeed mobile', site.mobile != null ? `${site.mobile}/100` : '–'], ['PageSpeed ordinateur', site.desktop != null ? `${site.desktop}/100` : '–']].map(([l, v]) => <View key={l} style={[s.tile, { padding: 8 }]}><Text style={s.tileLabel}>{l}</Text><Text style={{ fontSize: 14, fontFamily: 'Helvetica-Bold' }}>{v}</Text></View>)}</View>
              {site.date ? <Text style={{ fontSize: 8, color: MUTED, marginTop: 6 }}>Dernier relevé : {dateFr(site.date)}</Text> : null}
            </View>
          ))}
          {footer}
        </Page>
      )}

      {/* Travaux / prestations */}
      {(d.travaux || d.prestations) && (
        <Page size="A4" style={s.page}>
          {d.travaux && <><Head title="Travaux réalisés" intro="Ce qui a été fait pour vous sur la période." />{d.travaux.length === 0 ? <Text style={s.muted}>Aucun travail terminé sur la période.</Text> : d.travaux.map((t, i) => <View key={i} style={s.bullet}><Text style={{ color: GOOD, width: 12 }}>+</Text><Text style={{ width: 52, color: MUTED }}>{dateShort(t.date)}</Text><Text style={{ flex: 1 }}>{t.titre}</Text></View>)}</>}
          {d.prestations && <View style={{ marginTop: d.travaux ? 18 : 0 }}><Head title="Vos prestations" intro="Les services en cours avec WebFitYou." />{d.prestations.length === 0 ? <Text style={s.muted}>Aucune prestation récurrente en cours.</Text> : d.prestations.map((p, i) => <View key={i} style={s.bullet}><Text style={{ color: ACCENT, width: 12 }}>•</Text><Text style={{ flex: 1 }}>{p.nom}{p.debut ? `  (depuis le ${dateFr(p.debut)})` : ''}</Text></View>)}</View>}
          {footer}
        </Page>
      )}
    </Document>
  );
};
