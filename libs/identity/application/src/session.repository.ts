import type { Session } from '@food-drive/identity-domain';

/**
 * Port: where sessions are kept. The token is the only proof that a browser holds: it is
 * never kept as it is, so a copy of the store opens nothing.
 */
export interface SessionRepository {
  add(token: string, session: Session): Promise<void>;
  find(token: string): Promise<Session | undefined>;
  remove(token: string): Promise<void>;
  /** Removes the sessions that were over at this instant. */
  removeOver(now: Date): Promise<void>;
}
