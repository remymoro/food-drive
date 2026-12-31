import { assertFewEnough } from '@food-drive/identity-domain';
import type { SignInAttempt, SignInAttemptRepository } from '../sign-in-attempt.repository.js';

type StoredAttempt = SignInAttempt & { failed: boolean };

export class InMemorySignInAttemptRepository implements SignInAttemptRepository {
  #rows: StoredAttempt[] = [];

  async reserve(attempt: SignInAttempt, since: Date): Promise<void> {
    this.#rows = this.#rows.filter(({ at }) => at >= since);
    const sameAddress = this.#rows.filter(({ address }) => address === attempt.address);
    // No await between counting and saving: other calls cannot intervene.
    assertFewEnough({
      sameLoginAndAddress: sameAddress.filter(({ login }) => login === attempt.login).length + 1,
      sameAddress: sameAddress.length + 1,
      sameLogin: this.#rows.filter(({ login }) => login === attempt.login).length + 1,
    });
    this.#rows.push({ ...attempt, failed: false });
  }

  async markFailed(id: string): Promise<void> {
    const row = this.#rows.find((attempt) => attempt.id === id);
    if (row) row.failed = true;
  }

  async clearAfterSuccess({ id, login, address }: SignInAttempt): Promise<void> {
    this.#rows = this.#rows.filter(
      (row) => row.id !== id && !(row.failed && row.login === login && row.address === address),
    );
  }

  /** For assertions only: what was saved. */
  all(): SignInAttempt[] {
    return this.#rows;
  }
}
