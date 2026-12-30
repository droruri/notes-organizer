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
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-muted">{legend}</legend>
      <div className="group-list">
        {items.map(({ key, label }) => (
          <label
            key={key}
            className="flex min-h-9 items-center gap-2.5 px-4 pointer-coarse:min-h-11"
          >
            <input
              type="checkbox"
              className="check"
              checked={!excluded.has(key)}
              onChange={() => onChange(toggled(excluded, key))}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
