import { DomainError } from '@food-drive/shared-domain';

/** Value object: who did something, and when. */
export class Signature {
  private constructor(
    /** Id of the user account. */
    readonly by: string,
    /** ISO 8601 instant, in UTC. */
    readonly at: string,
  ) {}

  /** For a signature that was already accepted. */
  static restore(stored: { by: string; at: string }): Signature {
    return new Signature(stored.by, stored.at);
  }

  static create(by: string, now: Date): Signature {
    if (by.trim() === '') {
      throw new DomainError('signature-author-required', 'Someone must sign this action.');
    }
    return new Signature(by, now.toISOString());
  }
}
