import { describe, expect, it } from 'vitest';
import { WeighingLines } from './index.js';

const line = (productFamilyId: string, kilograms: number) => ({ productFamilyId, kilograms });

describe('the lines of a weighing', () => {
  it('needs at least one line', () => {
    expect(() => WeighingLines.create([])).toThrow(
      expect.objectContaining({ code: 'weighing-without-line' }),
    );
  });

  it('rounds each line up, not the total: 12.3 + 4.2 is 18 kg', () => {
    const lines = WeighingLines.create([line('canned', 12.3), line('pasta', 4.2)]);

    expect(lines.totalKilograms).toBe(18);
  });

  it('keeps the family and the weight of each line', () => {
    const lines = WeighingLines.create([line('canned', 12.5), line('canned', 3)]);

    expect(lines.toSnapshot()).toEqual([line('canned', 13), line('canned', 3)]);
  });

  it('needs a product family on each line', () => {
    expect(() => WeighingLines.create([line(' ', 1)])).toThrow(
      expect.objectContaining({ code: 'product-family-required' }),
    );
  });

  it('refuses a line with a refused weight', () => {
    expect(() => WeighingLines.create([line('canned', 1), line('pasta', 0)])).toThrow(
      expect.objectContaining({ code: 'weight-out-of-range' }),
    );
  });
});
