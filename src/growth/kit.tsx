import type { ReactNode, InputHTMLAttributes, SelectHTMLAttributes } from 'react';

export const euros = (cents: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(cents / 100);
export const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n));
export const pct = (n: number) => `${(Math.round(n * 10) / 10).toString().replace('.', ',')} %`;
export const today = () => new Date().toISOString().slice(0, 10);

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function Panel({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      {(title || action) && (
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-slate-400">{children}</p>;
}

export const btn = 'inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50';
export const btnGhost = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50';
export const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}
export const TextInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${field} ${p.className ?? ''}`} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={`${field} ${p.className ?? ''}`} />;

export function Th({ children, right }: { children?: ReactNode; right?: boolean }) {
  return <th className={`px-5 py-2.5 text-xs font-medium text-slate-500 ${right ? 'text-right' : 'text-left'}`}>{children}</th>;
}
export function Td({ children, right, muted }: { children?: ReactNode; right?: boolean; muted?: boolean }) {
  return <td className={`px-5 py-3 text-sm ${right ? 'text-right tabular-nums' : ''} ${muted ? 'text-slate-500' : 'text-slate-900'}`}>{children}</td>;
}
export function Pill({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'amber' | 'red' }) {
  const t = { gray: 'bg-slate-100 text-slate-700', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700', red: 'bg-red-50 text-red-700' }[tone];
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}
