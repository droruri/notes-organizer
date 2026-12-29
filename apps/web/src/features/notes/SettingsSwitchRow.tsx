/** One `label … switch` row of the settings list. */
export function SettingsSwitchRow({
  name,
  ariaLabel,
  on,
  onChange,
}: {
  name: string;
  ariaLabel: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <li className={`flex items-center px-4 py-3 ${on ? '' : 'text-muted'}`}>
      <label className="flex w-full items-center gap-3">
        <span>{name}</span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.checked)}
          className="ms-auto h-5 w-9 accent-[var(--accent-ink)]"
        />
      </label>
    </li>
  );
}
