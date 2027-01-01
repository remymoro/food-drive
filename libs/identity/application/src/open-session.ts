import { Session } from '@food-drive/identity-domain';
import type { Clock } from '@food-drive/shared-application';
import type { SessionRepository } from './session.repository.js';
import type { TokenGenerator } from './token-generator.js';

/** What the browser receives. The token is shown this once. */
export interface OpenedSession {
  token: string;
  expiresAt: Date;
}

export class OpenSession {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly tokens: TokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(accountId: string): Promise<OpenedSession> {
    const now = this.clock.now();
    await this.sessions.removeOver(now);
    const token = this.tokens.next();
    const session = Session.open(accountId, now);
    await this.sessions.add(token, session);
    return { token, expiresAt: session.expiresAt };
  }
}
