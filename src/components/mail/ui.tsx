import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

// Menu contextuel (clic droit), toujours ramené à l'intérieur de la fenêtre.
export function Menu({ x, y, onClose, children }: { x: number; y: number; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    setPosition({ left: Math.max(8, Math.min(x, window.innerWidth - box.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - box.height - 8)) });
  }, [x, y, children]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('resize', onClose); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[1300]" onClick={onClose} onContextMenu={e => { e.preventDefault(); onClose(); }}>
      <div ref={ref} role="menu" style={position} onClick={e => e.stopPropagation()} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); }}
        className="fixed max-h-[80vh] w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{children}</div>
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger, trailing, indent = 0 }: { icon?: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean; trailing?: ReactNode; indent?: number }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} style={{ paddingLeft: 10 + indent * 14 }}
      className={`flex w-full items-center gap-2.5 rounded-lg py-1.5 pr-2.5 text-left text-sm ${danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-100'}`}>
      {icon}<span className="min-w-0 flex-1 truncate">{children}</span>{trailing}
    </button>
  );
}

export const MenuSeparator = () => <div className="my-1 border-t border-slate-100" />;

export function Dialog({ title, children, onClose, onConfirm, confirmLabel, danger, disabled }: { title: string; children: ReactNode; onClose: () => void; onConfirm: () => void; confirmLabel: string; danger?: boolean; disabled?: boolean }) {
  return (
    <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <form onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); if (!disabled) onConfirm(); }} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <div className="mt-3 space-y-3 text-sm text-slate-600">{children}</div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100">Annuler</button>
          <button type="submit" disabled={disabled} autoFocus={danger} className={`rounded-lg px-3.5 py-2 text-sm font-medium text-white disabled:opacity-50 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-slate-900 hover:bg-slate-800'}`}>{confirmLabel}</button>
        </div>
      </form>
    </div>
  );
}

export const IconButton = ({ title, onClick, children, disabled, active }: { title: string; onClick: (e: React.MouseEvent) => void; children: ReactNode; disabled?: boolean; active?: boolean }) => (
  <button type="button" title={title} aria-label={title} onClick={onClick} disabled={disabled}
    className={`rounded-lg p-2 disabled:opacity-30 ${active ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}>{children}</button>
);

export const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200';
