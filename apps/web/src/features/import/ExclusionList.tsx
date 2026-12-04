import { toggled } from './toggled';

/** A fieldset of checkboxes for new categories/tags; unchecked keys are "excluded". */
export function ExclusionList({
  legend,
  items,
  excluded,
  onChange,
}: {
  legend: string;
  items: { key: string; label: string }[];
  excluded: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
}) {
  if (items.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-2 text-sm font-medium text-muted">{legend}</legend>
      {items.map(({ key, label }) => (
        <label key={key} className="flex min-h-9 items-center pointer-coarse:min-h-11 gap-2.5">
          <input
            type="checkbox"
            className="check"
            checked={!excluded.has(key)}
            onChange={() => onChange(toggled(excluded, key))}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
