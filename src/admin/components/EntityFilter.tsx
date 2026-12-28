import { ENTITIES, type Entity, type Scope } from "../lib/finance";
export function EntityFilter({
  value,
  onChange,
  all = true,
}: {
  value: Scope;
  onChange: (value: Entity) => void;
  all?: boolean;
}) {
  return (
    <label className="flex items-center gap-3 text-sm text-slate-600">
      Entreprise
      <select
        aria-label="Entreprise"
        value={value}
        onChange={(e) => onChange(e.target.value as Entity)}
        className="rounded-lg border border-slate-200 bg-white px-3 py-2"
      >
        <option disabled={!all} hidden={!all} value="all">
          Vue consolidée
        </option>
        {Object.entries(ENTITIES).map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
