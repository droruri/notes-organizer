import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { Segmented } from '../../ui/Segmented';

/** List / board switch; the choice lives in the `?view=` search param. */
export function ViewSwitch({ view }: { view: 'list' | 'today' | 'board' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  return (
    <Segmented
      label={t('views.label')}
      options={['list', 'board'] as const}
      value={view}
      labelOf={(o) => t(`views.${o ?? 'list'}`)}
      onChange={(next) => {
        const params = new URLSearchParams(search);
        if (next === 'board') params.set('view', 'board');
        else params.delete('view');
        const qs = params.toString();
        void navigate({ pathname, search: qs ? `?${qs}` : '' }, { replace: true });
      }}
    />
  );
}
