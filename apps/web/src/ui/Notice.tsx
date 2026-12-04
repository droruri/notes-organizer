import type { ReactNode } from 'react';

const ROLE = { danger: 'alert', info: 'status' } as const;

export function Notice({
  tone,
  className,
  children,
}: {
  tone: 'danger' | 'info';
  className?: string;
  children: ReactNode;
}) {
  return (
    <p role={ROLE[tone]} className={`notice notice-${tone}${className ? ` ${className}` : ''}`}>
      {children}
    </p>
  );
}
