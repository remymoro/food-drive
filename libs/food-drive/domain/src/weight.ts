import { DomainError } from '@food-drive/shared-domain';

const MAXIMUM_KILOGRAMS = 2000;

/** Value object: the weight of one line, kept in grams so that sums stay exact. */
export class Weight {
  private constructor(readonly grams: number) {}

  static fromKilograms(kilograms: number): Weight {
    if (!(kilograms > 0 && kilograms <= MAXIMUM_KILOGRAMS)) {
      throw new DomainError(
        'weight-out-of-range',
        `A weight is above 0 and at most ${MAXIMUM_KILOGRAMS} kg.`,
      );
    }
    const grams = Math.round(kilograms * 1000);
    // Multiplying may leave a tiny error: 1.005 * 1000 is 1004.9999999999999.
    if (grams === 0 || Math.abs(kilograms * 1000 - grams) > 1e-6) {
      throw new DomainError('weight-too-precise', 'A weight is given to the gram.');
    }
    return new Weight(grams);
  }

  get kilograms(): number {
    return this.grams / 1000;
  }
}
