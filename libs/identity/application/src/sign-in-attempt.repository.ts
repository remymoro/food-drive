import type { RecentAttempts } from '@food-drive/identity-domain';

export interface SignInAttempt {
  id: string;
  /** What was typed: there may be no such account. */
  login: string;
  /** Where the attempt comes from on the network. */
  address: string;
  at: Date;
}

/** Port: where the recent attempts to sign in are kept. */
export interface SignInAttemptRepository {
  add(attempt: SignInAttempt): Promise<void>;
  countLike(attempt: SignInAttempt, since: Date): Promise<RecentAttempts>;
  remove(id: string): Promise<void>;
  /** Forgets the attempts of this login from this address. */
  removeLike(attempt: SignInAttempt): Promise<void>;
  removeBefore(instant: Date): Promise<void>;
}
