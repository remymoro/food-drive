import type { Role } from '@food-drive/identity-domain';
import type { Clock } from '@food-drive/shared-application';
import type { AccountRepository } from './account.repository.js';
import type { SessionRepository } from './session.repository.js';

export interface SignedInAccount {
  accountId: string;
  login: string;
  role: Role;
}

/** Says who is behind a request. Nothing is remembered: the answer is true right now. */
export class Identify {
  constructor(
    private readonly sessions: SessionRepository,
    private readonly accounts: AccountRepository,
    private readonly clock: Clock,
  ) {}

  async execute(token: string): Promise<SignedInAccount | undefined> {
    const session = await this.sessions.find(token);
    if (!session || session.isOver(this.clock.now())) {
      return undefined;
    }
    const account = await this.accounts.findById(session.accountId);
    return account?.isActive
      ? { accountId: account.id, login: account.login.value, role: account.role }
      : undefined;
  }
}
