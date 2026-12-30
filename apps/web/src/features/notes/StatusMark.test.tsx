import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { StatusMark } from './StatusMark';

afterEach(cleanup);

describe('StatusMark', () => {
  it('draws a filled check for done, so the shape differs without color', () => {
    const { container } = render(<StatusMark status="done" />);
    expect(container.querySelector('.bg-ok')).not.toBeNull();
    expect(container.querySelector('.bg-accent')).toBeNull();
  });

  it('draws an empty ring for todo', () => {
    const { container } = render(<StatusMark status="todo" />);
    expect(container.querySelector('.border-muted')).not.toBeNull();
    expect(container.querySelector('.bg-accent')).toBeNull();
  });

  it('adds a dot inside the ring for in progress', () => {
    const { container } = render(<StatusMark status="in_progress" />);
    expect(container.querySelector('.border-muted .bg-accent')).not.toBeNull();
  });
});
