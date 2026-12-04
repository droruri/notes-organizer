import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { Notice } from './Notice';

afterEach(cleanup);

describe('Notice', () => {
  it('danger is an alert', () => {
    render(<Notice tone="danger">boom</Notice>);
    const el = screen.getByRole('alert');
    expect(el.className).toBe('notice notice-danger');
    expect(el.textContent).toBe('boom');
  });

  it('info is a status', () => {
    render(<Notice tone="info">fyi</Notice>);
    expect(screen.getByRole('status').className).toBe('notice notice-info');
  });

  it('appends extra classes', () => {
    render(
      <Notice tone="danger" className="mx-5">
        x
      </Notice>,
    );
    expect(screen.getByRole('alert').className).toBe('notice notice-danger mx-5');
  });
});
