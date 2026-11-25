// @ts-nocheck -- code importé de Crm-wfy, typage à nettoyer progressivement
import type { ReportData } from './data';

// Le moteur PDF est chargé à la demande (il est volumineux) : il n'alourdit pas le reste du CRM.
export async function renderReportPdf(data: ReportData): Promise<Blob> {
  const [{ pdf }, { createElement }, { ClientReportPdf }] = await Promise.all([import('@react-pdf/renderer'), import('react'), import('./ClientReportPdf')]);
  const logo = `${window.location.origin}/brand/webfityou-logo.png`;
  return pdf(createElement(ClientReportPdf, { d: data, logo })).toBlob();
}
