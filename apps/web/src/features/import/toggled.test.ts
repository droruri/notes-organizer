import { expect, it } from 'vite-plus/test';
import { toggled } from './toggled';

it('adds a missing value and removes a present one without mutating', () => {
  const a = new Set([1]);
  expect([...toggled(a, 2)]).toEqual([1, 2]);
  expect([...toggled(a, 1)]).toEqual([]);
  expect([...a]).toEqual([1]);
});
