import { DomainError } from '@food-drive/shared-domain';

/** Value object: why an administrator did something unusual. */
export class Reason {
  private constructor(readonly value: string) {}

  static create(text: string): Reason {
    const value = text.trim();
    if (value === '') {
      throw new DomainError('reason-required', 'Say why this is done.');
    }
    return new Reason(value);
  }
}
