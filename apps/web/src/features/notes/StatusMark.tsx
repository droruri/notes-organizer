import { Icon } from '../../ui/Icon';

/** The status mark: a different shape per status, so color is never the only cue. */
export function StatusMark({ status }: { status: 'todo' | 'in_progress' | 'done' }) {
  if (status === 'done') {
    return (
      <span className="grid size-6 place-items-center rounded-full bg-ok text-bg">
        <Icon name="check" size={14} />
      </span>
    );
  }
  return (
    <span className="grid size-6 place-items-center rounded-full border-2 border-muted">
      {status === 'in_progress' && <span className="size-2.5 rounded-full bg-accent" />}
    </span>
  );
}
