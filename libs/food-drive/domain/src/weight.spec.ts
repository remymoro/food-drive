import { describe, expect, it } from 'vitest';
import { Weight } from './index.js';

describe('Weight', () => {
  it.each([0.001, 12.5, 2000])('accepts %s kg', (kilograms) => {
    expect(Weight.fromKilograms(kilograms).kilograms).toBe(kilograms);
  });

  it('counts in grams', () => {
    expect(Weight.fromKilograms(1.005).grams).toBe(1005);
  });

  it.each([0, -1, 2000.001, Number.NaN, Number.POSITIVE_INFINITY])('refuses %s kg', (kilograms) => {
    expect(() => Weight.fromKilograms(kilograms)).toThrow(
      expect.objectContaining({ code: 'weight-out-of-range' }),
    );
  });

  it.each([0.0000000001, 0.0005, 1.2345])('refuses %s kg, finer than the gram', (kilograms) => {
    expect(() => Weight.fromKilograms(kilograms)).toThrow(
      expect.objectContaining({ code: 'weight-too-precise' }),
    );
  });
});
