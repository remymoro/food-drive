import { DomainError } from '@food-drive/shared-domain';

const MAX_LENGTH = 100;

/** Value object: a name that is always usable. */
export class FoodDriveName {
  private constructor(readonly value: string) {}

  /** For a name that was already accepted: the rules are not replayed. */
  static restore(value: string): FoodDriveName {
    return new FoodDriveName(value);
  }

  static create(input: string): FoodDriveName {
    const value = input.trim();
    if (value === '') {
      throw new DomainError('food-drive-name-required', 'A food drive needs a name.');
    }
    if (value.length > MAX_LENGTH) {
      throw new DomainError(
        'food-drive-name-too-long',
        `A food drive name has at most ${MAX_LENGTH} characters.`,
      );
    }
    return new FoodDriveName(value);
  }
}
