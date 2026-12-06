import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../lib/i18n';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { ExclusionList } from './ExclusionList';

afterEach(cleanup);

const items = [
  { key: 'a', label: 'Alpha' },
  { key: 'b', label: 'Beta' },
];

describe('ExclusionList', () => {
  it('renders nothing without items', () => {
    const { container } = render(
      <ExclusionList legend="New" items={[]} excluded={new Set()} onChange={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('checks the included items and reports the toggled exclusion set', () => {
    const onChange = vi.fn();
    render(
      <ExclusionList legend="New" items={items} excluded={new Set(['a'])} onChange={onChange} />,
    );
    const boxes = screen.getAllByRole<HTMLInputElement>('checkbox');
    expect(boxes.map((b) => b.checked)).toEqual([false, true]);
    const first = boxes[0];
    if (!first) throw new Error('no checkbox');
    fireEvent.click(first);
    expect([...(onChange.mock.calls[0]?.[0] ?? [])]).toEqual([]);
  });
});
