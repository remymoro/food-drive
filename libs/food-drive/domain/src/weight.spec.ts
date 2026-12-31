import { describe, expect, it } from 'vitest';
import { Weight } from './index.js';

describe('Weight', () => {
  it.each([
    [12, 12],
    [12.3, 13],
    [12.001, 13],
    [0.1, 1],
    [1999.5, 2000],
    [2000, 2000],
  ])('rounds %s kg up to %s kg', (shown, kept) => {
    expect(Weight.fromKilograms(shown).kilograms).toBe(kept);
  });

  it.each([0, -1, 2000.001, Number.NaN, Number.POSITIVE_INFINITY])('refuses %s kg', (kilograms) => {
    expect(() => Weight.fromKilograms(kilograms)).toThrow(
      expect.objectContaining({ code: 'weight-out-of-range' }),
    );
  });
});
