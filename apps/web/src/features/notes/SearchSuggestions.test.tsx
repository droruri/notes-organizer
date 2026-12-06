import { cleanup, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import type { Row } from './searchRows';
import { SearchSuggestions } from './SearchSuggestions';

const rows: Row[] = [
  { key: 'a', label: 'לקוחות', kind: 'קטגוריה', color: 'blue', pick: () => {} },
  { key: 'b', label: 'דחוף', kind: 'תג', pick: () => {} },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SearchSuggestions', () => {
  it('renders options with the active one selected', () => {
    render(
      <SearchSuggestions
        id="sugg"
        rows={rows}
        active={1}
        shown
        maxHeight={undefined}
        onPick={vi.fn()}
      />,
    );
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0]?.getAttribute('aria-selected')).toBe('false');
    expect(options[1]?.getAttribute('aria-selected')).toBe('true');
    expect(options[1]?.id).toBe('sugg-1');
  });

  it('shows the offline text when there are no rows and no connection', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(
      <SearchSuggestions
        id="sugg"
        rows={[]}
        active={-1}
        shown
        maxHeight={undefined}
        onPick={vi.fn()}
      />,
    );
    expect(screen.getByRole('presentation').textContent).toBe('חיפוש חכם דורש חיבור');
  });
});
