import { describe, expect, it } from 'vitest';
import { WeighingLines } from './index.js';

const BEANS = { id: 'beans', code: 'B1', familyId: 'canned' };
const PASTA = { id: 'pasta', code: 'P1', familyId: 'starches' };
const line = (product: typeof BEANS, kilograms: number) => ({ product, kilograms });

describe('the lines of a weighing', () => {
  it('needs at least one line', () => {
    expect(() => WeighingLines.create([])).toThrow(
      expect.objectContaining({ code: 'weighing-without-line' }),
    );
  });

  it('rounds each line up, not the total: 12.3 + 4.2 is 18 kg', () => {
    const lines = WeighingLines.create([line(BEANS, 12.3), line(PASTA, 4.2)]);

    expect(lines.totalKilograms).toBe(18);
  });

  it('keeps the product of each line, with its code and its family of that day', () => {
    const lines = WeighingLines.create([line(BEANS, 12.5), line(BEANS, 3)]);

    const kept = { productId: 'beans', productCode: 'B1', productFamilyId: 'canned' };
    expect(lines.toSnapshot()).toEqual([
      { ...kept, kilograms: 13 },
      { ...kept, kilograms: 3 },
    ]);
  });

  it('refuses a line with a refused weight', () => {
    expect(() => WeighingLines.create([line(BEANS, 1), line(PASTA, 0)])).toThrow(
      expect.objectContaining({ code: 'weight-out-of-range' }),
    );
  });
});
