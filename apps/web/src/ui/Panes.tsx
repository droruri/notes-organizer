import type { ReactNode } from 'react';

/** A list and a detail as sibling slots; CSS (`data-panes`) decides what shows. The placeholder fills an empty detail on wide screens only. */
export function Panes({
  list,
  detail,
  placeholder,
  wide = false,
}: {
  list: ReactNode;
  detail?: ReactNode;
  placeholder?: ReactNode;
  /** With no detail open, the list spans the whole area (no placeholder). */
  wide?: boolean;
}) {
  const full = wide && !detail;
  return (
    <div
      data-panes=""
      data-detail-open={detail ? '' : undefined}
      className={full ? 'lg:grid-cols-1!' : undefined}
    >
      <div data-slot="list">{list}</div>
      {detail ? (
        <div data-slot="detail">{detail}</div>
      ) : placeholder && !full ? (
        <div data-slot="detail" className="max-lg:hidden">
          {placeholder}
        </div>
      ) : null}
    </div>
  );
}
