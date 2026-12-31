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
  /**
   * Removes expired attempts and atomically counts and reserves this one.
   * Refuses with too-many-attempts without saving it if any limit would be exceeded.
   * Both attempts in progress and failed attempts count towards the limits.
   */
  reserve(attempt: SignInAttempt, since: Date): Promise<void>;
  /** Keeps a failed attempt counted until it expires. */
  markFailed(id: string): Promise<void>;
  /** Forgets this attempt and the completed failures of the same login and address. */
  clearAfterSuccess(attempt: SignInAttempt): Promise<void>;
}
