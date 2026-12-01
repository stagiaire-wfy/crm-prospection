// Calculs du pilotage publicitaire. CPC, CTR… sont toujours recalculés à partir des sommes.
export type AdRow = {
  level: string; entity_id: string; day: string; hour: number; entity_name: string | null; campaign_name: string | null;
  impressions: number; clicks: number; spend: number; conversions: number; extra: Record<string, unknown>;
};
export type Totals = { impressions: number; clicks: number; spend: number; conversions: number; ctr: number | null; cpc: number | null; cpm: number | null; cpa: number | null; cvr: number | null };

export function total(rows: AdRow[]): Totals {
  const t = rows.reduce((a, r) => ({ impressions: a.impressions + Number(r.impressions), clicks: a.clicks + Number(r.clicks), spend: a.spend + Number(r.spend), conversions: a.conversions + Number(r.conversions) }), { impressions: 0, clicks: 0, spend: 0, conversions: 0 });
  return {
    ...t,
    ctr: t.impressions ? (t.clicks / t.impressions) * 100 : null,
    cpc: t.clicks ? t.spend / t.clicks : null,
    cpm: t.impressions ? (t.spend / t.impressions) * 1000 : null,
    cpa: t.conversions ? t.spend / t.conversions : null,
    cvr: t.clicks ? (t.conversions / t.clicks) * 100 : null,
  };
}

export const groupBy = (rows: AdRow[], key: (r: AdRow) => string) => {
  const groups = new Map<string, AdRow[]>();
  for (const r of rows) { const k = key(r); const g = groups.get(k); if (g) g.push(r); else groups.set(k, [r]); }
  return groups;
};

export const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const daysAgo = (n: number, now = new Date()) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

export function listDays(from: string, to: string): string[] {
  const days: string[] = [];
  for (const d = new Date(`${from}T12:00:00`); isoDay(d) <= to && days.length < 400; d.setDate(d.getDate() + 1)) days.push(isoDay(d));
  return days;
}

// 0 = lundi.
export const weekday = (day: string) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;
