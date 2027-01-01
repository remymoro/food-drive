import type { SessionRepository } from './session.repository.js';

export class SignOut {
  constructor(private readonly sessions: SessionRepository) {}

  /** Ends this session only: the other browsers of the account stay signed in. */
  async execute(token: string): Promise<void> {
    await this.sessions.remove(token);
  }
}
