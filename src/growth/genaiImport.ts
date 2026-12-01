// Lecture de l'export du rapport « IA générative » de Search Console (ZIP de CSV, ou CSV seuls).
// Google ne propose pas d'API pour ce rapport.
import type { Sheet } from '../lib/xlsx';

async function unzip(buffer: ArrayBuffer): Promise<[string, string][]> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Archive ZIP illisible.');
  const files: [string, string][] = [];
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    let data: Uint8Array = bytes.slice(start, start + size);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    files.push([name, new TextDecoder().decode(data)]);
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c; else if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && source[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(v => v.trim()));
}

const KINDS: [RegExp, string][] = [[/^(date|jour)/i, 'Jours'], [/page/i, 'Pages'], [/pays|country/i, 'Pays'], [/appareil|device/i, 'Appareils']];

// Chaque CSV est reconnu d'après l'intitulé de sa première colonne.
export function toSheets(csvs: string[]): Sheet[] {
  const sheets: Sheet[] = [];
  for (const text of csvs) {
    const [head, ...rows] = parseCsv(text);
    const kind = head && KINDS.find(([pattern]) => pattern.test(head[0].trim()))?.[1];
    const column = head?.findIndex(h => /impression/i.test(h)) ?? -1;
    if (!kind || column < 1) continue;
    const values = rows.map(r => [r[0].trim(), Number(String(r[column] ?? '').replace(/[^\d]/g, '')) || 0] as [string, number]);
    values.sort((a, b) => kind === 'Jours' ? a[0].localeCompare(b[0]) : b[1] - a[1]);
    sheets.push({ name: kind, columns: [head[0], 'Impressions'], rows: values });
  }
  return sheets;
}

export async function readExport(files: File[]): Promise<Sheet[]> {
  const texts: string[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) texts.push(...(await unzip(await file.arrayBuffer())).filter(([name]) => /\.csv$/i.test(name)).map(([, text]) => text));
    else if (/\.csv$/i.test(file.name)) texts.push(await file.text());
    else throw new Error('Choisissez l\'export « CSV » de Search Console (fichier .zip ou .csv).');
  }
  const sheets = toSheets(texts);
  if (!sheets.some(s => s.name === 'Jours' || s.name === 'Pages')) throw new Error('Ce fichier ne ressemble pas à l\'export du rapport IA générative.');
  return sheets;
}
