import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../lib/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { SidePanel } from './SidePanel';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const settle = () => act(() => void vi.advanceTimersByTime(400));
const escape = () => fireEvent.keyDown(document, { key: 'Escape' });
const setup = () => {
  const onClose = vi.fn();
  const view = render(
    <SidePanel title="Demo" onClose={onClose}>
      <p>body</p>
    </SidePanel>,
  );
  return { onClose, ...view };
};

describe('SidePanel', () => {
  it('is a named non-modal dialog that takes focus and adds no history entry', () => {
    const length = window.history.length;
    setup();
    const panel = screen.getByRole('dialog', { name: 'Demo' });
    expect(document.activeElement).toBe(panel);
    expect(panel.getAttribute('aria-modal')).toBeNull();
    expect(window.history.length).toBe(length);
  });

  it('closes on the close button and on Esc', () => {
    const first = setup();
    fireEvent.click(screen.getByRole('button', { name: 'סגירה' }));
    settle();
    expect(first.onClose).toHaveBeenCalledOnce();
    first.unmount();
    const second = setup();
    escape();
    settle();
    expect(second.onClose).toHaveBeenCalledOnce();
  });

  it('leaves Esc to a modal dialog above it, or to whoever already handled it', () => {
    const { onClose } = setup();
    const modal = document.body.appendChild(document.createElement('div'));
    modal.setAttribute('aria-modal', 'true');
    escape();
    modal.remove();
    const input = document.body.appendChild(document.createElement('input'));
    input.addEventListener('keydown', (e) => e.preventDefault());
    fireEvent.keyDown(input, { key: 'Escape' });
    settle();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('makes the covered detail pane inert while open, without unmounting it', () => {
    document.body.innerHTML =
      '<div data-panes><div data-slot="detail"><textarea></textarea></div></div>';
    const slot = document.querySelector('[data-slot="detail"]');
    const field = document.querySelector('textarea');
    if (field) field.value = 'unsaved';
    const { unmount } = setup();
    expect(slot?.hasAttribute('inert')).toBe(true);
    unmount();
    expect(slot?.hasAttribute('inert')).toBe(false);
    expect(document.querySelector('textarea')?.value).toBe('unsaved');
  });

  it('makes the list give up room when there is no reading pane', () => {
    document.body.innerHTML = '<div data-panes><div data-slot="list"></div></div>';
    const list = document.querySelector('[data-slot="list"]');
    const { unmount } = setup();
    expect(list?.className).toBe('lg:pe-side-room!');
    unmount();
    expect(list?.className).toBe('');
  });
});
