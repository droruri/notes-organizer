import { DEFAULT_NOTE_FORM } from '@notes/shared';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vite-plus/test';
import { useNoteFormDraft } from './noteFormDraft';

describe('useNoteFormDraft', () => {
  it('starts clean from the defaults and builds the stored payload', () => {
    const { result } = renderHook(() => useNoteFormDraft(undefined));
    expect(result.current.dirty).toBe(false);
    expect(result.current.payload().noteForm).toEqual(DEFAULT_NOTE_FORM);
    expect(result.current.payload().quickActions).toEqual(['record']);
  });

  it('marks dirty on an edit and orders hidden values canonically', () => {
    const { result } = renderHook(() => useNoteFormDraft(undefined));
    act(() => result.current.setOffered('urgency', 'urgent', false));
    act(() => result.current.setOffered('urgency', 'not_critical', false));
    expect(result.current.dirty).toBe(true);
    expect(result.current.payload().noteForm.urgency.hiddenValues).toEqual([
      'not_critical',
      'urgent',
    ]);
  });
});
