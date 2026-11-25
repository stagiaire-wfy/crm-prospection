import { Angry, Frown, Laugh, Meh, Smile } from 'lucide-react';

// Échelle de qualité d'un échange : 1 = très mécontent … 5 = très content.
export const MOODS = [
  { value: 1, label: 'Très mécontent', icon: Angry, on: 'bg-red-500 text-white border-red-500', off: 'text-red-500 hover:bg-red-50 hover:border-red-300', dot: 'bg-red-500' },
  { value: 2, label: 'Mécontent', icon: Frown, on: 'bg-orange-500 text-white border-orange-500', off: 'text-orange-500 hover:bg-orange-50 hover:border-orange-300', dot: 'bg-orange-500' },
  { value: 3, label: 'Neutre', icon: Meh, on: 'bg-amber-400 text-white border-amber-400', off: 'text-amber-500 hover:bg-amber-50 hover:border-amber-300', dot: 'bg-amber-400' },
  { value: 4, label: 'Content', icon: Smile, on: 'bg-lime-500 text-white border-lime-500', off: 'text-lime-600 hover:bg-lime-50 hover:border-lime-300', dot: 'bg-lime-500' },
  { value: 5, label: 'Très content', icon: Laugh, on: 'bg-emerald-500 text-white border-emerald-500', off: 'text-emerald-600 hover:bg-emerald-50 hover:border-emerald-300', dot: 'bg-emerald-500' },
] as const;

type PickerProps = {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
};

/** Cinq petits ronds, du mécontent au très content. Un second clic sur le rond choisi retire la note. */
export function MoodPicker({ value, onChange, size = 'md', disabled }: PickerProps) {
  const box = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  const icon = size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <div role="radiogroup" aria-label="Qualité de l'échange" className="flex items-center gap-1.5">
      {MOODS.map(m => {
        const Icon = m.icon;
        const selected = value === m.value;
        return (
          <button
            key={m.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={m.label}
            title={m.label}
            disabled={disabled}
            onClick={() => onChange(selected ? null : m.value)}
            className={`flex ${box} items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${selected ? m.on : `border-slate-200 bg-white ${m.off}`}`}
          >
            <Icon className={icon} strokeWidth={1.8} />
          </button>
        );
      })}
    </div>
  );
}

/** Affichage seul : un rond coloré avec le visage correspondant. */
export function MoodBadge({ value }: { value: number | null | undefined }) {
  const m = MOODS.find(item => item.value === value);
  if (!m) return null;
  const Icon = m.icon;
  return (
    <span title={m.label} aria-label={m.label} className={`inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full ${m.dot} text-white`}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2} />
    </span>
  );
}
