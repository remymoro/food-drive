import { DomainError } from '@food-drive/shared-domain';
import { Weight } from './weight.js';

export interface WeighingLineSnapshot {
  productFamilyId: string;
  kilograms: number;
}

/** Value object: what was weighed, by product family. */
export class WeighingLines {
  private constructor(
    private readonly lines: readonly { productFamilyId: string; weight: Weight }[],
  ) {}

  static create(lines: readonly WeighingLineSnapshot[]): WeighingLines {
    if (lines.length === 0) {
      throw new DomainError('weighing-without-line', 'A weighing has at least one line.');
    }
    return new WeighingLines(
      lines.map(({ productFamilyId, kilograms }) => {
        if (productFamilyId.trim() === '') {
          throw new DomainError('product-family-required', 'Each line has a product family.');
        }
        return { productFamilyId, weight: Weight.fromKilograms(kilograms) };
      }),
    );
  }

  get productFamilyIds(): string[] {
    return this.lines.map((line) => line.productFamilyId);
  }

  get totalKilograms(): number {
    return this.lines.reduce((grams, line) => grams + line.weight.grams, 0) / 1000;
  }

  toSnapshot(): WeighingLineSnapshot[] {
    return this.lines.map(({ productFamilyId, weight }) => ({
      productFamilyId,
      kilograms: weight.kilograms,
    }));
  }
}
