import { EMPTY_FILTER } from '@notes/shared';
import { describe, expect, it } from 'vite-plus/test';
import { activeCount, matchesDefault, toggle } from './filterState';

describe('filterState', () => {
  it('toggle adds and removes', () => {
    expect(toggle(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('activeCount ignores the search text', () => {
    expect(activeCount({ ...EMPTY_FILTER, text: 'x' })).toBe(0);
    expect(activeCount({ ...EMPTY_FILTER, tagIds: ['t'], snoozedOnly: true })).toBe(2);
  });

  it('matchesDefault ignores text and array order', () => {
    const saved = { ...EMPTY_FILTER, tagIds: ['a', 'b'] };
    expect(matchesDefault({ ...saved, text: 'q', tagIds: ['b', 'a'] }, saved)).toBe(true);
    expect(matchesDefault(EMPTY_FILTER, saved)).toBe(false);
  });
});
