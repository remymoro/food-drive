/** A day of weighing: a center signs in once in the morning. Told on the page /donnees-conservees. */
const LASTS_HOURS = 12;

/** An account that stays signed in for a while, on one browser. */
export class Session {
  private constructor(
    readonly accountId: string,
    readonly expiresAt: Date,
  ) {}

  static open(accountId: string, now: Date): Session {
    return new Session(accountId, new Date(now.getTime() + LASTS_HOURS * 3_600_000));
  }

  /** For a session that was already opened. */
  static restore({ accountId, expiresAt }: { accountId: string; expiresAt: Date }): Session {
    return new Session(accountId, expiresAt);
  }

  isOver(now: Date): boolean {
    return now >= this.expiresAt;
  }
}
