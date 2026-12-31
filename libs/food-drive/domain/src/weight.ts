import { DomainError } from '@food-drive/shared-domain';

const MAXIMUM_KILOGRAMS = 2000;

/** Value object: the weight of one line, in whole kilograms. */
export class Weight {
  private constructor(readonly kilograms: number) {}

  /** @param shown what the scale shows: it is rounded up to the next kilogram */
  static fromKilograms(shown: number): Weight {
    if (!(shown > 0 && shown <= MAXIMUM_KILOGRAMS)) {
      throw new DomainError(
        'weight-out-of-range',
        `A weight is above 0 and at most ${MAXIMUM_KILOGRAMS} kg.`,
      );
    }
    return new Weight(Math.ceil(shown));
  }
}
