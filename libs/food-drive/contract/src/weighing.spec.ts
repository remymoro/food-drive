import { describe, expect, it } from 'vitest';
import { shownKilogramsSchema, weighingsSchema } from './index.js';

const line = { productId: 'rice', productCode: 'D000214', productFamilyId: 'grains', kilograms: 12 };
const weighing = { id: 'one', number: 1, recordedAt: '2027-01-10T09:12:00Z', lines: [line] };

describe('the weighing contracts', () => {
  it('reads a weighing, cancelled or not', () => {
    const cancelled = { ...weighing, cancellation: { reason: 'Counted twice', at: '2027-01-10T09:20:00Z' } };
    expect(weighingsSchema.parse([weighing, cancelled])).toEqual([weighing, cancelled]);
  });

  it('refuses a weighing that would count wrong', () => {
    expect(weighingsSchema.safeParse([{ ...weighing, lines: [] }]).success).toBe(false);
    expect(weighingsSchema.safeParse([{ ...weighing, lines: [{ ...line, kilograms: -1 }] }]).success).toBe(false);
  });

  it.each([[0.001, true], [2000, true], [0, false], [-1, false], [2000.001, false], [Number.NaN, false]])(
    'takes %d kg from a scale: %s',
    (kilograms, isPossible) => {
      expect(shownKilogramsSchema.safeParse(kilograms).success).toBe(isPossible);
    },
  );
});
