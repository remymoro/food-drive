import { DomainError } from '@food-drive/shared-domain';
import { Weight } from './weight.js';

/** A product as it is today, in the directory. */
export interface WeighedProduct {
  id: string;
  code: string;
  familyId: string;
}

/**
 * One line, as it is kept. The product is a link: its name may be corrected later, for every
 * year at once. Its code and its family are a picture of that day: what was counted in a
 * family stays there, whatever becomes of the product.
 */
export interface WeighingLineSnapshot {
  productId: string;
  productCode: string;
  productFamilyId: string;
  kilograms: number;
}

/** Value object: what was weighed, product by product. */
export class WeighingLines {
  private constructor(
    private readonly lines: readonly { product: WeighedProduct; weight: Weight }[],
  ) {}

  static create(
    lines: readonly { product: WeighedProduct; kilograms: number }[],
  ): WeighingLines {
    if (lines.length === 0) {
      throw new DomainError('weighing-without-line', 'A weighing has at least one line.');
    }
    return new WeighingLines(
      lines.map(({ product, kilograms }) => ({
        product,
        weight: Weight.fromKilograms(kilograms),
      })),
    );
  }

  get totalKilograms(): number {
    return this.lines.reduce((sum, line) => sum + line.weight.kilograms, 0);
  }

  toSnapshot(): WeighingLineSnapshot[] {
    return this.lines.map(({ product, weight }) => ({
      productId: product.id,
      productCode: product.code,
      productFamilyId: product.familyId,
      kilograms: weight.kilograms,
    }));
  }
}
