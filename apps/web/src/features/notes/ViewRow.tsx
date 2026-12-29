import type { ComponentProps } from 'react';
import { ExportButton } from './ExportButton';
import { ViewSwitch } from './ViewSwitch';

/** The List / Board switch with Export at the row's end; Export waits for the categories' names. */
export function ViewRow({
  taxonomyReady,
  ...props
}: ComponentProps<typeof ExportButton> & { taxonomyReady: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ViewSwitch view={props.view} />
      {taxonomyReady && <ExportButton {...props} />}
    </div>
  );
}
