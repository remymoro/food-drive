import { Session } from '@food-drive/identity-domain';
import type { SessionRepository } from '../session.repository.js';

export class InMemorySessionRepository implements SessionRepository {
  readonly #rows = new Map<string, { accountId: string; expiresAt: Date }>();

  async add(token: string, { accountId, expiresAt }: Session): Promise<void> {
    this.#rows.set(token, { accountId, expiresAt });
  }

  async find(token: string): Promise<Session | undefined> {
    const row = this.#rows.get(token);
    return row && Session.restore(row);
  }

  async remove(token: string): Promise<void> {
    this.#rows.delete(token);
  }

  async removeOver(now: Date): Promise<void> {
    for (const [token, row] of this.#rows) {
      if (Session.restore(row).isOver(now)) {
        this.#rows.delete(token);
      }
    }
  }
}
