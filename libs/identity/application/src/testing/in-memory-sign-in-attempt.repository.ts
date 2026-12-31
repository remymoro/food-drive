import type { RecentAttempts } from '@food-drive/identity-domain';
import type { SignInAttempt, SignInAttemptRepository } from '../sign-in-attempt.repository.js';

export class InMemorySignInAttemptRepository implements SignInAttemptRepository {
  #rows: SignInAttempt[] = [];

  async add(attempt: SignInAttempt): Promise<void> {
    this.#rows.push(attempt);
  }

  async countLike({ login, address }: SignInAttempt, since: Date): Promise<RecentAttempts> {
    const recent = this.#rows.filter(({ at }) => at >= since);
    const sameAddress = recent.filter((row) => row.address === address);
    return {
      sameLoginAndAddress: sameAddress.filter((row) => row.login === login).length,
      sameAddress: sameAddress.length,
      sameLogin: recent.filter((row) => row.login === login).length,
    };
  }

  async remove(id: string): Promise<void> {
    this.#rows = this.#rows.filter((row) => row.id !== id);
  }

  async removeLike({ login, address }: SignInAttempt): Promise<void> {
    this.#rows = this.#rows.filter((row) => row.login !== login || row.address !== address);
  }

  async removeBefore(instant: Date): Promise<void> {
    this.#rows = this.#rows.filter(({ at }) => at >= instant);
  }

  /** For assertions only: what was saved. */
  all(): SignInAttempt[] {
    return this.#rows;
  }
}
